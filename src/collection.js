'use strict';

// Persist only catalog keys and user input. Never serialise catalog objects:
// projected positions vary with time and figure membership is circular.
function createCollection(catalog, clock, openStorage) {
  const keys = { favorites: 'guanxing.favorites.v1', entries: 'guanxing.observations.v1' };
  const outcomes = new Map([['planned', '待观测'], ['seen', '已看到'], ['missed', '未找到']]);
  const equipment = ['未记录', '肉眼', '双筒望远镜', '天文望远镜', '相机', '其他'];
  const favorites = new Set();
  const entries = new Map();
  const volatile = new Set();
  const previous = new Map();

  function entry(value) {
    if (!value || typeof value !== 'object') throw new Error('记录内容无效');
    const { id, target, ms, offset, result, gear, note, location } = value;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(id) || !catalog.targets.has(target) ||
        !Number.isSafeInteger(ms) || ms % clock.minute !== 0 ||
        !clock.validSite({lat:0, lon:0, offset}) || !outcomes.has(result) || !equipment.includes(gear) ||
        typeof note !== 'string' || note.length > 1000) throw new Error('记录字段无效');
    const [lo, hi] = clock.bounds(offset);
    if (ms < lo || ms > hi) throw new Error('观测时间超出范围');
    const record = { id, target, ms, offset, result, gear, note };
    if (location != null) {
      const { lat, lon } = location;
      if (!clock.validSite({lat, lon, offset})) throw new Error('地点坐标无效');
      record.location = { lat, lon };
    }
    return record;
  }

  function parseEntries(raw) {
    if (!Array.isArray(raw)) throw new Error('缺少观测记录');
    const all = new Map();
    for (const row of raw) {
      const validated = entry(row);
      if (all.has(validated.id)) throw new Error('备份里有重复的记录编号');
      all.set(validated.id, validated);
    }
    return all;
  }

  function load(name) {
    if (volatile.has(name)) return false;
    try {
      const raw = openStorage().getItem(keys[name]);
      const parsed = raw === null ? [] : JSON.parse(raw);
      if (name === 'favorites') {
        if (!Array.isArray(parsed)) throw new Error('收藏格式无效');
        favorites.clear();
        for (const id of parsed) if (catalog.byId.has(id)) favorites.add(id);
      } else {
        const all = parseEntries(parsed);
        entries.clear();
        for (const [id, item] of all) entries.set(id, item);
      }
      previous.set(name, raw);
      return true;
    } catch {
      // A broken or inaccessible copy must not be replaced with an empty one.
      volatile.add(name);
      return false;
    }
  }
  for (const name of Object.keys(keys)) load(name);

  function persist(name) {
    if (volatile.has(name)) return false;
    try {
      const storage = openStorage();
      if (previous.get(name) !== storage.getItem(keys[name])) throw new Error('另一页修改了数据');
      const raw = JSON.stringify(name === 'favorites' ? [...favorites] : [...entries.values()]);
      storage.setItem(keys[name], raw);
      previous.set(name, raw);
      return true;
    } catch {
      volatile.add(name);
      return false;
    }
  }
  function toggle(id) {
    if (!catalog.byId.has(id)) throw new Error('没有这个图鉴条目');
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    return persist('favorites');
  }
  function save(row) {
    const record = entry(row);
    entries.set(record.id, record);
    return persist('entries');
  }
  function remove(id) {
    if (!entries.delete(id)) return false;
    return persist('entries');
  }
  function backup(includeLocations = false) {
    const records = Array.from(entries.values(), item => {
      const row = { ...item };
      if (!includeLocations) delete row.location;
      return row;
    });
    return JSON.stringify({
      format: 'guanxing-backup', version: 1, favorites: [...favorites], observations: records
    }, null, 2);
  }
  function preview(text) {
    let parsed;
    try { parsed = JSON.parse(text) } catch { throw new Error('无法解析 JSON 文件') }
    if (!parsed || parsed.format !== 'guanxing-backup' || parsed.version !== 1 ||
        !Array.isArray(parsed.favorites)) throw new Error('请选择支持的观星备份文件');
    const records = parseEntries(parsed.observations);
    const additions = [];
    let conflicts = 0;
    for (const [id, item] of records) {
      if (!entries.has(id)) additions.push(item);
      else if (JSON.stringify(entries.get(id)) !== JSON.stringify(item)) conflicts++;
    }
    const saved = new Set(parsed.favorites);
    for (const id of saved) if (!catalog.byId.has(id)) throw new Error('备份中有无法识别的收藏');
    return {
      entries: additions, favorites: [...saved].filter(id => !favorites.has(id)),
      skipped: records.size - additions.length, conflicts,
      locations: additions.filter(item => item.location).length
    };
  }
  function merge(text, includeLocations) {
    // Validate the complete document before either collection is changed.
    const added = preview(text);
    for (const item of added.entries) {
      if (!includeLocations) delete item.location;
      entries.set(item.id, item);
    }
    for (const id of added.favorites) favorites.add(id);
    if (added.entries.length) persist('entries');
    if (added.favorites.length) persist('favorites');
    return added;
  }
  function sync(key) {
    for (const name of Object.keys(keys)) if (key === null || keys[name] === key) load(name);
  }

  return { favorites, entries, outcomes, equipment, volatile, save, remove, toggle, backup, preview, merge, sync };
}
