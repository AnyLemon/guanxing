const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const astro = require('../vendor/astronomy.browser.min.js');
const env = { Date, window:{} };
for (const file of ['data/sky','data/lore','data/atlas','src/catalog','src/observer','src/picks']) {
  runInNewContext(readFileSync(join(__dirname,'..',file+'.js'),'utf8'),env);
}
const { SKY, LORE, ATLAS } = env.window;
const catalog = env.createCatalog(SKY,LORE,ATLAS);
const clock = env.createObserverTools(astro);
const favorites = new Set();
const model = env.createSkyPicks(catalog,clock,favorites);
const site = clock.cities[0];
const ms = clock.instant('2026-12-24','22:50',480);
const sky = model.snapshot(ms,site);
const all = { altitude:0, magnitude:Infinity, direction:'', kind:'all', sort:'bright' };
const select = filters => model.filter(sky.rows,{...all,...filters});

test('选星独立于主星图，排除太阳和地平线下目标，复算位置与亮度',()=>{
  const mars = catalog.targets.get('body:Mars');
  const star = catalog.targets.get('hip:32349');
  const p = clock.project(clock.vector(star.ra,star.dec),clock.rotation(ms,site));
  const a = sky.rows.find(r=>r.target===star);
  assert.equal(a.alt,p.alt);
  assert.equal(a.az,p.az);
  assert.equal(a.direction,'东南');
  const east = select({kind:'body',direction:'东'});
  assert.deepEqual(Array.from(east,r=>r.target.body),['Moon','Jupiter','Mars']);
  assert.equal(east[2].mag,clock.bodyAt('Mars',ms,site).mag);
  assert.equal(new Set(sky.rows.map(r=>r.target.key)).size,sky.rows.length);
  const noon = model.snapshot(clock.instant('2026-12-24','12:00',480),site);
  assert(noon.sun>0 && sky.sun<0);
  for (const snapshot of [sky,noon,model.snapshot(ms,{lat:-33.87,lon:151.21,offset:660})]) {
    assert(snapshot.rows.every(r=>r.alt>=0 && r.target.body!=='Sun'));
  }
  assert.equal(star.alt,undefined);
  assert.equal(mars.mag,undefined);
  assert.equal(east[2].az,clock.bodyAt('Mars',ms,site).az);
});

test('同一方向用 45° 扇区，星等和高度包含边界，排序不会改写候选表',()=>{
  assert.equal(clock.direction(337.5),'北');
  assert.equal(clock.direction(22.499),'北');
  assert.equal(clock.direction(22.5),'东北');
  const original = sky.rows.map(r=>r.target);
  const stars = select({kind:'star',altitude:15,magnitude:3});
  assert(stars.length>15 && stars.every((r,i)=>!r.target.body && r.alt>=15 && r.mag<=3 &&
    (!i || stars[i-1].mag<=r.mag)));
  const high = select({sort:'high'});
  assert(high.every((r,i)=>!i || high[i-1].alt>=r.alt));
  assert.deepEqual(sky.rows.map(r=>r.target),original);
  const exact = stars[0];
  assert(select({altitude:exact.alt,magnitude:exact.mag,direction:exact.direction}).includes(exact));
  assert(!select({altitude:exact.alt+.001}).includes(exact));
  assert(!select({magnitude:exact.mag-.001}).includes(exact));
});

test('收藏按整组、星官、星宿与单独天体取成员，去重且可即时更新',()=>{
  assert.equal(select({kind:'saved'}).length,0);
  for (const id of ['紫微垣','北斗','参','body:Moon','body:Sun']) favorites.add(id);
  const expected = new Set([...catalog.byId.get('紫微垣').members,
    ...catalog.byId.get('参').members,catalog.targets.get('body:Moon')]);
  const saved = select({kind:'saved'});
  assert.equal(saved.length,sky.rows.filter(row=>expected.has(row.target)).length);
  assert(saved.some(r=>r.target.body==='Moon'));
  assert(saved.some(r=>r.target.figure.id==='北斗'));
  assert(saved.every(r=>expected.has(r.target)));
  favorites.clear();
  assert.equal(select({kind:'saved'}).length,0);
});
