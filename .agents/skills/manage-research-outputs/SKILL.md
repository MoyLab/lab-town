---
name: manage-research-outputs
description: 通过内网 Core 预演论文、专利、项目和资源提报，核对进度，指引本人撤回。公开站点仅展示审核后的数据。
---

# 管理研究成果

1. 先用 `lab.me`、`lab.capabilities` 核对本人、项目及授权。没有可用的 Core 工具时引导本人到可信工作台配对。禁止读取其他人的配置或提交业务文件代替提报。
2. 用 `publication.list_mine` 和 `catalog.list` 在权限范围内按稳定编号查重。只取可公开的标题、类型与链接。批量材料先在内网整理缺项和重复项。本地 PDF 不上传。
3. 使用 `publication.plan` 分条拟稿。类型为 `paper`、`patent`、`project` 或 `resource`。接受 DOI、arXiv 摘要页、Google Patents 专利页。工具街的已登记网址使用 `resource`。不要传项目内部编号、坐标或树位。
4. 通过 `lab.handoff` 引导本人确认，再交另一位管理员独立审核。撤回请交接 `publication.withdraw`。恢复展示需要重新核对并提报。不得以个人身份推送快照、代为审核或代为发布。
5. 分别报告草稿、内网审核和 [Pages 发布](../../../docs/public-pages.md) 状态。撤回后需要重新发布，Git 历史和外部副本可能保留旧版。
