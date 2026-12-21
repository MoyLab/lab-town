---
name: update-member-status
description: 根据成员主动提供的信息更新小镇的阅读、写论文、项目工作或差旅活动，支持多项并存和到期；使用统一人物控制流程，保留未提及的活动与地点意图。
---

# 更新活动展示

使用[控制人物 Skill](../control-character/SKILL.md)的身份核验、CLI 计划与写入、结果报告和公开发布流程，不再手工覆盖整个状态文件。命令细节见[人物能力](../../../docs/character-capabilities.md)。

- 开始或延长活动用 `set_activity`，允许 `study`、`writing`、`project`、`travel`。每种活动最多一项，必须有最长 30 天的 UTC 到期时间。只有项目活动可带经过目录核对的 `projectId`。
- 结束某一活动用 `clear_activity` 并指定 `kind`；结束全部活动时省略 `kind`。保留其他活动及独立的 `presence`，不要把文件直接替换成 `{"activities":[]}`。
- 用户同时提到去哪里、闲逛或返回时，将相应控制命令放入同一数组，由 CLI 整体校验。差旅只公开通用行李箱，不推断或公开真实位置。
- 以上命令仅供本地演示。真实状态通过内网 Core 的 `character.plan` 预演并由本人确认。需要公开时通过 `lab.handoff` 引导本人选择本次分享。禁止上传个人状态 PR。
