# 「钓鱼大冒险」美术资产清单与命名验收表（ART ASSET MANIFEST）

> **说明**：本清单用于 **Codex（美术策划 / image 2.5 / Blender）** 与 **程序端（Three.js）** 严格对齐文件名、路径、尺寸和状态。
> 前端可按表中路径引用文件。`[x]` 表示对应文件已交付并通过技术检查。项目方已于 2026-11-26 确认第一批美术全部通过，以[居民三视图与立绘](../art_pipeline/staging/batch01/review/角色评审.jpg)和[渔具原图与 64 px 小样](../art_pipeline/staging/batch01/review/渔具评审.jpg)作为全项目画风、配色、水粉笔触、透明边缘及缩略辨识度的基准。

---

## 一、核心角色与 NPC（共 5 位）

| ID | 角色名称 | 游戏定位 | 概念三视图路径 (`art_pipeline/concepts/...`) | 2D 对话立绘目录 (`public/assets/portraits/...`) | 3D 模型路径 (`public/assets/models/characters/...`) | 状态 |
|---|---|---|---|---|---|---|
| `player` | 草帽垂钓者（主角） | 划船/走路/钓鱼主角 | `characters/player_turnaround.png` | `player/neutral.png`, `happy.png`, `surprised.png` | `player.glb` | 三视图 `[x]` · 立绘 `[x]` · GLB `[x]` |
| `dog` | 伴游小狗（渔夫伙伴） | 伴游/上岸跟宠/起鱼欢呼 | `characters/dog_turnaround.png` | `dog/happy.png`, `excited.png` | `dog.glb` | 三视图 `[x]` · 立绘 `[x]` · GLB `[x]` |
| `npc_market` | 渔市老板娘（阿莲） | 红白条纹摊位：收鱼/鱼讯/悬赏 | `npcs/npc_market_turnaround.png` | `npc_market/neutral.png`, `happy.png`, `surprised.png` | `npc_market.glb` | 三视图 `[x]` · 立绘 `[x]` · GLB `[x]` |
| `npc_artisan` | 渔具工匠（老周） | 小镇木屋工坊：卖竿/买饵/炼竿 | `npcs/npc_artisan_turnaround.png` | `npc_artisan/neutral.png`, `happy.png`, `thinking.png` | `npc_artisan.glb` | 三视图 `[x]` · 立绘 `[x]` · GLB `[x]` |
| `npc_lighthouse` | 灯塔守望者（海伯） | 东侧红白灯塔：天气潮汐/巨物传说 | `npcs/npc_lighthouse_turnaround.png` | `npc_lighthouse/neutral.png`, `happy.png`, `mysterious.png` | `npc_lighthouse.glb` | 三视图 `[x]` · 立绘 `[x]` · GLB `[x]` |

### 3D 角色标准规格（Blender 导出 `.glb` 必守规范）
- **坐标系与朝向**：`+Y` 向上，人物正面朝 `+Z`（或 `-Z` 并在日志注明），原点 `(0, 0, 0)` 位于**双脚脚底中心**。
- **比例尺寸**（严格匹配当前 2.58m 长的木船与小镇房屋）：
  - 主角 / 成年 NPC 身高：**`1.15m ~ 1.35m`**（3～3.5 头身绘本微缩比例）
  - 伴游小狗身长：**`0.65m`**，肩高 **`0.38m`**
- **面数预算**：角色 **`1,500 ~ 4,500` 三角面**；道具 **`500 ~ 2,000` 三角面**。
- **材质规范**：手绘哑光水粉质感（`Roughness = 0.72 ~ 0.90`，`Metalness = 0.0 ~ 0.05`），单张 `1024×1024` BaseColor 贴图（PNG/WebP），避免写实镜面油光。
- **角色 BaseColor 烘焙**：保留均匀的水粉手绘色与褶缝处轻度 AO，去除固定方向的强高光和投影。Three.js 的实时太阳光负责角色的方向性明暗。
- **标准动画 Clip 命名**（打包在 `.glb` 中，供 Three.js `AnimationMixer` 调用）：
  - 主角：`Idle`、`Walk`、`Sit_Row`、`Fish_Cast`、`Fish_Idle`、`Fish_Bite`、`Fish_Catch`
  - NPC：`Idle`、`Walk`、`Wave`、`Talk`
  - 小狗：`Idle`、`Swim`、`Run`、`Happy`

---

## 二、25 种水域生物手绘水彩图鉴卡（`public/assets/icons/fish/<id>.png`）

> 鱼卡统一为 `512×512` 透明 PNG，一张一个物种，完整侧面、头朝画面左侧，鳍、触腕和尾端均留出安全边距。配色和体型取自 `src/fishCatalog.js`。鱿鱼以眼和腕部辨别头端，虾以眼和额剑辨别头端。

| 分类 | 精确文件名 (`public/assets/icons/fish/`) | 中文名 | 体型 | 状态 |
|---|---|---|---|---|
| 大型远洋鱼 | `yellowfin_tuna.png` | 黄鳍金枪鱼 | 巨型 | `[x]` |
| 大型远洋鱼 | `seabass.png` | 海鲈鱼 | 大型 | `[x]` |
| 大型远洋鱼 | `yellowtail.png` | 鰤鱼 | 大型 | `[x]` |
| 大型远洋鱼 | `kingfish.png` | 黄尾鰤 | 大型 | `[x]` |
| 大型远洋鱼 | `spanish_mackerel.png` | 马鲛鱼 | 大型 | `[x]` |
| 礁石鱼类 | `red_sea_bream.png` | 真鲷 | 大型 | `[x]` |
| 礁石鱼类 | `black_sea_bream.png` | 黑鲷 | 中大型 | `[x]` |
| 礁石鱼类 | `rockfish.png` | 眼张鱼 | 中型 | `[x]` |
| 礁石鱼类 | `chicken_grunt.png` | 伊佐木 | 中型 | `[x]` |
| 礁石鱼类 | `star_snapper.png` | 星笛鲷 | 中大型 | `[x]` |
| 群游鱼类 | `mackerel.png` | 青花鲭鱼 | 中型 | `[x]` |
| 群游鱼类 | `horse_mackerel.png` | 竹荚鱼 | 小型 | `[x]` |
| 群游鱼类 | `anchovy.png` | 银鳀鱼群 | 迷你 | `[x]` |
| 奇特鱼类 | `cutlassfish.png` | 银带鱼 | 细长大型 | `[x]` |
| 奇特鱼类 | `barracuda.png` | 尖嘴梭鱼 | 中大型 | `[x]` |
| 底栖生物 | `scorpionfish.png` | 石狗公 | 中型 | `[x]` |
| 底栖生物 | `flathead.png` | 沙鲬 | 中大型 | `[x]` |
| 彩绘淡水鱼 | `stillwater_koi.png` | 静水锦鲤 | 中型 | `[x]` |
| 彩绘淡水鱼 | `cardinal_tetra.png` | 宝莲灯鱼 | 迷你 | `[x]` |
| 彩绘淡水鱼 | `blue_diamond_discus.png` | 蓝钻七彩神仙 | 中型 | `[x]` |
| 彩绘淡水鱼 | `red_turquoise_discus.png` | 红松石七彩神仙 | 中型 | `[x]` |
| 彩绘淡水鱼 | `pale_chub.png` | 宽鳍鱲（婚姻色） | 小型 | `[x]` |
| 头足与虾类 | `bigfin_reef_squid.png` | 软丝鱿鱼 | 中大型 | `[x]` |
| 头足与虾类 | `golden_cuttlefish.png` | 金乌贼 | 中型 | `[x]` |
| 头足与虾类 | `red_bee_shrimp.png` | 水晶红白虾 | 迷你 | `[x]` |

---

## 三、渔具与核心 UI 图标（`public/assets/icons/`）

| 目录 | 精确文件名 | 名称 | 用途 | 状态 |
|---|---|---|---|---|
| `icons/rods/` | `rod_bamboo.png` | 初始竹竿 | 起始装备 | `[x]` |
| `icons/rods/` | `rod_maple.png` | 枫木溪流竿 | 淡水/礁石进阶 | `[x]` |
| `icons/rods/` | `rod_ocean.png` | 远洋海钓竿 | 挑战金枪鱼/鰤鱼 | `[x]` |
| `icons/rods/` | `rod_starlight.png` | 静水秘制竿 | 稀有鱼/放生回响加成 | `[x]` |
| `icons/baits/` | `bait_dough.png` | 面团香饵 | 吸引淡水/锦鲤/小鱼 | `[x]` |
| `icons/baits/` | `bait_shrimp.png` | 鲜甜虾仁 | 吸引礁石鱼/底栖鱼/乌贼 | `[x]` |
| `icons/baits/` | `bait_lure.png` | 彩绘拟饵 | 吸引远洋掠食鱼/金枪鱼 | `[x]` |
| `icons/baits/` | `bait_glow.png` | 夜光诱饵 | 日落/深水吸引带鱼与稀有种 | `[x]` |
| `icons/ui/` | `coin.png` | 渔村贝币 | 商店货币 | `[x]` |
| `icons/ui/` | `echo_leaf.png` | 放生回响徽章 | 放生灵气值图标 | `[x]` |
| `icons/ui/` | `basket.png` | 随身鱼护 | 背包按钮 | `[x]` |
| `icons/ui/` | `bobber.png` | 红白浮标 | 钓鱼状态提示 | `[x]` |

---

## 四、可无缝开关门进出的房屋与室内 Blender `.glb` 节点规范（`public/assets/models/environment/`）

> 本项目房屋采用 **大世界 1:1 无缝开关门进出（非黑屏传送）** 架构：玩家靠近按 `E` 推开铰链木门，直接走入屋内时，屋顶与南侧前墙上半部自动平滑渐隐，露出温馨室内与可交互家具（家用大鱼缸、木床、工作台等）。Codex 后续在 Blender 制作房屋室内 `.glb` 时，请严格遵守以下尺寸与节点分组名称，前端将自动绑定门铰链动画与进屋渐隐：

| 精确文件名 (`public/assets/models/environment/`) | 建筑名称 | 占地尺寸 (`宽 X × 深 Z × 墙高 Y`) | 门洞位置 (`+Z` 朝前) | 室内核心交互家具 | 状态 |
|---|---|---|---|---|---|
| `house_player.glb` | 玩家自家临水红顶小屋 | `4.20m × 3.40m × 1.92m` | 门宽 `0.94m × 高 1.24m`，中心 `X = -0.68m` | 后右墙大生态鱼缸（`1.82m` 宽）、后左墙木床、圆地毯、台灯 | `[x]` |
| `house_artisan.glb` | 老周渔具工坊 | `3.55m × 2.90m × 1.82m` | 门宽 `0.94m × 高 1.24m`，中心 `X = 0.00m` | 后墙制竿工作台、左侧 4 支鱼竿陈列架、线轴、木箱 | `[x]` |
| `house_neighbor_east.glb` | 东岸木屋 | `3.25m × 2.75m × 1.76m` | 门宽 `0.94m × 高 1.24m`，中心 `X = 0.00m` | 圆桌、木凳、茶壶、书架、编织地毯 | `[x]` |

### Blender 场景层级与材质硬标准（用于无缝门与屋顶渐隐）
1. **坐标与朝向**：`+Y` 向上，大门正面朝 `+Z`，原点 `(0, 0, 0)` 位于建筑底面中心，室内地板顶面高度 `Y = +0.14m`，墙体厚度 `0.16m`。
2. **强制子节点命名**（Three.js 加载后按节点名自动绑定逻辑）：
   - `Exterior_Shell`：石质地基、后墙、左右侧墙、门框与门槛、前墙底部 `0.36m` 矮裙墙（进屋后保持常显）。
   - `Roof_Cutaway`：屋顶、脊梁、老虎窗、烟囱、前廊雨棚，以及前墙（`+Z`）高度 `0.36m` 以上的上半墙体与前窗（玩家进屋时整体平滑渐隐，不遮挡室内与鱼缸视线）。
   - `Door_Hinge`：空物体枢轴放在**门洞左侧门框铰链处**，门扇挂在其下向 `+X` 延伸；程序通过绕 `Y` 轴旋转 `0° → -104°` 实现平滑推开（不占室内家具空间）。
   - `Interior_Floor` & `Interior_Props`：室内木地板、地毯、床、鱼缸柜、工作台等家具摆件。
   - 空锚点（Empty）：`Anchor_Aquarium`（鱼缸中心）、`Anchor_Bed`（床交互点）、`Anchor_Workbench`（工作台交互点）。
3. **面数与贴图**：单栋含室内控制在 `3,000 ~ 7,500 tris`，沿用哑光水粉手绘感（`Roughness = 0.78 ~ 0.90`，`Metalness = 0.0`），避免硬方向高光烘焙。

## 五、环境概念分镜

- [x] [泻湖渔村的一天](../art_pipeline/concepts/storyboards/stillwater_fishing_village_storyboard.png) · 1672 × 941 PNG，四格水粉概念图，覆盖山坡、船头、鱼市和栈桥四个机位。
- [x] [泻湖岸树设定板](../art_pipeline/concepts/storyboards/lagoon_tree_studies.png) · 风剪岸松、尖顶冷杉和桤木的主稿、树形小稿与枝叶细节。
- [x] [三种岸树的可编辑白模](../art_pipeline/blender/lagoon_tree_whitebox.blend) → 已由 Blender 5.3 轻量化、深根裙防悬空与水粉 AO 烘焙为正式游戏资产：`public/assets/models/environment/tree_pine.glb`（3,849 tris）、`tree_fir.glb`（3,119 tris）、`tree_alder.glb`（3,398 tris），全图 GPU 实例化接入。
- [x] [渔村背山设定板](../art_pipeline/concepts/storyboards/lagoon_mountain_studies.png)与[可编辑山体白模](../art_pipeline/blender/lagoon_mountain_whitebox.blend) → 已精修为正式游戏资产：`public/assets/models/environment/backdrop_mountain.glb`（10,800 tris / 2048px 手绘草岩 AO 贴图），无缝接入后山远景天际线。
- [x] 海岸礁石与苔藓小岛套装 · [设定板](../art_pipeline/concepts/storyboards/lagoon_rocks_islets_studies.png) · [白模工程](../art_pipeline/blender/lagoon_rocks_islets_whitebox.blend) → 已由 Blender 5.3 重塑斜向花岗岩块面、贴合式厚苔藓草毯、深 `-3.6m` 水下岩裙与水粉 AO 烘焙为 4 套正式游戏资产：`public/assets/models/environment/rock_shore_wide.glb`（1,850 tris / 215 KB）、`rock_cliff_crag.glb`（2,100 tris / 229 KB）、`islet_plateau.glb`（3,450 tris / 577 KB）、`islet_peak.glb`（3,699 tris / 679 KB），全图 5 Draw Call GPU 实例化接入。 · [四视角棚拍验收板](../art_pipeline/staging/rocks_islets_v1/ROCKS_ISLETS_V1_AUDIT_BOARD.png)

## 六、最终美术补完包（已由 Blender 5.3 水粉+AO 烘焙并全量实机上线 v1.1.0）

- [x] 主角木划艇 · `public/assets/models/props/rowboat_v1.glb`（5,450 tris / 1,216 KB / 2048px 水粉+AO，双桨独立桨锁枢轴 + 船头暖光提灯）。[分镜](../art_pipeline/concepts/storyboards/lagoon_rowboat_studies.png) · [白模](../art_pipeline/blender/lagoon_rowboat_whitebox.blend) · [棚拍验收板](../art_pipeline/staging/rowboat_v1/ROWBOAT_V1_AUDIT_BOARD.png)
- [x] 海滨灌木与码头道具 · 6 件全量 GPU 实例化上线：`prop_hydrangea_bush.glb`（1,780 tris）、`prop_coastal_shrub.glb`（1,160 tris）、`prop_pier_crate.glb`（1,464 tris）、`prop_dock_barrel.glb`（3,032 tris，3 层螺旋粗缆绳）、`prop_harbor_lantern.glb`（960 tris，含独立发光灯罩）、`prop_promenade_bench.glb`（848 tris）。[分镜](../art_pipeline/concepts/storyboards/lagoon_village_props_studies.png) · [白模](../art_pipeline/blender/lagoon_village_props_whitebox.blend) · [棚拍验收板](../art_pipeline/staging/village_props_v1/PROPS_V1_AUDIT_BOARD.png)
- [x] 山坡背景小屋 · 2 款共 5 栋全量替换上线：`public/assets/models/environment/house_hillside_dormer.glb`（3,116 tris / 1,401 KB）、`house_hillside_stonebase.glb`（2,996 tris / 1,368 KB），含 `-0.75m` 抗悬空石基与星夜发光窗格。[分镜](../art_pipeline/concepts/storyboards/lagoon_hillside_cottages_studies.png) · [白模](../art_pipeline/blender/lagoon_hillside_cottages_whitebox.blend) · [棚拍验收板](../art_pipeline/staging/hillside_cottages_v1/HILLSIDE_COTTAGES_V1_AUDIT_BOARD.png)
- [x] 水彩图鉴 · 新增 17 张 `512×512` 透明 RGBA PNG，全图鉴 **25/25** 正式上线。[第二批评审板](../art_pipeline/staging/fish_batch02/review.jpg)
- [逐网格回读记录](../art_pipeline/staging/final_art_pack/validation.md)

## 七、v2.0 静水群岛美术与地形交接

- [x] 三张概念分镜。[静水主岛鸟瞰](../art_pipeline/concepts/storyboards/stillwater_island_v2_mastermap.png) · [市集与民生建筑](../art_pipeline/concepts/storyboards/stillwater_town_market_studies.png) · [东港工业与商船](../art_pipeline/concepts/storyboards/stillwater_harbor_industry_studies.png)
- [x] 完整主岛（**已于 `v2.0.0-alpha.1` 里程碑 1 实机上线**）。陆地约 219.80 × 178.94 m，另有三座资源礁岛，并提取运行时无损 16-bit 二进制高程与非预乘 4 通道线性遮罩。统一采用 360 × 360 m 的 Three.js 平面坐标。[16-bit 高程](../public/assets/world/island_heightmap_512.png) · [RGBA 遮罩](../public/assets/world/island_splatmap_512.png) · [运行时高程 BIN](../public/assets/world/island_heightmap_512.bin) · [运行时遮罩 BIN](../public/assets/world/island_splatmap_512.bin) · [坐标清册](../public/assets/world/island_lots_v2.json) · [Blender 工程](../art_pipeline/blender/stillwater_island_v2_terrain.blend) · [四视角评审](../art_pipeline/staging/island_v2_terrain/review.jpg)
- [x] 镇区四大地标（**已于 `v2.0.0` 完成 Blender 5.3 Cycles 2048px 水粉+AO 烘焙并全量实机上线**）：`landmark_grand_market.glb`（4,496 tris / 1,651 KB）、`landmark_town_hall.glb`（4,168 tris / 1,620 KB）、`landmark_seaside_tavern.glb`（4,040 tris / 1,603 KB）、`landmark_windmill_mill.glb`（4,484 tris / 1,727 KB，保留独立旋转叶轮 `Windmill_Blades`）。[白模工程](../art_pipeline/blender/stillwater_town_civic_whitebox.blend) · [四视角水粉棚拍验收板](../art_pipeline/staging/town_civic_v2/TOWN_CIVIC_V2_AUDIT_BOARD.png)
- [x] 东港三工坊与双桅商船（**已于 `v2.0.0` 完成 Blender 5.3 Cycles 2048px 水粉+AO 烘焙并全量实机上线**）：`landmark_customs_wharf.glb`（3,948 tris / 1,393 KB）、`landmark_smokehouse_cannery.glb`（4,488 tris / 1,526 KB）、`landmark_shipyard_guild.glb`（4,464 tris / 1,412 KB）、`public/assets/models/props/prop_merchant_schooner.glb`（3,948 tris / 1,128 KB，保留独立帆面 `Ship_Sails`）。[白模工程](../art_pipeline/blender/stillwater_harbor_trade_whitebox.blend) · [四视角水粉棚拍验收板](../art_pipeline/staging/harbor_trade_v2/HARBOR_TRADE_V2_AUDIT_BOARD.png)
- [x] 十件商品图标均为 256 × 256 RGBA PNG，包含木料、海盐、烟熏鱼、海鲜罐头、面包、玻璃工具、船用帆索、海鲜浓汤、星露果酱和珍珠工艺品。群岛贸易海图为 1600 × 960 RGB PNG。[商品目录](../public/assets/icons/goods/) · [贸易海图](../public/assets/ui/archipelago_trade_map.png) · [2D 评审板](../art_pipeline/staging/economy_icons_v2/review.jpg)
- [逐网格、南湾衔接及二维文件校验](../art_pipeline/staging/island_v2/validation.md)

## 八、v2.1 经济与海运贸易美术

- [x] **标准商品图标 18/18**。本批补齐 `crop_wheat`、`crop_radish`、`crop_tomato`、`crop_moonberry`、`fresh_fish`、`cliff_ore`、`hemp_fiber`、`coral_spice`。全部新增图标为 256 × 256 透明 RGBA PNG，文件名对应《经济平衡设计》的商品 ID。评审板包含 64 px 实际尺寸预览。[成品目录](../public/assets/icons/goods/) · [评审板](../art_pipeline/staging/economy_trade_art_v21/goods/review.jpg)
- [x] **贸易港徽章 4 枚与自治宪章蜡封 4 枚**。港徽为 `stillwater`、`coral_port`、`whitecliff`、`royal_port`。蜡封为 `neutral`、`open_trade`、`guild_industry`、`civic_livelihood`。均为 256 × 256 透明 RGBA PNG。[港徽](../public/assets/icons/ports/) · [蜡封](../public/assets/icons/charters/) · [评审板](../art_pipeline/staging/economy_trade_art_v21/badges/review.jpg)
- [x] **镇区与东港 NPC 三视图 4 张、对话立绘 12 张**。三视图为 1536 × 1024 RGB PNG，半身立绘为 512 × 512 透明 RGBA PNG。[评审板](../art_pipeline/staging/economy_trade_art_v21/npcs/review.jpg)

  | 角色 | 三视图 | 立绘与表情 |
  |---|---|---|
  | 沈伯 `npc_exchange` | [正、侧、背](../art_pipeline/concepts/npcs/npc_exchange_turnaround.png) | [目录](../public/assets/portraits/npc_exchange/) · `neutral`、`happy`、`thinking` |
  | 梅姨 `npc_mayor` | [正、侧、背](../art_pipeline/concepts/npcs/npc_mayor_turnaround.png) | [目录](../public/assets/portraits/npc_mayor/) · `neutral`、`happy`、`surprised` |
  | 雷船长 `npc_harbormaster` | [正、侧、背](../art_pipeline/concepts/npcs/npc_harbormaster_turnaround.png) | [目录](../public/assets/portraits/npc_harbormaster/) · `neutral`、`happy`、`thinking` |
  | 小满 `npc_chef` | [正、侧、背](../art_pipeline/concepts/npcs/npc_chef_turnaround.png) | [目录](../public/assets/portraits/npc_chef/) · `neutral`、`happy`、`surprised` |

- [x] **空地工坊设定板、Blender 白模与 v2.2 烘焙精模（已于 `v2.2.0` 全量实机上线）**。四个独立 Collection 已通过 Blender 5.3 Cycles 2048px 水粉+AO 烘焙与四视角棚拍验收（全部 `non_mani = 0`，独立发光 `Window_Glass` 与 `-0.75m` 深石基），玩家动工兴建即可实时替换岛上 4 块围栏空地。[工坊设定板](../art_pipeline/concepts/storyboards/stillwater_vacant_workshops_studies.png) · [白模工程](../art_pipeline/blender/stillwater_vacant_workshops_whitebox.blend) · [四视角水粉棚拍验收板](../art_pipeline/staging/vacant_workshops_v2/VACANT_WORKSHOPS_V2_AUDIT_BOARD.png) · [校验与地块尺寸](../art_pipeline/staging/vacant_workshops_v2/validation.md)

  | 实机 GLB (`public/assets/models/environment/`) | 对应地块 | 占地 | 三角面 | 体积 |
  |---|---|---|---:|---:|
  | `workshop_timber_salt.glb`（林盐资源扩建站） | `vacant_east` | 7.20 × 5.80 m | 4,486 | 1,444 KB |
  | `workshop_artisan_bakery.glb`（西谷海风烘焙坊） | `vacant_farm` | 7.00 × 5.60 m | 4,392 | 1,541 KB |
  | `workshop_glass_pearl.glb`（玻璃与珍珠工坊） | `vacant_west` | 6.80 × 5.60 m | 4,496 | 1,479 KB |
  | `workshop_provision_depot.glb`（东港香料仓储栈） | `vacant_industry` | 7.40 × 5.80 m | 4,488 | 1,510 KB |

[v2.1/v2.2 四批美术总评审板](../art_pipeline/staging/economy_trade_art_v21/review.jpg)

## 九、v2.3.0 鲜活城镇、海滨料理与街区装扮（2026-11-30）

### 四位实景居民

- [x] 四位居民沿用第八节已验收的三视图与立绘，经 Tripo 有机初模、Blender 5.3 减面、绑骨与 Cycles 水粉 + AO 烘焙，交付以下 GLB。尺寸为静止绑定姿态的 **宽 × 深 × 高**，单位 m，保留六位小数。每人 3,970 tris、7 根变形骨、单张内嵌 1024 × 1024 PNG、Roughness 0.85、Metallic 0。

| 文件（`public/assets/models/characters/`） | 居民 | 宽 × 深 × 高（m） | 三角面 | GLB 字节数 | 状态 |
|---|---|---|---:|---:|---|
| `npc_exchange.glb` | 沈伯 | 0.646202 × 0.399567 × 1.240000 | 3,970 | 1,857,800 | `[x]` |
| `npc_mayor.glb` | 梅姨 | 0.669480 × 0.459729 × 1.250000 | 3,970 | 1,837,472 | `[x]` |
| `npc_harbormaster.glb` | 雷船长 | 0.716205 × 0.465394 × 1.310000 | 3,970 | 1,616,692 | `[x]` |
| `npc_chef.glb` | 小满 | 0.604037 × 0.418947 × 1.220000 | 3,970 | 1,537,936 | `[x]` |

- [x] 全员脚底 `z = 0`，GLB 转为 Y-up；`Idle`、`Walk`、`Wave`、`Talk` 四个 Clip 均有实际动画通道。四人共 16 个循环通过首尾姿态与速度检查，`pops = []`、`hitches = []`。
- [x] 网格检查全员零错误、零非流形边、零退化面、零悬浮、零 Z-fighting；蒙皮零未赋权、零超过 4 权重、权重归一。梅姨和小满分别存在约 1、2 个采样顶点的左右权重不对称提醒，系配饰和有机造型保留项，详见[验收记录](VALIDATION_V2_3.md)。
- [x] 源工程位于 `art_pipeline/blender/npc_{exchange,mayor,harbormaster,chef}_v23.blend`。[居民多角度评审板](../art_pipeline/staging/v23_residents/review.jpg) · [逐人机器检查目录](../art_pipeline/staging/v23_residents/)

### 十二道料理图标

- [x] 下表文件均在 `public/assets/icons/dishes/`，全部为 **256 × 256 透明 RGBA PNG**。逐张回读确认 Alpha 范围 0–255、非透明内容距画布边缘最少 20 px。沿用暖纸水粉、圆润器皿与清晰食材色块。[完整图与 64 px 评审板](../art_pipeline/staging/v23_cooking_decor/dishes_review.jpg)

| 精确文件名 | 菜品 | 状态 |
|---|---|---|
| `dish_seafood_chowder.png` | 奶香海鲜浓汤 | `[x]` |
| `dish_grilled_bream.png` | 海盐炭烤红鲷 | `[x]` |
| `dish_wheat_fish_sandwich.png` | 海风麦香鱼排三明治 | `[x]` |
| `dish_tomato_carpaccio.png` | 樱桃番茄鲜鱼脍 | `[x]` |
| `dish_radish_fish_stew.png` | 海盐甜萝卜炖鱼锅 | `[x]` |
| `dish_smoked_fish_platter.png` | 杉木烟熏鱼拼盘 | `[x]` |
| `dish_moonberry_tart.png` | 星露月光莓果挞 | `[x]` |
| `dish_squid_skewer.png` | 炭烤软丝鱿鱼串 | `[x]` |
| `dish_shrimp_bisque.png` | 水晶虾仁浓汤 | `[x]` |
| `dish_tuna_steak.png` | 金枪鱼厚切排 | `[x]` |
| `dish_spiced_cannery_toast.png` | 珊瑚香料罐头厚吐司 | `[x]` |
| `dish_harbor_feast.png` | 静水东港海味大拼盘 | `[x]` |

### 六款街区摆件

- [x] [概念分镜](../art_pipeline/concepts/storyboards/stillwater_plaza_decor_studies.png) → [六集合白模工程](../art_pipeline/blender/stillwater_plaza_decor_whitebox.blend) → Blender 5.3 Cycles 1024 × 1024 水粉 + AO → [正面、右侧、背面、52° 游戏俯视评审板](../art_pipeline/staging/v23_cooking_decor/decor_review.jpg)。GLB 全部回读校验，三角面数与源检查一致。

| 文件（`public/assets/models/props/`） | 名称 | 宽 × 深 × 总高（m） | 地上高（m） | 三角面 | GLB 字节数 | `Lamp_Glass` | 状态 |
|---|---|---|---:|---:|---:|---|---|
| `decor_archway.glb` | 花藤拱门 | 3.200000 × 0.860000 × 3.250000 | 3.10 | 2,172 | 618,008 | 无灯 | `[x]` |
| `decor_fountain.glb` | 石雕海豚喷泉 | 2.600000 × 2.600000 × 2.750000 | 2.60 | 2,132 | 416,876 | 无灯 | `[x]` |
| `decor_bunting.glb` | 庆典彩旗灯串 | 4.400000 × 0.400000 × 3.250000 | 3.10 | 1,500 | 340,936 | 独立网格 | `[x]` |
| `decor_clock_planter.glb` | 广场时钟花箱 | 1.200000 × 1.003351 × 3.350000 | 3.20 | 2,120 | 475,812 | 独立网格 | `[x]` |
| `decor_blossom_tree.glb` | 灯笼花树 | 2.229329 × 1.800000 × 2.750000 | 2.60 | 2,148 | 573,692 | 独立网格 | `[x]` |
| `decor_gazebo.glb` | 海滨告示凉亭 | 2.400000 × 2.000000 × 2.550000 | 2.40 | 1,852 | 433,576 | 独立网格 | `[x]` |

- [x] 六件统一原点为地面基准、基座最低 `z = -0.15m`，上表总高包含埋地部分。均为零非流形、零退化面、零不一致绕序、零悬浮、零 Z-fighting，符合每件 600–2,200 tris 预算。烘焙纹理内嵌 GLB，材质 Roughness 0.86、Metallic 0；有灯款的独立玻璃网格共用本件图集。
- [x] 摆件映射 8 处装饰章建设点，分布于中央市集、南湾与东港。运行时分三组进行 GPU 实例化，基座另占一组，最多新增 4 个场景 Draw Call；灯罩在同批材质中发光，沿用几何碰撞体。
- [x] 六件源模型保留平面 n-gon，由 GLB 导出器三角化；时钟花箱保留 6 对隐藏背对背装配面，QA 以警告记录。基座负高度为设计要求。详见[QA 警告与验收界限](VALIDATION_V2_3.md)。逐件烘焙工程及 JSON 位于 `art_pipeline/staging/v23_cooking_decor/working/`。

六件打包纹理的烘焙源工程另归档至 `art_pipeline/blender/v23_plaza_decor/decor_*.blend`。

本批公开运行时资产合计 **4 件居民 GLB + 6 件摆件 GLB + 12 张料理 PNG**；商船编队复用既有 `prop_merchant_schooner.glb`，没有重复导出船体。
