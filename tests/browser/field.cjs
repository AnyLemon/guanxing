const assert = require('node:assert/strict');
const { offline } = require('./support.cjs');

module.exports = async function checkField(browser) {
  const { page, url, finish } = await offline(browser);
  await page.goto(url);
  await page.tap('#local-sky');
  await page.tap('#set-clock');
  await page.fill('#day','2026-12-24');
  await page.fill('#wall-time','22:50');
  await page.tap('#apply-site');
  await page.tap('#find-star');
  await page.fill('#query','月亮');
  await page.keyboard.press('Enter');
  await page.tap('#field-enter');
  assert.equal(await page.textContent('#field-name'),'月亮');
  assert.match(await page.textContent('#field-clock'),/北京 · 22:50/);
  const position = () => page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    const obj = catalog.targets.get('body:Moon');
    return [obj.u,obj.v];
  });
  await page.selectOption('#facing','target');
  const [x,y] = await position();
  assert.ok(Math.abs(x) < .01 && y > 0,'面向目标时，下沿对应目标的方位角');
  await page.tap('[data-action="later"]');
  assert.ok(Math.abs((await position())[0]) < .01);
  await page.tap('#reset');
  assert.equal(await page.inputValue('#facing'),'180');
  assert.ok((await position())[0] < 0);
  await page.tap('[data-action="find-star"]');
  await page.keyboard.press('Escape');
  assert(await page.isVisible('#field-dock'),'退出搜索不能同时退出实地模式');
  const sharp = require('sharp');
  async function redOnly() {
    const { channels } = await sharp(await page.screenshot()).stats();
    assert.ok(channels[0].max > 50);
    assert.ok(channels[1].max < 3 && channels[2].max < 3,'红光应同时覆盖页面与对话框');
    return channels[0].max;
  }
  await page.tap('#field-red');
  const maximum = await redOnly();
  for (const [action,id] of [['open-lunar','lunar-calendar'],['open-picks','picks']]) {
    await page.tap('[data-action="'+action+'"]');
    assert(await page.isVisible('#'+id));
    await redOnly();
    await page.keyboard.press('Escape');
    assert(await page.isVisible('#field-dock'));
  }
  await page.tap('#field-plan');
  await redOnly();
  await page.keyboard.press('Escape');
  await page.tap('[data-action="write-entry"]');
  await redOnly();
  await page.keyboard.press('Escape');
  for (const [width,height] of [[320,568],[480,320],[539,370],[568,320],[844,390],[375,812]]) {
    await page.setViewportSize({width,height});
    await page.tap('#layers');
    const bounds = await page.locator('#options').boundingBox();
    assert.ok(bounds.y >= 0 && bounds.y+ bounds.height <= height, '图层控件应完整显示');
    assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight &&
      document.documentElement.scrollWidth<=innerWidth),'实地模式不应需要滚动');
    const toolbar = await page.locator('.toolbar').boundingBox();
    const chart = await page.locator('.map').boundingBox();
    assert(toolbar.x >= chart.x && toolbar.x+toolbar.width <= chart.x+chart.width,
      '横屏时星图工具应留在星图区域内');
    assert(await page.locator('.field-actions button').evaluateAll(items=>items.every(button=>
      button.scrollWidth<=button.clientWidth && button.getBoundingClientRect().right<=innerWidth)),
      '实地模式工具栏应完整显示');
    await page.keyboard.press('Escape');
  }
  await page.tap('#layers');
  await page.focus('#red-level');
  await page.keyboard.press('Home');
  await page.focus('#mag-limit');
  await page.keyboard.press('Home');
  assert.equal(await page.textContent('#mag-label'),'0 等');
  await page.keyboard.press('Escape');
  assert.ok(await redOnly() < maximum);
  await page.keyboard.press('r');
  assert.equal(await page.isChecked('#red-mode'),false);
  await page.keyboard.press('Escape');
  assert(await page.isHidden('#field-dock'));
  assert.equal(await page.textContent('#sky-time'),'23:50');
  await page.keyboard.press('f');
  await page.tap('#field-exit');
  await page.tap('#mansions');
  assert(await page.isHidden('#field-dock'));
  await finish();
  console.log('实地模式、面向目标、红光截图和小屏布局验证通过');
};
