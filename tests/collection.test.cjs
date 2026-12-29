const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const env = {};
for (const file of ['observer','collection']) {
  runInNewContext(readFileSync(join(__dirname, '..', 'src', file + '.js'), 'utf8'), env);
}
const sky = { byId:new Set(['角','天市垣']), targets:new Set(['hip:11767']) };
const clock = env.createObserverTools(null);
function fixture() {
  const data = new Map();
  const storage = { getItem:k => data.get(k) ?? null, setItem:(k,v) => data.set(k,v) };
  return { data, storage, open:() => env.createCollection(sky,clock,() => storage) };
}
const example = {
  id:'test-1214', target:'hip:11767', offset:480, ms:Date.UTC(2026,11,14,14,38),
  result:'seen', gear:'肉眼', note:'北极星\n附近光害明显', location:{lat:39.9,lon:116.4}
};
const key = 'guanxing.observations.v1';
const saved = 'guanxing.favorites.v1';

test('记录和原有收藏能独立保存、重开、编辑及删除', () => {
  const f = fixture();
  f.data.set(saved, '["角","已移除"]');
  const collection = f.open();
  assert.deepEqual([...collection.favorites], ['角']);
  assert.equal(collection.toggle('天市垣'), true);
  assert.equal(collection.save(example), true);
  assert.equal(f.open().entries.get(example.id).note, example.note);
  assert.equal(collection.save({...example, result:'missed'}), true);
  assert.equal(f.open().entries.get(example.id).result,'missed');
  assert.equal(collection.remove(example.id),true);
  assert.equal(f.open().entries.size,0);
  assert.equal(f.data.get(saved),'["角","天市垣"]');
});

test('坐标需在导出与恢复时分别选择，预览没有副作用，重复恢复不覆盖修改', () => {
  const a = fixture().open();
  a.toggle('天市垣');
  a.save(example);
  assert(!a.backup().includes('location'));
  const raw = a.backup(true);
  assert(raw.includes('116.4'));
  const b = fixture().open();
  assert.equal(b.preview(raw).locations,1);
  assert.equal(b.entries.size,0);
  assert.equal(b.favorites.size,0);
  b.merge(raw,false);
  assert(!b.entries.get(example.id).location);
  assert(b.favorites.has('天市垣'));
  b.save({...example,note:'后来修订'});
  assert.equal(b.preview(raw).conflicts,1);
  const merged = b.merge(raw,true);
  assert.equal(merged.skipped,1);
  assert.equal(b.entries.get(example.id).note,'后来修订');
  const c = fixture().open();
  c.merge(raw,true);
  assert.equal(c.entries.get(example.id).location.lat,39.9);
  assert.equal(c.preview(raw).conflicts,0);
});

test('在合并前完整验证数据，任一无效字段都会取消整个导入', () => {
  const a = fixture().open();
  a.save(example);
  a.toggle('角');
  const raw = JSON.parse(a.backup(true));
  const b = fixture().open();
  for (const invalid of [
    { id:example.id }, { target:'hip:999999' }, { location:{ lat:100,lon:0 } }, { gear:33 },
    { ms:0.1 }, { ms:Date.UTC(2101,0,1) }, { note:'长'.repeat(1001) }, { offset:-840 }, { result:'unknown' }
  ]) {
    const observations = [example, {...example,id:'test-4678',...invalid}];
    assert.throws(() => b.merge(JSON.stringify({...raw, observations}),true));
  }
  for (const bad of ['','[]','{}','null','not-json',JSON.stringify({...raw,version:2}),
    JSON.stringify({...raw,favorites:['角','未知']})]) {
    assert.throws(() => b.merge(bad,false));
  }
  assert.equal(b.entries.size,0);
  assert.equal(b.favorites.size,0);
});

test('存储被禁、写满或含损坏的数据时不覆盖原有内容，保留内存备份', () => {
  const a = env.createCollection(sky,clock,()=>{ throw Error('blocked') });
  assert.equal(a.save(example),false);
  assert.equal(JSON.parse(a.backup()).observations[0].note,example.note);
  const f = fixture();
  f.data.set(key,'[{"broken":true}]');
  const b = f.open();
  assert.equal(b.save(example),false);
  assert.equal(f.data.get(key),'[{"broken":true}]');
  assert.equal(b.toggle('角'),true);
  const next = fixture();
  const c = next.open();
  next.storage.setItem = () => { throw Error('full') };
  assert.equal(c.save(example),false);
  assert.equal(c.entries.size,1);
});

test('检测其他窗口的修改，不用旧页面内容覆盖更新', () => {
  const f = fixture();
  const a = f.open(), b = f.open();
  a.save(example);
  b.sync(key);
  assert.equal(b.entries.size,1);
  a.save({...example,note:'外部更新'});
  assert.equal(b.save({...example,note:'本页更新'}),false);
  assert.equal(f.open().entries.get(example.id).note,'外部更新');
  assert.equal(b.entries.get(example.id).note,'本页更新');
});
