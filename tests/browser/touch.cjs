const assert = require('node:assert/strict');
const { offline, phone } = require('./support.cjs');

module.exports = async function checkTouch(browser) {
  const { page, url, finish } = await offline(browser, {...phone,deviceScaleFactor:3});
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage unavailable', 'SecurityError') }
  }));
  await page.goto(url);
  await page.tap('#enclosures');
  await page.tap('#reset');
  const { x, y, width, height } = await page.locator('#sky').boundingBox();
  const cx = x + width/2, cy = y + height/2;
  // Chromium's touch input supports two contacts. A pinch must not also
  // select a star when the contacts lift.
  const cdp = await page.context().newCDPSession(page);
  const pinch = (type, d) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: d ? [{ x: cx-d, y: cy, id: 1 }, { x: cx+d, y: cy, id: 2 }] : []
  });
  await pinch('touchStart', 28);
  await pinch('touchMove', 42);
  await pinch('touchMove', 64);
  await pinch('touchEnd');
  assert.notEqual(await page.textContent('#zoom'), '1.0×');
  assert.equal(await page.textContent('#title'), '紫微垣');
  await page.tap('#reset');
  const a = -Math.PI/2 + 4.5 * Math.PI/4, r = height/2 - 40;
  await page.touchscreen.tap(cx + r * Math.cos(a), cy + r * Math.sin(a));
  assert.equal(await page.textContent('#title'), '北斗');
  const point = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const star = catalog.stars.get(54061);
    return [star.u, star.v];
  });
  await page.touchscreen.tap(cx + point[0], cy + point[1]);
  assert.equal(await page.inputValue('#star'), '54061');
  await page.tap('#fav');
  assert.match(await page.textContent('#notice'), /仅在本次/);
  await page.tap('#browse');
  await page.tap('#saved');
  assert.equal(await page.locator('#matches button').count(), 1);
  await page.tap('#matches button');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (ok, fail) => fail({ code:1 })
    }});
  });
  await page.tap('#local-sky');
  await page.tap('#set-site');
  await page.tap('#locate');
  assert.match(await page.textContent('#geo-status'), /手动/);
  await page.selectOption('#city',{label:'成都'});
  await page.tap('#apply-site');
  assert.equal(await page.textContent('#place'), '成都');
  await page.tap('#mansions');
  // Reproduce a collapsed and restored canvas, e.g. during a viewport change.
  await page.evaluate(async () => {
    const stage = document.querySelector('.stage');
    for (const state of [true, false]) {
      stage.hidden = state;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    }
  });
  await finish();
  console.log('触屏、缩放与禁用存储验证通过');
};
