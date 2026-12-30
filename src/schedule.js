'use strict';

// Keep comparison choices separate from stored favorites and observations.
// A figure maps to its default star. An area uses its suggested first figure.
function createSchedule(catalog, collection, clock, planner) {
  const added = new Set(), excluded = new Set();
  const name = s => s.alias || s.name;
  const eligible = s => !!s && s.body !== 'Sun';
  const targetOf = entry => entry.kind === 'area' ? catalog.byId.get(entry.start).main : entry.main;
  function reset() {
    added.clear();
    excluded.clear();
  }
  function toggle(star, on) {
    if (!eligible(star)) return;
    (on ? excluded : added).delete(star);
    (on ? added : excluded).add(star);
  }
  function targets(start, original) {
    const all = new Set([original]);
    for (const id of collection.favorites) all.add(targetOf(catalog.byId.get(id)));
    for (const entry of collection.entries.values()) {
      if (entry.result === 'planned' && entry.ms >= start && entry.ms < start + clock.day) {
        all.add(catalog.targets.get(entry.target));
      }
    }
    for (const star of added) all.add(star);
    return [...all].filter(s => eligible(s) && !excluded.has(s));
  }
  function candidates(query, selected) {
    const options = query ? catalog.search(query).map(r => r.star || targetOf(r.entry)) :
      ['body:Moon','body:Jupiter','body:Venus','hip:32349','hip:11767','hip:91262','body:Saturn','body:Mars']
        .map(key => catalog.targets.get(key));
    return [...new Set(options)].filter(s => eligible(s) && !selected.includes(s));
  }
  function row(star, samples, { minimum, moonless, maxSun }) {
    const intervals = eligible(star) ? planner.windows(samples, minimum, moonless && star.body !== 'Moon', maxSun)
      .map(({first,last,peak}) => ({
        first, last, peak, start:samples[first].ms, end:samples[last].ms + clock.minute,
        best:samples[peak].ms, altitude:samples[peak].alt, azimuth:samples[peak].az
      })) : [];
    return { star, intervals, name:name(star) };
  }
  function compare(start, site, selected, criteria) {
    const rows = selected.filter(eligible).map(star =>
      row(star, planner.compute(start,site,star).samples, criteria));
    // Empty rows stay visible after those with a usable interval.
    return rows.sort((a,b) => (a.intervals[0]?.first ?? 1440) - (b.intervals[0]?.first ?? 1440));
  }

  // RFC 5545 TEXT and content lines. Count UTF-8 octets, including the
  // continuation space. Never split a code point between physical lines.
  const escapeText = value => value.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
  const utc = ms => new Date(ms).toISOString().slice(0,19).replace(/[-:]/g,'') + 'Z';
  function fold(line) {
    const encoder = new TextEncoder();
    if (encoder.encode(line).length <= 75) return line;
    let result = '', length = 0;
    for (const c of line) {
      const size = encoder.encode(c).length;
      if (length + size > 75) {
        result += '\r\n ';
        length = 1;
      }
      result += c;
      length += size;
    }
    return result;
  }
  function calendar(rows, now = Date.now()) {
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Guanxing//Night Planner//ZH','CALSCALE:GREGORIAN'];
    const stamp = utc(now);
    for (const { star, name, intervals } of rows) {
      if (!eligible(star)) continue;
      for (const slot of intervals) {
        const peak = new Date(slot.best).toISOString().slice(0,16).replace('T',' ');
        const start = utc(slot.start), end = utc(slot.end);
        const key = star.key.replace(':','-');
        const note = '最高点 ' + peak + ' UTC · 高度 ' + slot.altitude.toFixed(1) + '° · ' +
          (slot.azimuth === null ? '天顶' : clock.direction(slot.azimuth) + '方') + '。实际可见度受天气和遮挡影响。';
        lines.push('BEGIN:VEVENT', 'UID:' + key + '-' + start + '-' + end + '@guanxing.local',
          'DTSTAMP:' + stamp, 'DTSTART:' + start, 'DTEND:' + end, 'CLASS:PRIVATE', 'TRANSP:TRANSPARENT',
          'SUMMARY:' + escapeText('观星 · ' + name), 'DESCRIPTION:' + escapeText(note), 'END:VEVENT');
      }
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  return { reset, toggle, targets, candidates, row, compare, calendar };
}

function connectSchedule({ $, schedule, clock, downloadBlob, time, preview }) {
  const input = $('compare-query');
  let start, site, original, criteria, selected, rows;

  function element(tag, label = '') {
    const el = document.createElement(tag);
    el.textContent = label;
    return el;
  }
  function suggest() {
    const query = input.value.trim();
    const choices = schedule.candidates(query, selected);
    const options = $('suggestions');
    options.replaceChildren();
    for (const star of choices.slice(0,query ? 8 : 4)) {
      const label = star.alias || star.name;
      const button = element('button', '＋' + label);
      button.title = star.label;
      button.setAttribute('aria-label', '添加' + label + (star.hip ? ' HIP ' + star.hip : ''));
      button.onclick = () => {
        schedule.toggle(star, true);
        input.value = '';
        render();
        input.focus({ preventScroll:true });
      };
      options.append(button);
    }
    if (query && !choices.length) options.append('没有可添加的匹配项，试试星名或 HIP 编号。');
  }
  input.oninput = suggest;
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && input.value.trim()) {
      event.preventDefault();
      $('suggestions').querySelector('button')?.click();
    } else if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      input.value = '';
      suggest();
    }
  };
  function rowView({ name, star, intervals }, index) {
    const row = element('article');
    const head = element('div');
    head.className = 'compare-heading';
    const jump = element('button',name);
    jump.title = '预览' + name + '整晚曲线';
    const best = intervals.reduce((a,b) => !a || a.altitude < b.altitude ? b : a,null);
    jump.onclick = () => preview(star, best?.peak);
    head.append(jump);
    head.append(element('span',best ? '最高 ' + time(best.best) + ' · ' + best.altitude.toFixed(1) + '°' : '没有符合条件的时段'));
    const remove = element('button','×');
    remove.title = '移出' + name;
    remove.setAttribute('aria-label',remove.title);
    remove.onclick = () => {
      schedule.toggle(star, false);
      render();
      const neighbor = $('timetable').children[Math.min(index,rows.length-1)];
      (neighbor?.querySelector('button') || input).focus({ preventScroll:true });
    };
    head.append(remove);
    const ribbon = element('div');
    ribbon.className = 'ribbon';
    ribbon.setAttribute('aria-hidden','true');
    const slots = element('div');
    slots.className = 'slots';
    for (const slot of intervals) {
      const bar = element('span');
      bar.style.left = slot.first/14.4 + '%';
      bar.style.width = (slot.last+1-slot.first)/14.4 + '%';
      ribbon.append(bar);
      const button = element('button',time(slot.start) + ' – ' + time(slot.end-clock.minute));
      button.title = '查看' + name + '在 ' + time(slot.best) + ' 的高度';
      button.onclick = () => preview(star,slot.peak);
      bar.title = button.title;
      bar.onclick = button.onclick;
      slots.append(button);
    }
    row.append(head,ribbon,slots);
    return row;
  }
  function render() {
    selected = schedule.targets(start, original);
    rows = schedule.compare(start, site, selected, criteria);
    suggest();
    $('timetable').replaceChildren(...rows.map(rowView));
    const count = rows.reduce((sum, row) => sum + row.intervals.length, 0);
    $('compare-summary').textContent = rows.length ? rows.length + ' 个目标 · 共 ' + count + ' 个时段' :
      '添加想看的目标，或还原列表。';
    $('calendar').disabled = !count;
    $('calendar').textContent = count ? '下载日历 · ' + count + ' 个时段' : '没有可导出的时段';
  }
  function reset() {
    schedule.reset();
    input.value = '';
  }
  $('restore-targets').onclick = () => { reset(); render() };
  $('compare-help').onclick = () => {
    $('compare-hint').hidden = !$('compare-hint').hidden;
    $('compare-help').setAttribute('aria-expanded', !$('compare-hint').hidden);
  };
  $('calendar').onclick = () => {
    const file = new Blob([schedule.calendar(rows)], { type:'text/calendar;charset=utf-8' });
    downloadBlob(file, '观星时段-' + clock.civil(start, site.offset).date + '.ics');
  };
  function show(date, place, star, filters) {
    start = date;
    site = place;
    original = star;
    criteria = filters;
    render();
  }
  return { show, reset };
}
