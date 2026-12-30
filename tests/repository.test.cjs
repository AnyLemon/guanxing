const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, existsSync } = require('node:fs');
const { resolve, join, dirname } = require('node:path');

const root = resolve(__dirname,'..');
const read = file => readFileSync(join(root,file),'utf8');
const html = read('index.html');

test('页面、更新记录、依赖锁文件和项目版本一致', () => {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(pkg.version,lock.version);
  assert.equal(pkg.version,lock.packages[''].version);
  assert(html.includes('观星 v'+pkg.version+'。'));
  const current = read('CHANGELOG.md').match(/^## v([\d.]+) /m);
  assert.equal(current?.[1],pkg.version);
  assert(read('LICENSE').includes('Guanxing contributors'));
});

test('项目文档的本地链接和插图能在源码压缩包内找到', () => {
  for (const dir of ['','data','docs']) {
    for (const name of readdirSync(join(root,dir)).filter(s=>s.endsWith('.md'))) {
      const file = join(dir,name);
      for (const [,url] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
        if (url.startsWith('https://') || url.startsWith('#')) continue;
        const target = resolve(root,dirname(file),decodeURIComponent(url.split('#')[0]));
        assert(existsSync(target),file+' → '+url);
      }
    }
  }
});

test('页面标识符唯一，标签、辅助功能与脚本引用均有对应的控件', () => {
  const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
  const unique = new Set(ids);
  assert.equal(unique.size,ids.length,'页面标识符重复');
  for (const [,refs] of html.matchAll(/\s(?:for|aria-labelledby|aria-describedby|aria-controls)="([^"]+)"/g)) {
    for (const id of refs.split(/\s+/)) assert(unique.has(id),'无对应控件 '+id);
  }
  for (const name of readdirSync(join(root,'src')).filter(s=>s.endsWith('.js'))) {
    for (const [,id] of read('src/'+name).matchAll(/\$\('([\w-]+)'\)/g)) {
      assert(unique.has(id),name+' → #'+id);
    }
  }
});

test('脚本与样式只加载一次，源码目录不残留未使用的页面资源', () => {
  const referenced = new Set();
  for (const [,path] of html.matchAll(/(?:<script src|<link rel="stylesheet" href)="([^"]+)"/g)) {
    assert(!referenced.has(path),'重复资源 '+path);
    assert(existsSync(join(root,path)),'缺少本地资源 '+path);
    referenced.add(path);
  }
  for (const name of readdirSync(join(root,'src')).filter(s=>/\.(css|js)$/.test(s))) {
    assert(referenced.has('src/'+name),'未引用的页面资源 '+name);
  }
});
