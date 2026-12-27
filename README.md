# 实验室小镇

独立的静态像素小镇。克隆仓库后打开 `site/index.html` 即可体验本地演示，也可以在仓库根目录运行 `python -m http.server 8000 --directory site`，访问 http://127.0.0.1:8000/。

## 世界地图

通过 HTTP 打开小镇，选择旅行角色，点击中央高塔或按 **M** 前往六个主题地区。点地标建筑查看图鉴，可在人物控制面板操作同一角色。详见[地图、内容来源和扩展方式](docs/world-atlas.md)。

- site/ 保存地图、素材、角色与活动演示。
- 地图编辑器的改动先保存在浏览器，导出的 JSON 可用于提交布局改动。
- 本地演示包含示例角色、项目、成果、资源分享和地图编辑。正式地图保留空农田、未挂果的果园、公共建筑和美术登记。工具链接、成员活动和成果都从签名快照读取。

## 人物能力与 Agent Skill

活动展示、游戏目的地和停留／闲逛可独立组合。Agent 使用 [control-character Skill](.agents/skills/control-character/SKILL.md)，例如“让我到图书馆写论文并闲逛两天，保留阅读状态，先本地预览”。正式入驻、换装和恢复版本用 Core 的 `moylab-avatar`，在工作台由本人确认。[签名快照](docs/public-pages.md#人物形象与撤回)经审核后才更新公开地图。成员无需克隆仓库或提交个人素材 PR。

- [本地人物控制面板](site/character-preview.html)：经上述 HTTP 服务打开，查询人物、移动、停留、返回和取消，查看当前页面的操作回执。
- [角色形态预览](site/appearance-preview.html) 可查看娘口三三和 Rhein 的站姿、坐姿与专属动作。
- [接口与扩展约定](docs/character-capabilities.md)：`TownCharacters` API、目的地注册与 CLI。运行 `python3 scripts/character-control.py capabilities` 或 `destinations` 发现能力和地点。
- CLI 的 `plan` / `apply` 用于本地预览。公开状态由本人在 Core 确认，统一通过签名快照更新。不要提交个人状态文件。

## 角色行走特效

小镇提供可注册的公共足迹引擎，内置蘑菇和星星。正式角色通过 `avatar.effects` 查看可选足迹，`avatar.effect_plan` 拟定修改。新增图案需同步 Core、快照校验器和前端效果目录，无需修改地图主循环。

- [双角色特效预览](site/effects-preview.html)：用本地 HTTP 服务打开，分别切换效果、行走、静止和入座。
- [制作与扩展接口](docs/footstep-effects.md)：效果定义、坐标、生命周期和启用方法。
- [create-footstep-effect Skill](.agents/skills/create-footstep-effect/SKILL.md)：对 Agent 说“使用 create-footstep-effect，给我的角色制作蓝色星星足迹，先预览”。

## GitHub Pages

正式站点独立运行，仅消费[签名公开数据](docs/public-pages.md)。首次切换可先合并代码。缺少签名快照时只运行验证，原站继续提供服务。核对并配置发布公钥，再由 Core 生成首份签名快照，单独提交数据 PR。可分批上线，首批至少一名已授权成员，每位入选成员的自定义图集都须随快照签名。工具可以暂为空。后续每批提交完整快照，清空业务数据也需保留公钥并提交零条目的签名快照。

在仓库的 Settings → Pages 将 Source 选为 GitHub Actions。合并到 `main` 后，工作流构建并发布正式地图。演示角色、控件和演示页面仅用于本地预览。运行 `python .github/build-pages.py <新目录>` 可生成离线预览，再用 HTTP 服务打开该目录。发布前按[首次发布检查](docs/public-pages.md#首次发布检查)核对主线历史和签名快照。

公开地图通过 [数据清单](docs/public-pages.md#静态模块) 读取成员、活动、论文、专利、项目、资源和工具。源码按 site 下的 assets、engine、characters、effects、modules 和 atlas 分区。只将构建输出部署到 Pages。
