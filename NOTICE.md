# 观星 · 许可与署名

本说明适用于源码、网页版和单文件离线版。将多种内容打包进同一份 HTML 后，各部分仍沿用各自的许可。

## 程序、导览与插画

Copyright (c) 2026 Guanxing contributors

项目原创代码、配套文档、`data/lore.js` 和 `data/atlas.js` 中的原创导览文案及项目有权授权的插画部分采用 [MIT 许可](https://opensource.org/license/mit)。分发软件副本或实质性部分时，请保留随附的 `LICENSE` 中的版权声明和许可声明。

山水夜幕 `night.png`、四象图集 `guardians.png` 和三垣与其他星官图集 `enclosures.png` 使用 OpenAI 图像生成工具制作。源码保留原始 PNG 和生成记录。构建发布版本时，脚本将插画转换为 WebP。转换格式或内嵌到网页均不改变插画的授权范围。

## 天文计算

`vendor/astronomy.browser.min.js` 来自 [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy/tree/61dc07020aaa6885d2c7f688a4d82beaf6edb9ef/source/js)，Copyright (c) 2019–2023 Don Cross，采用 MIT 许可。随附的原始浏览器文件及离线内嵌副本均保留完整版权与许可声明。该库的版权归原作者所有。

## 星表与星官数据

`data/sky.js` 及其内嵌副本采用 [CC BY-SA 4.0 署名－相同方式共享](https://creativecommons.org/licenses/by-sa/4.0/)，不适用项目的 MIT 许可。

- **[HYG v4.1](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT)** 由 David Nash（Astronexus）整理，采用 [CC BY-SA 4.0](https://github.com/astronexus/HYG-Database/blob/main/hyg/CURRENT/LICENSE)。本项目筛选恒星，提取 HIP 编号、赤经、赤纬与视星等，将赤经从小时换算为度，坐标保留五位小数。
- **[Stellarium 中国星官资料](https://github.com/Stellarium/stellarium/blob/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/description.md)** 由 Karrie Berglund（Digitalis Education Solutions, Inc.）初建，Sun Shuwei 增补，采用 [CC BY-SA 4.0](https://github.com/Stellarium/stellarium/blob/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/description.md#license)。本项目从该版本的 [index.json](https://github.com/Stellarium/stellarium/blob/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/index.json) 选取二十八宿和另外 32 个星官，整理星名、别名、拼音和距星，将折线转换为 HIP 编号对，单星星官只保留星点。

图鉴中的代表星名称、HIP 编号、现代星座及页面显示的视星等沿用上述星表和星官资料的出处。导览的参考文献、外部网页及第三方作品由原权利人分别授权。

公开分享这份数据时，请保留作者、来源、许可链接及已有的修改说明。若分享改编数据，请注明改动，按 CC BY-SA 4.0 或其允许的兼容许可发布，且不得添加限制接收者行使许可权利的条件。详见 [CC BY-SA 4.0 法律文本第 3、4 节](https://creativecommons.org/licenses/by-sa/4.0/legalcode.zh-hans#s3)。
