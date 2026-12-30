const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

module.exports = async function checkRuler(browser) {
  const page = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve(__dirname,'../../dist/观星-离线版.html')).href);
  const value = () => page.textContent('#measure-value');
  const find = async q => {
    await page.tap('#measure-find');
    await page.fill('#query',q);
    await page.keyboard.press('Enter');
  };
  await page.tap('#layers');
  await page.tap('#measure-enable');
  assert(await page.isHidden('#options'));
  assert(await page.isDisabled('#measure-base'));
  await find('大角星');
  assert.equal(await page.textContent('#measure-names'),'角宿一 → 大角星');
  assert.equal(await value(),'32.79°');
  assert(await page.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    const r = document.getElementById('sky').clientWidth/2-64;
    return [65474,69673].every(id=>{
      const star = catalog.stars.get(id);
      return Math.hypot(star.u,star.v)<r;
    });
  }),'跨星官搜索后两个测量点都应在画面内');
  await page.tap('#reset');
  await page.tap('#plus');
  assert.equal(await value(),'32.79°');
  await page.tap('#share-open');
  assert.match(await page.getAttribute('#card-preview','aria-label'),/角宿一 → 大角星.*32\.79°/);
  assert.equal(await page.inputValue('#card-code'),'GX1|A|大角|hip:69673');
  await page.keyboard.press('Escape');
  await find('GX1|L|body:Moon|2026-12-24T14:50Z|北京');
  assert.equal(await page.textContent('#measure-names'),'起点 · 月亮');
  await find('火星');
  assert.equal(await value(),'57.47°');
  await page.tap('#later');
  assert.notEqual(await value(),'57.47°');
  await page.tap('#earlier');
  assert.equal(await value(),'57.47°');
  await page.tap('#field-enter');
  await page.setViewportSize({width:568,height:320});
  await page.tap('#measure-base');
  await find('太阳');
  assert(await page.isVisible('#measure-note'));
  assert.equal(await page.textContent('#measure-names'),'火星 → 太阳');
  for (const [width,height] of [[568,320],[320,568],[375,812]]) {
    await page.setViewportSize({width,height});
    assert(await page.locator('#measure').evaluate(e=>e.scrollWidth<=e.clientWidth));
    assert(await page.locator('#share-open').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
  }
  await page.keyboard.press('m');
  assert(await page.isHidden('#measure'));
  await page.tap('#field-exit');
  await page.tap('#enclosures');
  await page.keyboard.press('m');
  assert.match(await page.textContent('#measure-names'),/请点选起点/);
  await page.tap('#explore');
  assert.match(await page.textContent('#measure-names'),/起点/);
  await page.tap('#measure-close');
  assert(!await page.isChecked('#measure-enable'));
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('角距、跨星官取景、时刻更新与测量导出验证通过');
};
