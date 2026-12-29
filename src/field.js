'use strict';

// Compact controls send the same actions as the full observing panel. This
// keeps the selected site, clock, target and journal in a single state.
function connectField({ $, chart, clock }) {
  const dock = $('field-dock');
  const facing = $('facing');
  const root = document.documentElement;
  const canvas = $('sky');
  let target, scrollY = 0;
  const actions = [...dock.querySelectorAll('[data-action]')];
  for (const button of actions) button.onclick = () => $(button.dataset.action).click();

  function update(star, site, ms, live, solarAltitude) {
    target = star;
    const { date, time } = clock.civil(ms,site.offset);
    $('field-clock').textContent = site.name + ' · ' + time;
    $('field-clock').title = date + ' ' + clock.zone(site.offset) + ' · 地点与时间';
    $('field-now').textContent = live ? '实时' : '回到现在';
    $('field-now').setAttribute('aria-pressed', live);
    $('field-name').textContent = star.alias || star.name;
    $('field-height').textContent = '高度 ' + $('altitude').textContent;
    const bearing = star.az === null ? '无方位角' : clock.direction(star.az) + '方 ' + $('bearing').textContent;
    const status = star.alt < 0 ? '地平线下' : clock.light(solarAltitude);
    $('field-bearing').textContent = date + ' · ' + bearing + ' · ' + (star.body === 'Sun' ? '请勿直视' : status);
    $('field-height').classList.toggle('below',star.alt < 0);
    $('field-plan').textContent = star.body === 'Sun' ? '日照曲线' : '今夜观测';
    for (const b of actions) b.disabled = $(b.dataset.action).disabled;
    if (!dock.hidden && facing.value === 'target' && target.az !== null) chart.face(target.az, true);
  }
  function open() {
    if (!dock.hidden || $('observing').hidden) return;
    scrollY = window.scrollY;
    dock.hidden = false;
    document.body.classList.add('in-field');
    chart.reset();
    window.scrollTo(0,0);
    canvas.focus({preventScroll:true});
  }
  function close() {
    if (dock.hidden) return;
    dock.hidden = true;
    document.body.classList.remove('in-field');
    chart.reset();
    window.scrollTo(0,scrollY);
    $('field-enter').focus({preventScroll:true});
  }
  $('field-enter').onclick = open;
  $('field-exit').onclick = close;
  facing.onchange = () => {
    if (facing.value === 'target') {
      if (target.az !== null) chart.face(target.az, true);
    } else chart.face(+facing.value);
    canvas.focus({preventScroll:true});
  };
  canvas.addEventListener('skyrotate', () => { facing.value = 'custom' });
  canvas.addEventListener('skyreset', () => { facing.value = '180' });

  const red = $('red-mode');
  const level = $('red-level');
  const limit = $('mag-limit');
  red.onchange = () => {
    root.classList.toggle('red-sky',red.checked);
    $('red-control').hidden = !red.checked;
    if (red.checked && !$('options').hidden) $('options').scrollTop = $('options').scrollHeight;
    $('field-red').setAttribute('aria-pressed',red.checked);
    $('field-red').textContent = red.checked ? '彩色' : '红光';
  };
  $('field-red').onclick = () => red.click();
  level.oninput = () => {
    root.style.setProperty('--red-brightness',level.value + '%');
    $('red-value').textContent = level.value + '%';
    level.setAttribute('aria-valuetext',$('red-value').textContent);
  };
  limit.oninput = () => {
    const all = limit.value === limit.max;
    $('mag-label').textContent = all ? '全部' : limit.value + ' 等';
    limit.setAttribute('aria-valuetext',$('mag-label').textContent);
    chart.limitMagnitude(all ? Infinity : Number(limit.value));
  };
  limit.oninput();
  level.oninput();
  red.onchange();
  return { open, close, update, get active() { return !dock.hidden } };
}
