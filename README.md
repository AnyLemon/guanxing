# 观星 Guanxing

**一张能离线打开的中国传统星图。** 沿外圈从角宿走到轸宿，或放大紫微垣，在北斗旁找到北极星。读到古人用「左枢」「右枢」标记宫门时，点一下星名就能看见它们的位置。

An offline atlas of the Three Enclosures and the 28 Lunar Mansions with a local, time-aware all-sky view. The interface and notes are in Simplified Chinese.

[下载源码 ZIP](https://github.com/AnyLemon/guanxing/archive/refs/heads/main.zip) · [查看构建与离线包](https://github.com/AnyLemon/guanxing/actions/workflows/check.yml) · [版本记录](CHANGELOG.md) · [反馈问题](https://github.com/AnyLemon/guanxing/issues)

![紫微垣总览。外圈可选北斗、勾陈等八个星官，右侧可点选《步天歌》中的星名。](docs/preview.png)

## 立即体验

| 拿到的文件 | 打开方式 |
| --- | --- |
| 从 GitHub 下载的源码 ZIP | 解压整个目录，在现代浏览器中打开根目录的 [index.html](index.html)，保留相邻的文件和文件夹 |
| GitHub Actions 构建产物 `guanxing-offline` | 登录 GitHub，打开上方构建链接，选择一次成功运行，在 Artifacts 下载并解压。浏览器直接打开 `观星-离线版.html` |

浏览星图无需安装 Node.js、注册账号或开启本地服务器。搜索、插画、导览和天文计算均可离线使用。打开文献链接、使用设备定位可能需要联网。收藏保存在当前浏览器。升级时保留原来的打开路径及浏览器，便可沿用旧版收藏。切换浏览器、移动文件或清除本地数据可能使收藏不可见。

## 今晚能找到哪颗星

点「当地星空」进入仰视星图。先点城市，选一个观测地或填写经纬度，确认当地时区。点时间改日期，拖时间轴预览一天，点「回到现在」恢复实时。默认展示北京示例，定位需主动点击，保存地点需自行勾选。

用「换一颗」搜北极星，看看它在本地的高度。复位后上北下南、左东右西，圆心是天顶，外缘是地平线。点星名旁的书本图标，可回到传统星图阅读故事。[了解计算范围和时区](docs/OBSERVING.md)。

在亮星列表上方点「今夜观测」，可对照目标星和月亮的高度曲线。选一个最低高度，按需勾选「仅月心在地平线下」。点绿色时段会选中该段目标最高的一分钟，再点「在星图查看此刻」就能预演当时的方向。

## 第一次看图

1. 点「二十八宿」外圈的「角」，依次选亢、氐、房、心、尾、箕，观察东方青龙七宿的形状。用卡片中的星名下拉框逐颗辨认。
2. 选「三垣星官」进入紫微垣，点「从北斗看起」。点外圈切换星官，点卡片上方的「紫微垣」回到总览。还可以去太微垣找端门，去天市垣找古代的市集。
3. 按 `/` 搜索「北极星」或 `HIP 11767`，再试试「北极」。前者定位勾陈一，后者打开由五颗星组成的北极星官。也可按拼音 `zi wei yuan`、`shen xiu` 或代表星所属的现代星座「猎户座」检索。
4. 一倍时拖动可旋转，放大后可平移。滚轮、双指或加减按钮缩放，点「复位」回到全图。方向键 `←` `→` 切换条目。点书签收藏，再从「星宿图鉴」里筛选。

## 怎样理解星图

星盘以北天极为中心，按 J2000.0 赤道坐标做等距方位投影，边界为赤纬 −60°。星表共收录 **8,872** 颗恒星，**8,157** 颗在图内。星名和 HIP 检索覆盖其中的 **322** 颗具名星。

**两种看图方式。**「二十八宿」和「三垣星官」使用固定星图，外圈按宿序或星官等分，四方标记表示传统四象方位。「当地星空」从完整星表投影出指定地点与时刻的地平线上半球。白天也绘出星点以供学习，实际观测还受天气、光污染和遮挡影响。

图中绘出[与二十八宿同名的星官](data/LORE.md)及[另外 32 个星官](docs/ATLAS.md)。三垣各选 8 个，另有 8 个跨天区的星官归入「其他」。外圈是目录，选中星官后以金色突出。不同典籍与复原图的星数和连线可能有别。光晕、星盘外的星光、山水和楼阁为装饰。

## 开发与验证

前端使用原生 HTML、CSS、JavaScript 和 Canvas 2D。Astronomy Engine 的浏览器文件随源码提供。构建与测试建议用 Node.js 24，最低版本 22。

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

构建时 Sharp 把三张 PNG 转为 WebP。静态网站输出到 `dist/site/`，单文件输出到 `dist/观星-离线版.html`。两份产物都不纳入 Git。安装开发依赖和浏览器后，运行 `npm run check` 可一次完成构建、星表核验和浏览器测试。

如果只安装了 Node.js，运行 `node tools/standalone.mjs` 也能打包离线版。这个命令保留 PNG，文件会更大，并覆盖同名的离线版。

欢迎纠正星名、补充文献、改进键盘和触屏体验。目录说明和验证步骤见[贡献指南](CONTRIBUTING.md)。

## 许可与来源

- 原创代码、导览文案、配套文档和项目有权授权的插画部分采用 [MIT](LICENSE)。山水、四象和三垣图集为 AI 生成插画，保留了[生成记录](docs/PROMPT.md)。
- [星表与星官数据](data/SOURCES.md) 依据 HYG v4.1 和 Stellarium 中国星官资料整理。数据文件及其内嵌副本采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans)。
- [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy/tree/61dc07020aaa6885d2c7f688a4d82beaf6edb9ef/source/js) 由 Don Cross 开发，采用 MIT 许可，保留原作者声明。

分发时请保留相应的署名与声明，详见 [NOTICE.md](NOTICE.md)。
