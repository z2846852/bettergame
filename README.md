# Better Game Lab · Android 2D / 3D 游戏能力实验室

本仓库是**独立于 z2846852/apk** 的 Android App，提供四个可实际操作的游戏/图形学 Demo。使用原生 Java、Android Canvas 和真正的 OpenGL ES 2.0，不依赖 Unity、Godot、第三方游戏素材或云端服务。

## 安装

[最新版 APK](https://github.com/z2846852/better/releases/latest/download/better-game-lab.apk) · [所有版本](https://github.com/z2846852/better/releases) · [Actions](https://github.com/z2846852/better/actions)

> 仓库为 Private，Release 下载需要有权限的 GitHub 账号。APK 是 GitHub Actions 生成的测试签名构建，各次构建可能使用不同调试签名；如果签名不同，不能直接覆盖安装。

## 可操作 Demo

| Demo | 渲染技术 | 玩法与可验证能力 | 目前不提供 |
|---|---|---|---|
| 2D 弹球物理沙盒 | Android Canvas | 手指拖曳发射、重力、边界反弹、弹性双球碰撞、随机增加球、关闭重力 | 稳定刚体求解器、连续碰撞检测、真实摩擦 | 
| 2D 星际闪避 | Android Canvas | 手指移动飞船、自动射击、陨石生成、子弹碰撞、生命/得分/重新开始 | 美术素材系统、多人联机、剧情 | 
| 3D 迷宫探索 | **OpenGL ES 2.0** | 实际透视矩阵、深度测试、shader 光照、触摸环顾、四键移动、墙体碰撞、到达出口 | 真实 PBR、动态阴影、NavMesh、复杂物理 | 
| 3D 立方体星系 | **OpenGL ES 2.0** | 多立方体动态运动、法线光照、深度遮挡、自由旋转视角、双指缩放、增减立方体 | 商业渲染引擎、高端特效、模型导入 | 

3D 的对象不是截图或者假透视；真实顶点/法线数据进入 OpenGL 顶点着色器，透视投影/模型/观察矩阵决定透视关系，z-buffer 决定正确的深度遮挡。纯数学与地图可达性由 JVM 单元测试覆盖；**实际 GPU 驱动兼容性仍需手机实测**。

## 旧版 `apk` 清洗小游戏为什么容易有缺陷？

基于其 `CleaningGameEngine.java`、`GameSpatialPlanner.java`、`GameCameraFrustum.java` 与 `CoverageRepairPlanner.java` 源码检查：

1. **世界真值冒充视觉观测**：`GameCameraFrustum.observe()` 从完整内部清洗地图和机器人真实世界坐标计算“可见目标”，并不等于摄像头图像识别结果。把它当传感器会掩盖定位误差、模糊和误检。
2. **补扫不等于路径规划**：漏扫块聚类后主要输出目标 `x`，缺少完整的路径可达性、几何避障、补扫结束条件与边界安全证明。识别到漏扫，并不代表机器人一定能扫到。
3. **决策仍有隐藏任务状态**：运行行为不仅由画面和位姿决定，仍依赖 `lane`、`direction`、`repairing` 等任务变量；任意迁移位置时未同步恢复完整任务约束。
4. **没有充分的随机长跑测试**：少量固定种子和单次状态断言不能检验死循环、无进展、覆盖率、有限时间完成或极端扰动下的稳定性。
5. **相机与仿真的验证应分离**：游戏拥有地面地图和精确姿态，现实摄像头不具备这样的信息。真实机载状态估计需要外参、里程计、IMU、视觉模型和误差传播。

这些是**静态代码审查的结论**，并非对 vivo 手机上特定故障的完整复现；无法据此断言所有卡住都是上述同一个原因。

## 目录

- `app/src/main/java/com/z2846852/better/MainActivity.java`：模式列表
- `DemoActivity.java`：各模式交互与控件
- `Physics2DView.java`、`Arcade2DView.java`：Canvas 2D
- `Game3DView.java`、`Geometry3D.java`：GPU 3D 顶点/片元 shader 与几何体
- `MazeModel.java`：无 Android 依赖的迷宫碰撞和可达性
- `app/src/test/`：迷宫图连通性、墙体碰撞、立方体法线的单元测试
- `.github/workflows/android.yml`：测试、编译、Release APK

## 构建

Java 17、Android SDK 35、Gradle 8.9、Android Gradle Plugin 8.7.3。

```bash
gradle :app:testDebugUnitTest :app:assembleDebug
```

构建产物：`app/build/outputs/apk/debug/app-debug.apk`。应用不要求相机、互联网或定位权限。

## 能力边界

当前代码规模适合原型和原理验证，不等于经过性能优化的成熟游戏。Canvas 物理使用离散碰撞求解，可能出现高速穿透。OpenGL ES 3D 是真实 GPU 渲染，但没有复杂模型、纹理资源、阴影/后处理、多线程 ECS 和场景编辑器。帧率、触控体验、发热与驱动兼容性必须使用具体手机评估。
