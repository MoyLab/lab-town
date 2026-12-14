# 实验室小镇

独立的静态像素小镇。克隆仓库后打开 `site/index.html` 即可体验本地演示，也可以在仓库根目录运行 `python -m http.server 8000 --directory site`，访问 http://127.0.0.1:8000/。

- site/ 保存地图、素材、角色与活动演示。
- 地图编辑器的改动先保存在浏览器，导出的 JSON 可用于提交布局改动。
- 本地演示包含示例角色、项目、成果、资源分享和地图编辑。正式地图保留空农田、未挂果的果园、公共建筑和工具链接，成员状态从公开数据读取。

## 角色行走特效

小镇提供可注册的公共足迹引擎，内置蘑菇和星星。成员通过登记表中的 `footstepEffect` 选择效果，默认关闭；新增图案无需修改地图主循环。

- [双角色特效预览](site/effects-preview.html)：用本地 HTTP 服务打开，分别切换效果、行走、静止和入座。
- [制作与扩展接口](docs/footstep-effects.md)：效果定义、坐标、生命周期和启用方法。
- [create-footstep-effect Skill](.agents/skills/create-footstep-effect/SKILL.md)：对 Agent 说“使用 create-footstep-effect，给我的角色制作蓝色星星足迹，先预览”。

## GitHub Pages

在仓库的 Settings → Pages 将 Source 选为 GitHub Actions。合并到 `main` 后，工作流构建并发布正式地图。演示角色、控件和演示页面仅用于本地预览。要在本地检查与公开站点一致的版本，可运行 `python .github/build-pages.py <新目录>`，再用 HTTP 服务打开该目录。
