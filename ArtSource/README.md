# 美术源资产交接

这里保存后续可编辑源文件，不是运行目录或缓存。按需在 Fish、Bubble、Background、UI、Effects 子目录存放原件与关联依赖；不要把运行贴图冒充源工程。

接管时未配置外部 Unity 目录，旧机器的默认路径在本机不存在。仓库的 `assets/resources/unity/` 是运行资产，包含鱼 1–20 的 PNG 与采样动画 JSON、气泡及洋流效果、粒子和 UI、7 个音频文件。`docs/art/unity-import.json`、`presentation-import.json` 保留原导入记录；`npm run doctor` 检查记录中的目标文件可读性，不保证源工程完整或画面等价。

如需新增鱼、重采样 Spine 或追溯材质，请向原开发者取得有权使用的 Unity 源工程（保留 Assets 下的依赖和 .meta）、可编辑美术源文件及版本说明。设置 `UNITY_SORT_FISH_ASSETS` 为其中的 Assets/SortFish，先只读核对 Bundles、Vfx、Scripts 和外部引用。不要把整套工程复制进 Cocos assets。只有明确要求重新导入时，才在隔离副本上运行对应工具并检查资源差异。现有预览不需要这一步。
