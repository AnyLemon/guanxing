// Optional browser checks. Running the site itself needs no packages.
const assert = require('node:assert/strict');
const { resolve, relative } = require('node:path');
const { readFileSync, readdirSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const checkPractice = require('./browser/practice.cjs');
const { checkSharing, checkWebLink } = require('./browser/share.cjs');
const checkWeek = require('./browser/week.cjs');
const checkRuler = require('./browser/ruler.cjs');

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

async function checkLocalSky(page) {
  await page.click('#local-sky');
  assert.equal(await page.textContent('#place'), '北京');
  assert.equal(await page.getAttribute('#now', 'aria-pressed'), 'true');
  assert.equal(await page.textContent('#grid-label'), '地平网格');
  assert.equal(await page.locator('#high-stars button').count(), 3);
  await page.click('#set-clock');
  await page.fill('#day', '2026-12-31');
  await page.fill('#wall-time', '23:45');
  await page.click('#apply-site');
  await page.click('#later');
  assert.equal(await page.textContent('#sky-date'), '2027 / 01 / 01');
  assert.equal(await page.textContent('#sky-time'), '00:45');
  assert.equal(await page.getAttribute('#now', 'aria-pressed'), 'false');
  assert.match(await page.textContent('#sky-light'), /夜间/);
  await page.click('#find-star');
  await page.fill('#query','天狼星');
  await page.keyboard.press('Enter');
  await page.click('#night-plan');
  assert.equal(await page.textContent('#night-date'), '2026-12-31 晚');
  assert.equal(await page.locator('#windows button').count(),1);
  await page.selectOption('#min-alt','60');
  assert.match(await page.textContent('#windows'), /未达到/);
  await page.selectOption('#min-alt','25');
  await page.check('#moon-free');
  await page.click('#next-night');
  assert.equal(await page.textContent('#night-date'), '2027-01-01 晚');
  await page.click('#previous-night');
  await page.uncheck('#moon-free');
  await page.click('#windows button');
  const peak = await page.textContent('#sample-time');
  assert.match(peak,/次日/);
  await page.keyboard.press('Escape');
  assert.equal(await page.textContent('#sky-time'), '00:45', '取消预览不改时刻');
  await page.click('#earlier');
  assert.equal(await page.textContent('#sky-date'), '2026 / 12 / 31');
  await page.focus('#scrub');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.textContent('#sky-time'), '23:46');
  await page.click('#find-star');
  await page.fill('#query','北极星');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#target-name'), /勾陈一/);
  assert.equal(await page.textContent('#target-status'), '北方 · 地平线上');
  assert.ok(Math.abs(parseFloat(await page.textContent('#altitude')) - 39.9) < 1);
  await page.click('#set-site');
  await page.fill('#latitude','-33.87');
  await page.fill('#longitude','151.21');
  await page.selectOption('#offset','660');
  assert.equal(await page.inputValue('#wall-time'), '02:46');
  await page.click('#apply-site');
  assert.match(await page.textContent('#target-status'), /地平线下/);
  assert.ok(Math.abs(parseFloat(await page.textContent('#altitude')) + 33.87) < 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('guanxing.site.v1')), null);
  await page.click('#set-site');
  await page.selectOption('#city', {label:'上海'});
  await page.check('#remember-site');
  await page.keyboard.press('Escape');
  await page.click('#set-site');
  assert.equal(await page.isChecked('#remember-site'), false, '取消设置不能改变存储偏好');
  await page.selectOption('#city', {label:'广州'});
  await page.check('#remember-site');
  await page.fill('#wall-time','12:00');
  await page.click('#apply-site');
  assert.match(await page.textContent('#sky-light'), /白昼/);
  await page.click('#target-info');
  assert.equal(await page.textContent('#title'), '勾陈');
  assert.equal(await page.textContent('#grid-label'), '赤道网格');
  await page.reload();
  await page.click('#local-sky');
  assert.equal(await page.textContent('#place'), '广州');
  await page.click('#night-plan');
  await page.focus('#plan-minute');
  await page.keyboard.press('Home');
  await page.click('#jump-time');
  assert.equal(await page.textContent('#sky-time'),'12:00');
  await page.click('#set-site');
  await page.uncheck('#remember-site');
  await page.click('#apply-site');
  assert.equal(await page.evaluate(() => localStorage.getItem('guanxing.site.v1')), null);
  await page.click('#now');
  assert.equal(await page.getAttribute('#now', 'aria-pressed'), 'true');
  await page.click('#mansions');
  assert.equal(await page.textContent('#zoom'), '1.0×');
}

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
  await checkArt(page, 'body', '#art');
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
  assert.deepEqual(errors, []);
  console.log(file, '离线浏览验证通过');
  await page.close();
}

async function checkBodies(browser) {
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const errors = [];
  page.setDefaultTimeout(8000);
  await page.context().setOffline(true);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(__dirname, '../dist/观星-离线版.html')).href);
  const search = async name => {
    await page.click('#search');
    await page.fill('#query',name);
    await page.keyboard.press('Enter');
  };
  await page.click('#browse');
  await page.click('#book-bodies');
  assert.equal(await page.locator('#matches .body-row').count(),7);
  await page.locator('.body-row').first().click();
  assert.equal(await page.getAttribute('#local-sky','aria-pressed'),'true');
  await page.click('#set-clock');
  await page.fill('#day','2026-12-24');
  await page.fill('#wall-time','22:50');
  await page.click('#apply-site');
  assert.equal(await page.textContent('#target-name'),'月亮');
  assert.match(await page.textContent('#target-status'),/照亮 99%/);
  await page.click('#night-plan');
  assert.equal(await page.textContent('#sample-star'),await page.textContent('#altitude'));
  assert.equal(await page.textContent('#reference-name'),'太阳');
  assert(await page.isHidden('#moon-free'));
  await page.keyboard.press('Escape');
  // Select the plotted Mars disc, then hide the layer and try the same point.
  const {x,y,width,height} = await page.locator('#sky').boundingBox();
  const half = Math.min(width,height)/2;
  const font = Math.min(20,Math.max(13,half/17));
  const radius = half - font*1.7 - 15 - Math.round(font*1.88);
  const mars = await page.evaluate(() => {
    const tools = createObserverTools(Astronomy);
    return tools.bodyAt('Mars', Date.UTC(2026,11,24,14,50),tools.cities[0]);
  });
  const clickMars = () => page.mouse.click(x+width/2+radius*mars.x,y+height/2+radius*mars.y);
  await clickMars();
  assert.match(await page.textContent('#target-name'),/火星 · 荧惑/);
  await page.click('#high-stars button');
  await page.click('#layers');
  await page.uncheck('#show-bodies');
  await page.keyboard.press('Escape');
  await clickMars();
  assert.doesNotMatch(await page.textContent('#target-name'),/火星/);
  await search('太白');
  assert.match(await page.textContent('#target-name'),/金星/);
  assert(await page.isChecked('#show-bodies'));
  await page.click('#night-plan');
  assert.equal(await page.locator('#windows button').count(),0);
  await page.selectOption('#max-sun','-6');
  await page.click('#windows button');
  const peak = await page.textContent('#sample-star');
  await page.click('#jump-time');
  assert.equal(await page.textContent('#altitude'),peak);
  await page.click('#body-fav');
  await page.click('#write-entry');
  assert.equal(await page.textContent('#entry-id'),'太阳系');
  await page.click('#save-entry');
  await page.reload();
  await page.click('#open-journal');
  await page.fill('#journal-query','启明');
  await page.getByRole('button',{name:'回看星图'}).click();
  assert.match(await page.textContent('#target-name'),/金星/);
  assert.equal(await page.getAttribute('#body-fav','aria-pressed'),'true');
  await page.click('#mansions');
  await page.click('#browse');
  await page.click('#saved');
  await page.click('#matches button');
  assert.equal(await page.textContent('#altitude'),peak);
  await page.setViewportSize({width:320,height:660});
  await page.click('#solar-list');
  assert(await page.locator('#matches').evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.locator('.body-row').nth(1).click();
  await page.click('#night-plan');
  assert.equal(await page.textContent('#plan-title'),'日照曲线');
  assert(await page.isHidden('#min-alt'));
  assert.equal(await page.locator('#windows button').count(),0);
  assert.match(await page.textContent('#windows'),/请勿直视/);
  await page.keyboard.press('Escape');
  await page.click('#enclosures');
  assert.equal(await page.textContent('#title'),'紫微垣');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('日月五星、天光筛选和目标保存验证通过');
}

async function checkSchedule(browser) {
  const page = await browser.newPage({viewport:{width:375,height:812}, timezoneId:'America/New_York'});
  const errors = [];
  page.setDefaultTimeout(8000);
  await page.context().setOffline(true);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve(__dirname,'../dist/观星-离线版.html')).href);
  await page.click('#fav');
  await page.click('#local-sky');
  await page.click('#set-clock');
  await page.fill('#day','2026-12-24');
  await page.fill('#wall-time','22:50');
  await page.click('#apply-site');
  await page.click('#search');
  await page.fill('#query','天狼星');
  await page.keyboard.press('Enter');
  await page.click('#night-plan');
  await page.click('#compare-mode');
  assert.equal(await page.locator('#timetable article').count(),2);
  await page.fill('#compare-query','岁星');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#timetable article').count(),3);
  assert.equal(await page.locator('.compare-heading button:first-child').nth(1).textContent(),'木星');
  await page.click('[aria-label="移出角宿一"]');
  assert.equal(await page.locator('#timetable article').count(),2);
  assert.equal(await page.evaluate(()=>localStorage.getItem('guanxing.favorites.v1')),'["角"]');
  await page.selectOption('#min-alt','60');
  assert.equal(await page.locator('.slots button').count(),1);
  await page.selectOption('#min-alt','25');
  const [file] = await Promise.all([page.waitForEvent('download'),page.click('#calendar')]);
  assert.equal(file.suggestedFilename(),'观星时段-2026-12-24.ics');
  const calendar = readFileSync(await file.path(),'utf8');
  assert.equal(calendar.match(/BEGIN:VEVENT/g).length,2);
  assert.match(calendar,/DTSTART:20261224T143200Z\r\nDTEND:20261224T190500Z/);
  assert.doesNotMatch(calendar,/北京|LOCATION:|GEO:/);
  await page.click('#next-night');
  assert.equal(await page.locator('#timetable article').count(),2);
  await page.click('#previous-night');
  await page.locator('.ribbon span').nth(1).click();
  assert.equal(await page.textContent('#night-star'),'木星');
  assert.equal(await page.textContent('#sample-time'),'次日 03:58');
  await page.click('#save-plan');
  assert.equal(await page.inputValue('#entry-result'),'planned');
  assert.equal(await page.inputValue('#entry-time'),'03:58');
  assert.equal(await page.inputValue('#entry-date'),'2026-12-25');
  assert.equal(await page.isChecked('#entry-location'),false);
  await page.keyboard.press('Escape');
  assert(await page.isVisible('#plan'));
  await page.click('#save-plan');
  await page.click('#save-entry');
  assert(await page.isVisible('#journal'));
  assert(await page.isHidden('#plan'));
  await page.click('#journal [data-close]');
  assert.equal(await page.textContent('#target-name'),'天狼星');
  assert.equal(await page.textContent('#sky-time'),'22:50');
  await page.click('#night-plan');
  await page.click('#compare-mode');
  assert.equal(await page.locator('#timetable article').count(),3,'恢复自动列表并加入待观测目标');
  await page.click('#next-night');
  assert.equal(await page.locator('#timetable article').count(),2,'切换夜晚时不带入上一晚的记录');
  await page.click('#previous-night');
  await page.locator('.slots button').nth(1).click();
  await page.click('#jump-time');
  assert.match(await page.textContent('#target-name'),/木星/);
  assert.equal(await page.textContent('#sky-time'),'03:58');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('多目标对比、日历下载与跨日计划验证通过');
}

async function checkJournal(browser) {
  const page = await browser.newPage({ viewport:{width:375,height:812} });
  const errors = [];
  page.setDefaultTimeout(8000);
  await page.context().setOffline(true);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(__dirname, '../dist/观星-离线版.html')).href);
  await page.click('#fav');
  await page.click('#local-sky');
  await page.click('#find-star');
  await page.fill('#query','北极星');
  await page.keyboard.press('Enter');
  await page.click('#write-entry');
  assert.match(await page.textContent('#entry-star'), /勾陈一/);
  assert.equal(await page.isChecked('#entry-location'),false);
  await page.check('#entry-location');
  await page.fill('#entry-date','2026-12-15');
  await page.fill('#entry-time','21:20');
  await page.selectOption('#entry-result','seen');
  const note = '北方清晰，<b>明亮</b>';
  await page.fill('#entry-note',note);
  await page.click('#save-entry');
  assert.equal(await page.locator('#entry-list article b').count(),0);
  assert.equal(await page.textContent('#entry-list article p'),note);
  await page.reload();
  await page.click('#open-journal');
  await page.selectOption('#journal-result','planned');
  assert.equal(await page.locator('#entry-list article').count(),0);
  await page.selectOption('#journal-result','seen');
  await page.fill('#journal-query','HIP 11767');
  assert.equal(await page.locator('#entry-list article').count(),1);
  await page.click('#backup-open');
  async function download() {
    const [file] = await Promise.all([page.waitForEvent('download'),page.click('#download-backup')]);
    assert.match(file.suggestedFilename(), /观星备份-.+\.json$/);
    return JSON.parse(readFileSync(await file.path(),'utf8'));
  }
  const neutral = await download();
  assert.equal(neutral.observations[0].location,undefined);
  assert.deepEqual(neutral.favorites,['角']);
  await page.check('#backup-location');
  const data = await download();
  assert.equal(data.observations[0].location.lat,39.9);
  // Restore in an empty, isolated Playwright profile.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#open-journal');
  await page.click('#backup-open');
  const upload = content => page.setInputFiles('#backup-file',{
    name:'test.json',mimeType:'application/json',buffer:Buffer.from(content)
  });
  await upload('{');
  await page.getByText(/没有导入任何内容/).waitFor();
  assert(await page.isHidden('#restore-apply'));
  await upload(JSON.stringify(data));
  await page.locator('#restore-apply').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('guanxing.observations.v1')),null);
  await page.check('#restore-location');
  await page.click('#restore-apply');
  assert.equal(await page.getAttribute('#fav','aria-pressed'),'true');
  await page.click('#backup-open');
  await upload(JSON.stringify(data));
  await page.getByText(/跳过已有的 1 条/).waitFor();
  assert(await page.isHidden('#restore-apply'));
  await page.click('#transfer [data-close]');
  await page.fill('#journal-query','北极星');
  await page.keyboard.press('Escape');
  assert(await page.isHidden('#journal'));
  await page.click('#local-sky');
  await page.click('#set-site');
  await page.selectOption('#city',{label:'上海'});
  await page.check('#remember-site');
  await page.click('#apply-site');
  await page.click('#open-journal');
  await page.getByRole('button',{name:'回看星图'}).click();
  assert.equal(await page.textContent('#place'),'北京');
  assert.equal(await page.textContent('#sky-time'),'21:20');
  assert.equal(await page.textContent('#sky-date'),'2026 / 12 / 15');
  assert.match(await page.textContent('#target-name'),/北极星/);
  await page.click('#set-clock');
  assert.equal(await page.isChecked('#remember-site'),false);
  await page.fill('#wall-time','22:20');
  await page.click('#apply-site');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('guanxing.site.v1')).name),
    '上海','回看异地记录和调时不会改写已记住的地点');
  await page.click('#open-journal');
  await page.getByRole('button',{name:'编辑',exact:true}).click();
  await page.fill('#entry-note','修订内容');
  page.once('dialog', d => d.dismiss());
  await page.click('#editor [data-close]');
  assert(await page.isVisible('#editor'));
  await page.click('#save-entry');
  assert.equal(await page.textContent('#entry-list article p'),'修订内容');
  await page.getByRole('button',{name:'编辑',exact:true}).click();
  page.once('dialog', d => d.accept());
  await page.click('#delete-entry');
  assert.equal(await page.locator('#entry-list article').count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('观测记录、离线备份和回看验证通过');
}

async function checkField(browser) {
  const page = await browser.newPage({ viewport:{width:375,height:812}, isMobile:true, hasTouch:true });
  const errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve(__dirname,'../dist/观星-离线版.html')).href);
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
  await page.tap('#field-plan');
  await redOnly();
  await page.keyboard.press('Escape');
  await page.tap('[data-action="write-entry"]');
  await redOnly();
  await page.keyboard.press('Escape');
  for (const [width,height] of [[320,568],[568,320],[844,390],[375,812]]) {
    await page.setViewportSize({width,height});
    await page.tap('#layers');
    const bounds = await page.locator('#options').boundingBox();
    assert.ok(bounds.y >= 0 && bounds.y+ bounds.height <= height, '图层控件应完整显示');
    assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight &&
      document.documentElement.scrollWidth<=innerWidth),'实地模式不应需要滚动');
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
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('实地模式、面向目标、红光截图和小屏布局验证通过');
}

async function checkTouch(browser) {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3
  });
  await page.context().setOffline(true);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage unavailable', 'SecurityError') }
  }));
  await page.goto(pathToFileURL(resolve(__dirname, '../dist/观星-离线版.html')).href);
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
  assert.deepEqual(errors, []);
  await page.close();
  console.log('触屏、缩放与禁用存储验证通过');
}

// Simulate a Pages project under /guanxing/ using only files from dist/site/.
async function checkPages(browser) {
  const root = resolve(__dirname, '../dist/site');
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(e => !e.isDirectory()).map(e => relative(root, resolve(e.parentPath, e.name)).replaceAll('\\','/'));
  assert.deepEqual(files.sort(), [
    'src/app.js', 'src/catalog.js', 'src/chart.js', 'index.html', 'src/style.css', 'LICENSE.txt', 'NOTICE.md',
    'src/collection.js', 'src/journal.js', 'src/journal.css',
    'src/plan.css', 'src/schedule.js', 'src/week.js',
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
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const file of ['index.html', 'dist/site/index.html', 'dist/观星-离线版.html']) await check(browser, file);
    await checkTouch(browser);
    await checkField(browser);
    await checkBodies(browser);
    await checkSchedule(browser);
    await checkWeek(browser);
    await checkPractice(browser);
    await checkSharing(browser);
    await checkRuler(browser);
    await checkJournal(browser);
    await checkPages(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1 });
