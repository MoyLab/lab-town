# 仓库协作约定

- 小镇运行入口是 site/index.html，站内资源使用相对路径。
- 通过 PR 提交修改。地图布局与美术修改应附本地预览，以及会受影响的建筑、道路或角色。
- 仓库、提交历史和 PR 面向公众。仅提交获准公开的数据与素材。报销材料、内部项目记录和访问凭据留在私有系统。
- 已登记成员可以通过本人单文件 PR 发布公开活动与游戏地点意图。维护者审核角色绑定、代码、素材和其他数据变更；这些内容不能混入状态自动合并 PR。示例角色仍用于演示。
- 日常人物控制使用 [.agents/skills/control-character/SKILL.md](.agents/skills/control-character/SKILL.md) 与统一 CLI / `TownCharacters` API，接口见 [docs/character-capabilities.md](docs/character-capabilities.md)。先发现人物与目的地，不直接改主循环或猜 ID；活动、地点和行为独立保存。
- `plan` / `apply` 仅表示计划／本地写入，不能报告为已抵达或已公开发布。`site/character-preview.html` 为本地会话控制面板，不进入正式构建。
- 制作、修改或启用行走足迹时使用 [.agents/skills/create-footstep-effect/SKILL.md](.agents/skills/create-footstep-effect/SKILL.md)，效果扩展接口见 [docs/footstep-effects.md](docs/footstep-effects.md)。
