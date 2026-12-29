const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { createHash } = require('node:crypto');
const astro = require('../vendor/astronomy.browser.min.js');
const source = name => readFileSync(join(__dirname, '..', name));
const context = { Date };
runInNewContext(source('src/observer.js').toString(), context);
const tools = context.createObserverTools(astro);

function close(actual, expected, error = 1e-7) {
  assert.ok(Math.abs(expected - actual) < error, actual + ' != ' + expected);
}

test('天文引擎与固定版本逐字节相符，保留许可', () => {
  const library = source('vendor/astronomy.browser.min.js');
  assert.equal(createHash('sha256').update(library).digest('hex'),
    'f41139a87941ea017ab902b954c9389fa27ea72083d7fab4971756d7769d14e6');
  assert.match(library.toString(), /MIT License[\s\S]*Don Cross[\s\S]*THE SOFTWARE IS PROVIDED/);
});

test('当地时间处理闰日、日期变更线和非整小时时区，拒绝越界输入', () => {
  for (const place of tools.cities) assert.ok(tools.validSite(place));
  assert.ok(tools.validSite({lon:-180,lat:-90,offset:-720}));
  assert.ok(tools.validSite({lon:180,lat:90,offset:840}));
  for (const delta of [{lon:181},{lat:-91},{lat:'45'},{offset:13},{offset:900}]) {
    assert.ok(!tools.validSite({...tools.cities[0], ...delta}));
  }
  const t = Date.parse('2024-02-29T18:30:00Z');
  for (const [offset, date, time] of [
    [480,'2024-03-01','02:30'], [345,'2024-03-01','00:15'],
    [-720,'2024-02-29','06:30'], [840,'2024-03-01','08:30']
  ]) {
    assert.equal(tools.instant(date, time, offset), t);
    assert.deepEqual({...tools.civil(t, offset)}, {date, time});
  }
  assert.ok(Number.isNaN(tools.instant('2023-02-29','13:00',0)));
  assert.ok(Number.isNaN(tools.instant('2024-01-01','24:00',0)));
  assert.equal(tools.zone(-210), 'UTC−03:30');
});

test('仰视投影正北向上、正东向左，天顶与天底无方位角', () => {
  const identity = [[1,0,0],[0,1,0],[0,0,1]];
  for (const [v, x, y, alt, az] of [
    [[1,0,0], 0,-1,0,0], [[0,-1,0], -1,0,0,90],
    [[-1,0,0], 0,1,0,180], [[0,1,0], 1,0,0,270],
    [[0,0,1],0,0,90,null], [[0,0,-1],0,2,-90,null]
  ]) {
    const point = tools.project(v, identity);
    close(point.x, x);
    close(point.y, y);
    close(point.alt, alt);
    assert.equal(point.az, az);
  }
});

test('J2000 历元的地平角与独立球面三角计算相符', () => {
  // At J2000 noon UT, GMST ≈ 280.4606°. The small mean/apparent
  // difference includes nutation; compare with a tolerance of 0.02°.
  const epoch = Date.parse('2000-01-01T12:00:00Z');
  const rad = Math.PI/180;
  for (const site of [tools.cities[0], {lat:-33.87,lon:151.21}, {lat:0,lon:0}]) {
    const matrix = tools.rotation(epoch, site);
    for (const [ra, dec] of [[37.94625,89.26411], [101.28722,-16.71612], [201.29825,-11.16132]]) {
      const point = tools.project(tools.vector(ra, dec), matrix);
      const d = dec*rad, p = site.lat*rad, h = (280.46061837 + site.lon - ra)*rad;
      const alt = Math.asin(Math.sin(p)*Math.sin(d) + Math.cos(p)*Math.cos(d)*Math.cos(h))/rad;
      const az = Math.atan2(-Math.sin(h), Math.tan(d)*Math.cos(p)-Math.cos(h)*Math.sin(p))/rad;
      close(point.alt, alt, .02);
      close((point.az-az + 540)%360 - 180, 0, .02);
    }
  }
});

test('向量批量投影与逐星换算一致，南北半球和极点均无无效数值', () => {
  for (const ms of [Date.UTC(1900,0,1), Date.UTC(2026,11,29,14), Date.UTC(2100,11,31)]) {
    for (const site of [tools.cities[0], { lat:-90, lon:0 }, { lat:90, lon:180 }, { lat:-23.7, lon:-46.6 }]) {
      const matrix = tools.rotation(ms, site);
      const date = new Date(ms);
      const toDate = astro.Rotation_EQJ_EQD(date);
      for (const [ra,dec] of [[0,0], [37.94625,89.26411], [101.28722,-16.71612], [354,-75]]) {
        const coords = tools.vector(ra, dec);
        const point = tools.project(coords, matrix);
        const vec = new astro.Vector(...coords, astro.MakeTime(date));
        const eq = astro.EquatorFromVector(astro.RotateVector(toDate,vec));
        const ref = astro.Horizon(date, tools.observer(site), eq.ra, eq.dec);
        close(point.alt,ref.altitude);
        close(point.az,ref.azimuth);
        close(Math.hypot(point.x,point.y), (90-point.alt)/90);
      }
    }
  }
  const noon = tools.bodyAt('Sun', Date.UTC(2026,5,21,4), tools.cities[0]);
  const night = tools.bodyAt('Sun', Date.UTC(2026,5,21,16), tools.cities[0]);
  assert.ok(noon.alt > 72 && noon.alt < 75);
  assert.ok(night.alt < -25);
  assert.equal(tools.light(noon.alt),'白昼');
  assert.equal(tools.light(night.alt),'夜间');
});
