// Inline the local resources into one file that can be opened over file://.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const project = new URL('../', import.meta.url);
const output = new URL('dist/', project);
const source = process.argv.includes('--from-site') ? new URL('site/', output) : project;
const read = path => readFileSync(new URL(path, source));
const text = path => read(path).toString('utf8');
const data = (path, type) => 'data:' + type + ';base64,' + read(path).toString('base64');
const stylePath = 'src/style.css';
const style = text(stylePath).replace(/url\("(\.\.\/assets\/[\w-]+\.(png|webp))"\)/g,
  (_, file, ext) => 'url("' + data(new URL(file, new URL(stylePath, source)), 'image/' + ext) + '")');
const logo = data('assets/mark.svg', 'image/svg+xml');
const license = text(source === project ? 'LICENSE' : 'LICENSE.txt')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const html = text('index.html')
  .replace(/<a class="license"[^>]+>[^<]*<\/a>/, () =>
    '<details class="license"><summary>阅读 MIT 许可全文</summary><pre lang="en">' + license + '</pre></details>')
  .replaceAll('assets/mark.svg', logo)
  .replace('<link rel="stylesheet" href="' + stylePath + '">', () => '<style>' + style + '</style>')
  .replace(/<script src="([\w./-]+\.js)"><\/script>/g, (_, file) => {
    const js = text(file).replace(/<\/script/gi, '<\\/script');
    return '<script>\n' + js + '\n</script>';
  });
if (!html.includes(license) || !html.includes('CC BY-SA 4.0')) {
  throw new Error('离线文件缺少代码或数据许可声明。');
}
if (/(?:src|href)="(?!data:|https:)|url\("(?!data:)/.test(html)) {
  throw new Error('离线文件仍有外部文件依赖，请核对资源路径。');
}
const file = '观星-离线版.html';
mkdirSync(output, { recursive: true });
writeFileSync(new URL(file, output), html);
console.log('dist/' + file, (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MiB');
