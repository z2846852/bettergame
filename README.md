# Game

> **统一开发与 CI/CD 约定：** 所有活跃工程均采用 `main` 作为唯一日常开发分支。ChatGPT、Codex 及其他开发者直接在 `main` 修改、提交和推送，无需创建功能分支或 PR、无需额外合并环节，以便快速触发已配置的 CI/CD（持续集成与持续交付）。具体触发范围以各仓库现有工作流为准；保留必要的构建、签名、完整性验证及独立自动化测试。除非仓库所有者明确要求，否则不得改变此开发方式。

**无广告、无内购、离线单人小游戏合集。** 原 Better Game Lab，保留原包名、签名和 APK 文件名，兼容覆盖安装。

[下载 APK](https://github.com/z2846852/bettergame/releases/latest/download/better-game-lab.apk) · [发行历史](https://github.com/z2846852/bettergame/releases) · [构建进度](https://github.com/z2846852/bettergame/actions)

## 小游戏
- [蹦蹦英雄团 · 弹力原野](design/gdd/v4-concept.md)：v4 长期主打。横版蹦跳跑图 + 回合卡牌对决 + 英雄小队养成，明亮卡通、竖屏单手、离线。首版（M1）含 1 区域、3 名英雄、18 张术式卡与 1 只守门 Boss；概念与美术见 [设计文档](design/gdd/v4-concept.md) / [美术圣经](design/art/v4-art-bible.md)。
- [圈地 · CLAIM](docs/claim.md)：60 秒三人实时圈地。按住拖动拖出光带，绕回自家颜色或踩到自家光带即闭合，圈住的格子（包括对手地盘）归你；三档电脑对手、三条性命，过半直接封盘。
- [消灭病毒 2](docs/virus2.md)：五分钟快局与八分钟远征，18 种主武器、组合进化、精英宝箱。局内点「开发」实时调参、试配、复制反馈。保留经典 18 关及独立的一代。
- [病毒大作战：闸阵与战场核心](docs/virus-astra-tactics.md)：战场双用核心、逐级闸阵、三种副武器技巧追击、显微战场、动态配乐与出战工坊分屏。
- [消灭病毒：离线完整版](docs/virus-offline-edition.md)：150 关渐进战役、原创战场和配乐，以及可随时打开的离线战术影像。
- [1024 定序试炼](docs/merge-trials.md)：有限投球、提前看两球、一次交换，保留经典倾斜和障碍玩法。
- [离线三维探索](docs/offline-exploration.md)：后室任选两台继电器开门；无垠宇宙跨层测绘，保留旧收藏。
- [第一方益智工坊](docs/first-party-puzzle-workshop.md)：停车的星标救援、蚂蚁路线侦察与召回、推箱子的三份仓库委托。
- [病毒大作战：战术分岔](docs/game-tactical-play.md)：普通航程现有三类可选战术、真实威胁预警、干净闪避反击及对应离线声画反馈。
- [病毒大作战：星区航程](docs/virus-v5-play.md)：150 关、三星评级、首领预警、可选本地火力/复活/结算奖励；可重置第 1 关且保留原档。
- [脉冲幻兽 · 数码宝贝](docs/pulse.md)：离线卡牌对战。拖动五人布阵，30 关地形与星章挑战，12 只原创守护灵可在战斗中点按助阵。
- 病毒大作战 v4：病毒底部漏过后从顶部循环，保留血量；3倍初始生成量、批量入场、多弹道和24个新增特效/弹体/背景素材。详见 [高密度循环战斗](docs/virus-v4.md)。
- 病毒大作战素材包：32个可替换矢量素材、25个独立 WAV、三种机体涂装、总音量与试听。详见 [素材包说明](docs/virus-assets.md)。
- 病毒大作战 v3：八种Boss技能、装备仓库和三套套装、四种武器联动、无尽波次累计金币、伤害数字及奖励动画、原创合成音效；新增36场自动战斗扫关测试。详见 [设计与验证说明](docs/virus-v3.md)。
- 病毒大作战 v2：30个手工数值关卡及31–150关生成，9类副武器、双槽、8类特殊敌人、Boss、5种模式、三种主动技能、虚拟商城、核心品质、里程碑、图鉴和隔离沙盒。旧存档通过默认字段兼容。所有数值为原创初始配置，尚需真机平衡验证。
- 48 款 HTML5 小游戏来自 [mashukui/web-games](https://github.com/mashukui/web-games)，固定提交 `6a3105fcd37a4ec8637847d8a71388d8afc0dab1`，MIT 许可。构建时导入原始游戏和许可证，关闭 GoatCounter，不包含统计脚本。WebView 只加载本地资源，拦截外部请求，默认中文。
- 新增原创原生《病毒大作战》：竖屏单指相对拖动、自动射击、数字血量、弹性碰撞与分裂、连击、金币、关卡存档、火力/射速升级、散射炮/追踪导弹/贯穿激光逐级解锁。失败可直接重试，金币在结算时保存；主动退出或进程结束不恢复未完成对局。使用原创程序化图形，不使用商业游戏源码、美术或音效。
- 保留原四款原生游戏：1024 倾斜合成球、雷电弹幕、后室逃脱、无垠宇宙。
- [48 款 HTML5 游戏](docs/webgames-offline.md)保留上游玩法、存档和许可证。游戏库支持搜索、分类、最近游玩与逐款触控说明；个别触控或反馈问题按实测修复。并非每款都支持整局存档。尚未接入拔螺丝、拔针救人或羊了个羊式叠牌三消。
- APP 内更新入口复用 TableGame 的 PAT 加密保存、断点续传、速度显示、直接差分、SHA256/签名/包名/版本校验和系统安装流程。私有仓库 PAT 仅需 better 的 Contents 读取。新版本起保留最近十版直接差分；没有匹配的旧版 APK 时下载全量。旧版未内置更新入口，首次需手工覆盖安装。
- 保留现有测试签名，只适合私人自测，不用于生产。

## 本地构建
```sh
git clone https://github.com/mashukui/web-games upstream-webgames
git -C upstream-webgames checkout 6a3105fcd37a4ec8637847d8a71388d8afc0dab1
python3 scripts/import_web_games.py upstream-webgames
gradle :app:testDebugUnitTest :app:assembleDebug
```
Java 17 / Gradle 8.9 / Android SDK 35。Actions 检查单元测试、APK 签名、游戏资产及差分逐字节还原。真机交互需单独验收。

原版说明：[旧版本文档](docs/legacy.md)。

## 分支管理约定

- 日常开发和维护只在 `main` 直接修改与提交，不创建功能分支或 PR；只有仓库所有者明确要求时才例外。

## 统一更新体验
本项目旧版更新器保留原签名、包名、凭据存储和差分协议；已接入 [MyKit 一键更新约定](https://github.com/z2846852/mykit/blob/b275855f62c232a0017f39272248f9a338afa4e0/docs/update-ux.md)。menu() 直接启动更新，不再打开二级确认菜单，进度显示差分/完整包及实际大小、速度，校验通过后自动交给 Android 安装器。缺失 PAT 时才配置；Android 系统安装确认保留。此处仍为宿主兼容实现，不是完整远程 SDK 依赖。修改公共更新流程先同步 MyKit 规范。

### MyKit 更新器维护入口
本项目更新器是 MyKit 模板生成的兼容快照（见 mykit-update.lock.json），不是独立维护的代码。修改先在 MyKit 的 compat/legacy-native/UpdateManager.kt.template 中完成，再运行 scripts/render_legacy_updater.py game 并同步宿主；当前固定提交 6b4d60d5。每次点击查询最新版本，系统安装来源授权后自动继续，保留原签名与数据。私有仓库授权与签名配置沿用原工作流。

## UI 重构目标

见 [Game UI 重构验收目标](docs/ui-rebuild.md)。首轮统一大厅、病毒工坊/HUD/结算、四款原生游戏操作层和离线游戏库导航；48 款 HTML 内部界面尚待逐个审查，不改变玩法、签名或存档。

## 公共游戏素材维护

共享游戏素材统一迁移到 [MyKit 游戏素材库](https://github.com/z2846852/mykit/tree/main/game-assets)，使用 space-v1 逐文件校验清单和 bettergame 导出 profile。当前已提交的 27 张运行资源仍是离线构建 fallback，不必在每次构建时联网；本仓库的素材参考目录及旧导入器暂保留，待 MyKit 完整导入验证后再清理重复维护路径。更新时检出含素材的 MyKit 固定 commit，运行 `python game-assets/assets.py export --profile bettergame --dest /path/to/bettergame`，审查差异并记录来源 SHA；不复制整个 MyKit、签名文件或原始素材库到 APK。现有渲染、签名、更新器和存档不变。

公共组件依赖：[MyKit 快照同步规范](https://github.com/z2846852/mykit/blob/main/docs/snapshot-sync.md)。在 My Dev 的 Kit 页面查看当前组件状态。
