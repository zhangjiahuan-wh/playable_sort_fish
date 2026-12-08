# Fish Sort 广告试玩 · Cocos Creator 3.8.7

只实现 Unity 第二玩法（固定底座 / BubbleFishV2），启动直接进棋盘。包括前后层、点击和拖拽搬鱼、同泡三消、共享及独立队列、大小泡多传送带、结束判定。没有第一玩法、主页、道具或设置。

当前关卡是验证全部核心机制的 **21 条鱼演示**，不绑定原关卡编号。最终投放关卡后续配置。

## 在 Creator 中预览和调整

开发时直接预览 **Creator 工程**。正式单文件 HTML 使用下方 `export:playable` 流程；`output/` 中按时间保存的包与同版 `records/` 对应。旧 `build/playable/playable_sort_fish.html` 由历史构建入口生成，不能用它判断最新导出效果。

1. 用 **Cocos Creator 3.8.7** 打开本目录，打开 `assets/scenes/Main.scene`，点击预览。
2. `Canvas/PlayableRoot` 中可直接编辑背景、源 HUD、洋流和棋盘预览；运行时会关闭 `BoardPreview (Scene only)`，使用 JSON 创建真正可交互的棋盘。
3. `EffectsCatalog (enable a child to preview)` 默认关闭。启用它和一个 `Fx.*` 子节点，在 Inspector 调整 `previewTime` 可查看源粒子；原 Spine 节点也可调整 `previewTime`。生成的网格节点不会写入场景。
4. 修改演示配置后预览即可。若需同步 Scene 中的静态棋盘，执行 `npm run author:scene`；该命令会重建 Main.scene，**先保留手工布局修改**。随后在 Creator 重新打开 Main.scene；如出现恢复旧缓存提示，选择磁盘最新版本。

```sh
npm test                    # 22 项核心规则、气泡接触/面积/容量与动画测试
npm run typecheck           # Creator 自带 TypeScript
npm run test:film           # 实际鼠标验证进入/拉颈/断开/回推与 GPU 接触数量
npm run test:preview        # 正在运行的 Creator 预览，默认 localhost:7456
npm run import:unity        # 从只读 Unity 项目导入原鱼图与动画
npm run import:presentation # 导入源 HUD、Spine 和核心粒子数据
npm run author:scene        # 重建可编辑 Main.scene（会覆盖该场景）
```

导入后如 Creator 没有自动刷新 JSON/动画资源，可在 Assets 对该资源执行 **Reimport Asset**；代码缓存和资源数据库是两套缓存。浏览器检查需 Playwright 和 Chrome，可设置 `PLAYWRIGHT_MODULE`、`CHROME_PATH`、`CREATOR_PREVIEW_URL`。Creator/TS 路径可设置 `COCOS_CREATOR`、`COCOS_TSC`。

## Unity 画面与动画

背景、头像、鱼数、倒计时、星分和原字体使用 Unity 原资源与 RectTransform 布局，保留原钟表动画与最后十秒警示。胜利/失败界面及专用资源已移除；清空、超时、死局后保留棋盘，停止接收输入并通知宿主，不自动重开。

演示的 1–7 种鱼使用原 Spine 4.1 atlas、UV、网格和形变，原出现/汇聚骨骼曲线控制换层与三消，飞鱼使用源二阶贝塞尔路径和错开到达时序。补齐破泡、搬鱼/飞鱼拖尾、鱼到达、环境水、分数飞星拖尾与到达，共 7 类 prefab、21 个源粒子系统和 2 条源 TrailRenderer；保留三消连击计分，移除通关逐泡奖励。气泡接触、进入前挤压、进入历史、拉出融合膜颈、返回脱离、多邻居压挤、64方向面积保持、GPU距离场、可视膜命中、自动归位避障与泡内鱼避让均按 Unity V2 源码迁移。没有加入道具或广告复活功能。

资源读取默认 `/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish`，可用 `UNITY_SORT_FISH_ASSETS` 改路径。源工程保持只读。Unity Spine 4.1 经离线采样由 Cocos UI mesh 绘制；8–64 鱼种当前有原静态图，更换 JSON 后重跑导入会采样新使用鱼种动画。源资源清单见 `docs/art/`。

当前仍有视觉近似，**不视为逐像素还原完成**：洋流缺失源主贴图，屏幕抓取折射以静态源背景代替；部分粒子噪声、3D 发射形状/投影、Add 材质分支未完全等同 Unity。详细验证和边界见 [验证记录](docs/specs/001-unity-v2-core/verification.md)。

## 单文件 HTML 导出

保存代码、场景和资源后，在工程根目录运行：

```sh
npm run export:playable
```

该入口固定磁盘上已保存的工程内容，不包含 Creator 尚未保存的编辑。复制到 `temp/playable-export/<时间版本>/project/`，使用 Creator 3.8.7 CLI 构建 Web Mobile，然后在独立进程调用固定原核心的 `playable-ads-adapter` 1.3.10。导出副本不注册原插件自动封装钩子，避免重复导出；保留现有宿主桥接、二进制加载修复和美术许可声明。原工程、原图与旧包均不覆盖。

默认 `EXPORT_OPTIMIZATION=lossless`：仅在导出副本中移除已保存关卡未使用且未被场景／预制体／材质等显式引用的静态鱼图；PNG 尝试转为体积更小的无损 WebP，逐图校验全部 RGBA 像素（含透明处 RGB）、尺寸和透明度完全一致。保留原 UUID、SpriteFrame/UV、动画数据、帧率和粒子参数。图片编码需要 Python 3 + Pillow（带 WebP 支持），可用 `PYTHON` 指定解释器。

- `EXPORT_OPTIMIZATION=none npm run export:playable`：保留所有原图与鱼种的基准包。
- `npm run export:playable`：默认无损压缩包。
- `EXPORT_OPTIMIZATION=compact npm run export:playable`：在上述基础上，背景使用质量 90、静态鱼图（消除后的 HUD 飞鱼／无动画鱼的备用图）使用质量 95 的有损 WebP；仍保留原分辨率和精确透明度。游动鱼动画图集、UI 和特效保持无损；逐图记录透明度验证和有损图片的颜色误差，是否低于 5 MB 以实际报告为准。

优化包只保证已保存关卡和保留资源对应的鱼种。宿主注入新 JSON 时，鱼种必须在该包的 `optimization.json` 中；改用新鱼种先保存关卡再重新导出（需要动画时先重新导入 Unity 动画）。源工程仍保留 1–64 静态鱼图。

脚本核对内嵌资源集合和逐项字节，检查 HTML 无外链脚本／样式，再在桌面 Chrome 的独立文件中验证：真实鼠标／触摸搬鱼、全部21鱼通关、后层与大小传送带、自然破泡粒子及层级、无胜负结算界面、暂停恢复、短时限 iframe 和加载前关闭；额外资源请求被拦截并要求为零。这些是桌面自动化验证，不能代替 Android／iOS 真机与广告平台验收。

- `output/<YYYYMMDD-HHmmss>/playable_sort_fish.html`：验证通过的单文件，时间采用 Asia/Shanghai。
- `records/<相同版本>/`：资源 manifest、HTML SHA256、日志、截图、验证记录和优化前冻结输入；优化包还有 `optimization.json`，记录鱼种裁减和逐图编码／校验；同版本拒绝覆盖。
- `temp/playable-export/<版本>/`：中间构建或失败候选；验证失败不会写入正式 output。

包体是否低于 **5,000,000 字节**会写入报告，超限仍可导出。需要硬性门槛时设置 `ENFORCE_SIZE=1`。Creator 可执行文件使用 `COCOS_CREATOR` 指定；Windows／非默认安装位置需设置该值。浏览器验证依赖 Playwright 与 Chrome，可设置 `PLAYWRIGHT_MODULE`、`CHROME_PATH`。本次跨平台分支不代表 Windows 已实测。

`npm run test:browser` 默认验证历史 `build/playable/playable_sort_fish.html`。验证指定文件时设置 `PLAYABLE_HTML`，可用 `PLAYABLE_REPORT_DIR` 指定证据目录。`npm run build`／`check:size` 保留原 Creator 插件钩子方式，日常正式导出使用 `export:playable`。

## 后续配置 JSON

默认编辑 **`assets/resources/levels/demo.json`**，即可在 Creator 预览。后续导出时，也可以在 HTML 游戏启动前给 `window.CustomGameData.level` 赋整个 JSON；`CustomGameData.timeLimit` 可设置较短时间上限。运行时不会下载 JSON。

```json
{
  "id": 1,
  "type": 2,
  "version": 2,
  "bubbleSize": 1,
  "timeLimit": 90,
  "positions": [
    { "id": 0, "type": 1, "x": -320, "y": 300, "queue": [[1, 1], [2, 2]] },
    { "id": 1, "type": 1, "x": 0, "y": 300, "queue": [[1], [2]] },
    { "id": 2, "type": 1, "x": 320, "y": 300, "queue": [] }
  ],
  "conveyors": []
}
```

- 顶层 `type=2` 表示第二玩法；位置/传送带中的 `type=1` 为大泡（3 槽），`type=2` 为小泡（1 槽）。不要把这两层 type 混淆。
- 可选 `difficulty` 只控制头像等级条配色，沿用 Unity：1 蓝、2 红、3 紫，省略时为 1。当前演示使用 3，对齐提供的 Unity HUD 截图；鱼数与时限仍读取实际关卡。
- `positions.id` 必须从 0 连续递增并与数组下标一致。每个 `queue` 元素是一层鱼种编号；`queue:[]` 表示空泡。大泡每层 1–3 条，小泡每层 1 条，不能用空数组当一层。
- 固定位置提供 `x/y`，使用中心为原点、Y 向上的 1080×2340 设计像素。默认界面可操作区大致为 `x=-500..500, y=-1040..950`，配置时为泡半径留出边缘；轨道端点可延伸屏幕外。几何不自动重排。
- 传送带位置省略 `x/y`，绑定到唯一、同泡型的轨道。小泡位置必须属于轨道。每条轨道有独立的 `id/type/speed/gap/bubbleIds/nodes`；完整大小泡双轨示例见默认 JSON。
- `speed` 单位为设计像素/秒，必须正数；`gap` 为泡边缘间距，非负。`nodes` 至少两个，每个有绝对坐标 `position/incoming/outgoing`；相邻节点的 outgoing/incoming 组成三阶贝塞尔控制点。
- 沿弧长以“泡直径 + gap”排队，循环长度为路径长度和总排队长度中的较大值。超出路径的泡隐藏但保留内容；空泡越多，轨道单调加速至最高 2 倍。
- 1080×2340 下画面左右边界为 x=±540。横向轨道的起终点须让整颗气泡及鱼都在屏外，不能只把圆心放在边界外；否则循环时会在边缘突然出现。默认大泡轨道已延伸到 x=±800，小泡到 ±740，屏内原曲线保留。后续配置 JSON 时需按 bubbleSize、泡膜及鱼的可视范围预留空间。
- 内置鱼种 1–64，文件为 `assets/resources/fish/fish-N.png`。增加编号需同时增加相应 SpriteFrame 资源。保持每个鱼种总数为 3 的倍数，并自行验证可解性。
- 同时支持旧 `version=1`：`layout.bases[{id,x,y}]` 和 `bubbles[{type,fishes,layers?}]`，前 N 个内容对应 N 个固定底座，多出内容作为共享批次；各泡先耗自带后层，再按领取顺序消耗共享内容。全部底座使用大泡容量。旧格式不能与 positions/conveyors 混用。
- 配置会被校验和复制；局内搬运不会改写原始 JSON。格式错误或缺图会显示错误提示，不会生成随机替代关卡。

## 时间与宿主桥接

默认累计有效试玩预算 180 秒；单局时限为 JSON、宿主上限与 180 秒中的最小值。首次有效选鱼开始计时，等待与空白点击不扣时。重开重置棋盘，但不补充累计预算。工程保留内部重置接口用于调试，但界面不提供结算或重试入口。总预算耗尽后结束。最后三消已提交时允许消除动画完成。

- `pauseGame()` / `resumeGame()` 或 `playable:pause` / `playable:resume`：冻结/恢复时间、轨道和动画，并取消手持状态。
- `gameStart()` / `playable:start`：恢复；页面隐藏同样暂停。
- `gameClose()` / `playable:close`：永久结束本次试玩，不能靠重开或恢复复活。加载前关闭同样生效。
- `bubble-sort:ready`、`playable:ready`：棋盘和所需鱼图实际就绪后各一次；若有宿主 `gameReady()` 则同时通知。
- `bubble-sort:ended` 的 `detail.reason` 为 `won/timeout/deadlock/closed`，每次进入对应终态只发一次。

没有宿主也能独立玩；未添加下载按钮或普通点击自动跳转，未编造渠道和落地页地址。插件副本的改动与只读来源见 [sources.md](docs/specs/001-unity-v2-core/sources.md)。真实广告中台渠道验收和视觉/手感仍需在目标设备上确认。
