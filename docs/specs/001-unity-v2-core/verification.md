# Creator 气泡表现与无结算界面验证

后续行为已更新：2026-12-08 新增常驻下载及结算界面，见 [广告 UI](../002-playable-ad-ui.md)。本文件的无结算验证保留为历史记录。

2026-12-07，规格修订6。本轮只更新 Creator 3.8.7 工程，未导出HTML。

## 当前工程与实现

- Main.scene 保留83个可编辑节点（含新增的独立破裂层），删除Result及全部子节点（53个序列化对象）；背景、HUD、洋流、三消/到达粒子及编辑态示例棋盘继续保留。场景所有资源UUID均可解析。
- 删除win/win-idle/lose的JSON、PNG及meta，失败面板专用图片/字体和闲置按钮/重开图标；导入工具不再生成它们。文件清单：[移除记录](evidence/removed-settlement.json)。
- 移除胜利/失败弹层、Spine播出、失败淡入、结算重试按钮、通关逐泡爆破/额外奖励和winning延迟。保留规则判胜/超时/死局、拒绝继续操作与宿主终态通知；结束后棋盘保留。
- `core/BubbleFilm.ts` 移植Unity逐鱼逐泡接触历史、四阶段、进入后拉颈、回推峰值阈值、换层/generation重置、局部挤压后融合、多个邻居压挤与曲面凹口、64方向面积保持和两侧面积补偿；可视膜落点逐4px验证连续性。
- `UnityFilm.ts` + effect 使用设计像素/Y向下场坐标，按源两texel/actor和后随neighbour打包RGBA32F；按设备容量扩容复用，无四actor截断。WebGL1要求常量循环上限，因此Cocos按本帧实际actor/neighbour数生成shader变体。未支持float texture时明确报错。
- 迁移原线段首次接触/圆弧归位避障、AutomaticMoveSpeed=4、泡内鱼避让与20倍指数跟随；取鱼自身的图片比例作为挤压包络；移除拖动鱼自加1.08缩放。
- 补回原泡膜Spine曲线的独立X/Y缩放及slot RGB tint；编辑态静态膜也按自身半径设置设计坐标。

### 补层后气泡持久缩小修正

- 复现：正常将第三条同类鱼搬入左上泡三消，下一层出现后等待超过2秒，几何半径仍为154、节点缩放已恢复1，但膜仍偏小、蓝鱼伸到膜外。
- 根因：Creator 3.8.7 的 Sprite.onDisable 会销毁材质实例。消除末尾隐藏气泡后，UnityFilm 缓存指向已销毁实例；补层重新启用产生新材质，仍用默认 filmCenter.w=292.6 绘制在 extent=170 的网格上，视觉半径缩小到约89.5。
- 修复：启用后重新取得 Sprite 当前实例；实例更换时恢复 actor/neighbour shader 变体和现有数据纹理，并更新本帧半径、范围、颜色等 uniform。保留 Unity 原补层出现曲线和关卡半径。
- 验证：typecheck、22/22核心测试、真实鼠标九阶段膜接触及多鱼GPU检查通过。完整 Creator 预览21鱼清空、超时及重开通过，0页面异常/console error；新增补层断言核对实际 Sprite 渲染材质身份、pass、半径154、extent170、网格宽340、缩放1及纹理恢复。
- [补层修正后画面](evidence/creator-revealed-layer.png) · [最新预览报告](evidence/creator-report.json)。本次未导出HTML。

### 用户录屏反馈后的破裂时序与重复小泡修正

- 对比用户18:02:40 Unity与18:03:30 Cocos录屏：后者破裂亮斑后约0.6秒又出现居中的淡小圆泡。隔离运行源burst预制体复现：非循环 `da` 发射器在duration=.5的最后一个步长越界后，burst集合变成[0,1000]，第二批粒子在.625秒仍存活；Unity一次性系统不进入第二周期。
- `UnityParticles.simulate` 仅对loop=true计算新cycle，非循环始终周期0。保留原burst、glow、da、pp、circle贴图及消散，未通过删特效隐藏问题。新增真实Creator测试在.1/.3/.5/.625/1.05/2.2/2.6秒检查发射次数与存活粒子。
- 原 `BubbleFishSpineMotion` 从merge骨架AttachmentTimeline取BubbleHideTime=0.40000003576278687秒。导入工具现提取同一关键帧；Cocos从此前的.5秒汇聚结束触发，改为该隐藏帧单次触发破裂。得分仍在汇聚结束触发，拆开去重；原泡膜在精确隐藏时刻关闭，避免60Hz采样推迟一帧。
- 按源单位换算恢复尺度：SkeletonData.scale=.01；MergeBoom=radius/.8*.5*.01，BubbleBreak=radius*.7*.01，粒子=radius/.8*.5。154半径对应.9625、1.078、96.25。绘制顺序按原代码为粒子→MergeBoom→BubbleBreak；移动泡锚点随group.Center直到补层冻结。
- 明确导入动画名MergeBoom/start、BubbleBreak/low，不再回退到第一个动画；两种短特效采样升至60Hz，各自在原时长完成后隐藏。UnityMesh采用Creator顶点颜色模式，防止父节点透明度更新覆盖Spine/粒子的逐顶点淡出Alpha；真实GPU缓冲断言覆盖该路径。
- 最新 typecheck、22/22规则/膜测试、完整Creator21鱼通关/超时/重开、test:film、test:hud均通过；test:burst覆盖上述一次性边界、原关键帧触发、原尺度/动画/顺序、独立完成与GPU Alpha，0页面异常/console error。仅修改Creator项目，未导出HTML。
- [逐帧破裂与补层](evidence/burst/sequence.png)（测试冻结玩法时钟逐时采样，标注相对破裂开始的时间）· [无第二个中心小泡](evidence/burst/no-second-bubble.png) · [破裂回归报告](evidence/burst/report.json)。

### 破裂特效遮挡鱼的层级修正

- 根因：破裂粒子、MergeBoom和BubbleBreak此前都挂在所有鱼层之后的Unity.MergeEffects，因此白光会盖住鱼。
- 在Main.scene中新增可编辑Unity.BurstEffects容器，顺序为洋流→破裂层→后层鱼→距离膜→前层鱼→移动/飞走鱼→计分奖励层。仅破裂粒子与两个破裂Spine使用新容器，计分及奖励仍使用原特效层；场景生成工具同步该顺序。
- TypeScript检查、真实Creator破裂逐帧回归及完整21鱼通关/超时/重开回归通过，0页面异常/console error。破裂测试检查两个特效及粒子的实际父层、全部鱼层的先后顺序，并在汇聚、飞走、补层的各时间点检查每个活跃鱼节点都绘制于破裂层之上；原一次性发射、触发时间、尺寸、淡出GPU Alpha检查继续通过。
- [同一时间点修正前后对比](evidence/burst/layer-comparison.png) · [最新逐帧画面](evidence/burst/sequence.png) · [最新报告](evidence/burst/report.json)。仅修改Creator工程，未导出HTML。

### 1080×2340 传送带端点跳现修正

- 对照用户18:31:57录屏与Unity的PositionConveyor：循环以路径起终点为界，圆心到终点后直接回起点。当前默认JSON的大泡端点x=±620，相对1080宽画面的边界±540只留80像素，低于154泡半径及膜的170可视网格范围，导致回绕时仍有画面内的泡膜突然消失/出现；这不是渲染分辨率错误。
- 在默认JSON的原曲线两端添加沿切线延伸的直线贝塞尔段：大泡端点改为±800，小泡±740，原曲线节点的屏内段不变，速度65/85、泡间距及Unity原循环/隐藏规则保留。场景中的编辑态示例棋盘同步新路径初始位置；Creator重导入关卡和场景。README补充后续JSON应为整颗泡膜和鱼预留屏外循环空间。
- 实测Creator Canvas为1080×2340，确认载入新JSON每条轨道4个节点。按60Hz推进两条轨道各两个完整周期（3016/2152帧），各6次回绕均在屏外，非回绕步长不超过原速度/60；检查实际鱼网格和膜节点在端点前后的包围范围均不与视口相交，0页面异常/console error。此检查是冻结时钟后按60Hz计算位置，另以GPU逐阶段截图核对端点与进出画面。
- 22/22核心测试及完整Creator预览通过：实际鼠标等待传送带鱼进入可操作区后搬入三消、补层、21鱼通关、重开与超时。未导出HTML。
- [大泡出入阶段](evidence/conveyor/belt-0.png) · [小泡出入阶段](evidence/conveyor/belt-1.png) · [1080×2340验证报告](evidence/conveyor/report.json)。

### 传送带水流带宽度与动效速度对齐

- 对照当前Unity的Vfx_FlowPath.prefab、WaterCurrentPath.cs、GamePlayView.Conveyors.cs及BubbleFishV2Settings.asset。源LineRenderer基础宽度为泡半径×3，再乘约0.7913–0.8354的widthCurve；此前Cocos忽略曲线，整段使用3倍半径。现恢复曲线，默认大泡带的几何宽度从固定462改为约365.59–385.87，小泡从204改为161.43–170.39（1080×2340设计像素）。
- 源流动参考长度是8，纹理小鱼密度/大小参考长度是11.3；此前Cocos误共用8，且漏了源RefreshBubbleAppearance对_BubbleSpeed的同倍率补偿。现直接导入两个参考值、segmentsPerSpan=12，以及BoardWidth/DesignScreenWidth=10/1080的世界单位比例，替代旧的/100换算；宽度曲线和材质参数仍读取源资源。
- 水流绘制路径改为原每段12次等参数Bezier采样，并用最终折线长度计算时钟与密度；实体泡移动仍使用原高精度弧长路径和关卡speed，未调整关卡难度。纹理小鱼标准行（rowSpeed=1）对应默认两带96.2743/125.8971设计像素每秒，匹配源公式flowReferenceLength/worldUnitsPerPixel×abs(authoredBubbleSpeed)/authoredGridX×speed/100；实际每行仍按源随机速度分布变化。
- 源预播放是在Fit后独立随机0–120秒，moveTime初相为playbackTime×flowLengthScale；此前Cocos让moveTime和flowTime同为30，现恢复正确初相与星星时间偏移。变速先按旧倍率结算已过时间，再对下一时段应用新倍率，避免相位跳变。水流时钟不再受其它短粒子的0.25秒步长上限影响，长帧与实体传送带保持同一经过时间。
- 新增test:current：独立读取Unity原prefab和常量，检查运行中的每个带顶点宽度、原采样位置/长度、实际材质uniform、长度补偿、随机预播放初相、倍速/停止/恢复和0.6秒长帧。typecheck、22/22核心测试、test:current、完整21鱼通关/重开/超时、test:burst均通过，预览无页面异常/console error。
- [当前宽度与动效报告](evidence/current/report.json) · [固定预播放30秒的画面](evidence/current/source-width.png) · [动效推进1秒后的画面](evidence/current/one-second-later.png)。截图为Cocos原始预览，未做Unity同步逐帧像素差分；背景折射仍用静态背景采样替代GrabPass，不能宣称整体逐像素一致。仅修改Creator项目，未导出HTML。

## 验证结果

| 检查 | 最新结果 |
|---|---|
| `npm run typecheck` | Creator TypeScript strict通过 |
| `npm test` | 22/22：原规则/动画15项，接触历史/换层失效/可视落点/127邻居/129接触/面积保持/鱼避让7项 |
| `npm run test:preview` | Creator真实预览；鼠标搬鱼三消、触摸启动、7类粒子、暂停、21鱼清空、后层和双传送带、计分、无界面的胜利/超时通过，页面异常及console error为0 |
| `npm run test:film` | 实际鼠标九阶段（进入、拉颈、变细、分离、进入前压挤、重入、再拉出、回推、邻泡接触）均匹配源状态；检查实际GPU宏数量与float纹理；6条鱼同时移动每张小膜6个接触，超出旧4actor限制；异常及console error为0 |
| `npm run test:hud` | 原Black字体、九宫格、难度色、21鱼/03:00通过 |
| `npm run test:current` | 原宽度曲线、12段采样、双参考长度、世界单位、材质速度/密度、初相、变速/暂停及长帧通过 |
| 资源与HTML | 场景无缺失UUID；旧HTML SHA256仍为a2236ec2e66d5599a2a8f231f9ee3ff93a6737a0cd950c90748f79bed7325782，未改写 |

[完整玩法报告](evidence/creator-report.json) · [通关后棋盘](evidence/creator-completed-board.png) · [超时后棋盘](evidence/creator-timeout-board.png) · [膜状态及GPU报告](evidence/film/report.json) · [六阶段截图](evidence/film/contact-sheet.png)

六阶段截图按行顺序：拉出、膜颈变细、分离、进入前挤压、回推挤压、邻泡接触。鼠标轨迹沿途跨入其它泡时按真实进入历史处理，不伪造状态。完整清空除首组三消以外使用Board正常动作接口推进；并非21条鱼全触摸操作通关。截图由真实Creator GPU预览生成；未执行Unity同关同轨迹逐帧差分或目标广告WebView验收，不宣称逐像素一致。JS移植仍使用临时对象，未复刻C#零GC缓存优化。

## 其他已有视觉边界

原洋流主贴图GUID在源工程中缺失；实时GrabPass折射仍以静态源背景采样替代；粒子Noise、部分3D发射/投影及Add.shader分支仍有近似。1–7鱼种已有Spine采样，8–64当前为原静态图，换JSON后需重跑导入。这些不属于本次气泡接触修正。

### 用户截图反馈后的 HUD 修正

- 找到此前漏选的 `UIGameLevelView/root/top_bg`：使用 Unity `CommonBg/tab.png` 和原 RectTransform，按源九宫格边距139/140/137/140拉伸，恢复蓝底及金色底线，未手绘替代。
- 移除 `Playable.applyArt()` 对已有字体的覆盖，保留原 `LibreFranklin-Black`；倒计时字体也由错误的 Bold 改为嵌套 UICountDown prefab 覆盖所指定的 Black。
- 头像底色按源 `RefreshDifficulty` 的蓝/红/紫配置，演示 `difficulty:3` 对齐用户图二紫色。等级、鱼数、计时、分数仍取实际数据，未把示例关改成60关/180鱼/10分钟。
- `npm run test:hud` 核实实际运行后的四个HUD字体、九宫格、配色及21鱼/03:00，并保存同内容视觉对比；`npm run typecheck`、`npm run test:preview` 均通过。
- 原资源拷贝累计107次，逐字节核对无差异。

[HUD对比图](evidence/hud-comparison.png) 上方为用户提供的 Unity 截图，裁掉窗口边缘；下方为实际 Cocos 预览截屏，仅在隔离的测试页临时将显示文字设成相同值并冻结后截图，不修改关卡、时间预算或发布产物。对比按有效游戏视口等宽归一，排除 SHOW_ALL 留边。仍可能有少量文字栅格和边缘像素差异，不视为逐像素一致。[实际演示 HUD](evidence/hud-current.png) · [HUD 检查报告](evidence/hud-report.json)


---

# 上一轮 HTML 构建记录（历史）

2026-12-07。对应规格修订 4。范围：第二玩法核心与21鱼演示；用户最新要求优先还原Unity画面，暂缓5MB限制。

## 当前产物

- Creator 3.8.7，web-mobile，`assets/scenes/Main.scene`。
- 实际执行项目内 playable-ads-adapter 1.3.10 的单文件内嵌与后处理。
- HTML：`build/playable/playable_sort_fish.html`。
- 文件大小：**52,867,931 字节**（52.87 MB，磁盘完整HTML；非gzip/ZIP体积）。按最新用户要求未设大小门槛。
- SHA-256：`a2236ec2e66d5599a2a8f231f9ee3ff93a6737a0cd950c90748f79bed7325782`。
- 构建日志 `temp/playable-build.log`。Creator成功退出36，工具同时检查成功日志和HTML新生成时间。

## 画面迁移

- 原海底背景、信息框、按钮、字体、鱼图标；移除上一版浅色背景、自创标题和底部说明。
- 64种原始PNG静态图；演示7种鱼使用原Spine4.1 atlas、网格、UV和24Hz形变动画。使用官方4.1 runtime在导入时离线采样，运行时由Cocos UI mesh绘制。
- 按源tuning恢复154/68气泡半径、鱼比例、三角槽位、后层缩放与颜色。
- 原DistanceFilm光照方程迁移，珠光边、薄膜彩虹、两处椭圆反射、返光和轻微流光；支持搬鱼靠近泡时的融合/压凹及手持小泡。
- 原appear/merge骨骼曲线，原merge-boom和bubble-break atlas与网格；飞鱼终点对齐顶部鱼数图标。
- 原洋流贴图沿配置贝塞尔路径滚动。
- 原资源逐文件SHA256核对：**80个文件与Unity源逐字节相同**（64静态鱼PNG、9动画atlas和7个UI/字体/洋流资源）。汇聚曲线起点为源槽位，终点为圆心。

## 已执行检查

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过，Creator自带TypeScript，strict开启 |
| `npm test` | 13/13通过；容量与鱼守恒、输入取消/预约、共享/独立队列、补层与并发三消、轨道/加速/隐藏/末端、全演示清空、累计预算与终态 |
| `npm run test:plugin` | 通过，重复后处理、启动JSON/时限、真实ready、无模板营销/商店跳转 |
| Creator真实构建 | 成功，泡膜effect导入成功，最终单HTML产生 |
| `npm run test:browser` | 当前上述SHA的最终HTML通过；见[报告](evidence/browser-report.json) |

浏览器验证使用安装的Google Chrome与Playwright，全新上下文，将HTML单独复制到空目录并阻断http/https。实际 **0外部请求、0控制台错误、0页面异常**。

- Unity原鱼网格随时间变化，加载7种鱼动画和2种特效；泡膜UV保留0..1，避免动态图集导致膜消失。宿主暂停时鱼网格、画面时间、计时和轨道冻结。
- 桌面1000×850：空白点击不启表，点击搬鱼、拖拽、重开、不补预算、暂停/恢复、关闭终态与幂等。
- 移动390×844：真实触摸拖拽清空全部21鱼，覆盖后层与大小泡双传送带，结果won、21/21、仅一次结果信号。
- 移动iframe：触摸命中、宿主1.5秒时限、超时与预算；加载前关闭不发ready，后续开始/恢复不能复活。

[移动画面](evidence/mobile.png) · [桌面画面](evidence/desktop.png) · [胜利画面](evidence/mobile-win.png)

## 当前边界

工程自动验证通过，Gameplay视觉验收待人工。上述截图证明当前画面与运行状态，不等于Unity/Cocos逐像素一致或目标设备人工验收通过。

目前仍有适配近似：泡膜最多四个actor，未完整移植源多邻居面积补偿；原FlowPath部分材质贴图GUID缺失，改用源现存洋流贴图；出现/汇聚动画适配为.3/.4秒，飞鱼路径与混合型burst的整层加法处理也并非完整源实现。当前仅1–7鱼种已采样动画，8–64为原静态图；更换JSON后可重新运行导入脚本采样新使用鱼种。

未运行Unity或修改其工程；未在真实广告中台、iOS/WebView和具体渠道审核。最终投放JSON及真实平台验收仍后续处理。此前974,537字节版本的验证已被本轮产物替代，不得沿用其体积或哈希。
