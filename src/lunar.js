'use strict';

// A month is bounded by local midnights in the observation site's fixed
// offset. Use UTC date arithmetic so the host's time zone and DST do not leak in.
function createLunarMonths(astro, clock, planner) {
  const phases = ['朔','上弦','望','下弦'];
  const names = ['朔（新月）','上弦','望（满月）','下弦'];
  function build(year, month, offset, minuteOfDay) {
    if (!Number.isInteger(year) || year<1900 || year>2100 ||
        !Number.isInteger(month) || month<1 || month>12 ||
        !Number.isInteger(minuteOfDay) || minuteOfDay<0 || minuteOfDay>=1440 ||
        !clock.validSite({lat:0,lon:0,offset})) throw new RangeError('日历参数不在支持范围内');
    const first = Date.UTC(year,month-1,1);
    const start = first-offset*clock.minute, end = Date.UTC(year,month,1)-offset*clock.minute;
    const column = (new Date(first).getUTCDay()+6)%7; // Monday first.
    const days = [];
    for (let base=start; base<end; base+=clock.day) {
      const ms = base+minuteOfDay*clock.minute;
      days.push({day:days.length+1,ms,date:clock.civil(ms,offset).date,phase:planner.phase(ms)});
    }
    const events = [];
    // Include events rounded onto the first local minute, and assign every
    // displayed minute to exactly one month, even next to midnight.
    let quarter = astro.SearchMoonQuarter(new Date(start-clock.minute));
    for (;;) {
      const ms = Math.round(quarter.time.date.getTime()/clock.minute)*clock.minute;
      if (ms>=end) break;
      if (ms>=start) {
        const index = Math.floor((ms-start)/clock.day);
        const event = { ...clock.civil(ms,offset), ms, day:index+1,
          label:phases[quarter.quarter], name:names[quarter.quarter] };
        days[index].event = event;
        events.push(event);
      }
      quarter = astro.NextMoonQuarter(quarter);
    }
    return { year, month, column, days, events };
  }
  return { build };
}

function connectLunarCalendar({ $, clock, planner, months, moon, getState, jump }) {
  const dialog = $('lunar-calendar'), grid = $('month-days'), events = $('month-events');
  const year = $('month-year'), month = $('month-number');
  for (let i=1900; i<=2100; i++) year.add(new Option(i+' 年',i));
  for (let i=1; i<=12; i++) month.add(new Option(i+' 月',i));
  let state, original, minuteOfDay, calendar, selection;
  const percent = phase => Math.round(phase.fraction*100)+'%';
  function element(type, text) {
    const el = document.createElement(type);
    if (text) el.textContent = text;
    return el;
  }
  function disc(phase) {
    const node = document.createElementNS('http://www.w3.org/2000/svg','svg');
    node.setAttribute('aria-hidden','true');
    node.setAttribute('viewBox','0 0 40 40');
    node.innerHTML = '<circle cx="20" cy="20" r="18" fill="#253c56" stroke="#7a95ad"/><path fill="#f9dfac"/>';
    drawLunarDisc(node.lastChild,phase);
    return node;
  }
  function select(day, event = null) {
    const sample = calendar.days[day-1];
    selection = event || sample;
    const phase = event ? planner.phase(event.ms) : sample.phase;
    const position = clock.bodyAt('Moon',selection.ms,state.site);
    drawLunarDisc($('choice-disc'),phase);
    $('choice-time').textContent = selection.date+'  '+(event?.time || original.time)+' · '+(event?.name || phase.name);
    $('choice-info').textContent = '照亮 '+percent(phase)+' · 月心高度 '+position.alt.toFixed(1)+'°'+
      (position.alt<0 ? ' · 地平线下' : '');
    for (const [index,cell] of Array.from(grid.children).entries()) {
      const active = index===day-1;
      cell.tabIndex = active ? 0 : -1;
      cell.setAttribute('aria-pressed',active);
    }
    for (const [index,button] of Array.from(events.children).entries()) {
      button.setAttribute('aria-pressed',calendar.events[index]===event);
    }
  }
  function render(y,m,day) {
    calendar = months.build(y,m,state.site.offset,minuteOfDay);
    year.value = y;
    month.value = m;
    $('month-prev').disabled = y===1900 && m===1;
    $('month-next').disabled = y===2100 && m===12;
    grid.replaceChildren(...calendar.days.map(item=>{
      const cell = element('button');
      cell.dataset.day = item.day;
      if (item.day===1) cell.style.gridColumnStart = calendar.column+1;
      if (item.date===original.date) cell.className = 'original-day';
      const event = item.event;
      const words = [item.date,original.time,item.phase.name,'照亮 '+percent(item.phase)];
      if (event) words.push(event.name+' '+event.time);
      cell.setAttribute('aria-label',words.join('，'));
      cell.title = words.join(' · ');
      cell.append(element('span',item.day),disc(item.phase));
      if (event) cell.append(element('small',event.label));
      cell.onclick = () => select(item.day);
      return cell;
    }));
    events.replaceChildren(...calendar.events.map(event=>{
      const button = element('button');
      const title = element('strong',event.label);
      const detail = element('span');
      detail.append(element('span',event.day+' 日'),element('span',event.time));
      button.setAttribute('aria-label',event.name+' '+event.day+' 日 '+event.time);
      button.title = event.name;
      button.append(title,detail);
      button.onclick = () => select(event.day,event);
      return button;
    }));
    select(Math.min(day,calendar.days.length));
  }
  function reset() {
    const [y,m,day] = original.date.split('-').map(Number);
    render(y,m,day);
  }
  function shift(delta) {
    const first = new Date(Date.UTC(calendar.year,calendar.month-1+delta,1));
    const y = first.getUTCFullYear();
    if (y>=1900 && y<=2100) render(y,first.getUTCMonth()+1,selection.day);
  }
  year.onchange = month.onchange = () => render(+year.value,+month.value,selection.day);
  $('month-prev').onclick = () => shift(-1);
  $('month-next').onclick = () => shift(1);
  $('month-reset').onclick = reset;
  grid.onkeydown = e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if (delta) {
      const next = new Date(Date.UTC(calendar.year,calendar.month-1,selection.day+delta));
      const y = next.getUTCFullYear(), m = next.getUTCMonth()+1;
      if (y<1900 || y>2100) return;
      if (m===calendar.month) select(next.getUTCDate());
      else render(y,m,next.getUTCDate());
    } else if (e.key==='PageDown' || e.key==='PageUp') shift(e.key==='PageDown' ? 1 : -1);
    else return;
    e.preventDefault();
    grid.children[selection.day-1].focus();
  };
  $('open-lunar').onclick = () => {
    state = getState();
    original = clock.civil(state.ms,state.site.offset);
    minuteOfDay = (state.ms-clock.instant(original.date,'00:00',state.site.offset))/clock.minute;
    $('lunar-site').textContent = state.site.name+' · '+clock.zone(state.site.offset);
    $('month-hint').textContent = '月面按当地 '+original.time+' 示意，右亮为盈。点下方月相可选事件时刻。';
    $('month-keep').hidden = state.target===moon;
    reset();
    dialog.showModal();
    grid.children[selection.day-1].focus({preventScroll:true});
    dialog.scrollTop = 0;
  };
  function apply(target) {
    dialog.close();
    jump(target,selection.ms);
    $('sky').scrollIntoView({block:'nearest'});
  }
  $('month-keep').onclick = () => apply(state.target);
  $('month-jump').onclick = () => apply(moon);
}
