# Bus 广告界面与多语言迁入

2026-12-08。常驻按钮和多语言 JSON 来自 Bus；结算背景与按钮按用户最新提供的两张图片替换。本工程日常改动只验证 Creator 预览；用户明确要求打包时才生成 HTML。历史 output/records 保留原样，不能代表当前代码。

## 文案与资源

- `assets/resources/bus-ui/texts.json`：从 Bus 原文件逐字节复制，11 个键、33 种语言，不删减译文。
- `assets/scripts/bus/HostMarkup.ts`：原样复制。使用其中 footer markup 及按钮 CSS；不应用 Bus 的 body/canvas 全局布局，以保留 Creator 自身适配。
- `assets/resources/bus-ui/end-card-panel.png` 和 `end-card-button.png`：用户提供的蓝边浅色方形背景和黄色长按钮，去除外侧白底，保留内部颜色及原始比例；替代旧 Graphics 绘制组件。
- `assets/resources/bus-ui/BusEndCard.prefab`：由 Bus `EndCard.prefab` 和嵌套 `PlayButton.prefab` 展开，使用 Sprite 展示新贴图，调整为方形面板与内部下方长按钮，保留多语言 Label。去除 Bus 恢复代码的 RxButton/VM/SimpleSwing/LanguageText 依赖，交由本工程控制器执行相同显示与下载行为。

常驻按钮 `play_more`（体验更多）；结算标题 `end_card_title`（只有 1% 的人能一次过关！）；独立按钮 `download_now`（立即下载）。三个位置直接读取原 JSON，不使用“恭喜通关”或失败原因替代标题。底部常驻按钮在失败流程开始时即隐藏，失败提示、过渡等待及结算期间均不显示，内部重置后恢复。

## 行为

`PlayableAdUI` 同时管理原 HTML footer 和 Cocos 结算节点。透明浏览器按钮贴合 Cocos 下载按钮实际缩放边界，提供可信手势和键盘入口；视觉由 Cocos Sprite 和 Label 提供。背景遮罩覆盖整个视口。

胜利采用 Bus 默认 MoveCount 模式的成功分支，直接显示结算，不额外弹通关提示；标题延迟 .367 秒、按钮延迟 .5 秒，按 .133/.067/.05 秒依次缩放到 1.1/.95/1；按钮随后用 1 秒去程与 1 秒回程在 1..1.1 缩放。遮罩 .25 秒淡入到黑色 alpha128。超时/死局采用 Bus 的 LevelFail 流程：遮罩立即淡入；失败 Label 延迟 .3 秒弹入，满 1 秒后用 .05 秒放大至 1.1、.133 秒缩小至 0，再等待 .5 秒后展示同一卡片。未引入 Bus 车辆点击次数/重试/车辆特效等玩法条件。

游戏暂停、后台和关闭隐藏两种 UI，暂停冻结显示等待和缩放动画；内部重置清除结算，销毁清理 DOM/节点/监听。

`DownloadController.ts` 原样复用 Bus：首次确认玩法后，需要另一次可信手势才允许 CTA 请求；手势窗口 1200ms，调用节流 700ms，防止重入。仅调用宿主 `window.supermagic()`；结束不自动跳转，缺少接口或调用异常时不猜测落地页。`CTA_CLICKED` 记录可信点击意图，`END_CARD_SHOWN` 每次实际展示只记录一次。

语言归一化与 Bus 一致，支持简繁脚本/地区、系统语言别名及英文回退。与 Bus 一样在启动时读取一次 Cocos `sys.languageCode`（浏览器语言），不接受 URL `lang` 或 `CustomGameData.language` 选择语言；修改浏览器语言后需重新加载。`CustomGameData.ctaText` 覆盖默认英文 footer；`__I18N_OVERRIDES__` 支持 ISO 代码或 Bus 枚举字段名（English/Japanese 等）。译文用 Label.string/textContent，不作为 HTML 执行。左上角关卡名按用户要求固定使用 `Level <关卡号>` 和原字体，不参与多语言；Fish 难度译文与原 Bus JSON 分开保存。

## 来源与验证

只读来源：`rufeixiao/loop-bus-playable-cocos`，参考 HEAD `0768beda1726c96e64966ff31bd43861f658357c`。未修改 Bus 工作区。

- `npm test`：下载门控、节流、重入、缺失接口、33 语言完整性、原 JSON 三处文案、枚举覆盖与回退。
- `npm run typecheck`：Creator TypeScript 检查。
- `npm run test:preview`：Creator 完整 21 鱼通关、鼠标/触摸、计分/粒子/膜、结算、超时、重置。
- `node tools/test-ad-preview.cjs`：Creator 简中、繁中、日语、阿拉伯语、未知语言回退；新 Sprite/Label、三种结局和重置时的底部按钮显隐、常驻/结算真实手势跳转、合成点击拒绝、暂停/关闭和横屏。截图及报告在 `temp/preview/`。

本次不构建、不导出 HTML。以上预览不代表真机或广告容器商店跳转验收。

本次验证结果：26 项核心/门控/语言测试通过，Creator 类型检查及插件测试通过；完整 21 鱼通关与超时预览通过；最终五种语言场景、原系统字体、真实手势下载、横屏、暂停和关闭通过，浏览器错误为 0。该轮验证时 Bus texts/EndCardPanel/HostMarkup/DownloadController 与来源逐字节一致；当前结算贴图替换已移除 EndCardPanel，以下历史验证不代表新贴图验收。最新 HTML 仍为历史 `output/20261208-111840/playable_sort_fish.html`，本次未生成或修改。

## 新结算贴图验证（2026-12-08）

类型检查与 29 项核心测试通过。Creator 实时预览验证五种语言使用新 Sprite 资源；胜利、超时、死局显示结算时隐藏底部按钮，重置恢复，暂停/恢复和关闭行为正常；真实手势下载通过。横屏点击边界位于视口内，按钮宽高比与原图一致。截图与报告在 `temp/preview/bus-*.png`、`temp/preview/bus-ui-report.json`。本次未构建或导出 HTML。

底部“体验更多”按钮也共用黄色贴图，移除旧绿底与白边；Creator 预览确认贴图、五种语言和真实点击正常。新增 Canvas → Playable 的“关卡倒计时（秒）”与导出参数区 `CustomGameData.timeLimit`，默认 180 秒，宿主覆盖 Creator；延续关卡 JSON 与 180 秒上限。60 秒实时预览显示 `01:00`，超时正常结算；参数注入测试验证保留宿主值及导出采用已保存值。未构建或导出项目 HTML。

## Bus 失败提示移植

从用户指定的 LoopBus 工程移植 `FailEffectView.prefab` 的原始 Label、Widget 和 UITransform，保存为 `assets/resources/bus-ui/BusLevelFail.prefab`；白字、100 号粗体、黑色 4 像素描边及阴影保持来源设置。该美术使用系统字体 Label，无贴图依赖。移除来源玩法控制器和 LanguageText 引用，交由 `PlayableAdUI` 使用既有同源 `level_failed` 全部 33 种译文及可冻结的计时驱动显示。时序与来源 `presentFailure` / `FailEffectView` 一致，总计 1.683 秒后开始显示新结算面板。胜利不显示失败提示。暂停/恢复、关闭、重置和销毁统一管理；结束面板及黄色 CTA 沿用现有资源。

验证：原 Label 全部美术字段和 33 种失败译文与来源一致；29 项核心测试、Creator 类型检查、五种语言的真实超时提示与结束面板切换通过。覆盖提示弹入、收起、间隔、超时/死局、胜利跳过、失败中途暂停/恢复、重置及关闭；完整 21 鱼通关、超时和内部重置预览通过。截图 `temp/preview/level-fail-*.png`，报告 `temp/preview/bus-ui-report.json`。本轮未构建或导出 HTML。
