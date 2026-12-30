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

// The page defines the runtime dependencies. Only ship referenced scripts
// and styles in the public source directories, never whole directories.
const html = read('index.html').toString();
const files = new Set(['assets/mark.svg','NOTICE.md']);
for (const [,file] of html.matchAll(/(?:<script src|<link rel="stylesheet" href)="([^"]+)"/g)) {
  if (!/^(?:src\/[\w-]+\.(?:js|css)|data\/[\w-]+\.js|vendor\/astronomy\.browser\.min\.js)$/.test(file)) {
    throw new Error('请检查要发布的页面资源 ' + file);
  }
  if (file !== 'src/style.css') files.add(file);
}
for (const file of files) write(file, read(file));
write('LICENSE.txt', read('LICENSE'));
write('index.html', html.replace('href="LICENSE"', 'href="LICENSE.txt"'));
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
