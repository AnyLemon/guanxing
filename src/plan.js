'use strict';

// A night runs from local noon to the next noon. One-minute samples match
// the sky clock. Keep the filtering separate so changes need no ephemeris.
function createPlanner(astro, clock) {
  function noon(ms, offset) {
    const { date } = clock.civil(ms - 12 * clock.hour, offset);
    return clock.instant(date, '12:00', offset);
  }
  let cache;
  function night(start, site) {
    const key = [start, site.lat, site.lon].join('/');
    if (key === cache?.key) return cache;
    const obs = clock.observer(site);
    const frames = [];
    for (let i = 0; i <= 1440; i++) {
      const ms = start + i * clock.minute;
      const time = astro.MakeTime(new Date(ms));
      frames.push({ ms, time, Sun:clock.bodyDirection('Sun', time, obs), Moon:clock.bodyDirection('Moon', time, obs) });
    }
    function riseSet(body, sign) {
      const event = astro.SearchRiseSet(body, obs, sign, new Date(start), 1);
      return event && event.date.getTime() < start + clock.day ? event.date.getTime() : null;
    }
    const events = { sunset: riseSet('Sun', -1), sunrise: riseSet('Sun', 1),
      moonrise: riseSet('Moon', 1), moonset: riseSet('Moon', -1) };
    cache = { key, obs, frames, events };
    return cache;
  }
  function compute(start, site, star) {
    const { frames, obs, events } = night(start, site);
    const vector = star.body ? null : clock.vector(star.ra, star.dec);
    const samples = frames.map(frame => {
      // Reuse the same minute's Moon and Sun, never freeze a planet at noon.
      const target = star.body
        ? frame[star.body] ??= clock.bodyDirection(star.body, frame.time, obs)
        : clock.project(vector, frame.basis ??= astro.Rotation_EQJ_HOR(frame.time, obs).rot);
      return { ms:frame.ms, alt:target.alt, az:target.az, sun:frame.Sun.alt, moon:frame.Moon.alt };
    });
    return { start, samples, ...events };
  }
  function windows(samples, minimum, moonless, maxSun = -18) {
    const result = [];
    let segment;
    for (const [i, sample] of samples.entries()) {
      if (i >= 1440) break;
      if (sample.sun > maxSun || sample.alt < minimum || (moonless && sample.moon >= 0)) {
        segment = null;
        continue;
      }
      if (!segment) {
        segment = { first: i, peak: i, last: i };
        result.push(segment);
      }
      segment.last = i;
      if (sample.alt > samples[segment.peak].alt) segment.peak = i;
    }
    return result;
  }
  function phase(ms) {
    const date = new Date(ms);
    const angle = astro.MoonPhase(date);
    const fraction = astro.Illumination('Moon', date).phase_fraction;
    const name = angle < 8 || angle > 352 ? '近新月' : angle < 85 ? '蛾眉月' :
      angle <= 95 ? '上弦前后' : angle < 172 ? '盈凸月' : angle <= 188 ? '近满月' :
      angle < 265 ? '亏凸月' : angle <= 275 ? '下弦前后' : '残月';
    return { name, fraction, waxing:angle < 180 };
  }
  return { noon, compute, windows, phase };
}

function drawLunarDisc(path, {fraction:f, waxing}) {
  path.setAttribute('d', 'M20 2 A18 18 0 0 1 20 38 A' +
    Math.abs(18*(2*f-1)) + ' 18 0 0 ' + (f >= .5 ? 1 : 0) + ' 20 2Z');
  path.setAttribute('transform', waxing ? '' : 'translate(40,0) scale(-1,1)');
}

function connectPlan({ $, clock, planner, schedule, getState, jump, savePlan, downloadBlob }) {
  let state, plan, marks, mode, original;
  const dialog = $('plan');
  const svg = $('track');
  const time = ms => {
    if (ms === null) return '—';
    const local = clock.civil(ms, state.site.offset);
    const next = local.date !== clock.civil(plan.start, state.site.offset).date;
    return (next ? '次日 ' : '') + local.time;
  };
  const compare = connectSchedule({
    $, schedule, clock, downloadBlob, time,
    preview: (star, peak) => {
      state.target = star;
      mode = 'single';
      load(plan.start, peak);
      $('plan-minute').focus({preventScroll:true});
      dialog.scrollTop = 0;
    }
  });
  const week = connectWeek({
    $, clock, planner, schedule, downloadBlob,
    preview: (start, peak) => {
      week.close();
      mode = 'single';
      load(start,peak);
      $('plan-minute').focus({preventScroll:true});
      dialog.scrollTop = 0;
    }
  });
  dialog.addEventListener('close', () => { if (!dialog.open) week.close() });
  function path(field) {
    const points = [];
    for (let i = 0; i <= 1440; i += 5) {
      points.push((i === 0 ? 'M' : 'L') + i + ' ' + (90 - plan.samples[i][field]).toFixed(2));
    }
    return points.join(' ');
  }
  function draw() {
    $('star-path').setAttribute('d', path('alt'));
    $('moon-path').setAttribute('d', path(state.target.body === 'Moon' ? 'sun' : 'moon'));
    // Show each interval of astronomical night, including polar nights.
    let dark = '';
    for (const item of planner.windows(plan.samples, -90, false)) {
      dark += 'M' + item.first + ' 0H' + (item.last+1) + 'V90H' + item.first + 'Z';
    }
    $('dark-path').setAttribute('d', dark);
  }
  function cursor(index) {
    const point = plan.samples[index];
    $('plan-minute').value = index;
    $('plan-minute').setAttribute('aria-valuetext', time(point.ms));
    $('cursor').setAttribute('x1', index);
    $('cursor').setAttribute('x2', index);
    $('sample-time').textContent = time(point.ms);
    $('sample-star').textContent = point.alt.toFixed(1) + '°';
    $('sample-moon').textContent = (state.target.body === 'Moon' ? point.sun : point.moon).toFixed(1) + '°';
    $('sample-light').textContent = clock.light(point.sun);
    const phase = planner.phase(point.ms);
    $('lunar').textContent = phase.name + ' · 照亮 ' + (phase.fraction*100).toFixed(0) + '%';
    // Schematic (waxing right, waning left), independent of parallactic angle.
    drawLunarDisc($('lunar-disc'),phase);
  }

  function filter() {
    const min = +$('min-alt').value;
    const limit = +$('max-sun').value;
    const filters = { minimum:min, maxSun:limit, moonless:$('moon-free').checked };
    if (mode === 'week') return week.show(plan,state,filters);
    if (mode === 'compare') {
      compare.show(plan.start, state.site, original, filters);
      return;
    }
    const noMoon = $('moon-free').checked && state.target.body !== 'Moon';
    const solar = state.target.body === 'Sun';
    marks = solar ? [] : planner.windows(plan.samples, min, noMoon, limit);
    $('band-path').setAttribute('d', marks.map(m =>
      'M' + m.first + ' 86H' + (m.last + 1) + 'V90H' + m.first + 'Z').join(' '));
    $('windows').replaceChildren();
    if (solar) {
      $('windows').textContent = '太阳位置仅作昼夜参考。请勿直视太阳或通过未配专用太阳滤镜的光学设备观看太阳。';
      return;
    }
    if (!marks.length) {
      const dark = plan.samples.slice(0,1440).filter(s => s.sun <= limit);
      $('windows').textContent = !dark.length ? '这一天太阳未降至所选高度。' :
        !dark.some(s => s.alt >= min) ? '符合天光条件时，目标未达到所选高度。' : '目标符合高度时，月心一直在地平线上。';
      return;
    }
    for (const m of marks) {
      const button = document.createElement('button');
      const peak = document.createElement('span');
      const at = i => time(plan.samples[i].ms);
      button.textContent = at(m.first) + ' – ' + at(m.last);
      peak.textContent = '最高 ' + at(m.peak) + '  ' + plan.samples[m.peak].alt.toFixed(1) + '°';
      button.append(peak);
      button.onclick = () => cursor(m.peak);
      $('windows').append(button);
    }
  }
  function load(start, preview) {
    configure();
    plan = planner.compute(start, state.site, state.target);
    const [lo, hi] = clock.bounds(state.site.offset);
    $('previous-night').disabled = start - clock.day < lo;
    $('next-night').disabled = start + 2*clock.day - clock.minute > hi;
    $('night-date').textContent = clock.civil(start, state.site.offset).date + (mode === 'week' ? ' 起' : ' 晚');
    $('night-site').textContent = state.site.name + ' · ' + clock.zone(state.site.offset);
    $('night-star').textContent = state.target.alias || state.target.name;
    for (const id of ['sunset', 'sunrise', 'moonrise', 'moonset']) $(id).textContent = time(plan[id]);
    if (mode === 'single') draw();
    filter();
    if (mode === 'single') cursor(preview ?? marks[0]?.peak ?? 720);
  }
  function configure() {
    const lunar = state.target.body === 'Moon', solar = state.target.body === 'Sun';
    const comparing = mode === 'compare', weekly = mode === 'week';
    const reference = lunar ? '太阳' : '月亮';
    dialog.classList.toggle('comparing', comparing);
    dialog.classList.toggle('weekly', weekly);
    $('week').hidden = !weekly;
    $('week-mode').hidden = solar || comparing;
    $('week-mode').setAttribute('aria-pressed',weekly);
    $('week-mode').textContent = weekly ? '单晚曲线' : '七夜对比';
    $('compare-mode').hidden = weekly;
    $('comparison').hidden = !comparing;
    $('compare-mode').setAttribute('aria-pressed', comparing);
    $('compare-mode').textContent = comparing ? '单个目标' : '多目标对比';
    $('plan-title').textContent = comparing ? '整晚对比' : weekly ? '七夜对比' : solar ? '日照曲线' : '今夜观测';
    $('reference-name').textContent = reference;
    $('track').setAttribute('aria-label', '从正午到次日正午的' + (state.target.alias || state.target.name) + '和' + reference + '高度图');
    $('plan-hint').textContent = '虚线为' + reference + '。' + (solar ? '' : '点绿色时段可预览目标最高的一分钟。');
    $('night-filters').hidden = solar && !comparing;
    $('lunar-filter').hidden = lunar && !comparing;
    $('save-plan').hidden = solar;
  }
  $('compare-mode').onclick = () => {
    mode = mode === 'compare' ? 'single' : 'compare';
    if (mode === 'compare') {
      configure();
      filter();
    } else load(plan.start, +$('plan-minute').value);
    dialog.scrollTop = 0;
  };
  $('week-mode').onclick = () => {
    if (mode === 'week') {
      week.close();
      mode = 'single';
      load(plan.start, +$('plan-minute').value);
    } else {
      mode = 'week';
      configure();
      $('night-date').textContent = clock.civil(plan.start, state.site.offset).date + ' 起';
      filter();
    }
    dialog.scrollTop = 0;
  };
  $('night-plan').onclick = () => {
    state = getState();
    original = state.target;
    mode = 'single';
    compare.reset();
    const [lo, hi] = clock.bounds(state.site.offset);
    // Clamp only at the two outer dates, where a complete night won't fit.
    const first = lo + 12*clock.hour, last = hi + clock.minute - 36*clock.hour;
    const start = Math.min(last, Math.max(first, planner.noon(state.ms, state.site.offset)));
    const index = Math.round((state.ms - start)/clock.minute);
    load(start, index >= 0 && index < 1440 ? index : undefined);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  $('previous-night').onclick = () => load(plan.start - clock.day);
  $('next-night').onclick = () => load(plan.start + clock.day);
  $('min-alt').onchange = $('max-sun').onchange = $('moon-free').onchange = filter;
  $('plan-minute').oninput = () => cursor(+$('plan-minute').value);
  svg.onclick = event => {
    const box = svg.getBoundingClientRect();
    cursor(Math.max(0,Math.min(1439, Math.round(1440*(event.clientX-box.left)/box.width))));
  };
  $('jump-time').onclick = () => {
    dialog.close();
    jump(state.target, plan.samples[+$('plan-minute').value].ms);
  };
  $('save-plan').onclick = () => savePlan({ ...state, ms:plan.samples[+$('plan-minute').value].ms });
}
