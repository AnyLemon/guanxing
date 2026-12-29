// Optional browser checks. Running the site itself needs no packages.
const assert = require('node:assert/strict');
const { resolve, relative } = require('node:path');
const { readFileSync, readdirSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function check(browser, file) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(8000);
  await page.context().setOffline(true);
  const standalone = file === 'dist/观星-离线版.html';
  const url = pathToFileURL(resolve(__dirname, '..', file)).href;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', r => errors.push(r.url().slice(0, 80)));
  page.on('request', r => {
    if (/^https?:/.test(r.url()) || (standalone && r.url().startsWith('file:') && r.url() !== url)) {
      errors.push(r.url());
    }
  });
  await page.goto(url);
  const title = () => page.textContent('#title');
  assert.equal(await title(), '角宿');
  const artReady = await page.evaluate(async () => {
    for (const selector of ['body', '#art']) {
      const source = getComputedStyle(document.querySelector(selector)).backgroundImage;
      if (!source.startsWith('url("')) return false;
      const image = new Image();
      image.src = source.slice(5, -2);
      await image.decode();
    }
    return true;
  });
  assert(artReady, '山水和四象应能离线加载');
  const bibliography = readFileSync(resolve(__dirname, '../data/LORE.md'), 'utf8');
  const sources = Array.from(bibliography.matchAll(/\]\((https:\/\/[^)]+)\)/g), match => match[1]);
  const references = await page.locator('#references a').evaluateAll(links => links.map(a => a.getAttribute('href')));
  assert(sources.length > 0);
  assert.deepEqual(references.sort(), sources.sort(), '观星指南的图鉴来源与 data/LORE.md 不一致');
  assert.match(await page.textContent('#help'), /CC BY-SA 4\.0/);
  if (standalone) {
    const license = readFileSync(resolve(__dirname, '../LICENSE'), 'utf8').trim();
    assert.equal((await page.textContent('.license pre')).trim(), license);
  }

  const { x, y, width, height } = await page.locator('#sky').boundingBox();
  const cx = x + width / 2, cy = y + height / 2, r = height / 2 - 58;
  const names = '角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸';
  for (let i = 0; i < names.length; i++) {
    const a = Math.PI + (i - 3) * Math.PI / 14;
    await page.mouse.click(cx + r * Math.cos(a), cy + r * Math.sin(a));
    assert.equal(await title(), names[i] + '宿');
  }
  await page.click('#next');
  assert.equal(await title(), '角宿');
  await page.click('#prev');
  assert.equal(await title(), '轸宿');
  await page.keyboard.press('/');
  await page.fill('#query', '参宿四');
  await page.keyboard.press('Enter');
  assert.equal(await title(), '参宿');
  await page.click('#plus');
  assert.equal(await page.textContent('#zoom'), '1.5×');
  await page.click('#reset');
  assert.equal(await page.textContent('#zoom'), '1.0×');
  await page.click('#layers');
  assert(await page.locator('[data-layer="lines"]').evaluate(el => el === document.activeElement));
  await page.keyboard.press('Space');
  assert.equal(await page.isChecked('[data-layer="lines"]'), false);
  await page.keyboard.press('Escape');
  assert(await page.locator('#layers').evaluate(el => el === document.activeElement));
  assert(await page.isHidden('#options'));
  await page.click('#fav');
  await page.reload();
  await page.click('#browse');
  await page.click('#saved');
  assert.equal(await page.locator('#matches button').count(), 1);
  await page.click('#matches button');
  assert.equal(await title(), '参宿');
  await page.click('#search');
  for (const [query, name] of [
    ['牛郎星', '河鼓二'], ['织女星', '织女一'], ['HIP 91262', '织女一'],
    ['HIP 66249', '角宿二'], ['翼宿十一', '翼宿十一?'], ['jiao xiu', '角宿']
  ]) {
    await page.fill('#query', query);
    assert.equal(await page.locator('#matches button').count(), 1, query);
    assert((await page.textContent('#matches button')).includes(name), query);
  }
  await page.fill('#query', '北斗七星');
  assert.equal(await page.locator('#matches button').count(), 7);
  await page.keyboard.press('Escape');
  for (const width of [320, 360, 390, 430, 768, 864, 1024, 1280, 1536, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.getByRole('button', { name: '星宿图鉴' }).isVisible(), width + 'px 图鉴入口');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + 'px 横向溢出');
  }
  assert.deepEqual(errors, []);
  console.log(file, '离线浏览验证通过');
  await page.close();
}

// Simulate a Pages project under /guanxing/ using only files from dist/site/.
async function checkPages(browser) {
  const root = resolve(__dirname, '../dist/site');
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(e => !e.isDirectory()).map(e => relative(root, resolve(e.parentPath, e.name)).replaceAll('\\','/'));
  assert.deepEqual(files.sort(), [
    'src/app.js', 'src/chart.js', 'index.html', 'src/style.css', 'LICENSE.txt', 'NOTICE.md',
    'assets/guardians.webp', 'assets/mark.svg', 'assets/night.webp', 'data/lore.js', 'data/sky.js'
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
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Pages 子目录资源验证通过');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const file of ['index.html', 'dist/site/index.html', 'dist/观星-离线版.html']) await check(browser, file);
    await checkPages(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1 });
