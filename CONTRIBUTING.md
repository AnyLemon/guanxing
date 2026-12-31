# 参与观星

修正一颗星的名称、一处拼音或一条连线，都欢迎提交。发现问题可以先提 Issue。请附上复现步骤和预期效果，星图内容问题尽量注明星名、HIP 编号及参考资料。古籍有异文时，请描述采用的版本和理由。

## 修改入口

| 想改什么 | 从哪里开始 |
| --- | --- |
| 投影、缩放、连线、标签 | [src/chart.js](src/chart.js) |
| 两点角距与球面短弧 | [src/ruler.js](src/ruler.js)、[计算测试](tests/ruler.test.cjs)、[触屏测试](tests/browser/ruler.cjs) |
| 当地星空、时区与观测地 | [src/observer.js](src/observer.js)、[src/local.js](src/local.js)、[计算说明](docs/OBSERVING.md) |
| 实地模式、方向跟随与红光 | [src/field.js](src/field.js)、[src/field.css](src/field.css)、[浏览器测试](tests/browser/field.cjs) |
| 夜间高度曲线、月相与时段筛选 | [src/plan.js](src/plan.js)、[样式](src/plan.css)、[计算测试](tests/observer.test.cjs) |
| 多目标对比、日历导出 | [src/schedule.js](src/schedule.js)、[日程测试](tests/schedule.test.cjs) |
| 七夜对比、时长统计 | [src/week.js](src/week.js)、[浏览器测试](tests/browser/week.cjs) |
| 月相日历、时区切换 | [src/lunar.js](src/lunar.js)、[样式](src/lunar.css)、[月相测试](tests/lunar.test.cjs)、[浏览器测试](tests/browser/lunar.cjs) |
| 今夜选星与方位筛选 | [src/picks.js](src/picks.js)、[样式](src/picks.css)、[筛选测试](tests/picks.test.cjs)、[浏览器测试](tests/browser/picks.cjs) |
| 星官成员、星名别称和检索 | [src/catalog.js](src/catalog.js) |
| 认星练习、题库与标记 | [src/practice.js](src/practice.js)、[练习样式](src/practice.css)、[题库测试](tests/practice.test.cjs)、[触屏测试](tests/browser/practice.cjs) |
| 星图导出、跨设备口令 | [src/share.js](src/share.js)、[样式](src/share.css)、[格式测试](tests/share.test.cjs)、[浏览器测试](tests/browser/share.cjs) |
| 选中状态、弹窗、快捷键 | [src/app.js](src/app.js) |
| 收藏、观测簿和备份 | [存储与校验](src/collection.js)、[记录界面](src/journal.js)、[样式](src/journal.css)、[数据测试](tests/collection.test.cjs) |
| 布局、图层控件与帮助 | [index.html](index.html)、[src/style.css](src/style.css) |
| 二十八宿导览和代表星 | [data/lore.js](data/lore.js)、[来源记录](data/LORE.md) |
| 三垣分组、星官导览和典故 | [data/atlas.js](data/atlas.js)、[选录说明](docs/ATLAS.md) |
| 原始星表筛选和连线 | [生成脚本](tools/build-sky.mjs)、[重建说明](data/SOURCES.md) |

下载源码后直接打开根目录的 `index.html` 就可以预览。星表已随源码提供。若改动星官清单或数据生成逻辑，请同时提交重新生成的 `data/sky.js` 和对应测试，说明数据来源与修改方式。请保留原始星名中的存疑标记。

总览的 `note` 中用方括号标记可以点选的星名，例如 `[左枢]`。每一处标记需要唯一对应本组的一颗星。改动名称时请检查已保存的收藏键，二十八宿仍用「角」等单字，三垣总览及其他星官使用完整名称。

观测记录以 `hip:` 加 HIP 编号标识恒星，以 `body:` 加天文引擎的英文标识符标记太阳系目标，以独立编号区分不同观测。修改存储时请兼容旧键，导入前校验整个文件，并确保默认备份不含经纬度。测试、截图和问题复现请使用模拟笔记与公开城市示例。

分享格式以 `GX1` 标识版本，只允许已有图鉴键、目标键、UTC 分钟和可选的预设城市名。修改格式时请保留旧口令的解析测试。不要直接序列化应用状态，或在链接中保留查询参数和本机文件路径。

## 提交前检查

1. 在 Node.js 22 或更高版本执行 `npm ci`，首次运行浏览器测试前执行 `npx playwright install chromium`。有本地 Chromium 时也可用环境变量 `CHROMIUM_PATH` 指向其可执行文件。
2. 运行 `npm run check`。测试覆盖星表、源码入口、打包后的网页、独立离线文件及模拟的子目录部署。单独检查数据可运行 `npm test`，无需安装依赖。
3. 界面改动请附上桌面和手机截图，检查键盘焦点和触摸操作。不要提交生成的 HTML、`dist/`、日志、个人路径或访问令牌。

## 只复测一个功能

修改页面后先运行 `npm run build`，再按需要选择分组。例如 `npm run test:browser -- week schedule` 会验证七夜和多目标对比。省略分组时运行全部测试。

| 测试范围 | 分组 |
| --- | --- |
| 源码、静态网站和离线版的共同交互 | `entry` |
| 触摸、禁用存储、实地模式 | `touch`、`field` |
| 日月五星、整晚计划、七夜对比、月相日历和今夜选星 | `bodies`、`schedule`、`week`、`lunar`、`picks` |
| 认星、分享、测量和观测记录 | `practice`、`share`、`ruler`、`journal` |
| 旧版数据、备份和编辑保护 | `upgrade` |
| 模拟静态网站子目录部署 | `pages` |

[测试入口](tests/offline.cjs)负责选择分组。[共用的离线环境](tests/browser/support.cjs)为每个场景创建独立浏览器上下文，检查未捕获的页面错误、意外网络请求和单文件版的外部依赖。向页面添加资源时请核对[网站打包](tools/site.mjs)、[单文件打包](tools/standalone.mjs)和[发布目录检查](tests/browser/pages.cjs)。

[升级测试](tests/browser/upgrade.cjs)用 v0.5.0 的原始代码从模拟记录导出了[历史样本](tests/fixtures/backup-v0.5.json)。修改备份格式时请保留该样本，单独增加新版本的测试数据。

提交代码或素材前，请确认有权按[对应许可](NOTICE.md)分享。新增外部数据、图片或文字请提供来源、作者和许可链接。

## 构建与发布

[Check and package](.github/workflows/check.yml) 在主分支推送、版本标签推送和拉取请求时运行检查，成功后保存 `guanxing-offline`。发布新版本时，可把同一提交构建出的 `dist/观星-离线版.html` 作为 Release 附件。

Pages 只发布 `dist/site/`。首次部署在 **Settings → Pages** 选择 **GitHub Actions**，再从 **Actions → Check and package** 手动运行，选择 `main` 并勾选部署选项。普通推送不会部署网站。
