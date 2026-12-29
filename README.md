# 观星 Guanxing

**一张能离线打开的中国传统星图。** 沿星盘从角宿走到轸宿，看看青龙的双角、朱雀的翅膀，也可以直接搜索「牛郎星」，找到它在星图上的名字「河鼓二」。

An interactive, offline atlas of the 28 traditional Chinese lunar mansions. The interface and observing notes are in Simplified Chinese.

[下载源码 ZIP](https://github.com/AnyLemon/guanxing/archive/refs/heads/main.zip) · [查看构建与离线包](https://github.com/AnyLemon/guanxing/actions/workflows/check.yml) · [反馈问题](https://github.com/AnyLemon/guanxing/issues)

![角宿和东方青龙](docs/preview.png)

## 立即体验

| 拿到的文件 | 打开方式 |
| --- | --- |
| 从 GitHub 下载的源码 ZIP | 解压整个目录，在现代浏览器中打开根目录的 [index.html](index.html)，保留相邻的文件和文件夹 |
| GitHub Actions 构建产物 `guanxing-offline` | 登录 GitHub，打开上方构建链接，选择一次成功运行，在 Artifacts 下载并解压。浏览器直接打开 `观星-离线版.html` |

浏览星图无需安装 Node.js、注册账号或开启本地服务器。程序把收藏记录保存在当前浏览器，不向外部服务发送搜索或收藏内容。切换浏览器、移动本地 HTML 文件或清除本地数据可能使收藏不可见。

## 第一次看图

1. 点左下方的「角」，再沿外圈依次选亢、氐、房、心、尾、箕，观察东方青龙七宿的形状。
2. 按 `/` 搜索「参宿四」，按回车前往参宿。也可以输入拼音 `shen xiu`、现代星座「猎户座」，或具名星的编号 `HIP 27989`。
3. 一倍时拖动可旋转，放大后拖动可平移。用滚轮、双指或加减按钮缩放，点「复位」回到全图。方向键 `←` `→` 可切换星宿。
4. 用「图层」隐藏连线或标注，试试能否自己辨认星形。点书签收藏后，可在「星宿图鉴」里筛选收藏。

## 怎样理解星图

星盘以北天极为中心，按 J2000.0 赤道坐标做等距方位投影，边界为赤纬 −60°。星表共收录 **8,872** 颗恒星，**8,157** 颗在图内。星名和 HIP 检索覆盖其中的 260 颗具名星。

**这是一张固定坐标的学习用星图。** 它展示星官与恒星的相对位置，未按观测时间和地点计算地平线，也未模拟天体随年代的运动。外圈按宿序等分供导航，四方标记表示传统四象方位。

四色连线分别对应四象，金色描出所选星官。图中绘出与二十八宿同名的星官及北斗等 15 组参考星官。图鉴的现代星座与视星等对应每宿选定的一颗代表星。不同典籍与复原图的星数和连线可能有别。光晕、星盘外的星光和山水是装饰。

## 开发与验证

前端使用原生 HTML、CSS、JavaScript 和 Canvas 2D。运行网页没有第三方包依赖。构建与测试建议用 Node.js 24，最低版本 22。

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

构建时 Sharp 把两张 PNG 转为 WebP。静态网站输出到 `dist/site/`，单文件输出到 `dist/观星-离线版.html`。两份产物都不纳入 Git。安装开发依赖和浏览器后，运行 `npm run check` 可一次完成构建、星表核验和浏览器测试。

如果只安装了 Node.js，运行 `node tools/standalone.mjs` 也能打包离线版。这个命令保留 PNG，文件会更大，并覆盖同名的离线版。

欢迎纠正星名、补充文献、改进键盘和触屏体验。目录说明和验证步骤见[贡献指南](CONTRIBUTING.md)。

## 许可与来源

- 原创代码、[导览文案](data/LORE.md)、配套文档和项目有权授权的插画部分采用 [MIT](LICENSE)。山水和四象为 AI 生成插画，保留了[生成记录](docs/PROMPT.md)。
- [星表与星官数据](data/SOURCES.md) 依据 HYG v4.1 和 Stellarium 中国星官资料整理。数据文件及其内嵌副本采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans)。

分发时请保留相应的署名与声明，详见 [NOTICE.md](NOTICE.md)。
