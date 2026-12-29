'use strict';

// A night runs from local noon to the next noon. One-minute samples match
// the sky clock. Keep the filtering separate so changes need no ephemeris.
function createPlanner(astro, clock) {
  function noon(ms, offset) {
    const { date } = clock.civil(ms - 12 * clock.hour, offset);
    return clock.instant(date, '12:00', offset);
  }
  function compute(start, site, star) {
    const obs = clock.observer(site);
    const direction = clock.vector(star.ra, star.dec);
    const samples = [];
    for (let i = 0; i <= 1440; i++) {
      const ms = start + i * clock.minute;
      const time = astro.MakeTime(new Date(ms));
      const basis = astro.Rotation_EQJ_HOR(time, obs).rot;
      const target = clock.project(direction, basis);
      function elevation(body) {
        const eq = astro.Equator(body, time, obs, true, true);
        return astro.Horizon(time, obs, eq.ra, eq.dec).altitude;
      }
      samples.push({ ms, alt: target.alt, az: target.az, sun: elevation('Sun'), moon: elevation('Moon') });
    }
    function riseSet(body, sign) {
      const event = astro.SearchRiseSet(body, obs, sign, new Date(start), 1);
      return event && event.date.getTime() < start + clock.day ? event.date.getTime() : null;
    }
    return { start, samples, sunset: riseSet('Sun', -1), sunrise: riseSet('Sun', 1),
      moonrise: riseSet('Moon', 1), moonset: riseSet('Moon', -1) };
  }
  function windows(samples, minimum, moonless) {
    const result = [];
    let segment;
    for (const [i, sample] of samples.entries()) {
      if (i >= 1440) break;
      if (sample.sun > -18 || sample.alt < minimum || (moonless && sample.moon >= 0)) {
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

function connectPlan({ $, clock, planner, getState, setTime }) {
  let state, plan, marks;
  const dialog = $('plan');
  const svg = $('track');
  const time = ms => {
    if (ms === null) return '—';
    const local = clock.civil(ms, state.site.offset);
    const next = local.date !== clock.civil(plan.start, state.site.offset).date;
    return (next ? '次日 ' : '') + local.time;
  };
  function path(field) {
    const points = [];
    for (let i = 0; i <= 1440; i += 5) {
      points.push((i === 0 ? 'M' : 'L') + i + ' ' + (90 - plan.samples[i][field]).toFixed(2));
    }
    return points.join(' ');
  }
  function draw() {
    $('star-path').setAttribute('d', path('alt'));
    $('moon-path').setAttribute('d', path('moon'));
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
    $('sample-moon').textContent = point.moon.toFixed(1) + '°';
    $('sample-light').textContent = clock.light(point.sun);
    const phase = planner.phase(point.ms);
    $('lunar').textContent = phase.name + ' · 照亮 ' + (phase.fraction*100).toFixed(0) + '%';
    // Schematic (waxing right, waning left), independent of parallactic angle.
    const f = phase.fraction;
    $('lunar-disc').setAttribute('d', 'M20 2 A18 18 0 0 1 20 38 A' +
      Math.abs(18*(2*f-1)) + ' 18 0 0 ' + (f >= .5 ? 1 : 0) + ' 20 2Z');
    $('lunar-disc').setAttribute('transform', phase.waxing ? '' : 'translate(40,0) scale(-1,1)');
  }

  function filter() {
    const min = +$('min-alt').value;
    const noMoon = $('moon-free').checked;
    marks = planner.windows(plan.samples, min, noMoon);
    $('band-path').setAttribute('d', marks.map(m =>
      'M' + m.first + ' 86H' + (m.last + 1) + 'V90H' + m.first + 'Z').join(' '));
    $('windows').replaceChildren();
    if (!marks.length) {
      const dark = plan.samples.slice(0,1440).filter(s => s.sun <= -18);
      $('windows').textContent = !dark.length ? '这一天太阳未降至 −18°，没有天文夜。' :
        !dark.some(s => s.alt >= min) ? '天文夜内目标未达到所选高度。' : '目标符合高度时，月心一直在地平线上。';
      return;
    }
    for (const m of marks) {
      const button = document.createElement('button');
      const peak = document.createElement('span');
      const at = i => time(plan.samples[i].ms);
      button.textContent = at(m.first) + ' – ' + at(m.last);
      peak.textContent = '最高 ' + at(m.peak) + '  ' + Math.round(plan.samples[m.peak].alt) + '°';
      button.append(peak);
      button.onclick = () => cursor(m.peak);
      $('windows').append(button);
    }
  }
  function load(start, preview) {
    plan = planner.compute(start, state.site, state.target);
    const [lo, hi] = clock.bounds(state.site.offset);
    $('previous-night').disabled = start - clock.day < lo;
    $('next-night').disabled = start + 2*clock.day - clock.minute > hi;
    $('night-date').textContent = clock.civil(start, state.site.offset).date + ' 晚';
    $('night-site').textContent = state.site.name + ' · ' + clock.zone(state.site.offset);
    $('night-star').textContent = state.target.alias || state.target.name;
    for (const id of ['sunset', 'sunrise', 'moonrise', 'moonset']) $(id).textContent = time(plan[id]);
    draw();
    filter();
    cursor(preview ?? marks[0]?.peak ?? 720);
  }
  $('night-plan').onclick = () => {
    state = getState();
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
  $('min-alt').onchange = $('moon-free').onchange = filter;
  $('plan-minute').oninput = () => cursor(+$('plan-minute').value);
  svg.onclick = event => {
    const box = svg.getBoundingClientRect();
    cursor(Math.max(0,Math.min(1439, Math.round(1440*(event.clientX-box.left)/box.width))));
  };
  $('jump-time').onclick = () => {
    dialog.close();
    setTime(plan.samples[+$('plan-minute').value].ms);
  };
}
