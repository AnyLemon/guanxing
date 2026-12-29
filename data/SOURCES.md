# 观星的星表与连线

`data/sky.js` 汇集下列两份数据，按 [CC BY-SA 4.0 署名－相同方式共享](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans) 许可分发。网页和离线 HTML 中的星表副本沿用该许可。项目的 MIT 许可不覆盖这些数据。

公开分享数据时，请保留作者、来源、许可链接和已有修改说明。若再做修改，请注明改动，并按 CC BY-SA 4.0 或[许可条款](https://creativecommons.org/licenses/by-sa/4.0/legalcode.zh-hans)允许的兼容许可分享改编数据。完整项目的许可范围见 [NOTICE.md](../NOTICE.md)。

## 恒星位置和亮度

[HYG v4.1](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT) 由 David Nash（Astronexus）整理。该版本的[原始许可](https://github.com/astronexus/HYG-Database/blob/main/hyg/CURRENT/LICENSE)为 CC BY-SA 4.0。本项目固定使用 GitHub 归档中的 v4.1 文件，字段说明见 [HYG 文档](https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md)。

`SKY.stars` 每行依次存储 Hipparcos 编号、赤经（度）、赤纬（度）、目视星等。坐标采用 J2000.0 赤道坐标系，历元和分点均为 2000.0。赤经从小时乘 15 换算成度，角度保留五位小数。这份静态星表未计算观测时刻的自行、岁差和大气折射。

筛选范围为有 HIP 编号且目视星等不超过 6.5 的 8870 颗恒星，另保留作为连线端点的 HIP 53975 和 HIP 57320，合计 8872 颗。

## 中国星官

[Stellarium 中国星官资料](https://github.com/Stellarium/stellarium/blob/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/description.md) 由 Karrie Berglund（Digitalis Education Solutions, Inc.）初建，Sun Shuwei 增补，参考香港太空馆星图、伊世同《中西对照恒星图表 1950.0》等资料。本项目仅提取该目录 [index.json](https://github.com/Stellarium/stellarium/blob/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/index.json) 的部分数据，依据同版本[中国星官许可声明](https://github.com/Stellarium/stellarium/blob/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/description.md#license)按 CC BY-SA 4.0 分发。

- `SKY.lines` 收录二十八宿的同名星官，`SKY.extra` 按 [atlas.js](atlas.js) 的目录收录北斗、织女等 32 个星官。折线拆成相邻两星的 HIP 编号对，分别得到 140 段和 127 段。
- `SKY.singles` 记录大角、天狼和北落师门的 HIP 编号。原文件用两个相同的编号表示单星。本图保留星点，将对应的连线数组设为空。
- `SKY.names` 记录 319 个连线端点和上述 3 颗单星，共 322 颗。取 `common_names` 的第一个中文名，保留存疑的问号。
- `SKY.aliases` 从后续中文名提取 64 条别名记录，不收录带「增」的另一套编号。多个对象共用同一别名时，搜索结果按视星等从小到大排列。应用还接受「牛郎星」「织女星」「瑶光」等常用写法。
- `SKY.readings` 取 32 个星官的 `common_name.pronounce`，用于显示和搜索拼音。
- `SKY.anchors` 按 Stellarium 的 `lunar_system.defining_stars` 记录各宿第一星的 HIP 编号。各时期距星选用有别。

连线数量和所绘星数只反映本版图样。毕宿含附耳，井宿含钺，轸宿含长沙、左辖和右辖。翼宿按源文件绘出可对应的 18 颗星，未补绘古籍记载中缺乏对应的其余星。

## 图鉴中的代表星

每宿在 `data/lore.js` 中选一颗代表星，`star` 和 `hip` 分别与 `SKY.names` 中的中文名和 HIP 编号对应，`modern` 记录该星所属的现代星座。其余 32 个星官默认选取本图中视星等最小的成员。切换恒星时，卡片从 `SKY.stars` 读取当前星的视星等。复用这些对应关系时请保留上述数据出处。文献和星名核对记录见[二十八宿导览](LORE.md)及[三垣与其他星官](../docs/ATLAS.md)。

## 重新生成

保存 [HYG 星表 CSV](https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv) 和 [Stellarium 中国星官 JSON](https://raw.githubusercontent.com/Stellarium/stellarium/34a7dcd829a1ad9bc92729368b6e5674b4cddd5b/skycultures/chinese/index.json)，在项目根目录用 Node.js 执行以下命令，将两个路径替换为下载文件的位置。

```powershell
node tools/build-sky.mjs 'C:\Downloads\hygdata_v41.csv' 'C:\Downloads\index.json'
```

请按原始字节保存下载文件，避免编辑器自动转换换行符。脚本先核对以下 SHA-256 值，再校验坐标范围、编号唯一性和连线端点对应关系，通过后覆盖 `data/sky.js`。浏览星图无需下载原始文件。

| 原始文件 | SHA-256 |
| --- | --- |
| `hygdata_v41.csv` | `d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd` |
| `index.json` | `f81e5d65a5b1c2e48d93fe30e2c4d0d1507352a0cd50ca6cbd209b65008b2674` |
