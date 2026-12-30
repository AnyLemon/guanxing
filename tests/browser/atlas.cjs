const assert = require('node:assert/strict');
const { checkArt } = require('./support.cjs');

async function checkAtlas(page) {
  const title = () => page.textContent('#title');
  await page.click('#enclosures');
  assert.equal(await title(), '紫微垣');
  assert.equal(await page.getAttribute('#enclosures', 'aria-pressed'), 'true');
  assert(await page.isHidden('#facts'));
  assert.notEqual(await page.textContent('#zoom'), '1.0×');
  await checkArt(page, '#art');
  const areas = await page.evaluate(() => window.ATLAS);
  const { x, y, width, height } = await page.locator('#sky').boundingBox();
  const cx = x + width / 2, cy = y + height / 2, r = Math.min(width, height) / 2 - 58;
  for (const [group, area] of areas.entries()) {
    const tab = page.locator('#regions button').nth(group);
    await tab.click();
    assert.equal(await title(), area.name);
    assert.equal(await page.textContent('#source span'), area.source);
    const href = await page.getAttribute('#source', 'href');
    assert(href.endsWith(area.link === 'seasons' ? 'starry-sky-of-the-four-seasons.html' : '#' + area.link));
    assert.equal(await page.textContent('#note'), area.note.replace(/[\[\]]/g, ''));
    const names = await page.locator('#note button').allTextContents();
    for (const name of names) {
      await page.getByRole('button', {name, exact: true}).click();
      assert((await page.textContent('#star option:checked')).includes(name));
      await tab.click();
    }
    await page.click('#explore');
    assert.equal(await title(), area.start);
    assert(await page.isVisible('#facts'));
    for (const [i, item] of area.figures.entries()) {
      const a = -Math.PI / 2 + (i + .5) * Math.PI / 4;
      await page.mouse.click(cx + r * Math.cos(a), cy + r * Math.sin(a));
      assert.equal(await title(), item.name, '外圈选中 ' + item.name);
      assert.equal(await page.textContent('#number'), String(i + 1).padStart(2, '0'));
      assert.equal(await page.inputValue('#star'), await page.textContent('#modern'));
      const count = await page.locator('#star option').count();
      assert.equal(await page.isDisabled('#star'), count === 1);
      assert.equal(await page.textContent('#order'), count + ' 星');
    }
    await page.click('#next');
    assert.equal(await title(), area.figures[0].name);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await title(), area.figures.at(-1).name);
  }
  await page.click('#browse');
  assert.equal(await page.locator('#matches section button').count(), 32);
  assert.equal(await page.locator('#matches .group-link').count(), 4);
  await page.click('#book-mansions');
  assert.equal(await page.locator('#matches section button').count(), 28);
  await page.click('#book-enclosures');
  await page.locator('#matches .group-link').first().click();
  await page.click('#explore');
  await page.selectOption('#star', '54061');
  assert.equal(await title(), '北斗');
  assert.equal(await page.textContent('#modern'), '54061');
  assert.equal(await page.textContent('#mag'), '1.81 等');
  await page.click('#mansions');
  assert.equal(await title(), '参宿');
  assert.equal(await page.textContent('#zoom'), '1.0×');
  await page.click('#search');
  await page.fill('#query', 'HIP 66249');
  await page.keyboard.press('Enter');
  assert.equal(await title(), '角宿');
  assert.equal(await page.inputValue('#star'), '66249');
  assert.equal(await page.textContent('#identifier'), 'HIP 编号');
  await page.selectOption('#star', '65474');
  assert.equal(await page.textContent('#modern'), '室女座');
}

async function checkFavorites(page) {
  // Simulate an older installation in the same file, including a stale key.
  await page.evaluate(() => localStorage.setItem('guanxing.favorites.v1', JSON.stringify(['角', '心', '过期'])));
  await page.reload();
  assert.equal(await page.getAttribute('#fav', 'aria-pressed'), 'true');
  await page.click('#enclosures');
  await page.click('#fav');
  await page.click('#explore');
  await page.click('#fav');
  await page.reload();
  await page.click('#browse');
  await page.click('#saved');
  assert.equal(await page.locator('#matches button').count(), 4);
  await page.fill('#query', '天枢');
  assert.equal(await page.locator('#matches button').count(), 1);
  await page.click('#matches button');
  assert.equal(await page.textContent('#title'), '北斗');
  assert.equal(await page.inputValue('#star'), '54061');
  await page.click('#fav');
  const keys = await page.evaluate(() => JSON.parse(localStorage.getItem('guanxing.favorites.v1')));
  assert.deepEqual(keys, ['角', '心', '紫微垣']);
}

module.exports = { checkAtlas, checkFavorites };
