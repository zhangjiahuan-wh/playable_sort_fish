# 第二玩法交付状态

后续更新：2026-12-08 新增 Bus 风格常驻下载、结算及多语言，见 [广告 UI](../002-playable-ad-ui.md)。下述“无结算”记录属于此前版本。

行为依据：[spec.md](spec.md)，修订 6。只做第二玩法核心；最终关卡内容后配。

| 工作 | 状态 | 实现/证据 |
|---|---|---|
| type=2 JSON、共享批次和独立位置队列 | 已实现 | `assets/scripts/core/Level.ts`、`Board.ts` |
| 槽位预约、点选/拖拽/重抓/取消 | 已实现 | `Board.ts`、`assets/scripts/Playable.ts` |
| 前后层、并发三消、胜利/死局 | 已实现 | `Board.ts`、`Session.ts` |
| 大小泡、多曲线轨道、隐藏循环/加速 | 已实现 | `Conveyor.ts`、`Board.ts` |
| 180 秒总预算、可缩短、重开/暂停/终态 | 已实现 | `Session.ts`、宿主生命周期桥接 |
| 演示 JSON 和 64 种原始鱼图 | 已完成 | `assets/resources/levels/demo.json`、`assets/resources/fish/` |
| Creator 3.8.7 + 模板插件导出 | 历史已生成，本轮暂缓 | `tools/build-options.json`、`extensions/playable-ads-adapter/` |
| Unity背景、UI、原鱼网格与动画 | 已迁移 | `tools/import-unity-art.mjs`、`UnityMesh.ts`、`docs/art/unity-import.json` |
| 原泡膜接触/距离场、搬鱼小泡、合成/换层效果 | 源算法已迁移并在 Creator 预览验证 | `Playable.ts`、`unity/effects/bubble-film.effect`，边界见验证记录 |
| 核心与类型检查 | 已通过 | `npm test`（22 项）、`npm run typecheck` |
| 最终 HTML 独立运行/输入/宿主测试 | 历史证据，新工程后续重测 | `tools/test-browser.cjs`、`verification.md` |
| 最终投放关卡 JSON | 后续配置 | 用户明确本轮暂不指定关卡编号 |
| 人工视觉/手感与真实投放渠道验收 | 待人工 | 自动浏览器测试不替代目标平台验收 |

本轮已完成：移除结算树及专用资源，Main 保留82个可编辑节点；按Unity源码迁移进入前压挤、进入/拉出历史、回推断颈、多邻居与面积补偿、动态数据纹理、可视膜落点、归位避障和泡内鱼避让。`test:preview` 验证21鱼完整清空与超时均无结算面板；`test:film` 记录实际鼠标九阶段截图与GPU数量。7类核心粒子及HUD继续保留。

尚存其他视觉适配边界：实时折射、源缺失洋流贴图、部分粒子Noise/3D shape/Add shader，详见verification。

后续恢复导出时的构建命令：`npm run build`。构建输出 `build/playable/playable_sort_fish.html`；不是模板历史成品。所有包体结论以最终文件实际统计为准。
