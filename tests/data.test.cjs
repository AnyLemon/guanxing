const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

// Load the browser scripts unchanged, without a bundler or a network connection.
const window = {};
for (const file of ['sky.js', 'lore.js']) {
  const filename = join(__dirname, '..', 'data', file);
  runInNewContext(readFileSync(filename, 'utf8'), { window }, { filename });
}
const { SKY: { stars, lines, extra, names, anchors }, LORE } = window;
const order = '角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸';
const guides = '北斗 北极 五帝座 五车 织女 河鼓 天津 太微左垣 太微右垣 紫微左垣 紫微右垣 天市左垣 天市右垣 王良 文昌'.split(' ');
const byHip = new Map(stars.map(row => [row[0], row]));

test('图鉴、星官连线与距星表按传统二十八宿顺序对应', () => {
  assert.deepEqual(Array.from(LORE, entry => entry.name), [...order]);
  assert.deepEqual(Object.keys(lines), [...order]);
  assert.deepEqual(Object.keys(anchors), [...order]);
  assert.deepEqual(new Set(Object.keys(extra)), new Set(guides));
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

test('28 宿和 15 组参考星官的每条线都有两个有名、有坐标的端点', () => {
  const endpoints = new Set();
  const edges = new Set();
  for (const [group, segments] of Object.entries({ ...lines, ...extra })) {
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
  assert.equal(edges.size, 220);
  assert.equal(endpoints.size, 256);
  assert.deepEqual(new Set(Object.keys(names).map(Number)), endpoints);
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
