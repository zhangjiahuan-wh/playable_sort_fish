# 迁移依据与证据边界

2026-12-07；对应规格修订 6。用户最后明确只实现第二玩法，暂不绑定关卡编号。下载模板中的示例游戏、营销文字和工作流不构成产品需求。

## 只读参考

Unity：`/Users/liuwankun/unity-sort-fish/SortFish`。

第二玩法源码位于 `Assets/SortFish/Scripts/Runtime/GamePlay/BubbleFishV2/`：

- `Data/GamePlayLevelConfig.cs`、`Runtime/GamePlayLevelParser.cs`：两版格式、容量、共享和独立队列、位置/轨道约束。
- `Runtime/BubbleFishBoard.cs`、`GamePlayPointerGesture.cs`：槽位预约、搬运/重抓/取消、并发三消、补前后层。
- `Runtime/BubbleFishConveyorPath.cs`、`BubbleFishBoard.Conveyors.cs`：弧长、间距、循环隐藏、单调空泡加速、目标追踪和末端汇聚。
- `Runtime/BubbleFishBoard.Deadlock.cs`、`BubbleFishGamePlay.cs`：隐藏泡参与判定、失败展示资格、首次选择计时和最终提交停表。
- `Assets/SortFish/Bundles/UI/GamePlay/fish/Role_Fish_001.png` 至 `064.png`：鱼种静态图。当前副本已恢复为未缩小的原始 PNG；不修改原资源。

新增画面依据：

- `Bundles/Textures/GamePlayBg.png`：原海底背景，按源 prefab 的 207/255 灰度 tint。
- `Bundles/UI/Common/`、`Bundles/UI/Setting/ic_repeat_common.png`、`Bundles/Fonts/LibreFranklin-Bold.ttf`：原信息框、鱼图标、绿色按钮、重开图标和英数字体。
- `Bundles/GamePlay/Configs/BubbleFishV2Settings.asset`：大小泡半径154/68设计像素、FishScale=1.229412、后层缩放0.9与原 tint/alpha。
- `Bundles/Shader/GamePlayBubbleFilmV2.shader`：源薄膜光照方程，已迁移到 `assets/resources/unity/effects/bubble-film.effect`。接触/几何公式与运算顺序完整迁移，动态RGBA32F保留全部actor/neighbour。
- `Bundles/UI/Spine/Fish/`：1–7 演示鱼的原 Spine4.1 atlas 与网格形变，使用官方4.1 runtime离线24Hz采样；见 `tools/import-unity-art.mjs`、`assets/scripts/UnityMesh.ts`。
- `Bundles/UI/Spine/Bubble/`：原出现/合成骨骼曲线、merge-boom与bubble-break特效网格。本轮恢复 .866666734/.5 秒和源二阶贝塞尔飞鱼路线；Spine slot按normal/additive顺序分别绘制。
- `Vfx/Prefab/Vfx_FlowPath.prefab`、`Vfx/shader/WaterCurrentStreaks.shader`：原水纹/小鱼/星点与路径mesh、材质方程；缺失的主纹理与静态背景折射适配见verification。
- `Bundles/Prefab/UI/GameView/UIGameLevelView.prefab`、`UI/Common/UICountDown.prefab`：核心HUD、计时器nested overrides几何与原图片/字体。没有迁移设置/道具/广告复活入口。
- `Bundles/UI/Spine/Clock`：钟表 normal/警示。按最新要求删除 LevelTip lose、Settle Win 及失败面板专用副本。
- `Vfx/Prefab/{Fx_BubbleBoom,Fx_FishTrail01,Fx_FishTrail,Fx_Fisharrive,Fx_Water,Fx_RewardTrail,Ui_Fx_GetReward}.prefab`：21系统原参数与2条trail。
- `UI/UIExtend/{UIScoreFeedback,UIArrivalEffects,UICountDown}.cs`、`BubbleFishCommon/BubbleFishMergePath.cs`：分数popup/飞星、原制作单位、HUD落点/脉冲、时序与飞鱼路径。

原始资源复制与动画采样清单见 `docs/art/unity-import.json`，Spine许可保留在 `docs/art/SPINE-RUNTIMES-LICENSE.txt` 并内嵌最终 HTML。源工程与下载模板全程只读。

读取源代码作为迁移依据，没有运行或修改 Unity 工程。原关卡清单只用于理解格式；本次交付不宣称对应任意具体源关卡。

模板：`/Users/liuwankun/Downloads/PaTemplate_3.8.7/`。仅复制其 `extensions/playable-ads-adapter/` 到本工程，并用标准 Scene/Canvas/Camera 数据建立场景。

## 插件项目内改动

插件版本 1.3.10，保留 Creator 的 before/after build、单文件压缩、资源内嵌和 `build/playable/` 整理流程。

- 删除模板无关水印/宣传文字，不导入示例玩法、视频或点击次数转化逻辑。
- `CustomGameData.maxClickCount=0`，普通点击不跳转；允许启动前传入关卡和较短时限。
- ready 改由 `bubble-sort:ready` 驱动并去重，在棋盘和所需鱼图加载后发送 `playable:ready`，不在 window.load 就误报。
- `pauseGame`/`resumeGame`、`playable:pause/resume/start/close` 和 `gameClose` 对接实际 Session；头部保存早于引擎启动的宿主状态。
- 可选复用模板已有 ALPlayableAnalytics，未引入独立 SDK。未配置具体渠道或落地页；后续按 [广告 UI](../002-playable-ad-ui.md) 新增下载入口并调用宿主 supermagic。

这些改动只发生在当前工程副本。Creator 的 web-mobile 通用构建与浏览器替身测试能证明本包可独立运行，不能证明未知广告渠道已审核通过。

当前Creator工程与历史构建、大小、哈希及运行证据见 [verification.md](verification.md)。

气泡源代码：`Runtime/BubbleDistanceField.cs`、`BubbleFilm.cs`、`BubbleFilmGeometry.cs`、`BubbleGeometry.cs`、`GamePlayView.Films.cs`、`Entity/BubbleEntity.cs`、`BubbleFilmShaderData.cs`。Cocos 对应 `core/BubbleFilm.ts`、`core/BubbleSliding.ts`、`UnityFilm.ts` 与原effect；鱼避让及跟随来自 `BubbleFishBoard.Avoid`、`GamePlayView.FollowFishPosition`。取值采用原 `BubbleFishV2Settings.asset`（含AutomaticMoveSpeed=4）。源容量测试的127邻居、129接触、跨行纹理样例已纳入回归。
