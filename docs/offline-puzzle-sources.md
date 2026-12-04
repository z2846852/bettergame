# 离线解谜来源

- 停车场挑战：[Parkplatz](https://github.com/laserrapt0r/Parkplatz/tree/6f844afb9d74b0151b360c9da328764628ce47b4)，MIT 许可见 APK 内 `puzzles/parking/LICENSE`。保留 100 关及本机存档；首次启动默认中文；去掉站外分享、打赏和 Service Worker。
- 推箱子挑战：[Shove](https://github.com/ctkrug/shove/tree/607cc5aede104a885b7fad6ff4080a5b51f72a30)，MIT 许可见 APK 内 `puzzles/shove/LICENSE`。保留可解随机关卡和逐步解法；翻译主要界面，移除外部字体和链接。
- 两个大厅入口使用原有 Android WebViewAssetLoader，定向打开内置包；拦截站外请求。原有 48 款库保留（包含颜色分拣与原版交通解谜）。

停车场主入口「清空停车场」：无护栏；车辆仍按车身方向滑动且不能穿车，滑出任一畅通侧即移除，清空所有车辆才过关。新模式使用独立进度；保留原红车关卡、星级和存档。Node 回归用例验证 100 个布局都可清空。
