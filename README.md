# Fish Sort 广告试玩 · Cocos Creator 3.8.7

支持 Unity 第一玩法（下落 / BubbleFishV1）和第二玩法（固定底座 / BubbleFishV2），启动直接进棋盘。第一玩法按队列下落、碰撞堆叠、顶部阻塞补充，三消或搬空后移除泡泡；第二玩法保留前后层、共享及独立队列、大小泡多传送带。两种玩法共用点击和拖拽搬鱼、三消、暂停与结束判定。没有主页、道具或设置。

当前内置 **17 关下落玩法**和 **33 关固定底座玩法**。下落关卡为 9、10、11、15、16、21、22、26、27、31、32、36、37、41、42、46、47。第 9 关为 27 条鱼、9 种鱼，其余下落关均为 60 条鱼、20 种鱼。21 条鱼演示仅作为自动化测试夹具，不进入游戏关卡列表。

完整的迁移方法、环境准备、代码分工、关卡配置、HTML 构建与故障排查见 [Unity → Cocos 与单文件 HTML 交接手册](docs/unity-to-cocos-playable-workflow.md)。

## 日常开发

[开工流程](AiHelper/AI_START.md) · [关卡管理](AiHelper/GAME_SPEC.md) · [模块导航](AiHelper/FRAMEWORK.md) · [美术交接](ArtSource/README.md)

打开 Creator 3.8.7 后，在工程根目录运行：

```sh
npm run doctor                # 只读检查环境、已保存的关卡配置、资源和预览地址
npm run levels -- 3,9-10,24   # 获取指定关卡预览链接；不传参数看全部
npm run levels -- --type 1    # 仅下落关卡；2 为固定底座
```

在实际预览地址后加 `?level=9` 临时选关，去掉参数回到场景保存值。无需保存场景，不能用此参数修改正式包。Canvas → Playable 集中管理关卡、倒计时、开局引导、空闲时间、鱼待机动画倍速和底部按钮。修改 Inspector 后重新预览。

## 在 Creator 中预览和调整

开发时直接预览 **Creator 工程**。正式单文件 HTML 使用下方 `export:playable` 流程；`output/` 中按时间保存的包与同版 `records/` 对应。旧 `build/playable/playable_sort_fish.html` 由历史构建入口生成，不能用它判断最新导出效果。

1. 用 **Cocos Creator 3.8.7** 打开本目录，打开 `assets/scenes/Main.scene`，点击预览。
2. `Canvas/PlayableRoot` 中可直接编辑背景、源 HUD、洋流和棋盘预览；运行时会关闭 `BoardPreview (Scene only)`，使用 JSON 创建真正可交互的棋盘。
3. `EffectsCatalog (enable a child to preview)` 默认关闭。启用它和一个 `Fx.*` 子节点，在 Inspector 调整 `previewTime` 可查看源粒子；原 Spine 节点也可调整 `previewTime`。生成的网格节点不会写入场景。
4. 修改关卡配置后预览即可。若需同步 Scene 中的静态棋盘，执行 `npm run author:scene`；该命令会重建 Main.scene，**先保留手工布局修改**，并在生成后重新确认关卡选择和时间。随后在 Creator 重新打开 Main.scene；如出现恢复旧缓存提示，选择磁盘最新版本。

```sh
npm test                    # 核心规则、气泡接触/面积/容量、引导与动画测试
npm run typecheck           # Creator 自带 TypeScript
npm run test:film           # 实际鼠标验证进入/拉颈/断开/回推与 GPU 接触数量
npm run test:preview        # 自动确认当前工程的 Creator 预览
npm run test:levels         # 独立上下文专项回归，URL 选关、搬鱼和默认关卡
npm run import:unity        # 从只读 Unity 项目导入鱼动画图集与动画
npm run import:presentation # 导入源 HUD、Spine 和核心粒子数据
npm run author:scene        # 重建可编辑 Main.scene（会覆盖该场景）
```

导入后如 Creator 没有自动刷新 JSON/动画资源，可在 Assets 对该资源执行 **Reimport Asset**；代码缓存和资源数据库是两套缓存。日常网页验证用隔离 Chrome DevTools MCP。专项脚本只用指定 Chrome for Testing；不能回退日常浏览器。macOS 自动识别 Creator 进程和网页标题，必要时设置 `CREATOR_PREVIEW_URL` 指定本机地址。Creator/TS 可设置 `COCOS_CREATOR`、`COCOS_TSC`。

手指引导复用 Unity `GameGuideView` 原动画：开局或重开时棋盘准备好即提示，操作后连续 10 秒未操作再提示；仅在固定气泡之间提示移动一次即可三消的鱼，来源和目标均排除传送带。操作时立即隐藏，暂停和结算期间不显示。可用 `node tools/test-guide-preview.cjs` 验证实时预览，详见 [手指引导](docs/specs/003-fish-guide.md)。

两种玩法共用 Unity 第二玩法约 57 秒的 `gameplay_2.mp3`，已转为 64 kbps MP3 并循环播放；第一玩法旧 BGM 已移除。胜利音效由 WAV 转为 64 kbps 的 `game_victory.mp3`，其余音效保留 Unity 原文件；进入游戏即尝试播放背景音乐，浏览器若拦截有声自动播放，则在首次鼠标或触摸操作时重试。选鱼、移动完成（含取消后归位）、实际破泡、剩余时间从 30 秒以上降至 30 秒、失败（超时或死局）和胜利分别触发对应音效。保留 Unity 音量比例及 10 秒内连续消除的破泡音高/音量变化；暂停或切后台暂停所有声音，返回后续播，结算停止音乐，重开重置音频。`node tools/test-audio-preview.cjs` 在 Creator 实时预览验证两种玩法的加载、播放、事件时机、重叠音效及生命周期，报告写入 `temp/preview/audio-report.json`，不构建或导出 HTML。

单文件 HTML 的音频通过插件接管的 `fetch` 读取内嵌字节，再用 Blob URL 播放及复用重叠音效；销毁时释放 URL。导出验证会将 HTML 复制到独立临时目录，验证全部音频解码、两种玩法的共享背景音乐及关键音效实际播放，任何资源加载失败都会阻止归档。

## Unity 画面与动画

背景、倒计时和原字体使用 Unity 原资源与 RectTransform 布局，保留原钟表动画，移除最后十秒的警示特效。保留棋盘背景；清空、超时、死局后停止玩法输入并通知宿主，再显示结算页和下载按钮，不自动重开。结算使用用户提供的蓝边浅色面板和黄色按钮贴图，保留多语言文案。

第 1–20 种鱼使用原 Spine 4.1 atlas、UV、网格和形变，原出现/汇聚骨骼曲线控制换层与三消，飞鱼复用同一套动态网格和图集，使用源二阶贝塞尔路径和错开到达时序。补齐破泡、搬鱼/飞鱼拖尾、鱼到达、环境水，共 5 类 prefab、14 个源粒子系统和 2 条源 TrailRenderer；已移除分数面板、连击计分、加分飘字、分数飞星及其拖尾和到达特效。气泡接触、进入前挤压、进入历史、拉出融合膜颈、返回脱离、多邻居压挤、64方向面积保持、GPU距离场、可视膜命中、自动归位避障与泡内鱼避让均按 Unity V2 源码迁移。没有加入道具或广告复活功能。

重新导入前必须设置 `UNITY_SORT_FISH_ASSETS` 指向 Unity 的 `Assets/SortFish`。日常预览无需源工程。源工程保持只读。Unity Spine 4.1 经离线采样由 Cocos UI mesh 绘制；当前仅保留 1–20 鱼种的动画图集和待机动画；更换 JSON 后重跑导入会复制图集并采样新使用鱼种。源资源清单见 `docs/art/`。

当前仍有视觉近似，**不视为逐像素还原完成**：洋流缺失源主贴图，屏幕抓取折射以静态源背景代替；部分粒子噪声、3D 发射形状/投影、Add 材质分支未完全等同 Unity。详细验证和边界见 [验证记录](docs/specs/001-unity-v2-core/verification.md)。

## 单文件 HTML 导出

**仅在用户明确要求打包时执行导出。日常修改使用 Creator 预览验证，不自动生成 HTML。**

新检出工程时先运行 `npm ci`，安装浏览器验证所需的 Playwright。保存代码、场景和资源后，Mac 可直接在 Finder 双击工程根目录的 **`Build.command`**，自动完成构建、封装和验证。首次启用图片优化时，脚本会在 `temp/export-venv` 创建独立的 Python 环境并安装带 WebP 支持的 Pillow，后续导出会复用该环境。运行前请先保存 Creator 场景。也可在工程根目录使用以下命令：

```sh
npm run export:playable
```

该入口固定磁盘上已保存的工程内容，不包含 Creator 尚未保存的编辑。复制到 `temp/playable-export/<时间版本>/project/`，使用 Creator 3.8.7 CLI 构建 Web Mobile，然后在独立进程调用固定原核心的 `playable-ads-adapter` 1.3.10。导出副本不注册原插件自动封装钩子，避免重复导出；保留现有宿主桥接、二进制加载修复和美术许可声明。原工程、原图与旧包均不覆盖。

默认 `EXPORT_OPTIMIZATION=compact`，`Build.command` 和命令行使用相同配置，仅处理隔离导出副本。背景保持原分辨率，使用质量 84 的 WebP；左右岩壁边框（left_edge/right_edge）宽高缩到原图的 80%，使用质量 90 的 WebP，同步缩放 SpriteFrame 像素尺寸和 UV，保留场景显示尺寸及归一化 UV。动画图集及两张气泡颜色贴图（Tex_Paopao/Tex_Paopao2）使用质量 90 的 WebP，保持原分辨率，编码后透明通道与目标图像逐像素一致。三张噪声数据贴图（H_Noise_152，含 TGA 输入；H_Noise_348；H_Noise_192）使用无损 WebP，校验全部 RGBA 像素（含透明处 RGB）、尺寸和透明度完全一致；其他粒子贴图及其元数据保留原文件。lossless 配置中上述八张图均不缩放，仅尝试无损 WebP。UI、洋流、遮罩及其他材质数据贴图保持无损。保留原 UUID、动画数据、帧率和粒子参数。当前玩法和 HUD 飞鱼共用动画图集，已不依赖单独的静态鱼图。图片编码需要 Python 3 + Pillow（带 WebP 支持），可用 `PYTHON` 指定解释器。

- `EXPORT_OPTIMIZATION=none npm run export:playable`：保留所有原图与鱼种的基准包。
- `npm run export:playable`：默认 compact 压缩包；逐图记录透明度验证和有损图片的颜色误差，是否低于 5 MB 以实际报告为准。
- `EXPORT_OPTIMIZATION=lossless npm run export:playable`：使用无损压缩，逐图校验全部 RGBA 像素（含透明处 RGB）、尺寸和透明度完全一致。

优化包只保证已保存关卡和保留资源对应的鱼种。宿主注入新 JSON 时，鱼种必须在该包的 `optimization.json` 中；改用新鱼种先保存关卡再重新导出（需要动画时先重新导入 Unity 动画）。当前试玩工程仅保留 1–20 鱼种动画图集和动画；Unity 源工程未修改。

脚本核对内嵌资源集合和逐项字节，检查 HTML 无外链脚本／样式，再在桌面 Chrome 的独立文件中验证：真实鼠标／触摸搬鱼、全部21鱼通关、后层与大小传送带、自然破泡粒子及层级、胜利/超时/死局结算、常驻及结算下载按钮的真实点击门控、多语言、暂停恢复、短时限 iframe 和加载前关闭；额外资源请求被拦截并要求为零。这些是桌面自动化验证，不能代替 Android／iOS 真机与广告平台验收。

- `output/<YYYYMMDD-HHmmss>/playable_sort_fish.html`：验证通过的单文件，时间采用 Asia/Shanghai。
- `records/<相同版本>/`：资源 manifest、HTML SHA256、日志、截图、验证记录和优化前冻结输入；优化包还有 `optimization.json`，记录鱼种裁减和逐图编码／校验；同版本拒绝覆盖。
- `temp/playable-export/<版本>/`：中间构建或失败候选；验证失败不会写入正式 output。

包体是否低于 **5,000,000 字节**会写入报告，超限仍可导出。需要硬性门槛时设置 `ENFORCE_SIZE=1`。Creator 可执行文件使用 `COCOS_CREATOR` 指定；Windows／非默认安装位置需设置该值。独立验证依赖 Playwright 与指定 Chrome for Testing，可设置 `PLAYWRIGHT_MODULE`。本次跨平台分支不代表 Windows 已实测。

`npm run test:browser` 默认验证历史 `build/playable/playable_sort_fish.html`。验证指定文件时设置 `PLAYABLE_HTML`，可用 `PLAYABLE_REPORT_DIR` 指定证据目录。`npm run build`／`check:size` 保留原 Creator 插件钩子方式，日常正式导出使用 `export:playable`。

## 后续配置 JSON

内置关卡可在 Creator 的 **Canvas → Playable → 选择关卡** 下拉框中选择，保存场景后重新预览。组件初始值是第 3 关，实际以场景保存值或宿主参数为准。

| `levelId` | 配置文件 | 内容 |
| --- | --- | --- |
| `3` | `assets/resources/levels/lv_3_f2.json` | 最新 c2 第 3 关，60 条鱼、20 种鱼，旧版共享补充队列 |
| `10` | `assets/resources/levels/lv_10_f.json` | 第一玩法，28 个泡、60 条鱼、20 种鱼，顺序下落 |
| `24` | `assets/resources/levels/lv_24_f2.json` | 最新 c2 第 24 关，60 条鱼、20 种鱼，新版后层及传送带 |

第 3、24 关内容分别原样导入用户提供的最新 `lv_3_c2.json`、`lv_24_c2.json`，工程资源路径沿用 `lv_3_f2`、`lv_24_f2` 以保留 UUID 和现有引用。每关均为 60 条鱼、20 种鱼，各鱼种 3 条，不再进行编号映射。第一玩法原样导入 `LevelManifest_1_50 (1)` 的 16 份 `lv_N_c.json`；第 10 关沿用 `lv_10_f` 资源路径。导入清单与源文件摘要保存在 `tests/fixtures/gameplay1-import.json`，保留原鱼种编号和泡泡顺序。第 27 关已补入用户提供的 `lv_27_c.json` 修正版（32 个泡、60 条鱼、20 种鱼）。用户源文件不修改。宿主也可在游戏启动前设置选择参数：

```js
window.CustomGameData = {
  ...window.CustomGameData,
  levelId: 10, // 可选 1–50；数字字符串也支持
  timeLimit: 60 // 关卡倒计时时间，单位秒，1~180；默认 180
};
```

`node tools/test-level-preview.cjs` 验证两关真实预览加载、动画覆盖、鼠标三消、重置和当前选择；`node tools/test-fish-preview.cjs` 逐种核验 1–20 号鱼的原图集、动画网格和实际预览。均不构建 HTML。

下落玩法使用用户提供的最新 `lv_N_c.json` 原始内容，顶层 `type=1, version=1`，`bubbles` 为补充顺序；不配置底座、后层或传送带。泡泡中的 `type=1` 是三槽大泡、`type=2` 是单鱼小泡。入场中的泡泡可供取鱼和原鱼归位，只有完全入场的大泡能接收外来的鱼。大泡同类三条消除，搬空的大泡破裂，耗尽的小泡移除，腾出空间后继续下落。待补充的鱼同样计入通关条件。实现与验证见 [下落玩法](docs/specs/004-falling-gameplay.md)；`node tools/test-falling-preview.cjs` 验证实际资源加载、鼠标三消、阻塞恢复、暂停和第 10 关 60 鱼通关。

下落玩法已补充 Unity V1 的 64 方向软体轮廓、面积恢复、碰撞阻尼摆动、拖鱼临时避让，使用源工程参数，无新增图片或物理库。按用户要求取消闲置三条同类鱼的上浮/放大提示，保留点击选中反馈。`node tools/test-falling-motion-preview.cjs` 验证 GPU 轮廓、真实鼠标软接触、暂停冻结、闲置不放大及点击选中反馈；剩余渲染/中心求解差异见上述说明。

选择优先级：`CustomGameData.level` 完整 JSON → `CustomGameData.levelId` → 仅 Creator 预览的 `?level=N` → Creator 的“选择关卡”。宿主传错编号时明确报错；非法或重复的 URL 关号忽略。参数在启动时读取，修改后重新加载；局内重置仍使用本次选择的关卡。

默认编辑 **`assets/resources/levels/lv_3_f2.json`** 可修改第 3 关。也可在游戏启动前给 `window.CustomGameData.level` 赋整个 JSON；`CustomGameData.timeLimit` 可设置较短时间上限；Creator 中选择 Canvas 的 Playable 组件，修改“关卡倒计时（秒）”也可配置，宿主参数优先。当前正式导出路径存在已知问题：后处理在 `packaging/` 找不到源场景，HTML 时间参数可能回退到 180 秒并覆盖场景值；修复及交付核验要点见 [交接手册 6.3](docs/unity-to-cocos-playable-workflow.md#63-计时规则与已知导出问题)。关卡资源随工程携带，无需访问 Unity 原目录或远程地址。使用新鱼种前需先导入对应动画资源。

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
- 顶部仅保留水平居中的倒计时，已移除小鱼头像、等级牌、鱼数及分数面板；关卡数据仍保留可选 `difficulty` 字段。时限读取实际关卡，消除后的鱼向屏幕顶部飞出。
- 屏幕适配沿用 Unity `CanvasReferenceResolutionAdapter`：以 1080×2340 等比容纳棋盘，更宽的屏幕保高度，更长的屏幕保宽度。背景覆盖完整视口；顶部 HUD 独立贴顶，保留原始锚点，`adapter_top` 最大宽度为 1200。窗口尺寸改变及重开关卡会同步飞鱼出屏终点。
- `PlayableRoot/board_edge` 使用 Unity `BubbleFishLevelV2.prefab` 的原始左右遮挡图和外侧深色补片，层级位于棋盘与 HUD 之间。源世界单位按 `10/1080` 换算为设计像素，保留左右位置和图片比例；宽屏补齐外侧遮挡。`node tools/test-viewport-preview.cjs` 可针对 Creator 实时预览验证五种比例，不执行构建或 HTML 导出。
- `positions.id` 必须从 0 连续递增并与数组下标一致。每个 `queue` 元素是一层鱼种编号；`queue:[]` 表示空泡。大泡每层 1–3 条，小泡每层 1 条，不能用空数组当一层。
- 固定位置提供 `x/y`，使用中心为原点、Y 向上的 1080×2340 设计像素。默认界面可操作区大致为 `x=-500..500, y=-1040..950`，配置时为泡半径留出边缘；轨道端点可延伸屏幕外。几何不自动重排。
- 传送带位置省略 `x/y`，绑定到唯一、同泡型的轨道。小泡位置必须属于轨道。每条轨道有独立的 `id/type/speed/gap/bubbleIds/nodes`；大小泡双轨回归示例见 `tests/fixtures/board-regression.json`，该文件不作为游戏关卡资源。
- `speed` 单位为设计像素/秒，必须正数；`gap` 为泡边缘间距，非负。`nodes` 至少两个，每个有绝对坐标 `position/incoming/outgoing`；相邻节点的 outgoing/incoming 组成三阶贝塞尔控制点。
- 沿弧长以“泡直径 + gap”排队，循环长度为路径长度和总排队长度中的较大值。超出路径的泡隐藏但保留内容；空泡越多，轨道单调加速至最高 2 倍。
- 1080×2340 下画面左右边界为 x=±540。横向轨道的起终点须让整颗气泡及鱼都在屏外，不能只把圆心放在边界外；否则循环时会在边缘突然出现。默认大泡轨道已延伸到 x=±800，小泡到 ±740，屏内原曲线保留。后续配置 JSON 时需按 bubbleSize、泡膜及鱼的可视范围预留空间。
- 内置鱼种 1–20，资源为 `assets/resources/unity/motion/fish-N.png` 和 `fish-N.json`。增加编号需同时导入相应动画图集和动画数据，缺失时显示资源错误。保持每个鱼种总数为 3 的倍数，并自行验证可解性。
- 同时支持旧 `version=1`：`layout.bases[{id,x,y}]` 和 `bubbles[{type,fishes,layers?}]`，前 N 个内容对应 N 个固定底座，多出内容作为共享批次；各泡先耗自带后层，再按领取顺序消耗共享内容。全部底座使用大泡容量。旧格式不能与 positions/conveyors 混用。
- 配置会被校验和复制；局内搬运不会改写原始 JSON。格式错误或缺图会显示错误提示，不会生成随机替代关卡。

## 时间与宿主桥接

默认累计有效试玩预算 180 秒；单局时限为 JSON、宿主上限与 180 秒中的最小值。首次有效选鱼开始计时，等待与空白点击不扣时。重开重置棋盘，但不补充累计预算。工程保留内部重置接口用于调试，界面提供结算及下载入口，不提供重试按钮。总预算耗尽后结束。最后三消已提交时允许消除动画完成。

- `pauseGame()` / `resumeGame()` 或 `playable:pause` / `playable:resume`：冻结/恢复时间、轨道和动画，并取消手持状态。
- `gameStart()` / `playable:start`：恢复；页面隐藏同样暂停。
- `gameClose()` / `playable:close`：永久结束本次试玩，不能靠重开或恢复复活。加载前关闭同样生效。
- `bubble-sort:ready`、`playable:ready`：棋盘和所需鱼图实际就绪后各一次；若有宿主 `gameReady()` 则同时通知。
- `bubble-sort:ended` 的 `detail.reason` 为 `won/timeout/deadlock/closed`，每次进入对应终态只发一次。

没有宿主也能独立玩；下载按钮调用宿主提供的 `window.supermagic()`，本地缺少接口时保持当前页面。没有写入渠道或落地页地址。插件副本的改动与只读来源见 [sources.md](docs/specs/001-unity-v2-core/sources.md)。真实广告中台渠道验收和视觉/手感仍需在目标设备上确认。


## 常驻下载、结算和多语言

常驻按钮沿用 Bus 的 `HostMarkup.ts` 定位与交互，底图与结算按钮共用黄色贴图；多语言使用完整的 `assets/resources/bus-ui/texts.json`（11 组文案、33 种语言）。`BusEndCard.prefab` 使用 `end-card-panel.png` 蓝边浅色面板和 `end-card-button.png` 黄色按钮，均由用户提供的 JPG 去除外侧白底后导入；标题位于面板上部，下载按钮位于面板下部，贴图保持原比例。

- 常驻按钮使用 `play_more`，简体中文“体验更多”。结算标题使用 `end_card_title`，简体中文“只有 1% 的人能一次过关！”，面板下部按钮使用 `download_now`，“立即下载”。失败流程开始即隐藏底部常驻按钮，失败提示、过渡等待及结算期间均不显示，内部重置后恢复。
- 胜利按 Bus 默认逻辑直接进入结算，标题和下载按钮按原时间依次弹入，下载按钮持续缩放。超时/死局先按 Bus 流程淡入遮罩并显示 `BusLevelFail.prefab`（白字、黑描边、阴影，读取 `level_failed` 的 33 种译文）：延迟 .3 秒弹入，失败开始 1 秒后用 .183 秒缩小收起，再等 .5 秒进入同一结算。没有自创的鱼图标、FISH SORT 标题或额外通关提示面板。
- 首次有效选鱼或开始拖鱼后，再单独点击 CTA 才调用 `window.supermagic()`；合成点击、同一次玩法手势和自动通关均不跳转，平台调用间隔至少 700 毫秒。缺少宿主接口时保持当前页。
- 语言与 Bus 一致，启动时读取一次 Cocos `sys.languageCode`（浏览器语言），未知语言回退英语。`__I18N_OVERRIDES__` 支持语言代码和 Bus 枚举名（如 `Japanese`）。`CustomGameData.ctaText` 可覆盖默认英文常驻按钮。当前顶部仅显示倒计时，不显示旧版关卡名和难度牌。
- 暂停/后台冻结等待及动画并隐藏 UI，关闭永久隐藏，内部重置清除结算；销毁清理节点、DOM 与监听。

`npm run test:preview` 验证完整玩法；`node tools/test-ad-preview.cjs` 验证 Bus 多语言失败提示与时序、新结算贴图、真实按钮手势、三种结局与重置时的按钮显隐、暂停/关闭和横屏。二者均只访问 Creator 预览，不打包 HTML。

预览验证其他语言时，修改浏览器语言环境后重新加载游戏。与 Bus 一致，不提供地址参数、`CustomGameData.language` 或游戏内语言切换入口；平台 `__I18N_OVERRIDES__` 仅覆盖文案，不选择语言。

复用来源及验证说明见 [广告 UI 说明](docs/specs/002-playable-ad-ui.md)。

原演示关卡已从游戏资源及选择项移除。`tests/fixtures/board-regression.json` 仅供固定棋盘回归测试注入，不进入游戏资源或关卡列表。
