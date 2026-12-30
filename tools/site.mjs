// Only these public resources are deployed to Pages. The editable PNGs stay in source.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const site = new URL('dist/site/', root);
const read = file => readFileSync(new URL(file, root));
let total = 0;
function write(file, content) {
  const target = new URL(file, site);
  mkdirSync(new URL('.', target), {recursive: true});
  writeFileSync(target, content);
  total += Buffer.byteLength(content);
}

for (const file of [
  'src/app.js', 'src/catalog.js', 'src/chart.js', 'src/local.js', 'src/observer.js', 'src/plan.js',
  'src/collection.js', 'src/journal.js', 'src/journal.css',
  'src/plan.css', 'src/schedule.js', 'src/week.js',
  'src/field.js', 'src/field.css',
  'src/practice.js', 'src/practice.css',
  'src/share.js', 'src/share.css', 'src/ruler.js',
  'vendor/astronomy.browser.min.js', 'data/lore.js', 'data/atlas.js', 'data/sky.js', 'assets/mark.svg', 'NOTICE.md'
]) {
  write(file, read(file));
}
write('LICENSE.txt', read('LICENSE'));
write('index.html', read('index.html').toString().replace('href="LICENSE"', 'href="LICENSE.txt"'));
let css = read('src/style.css').toString();
for (const name of ['night', 'guardians', 'enclosures']) {
  const src = 'assets/' + name + '.png';
  const dest = 'assets/' + name + '.webp';
  const image = await sharp(read(src)).webp({ quality: 94, effort: 5, smartSubsample: true }).toBuffer();
  write(dest, image);
  css = css.replaceAll(src, dest);
}
write('src/style.css', css);
console.log('dist/site/', (total / 1024 / 1024).toFixed(2) + ' MiB');
