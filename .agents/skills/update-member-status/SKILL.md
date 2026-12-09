---
name: update-member-status
description: 根据成员主动告诉 Agent 的信息更新小镇角色状态，例如写论文、阅读、项目工作、差旅或结束某项活动。支持多项并存及自动到期。
---

# 手动更新状态

1. 执行[角色前置检查](../../../docs/town-skill-data.md#角色前置检查)。尚未入驻时引导[创建角色](../create-character/SKILL.md)，暂存用户希望公开的状态和截止时间，等绑定生效后再继续。
2. 从最新的 `main` 创建 `codex/member-status/<role>-<唯一后缀>` 临时分支。只改 `site/member-status/<role>.json`。文件形如 `{"activities":[{"kind":"writing","expiresAt":"2026-12-08T15:59:59Z"}]}`。允许的类型为 `study`、`writing`、`project` 和 `travel`，每种最多一项。
3. 按成员语境解析截止时间，默认北京时间，文件写 UTC。到期时间最长为 30 天。保留其他有效活动。结束某项时删除该项，清空时写 `{"activities":[]}`。差旅只公开通用行李箱。成员指定已公开项目时，核对最新 `main` 的 `site/town-catalog.json`，可在 `project` 活动里带上 `projectId`。未指定项目时保留通用项目活动。
4. 用户明确要求更新公开地图时，以成员身份提交一个指向 `main` 的非草稿 PR。只包含个人状态文件，标题和正文使用通用描述。检查 `Merge member status` 和 `Publish town` 的结果，再向用户报告是否发布成功。
