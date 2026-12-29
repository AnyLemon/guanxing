// Regenerate the local sky dataset. Inputs and attribution are in data/SOURCES.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

function input(path, sha256) {
  const bytes = readFileSync(path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256,
    '原始数据与 data/SOURCES.md 记录的版本不符，请检查文件与授权');
  return bytes.toString('utf8');
}

const [, , hygPath, chinesePath] = process.argv;
assert(chinesePath, '用法：node tools/build-sky.mjs hygdata_v41.csv index.json');
const hyg = input(hygPath, 'd9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd');
const chinese = JSON.parse(input(chinesePath, 'f81e5d65a5b1c2e48d93fe30e2c4d0d1507352a0cd50ca6cbd209b65008b2674'));
const mansions = [...'角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸'];
const guides = '北斗 北极 五帝座 五车 织女 河鼓 天津 太微左垣 太微右垣 紫微左垣 紫微右垣 天市左垣 天市右垣 王良 文昌'.split(' ');
const names = {};

function segments(name) {
  const match = chinese.constellations.find(c => c.common_name.native === name);
  assert(match?.lines.length, '缺少星官 ' + name);
  return match.lines.flatMap(path => {
    for (const hip of path) {
      const starName = chinese.common_names['HIP ' + hip]?.[0].native;
      assert(starName, '缺少星名 ' + hip);
      names[hip] = starName;
    }
    return path.slice(1).map((end, i) => [path[i], end]);
  });
}

const lines = Object.fromEntries(mansions.map(name => [name, segments(name + '宿')]));
const extra = Object.fromEntries(guides.map(name => [name, segments(name)]));
const anchors = Object.fromEntries(mansions.map((name, i) => {
  const hip = chinese.lunar_system.defining_stars[i];
  assert.equal(names[hip], name + '宿一');
  return [name, hip];
}));

// The pinned CSV has no commas inside fields. Check the column count on each row.
const stars = [];
const seen = new Set();
for (const row of hyg.trimEnd().split(/\r?\n/).slice(1)) {
  const fields = row.split(',');
  assert.equal(fields.length, 37);
  const hip = Number(fields[1]);
  const mag = Number(fields[13]);
  if (!hip || (mag > 6.5 && !names[hip])) continue;
  const ra = Number((Number(fields[7]) * 15).toFixed(5));
  const dec = Number(Number(fields[8]).toFixed(5));
  assert(ra >= 0 && ra < 360 && dec >= -90 && dec <= 90 && Number.isFinite(mag));
  assert(!seen.has(hip), '重复 HIP ' + hip);
  seen.add(hip);
  stars.push([hip, ra, dec, mag]);
}
for (const hip of Object.keys(names)) assert(seen.has(Number(hip)), '缺少 HIP ' + hip);

const header = `// CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
// Filtered and converted from HYG v4.1 (David Nash / Astronexus)
// and Stellarium Chinese sky culture (Karrie Berglund, Sun Shuwei).
// Sources and changes: data/SOURCES.md. Regenerate with tools/build-sky.mjs.
`;
const data = { stars, lines, extra, anchors, names };
writeFileSync(new URL('../data/sky.js', import.meta.url), header + 'window.SKY=' + JSON.stringify(data) + ';\n');
console.log(stars.length, '颗恒星，', Object.keys(names).length, '个连线端点');
