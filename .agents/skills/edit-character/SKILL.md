---
name: edit-character
description: 修改已入驻的小镇角色的发型、服饰、像素形象、昵称和配件。保留角色 ID，并预览地图中的新效果。
---

# 修改角色

仅修改活动展示、目的地或停留／闲逛时，使用[控制人物 Skill](../control-character/SKILL.md)；制作或启用脚下粒子使用[行走特效 Skill](../create-footstep-effect/SKILL.md)。这些操作不需要重新制作角色图集。

1. 执行[角色前置检查](../../../docs/town-skill-data.md#角色前置检查)。尚未入驻时引导[创建角色](../create-character/SKILL.md)，记录原先提出的修改，等绑定生效后继续。
2. 读取自己的现有角色，只修改成员指定的外观或昵称。换预设时展示四列可用形象。自定义调整沿用原形象与[像素图集](../../../site/assets/characters/members-v2.png)的比例，检查每个方向和动作的一致性。Agent 无法生图时，可以使用成员提供的合格素材或让成员选择预设。
3. 保留角色 ID、GitHub 绑定、学生或教师身份及状态、项目和成果记录。成员明确要求更正身份时，在本人登记条目中更新 `memberType`，由维护者确认。仅改昵称时无需改动图集。外观有变化时展示修改前后的地图倍率预览，复核脚底锚点、骑乘座位和头顶状态图标。
4. 自定义外观使用[图集约定](../../../site/assets/characters/README.md#自定义角色图集)，更新自己的 `site/assets/characters/custom/<角色ID>.png`，并设置 `appearance: "custom"`。切回预设时移除这个字段并选择 `sprite`。PR 只修改本人登记条目和本人的图集。成员确认并授权后提 PR，由维护者审核。合并和 Pages 发布后，核对正式地图显示的是选定形象。
