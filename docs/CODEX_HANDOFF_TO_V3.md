# 《钓鱼大冒险 · 静水群岛》Codex 独立接管交接手册（v2.2.0 → v3.0.0）

> **用途**：本手册专为 **Codex** 独立接管从 `v2.2.0`（commit `9b8e2f0`）到 **`v3.0.0` 正式完整版** 的全部开发、3D/2D 美术烘焙、实机测试与 GitHub 发布而编写。
> 交接开始前，请先同时阅读 [GEMINI.md](../GEMINI.md) 与 [ROADMAP_TO_V3.md](./ROADMAP_TO_V3.md)。

---

## 一、当前基线状态（v2.2.0 已验收并推送 `origin/master`）

- **项目路径**：`I:\antigravity cli\钓鱼大冒险`（严禁占用 `C:` 盘）
- **远程仓库**：`https://github.com/JosephKwok67/stillwater-lagoon.git`（分支 `master`，push 自动触发 GitHub Pages 部署：<https://josephkwok67.github.io/stillwater-lagoon/>）
- **技术栈**：Three.js `^0.170.0` + Vite `^6.0.0` ES Modules，纯前端零后端静态站。
- **核心已有模块**：
  - 地形与世界：`src/terrain.js`、`src/world/islandData.js`、`public/assets/world/island_{heightmap,splatmap}_512.bin`、`island_lots_v2.json`
  - 城镇与地标：`src/town.js`、`src/town/islandLandmarks.js`（7 大地标 + 4 座实景可建工坊 + 旋转风车 + 双桅商船 + 金黄梯田麦浪）、`src/town/farmGarden3d.js`（12 格 3D 菜地）、`src/town/foliageAndProps.js`
  - 角色与生态：`src/player.js`、`src/npcs.js`（现有 3 名 3D NPC：阿莲、老周、海伯）、`src/wildlife.js`（25 种鱼 + 陪伴小狗）、`src/boat.js`
  - 经济与核心系统：`src/data/economyCatalog.js`、`src/systems/economyEngine.js`、`src/ui/economyModal.js` + `economyModal.css`、`src/core/gameState.js`（Schema v5）、`src/core/clock.js`、`src/audio/`
  - 资源索引：`public/assets/models/manifest.json`、`src/core/assetRegistry.js`、`src/core/glbLoader.js`
- **已验证测试与构建基线**：
  - `node tools/verify_economy_v2.mjs` → **8/8 PASS**
  - `npm run build` → `dist/assets/index-*.js` = **`119.27 kB gzip`**（距离 `120 kB` 主包红线仅余 `0.73 kB`！）

---

## 二、不可违背的工程与美术红线（避坑备忘）

1. **主入口包体死守 `< 120 kB gzip`（最关键！）**：
   - 当前 `index-*.js` 已达 **`119.27 kB gzip`**。
   - **从 `v2.3.0` 起，所有新增大型功能 UI / 系统模块（料理弹窗、广场装扮、庆典面板、全图鉴手账、明信片工坊、存档导入导出）严禁静态 `import` 进 `src/main.js` 或 `src/town.js`！**
   - 正确做法：使用动态懒加载 `const { createCookingModal } = await import('./ui/cookingModal.js');` 并在 `vite.config.js` 的 `manualChunks` 独立拆出分块（如 `app-life` / `app-compendium`）。
   - 同时可按需把 `src/main.js` 中现有的非首屏弹窗（如 `farmModal`、`islandMinimap`、`photoMode`）顺手改为异步 `import()`，可一次性释放 `15–25 kB gzip` 主包余量。
2. **独立模块 CSS（避开 Windows Vite CSS 监听坑）**：
   - 不要继续往超大的 `src/style.css` 末尾硬塞新样式；每个新弹窗像 `src/ui/economyModal.css` 一样建独立 `.css` 文件并由对应 `.js` 模块直接 `import`。
3. **Blender 5.3 无头烘焙、绑骨与自动 QA 技能库（已内置项目 `.agents/skills/`！）**：
   - 本机 Blender 5.3 路径：`"D:\SteamLibrary\steamapps\common\Blender\blender.exe"`（已确认本机 `Rigify` 可用、`io_scene_gltf2` 已启用、GPU 为 RTX 5080）；
   - **已精选集成 `EL4CTEO/blender-skills`（MIT）14 项核心游戏资产 Skill 到本项目 `.agents/skills/`**（Codex 打开本仓库即可自动发现并调用）：
     - `blender-core`（含 `references/api-changes-5x.md` 5.3 API 速查与 `env_report.py` / `run_in_blender.py`）
     - `blender-asset-qa`（`qa_check.py` 一键检测 Z-fighting / 悬空孤岛 / 非流形 / 翻转法线 / 权重超限 / `ground_z` + `review_shots.py` 多视角质检）
     - `blender-character-rigging`（`rigify_build.py` / `bind_mesh.py` / `rig_check.py` / `stress_poses.py` — 专为 `v2.3.0` 4 位新 3D NPC 绑骨！）
     - `blender-animation`（`bake_action.py` / `loop_check.py` / `retarget.py` — 保证 Idle/Walk/Wave 循环零跳变！）
     - `blender-retopology-uv`、`blender-texture-baking`、`blender-stylized-npr`、`blender-export-pipelines`（含 `godot-web.md` / `export_asset.py`）、`blender-game-optimization`、`blender-environment-kits`、`blender-hardsurface-modeling`、`blender-scene-setup`、`blender-lighting-lookdev`、`blender-workflow-recipes`。
   - 现有项目可直接复用的 2048px Cycles 水粉+AO 烘焙脚本模板：`art_pipeline/blender_ag/bake_vacant_workshops_v2.py`、`bake_town_civic_v2.py`、`bake_harbor_trade_v2.py`；有机角色 Tripo 自动化脚本：`tools/codex-bridge/run_tripo_pipeline.py`。
   - **踩坑禁止项**：
     - 禁止设置 `scene.view_settings.look = "AgX - Medium Contrast"`（Blender 5.3 报错，只设 `scene.view_settings.view_transform = "AgX"`）；
     - 批量处理或跑 `qa_check.py` 前必须确保目标 Collection 未在 ViewLayer 中隐藏/排除（`layer_collection.exclude = False` 与 `hide_viewport = False`）；
     - 禁止按子串 `"studio"` 删 Collection（会误删含 Studio 字样的模型集合）；
     - 禁止对 `0 non-manifold` 干净白模盲目运行 `remove_doubles`；
     - 建筑必须保留 `-0.75m` 深石基（`qa_check.py` 报 `ground_z = -0.75` 属预期，可接受）与独立 `Window_Glass` 网格；广场摆件必须保留 `-0.15m` 贴地基座与独立 `Lamp_Glass` 网格；导出 GLB 前必须四视角 Cycles 棚拍并视觉验收。
4. **地形与旧南湾零漂移锁定**：
   - 严禁破坏 `src/terrain.js` 中 `getSouthBayBlendFactor` 逻辑；`island_splatmap_512.bin` 必须维持 `THREE.DataTexture`（`premultiplyAlpha = false, flipY = false`），切勿改回 `<canvas>` 读取。
5. **存档向后兼容**：
   - `src/core/gameState.js` 当前为 `SCHEMA_VERSION = 5`。后续版本依次升级 `v6 (v2.3) → v7 (v2.4/v2.5) → v8 (v3.0)`，每次迁移必须保留全部旧字段（贝币、鱼护、图鉴、菜地、`economy` 与 `builtWorkshops`）。
6. **PowerShell 与每轮提交发布闭环（遵循 `GEMINI.md`）**：
   - Windows PowerShell 5 中禁止用 `&&` 串联命令，请使用 `;` 或 `; if ($LASTEXITCODE -eq 0) { ... }`。
   - 每个里程碑完成后必须执行：
     1. `node tools/verify_economy_v2.mjs`（保证 100% PASS，新增系统追加对应单元测试）；
     2. `npm run build`（保证 0 警告且 `index-*.js < 120 kB gzip`）；
     3. 本地浏览器实机验证（0 console/WebGL 报错、0 失败 HTTP 请求、0 破图）；
     4. 自动更新 `package.json`、`docs/CHANGELOG.md`、`README.md`、`docs/TODO.md`、`docs/ART_ASSET_MANIFEST.md` 并 `git add -A && git commit && git push origin master`。

---

## 三、分版本交接执行清单（可直接分轮喂给 Codex）

### 第 1 棒：`v2.3.0` — 鲜活城镇生态、海滨料理与街区装扮

**目标**：让城镇真正活起来（7 位 3D 实景岛民 + 12 道料理 + 装饰章实景装扮广场 + 东港多船编队）。

1. **前置优化（强烈推荐顺手做）**：将 `photoMode` / `islandMinimap` 改为按需动态 `import()`，把 `index-*.js` 压回 `~105 kB gzip`，为 v2.3–v3.0 腾出充足空间。
2. **4 位新城镇 NPC 3D 实装**：
   - 素材已就位：`art_pipeline/concepts/npcs/npc_{exchange,mayor,harbormaster,chef}_turnaround.png` + `public/assets/portraits/npc_*/*.png`；
   - 通过 `tools/codex-bridge/run_tripo_pipeline.py` 生成 4 个有机高精初模 → Blender 5.3 水密减面（`< 4,200 tris`）、7 骨/人形绑骨与 1024px 水粉+AO 烘焙 → 导出 `public/assets/models/characters/npc_{exchange,mayor,harbormaster,chef}.glb` 并四视角验收；
   - 接入 `src/npcs.js`、`public/assets/models/manifest.json`、`src/core/assetRegistry.js`：
     - 沈伯驻守中央市集交易所前、梅姨驻守议事堂石阶旁、雷船长驻守东港海关栈桥、小满驻守海滨小酒馆前；配轻缓待机与短距踱步、`[E]` 对话（行情贴士 / 赠送料理 / 直达对应商贸总署页）。
3. **海滨自主料理系统（Cozy Coastal Kitchen）**：
   - 生成 12 张 `256×256` 透明水彩菜品图标至 `public/assets/icons/dishes/dish_*.png`（精确列表见 [ROADMAP_TO_V3.md](./ROADMAP_TO_V3.md#L123-L135)）；
   - 新建 `src/data/cookingCatalog.js`、`src/systems/cookingSystem.js`、`src/ui/cookingModal.js` + `cookingModal.css`（动态懒加载）；
   - 支持用鱼护活鱼 + 12 格菜地作物 + 静水港仓海盐/香料烹制 12 道料理；食用提供当日 1 槽治愈增益（抛竿距离 / 拉鱼耐力 / 王冠概率 / 移动轻快），赠予 7 位岛民增加好感并解锁回礼；
   - 存档升级 `Schema v5 → v6`（新增 `cooking: { unlockedRecipes, dishes, activeBuff }` 与 `plazaDecor: {}`）。
4. **街区装饰章（Decoration Badges）8 处广场实景美化**：
   - 在 Blender 制作并 1024px 水粉+AO 烘焙 6 款美化摆件 GLB（`public/assets/models/props/decor_{archway,fountain,bunting,clock_planter,blossom_tree,gazebo}.glb`，`non_mani=0`，带 `-0.15m` 基座）；
   - 在中央市集广场、南湾步道与东港预设 8 处美化基座，消耗 `economy.decorationBadges` 即可实景建造落成（GPU Instancing + 碰撞体 + 夜间暖灯）。
5. **东港商船编队实时联动**：
   - 修改 `src/town/islandLandmarks.js` 的 `attachMerchantSchoonerGlb` / 新增 `syncFleetVisuals(ships)`，随玩家解锁 1–4 号双桅商船动态控制东港泊位与外海航道商船数量与船旗颜色。

---

### 第 2 棒：`v2.4.0` — 28 天四季流转、动态天气与群岛庆典

**目标**：零重贴图开销实现四季诗意、太阳雨生态联动、每月 4 场全岛庆典与分区音景。

1. **28 天四季系统（7 天/季，支持天气面板自由预览或锁定季节）**：
   - 在 `src/core/clock.js` / `src/core/gameState.js` 推导 `season = ['spring','summer','autumn','winter'][Math.floor(((day - 1) % 28) / 7)]`；
   - 在 `src/underwaterMaterial.js`、`src/grass.js`、`src/town/foliageAndProps.js`（树冠材质）与 `src/atmosphere.js` 注入统一 `uSeasonTint` 着色器色盘平滑插值；
   - 新增单 Draw Call 季节飘落粒子系统（春樱花瓣 / 夏夜加倍萤火虫 / 秋枫落叶 / 冬日海雪）。
2. **动态太阳雨 & 晨间海雾**：
   - 在 `src/water.js` 叠加雨滴高频涟漪，在 `src/atmosphere.js` 加入雨幕粒子与微湿石板反光；
   - 太阳雨当天自动为 12 格向阳菜地全部浇水（并在早安明信片与 Toast 提示）；
   - 在 `src/systems/economyEngine.js` 接入温和的季节/天气风味偏置（严守 `±0.12/日` 与 `[0.70, 1.45]` 区间，不得破坏 `verify_economy_v2.mjs` 基准单测！）。
3. **4 大季度岛屿庆典（每季第 7 天）**：
   - 春·开海垂钓祭 / 夏·星火灯笼夜集 / 秋·丰收风车节 / 冬·暖汤商会夜；庆典当日广场自动挂起灯笼彩旗、NPC 聚首广场，开放限时纪念委托与庆典鱼种/收鱼加成。
4. **分区 WebAudio v2 环境音景（`src/audio/ambientBed.js`）**：
   - 按玩家实时 `(x, z)` 位置平滑混音南湾海浪、市集钟声微语、西谷风车风声麦浪、东港浮标船钟与室内屋檐落雨声。

---

### 第 3 棒：`v2.5.0` — 家园二阶阳光房、地标步入与外海三礁

**目标**：满足收集欲与探索欲的终极场景内容包。

1. **玩家红顶小屋二阶扩建 & 16 件可摆家具**：
   - 制作并烘焙 `house_player_t2.glb`（沿用 `Exterior_Shell / Roof_Cutaway / Door_Hinge / Anchor_*` 严格节点规范）：20 尾级全景大鱼缸墙 + 墙面王冠鱼拓架 + 室内家具槽位；
   - 新增 16 件治愈家具白模烘焙（GPU/轻量合并 GLB）与室内布置面板（懒加载）。
2. **海滨小酒馆 & 中央市集交易所无缝推门步入**：
   - 升级 `landmark_seaside_tavern.glb` 与 `landmark_grand_market.glb` 具备 `Exterior_Shell / Roof_Cutaway / Door_Hinge` 与温馨室内（小满热汤灶台 / 沈伯算盘行情板），接入 `town.js` 的 `registerEnterableBuilding`！
3. **外海三礁登临与 35 种完整海洋图鉴**：
   - 开放 `杉木礁 / 白石礁 / 贝珠礁` 靠岸浅滩、赶海拾遗点（漂流瓶/贝珠/稀有种子）与深海垂钓圈；
   - 在 `src/fishCatalog.js`、`src/data/speciesEcology.js` 新增 10 种远洋珍稀鱼（共 **35 种**）并交付 10 张 `512×512` 透明水彩鱼卡（`public/assets/icons/fish/`）；
   - 在 `360–460m` 远洋海平线方向放置白崖岛/珊瑚港/王都港的低面数水彩剪影远岛（3 个低模合并 1 Draw Call）。

---

### 第 4 棒：`v2.6.0` — 群岛商路热点事件、港督长约与《静水全图鉴手账》

**目标**：让 Vic3/EU4 治愈贸易策略具备长线惊喜与完整成就收集感。

1. **每周零惩罚商路热点事件**：
   - 每 5–7 天在晨报随机滚动 1 条正面机遇事件（如王都书展果酱/珍珠 `+25%`、白崖丰产矿石 `-20%`、珊瑚港顺风运费减半），在 `economyModal` 顶栏显示事件徽章（6 张小插画徽标）。
2. **外港长期契约订单（Long-Term Contracts）**：
   - 三座外港定期发布 4–6 天可选包船长约，完成奖励贝币 + **4 套专属双桅商船船帆纹章贴图**（实时切换东港商船 `Ship_Sails` 贴图）与稀有家具/种子。
3. **统一《静水群岛全图鉴与手账》（懒加载 `src/ui/compendiumModal.js`）**：
   - 一站式汇总 35 种鱼（含王冠体长）、18 种商品 **近 14 日价格折线图**（轻量原生 SVG/Canvas，零第三方库）、12 道料理、7 位岛民好感回忆录与 **36 项治愈成就**。

---

### 第 5 棒：`v3.0.0` — 《静水群岛 · 完整正式版》（Gold Release）

**目标**：仪式感、跨设备留存与全端 60 FPS 封顶打磨。

1. **12 秒可跳过开场航拍巡岛过场 + 7 日主线剧情弧线**：
   - 新存档首次开局播放掠过灯塔 → 南湾 → 广场 → 西谷风车 → 东港帆船的平滑运镜，随后由 7 位岛民的每日轻对话串联完整成长故事。
2. **4K 静水明信片工坊 & 纯前端跨设备存档码**：
   - 升级 `src/core/photoMode.js` 支持自定义岛名署名、4 套四季/庆典水彩边框与火漆邮戳；
   - 新增「存档手账」一键导出/导入 `.json` 与压缩 Base64 存档码，纯前端实现电脑/手机跨设备续玩。
3. **Gold Release 全端终极质检**：
   - 接入原生 **Gamepad API 手柄操控**（与键鼠/触屏三端无缝热切换）；
   - 压测全建满状态（4 空地工坊 + 8 广场装饰 + 4 商船 + 7 3D NPC + 季节粒子），确保桌面 60 FPS、移动均衡档流畅、主入口 `< 120 kB gzip`、全部单测与浏览器 E2E 零报错；
   - 升级 `package.json` 至 `3.0.0`，发布完整版更新日志并打 Git Tag `v3.0.0`！

---

## 四、给用户直接复制发给 Codex 的开场总指令

每次在 Codex 开新任务推进下一个版本时，直接复制以下 3 行即可：

```text
请先阅读项目根目录的 GEMINI.md、docs/ROADMAP_TO_V3.md 和 docs/CODEX_HANDOFF_TO_V3.md，严格遵守其中的主包体 < 120 kB gzip 懒加载红线、Blender 5.3 水粉+AO 烘焙与四视角质检规则、Schema 向后兼容规范与自动更新文档推送要求。
现在请从当前基线 v2.2.0 出发，完整设计、制作资产、编码实现、自测并推送【v2.3.0】里程碑（完成后同步更新 package.json、CHANGELOG.md、README.md、TODO.md、ART_ASSET_MANIFEST.md 并 push 到 origin/master）。
```
