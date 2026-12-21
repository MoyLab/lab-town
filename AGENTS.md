# 仓库协作约定

- 小镇运行入口是 site/index.html，站内资源使用相对路径。
- 通过 PR 提交修改。地图布局与美术修改应附本地预览，以及会受影响的建筑、道路或角色。
- 仓库、提交历史和 PR 面向公众。仅提交获准公开的数据与素材。报销材料、内部项目记录和访问凭据留在私有系统。
- Core 是业务数据的唯一权威来源。新增能力先提供内网 Agent 受限接口、Skill、人工确认和测试。业务数据只接受[统一发布器签名的快照](docs/public-pages.md)，禁止直接提交个人活动、业务 JSON 或内网连接参数。维护者审核已授权的角色绑定、代码和美术素材。
- 公开前端只能从相对路径加载公开数据，不向内网请求。协议提供语义，地图坐标和渲染属于客户端。扩展时同时验证公开数据字段、签名、到期、撤回和离线互操作。
- 正式角色操作优先调用 Core 的 `character.plan` 和 `lab.handoff`。本地预览使用 [.agents/skills/control-character/SKILL.md](.agents/skills/control-character/SKILL.md) 与统一 CLI / `TownCharacters` API，接口见 [docs/character-capabilities.md](docs/character-capabilities.md)。先发现人物与目的地，不直接改主循环或猜 ID；活动、地点和行为独立保存。
- `plan` / `apply` 仅表示计划／本地写入，不能报告为已抵达或已公开发布。`site/character-preview.html` 为本地会话控制面板，不进入正式构建。
- 制作、修改或启用行走足迹时使用 [.agents/skills/create-footstep-effect/SKILL.md](.agents/skills/create-footstep-effect/SKILL.md)，效果扩展接口见 [docs/footstep-effects.md](docs/footstep-effects.md)。
