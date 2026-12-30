'use strict';

// Geometry is fixed in the atlas frame, even while the main chart is
// showing a local horizon, a different clock, or a rotated view.
function createExercises(catalog, random = Math.random) {
  const charts = new Map();
  const regions = catalog.areas.map(a => a.title);
  const quadrants = catalog.quadrants.map(q => q.name);
  const region = f => f.kind === 'mansion' ? quadrants[f.group] : regions[f.group];
  const letters = 'ABCD';

  function shuffled(values) {
    const list = [...values];
    for (let i = list.length-1; i > 0; i--) {
      const j = Math.floor(random()*(i+1));
      [list[i],list[j]] = [list[j],list[i]];
    }
    return list;
  }
  function diagram(figure) {
    if (charts.has(figure)) return charts.get(figure);
    const xs = figure.members.map(s => s.fixedX), ys = figure.members.map(s => s.fixedY);
    const x0 = (Math.min(...xs)+Math.max(...xs))/2;
    const y0 = (Math.min(...ys)+Math.max(...ys))/2;
    const scale = figure.members.length === 1 ? 1250 :
      Math.min(366/(Math.max(...xs)-Math.min(...xs)),162/(Math.max(...ys)-Math.min(...ys)));
    const point = s => ({ x:210 + (s.fixedX-x0)*scale, y:108 + (s.fixedY-y0)*scale, star:s });
    const members = new Map(figure.members.map(s => [s, point(s)]));
    const paths = figure.segments.map(([a,b]) => [members.get(a),members.get(b)]);
    const diagram = { members, paths, point };
    charts.set(figure, diagram);
    return diagram;
  }
  function field(figure) {
    const map = diagram(figure);
    const dots = [];
    for (const s of catalog.stars.values()) {
      if (s.dec < -60 || map.members.has(s)) continue;
      const p = map.point(s);
      if (p.x > 0 && p.x < 420 && p.y > 0 && p.y < 216) dots.push(p);
    }
    return dots.sort((a,b) => a.star.mag-b.star.mag).slice(0,110);
  }

  // Keep letter markers separated, skip uncertain historical names, and
  // spread alternatives across the figure rather than hiding nearby stars.
  function markers(figure, first) {
    const points = [...diagram(figure).members.values()].filter(p => !p.star.name.includes('?'));
    if (!points.length) return [];
    const initial = first ? points.find(p => p.star === first) : points[0];
    if (!initial) return [];
    const selected = [initial];
    while (selected.length < letters.length) {
      let next, farthest = 44;
      for (const point of points) {
        const nearest = Math.min(...selected.map(p => Math.hypot(p.x-point.x,p.y-point.y)));
        if (nearest > farthest) { next = point; farthest = nearest }
      }
      if (!next) break;
      selected.push(next);
    }
    return selected.map(p => p.star);
  }
  const available = new Map(catalog.figures.map(f => [f,
    f.members.filter(s => !s.name.includes('?') && markers(f,s).length >= 3)]));
  function pool(mode, group, favorites = new Set()) {
    return catalog.figures.filter(f => {
      if (mode === 'shape' && f.members.length < 3) return false;
      if (mode === 'locate' && !available.get(f).length) return false;
      if (group === 'all') return true;
      if (group === 'saved') return favorites.has(f.id) || (f.area && favorites.has(f.area.id));
      if (group === 'mansions') return f.kind === 'mansion';
      if (group === 'enclosures') return f.kind === 'figure' && f.group < 3;
      return region(f) === group;
    });
  }
  function question(mode, figure, previous) {
    let answer, prompt, options;
    const place = region(figure);
    if (mode === 'shape') {
      answer = figure.title;
      prompt = '这组连线属于哪个星官？';
      const others = pool(mode,'all').filter(f => f !== figure && f.kind === figure.kind);
      const distractors = shuffled(others).slice(0,3).map(f => f.title);
      options = shuffled([answer,...distractors]);
    } else if (mode === 'locate') {
      answer = previous || shuffled(available.get(figure))[0];
      prompt = figure.title + '中的「' + answer.name + '」在哪个位置？';
      options = shuffled(markers(figure,answer));
    } else {
      answer = place;
      prompt = figure.title + (figure.kind === 'mansion' ? '属于哪一象？' : '在本图中归在哪一组？');
      options = shuffled(figure.kind === 'mansion' ? quadrants : regions);
    }
    return {
      mode, figure, prompt, answer, place,
      choices:options.map((value,i) => ({ value, label:mode === 'locate' ? letters[i] : value }))
    };
  }
  function round(questions) {
    const responses = [];
    let index = 0;
    const current = () => questions[index];
    function submit(value) {
      if (!current() || responses.length > index) return false;
      if (value !== null && !current().choices.some(opt => opt.value === value)) return false;
      const correct = current().answer === value;
      responses.push({ question:current(), value, correct });
      return true;
    }
    function next() {
      if (responses.length > index) index++;
    }
    const missed = () => responses.filter(r => !r.correct).map(r => r.question);
    function retry() {
      return round(shuffled(missed()).map(q => question(q.mode,q.figure,q.mode === 'locate' ? q.answer : null)));
    }
    return {
      total:questions.length, current, submit, next, retry, missed, responses,
      get index() { return index },
      get score() { return responses.filter(r => r.correct).length },
      get answered() { return responses.length > index }
    };
  }
  function start(mode, group, limit, favorites) {
    const figures = shuffled(pool(mode,group,favorites)).slice(0,limit);
    return round(figures.map(figure => question(mode,figure)));
  }
  return { region, diagram, field, pool, start };
}

function connectPractice({ $, catalog, favorites, locate }) {
  const library = $('library'), dialog = $('practice'), plot = $('practice-chart');
  const exercises = createExercises(catalog);
  const examples = {
    shape:'看未标名的连线，选出对应的星官。单星与双星不出题。',
    locate:'找出指定星名对应的字母。可直接点星图里的字母，也可以点下方选项。',
    region:'根据星官名称和星形，判断所属的四象或图鉴分组。单星、双星也会出现。'
  };
  const types = [...dialog.querySelectorAll('[data-exercise]')];
  let mode = 'shape', round;
  for (const name of [...catalog.quadrants.map(q=>q.name), ...catalog.areas.map(a=>a.title)]) {
    $('practice-group').add(new Option(name,name));
  }
  function node(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function graphic(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    plot.append(el);
    return el;
  }
  function draw(q) {
    const { members, paths } = exercises.diagram(q.figure);
    const names = q.mode === 'locate';
    const response = round.responses[round.index];
    plot.replaceChildren();
    plot.setAttribute('aria-label', '星图含 ' + members.size + ' 颗星和 ' + paths.length + ' 条连线。' +
      (names ? q.choices.map(c => {
        const p = members.get(c.value);
        return c.label + ' 在图宽 ' + Math.round(p.x/4.2) + '%、图高 ' + Math.round(p.y/2.16) + '% 处';
      }).join('，') : '金色圆环为图鉴默认星。'));
    for (const p of exercises.field(q.figure)) {
      graphic('circle',{ cx:p.x, cy:p.y, r:Math.max(.5,1.7-p.star.mag*.18), fill:'#abc7de', opacity:'.4' });
    }
    for (const [a,b] of paths) {
      graphic('line',{ x1:a.x, y1:a.y, x2:b.x, y2:b.y, stroke:'#dfbd84', 'stroke-width':1.7 });
    }
    for (const p of members.values()) {
      const r = Math.max(2.7,5.3-p.star.mag*.52);
      if (!names && p.star === q.figure.main) {
        graphic('circle',{ cx:p.x, cy:p.y, r:r+5, fill:'none', stroke:'#f8c16a', 'stroke-width':1.6 });
      }
      graphic('circle',{ cx:p.x, cy:p.y, r:r+4, fill:'#efc485', opacity:'.19' });
      graphic('circle',{ cx:p.x, cy:p.y, r, fill:'#fff1c6' });
    }
    if (!names) return;
    q.choices.forEach(({ value, label }, i) => {
      const p = members.get(value);
      const color = response && value === q.answer ? '#86e4c1' :
        response?.value === value ? '#ff9b80' : '#ffdb93';
      const marker = graphic('circle',{cx:p.x,cy:p.y,r:18,fill:'#081d32',stroke:color,'stroke-width':2});
      const letter = graphic('text',{x:p.x,y:p.y+7,'text-anchor':'middle',fill:color,'font-size':21});
      letter.textContent = label;
      if (!response) {
        marker.dataset.choice = letter.dataset.choice = i;
      }
    });
  }
  function page(name) {
    for (const key of ['setup','round','summary']) $('practice-' + key).hidden = key !== name;
    $('practice-home').hidden = name === 'setup';
    dialog.scrollTop = 0;
  }
  function setup() {
    round = null;
    page('setup');
    $('practice-launch').querySelector('span').textContent = '认星练习';
    describe();
  }
  function describe() {
    types.forEach(b => b.setAttribute('aria-pressed',b.dataset.exercise === mode));
    $('practice-example').textContent = examples[mode];
    const size = exercises.pool(mode,$('practice-group').value,favorites).length;
    const count = Math.min(size,+$('practice-size').value);
    $('practice-count').textContent = size ? '可选 ' + size + ' 个星官，本轮 ' + count + ' 题，不重复。' :
      '这个范围暂时没有合适的星官，试试其他题型或范围。';
    $('practice-start').disabled = !size;
  }
  types.forEach(button => button.onclick = () => { mode = button.dataset.exercise; describe() });
  $('practice-group').onchange = $('practice-size').onchange = describe;
  function open() {
    if (library.open) library.close();
    if (!round) setup();
    dialog.showModal();
    if (round?.current()) {
      (round.answered ? $('practice-next') : $('practice-question')).focus({preventScroll:true});
    } else if (round) $('practice-result').focus();
    else types.find(b => b.dataset.exercise === mode).focus();
  }
  function inspect(q) {
    dialog.close();
    locate(q.figure, q.mode === 'locate' ? q.answer : q.figure.main);
  }
  function finish() {
    page('summary');
    const missed = round.total-round.score;
    $('practice-result').textContent = round.total + ' 题答对 ' + round.score + ' 题' +
      (missed ? '，可重练 ' + missed + ' 题' : '，全部正确');
    $('practice-retry').hidden = !missed;
    const review = round.responses.map(({question:q,correct}) => {
      const detail = q.mode === 'locate' ? q.answer.label : q.place;
      const button = node('button','');
      button.dataset.result = correct ? 'correct' : 'missed';
      button.append(node('span',q.figure.title),node('small',detail),node('span',correct ? '答对' : '待复习'));
      button.onclick = () => inspect(q);
      return button;
    });
    $('practice-review').replaceChildren(...review);
    $('practice-review').scrollTop = 0;
    $('practice-result').focus({preventScroll:true});
  }
  function show() {
    if (!round.current()) return finish();
    const q = round.current();
    const answered = round.answered;
    if (!answered) page('round');
    $('practice-step').textContent = '第 ' + (round.index+1) + ' / ' + round.total + ' 题';
    $('practice-score').textContent = '答对 ' + round.score;
    $('practice-progress').max = round.total;
    $('practice-progress').value = round.responses.length;
    $('practice-question').textContent = q.prompt;
    draw(q);
    $('practice-key').textContent = '可按数字键 1 至 ' + q.choices.length + ' 选择';
    $('practice-tap').textContent = q.mode === 'locate' ? '点图中字母或下方选项' : '金圈标出图鉴默认星';
    $('practice-choices').classList.toggle('triple',q.choices.length === 3);
    $('practice-thinking').hidden = answered;
    $('practice-answered').hidden = !answered;
    $('practice-next').textContent = round.index+1 === round.total ? '查看结果' : '下一题';
    const response = round.responses[round.index];
    $('practice-choices').replaceChildren(...q.choices.map(({label,value},i) => {
      const button = node('button',label);
      button.prepend(node('kbd',String(i+1)));
      button.disabled = answered;
      if (answered && value === q.answer) button.dataset.result = 'correct';
      if (answered && value === response.value && !response.correct) button.dataset.result = 'missed';
      button.onclick = () => answer(i);
      return button;
    }));
    const feedback = $('practice-feedback');
    feedback.replaceChildren();
    if (!answered) {
      $('practice-question').focus({preventScroll:true});
      return;
    }
    const label = q.choices.find(c=>c.value === q.answer).label;
    const text = response.correct ? '答对了' : response.value === null ? '记住这一个' : '再看一次';
    const detail = q.mode === 'locate' ? label + ' 是' + q.answer.label + ' · HIP ' + q.answer.hip :
      q.figure.title + ' · ' + q.place + ' · ' + q.figure.members.length + ' 星';
    feedback.append(node('strong',text + '　' + detail),node('p',q.figure.description));
    $('practice-next').focus();
  }
  function answer(index) {
    if (!round?.current() || round.answered) return;
    const choice = round.current().choices[index];
    if (index !== null && !choice) return;
    if (round.submit(choice?.value ?? null)) show();
  }
  function start() {
    const next = exercises.start(mode,$('practice-group').value,+$('practice-size').value,favorites);
    if (!next.total) return setup();
    round = next;
    $('practice-launch').querySelector('span').textContent = '继续练习';
    show();
  }
  $('practice-launch').onclick = open;
  $('practice-start').onclick = $('practice-again').onclick = start;
  $('practice-home').onclick = setup;
  $('practice-reveal').onclick = () => answer(null);
  $('practice-map').onclick = () => inspect(round.current());
  $('practice-next').onclick = () => { round.next(); show() };
  $('practice-retry').onclick = () => { round = round.retry(); show() };
  plot.onclick = e => { if (e.target.dataset.choice !== undefined) answer(+e.target.dataset.choice) };
  dialog.addEventListener('keydown',e => {
    if (!dialog.open || !round?.current() || round.answered || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    const key = e.key.toUpperCase();
    const index = '1234'.indexOf(key);
    if (index >= 0) answer(index);
    else if (mode === 'locate' && 'ABCD'.includes(key)) answer('ABCD'.indexOf(key));
  });
  return { open };
}
