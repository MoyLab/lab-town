# 制作小镇行走特效

每个成员通过 `footstepEffect` 选择效果。引擎不绑定角色昵称或 GitHub 账号；Mario 使用的 `mushrooms` 是效果目录中的一个注册项。

![双角色行走特效预览](previews/footstep-studio.png)

## 文件与职责

| 文件 | 职责 |
|---|---|
| `site/effects/member-effects.js` | 公共引擎 `TownFootsteps`：登记效果、按脚步生成粒子、淡入淡出、清理及数量限制 |
| `site/effects/footstep-effects.js` | 效果目录：注册 `mushrooms`、`stars` 和后续新效果 |
| `site/member-status/roster.json` | 在成员自己的条目中选择效果 ID |
| `site/effects-preview.html` | 双角色预览，自动列出所有注册效果；不修改登记表，不进入正式 Pages 构建 |
| `.agents/skills/create-footstep-effect/SKILL.md` | 供 Agent 制作、修改和启用效果的工作流程 |

通常新增一种足迹只需在效果目录中追加一次注册、添加行为验证，并在需要启用时更新本人成员条目。地图主循环、角色图集和公共引擎无需修改。

## 注册接口

页面按 `effects/member-effects.js` → `effects/footstep-effects.js` → `engine/town-map.js` 的顺序加载。效果目录的 IIFE 参数 `effects` 指向公共 API。

```js
effects.register("effect-id", {
  label: "预览菜单中的名称",
  variants: 3,
  life: [1.6, 2.4],
  spacing: 8,
  minInterval: 0.18,
  draw(context, particle, age, progress) {
    // 在 particle.x、particle.y 附近绘制本帧图案。
  },
});
```

- `id`：小写字母开头，由小写字母、数字和单个连字符组成，不能重复；与登记表中的值完全一致。
- `variants`：不同样式的数量，正整数；引擎在生成时选择 `particle.variant`。
- `life`：粒子寿命的最小、最大秒数，均为有限正数，最小值不大于最大值。
- `spacing`：两次足迹之间的最小移动距离，单位为地图像素，默认 8。
- `minInterval`：两次生成之间的最短秒数，默认 0.18。
- `draw`：仅绘制一个粒子。`age` 为已存在秒数，`progress` 为 0–1 的寿命进度。

每个粒子有 `effect`、`role`、`x`、`y`、`born`、`life`、`variant`、`seed`。其中 `x/y` 已经是地图像素，**不要再次乘 16**。角色位置 `pose.x/y` 则仍然使用 16 像素地图格。脚底锚点在粒子位置附近；图案通常画在其上方，普通图案建议约 6–14 像素，避免遮住角色和名字。

在生成时随机、在绘制时保持稳定：根据 `variant` 和 `seed` 选择颜色或角度，通过 `age/progress` 动画；不要在每一帧的 `draw` 中调用 `Math.random()`，否则图案会闪烁。

公共引擎在每个粒子绘制前后保存并恢复画布状态，并已应用淡入淡出透明度。需要更透明时乘上当前 `globalAlpha`，不要覆盖它。绘制回调不修改成员、其他粒子或全局状态；不要在里面启动计时器、请求网络或加载图片。回调异常会使该效果在当前页面停用，其他效果仍可绘制；开发时修复控制台中的异常后刷新页面重试。

## 引擎接口

```js
const trail = TownFootsteps.create();
const particles = trail.update([{member, pose}], timeInSeconds);
TownFootsteps.draw(context, particles, timeInSeconds);
const choices = TownFootsteps.list(); // [{id, label}, ...]
```

`member` 需要稳定的 `role` 和可选的 `footstepEffect`；`pose` 包含 `x/y`、`moving` 和 `direction`。引擎只在地面行走时生成足迹，静止、骑乘、未选择或未知效果都不会生成。已有粒子保留原效果并自然淡出，换效果不会改变旧粒子的样式。每个成员最多 16 个粒子，所有成员合计最多 64 个；重新开始动画时回退的时钟会清理旧粒子。

Node 测试可以使用同一 API：

```js
const effects = require('../site/effects/member-effects.js');
require('../site/effects/footstep-effects.js');
const trail = effects.create(() => 0.5);
```

## 添加与启用

1. 从现有蘑菇、星星效果或 [花瓣示例](../.agents/skills/create-footstep-effect/assets/petals.js) 开始。把新的 `effects.register(...)` 放入效果目录的 IIFE 内，使用唯一 ID；不同风格追加新 ID，共享效果的修改会影响所有使用者。
2. 使用本地 HTTP 服务打开 `effects-preview.html`。新注册项自动出现在菜单中，可在不同角色上分别选择，检查方向、停走、入座和同时绘制。
3. 正式启用需在 Core 的可用选项和公开快照校验器同步登记新 ID。成员在 `moylab-avatar` 中调用 `avatar.effects` 和 `avatar.effect_plan` 选择已支持的效果，关闭时传 `none`，由本人确认。
4. 运行 `node --test`，再运行 `python3 .github/build-pages.py <新的输出目录>`；同时检查本地预览和正式地图构建。验证新效果与另一种效果并存、停止后清理、无画布状态泄漏，查看浏览器控制台。
5. 通过维护者审核的 PR 发布。效果代码和角色登记不携带活动数据。真实活动由内网统一发布。

不想手动写代码时，可以对支持仓库技能的 Agent 说：

> 使用 create-footstep-effect，给我的角色制作蓝色星星足迹，先给我预览。
