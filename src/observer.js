'use strict';

// Calculations and fixed-offset civil time are independent of the browser's
// own time zone. Positive longitude is east. Angles in the UI are degrees.
function createObserverTools(astro) {
  const DEG = Math.PI / 180;
  const minute = 60000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const cities = [
    ['北京', 39.90, 116.40], ['上海', 31.23, 121.47], ['广州', 23.13, 113.26],
    ['深圳', 22.54, 114.06], ['杭州', 30.27, 120.15], ['南京', 32.06, 118.80],
    ['武汉', 30.59, 114.30], ['成都', 30.66, 104.07], ['重庆', 29.56, 106.55],
    ['西安', 34.26, 108.94], ['昆明', 25.04, 102.71], ['拉萨', 29.65, 91.12],
    ['乌鲁木齐', 43.83, 87.62], ['哈尔滨', 45.80, 126.53], ['香港', 22.32, 114.17],
    ['台北', 25.03, 121.57], ['新加坡', 1.29, 103.85]
  ].map(([name, lat, lon]) => ({ name, lat, lon, offset: 480 }));

  // Coordinates alone must never opt a device or custom position into a city.
  const cityFor = site => cities.find(c => site && c.name === site.name &&
    c.lat === site.lat && c.lon === site.lon && c.offset === site.offset);

  function validSite(site) {
    return !!site && [site.lat, site.lon, site.offset].every(Number.isFinite) &&
      Math.abs(site.lat) <= 90 && Math.abs(site.lon) <= 180 &&
      site.offset >= -720 && site.offset <= 840 && site.offset % 15 === 0;
  }
  function civil(ms, offset) {
    const iso = new Date(ms + offset * minute).toISOString();
    return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
  }
  function instant(date, time, offset) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) return NaN;
    const ms = Date.parse(date + 'T' + time + ':00Z') - offset * minute;
    if (!Number.isFinite(ms)) return NaN;
    const check = civil(ms, offset);
    return check.date === date && check.time === time ? ms : NaN;
  }
  function bounds(offset) {
    return [instant('1900-01-01', '00:00', offset), instant('2100-12-31', '23:59', offset)];
  }
  function zone(offset) {
    const pad = n => String(n).padStart(2, '0');
    const m = Math.abs(offset);
    return 'UTC' + (offset < 0 ? '−' : '+') + pad(Math.floor(m/60)) + ':' + pad(m%60);
  }
  const direction = az => Number.isFinite(az)
    ? ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(az / 45) % 8] : '天顶方向';
  function light(alt) {
    return alt >= 0 ? '白昼' : alt >= -6 ? '民用曙暮光' : alt >= -12 ? '航海曙暮光'
      : alt >= -18 ? '天文曙暮光' : '夜间';
  }
  const observer = site => new astro.Observer(site.lat, site.lon, 0);
  const rotation = (ms, site) => astro.Rotation_EQJ_HOR(new Date(ms), observer(site)).rot;

  function vector(ra, dec) {
    const radial = Math.cos(dec * DEG);
    return [radial * Math.cos(ra * DEG), radial * Math.sin(ra * DEG), Math.sin(dec * DEG)];
  }

  // Astronomy Engine stores the rotated basis vectors as the three rows.
  // Map north to screen up, west to screen right, zenith to the origin.
  function project([x, y, z], matrix, out = {}) {
    const n = matrix[0][0]*x + matrix[1][0]*y + matrix[2][0]*z;
    const w = matrix[0][1]*x + matrix[1][1]*y + matrix[2][1]*z;
    const u = matrix[0][2]*x + matrix[1][2]*y + matrix[2][2]*z;
    const d = Math.hypot(n, w);
    const alt = Math.atan2(u, d) / DEG;
    const radius = (90 - alt) / 90;
    out.alt = alt;
    out.az = d > 1e-12 ? (Math.atan2(-w, n) / DEG + 360) % 360 : null;
    out.x = d > 1e-12 ? radius * w/d : 0;
    out.y = d > 1e-12 ? -radius * n/d : u < 0 ? 2 : 0;
    return out;
  }
  function bodyDirection(body, date, obs) {
    const eq = astro.Equator(body, date, obs, true, true);
    const hor = astro.Horizon(date, obs, eq.ra, eq.dec);
    return { alt:hor.altitude, az:Math.abs(hor.altitude) < 90 ? hor.azimuth : null };
  }
  function bodyAt(body, ms, site) {
    const time = astro.MakeTime(new Date(ms));
    const { alt, az } = bodyDirection(body, time, observer(site));
    const r = (90 - alt) / 90, a = (az ?? 0) * DEG;
    const { mag, phase_fraction } = astro.Illumination(body, time);
    return { alt, az, mag, x:-r*Math.sin(a), y:-r*Math.cos(a),
      fraction:phase_fraction, waxing:body === 'Moon' && astro.MoonPhase(time) < 180 };
  }
  return { minute, hour, day, cities, cityFor, validSite, civil, instant, bounds, zone,
    direction, light, observer, rotation, vector, project, bodyAt, bodyDirection };
}
