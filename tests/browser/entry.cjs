const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { desktop, offline, checkArt } = require('./support.cjs');
const { checkAtlas, checkFavorites } = require('./atlas.cjs');
const checkLocalSky = require('./local.cjs');

module.exports = async function checkEntry(browser, file) {
  const { page, url, standalone, finish } = await offline(browser, desktop, file);
  await page.goto(url);
  const title = () => page.textContent('#title');
  assert.equal(await title(), '角宿');
  await checkArt(page, 'body', '#art');
  const bibliography = readFileSync(resolve(__dirname, '../../data/LORE.md'), 'utf8');
  const sources = Array.from(bibliography.matchAll(/\]\((https:\/\/[^)]+)\)/g), match => match[1]);
  const references = await page.locator('#references a').evaluateAll(links => links.map(a => a.getAttribute('href')));
  assert(sources.length > 0);
  assert.deepEqual(references.sort(), sources.sort(), '观星指南的图鉴来源与 data/LORE.md 不一致');
  assert.match(await page.textContent('#help'), /CC BY-SA 4\.0/);
  if (standalone) {
    const license = readFileSync(resolve(__dirname, '../../LICENSE'), 'utf8').trim();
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
    ['HIP 66249', '角宿二'], ['翼宿十一', '翼宿十一?'], ['jiao xiu', '角宿'],
    ['北极星', '勾陈一'], ['zi wei yuan', '紫微垣'], ['天狼星', '天狼']
  ]) {
    await page.fill('#query', query);
    assert.equal(await page.locator('#matches button').count(), 1, query);
    assert((await page.textContent('#matches button')).includes(name), query);
  }
  await page.fill('#query', '北斗七星');
  assert.equal(await page.locator('#matches button').count(), 7);
  await page.fill('#query', '天枢');
  assert.equal(await page.locator('#matches button').count(), 2);
  await page.keyboard.press('Escape');
  assert(await page.isHidden('#library'));
  await checkAtlas(page);
  await checkFavorites(page);
  await checkLocalSky(page);
  await page.click('#search');
  await page.fill('#query', '天市右垣');
  await page.keyboard.press('Enter');
  for (const width of [320, 360, 390, 430, 768, 864, 1024, 1280, 1536, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.getByRole('button', { name: '星宿图鉴' }).isVisible(), width + 'px 图鉴入口');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + 'px 横向溢出');
    const fav = await page.locator('#fav').boundingBox();
    const art = await page.locator('#art').boundingBox();
    assert(fav.x + fav.width <= art.x || fav.y >= art.y + art.height, width + 'px 书签与插画重叠');
  }
  await finish();
  console.log(file, '离线浏览验证通过');
};
