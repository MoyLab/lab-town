---
name: edit-character
description: 修改已入驻的小镇角色的发型、服饰、像素形象、昵称和配件。保留角色 ID，并预览地图中的新效果。
---

# 修改角色

仅修改活动展示、目的地或停留／闲逛时，使用[控制人物 Skill](../control-character/SKILL.md)；制作或启用脚下粒子使用[行走特效 Skill](../create-footstep-effect/SKILL.md)。这些操作不需要重新制作角色图集。

1. 按[角色前置检查](../../../docs/town-skill-data.md#角色前置检查)核对权限和版本。已安装 `moylab-avatar` 时先查 `avatar.get`。首次创建使用[创建角色](../create-character/SKILL.md)。
2. 仅修改成员指定的外观。换预设时用 `avatar.presets`，明确切回预设才传 `preset_only=true`。自定义图集按 `avatar.template` 检查动作、脚底锚点、座位和状态图标。只将本人同意提交的图集交给 `avatar.validate` 校验。
3. 用 `avatar.preview` 核对差异，再调用 `avatar.update_plan`。恢复套装先查 `avatar.history`，再用 `avatar.restore_plan` 拟定新版本。仅改足迹用 `avatar.effect_plan`。昵称、身份和可见性由 `profile.get`、`profile.plan` 单独处理。
4. 草稿交本人核验并确认。不要替本人选择公开、修改公开登记或提交个人素材 PR。未配对时可预览本地效果，不能据此报告已入驻或已发布。
