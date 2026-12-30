'use strict';

// One object per figure and one object per star. The chart, search results,
// keyboard navigation and bookmarks all use the same identities.
function createCatalog(sky, lore, atlas) {
  // The atlas and recognition exercises share the same unrotated projection.
  const stars = new Map(sky.stars.map(([hip, ra, dec, mag]) => {
    const angle = (ra - 60) * Math.PI / 180, radius = (90 - dec) / 150;
    const fixedX = radius * Math.cos(angle), fixedY = radius * Math.sin(angle);
    return [hip, { hip, ra, dec, mag, name: sky.names[hip], fixedX, fixedY }];
  }));
  const quadrants = [
    { name: '东方青龙', color: '#7adcc4' },
    { name: '北方玄武', color: '#93c3f8' },
    { name: '西方白虎', color: '#e9dfc7' },
    { name: '南方朱雀', color: '#f19b7d' }
  ];
  const colors = ['#d5b7ff', '#f1ca84', '#f9a38a', '#8ccbe9'];
  const figures = [];
  const byId = new Map();
  // Paths can start in the middle of the numbering or branch. Keep the
  // picker in numerical order, with unnumbered stars such as 附耳 last.
  const ordinals = '一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六 十七 十八 十九 廿 廿一 廿二'.split(' ');
  function addFigure(entry, pairs) {
    const ids = sky.singles[entry.title] ? [sky.singles[entry.title]] : [...new Set(pairs.flat())];
    const members = ids.map(hip => stars.get(hip));
    function ordinal(star) {
      const number = ordinals.indexOf(star.name.slice(entry.title.length).replace(/\?$/, ''));
      return number === -1 ? ordinals.length : number;
    }
    members.sort((a, b) => ordinal(a) - ordinal(b));
    const segments = pairs.map(pair => pair.map(hip => stars.get(hip)));
    const main = entry.hip ? stars.get(entry.hip) : members.reduce((a, b) => a.mag <= b.mag ? a : b);
    const figure = { ...entry, members, segments, main };
    for (const star of members) star.figure = figure;
    figures.push(figure);
    byId.set(figure.id, figure);
    return figure;
  }
  const mansions = lore.map((item, index) => {
    const group = Math.floor(index / 7);
    // Preserve the v0.1 bookmark keys, e.g. '角' instead of '角宿'.
    return addFigure({
      ...item, kind: 'mansion', id: item.name, title: item.name + '宿', index,
      pinyin: item.pinyin + ' Xiù', group, color: quadrants[group].color
    }, sky.lines[item.name]);
  });
  const areas = atlas.map((item, group) => {
    const area = { ...item, kind: 'area', id: item.name, title: item.name, group, color: colors[group] };
    byId.set(area.id, area);
    area.figures = item.figures.map((f, index) => addFigure({
      ...f, kind: 'figure', id: f.name, title: f.name, pinyin: sky.readings[f.name],
      color: area.color, index, group, area
    }, sky.extra[f.name]));
    area.members = area.figures.flatMap(f => f.members);
    return area;
  });
  const namedStars = figures.flatMap(f => f.members);
  const targets = new Map();
  const familiar = new Map([
    [32349, '天狼星'], [69673, '大角星'], [91262, '织女星'], [97649, '牛郎星']
  ]);
  const normalize = s => s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f\s]/g, '')
    .replace(/v/g, 'u').replace(/\?$/, '');
  const starIndex = new Map();
  for (const star of namedStars) {
    star.key = 'hip:' + star.hip;
    targets.set(star.key, star);
    const aliases = [familiar.get(star.hip), ...(sky.aliases[star.hip] || [])].filter(Boolean);
    star.alias = aliases[0];
    star.aliasText = familiar.get(star.hip) || aliases.join('、');
    star.label = star.aliasText ? star.name + '（' + star.aliasText + '）' : star.name;
    star.aliases = aliases;
    for (const key of [star.name, ...aliases, String(star.hip)]) {
      const name = normalize(key);
      if (!starIndex.has(name)) starIndex.set(name, []);
      starIndex.get(name).push(star);
    }
  }
  starIndex.set('瑶光', [stars.get(67301)]);
  // Shared names such as 天枢 should list both stars, with the brighter first.
  for (const matches of starIndex.values()) matches.sort((a, b) => a.mag - b.mag);

  // These targets have no fixed place in the J2000 atlas. Their permanent
  // keys are independent of language, observer and the current ephemeris.
  const bodies = [
    ['Moon', '月亮', 'yuè liàng', '#e2edff', '月球', '月'],
    ['Sun', '太阳', 'tài yáng', '#ffcc73', '日'],
    ['Mercury', '水星', 'shuǐ xīng', '#bbd5e3', '辰星'],
    ['Venus', '金星', 'jīn xīng', '#fff0b2', '太白', '启明', '长庚', '太白金星'],
    ['Mars', '火星', 'huǒ xīng', '#ff9d7d', '荧惑'],
    ['Jupiter', '木星', 'mù xīng', '#ffcda8', '岁星'],
    ['Saturn', '土星', 'tǔ xīng', '#e6cd8b', '镇星', '填星']
  ].map(([body, name, pinyin, color, ...aliases]) => {
    const key = 'body:' + body;
    const label = name + '（' + (body === 'Sun' || body === 'Moon' ? body : aliases[0]) + '）';
    const obj = { body, name, key, color, label, aliases: [...aliases, body, pinyin] };
    obj.figure = { kind:'body', id:key, title:name, color, pinyin, main:obj, members:[obj] };
    byId.set(key, obj.figure);
    targets.set(key, obj);
    for (const key of [name, ...obj.aliases]) starIndex.set(normalize(key), [obj]);
    return obj;
  });

  function search(value) {
    const query = normalize(value).replace(/^hip(?=\d+$)/, '');
    if (!query) return [];
    const matchStar = star => ({ entry: star.figure, star });
    const exact = starIndex.get(query);
    if (exact) return exact.map(matchStar);
    if (query === '三垣') return areas.slice(0, 3).map(entry => ({ entry }));
    if (query === '二十八宿') return mansions.map(entry => ({ entry }));
    if (query === '北斗七星') return byId.get('北斗').members.map(matchStar);
    if (['日月五星', '七曜', '太阳系'].includes(query)) return bodies.map(matchStar);
    if (['五星', '行星'].includes(query)) return bodies.slice(2).map(matchStar);
    const results = [];
    for (const entry of byId.values()) {
      const keys = [entry.title, entry.pinyin];
      if (entry.kind === 'mansion') keys.push(quadrants[entry.group].name, entry.modern);
      if (entry.kind === 'area') keys.push(entry.theme);
      if (entry.kind === 'body') keys.push(...entry.main.aliases);
      if (keys.some(k => normalize(k).includes(query))) results.push({ entry });
    }
    // Exact names (including '北极', distinct from '北极星') lead directly to
    // the entry. Partial star names remain useful when several stars match.
    const direct = results.filter(r => [r.entry.title, r.entry.pinyin].some(x => normalize(x) === query));
    if (direct.length) return direct;
    for (const s of namedStars) {
      if (results.some(r => r.entry === s.figure && !r.star)) continue;
      if (normalize(s.name).includes(query) || s.aliases.some(key => key.includes(query))) results.push(matchStar(s));
    }
    return results;
  }

  return { stars, namedStars, targets, bodies, figures, mansions, areas, quadrants, byId, search };
}
