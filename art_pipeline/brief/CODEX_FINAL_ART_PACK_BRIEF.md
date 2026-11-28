# 《钓鱼大冒险 · 静水泻湖》四大美术资产终极补完包任务书（Codex 执行版）

> **适用模型与工作流**：Codex **`gpt-6.2-sol` (`medium`)** + **Image 2.5 (`imagegen`)** + Blender  
> **项目根目录**：`I:\antigravity cli\钓鱼大冒险`  
> **用法**：可直接把本文件路径发给 Codex，指令：`严格按 art_pipeline/brief/CODEX_FINAL_ART_PACK_BRIEF.md 顺序完成全部 4 个阶段。`

---

## 全局铁律（全程必须严格遵守）

1. **画风基准**：严格统一至以下已通过资产的【动物森友会 × 吉卜力水粉手绘治愈画风】：
   - `art_pipeline/concepts/storyboards/stillwater_fishing_village_storyboard.png`
   - `art_pipeline/concepts/storyboards/lagoon_tree_studies.png`
   - `art_pipeline/concepts/storyboards/lagoon_rocks_islets_studies.png`
   - 首批通过水彩鱼卡基准：`public/assets/icons/fish/stillwater_koi.png`、`yellowfin_tuna.png`、`red_sea_bream.png`、`bigfin_reef_squid.png`
2. **分镜先行**：阶段 1~3 的每一组 3D 资产，**必须先用 Image 2.5 (`imagegen`) 生成多视角 + 部位细节特写分镜板**，再严格对照分镜板在 Blender 中制作干净水密白模与评审板。
3. **文件边界与分工**：
   - **严禁修改 `src/` 目录下的任何游戏代码**；
   - 3D 白模只需使用干净浅色粘土材质区分结构，**不需要画贴图或 UV 烘焙**（后续全部由 Antigravity 在 Blender 5.3 统一进行 2K~4K 水粉+AO 烘焙、精修与 4K 实机接入）；
   - 阶段 4 鱼卡完成后仅更新 `public/assets/models/manifest.json` 的 `fishIconsDelivered` 数组；
   - 全部完成后同步登记 `docs/ART_ASSET_MANIFEST.md` 与 `docs/CHANGELOG.md`。

---

## 阶段 1：主角手绘木划艇套装（分镜 + Blender 白模）

### 1.1 Image 2.5 分镜
- **输出路径**：`art_pipeline/concepts/storyboards/lagoon_rowboat_studies.png`
- **排版要求**（单张高清横版）：
  - **四视图**：正侧 / 正前 / 52° 游戏俯视 / 船头 3/4；呈现温润红漆外船壳（带柔和木板搭接弧线）+ 奶油白舷边包边 + 暖蜜木内舱、弧形船肋、船底格栅踏板、前中后 3 排木座板、三角船头甲板。
  - **3 组细节特写**：
    1. 复古黄铜船头风雨灯笼与暖光玻璃罩；
    2. 船舷铜质桨架与手绘木船桨细节；
    3. 船尾/船舱角落的藤编鱼篓、盘绳与小木桶摆件（不占用中排主角坐位）。

### 1.2 Blender 白模与评审板
- **工程文件**：`art_pipeline/blender/lagoon_rowboat_whitebox.blend`
- **多视角评审板**（侧视 + 52° 俯视 + 船头 3/4）：`art_pipeline/staging/rowboat_whitebox/review.jpg`
- **精确坐标与尺寸（1 unit = 1m，水线 `Z = 0`，船尾 `-X`，船头尖端 `+X`）**：
  - 全长 `2.58m`（`X = -1.20 .. +1.38m`）；
  - 中舱最宽 `1.26m`（`Y = -0.63 .. +0.63m`）；
  - 吃水底 `Z = -0.20m`，舷缘顶 `Z = +0.34 .. +0.46m`；
  - 中排主角座板位于 `X = -0.06m, Z = +0.22m`（表面平整留空，严禁遮挡主角坐姿与鱼竿）。
- **强制拆分集合与网格（用于程序驱动划桨与灯光）**：
  - `01 - Boat Hull`：`Boat_Hull_Outer`、`Boat_Hull_Inner`、`Boat_Lantern_Frame`、`Boat_Lantern_Glass`
  - `02 - Boat Oars`：`Boat_Oar_L`（原点精确在左舷桨架枢轴 `(-0.10, -0.60, +0.38)`）、`Boat_Oar_R`（原点精确在右舷桨架枢轴 `(-0.10, +0.60, +0.38)`）
  - `03 - Boat Props`：`Boat_Creel_Basket`、`Boat_Rope_Coil`（紧贴船尾或船头角落，零穿模）
- **拓扑预算**：总面数 `3,500–5,500 tris`，0 非流形，0 悬空/穿模。

---

## 阶段 2：海滨绣球灌木 & 码头渔村道具 6 件套装（分镜 + Blender 白模）

### 2.1 Image 2.5 分镜
- **输出路径**：`art_pipeline/concepts/storyboards/lagoon_village_props_studies.png`
- **排版要求**（单张高清横版）：以下 6 件单体的正面 + 52° 俯视小稿 + 底部 3 组部位细节特写（绣球花簇与层叠叶片、铁箍橡木桶与粗麻盘绳、海港弧臂原木路灯与六角铁艺吊灯笼）。

### 2.2 Blender 白模与评审板
- **工程文件**：`art_pipeline/blender/lagoon_village_props_whitebox.blend`
- **双视角评审板**（正面平视 + 52° 游戏俯视）：`art_pipeline/staging/village_props_whitebox/review.jpg`
- **6 个独立集合规范**（每件原点在底部贴地中心 `Z = 0`，植物底部带 `-0.12m` 防斜坡悬空裙；单件 `600–1,800 tris`，全套 `< 8,500 tris`，零穿模水密）：
  1. `01 - Hydrangea Bush Lush`：丰满海滨绣球花丛（多团层叠叶片 + 4~6 球状绣球花簇，宽 `~1.35m × 高 ~0.90m`）
  2. `02 - Coastal Shrub Low`：低矮海风圆润灌木簇 + 零星小白花点缀（宽 `~1.10m × 高 ~0.65m`）
  3. `03 - Pier Crate & Fish Basket`：木条加强码头鱼货箱 + 斜靠藤编鱼篓（宽 `~0.95m × 高 ~0.68m`）
  4. `04 - Dock Barrel & Coiled Rope`：铁箍饱满橡木渔桶 + 旁侧厚实盘绕缆绳（宽 `~0.90m × 高 ~0.75m`）
  5. `05 - Harbor Lantern Post`：海港斜撑弧臂原木路灯柱 + 六角铁艺吊灯笼（高 `~1.95m`，灯芯玻璃单独命名 `Lantern_Glass`）
  6. `06 - Promenade Bench & Planter`：滨海长廊暖木靠背长椅 + 旁侧陶土花盆（宽 `~1.65m × 高 ~0.88m`）

---

## 阶段 3：山坡背景海滨小屋 2 款外观变体（分镜 + Blender 白模）

### 3.1 Image 2.5 分镜
- **输出路径**：`art_pipeline/concepts/storyboards/lagoon_hillside_cottages_studies.png`
- **排版要求**（单张高清横版）：对齐已入库 3 栋精模小屋比例与建筑语言，包含以下 2 款纯外观建筑（无需室内与推门）的正面 / 侧面 / 52° 俯视 + 细节特写（微弧叠瓦屋檐与老虎窗、石砌厚地基与烟囱窗台花箱）。

### 3.2 Blender 白模与评审板
- **工程文件**：`art_pipeline/blender/lagoon_hillside_cottages_whitebox.blend`
- **双视角评审板**（正面 3/4 + 52° 俯视）：`art_pipeline/staging/hillside_cottages_whitebox/review.jpg`
- **精确规格**（原点在底面中心 `Z = 0`，正面朝 `-Y` 对应 glTF `+Z`；**石砌护脚地基必须向下延伸至 `Z = -0.75m` 防山坡斜坡底部悬空**；单栋 `2,200–3,400 tris`，按结构件分网命名：屋顶瓦、墙体、石地基、木梁窗框、窗玻璃 `Window_Glass` 供夜间暖光自发光）：
  1. `01 - Hillside Cottage Dormer`：暖杏白灰泥墙 + 红陶瓦坡顶 + 凸出老虎窗 + 窗台花箱 + 侧烟囱（宽 `4.0m × 深 3.1m × 墙高 2.05m × 总高 ~3.45m`）
  2. `02 - Hillside Cottage StoneBase`：奶油/浅鼠尾草色抹灰墙 + 石板蓝灰瓦顶 + 侧边矮木廊檐 + 粗石砌烟囱 + 百叶窗（宽 `3.7m × 深 2.9m × 墙高 1.95m × 总高 ~3.25m`）

---

## 阶段 4：补齐图鉴剩余 17 种手绘水彩鱼卡（Image 2.5 2D 资产）

- **参考基准**：严格对齐 `docs/ART_ASSET_MANIFEST.md` 第二节、`src/fishCatalog.js` 配色体型与首批 8 张基准鱼卡。
- **技术规格**：
  - `512×512` **真透明底 PNG**（严禁白底或格纹假透明）；
  - 完整侧面、**鱼头一律朝画面左侧**、鳍/尾/触腕四周留足安全边距；
  - 直接保存至 `public/assets/icons/fish/<精确文件名>`。
- **17 个精确文件名清单**：
  1. `yellowtail.png`（鰤鱼）
  2. `kingfish.png`（黄尾鰤）
  3. `spanish_mackerel.png`（马鲛鱼）
  4. `black_sea_bream.png`（黑鲷）
  5. `rockfish.png`（眼张鱼）
  6. `chicken_grunt.png`（伊佐木）
  7. `star_snapper.png`（星笛鲷）
  8. `mackerel.png`（青花鲭鱼）
  9. `horse_mackerel.png`（竹荚鱼）
  10. `anchovy.png`（银鳀鱼群）
  11. `barracuda.png`（尖嘴梭鱼）
  12. `scorpionfish.png`（石狗公）
  13. `flathead.png`（沙鲬）
  14. `cardinal_tetra.png`（宝莲灯鱼）
  15. `red_turquoise_discus.png`（红松石七彩神仙）
  16. `pale_chub.png`（宽鳍鱲·婚姻色）
  17. `golden_cuttlefish.png`（金乌贼）
- **校验与登记**：
  - 生成拼图评审板：`art_pipeline/staging/fish_batch02/review.jpg`；
  - 将全部 17 个物种 ID 加入 `public/assets/models/manifest.json` 的 `fishIconsDelivered` 数组（凑齐 25/25 满图鉴）。

---

## 交付汇报清单
全部 4 个阶段完成后，请一次性汇总：
1. 阶段 1~3 各自的分镜图、`.blend` 工程与 `review.jpg` 路径，以及每件网格的精确三角面数、尺寸与非流形检查结果；
2. 阶段 4 共 17 张鱼卡的尺寸、真 Alpha 透明通道校验与 `review.jpg` 路径；
3. 同步更新 `docs/ART_ASSET_MANIFEST.md` 与 `docs/CHANGELOG.md` 的记录确认。
