---
name: create-footstep-effect
description: Use when a lab-town member wants a walking trail, footstep particles, 行走特效 or 脚下特效, or wants to change or disable an existing trail. Not for character sprites, movement routes, or activity status updates.
---

# 制作行走特效

为实验室小镇制作可复用的像素足迹，或为成员选择已有足迹。效果定义与角色绑定分开，先在本地预览；公共引擎负责粒子的生成和生命周期。

## 选择已有足迹

优先使用 Core 的 `moylab-avatar`。按[角色前置检查](../../../docs/town-skill-data.md#角色前置检查)核对授权，用 `avatar.get`、`avatar.effects` 读取当前版本和选项。已有套装仅改足迹用 `avatar.effect_plan`，关闭时指定 `none`。首次创建时将足迹并入 `avatar.create_plan`。交本人核对并确认，勿修改个人登记文件。

## 制作新的公共效果

1. 读取仓库 `AGENTS.md`、[接口约定](../../../docs/footstep-effects.md)、`site/effects/member-effects.js` 和 `site/effects/footstep-effects.js`，确认当前接口已存在，再选择实现方式。单纯改角色形象使用 [create-character](../create-character/SKILL.md) / [edit-character](../edit-character/SKILL.md)；日常移动、停留、闲逛或活动展示使用 [control-character](../control-character/SKILL.md)，不改公共足迹引擎。
2. 沿用成员已给出的形状、配色和动态偏好。已有合适效果时直接复用 ID；新的外观在效果目录中追加一个唯一 ID。需要修改共享效果时，先确认用户要影响所有使用者还是只制作个人变体。
3. 将 `effects.register(id, definition)` 加入 `site/effects/footstep-effects.js` 的 IIFE 内。普通小图案用 Canvas 像素绘制；可参考 [花瓣示例](assets/petals.js)。新增图案通常不需要改公共引擎、地图主循环、HTML 加载顺序或角色图集。
4. 用 HTTP 服务打开 `site/effects-preview.html`。预览菜单由注册表自动生成；使用两个匿名角色比较新效果和另一种效果，检查四个方向、移动、静止、入座及关闭。制作公共模板或匿名预览不需要成员账号。
5. 新 ID 只有同时登记在 Core 的受限选项、签名校验器和前端效果目录后，才可用于正式人物。公开仓库只提交共享的效果代码和测试，缺少相应权限时先交付本地预览。
6. 增加能证明新效果行为的测试；执行 `node --test` 和 `python3 .github/build-pages.py <新的输出目录>`。核对正式构建加载效果目录、角色仍可移动、两种效果同时工作、停止后粒子消失、浏览器没有绘制异常。纯复用已有效果时不为配置重复编写测试，但应检查实际角色预览。
7. 交付效果 ID、预览、修改文件和验证结果，明确本地完成还是已发布。用户已授权推送和建 PR 时沿用授权；未授权时在效果可预览后再询问。公共效果代码和角色登记需要维护者审核，不携带用户活动。

## 绘制要点

- `particle.x/y` 已是地图像素；角色 `pose.x/y` 才是 16 像素地图格。不要再乘 16，也不要混用浏览器屏幕坐标。
- 每帧 `draw(context, particle, age, progress)` 只绘制本粒子。用生成时的 `variant/seed` 保持样式稳定，用 `age/progress` 做动画，不在绘制时反复随机。
- 引擎已处理淡入淡出和画布恢复。需要额外透明度时乘上已有 `globalAlpha`；回调不改成员、其他粒子或全局状态，不启动计时器和网络请求。
- 保持图案接近脚底、避免覆盖昵称。停走和骑乘行为、密度、清理和数量上限由引擎统一管理，不另写一套动画循环。
- 未知效果 ID 会被忽略。出现“没有足迹”时核对 ID 拼写、目录注册、脚本加载顺序和 `pose.moving`，先查看控制台，不靠改地图主循环补救。
