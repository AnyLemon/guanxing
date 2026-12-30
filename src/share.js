'use strict';

// Share stable catalog keys only. Never serialize a state object, URL query,
// browser path, device position or observer preferences into a code.
function createViewCodes(catalog, clock) {
  const utc = ms => new Date(ms).toISOString().slice(0,16) + 'Z';
  function encode(state, includeCity = false) {
    if (state.local) {
      const city = includeCity ? clock.cityFor(state.site)?.name : null;
      return ['GX1','L',state.target.key,utc(state.ms),city || '-'].join('|');
    }
    return ['GX1','A',state.entry.id,state.target?.key || '-'].join('|');
  }
  function link(base, code) {
    const url = new URL(base);
    if (!['https:','http:'].includes(url.protocol)) return null;
    return url.origin + url.pathname + '#gx=' + encodeURIComponent(code);
  }
  function looksLike(value) {
    return /^GX\d+\||^(?:https?:\/\/[^#]+)?#gx=/i.test(value);
  }
  function decode(value, site) {
    if (typeof value !== 'string' || value.length > 2048 || !looksLike(value)) return null;
    let code = value;
    if (!value.startsWith('GX')) {
      if (!/^(?:https?:\/\/[^\s#]+)?#gx=/.test(value)) return null;
      try { code = decodeURIComponent(value.slice(value.indexOf('#gx=')+4)) }
      catch { return null }
    }
    const fields = code.split('|');
    const [version,mode,id,detail,city] = fields;
    if (version !== 'GX1') return null;
    if (mode === 'A' && fields.length === 4) {
      const entry = catalog.byId.get(id);
      if (!entry || entry.kind === 'body') return null;
      if (entry.kind === 'area') return detail === '-' ? { local:false, entry, target:null } : null;
      const target = catalog.targets.get(detail);
      return target && target.figure === entry ? { local:false, entry, target } : null;
    }
    if (mode !== 'L' || fields.length !== 5 || !catalog.targets.has(id) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(detail)) return null;
    const place = city === '-' ? null : clock.cities.find(c=>c.name === city);
    if (city !== '-' && !place) return null;
    const ms = Date.parse(detail);
    if (!Number.isFinite(ms) || utc(ms) !== detail) return null;
    if (!clock.validSite(place || site)) return null;
    const [min,max] = clock.bounds((place || site).offset);
    if (ms < min || ms > max) return null;
    return { local:true, target:catalog.targets.get(id), ms, site:place };
  }
  return { encode, decode, link, looksLike };
}

// A record of the chart at the time the export dialog opens. The live
// observing clock may advance while the user reads the privacy options.
function describeView(state, catalog, clock) {
  if (state.local) {
    const { target, site, ms } = state;
    const { date, time } = clock.civil(ms,site.offset);
    const bearing = target.az === null ? '无方位角' :
      clock.direction(target.az) + '方 ' + (target.az >= 359.95 ? 0 : target.az).toFixed(1) + '°';
    const subject = target.alias || target.name;
    return {
      subject, heading:'当地星空', subtitle:date + '  ' + time + '  ·  ' + clock.zone(site.offset),
      annotation: [bearing,'高度 ' + target.alt.toFixed(1) + '°',
        target.alt < 0 ? '地平线下' : target.body === 'Sun' ? '请勿直视' : '视星等 ' + target.mag.toFixed(2)].join('   ·   '),
      filename:subject + '-' + date + '-' + time.replace(':','')
    };
  }
  const { entry, target } = state;
  const region = entry.kind === 'mansion' ? catalog.quadrants[entry.group].name :
    entry.kind === 'area' ? entry.theme : entry.area.title;
  return {
    subject:entry.title, heading:entry.kind === 'mansion' ? '二十八宿' : '星官图鉴',
    subtitle:region + '  ·  ' + entry.members.length + ' 星',
    annotation:target ? [target.name,'HIP ' + target.hip,'视星等 ' + target.mag.toFixed(2)].join('   ·   ') :
      entry.figures.map(f=>f.title).join(' · '),
    filename:entry.title + (target ? '-HIP' + target.hip : '')
  };
}

function drawCard(canvas, view, map, city) {
  canvas.width = 1600;
  canvas.height = 2000;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('无法生成分享图片');
  g.scale(2,2);
  const golden = '#efc984', ink = '#f4e7ce', muted = '#aec6dc';
  const serif = '"STZhongsong","Songti SC","SimSun",serif';
  const sans = '"Microsoft YaHei","PingFang SC",sans-serif';
  const bg = g.createRadialGradient(400,450,60,400,470,670);
  bg.addColorStop(0,'#1b3b55');
  bg.addColorStop(.62,'#0a1b31');
  bg.addColorStop(1,'#040f20');
  g.fillStyle = bg;
  g.fillRect(0,0,800,1000);
  let seed = 28;
  for (let i=0;i<720;i++) {
    seed = seed*16807%2147483647;
    const x = seed%800;
    seed = seed*16807%2147483647;
    const y = 110 + seed%750;
    const size = i%8 ? 1 : 1.8;
    g.fillStyle = i%8 ? '#9bbfe251' : '#ffe4b96b';
    g.fillRect(x,y,size,size);
  }
  function line(x1,x2,y) {
    g.beginPath();
    g.moveTo(x1,y);
    g.lineTo(x2,y);
    g.strokeStyle = '#d4b68177';
    g.stroke();
  }
  function diamond(x,y,r) {
    g.save();
    g.translate(x,y);
    g.rotate(Math.PI/4);
    g.fillStyle = golden;
    g.fillRect(-r,-r,2*r,2*r);
    g.restore();
  }
  function print(text,x,y,size,color,align='center',family=serif,weight='normal',width=700) {
    g.fillStyle = color;
    g.font = weight + ' ' + size + 'px ' + family;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(text,x,y,width);
  }
  g.strokeStyle = '#c8a57487';
  g.strokeRect(18,18,764,964);
  for (const x of [18,782]) for (const y of [18,982]) diamond(x,y,3);
  print('观 星',51,56,27,golden,'left',serif,'bold');
  if (map.measurement) print(map.measurement,380,55,18,'#a8eddc','center',sans,'normal',365);
  print(view.heading + '  ·  ' + map.scale.toFixed(1) + '×',749,55,19,golden,'right');
  line(50,750,83);
  diamond(400,83,3);
  print(view.subject,400,127,43,ink,'center',serif,'bold');
  print((city ? city + '  ·  ' : '') + view.subtitle,400,168,20,muted);
  g.drawImage(map.image,50,180,700,700);
  print(view.annotation,400,885,20,ink);
  line(50,750,910);
  print('图鉴数据改编自 HYG v4.1 · David Nash  /  Stellarium 中国星官 · Karrie Berglund、Sun Shuwei 等',
    400,930,13,muted,'center',sans);
  print('CC BY-SA 4.0   ·   creativecommons.org/licenses/by-sa/4.0/   ·   github.com/AnyLemon/guanxing',
    400,957,13,muted,'center',sans);
}

function connectSharing({ $, clock, catalog, chart, snapshot, restore, notify, downloadBlob }) {
  const codes = createViewCodes(catalog,clock);
  const dialog = $('share'), canvas = $('card-preview'), status = $('card-status');
  const field = $('card-code'), include = $('card-city');
  let state, view, map, code, link, copyId = 0;

  function showText(value, label) {
    field.value = value;
    field.setAttribute('aria-label',label);
  }

  function update() {
    const city = state.local && include.checked && clock.cityFor(state.site)?.name;
    drawCard(canvas,view,map,city);
    code = codes.encode(state,include.checked);
    link = codes.link(location.href,code);
    $('copy-link').hidden = !link;
    copyId++;
    showText(code,'星图口令');
    status.textContent = '';
    $('code-guide').textContent = !state.local ? '将口令粘贴到观星搜索框，打开同一图鉴条目。' :
      '粘贴到观星搜索框，按' + (city || '接收者的观测地') + '查看同一目标和时刻。';
  }
  function open() {
    state = snapshot();
    view = describeView(state,catalog,clock);
    const city = state.local && clock.cityFor(state.site);
    include.checked = false;
    $('city-choice').hidden = !city;
    $('city-choice').querySelector('span').textContent = city ? '图片和口令附上城市名（' + city.name + '）' : '';
    $('card-name').textContent = view.subject;
    $('card-summary').textContent = view.subtitle;
    $('card-privacy').textContent = state.local ?
      '不含经纬度和笔记。星空和时间可能反映大致地域，分享前请检查预览。' : '仅分享图鉴内容，不含收藏或笔记。';
    try {
      map = chart.snapshot();
      canvas.setAttribute('aria-label',[view.subject,view.subtitle,map.measurement,view.annotation].filter(Boolean).join('。'));
      update();
    } catch {
      release();
      notify('未能绘制高清预览，请关闭其他页面后重试');
      return;
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  $('share-open').onclick = open;
  include.onchange = update;
  field.onclick = () => field.select();
  async function copy(value,label) {
    if (!value) return;
    const id = ++copyId;
    showText(value,label);
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(value);
      if (dialog.open && id === copyId) status.textContent = '已复制' + label + '。';
    } catch {
      if (!dialog.open || id !== copyId) return;
      field.focus();
      field.select();
      status.textContent = '已选中' + label + '，请使用浏览器的复制功能。';
    }
  }
  $('copy-code').onclick = () => copy(code,'星图口令');
  $('copy-link').onclick = () => copy(link,'星图链接');
  $('save-card').onclick = () => {
    const source = state;
    const name = '观星-' + view.filename + '.png';
    $('save-card').disabled = true;
    const finish = blob => {
      if (state === source) $('save-card').disabled = false;
      if (blob) downloadBlob(blob,name);
      else if (state === source) status.textContent = '浏览器未能生成图片，请稍后重试。';
    };
    try { canvas.toBlob(finish,'image/png') }
    catch { finish(null) }
  };
  function release() {
    copyId++;
    map = state = view = code = link = null;
    canvas.width = canvas.height = 1;
    field.value = '';
    $('save-card').disabled = false;
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) release();
  });

  function parse(value) {
    return codes.decode(value,snapshot().site);
  }
  function result(value) {
    const data = parse(value);
    if (!data) return null;
    const button = document.createElement('button');
    const title = data.local ? data.target.alias || data.target.name : data.entry.title;
    const detail = data.local ? (data.site?.name || '当前观测地') + ' · 当地星空' : '星宿图鉴';
    button.textContent = '打开' + title + ' · ' + detail;
    button.onclick = () => {
      $('library').close();
      restore(data);
    };
    return button;
  }
  function fromHash() {
    if (!location.hash.startsWith('#gx=') || document.querySelector('dialog[open]')) return;
    const data = parse(location.hash);
    if (data) restore(data);
    else notify('星图链接无效或版本不支持');
  }
  window.addEventListener('hashchange',fromHash);
  fromHash();
  return { open, result, looksLike:codes.looksLike };
}
