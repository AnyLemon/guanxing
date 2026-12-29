'use strict';

const $ = id => document.getElementById(id);
const groups = [
  { name: '东方青龙', color: '#7adcc4', pos: '0% 0%' },
  { name: '北方玄武', color: '#93c3f8', pos: '100% 0%' },
  { name: '西方白虎', color: '#e9dfc7', pos: '0% 100%' },
  { name: '南方朱雀', color: '#f19b7d', pos: '100% 100%' }
];
const icons = {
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

let selected = 0, onlySaved = false, messageTimer;
const storageKey = 'guanxing.favorites.v1';
let favorites = new Set();
try {
  favorites = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
} catch { /* Reading the chart still works if file storage is unavailable. */ }
function notify(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $('notice').hidden = true }, 2300);
}
function updateBookmark() {
  const saved = favorites.has(LORE[selected].name);
  $('fav').setAttribute('aria-pressed', String(saved));
  $('fav').title = saved ? '取消收藏' : '收藏';
  $('fav').setAttribute('aria-label', $('fav').title);
}
$('fav').onclick = () => {
  const name = LORE[selected].name;
  if (favorites.has(name)) favorites.delete(name);
  else favorites.add(name);
  updateBookmark();
  try {
    localStorage.setItem(storageKey, JSON.stringify([...favorites]));
    notify(favorites.has(name) ? '已收藏' + name + '宿' : '已取消收藏');
  } catch { notify('浏览器限制了存储，收藏仅在本次打开时保留') }
};

const chart = createChart($('sky'), groups, choose);
function choose(index, hip = null, keepView = false) {
  selected = (index + 28) % 28;
  const item = LORE[selected], group = groups[Math.floor(selected / 7)];
  $('details').style.setProperty('--accent', group.color);
  $('art').style.setProperty('--pos', group.pos);
  $('art').setAttribute('aria-label', group.name);
  $('group').textContent = group.name;
  $('order').textContent = '第' + '一二三四五六七'[selected % 7] + '宿';
  $('title').textContent = item.name + '宿';
  $('pinyin').textContent = item.pinyin + ' Xiù';
  for (const key of ['description', 'star', 'modern']) $(key).textContent = item[key];
  $('mag').textContent = chart.stars.get(item.hip).mag.toFixed(2) + ' 等';
  $('number').textContent = String(selected + 1).padStart(2, '0');
  updateBookmark();
  chart.select(selected, hip, keepView);
}
$('prev').onclick = () => choose(selected - 1);
$('next').onclick = () => choose(selected + 1);
choose(0);

function toggleLayers(open) {
  $('layers').setAttribute('aria-expanded', String(open));
  $('options').hidden = !open;
  if (open) $('options').querySelector('input').focus({ preventScroll: true });
}
$('layers').onclick = () => toggleLayers($('options').hidden);
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#layers, #options')) toggleLayers(false);
});

const normalize = str => str.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f\s]/g, '').replace(/\?$/, '');
const aliases = new Map([
  ['牛郎星', '河鼓二'], ['牛郎', '河鼓二'], ['织女星', '织女一'], ['北斗七星', '北斗']
]);
const mansionKeys = LORE.map((item, i) =>
  [groups[Math.floor(i / 7)].name, item.name + '宿', item.pinyin + ' xiu', item.modern, item.star].map(normalize)
);
const starIndex = new Map();
const otherStars = [];
for (const star of chart.namedStars) {
  const key = normalize(chart.starName(star));
  starIndex.set(key, star);
  starIndex.set(String(star.hip), star);
  if (!star.figure || star.figure.index < 0) otherStars.push({ star, key });
}
function filterLibrary() {
  const input = normalize($('query').value);
  const query = aliases.get(input) ?? input.replace(/^hip(?=\d+$)/, '');
  const exact = starIndex.get(query);
  const matches = $('matches');
  matches.replaceChildren();
  $('saved').setAttribute('aria-pressed', String(onlySaved));
  function append(group, buttons) {
    if (!buttons.length) return;
    const h = document.createElement('h3'), grid = document.createElement('section');
    h.textContent = group.name;
    h.style.setProperty('--accent', group.color);
    grid.style.setProperty('--accent', group.color);
    grid.append(...buttons);
    matches.append(h, grid);
  }
  function result(title, subtitle, action) {
    const button = document.createElement('button');
    const small = document.createElement('small');
    small.textContent = subtitle;
    button.append(title, small);
    button.onclick = () => { $('library').close(); action() };
    return button;
  }
  groups.forEach((group, g) => {
    const buttons = [];
    for (let i = g * 7; i < g * 7 + 7; i++) {
      const item = LORE[i], title = item.name + '宿';
      if (onlySaved && !favorites.has(item.name)) continue;
      const member = exact?.figure?.index === i ? exact : null;
      if (exact ? !member : !mansionKeys[i].some(key => key.includes(query))) continue;
      const button = result(title, member ? chart.starName(member) : item.star, () => choose(i, member?.hip));
      button.setAttribute('aria-current', String(i === selected));
      buttons.push(button);
    }
    append(group, buttons);
  });
  if (query && !onlySaved) {
    const more = [];
    for (const { star: s, key } of otherStars) {
      if (exact ? s !== exact : !key.includes(query)) continue;
      const name = chart.starName(s);
      more.push(result(name, s.mag.toFixed(2) + ' 等', () => {
        chart.select(selected, s.hip);
        notify('已定位' + name + '，图鉴仍显示' + LORE[selected].name + '宿');
      }));
    }
    append({name: '其他星名', color: '#e5c18a'}, more);
  }
  if (!matches.children.length) {
    const p = document.createElement('p');
    p.textContent = onlySaved && favorites.size === 0 ? '还没有收藏。点击宿名旁的书签，便可在这里找到它。' : '没有匹配的星宿或星名。';
    matches.append(p);
  }
}
function openLibrary(search) {
  onlySaved = false;
  $('query').value = '';
  filterLibrary();
  $('library').showModal();
  $('library').scrollTop = 0;
  if (search) $('query').focus();
}
$('browse').onclick = () => openLibrary(false);
$('search').onclick = () => openLibrary(true);
$('query').oninput = filterLibrary;
$('query').onkeydown = event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  $('matches').querySelector('button')?.click();
};
$('saved').onclick = () => { onlySaved = !onlySaved; filterLibrary() };
$('guide').onclick = () => $('help').showModal();
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.onclick = event => {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
      if (event.target === dialog) dialog.close();
    }
  };
}
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape' && !$('options').hidden) {
    toggleLayers(false);
    $('layers').focus();
  }
  if (e.key === 'ArrowLeft') choose(selected - 1);
  if (e.key === 'ArrowRight') choose(selected + 1);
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
