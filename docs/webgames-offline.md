# 离线街机库：48 款第三方小游戏

来源仍是 `mashukui/web-games` 固定提交 `6a3105fcd37a4ec8637847d8a71388d8afc0dab1`，MIT 授权文件随 APK 原样打包。没有增加账号、联网资源、遥测或第三方运行时依赖；原有标题、路径、规则、存档键、语言和每款游戏的音效／静音保留。Android 使用原有本地资产拦截。打包时才从固定源导入，玩家运行不需要连 GitHub。

## 这次改了什么

- 在原有分类上加入可搜索的本地游戏库，能按本地语言标题、编号或简介过滤。推荐每次给反应类、解谜类和策略类各一款，附一条可在该游戏里实际完成的小目标；换一组时三个选项都变。最近打开明确不是关卡、成就或续玩存档。
- 48 款各自有根据来源控制确认过的触屏提示。提示在目录中查看，进入原始游戏页面，不向每款游戏注入脚本或通用动画。
- 蚂蚁跳跳：修复父级触摸监听对按钮执行 `preventDefault` 导致触屏开始／重试不起作用；取消手势时清理移动输入。键鼠、点场地行为和原版规则不变。
- 方块下落 Block Drop：速降原先会正常放下方块、计算积分，但如果没消行，积分不立即显示。现在在原地刷新 HUD，没改积分或消行算法。

## 验收

```sh
python3 scripts/import_web_games.py upstream-webgames
node scripts/test_webgames_import.cjs upstream-webgames app/src/main/assets/webgames
node scripts/test_webgames_offline.cjs app/src/main/assets /path/to/chromium report.json
```

第一项照常走固定来源。第二项不启动浏览器，验证原版许可、48 个路由、一致的语言/音效入口、两处限定修复与主页插件。第三项在本机回环服务和独立 Chromium 配置中模拟 393×782 触屏；阻断全部外部资源请求，逐款通过真实触摸进局并记录浏览器异常、外部请求、画面/HUD 响应和取样期间产生的音频源。测试生成 JSON 逐标题记录。`scripts/test_webgames_offline.cjs` 的可选第四个位置参数是逗号分隔的标题编号，便于复测单款。浏览器验证不是 48 款全关通关或 Android 真机听验。

## 逐款取样结果

本轮 48/48 真实触屏进局并有可见反馈，均无外部请求或未捕获异常。其中 43 款的证据是取样中的棋盘、画面或状态显示变化（持续动画不等同于完成关卡）；有单独动作断言的 5 款见表。原版音效与静音入口 48/48 保留，表中的“有”仅表示这次抽样检测到实际 Web Audio 节点启动，不等同于耳听；“未采到”不是无音效。

| 固定游戏路径 | 触屏后的可见结果 | 本次音源启动 |
|---|---|---|
| `ant-flap/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `ant-jump/` | 已进局，棋盘／画面／HUD 可见变化 | 未采到 |
| `block-drop/` | 速降实际计分并立刻更新 HUD | 有 |
| `breakout/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `paddle-duel/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `stack-tower/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `whack-a-mole/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `snake/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `tic-tac-toe/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `connect-four/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `2048/` | 真实滑动移动数字，撤销按钮变得可用 | 有 |
| `minesweeper/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `memory-match/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `star-defender/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `dino-run/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `piano-tap/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `cross-road/` | 已进局，棋盘／画面／HUD 可见变化 | 未采到 |
| `slide-puzzle/` | 点空格相邻块，步数增加 | 有 |
| `fruit-slice/` | 扫过当前画出来的水果，分数增加 | 有 |
| `bubble-shooter/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `sudoku/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `merge-drop/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `water-sort/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `slingshot/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `helix-drop/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `gem-match/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `maze-muncher/` | 已进局，棋盘／画面／HUD 可见变化 | 未采到 |
| `air-hockey/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `reversi/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `battleship/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `sokoban/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `lights-out/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `hanoi/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `pipe-connect/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `rush-hour/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `mahjong-link/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `nonogram/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `checkers/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `snakes-ladders/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `hoop-shot/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `mini-golf/` | 从可见白球拖动，击球数增加 | 有 |
| `helicopter/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `balloon-pop/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `simon-says/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `gomoku/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `mancala/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `bowling/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
| `penalty-kick/` | 已进局，棋盘／画面／HUD 可见变化 | 有 |
