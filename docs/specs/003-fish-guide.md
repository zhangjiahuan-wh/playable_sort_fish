# 手指三消引导

2026-12-08。复用 Unity `GameGuideView.ShowDrag` 与 `Ui_Guide_Finger` 原始资源，在当前试玩中提供非强制引导。

- 开局及重开时，棋盘准备好且有符合条件的组合即显示引导；鼠标/触摸按下、拖动及释放立即清除手指，从最后一次操作重新等待 10 秒。持续按住期间不提示。
- 仅检查固定气泡之间的“两条相同前层鱼＋另一固定泡的第三条鱼”，手指从第三条鱼拖到目标空槽，必须移动一次即可三消。来源和目标均排除传送带气泡，即使传送带暂时停住也不参与。
- 固定气泡中没有一步三消组合时不显示引导。三条分散鱼、空目标、混杂鱼种的目标、小泡目标、后层鱼、隐藏泡、屏幕可操作区外的起终点、正在移动/翻层/消除的棋盘不生成引导。
- 播放原 `ready` 动画约 0.633 秒，然后用 InOutSine 缓动拖动 1 秒，终点停留 0.5 秒并循环。起点对齐鱼的实际渲染位置，鱼列表或目标状态改变时重新选择。
- 手指只显示，不遮挡输入、不限制玩家选鱼、不自动移动鱼、不触发倒计时或解锁下载。
- 暂停、切后台时隐藏并冻结闲置时间；恢复后继续等待。胜利、超时、死局、关闭、销毁均隐藏；内部重置后棋盘准备好即提示。

实现：`assets/scripts/core/Guide.ts` 负责选择及闲置状态；`Playable.ts` 负责输入、生命周期与手指位置；沿用 `UnityMotion`/`UnityMesh` 渲染。

来源（Unity 只读）：

- `Assets/SortFish/Scripts/Runtime/UI/GameGuideView/GameGuideView.cs`
- `Assets/SortFish/Scripts/Runtime/GamePlay/BubbleFishV2/Runtime/BubbleFishBoard.Guide.cs`
- `Assets/SortFish/Scripts/Runtime/GamePlay/BubbleFishV2/UI/BeginnerGuideManager.cs`
- `Assets/SortFish/Scripts/Runtime/GamePlay/BubbleFishCommon/BubbleFishIdleHint.cs`（10 秒间隔）
- `Assets/SortFish/Bundles/UI/Spine/finger/Ui_Guide_Finger.*`

`node tools/import-unity-guide.mjs` 只导入手指动画与图集，不覆盖背景或其他美术。图集保持原始像素和 UV，原 Spine 网格采样为 60fps 的 `guide-finger.json`，运行时无需访问 Unity 工程。不同于 Unity 仅对第 1 关启用的存档教程，本试玩各关有符合条件的组合即可在开局显示，操作后闲置 10 秒再提示；闲置提示使用同一手指，允许自由操作，不迁移存档/遮罩/强制步骤。

验证：`npm test` 包含选鱼后真实三消、分散鱼不提示、传送带来源/目标排除、后层/隐藏/忙碌排除、闲置/按住/暂停/重置和目标失效；`node tools/test-guide-preview.cjs` 针对 Creator 实时预览验证原手指、10 秒真实等待、真实拖动、两关重置、暂停/结束隐藏、横屏与传送带/无一步三消时不提示。只运行预览，不打包或导出 HTML。

早期验证记录（传送带跟随已由后续固定气泡限制取代）：35 项规则/门控/语言测试、Creator 类型检查、两关手指实时预览与 21 鱼完整通关回归均通过。实际等待 10 秒后重新提示，按提示拖动可三消，传送带手指位置随鱼更新，屏外候选不提示；浏览器错误为 0。图集 SHA256 与 Unity 原图完全一致。预览证据在 `temp/preview/guide-*.png` 与 `temp/preview/guide-report.json`；未构建或导出 HTML。

后续调整：取消开局 1 秒提示，开局和内部重置均统一等待连续 10 秒未操作。36 项测试、类型检查及两关 Creator 实时预览通过，覆盖开局不显示、闲置后显示、操作重新计时和重开等待；未打包 HTML。

最新调整：只允许固定气泡之间一步即可三消的提示，移除分散鱼多步组合的回退逻辑；传送带来源和目标一律排除。37 项测试、类型检查及 Creator 两关实时预览通过，实际验证固定鱼拖动可三消、传送带来源/目标及固定鱼需多步组合均不显示引导；浏览器错误为 0，未打包 HTML。

2026-12-09 调整：恢复开局及重开后棋盘准备好即提示，操作后仍需连续闲置 10 秒。55 项核心测试、类型检查及 Creator 两关实时预览通过，覆盖立即提示、真实 10 秒闲置、拖动三消、暂停、重开、横屏和结束隐藏；浏览器错误为 0，未打包 HTML。
