# 模块入口

工程为 Creator 3.8.7 + TypeScript。沿用本项目实现，不依赖 BusLoop 仓库。下表相对 `assets/scripts/`。

| 修改对象 | 入口 | 边界 |
| --- | --- | --- |
| Inspector、加载和输入 | Playable.ts | 挂在 Canvas；处理视口、资源、显示、宿主生命周期 |
| 关卡 | core/LevelCatalog.ts、core/Level.ts | 选关和校验，兼容下落及两版固定底座 |
| 对局 | core/Session.ts、core/Board.ts | 倒计时、重开、三消、胜负与搬鱼 |
| 下落和传送带 | core/Falling.ts、FallingMotion.ts、Conveyor.ts | 队列入场、可操作范围、路径 |
| 表现 | UnityMesh、UnityMotion、UnityFilm、UnityParticles、UnityCurrent | 采样网格、膜、粒子及洋流，避免与物理判定混淆 |
| 提示和声音 | core/Guide.ts、UnityAudio.ts | 一步三消提示、交互及结算声音 |
| 广告和多语言 | PlayableAdUI.ts、core/DownloadController.ts、core/Localization.ts | 常驻按钮、结算与宿主通信 |

管理表在 AiHelper，不随游戏资源加载。`tools/qa/levels.cjs` 复用游戏解析器读取 JSON，`environment.cjs` 管理 Chrome for Testing、Creator 预览和只读源目录，`doctor.cjs` 做只读检查。现有导出器仍以磁盘场景为准，URL 选关不会改它。
