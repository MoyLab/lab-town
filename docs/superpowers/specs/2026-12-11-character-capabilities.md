# 人物能力与 Skill 改造

用户已确认采用“统一能力接口 + 少量领域 Skill”，并要求直接改造工程。

## 目标与边界

将公开活动、游戏目的地与行为分开。为 Agent 提供可发现目的地、查询人物、设置或结束活动、前往地点、闲逛/停留、返回广场和取消控制的稳定入口。旧活动文件、角色身份、自定义形象、咖啡、差旅骑乘和足迹保持兼容。

正式工程为静态站，公开配置与当前浏览器运行状态是两种结果：本地 CLI 可准备/写入个人控制意图；运行时接口才能确认该浏览器中的移动/抵达。写文件、提交或发布均不得宣称角色已在所有用户浏览器抵达。用户已授权工程实现；本轮不自动发布新的个人活动、不部署站点。

原型地区（论文樱谷等）尚未进入正式地图。本轮提供注册扩展点，不把原型伪装为正式可用目的地。真实定位不属于游戏移动授权。

## 方案

采用共用目的地数据、运行时控制器、可校验的个人意图、确定性 CLI 与领域 Skill。仅写操作说明无法稳定执行；每个动作各建 Skill 会重复身份与发布逻辑，因此控制动作共用一个 Skill，形象与特效沿用现有创作 Skill。

## 接口约定

`site/character-destinations.json`：`{version:1,destinations:[{id,label,approach,roamRoute}]}`。ID 为小写字母、数字、连字符，位置为现有16px世界格坐标。固定目的地覆盖广场、图书馆、会馆、咖啡馆、果园、旅行广场和工具建筑；动态公开项目为 `project-<catalog-id>`，由可见项目及有效地块派生。各路径必须接入已有道路。新增目的地只需登记路径及名称。

个人状态兼容 `{activities:[...]}`，新增可选 `presence:{destinationId,behavior,expiresAt}`，behavior 仅 `stay`/`roam`。活动及presence均独立到期，UTC Z秒精度、最长30天；旧过期数据合法但不执行。活动保留原四种kind及projectId规则。禁止任意坐标、脚本、昵称、真实位置或角色绑定字段混入个人状态。

目录中的地点可能撤下：持久化 schema、构建和可信合并仅验证 destinationId 的安全格式，允许历史文件保留当前不可用目的地。CLI 新增移动必须验证目的地当前可用，否则整批零写入；运行时不得执行历史不可用目的地，应提供明确失败信息并恢复自动行为。编辑其他活动不得被历史地点消失阻塞。

动作统一名称：`set_activity`(kind,expiresAt,projectId?)、`clear_activity`(kind?，省略清空活动)、`move_to`(destinationId,behavior?,expiresAt?)、`set_behavior`(behavior)、`return_home`(behavior?,expiresAt?)、`cancel`。CLI 中需要保存 presence 的动作必须给到期时间，默认行为stay；set_behavior需要已有presence。浏览器会话可省略有效期，直到取消/页面关闭。

运行时 `TownCharacters` 提供 `listCharacters()`、`listDestinations()`、`getCharacter(role)`、`execute(role,command)`、`getOperation(id)`。返回 `{ok:true,...}` 或 `{ok:false,error:{code,message}}`，失败无部分改写。execute 接收单个动作。操作状态区分 moving/completed/cancelled/failed；重复查询不推进动画。角色状态公开活动、当前位置、目的地和行为分开。图集、Canvas等内部对象不暴露在查询快照。

显式控制优先于自动活动/咖啡/骑乘位置，但不清空活动；无有效控制时继续旧自动行为。移动从当前实际位置沿路网进行，抵达后按stay/roam处理。新的移动替换旧任务并取消旧回执；取消撤销显式控制。动画暂停不推进；返回是去town-square。足迹继续只从实际moving姿态发射。

CLI `python3 scripts/character-control.py capabilities|destinations|inspect|plan|apply`，plan/apply 接收 `--github-id` 与 `--commands` JSON数组（或 `--commands-file`）。inspect按role只读；写入根据注册表绑定数字账号，拒绝越权角色和路径。plan返回计划，apply仅原子写本人一个状态文件；不自动提交/联网/发布。组合命令先整体校验再写，保留未涉及的合法有效数据。CLI输出结构化JSON并明确planned/written/error，不能返回arrived。

可信合并校验继续只读取base代码、本人单文件、作者权限、SHA、4096字节限制。新Python数据校验复用于CLI、合并与构建；公开构建校验所有已登记状态（允许缺失状态文件），CI覆盖新schema和脚本。

## Skill与验证

新增 `control-character`，覆盖自然语言到统一动作、先查人物/目的地、区分本地预览和公开意图、根据结果报告。update-member-status委托同一CLI；形象/足迹等创作Skill保留领域职责并从控制Skill导流。一个本地 `character-preview.html` 控制面板调用同一runtime API并显示回执，正式构建不包含该演示入口。

测试覆盖旧行为、状态与地点独立、未知目的地、命令替换/取消/到期、隐藏项目、暂停、路径连续性、批处理原子性/本人单文件、构建与合并验证一致。最终使用独立review、浏览器本地/正式构建预览和Skill实际案例测试。
