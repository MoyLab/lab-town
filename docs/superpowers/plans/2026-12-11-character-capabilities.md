# 人物能力与 Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将人物活动、地点和行为解耦，提供Agent可用的统一控制接口和Skill。
**Architecture:** 目的地JSON由CLI与浏览器共用。Python复用同一公开数据验证器；JS控制器管理当前会话的位置与操作回执，原渲染器继续绘图。
**Tech Stack:** 原生JavaScript、Python标准库、Node test、静态HTTP；不新增运行时服务或第三方依赖。
**Spec:** ../specs/2026-12-11-character-capabilities.md

## Global Constraints

- 单位是16px世界格；不改图集与地图美术。
- 保留旧activities文件，新增presence独立到期；最长30天，允许历史过期值。
- 区分本地/公开意图与浏览器执行结果。只发布获准公开数据。
- 依托现有Mario分支创建 codex/character-capabilities 独立worktree；本轮不自动部署。

## Review Focus

- 控制被取消/到期/新任务替换时，不残留旧回执或错误的moving状态。
- 不可见/被移除的目的地不执行；身份绑定与数据字段不扩散。
- 暂停、时间回退和路线交点保持连续位置。
- CLI批处理失败零写入；保存与浏览器抵达语义不同。
- 正式构建包含接口与数据，同时排除本地控制面板；旧状态不导致构建失败。

### Task 1: Runtime与目的地
**Files:** site/character-control.js, site/character-destinations.json, site/member-status.js, site/index.html, site/town-map.js, tests/character-control.test.cjs
**Interfaces:** 以spec中TownCharacters五个方法及动作协议为准；destinations JSON与presence为跨任务边界。
- [x] 先写并运行运行时行为测试，观察缺失接口失败。
- [x] 实现可注册目的地、沿既有道路移动、回执、活动/地点解耦及渲染接线。
- [x] 执行node --test，验证旧27项与新增测试全部通过。

### Task 2: 公开数据与CLI
**Files:** .github/character_data.py, scripts/character-control.py, .github/merge-member-status.py, .github/build-pages.py, .github/workflows/pages.yml, tests/test_character_data.py
**Interfaces:** 读取Task1目的地JSON，只接收spec状态与动作；本人文件原子变更。
- [x] 先写数据/CLI/构建测试并验证失败。
- [x] 复用校验器实现plan/apply与可信发布通路，原权限检查不变。
- [x] 执行python3 -m unittest discover -s tests -p 'test_*.py'、node --test与公开构建。

### Task 3: Skill与本地控制预览
**Files:** .agents/skills/control-character/SKILL.md, existing skill entrypoints, docs/character-capabilities.md, docs/town-skill-data.md, README.md, AGENTS.md, site/character-preview.html
- [x] 编写控制Skill，委托统一CLI/本地可视控制，保留创作Skill职责。
- [x] 制作最小本地控制面板，调用同一runtime接口展示角色与操作结果。
- [x] 验证Skill frontmatter，并让独立agent用临时仓库执行实际组合请求。
- [x] 浏览器验证人物移动/停止/回程和足迹，核对公开构建排除预览。

### Task 4: 整体验证与交付
- [x] 独立检查变更，修正重要问题并补能复现问题的测试。
- [x] 跑完整Node/Python测试、构建和diff检查。
- [x] 以中文commit保存实现；不自动合并或部署，提供可复用CLI示例与本地预览。

## 验收记录

- Node：52 项通过；Python：18 项通过。
- 独立 Skill 验证执行 19 次隔离 CLI 调用，覆盖组合、保留其他状态、取消、到期与整批失败零写入。
- 浏览器验证本地面板与公共构建，覆盖移动抵达、停留/闲逛、暂停、取消、手机宽度、保存意图及延迟加载。
- 独立审查发现并修复慢目录加载竞态、回程切换活动跳位、合法个人状态导致旧测试失败；补充对应回归。
- 公共构建不包含本地控制面板；真实成员状态未改动；提交不触发线上部署。
