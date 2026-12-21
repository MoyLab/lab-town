# 小镇公开数据

[GitHub Pages](https://moylab.github.io/lab-town/) 使用相对路径加载静态站点。业务数据来自 Core 单向发布的完整快照。站点不包含内网地址、Agent 配置、登录流程和业务写接口。即使内网关闭，上一次成功部署的内容仍可读取。

## 维护者切换清单

1. 在 Settings → Pages 选择 GitHub Actions。使用部署工作流，保护 main 和负责构建、验签的文件。不得将整个 `site/` 目录直接发布。
2. 首次切换前同管理员确认空站窗口。仅在尚未配置公钥且没有快照的首次部署，合并地图代码后先显示静态场景和建筑。现有昵称、状态和目录不自动迁入。核对 `data/manifest.json` 返回 HTTP 200，`version` 为 2，`sourceSha256` 为 null，七个模块均可加载且条目数为零。清单 404、结构不符或仍显示旧资料时停止首发。
3. 核对 Core 发布人员提供的 Ed25519 公钥。在仓库 Actions 变量中配置 `MOYLAB_PAGES_KEY`，格式为 SPKI DER 的单行标准 Base64。仓库只需要公钥，禁止在 PR 中附私钥、令牌和内网样例。随即安排首个独立签名快照 PR，此间暂停合并其他改动。配置公钥后，即使全空也必须提供签名文件。缺少公钥、有误的签名、未知字段和缺少对应签名成员的活动会阻止构建。
4. 数据 PR 的唯一改动应是 `public/snapshot.json`。核对摘要、有效期、更新及撤回范围，并向发布人员确认仍是最新批准版本。草稿分支已经公开。签名不能防止旧版重放，不合并过期草稿。变更验证器、工作流和数据的 PR 分开审阅。
5. 合并后核对部署结果和 `data/manifest.json` 中的 `sourceSha256`。撤回由 Core 重发全量快照。到期在构建和页面读取时过滤，已打开的页面可刷新。Git 历史、缓存和外部副本仍可能留存。

### 回退与撤回

发布工作流在部署前再次核对当前主分支提交。旧提交的重跑会停止，不能当作数据回滚。页面故障通过新代码 PR 修复，保留当前验签和已核实的快照。业务回滚由管理员在 Core 选择已核实版本，按当前有效授权重新生成、审核和签名，核对撤回项没有重新出现。若需撤回全部内容，保留公钥并发布签名的空快照，其 `sourceSha256` 仍为 64 位摘要。禁止删除公钥、绕过验证或直接恢复历史业务文件。

## v2 数据约定

验签入口为 [public_release.py](../.github/public_release.py)。输入是最多 1 MiB 的 JSON 对象，仅含 `data` 与 `signature`。将 `data` 按键排序、紧凑 UTF-8 编码，末尾加换行。对 ASCII 文本 `MoyLab/lab-town/public-v2`、换行和这些字节验证 Ed25519 签名。输出 `public.json` 只保留已验证且仍有效的业务字段。

| 字段 | 含义 |
|---|---|
| `version` | 整数 2 |
| `members[]` | 已同意公开的 `id`、`name`、`memberType` 和可选的 `avatar` |
| `entries[]` | `id`、`kind`、`title`、`url`、`expiresAt`。类型为 paper、patent、project 或 resource |
| `characters[]` | `id` 为 member- 加已同意公开的 GitHub 数字账号。仅有本次获准分享的 `activity` 和 `presence`，两者可分别为空 |
| `activity` | `kind` 和 `expiresAt`。仅展示读书、写作、项目或通用差旅状态 |
| `presence` | `regionId`、`placeId`、`behavior`、`expiresAt`。仅指游戏中的地点和停留或闲逛意图 |

所有时间均为 UTC 秒精度，以 Z 结尾。协议不含坐标、树位、动画和渲染引擎字段。二维地图通过 [modules/town-catalog.js](../site/modules/town-catalog.js) 分配建筑和果树，超出容量的记录仍可在地区图鉴中查阅。工具街建筑可以保留，只有快照中有效的已登记工具资源才启用链接。跨区意图显示为到访计划。三维客户端可读取同一份数据，自行选择布局。

美术登记只保留角色与图集映射。展示身份和昵称由本人在 Core 确认，未绑定图集时使用预设。禁止将私人资料加入登记表。角色的真实活动与业务条目均走内网 Core。`site/town-catalog.json` 和单个角色状态文件只供本地演示，构建不会将其复制到站点。新增业务能力先提供内网受限接口、Skill 和人工确认，再同步更新协议、验证器和渲染测试。

### 人物形象与撤回

成员在 Core 使用 `moylab-avatar` 选择预设、提交图集或更换足迹。新成员无需提交代码 PR。只有获准展示的成员才进入快照，私有套装名、文件路径、审核记录和历史版本均不出站。签名分支一经推送即可被访问，PNG 的 Base64 文本也属于公开内容。

[形象校验器](../.github/avatar_release.py) 只接受以下四个字段齐全的 `avatar` 对象。

| 字段 | 范围 |
|---|---|
| `sprite` | 整数 0–3，作为预设或自定义图片不可用时的备用形象 |
| `effect` | `none`、`mushrooms`、`stars` |
| `route` | `default`、`town-roam` |
| `png` | 预设用 null。自定义图集使用标准 Base64 编码，解码后最多 256 KiB |

图集必须已由 Core 规范化为 192 × 320、8 位 RGBA 非隔行 PNG。只允许 IHDR、单个 IDAT 和 IEND，每行滤波方式为 0。全透明像素的 RGB 为零，前 13 格各有透明区域和角色像素，末两格全透明。快照超限时停止发布，不能截断。升级时先合并支持此格式的构建器，再发带形象的快照。

构建器只复制当前快照需要的素材。未提供 `avatar` 的旧资料按数字账号匹配已审核的本地图集，未匹配时使用默认预设。显式 `png: null` 始终切回预设，即使仓库还留有旧图。撤回图集但保留人物时，Core 必须显式提供预设选项，回滚时也需检查，避免重新展示旧图。专属动作仅随匹配的原角色图集发布。撤回整个人物会使下一份站点构建省略该角色的所有素材。

客户端所用的 `data/members.json` 和 `public.json` 将 `avatar.png` 替换为 `avatar.sha256`（PNG 字节摘要，预设为 null）。文件名由受审核的角色绑定决定。浏览器比对本次角色登记和成员模块，用版本化 URL 获取图集，核对摘要后再解码。图集加载失败时使用预设。`sourceSha256` 始终覆盖含原始图片的整份签名数据。

## 静态模块

公开仓库只接收一份签名输入。构建时生成 `data/manifest.json` 和七个模块 `members.json`、`activities.json`、`papers.json`、`patents.json`、`projects.json`、`resources.json`、`tools.json`。文件均相对于站点入口，支持 GitHub Pages 子路径。`sourceSha256` 对应签名内层数据的摘要，未签名的空站为 null。每个模块另有条目数和过滤过期项后的文件摘要。浏览器使用模块摘要作为缓存版本，校验后一次装载。某个模块缺失、损坏或与清单不一致时，公开业务内容整体留空，避免混用版本。兼容用的 `public.json` 来自同一快照。

新增模块时同步修改 Core 的公开投影和差异统计、这里的字段验证与分组、前端加载器和两端测试。仓库管理员应要求主分支通过独立评审与 validate 检查。数据 PR 只能变更 `public/snapshot.json`，额外文件会被拒绝。

## 本地验证

在仓库根目录执行以下命令。测试使用临时密钥，不需要接入 Core。构建含快照的版本时需事先从可信设置中获取公钥，禁止从待验证的 PR 获取。

```sh
node --test
python3 -B -m unittest discover -s tests -p 'test_*.py'
python3 -B .github/build-pages.py _site
python3 -m http.server 8000 --bind 127.0.0.1 --directory _site
```

目标目录必须尚不存在。检查浏览器仅请求相对路径的公开文件，失败时业务内容留空。
