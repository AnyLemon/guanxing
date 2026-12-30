'use strict';

// Keep at most seven nights of minute samples. Filtering, ranking and
// calendar export all consume the same intervals as the single-night view.
function createWeekPlanner(clock, schedule) {
  function dates(start, offset) {
    const [,max] = clock.bounds(offset);
    const dates = [];
    for (let ms=start; dates.length<7 && ms+clock.day-clock.minute<=max; ms+=clock.day) {
      const date = clock.civil(ms,offset).date;
      const weekday = '日一二三四五六'[new Date(ms+offset*clock.minute).getUTCDay()];
      dates.push({ start:ms, date, weekday });
    }
    return dates;
  }

  function summary(nights, target, criteria) {
    const rows = nights.map(({start,date,weekday,samples}) => {
      const row = schedule.row(target,samples,criteria);
      const minutes = row.intervals.reduce((sum,s) => sum+s.last+1-s.first,0);
      const best = row.intervals.reduce((a,b) => !a || a.altitude<b.altitude ? b : a,null);
      return { ...row, start, date, weekday, minutes, best };
    });
    const available = rows.filter(r=>r.minutes);
    const longest = Math.max(0,...available.map(r=>r.minutes));
    return { rows, count:available.length, longest, ties:available.filter(r=>r.minutes===longest).length };
  }
  return { dates, summary };
}

function connectWeek({ $, clock, planner, schedule, downloadBlob, preview }) {
  const week = createWeekPlanner(clock,schedule);
  const list = $('week-rows'), status = $('week-summary'), button = $('week-calendar');
  let target, site, nights, criteria, ready, frame;
  const durationText = m => m<60 ? m+' 分' : Math.floor(m/60)+' 小时'+(m%60 ? ' '+m%60+' 分' : '');
  function rowView(row) {
    const item = document.createElement('button');
    const day = document.createElement('strong'), detail = document.createElement('span');
    const duration = document.createElement('span'), ribbon = document.createElement('span');
    day.textContent = row.date.slice(5)+' 周'+row.weekday;
    if (row.best) {
      const peak = clock.civil(row.best.best,site.offset);
      detail.textContent = '最高 '+(peak.date===row.date ? '' : '次日 ')+peak.time+' · '+row.best.altitude.toFixed(1)+'°';
      duration.textContent = durationText(row.minutes);
      if (row.minutes===ready.longest) item.className = 'longest';
    } else {
      detail.textContent = '没有符合条件的时段';
    }
    duration.className = 'week-duration';
    ribbon.className = 'ribbon';
    ribbon.setAttribute('aria-hidden','true');
    for (const interval of row.intervals) {
      const bar = document.createElement('span');
      bar.style.left = interval.first/14.4+'%';
      bar.style.width = (interval.last+1-interval.first)/14.4+'%';
      ribbon.append(bar);
    }
    item.append(day,detail,duration,ribbon);
    item.setAttribute('aria-label',[row.date,'周'+row.weekday,detail.textContent,duration.textContent,
      item.className ? '合计最长' : '','查看当晚曲线'].filter(Boolean).join('，'));
    item.onclick = () => preview(row.start,row.best?.peak);
    return item;
  }
  function render() {
    ready = week.summary(nights,target,criteria);
    const best = ready.rows.find(r=>r.minutes && r.minutes===ready.longest);
    const total = ready.rows.reduce((n,r)=>n+r.intervals.length,0);
    const range = nights.length<7 ? '（已到日期上限）' : '';
    const name = target.alias || target.name;
    const span = nights.length+' 晚';
    const note = !best ? '没有符合条件的时段，可调整筛选条件' :
      ready.ties===nights.length ? '每晚均为 '+durationText(best.minutes) :
      ready.count+' 晚符合 · '+(ready.ties>1 ? ready.ties+' 晚并列' : best.date.slice(5)+' ')+
        '最长 '+durationText(best.minutes);
    status.textContent = name+' · 共 '+span+range+' · '+note;
    button.disabled = !total;
    button.textContent = total ? '下载日历 · '+total+' 个时段' : '没有可导出的时段';
    list.replaceChildren(...ready.rows.map(rowView));
    list.setAttribute('aria-busy','false');
  }
  function calculate() {
    const next = nights.find(n=>!n.samples);
    if (!next) return render();
    status.textContent = '正在计算'+(target.alias || target.name)+' · '+(nights.indexOf(next)+1)+' / '+nights.length+' 晚';
    frame = requestAnimationFrame(() => {
      next.samples = planner.compute(next.start,site,target).samples;
      calculate();
    });
  }
  function show(plan, state, filters) {
    cancelAnimationFrame(frame);
    const previous = target===state.target && site===state.site ? nights : [];
    ({ target, site } = state);
    criteria = filters;
    nights = week.dates(plan.start,site.offset);
    for (const n of nights) {
      n.samples = n.start===plan.start ? plan.samples : previous.find(p=>p.start===n.start)?.samples;
    }
    ready = null;
    button.disabled = true;
    button.textContent = '正在计算…';
    list.setAttribute('aria-busy','true');
    list.replaceChildren();
    calculate();
  }
  function close() {
    cancelAnimationFrame(frame);
    target = site = nights = ready = null;
    list.replaceChildren();
  }
  button.onclick = () => {
    if (!ready?.count) return;
    const file = new Blob([schedule.calendar(ready.rows)],{type:'text/calendar;charset=utf-8'});
    downloadBlob(file,'观星多夜-'+nights[0].date+'.ics');
  };
  return { show, close };
}
