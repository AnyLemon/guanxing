const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const astro = require('../vendor/astronomy.browser.min.js');

const env = { window:{}, Date };
for (const file of ['data/sky','data/lore','data/atlas','src/catalog','src/observer','src/ruler']) {
  runInNewContext(readFileSync(join(__dirname,'..',file+'.js'),'utf8'),env);
}
const catalog = env.createCatalog(env.window.SKY,env.window.LORE,env.window.ATLAS);
const clock = env.createObserverTools(astro);
const arc = env.measureArc;
const close = (a,b) => assert(Math.abs(a-b)<1e-8,a+' ≠ '+b);
function point(p,x,y) { close(p[0],x); close(p[1],y) }

test('测角处理赤经零点、同向、对跖、天顶和地平线下', () => {
  const star = {ra:0,dec:0};
  close(arc(star,{ra:90,dec:0}).degrees,90);
  close(arc({ra:359,dec:0},{ra:1,dec:0}).degrees,2);
  close(arc(star,{ra:1e-6,dec:0}).degrees,1e-6);
  close(arc(star,{ra:179.999999,dec:0}).degrees,179.999999);
  close(arc(star,star).degrees,0);
  assert.equal(arc(star,star).path.length,0);
  const opposite = arc(star,{ra:180,dec:0});
  close(opposite.degrees,180);
  assert.equal(opposite.path.length,0);
  const zenith = {alt:90,az:null}, east = {alt:0,az:90};
  const vertical = arc(zenith,east,true);
  close(vertical.degrees,90);
  point(vertical.path[0],0,0);
  point(vertical.path.at(-1),-1,0);
  const below = arc(zenith,{alt:-25,az:0},true);
  close(below.degrees,115);
  assert.equal(below.path.length,0);
  assert(arc({ra:0,dec:-55},{ra:180,dec:-55}).path.includes(null),
    '弧线越过固定星图南界时必须断开');
});

test('固定星图和当地星空的恒星夹角一致，弧线端点对准两张星图', () => {
  const ms = Date.parse('2026-12-24T14:50Z');
  const matrix = clock.rotation(ms,clock.cities[0]);
  const stars = catalog.namedStars;
  const project = s => clock.project(clock.vector(s.ra,s.dec),matrix);
  let visible = 0;
  for (const [i,a] of stars.entries()) {
    const b = stars[(i+47)%stars.length];
    const p = project(a), q = project(b);
    const fixed = arc(a,b,false), local = arc(p,q,true);
    close(fixed.degrees,local.degrees);
    close(fixed.degrees,arc(b,a,false).degrees);
    point(fixed.path[0],a.fixedX,a.fixedY);
    point(fixed.path.at(-1),b.fixedX,b.fixedY);
    if (p.alt<0 || q.alt<0) continue;
    visible++;
    point(local.path[0],p.x,p.y);
    point(local.path.at(-1),q.x,q.y);
    assert(local.path.every(u=>u && Math.hypot(...u)<=1+1e-9));
  }
  assert(visible>20);
});

test('月球与行星的角距随时刻更新，与独立球面余弦公式相符', () => {
  const rad = Math.PI/180;
  const values = [];
  for (const hour of [0,1]) {
    const time = Date.parse('2026-12-24T14:50Z')+hour*clock.hour;
    const a = clock.bodyAt('Moon',time,clock.cities[0]);
    const b = clock.bodyAt('Mars',time,clock.cities[0]);
    const angle = Math.acos(Math.sin(a.alt*rad)*Math.sin(b.alt*rad)+
      Math.cos(a.alt*rad)*Math.cos(b.alt*rad)*Math.cos((a.az-b.az)*rad))/rad;
    const result = arc(a,b,true);
    close(result.degrees,angle);
    point(result.path[0],a.x,a.y);
    point(result.path.at(-1),b.x,b.y);
    values.push(result.degrees);
  }
  assert(Math.abs(values[1]-values[0])>0.05);
});
