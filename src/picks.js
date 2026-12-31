'use strict';

// The chart mutates its catalog as time moves. A preview must own its
// coordinates, otherwise browsing a different city moves the live chart.
function createSkyPicks(catalog, clock, favorites) {
  const stars = catalog.namedStars.map(target => ({
    target, direction:target.vector || clock.vector(target.ra,target.dec)
  }));
  function snapshot(ms,site) {
    const rotation = clock.rotation(ms,site);
    const rows = [];
    function add(target,position,mag) {
      if (position.alt<0) return;
      const {alt,az} = position;
      rows.push({target,alt,az,mag,direction:az===null ? '天顶' : clock.direction(az)});
    }
    for (const {target,direction} of stars) add(target,clock.project(direction,rotation),target.mag);
    let sun;
    for (const target of catalog.bodies) {
      const position = clock.bodyAt(target.body,ms,site);
      if (target.body==='Sun') sun = position.alt;
      else add(target,position,position.mag);
    }
    return { rows, sun, ms, site };
  }
  function filter(rows,{altitude,magnitude,direction,kind,sort}) {
    const selected = rows.filter(row=>{
      if (row.alt<altitude || row.mag>magnitude || (direction && row.direction!==direction)) return false;
      const {body,figure} = row.target;
      if (kind==='star') return !body;
      if (kind==='body') return !!body;
      if (kind==='saved') return favorites.has(figure.id) || favorites.has(figure.area?.id);
      return true;
    });
    return selected.sort((a,b)=>sort==='high' ? b.alt-a.alt || a.mag-b.mag : a.mag-b.mag || b.alt-a.alt);
  }
  return { snapshot, filter };
}

function connectPicks({ $, clock, picks, getState, jump }) {
  const dialog = $('picks'), list = $('pick-list'), city = $('pick-city');
  const date = $('pick-date'), time = $('pick-time'), directions = $('pick-directions');
  const kind = $('pick-kind'), altitude = $('pick-alt'), mag = $('pick-mag'), sort = $('pick-sort');
  let state, choices, data, direction = '';
  function element(tag,label) {
    const el = document.createElement(tag);
    if (label) el.textContent = label;
    return el;
  }
  function resetFilters() {
    direction = '';
    altitude.value = '15';
    mag.value = '3';
    kind.value = 'all';
    sort.value = 'bright';
  }
  for (const label of ['','北','东北','东','东南','南','西南','西','西北']) {
    const button = element('button',label || '全向');
    button.dataset.direction = label;
    button.onclick = () => { direction = label; render() };
    directions.append(button);
  }
  function result(row) {
    const {target,alt,az,direction,mag} = row;
    const item = element('li'), button = element('button');
    button.dataset.key = target.key;
    const name = target.alias || target.name;
    const group = target.body ? target.body==='Moon' ? '月球' : target.aliases[0] :
      target.alias && target.alias!==target.name ? target.name : target.figure.title;
    const nameBlock = element('span',name);
    nameBlock.append(element('small',group));
    const bearing = element('span',direction);
    bearing.append(element('small',az===null ? '无方位角' : (az>=359.95 ? 0 : az).toFixed(1)+'°'));
    const height = element('span',alt.toFixed(1)+'°');
    height.append(element('small','高度'));
    const magnitude = element('span',mag.toFixed(2));
    magnitude.append(element('small','视星等'));
    button.append(nameBlock,bearing,height,magnitude);
    button.setAttribute('aria-label',[name,group,direction,bearing.lastChild.textContent,
      '高度 '+alt.toFixed(1)+'°','视星等 '+mag.toFixed(2),'在星图查看'].join('，'));
    if (target===state.target) button.setAttribute('aria-current','true');
    const {ms,site} = data;
    button.onclick = () => {
      dialog.close();
      jump(target,ms,site);
      $('sky').scrollIntoView({block:'nearest'});
    };
    item.append(button);
    return item;
  }
  function render() {
    for (const b of directions.children) b.setAttribute('aria-pressed',b.dataset.direction===direction);
    const rows = data ? picks.filter(data.rows,{
      altitude:+altitude.value, magnitude:mag.value==='all' ? Infinity : +mag.value,
      direction, kind:kind.value, sort:sort.value
    }) : [];
    $('pick-count').textContent = data ? rows.length+' 个目标' : '等待选择时间';
    list.hidden = !rows.length;
    $('pick-empty').hidden = !data || !!rows.length;
    $('pick-empty').textContent = kind.value==='saved' ?
      '当前条件下没有收藏目标。试试全部目标，或先在星图收藏星官。' :
      '没有符合条件的目标。试试全向、降低最低高度或换个时刻。';
    list.replaceChildren(...rows.map(result));
    list.scrollTop = 0;
  }
  function calculate() {
    const site = choices[+city.value];
    const ms = clock.instant(date.value,time.value,site.offset);
    if (!Number.isFinite(ms) || !date.validity.valid || !time.validity.valid) {
      data = null;
      $('pick-light').textContent = '请选择 1900 至 2100 年内有效的当地日期和时间。';
    } else if (data?.ms!==ms || data.site!==site) {
      data = picks.snapshot(ms,site);
      $('pick-light').textContent = clock.zone(site.offset)+' · '+clock.light(data.sun)+
        ' · 太阳高度 '+data.sun.toFixed(1)+'°'+(data.sun>=0 ? ' · 白天仅作预演' : '');
    }
    render();
  }
  $('open-picks').onclick = () => {
    state = getState();
    const current = clock.cityFor(state.site);
    choices = current ? clock.cities : [state.site,...clock.cities];
    city.replaceChildren(...choices.map((site,index)=>new Option(site.name,index)));
    city.value = choices.indexOf(current || state.site);
    const local = clock.civil(state.ms,state.site.offset);
    date.value = local.date;
    time.value = local.time;
    calculate();
    dialog.showModal();
    dialog.scrollTop = 0;
    list.scrollTop = 0;
  };
  $('pick-evening').onclick = () => { time.value = '21:00'; calculate() };
  $('pick-reset').onclick = () => { resetFilters(); render() };
  city.onchange = date.onchange = time.onchange = date.oninput = time.oninput = calculate;
  kind.onchange = altitude.onchange = mag.onchange = sort.onchange = render;
  window.addEventListener('storage',()=>{ if (dialog.open && kind.value==='saved') render() });
  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    list.replaceChildren();
    state = choices = data = null;
  });
  resetFilters();
}
