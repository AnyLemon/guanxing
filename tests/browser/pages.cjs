const assert = require('node:assert/strict');
const { resolve, relative } = require('node:path');
const { readdirSync } = require('node:fs');
const { checkArt } = require('./support.cjs');
const { checkWebLink } = require('./share.cjs');

// Simulate a Pages project under /guanxing/ using only files from dist/site/.
module.exports = async function checkPages(browser) {
  const root = resolve(__dirname, '../../dist/site');
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(e => !e.isDirectory()).map(e => relative(root, resolve(e.parentPath, e.name)).replaceAll('\\','/'));
  assert.deepEqual(files.sort(), [
    'src/app.js', 'src/catalog.js', 'src/chart.js', 'index.html', 'src/style.css', 'LICENSE.txt', 'NOTICE.md',
    'src/collection.js', 'src/journal.js', 'src/journal.css',
    'src/plan.css', 'src/schedule.js', 'src/week.js',
    'src/lunar.css', 'src/lunar.js',
    'src/picks.css', 'src/picks.js',
    'src/field.js', 'src/field.css',
    'src/practice.js', 'src/practice.css',
    'src/share.js', 'src/share.css', 'src/ruler.js',
    'assets/guardians.webp', 'assets/enclosures.webp', 'assets/mark.svg', 'assets/night.webp',
    'data/atlas.js', 'data/lore.js', 'data/sky.js', 'src/local.js', 'src/observer.js', 'src/plan.js', 'vendor/astronomy.browser.min.js'
  ].sort(), '请检查发布目录中的文件');
  const page = await browser.newPage();
  const base = 'https://example.invalid/guanxing/';
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = route.request().url();
    const file = url.slice(base.length) || 'index.html';
    if (!url.startsWith(base) || !files.includes(file)) {
      errors.push(url);
      return route.abort();
    }
    return route.fulfill({ path: resolve(root, file) });
  });
  await page.goto(base);
  assert.equal(await page.textContent('#title'), '角宿');
  await page.click('#next');
  assert.equal(await page.textContent('#title'), '亢宿');
  await page.click('#enclosures');
  assert.equal(await page.textContent('#title'), '紫微垣');
  await checkArt(page, '#art');
  await checkWebLink(page,base);
  await page.click('#local-sky');
  assert.equal(await page.textContent('#place'), '北京');
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Pages 子目录资源验证通过');
};
