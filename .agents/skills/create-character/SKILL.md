---
name: create-character
description: 为实验室小镇新成员准备自定义像素图集或选择预设，用 moylab-avatar 预演入驻。
---

# 创建角色

仅修改活动展示、目的地或停留／闲逛时，使用[控制人物 Skill](../control-character/SKILL.md)；制作或启用脚下粒子使用[行走特效 Skill](../create-footstep-effect/SKILL.md)。这些操作不需要重新制作角色图集。

1. 按[角色前置检查](../../../docs/town-skill-data.md#角色前置检查)核实本人授权与项目。调用 `avatar.get` 读取版本。已有套装转到[修改角色](../edit-character/SKILL.md)。未安装 `moylab-avatar` 时，引导本人从工作台安装并授权，仍可进行本地预览。
2. 用 `avatar.presets` 提供预设选项。自定义形象用 `avatar.template` 核对规格，参考[图集约定](../../../site/assets/characters/README.md#自定义角色图集)准备原创透明 PNG。预览四个朝向、步行和入座。本人同意处理的图集只通过 Core 的 `avatar.validate` 等能力提交，勿把原始素材写入仓库。
3. 用 `avatar.preview` 展示变更，按本人意愿调用 `avatar.create_plan`，交本人核验动画并确认。套装名称是私有信息。公开昵称、展示身份和可见性用 `profile.get` 和 `profile.plan` 单独办理。公开前由本人核对 GitHub 绑定和同意范围。
4. 不代人确认、公开或发起个人素材 PR。分别报告本地预览、草稿、已保存和已上线的状态。只有管理员授权的签名快照经审核并部署后，才能核实公开展示。
