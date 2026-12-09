# Fish Sort：Unity 迁移 Cocos 与单文件 HTML 交接手册

更新日期：2026-12-09。适用工程：`playable_sort_fish`，Cocos Creator **3.8.7**。

本文供接手开发、关卡配置、试玩导出和技术排查的同事使用。内容综合项目的三个对话，并与当前代码、脚本及本机历史导出记录核对。它记录本项目实际采用的方法；迁移其他 Unity 游戏时，可以复用流程，但仍需重新分析对应玩法、资源与宿主协议。

**日常修改使用 Creator 实时预览和针对性测试。只有用户明确提出“打包”或“导出 HTML”时，才执行构建及封装命令；历史 `output/`、`records/` 不覆盖。** 本文编写过程中没有构建或导出 HTML。

阅读导航：

- [当前交付范围](#1-先了解交付物和当前范围)
- [环境准备与首次预览](#2-新同事从哪里开始)
- [仓库导航](#3-仓库导航)
- [Unity → Cocos 迁移方法](#4-unity--cocos-的迁移方法)
- [资源与场景更新](#5-如何更新资源与场景)
- [关卡与时间参数，包括已知导出问题](#6-关卡配置和时间参数)
- [广告界面与宿主协议](#7-广告-ui下载和宿主生命周期)
- [HTML 构建与封装](#8-单文件-html-的构建与封装)
- [包体优化](#9-包体优化策略)
- [验证、日志与交付](#10-验证日志与交付)
- [常见问题](#11-常见问题和排查顺序)
- [当前边界](#12-当前边界与后续维护)
- [三个对话与参考资料](#13-回看依据和继续阅读)

## 1. 先了解交付物和当前范围

项目将 Unity 的第二玩法 `BubbleFishV2` 重写为 TypeScript，运行在 Cocos 中。C# 脚本、Unity 场景和 Prefab 没有直接转换成可以在 Cocos 执行的文件；规则重新实现，图片、字体和动画数据尽量复用来源资源，Shader、粒子和布局进行专门适配。

最终广告素材是一个 HTML，其中包含引擎、玩法代码、关卡、图片、字体、动画与加载器。开发阶段使用完整 Creator 工程，交付阶段使用独立导出流程。

| 范围 | 当前状态 |
| --- | --- |
| 第二玩法 | 固定底座、前后层、共享补充批次、独立队列、点击/拖拽搬鱼、三消、大小泡、多传送带、计时与结束判定 |
| 第一玩法与外围系统 | 未迁入第一玩法、主页、设置、道具、广告复活、商城及存档教程 |
| 内置关卡 | 第 3、24 关；两关都是 60 条鱼、20 种鱼，每种 3 条 |
| 鱼的表现 | 1–20 号鱼都使用原 Spine 图集和采样网格，消除飞走时也保持动画；独立静态鱼图已移出游戏资源 |
| 顶部 UI | 保留顶部背景与居中倒计时；头像、等级牌、鱼数、分数及加分特效已删除 |
| 广告界面 | 常驻“体验更多”、失败提示、结束页及“立即下载”，复用 Bus 的行为与 33 种语言 |
| 手指提示 | 连续 10 秒未操作后，仅提示固定气泡之间移动一次就能三消的组合 |
| 导出入口 | Mac 双击 `Build.command`，或终端执行 `npm run export:playable` |
| 浏览器关卡工作台 | 本项目尚无 Bus 那种 `Start.command` / `Start.cmd` 浏览器编辑工作台 |

注意两种“默认值”：代码的初始值为 Level 3 / 180 秒；**本文核对时，磁盘上的 `Main.scene` 保存的是 Level 24 / 60 秒**。实际预览优先使用场景保存值，宿主参数又可覆盖它。交接时要检查场景，不要仅看代码字段的初始值。

原 21 鱼演示已从游戏关卡列表移除；`tests/fixtures/board-regression.json` 保留为自动回归夹具。测试中出现“21 鱼通关”不表示最终内置关卡仍是演示关。

## 2. 新同事从哪里开始

### 2.1 环境准备

| 工具 | 用途与要求 |
| --- | --- |
| Cocos Creator 3.8.7 | 打开工程、导入资源、实时预览、CLI 构建；优先使用这个确切版本 |
| Node.js 20 或以上、npm | 执行导入、测试及导出脚本；`Build.command` 会检查 Node 主版本 |
| Python 3 + Pillow，包含 WebP 支持 | 仅在图片优化导出时需要；普通游戏预览不需要 Python |
| Playwright + Google Chrome | 执行实时预览及最终 HTML 的浏览器自动化 |
| Unity 源工程资源 | 重新导入美术或核对来源时需要；运行已导入的 Cocos 工程及其 HTML 不需要 Unity |

本机工程目录是 `/Users/liuwankun/playable_sort_fish`。下文命令除另有说明，都在工程根目录执行；同事可把 `cd` 的路径换成自己的位置。

```sh
cd /Users/liuwankun/playable_sort_fish
npm ci
```

`package-lock.json` 固定 Node 依赖，包含 Spine 4.1 runtime 和 YAML 解析器。Playwright 不在当前 `devDependencies` 中。另一台机器若没有可用模块，可单独安装测试依赖：

```sh
npm install --no-save --package-lock=false playwright
python3 -m pip install Pillow
python3 -c "from PIL import features; print(features.check('webp'))"
```

最后一条应输出 `True`。若系统 Python 禁止直接安装包，可在个人虚拟环境安装 Pillow，再用 `PYTHON` 指向该解释器。浏览器脚本默认使用已安装的 Google Chrome，不依赖 Playwright 自带浏览器。

### 2.2 打开并试玩

1. 在 Cocos Dashboard 导入本项目目录，用 **3.8.7** 打开。
2. 等待资源扫描、导入和脚本编译结束，打开 `assets/scenes/Main.scene`。
3. 选中 `Canvas`，在 `Playable` 组件设置“选择关卡”和“关卡倒计时（秒）”。
4. 保存场景，点击 Creator 的浏览器预览。脚本默认访问 `http://localhost:7456/`；若实际端口不同，设置 `CREATOR_PREVIEW_URL`。
5. 预览移动端可使用 **360×780**。它与 1080×2340 设计分辨率比例相同，无须把工程设计分辨率改小。

开局不操作时不扣倒计时，但传送带和环境动效可以继续运行。首次有效选鱼后计时开始。底部按钮需要先进行有效玩法操作，再单独点击，才允许调用下载接口。

### 2.3 每日开发与正式导出分开

| 操作 | 正确入口 | 是否生成 HTML |
| --- | --- | --- |
| 改代码、关卡、美术、布局 | 保存后刷新 Creator 预览，运行相关测试 | 否 |
| 重新采样 Unity 动画 | 对应 `import:*` 脚本，随后 Creator 重新导入 | 否 |
| 重建编辑态场景 | `npm run author:scene`，先备份手工修改 | 否，但会覆盖场景 |
| 用户明确要求交付试玩包 | `Build.command` / `npm run export:playable` | 是 |
| 使用 Creator 构建面板或 `npm run build` | 旧构建路径，可用于理解历史流程 | 是，且不等同正式导出流程 |

## 3. 仓库导航

```text
assets/scenes/Main.scene           可编辑主场景
assets/scripts/Playable.ts         Cocos 入口、输入、资源、渲染与宿主衔接
assets/scripts/core/               与场景节点分离的玩法和状态模块
assets/scripts/Unity*.ts           网格、动画、泡膜、粒子、洋流和文字表现
assets/scripts/PlayableAdUI.ts     常驻 CTA、失败提示和结束页
assets/resources/levels/          内置关卡 JSON
assets/resources/unity/           导入后的图片、字体、表现数据及 effect
assets/resources/bus-ui/          结束页、失败提示、按钮图片与多语言
extensions/playable-ads-adapter/  项目内插件副本，版本 1.3.10
tools/                            导入、场景生成、构建、优化和验证脚本
tests/                            规则测试与回归夹具
docs/art/                         资源来源清单与 Spine 许可
docs/specs/                       分阶段规格和历史验证记录
output/<版本>/                    验证通过的正式 HTML
records/<版本>/                   对应快照、哈希、日志和验证证据
temp/playable-export/<版本>/      隔离工程、中间文件与失败候选
```

`library/`、`temp/`、`build/`、`output/`、`records/`、`node_modules/` 都被 Git 忽略。克隆仓库不会自动获得历史 HTML 和导出记录，需要另行交接；Creator 本地缓存由编辑器重新生成。

## 4. Unity → Cocos 的迁移方法

### 4.1 先锁定玩法和验收行为

本项目最初讨论过多种关卡与双玩法，最终收敛为“第二玩法全部关卡机制，排除外围系统”。迁移开始前应先列出行为清单，避免把 Unity 项目的主页、广告、存档、道具依赖一并带入。

本项目重点验证：

- 搬鱼过程中鱼的身份与总数不变，源槽/目标槽预约不造成重复和超容量；取消、暂停和失败投放能够返回。
- 只操作前层，三条同种鱼落位后消除；后层与共享补充按规则领取，不提前判胜。
- 传送带上隐藏的泡及其后层仍属于关卡内容，循环、加速与死局检查要考虑它们。
- 首次有效选择开始计时，暂停不扣时，关闭不可恢复，最终三消已提交时允许动画收尾。
- 显示、触摸命中和宿主生命周期在预览与最终 HTML 中一致。

### 4.2 读取 Unity 的依据

Unity 源资源默认位于：

```text
/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish
```

该目录只读。重新导入时可以修改来源路径：

```sh
export UNITY_SORT_FISH_ASSETS="/你的路径/SortFish/Assets/SortFish"
```

这里应指向 **`Assets/SortFish`**，而不是 Unity 工程顶层。

| Unity 依据（相对于 `Assets/SortFish`） | 在 Cocos 中的落点 |
| --- | --- |
| `Scripts/Runtime/GamePlay/BubbleFishV2/Data/GamePlayLevelConfig.cs`、`Runtime/GamePlayLevelParser.cs` | `core/Level.ts`，兼容两版 JSON、校验容量和轨道绑定 |
| `Runtime/BubbleFishBoard.cs`、`GamePlayPointerGesture.cs` | `core/Board.ts` 与 `Playable.ts`，搬运、预约、输入与三消 |
| `Runtime/BubbleFishConveyorPath.cs`、`BubbleFishBoard.Conveyors.cs` | `core/Conveyor.ts` 与 `Board.ts` |
| `BubbleFishGamePlay.cs`、`Runtime/BubbleFishBoard.Deadlock.cs` | `core/Session.ts` 与 `Board.ts`，计时、终态和死局 |
| `BubbleDistanceField.cs`、`BubbleFilm*.cs`、`BubbleGeometry.cs` 及泡膜 Shader | `core/BubbleFilm.ts`、`UnityFilm.ts`、`bubble-film.effect` |
| `Bundles/GamePlay/Configs/BubbleFishV2Settings.asset` | 泡半径、鱼比例、后层色彩、归位等参数的来源 |
| `Bundles/UI/Spine/Fish/`、`Bundles/UI/Spine/Bubble/` | 原图集与离线采样网格、出现/汇聚曲线 |
| `Bundles/Prefab/UI/GameView/UIGameLevelView.prefab`、`UI/Common/UICountDown.prefab` | 倒计时、顶部布局与字体 |
| `Bundles/GamePlay/BubbleFishLevelV2.prefab` | 左右 `board_edge` 与外侧补片 |
| `Vfx/Prefab/`、材质与 Shader | 粒子参数、拖尾、洋流 mesh 与 Cocos effect |
| `GameGuideView` 与 `Ui_Guide_Finger` | `core/Guide.ts`、手指采样网格及提示时序 |

读取 Unity YAML 时，`tools/unity-yaml.mjs` 将多文档块解析成对象；表现导入器扫描 `.meta` 建立 GUID 到源文件的索引，再解析 Prefab、材质、贴图和嵌套布局。不能把 Unity GUID 直接当成 Cocos UUID；复制进 Cocos 后要通过本项目 `.meta` 建立引用。

### 4.3 规则和渲染分离

| 模块 | 职责 |
| --- | --- |
| `core/Level.ts` / `LevelCatalog.ts` | 选择、校验、复制关卡配置 |
| `core/Board.ts` | 鱼/泡数据、槽位、搬鱼、三消、换层、共享队列、轨道和胜负相关条件 |
| `core/Session.ts` | 试玩预算、开始计时、暂停、结束和内部重置 |
| `core/Conveyor.ts` | 三阶贝塞尔路径细分、弧长与位置查询 |
| `core/BubbleFilm.ts` / `BubbleSliding.ts` | 接触历史、膜几何、可视落点和归位避障 |
| `core/Guide.ts` | 一步三消候选和 10 秒闲置状态 |
| `Playable.ts` | 加载资源，接收鼠标/触摸，将核心状态绘制到 Cocos 节点 |

启动与操作链路：

```text
Main.scene → Canvas.Playable.onLoad()
  → 注册输入、窗口尺寸和宿主事件
  → load() 选择并校验 JSON，加载图集、网格、粒子和 UI
  → 创建 Session / Board，关闭编辑态 BoardPreview
  → 实际资源就绪后通知宿主
  → update(dt) 推进规则、渲染、特效、引导与结算

鼠标/触摸 → 转换到 PlayableRoot 本地坐标
  → Board 接受或拒绝动作 → 状态改变 → Playable 更新画面
```

`Board`、`Session` 不依赖 Cocos 场景节点，可以在 Node 中编译并测试。移植其他项目也建议先完成这部分，再接动画和广告 UI。

### 4.4 动画采用原图集 + 离线网格采样

Unity 使用 Spine 4.1。当前实现用官方 `@esotericsoftware/spine-core` 在导入阶段解析骨架和 atlas，采样后写出 JSON：

```text
Unity .skel.bytes / .json + .atlas.txt + PNG
  → 导入器运行 Spine 动画，计算各时间点世界顶点和裁剪
  → 保存顶点 x/y、UV、RGBA、三角形索引及混合方式
  → Cocos UnityMesh 按时间选取网格帧，用原 atlas 绘制
```

这与把每帧烘焙成独立 PNG 不同：图片继续共用一张图集，形变通过网格数据表达。鱼 `idle` 按 24 Hz 采样；破泡、汇聚相关曲线和手指等按需要使用 60 Hz。Cocos 的渲染帧率与采样频率是两个概念。

`UnityMesh.ts` 自定义 UI assembler，保持 UV、顶点颜色、父级透明度和 normal/additive 绘制顺序。当前鱼包括消除后的飞鱼都复用同一套动态图集，避免静态鱼与动画鱼重复占包。Spine 许可保留在 `docs/art/SPINE-RUNTIMES-LICENSE.txt`，并由导出后处理内嵌。

该方案对当前固定动画有效，但它是采样播放；若未来需要运行时换皮、任意骨骼控制、复杂动画混合，应重新评估表示方式和包体，不能默认现有采样器已经支持。

### 4.5 气泡膜需要几何、状态与 Shader 一起迁移

气泡并非一张普通圆图。CPU 维护分离、接触挤压、进入、拉出等状态及历史；相同位置在进入和离开时可以产生不同表现。实现包括拉颈、断开、回推、多邻泡压挤和 64 方向面积补偿。

`UnityFilm.ts` 把接触者与邻居数据装入可扩容的 **RGBA32F 浮点纹理**，`bubble-film.effect` 读取数据并绘制距离场轮廓、边缘和薄膜光照。Shader 变体使用实际接触数量，没有固定裁成四个对象。目标 WebView 必须支持 RGBA32F 采样，当前无能力时会明确报错。

这类迁移应同时核对：源单位、坐标轴、命中范围、数据布局、Shader 循环限制，以及节点隐藏后材质是否重建。只移植颜色方程不能还原交互。

### 4.6 传送带、洋流和粒子分别处理

实体传送带在三阶贝塞尔上按弧长移动，间距为“泡直径 + gap”，循环长度取路径长和队列总长中的较大值。超出路径的泡隐藏但内容保留；空泡增加后速度单调上升，最多 2 倍。

洋流由 `UnityCurrent.ts` 单独绘制。它采用源每段 12 次采样、源宽度曲线和材质参数；流动参考长度 8 与外观参考长度 11.3 分别参与计算。单位换算使用 Unity `BoardWidth / DesignScreenWidth = 10 / 1080`，不能随意用 `/100` 代替。实体速度与材质纹理流速分别核对。

`UnityParticles.ts` 根据导出的发射、寿命、颜色、大小、运动、材质与拖尾数据模拟粒子，再用 UI 网格绘制。目前保留破泡、拖鱼、飞鱼、到达、环境水五类效果，移除了分数奖励相关效果。

破泡使用源 merge 动画的 bubble attachment 隐藏关键帧触发，约 **0.400000036 秒**，而不是等汇聚整体结束才触发。层级为洋流 → 破泡特效 → 后层鱼 → 泡膜 → 前层鱼 → 移动/飞走鱼；左右遮挡在棋盘之上，HUD 之下。

### 4.7 屏幕适配和左右遮挡

设计坐标为 **1080×2340**，中心原点，Y 向上。触摸先转换到相同本地坐标再判定。

- 更宽的窗口使用 `FIXED_HEIGHT`，更长的窗口使用 `FIXED_WIDTH`，保证棋盘等比容纳，同时画布在另一个方向扩展。
- 背景按覆盖视口计算尺寸；顶部 UI 单独贴顶，使用源 anchor/pivot，`adapter_top` 最大宽度 1200，倒计时水平居中。
- `board_edge` 读取 Unity 原左右边框图与外侧深色补片，保留内侧边界，宽屏时延伸外侧遮挡。
- 鱼数面板删除后，三消飞鱼终点改为当前可见画布顶部再向上 160 设计单位；窗口变化及重开都会更新。

旧对话中的单纯 `SHOW_ALL` 描述属于早期实现。当前应以 `Playable.refreshViewport()` 的行为为准。

## 5. 如何更新资源与场景

已有资源足以运行时，不必每次从 Unity 重导入。需要同步来源变化时，在工程根目录运行相应命令：

```sh
# 从当前内置关卡收集鱼种，复制图集并采样动画，同时更新出现/汇聚曲线
npm run import:unity

# 导入倒计时 HUD、board_edge、粒子和洋流参数等表现数据
npm run import:presentation

# 仅更新手指资源
node tools/import-unity-guide.mjs

# 仅更新 HUD 和 board_edge 数据，保留已有粒子数据
node tools/import-unity-presentation.mjs --ui-only
```

更新洋流源 Shader 方程时可使用 `node tools/port-current.mjs`，但该脚本是针对当前 HLSL 结构的移植器，源结构改变后仍需检查生成的 Cocos effect。

资源导入会改写本项目的对应资源与清单；它不会修改 Unity。`import:unity` 按所有内置关卡收集鱼种，不会自动替换用户的关卡 JSON，也不保证自动删除历史多余资源。

需要让导入后的表现数据重新生成可编辑场景时，才执行：

```sh
npm run author:scene
```

**这个命令会重建 `Main.scene`、生成或更新相关 `.meta` 与材质，并把关卡选择设回 3。先保存或备份手工布局，执行后检查场景差异，重新确认关卡与时间。** 当前生成器中的 TypeScript 路径仍写死在 Mac 默认 Creator 安装位置，不能认为设置 `COCOS_TSC` 就能覆盖所有场景生成步骤。

导入后切回正确的 Creator 项目，让它扫描外部变更；如果提示场景已在外部修改，加载磁盘版本。必要时对资源执行 **Reimport Asset**。浏览器刷新、代码重新编译与资源数据库重新导入是不同操作；仅刷新网页不一定让新 JSON/图集生效。

## 6. 关卡配置和时间参数

### 6.1 两个内置关卡

| 选择值 | 工程文件 | 结构与内容 |
| --- | --- | --- |
| `3` | `assets/resources/levels/lv_3_f2.json` | version 1，固定底座和共享补充；60 条鱼，20 种 |
| `24` | `assets/resources/levels/lv_24_f2.json` | version 2，位置独立队列及传送带；60 条鱼，20 种 |

文件内容后来已替换为用户提供的最新 `lv_3_c2.json` / `lv_24_c2.json`，工程文件仍叫 `*_f2.json`，以保留 UUID 与引用。不要根据文件后缀推断内部 `version`，也不要沿用早期“33 条 / 102 条 / 34 鱼种”的统计。

关卡选择优先级：

```text
CustomGameData.level 完整 JSON
  > CustomGameData.levelId
  > Creator 中保存的 Playable.levelId
```

不存在的编号会明确报错。参数只在启动时读取，修改后应重新加载；内部重置继续使用本次已选配置。

```js
// 必须在游戏初始化之前设置；在已运行页面控制台修改不会立即切关
window.CustomGameData = {
  ...window.CustomGameData,
  levelId: 24,
  timeLimit: 60
};
```

### 6.2 version 2 最小示例

```json
{
  "id": 100,
  "type": 2,
  "version": 2,
  "bubbleSize": 1,
  "timeLimit": 90,
  "positions": [
    { "id": 0, "type": 1, "x": -300, "y": 300, "queue": [[1, 1]] },
    { "id": 1, "type": 1, "x": 300, "y": 300, "queue": [[1]] },
    { "id": 2, "type": 1, "x": 0, "y": -150, "queue": [] }
  ],
  "conveyors": []
}
```

此示例是讲解格式用，不会自动加入内置列表。顶层 `type=2` 表示第二玩法；`positions` 和 `conveyors` 里的 `type=1` 表示大泡（3 槽），`type=2` 表示小泡（1 槽），两处含义不同。

主要约束：

- `positions.id` 从 0 连续递增且等于数组下标。`queue` 每个元素代表一层；大泡每层 1–3 条，小泡每层 1 条；空泡写 `queue: []`。
- 固定位置同时提供 `x/y`，使用中心原点、Y 向上的设计像素；几何不会自动重排。
- 传送带位置省略 `x/y`，必须绑定唯一且同泡型的轨道；小泡必须属于轨道。
- 每条轨道有 `id/type/speed/gap/bubbleIds/nodes`。`speed` 为正的设计像素/秒，`gap` 为非负泡边缘间距。
- `nodes` 至少两个，每个含绝对坐标 `position/incoming/outgoing`；相邻节点的 outgoing/incoming 构成三阶贝塞尔控制点。
- version 1 使用 `layout.bases` 和 `bubbles`，超出底座数的内容作为共享补充；不能混用 version 2 的字段。解析后底座均按大泡容量处理。
- 新鱼种必须同时有 `unity/motion/fish-N.png` 和 `fish-N.json`。保持每种鱼总数为 3 的倍数，并实际验证可解性；格式校验通过不等于关卡可解。

1080 设计宽下边界为 x=±540。轨道端点必须让整颗气泡、膜和鱼都在屏外再循环；圆心稍微越过边界仍会跳现。旧回归夹具采用大泡约 ±800、小泡约 ±740 的端点，这些是当时布局的参数示例，不是所有关卡可直接套用的通用值。

增加新的内置关卡，除 JSON 外，还要同步 `LevelCatalog.ts` 映射、`Playable.ts` 的 Inspector 枚举、所需动画和测试；只新增文件不会自动出现在下拉框中。导出优化会扫描 `levels/` 中所有 JSON，所以遗留测试关卡也可能增加鱼种要求和包体。

### 6.3 计时规则与已知导出问题

正常玩法读取：

```text
选定时间参数 = 宿主 CustomGameData.timeLimit ?? Creator 保存的 timeLimit
单局时限 = min(选定时间参数, JSON.timeLimit（若提供）, 180 秒)
剩余时间 = min(单局剩余, 累计有效试玩预算剩余)
```

等待和空白点击不启表；首次有效选鱼后持续计时。暂停不扣时间；内部重置重建棋盘并重置单局经过时间，但不补累计 180 秒预算。关闭不可恢复，最后一组三消提交后允许完成消除动画。手指提示的 10 秒闲置计时独立于关卡倒计时。

**当前已知问题：正式导出路径可能没有把 Creator 的时间值正确写入 HTML 参数区。本文核对时尚未修复。**

原因是 `adapter-worker.cjs` 把 `Editor.Project.path` 指向临时 `packaging/`；`inject-custom-game-data.js` 的 `buildCustomGameDataSnippet()` 却从该路径读取 `assets/scenes/Main.scene`。`packaging/` 当前只复制了构建结果、package 和许可等文件，没有该场景，于是注入回退值 **180**：

```js
window.CustomGameData.timeLimit = window.CustomGameData.timeLimit ?? 180;
```

这个值优先于已经构建进游戏的场景 timeLimit。因此，即使场景保存 60 秒，独立打开 HTML 也可能按 180 秒运行；若 JSON 有更短时限，仍会被它限制。最近对话中检查的 `192247` 包快照保存 180 秒，不能用它证明场景 60 秒已正确导出。

导出前应先解决这条参数传递，或由宿主在引擎启动前显式提供正确 `CustomGameData.timeLimit`，并验证最终 HTML。建议修复方向是将冻结场景的值明确传给后处理，而不是依赖临时目录碰巧存在源场景。本手册没有修改该逻辑。

自动浏览器回归会注入自身关卡和部分时限参数，所以它通过并不能证明“当前保存场景的关卡与时限”正确交付。交付前必须另做一次**不注入测试配置**的启动检查。

## 7. 广告 UI、下载和宿主生命周期

### 7.1 复用 Bus 的范围

来源是 `rufeixiao/loop-bus-playable-cocos`；本项目使用它的 footer 样式、下载门控、多语言与结束表现，未引入车辆规则或点击次数结束逻辑。结算面板和黄色按钮后来换成用户提供的图片。

| 场景 | 行为 |
| --- | --- |
| 游戏中 | 底部显示“体验更多”，文案键 `play_more` |
| 胜利 | 直接进入结束页，标题和按钮依次弹入，无额外通关礼花页 |
| 超时/死局 | 先显示原 Bus 多语言“关卡失败”，约 1.683 秒后开始显示结束页 |
| 结束页 | 标题键 `end_card_title`，简中“只有 1% 的人能一次过关！”，按钮键 `download_now` |
| 常驻按钮显隐 | 失败流程开始即隐藏，过渡和结算期间隐藏；内部重置恢复 |
| 暂停、后台、关闭 | 隐藏广告 UI；暂停冻结等待和动画，关闭永久结束 |

语言启动时从 Cocos `sys.languageCode` 读取，未知语言回退英语。`assets/resources/bus-ui/texts.json` 含 11 组键、33 种语言。平台可用 `window.__I18N_OVERRIDES__` 覆盖文案，支持 ISO 语言代码或 Bus 枚举名；覆盖文案不等于选择语言。`CustomGameData.ctaText` 可覆盖默认英文 footer。

当前没有 `?lang=`、`CustomGameData.language` 或游戏内切语言入口。测试其他语言应更改浏览器语言环境并重新加载。旧文档关于 Level 标题的说明属于历史 UI；当前顶部已精简为倒计时。

### 7.2 两个按钮如何跳转

常驻按钮和结算按钮都通过 `core/DownloadController.ts` 调用宿主 **`window.supermagic()`**。条件是先有效选鱼/拖鱼，再发生另一次可信 CTA 手势；合成 `.click()`、同一次玩法手势及自动通关不能触发。可信手势窗口 1200ms，调用间隔至少 700ms，并防止重入。

本地缺少 `supermagic()` 时留在当前页，没有硬编码商店地址。自动测试用计数替身确认接口调用，真实商店跳转由广告容器和渠道配置决定。

### 7.3 宿主控制

HTML 头部桥接在引擎加载前记录宿主的暂停/关闭状态，避免加载完成后误恢复。

| 接口或事件 | 作用 |
| --- | --- |
| `gameStart()` / `playable:start` | 恢复试玩；当前初始化棋盘不以此作为前置条件 |
| `pauseGame()` / `playable:pause` | 冻结时间、轨道、动画，取消手持状态 |
| `resumeGame()` / `playable:resume` | 恢复，后台时间不补扣 |
| `gameClose()` / `playable:close` | 永久终止；加载前关闭也有效 |
| `bubble-sort:ready` | 棋盘与所需资源实际就绪后一次通知 |
| `playable:ready` | HTML 桥接接到游戏 ready 后去重转发 |
| `gameReady()` | 若宿主提供，游戏就绪时同时调用 |
| `bubble-sort:ended` | `detail.reason` 为 `won/timeout/deadlock/closed`，每次进入对应终态只发一次 |

`__playableAdapter` / `ALPlayableAnalytics` 是现有可选上报接口，不是下载接口。项目未新增独立广告 SDK。

## 8. 单文件 HTML 的构建与封装

本节命令供**实际需要打包时**使用。先保存 Creator 场景、代码和资源；导出只读取磁盘，不包含编辑器未保存内容。

### 8.1 操作入口

Mac：Finder 双击工程根目录 `Build.command`。它定位自身所在目录、补充常见 Node 路径、检查 Node ≥20，再执行 `tools/export-playable.cjs`。它是导出入口，不是关卡工作台启动器。

命令行与双击使用同一导出逻辑：

```sh
# 默认 compact；记录是否低于 5 MB，超限仍可导出
npm run export:playable

# 必须严格小于 5,000,000 字节时使用；等于门槛也算失败
EXPORT_OPTIMIZATION=compact ENFORCE_SIZE=1 npm run export:playable

# 无损像素基准，保留粒子文件；仍可能裁掉未引用的静态鱼
EXPORT_OPTIMIZATION=lossless npm run export:playable

# 不运行图片优化或静态鱼裁减
EXPORT_OPTIMIZATION=none npm run export:playable
```

`Build.command` 继承环境变量，但脚本本身没有强制启用 `ENFORCE_SIZE=1`。普通双击默认 compact，并不保证自动卡住所有超 5 MB 包。

### 8.2 导出流水线

```text
Build.command / npm run export:playable
  ↓
检查 Creator，生成上海时区时间版本
  ↓
复制磁盘已保存输入，核对复制前后哈希
  ↓
保存优化前 source-snapshot
  ↓
只优化 temp/.../project 中的图片与允许裁减的静态鱼
  ↓
Creator 3.8.7 CLI 构建 Web Mobile
  ↓
保留针对性二进制加载修复，准备 packaging 目录
  ↓
独立 Node 进程调用固定版本 adapter，Deflate 压缩并内嵌
  ↓
注入项目参数、生命周期桥接和许可声明
  ↓
核对内嵌资源字节、哈希与大小门槛
  ↓
Chrome 打开准确的候选 HTML，执行真实交互及宿主测试
  ↓
通过才写 output/<版本> 与 records/<版本>
```

`tools/export-playable.cjs` 复制 `assets/settings/.creator/tools`、package、锁文件、TS 与混淆配置、`docs/art`、回归夹具，以及插件副本。不会把原工程 `library/`、旧 `build/` 等缓存整体复制进去。

插件保存在隔离工程 `extensions/` 之外，防止 Creator 构建时自动封装一次、脚本随后又封装一次。原工程仍保留插件；正式导出用 worker 主动调用它。

`tools/build-options.json` 配置正式 Web Mobile、启动场景、非 debug、无 Source Map 等。导出脚本额外设置 `skipCompressTexture=true`、`packAutoAtlas=false`，让已优化图片和原 UV 按预期进入构建。CLI 调用形式为 `Creator --project <隔离工程> --build configPath=<导出配置>`；本项目当前按 Creator 成功退出码 **36** 检查构建，不能简单把非零都解释为失败。

### 8.3 插件是哪一份，负责什么

插件来自 `PaTemplate_3.8.7` 的 `extensions/playable-ads-adapter/`。当前使用的是工程内的副本，不直接运行 Downloads 中的模板工程，也不导入模板示例游戏。

worker 校验版本 **1.3.10**，以及 `playable-adapter-core-a6b0687e.js` 的固定 SHA-256：

```text
0f4559105c28c278f3f993f209d7bca024fa33722aeb1de241ef6d3ebf0be14a
```

它调用 `exec3xAdapter()`，设置 `isZip:true`、`tinify:false`、`enableSplash:false`，生成通用单文件包。资源整理为字典，经 **Deflate → Base64 → HTML 内嵌**；启动时加载器解压，按 Data URL / Blob 等方式供应 Cocos 资源。

Base64 会增加编码长度，减少体积依靠前面的图片优化与 Deflate。`isZip:true` 的最终交付仍是 `.html`，不是让投放人员额外上传 ZIP。

项目对插件外围做过生命周期、参数、加载修复和许可等适配；固定的是核心文件，不能把整个目录都描述为未经修改的模板原件。升级插件要重新核对加载协议、校验器和测试，不能只替换核心并跳过哈希检查。

### 8.4 为什么 Creator 直接构建的包不同

Creator 的 Web Mobile 构建通常生成目录资源；插件再将它们封装为单文件。`Build.command` 比这两步多了隔离复制、项目图片优化、资源校验、浏览器验证和版本归档。

因此，体积变化不等于选择了某个更激进的 Cocos 引擎压缩选项。编辑器构建面板和 `npm run build` 不会自动完整执行 `export-playable.cjs` 的优化与归档。正式交付使用 `export:playable`，避免误拿旧 `build/playable/playable_sort_fish.html`。

## 9. 包体优化策略

优化器只允许修改路径形如 `temp/playable-export/<时间>/project/` 的目录。工程源图、Unity 源图和历史包不覆盖。

| 资源 | compact 当前处理 |
| --- | --- |
| 海底背景、左右 `left_edge/right_edge` | 质量 90 的 WebP；尺寸保留 |
| `unity/motion/` 动画图集 | 质量 90 的 WebP；保留分辨率、UV 和动画数据 |
| 其他普通 UI PNG | 无损 WebP，逐像素验证 RGBA，变小才替换 |
| `unity/particles/` | 保留原 PNG 及 `.meta` 字节；其他格式也不参与 PNG 编码循环 |
| 动画 JSON、曲线、帧率、粒子参数、运行时数据纹理 | 不做图片有损处理 |
| 历史静态鱼目录（若存在） | 仍保留“最长边缩至 435 + q90”的兼容分支，但当前运行资源已无这套静态鱼图 |

`lossless` 对参与编码的图片做 RGBA 完整比对，包含全透明像素下的 RGB；粒子仍跳过。`none` 跳过整个优化器。

替换图片时保留主 UUID 与子资源 UUID，写入 WebP 对应的 `.meta`；动画图集不缩小，不重排 UV。脚本验证尺寸、Alpha、无损像素；有损图额外记录颜色误差。当前只在编码后比原文件更小时采用结果。

鱼种检查扫描所有保存的关卡并使用游戏同一份解析器。静态鱼裁减还检查场景/Prefab/材质引用；**它不是一个会自动删除所有未用动态图集的通用资源清理器**。若资源长期迭代，仍需核对遗留文件。

后续宿主注入新关卡时，使用的鱼必须有对应图集和动画。可参考 `optimization.json` 的 `fish.levelSpecies` 与最终资源 manifest；该列表反映已保存关卡使用鱼种，不代表自动支持任意外部 JSON。

### 9.1 历史大小怎么理解

| 历史版本 | HTML 字节数 | 含义 |
| --- | ---: | --- |
| `20261207-225123` | 4,373,604 | 早期演示与较少鱼种的 compact 包 |
| `20261208-143206` | 25,306,268 | 当时 34 鱼种、静态图与动画共存、lossless |
| `20261208-154311` | 4,767,228 | 当时加强图片压缩后的版本，后续资源策略又有调整 |
| `20261208-192247` | 4,739,300 | 本机截至本文核对的最近归档包，compact，记录为验证通过 |

这些包的资源、关卡、UI 和策略不同，不构成同一输入的严格压缩对比，也不能把某次 4 MB 当作以后所有版本的保证。当前源工程的场景值已不同于最近包的冻结快照。

5 MB 指完整 HTML 严格小于 **5,000,000 字节**，不是 ZIP 下载大小或运行内存。解压后 JSON、图片解码与 GPU 纹理会占用额外内存。历史“约 4.74 MB”的试算应和实际归档包的 `bytes` 区分。

## 10. 验证、日志与交付

### 10.1 日常针对性验证

先让 Creator 完成导入并开启预览，再按变更范围选择检查；无需每次把所有浏览器脚本全部跑一遍。

| 命令 | 用途与条件 |
| --- | --- |
| `npm test` | 规则、队列、预约、时间、膜、引导、下载门控与多语言；不构建游戏 |
| `npm run typecheck` | Creator 自带 TS 检查；初次需 Creator 生成 `temp/tsconfig.cocos.json` |
| `npm run test:preview` | 注入固定 21 鱼回归夹具，验证真实输入、换层、通关与结算 |
| `node tools/test-level-preview.cjs` | 两个内置关卡的真实预览加载、三消、选择与重置 |
| `node tools/test-guide-preview.cjs` | 10 秒闲置、固定泡一步三消与提示生命周期 |
| `node tools/test-ad-preview.cjs` | 多语言、失败时序、结束贴图、CTA 可信点击与暂停关闭 |
| `node tools/test-viewport-preview.cjs` | 五种比例、贴顶、背景、边框和飞鱼终点 |
| `npm run test:burst` | 破泡一次性发射、时序、尺寸和鱼后层级 |
| `node tools/test-particle-position-preview.cjs` | 粒子首次定位与移动泡表现 |
| `node tools/test-fish-preview.cjs` | 鱼种动画与原图集核对，需要 Unity 来源可读 |
| `npm run test:current` | 与源洋流参数核对，需要 Unity 来源可读 |
| `npm run test:plugin` / `npm run test:export` | 注入器与优化逻辑的针对性测试，不等于执行完整打包 |

`test:film`、`test:hud` 等更早的辅助脚本还含个人机器路径；HUD 也经历过精简。换机或 UI 大改后应先检查其当前断言和依赖，不要为了让历史断言通过而恢复已删除功能。

常用路径配置：

| 环境变量 | 作用 |
| --- | --- |
| `COCOS_CREATOR` | Creator 可执行文件，不是 `.app` 文件夹 |
| `COCOS_TSC` | Creator 内 TypeScript 的 `bin/tsc` 路径 |
| `UNITY_SORT_FISH_ASSETS` | 只读 Unity `Assets/SortFish` 来源 |
| `PYTHON` | 带 Pillow/WebP 的 Python 解释器 |
| `CHROME_PATH` | Chrome 可执行文件 |
| `PLAYWRIGHT_MODULE` | 部分测试入口支持的 Playwright 模块路径 |
| `CREATOR_PREVIEW_URL` | 实时预览 URL，默认 `http://localhost:7456/` |
| `PLAYABLE_HTML` | 要单独验证的已导出 HTML，需绝对路径 |
| `PLAYABLE_REPORT_DIR` | 本次独立浏览器验证报告目录 |
| `EXPORT_OPTIMIZATION` / `ENFORCE_SIZE` | 导出图片策略 / 5 MB 硬门槛 |

不是所有旧测试都读取 `PLAYWRIGHT_MODULE` 或 `COCOS_TSC`，有些只尝试本地 `require('playwright')` 再回退个人目录。换机优先在项目本地提供 Playwright，并逐项核对脚本。导出脚本有 Windows 路径分支，但 `Build.command` 是 Mac 入口，当前不代表 Windows 已实测。

### 10.2 最终 HTML 自动验证了什么

`playable-integrity.cjs` 解压最终 HTML 的资源字典，对照此次 Web Mobile 构建目录，校验路径集合与逐项字节。对于插件明确执行的 JS 加载器替换和 settings 处理，按相同规范化规则核对，同时拒绝外链 script、样式或图标。

`test-browser.cjs` 把**准确候选文件**复制到独立临时目录，在 Chrome 验证鼠标/触摸、固定夹具 21 鱼通关、后层/双轨、破泡、下载按钮、结算、多语言、iframe、短时限、暂停恢复和加载前关闭；拦截额外网络资源请求。报告 SHA-256 必须与候选 manifest 一致。

这些检查覆盖通用加载与交互，部分完整通关由 Board 正常动作接口推进，不能描述成全部鱼都人工触摸通关。固定夹具和启动参数覆盖也不能替代已保存关卡自身的验收。

### 10.3 去哪里拿包和证据

```text
output/<YYYYMMDD-HHmmss>/playable_sort_fish.html
records/<同版本>/
  export-record.json        输入哈希、状态、版本、产物与设备边界
  manifest.json             HTML 字节数、SHA-256、内嵌资源清单
  optimization.json         优化策略、鱼种、逐图编码与校验（优化包有）
  source-snapshot/           优化前冻结输入
  creator-build.log
  adapter.log
  browser.log
  verification/             报告与截图
```

版本时间采用 `Asia/Shanghai`。正式版本拒绝覆盖；验证失败只留在 `temp/playable-export/<版本>/`。不要将失败候选直接当正式包交付。

单独复验某个旧包可以指定路径，并把新证据放到新的临时目录，保留历史 records：

```sh
PLAYABLE_HTML="/Users/liuwankun/playable_sort_fish/output/20261208-192247/playable_sort_fish.html" \
PLAYABLE_REPORT_DIR="/Users/liuwankun/playable_sort_fish/temp/manual-html-verification" \
npm run test:browser
```

此命令只读取已存在的 HTML 并运行浏览器，不构建新 HTML。不要省略 `PLAYABLE_HTML` 后误测默认的历史 `build/playable/` 文件。

### 10.4 交付前的实际检查

1. 确认冻结输入中选定的关卡、时间、资源与本次需求一致，核对当前倒计时注入问题是否已解决。
2. 检查 `manifest.bytes`、`under5MB`、SHA-256 与浏览器报告；需要硬门槛时实际启用 `ENFORCE_SIZE=1`。
3. 直接打开准确 HTML，不注入测试关卡/时限，检查初始关卡、显示时间和真实操作后的扣时。
4. 将 HTML 与同版本 records 一起交接，并明确还没有完成的设备或渠道测试。
5. 需要 AppLovin 验收时，上传到 [AppLovin 试玩预览](https://p.applov.in/playablePreview?create=1)，按页面当前流程在设备上检查加载、触摸、暂停/恢复、结束页和商店跳转。预览通过不等于正式广告发布或审核通过。

## 11. 常见问题和排查顺序

| 现象 | 先检查什么 |
| --- | --- |
| 修改没生效 | 是否保存；当前 Creator 是否为 Fish Sort；资源是否重新导入；是否打开了旧 HTML；测试配置是否覆盖了 Inspector |
| 有的鱼不动或资源错误 | 是否有对应 `fish-N.json/png`；是否重跑导入；当前策略无静态鱼兜底 |
| 气泡补层后变小 | Sprite 隐藏会销毁材质实例，重启用后需重新获取实例并恢复 uniform/纹理；仓库已有针对性修复 |
| 鱼重新出现被拉成大三角 | 隐藏/重显后网格缓冲尺寸与索引是否重新配置；这是曾修复的渲染问题 |
| 破泡后又冒一个小泡 | 非循环粒子跨 duration 是否又发射了下一周期；不要删粒子来掩盖重复发射 |
| 破泡位置偏移 | 首次世界位置是否初始化，是否把原点当作上一帧位置；再核对单位与移动泡锚点 |
| 白光盖住鱼 | `Unity.BurstEffects` 是否仍在鱼层之前；Prefab 内部顺序和根层级都要检查 |
| 轨道两端跳现 | 完整泡膜和鱼是否先离开视口，再发生循环；不能只看圆心 |
| 洋流太宽或太慢 | 源宽度曲线、10/1080 单位换算、两种参考长度、纹理速度补偿、暂停及长帧推进 |
| 开局不扣时 | 正常，首次有效选鱼才开始；闲置手指不触发倒计时 |
| 开局没有手指 | 正常，连续 10 秒未操作且固定泡有一步三消才显示；传送带不参与 |
| 按钮不跳商店 | 是否先有效玩过，再单独真实点击；宿主是否提供 `supermagic()`；是否处于暂停/失败过渡 |
| 场景设 60 秒，HTML 是 180 秒 | 保存状态 + 冻结快照 + HTML 参数注入，见 6.3；不要先改 Session 来绕过 |
| 双击提示找不到 Node | 终端运行 `node -v`；检查 Finder PATH 与实际安装路径；旧版检测曾有错误，当前以脚本逻辑为准 |
| 找不到 Creator / TS | `COCOS_CREATOR`、`COCOS_TSC` 是否指向可执行文件；初次 Creator 是否生成 TS 配置 |
| WebP 优化失败 | `PYTHON` 是否含 Pillow，`features.check('webp')` 是否为 True |
| Cannot find Playwright | 项目本地测试模块或当前脚本实际支持的模块路径，不能依赖原作者私有缓存 |
| `Browser verification failed` | 看本次 `browser.log` 和 verification 报告，区分产品错误、资源错误与旧断言，不要直接跳过验证 |
| `spine loader patch skipped` | 仅表示目标片段未匹配；继续看构建/浏览器错误。项目曾出现真正失败在旧验证断言的情况，不能只凭此警告定因 |
| 超过 5 MB | 看实际 manifest 与 optimization，先统计动态图集、边框、背景、动画 JSON 和遗留资源，不应默认继续压粒子 |

失败时从终端给出的版本目录开始：`export-record.json` 看状态与失败原因，`creator-build.log` 看引擎导入/构建，`adapter.log` 看封装与后处理，`browser.log` 看实际运行断言。保留失败现场，修好后生成新版本。

## 12. 当前边界与后续维护

目前仍有视觉近似：源洋流主贴图缺失、Unity 屏幕抓取折射用静态背景采样替代，部分粒子 Noise、3D 发射/投影与 Add 材质分支未完全等同。没有完成 Unity 与 Cocos 同轨迹逐帧像素差分，不能称为逐像素还原。

截至核对的导出记录，Android/iOS 真机和实际广告平台状态仍为 `NOT_TESTED`。桌面 Chrome 的移动触摸模拟不能替代 WebView 的 GPU 能力、内存、性能、安全区域、手感及商店跳转验收。

接手时优先完成两项：修复并验证已保存倒计时传到最终 HTML 的路径；在不注入测试配置的情况下核验最终关卡、时限和平台生命周期。换机还需清理或配置辅助工具中的个人绝对路径。

后续维护建议在每次资源/行为改变后同步说明与验证脚本；历史记录保留其日期和候选哈希，新增结果不覆盖旧证据。若修改已经归档的 HTML，它就变成另一份候选，原 SHA-256 和验证结论不再适用。

## 13. 回看依据和继续阅读

本手册回看了以下三个对话的全部可读取分页：

| 对话原名 | 主要内容 | 对话 ID |
| --- | --- | --- |
| 移植气泡固定玩法到 Cocos | 范围收敛、规则/动画/泡膜迁移、画面修正、导出架构 | `01a24f02-bcbf-75f0-afd3-2113f491997f` |
| 怎么打开运行这个文件 | Bus 参考、CTA/多语言、关卡资源、一键打包、压缩与时间问题 | `01a25385-bb64-7501-9f3a-a5fd27115a20` |
| 查看屏幕适配与遮挡迁移 | 屏幕适配、board_edge、UI/计分精简、失败提示、引导和导出验证修正 | `01a254d6-52a4-7d52-8709-60eeb90b4067` |

仓库中的进一步依据：`README.md`、`docs/specs/001-unity-v2-core/{sources,spec,verification}.md`、`docs/specs/002-playable-ad-ui.md`、`docs/specs/003-fish-guide.md`、`docs/art/`，以及本文对应的实际源码与导出脚本。

这些早期文档包含 21 鱼演示、完整顶部 UI、计分、无结算界面、1–7/1–34 鱼种和旧压缩策略等阶段性描述。阅读时按日期、用户后续调整、当前代码和对应版本 records 交叉确认；本手册的“当前”指 2026-12-09 核对时的状态。
