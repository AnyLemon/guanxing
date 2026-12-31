'use strict';

function connectJournal({ $, catalog, clock, localSky, collection, notify, updateBookmark, target, downloadBlob }) {
  const { favorites, entries, outcomes, equipment } = collection;
  const journal = $('journal'), editor = $('editor'), transfer = $('transfer');
  let editing, draft, initial, pending, readSequence = 0, pageSize = 20;
  const transient = '浏览器存储不可用或已变化，新更改仅在本次打开时保留，请导出备份。';
  const displayName = star => star.alias || star.name;
  const findTarget = item => catalog.targets.get(item.target);
  const text = (tag, content) => {
    const element = document.createElement(tag);
    element.textContent = content;
    return element;
  };
  function action(label, callback) {
    const button = text('button', label);
    button.onclick = callback;
    return button;
  }
  for (const [key, label] of outcomes) {
    $('entry-result').add(new Option(label, key));
    $('journal-result').add(new Option(label, key));
  }
  for (const name of equipment) $('entry-gear').add(new Option(name, name));

  function place(entry) {
    if (!entry.location) return null;
    const { lat, lon } = entry.location;
    const city = clock.cities.find(c => c.lat === lat && c.lon === lon);
    return { lat, lon, offset: entry.offset, name: city?.name || '自定义地点' };
  }
  function replay(item) {
    const site = place(item);
    journal.close();
    localSky.replay(findTarget(item), item.ms, site);
    if (!site) notify('这条记录没有坐标，使用当前观测地回看');
  }
  function card(item) {
    const star = findTarget(item);
    const { date, time } = clock.civil(item.ms, item.offset);
    const row = document.createElement('article');
    const top = document.createElement('div');
    top.className = 'entry-top';
    const state = text('span', outcomes.get(item.result));
    state.dataset.result = item.result;
    top.append(text('h3', displayName(star)), state);
    row.append(top);
    const meta = [date + ' ' + time, clock.zone(item.offset)];
    if (item.location) meta.push(place(item).name);
    if (item.gear !== equipment[0]) meta.push(item.gear);
    row.append(text('small', meta.join(' · ')));
    if (item.note) row.append(text('p', item.note));
    const controls = document.createElement('div');
    controls.className = 'entry-actions';
    controls.append(action('回看星图', () => replay(item)), action('编辑', () => edit(item)));
    row.append(controls);
    return row;
  }
  function display(message = '') {
    const query = $('journal-query').value.trim().toLowerCase();
    const result = $('journal-result').value;
    const list = [...entries.values()].filter(item => {
      if (result && item.result !== result) return false;
      if (!query) return true;
      const star = findTarget(item);
      const fields = [star.label, star.figure.title, star.hip ? 'HIP ' + star.hip : '太阳系', ...star.aliases, item.gear,
        item.note, place(item)?.name, clock.civil(item.ms, item.offset).date];
      return fields.some(value => value?.toLowerCase().includes(query));
    }).sort((a, b) => b.ms - a.ms);
    $('journal-count').textContent = query || result ? '匹配 ' + list.length + ' 条' : '共 ' + entries.size + ' 条';
    $('journal-status').textContent = collection.volatile.size ? transient : message;
    const rows = $('entry-list');
    rows.replaceChildren(...list.slice(0, pageSize).map(card));
    if (!list.length) {
      rows.append(text('p', entries.size ? '没有符合条件的记录。' : '先选一颗星，记下想观测的时刻，或留下今晚的发现。'));
    }
    $('more-entries').hidden = list.length <= pageSize;
  }
  function open(message = '') {
    $('journal-query').value = $('journal-result').value = '';
    pageSize = 20;
    display(message);
    if (!journal.open) journal.showModal();
    journal.scrollTop = 0;
  }
  $('open-journal').onclick = () => open();
  $('journal-query').oninput = $('journal-result').onchange = () => { pageSize = 20; display() };
  $('journal-query').onkeydown = event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      journal.close();
    }
  };
  $('more-entries').onclick = () => { pageSize += 20; display() };

  function readForm() {
    const data = {
      id: draft.id, target: draft.target, offset: draft.offset,
      ms: clock.instant($('entry-date').value, $('entry-time').value, draft.offset),
      result: $('entry-result').value, gear: $('entry-gear').value, note: $('entry-note').value
    };
    if ($('entry-location').checked) data.location = { lat: draft.lat, lon: draft.lon };
    return data;
  }
  function edit(item = null, preview = null) {
    editing = item;
    const active = preview || localSky.snapshot();
    const star = item ? findTarget(item) : preview?.target || target();
    const site = item ? place(item) : active.site;
    const offset = item?.offset ?? site.offset;
    const { date, time } = clock.civil(item?.ms ?? active.ms, offset);
    const id = item?.id || Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
    draft = { id, target:star.key, offset, lat:site?.lat, lon:site?.lon, fromPlan:!!preview };
    $('editor-title').textContent = item ? '编辑记录' : preview ? '记为计划' : '记一笔';
    $('entry-star').textContent = star.label;
    $('entry-id').textContent = star.body ? '太阳系' : 'HIP ' + star.hip;
    $('entry-date').value = date;
    $('entry-time').value = time;
    $('entry-zone').textContent = clock.zone(offset);
    $('entry-result').value = item?.result || 'planned';
    $('entry-gear').value = item?.gear || equipment[0];
    $('entry-note').value = item?.note || '';
    $('entry-location').checked = !!item?.location;
    $('entry-location').parentElement.hidden = !site;
    $('entry-place').textContent = site ? '保存这次观测的坐标（' + site.name + '）' : '';
    $('entry-tip').textContent = site ? '坐标仅保存在这条记录内。请确认时间为观测地的当地时间。' :
      '这条记录未保存坐标，回看时使用当前观测地。';
    if (star.body === 'Sun') $('entry-tip').textContent = '请勿直视太阳。' + $('entry-tip').textContent;
    $('editor-status').textContent = collection.volatile.has('entries') ? transient : '';
    $('delete-entry').hidden = !item;
    initial = JSON.stringify(readForm());
    editor.showModal();
    editor.scrollTop = 0;
  }
  $('new-entry').onclick = $('write-entry').onclick = () => edit();
  function changed() {
    return editor.open && JSON.stringify(readForm()) !== initial;
  }
  function warnOnLeave(event) {
    if (!changed()) return;
    event.preventDefault();
    event.returnValue = true;
  }
  // Only register the browser warning for a dirty form. Never put an
  // unfinished observing note or its location in persistent storage.
  function updateWarning() {
    if (changed()) window.addEventListener('beforeunload',warnOnLeave);
    else window.removeEventListener('beforeunload',warnOnLeave);
  }
  editor.addEventListener('input',updateWarning);
  editor.addEventListener('change',updateWarning);
  editor.addEventListener('close',updateWarning);
  editor.addEventListener('cancel', event => {
    if (changed() && !confirm('放弃这次未保存的修改？')) event.preventDefault();
  });
  function stale() {
    if (JSON.stringify(entries.get(draft.id) || null) === JSON.stringify(editing)) return false;
    $('editor-status').textContent = '记录已在其他页面更改，关闭后请重新打开。';
    return true;
  }
  $('entry-form').onsubmit = event => {
    event.preventDefault();
    if (stale()) return;
    try {
      collection.save(readForm());
    } catch (error) {
      $('editor-status').textContent = error.message;
      return;
    }
    editor.close();
    if (draft.fromPlan) $('plan').close();
    open('已保存' + displayName(findTarget(draft)) + '的记录。');
  };
  $('delete-entry').onclick = () => {
    if (!editing || stale() || !confirm('删除这条观测记录？删除后无法撤销。')) return;
    collection.remove(editing.id);
    editor.close();
    display('已删除一条记录。');
  };

  function clearPreview() {
    readSequence++;
    pending = null;
    $('transfer-status').textContent = '';
    $('restore-places').hidden = $('restore-apply').hidden = true;
    $('restore-location').checked = false;
  }
  $('backup-open').onclick = () => {
    clearPreview();
    const count = [...entries.values()].filter(item => item.location).length;
    $('backup-count').textContent = entries.size + ' 条观测记录 · ' + favorites.size + ' 个收藏 · ' + count + ' 条含坐标';
    $('backup-location').disabled = count === 0;
    $('backup-location').checked = false;
    $('backup-file').value = '';
    transfer.showModal();
    transfer.scrollTop = 0;
  };
  transfer.addEventListener('close', clearPreview);
  $('choose-backup').onclick = () => { $('backup-file').value = ''; $('backup-file').click() };
  $('download-backup').onclick = () => {
    const json = collection.backup($('backup-location').checked);
    const file = new Blob([json], { type:'application/json' });
    const today = clock.civil(Date.now(), -new Date().getTimezoneOffset());
    downloadBlob(file, '观星备份-' + today.date + '.json');
  };
  $('backup-file').onchange = async () => {
    clearPreview();
    const seq = readSequence;
    const file = $('backup-file').files[0];
    if (!file) return;
    try {
      if (file.size > 16*1024*1024) throw new Error('文件超过 16 MiB');
      const raw = await file.text();
      if (seq !== readSequence) return;
      const changes = collection.preview(raw);
      const messages = [file.name + ' 将新增 ' + changes.entries.length + ' 条记录和 ' + changes.favorites.length + ' 个收藏。'];
      if (changes.skipped) messages.push('跳过已有的 ' + changes.skipped + ' 条记录。');
      if (changes.conflicts) messages.push('其中 ' + changes.conflicts + ' 条内容不同，保留本机版本。');
      if (changes.locations) messages.push('新增记录中有 ' + changes.locations + ' 条含坐标。');
      $('transfer-status').textContent = messages.join('');
      $('restore-places').hidden = !changes.locations;
      $('restore-apply').hidden = !changes.entries.length && !changes.favorites.length;
      pending = raw;
    } catch (error) {
      if (seq === readSequence) $('transfer-status').textContent = error.message + '。没有导入任何内容。';
    }
  };
  $('restore-apply').onclick = () => {
    if (!pending) return;
    const added = collection.merge(pending, $('restore-location').checked);
    updateBookmark();
    transfer.close();
    open('已合并 ' + added.entries.length + ' 条记录和 ' + added.favorites.length + ' 个收藏。');
  };
  window.addEventListener('storage', event => {
    collection.sync(event.key);
    updateBookmark();
    if (journal.open) display();
    if (transfer.open && pending) {
      clearPreview();
      $('backup-file').value = '';
      $('transfer-status').textContent = '本机数据已更新，请重新选择文件进行预览。';
    }
  });
  return { plan: preview => edit(null, preview) };
}
