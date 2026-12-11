# 小镇 Skill 数据约定

正式仓库为 `MoyLab/lab-town`，站点为 [MoyLab 实验室小镇](https://moylab.github.io/lab-town/)。活动与游戏地点意图通过 `site/member-status/` 发布，项目、成果和资源通过 `site/town-catalog.json` 发布。城市地标登记仍待接入。

| 数据入口 | 公开字段 |
|---|---|
| site/member-status/roster.json | GitHub 用户 ID、角色 ID、公开显示名称、成员身份、预设角色编号、可选自定义形象、行走特效 `footstepEffect` 和空闲路线 `idleRoute`，由维护者审核 |
| site/member-characters/<角色ID>.png | 可公开的透明自定义角色图集 |
| site/member-status/<角色ID>.json | `activities` 中的活动类型、UTC 到期时间及可选项目 ID；可选 `presence` 中的游戏目的地、停留／闲逛和独立到期时间 |
| site/town-catalog.json | 经过维护者审核的项目、论文、专利与资源 |
| site/character-destinations.json | 固定游戏目的地名称、道路入口和闲逛路径，由维护者审核 |
| 城市地标（待接入） | 拟在授权后公开城市名和地标，当前地图只读取通用差旅状态 |

成员的检测开关、调度偏好及定位原始结果存于成员设备。当前公开差旅仅使用 `travel` 和有效期。公开提交中的个人资料、状态、链接、成果和素材均应获得相应公开授权。

从 PR 作者的 GitHub 数字用户 ID 核对成员资格和文件归属。MoyLab 组织管理仓库权限，维护者审核角色登记、目录数据、代码和素材。导入数据的作者自填字段只用于展示。

## 项目、成果和资源目录

`site/town-catalog.json` 含 `projects`、`outputs`、`resources` 三组数组。没有获准公开的记录时使用空数组。每条记录使用组内唯一且稳定的 `id`（小写字母、数字和连字符）及布尔值 `visible`。链接字段使用公开 HTTPS 地址，禁止填写带凭据的链接。以下示例仅用于本地测试。

| 组 | 除 `id`、`visible` 外的字段 | 地图规则 |
|---|---|---|
| `projects` | `name`、`plotId`、`building`、`stage`，可选 `url` | `C01`–`C10` 为当前可用地块。可见项目不能共用地块。`building` 取图集的 `0`–`4`，`stage` 为 `construction` 或 `finished`。成员活动可引用项目 ID，项目隐藏后回退到通用项目路线。 |
| `outputs` | `title`、`kind`、`identifier`、`treeId`、`url` | `paper` 使用裸 DOI 及 `paper-1`–`paper-24`。`patent` 使用带国家或地区前缀的专利编号及 `patent-1`–`patent-12`。编号不区分大小写，树位即使隐藏也保留。 |
| `resources` | `name`、`category`、`url` | `news`、`paper`、`data`、`tool`、`quota` 对应五类作物。每类最多展示六条，按 ID 排列，URL 不可重复。额度类仅链接获准公开的说明页，凭据留在私有系统。 |

```json
{"id":"example-project","name":"测试项目","plotId":"C09","building":1,"stage":"construction","visible":true}
```

建筑位置由 `site/town-plan.js` 的地块和入口路线决定。地块坐标以 16 像素为一格，图集裁切使用源图像像素。调整地块或建筑素材时，按仓库约定附本地预览，核对道路、入口、点击区域和角色路线。公布资源或成果时，从地图上打开对应作物或树冠核验目标链接。

隐藏一条记录时设 `visible: false`，正式构建会从发布的目录剔除该条记录。撤回不会清除 Git 和 PR 历史。第一版成果仅支持外部公开链接，站内 PDF 上传与撤回流程尚待接入。用 `python .github/build-pages.py <新目录>` 构建并通过 HTTP 预览，目录校验会在 PR 和部署时执行。

## 角色前置检查

创建角色是入驻入口。修改角色、准备发布个人活动或游戏地点意图、管理个人公开成果和启用地点追踪前，先用 `gh api user --jq .id` 读取当前登录账号的数字 ID，并在最新 `main` 的 `site/member-status/roster.json` 中查找该账号的角色。先确认正在使用实验室授予权限的账号。无法核实时，提示成员登录或切换账号后重试。

- **已入驻**。使用已绑定的角色 ID。即使该角色还没有活动、从未发布状态或最初使用预设，也可以执行后续操作。
- **入驻 PR 待合并**。给出已有 PR，保留用户刚提出的操作；可以继续本地形象或控制面板预览，但不能声称已公开绑定。合并后重新核验绑定，再继续公开更新。
- **尚未入驻**。提示「你还没有小镇角色。先创建角色，再继续这项操作。」引导成员使用[创建角色 Skill](../.agents/skills/create-character/SKILL.md)，保留原请求，等绑定生效后继续。人物草稿、预览和本地文件都处于入驻前阶段。

成员随时可以停止设备定位、取消城市公开或请求移除已公开的个人信息。处理这些撤回请求和公开地图浏览无需先创建角色。

公开站点从登记表读取昵称、身份和形象。成员可以选现有四款预设，或提交符合[图集约定](../site/batch-03/README.md#自定义角色图集)的自定义形象。创建与修改角色由维护者审查 PR。后续自助入驻应由 GitHub 校验 PR 作者身份和写权限，并以该作者的数字 ID 自动建立唯一角色绑定。

在本地打开 site/index.html 检查地图预览。正式入口未接通时，可用现有角色、果园与地标演示验证视觉设计。提交前只暂存本次相关文件。用户授权提交后，由其身份创建 PR，合并结果以 Pages 部署为准。

## 成员状态自动发布

行走特效使用登记表的 `footstepEffect` 字段选择注册 ID，例如 `mushrooms` 或 `stars`；删除字段即关闭。新效果按 [公共效果接口](footstep-effects.md) 和 [制作行走特效 Skill](../.agents/skills/create-footstep-effect/SKILL.md) 制作。效果代码与角色登记需维护者审核，不走下面的单文件活动状态自动合并流程。

维护者通过 PR 登记 GitHub 数字用户 ID 和角色。成员还需要仓库写权限。工作流读取主分支的登记表，只处理本人的单文件状态 PR，并按经过校验的提交 SHA 合并。GitHub 的分支保护和必需审核仍会约束合并。工作流合并后显式启动 Pages 发布。如果合并成功但发布启动失败，可在 Actions 中手动运行 `Publish town`。

人物操作统一使用 [control-character Skill](../.agents/skills/control-character/SKILL.md) 和 `scripts/character-control.py`，先发现能力与目的地，再 `plan` / `apply`；旧 [update-member-status Skill](../.agents/skills/update-member-status/SKILL.md) 委托同一入口。CLI 根据数字账号定位本人，只原子写入一个状态文件，不联网或发布。只有用户要求公开更新时，才从最新 `main` 建个人状态分支、重新核对与应用意图，并提交单文件 PR。遵循宿主 PR 约定，默认草稿；草稿不会自动合并。使用 `codex/member-status/` 临时分支时，合并工作流仅在同仓库源分支仍指向原提交时清理它。

普通活动填写 `kind` 和 `expiresAt`，支持 `study`、`writing`、`project`、`travel`，每种最多一项。只有 `kind: "project"` 可以带 `projectId`，值应指向主分支中已登记的项目。成员可继续使用不带项目引用的通用项目活动。结束活动用 CLI 的 `clear_activity`，保留未涉及的其他活动及地点意图，不直接覆盖整个文件。

可选 `presence` 只包含 `destinationId`、`behavior`（`stay` / `roam`）和 `expiresAt`，与活动分别到期。两种到期时间均为 UTC `Z` 秒精度，最长 30 天；旧的仅含 `activities` 的文件保持兼容。真实定位、任意坐标、脚本、昵称和角色绑定不属于状态字段。`cancel` 删除显式地点意图、恢复自动行为，仍保留活动。

新移动只接受当前发现的可用目的地。历史意图引用已隐藏或删除的目的地时，只要数据语法合法仍可构建和合并，避免阻止目录撤回；运行时报告目标不可用并回退自动行为。过期意图不会执行。运行时 API、CLI 参数和目的地扩展见[人物能力](character-capabilities.md)。可信校验继续使用主分支代码、PR 作者数字 ID、仓库权限、本人单个普通文件、4096 字节限制和经过验证的提交 SHA。

本地写入、PR 合并、Pages 发布和当前浏览器中的实际抵达须分别报告。公开意图不能证明所有访客页面中的执行结果；当前页面的结果用 `TownCharacters` 操作回执与姿态核验。本地 `character-preview.html` 只用于会话预览，不进入正式发布。

用 HTTP 服务预览包含真实状态的地图，例如从仓库根目录运行 `python -m http.server 8000 --directory site`。状态到期后在下一次地图绘制时停止展示，历史提交仍可能公开访问。
