# 小镇 Skill 数据约定

[实验室小镇](https://moylab.github.io/lab-town/) 的正式业务内容只读取 [Core 签名的公开快照](public-pages.md)。原始成员状态、授权和定位不进入仓库。

| 数据入口 | 用途 |
|---|---|
| site/member-status/roster.json | GitHub 用户 ID、角色 ID、公开显示名称、成员身份、预设角色编号、可选自定义形象、行走特效 `footstepEffect` 和空闲路线 `idleRoute`，由维护者审核 |
| site/assets/characters/custom/<角色ID>.png | 可公开的透明自定义角色图集 |
| site/member-status/<角色ID>.json | 仅限本地模拟活动和游戏意图 |
| site/town-catalog.json | 仅限本地模拟目录 |
| site/character-destinations.json | 固定游戏目的地名称、道路入口和闲逛路径，由维护者审核 |
| public/snapshot.json | 仅由内网发布器生成，构建校验后生成 public.json |

成员的检测开关、调度偏好及定位原始结果存于成员设备。当前公开差旅仅使用 `travel` 和有效期。公开提交中的个人资料、状态、链接、成果和素材均应获得相应公开授权。

维护者审核角色美术登记、代码和素材。真实业务在内网由本人确认，论文、专利、项目和资源还要经过独立审核。不要把原始文件、真实活动或临时导出上传到仓库。

## 项目、成果和资源目录

以下内容仅供本地演示。`site/town-catalog.json` 含 `projects`、`outputs`、`resources` 三组数组。没有获准公开的记录时使用空数组。每条记录使用组内唯一且稳定的 `id`（小写字母、数字和连字符）及布尔值 `visible`。链接字段使用公开 HTTPS 地址，禁止填写带凭据的链接。以下示例仅用于本地测试。

| 组 | 除 `id`、`visible` 外的字段 | 地图规则 |
|---|---|---|
| `projects` | `name`、`plotId`、`building`、`stage`，可选 `url` | `C01`–`C10` 为当前可用地块。可见项目不能共用地块。`building` 取图集的 `0`–`4`，`stage` 为 `construction` 或 `finished`。成员活动可引用项目 ID，项目隐藏后回退到通用项目路线。 |
| `outputs` | `title`、`kind`、`identifier`、`treeId`、`url` | `paper` 使用裸 DOI 及 `paper-1`–`paper-24`。`patent` 使用带国家或地区前缀的专利编号及 `patent-1`–`patent-12`。编号不区分大小写，树位即使隐藏也保留。 |
| `resources` | `name`、`category`、`url` | `news`、`paper`、`data`、`tool`、`quota` 对应五类作物。每类最多展示六条，按 ID 排列，URL 不可重复。额度类仅链接获准公开的说明页，凭据留在私有系统。 |

```json
{"id":"example-project","name":"测试项目","plotId":"C09","building":1,"stage":"construction","visible":true}
```

建筑位置由 `site/engine/town-plan.js` 的地块和入口路线决定。地块坐标以 16 像素为一格，图集裁切使用源图像像素。调整地块或建筑素材时，按仓库约定附本地预览，核对道路、入口、点击区域和角色路线。公布资源或成果时，从地图上打开对应作物或树冠核验目标链接。

演示时可设置 `visible: false` 隐藏记录。正式撤回通过 Core 办理并重发完整快照。撤回不会清除 Git 和 PR 历史。

## 角色前置检查

修改美术登记和本地演示前，用 `gh api user --jq .id` 读取登录账号，在最新 `main` 的 `site/member-status/roster.json` 中核对角色。真实状态请用 `lab.me` 和 Core 本人的绑定核验。成果提报和撤回不依赖小镇美术登记。

- **已入驻**。使用已绑定的角色 ID。即使该角色还没有活动、从未发布状态或最初使用预设，也可以执行后续操作。
- **入驻 PR 待合并**。给出已有 PR，保留用户刚提出的操作；可以继续本地形象或控制面板预览，但不能声称已公开绑定。合并后重新核验绑定，再继续公开更新。
- **尚未入驻**。提示「你还没有小镇角色。先创建角色，再继续这项操作。」引导成员使用[创建角色 Skill](../.agents/skills/create-character/SKILL.md)，保留原请求，等绑定生效后继续。人物草稿、预览和本地文件都处于入驻前阶段。

成员随时可以停止设备定位、取消城市公开或请求移除已公开的个人信息。处理这些撤回请求和公开地图浏览无需先创建角色。

公开站点从登记表读取昵称、身份和形象。成员可以选现有四款预设，或提交符合[图集约定](../site/assets/characters/README.md#自定义角色图集)的自定义形象。创建与修改角色由维护者审查 PR。后续自助入驻应由 GitHub 校验 PR 作者身份和写权限，并以该作者的数字 ID 自动建立唯一角色绑定。

在本地打开 site/index.html 检查地图预览。正式入口未接通时，可用现有角色、果园与地标演示验证视觉设计。提交前只暂存本次相关文件。用户授权提交后，由其身份创建 PR，合并结果以 Pages 部署为准。

## 成员状态发布

行走特效使用登记表的 `footstepEffect` 字段选择注册 ID，例如 `mushrooms` 或 `stars`；删除字段即关闭。新效果按 [公共效果接口](footstep-effects.md) 和 [制作行走特效 Skill](../.agents/skills/create-footstep-effect/SKILL.md) 制作。效果代码与角色登记需维护者审核。

真实状态使用内网 `character.plan`，由本人确认是否公开本次活动和地点。维护者先确认角色的美术绑定已入库。成员无需向公开仓库提交状态或持有其写权限。

以下为本地演示格式。使用 [control-character Skill](../.agents/skills/control-character/SKILL.md) 与 `scripts/character-control.py` 的 `plan` / `apply`。只写模拟数据，不上传。

普通活动填写 `kind` 和 `expiresAt`，支持 `study`、`writing`、`project`、`travel`，每种最多一项。只有 `kind: "project"` 可以带 `projectId`，值应指向主分支中已登记的项目。成员可继续使用不带项目引用的通用项目活动。结束活动用 CLI 的 `clear_activity`，保留未涉及的其他活动及地点意图，不直接覆盖整个文件。

可选 `presence` 只包含 `destinationId`、`behavior`（`stay` / `roam`）和 `expiresAt`，与活动分别到期。两种到期时间均为 UTC `Z` 秒精度，最长 30 天；旧的仅含 `activities` 的文件保持兼容。真实定位、任意坐标、脚本、昵称和角色绑定不属于状态字段。`cancel` 删除显式地点意图、恢复自动行为，仍保留活动。

新移动只接受当前发现的可用目的地。历史意图引用已隐藏或删除的目的地时，只要数据语法合法仍可在本地预览，避免阻止目录撤回；运行时报告目标不可用并回退自动行为。过期意图不会执行。运行时 API、CLI 参数和目的地扩展见[人物能力](character-capabilities.md)。

本地写入、PR 合并、Pages 发布和当前浏览器中的实际抵达须分别报告。公开意图不能证明所有访客页面中的执行结果；当前页面的结果用 `TownCharacters` 操作回执与姿态核验。本地 `character-preview.html` 只用于会话预览，不进入正式发布。

可运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory site` 预览模拟地图。正式构建见[发布约定](public-pages.md)。
