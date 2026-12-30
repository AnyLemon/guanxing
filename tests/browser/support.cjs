const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const desktop = { viewport:{width:1440,height:900} };
const phone = { viewport:{width:375,height:812}, hasTouch:true, isMobile:true };
const standaloneFile = 'dist/观星-离线版.html';

// Give each scenario a fresh context. Record unexpected requests as well as
// uncaught page errors, even when the app handles a failed request itself.
async function offline(browser, options = phone, file = standaloneFile) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(8500);
  const standalone = file === standaloneFile;
  const url = pathToFileURL(resolve(__dirname,'../..',file)).href;
  const errors = [];
  await page.context().setOffline(true);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
  page.on('request',r=>{
    const resource = r.url().split('#')[0];
    if (/^https?:/.test(resource) || (standalone && resource.startsWith('file:') && resource!==url)) {
      errors.push(resource.slice(0,100));
    }
  });
  async function finish() {
    await page.close();
    assert.deepEqual(errors,[]);
  }
  return { page, url, standalone, finish };
}

async function checkArt(page, ...selectors) {
  await page.evaluate(async selectors => {
    for (const selector of selectors) {
      const source = getComputedStyle(document.querySelector(selector)).backgroundImage;
      if (!source.startsWith('url("')) throw new Error('缺少插画 ' + selector);
      const image = new Image();
      image.src = source.slice(5, -2);
      await image.decode();
    }
  }, selectors);
}

module.exports = { desktop, phone, offline, checkArt, standaloneFile };
