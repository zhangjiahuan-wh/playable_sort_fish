# 工程协作约定

- 用户明确要求：只有在用户提出“打包”或“导出 HTML”时才运行构建及 HTML 打包命令。普通代码、资源、UI 修改使用 Creator 实时预览及针对性测试验证，不自动生成 HTML，不覆盖历史 output/records。

## Fish Sort 接管约定

- 每次开工先读 `AiHelper/AI_START.md`，再按需读规则、模块和关卡信息。用户只问方案时不改工程；大改先确认，小修直接做。
- 不把 BusLoop 的关卡、需求号、商店地址或渲染规范当作本项目配置。指明单关、批次还是全局；不清楚且会影响其他关卡时先问。
- 先确认 Creator 项目身份。网页自动化一律使用配置的 chrome-devtools MCP（Chrome for Testing + --isolated）。必须独立启动 Playwright/Puppeteer 时只允许 `/Users/lowe/.codex/cft/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing` 和独立临时用户目录，结束关闭。不可用就报告，不回退日常 Chrome，不使用其用户数据。
- 影响游戏或预览时，用实时预览验证受影响的真实关卡，查控制台与网络；视觉改动给截图。未运行、仅静态检查和实测要区分。
- 修改场景结构、重建场景、重新导入源资产、修改公共接口前先说清影响并取得确认。未经明确指令不发布、不更新网站、不提交或推送 Git。保留用户改动、ArtSource 源文件、有效验证记录。
