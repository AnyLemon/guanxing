'use strict';

function createLocalSky({ $, chart, clock, notify, showEntry, openLibrary, updateBookmark }) {
  const key = 'guanxing.site.v1';
  const staticLabel = $('sky').getAttribute('aria-label');
  let site = clock.cities[0], ms = 0, live = true, timer, active = false, target;
  let requestId = 0, editedTime = false, remembered = null;
  let suggested = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (clock.validSite(saved)) {
      site = clock.cities.find(c => c.lat === saved.lat && c.lon === saved.lon && c.offset === saved.offset) ||
        { lat: saved.lat, lon: saved.lon, offset: saved.offset, name: '自定义地点' };
      remembered = site;
    }
  } catch { /* Storage is optional. */ }

  const degrees = v => v == null ? '—' : v.toFixed(1).replace(/^-0\.0$/, '0.0') + '°';
  const now = () => Math.floor(Date.now()/clock.minute) * clock.minute;
  function showTarget() {
    const { alt, az, mag, name, alias } = target;
    const planet = target.body && !['Moon', 'Sun'].includes(target.body);
    $('target-name').textContent = planet ? name + ' · ' + target.aliases[0] :
      alias && target.figure.members.length > 1 ? alias + ' · ' + name : alias || name;
    $('body-fav').hidden = !target.body;
    $('target-info').title = target.body ? '查看日月五星' : '前往图鉴';
    $('night-plan').firstChild.textContent = target.body === 'Sun' ? '日照曲线' : '今夜观测';
    updateBookmark();
    const status = alt < 0 ? '地平线下 · 此刻不可见' :
      (az === null ? '天顶' : clock.direction(az) + '方') + (alt < 10 ? ' · 贴近地平线' : ' · 地平线上');
    $('target-status').textContent = status + (target.body === 'Sun' ? ' · 请勿直视' :
      target.body === 'Moon' ? ' · 照亮 ' + Math.round(target.fraction*100) + '%' : '');
    $('target-status').classList.toggle('below', alt < 0);
    $('bearing').textContent = degrees(az != null && az >= 359.95 ? 0 : az);
    $('altitude').textContent = degrees(alt);
    $('brightness').textContent = mag.toFixed(2);
    for (const button of $('high-stars').children) {
      button.setAttribute('aria-pressed', Number(button.dataset.hip) === target.hip);
    }
  }
  function select(star, keepView = false) {
    target = star;
    if (star.body && !$('show-bodies').checked) $('show-bodies').click();
    if (!active) return open();
    chart.select(star.figure, star, keepView);
    showTarget();
  }
  function listBright() {
    suggested = chart.brightStars.filter(s => s.alt >= 25).slice(0, 3);
    const old = document.activeElement?.dataset.hip;
    $('high-stars').replaceChildren(...suggested.map(s => {
      const button = document.createElement('button');
      button.dataset.hip = s.hip;
      const name = document.createElement('span');
      name.textContent = s.alias || s.name;
      const position = document.createElement('span');
      position.textContent = (s.az === null ? '天顶' : clock.direction(s.az)) + '  ' + degrees(s.alt);
      button.append(name, position);
      button.onclick = () => select(s);
      return button;
    }));
    if (old) Array.from($('high-stars').children).find(b => b.dataset.hip === old)?.focus({ preventScroll: true });
  }
  function refresh() {
    clearTimeout(timer);
    if (!active) return;
    if (live) ms = now();
    const [start, end] = clock.bounds(site.offset);
    ms = Math.max(start, Math.min(end, ms));
    const { date, time } = clock.civil(ms, site.offset);
    const sun = chart.setHorizon(ms, site);
    $('place').textContent = site.name;
    $('zone').textContent = clock.zone(site.offset);
    $('sky-date').textContent = date.replaceAll('-', ' / ');
    $('sky-time').textContent = time;
    $('sky-time').dateTime = new Date(ms).toISOString();
    $('scrub').value = (ms - clock.instant(date, '00:00', site.offset)) / clock.minute;
    $('scrub').setAttribute('aria-valuetext', time);
    $('earlier').disabled = ms <= start;
    $('later').disabled = ms >= end;
    $('now').setAttribute('aria-pressed', live);
    $('now').textContent = live ? '实时' : '回到现在';
    $('sky-light').textContent = clock.light(sun.alt) + ' · 太阳高度 ' + degrees(sun.alt) +
      (sun.alt >= 0 ? ' · 星点为示意' : '');
    listBright();
    if (!target) target = suggested[0] || chart.brightStars.find(s => s.alt >= 0);
    chart.select(target.figure, target, true);
    showTarget();
    if (live && !document.hidden) timer = setTimeout(refresh, clock.minute - Date.now()%clock.minute + 50);
  }
  function setTime(value) {
    live = false;
    ms = value;
    refresh();
  }
  function open() {
    if (active) return;
    active = true;
    $('details').hidden = true;
    $('observing').hidden = false;
    $('local-sky').setAttribute('aria-pressed', 'true');
    $('mansions').setAttribute('aria-pressed', 'false');
    $('enclosures').setAttribute('aria-pressed', 'false');
    $('sky').setAttribute('aria-label', '当地星空，复位后上北下南，左东右西。左右键调整一小时，数字零复位。');
    $('grid-label').textContent = '地平网格';
    $('bodies-layer').hidden = false;
    refresh();
  }
  function close() {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    $('details').hidden = false;
    $('observing').hidden = true;
    $('local-sky').setAttribute('aria-pressed', 'false');
    $('sky').setAttribute('aria-label', staticLabel);
    $('grid-label').textContent = '赤道网格';
    $('bodies-layer').hidden = true;
    chart.setHorizon(null, null);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else if (live && active) refresh();
  });
  $('local-sky').onclick = open;
  $('target-info').onclick = () => {
    if (target.body) return openLibrary(false, 'body');
    close();
    showEntry(target.figure, target);
    $('title').focus({preventScroll: true});
  };
  $('find-star').onclick = () => openLibrary(true);
  $('solar-list').onclick = () => openLibrary(false, 'body');
  $('earlier').onclick = () => setTime(ms - clock.hour);
  $('later').onclick = () => setTime(ms + clock.hour);
  $('now').onclick = () => { live = true; refresh() };
  $('scrub').oninput = () => {
    const { date } = clock.civil(ms, site.offset);
    setTime(clock.instant(date, '00:00', site.offset) + Number($('scrub').value)*clock.minute);
  };

  for (const [i, city] of clock.cities.entries()) $('city').add(new Option(city.name, i));
  $('city').add(new Option('自定义地点', 'custom'));
  for (let m = -720; m <= 840; m += 15) $('offset').add(new Option(clock.zone(m), m));
  function formTime() {
    const civil = clock.civil(live ? now() : ms, Number($('offset').value));
    $('day').value = civil.date;
    $('wall-time').value = civil.time;
  }
  function fillSite(place) {
    const index = clock.cities.indexOf(place);
    $('city').value = index < 0 ? 'custom' : String(index);
    $('latitude').value = place.lat;
    $('longitude').value = place.lon;
    $('offset').value = place.offset;
    if (!editedTime) formTime();
  }
  function invalidateRequest() {
    requestId++;
    $('locate').disabled = false;
    $('geo-status').textContent = '';
  }
  function settings(focus) {
    invalidateRequest();
    editedTime = false;
    // A journal replay is temporary. Editing its time must not move the saved site.
    $('remember-site').checked = isRemembered();
    fillSite(site);
    $('location').showModal();
    $(focus).focus();
  }
  function isRemembered() {
    return !!remembered && ['lat', 'lon', 'offset'].every(key => remembered[key] === site[key]);
  }
  $('set-site').onclick = () => settings('city');
  $('set-clock').onclick = () => settings('day');
  $('location').addEventListener('close', invalidateRequest);
  $('city').onchange = () => {
    invalidateRequest();
    if ($('city').value !== 'custom') fillSite(clock.cities[Number($('city').value)]);
    else $('latitude').focus();
  };
  $('latitude').oninput = $('longitude').oninput = () => {
    invalidateRequest();
    $('city').value = 'custom';
  };
  $('offset').onchange = () => {
    invalidateRequest();
    if (!editedTime) formTime();
  };
  $('day').oninput = $('wall-time').oninput = () => { editedTime = true };
  $('locate').onclick = () => {
    const id = ++requestId;
    const failed = () => {
      if (id !== requestId) return;
      $('locate').disabled = false;
      $('geo-status').textContent = '未能获取位置，请选择城市或手动填写经纬度。';
    };
    if (!navigator.geolocation) return failed();
    $('locate').disabled = true;
    $('geo-status').textContent = '正在请求设备位置…';
    navigator.geolocation.getCurrentPosition(pos => {
      if (id !== requestId || !$('location').open) return;
      fillSite({ lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3),
        offset: -new Date().getTimezoneOffset() });
      $('locate').disabled = false;
      $('geo-status').textContent = '已填入设备位置与当前时区，请确认后查看。';
    }, failed, { timeout: 10000, maximumAge: 300000 });
  };
  $('site-form').onsubmit = event => {
    event.preventDefault();
    const city = clock.cities[Number($('city').value)];
    const next = { name: city?.name || '自定义地点', lat: $('latitude').valueAsNumber,
      lon: $('longitude').valueAsNumber, offset: Number($('offset').value) };
    const chosen = clock.instant($('day').value, $('wall-time').value, next.offset);
    if (!clock.validSite(next) || !Number.isFinite(chosen)) {
      $('geo-status').textContent = '请检查经纬度、日期和时间。';
      return;
    }
    if (editedTime) { ms = chosen; live = false }
    try {
      if ($('remember-site').checked) {
        localStorage.setItem(key, JSON.stringify(next));
        remembered = next;
      } else if (isRemembered()) {
        localStorage.removeItem(key);
        remembered = null;
      }
    } catch { notify('浏览器限制了存储，地点偏好未能保存') }
    site = next;
    $('location').close();
    refresh();
  };

  function snapshot(resume = false) {
    return { site: { ...site }, ms: active || (resume && !live) ? ms : now(), target };
  }
  function replay(star, time, place) {
    if (place) site = place;
    ms = time;
    live = false;
    target = star;
    if (star.body && !$('show-bodies').checked) $('show-bodies').click();
    chart.reset();
    if (active) refresh();
    else open();
    $('sky').focus({ preventScroll:true });
  }
  connectPlan({ $, clock, planner: createPlanner(Astronomy, clock), getState: snapshot,
    setTime: value => { chart.reset(); setTime(value) } });
  return { select, close, snapshot, replay, get active() { return active }, get target() { return target } };
}
