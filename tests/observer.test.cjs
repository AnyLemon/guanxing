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

runInNewContext(source('src/plan.js').toString(), context);
const planner = context.createPlanner(astro,tools);
const sirius = { ra:101.28722, dec:-16.71612 };

test('按当地正午切分整晚，跨零点的同一时段保持连续', () => {
  const site = tools.cities[0];
  const start = planner.noon(tools.instant('2026-12-29','22:30',480),480);
  assert.equal(start, tools.instant('2026-12-29','12:00',480));
  assert.equal(planner.noon(start + 23*tools.hour,480),start);
  const plan = planner.compute(start,site,sirius);
  assert.equal(plan.samples.length,1441);
  const windows = planner.windows(plan.samples,25,false);
  assert.equal(windows.length,1);
  const [block] = windows;
  assert.ok(block.first < 720 && block.last > 720);
  assert.equal(plan.samples[block.peak].alt, Math.max(...plan.samples.slice(block.first,block.last+1).map(s=>s.alt)));
  assert.ok(plan.samples[block.first-1].alt < 25 && plan.samples[block.last+1].alt < 25);
  assert.equal(planner.windows(plan.samples,45,false).length,0);
  const [dark] = planner.windows(plan.samples,25,true);
  assert.ok(dark.last < block.last && plan.samples[dark.last].moon < 0 && plan.samples[dark.last+1].moon >= 0);
  assert.ok(plan.sunset < plan.moonrise && plan.moonrise < plan.sunrise);
  const phase = planner.phase(start + 630*tools.minute);
  assert.ok(phase.fraction > .6 && phase.fraction < .7 && !phase.waxing);
});

test('极昼无天文夜，极夜无太阳升落，允许多段时间和单分钟窗口', () => {
  for (const month of [5,11]) {
    const plan = planner.compute(Date.UTC(2026,month,21,12),{lat:89,lon:0,offset:0},{ra:0,dec:55});
    assert.equal(plan.sunset,null);
    assert.equal(plan.sunrise,null);
    const windows = planner.windows(plan.samples,25,false);
    assert.equal(windows.length, month === 5 ? 0 : 1);
    if (windows.length) assert.equal(windows[0].last,1439);
  }
  const pieces = planner.windows([25,0,50,55,0].map(alt=>({alt,moon:-10,sun:-18})),25,true);
  assert.deepEqual(Array.from(pieces,p=>[p.first,p.last,p.peak]),[[0,0,0],[2,3,3]]);
});

// NASA/JPL Horizons, airless topocentric quantity 4. See docs/OBSERVING.md
// for query parameters. No network connection is needed to run this check.
test('日月五星在北京示例地点的地平角与 JPL Horizons 历史样本相符', () => {
  const ms = Date.UTC(2024,1,29,14,30);
  for (const [body, az, alt] of [
    ['Moon',107.909569,-3.086561], ['Sun',313.144828,-48.504279],
    ['Mercury',310.057753,-48.511692], ['Venus',345.913581,-66.242152],
    ['Mars',353.409260,-68.025901], ['Jupiter',283.375597,6.370106],
    ['Saturn',311.578986,-49.908204]
  ]) {
    const pos = tools.bodyAt(body,ms,tools.cities[0]);
    close(pos.az,az,.01);
    close(pos.alt,alt,.01);
    close(Math.hypot(pos.x,pos.y),(90-pos.alt)/90);
    assert.ok(Number.isFinite(pos.mag));
    assert.ok(pos.fraction >= 0 && pos.fraction <= 1);
  }
});

test('日月行星的逐分钟曲线与星图一致，换地点时重算，曙暮光可单独选择', () => {
  const start = tools.instant('2026-12-24','12:00',480);
  for (const site of [tools.cities[0],{lat:-33.8688,lon:151.2093,offset:660}]) {
    for (const body of ['Moon','Sun','Venus','Jupiter']) {
      const { samples } = planner.compute(start,site,{body});
      for (const i of [0,197,651,1050,1440]) {
        const sample = samples[i];
        const at = tools.bodyAt(body,start + i * tools.minute,site);
        close(sample.alt,at.alt);
        close(sample.az,at.az);
        if (body === 'Moon') close(sample.alt,sample.moon);
        if (body === 'Sun') close(sample.alt,sample.sun);
      }
      if (site === tools.cities[0] && body === 'Venus') {
        const dark = planner.windows(samples,25,false);
        const dusk = planner.windows(samples,25,false,-6);
        assert.equal(dark.length,0);
        assert.equal(dusk.length,1);
        assert.ok(samples[dusk[0].last].sun <= -6);
        assert.ok(samples[dusk[0].last+1].sun > -6);
      }
    }
  }
});
