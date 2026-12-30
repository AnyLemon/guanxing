const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const astro = require('../vendor/astronomy.browser.min.js');
const env = { Date, TextEncoder, window:{} };
for (const file of ['data/sky','data/lore','data/atlas','src/catalog','src/observer','src/plan','src/schedule','src/week']) {
  runInNewContext(readFileSync(join(__dirname,'..',file+'.js'),'utf8'),env);
}
const { SKY, LORE, ATLAS } = env.window;
const catalog = env.createCatalog(SKY,LORE,ATLAS);
const clock = env.createObserverTools(astro);
const planner = env.createPlanner(astro,clock);
const site = clock.cities[0];
const night = clock.instant('2026-12-24','12:00',site.offset);
const star = key => catalog.targets.get(key);
const sirius = star('hip:32349'), moon = star('body:Moon'), sun = star('body:Sun');
const criteria = { minimum:25, maxSun:-18, moonless:false };
const fresh = (favorites=[], entries=[]) => env.createSchedule(catalog,{favorites,entries},clock,planner);

test('合并收藏、总览首个星官和当晚待观测记录，手动移出不改动原数据', () => {
  const favorites = ['角','紫微垣','北斗','body:Moon','body:Sun'];
  const entries = [
    {ms:night-1, target:'body:Venus', result:'planned'},
    {ms:night, target:'body:Mercury', result:'planned'},
    {ms:night+clock.day-clock.minute, target:'hip:32349', result:'planned'},
    {ms:night+clock.day, target:'body:Mars', result:'planned'},
    {ms:night+clock.hour, target:'body:Jupiter', result:'seen'}
  ];
  const book = fresh(favorites,entries);
  const initial = book.targets(night,sirius);
  assert.equal(initial.length,5);
  assert.ok(initial.includes(moon) && initial.includes(star('body:Mercury')));
  assert.ok(!initial.includes(sun));
  assert.equal(initial.filter(s=>s.figure.title === '北斗').length,1);
  book.toggle(sirius,false);
  book.toggle(star('body:Saturn'),true);
  assert.ok(!book.targets(night,sirius).includes(sirius));
  assert.ok(book.targets(night,sirius).includes(star('body:Saturn')));
  assert.equal(favorites.length,5);
  assert.equal(entries.length,5);
  book.reset();
  assert.deepEqual(book.targets(night,sirius),initial);
  assert.equal(book.candidates('太白',initial)[0],star('body:Venus'));
  assert.equal(book.candidates('天狼星',initial).length,0);
  assert.equal(book.candidates('太阳',[]).length,0);
  assert.equal(book.candidates('HIP 11767',[])[0],star('hip:11767'));
});

test('对比按第一段起点排序，月亮忽略月心限制，日历使用次分钟作为终点', () => {
  const book = fresh();
  const rows = book.compare(night,site,[star('body:Venus'),sirius,moon,sun],criteria);
  assert.deepEqual(rows.map(row=>row.name),['月亮','天狼星','金星']);
  assert.equal(rows[2].intervals.length,0);
  const blocked = book.compare(night,site,[sirius,moon],{...criteria,moonless:true});
  assert.equal(blocked[0].star,moon);
  assert.deepEqual(blocked[0].intervals,rows[0].intervals);
  assert.equal(blocked[1].intervals.length,0);
  const slot = rows[1].intervals[0];
  assert.equal(slot.start,clock.instant('2026-12-24','22:32',480));
  assert.equal(slot.end,clock.instant('2026-12-25','03:05',480));
  const result = book.calendar(rows, Date.UTC(2026,11,24,0,0));
  assert.equal(result.match(/BEGIN:VEVENT/g).length,2);
  assert.match(result,/DTSTART:20261224T143200Z\r\nDTEND:20261224T190500Z/);
  assert.match(result,/DTSTAMP:20261224T000000Z/);
  assert.doesNotMatch(result,/LOCATION|GEO:|VALARM|北京|116\.4|39\.9/);
  assert.equal(book.calendar(rows,0).match(/UID:.+/g).join(),result.match(/UID:.+/g).join());
});

test('日历按 UTF-8 字节折行并转义文字，跨年和非整点时区的单分钟时段可以恢复', () => {
  const book = fresh();
  const start = clock.instant('2026-12-31','23:59',345);
  const slot = { start, end:start+clock.minute, best:start, altitude:80, azimuth:null };
  const name = '星辰🌛'.repeat(12) + ',;\\\nEND:VEVENT';
  const result = book.calendar([{star:moon,name,intervals:[slot]}],0);
  assert.ok(result.endsWith('END:VCALENDAR\r\n'));
  for (const line of result.split('\r\n')) assert.ok(Buffer.byteLength(line,'utf8') <= 75,line);
  const unfolded = result.replaceAll('\r\n ','');
  assert.ok(unfolded.includes('星辰🌛'.repeat(12) + '\\,\\;\\\\\\nEND:VEVENT'));
  assert.match(unfolded,/DTSTART:20261231T181400Z\r\nDTEND:20261231T181500Z/);
  assert.equal(unfolded.split('\r\n').filter(line=>line==='END:VEVENT').length,1);
  assert.equal(clock.civil(slot.end,345).date,'2027-01-01');
});

test('七夜起点按当地日期计算，跨年、极端时区和日期上限不越界', () => {
  const week = env.createWeekPlanner(clock,fresh());
  for (const offset of [-720,345,840]) {
    const date = day => clock.instant(day,'12:00',offset);
    const days = week.dates(date('2026-12-31'),offset);
    assert.equal(days.length,7);
    assert.equal(days[0].weekday,'四');
    assert.equal(days[1].date,'2027-01-01');
    assert.equal(days[1].weekday,'五');
    assert.equal(days[6].start,date('2027-01-06'));
    assert.equal(week.dates(date('2100-12-29'),offset).length,2);
    assert.equal(week.dates(date('2100-12-31'),offset).length,0);
  }
});

test('同一目标按分钟合计各段，空白夜不排名，并列夜均保留，按最高点回看', () => {
  const book = fresh(), week = env.createWeekPlanner(clock,book);
  const nights = week.dates(night,480).map(({start,...day},d)=>({
    ...day,start,samples:Array.from({length:1441},(_,i)=>({
      ms:start+clock.minute*i, sun:-20, moon:10, az:180,
      alt:d<2 && [2,3,4,700,701].includes(i) ? i===701 ? 60 : 35 : d===2 && i===10 ? 80 : 0
    }))
  }));
  const { rows, count, longest, ties } = week.summary(nights,sirius,criteria);
  assert.equal(count,3);
  assert.equal(longest,5);
  assert.equal(ties,2);
  assert.equal(rows[0].best.peak,701);
  assert.equal(rows[0].intervals.length,2);
  assert.equal(rows[2].minutes,1);
  assert.equal(rows[3].best,null);
  assert.equal(book.calendar(rows).match(/BEGIN:VEVENT/g).length,5);
  const dark = {...criteria,moonless:true};
  assert.equal(week.summary(nights,sirius,dark).ties,0);
  assert.equal(week.summary(nights,moon,dark).count,3);
  assert.equal(week.summary(nights,sun,criteria).count,0);
});

test('北京七夜结果与逐晚星历及逐分钟筛选相符', () => {
  const book = fresh(), week = env.createWeekPlanner(clock,book);
  const nights = week.dates(night,480).map(day=>({
    ...day, samples:planner.compute(day.start,site,sirius).samples
  }));
  const result = week.summary(nights,sirius,{...criteria,moonless:true});
  for (const [index,row] of result.rows.entries()) {
    const eligible = nights[index].samples.slice(0,1440).filter(s=>s.alt>=25 && s.sun<=-18 && s.moon<0);
    assert.equal(row.minutes,eligible.length);
    if (eligible.length) assert.equal(row.best.altitude,Math.max(...eligible.map(s=>s.alt)));
  }
  assert.equal(result.count,2);
  assert.equal(result.longest,140);
  assert.equal(result.rows.at(-1).best.best,clock.instant('2026-12-31','00:24',480));
  assert.equal(week.summary(nights,sirius,criteria).ties,7);
});
