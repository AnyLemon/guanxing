const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const env = { window:{} };
for (const file of ['data/sky','data/lore','data/atlas','src/catalog','src/practice']) {
  runInNewContext(readFileSync(join(__dirname,'..',file+'.js'),'utf8'),env);
}
const { SKY, LORE, ATLAS } = env.window;
const catalog = env.createCatalog(SKY, LORE, ATLAS);
let seed = 19;
const exercises = env.createExercises(catalog, () => (seed = seed * 16807 % 2147483647)/2147483647);

test('练习沿用固定星图，连线不变，每轮不重复且恰有一个正确选项', () => {
  for (const [mode, count] of [['shape',50],['locate',50],['region',60]]) {
    const round = exercises.start(mode,'all',60);
    const used = new Set();
    while (round.current()) {
      const { figure, answer, choices } = round.current();
      assert(!used.has(figure));
      used.add(figure);
      assert.equal(choices.filter(c=>c.value===answer).length,1);
      assert.equal(new Set(choices.map(c=>c.label)).size, choices.length);
      assert.ok(choices.length >= 3 && choices.length <= 4);
      const { members, paths } = exercises.diagram(figure);
      assert.equal(paths.length,figure.segments.length);
      for (const [i,[a,b]] of paths.entries()) {
        assert.equal(a.star,figure.segments[i][0]);
        assert.equal(b.star,figure.segments[i][1]);
      }
      for (const point of members.values()) {
        assert.ok(point.x >= 26 && point.x <= 394 && point.y >= 26 && point.y <= 190);
        const before = point.x;
        point.star.x = .93; // simulate a new horizon projection
        assert.equal(exercises.diagram(figure).point(point.star).x,before);
      }
      assert.ok(round.submit(answer));
      assert.equal(round.submit(null),false);
      round.next();
    }
    assert.equal(round.score,count);
    assert.equal(round.total,count);
    assert.equal(round.missed().length,0);
  }
});

test('找星名时选项不遮挡彼此，避开存疑星名，重练保留原目标', () => {
  for (let n=0;n<10;n++) {
    const round = exercises.start('locate','all',60);
    const missed = new Map();
    while (round.current()) {
      const { figure, choices, answer } = round.current();
      const points = [];
      for (const {value} of choices) {
        assert(!value.name.includes('?'));
        const p = exercises.diagram(figure).members.get(value);
        for (const other of points) assert.ok(Math.hypot(p.x-other.x,p.y-other.y)>44);
        points.push(p);
      }
      if (round.index%2 === 0) {
        round.submit(answer);
      } else {
        missed.set(figure,answer);
        round.submit(round.index%3 === 0 ? null : choices.find(c=>c.value !== answer).value);
      }
      round.next();
    }
    const retry = round.retry();
    assert.equal(retry.total,missed.size);
    while (retry.current()) {
      const { figure, answer } = retry.current();
      assert.equal(missed.get(figure),answer);
      assert.equal(retry.submit('未知选项'),false);
      retry.next();
      assert.equal(retry.current().answer,answer);
      retry.submit(answer);
      retry.next();
    }
    assert.equal(retry.score,retry.total);
  }
});

test('练习范围区分三垣、其他和四象，收藏总览覆盖本组，缺少可用星官时允许空集', () => {
  const pool = (group,keys=[])=>exercises.pool('region',group,new Set(keys));
  assert.equal(pool('enclosures').length,24);
  assert.equal(pool('mansions').length,28);
  assert.equal(pool('其他星官').length,8);
  assert.equal(pool('东方青龙').length,7);
  assert.equal(pool('saved',['紫微垣','北斗','角','body:Moon']).length,9);
  assert.equal(pool('saved',['body:Moon']).length,0);
  assert.equal(exercises.pool('shape','saved',new Set(['角','天狼'])).length,0);
  assert.equal(exercises.start('region','紫微垣',5).total,5);
  assert.equal(exercises.start('locate','all',10).total,10);
});
