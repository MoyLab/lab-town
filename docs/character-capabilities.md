# 人物能力

小镇把人物能力分为三个独立维度：**活动**决定展示的阅读、写作、项目或差旅状态；**目的地**决定去哪里；**行为**决定抵达后停留还是闲逛。移动不会清空活动，结束活动也不会撤销目的地。

日常控制使用 [control-character Skill](../.agents/skills/control-character/SKILL.md)。创建人物、修改形象和制作足迹分别沿用 [create-character](../.agents/skills/create-character/SKILL.md)、[edit-character](../.agents/skills/edit-character/SKILL.md) 和 [create-footstep-effect](../.agents/skills/create-footstep-effect/SKILL.md)。这些创作能力不需要重复实现状态、移动或粒子引擎。

## 两种执行方式

| 入口 | 作用 | 成功表示什么 |
|---|---|---|
| `python3 scripts/character-control.py` | 查询能力、准备或写入本人状态文件 | `planned` 为计划，`written` 为本地写入 |
| `TownCharacters` / 本地控制面板 | 控制当前页面中的人物，读取实际姿态与操作回执 | `moving` 为正在前往，`completed` 为该操作已完成 |

个人文件经过 PR 和 Pages 发布后，浏览器才读取公开意图。保存、提交或发布不证明所有访客页面中的人物已经抵达。纯浏览器控制不持久化；本地控制面板也不会进入正式构建。

在仓库根目录运行 `python3 -m http.server 8000 --directory site`，打开 [本地控制面板](http://127.0.0.1:8000/character-preview.html)。选择人物和目的地后操作，面板使用与地图相同的 API。足迹仍只在实际行走时产生。暂停地图动画时，控制路径也暂停。

## CLI

先发现能力、可用目的地和人物现有状态：

```sh
python3 scripts/character-control.py capabilities
python3 scripts/character-control.py destinations
python3 scripts/character-control.py inspect --role <角色ID>
```

`plan` / `apply` 用当前 GitHub 数字账号在登记表中定位本人，不接受任意目标角色。发布前须执行[角色前置检查](town-skill-data.md#角色前置检查)，核对最新 `main`，不能把未合并的本地入驻资料视为已公开绑定。CLI 本身不登录、联网、提交或发布。

下面将“写论文，同时去图书馆闲逛”保存为两天有效的意图。先确认 `destinations` 中存在 `library`；项目目的地等动态 ID 必须从发现结果选取。

```sh
town_github_id=$(gh api user --jq .id)
town_commands_file=$(mktemp)
python3 - <<'PY_COMMANDS' > "$town_commands_file"
import json
from datetime import datetime, timedelta, timezone
expires = (datetime.now(timezone.utc) + timedelta(days=2)).replace(microsecond=0).isoformat().replace('+00:00', 'Z')
print(json.dumps([
    {"action": "set_activity", "kind": "writing", "expiresAt": expires},
    {"action": "move_to", "destinationId": "library", "behavior": "roam", "expiresAt": expires}
]))
PY_COMMANDS
python3 scripts/character-control.py plan --github-id "$town_github_id" --commands-file "$town_commands_file"
# 核对 planned 结果后，写入同一个命令文件：
python3 scripts/character-control.py apply --github-id "$town_github_id" --commands-file "$town_commands_file"
```

也可用 `--commands '[{"action":"clear_activity","kind":"study"}]'` 直接传入 JSON 数组，与 `--commands-file` 二选一。批处理在全部命令合法后才原子写入一个个人文件；失败时没有部分应用。未涉及的有效活动和地点意图保留。`inspect` 也接受 `--github-id`，与 `--role` 二选一；`--root <仓库路径>` 可指定隔离预览副本。

CLI 返回 JSON：查询结果的 `status` 为 `discovered` 或 `inspected`，计划和写入分别为 `planned`、`written`，包含 `before`、`after`、`changed` 与 `publishes:false`。`inspect` 分别提供保存的 `configured` 和尚有效的 `active`，均不是真实位置。失败返回 `ok:false,status:error,error:{code,message}` 并以非零退出。

| `action` | 参数 | 结果 |
|---|---|---|
| `set_activity` | `kind`, `expiresAt`, 可选 `projectId` | 新增或替换同类活动，保留其他活动；仅 `project` 可引用项目 |
| `clear_activity` | 可选 `kind` | 删除指定活动；省略则清空活动，保留地点意图 |
| `move_to` | `destinationId`, 可选 `behavior`，持久化时必需 `expiresAt` | 前往可用目的地，默认 `stay` |
| `set_behavior` | `behavior` | 修改已有有效地点意图的 `stay` / `roam`；当前浏览器设为 `stay` 时立即停下 |
| `return_home` | 可选 `behavior`，持久化时必需 `expiresAt` | 前往 `town-square`，保留活动 |
| `cancel` | 无 | 撤销显式地点控制并恢复自动行为，保留活动 |

活动类型为 `study`、`writing`、`project`、`travel`。活动与地点独立到期；持久化时间使用 UTC `Z` 秒精度，最长 30 天。当前浏览器的移动可不设有效期，直到取消或关闭页面。`cancel` 不代表冻结在原地。

## 浏览器接口

地图加载后提供 `window.TownCharacters`。开发集成可以调用；Agent 体验与验证优先使用可见控制面板。

```js
TownCharacters.listCharacters();
// {ok: true, characters: [...]}
TownCharacters.listDestinations();
// {ok: true, destinations: [...]}
TownCharacters.getCharacter(role);
// {ok: true, character: {...}}
const result = TownCharacters.execute(role, {
  action: 'move_to', destinationId: 'library', behavior: 'roam'
});
// {ok: true, operation: {id, role, action, state}}
TownCharacters.getOperation(result.operation.id);
// {ok: true, operation: {...}}
```

人物快照包含 `role`、`name`、`activities`、`position`、`destinationId`、`behavior` 和 `operationId`。`position` 为 `{x,y,direction,moving,action}` 或尚无实际姿态时的 `null`；坐标使用地图格，不暴露 Canvas 或图集内部对象。

浏览器仅收到公开目录，因此新设置带 `projectId` 的项目活动时，只接受当前可见且有合法地块的项目。CLI 与历史公开文件沿用“项目已登记”的校验规则；隐藏项目不会成为可前往的目的地，历史活动仍可显示为一般项目活动。

目的地列表的稳定可引用字段为 `id`、`label`。失败统一返回 `{ok:false,error:{code,message}}`，不会部分修改状态。操作状态为 `moving`、`completed`、`cancelled`、`failed`；读取回执不会推进动画。新的移动会取消旧操作，取消控制会交回原有自动活动、咖啡或空闲路线。活动展示一直独立保留。

取消控制会先沿道路接回当前自动活动。若已错过当前咖啡队列，则跳过本轮排队，在下一次咖啡窗口恢复，避免为追赶队列突然换位置。

当前浏览器执行 `set_behavior: stay` 会立即停在实际位置，取消尚未完成的移动，并完成新的行为操作。此时快照仍保留目的地作为上下文，不能据此称为已抵达；必须结合操作类型、回执和姿态判断。CLI 保存的 `stay` 是之后读取的地点意图，不证明已改变当前浏览器姿态。

## 数据与扩展

旧文件 `{"activities":[...]}` 继续有效。可选的 `presence` 表达公开地点意图：

```json
{
  "activities": [{"kind": "writing", "expiresAt": "2026-12-13T12:00:00Z"}],
  "presence": {"destinationId": "library", "behavior": "roam", "expiresAt": "2026-12-13T10:00:00Z"}
}
```

日期仅示意，实际以当前时间与用户意图生成。活动、地点均不承载真实定位、任意坐标、脚本、昵称或身份绑定。历史过期数据可保留，但运行时不执行。

固定目的地登记在 `site/character-destinations.json`，结构为 `{version:1,destinations:[{id,label,approach,roamRoute}]}`；路径坐标采用 16 像素世界格。现有目的地包括广场、图书馆、会馆、银行、咖啡馆、果园、资源农田、旅行广场和五座工具建筑。`destinations` 返回当前可用列表，作为调用依据。

新增固定目的地时登记稳定的小写字母、数字与连字符 ID、展示名、道路入口和闲逛路线，并核对接入现有道路。可见且地块合法的项目自动提供 `project-<目录ID>` 目的地；隐藏或删除后不再提供。[世界地图](world-atlas.md)通过浏览器会话控制跨区传送。使用 `TownAtlas.listRegions()` 发现地区，角色快照中的 `regionId` 表示所在地区，公开意图仍只允许登记过的镇内目的地。

构建和合并允许保留语法合法、但已不可用的历史目的地意图，避免旧状态阻止项目撤回。运行时遇到不可用目标会报告失败并恢复自动行为；CLI 新发起的移动必须命中当前可用列表，否则整个批处理零写入。不得擅自猜另一个目的地代替失败目标。

新增动作应一起扩展运行时与 CLI 命令校验、`capabilities` 的发现结果及相应行为测试，再更新控制 Skill；不要仅在 Skill 中发明未实现的动作。新增视觉能力继续走对应创作 Skill。公开文件与可信单文件 PR 规则见[数据约定](town-skill-data.md#成员状态自动发布)。
