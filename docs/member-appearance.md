# 角色形象与浏览器预览

成员绑定继续使用 `site/member-status/roster.json` 的 GitHub 数字用户 ID。
`role` 决定 `site/member-characters/<role>.png` 路径，标准图集仍为 192×320、三列五行、每格 64×64；第五行只有第一格为坐姿。

## 可选登记字段

| 字段 | 作用 |
| --- | --- |
| `characterScale` | 角色绘制比例，允许 0.25–2 的有限数字；缺省或非法值使用 1。以脚底或座位锚点缩放，昵称字号保持不变。 |
| `poseControls` | `true` 时显示正常活动、四方向站立及坐姿的浏览器预览菜单。 |
| `animationSet` | 当前支持 `calico`，启用三花猫的奶茶与睡觉动作，同时启用基础形态菜单。 |

`calico` 使用两张附加图集：

- `<role>-tea.png`：正方形透明 PNG，4 列×4 行；每行 4 帧，依次是捧杯喝奶茶、奶茶干杯、抱杯躺平、背奶茶出发。
- `<role>-sleep.png`：正方形透明 PNG，2 列×2 行；按阅读顺序组成 4 帧趴睡呼吸循环。

允许均分后为小数的源图坐标。附加图集缺失、解码失败或非正方形时，只禁用相应动作；基础角色仍可加载。基础图集不合格时沿用原有预设回退机制。

## 行为与边界

形态菜单和地图中的动作演示只保存在当前浏览器内存中，刷新后回到正常活动。它们不会写入成员状态、修改远端数据或增加 `sleep` 等新的活动类型。正常活动仍由原有学习、写作、项目、差旅状态及路线决定。

在形态预览期间展示指定动作和站位；选择“正常活动”后恢复原有路线与状态。昵称保持清晰；角色及其附属绘制按角色独立比例缩放。老成员未设置新字段时保留原显示行为。

## 本次角色

| GitHub 账号 | 数字 ID / role | 昵称 | 身份 | 素材 |
| --- | --- | --- | --- | --- |
| suki1i | 334454412 / member-334454412 | 娘口三三 | student | 标准图集、奶茶图集、趴睡图集；比例 2/3 |
| RheinXenon | 53003663 / member-53003663 | Rhein | student | 琪露诺标准图集；比例 1 |

## 审核预览和验证

在仓库根目录启动 `python -m http.server 8000 --bind 127.0.0.1 --directory site`，访问 `/character-preview.html`。该页面直接嵌入正式 `index.html`，使用真实登记、加载与渲染流程；独立动作菜单可双向同步。

`character-preview.html`、`character-preview.js` 和旧本地演示、备份、生成源图与提示词不会进入 Pages 发布产物。

验证命令：

```text
node --test tests/member-appearance.test.cjs
python -B tests/test_public_build.py
python -B .github/build-pages.py <新的输出目录>
```

美术审核应检查正常活动、四个方向、坐姿、奶茶和睡觉循环，以及昵称、脚底和座位锚点。此次不修改建筑、道路、原有成员绑定及其活动记录。
