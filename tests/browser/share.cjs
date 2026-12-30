const assert = require('node:assert/strict');
const sharp = require('sharp');
const { offline } = require('./support.cjs');

async function checkSharing(browser) {
  const { page, url, finish } = await offline(browser);
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('disabled')}}});
  });
  const openCode = async code => {
    await page.tap('#search');
    await page.fill('#query',code);
    await page.keyboard.press('Enter');
  };
  const exit = () => page.keyboard.press('Escape');
  const coordinates = () => page.evaluate(() => {
    const {u,v} = catalog.stars.get(65474);
    return [u,v];
  });
  await page.goto(url);
  await page.waitForFunction(()=>Number.isFinite(catalog.stars.get(65474).u));
  const before = await coordinates();
  await page.keyboard.press('s');
  assert.equal(await page.inputValue('#card-code'),'GX1|A|角|hip:65474');
  assert(await page.isHidden('#copy-link'));
  assert(await page.isHidden('#city-choice'));
  await page.tap('#copy-code');
  await page.waitForSelector('#card-status:text("已选中")');
  assert(await page.locator('#card-code').evaluate(el => el.selectionStart===0 && el.selectionEnd===el.value.length));
  assert.deepEqual(await coordinates(),before,'生成高清预览不能改变原图的点击位置');
  await page.evaluate(()=>{document.querySelector('#card-preview').toBlob=()=>{throw new Error('disabled')}});
  await page.tap('#save-card');
  assert.match(await page.textContent('#card-status'),/未能生成/);
  assert(await page.isEnabled('#save-card'));
  await page.evaluate(()=>{delete document.querySelector('#card-preview').toBlob});
  const [download] = await Promise.all([page.waitForEvent('download'),page.tap('#save-card')]);
  assert.match(download.suggestedFilename(),/角宿-HIP65474\.png$/);
  const image = sharp(await download.path());
  const {width,height,format} = await image.metadata();
  assert.deepEqual([width,height,format],[1600,2000,'png']);
  const {channels} = await image.extract({left:180,top:460,width:1240,height:1240}).stats();
  assert(channels[0].max-channels[0].min > 120,'预览应包含高亮星点和背景');
  await exit();
  await openCode('GX1|A|角|hip:11767');
  assert(await page.isVisible('#library'));
  assert.equal(await page.locator('#matches button').count(),0);
  await exit();
  await openCode('荧惑');
  await page.tap('#set-clock');
  await page.fill('#day','2026-12-24');
  await page.fill('#wall-time','22:50');
  await page.tap('#apply-site');
  await page.tap('#share-open');
  const code = await page.inputValue('#card-code');
  assert.equal(code,'GX1|L|body:Mars|2026-12-24T14:50Z|-');
  assert(!await page.isChecked('#card-city'));
  await page.check('#card-city');
  const cityCode = await page.inputValue('#card-code');
  assert.equal(cityCode,code.slice(0,-1)+'北京');
  await page.setViewportSize({width:320,height:568});
  assert(await page.locator('#share').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await exit();
  await page.tap('#set-site');
  assert.equal(await page.inputValue('#city'),'0');
  await page.selectOption('#city',{label:'上海'});
  await page.check('#remember-site');
  await page.tap('#apply-site');
  await page.tap('#mansions');
  await openCode(code);
  assert.equal(await page.textContent('#place'),'上海');
  assert.match(await page.textContent('#target-name'),/火星/);
  assert.equal(await page.textContent('#sky-time'),'22:50');
  await page.goto(url+'#gx='+encodeURIComponent(cityCode));
  await page.waitForFunction(()=>document.querySelector('#place').textContent==='北京');
  await page.reload();
  assert.equal(await page.textContent('#place'),'北京');
  assert.equal(await page.textContent('#sky-time'),'22:50');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('guanxing.site.v1')).name),'上海');
  await page.tap('#share-open');
  assert(!await page.isChecked('#card-city'),'重新分享要再次选择是否附带城市');
  await exit();
  await page.tap('#set-site');
  await page.selectOption('#city','custom');
  await page.tap('#apply-site');
  await page.tap('#share-open');
  assert(await page.isHidden('#city-choice'),'自定义地点与预设坐标重合也不启用城市分享');
  assert.equal(await page.inputValue('#card-code'),code);
  await exit();
  await openCode('GX1|A|紫微垣|-');
  assert.equal(await page.textContent('#title'),'紫微垣');
  await finish();
  console.log('高清星图、口令隐私、离线粘贴和异地回看验证通过');
}

async function checkWebLink(page,base) {
  await page.evaluate(()=>{
    history.replaceState(null,'','?view=private');
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}});
  });
  await page.click('#share-open');
  await page.click('#copy-link');
  const link = await page.evaluate(()=>window.copied);
  assert.equal(link,base+'#gx='+encodeURIComponent('GX1|A|紫微垣|-'));
  assert.equal(await page.getAttribute('#card-code','aria-label'),'星图链接');
  await page.click('#copy-code');
  assert.equal(await page.inputValue('#card-code'),'GX1|A|紫微垣|-');
  await page.keyboard.press('Escape');
  await page.click('#mansions');
  await page.goto(link);
  assert.equal(await page.textContent('#title'),'紫微垣');
}

module.exports = { checkSharing, checkWebLink };
