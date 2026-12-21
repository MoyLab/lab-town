---
name: edit-character
description: 修改已入驻的小镇角色的发型、服饰、像素形象、昵称和配件。保留角色 ID，并预览地图中的新效果。
---

# 修改角色

仅修改活动展示、目的地或停留／闲逛时，使用[控制人物 Skill](../control-character/SKILL.md)；制作或启用脚下粒子使用[行走特效 Skill](../create-footstep-effect/SKILL.md)。这些操作不需要重新制作角色图集。

1. 执行[角色前置检查](../../../docs/town-skill-data.md#角色前置检查)。尚未入驻时引导[创建角色](../create-character/SKILL.md)，记录原先提出的修改，等绑定生效后继续。
2. 读取自己的现有角色，只修改成员指定的外观或昵称。换预设时展示四列可用形象。自定义调整沿用原形象与[像素图集](../../../site/assets/characters/members-v2.png)的比例，检查每个方向和动作的一致性。Agent 无法生图时，可以使用成员提供的合格素材或让成员选择预设。
3. 身份、昵称或撤回使用内网 `profile.get` 和 `profile.plan`，由本人确认。仓库只修改角色美术绑定。外观变化时复核脚底锚点、座位与状态图标。
4. 自定义外观使用[图集约定](../../../site/assets/characters/README.md#自定义角色图集)，更新自己的 `site/assets/characters/custom/<角色ID>.png`，并设置 `appearance: "custom"`。切回预设时移除这个字段并选择 `sprite`。PR 只修改本人登记条目和本人的图集。成员确认并授权后提 PR，由维护者审核。合并和 Pages 发布后，核对正式地图显示的是选定形象。
