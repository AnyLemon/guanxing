const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

// Load the browser scripts unchanged, without a bundler or a network connection.
const context = { window: {} };
for (const file of ['data/sky.js', 'data/lore.js', 'data/atlas.js', 'src/catalog.js']) {
  const filename = join(__dirname, '..', file);
  runInNewContext(readFileSync(filename, 'utf8'), context, { filename });
}
const { SKY, LORE, ATLAS } = context.window;
const { stars, lines, extra, singles, names, anchors, readings } = SKY;
const catalog = context.createCatalog(SKY, LORE, ATLAS);
const order = '角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸';
const groups = {
  紫微垣: '紫微左垣 紫微右垣 勾陈 北极 北斗 文昌 天厨 五帝内座',
  太微垣: '太微左垣 太微右垣 五帝座 内屏 常陈 灵台 明堂 长垣',
  天市垣: '天市左垣 天市右垣 市楼 车肆 列肆 帛度 斛 贯索',
  其他星官: '织女 河鼓 天津 王良 五车 大角 天狼 北落师门'
};
const guides = Object.values(groups).flatMap(list => list.split(' '));
const byHip = new Map(stars.map(row => [row[0], row]));

test('图鉴、星官连线与距星表按传统二十八宿顺序对应', () => {
  assert.deepEqual(Array.from(LORE, entry => entry.name), [...order]);
  assert.deepEqual(Object.keys(lines), [...order]);
  assert.deepEqual(Object.keys(anchors), [...order]);
  assert.deepEqual(Object.keys(extra), guides);
  assert.deepEqual(Object.keys(readings), guides);
  assert.deepEqual(Array.from(catalog.mansions, f => f.id), [...order], '保留 v0.1 的收藏键');
});

test('恒星 HIP 不重复，赤经、赤纬和视星等有效', () => {
  assert.equal(stars.length, 8872);
  assert.equal(stars.filter(([, , dec]) => dec >= -60).length, 8157, '投影范围内的星数与指南不符');
  assert.equal(byHip.size, stars.length);
  for (const row of stars) {
    const [hip, ra, dec, mag] = row;
    assert.ok(row.length === 4 && row.every(Number.isFinite), String(row));
    assert.ok(Number.isSafeInteger(hip) && hip > 0, String(row));
    assert.ok(ra >= 0 && ra < 360, '赤经越界 HIP ' + hip);
    assert.ok(dec >= -90 && dec <= 90, '赤纬越界 HIP ' + hip);
    assert.ok(mag >= -1.5 && mag <= 7.32, '视星等越界 HIP ' + hip);
    if (mag > 6.5) assert.ok(names[hip], '较暗星应为连线端点 HIP ' + hip);
  }
  // Independent J2000 checks catch hour/degree conversion and coordinate mixups.
  for (const [hip, ra, dec, mag] of [
    [11767, 37.94625, 89.26411, 1.97],   // 北极星
    [32349, 101.28722, -16.71612, -1.44], // 天狼星
    [65474, 201.29825, -11.16132, 0.98],  // 角宿一
  ]) {
    const row = byHip.get(hip);
    assert.ok(row && Math.abs(row[1] - ra) < 0.0001 && Math.abs(row[2] - dec) < 0.0001, 'HIP ' + hip);
    assert.equal(row[3], mag);
  }
});

test('二十八宿和 32 组星官的端点齐全，单星星官单独存储', () => {
  assert.deepEqual({ ...singles }, { 大角: 69673, 天狼: 32349, 北落师门: 113368 });
  const endpoints = new Set();
  const edges = new Set();
  for (const [group, segments] of Object.entries({ ...lines, ...extra })) {
    if (singles[group]) {
      const hip = singles[group];
      assert.equal(segments.length, 0, group);
      assert.equal(names[hip], group);
      assert.ok(byHip.get(hip)[2] >= -60);
      continue;
    }
    assert.ok(segments.length > 0, group);
    for (const pair of segments) {
      const [a, b] = pair;
      assert.equal(pair.length, 2, group);
      assert.notEqual(a, b, group + ' 连到自身');
      const key = Math.min(a, b) + '-' + Math.max(a, b);
      assert.ok(!edges.has(key), group + ' 重复连线 ' + key);
      edges.add(key);
      for (const hip of pair) {
        assert.ok(byHip.has(hip), group + ' 缺少坐标 HIP ' + hip);
        assert.ok(byHip.get(hip)[2] >= -60, group + ' 端点超出星盘 HIP ' + hip);
        assert.match(names[hip], /^\p{Script=Han}+\??$/u, group + ' 星名 HIP ' + hip);
        endpoints.add(hip);
      }
    }
  }
  assert.equal(edges.size, 267);
  assert.equal(endpoints.size, 319);
  assert.deepEqual(new Set(Object.keys(names).map(Number)), new Set([...endpoints, ...Object.values(singles)]));
});

test('每宿距星、图鉴代表星的 HIP 和星名对应，且都属于本宿连线', () => {
  for (const { name, hip, star, pinyin, modern, description } of LORE) {
    const members = new Set(lines[name].flat());
    assert.ok(members.has(anchors[name]), name + '宿距星不在本宿');
    assert.equal(names[anchors[name]], name + '宿一');
    assert.ok(members.has(hip), name + '宿代表星不在本宿');
    assert.equal(names[hip], star, name + '宿代表星名称与 HIP 不符');
    assert.ok(star.startsWith(name + '宿'), star);
    assert.match(pinyin, /^\p{L}+$/u);
    assert.match(modern, /^\p{Script=Han}+座$/u);
    assert.ok(typeof description === 'string' && description.trim(), name + '宿缺少介绍');
  }
});

test('三垣和其他星官按目录分组，概览、图鉴和星图共用成员与编号', () => {
  assert.deepEqual(Array.from(catalog.areas, a => a.title), Object.keys(groups));
  assert.deepEqual(Array.from(catalog.areas, a => a.members.length), [49, 36, 47, 28]);
  assert.equal([...catalog.byId.values()].filter(f => f.kind !== 'body').length, 64);
  assert.equal(catalog.figures.length, 60);
  for (const area of catalog.areas) {
    assert.equal(area.figures.map(f => f.name).join(' '), groups[area.title]);
    assert.ok(area.note && area.source && area.link && area.description);
    assert.equal(catalog.byId.get(area.start).area, area);
    const links = Array.from(area.note.matchAll(/\[([^\]]+)\]/g), m => m[1]);
    assert.ok(links.length >= 2);
    for (const label of links) {
      const results = catalog.search(label);
      assert.equal(results.length, 1, label + ' 应唯一定位一颗星');
      assert.ok(area.members.includes(results[0].star), label + ' 不属于 ' + area.name);
    }
    for (const f of area.figures) {
      assert.equal(f.area, area);
      assert.ok(f.pinyin && f.description, f.title);
      assert.equal(f.main.mag, Math.min(...f.members.map(s => s.mag)), f.title + ' 默认选中最亮成员');
      assert.equal(f.segments.length, extra[f.name].length);
      for (const star of f.members) {
        assert.equal(star.figure, f);
        assert.equal(catalog.stars.get(star.hip), star);
      }
    }
  }
  for (const entry of catalog.byId.values()) {
    assert.equal(catalog.search(entry.title)[0].entry, entry, entry.title);
  }
  const labels = id => Array.from(catalog.byId.get(id).members, s => s.name);
  assert.deepEqual(labels('勾陈'), ['勾陈一', '勾陈二', '勾陈三', '勾陈四', '勾陈五', '勾陈六']);
  assert.deepEqual(labels('翼').slice(-4), ['翼宿十六', '翼宿十七?', '翼宿廿', '翼宿廿一?']);
  assert.equal(labels('毕').at(-1), '附耳');
  assert.equal((90 - catalog.stars.get(11767).dec).toFixed(2), '0.74', '勾陈导览的北极星极距应与本版星表一致');
});

test('所有具名星都可按中文名和 HIP 编号唯一定位，重名别称不丢失', () => {
  assert.equal(catalog.namedStars.length, 322);
  assert.equal(new Set(catalog.namedStars.map(s => s.hip)).size, 322);
  for (const star of catalog.namedStars) {
    for (const key of [star.name, 'HIP ' + star.hip]) {
      const result = catalog.search(key);
      assert.equal(result.length, 1, key);
      assert.equal(result[0].star, star, key);
      assert.equal(result[0].entry, star.figure, key);
    }
    for (const alias of star.aliases) {
      assert.ok(catalog.search(alias).some(r => r.star === star), alias);
    }
  }
  const hips = name => Array.from(catalog.search(name), r => r.star.hip);
  assert.deepEqual(hips('天枢'), [54061, 62572]);
  assert.deepEqual(hips('北斗七星'), [54061, 53910, 58001, 59774, 62956, 65378, 67301]);
  for (const [query, hip] of [
    ['北极星', 11767], ['左枢', 75458], ['右枢', 68756], ['左执法', 60129], ['右执法', 57757],
    ['晋', 79043], ['瑶光', 67301], ['大火', 80763], ['牛郎星', 97649], ['ｈｉｐ ９１２６２', 91262]
  ]) assert.deepEqual(hips(query), [hip], query);
});

test('日月五星和古称定位为独立目标，不借用 HIP 编号', () => {
  assert.equal(catalog.bodies.length, 7);
  assert.equal(catalog.byId.size, 71);
  assert.equal(catalog.targets.size, 329);
  assert.equal(catalog.search('行星').length,5);
  assert.equal(catalog.search('日月五星').length,7);
  for (const [q, id] of [['启明','Venus'],['太白','Venus'],['mArS','Mars'],['shuǐ xīng','Mercury'],
    ['辰星','Mercury'],['荧惑','Mars'],['月球','Moon'],['太阳','Sun'],['岁星','Jupiter'],['填星','Saturn']]) {
    const [result] = catalog.search(q);
    const key = 'body:' + id;
    assert.equal(result.star,catalog.targets.get(key),q);
    assert.equal(result.entry,catalog.byId.get(key));
    assert.equal(result.star.hip,undefined);
    assert.equal(result.star.body,id);
  }
});

test('总览、拼音与星官查询不混淆北极和北极星', () => {
  const titles = q => Array.from(catalog.search(q), r => r.entry.title);
  assert.deepEqual(titles('三垣'), ['紫微垣', '太微垣', '天市垣']);
  assert.deepEqual(titles('二十八宿'), [...order].map(n => n + '宿'));
  assert.deepEqual(titles('北极'), ['北极']);
  assert.deepEqual(titles('北极星'), ['勾陈']);
  assert.deepEqual(titles('zi wei yuan'), ['紫微垣']);
  assert.deepEqual(titles('Tài Wēi Zuǒ Yuán'), ['太微左垣']);
  assert.deepEqual(titles('zhi nv'), ['织女']);
  assert.deepEqual(titles('HIP 9999999'), []);
  assert.deepEqual(titles('  '), []);
});
