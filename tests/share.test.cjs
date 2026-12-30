const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const env = { window:{}, Date, URL };
for (const file of ['data/sky','data/lore','data/atlas','src/catalog','src/observer','src/share']) {
  runInNewContext(readFileSync(join(__dirname,'..',file+'.js'),'utf8'),env);
}
const { SKY, LORE, ATLAS } = env.window;
const catalog = env.createCatalog(SKY, LORE, ATLAS);
const clock = env.createObserverTools(null);
const codes = env.createViewCodes(catalog,clock);
const site = clock.cities[0];
const ms = Date.parse('2026-12-24T14:50Z');
const mars = { local:true, site, ms, target:catalog.targets.get('body:Mars') };
const example = 'GX1|L|body:Mars|2026-12-24T14:50Z|-';

test('图鉴口令保留总览、星官和每一颗具名星的身份', () => {
  for (const entry of [...catalog.areas,...catalog.figures]) {
    for (const target of entry.kind === 'area' ? [null] : entry.members) {
      const code = codes.encode({local:false,entry,target,site},true);
      const data = codes.decode(code,site);
      assert.equal(data.local,false);
      assert.equal(data.entry,entry);
      assert.equal(data.target,target);
      assert(!code.includes(site.name));
    }
  }
});

test('当地口令只记录目标和绝对时刻，附带城市需要明确选择', () => {
  const custom = {name:'自定义地点',lat:-33.87,lon:151.21,offset:660};
  for (const target of catalog.targets.values()) {
    const code = codes.encode({...mars,target,site:custom,note:'private memo'},true);
    assert.equal(code,'GX1|L|'+target.key+'|2026-12-24T14:50Z|-');
    const data = codes.decode(code,site);
    assert.equal(data.target,target);
    assert.equal(data.site,null);
    assert.equal(data.ms,ms);
  }
  for (const city of clock.cities) {
    const state = {...mars,site:{...city}};
    assert.equal(codes.encode(state),example);
    assert.equal(codes.decode(codes.encode(state,true),custom).site,city);
  }
  for (const changes of [{name:'自定义地点'},{lat:0},{lon:0},{offset:495}]) {
    assert.equal(codes.encode({...mars,site:{...site,...changes}},true),example);
  }
});

test('网页链接仅使用源站和路径，离线版不复制文件名和本机路径', () => {
  assert.equal(codes.link('file:///example/atlas.html',example),null);
  const base = 'https://reader@example.invalid/atlas/?view=personal#other';
  const code = codes.encode(mars,true);
  const url = codes.link(base,code);
  assert.equal(url,'https://example.invalid/atlas/#gx='+encodeURIComponent(code));
  assert.equal(codes.decode(url,site).target,mars.target);
  assert.equal(codes.decode(new URL(url).hash,site).site,site);
  assert.equal(codes.decode(codes.link('http://localhost:8080/',example),site).site,null);
});

test('拒绝伪造的星官关系、非法时间、额外字段和损坏的口令', () => {
  for (const code of [null, 137, '', 'GX2|A|角|hip:65474', 'GX1|A|角|hip:11767',
    'GX1|A|body:Mars|-', 'GX1|A|紫微垣|hip:11767', 'GX1|A|角|-', 'GX1|A|不存在|-',
    'GX1|L|body:Pluto|2026-12-24T14:50Z|-',example+'|note',example+'北京',
    example.replace('12-24','02-30'),example.replace('14:50','24:00'),
    example.replace('2026','2101'),example.replace('2026','1898'),
    '#gx=%ED', 'file:///demo#gx='+example, 'GX2|#gx='+example, '#gx='+example.repeat(100)]) {
    assert.equal(codes.decode(code,site),null,String(code).slice(0,80));
  }
  for (const offset of [-720,0,840]) {
    const dest = {...site,offset};
    for (const boundary of clock.bounds(offset)) {
      assert.equal(codes.decode(codes.encode({...mars,ms:boundary}),dest).ms,boundary);
    }
  }
});
