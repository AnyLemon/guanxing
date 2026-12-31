'use strict';

const $ = id => document.getElementById(id);
function downloadBlob(file, filename) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const icons = {
  filter: '<path d="M3 6h18M6 12h12M9 18h6"/>',
  share: '<path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/>',
  compass: '<circle cx="12" cy="12" r="9.4"/><path d="m16.5 7.5-3 6-6 3 3-6zM10.5 10.5l3 3"/>',
  journal: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M3 7h4M3 12h4M3 17h4M11 8h5M11 12h4"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  external: '<path d="M7 17 19 5M8 5h11v11"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5.3 5.3"/>',
  book: '<path d="M12 6Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.1 2.8Q12 12.4 12 14m0 3h.01"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  shrink: '<path d="M9 3v6H3m18 0h-6V3M9 21v-6H3m18 0h-6v6"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  minus: '<path d="M5 12h14"/>',
  reset: '<path d="M3 10a9 9 0 1 1 1.6 7M3 4v6h6"/>',
  bookmark: '<path d="M5.5 5A2 2 0 0 1 7.5 3h9a2 2 0 0 1 2 2v16L12 16.5 5.5 21z"/>',
  spark: '<path d="M12 1q1 10 11 11-10 1-11 11Q11 13 1 12 11 11 12 1Z"/>',
  dots: '<path d="m5 15 4-9m3-1 6 3m-1 3-3 6m-3 1-5-1"/><circle cx="4" cy="17" r="2"/><circle cx="10" cy="4" r="2"/><circle cx="19" cy="9" r="2"/><circle cx="13" cy="19" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

// Only the atmospheric background outside the instrument is decorative.
function paintDusk() {
  const canvas = $('dusk'), ctx = canvas.getContext('2d');
  const scale = Math.min(devicePixelRatio, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * scale;
  canvas.height = h * scale;
  ctx.scale(scale, scale);
  let seed = 28;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < w * h / 680; i++) {
    const x = w * rand(), y = h * .86 * rand();
    const light = rand() ** 4;
    ctx.globalAlpha = (.2 + light * .67) * Math.min(1, (.86 - y / h) * 10);
    ctx.fillStyle = i % 6 ? '#c9e4ff' : '#ffe3af';
    ctx.beginPath();
    ctx.arc(x, y, .45 + light * .62, 0, 2 * Math.PI);
    ctx.fill();
    if (i % 57 === 0) {
      ctx.globalAlpha = .38;
      ctx.fillRect(x - .35, y - 3.5, .7, 7);
      ctx.fillRect(x - 3.5, y - .35, 7, .7);
    }
  }
}
paintDusk();
window.addEventListener('resize', paintDusk);

const catalog = createCatalog(SKY, LORE, ATLAS);
const skyClock = createObserverTools(Astronomy);
const ruler = connectRuler({
  $, search: () => openLibrary(true),
  refresh: () => {
    toggleLayers(false);
    chart.redraw();
    $('sky').focus({preventScroll:true});
  }
});
const chart = createChart($('sky'), catalog, choose, skyClock, ruler);
const field = connectField({ $, chart, clock:skyClock });
const localSky = createLocalSky({ $, chart, clock: skyClock, field, notify, showEntry: choose, openLibrary, updateBookmark });
let selected, currentStar, lastMansion = catalog.mansions[0], lastArea = catalog.areas[0];
let onlySaved = false, bookMode = 'mansion', messageTimer;
const collection = createCollection(catalog, skyClock, () => localStorage);
const favorites = collection.favorites;
function notify(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $('notice').hidden = true }, 2300);
}
function bookmarkEntry() {
  return localSky.active && localSky.target?.body ? localSky.target.figure : selected;
}
function updateBookmark() {
  const entry = bookmarkEntry();
  const button = $(entry.kind === 'body' ? 'body-fav' : 'fav');
  const saved = favorites.has(entry.id);
  button.setAttribute('aria-pressed', String(saved));
  button.title = saved ? '取消收藏' : '收藏';
  button.setAttribute('aria-label', button.title);
}
$('body-fav').onclick = $('fav').onclick = () => {
  const { id, title } = bookmarkEntry();
  const saved = collection.toggle(id);
  updateBookmark();
  if (saved) notify(favorites.has(id) ? '已收藏' + title : '已取消收藏');
  else notify('收藏仅在本次打开时保留，可在观测簿导出备份');
};

const regionButtons = catalog.areas.map(area => {
  const button = document.createElement('button');
  button.textContent = area.group === 3 ? '其他' : area.title;
  button.setAttribute('aria-label', area.title + '总览');
  button.onclick = () => choose(area);
  $('regions').append(button);
  return button;
});

function showStar(star) {
  currentStar = star;
  const main = selected.kind === 'mansion' && star === selected.main;
  $('star').value = String(star.hip);
  $('focus-label').textContent = main ? '代表星' : '所选星';
  $('identifier').textContent = main ? '现代星座' : 'HIP 编号';
  $('modern').textContent = main ? selected.modern : String(star.hip);
  $('mag').textContent = star.mag.toFixed(2) + ' 等';
}
$('star').onchange = () => {
  showStar(catalog.stars.get(Number($('star').value)));
  chart.select(selected, currentStar, true);
};

function showOverview(area) {
  $('source').querySelector('span').textContent = area.source;
  $('source').href = area.link === 'seasons'
    ? 'https://hk.space.museum/sc/web/spm/resources/teachers-corner/starry-sky-of-the-four-seasons.html'
    : 'https://zh.wikisource.org/wiki/步天歌_%28王希明%29#' + area.link;
  $('note').replaceChildren(...area.note.split(/\[([^\]]+)\]/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const [{ entry, star }] = catalog.search(part);
    const button = document.createElement('button');
    button.textContent = part;
    button.title = '在星图中查看' + star.name;
    button.onclick = () => {
      choose(entry, star);
      $('star').focus({ preventScroll: true });
    };
    return button;
  }));
  $('count').textContent = area.figures.length + ' 星官 · ' + area.members.length + ' 星';
  $('explore').querySelector('span').textContent = '从' + area.start + '看起';
}

function showFigure(entry, star) {
  const isMansion = entry.kind === 'mansion';
  $('star').replaceChildren(...entry.members.map(s => new Option(s.label, String(s.hip))));
  $('star').disabled = entry.members.length === 1;
  showStar(star || entry.main);
  $('number').textContent = String(entry.index + 1).padStart(2, '0');
  $('total').textContent = String(isMansion ? catalog.mansions.length : entry.area.figures.length).padStart(2, '0');
  $('prev').querySelector('span').textContent = isMansion ? '上一宿' : '上一星官';
  $('next').querySelector('span').textContent = isMansion ? '下一宿' : '下一星官';
}

function choose(entry, star = null, keepView = false) {
  if (entry.kind === 'body') return localSky.select(entry.main, keepView);
  if (localSky.active) {
    if (entry.kind !== 'area') return localSky.select(star || entry.main, keepView);
    localSky.close();
  }
  selected = entry;
  const isMansion = entry.kind === 'mansion';
  const overview = entry.kind === 'area';
  if (isMansion) lastMansion = entry;
  else lastArea = overview ? entry : entry.area;
  const group = isMansion ? catalog.quadrants[entry.group] : lastArea;
  $('mansions').setAttribute('aria-pressed', isMansion);
  $('enclosures').setAttribute('aria-pressed', !isMansion);
  $('regions').hidden = isMansion;
  regionButtons.forEach((b, i) => b.setAttribute('aria-pressed', !isMansion && entry.group === i));
  $('details').dataset.kind = entry.kind;
  $('details').style.setProperty('--accent', entry.color);
  $('art').style.setProperty('--pos', (entry.group % 2 * 100) + '% ' + (entry.group > 1 ? 100 : 0) + '%');
  $('art').setAttribute('aria-label', group.name + '插画');
  $('group').textContent = overview ? (entry.group === 3 ? '选集' : '三垣') : group.name;
  $('order').textContent = overview ? entry.theme : isMansion
    ? '第' + '一二三四五六七'[entry.index % 7] + '宿' : entry.members.length + ' 星';
  $('title').textContent = entry.title;
  $('title').classList.toggle('long', entry.title.length > 2);
  $('pinyin').textContent = entry.pinyin;
  $('description').textContent = entry.description;
  $('facts').hidden = $('pager').hidden = overview;
  $('story').hidden = $('journey').hidden = !overview;
  if (overview) showOverview(entry);
  else showFigure(entry, star);
  updateBookmark();
  chart.select(entry, star, keepView);
}
function stepBy(delta) {
  if (localSky.active) return $(delta < 0 ? 'earlier' : 'later').click();
  const items = selected.kind === 'mansion' ? catalog.mansions : lastArea.figures;
  const index = selected.kind === 'area' ? (delta < 0 ? 0 : -1) : selected.index;
  choose(items[(index + delta + items.length) % items.length]);
}
$('prev').onclick = () => stepBy(-1);
$('next').onclick = () => stepBy(1);
$('mansions').onclick = () => { localSky.close(); choose(lastMansion) };
$('enclosures').onclick = () => { localSky.close(); choose(lastArea) };
$('explore').onclick = () => {
  choose(catalog.byId.get(lastArea.start));
  $('next').focus({ preventScroll: true });
};
choose(lastMansion);
const practice = connectPractice({
  $, catalog, favorites,
  locate: (entry, star) => {
    localSky.close();
    choose(entry,star);
    chart.inspect();
    $('sky').focus({preventScroll:true});
    $('sky').scrollIntoView({block:'nearest'});
    notify('按 P 或在星宿图鉴中继续练习');
  }
});
const journalUI = connectJournal({
  $, catalog, clock: skyClock, localSky, collection, notify, updateBookmark, downloadBlob,
  target: () => localSky.active ? localSky.target :
    selected.kind === 'area' ? catalog.byId.get(selected.start).main : currentStar
});
const planner = createPlanner(Astronomy, skyClock);
connectPicks({
  $, clock:skyClock, picks:createSkyPicks(catalog,skyClock,favorites),
  getState:localSky.snapshot, jump:localSky.replay
});
connectLunarCalendar({
  $, clock:skyClock, planner, months:createLunarMonths(Astronomy,skyClock,planner),
  moon:catalog.targets.get('body:Moon'), getState:localSky.snapshot, jump:localSky.replay
});
connectPlan({
  $, clock: skyClock, planner, downloadBlob, getState: localSky.snapshot, jump: localSky.replay,
  schedule: createSchedule(catalog, collection, skyClock, planner), savePlan: journalUI.plan
});
const sharing = connectSharing({
  $, clock:skyClock, catalog, chart, notify, downloadBlob,
  snapshot: () => localSky.active ? { local:true, ...localSky.snapshot() } :
    { local:false, entry:selected, target:selected.kind === 'area' ? null : currentStar, site:localSky.snapshot().site },
  restore: state => {
    if (state.local) {
      localSky.replay(state.target,state.ms,state.site);
      if (!state.site) notify('口令没有附带城市，已使用当前观测地');
    } else {
      localSky.close();
      chart.reset();
      choose(state.entry,state.target);
    }
    $('sky').focus({preventScroll:true});
    $('sky').scrollIntoView({block:'nearest'});
  }
});

function placeLayers() {
  const menu = $('options');
  if (menu.hidden) return;
  const rect = menu.parentElement.getBoundingClientRect();
  const above = rect.top - 18, below = innerHeight - rect.bottom - 18;
  const down = above < 370 && below > above;
  menu.classList.toggle('below',down);
  menu.style.maxHeight = Math.max(90,Math.min(415,down ? below : above)) + 'px';
}
window.addEventListener('resize', placeLayers);
window.addEventListener('scroll', placeLayers, {passive:true});
function toggleLayers(open) {
  $('layers').setAttribute('aria-expanded', String(open));
  $('options').hidden = !open;
  if (open) {
    placeLayers();
    $('options').scrollTop = 0;
    $('options').querySelector('input').focus({ preventScroll: true });
  }
}
$('layers').onclick = () => toggleLayers($('options').hidden);
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#layers, #options')) toggleLayers(false);
});

function resultButton({entry, star}) {
  const button = document.createElement('button');
  const small = document.createElement('small');
  const stellar = star || entry.main;
  if (entry.kind === 'body') {
    button.append(stellar.name);
    small.textContent = stellar.body === 'Moon' || stellar.body === 'Sun' ? stellar.body : stellar.aliases[0];
  } else if (star && (entry.kind === 'figure' || star.alias)) {
    button.append(star.name);
    small.textContent = star.aliasText || star.mag.toFixed(2) + ' 等';
  } else {
    button.append(entry.title);
    small.textContent = stellar ? stellar.name : entry.theme;
  }
  button.append(small);
  const target = localSky.active ? localSky.target : currentStar;
  button.setAttribute('aria-current', entry === (localSky.active ? target.figure : selected) && (!star || target === star));
  button.onclick = () => { $('library').close(); choose(entry, star) };
  return button;
}
function bodyList(matches) {
  const { site, ms } = localSky.snapshot(true);
  const { date, time } = skyClock.civil(ms, site.offset);
  const stamp = document.createElement('p');
  stamp.className = 'body-stamp';
  stamp.textContent = [site.name, date, time, skyClock.zone(site.offset)].join(' · ');
  matches.append(stamp);
  for (const obj of catalog.bodies) {
    const button = resultButton({ entry:obj.figure });
    button.className = 'body-row';
    button.style.setProperty('--accent', obj.color);
    const { alt, az, mag } = skyClock.bodyAt(obj.body, ms, site);
    const position = document.createElement('span');
    position.textContent = (alt < 0 ? '地平线下' : az === null ? '天顶' : skyClock.direction(az)) +
      '  ' + alt.toFixed(1) + '°';
    position.classList.toggle('below', alt < 0);
    const brightness = document.createElement('span');
    brightness.textContent = mag.toFixed(1) + ' 等';
    button.append(position, brightness);
    matches.append(button);
  }
  const tip = document.createElement('p');
  tip.className = 'body-stamp';
  tip.textContent = '点选后在当地星空定位。高度为几何值，地平线上方也可能受天光影响。请勿直视太阳。';
  matches.append(tip);
}
function filterLibrary() {
  const query = $('query').value.trim();
  const matches = $('matches');
  matches.replaceChildren();
  matches.scrollTop = 0;
  $('saved').setAttribute('aria-pressed', onlySaved);
  $('book-modes').hidden = onlySaved || !!query;
  $('book-mansions').setAttribute('aria-pressed', bookMode === 'mansion');
  $('book-enclosures').setAttribute('aria-pressed', bookMode === 'figure');
  $('book-bodies').setAttribute('aria-pressed', bookMode === 'body');
  function append(title, color, results, wide = false) {
    if (!results.length) return;
    const h = document.createElement('h3'), grid = document.createElement('section');
    h.textContent = title;
    h.style.setProperty('--accent', color);
    grid.style.setProperty('--accent', color);
    grid.classList.toggle('wide', wide);
    grid.append(...results.map(resultButton));
    if (title) matches.append(h);
    matches.append(grid);
  }
  if (sharing.looksLike(query)) {
    const item = sharing.result(query);
    if (item) matches.append(item);
    else {
      const feedback = document.createElement('p');
      feedback.textContent = '口令不完整、目标不匹配或时间超出范围。';
      matches.append(feedback);
    }
  } else if (query || onlySaved) {
    const items = query ? catalog.search(query) : [...favorites].map(id => ({ entry: catalog.byId.get(id) }));
    const results = items.filter(r => !onlySaved || favorites.has(r.entry.id));
    append(onlySaved ? '我的收藏' : '查找结果', '#e5c18a', results, true);
  } else if (bookMode === 'body') {
    bodyList(matches);
  } else if (bookMode === 'figure') {
    for (const area of catalog.areas) {
      const heading = document.createElement('button');
      heading.className = 'group-link';
      heading.style.setProperty('--accent', area.color);
      heading.textContent = area.title + '总览';
      heading.insertAdjacentHTML('beforeend', icon('right'));
      heading.onclick = () => { $('library').close(); choose(area) };
      matches.append(heading);
      append('', area.color, area.figures.map(entry => ({entry})), true);
    }
  } else {
    catalog.quadrants.forEach((group, i) => {
      const entries = catalog.mansions.filter(f => f.group === i);
      append(group.name, group.color, entries.map(entry => ({entry})));
    });
  }
  if (!matches.children.length) {
    const p = document.createElement('p');
    p.textContent = onlySaved && !favorites.size ? '还没有收藏。点击名称旁的书签即可收藏。'
      : onlySaved ? '收藏中没有匹配项。取消收藏筛选后可搜索全部条目。' : '没有匹配项，试试“紫微垣”“牛郎星”或“HIP 65474”。';
    matches.append(p);
  }
}
function openLibrary(search, mode) {
  onlySaved = false;
  const kind = (localSky.active ? localSky.target.figure : selected).kind;
  bookMode = mode || (kind === 'area' ? 'figure' : kind);
  $('query').value = '';
  filterLibrary();
  $('library').showModal();
  $('library').scrollTop = 0;
  if (search) $('query').focus();
}
$('book-mansions').onclick = () => { bookMode = 'mansion'; filterLibrary() };
$('book-enclosures').onclick = () => { bookMode = 'figure'; filterLibrary() };
$('book-bodies').onclick = () => { bookMode = 'body'; filterLibrary() };
$('browse').onclick = () => openLibrary(false);
$('search').onclick = () => openLibrary(true);
$('query').oninput = filterLibrary;
$('query').onkeydown = event => {
  if (event.isComposing) return;
  // Browsers can consume Escape to clear a search input before the dialog
  // sees it. Match the close shortcut documented in the guide.
  if (event.key === 'Escape') {
    event.preventDefault();
    $('library').close();
    return;
  }
  if (event.key !== 'Enter') return;
  event.preventDefault();
  $('matches').querySelector('button')?.click();
};
$('saved').onclick = () => { onlySaved = !onlySaved; filterLibrary() };
$('guide').onclick = () => $('help').showModal();
for (const dialog of document.querySelectorAll('dialog')) {
  // Some WebKit builds leave focus in a dismissed dialog for one more key.
  dialog.addEventListener('close', () => {
    if (!dialog.open && dialog.contains(document.activeElement) && !document.querySelector('dialog[open]')) {
      $('sky').focus({preventScroll:true});
    }
  });
  const dismiss = () => {
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  };
  dialog.querySelector('[data-close]').onclick = dismiss;
  dialog.onclick = event => {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
      if (event.target === dialog) dismiss();
    }
  };
}
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
      document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape' && !$('options').hidden) {
    toggleLayers(false);
    $('layers').focus();
    return;
  }
  if (e.target.matches('select, input[type=range]')) return;
  if (e.key === 'Escape' && field.active) return field.close();
  if (!e.repeat && e.key.toLowerCase() === 'r') return $('red-mode').click();
  if (!e.repeat && e.key.toLowerCase() === 'm') return $('measure-enable').click();
  if (!e.repeat && e.key.toLowerCase() === 'n' && localSky.active) {
    toggleLayers(false);
    return $('open-picks').click();
  }
  if (!e.repeat && e.key.toLowerCase() === 'l' && localSky.active) {
    toggleLayers(false);
    return $('open-lunar').click();
  }
  if (!e.repeat && e.key.toLowerCase() === 's') {
    toggleLayers(false);
    return sharing.open();
  }
  if (!e.repeat && e.key.toLowerCase() === 'p') {
    toggleLayers(false);
    return practice.open();
  }
  if (!e.repeat && e.key.toLowerCase() === 'f' && localSky.active) {
    toggleLayers(false);
    return field.active ? field.close() : field.open();
  }
  if (e.key === 'ArrowLeft') stepBy(-1);
  if (e.key === 'ArrowRight') stepBy(1);
  if (e.key === '/') { e.preventDefault(); openLibrary(true) }
});
$('fullscreen').hidden = !document.fullscreenEnabled;
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { notify('当前浏览器未允许全屏显示') }
};
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement;
  $('fullscreen').innerHTML = icon(full ? 'shrink' : 'expand');
  $('fullscreen').title = full ? '退出全屏' : '全屏';
  $('fullscreen').setAttribute('aria-label', $('fullscreen').title);
});
