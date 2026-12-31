const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { offline } = require('./support.cjs');

// Synthetic observations exported through the original v0.5.0 collection
// code at af46b80. Keep this fixture independent of the current writer.
const fixture = resolve(__dirname,'../fixtures/backup-v0.5.json');
const backup = JSON.parse(readFileSync(fixture,'utf8'));

module.exports = async function checkUpgrade(browser) {
  const {page,url,finish} = await offline(browser);
  const stored = () => page.evaluate(()=>({
    favorites:JSON.parse(localStorage.getItem('guanxing.favorites.v1')),
    entries:JSON.parse(localStorage.getItem('guanxing.observations.v1')),
    site:JSON.parse(localStorage.getItem('guanxing.site.v1'))
  }));
  const mayLeave = () => page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
  const site = {name:'成都',lat:30.66,lon:104.07,offset:480};
  await page.goto(url);
  await page.evaluate(({site,first})=>{
    localStorage.setItem('guanxing.favorites.v1','["角","心"]');
    localStorage.setItem('guanxing.site.v1',JSON.stringify(site));
    localStorage.setItem('guanxing.observations.v1',JSON.stringify([first]));
  },{site,first:backup.observations[0]});
  await page.reload();
  assert.equal(await page.getAttribute('#fav','aria-pressed'),'true');
  await page.tap('#local-sky');
  assert.equal(await page.textContent('#place'),'成都');
  await page.tap('#open-journal');
  await page.getByRole('button',{name:'编辑',exact:true}).tap();
  assert.equal(await page.inputValue('#entry-date'),'2024-02-29');
  assert.equal(await page.inputValue('#entry-time'),'22:30');
  assert(await mayLeave());
  await page.fill('#entry-note','升级后补记');
  assert(!await mayLeave(),'编辑未保存时启用离开提示');
  assert.equal((await stored()).entries[0].note,backup.observations[0].note);
  await page.tap('#save-entry');
  assert(await mayLeave());
  await page.tap('#backup-open');
  await page.setInputFiles('#backup-file',fixture);
  await page.waitForSelector('#restore-apply');
  assert.match(await page.textContent('#transfer-status'),/保留本机版本/);
  assert.equal((await stored()).entries.length,1);
  await page.tap('#restore-apply');
  await page.reload();
  const after = await stored();
  assert.deepEqual(after.site,site);
  assert.deepEqual(after.favorites,['角','心','北斗']);
  assert.equal(after.entries.length,2);
  assert.equal(after.entries[0].note,'升级后补记');
  assert.deepEqual(after.entries[1],backup.observations[1]);
  await page.tap('#open-journal');
  const old = page.locator('#entry-list article').filter({hasText:'跨年计划'});
  assert.match(await old.textContent(),/2027-01-01 00:13.*UTC\+05:45/);
  await page.tap('#backup-open');
  const [download] = await Promise.all([page.waitForEvent('download'),page.tap('#download-backup')]);
  const current = JSON.parse(readFileSync(await download.path(),'utf8'));
  assert.equal(current.version,1);
  assert.equal(current.observations.length,2);
  assert(current.observations.every(row=>!('location' in row)));
  assert.equal(current.observations[0].note,'升级后补记');
  await page.tap('#transfer [data-close]');
  await old.getByRole('button',{name:'回看星图'}).tap();
  assert.equal(await page.textContent('#sky-time'),'02:28');
  assert.equal(await page.textContent('#place'),'成都');
  assert.match(await page.textContent('#target-name'),/天狼星/);
  await finish();
  console.log('旧版本收藏、观测地、备份冲突、跨时区回看和未保存提示验证通过');
};
