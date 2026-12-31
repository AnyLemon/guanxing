const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const astro = require('../vendor/astronomy.browser.min.js');
const env = {Date};
for (const f of ['observer','plan','lunar']) {
  runInNewContext(readFileSync(join(__dirname,'../src',f+'.js'),'utf8'),env);
}
const clock = env.createObserverTools(astro);
const planner = env.createPlanner(astro,clock);
const months = env.createLunarMonths(astro,clock,planner);

test('2024 年 4 月各月相与美国海军天文台的 UTC 分钟表相差不超过 1 分钟',()=>{
  // https://aa.usno.navy.mil/api/moon/phases/year?year=2024
  const april = months.build(2024,4,0,0);
  const reference = [['下弦',2,'03:15'],['朔',8,'18:21'],['上弦',15,'19:13'],['望',23,'23:49']];
  assert.equal(april.column,0);
  assert.equal(april.events.length,4);
  for (const [i,[label,day,time]] of reference.entries()) {
    const event = april.events[i];
    assert.equal(event.label,label);
    const expected = clock.instant('2024-04-'+String(day).padStart(2,'0'),time,0);
    assert(Math.abs(event.ms-expected)<=clock.minute);
    assert.equal(april.days[day-1].event,event);
  }
});

test('当地日期格沿用原钟点，事件独立换算时区，跨月不丢失、不重复',()=>{
  const beijing = months.build(2024,4,480,1370);
  const date = beijing.days[8];
  assert.equal(date.event.name,'朔（新月）');
  assert.equal(date.event.time,'02:21');
  assert.equal(clock.civil(date.ms,480).time,'22:50');
  assert.equal(date.phase.fraction,planner.phase(date.ms).fraction);
  const events = [4,5].flatMap(m=>months.build(2024,m,-720,0).events);
  const firstMay = events.find(ev=>ev.ms===months.build(2024,5,0,0).events[0].ms);
  assert.equal(firstMay.date,'2024-04-30');
  assert.equal(new Set(events.map(e=>e.ms)).size,events.length);
  assert.equal(months.build(2024,5,480,0).events.length,5);
});

test('日历按公历闰年、半小时及四分之一小时时区和观测日期上下限取值',()=>{
  for (const offset of [-720,330,345,840]) {
    for (const [y,m,n] of [[1900,1,31],[1900,2,28],[2000,2,29],[2024,2,29],[2100,2,28],[2100,12,31]]) {
      const data = months.build(y,m,offset,1439);
      assert.equal(data.days.length,n);
      for (const day of data.days) {
        assert.equal(clock.civil(day.ms,offset).time,'23:59');
        assert(day.phase.fraction>=0 && day.phase.fraction<=1);
        const [min,max] = clock.bounds(offset);
        assert(day.ms>=min && day.ms<=max);
      }
      for (const event of data.events) assert.equal(data.days[event.day-1].date,event.date);
    }
  }
  for (const input of [[1899,12,0,0],[2101,1,0,0],[2020,13,0,0],[2020,2,1,1],[2000,2,0,1440]]) {
    assert.throws(()=>months.build(...input),/范围/);
  }
});

test('接近午夜的事件按四舍五入后的显示时刻归月',()=>{
  const event = {time:{date:new Date('2024-03-31T23:59:40Z')},quarter:0};
  const other = {time:{date:new Date('2024-05-01T00:00:00Z')},quarter:1};
  const model = env.createLunarMonths({SearchMoonQuarter:()=>event,NextMoonQuarter:()=>other},clock,planner);
  assert.equal(model.build(2024,3,0,0).events.length,0);
  assert.equal(model.build(2024,4,0,0).events[0].time,'00:00');
});
