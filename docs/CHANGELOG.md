# 「钓鱼大冒险 / 静水」开发与更新日志（CHANGELOG）

> 每次完成功能里程碑、核心美术资产接入或重大代码重构后，均自动同步更新本日志与 `README.md` 并推送至 `origin/master`，确保本地与 GitHub 仓库、GitHub Pages 在线试玩版进度完全一致。

---

## [v4.2.0-beta] - 2026-12-09（YOIsland v4.2-beta 4K 旗舰画质烘培、PMREM 天空泻湖环境光照、自由分辨率设置与一键 4K 全屏体验）
- **实时缓存吉卜力天空 × 碧绿泻湖 PMREM IBL 环境光烘培与 4096px 旗舰软阴影（`src/atmosphere.js`、`src/core/bakeVertexAO.js`、`src/core/glbLoader.js`）**：
  - 为全部 9 套气象/时辰预设按需预过滤生成并缓存 `THREE.PMREMGenerator` 天空-泻湖反射环境贴图（`scene.environment`，切换天气零重复烘培、零每帧 GPU 开销，严格保留原生硬件 MSAA 直出、零 `EffectComposer`），让屋檐灰泥墙、防风提灯、木船漆面、玻璃阳光房与 5 款手持 3D 工具获得柔和物理天空/水面反光；
  - 将方向光阴影上限升级至 **`4096×4096`**（`✨ 4K 旗舰` 档位自动启用，`normalBias` 与微调 `bias` 彻底消除阴影伪影），并在 `glbLoader.js` 加载全岛 71 套 Blender/Tripo GLB 及 `loadingCurtain.onReady` 时统一升级为 **8× 各向异性过滤**与 `envMapIntensity` 材质校准。
- **程序化 3D 资产顶点接触 AO 烘培与吉卜力手绘 PBR 贴图绑定（`src/core/bakeVertexAO.js`、`src/ships/towBarge.js`、`src/sandbox/coreResources.js`、`src/world/chunks/ChunkManager.js`、`src/player.js`）**：
  - 新增零每帧开销的 `bakeVertexContactAO()` 顶点接触环境光遮蔽与暖冷天光着色器，结合仓库既有 Codex 手绘无缝 PBR 贴图（零额外资源下载），全面重装 **漂浮 3D 货筏**（蜜木栈桥/木饰/树皮）、**静水湾 38 处原生原木堆与海岸礁岩**、**外海程序岛屿地形微浮雕与多色地标/资源点**，以及 **5 款 3D 手持工具钢刃与黄铜高光**。
- **自由分辨率切换（自动 / 720p / 1080p / 2K / 4K UHD）与一键全屏面板（`index.html`、`src/style.css`、`src/main.js`、`src/core/gameState.js`）**：
  - 顶栏右上角新增一键 **`☀️ 画面/4K`** 按钮，打开抽屉首屏即可直接切换 **画面分辨率（`自动` / `720p` / `1080p` / `2K 1440p` / `4K UHD 2160p`）**、**画质与烘培光照档位（`✨ 4K 旗舰` / `高画质` / `均衡` / `省电流畅`）**、一键 **`🖥️ 进入全屏体验 / 退出全屏`**（`Fullscreen API`）以及 2Hz 实时 **渲染缓冲像素 + 帧率 + 阴影精度监测条**；
  - 采用按视口宽高比自适应的超采/锁高渲染缓冲算法（`renderer.setSize(bufW, bufH, false)` + `water.resize(bufW, bufH, 1)`，与点击射线/HUD 投影完全解耦），在 16:9 屏幕选择 `4K UHD` 即可输出精确 **`3840×2160`** 原生缓冲且画面零拉伸，设置自动持久化至存档。
- **真 `3840×2160` 4K 全屏实机验证与性能实测**：
  - `npm test` **82/82 PASS**、`npm run test:economy` **14/14 PASS**、`npm run build` 零警告通过（PC 主入口 **`166.38 kB gzip < 250 kB`**，消除循环分包警告）；`verify-v32-ecology-browser.mjs`（18/18 物种 / 57 生态角色 / 0 报错）全绿；
  - 实机 Chrome 4K UHD（`3840×2160` + `ultra` 4096px 阴影 + PMREM IBL + 8× 各向异性）实测 **`avgMs: 10.35 ms` / `p95Ms: 12.2 ms`（`97 FPS`）**，实测逐档点击切换 `720p (1280×720) → 1080p (1920×1080) → 1440p (2560×1440) → 2160p (3840×2160)` 缓冲尺寸 100% 精确，0 控制台/网络/运行时报错；5 张真 4K 无损验片存证见 `docs/renders/v42_4k_qa/`。

## [v4.1.0-beta] - 2026-12-09（YOIsland v4.1-beta 全面提质提速：船尾物理拖缆与漂浮 3D 货筏 · 水下珊瑚礁潜望探索与潜采 · 夜海灯塔体积光柱与外岛共享吉卜力树 · 呼吸感单排 HUD · 水体着色器 15× GPU 加速与外海主循环自动休眠）
- **船尾物理拖缆与漂浮 3D 货筏（`src/ships/towBarge.js`、`src/main.js`）**：
  - 实装随船尾挂接的 **14 段悬链物理拖缆 + 3D 浮木货筏**（按 **`U`** 或顶栏 `拖筏 U` 随时挂接/收起，装入船舱货物时自动现身），支持真实随波起伏、惯性拖曳、浪花尾迹、礁石滑移避障与夜航暖光尾灯，并在甲板动态叠放最多 12 件真实 3D 原木/货箱/矿石/麻袋（同步 `FloatingOrigin` 零漂移重定位）。
- **水下潜望 / 浅海珊瑚礁探索与海底潜采（`src/world/underwaterDive.js`、`src/core/cameraDirector.js`、`src/water.js`、`src/sandbox/partRegistry.js`）**：
  - 按 **`Z`** 或点击顶栏 `潜望 Z` 即可丝滑潜入碧蓝海底，近距离 360° 观赏 72 簇 3D 珊瑚礁、56 尾游鱼群、绿海龟、海星与头顶荡漾的船底水面；内置仅 2 Draw Calls 的 **6 道体积焦散光柱 + 28 颗上升气泡** 与海底雾效（零 `EffectComposer`），并可在南湾海底按 **`E`** 潜采 **海湾珍珠（`pearl`）、鲜海带（`kelp`）与海盐晶簇**；水下自动跳过离屏折射 Pass 实现 2× GPU 提速。
- **夜海灯塔体积旋转光柱与外岛美术复用提质（`src/town.js`、`src/world/chunks/ChunkManager.js`、`src/water.js`）**：
  - 为静水湾悬崖灯塔接入双侧柔和加色 **体积旋转光锥**（随 `nightGlow` 自动点亮扫过月光海面），外海码头灯柱同步联动夜航暖光灯锥（白天自动隐去零穿帮）；
  - 外海程序岛屿（松涛木岛 / 白崖矿岛 / 外海礁屿）零包体增量直接复用主岛已加载的 **Blender 5.3 吉卜力蓬松树 GLB** GPU 缓冲，砍伐后自然留矮树桩并 3 天再生。
- **极简呼吸感单排顶栏 HUD（`index.html`、`src/style.css`、`src/main.js`）**：
  - 顶栏由 12 按钮双排精简为单排 6 枚核心胶囊（`建造 C / 造船台 V / 潜望 Z / 拖筏 U / 地图 M / 🏝️ 手账 ▾`），将其余低频入口收入折叠羊皮纸手账抽屉并保留 100% 既有快捷键与红点联动；水下潜望自动隐去底栏并将 Toast 下移防重叠。
- **极致性能与代码加速重构（`src/water.js`、`src/main.js`）**：
  - **水体片元着色器 ~15× GPU 瘦身**：移除 8 处每像素 4 阶过程 FBM（改为复用已绑定法线贴图硬件双线性采样），加入 24m 船尾迹距离剔除、`uHasActiveRipples` 与波纹平方距离早退、水网格由 `128×128` 精简为 `56×56`（顶点数直降 5.2×），并增强夜间月光海面质感与 `water.shiftOrigin` 重定位同步；
  - **外海 225m 自动休眠主岛主循环 + 填充率校准**：出海超过 225m 自动隐去 `coreWorldGroup` 并跳过静水湾城镇/NPC/草地/鱼群/活态生态更新（外海 Draw Calls 骤降至 **`56`**），同步将高画质 `maxDpr` 校准至 `1.5`、`refractionScale` 校准至 `0.62`。
- **验证与实测帧耗**：`npm test` **82/82 PASS**、`npm run test:economy` **14/14 PASS**、`npm run build` 通过（PC 主入口 `164.43 kB gzip < 250 kB`）；`1440×900` 12 项实机 Chrome QA（**平均帧耗 `13.87ms` / P95 `16.30ms` 满帧 60fps**，含夜景拖筏、水下潜望潜采珍珠 `+3`、外海 56 Draw Calls，0 报错）与 `verify-v32-ecology-browser.mjs`（18/18 物种 / 57 实例 / 0 报错）全部通过。

## [v4.0.1-beta] - 2026-12-08（实机试玩急修：全 5 款 3D 手持工具模型与真实挥砍/砍树留桩 · 外岛沙滩/码头一键重登船 · 根治场景切换与航行着色器卡顿）
- **真实 3D 手持工具模型、挥动动画与静水湾全岛砍树/采矿闭环（`src/player.js`、`src/town/foliageAndProps.js`、`src/town.js`、`src/sandbox/coreResources.js`、`src/audio/sfxMap.js`、`src/main.js`）**：
  - 在主角右手挂点（同步绑定 `player.glb` `Rig_ArmR` 手掌与回退骨架）实装 **伐木斧（`1`）/ 采矿镐（`2`）/ 开垦锄（`3`）/ 雪松木水桶（`4`）/ 海钓竿（`5`）** 5 套水粉 3D 手持工具模型，按 `1–5` 或点底部工具栏即刻真实拿在手上；新增三段式挥斧/挥镐/挥锄/泼水动画、1-Draw-Call 3D 飞溅木屑/石火/泥土/水花粒子与 WebAudio 挥砍/敲石/掘土/溅水拟声音效；
  - 将静水湾全岛 **172–430 棵 Blender 5.3 吉卜力手绘树**（砍伐后留下矮木桩、3 天自然再生并写入 `0,0` 差分存档）与全部 **海岸礁石 / 灯塔崖矿岩** 纳入可交互资源池，并将原生 `core_wood` 升级为三段叠木海岸原木堆（零塑料几何锥）；
  - 步行户外支持三种零门槛使用方式：**左键点击树木/礁石自动走近砍采**、**`Space / F` 或点击底部同步变身的红键（`🪓 挥斧伐木 / ⛏️ 挥镐采矿 / 🌾 挥锄开垦 / 🪣 水桶浇水`）直接挥动**，以及靠近按 **`E`** 自动换工具采集。
- **外海岛屿沙滩/码头重登船 Bug 根治（`src/world/chunks/ChunkManager.js`、`src/core/clickToMove.js`、`src/core/playerController.js`、`src/main.js`）**：
  - `findNearestBeachLanding` 靠泊点自动收紧至距干沙滩 `2.2m–3.4m` 浅水带，避免小船停在深海沟导致玩家够不到；将 `board_boat` 交互半径由 `3.6m` 扩至 **`8.2m`**（船舱卸货扩至 `7.2m`），同时支持步行直接**左键点击停泊小船**自动走近或一键跳回船舱；登岛后人物朝向自动面向岛屿内陆。
- **场景切换与跨海域航行卡顿根治（`src/core/lightPool.js`、`src/town.js`、`src/world/chunks/ChunkManager.js`、`src/sandbox/buildModeRenderer.js`、`src/main.js`）**：
  - **彻底消除运行时 WebGL 着色器重编译卡顿**：将 `lightPool.js` 由动态切换 `PointLight.visible`（每次移动/进出屋改变 `NUM_POINT_LIGHTS` 强制重编译 50+ PBR 着色器）重构为 **固定 8 槽静态光源池（`fixedPoolSize = 8`，零 `scene.traverse` 轮询、零着色器重编译）**；同步移除 `town.js` 进出屋顶淡出时的 `m.transparent / m.needsUpdate = true` 切换；
  - **消除水面二次重绘与区块突发挂载尖峰**：将 `chunkManager.root`、`buildModeRenderer.root`、`coreResources.root`、`meadow.group` 与工具粒子池纳入 `refractionHiddenObjects`（削减 50%+ 水面折射冗余 Draw Call）；`ChunkManager` 新增 `flushMountQueue(2)` 分帧挂载队列（每帧最多挂载 2 个最近区块）；`buildModeRenderer` 停止 60fps 重复上传静止山泉/水带矩阵；4 项动态 `[E]` 检测加位移即时刷新 + 10Hz 节流缓存。
- **验证与构建**：`npm test` **82/82 PASS**、`npm run test:economy` **14/14 PASS**、`npm run build` 通过（PC 主入口 `161.50 kB gzip < 250 kB`）；`1440×900` 9 项实机 Chrome QA（含手持 3D 斧头砍伐静水湾阔叶树 `+3` 原木、松涛木岛登岛后再一键重登船、固定 8 槽光源池、0 报错）与 `verify-v32-ecology-browser.mjs`（18/18 物种 / 57 实例 / 0 报错）全部通过。

## [v4.0.0-beta] - 2026-12-08（YOIsland v4.0-beta 第一部分核心玩法全闭环 + 全域空气墙彻底根治 + 1440×900 实机 QA 零报错）
- **全域“空气墙”与碰撞系统根治（`src/main.js`、`src/town.js`、`src/town/islandLandmarks.js`、`src/environment.js`、`src/boat.js`、`src/core/playerController.js`、`src/core/clickToMove.js`）**：
  - **外海幽灵礁石空气墙彻底清除**：为 `allWaterColliders`（苔藓小岛、栈桥桩柱、双桅商船）绑定 `_worldX / _worldZ` 并在 `FloatingOrigin` 每次 512m 重定位时执行 `syncCoreWaterCollidersToOrigin()`，返航距静水湾 `< 220m` 自动平滑归零原点；修复 `getWaterZoneAt`、`town.getWalkableElevation` 与全部静水湾专属 `[E]` 交互点的世界坐标与范围判定；
  - **陆地/门框/斜坡/自建栈桥全通透**：移除推开木门后残留的突兀门框挡板碰撞；收紧山坡民居、7 座地标与苔藓小岛的过胖圆形包围盒；放宽坡度截断阈值（`0.92 → 1.55`）并收紧船体与岸线防卡参数；接入 `town.setExtraWalkableSampler`，让玩家自建的 `木栈桥地板 / 石地基 / 造船台基座` 跨海面与护岸 100% 丝滑可行走；将 `town.resolveLandCollisions` 严格限定在静水湾核心区内，绝不污染外海岛屿。
- **第一部分核心玩法全闭环（6 大系统实装）**：
  1. **静水湾 38 处原生可采集再生资源（`src/sandbox/coreResources.js`、`src/sandbox/gatheringSystem.js`）**：在静水湾林坡、竹畔、礁岩与花坡布设 38 处原生松树、翠竹丛、海岸巨石与野生海风亚麻丛（4 Draw Call GPU 实例化，采后写入 `0,0` 差分存档并随换日自然再生）；补齐外岛 8 类生态采集点定义，并支持步行 `[E]` 或手持工具直接采集。
  2. **外海群岛真实靠岸登岛、徒步与采集（`src/world/chunks/ChunkManager.js`、`src/core/playerController.js`、`src/main.js`）**：实装外岛木码头（松涛木岛 / 白崖矿岛）与任意无人岛干沙滩自动探测靠岸 `[E]`，登岛后可在外岛地面与木码头自由徒步、直接砍树采矿与拜访白崖铁匠「老铜」，返回船边按 `[E]` 登船返航。
  3. **完整手工作坊加工与锻造链（`src/sandbox/craftingRecipes.js`、`src/sandbox/craftingModal.js/.css`、`src/sandbox/partRegistry.js`、`src/save/migrateV9toV10.js`）**：新增按需懒加载工坊加工台（`K` 键 / 工具栏 / 建造模式 / 老周工坊工作台 / 白崖老铜锻炉直达，仅 `1.77 kB gzip`），覆盖木工台（木板/纤维绳/帆布/铁钉/自由田种子袋）、海风纺车与白崖铁匠老铜（铜钉/黄铜齿轮 `brass_gear`）；移除建造模式无限刷材按钮，改为一次性「🎁 老周开局赠礼」。
  4. **自由田地完整周期、收集箱取出、天然山泉、水泵扬程与水陆校验（`src/sandbox/buildGrid.js`、`src/sandbox/buildModeRenderer.js`、`src/sandbox/buildModeUI.js`、`src/sim/waterSim.js`、`src/sim/itemTransport.js`）**：实装 `tilled_soil` 播种/3D 幼苗与成熟显示/收获全周期；收集木箱支持建造模式与步行 `[E]` 一键取出；静水湾固定生成 2 处永久天然淡水山泉（移除调试刷泉按钮）；风力/手摇水泵支持 `+0..+4` 扬程调整与海/淡水自动识别；建造模式放置零件严格校验水陆地形并支持 WASD 镜头平移联动网格中心。
  5. **实船物理货舱与造船台三阶成长（`src/core/gameState.js`、`src/ships/shipyardUI.js`、`src/main.js`）**：实装真实船舱库存 `ships.cargo`（严格受船上货箱格数上限约束，真实载重 `cargoMass` 实时影响吃水比 `d = M/B` 与航速，支持船边 `[E]` 与造船台一键卸货）；造船台开放合法材料驱动的 **Lv1 (4×8) → Lv2 (6×12) → Lv3 (8×20)** 阶梯升级与对应模板解锁。
  6. **实机 Chrome QA 捕获并根治的 3 处隐藏体验问题（`src/main.js`、`src/style.css`）**：修复 4 项动态 `[E]` 交互因 `interactionSystem` 先调 `canInteract()` 导致缓存为空的触发 Bug；修复建造模式 Toast 遮挡顶栏、步行模式新手手账气泡重叠 `1–5` 手持工具栏，以及左下角快捷键图例过宽触碰底栏的 UI 排版问题。
- **验证与构建**：`npm test` **82/82 PASS**（新增 `tests/v40_part1_loop.test.mjs` 5 项全闭环单元测试）；`npm run test:economy` **14/14 PASS**；`npm run build` + `check-build-budget.mjs` 通过（PC 主入口 **`156.05 kB gzip < 250 kB`**）；`verify-v32-ecology-browser.mjs`（18/18 物种 / 57 实例 / 0 报错）与 `1440×900` 实机 7 项全流程 Chrome QA（含 920m 原点重定位、工坊加工、建造模式、造船台升级、松涛木岛实机登岛步行 2.58m 与外岛/静水湾双端采集，存证渲染位于 `docs/renders/v40_part1_qa/`）全部 **0 报错通过**。

## [v4.0.0-alpha] - 2026-12-07（YOIsland / YourOwnIsland v4.0-alpha 正式启航：三圈开放群岛流式世界 · 1m 自由建造与 4Hz 物理机关模拟 · 0.5m 模块化造船台与实机风帆航行）
- **品牌焕新与 GDD v4.0 正式定案（`docs/GDD_V4_TIDECRAFT.md`、`src/save/migrateV9toV10.js`、`src/core/gameState.js`、`index.html`、`src/core/introFlyover.js`）**：
  - 正式升级为 **《YOIsland（YourOwnIsland）》**，保留「**静水湾**」作为起点海湾与 100% 既有渔村、35 鱼生态、四港商贸与 18/18 活态生态资产；
  - 实装纯函数无损、100% 幂等 `migrateSaveV9ToV10` 迁移管线（`v40SchemaVersion: 10`，向下完全兼容 `v1..v9` 与全部既有测试），自动将 12 格向阳菜地平滑映射至 1m 自由田地坐标并初始化群岛世界种子、建造材料袋与初始木筏蓝图。
- **M0 + M4 三圈开放群岛流式海域、浮点原点重定位与 IndexedDB 差分存档（`src/world/worldSeed.js`、`src/world/FloatingOrigin.js`、`src/world/chunks/`、`src/save/idbStore.js`、`src/boat.js`、`src/core/clickToMove.js`）**：
  - 解除旧版 `172m`/`171m` 海域半径硬锁，支持 3000m+ 开放群岛自由航行；以 `CHUNK_SIZE = 128m` 居中分块保护核心 3×3 静水湾，并在外海维持 5×5 动态区块窗口（Web Worker 异步生成 + `FloatingOrigin` 512m 零漂移重定位 + 水面无缝跟随）；
  - 确定性生成 5 座中圈主题岛（首期精雕 **松涛木岛 `pinewave_isle`**（南/东南灯塔 450–600m 视线内）与 **白崖矿岛 `whitecliff_isle`**，配 5 座歇脚小礁与外海随机礁屿），支持岛屿发现记录、资源点采集与 `+3` 天自然再生及 IndexedDB 四库双槽防损存档。
- **M1 + M2 1m 自由建造、手持工具采集、9 大机关与 4Hz 物理模拟及游戏时钟睡眠追赶（`src/sandbox/`、`src/sim/`、`src/core/sleepSequence.js`、`src/core/cameraDirector.js`）**：
  - 顶部 HUD 新增按需懒加载 **`建造 (C)`** 面板（`buildModeUI.js/.css`，`60°` 俯视镜头 + WASD 平移 + `R` 旋转 + `Tab` 切层 + 左键放置/右键 100% 返还拆除 + 悬停格点水位/转力/作物/木箱实时检测），打开时自动隐去常规 HUD 零遮挡；步行户外新增 **`1–5` 手持工具栏**（伐木斧/采矿镐/开垦锄/木水桶/海钓竿）；
  - 上线 `tides.js`（每日两次 ±0.6m 潮汐与天气联动风向向量，同步至左上角实时风向潮汐罗盘）、`waterSim.js`（0–8 级水位、竹筒水渠零衰减导流、木水闸强流冲收成熟作物、淡水润田禁用海水）、`powerNet.js`（风车/传动轴/风力水泵/推杆拨板转力网）、`itemTransport.js`（木滑槽滚动、48 格收集木箱与码头停泊船只直装）与 `SimScheduler.js`（固定 4Hz 调度，并在 `sleepSequence.js` 睡醒前严格按 `gameClock` 实际睡眠跨度计算夜间入箱产出，绝不硬编码）。
- **M3 0.5m 模块化自由造船台与实机风帆物理（`src/ships/`、`src/boat.js`）**：
  - 顶部 HUD 新增按需懒加载 **`造船台 (V)`** 面板（`shipyardUI.js/.css`），支持 Lv1(4×8)/Lv2(6×12)/Lv3(8×20) 双层 0.5m 船台网格、全部 8 种船只模块、实时吃水比 `d = M/B` 与超载/倾斜预警、蓝图保存与 `YOISLAND_SHIP:` 分享码；
  - `boat.js` 支持在经典手绘木船与自定义模块化舰船间一键切换，接入 `stepModularShip` 浮力/吃水/风角效率与 **`Q / R` 实时调帆角**（严守零热键冲突：`C` 建造、`V` 造船台、`B` 鱼护、`E` 交互、`Q/R` 调帆、`1–5` 工具），保持原生硬件 MSAA 直出（**零 `EffectComposer`**）。
- **验证与构建**：`npm test` **77/77 PASS**（含 `v40_migration`、`v40_modular_ships`、`v40_sandbox_sim`、`v40_world_chunks` 与 `v40_integration_smoke`）；`npm run test:economy` **14/14 PASS**；`npm run build` + `check-build-budget.mjs` 通过（PC 主入口 **`149.7 kB gzip < 250 kB`**，`app-build-mode-ui` 与 `app-shipyard-ui` 严格按需懒加载零预载）；`verify-v32-ecology-browser.mjs`（18/18 物种 / 57 实例 / 0 报错）与 `1440×900` 实机三景（主界面 / `C` 建造模式 / `V` 造船台）视觉验收全绿。

## [v3.3.0] - 2026-12-03（45° 对角长焦 2.5D 微缩 3D 视角 + 全场景鼠标左键点击走动/划船 + 90 张 Codex Deluxe 豪华水彩资产全量实装）
- **45° 对角长焦 2.5D 微缩 3D 镜头（`src/core/cameraDirector.js`、`src/main.js`、`src/grass.js`）**：
  - 保留 **100% 完整真实 3D 世界**（全部可推门步入小屋、二阶海景玻璃阳光房、10 尾活体生态鱼缸、9 位绑骨角色与 18 种生态动物），将默认主镜头升级为 **`23°` 长焦近等距视角**（默认偏航 `38°` 对角、俯角 `48°/50°`、跟随距离 `22.8m` 步行 / `32.5m` 划船 / `16.4m` 室内），木栈桥与房屋透视线笔直整齐、立显动物森友会 × 织梦岛式治愈微缩模型质感；
  - 鼠标右键/中键拖动平滑旋转镜头、滚轮缩放、`重置视角` 按钮一键回归 `38°` 对角微缩视角，草地淡出距离同步扩至 `78m → 112m`。
- **全场景鼠标左键点击走动与点击划船（`src/core/clickToMove.js`、`src/core/playerController.js`、`src/boat.js`、`src/main.js`、`index.html`、`src/ui/tutorialGuide.js`）**：
  - **陆地/栈桥/室内左键点击走动**：以 O(1) 二分精化解析光线步进直接命中 `town.getWalkableElevation(x, z)`（自动穿透树冠与屋檐，毫米级贴合木栈桥、台阶、斜坡与室内地板），点击地面生成暖金脉冲圆环并自动平滑走过去（双击或点选 `>5.8m` 远点自动轻快小跑、临近减速停步，内置防卡墙自动停步；点击停泊小船自动走向码头登船位）；按住左键拖动可连续随光标丝滑巡航；
  - **水面左键点击划船**：直交 `y=0` 水平面并激起实时水面涟漪 + 青碧目标波纹环，平滑转舵划向点击水域（点选任意木栈桥附近自动优雅靠泊至 `boatMoorPos`）；键盘 `WASD / 方向键` 完整兼容，随时一键接管并取消点击目标；
  - 同步更新左下角操作图例、新手手账与上下船提示为「左键点击走动/划船 · 右键拖动旋转视角」。
- **90 张 Codex Deluxe & Story v3.4 豪华手绘美术资产全量压缩打包并实机接入（`scripts/pack_codex_deluxe_assets.py`、`public/assets/`、`src/core/assetRegistry.js`、`src/town.js`、`src/environment.js`、`src/underwaterMaterial.js`、`src/town/harborFleet.js`、`src/boat.js` 及全套 UI 面板）**：
  - 全部 90 张新资产精压打包仅 **`5.20 MB`**（整包 `dist/` **`96.36 MB`**，距 `120 MB` 预算仍有 `23.64 MB` 余量，PC 主入口 **`144.53 kB gzip < 250 kB`**）：
    1. **6 张 v3.3 无缝 PBR 3D 场景材质（`public/assets/textures/ghibli/tex_*.jpg`）**：手绘蜜木铆钉栈桥板（`tex_timber_pier.jpg`）、滨海石板鹅卵石广场（`tex_cobble_plaza.jpg`）、阳光海岸细沙（`tex_sand_shore.jpg`）、陶瓦屋顶（`tex_roof_terracotta.jpg`）、滨海砌石墙（`tex_stone_wall.jpg`）与手绘水底焦散（`tex_water_caustics.jpg`）全部实装至 3D 城镇、海床与着色器；
    2. **53 枚透明水彩豪华 UI 图标（`public/assets/icons/{furniture,goods,fleet,crests,cosmetics,achievements}/`）**：16 件家具图标全量替换「阳光房/家具工坊（`H`）」emoji；4 枚 PM3 顶级商品图标上线商贸行情；6 件主帆/货舱改装件、2 艘作业渔船（`f1_trawler / f2_coldchain`）与 2 位总管头像上线造船坞与总管页；6 枚水彩主帆纹章同步 UI 与东港 3D 双桅商船主帆；6 枚成就章节徽章上线「36 成就手账」；3 枚海域祝福徽章上线「泻湖修复」；
    3. **8 枚衣橱与船漆图标 + 3 张主角四季服饰立绘 + 5 张主视觉与四季彩绘（`public/assets/portraits/player/player_*.png`、`public/assets/ui/key_art/`）**：首屏加载帘升级全幅吉卜力主视觉 `key_art_stillwater_hero.jpg`；「设置」抽屉新增 **4 套主角服饰实时换装头像**、**4 款小木船实时 3D 船漆换色**与 **4 张四季水彩明信片点击切季画廊**；
    4. **5 张 UI 大插画 + 18 张叙事手账与信物资产（`public/assets/ui/{postcard_*,stillwater_island_map}.jpg`、`public/assets/ui/story/`、`public/assets/icons/keepsakes/`）**：全岛地图（`M`）升级为 Codex 手绘羊皮纸静水全岛插画叠加实时玩家/小船金标；「早安明信片」新增春夏秋冬水彩顶栏插画；公告板「七日初逢手账」与「邻里羁绊」全面接入 6 张故事插画板、7 位居民传世信物与 5 枚群岛秘藏遗迹图标。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（43/43）= **57/57 全绿**；`npm run build` 零警告通过（PC 主入口 `144.53 kB gzip < 250 kB`，`dist/` `96.36 MB < 120 MB`）；`verify-v32-ecology-browser.mjs`（18/18 物种 / 57 实例 / 0 报错）与实机交互浏览器 QA（实测 45° 对角视角、左键点击划船、左键点击栈桥步行、手绘全岛地图、16 家具图标、6 成就章、衣橱与船漆，50 个网络请求 0 个失败、0 断图、0 报错）全部一次通过。

## [v3.2.6] - 2026-12-03（紧急热修：恢复全部 3D 风吹草地、彻底消除树冠穿模与远景“光秃树干”、移除高开销 Bloom 恢复丝滑原生 60fps）
- **根因定位与四项核心修复（`src/main.js`、`src/core/glbLoader.js`、`src/town/foliageAndProps.js`、`art_pipeline/blender_ag/build_ghibli_fluffy_trees_v2.py`、`src/atmosphere.js`、`src/environment.js`）**：
  1. **全部草地瞬间回归 + 恢复原生 60fps 锐利画质**：`src/grass.js` 原本以 `renderTarget === null` 判断跳过离屏水下折射渲染，新增 `EffectComposer / UnrealBloomPass` 后每帧均为离屏缓冲导致整岛草地被隐藏且增加 10+ 趟全屏模糊拖慢帧率；现已彻底移除 `EffectComposer / Bloom` 回到原生硬件 MSAA 直出与锐利 `ACESFilmicToneMapping`，全岛风吹草地与野花 100% 回归、帧率回到满帧 60fps；
  2. **彻底修复“树冠穿模 + 遇水面/远景变光秃树干”**：Blender 5.3 导出透明叶卡 GLB 时自带 `alphaMode: BLEND` 使 Three.js 置 `depthWrite = false`，导致水面/地形/树干覆写树冠且树叶无视深度遮挡穿盖房屋；现已在 `glbLoader.js` 强制恢复 `depthWrite = true / depthTest = true / alphaTest = 0.32` 并加入 mipmap Alpha 保留因子；
  3. **紧凑 v1 等比新树 v2.1 + 防穿屋间距扩宽**：按旧版树体精确包络（阔叶 `3.22×2.52m`、岸松 `4.18×2.49m`、冷杉 `2.12×2.02m`）重构「平滑球面内芯 + 紧凑蓬松外叶卡」混合树冠（降低 70% Alpha 重绘开销且任意距离永不光秃），同时将 `foliageAndProps.js` 建筑避让半径扩至 `5.6m`、房屋缓冲 `+1.15m` 并设 `frustumCulled = false`，零树穿屋；
  4. **光影与雾效甜点校准**：回正 `atmosphere.js` 9 套天气预设的 `hemiGround`、`fogNear/Far` 与 `environment.js` 草坡基色，保留天蓝柔影、暖奶油房屋与 16 朵吉卜力积云的同时恢复鲜活色彩对比。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（43/43）= **57/57 全绿**；`npm run build` 零警告通过（PC 主入口 `140.73 kB gzip` `< 250 kB`）；四季实机截图与 `verify-v32-ecology-browser.mjs` 生产 `dist/` 浏览器 QA 均确认草地完好、零穿模、零光秃树干、0 报错。

## [v3.2.5] - 2026-12-03（吉卜力空气感渲染全面跃迁：AgX + 柔光奶油 Bloom + 天蓝柔影 + 16 朵立体手绘积云 + Blender 5.3 球形法线蓬松叶卡新树 2.0 + 暖奶油房屋与丝绒草坡）
- **Three.js 吉卜力空气感渲染与光影管线升级（`src/main.js`、`src/atmosphere.js`）**：
  - 切换主渲染器至 **`THREE.AgXToneMapping`** 并接入高/中画质 MSAA HalfFloat `EffectComposer + RenderPass + 轻量奶油 UnrealBloomPass + OutputPass`（低画质自动直出，PC 主入口仅 `+1.4 kB gzip` → `140.78 kB gzip < 250 kB`）；
  - 全量重调 9 套天气预设的光照与空气雾：大幅提亮 `hemiGround` 与天蓝补光 `fillLight`（彻底消除树底、屋檐、栈桥发黑发脏的死黑阴影），将 `fogNear` 前移至中远景过渡带（`96m → 345m`），立刻拉开南湾、村镇与北峰的空气纵深；
  - 接入 Codex 12 张直用吉卜力质感包（`public/assets/textures/ghibli/`，总计仅 **`898 KB`**），并在天空穹顶新增 **16 朵 2×2 手绘蓬松积云环（`cloud_puff_atlas.png`）** 随昼夜晴雨柔光缓慢漂移。
- **Blender 5.3 球形法线蓬松叶卡新树 2.0（`art_pipeline/blender_ag/build_ghibli_fluffy_trees_v2.py`、`public/assets/models/environment/tree_{alder,pine,fir}.glb`、`src/core/glbLoader.js`）**：
  - 全面替换初代实心多边形硬块树冠（v1 原版已完整留存 `art_pipeline/staging/tree_v2/rollback/`），基于 Codex 灰白透明叶簇卡（`leaf_card_{broadleaf,pine,fir}.png`）与柔和树皮（`tex_bark_warm.jpg`）重建阔叶/海樱、海滨松、北峰冷杉三套新树；
  - 逐叶卡写入 **分团球形外放射平滑法线（Spherical Normal Transfer）** + 三阶吉卜力顶点色渐变，在 `glbLoader.js` 中叠加 **双面一致性球面法线 + Fake SSS 柔光透射** 与春夏秋冬动态色板（春樱粉 / 夏嫩绿 / 秋枫橙 / 冬冰蓝雪冠）；不仅彻底消除多边形折痕与黑影，单树面数还**直降 6 倍**（仅 `142–193 KB`），整包 `dist/` 反而净瘦身至 **`91.18 MB`**。
- **暖奶油建筑材质与丝绒低噪草坡调优（`src/town.js`、`src/environment.js`、`src/data/seasonPalettes.js`、`src/core/glbLoader.js`）**：
  - 接入 Codex 无缝手绘贴图（`tex_plaster_warm_cream.jpg`、`tex_roof_shingles_warm.jpg`、`tex_wood_trim_warm.jpg`）全面柔化白墙、亮陶瓦与木框色温，并对建筑 GLB 过暗木框/屋檐做温和提亮；
  - 升级地形与四季草坡为低噪点丝绒黄绿渐变（`colGrassA/B` 与 `seasonPalettes.js` 同步调亮草根暗部），让画面主次更清爽。
- **工具链同步**：修复 `tools/codex-bridge/run_tripo_pipeline.py` Tripo MCP 嵌套 `upload_grant` 解包与 Windows 管道稳定化并实测通过 `HTTP 200` 上传；归档四档 88 张零重复总工单 [CODEX_ART_PACK_DELUXE_4TIERS.md](art_pipeline/brief/CODEX_ART_PACK_DELUXE_4TIERS.md)。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（43/43）共计 **57/57 全绿**；`npm run build` 零警告通过（PC 主入口 **`140.78 kB gzip`** `< 250 kB`，`dist/` **`91.18 MB`** `< 120 MB`）；Cycles 棚拍与 `verify-ghibli-lookdev-browser.mjs` 四季实机对照截图 + `verify-v32-ecology-browser.mjs` 生产 `dist/` 浏览器 QA 全部通过。

## [v3.2.0] - 2026-12-02（`v3.2` 活态海岛生态完整收官：全岛 18/18 生态动物 + 57 实景实例 + 56 尾 GPU 鱼群 · 27/27 全岛实体严格模式全绿 · 26 秒四季 360° 无 UI 1080p 宣传片）
- **`v3.2` Wave 2 剩余 13 种海陆空生态动物全员建模、绑骨与实装（`art_pipeline/blender_ag/build_v32_wave2_wildlife.py`、`public/assets/models/wildlife/obs_*.glb`、`src/world/livingEcologyDirector.js`、`public/assets/models/manifest.json`、`src/core/assetRegistry.js`）**：
  - 全量补齐 **海洋 5 种**（外海跃水微笑海豚 `obs_dolphin` ×2、深蓝慢游斑点鲸鲨 `obs_whale_shark` ×1、南湾礁石 8 腕连续放样章鱼 `obs_reef_octopus` ×2、潮间棘点海星 `obs_tide_star` ×5、外展花冠彩葵岩簇 `obs_anemone` ×5）与 **陆空牧场 8 种**（浅湾涉水惊飞白鹭 `obs_egret` ×2、睡莲绿头鸭 `obs_duck` ×3、花谷翩飞菜粉蝶 `obs_butterfly` ×8、风车村鸡 `obs_hen` ×3、西谷梯田金铃绵羊 `obs_sheep` ×3、山坡蜂蜜兔 `obs_rabbit` ×3、双峰松林赤狐 `obs_fox` ×2、南湾睡莲鼓囊青蛙 `obs_frog` ×4）；
  - 全岛 **18/18 生态动物 GLB 合计仅 `1.11 MB`**（全部 `nonManifold = 0` 全水密且经两张 Cycles 多角度总检板复审），共布设 **57 个实景动物实例 + 56 尾 GPU 实例化浅湾鱼群**，沿用 `SkeletonUtils.clone` 单次缓存加载、`obs_*` 严格观测隔离（零侵入垂钓/渔业定标/经济）与画质档位密度联动（低画质自动减半鱼群与蝶群）。
- **26 秒四季 360° 环岛无 UI 实机宣传片（`scripts/capture-promo-footage.mjs`、`scripts/generate-promo-soundtrack.mjs`、`art_pipeline/promo_video/stillwater_lagoon_promo_v32.mp4`）**：
  - 在 `src/main.js` 新增仅开发服生效的 `import.meta.env.DEV` `window.__CINEMA__` 电影运镜与定步长接口（生产 `dist/` 零字节残留），全屏隐去所有游戏 UI，以锁定 30fps `1920×1080` 实拍 **春·南湾海樱与鱼市 → 夏·灯塔与东港商船干船坞 → 秋·夕阳双峰与旋转风车麦田 → 冬·初雪暖灯全岛全景** 360° 环岛运镜；
  - 配套原创 26.5s 48kHz 立体声吉卜力海岸配乐，经 HyperFrames `check` 与硬件 GPU `delivery` 渲染导出 `stillwater_lagoon_promo_v32.mp4` 及轻量共享版，并通过 `ffprobe` 与 5 处解码关键帧复核。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（43/43，已升级校验 18/18 全物种）共计 **57/57 全绿**；`scripts/anim-qa-capture.mjs` 全岛 **27/27 实体（9 角色 + 18 生态动物，29 项严格测试）全部 PASS**；`npm run build` 零警告通过（PC 主入口 **`139.38 kB gzip`** `< 250 kB`，`dist/` **`91.214 MB`** `< 120 MB`）；`verify-v32-ecology-browser.mjs`（确认 `speciesLoadedCount = 18 / totalWildlifeActors = 57`）与 `verify-v30-browser.mjs` 实机 `1440×900` 全部 **0 报错**。

## [v3.2.0-wave1] - 2026-12-02（`v3.2` 活态海岛生态 Wave 1 正式上线：南湾鱼市前景五件套 · 5 种 Blender 5.3 绑骨生态动物 + 56 尾 GPU 浅湾鱼群 · 全岛 14/14 实体严格模式全绿）
- **南湾鱼市 5 件前景道具与 5 种活态海岛动物 Blender 5.3 水粉精模（`art_pipeline/blender_ag/build_v32_wave1_wildlife_and_market.py`、`public/assets/models/props/prop_market_front_props.glb`、`public/assets/models/wildlife/obs_*.glb`）**：
  - 6 套 GLB 全部通过 `nonManifold = 0` 水密检验与 6 格 Cycles 线性水粉棚拍板逐帧复检，总磁盘体量仅 **`455 KB`（`0.44 MB`）**（`dist/` 实测 **`90.487 MB`**，距 `120 MB` 红线余 **`29.51 MB`**）；
  - **南湾鱼市五件套（`prop_market_front_props.glb`）**：雕木鱼形招牌、碎冰橡木鲜鱼桶、竹编鲜鱼篓（红鲷/青花鱼）、双盘黄铜挂秤、三鱼彩旗串，挂载至 `town.attachMarketFrontPropsGlb()`，与红白雨棚、既有晾鱼架及灯柱 100% 零穿模；
  - **5 种严格观测型野生生物（`obs_*` 命名空间，零影响钓鱼/渔业定标/经济）**：浅湾绿海龟（`obs_green_turtle.glb`，`Swim_Glide / Surface_Breathe / Dive`）、港湾海鸥（`obs_gull.glb`，`Perch_Idle / Fly_Flap / Glide` 码头惊飞回栖 + 东港盘旋）、渔市虎斑猫（`obs_island_cat.glb`，左耳橘斑不对称、`Sit_Idle / Walk / Groom`）、礁石招潮蟹（`obs_fiddler_crab.glb`，严格右巨螯、`Idle_Wave / Scuttle / Duck`）、远海座头鲸（`obs_horizon_whale.glb`，连续放样无缝尾柄、`Swim_Glide / Surface_Arc` 88m 地平线拱背跃水与水雾喷柱）。
- **活态海岛生态导演系统与质量联动（`src/world/livingEcologyDirector.js`、`src/main.js`、`src/town.js`、`src/core/assetRegistry.js`、`public/assets/models/manifest.json`）**：
  - 引入 `SkeletonUtils.clone` 单次缓存蒙皮克隆（5 种动物仅 5 次 HTTP 加载），支持 `setEnabled()` 开关、`setDensity()` 与画质档位联动（低画质/节能模式自动将 GPU 鱼群减半 `56 → 28`）及完整 `dispose()` 清理；
  - 实装 **4 群 × 14 尾 = 56 尾浅湾银鱼/竹荚鱼 GPU 实例化鱼群**（仅 2 Draw Calls），内置头部锁定/尾部摆动顶点着色器、划船接近自动分流避让与 `isNavigableWater` 岸线水深护栏（永不冲滩），并保持在水面折射通道中清晰可见。
- **14/14 实体动作严格巡检与单元测试扩展（`dev/anim-studio/{profiles,main}.js`、`scripts/anim-qa-capture.mjs`、`scripts/verify-v32-ecology-browser.mjs`、`tests/v32_living_ecology.test.mjs`）**：
  - 将全部 5 种 Wave 1 野生生物纳入 `animation-qa.html` 独立动作台（支持水生/飞行动作为非着地态检查且保持严格 Clip/Socket/NaN/断头检测），`scripts/anim-qa-capture.mjs` 全岛 **14/14 实体（9 角色 + 5 生物，16 项严格测试）全部 PASS**；
  - 新增 `tests/v32_living_ecology.test.mjs` 与 `scripts/verify-v32-ecology-browser.mjs` 实机 `1440×900` 南湾鱼市与生态巡检脚本。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（43/43）共计 **57/57 全绿**；`npm run build` 零警告通过（PC 主入口 **`137.28 kB gzip`** `< 250 kB`，`dist/` **`90.487 MB`** `< 120 MB`）；`anim-qa-capture.mjs`、`verify-v30-browser.mjs` 与 `verify-v32-ecology-browser.mjs` 三套 `1440×900` 实机浏览器验收全部 **0 报错**。

## [v3.1.0] - 2026-12-02（`v3.1` 角色动作与独立验收台完整收官：全岛 9/9 角色严格模式全绿 · 5 套老英雄可逆 LOD1 狂减 24.5 万面并释放 8.8 MB Web 包体 · 7 居民全员招牌职业动作上线）
- **5 套老英雄角色可逆 LOD1 瘦身、专属道具与全员骨骼动画（`art_pipeline/blender_ag/upgrade_v31_five_legacy_roster.py`、`public/assets/models/characters/{npc_market,npc_artisan,npc_lighthouse,player,dog}.glb`）**：
  - 全量保留 `v3.0` 原版 GLB 至 `art_pipeline/staging/v31_baseline/rollback/`（完整记录 SHA256 回滚哈希），在保持 100% 造型与水粉质感无损的前提下将 5 套模型总面数由 **`304,116 tris` 降至 `59,331 tris`（净减 `-244,785 tris / -80.5%`）**，单角色 Draw Calls 由 ~60 压缩至 **6 Draw Calls**，为 Web `dist/` 净腾出 **`8.80 MB`** 空间给 `v3.2` 活态动物与 `v3.3` 四季音乐；
  - **阿莲（`npc_market`）**：`76,956 → 13,376 tris`（`1.18 MB`），6 肢刚性骨架 + `Socket_Basket_L / Foot_L / Foot_R` + 蜜藤鲜鱼篮与黄铜手提秤（`Prop_WeighBasket`，`non_mani = 0`）+ 5 段 24fps 嵌入动画（含招牌 `Weigh_Catch`）；
  - **老周（`npc_artisan`）**：`67,124 → 12,720 tris`（`1.17 MB`），6 肢刚性骨架 + `Socket_Rod_R / Foot_L / Foot_R` + 枫木软木握把钓竿与黄铜纺车轮（`Prop_CraftRod`，`non_mani = 0`）+ 5 段 24fps 嵌入动画（含招牌 `Inspect_Rod`）；
  - **海伯（`npc_lighthouse`）**：`76,112 → 14,231 tris`（`1.22 MB`），将发光黄铜玻璃防风灯独立挂载至 `Socket_Lantern_R` 并做**重力反向垂摆动画**，实装 5 段 24fps 嵌入动画（含招牌 `Lift_Lantern` 提灯指海、左手招手/右手稳提灯）；
  - **草帽主角（`player`）**：`72,424 → 14,174 tris`（`0.96 MB`，6 Draw Calls），保留精确 `Rig_*` 枢轴兼容 `src/player.js` 全部 12 项动作与实时鱼竿，补齐 `Socket_Rod_R / Socket_Seat / Foot_L / Foot_R`；
  - **陪伴小狗（`dog`）**：清除游离 `Icosphere`，柔和减面 `11,500 → 4,830 tris`（`0.41 MB`），补齐 `Socket_Collar` 与四爪锚点 `Paw_FL/FR/BL/BR`（12 骨），实装 `Idle / Walk / Run / Swim / Happy` 5 段 24fps 骨骼动画。
- **全岛 7 居民实机职业动作闭环与防双写保护（`src/npcs.js`、`src/wildlife.js`、`dev/anim-studio/{profiles,main}.js`、`scripts/anim-qa-capture.mjs`）**：
  - 全岛 7 位居民全部接入各自地标门前职业待机循环（沈伯拨算盘 / 梅姨展宪章 / 雷船长举望远镜 / 小满搅汤端锅 / 阿莲提篮称鱼 / 老周验枫木竿 / 海伯提灯望海），`npcs.js` 与 `wildlife.js` 统一执行 `!hasAnimations` 防双写护栏确保骨骼动画与程序回退绝不冲突；
  - `scripts/anim-qa-capture.mjs` 全面覆盖 **9/9 全岛角色（11 项严格模式测试）**，全部以 `0` 缺失 Socket、`0` 穿模、`0` NaN、合格滑步阈值 **100% PASS**，同时持续验证 `fault_missing_clip` 与 `fault_foot_slide_5cm` 故障探针准确红牌拦截。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（41/41）共计 **55/55 全绿**；`npm run build` 零警告通过（PC 主入口 **`132.72 kB gzip`** `< 250 kB`，`dist/` 零动作台泄漏）；`anim-qa-capture.mjs` 与 `verify-v30-browser.mjs` 双套 `1440×900` 实机浏览器 QA 全部 **0 报错**。

## [v3.1.0-slice2b] - 2026-12-02（P0 远洋 6 枚水彩特产与港徽全量实机上线 · `v3.2 → v4.0前` 剩余全量美术总工单归档）
- **P0 远洋二港 6 枚手绘水彩图标全面接入商贸总署 UI（`public/assets/icons/{goods,ports}/`、`src/data/economyCatalog.js`、`src/economy/config/expansionConfig.js`、`src/economy/core/farSeaVoyageEngine.js`、`src/ui/economyModal.js`、`src/economy/ui/{TradeMapPanel,PortGuildPanel,FisheryStewardsPanel}.js`）**：
  - 全量上线 Codex 手绘透明水彩 **4 枚远洋特产**（`jade_porcelain.png` 南洋海青琉璃瓷、`oolong_tea.png` 海雾兰香乌龙茶、`aurora_amber.png` 极光冰海蜜蜡、`kelp_gold.png` 寒潮金边海带干）与 **2 枚远洋圆盾港徽**（`port_jade_glaze.png` 南洋琉璃群岛、`port_frost_fjord.png` 霜雾极光峡湾），补齐 `22/22` 商品图标与 `6/6` 港口徽章全图鉴；
  - 全面替换晨昏市集港签、五外港羊皮纸海图、五港商馆页、远洋二港海图启航卡与海外中转仓中的所有远洋 emoji 占位，零白边、零回退。
- **`v3.2 → v4.0前` 剩余全量美术生图总工单（`art_pipeline/brief/CODEX_ART_PACK_PRE_V4_COMPLETE.md`）**：
  - 逐项核对 `STILLWATER_V31_TO_PRE_V4_MASTER_EXECUTION_PLAN.md` 与本机已有资产，剔除已完成的 `P0/P1-A/P1-B/P2`，系统整理 Batch A（13 套 `v3.2` 剩余生态六视图）、Batch B（老三居民道具 + 主角 3 套换装六视图 + 划艇 3 款船漆）、Batch C（`v3.4` 叙事 6 张绘本插画 + 12 枚手账信物）、Batch D（`v4.0` 4 位远洋未来居民六视图与半身立绘）共 44 套母图工单。
- **验证与构建**：`tests/v26_phase4.test.mjs` 新增 P0 6 图标磁盘存在与渲染解析断言；`npm run test:economy`（14/14）+ `npm test`（41/41）共计 **55/55 全绿**；`npm run build` 零警告通过（PC 主入口 **`132.70 kB gzip`** `< 250 kB`）；`scripts/verify-v26-p4-browser.mjs` `1440×900` 实机浏览器 QA 逐帧核验远洋海图卡与琉璃岛市集全部 **0 报错**。

## [v3.1.0-slice2] - 2026-12-02（v3.1 镇区四位居民全员收官：梅姨 / 雷船长 / 小满 Blender 5.3 净权精修、手建专属道具与 4/4 严格模式通告放行）
- **梅姨 / 雷船长 / 小满 Blender 5.3 全员升级与零穿模验收（`art_pipeline/blender_ag/upgrade_v31_three_residents.py`、`public/assets/models/characters/{npc_mayor,npc_harbormaster,npc_chef}.glb`）**：
  - 全员实施 UV 缝焊连通域修手 + UV 缝锁焊拉普拉斯腋下柔滑净权（零 UV 缝裂、零围裙/披肩/大衣拉丝）与双段前臂骨 `Forearm.L / Forearm.R`，并按 `dev/anim-studio/profiles.js` 补齐全部标准挂点与双足接触锚点（`Foot_L / Foot_R`），保留全部 v3.0 原始 GLB 至 `art_pipeline/staging/v31_baseline/rollback/` 以供一键回滚；
  - **梅姨（`npc_mayor`）**：手建羊皮自治卷轴与珊瑚红火漆飘带（`Prop_CharterScroll`，`436 tris`，整人 `4,406 tris`、`1.886 MB`），实装 24fps 3.0s `Unroll_Charter` 双手展卷审阅与微笑点头循环；
  - **雷船长（`npc_harbormaster`）**：手建三节伸缩黄铜皮革青镜片望远镜（`Prop_Spyglass`，`220 tris`，整人 `4,190 tris`、`1.651 MB`），实装 24fps 3.2s `Scan_Horizon`（右眼稳托于白帽檐下方 ±18° 平扫海面，零穿帽檐且左腰皮套零拉扯）；
  - **小满（`npc_chef`）**：手建浮雕小鱼陶土双耳香草鱼汤锅（`Prop_SoupPot`，`500 tris`）与蜜木汤勺（`Prop_Ladle`，`92 tris`，整人 `4,562 tris`、`1.602 MB`），同步实装 `Stir_Soup`（2.5s 画圈搅汤）与 `Serve_Soup`（2.75s 双手捧锅献汤）双招牌动作；
  - 全部 3 套新增道具均为 **`non_mani = 0` 水密拓扑**，三套 GLB 合计仅增 **`+147 KB`**（Web 总包体充裕保持在 `120 MB` 红线内）。
- **四位镇区居民全员实机联动与严格模式 4/4 全绿（`src/npcs.js`、`dev/anim-studio/profiles.js`、`scripts/anim-qa-capture.mjs`）**：
  - 四位镇区新居民（沈伯 `Count_Abacus`、梅姨 `Unroll_Charter`、雷船长 `Scan_Horizon`、小满 `Stir_Soup ↔ Serve_Soup`）在各自地标门前按自然节律演绎职业动作，玩家靠近 `< 3.6m` 丝滑过渡至 `Wave` 招手与 `Talk` 对话；
  - 升级 `scripts/anim-qa-capture.mjs` 实机自动化强断言 **4 位镇区居民 × 5 段招牌职业动作** 在 `animation-qa.html` **严格模式（`strict=1`）下 100% PASS**（`0` 缺失 Socket、`0.00 cm` 滑步、`0.00 cm` 悬空、`0` NaN），同步保留 `fault_missing_clip` 与 `fault_foot_slide_5cm` 故障探针红牌反证；
  - 完整同步根目录联合 [`美术日志.md`](../美术日志.md)（保留 Codex 同批产出的 `P0` 远洋图标与 `P1-A/B` 11 种海洋与陆空动物六视图记录）。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（41/41）共计 **55/55 全绿**；`npm run build` 零警告通过（PC 主入口 **`132.70 kB gzip`** `< 250 kB`）；`anim-qa-capture.mjs` 与 `verify-v30-browser.mjs` 双套 `1440×900` 实机浏览器验收全部 **0 报错**。

## [v3.1.0-slice1] - 2026-12-02（v3.1 黄金首样落地：沈伯 Blender 5.3 净权修手与 `Count_Abacus` 职业动作严格模式放行 · 南湾水面与 12 格菜园实景精修 · 联合《美术日志》归档）
- **沈伯（`npc_exchange`）v3.1 黄金首样实装与严格模式放行（`art_pipeline/blender_ag/upgrade_v31_npc_exchange.py`、`public/assets/models/characters/npc_exchange.glb`、`src/npcs.js`）**：
  - 按 Codex `r01` 六视图与细节条精修：以 UV 缝焊连通域泛洪彻底清除原模型 `Leg.L/R` 误抓指尖的拉丝权坑，并锁护腰间小算盘防 `Wave` 拉伸；新增 `Forearm.L / Forearm.R` 自然弯肘前臂骨与 4 枚标准 Socket（`Socket_Abacus_L / Socket_Glasses / Foot_L / Foot_R`）；
  - 手建 `788 tris` 零非流形（`non_mani = 0`）核桃木黄铜角 5 档中式算盘（`Prop_Abacus`，整人 `4,758 tris`，`1.915 MB`，保留旧版回滚备份），实装 24fps 3.0s `Count_Abacus` 职业动作（左手托盘、右手三拍拨珠、抬头微笑致意、零滑步），并在交易所门口实机联动（闲置拨算盘 → 走近丝滑切招手与对话）；
  - 经 6 格 Cycles 棚拍板（`SHENBO_V31_AUDIT_BOARD.png`）与独立 `animation-qa.html` **严格模式（`strict=1`）全绿通过**（0 缺失 Socket、0 滑步、0 报错），同步保留对未升级居民（梅姨 `Unroll_Charter`）及 5 cm 滑步探针的红牌拦截能力。
- **南湾水面高光与 12 格向阳菜园实景升级（`src/water.js`、`src/town/farmGarden3d.js`、`src/main.js`、`src/core/interactionSystem.js`）**：
  - 柔化近船水面高光使浮漂、钓线与水下游鱼更清晰；升级 12 格菜园为竹架分层红番茄、6 秆分粒黄金麦穗、圆润干湿土垄与木条收获筐，并将交互提示移至通路前沿避免遮挡作物；
  - 统一升级根目录 [`美术日志.md`](../美术日志.md) 为 Codex + Blender 5.3 联合美术日志，并归档下一批 `P0/P1/P2` 生图工单 [`art_pipeline/brief/CODEX_ART_PACK_V31_V32.md`](../art_pipeline/brief/CODEX_ART_PACK_V31_V32.md)。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（41/41）共计 **55/55 全绿**；`npm run build` 零警告通过（PC 主入口 **`132.70 kB gzip`** `< 250 kB`）；`anim-qa-capture.mjs` 与 `verify-v30-browser.mjs` 双套 `1440×900` 实机浏览器验收全部 **0 报错**。

## [v3.1.0-prep] - 2026-12-02（v3.1 首周工程底座：Gold 基线冻结与 9 角色真实驱动审计 · 独立 `animation-qa.html` 动作与接触测试台 · 七日手账居民称呼校准）
- **Gold `v3.0.0` 基线冻结与 9 角色 GLB/实机驱动审计（`scripts/freeze-v31-baseline.mjs` → `art_pipeline/staging/v31_baseline/`）**：
  - 自动导出逐字节 `dist_byte_ledger.json`（总包体 **`102.277 MB`** 十进制，距 `< 120 MB` Web 顶线净余 **`17.723 MB`**；PC 主入口 `131.87 kB gzip` `< 250 kB`）；
  - 直接解析 `public/assets/models/characters/` 全部 9 套 GLB 二进制头并产出 `character_glb_audit.json` 与 `BASELINE_REPORT.md`：确认 4 位镇区新居民（沈伯/梅姨/雷船长/小满）各 `3,970 tris / 1 skin / 7 骨 / 4 段基础 Clip` 均已 HTTP 200 加载，明确记录缺失招牌动作与挂点；同时定位主角/阿莲/老周/海伯 4 套老模型合计 `292,616 tris` 为 `v3.1` 可逆 `LOD1` 重点优化项；
  - 封存匿名 `Schema v9` 黄金夹具 `anonymous_v9_fixture.json` 及南湾/市集/东港三机位 `1440×900` 对照图（`0` 报错）。
- **独立零生产侵入动作测试台（`animation-qa.html`、`dev/anim-studio/{main,profiles,fixtures,metrics,style}.*`、`src/core/glbLoader.js`、`scripts/anim-qa-capture.mjs`）**：
  - 仅在开发服 `/animation-qa.html` 运行，经单元测试硬断言 **`dist/` 生产构建 0 泄漏**；直接复用生产加载器 `loadCharacterGlb` 与 `createPlayerAvatar` 并扩展只读驱动遥测 `getActionTelemetry()`；
  - 覆盖全部 **9 位实装角色** + **3 个强制故障反证探针**（头部断绑 `+22 cm`、支撑脚水平滑步 `5.0 cm`、严格模式缺失职业 `Count_Abacus` Clip）、4 套米制环境夹具（10cm 平地 / 交易所算盘柜台 / 随浪晃动船板 / 12° 斜坡）、4 机位（正/侧/背/`52°` 实机俯角）、`0.25×–2×` 慢放与 `1/60s` 单帧步进、A→B→C 连续转场链、网格/骨架/足迹开关及固定步长 60Hz 接触/滑步/穿模/NaN 自动验收引擎；
  - 新增 `npm run qa:baseline` 与 `npm run qa:anim` 快捷命令。
- **七日手账称呼校准与全量回归**：校准 `src/data/mainStoryArc.js` 中居民档案名为规范称呼（`雷船长 / 沈伯 / 梅姨 / 小满 / 老周`）；`npm run test:economy`（14/14）+ `npm test`（41/41，含新增 `tests/v31_anim_qa.test.mjs` 故障反证与零泄漏测试）共计 **55/55 全绿**；`npm run build`（`131.87 kB gzip`）、`verify-v30-browser.mjs` 与 `anim-qa-capture.mjs` 双套 `1440×900` 实机浏览器 QA 全部 **0 报错**。

## [v3.0.0] - 2026-12-02（《静水群岛 · 完整正式版 Gold Release》：12 秒吉卜力环岛航拍 · 静水七日初逢手账 · 4K 水彩明信片工坊 · 岛屿自定义署名与跨设备存档码）
- **12 秒可跳过吉卜力环岛航拍过场（`src/core/introFlyover.js`、`index.html`、`src/main.js`、`vite.config.js`）**：
  - 独立按需懒加载分块（`app-flyover` 仅 **`1.84 kB gzip`**，零首屏负担）；
  - 全新 Day 1 存档加载幕布淡出后自动起飞：沿 6 点平滑 `CatmullRomCurve3` 航线掠过 **东岸深水商港 → 中央集市广场与双峰翠林 → 西部风车金色麦浪梯田 → 南湾珊瑚泻湖与红顶小屋**，伴随四段式绘本字幕、电影微广角呼吸（`41° → 35°`）与进度条，任意时刻按 `Space / Esc / Enter` 或点击画面即刻丝滑跳过并自然衔接「第 1 天早安明信片」；
  - 老存档静默跳过绝不打扰，随时可在右侧「画风与阳光天气」设置抽屉点击 **`🎬 重温 12 秒吉卜力环岛航拍`** 重温。
- **静水七日初逢手账 · 7 天治愈主线剧情（`src/data/mainStoryArc.js`、`src/ui/dayCycleModals.js`、`src/ui/v1HubModals.js`）**：
  - 串联全岛 7 位居民与核心玩法（初抵红顶小屋 → 南湾渔市与老周手作 → 向阳菜地与西谷风车 → 烟熏鲜香与小满暖灶 → 自治帆影首航东港 → 海风酒馆晨报与商路长约 → 静水自治港扬帆新章），全程非强制、零自由度锁死；
  - 第 1–7 天清晨以鎏金手账章徽融入「早安明信片」（自动代入玩家自定义岛名与当日随心小记）；同步在渔村公告板（`J`）新增可折叠 **`📖 静水七日初逢手账`**，已解锁章节随时回味。
- **4K 静水明信片工坊升级（`src/core/photoMode.js`、`index.html`、`src/style.css`）**：
  - 在原有真实单帧 `3840×2160`（4K UHD）超清拍照基础上升级为 **4 款手绘明信片画框工坊**：**`奶油明信片`**、**`四季邮票框`**（随当前春夏秋冬自动变换水彩镶边与右上角锯齿纪念邮票）、**`金箔火漆框`**（松烟墨细框+烫金双边）与 **`无边框原图`**；
  - 取景器内置 **实时明信片画框预览** 与 **岛名落款输入框**，导出 4K PNG 时自动绘制自定义岛名、当前四季时辰、住民水准 `Lv.X`、鱼种图鉴 `X/35`、成就进度 `Y/36` 及立体朱红火漆邮戳 `静水`（`app-photo` 懒加载分块 `5.53 kB gzip`）。
- **自定义岛屿署名与跨设备存档码 / JSON 备份（`src/core/saveCodec.js`、`src/core/gameState.js`、`src/main.js`、`index.html`）**：
  - 专注 **PC 键鼠体验**（不引入手柄冗余代码），在设置抽屉底部新增 **`🏝️ 岛屿署名、跨设备存档与航拍`** 专区（同步为设置抽屉补齐视口内滚动与输入态快捷键防误触拦截）；
  - 支持最多 16 字自定义岛名（自动同步至左下角标题、浏览器标签页、早安明信片与 4K 明信片火漆落款）；
  - 实现纯 UTF-8 Base64URL + 确定性 FNV-1a 防篡改校验的跨设备存档码（`STILLWATER3:<8位校验>:<载荷>`）一键生成复制、一键导出本地 `.json` 备份，以及粘贴/读取文件热恢复存档（无需强刷页面即可全量同步岛屿/车船/珊瑚/农田/房屋状态，完全兼容 `Schema v1–v9` 无损迁移）。
- **完整正式版验收与构建**：`npm run test:economy`（14/14）+ `npm test`（37/37，含新增 `tests/v30.test.mjs`）共计 **51/51 全绿**；`npm run build` 零警告通过（PC 主入口 **`131.38 kB gzip`** `< 250 kB` 预算，`app-flyover` `1.84 kB gzip`，`app-photo` `5.53 kB gzip`）；`scripts/verify-v30-browser.mjs` `1440×900` 实机浏览器 QA 逐项核查新档 12 秒航拍、跳过进入第一章早安明信片、自定义岛名与存档码导出、4K 明信片工坊零重叠实时画框与公告板七日手账全部 **0 报错**。

## [v2.7.0] - 2026-12-02（Blender 5.3 东港干船坞与双渔船水粉精模 · 南湾 3D 活体珊瑚礁与海域祝福 · 8 基座四季光晕 · 36 项《静水全成就手账》）
- **Blender 5.3 Cycles 手绘水粉+AO 烘焙 3 套东港渔业精模（`art_pipeline/blender_ag/build_v27_fishery_glbs.py`、`src/town/harborFleet.js`、`src/core/assetRegistry.js`、`public/assets/models/manifest.json`）**：
  - 将东港干船坞与两艘作业渔船由程序几何全面升级为单 Draw Call、零非流形（`non_mani = 0`）的 Blender 5.3 Cycles 烘焙 GLB：
    - `prop_east_drydock.glb`（`2,968 tris`）：斜撑木构双联人字吊架、拼缝橡木甲板、红瓦工具棚、黄铜滑轮、绳缆木桶与暖光港灯；
    - `prop_fishing_trawler.glb`（`1,176 tris`）：弧面海松绿木船壳、内嵌橡木甲板、红瓦驾驶舱、船尾渔网卷筒与木鱼篓；
    - `prop_fishing_coldchain.glb`（`1,372 tris`）：流线深蓝远洋船壳、双层海松绿顶驾驶桥、冰蓝保温鱼舱盖、救生圈与雷达导航桅杆；
  - 经前/后 3/4 双视角棚拍复检零穿模、零悬空后无缝热替换进东港深水海湾。
- **放生回响 3D 活体珊瑚礁培育、3 日海域祝福与 8 处公共美化基座四季光晕（`src/systems/longTermEcologySystem.js`、`src/world/coralReef.js`、`src/town/plazaDecor.js`、`src/ui/v1HubModals.js`）**：
  - 无缝对接既有 `Schema v9` `economy.longTermProgression` 字段（零存档结构破坏）；
  - **南湾 3D 活体珊瑚礁（Stage 0–3，仅 3 个 `InstancedMesh` Draw Call）**：消耗放生回响在南湾浅海底实景培育 18 → 42 → 72 簇手绘粉/紫/松石珊瑚穹丘、鹿角珊瑚扇与金珠海星，Stage 2/3 清晨自动回馈 `+4 / +8` 放生回响并永久提升王冠大物概率，Stage 3 星夜泛起柔和荧光；
  - **3 款 3 日海域祝福**（`顺风清潮祝福` / `王冠大物眷顾 +18%` / `海风丰饶祝福 +6 回响`）与 **8 处公共美化基座四季光晕涂装**（`春樱花蔓 / 夏夜萤灯 / 秋枫金穗 / 冬雪暖绒`，单 Draw Call 环绕光晕，首次 1 装饰章解锁后免费随心切换）。
- **统一《静水群岛全成就手账（36 项）》（`src/data/achievementsCatalog.js`、`src/ui/compendiumModal.js`、`vite.config.js`）**：
  - 渔村公告板（`J`）新增第 4 单行页签 **`🏆 36 成就手账`**（按需异步分包 `app-compendium` `4.26 kB gzip`，零主包负担），纯确定性实时追踪 6 大章节 × 6 项共 **36 项治愈里程碑**（垂钓图鉴、菜地料理阳光房、工坊干船坞三礁、商队改装远洋、酒馆商馆总管、邻里四季传奇）。
- **验证与构建**：`npm run test:economy`（14/14）+ `npm test`（32/32，含新增 `tests/v27.test.mjs`）共计 **46/46 全绿**；`npm run build` 零警告通过（PC 主入口 **`128.25 kB gzip`** `< 250 kB`）；`scripts/verify-v27-browser.mjs` `1440×900` 实机浏览器 QA 确认 3 套新 GLB 全员 200 加载，南湾 3D 活体珊瑚礁、东港 5 船同框精模、36 成就手账与公告板单行 4 页签全部 **0 报错**。

## [v2.6.0] - 2026-12-02（Phase 4 正式收官：东港 3D 干船坞与双渔船 · 手钓定标与生态护渔回响 · 两位工钱罐总管 · 远洋二港拼图通航）
- **东港干船坞、手钓定标与 2 艘独立作业渔船（`src/economy/core/fisheryFleetEngine.js`、`src/town/harborFleet.js`、`src/main.js`）**：
  - **一次性买断东港干船坞（`3,000` 贝币）**：落成后立即在东港内湾实景呈现 3D 木构干船坞吊架与暖光泊位，解锁打造 **浅湾拖网艇（`f1_trawler`）** 与 **远洋冷链船（`f2_coldchain`）**（两艘渔船待命时随波浮于东港碧水、出航时自动离泊）；
  - **手钓不可替代 + 生态护渔双模式**：8 大近远海渔场（直连既有浅水内湾与外海三礁）严格要求玩家亲手垂钓发现 ≥3 种鱼类方可定标（渔船永不替代手钓发现鱼种与钓获鱼王）；渔船返港标准鲜鱼直入静水港仓，**完全独立于鱼护 8 份/日分装上限**；勾选「生态护渔模式」后鲜鱼减半、实得放生回响（`+18..+56`）并赋予该水域 3 日生态丰饶增益；支持每日昏市自动出海（严守 `150` 贝币安全垫）。
- **两位「预存工钱罐」岛屿总管（`src/economy/core/stewardsEngine.js`）**：
  - 聘请 **田园工坊总管（日薪 30 贝币）** 与 **海务大副（日薪 35 贝币）** 后可自愿向各自工钱罐存币并随时零手续费全额取回；
  - 严格执行**零主钱包扣费铁律**：每日薪水仅自工钱罐扣除，余额不足自动温和歇业（`paused_no_wage`），绝不扣动主钱包贝币；支持自动收菜浇水存仓、按显式规则盈利排产工坊、自动清关盈利到港商船与代交海运长约存货。
- **远洋二港确定性四源海图拼图通航与远洋特产实装（`src/economy/core/farSeaVoyageEngine.js`、`src/economy/core/overseasGuildEngine.js`、`src/economy/ui/FisheryStewardsPanel.js`、`src/ui/economyModal.js`）**：
  - 商贸总署新增第 7 主页签 **`🎣 渔船与总管`**（全量归入 `app-economy-panel` 懒加载分包，单行七页签无换行），涵盖「干船坞与 2 艘渔船 / 两位工钱罐总管 / 远洋二港海图启航」三联子视图；
  - 集齐 `手钓定标 / 近海商馆 Lv.2 / 酒馆请茶 / 海运长约` 四源确定性海图碎片（零随机卡关）即可筹资正式通航 **南洋琉璃群岛（`jade_glaze`）** 与 **霜雾极光峡湾（`frost_fjord`）**，立即在晨昏市集行情、五外港羊皮纸海图、派船装货台与 4 船往返托管中开放 **南洋海青琉璃瓷 / 海雾兰香乌龙茶 / 极光冰海蜜蜡 / 寒潮金边海带干** 实时跨海套利与商馆升级。
- **v2.6.0 全量收官验收与构建**：`scripts/verify-economy-v2.mjs` 完整覆盖 **14/14 全绿**（新增 **Test 13** 干船坞/手钓定标/双渔船独立于 8 份分装上限/生态护渔回响 + **Test 14** 两位总管工钱罐零主钱包扣费/远洋四源海图拼合与琉璃岛真实跨海航次）；`npm test` **28/28 PASS**（含新增 `tests/v26_phase4.test.mjs`，合计 **42/42 全绿**）；`npm run build` 零警告通过（PC 主入口 **`127.84 kB gzip`** `< 250 kB`）；`scripts/verify-v26-p4-browser.mjs` `1440×900` 实机浏览器 QA 5 张全场景截图（干船坞双渔船、工钱罐总管、远洋海图解锁、琉璃岛实时行情、东港 3D 干船坞+双商船+双渔船全景）全部 **0 报错、0 穿模、0 搁浅**。

## [v2.6.0-phase3] - 2026-12-02（海风酒馆情报中枢 · 晨报正向贸易事件与每周海运契约 · 五港商馆 Lv.1–5 与 24 格海外中转仓）
- **海风酒馆情报中枢与正向晨报引擎（`src/economy/core/tavernHeraldEngine.js`、`src/economy/ui/TavernHeraldPanel.js`、`src/systems/economyEngine.js`、`src/main.js`）**：
  - **开港 5 日绝对静默 + 正向单向脉冲**：严格守卫 `Day 1–5` 零事件触发（保障基础测试与开荒体验零漂移）；自第 6 天起按确定性种子提前 2 日预告并激活 3 日期正向贸易晨报（`+9%..+12%` 需求脉冲），全部并入既有 `[0.70, 1.45]` 与每日 `±0.12` 阻尼护栏，零恶性崩盘；市集行情表同步显示暖金晨报横幅与受惠商品 `🔥晨报` 徽章；
  - **每周长期海运契约（永久零违约金）**：每周刷新 3 份外港长约，最多同时承接 2 份；商船抵港结案自动计入交割进度，并支持在酒馆面板一键将目的港主仓/中转仓存货直接交割，完成即颁高额赏金与商馆声望，逾期自动作废绝不扣金币或声望；
  - **每日请船客喝海茶（35 贝币/日）**：获赠 +1 枚传闻碎片、刷新 2 日有效外海洄游鱼讯并累积确定性远洋海图碎片；小满 NPC 对话新增「海风晨报 · 请茶与海运契约」一键直达入口。
- **五港商馆 Lv.1–5、24 格独立海外中转仓与远洋海图拼图进度（`src/economy/core/overseasGuildEngine.js`、`src/economy/ui/PortGuildPanel.js`、`index.html`、`src/ui/economyModal.js`、`src/ui/economyModal.css`）**：
  - 商贸总署新增第 6 主页签 **`🍺 酒馆情报与商馆`**（全量归入 `app-economy-panel` 按需懒加载分块），内置「海风晨报与每周契约」与「五港商馆与中转仓」双子视角；
  - 近海 3 港（及后续远洋 2 港）支持永久只升不降的 **Lv.1–5 商馆晋升阶梯**：逐级提供 `-2%..-10%` 运费优惠（叠加仍遵守 `≥55%` 硬下限）、Lv.2+ 每日港市额度 `+2..+5` 件并点亮远洋海图商馆碎片、**Lv.3 永久开启 24 格独立海外中转仓**（与 48 格主港仓完全隔离，支持免费零损耗双向调拨屯货）、Lv.4 抵港结案 `+2%` 商馆返佣、**Lv.5 永久解锁本港专属水彩主帆纹章**并同步可涂装至 3D 东港商船；
  - 底部实时呈现 `南洋琉璃群岛` 与 `霜雾极光峡湾` 确定性四源海图拼图进度卡（零随机卡关）。
- **验证与构建**：`scripts/verify-economy-v2.mjs` 扩展至 **12/12 全绿**（新增 **Test 11** 晨报 D1–D5 静默/正向边界/契约交割与零违约过期 + **Test 12** 商馆 Lv.1–5 单调晋升/24 格中转仓上限隔离/Lv.5 纹章解锁/0.55 运费硬下限）；`npm test`（26/26，含新增 `tests/v26_phase3.test.mjs`）共计 **38/38 全绿**；`npm run build` 零警告通过（PC 主入口 **`126.57 kB gzip`** `< 250 kB`）；`scripts/verify-v26-p3-browser.mjs` `1440×900` 实机浏览器 QA 全部 **0 报错**。

## [v2.6.0-phase2] - 2026-12-02（14 日纯原生 SVG 行情走势图 · 五外港羊皮纸海图 · 4 船往返托管与三槽改装工坊 · 3D 东港主帆水彩纹章）
- **14 日纯原生 SVG 行情走势图与跨港价差速览（`src/economy/ui/PriceSparklineSvg.js`、`src/ui/economyModal.js`、`src/ui/economyModal.css`）**：
  - 零第三方图表库依赖，在商贸总署「晨昏市集行情」表内直接绘制 18 种商品近 14 日倍率迷你折线（含 `1.00` 虚线基准带、涨绿/跌红/稳金走势着色与末端光点）及跨港最优毛价差标签（如 `→白崖岛 +18`）。
- **五外港交互式羊皮纸海图与 4 船托管/三槽船坞改装工坊（`src/economy/ui/TradeMapPanel.js`、`src/economy/ui/FleetShipyardModal.js`、`vite.config.js`）**：
  - 群岛海运贸易页新增三子视角切换（**`五外港海图与派船` / `4 船往返托管` / `三槽改装与主帆纹章`**），全量归入按需懒加载分块 `app-economy-panel`（零阻塞首屏）；
  - 羊皮纸海图升级展示静水母港 + 近海 3 港（含商馆等级标记）+ 远洋 2 港（`南洋琉璃群岛`、`霜雾极光峡湾` 虚线航道与 4 碎片海图解锁进度）及实时在途商船编号徽标；
  - 4 船托管面板支持自由开关每日昏市自动往返、配置母港/外港与去回程策略（`优先清仓 / 高利套利 / 原料补货留仓`）、设置最低净利门槛与零花钱安全垫并实时预览双程装运效益；船坞工坊支持一键打造与装卸 6 件主帆/货舱改装件与 6 枚水彩船帆纹章。
- **3D 东港双桅商船主帆水彩纹章联动（`src/town/harborFleet.js`、`src/main.js`）**：
  - 仅单向读取 `merchantFleetExt[slot].mods.crestId`，通过缓存的离屏 `256×256` `CanvasTexture` 为每艘东港商船主桅实时悬挂双面随风摆动的水彩纹章徽牌（`静水碧波 / 海樱落瓣 / 珊瑚暖阳 / 白崖铁锚 / 王都星盘 / 极光蓝鲸`），与顶部宪章三角旗及星夜桅灯共存零穿模。
- **验证与构建**：`npm run test:economy`（10/10）+ `npm test`（23/23，含新增 `tests/v26_phase2.test.mjs`）共计 **33/33 全绿**；`npm run build` 零警告通过（PC 主入口 **`126.50 kB gzip`** `< 250 kB`）；`scripts/verify-v26-p2-browser.mjs` `1440×900` 实机截图巡检 18 条 SVG 走势图、五外港海图、自动托管面板、三槽改装打造装配与 3D 东港商船主帆纹章全部 **0 报错**。

## [v2.6.0-phase1] - 2026-12-02（v2.6 终极海运渔业架构归档 · Schema v9 无损迁移 · 14 日行情快照 · 4 船往返托管与三槽改装核心）
- **架构蓝图正式落盘（[`docs/ECONOMY_EXPANSION_V26_ARCHITECTURE.md`](./ECONOMY_EXPANSION_V26_ARCHITECTURE.md)）**：完整定稿「5 外港 × 6 艘船 × 2 位工钱罐总管 × 三轨货币 × 确定性四源海图」架构规范并对齐既有 `v2.5.0` 端口/商品 ID 与 `Schema v9` 编号。
- **只读扩展配置注册表与 Schema v8 → v9 幂等无损迁移（`src/economy/config/expansionConfig.js`、`src/economy/config/heraldEventsConfig.js`、`src/economy/core/migrationV9.js`、`src/core/gameState.js`）**：
  - 冻结原 4 港 18 商品基线，注册远洋 2 港（`jade_glaze` 南洋琉璃群岛 / `frost_fjord` 霜雾极光峡湾）、8 种扩展商品（4 PM3 精工 + 4 远洋特产）、1–4 号船天生特性（1 号船零偏置基准）、6 件可打造改装件（主帆 3 + 货舱 3）、6 枚水彩船帆纹章、8 处近远海渔场及 `~75,000` 贝币总消耗池；
  - 存档无损升级至 **`Schema v9`**，连续迁移严格幂等，旧金币、仓库、在途商船、宪章与装饰章 100% 原样保留，且全部托管与总管默认关闭（`enabled: false, wageJarCoins: 0`）。
- **14 日行情快照、纯函数航线估算与 4 船确定性往返托管（`src/economy/core/voyageEstimator.js`、`src/economy/core/autoDispatchPlanner.js`、`src/economy/core/settlementPipeline.js`、`src/systems/economyEngine.js`）**：
  - 晨结自动压入各港各商品 14 日倍率环形快照（`priceHistory`），并落地抵港尾流拖网 `+1 鲜鱼`、生鲜/食品跨港实售鲜度口碑津贴（硬上限 `≤ +7%`）、4 号旗舰传闻碎片与外港声望累积；
  - 运费叠加减免受硬下限 `ceil(0.55 × baseFreight)` 严格约束，减震架单船限生效 2 件 4 舱大件；
  - 昏结新增确定性 `1 → 2 → 3 → 4` 商船自动往返调度（支持 `warehouse_first / arbitrage / restock + keepInWarehouse` 三模式），强制守卫零花钱安全垫（`coins - cost ≥ cashReserve`）与全船队同向同品 8 舱日限，未达标时自动记录 `pauseReason` 温和待风停泊；新增造船厂打造/装配三槽改装件与双程收益预估 API。
- **验证与构建**：`scripts/verify-economy-v2.mjs` 扩展至 **10/10 全绿**（新增 **Test 9** `Schema v8→v9` 幂等迁移与 **Test 10** 4 船 30 日往返托管/现金保护垫/8 舱共享日限/昏结幂等）；`npm test`（20/20，含新增 `tests/v26_phase1.test.mjs`）共计 **30/30 项全绿**；`npm run build` 零警告通过（PC 主入口 **`125.51 kB gzip`**，较 `v2.5.0` 仅增加 `0.02 kB`）。

## [v2.5.0] - 2026-12-01（PC 旗舰画质标准 · 35 鱼全海域图鉴与 4 庆典徽章 · 二阶海景玻璃阳光房与 16 件家具 · 酒馆/交易所无缝步入 · 外海三礁采集与防搁浅召回）
- **确立 PC 旗舰端性能与画质基准（`scripts/check-build-budget.mjs`、`src/main.js`、`src/world/seasonalParticles.js`）**：
  - 明确专注 PC 端高画质沉浸体验，主入口包预算升级至 **`< 250 kB gzip`**（实测仅 `125.49 kB gzip`，保留充足高端扩展余量）；
  - PC 高画质档位默认开启更高水面折射分辨率（`refractionScale: 0.85`）、更充裕动态暖光池（`maxLights: 14`）及更丰盈的 GPU 四季落英/雨雪/庆典花火粒子密度（`MAX_FLAKES: 192` / `MAX_RAIN: 96`）。
- **Codex Batch A 14 张 2D 资产零误差接入 · 35 鱼全生态图鉴与 4 枚庆典釉面徽章（`src/fishCatalog.js`、`src/data/speciesEcology.js`、`src/core/assetRegistry.js`、`src/data/milestones.js`、`src/ui/v1HubModals.js`、`src/ui/dayCycleModals.js`、`public/assets/models/manifest.json`）**：
  - 全量实装 10 种四季限定与外海礁区珍稀鱼类（`春樱鲷 / 海洋翻车鱼 / 鬼蝠鲼 / 黄金秋鲑 / 冰海天使 / 杉木礁叶海马 / 白石礁鹦鹉螺 / 贝珠礁珍珠蝶鱼 / 星光灯笼水母 / 帝王雪蟹`），总物种扩容至 **35/35 种**，配套 3D 游动原型、深度分布、科普生态卡及 `dex_30`（外海三礁博物家）/ `dex_35`（静水群岛全生态大师）里程碑；
  - 村务公告板「泻湖修复」页新增 **静水四季庆典纪念徽章展示架**，完整展示 4 枚金边水彩釉面徽章（`海樱开港祭 / 星夜流萤花火会 / 金麦丰收烘焙节 / 暖灯归航夜`）。
- **家园二阶「海景玻璃阳光房」、16 件手作水粉家具与室内恒温花钵（`src/data/homeDecorCatalog.js`、`src/systems/homeDecorSystem.js`、`src/town/homeSunroomAndDecor.js`、`src/ui/homeDecorModal.js`、`src/ui/homeDecorModal.css`、`src/town.js`、`src/core/gameState.js`）**：
  - 按顶栏 `阳光房（快捷键 H）` 或在自家小屋室内按 `[E]` 打开按需懒加载的绘本装扮工坊（`app-home-decor` 独立分块，零预加载）；
  - 支持 `0.25m` 蓝图网格精准吸附、90° 旋转、收回与 **5 处防卡死红区保护**（正门开合净空/红格小床/生态鱼缸/窗边灶台/杂物柜），允许地毯铺设于实体家具下方，且实体家具实时同步小屋室内碰撞体；
  - 消耗 `480 贝币 + 4 杉木 + 2 玻璃与工具` 即可原地扩建东翼 **海景玻璃阳光房**（零玄关漂移、隐藏 `house_player.glb` 东墙自动开启实木拱门、玻璃斜顶与红瓦屋顶同步柔隐切开、移栽原东侧绣球花至北窗外赏花零穿模），同步解锁 **珊瑚礁全景水族箱（鱼缸上限 `6 → 10` 尾）** 与 **2 只无视冬雪减速的四季恒温花钵**；
  - 存档无损升级至 **`Schema v7 → v8`**。
- **双地标无缝推门步入（`src/town/walkInLandmarks.js`、`src/town/islandLandmarks.js`、`src/town.js`）**：
  - **海滨小酒馆与料理屋（`seaside_tavern`）** 与 **静水中央市集交易所（`grand_market_hall`）** 全面升级为可推门步入建筑：室外完整保留 Blender 5.3 Cycles 2048px 烘焙外观，推门跨入后外观柔隐退场，展现带旋转 OBB 门洞碰撞、暖光大厅、织花过道毯、酒馆红砖吧台熬汤锅、交易所四港粉笔行情板与 `[E]` 室内快捷柜台。
- **外海三礁系船登岛采集、漂流瓶故事、三座远海贸易港剪影与防搁浅召回（`src/data/outerReefsCatalog.js`、`src/town/outerReefsAndPorts.js`、`src/ui/islandMinimap.js`、`src/boat.js`）**：
  - 为 `杉木礁 / 白石礁 / 贝珠礁` 修建带港口暖灯的木栈桥系船泊位与每日幂等发光采集点（杉木礁拾浮木+杉木入仓+8 篇《漂流瓶故事》、白石礁采矿贝料+海盐入仓、贝珠礁拾发光珍珠母贝+星露月光莓种子+15 放生回响）；
  - 四向远海地平线新增 **珊瑚香料港 / 白崖矿石岛 / 王都学士港** 剪影与夜间灯塔信标；
  - 全岛地图（`M`）新增外海三礁一键直达（直泊栈桥旁即刻触发 `[E] 停船上岸`）及 **外海防搁浅自动召船机制**（在外海礁徒步传送回主岛时瞬间安全召回红木小船至南湾自家码头）；同步精简优化 PC 顶栏 HUD 间距（`1440×900` 保持 `99px` 宽裕留白）。
- **验证与构建**：`npm run test:economy`（8/8）+ `npm test`（18/18 含新增 `tests/v25.test.mjs` 全面覆盖 35 鱼/4 徽章/0.25m 红区与地毯叠放/阳光房原子扩建与冬季恒温花钵/外海三礁幂等采集/Schema v8 迁移）**26/26 全绿**；`npm run build` 零警告通过（PC 主入口 **`125.49 kB gzip`** `< 250 kB`，`app-home-decor` `4.38 kB gzip` 零预加载）；双轮实机浏览器（实时交互 QA + `scripts/verify-v25-browser.mjs` `1440×900` 自动化截图回归）全面核查阳光房室内漫步、交易所步入、35 鱼图鉴、4 徽章与外海自动召船全部 **0 控制台/WebGL/HTTP 报错、0 穿模**。

## [v2.4.0] - 2026-12-01（30 天四季因果闭环 · 6 天气农商联动 · 吉卜力四季水粉换装 · 4 大庆典与 WebAudio v2）
- **清零 5 处现存跨系统事件暗坑（严格落实 [`docs/SYSTEM_FLOW_ARCHITECTURE.md`](./SYSTEM_FLOW_ARCHITECTURE.md)）**：
  - 净化音效事件总线（`src/audio/sfxMap.js`、`src/systems/lagoonRestoration.js`、`src/systems/dailyRequests.js`、`src/systems/dexRewards.js`）：新增 `sfx:coin`、`sfx:sunriseChord`、`crop:sold`，彻底移除借发 `day:started` 与 `fish:sold` 播音效的隐患；
  - 修正农田与经济引擎里程碑（`src/systems/farmSystem.js`、`src/systems/economyEngine.js`）：`harvestAllRipe()` 补发完整 `farm:harvested` 产量，卖菜准确计入 `milestones.soldCrops`，真卖鱼准确记账 `oldFishMarketRevenue`；
  - 修复熬夜跨午夜补结与双轨视觉预览隔离（`src/core/clock.js`、`src/systems/fishRun.js`）：跨 24:00 先补发 `day:ended` 关闭昨日昏市，手动在「画风与天气」切换预览绝不污染真实日历气象、绝不白嫖浇水或锁死自然时钟结算。
- **30 天/季（120 天/年）四季引擎与 6 天气全链因果联动（`src/systems/seasonSystem.js`、`src/core/worldRng.js`、`src/systems/farmSystem.js`、`src/systems/dailyRequests.js`、`src/systems/cookingSystem.js`、`src/systems/economyEngine.js`、`src/core/gameState.js`）**：
  - 实现 30 天/季确定性四季时钟（春·海樱 / 夏·碧海 / 秋·金穗 / 冬·暖灯，D1 季初特刊、D14 季中市集、D28 盛大庆典日强制晴朗、连续 3 天阴雨防腻保护）及 `Schema v6 → v7` 无损存档迁移；
  - **农耕联动（换季永不枯死铁律）**：春麦/春萝卜速熟、夏番茄丰产、秋麦/秋月光莓速熟、冬霜甜萝卜与月光莓融雪润土，太阳雨晨结自动幂等浇透全部未熟菜地；
  - **委托料理与跨海海运联动**：公告板与 4 位镇区 NPC 料理委托按当季天气合法池筛选（120 天 0 死锁），庆典日赠礼好感 `×1.5` 并可领取限定徽章与装饰章；四港接入季节供需脉动（严守 `±0.12/日` 阻尼与 `[0.70, 1.45]` 围栏），顺风朗晴商船固定运费 `-25%` / 风车加工费 `-15%`，太阳雨静水生鲜出口税 `0%`，冬雪热食北运运费 `-20%`，盛夏晴日林盐站额外 `+1 海盐`。
- **吉卜力四季水粉视觉、太阳雨双彩虹涟漪、GPU 环绕粒子与 WebAudio v2（`src/data/seasonPalettes.js`、`src/atmosphere.js`、`src/water.js`、`src/grass.js`、`src/underwaterMaterial.js`、`src/core/glbLoader.js`、`src/world/seasonalParticles.js`、`src/audio/ambientBed.js`、`src/core/lightPool.js`）**：
  - 零新增贴图、零额外树草 Draw Call 实现草地/远山地形/阔叶树冠亮度保真四季换色（春樱粉冠、秋枫橘红与金丘、冬日雪顶霜草）与太阳雨湿石板微暗；
  - 新增天空双峰柔彩虹、片元解析双层雨滴涟漪（0 占船桨涟漪槽位）、带近镜头平滑淡出裁剪与室内自动屏蔽的 GPU 环绕四季落英/雨丝/庆典花火；
  - 上线 `lightPool.js` 实时点光源距离池（高画质 ≤ 8 / 均衡 ≤ 5 / 省电 0）与按需懒加载 `app-farm-panel` / `app-economy-panel`，以及 WebAudio v2 五区空间混音（含屋内 `340 Hz` 听雨声）。
- **验证与构建**：`npm run test:economy`（8/8 含 100 日跨四季零损耗）+ `npm test`（13/13 含 `tests/v24.test.mjs` 120 天全年模拟与 5 暗坑回归）**21/21 全绿**；`npm run build` 零警告通过（主入口 `index-*.js` **`115.83 kB gzip`**，较 `v2.3.1` 下降 `1.99 kB`）；`1440×900` + `390×844` 实机浏览器双轮巡检早安明信片、太阳雨彩虹涟漪、春秋冬季切换、懒加载菜园/商贸面板全部 **0 控制台/WebGL/HTTP 报错**。

## [v2.3.1] - 2026-12-01（v2.3.0 实机 QA 全面精修：6 处穿模/布局/视觉回退清零 + v3.0 终极研发策略白皮书）
- **30 天四季因果闭环系统流程图与源码规则一致性审计（[`docs/SYSTEM_FLOW_ARCHITECTURE.md`](./SYSTEM_FLOW_ARCHITECTURE.md)）**：定稿星露谷式 **30 天/季（120 天/年）** 季节时钟 → 6 种差异化天气概率矩阵 → 农业（旺季丰产/太阳雨自动浇水/霜雪润土/永不枯死）→ 渔业与合法委托池 → 工坊与四港跨海贸易（季节需求脉动 + 顺风/生鲜/暖舱海况优惠）的严格单向无环（DAG）系统可视化流程图，并提前源码审计揪出 5 处现存跨系统隐性事件暗坑（`lagoonRestoration` 借发 `day:started`、`farm:harvested` 批量漏发与字段错位、`fish:sold` 误计卖菜与领奖、`clock` 午夜跳过 `day:ended`、视觉预览污染天气状态）纳入 `v2.4.0` 首步清零清单；同步修订 `STRATEGY_PLAYBOOK_TO_V3.md` 至 30 天/季标准。
- **v2.3.1 → v3.0.0 终极研发策略与分步精修白皮书落盘（[`docs/STRATEGY_PLAYBOOK_TO_V3.md`](./STRATEGY_PLAYBOOK_TO_V3.md)）**：确立四大工程质量红线（首刀异步面板瘦身守住 `< 120 kB gzip`、同屏 Draw Calls `≤ 95` 与点光源距离池锁死 `60 FPS`、吉卜力四季水粉统一规范、十条实战防 Bug 零回归铁律、Antigravity 全代码统管 + 全周期仅 2 批 Codex 纯 2D 生图分工），并逐一定稿 `v2.4.0` → `v2.5.0` → `v2.6.0` → `v3.0.0` 共 20 个原子执行步骤的玩法数值、视听细节与验收门禁。
- **自家红顶小屋灶台零穿模重排（`src/town.js`、`src/main.js`）**：将原本误置在门洞后方并挡门穿模的 `Home_CookingStation` 移至屋内右前窗下空位（`x = 0.78, z = 1.24`，同步避让大门与墙角扫帚水桶），补齐室内碰撞体并升级红陶炖锅与切菜板外观，进门动线 100% 畅通、`[E] 打开家中食谱` 稳定触发。
- **东港彩旗灯串与雷船长防穿模重排（`src/town/plazaDecor.js`、`src/town/residentRoutes.js`）**：将原本压在海关货栈门廊与木牌上的 `harbor_bunting` 迁至东港滨海开阔石板区（`[49.8, -51.4]`），将 `harbor_arch` 移至东港石板主路入口（`[42.2, -56.4]`），并把原本挤在海关西侧高草与长椅夹缝中的 **雷船长** 移至东港开阔石板大道正面，彻底消除穿模与卡人。
- **原生 `<dialog>` 食谱与街区装扮弹窗居中 + 暖木绘本视觉统一（`src/ui/cookingModal.css`、`src/ui/cookingModal.js`、`src/town/plazaDecorPanel.css`、`src/town/plazaDecorPanel.js`、`src/style.css`）**：补齐 `margin: auto` 消除全局 `* { margin: 0 }` 导致的左上角吸附 Bug，统一升级 `#7E4E25` 暖木边框与奶油纸渐变并支持点击遮罩关闭；移除菜品图标 `loading="lazy"` 消除首开白框；同步修正公告板 `.hub-body` 弹性滚动确保 7 位岛民全员清晰可见。
- **东港双桅商船视觉恢复（`src/town/harborFleet.js`、`src/town/islandLandmarks.js`）**：恢复每艘商船的船桅暖金提灯 `PointLight`（星夜海湾倒影重现）；第 1–4 天玩家尚未解锁自有商船时，自动在 1 号泊位航道安排一艘来访商船巡游靠泊，保证前期探索与 4K 拍照模式「东商港与商船」永不空港。
- **广场 6 款摆件精准阴影与环境清理（`src/town/plazaDecorMeshes.js`、`src/town/plazaDecor.js`）**：为双变体合并 `InstancedMesh` 编写匹配顶点变体裁剪的 `customDepthMaterial`，使花藤拱门、海豚喷泉、时钟花箱、花树与凉亭投射干净精准的单体日照阴影（零重影）；将未建基座升级为带阴影的八角暖石徽记座；清理本地 `art_pipeline/staging/v23_browser/chrome-*` 共 8 组残留无头浏览器缓存目录。
- **验证与构建**：`npm test`（8/8）+ `npm run test:economy`（8/8）全部通过；`npm run build` 零警告（主入口 `index-*.js` **`117.82 kB gzip`**，稳守 `< 120 kB` 红线）；`1440×900` 浏览器全流程实机复验 6 项修复全部 **0 控制台/WebGL 报错、0 失败请求**。

## [v2.3.0] - 2026-11-30

- **鲜活镇区**。沈伯、梅姨、雷船长、小满接入 3D 绑骨模型、晨午晚驻点和短距巡游。对话关联实时买卖价、个人送餐委托、赠礼及商贸职能页。
- **海滨厨房**。自家料理台和小满提供 12 道可学食谱，可从鱼护选鱼并消耗自种作物和静水港仓的未预留货物。料理增益为单槽，并在次日清除。七位居民可收礼，并回赠可制作的鱼饵配方。
- **公共装饰与商船**。市集、南湾和东港共 8 处基座，每处消耗 1 枚装饰章。6 款摆件分三组实例化，灯罩随夜色发光。最多 4 艘双桅船同步读取航次、停泊港和宪章旗色。
- **存档与加载**。Schema v6 保存料理和街区装扮，沿用旧存档键。料理、装饰确认、地图、拍照和睡觉动画分块加载。构建自动拒绝达到 120 kB gzip 的入口包。
- **验证与交付**。新增回归 8/8、原经济回归 8/8 通过。生产构建零警告，入口 117.49 kB gzip。正式子路径浏览器交互回归 141 个请求、全建成恢复回归 126 个请求，均无 console/WebGL 错误、失败请求与破图。交付 4 件居民 GLB、6 件装饰 GLB、12 张料理图标及本地多视角评审板，详见 [v2.3 验收记录](VALIDATION_V2_3.md)。两套数值回归与包体门禁接入 GitHub Actions，之后的推送也会自动检查。

## [v2.2.1-tooling] - 2026-11-30（接入 `EL4CTEO/blender-skills` 14 项 Blender 5.3 专业工作流技能 + Codex 交接增强）
- **项目级集成 14 项精选 Blender 5.3 Agent Skills（`.agents/skills/`，MIT 协议，来源 `EL4CTEO/blender-skills`）**：
  - 精选引入最契合本项目的 14 项核心游戏资产技能：`blender-core`（含 4.x→5.3 API 变更速查与 `env_report.py`）、`blender-asset-qa`（`qa_check.py` 自动检测 Z-fighting/悬空/非流形/翻转法线/UV/骨骼权重 + `review_shots.py`）、`blender-character-rigging`（Rigify 绑骨、蒙皮与极限姿态质检，直供 `v2.3.0` 四位新 3D NPC）、`blender-animation`（无缝循环校验与动作烘焙）、`blender-retopology-uv`、`blender-texture-baking`、`blender-stylized-npr`、`blender-export-pipelines`（Web/glTF 导出规范）、`blender-game-optimization`、`blender-environment-kits`、`blender-hardsurface-modeling`、`blender-scene-setup`、`blender-lighting-lookdev`、`blender-workflow-recipes`（过滤视频剪辑/Roblox/流体仿真等无关技能以节省 Agent 上下文预算）。
  - 全部存放于项目仓内 `.agents/skills/`（零占用 `C:` 盘），Codex 与 Antigravity 打开项目即可自动发现；已在本地 Blender 5.3.0 实测跑通 `env_report.py` 与 `qa_check.py`，同步更新 [CODEX_HANDOFF_TO_V3.md](./CODEX_HANDOFF_TO_V3.md) 与 [README.md](../README.md)。

## [v2.2.0] - 2026-11-29（4 套商贸与角色 2D 美术全量接入 + 4 座待建空地工坊 Blender 5.3 水粉烘焙与实景兴建 + v3.0 路线图）
- **4 座可建空地工坊 Blender 5.3 Cycles 2048px 水粉+AO 烘焙与四视角棚拍质检（全员 `non_mani = 0`，`art_pipeline/blender_ag/bake_vacant_workshops_v2.py` → `public/assets/models/environment/workshop_*.glb`）**：
  - `workshop_timber_salt.glb`（林盐资源扩建站，4,486 tris / 1,444 KB）：青灰木瓦棚顶、双日晒海盐池与雪白盐堆、杉木原木架与 `-0.75m` 深石基；
  - `workshop_artisan_bakery.glb`（西谷海风烘焙坊，4,392 tris / 1,541 KB）：陶瓦老虎窗、珊瑚白条纹遮阳篷、窗台金黄手作面包、拱形红砖烤炉与烟囱；
  - `workshop_glass_pearl.glb`（玻璃与珍珠工坊，4,496 tris / 1,479 KB）：青蓝瓦顶敞开式工坊台、暖珍珠/粉珍珠/海玻璃青色浮球展列、悬挂玻璃渔网球与白灰吹制窑炉；
  - `workshop_provision_depot.glb`（东港香料仓储栈，4,488 tris / 1,510 KB）：双层蜜木桁架陶瓦仓房、青蓝交叉木大门、二楼滑轮吊梁与侧廊橡木桶货箱；
  - 同步输出四视角棚拍验收板 [VACANT_WORKSHOPS_V2_AUDIT_BOARD.png](../art_pipeline/staging/vacant_workshops_v2/VACANT_WORKSHOPS_V2_AUDIT_BOARD.png)。
- **Codex v2.2 四批 2D 美术资产 100% 接入实机界面（`public/assets/models/manifest.json`、`src/core/assetRegistry.js`、`src/data/economyCatalog.js`、`src/ui/economyModal.js`、`src/ui/economyModal.css`）**：
  - **18/18 标准商品手绘图标全员到齐**：补齐 `海风黄金麦 / 海盐甜萝卜 / 向阳樱桃番茄 / 星露月光莓 / 标准鲜鱼 / 白崖矿贝料 / 船用麻纤维 / 珊瑚香料` 剩余 8 张 `256×256` 透明水彩图标，交易所彻底告别文字/Emoji 占位；
  - **4 枚贸易港徽章 & 4 枚自治宪章火漆蜡封**：实装至交易所四港切换丸键、羊皮纸群岛贸易海图港口定位针、自治宪章 4 张法令卡片及顶栏摘要徽章；
  - **4 位新镇区与东港 NPC 角色立绘（12 张 512×512 PNG）**：新增 **交易所掌柜·沈伯（`npc_exchange`）**、**自治议事长·梅姨（`npc_mayor`）**、**东港港务长·雷船长（`npc_harbormaster`）**、**海滨料理屋主厨·小满（`npc_chef`）**，入驻商贸总署五大标签页顶部绘本顾问横幅，并全量接管交易/排产/派船/宪章/建坊提示 Toast 头像。
- **实景 3D 空地工坊建造系统与永久经济增益（`src/systems/economyEngine.js`、`src/town.js`、`src/town/islandLandmarks.js`、`src/main.js`）**：
  - 玩家可步行至全岛任意一处木围栏空地按 `[E]`，或在商贸总署「岛屿工坊产线」标签页一键动工兴建，实时以弹性升起动画**永久替换岛上的木围栏夯土空地为对应 3D 烘焙工坊精模**（自动加载多圆实体碰撞体、星夜暖光窗格、烘焙窑/玻璃窑橙红炉火点光源与烟囱炊烟，并写入存档持久保留）：
    - **林盐资源扩建站**（市集东翼空地，`220 贝币`）：林盐资源站加工费永久 `-15` 贝币，每批额外增产 `+1` 份海盐；
    - **西谷海风烘焙坊**（风车农谷空地，`260 贝币 + 2 杉木`）：向阳风车磨坊每批额外烘出 `+1` 份手作麦面包；
    - **玻璃与珍珠工坊**（议事堂西翼空地，`340 贝币 + 2 白崖矿贝料`）：造船与工艺工坊加工费永久 `-12` 贝币，落成即赠 `+1` 份玻璃与工具；
    - **东港香料仓储栈**（东港工业空地，`300 贝币 + 2 杉木`）：静水东港玩家仓库永久扩容 **`+24` 货位（48 → 72 货位）**。
- **v2.2 → v3.0 完整预演路线图落盘（`docs/ROADMAP_TO_V3.md`）**：梳理 `v2.3`（4 位新 3D NPC + 12 道海岛料理 + 街区装饰章实景落地）→ `v2.4`（28 天四季换装 + 太阳雨 + 4 大庆典 + 分区音景）→ `v2.5`（家园二阶阳光房 + 地标无缝步入 + 外海三礁 35 鱼图鉴）→ `v2.6`（商路热点事件 + 港督长约 + 全图鉴手账）→ `v3.0`（开场航拍剧情线 + 4K 明信片工坊 + 跨设备存档码 + 手柄三端满帧）完整规划与 Codex 下一步提示词。
- **验证与构建**：`node tools/verify_economy_v2.mjs` **8/8 确定性测试 100% 通过**（新增 Test 8 校验 4 座空地建坊减费/增产/赠礼与 48→72 扩容）；`npm run build` 零警告通过（`index-*.js` **`119.27 kB gzip`**，严守 `120 kB` 红线）；浏览器实机跨日完整经营赚币集料并亲手兴建全部 **4/4 座 3D 工坊**，验证 18/18 商品图标、4 港徽、4 蜡封、4 新 NPC 立绘、昼夜 3D 建坊实景与暖光炉火全部 **0 报错、0 失败请求、0 破图**。

## [v2.1.0] - 2026-11-29（静水群岛轻量 Vic3/EU4 治愈经济与跨海贸易系统全量上线）
- **完整经济数据目录与存档 Schema v4 → v5 无损迁移（`src/data/economyCatalog.js`、`src/core/gameState.js`）**：
  - 严格对齐 `docs/ECONOMY_BALANCE_V2.md` 标定参数，建立 **18 种标准商品**（F 生鲜 / R 原料 / K 食品 / M 工艺 / L 精品，含基价 B、常态流 Q 与 1/2/4 舱位占用）、**4 座群岛贸易港**（静水东港、珊瑚香料港、白崖矿石岛、王都学士港，含分组与单品偏置 k）、**6 条双向航线**、**6 类岛屿工坊两级 PM1/PM2 生产方式**、**4 组静水居民生活水准（SoL 1–10）** 以及 **4 部自治宪章**；
  - 老存档无缝升级 Schema v4 → v5，完整保留全部贝币、鱼护、图鉴、菜地进度、好感与泻湖修复进度，且迁移首日不重放历史作物成长；同时支持 Codex 后续补齐的 8 张新商品图标通过 `manifest.json`（`goodsIconsDelivered`）零改动热插拔升级。
- **确定性晨昏结算、生产排程、商船贸易与零破产引擎（`src/systems/economyEngine.js`、`src/systems/index.js`、`src/systems/farmSystem.js`、`src/core/clock.js`）**：
  - **幂等晨昏结算（`D{day}_morning` / `D{day}_evening`）**：晨 07:00 统一兑现到港货船与次晨完工批次、驱动菜地每日唯一成长事件、应用预约的 PM/宪章、释放/回补公共储备并按供需阻尼公式（`±0.12/日` 限幅、`[0.70, 1.45]` 区间、`ask = ceil(1.05P)`、`bid = floor(0.95P)`）冻结四港报价；昏 18:00 原子清算四组居民必需篮 E / 改善篮 U 与玩家买卖预留单、扣料排入过夜产线、扣税启航商船并更新全岛加权 SoL 与连续 3 日高 SoL 街区装饰章；
  - **工坊与渔农联动**：支持随身菜园作物一键入静水港仓（每港 48 货位）与鱼护活鱼分装为标准鲜鱼（每 32 贝币折 1 份，上限 8 份/日，保留旧渔市原逐尾收鱼独立运行）；6 类工坊支持 PM1/PM2 配方切换与升级，按机会成本自动暂停亏本批次（可手动勾选保供强制开工），向阳菜地合作社支持一键 4 格批处理翻土/播种/浇水（PM2 自动施用 2 格鱼肥）；
  - **1–4 艘双桅商船舰队与自治宪章**：第 5 天免费解锁 1 号船「海风贸易号」，2–4 号船按盈利航次 + 贝币 + 帆索组解锁；支持 8 舱位混装、每日同向同品 8 舱上限、起港出口税 + 固定运费 + 目的港进口税精确预估、到港亏本自动保税待价保护、每日 1 次免费空船调拨，以及 4 部自治宪章次晨切换；
  - **永久零破产保障**：无贷款、无负现金、无停工罚金；现金不足 15 且无即售存货时，每 7 日可领 2 袋救济麦种入公共育苗盆，一晨一昏由自治口粮基金保底 40 贝币收购。
- **5 标签绘本商贸总署 UI 与全岛 7 大地标 `[E]` 直连（`src/ui/economyModal.js`、`src/ui/economyModal.css`、`index.html`、`src/main.js`、`vite.config.js`）**：
  - 顶栏新增暖金 **`静水商贸（快捷键 T）`** 按钮（到港/救济提醒红点），内置 **「晨昏市集行情 / 岛屿工坊产线 / 群岛海运贸易（叠加 Codex 羊皮纸群岛海图 + SVG 航线与 4 港定位针）/ 居民水准与宪章 / 晨昏账本日报」** 五大绘本标签页，并配顶栏幂等快捷按钮 **`🌇 结算今日昏市 (18:00)` / `🌅 歇息至 07:00 开盘`**；
  - 全岛 7 座地标门前 `[E]` 交互牌全面升级为直达对应商贸标签页（市集交易所 → 行情、议事堂 → SoL 与宪章、风车/烟熏/酒馆/造船坊 → 对应工坊排产、海关货栈 → 群岛海图派船）。
- **验证与构建**：`node tools/verify_economy_v2.mjs` **7/7 项确定性数学与边界测试 100% 通过**（三宪章帆索航次 `+21/+27/+15`、供需单日限幅 `m=1.12`、PM 亏本自动暂停、SoL `7.0→6.35`、8 舱限载、0 贝币满仓救济 40 贝币、100 日停工零损耗）；`npm run build` 2.66s 零警告（独立拆出 `app-economy` `17.91 kB gzip`，主包 `118.09 kB gzip` 严守 `120 kB` 红线）；浏览器全流程实机完成「开盘买单 → 林盐站排产 → 群岛海图派船 → 昏市结算 → 次晨抵港完工与保税防亏拦截 → 账本日报」验收，**0 控制台/WebGL 报错、0 失败请求**。

## [v2.0.0] - 2026-11-29（里程碑 2：7 大静水地标 + 双桅贸易商船 Blender 5.3 水粉烘焙全量上线 + 旋转风车 + 东港往返商船 + 四层梯田金黄麦浪）
- **Codex v2.0 8 件地标与商船白模 × Blender 5.3 Cycles 2048px 水粉+AO 烘焙与四视角棚拍验收（全员 `non_mani = 0`，0 未映射材质）**：
  - **镇区 4 大地标（`art_pipeline/blender_ag/bake_town_civic_v2.py` → `public/assets/models/environment/landmark_*.glb`）**：
    - `landmark_grand_market.glb`（静水中央市集交易所，4,496 tris / 1,651 KB）：珊瑚白条纹遮阳篷、钟楼表盘、行情黑板、陶瓦坡顶与暖光窗格；
    - `landmark_town_hall.glb`（岛屿自治议事堂，4,168 tris / 1,620 KB）：青蓝石板瓦、石阶门廊、深蓝海锚旗与花箱；
    - `landmark_seaside_tavern.glb`（海滨小酒馆与料理屋，4,040 tris / 1,603 KB）：陶瓦老虎窗、海松灰绿百叶窗、垂挂鱼木牌与露天餐桌；
    - `landmark_windmill_mill.glb`（向阳风车磨坊，4,484 tris / 1,727 KB）：Voronoi 手砌圆石塔身、木栏露台、圆锥陶瓦帽，并独立保留精准旋转枢轴 `Windmill_Blades`（1024px 亚麻帆布独立烘焙）。
  - **东港 3 大工业地标 + 双桅商船（`art_pipeline/blender_ag/bake_harbor_trade_v2.py`）**：
    - `landmark_customs_wharf.glb`（东港海关货栈与吊臂码头，3,948 tris / 1,393 KB）：蜜木仓房、青蓝海雾瓦、斜撑吊臂铁钩、系缆桩与货箱；
    - `landmark_smokehouse_cannery.glb`（海盐烟熏与罐头工坊，4,488 tris / 1,526 KB）：红砖烤炉与烟囱、琥珀蜜罐展架与海鱼晾晒架；
    - `landmark_shipyard_guild.glb`（造船与绳索工坊，4,464 tris / 1,412 KB）：海松绿双开大门、干船坞顶棚与木架半成品船肋、盘绕船缆；
    - `public/assets/models/props/prop_merchant_schooner.glb`（双桅贸易商船，3,948 tris / 1,128 KB）：珊瑚红鱼鳞板船体、乳白腰线、甲板货箱、艉楼暖窗，并独立保留 `Ship_Sails` 扬帆/收帆枢轴。
- **整岛 3D 实机落位、动态生机与 `[E]` 地标预告交互（`src/town/islandLandmarks.js`、`src/core/assetRegistry.js`、`src/core/glbLoader.js`、`public/assets/models/manifest.json`、`src/town.js`、`src/main.js`）**：
  - **7 大地标贴地零悬空落位**：严格按 `island_lots_v2.json` 坐标与朝向贴合 16-bit 地形（`-0.75m` 深石基稳嵌地面），自动注册多圆建筑碰撞体、议事堂/小酒馆/海关/烟熏坊 GPU 实例化烟囱炊烟、星夜暖光窗格与炉膛/门廊点光源，并在全部 7 座地标门侧竖立 `[E]` 预告木牌展示 v2.1 经济职能；
  - **动态风车与东港双桅商船**：向阳风车叶轮随海风实时匀速缓转；东岸深水商港同步部署 **2 艘珊瑚红双桅商船**——1 艘在 1 号海关泊位半收帆随波轻晃（含水面碰撞体可划小船靠近打卡），另 1 艘沿 2 号泊位 `approachWaypoints` 样条航道在 96 秒周期内完成「满帆入港 → 靠泊收帆装货 → 扬帆出航」平滑巡航；
  - **西部四层梯田 GPU 实例化金黄风吹麦浪**：以 **1 个 Draw Call** 在 `terrace_01`–`terrace_04` 铺展绵密金黄麦穗群落，着色器同步海风波浪摇曳并修正双面法线受光消除暗背条纹，让整片西谷化作吉卜力金色麦海；同步升级 4K 拍照模式镜头响应速度与 `东商港与商船` / `4K 整岛全景` 构图（单帧完整框入 7 大地标、金色麦浪与两艘商船）。
- **构建与实机验收**：`npm run build` 1.75s 零警告通过（主包 `117.22 kB gzip`，守住 `120 kB` 红线）；浏览器全流程双轮实机验证全部 **35 件 GLB（含 8 件新地标与商船）100% HTTP 200、0 控制台/WebGL 报错**，覆盖 4K 整岛全景、南湾衔接地标、市集地标 `[E]` 交互、西谷风车与双面受光金黄麦浪、东港三工坊与双商船、以及星夜全岛灯火。

## [v2.0.0-alpha.1] - 2026-11-29（里程碑 1：360m × 360m 完整静水主岛地形上线 + 南岸旧渔湾零漂移锁定 + 环岛 360° 航行 + 羊皮纸全岛地图与四区传送）
- **16-bit 高精高度图与 4 通道纯线性地表管线（`public/assets/world/island_heightmap_512.bin`、`island_splatmap_512.bin`、`src/world/islandData.js`、`src/terrain.js`）**：
  - 将 Codex 交付的 16-bit 高度图与 4 通道 RGBA 遮罩无损提取为原生态二进制（`Uint16Array` + 非预乘纯线性 `Uint8Array`），彻底规避浏览器 `<canvas>` 预乘 Alpha 在 `A = 0` 区域抹除道路/广场/草地遮罩的陷阱；
  - `getWorldElevation(x, z)` 采用「南岸旧渔湾源函数锁定 + `1.1272m` 平滑过渡带 + `360m × 360m` 16-bit 双线性整岛地形」混合采样架构，保留 v1.1.5 全部旧村小屋、三座栈桥、弧形石护岸、12 格向阳菜地与红白灯塔 **0mm 零位移**，并自动停用旧版单面背景山 `backdrop_mountain.glb`。
- **吉卜力水粉 4 通道整岛地形、海岸花岗岩崖壁与无缝远洋地平线（`src/underwaterMaterial.js`、`src/environment.js`、`src/atmosphere.js`、`src/water.js`）**：
  - 全岛升级为 `360m × 360m`（`256×256` 细分）地表网格与外围 `420m` 深海海床环，水粉着色器实时驱动 **R 通道石板市集广场/乡间土路、G 通道纯 2D 有机笔触绿坡（零周期斜纹）、B 通道金沙/花岗岩、A 通道西部四层梯田耕垄**，并为东岸深水商港与北部双峰陡坡加入斜率驱动的温暖花岗岩崖壁过渡；
  - 扩展天空穹顶（`r = 480m`）、动态平行光阴影与 `780m × 780m` 海面，匹配优化后的晴日/星夜远雾（`195..495m`），确保 `4K 整岛全景` 下主岛、双峰与外海三礁通透明亮且海天交界零方形硬边。
- **全岛草海、430 棵 GPU 实例化森林、10 栋新增镇区民居与 4 处可建工坊空地（`src/grass.js`、`src/town/foliageAndProps.js`、`src/town.js`）**：
  - 扩展全岛分块草地（南湾与广场保持 `0.275m` 细密笔触，外围山坡自适应扩展至 `0.54m`，严格避让广场石板、道路、梯田与全部地标地基）；
  - 全岛含北部双峰林场与外海三礁（`杉木礁`、`白石礁`、`贝珠礁`）布局多达 **430 棵** 岸松/冷杉/桤木（仍仅占 6 个 Draw Call），中央市集与西部山谷外围新增 **10 栋** 复用烘焙精模的镇区民居、14 盏广场/东港路灯、5 座木长椅与多丛绣球，并为 4 处未来可建工坊空地（`vacant_west/east/industry/farm`）搭建带石基裙边的暖赭夯土围栏地块与 `[E]` 预告木牌。
- **360° 环岛航行、外海三礁鱼群、羊皮纸全岛地图与 4K 整岛机位（`src/boat.js`、`src/wildlife.js`、`src/core/playerController.js`、`src/ui/islandMinimap.js`、`src/core/photoMode.js`、`index.html`、`src/style.css`）**：
  - 划船范围扩展至半径 **`172m`**、巡航提速至 **`6.2 m/s`**，支持完整 360° 绕岛驶入东岸深水商港与外海三礁，并新增外海与东港鱼群；
  - 顶栏新增 **`全岛地图（快捷键 M）`** 手绘绘本弹窗：实时根据 16-bit 高程与 4 通道遮罩绘制主岛与外海三礁地形图、指北针与玩家/木船实时坐标，右侧配备 **4 处路牌驿站一键传送**（`南岸旧渔湾 / 中央市集广场 / 东岸深水商港 / 西部风车农谷`），且支持直接点击地图地标直达；
  - 4K 拍照模式升级为 5 组整岛构图预设（`4K 整岛全景 / 南湾渔村明信片 / 东商港与灯塔 / 西部风车农谷 / 当前实景`）；同时将 `src/style.css` 改为 `src/main.js` 直接导入以消除 dev 缓存并确保生产构建零失真。
- **构建与实机验收**：`npm run build` 1.34s 零警告通过（主包 `111.75 kB gzip`，严守 `120 kB` 红线）；浏览器全流程双轮实机截屏验证全岛 4K 全景、南湾零回归、东商港崖壁、西风车梯田、羊皮纸全岛地图与四区传送漫步、以及星夜全镇灯火，全部 **0 控制台/WebGL 报错、0 失败请求**。

## 2026-11-29 · v2.0 静水群岛美术与全岛地形交接

- 完成主岛鸟瞰总图、镇区市集与东港工业三张水粉分镜。新增 512 × 512 的 16-bit 高程图、RGBA 地表遮罩与 Three.js 坐标清册，包含 7 个地标地块、4 个空置地块、2 个泊位、6 条步行路线和 3 座资源礁岛。[主岛评审板](../art_pipeline/staging/island_v2_terrain/review.jpg)
- 镇区与东港各交付四件分区粘土白模，含独立风车叶轮、商船帆和窗玻璃。建筑石基下探 0.75 m，商船吃水 0.55 m。新增 10 张 256 × 256 透明商品图标和一张 1600 × 960 无字贸易海图。[商品与海图评审板](../art_pipeline/staging/economy_icons_v2/review.jpg)
- 旧南湾高度图格点与 v1.1.5 高程源函数的最大量化误差为 0.206 mm。连续陡岸用 512 图双线性插值时的偏差单列记录，源函数与岸标的接入约定保存在坐标清册。[逐网格与数据验收](../art_pipeline/staging/island_v2/validation.md)

## [v1.1.5] - 2026-11-29（石护岸穿墙与山坡树穿屋修复 + 12 格向阳木框菜地系统 + P2 体验三件套）
- **两处实机场景碰撞/穿模 Bug 根治（`src/town.js`、`src/town/pier.js`）**：
  - **修复「石板长廊边缘掉入/嵌入新月石护岸」Bug**：为弧形新月石护岸全段（`QUAY_SPEC`）建立与三座木栈桥入口精确衔接的连续石墙挡板（同时作用于 `isWalkableLand` 与 `resolveLandCollisions`），确保主角与陪伴小狗在石板长廊上任意贴边行走都不会跌入或嵌入石墙本体，且上下 3 座栈桥阶梯顺滑无卡顿；
  - **修复「西翼蓝顶山坡小屋被冷杉树枝穿屋」Bug**：提高全部 5 栋山坡背景小屋的树冠排斥半径（`Math.max(w, d) * 0.95 + 2.35`，覆盖冷杉/岸松下枝冠幅）并同步加宽山坡小屋侧廊/烟囱碰撞体，彻底杜绝树木穿入屋顶或墙体。
- **启用 12 格向阳木框菜地与渔农双向闭环（`src/data/farmCatalog.js`、`src/systems/farmSystem.js`、`src/town/farmGarden3d.js`、`src/ui/farmModal.js`、`src/core/gameState.js`）**：
  - **存档无缝升级 Schema v3 → v4**：保留全部老存档进度，首次升级自动赠送新手田园礼包（`海风黄金麦种子 ×3`、`向阳樱桃番茄种子 ×2`、`天然鱼肥 ×1`），新增 `stacks` 堆叠物资、作物 `growthDays / fertilized` 与 `tutorial / touchControls` 字段；
  - **真实 3D 12 格动态菜地**：红顶小屋旁预留的 4×3 木框菜地正式升级为实时 3D 互动菜园（含青绿水壶摆件与木牌），每格泥土随状态实时切换「草地 / 翻松暖土 / 浇水湿润深土 + 沟垄」，4 种海滨作物（**海风黄金麦 1 天**、**海盐甜萝卜 2 天**、**向阳樱桃番茄 2 天**、**星露月光莓 3 天，夜间微发光**）逐阶段 3D 生长（嫩芽 → 茂叶 → 成熟果穗与金色收获星光），浇透水后回家睡一觉即可在次日清晨迎来成熟并在早安明信片收到收获提醒；
  - **一键轻照料 + 种子鲜蔬小铺 + 鱼肥与手作鱼饵工坊**：靠近菜地按 `E` 或点击顶栏 `向阳菜地`（快捷键 `G`，成熟带绿点提示）打开绘本菜园工坊，支持默认「智能照料」单点顺序完成翻土/播种/浇水/施鱼肥/收获，及「一键翻土 / 一键浇水 / 一键收获」；支持用 **3 点放生回响或随身鱼护活鱼** 堆制 **天然海洋鱼肥**（双倍速成长 + 额外增产 `+1`），并直接用收获农作物零花费手作全部 4 种生态鱼饵（`面团香饵 / 鲜甜虾仁 / 彩绘拟饵 / 夜光诱饵`），同时接入耕土/播种/浇水/施肥/收获 WebAudio 音效。
- **P2 基础体验三件套全面收官（`src/ui/loadingCurtain.js`、`src/ui/tutorialGuide.js`、`src/ui/touchControls.js`、`src/boat.js`、`src/core/playerController.js`）**：
  - **首次进入水彩加载过渡遮罩（`#loading-curtain`）**：开屏即展示吉卜力水彩风浮标进度卡片，实时追踪全部 27 件 GLB 精模就绪后柔和淡出（内置超时兜底防卡死），彻底消除旧白模到精模闪跳感；
  - **非侵入式新手轻引导气泡（`#tutorial-guide`）**：底部钓具托盘上方浮现 4 步自动流转新手手账（划船探索 → 抛竿钓鱼 → 靠岸与菜地 → 公告板与 4K 拍照），随游玩自动打勾推进、支持一键跳过且记入存档不重复打扰；
  - **移动端触屏虚拟摇杆与大按钮（`#touch-controls-layer`）**：左下角多点触控木环模拟摇杆直连船只与陆地控制器（平滑模拟转向与移动），右下角配朱红长按抛竿/收线大按钮、随场景自动切换文案的蜜金交互 `E` 键与奔跑/菜地/鱼护快捷丸键；支持移动端自动识别与「画风与天气」面板内 `自动 / 始终显示 / 关闭` 手动切换，并补齐 `≤ 900px` 移动端顶栏/底栏响应式适配。
- **构建与实机验收**：`npm run build` 1.28s 零警告通过（主包 `108.75 kB gzip`）；浏览器实机全流程验证加载遮罩淡出、石护岸贴边防跌落、西翼山坡零树穿屋、12 格菜地种植浇水施鱼肥 → 睡一觉跨天成熟 → 3D 熟麦/番茄 → 一键收获并手作 6 份面团香饵、以及触屏虚拟摇杆拖拽全项 **0 报错（50/50 HTTP 200）**。

## [v1.1.0] - 2026-11-29（最终美术补完包全量水粉烘焙实机落地 + 25/25 完整水彩鱼卡 + 4K 超清全景拍照模式）
- **Codex 最终美术补完包 × Blender 5.3 双轮精雕、水粉+AO 烘焙与四视角棚拍验收（全 9 件精模 `non_mani = 0`）**：
  - **英雄木划艇（`art_pipeline/blender_ag/build_rowboat_v1.py` → `public/assets/models/props/rowboat_v1.glb`，5,450 tris / 1,216 KB）**：2048px 手绘水粉+AO 图集，红漆鱼鳞板船壳、温润蜂蜜橡木横座板（二轮修正座板木色与船艉红漆）、船头独立暖光玻璃提灯（`Boat_Lantern_Glass`）、船尾藤编鱼篓/木桶/缆绳，以及保留精准桨锁枢轴的左右双桨（`Boat_Oar_L` / `Boat_Oar_R`）。
  - **6 款海滨花丛与码头道具（`art_pipeline/blender_ag/build_village_props_v1.py` → `public/assets/models/props/prop_*.glb`）**：全部 1024px 水粉+AO 烘焙并在 Blender 二轮精修——彻底重塑自然有机吉卜力叶堆（消除生硬盆底）的 **蓝紫绣球花丛**（`prop_hydrangea_bush.glb`，Voronoi 小花簇纹理）与 **海风开花灌木**（`prop_coastal_shrub.glb`），以及 **栈桥木箱与藤鱼篓**（`prop_pier_crate.glb`）、**升级 3 层螺旋粗缆绳的橡木码头桶**（`prop_dock_barrel.glb`）、**带独立发光灯罩的斜撑木质港口提灯柱**（`prop_harbor_lantern.glb`）和 **带红陶花盆的滨海长椅**（`prop_promenade_bench.glb`）。
  - **2 款山坡背景小屋（`art_pipeline/blender_ag/build_hillside_cottages_v1.py` → `public/assets/models/environment/house_hillside_*.glb`）**：2048px 水粉+AO 烘焙、`-0.75m` 抗斜坡悬空石基座与独立夜间发光窗格（`Window_Glass`）——**老虎窗陶瓦山坡小屋**（`house_hillside_dormer.glb`，3,116 tris）与 **石基侧廊板岩蓝顶小屋**（`house_hillside_stonebase.glb`，2,996 tris，二轮完全封实烟囱黑缝）。
  - **25/25 完整手绘水彩鱼种图鉴收官**：Codex 补齐全部剩余 17 张 `512×512` 透明 RGBA 左向水彩鱼卡（`public/assets/icons/fish/`），全图鉴与海洋生态典藏卡 100% 升级为正式手绘水彩画稿。
- **Three.js 全量接入、GPU 实例化与星夜暖光校准（`src/core/assetRegistry.js`、`src/core/glbLoader.js`、`src/boat.js`、`src/town/foliageAndProps.js`、`src/town.js`、`src/main.js`）**：
  - 木划艇无缝热替换并保留坐席锚点、休息竹竿、精确桨锁划桨动画、水波尾迹与船头提灯实时点光源（星夜模式下温暖照亮红漆船头与水面）；
  - 全部绣球花丛、海滨灌木、9 盏木质港口提灯、4 组栈桥鱼箱、4 组橡木桶与 3 座滨海长椅均采用 GPU 实例化渲染（含与草地同步的灌木微风摇曳着色器，同步校准 9 盏港口提灯的悬挂点光源朝向与星夜发光强度）；
  - 5 栋后排与西翼山坡背景小屋全部替换为 2 款手绘精模，窗格灯光自动随昼夜 `nightGlow` 同步点亮。
- **4K 超清全景拍照模式与明信片导出（`src/core/photoMode.js`、`src/core/cameraDirector.js`、`index.html`、`src/style.css`）**：
  - 顶栏新增 `4K拍照` 入口（快捷键 `P` / `Esc` 退出），一键隐藏全部游戏 HUD，内置 4 组经典构图机位（`4K 全景鸟瞰`、`渔村明信片`、`海角灯塔画卷`、`当前实景`）、可选窗口超清预览与水彩落款开关；
  - 支持单帧离屏 **`3840×2160` 真 4K UHD 超采渲染 + `toBlob` 低内存明信片 PNG 导出**，拍完即刻恢复流畅实时帧率，日常游玩零性能负担。
- **验证与同步**：`npm run build` 1.22s 零警告通过（主包 `102.67 kB gzip`，严守 `120 kB` 红线）；浏览器全流程实机验收 27/27 GLB 与 25/25 水彩鱼卡 100% HTTP 200、0 控制台/WebGL 报错、晴日/星夜双时段零穿模零悬空，并实测成功导出 13.16 MB `3840×2160` 真 4K 星夜全景明信片 PNG。

## 2026-11-29 · 最终美术补完包（Codex 白模与 17 张水彩鱼卡原稿交付）

- 完成木划艇、六件海滨道具和两款山坡小屋的概念分镜、Blender 白模及多视角评审。记录尺寸、三角面预算、非流形边和点、桨轴及座面、植物和石基的下探深度。[逐网格校验](../art_pipeline/staging/final_art_pack/validation.md)
- 补齐 17 种水彩图鉴，25 种鱼卡均已登记。新增卡为 512 × 512 RGBA PNG，鱼头朝左。[鱼卡评审板](../art_pipeline/staging/fish_batch02/review.jpg)

## [v1.0.2] - 2026-11-29（真实浅海/礁岩/深海海底坡度重构 + 25 种鱼类 3D 巡游栖息区严格隔离修复）
- **修复「大型远洋深海鱼误游入渔村浅水码头与睡莲区」问题（`src/terrain.js`、`src/fishCatalog.js`、`src/wildlife.js`、`src/data/speciesEcology.js`）**：
  - **水下海底自然大陆架坡度重塑（零改动任何陆地/房屋/码头/护岸高程）**：将旧版位于栈桥正前方的深水沟自然移至湖心苔藓小岛以南的外海（`z ≥ +16m`），使三座渔村栈桥与睡莲近岸真正呈现清亮碧绿的 **浅水内湾（`0.6–1.55m`）**、中段苔藓小岛带为 **礁石中水（`1.65–2.45m`）**、越过外岛向南划向深蓝外海为 **远洋深海（`2.45–4.0m`）**，水面色深随水深自然渐变且左上角测深标尺 100% 贴合直觉；
  - **25 种鱼类 3D 出生点与巡游区全面按生态重排**：全部 51 只大型远洋与深海奇鱼（黄鳍金枪鱼、鰤鱼、黄尾鰤、海鲈鱼、马鲛鱼、银带鱼、尖嘴梭鱼）迁出近岸码头并严格栖息在 `z = +15.3m .. +36.6m` 深蓝远海，102 只礁岩/底栖/头足类栖息中段小岛暗礁区，139 只锦鲤/灯鱼/七彩神仙/宽鳍鱲/银鳀/红白虾悠游浅滩与睡莲木栈桥旁；
  - **实时巡游水深生态结界与咬钩半径校准**：在 `wildlife.js` 的出生、受惊游动与重刷逻辑中强制执行水深生态边界（深海大鱼不会越界闯入浅水内湾，小鱼也不会盲目漂入深海），同步更新每日渔汛金色波光环刷新点与 `attractFishToBobber` 趋饵范围。
- **校验与实机验收**：脚本全量校验 292 只水中生物出生分布 **0 越界**；`vite build` 零警告通过；浏览器实机验证近岸码头只游小鱼/浅水测深正确，点击远洋鱼跟踪即可直观看到深蓝外海大型鱼群巡游。

## [v1.0.1] - 2026-11-29（全面绘本 UI 视觉重制：动物森友会 × 吉卜力手作木牌与奶油水彩纸感 HUD）
- **全面替换旧深色玻璃态网页 HUD，统一为「手作杉木 × 奶油水彩纸」治愈绘本界面体系（`index.html`、`src/style.css`、`src/main.js`、`src/core/cameraDirector.js`）**：
  - **左上角「渔夫日志徽章」重制**：升级为外凸式圆形草帽立绘勋章（自带水彩浅蓝径向底盘与底部缝线状态飘带 `划船出海 / 小镇漫步 / 小屋`），搭配带自定义手绘 SVG 昼夜天象图标的点击式怀表日程胶囊（彻底告别系统 Emoji）、深海/礁岩/浅湾三色航海测深标尺，以及内嵌奶油亚麻资源栏（贝币 / 回响 / 带立体 `B` 键帽的鱼护按钮）；
  - **底部中央「手作杉木钓具托盘」重制**：暖蜜杉木雕刻底托配左右黄铜圆铆钉，左右内嵌奶油厚纸板钓竿/鱼饵卡片（圆形图标托盘、双行排布、鱼饵右上角浮雕琥珀数量角标），正中上浮 10px 的朱红浮标主按钮配立体象牙 `SPACE` 键帽（并随蓄力/静候/咬钩/遛鱼状态实时切换颜色与弹跳动效），右侧收拢为精致的锚徽「回码头」按键；
  - **右上角快捷工具栏 & 全局手账化统一**：全部顶栏按钮升级为立体奶油木边卡片与定制手绘 SVG 图标（`委托与泻湖` 配暖金牛皮纸高光与红蜡封红点，重置视角与声音开关精简为紧凑图标键）；同步将鱼种图鉴、画风与天气面板、随身鱼护、大鱼缸管理、遛鱼张力仪表盘、提示横幅及渔村公告板中心全面统一为温润奶油手账与杉木框视觉语言；左下角快捷键提示重排为紧凑双行杜绝与底部托盘重叠。
- **验收与同步**：`npm run build` 零警告通过；浏览器晴日与星夜双时段实机复核全部主 HUD、侧边栏、公告板与 SVG 状态切换均 0 报错且零裁切重叠。

## [v1.0.0] - 2026-11-29（正式体验版：真实浅海/礁岩/深海生态分区 + 海洋生态典藏卡 + 特征线索委托 + 每日渔汛 + 邻里羁绊 + 图鉴里程碑 + 放生回响修复泻湖与夜间萤火虫）
- **真实海底水深生态分区与 25 种海洋生态百科（`src/data/speciesEcology.js`、`src/wildlife.js`、`src/main.js`）**：
  - 零地形改动直接读取真实海底水深 `-getWorldElevation(x, z)`，将静水泻湖划分为三层生态海域：**浅滩海湾（`< 1.65m`）** 栖息小鱼与近岸幼体、**礁岩中水（`1.65m – 2.35m`）** 栖息礁鱼/底栖/头足与甲壳生物、**远洋深海（`≥ 2.35m`）** 栖息大型洄游与深水巨物（如黄鳍金枪鱼、星斑龙胆、深渊电鳗等）；
  - 左上角状态栏新增实时水深海域胶囊（4 Hz 刷新，如 `🏖️ 浅滩海湾 · 1.2m` / `🪨 礁岩中水 · 2.1m` / `🌊 远洋深海 · 3.4m`）；水下真鱼咬钩严格按水深生态筛选，深海巨物需划船前往深蓝水沟或外海方可邂逅；
  - 为全部 **25 种水域生物** 编写贴合真实海洋学的栖息水层、活跃时段、偏好鱼饵、外观习性特征线索与科普简介；起鱼收获弹窗同步展示海域与科普冷知识，图鉴内支持一键点击 `科普` 随时翻阅 **水彩「海洋生态典藏卡」**。
- **每日渔汛联动 + 3D 渔村公告板与 3 项每日委托（`src/systems/fishRun.js`、`dailyRequests.js`、`src/town.js`、`src/environment.js`、`src/ui/v1HubModals.js`）**：
  - 渔市摊位旁新增手工木制 3D **渔村公告板**（靠近按 `E` 或点击顶栏 `委托与泻湖` / 按 `J` 键打开，带可交付红点提醒）；
  - 每日由 `worldSeed + day` 确定性生成 3 项零压力治愈委托：**海伯「生态寻鱼科普」**（仅给出栖息水域 + 外观习性特征线索，钓获对应鱼交付即弹出专属「海洋生态典藏卡」）、**阿莲「渔市今日鲜味」**（指定生态海域鲜鱼收购）、**老周「静水垂钓手记」**（温柔放生/收集得免费好饵）；
  - **每日活跃渔汛** 实时在对应海域湖面浮现金色波光引导环，并自动放大目标海域与目标鱼种的趋饵权重。
- **NPC 邻里好感与实惠特权 + 图鉴里程碑奖励（`src/data/milestones.js`、`src/systems/npcRelations.js`、`dexRewards.js`、`src/ui/shopAndModals.js`）**：
  - 每日首聊与交付委托提升 **阿莲 / 老周 / 海伯** 好感（Lv.0–Lv.5），逐级解锁真实收益：阿莲渔市收购加成 `+5%~+15%`、老周渔具店鱼饵 `9 折 / 8 折`、海伯委托贝币加成 `+15%~+25%`；
  - 鱼种图鉴新增 **5 档生态图鉴里程碑**（`3 / 8 / 14 / 20 / 25` 种），达标后可在图鉴顶部进度条一键领取贝币、高级鱼饵与回响奖励。
- **放生回响 · 修复静水泻湖 4 阶段世界蜕变（`src/systems/lagoonRestoration.js`、`src/environment.js`）**：
  - 玩家通过温柔放生积累的「放生回响」可用于解锁 4 阶段永久生态蜕变：`Lv.1 碧莲初绽`（泻湖新开粉白睡莲群落 + 浅水咬钩更快）、`Lv.2 萤火漫湾`（黄昏与静谧星夜湖岸升起 **64 只自定义着色器 GPU 动态暖金萤火虫**，仅 1 Draw Call 零 GC）、`Lv.3 潮汐丰沛`（大物与王冠体型概率永久 `+25%`）、`Lv.4 静水守护者`（深海巨物巡游范围扩大 + 萤火更盛 + 守护者称号）。
- **构建与实机验收**：`npm run build` 零警告通过（主包 gzip 96.6 kB，严守性能红线）；浏览器实机全流程验证生态水深 HUD、3D 公告板、高对比度三标签海玻弹窗、特征线索生态寻鱼、黄鳍金枪鱼海洋生态典藏卡与 50/50 HTTP 200（0 控制台/WebGL 报错）。

## [v0.9.5] - 2026-11-29（日循环底座 + 静谧星夜星空 + 早安明信片/睡前结算卡 + 零依赖 WebAudio 音效引擎 + 细节修复）
- **日循环与确定性世界底座（`src/core/worldRng.js`、`src/core/clock.js`、`src/core/gameState.js`）**：
  - **存档无缝升级 Schema v2 → v3**：新增 `worldSeed`、`clock`、`npcs`（好感与剧情位）、`requests`、`lagoon`（泻湖修复）、`dexRewardsClaimed`、`stacks`、`home`、`tutorial`、`settings.audio`、`stats` 与 `dailyLog`，老存档（v1/v2）100% 无损继承并自动同步统计数据；
  - **20 分钟/游戏日时钟与确定性预报**：按 `worldSeed + day` 确定性推算每日白昼天气（晴/微阴）、渔市 1.5 倍高价鱼、活跃鱼讯与 NPC 清晨问候；左上角状态栏升级为可点击的实时时间胶囊（如 `第 2 天 · 🌙 21:30`），随时重看当日早安明信片；
  - **新增「静谧星夜（`night`）」氛围（`src/atmosphere.js`、`src/grass.js`）**：天球着色器新增手绘闪烁星空与清冷银月光晕，全村小屋暖窗、码头路灯、船头灯笼与灯塔光柱在夜色下明亮柔和，并保留「画风与天气」5 时段手动切换与时钟自动流转开关；
  - **水彩「早安明信片」与「睡前结算卡」（`src/ui/dayCycleModals.js`、`src/core/sleepSequence.js`）**：修复此前“上床睡觉必须连睡多次才跨天”的问题——现在靠近木床按 `E` 先弹出今日小结（钓获/放生/贝币/回响/最大鱼 + 明日预报），确认后美美睡到次日 `07:00` 并递上全新一天的早安明信片。
- **零依赖 WebAudio 程序合成音效引擎（`src/audio/audioEngine.js`、`ambientBed.js`、`sfxMap.js`、`src/core/voiceBlip.js`）**：
  - 单一共享 `AudioContext` + 三总线（`Ambient` / `SFX` / `Voice`）+ 24 并发声道上限保护 + 预烘焙循环粉/白噪声缓冲（零运行时缓冲分配）；
  - **动态环境声景**：慢呼吸海浪拍岸、随天气联动的草地微风、清晨/晴日五声音阶鸟鸣、日落/星夜夏虫轻鸣；步入小屋自动 460Hz 低通柔化，对话与弹窗期间自动闪避压低环境音；
  - **全事件驱动互动音效**：覆盖划桨水波、草地/木板脚步、甩竿破风、浮标落水、试探轻点、咬钩双音叮咚、拉线咔哒、起鱼吉卜力五声祝捷和弦、温柔放生竖琴、买卖金币、推门木响与晨曦和弦，并将原 `voiceBlip.js` 并入统一 Voice 总线；顶栏升级一键 `声音: 开/关`，右侧面板新增 3 路独立音量滑块。
- **细节问题修复**：
  - 温柔放生新鱼种现在也会正常记入图鉴 `fishDex` 与每日统计（不再因放生漏记图鉴）；
  - 补齐 `fishingSystem.js` 标准化总线事件（`fish:cast` / `fish:splash` / `fish:nibble` / `fish:hooked` / `fish:lineSnap` / `fish:caught` / `fish:released` / `fish:sold` / `door:toggled`）；
  - 统一阿莲渔市 1.5× 高价鱼与早安明信片同源推算，消除行情不一致；特制鱼饵耗尽时自动优雅切回面团香饵并轻提示；鱼护达 60 条时触发满护提醒；弹窗期间严格屏蔽底层键盘透传。
- **验收与同步**：`npm run build` 1.90s 零警告通过（主包 gzip 89.27 kB）；浏览器实机验证早安明信片、v3 存档无缝继承、实时时钟跳动、声音开关与 3 路音量面板、静谧星夜全景与星夜码头甩竿全流程 0 控制台/WebGL/Audio 报错。

## [v0.9.4] - 2026-11-28（海岸礁石 & 苔藓小岛 4 套精模水粉烘焙与实机落地）
- **零地形改动替换全部旧多面体岸石、灯塔崖岩与湖心小岛**：对照 Codex Image 2.5 设定板（`art_pipeline/concepts/storyboards/lagoon_rocks_islets_studies.png`），经 Blender 5.3 三轮精雕与四视角棚拍验收后全量接入游戏：
  - **Blender 5.3 重塑与水粉+AO 烘焙管线（`art_pipeline/blender_ag/build_coastal_rocks_islets_v1.py`）**：
    - 彻底消除白模的球体极点捏皱与水平夹缝，重构多块斜向层理花岗岩结构与光滑内收海蚀水线凹槽，并将两座小岛的水下岩裙平缓延伸至 `-3.60m`（缩放后依然深扎湖底零悬空）；
    - 采用「沿高精岩面法线直接贴合生成 + 最大连通单块提取」工艺制作岛顶厚苔藓草毯，实现 360° 零悬空、零穿模与自然草岩咬合；
    - Cycles 烘焙真实线性吉卜力暖金砂岩/冷紫灰阴影、湿润海蚀带与柔和几何 AO（12-Pass UV 渗色膨胀），导出 4 套单材质轻量化精模：`rock_shore_wide.glb`（1,850 tris / 215 KB）、`rock_cliff_crag.glb`（2,100 tris / 229 KB）、`islet_plateau.glb`（3,450 tris / 577 KB）、`islet_peak.glb`（3,699 tris / 679 KB）。
  - **5-Draw-Call GPU 实例化与实时水体联动（`src/core/glbLoader.js`、`src/town/foliageAndProps.js`、`src/town.js`、`src/environment.js`、`src/main.js`）**：
    - 新增 `loadLagoonRockGlb()` 加载器，自动叠加实时水线湿润压暗与水下动态青绿焦散着色器（兼容 `InstancedMesh`），保留 `src/terrain.js` 零改动及全部既有船只/陆地碰撞体；
    - 替换 12 块护岸水线礁石、8 块灯塔海角崖岩与 11 座湖心苔藓小岛（含近景缓顶岛、双峰礁岛与低矮水线出露岩），全部纳入水面折射通道以呈现清澈水下岩裙。
- **验证与同步**：Blender 四视角棚拍 3 轮严检通过 + `vite build` 0 警告通过 + 浏览器晴日全景/日落灯塔崖岩/52° 俯视小岛/码头近景/划船交互全项 0 报错验收（50/50 请求 200 OK）。

## 2026-11-28 · 海岸礁石与苔藓小岛白模

- 交付岸边宽扁礁石、灯塔坡崖岩、缓顶苔藓小岛和双峰苔藓礁岛。四件原点均在水线，两座岛的草甸帽与岩体分别为闭合网格，并沿共用接合面贴合。[Blender 工程](../art_pipeline/blender/lagoon_rocks_islets_whitebox.blend) · [双视角评审板](../art_pipeline/staging/rocks_islets_whitebox/review.jpg)

## [v0.9.3] - 2026-11-28（3 种吉卜力岸树 GPU 实例化落地 + 远景背山无缝融入 + P2 待办建档）
- **零地形改动前提下的场景美术大升级**：未改动 `src/terrain.js` 既有可游玩地形，将 Codex 岸树与渔村背山两套白模经 Blender 5.3 轻量化与水粉烘焙后正式接入游戏：
  - **三棵岸树精模管线（`art_pipeline/blender_ag/build_coastal_trees_v1.py`）**：将原 160k/30k/60k 面高模压减至 `tree_pine.glb`（3,849 tris / 498 KB）、`tree_fir.glb`（3,119 tris / 523 KB）、`tree_alder.glb`（3,398 tris / 451 KB）；增加 `-0.55m` 深根裙与抱地根尖（斜坡零悬空）、球面软法线与真实线性吉卜力水粉+AO 烘焙贴图（6-Pass UV 渗色膨胀去黑缝）。
  - **生态分区与 6-Draw-Call GPU 实例化（`src/core/glbLoader.js`、`src/town/foliageAndProps.js`）**：按海角/村落/山脊自动生态分区（海岸与海角用风剪岸松、院落低坡用桤木、后山脊线增补冷杉过渡林带），全部 ~90 棵树仅用 6 个 `InstancedMesh` 渲染，叶冠注入与草地风场同步的柔和微风摇曳着色器。
  - **渔村背山精模管线与无痕衔接（`art_pipeline/blender_ag/build_backdrop_mountain_v1.py`、`src/town.js`、`src/core/cameraDirector.js`）**：导出 `backdrop_mountain.glb`（10,800 tris / 980 KB，2048px 手绘草坡+暖岩冷影 AO 贴图 + `-5.5m` 深底裙），精准置于草脊后方 `z = -74.5`（零侵入前景草坡、跳过水面折射与阴影通道），叠加柔和天空漫反射提亮，配合优化后的「看岸边小镇」默认取景视角，一键框进完整双峰天际线、渔村与泻湖；晴日与日落雾效过渡自然。
- **P2 待办建档**：新建 [docs/TODO.md](./TODO.md)，集中登记 P2 体验项（移动端触屏操控、GLB 加载遮罩、WebAudio 环境/互动音效、首次引导）及后续长期路线。
- **验证与同步**：Blender 四视角棚拍验收 + `vite build` 0 警告通过 + 浏览器晴/日落全景与斜坡树根特写 0 报错验收。

## [v0.9.2] - 2026-11-28（P0 性能深度优化 + P1 架构模块化重构）
- **P0 性能优化**：
  - **水面折射离屏通道优化（`src/water.js`、`src/town.js`、`src/npcs.js`、`src/main.js`）**：将渔村网格拆分为临水接触层（`shoreWaterGroup`：护岸/岸石/栈桥）与内陆层（`inlandVisualGroup`：房屋/树木/灌木/地标/飘烟），折射通道自动隐藏内陆层、NPC 与草地，并引入分辨率缩放（高画质 `0.75×` / 均衡 `0.55×` / 省电 `0.45×`），大幅降低 GPU 渲染负担且水体清澈度与岸线泡沫零损失。
  - **渔村全量 GPU 实例化与材质共享（`src/town/foliageAndProps.js`、`src/town/pier.js`、`src/town/cottage.js`）**：约 80 棵树（~480 网格 → 2 个 `InstancedMesh`）、灌木与灌木花（消除循环内重复 `new Material`）、28 段石护岸与压顶（56 → 2）、岸石与悬崖礁石、踏石小径、栈桥木板与木桩、菜园 12 地块，以及全部烟囱飘烟（消除 `smokeMat.clone()`，改为单 `InstancedMesh` + `aOpacity` 实例属性）全面合批，大幅减少 Draw Call。
  - **三档画质性能切换（`index.html`、`src/style.css`、`src/atmosphere.js`、`src/grass.js`、`src/main.js`）**：在「画风与阳光天气」面板新增 `高画质 / 均衡 / 省电流畅` 实时切换（联动 DPR 上限、太阳阴影贴图 `2048/1024` + 纹理素对齐防抖、水面折射分辨率、草地密度与非核心点光源开关），并持久化至存档设置。
  - **Vite 生产构建分包（`vite.config.js`）**：拆分 `vendor-three`、`vendor-three-addons`、`app-ui-catalog`，主业务包由 `870 kB` 降至 `216 kB`（gzip `77.5 kB`），实现零警告构建。
- **P1 架构与可维护性升级**：
  - **单一世界布局数据源（`src/world/layout.js`）**：统一沉淀房屋、码头、护岸、石板长廊、踏石小径、菜园、渔市与灯塔坐标，`src/town.js`、`src/town/*` 与 `src/grass.js` 共享同一份定义，彻底消除坐标重复维护。
  - **O(1) 空间哈希碰撞（`src/world/spatialHash.js`）**：陆地圆形碰撞查询由 O(n) 线性遍历升级为 4m 单元 `SpatialHash2D`（零每帧 GC 分配）。
  - **超大模块职责拆分**：`src/town.js`（2109 行 → ~520 行）拆出 `src/town/aquarium.js`、`cottage.js`、`pier.js`、`foliageAndProps.js`；`src/main.js`（1807 行 → ~560 行）拆出 `src/core/cameraDirector.js`、`sleepSequence.js` 与 `src/ui/shopAndModals.js`，严格保留全部原有游戏框架与外部接口。
  - **版本化存档迁移与版本同步（`src/core/gameState.js`、`package.json`）**：引入 `CURRENT_SAVE_VERSION = 2` 与 `migrateSaveData()` 自动迁移管线（无缝兼容 v1 旧存档并持久化画质/拟声设置），同步 `package.json` 版本至 `0.9.2`。
- **实机验证**：`npm run build` 0 警告通过（1.18s），本地浏览器实机回归验收（水体折射、实例化渔村与飘烟、三档画质热切、图鉴/行走碰撞）全部 0 控制台/WebGL 报错。

## [v0.9.1] - 2026-11-28（吉卜力 × 动森 GPU 实例化风吹草地与野花系统）
- **新增草地系统模块（`src/grass.js`）**，仅在 `src/main.js` 挂载初始化与帧更新、在 `src/environment.js` 微调草地底色实现根部无缝融合，其余游戏架构与玩法逻辑保持零改动：
  - **GPU 实例化与性能分级**：每簇 7 片柔宽弯叶（2 段 28 三角形），8m 分块配合视锥剔除与距离稀疏化 LOD（远处柔和下沉淡出）；水面折射离屏通道通过 `scene.onBeforeRender` 自动跳过草地以保持零额外开销；移动端/低核数 CPU 自动降级密度至 55%。
  - **吉卜力式风浪与日光野花**：顶点着色器实现大尺度阵风带、斜向日光云影色带与受风亮绿草浪高光（风力随晴/晨/落日/阴天气平滑联动）；搭配奶油白雏菊、金黄毛茛为主的成片小野花，并在 ACES 色调映射下校准鲜嫩春绿饱和度。
  - **角色/小狗动态分草与精准边缘避让**：主角与陪伴小狗走过草地时叶片向两侧柔和分开；草根按地形网格逐三角形插值精确贴地，依据实际建筑本体与真实门廊尺寸、石板长廊、踏石小径、3 条码头、围栏菜园与地标底座精准避让并自动变矮羽化，消除生硬矩形空地、零穿模。
- **构建与实机验收**：`npm run build`（Vite 生产构建）与本地实机全景/黄顶屋边界/近景风摆 0 报错通过。

## 2026-11-28 · 渔村背山造型

- 完成[背山分镜](../art_pipeline/concepts/storyboards/lagoon_mountain_studies.png)和[Blender 白模](../art_pipeline/blender/lagoon_mountain_whitebox.blend)，保留宽顶主峰、右侧次峰、鞍部及临湖岩壁。[三视角评审板](../art_pipeline/staging/mountain_whitebox/review.jpg)

## 2026-11-28 · 泻湖岸树造型研究

- [树木设定板](../art_pipeline/concepts/storyboards/lagoon_tree_studies.png)以岸松为主稿，并列探索冷杉和桤木的树形、枝台与叶簇。
- [Blender 白模工程](../art_pipeline/blender/lagoon_tree_whitebox.blend)按树种分集合，内置设定图和两台正交相机。[双视角评审板](../art_pipeline/staging/tree_whitebox/review.jpg)供比较树冠轮廓、枝层间隙及 52° 俯视读形。

## [v0.9.0] - 2026-11-27（Tripo v3.1 HD 自动化管线落地 & 陪伴小狗 v2.0 蒙皮精模）
- **Git 提交**：`10b5043`
- **Tripo MCP 零手动自动化管线**：
  - 新增 `I:\antigravity cli\tools\codex-bridge\run_tripo_pipeline.py`（支持 Free Plan 安全级联策略、`task_id` 断点缓存、本地轮询与 30s MCP 启动超时配置），打通 `gpt-6.2-sol` 概念图 → Tripo `v3.1-20260211` HD 自动生成高精 GLB → Blender 5.3 自动清洗的闭环；
  - 新增 `art_pipeline/blender_ag/ingest_tripo_glb.py` 与 `rig_tripo_dog_v2.py`，固化 **水密焊缝 (`remove_doubles`) → 保留 UV 边界减面 → 清除分裂法线 → 6-Pass UV 边缘渗色膨胀 → 动森磨砂水粉材质（Roughness 0.83）→ JPEG 92 轻量化导出** 标准工艺，根除 Tripo 生模的 UV 黑边裂缝。
- **陪伴小狗 v2.0 实机上线（`public/assets/models/characters/dog.glb`，596 KB / 11,500 tris）**：
  - 完成 7 骨垂直零偏转骨架绑定（`Rig_Body` / `Rig_Head` / `Rig_Tail` / `Rig_PawFL/FR/BL/BR`）与平滑连续权重，通过 3 轮 6 镜头 Blender 棚拍与小跑/摇尾姿态零穿模验收；
  - `src/wildlife.js` 校准蒙皮骨架（`isSkinned`）小跑与游泳步态，实机浏览器 50/50 资源 200 OK、0 控制台报错，船侧陪游与岸上跟跑表现自然。

## [v0.8.8] - 2026-11-26（v2.1 放大差异化海滨渔村、新月石护岸与 7.8m 悬崖灯塔）
- **Git 提交**：`5592a08`
- **全村 5 套建筑资产重构**：升级 `house_player.glb`（红瓦海景小屋）、`house_artisan.glb`（蓝瓦工匠坊）、`house_neighbor_east.glb`（黄瓦邻屋）、`market_stall_v2.glb`（阿莲渔市摊位）与 `lighthouse_v2.glb`（7.8m 红白灯塔），保留全部屋顶切开、推门与室内家具碰撞锚点。
- **新月海湾地形与基础设施（`src/terrain.js`、`src/town.js`）**：引入新月岸线 `getShoreZ(x)`、`+1.14m` 平整村庄台地与 `+2.25m` 灯塔悬崖，新建弧形石砌护岸墙、2.65m 连续石板滨海长廊、3 条 5 阶木栈桥、围栏小花园与带碰撞体的多面体海岸岩礁。

## [v0.8.6] - 2026-11-26（3 位小镇 NPC 全面升级 v2.0 有机精模）
- **Git 提交**：`c223fd1`
- 渔市老板娘 **阿莲**、渔具工匠 **老周**、灯塔守望者 **海伯** 全部完成多视角细节分镜、有机雕塑重构、2048px 手绘水粉+AO 烘焙与 5 角色全家福 + 场景联合渲染零穿模验收；
- `src/npcs.js` 为海伯风雨灯接入柔和暖光 `PointLight`，夜晚与黄昏岸边氛围大幅增强。

## [v0.8.5] - 2026-11-26（主角 v2.0 有机重构、工作室永久协作规则与联合渲染管线）
- **Git 提交**：`6b98ce9`
- 建立工作室永久协作规范（`GEMINI.md`）：明确 `gpt-6.2-astra` (`ultra`) 架构评审、`gpt-6.2-sol` (`medium`) 多视图+细节分镜、Blender 5.3 多角度零穿模验收及本地+GitHub 双同步铁律；
- 主角 `player.glb` 完成 v2.0 有机精模重建与 2048px 水粉贴图烘焙，并通过 Blender 场景联合渲染与游戏实机验收。

## [v0.8.0] - 2026-11-26（Blender 5.3 绑骨 GLB 接入、实机 Bug 修复与 GitHub Pages 自动部署）
- **Git 提交**：`42a8cc2`
- 全量接入 Blender 5.3 绑骨角色与无缝室内房屋 GLB，修复实机交互与渲染缺陷；
- 新增 `.github/workflows/deploy-pages.yml` 自动化工作流与 `vite.config.js` 相对路径配置（`base: './'`），上线 GitHub Pages 公开在线试玩版。

---

## [v0.7.1 · 场景概念] - 2026-11-26（泻湖渔村的一天）

- 新增[渔村四格分镜](../art_pipeline/concepts/storyboards/stillwater_fishing_village_storyboard.png)。山坡远景和船头视角交代渔市、小屋与码头的位置，鱼摊和栈桥近景供居民互动与垂钓镜头参考。

## [v0.7.1 · Blender 首版] - 2026-11-26（角色与无缝室内静态模型）
- **house_artisan**　已保存 `art_pipeline/blender/house_artisan.blend` 和 BaseColor 贴图，导出 `public/assets/models/environment/house_artisan.glb`。7,116 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **house_player**　已保存 `art_pipeline/blender/house_player.blend` 和 BaseColor 贴图，导出 `public/assets/models/environment/house_player.glb`。6,663 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **house_neighbor_east**　已保存 `art_pipeline/blender/house_neighbor_east.blend` 和 BaseColor 贴图，导出 `public/assets/models/environment/house_neighbor_east.glb`。7,354 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **dog**　已保存 `art_pipeline/blender/dog.blend` 和 BaseColor 贴图，导出 `public/assets/models/characters/dog.glb`。2,707 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **player**　已保存 `art_pipeline/blender/player.blend` 和 BaseColor 贴图，导出 `public/assets/models/characters/player.glb`。4,328 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **npc_lighthouse**　已保存 `art_pipeline/blender/npc_lighthouse.blend` 和 BaseColor 贴图，导出 `public/assets/models/characters/npc_lighthouse.glb`。4,088 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **npc_artisan**　已保存 `art_pipeline/blender/npc_artisan.blend` 和 BaseColor 贴图，导出 `public/assets/models/characters/npc_artisan.glb`。4,348 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。
- **npc_market**　已保存 `art_pipeline/blender/npc_market.blend` 和 BaseColor 贴图，导出 `public/assets/models/characters/npc_market.glb`。3,955 tris，单张内嵌图集，通过 GLB 尺寸、材质和节点检查，对应 manifest 开关已启用。

- **交付状态**　静态模型先验收外观，骨骼与动画待补。BaseColor 为均匀色域的 1024 × 1024 手绘感颜料图集，实时光照负责明暗。
- **评审来源**　桌面 Blender 经本地 MCP 制作，逐件调用 `look` 检查多角度；评审图与文件指标在 `art_pipeline/staging/blender_preview/`。
- **性能与构建**　五个角色各合并为一个网格。房屋按功能节点与材质合并为 5～6 个网格。八个 GLB 的纹理均已内嵌，独立目录 Vite 生产构建通过，构建副本与源文件 SHA-256 全部一致。
- **锚点兼容**　家用鱼缸的 `Anchor_Aquarium` 使用父偏移节点，世界位置落在缸体中央，局部位置保留现有加载器所需的旧鱼缸根节点位置，以兼容其同时读取世界位置和局部位置的行为。
- **外观评审**　[五位角色](../art_pipeline/staging/blender_preview/角色评审.jpg)与[三栋房屋室内](../art_pipeline/staging/blender_preview/室内评审.jpg)为首版静态模型。贴图采用程序生成的颜料色块与织物纹理。骨骼动作、游戏内实机外观与进出屋操作待后续验收。

## [v0.7.1] - 2026-11-26（Blender `.glb` 零代码自动热替换加载器与 Codex 3D 精模任务书）
- **Git 里程碑记号**：`v0.7.1-glb-hotswap`
- **Blender `.glb` 热替换管线（`src/core/glbLoader.js`、`public/assets/models/manifest.json`）**：
  - 接入 Three.js `GLTFLoader` + `AnimationMixer` 零 404 自动加载机制：Codex 导出角色/小狗/可推门室内房屋 `.glb` 后，只需把 `public/assets/models/manifest.json` 对应键改为 `true`，游戏刷新瞬间即自动替换程序白模，零改 `src/` 代码。
  - **角色自动适配（`player.js`、`npcs.js`、`wildlife.js`）**：自动归一化身高与脚底贴地，绑定标准骨骼动画 Clip 名称，并兼容静态精模的柔和呼吸与移动动态。
  - **房屋无缝室内自动绑定（`town.js`）**：自动解析 Blender 导出的 `Roof_Cutaway`（进屋屋顶与南前墙渐隐）、`Door_Hinge`（按 `E` 旋转开关门）与 `Anchor_Aquarium` / `Anchor_Bed` / `Anchor_Workbench` 空锚点，同时保留室内 3D 活鱼缸游动与局部 OBB 墙体碰撞。
  - 同步支持 `fishIconsDelivered` 动态登记：Codex 补齐剩余 17 张水彩鱼卡后只需加入该数组即自动替换程序彩绘回退图。
- **Codex Blender 专属任务书**：创建 [CODEX_BLENDER_3D_BRIEF.md](../art_pipeline/brief/CODEX_BLENDER_3D_BRIEF.md)，涵盖 5 位角色精模 + 3 栋无缝室内房屋的精确尺寸、分层节点与导出交付规范。

---

## [v0.7.0] - 2026-11-26（场景穿模全面修复、25 种鱼全图鉴补全、上床睡觉动作、3 位小镇 NPC 与渔村商店）
- **Git 里程碑记号**：`v0.7.0-npcs-shops-polish`
- **灵感档案更新**：[USER_IDEAS.md](./USER_IDEAS.md) 新增「第四节：完整畜牧业系统（鸡/牛/羊/猪养殖 + 渔农牧厨四维联动）」。
- **3 大实机体验问题彻底修复**：
  1. **全 25 种鱼显示鱼图（`src/core/assetRegistry.js`）**：Codex 已画好的首批 8 种鱼直读水彩 PNG；其余 17 种待 Codex 第 3 批完成前，自动按 `fishCatalog.js` 真实体型与斑纹配色动态绘制头朝左的彩绘鱼侧面图，鱼种图鉴、结算卡、鱼护、鱼缸与商店全员零白圆点。
  2. **场景穿模重点重构（`src/town.js`、`src/terrain.js`、`src/wildlife.js`）**：
     - 重建玩家红顶小屋前院石台为带深石地基的稳固平台并纳入 `walkableDecks`，与木栈桥斜坡严丝合缝衔接，彻底消除石台悬空切穿人物与小狗问题；
     - 重排全部可进出房屋的前廊立柱与栏杆位置，门扇 92° 平开零穿柱，并补齐门扇、前廊栏杆以及 3 栋可进出房屋内全部家具（鱼缸、木床、床头柜、工作台、鱼竿架、圆桌、书架）的局部 OBB 碰撞；
     - 升级伴游小狗陆地寻路：碰撞半径调至 `0.36`，跨门时自动瞄准敞开的门洞中心穿过，关门时在门廊乖乖等候，零穿墙穿门。
  3. **真实上床躺下睡觉交互动画（`src/player.js`、`src/main.js`）**：靠近小屋木床按 `E`，主角会跃上床、平躺枕在白枕头上（`Sleep_Bed` 呼吸姿态）并飘出 `Z z z ...` 气泡，伴随柔和暮色渐隐过渡自然切换时段/推进次日后欢快起身下床。
- **3 位小镇 NPC 落地 + 立绘字幕「嗯唔」拟声对话 + 商店经济系统（`src/npcs.js`、`src/core/dialogueSystem.js`、`src/core/voiceBlip.js`、`src/core/gameState.js`）**：
  - 落地 3 位按 Codex 三视图定制造型的 3D 居民：**渔市老板娘 · 阿莲**（渔市红白摊位旁）、**渔具工匠 · 老周**（老周渔具工坊室内，推门进屋找他）、**灯塔守望者 · 海伯**（东海角红白灯塔旁手持暖光提灯），靠近会微笑挥手、对话时面向玩家点头。
  - 新增绘本立绘逐字打字机对话框 + Web Audio API 纯合成《动森》风轻柔「嗯/唔/嘟」角色专属拟声（右上角可一键切换 `拟声: 开/关`）。
  - 接入完整商店交易：**阿莲渔市收购摊**（每日刷新 2 种 1.5 倍溢价高价鱼，支持单条出售/一键全部卖出入账贝币）、**老周渔具工坊商店**（购买并自动装备 4 把鱼竿与 4 种 5 份装特制鱼饵，底部栏实时显示余量）、**海伯灯塔观潮切换天气与巨物传说**。
- **端到端真机全通验收**：实测全部 25 种鱼缩略图无圆点、码头→庭院→屋门零穿模、上床躺下 Zzz 睡至日落、与阿莲/海伯/老周全部对话、老周商店买面团香饵（贝币 `120 → 90`、余量 `15 → 20`），全程零控制台错误、零网络报错。

---

## [v0.6.5] - 2026-11-26（完整钓鱼系统、真鱼游来咬钩遛鱼、随身鱼护与室内鱼缸放鱼闭环）
- **Git 里程碑记号**：`v0.6.5-fishing-aquarium`
- **新增项目构想备忘录**：创建 [USER_IDEAS.md](./USER_IDEAS.md)，独立记录长期构想（前期保持小屋尺寸、后期金钱交易买大房子、大房子配厨房与做饭系统、向阳菜地种田联动等）。
- **完整 6 阶段钓鱼系统与动作包（`src/core/fishingSystem.js`、`src/player.js`、`src/wildlife.js`）**：
  - 支持在**红边木船上**与**岸边木栈桥上**通用操作：按住 `Space`/`F` 蓄力瞄准（水面实时显示落点光环 + `Fish_Aim` 拉弓蓄力姿态）→ 松手挥竿抛投红白浮标与垂弧鱼线 → **水下真实的 3D 活鱼按鱼饵偏好被吸引游到浮标下方**试探轻啄并拉沉浮标咬钩！
  - 咬钩后弹出浮标上方 **`! 咬钩了！`** 提示，按 `Space` 或点击提竿进入**张力遛鱼博弈**：鱼儿在「游累了（按住收线）」与「猛烈挣扎（松手卸力）」间交替拉扯，3D 活鱼在水面左右窜动翻起水花、钓竿随张力弯弧抖动。
  - 上鱼进度满 `100%` 触发 **3D 活鱼跃出水面飞向主角** 与 `Fish_Catch` 举竿欢呼动画，弹出绘本风**「渔获结算卡」**（展示水彩鱼卡、体长 `cm`、普通/大物/王冠等级、新图鉴/破纪录标、渔市估价与小狗欢呼立绘），支持一键**收入随身鱼护**或**温柔放生换回响灵气**。
- **随身鱼护 & 家里 3D 大鱼缸饲养联动（`src/main.js`、`index.html`、`src/style.css`）**：
  - 点击左上角鱼护按钮（或按 `B`）随时查看捕获的活鱼；回自家红顶小屋推门进入室内鱼缸按 `E`，打开无遮挡 3D 鱼缸特写与管理面板，支持一键将鱼护里的活鱼 **`放入鱼缸`**（实时按真实体长生成 3D 活鱼在缸里游动并持久化存档）或 **`捞回鱼护`**。
- **端到端真机验收**：浏览器实测完整闭环（蓄力抛竿 → 真鱼咬钩 → 遛鱼起鱼「静水锦鲤 30cm」→ 收入鱼护 → 停船进屋 → 放入家里 3D 大鱼缸实时游动 `3/10 -> 4/10`），零控制台错误、零网络报错。

---

## [v0.6.0] - 2026-11-26（底层系统、无缝开关门进出房屋、核心动作包与 Codex 美术接入）
- **Git 里程碑记号**：`v0.6.0-foundation-walkin`
- **轻量化 5 大底层底座（`src/core/`）**：
  - `eventBus.js`（事件总线）、`gameState.js`（统一状态中心与 `localStorage` 自动存档，内置通用物品结构、家用鱼缸活鱼列表、25 种鱼图鉴纪录与 12 块未来种田菜地数据）、`assetRegistry.js`（自动管理 Codex 产出的 2D 立绘/图标及未来 `.glb` 模型热替换路径）、`interactionSystem.js`（世界空间投影浮动 `[E]` 交互提示系统）、`playerController.js`（陆地行走/小跑、上下船抛物线跳跃过渡与甩竿浮标动作控制器）。
- **无缝推门进出房屋 & 场景完善（`src/town.js`、`src/terrain.js`）**：
  - 实现 **3 栋可真实开关门直接走入的房屋**（非传送黑屏）：**我的临水小屋**（含室内发光 3D 活鱼缸、可小憩切换时段的红被木床、地毯台灯）、**老周渔具工坊**（含工作台与 4 支鱼竿陈列架）、**东岸木屋**。推开铰链木门走入室内后，屋顶与南侧前墙上半部自动平滑渐隐露出全室内，并已将 Blender 房屋节点规范同步写入 `docs/ART_ASSET_MANIFEST.md`。
  - 扩建 **3 座可步行上下船的木栈桥码头**（自家小屋码头、渔市集码头、东海角灯塔栈桥），完善陆地行走高度贴合与局部 OBB 墙体/门洞碰撞；并在自家小屋旁预留 **12 格向阳菜地空地（未来种田系统预留区）**。
- **主角动作包、陆海双栖小狗与鱼群个体体型（`src/player.js`、`src/boat.js`、`src/wildlife.js`）**：
  - 独立出标准化 `PlayerAvatar`（`+Y` 朝上、`+Z` 朝前、原点在脚底，对齐 Blender `.glb` 骨骼接口），支持 `Idle` / `Walk` / `Run` / `Sit_Row` / `Board_Boat` / `Fish_Cast` / `Fish_Idle` / `Fish_Reel` / `Interact` 全套动作，并支持在船上或码头按 `Space` / `F` 甩竿落水起涟漪、侦测附近真鱼与收竿。
  - 伴游小狗加上标志性**珊瑚红三角领巾**，升级为陆海双栖跟宠（划船时下水伴游，上岸时跳上码头一路跟跑进小镇与进屋）。
  - 水下 25 种鱼全面扩展个体大小分布（普通 / 大物 / 稀有王冠体型与真实厘米数）。
- **Codex 第 1 & 2 批美术全面接入 HUD（`index.html`、`src/style.css`、`src/main.js`）**：
  - 左上角接入主角立绘头像与贝币/放生回响/鱼护手绘图标；底部接入 4 把手绘鱼竿、4 种鱼饵切换栏与红白浮标甩竿按钮；鱼种图鉴与家里生态鱼缸观赏面板自动显示 Codex 绘制的水彩鱼卡。

---

## [v0.5.0 · 美术批次 02] - 2026-11-26（两位小镇居民、核心 UI 与八张鱼卡）

- **画风基准**　第一批 19 项美术资产已获项目方全部通过。后续角色以阿莲的三视图和对话立绘校对比例、笔触与轮廓，物件与图鉴以第一批渔具图标校对透明边缘和 64 px 表现。
- **居民 · 8 张**　`art_pipeline/concepts/npcs/` 下新增 `npc_artisan_turnaround.png` 与 `npc_lighthouse_turnaround.png`，均为纯白底正、侧、背三视图。`public/assets/portraits/npc_artisan/` 新增 `neutral.png`、`happy.png`、`thinking.png`，`public/assets/portraits/npc_lighthouse/` 新增 `neutral.png`、`happy.png`、`mysterious.png`。六张立绘均为 1024 × 1024 透明 PNG。
- **核心 UI · 4 枚**　`public/assets/icons/ui/` 的 `coin.png` 为贝壳纹村币，`echo_leaf.png` 为嫩叶与两道水纹，`basket.png` 为带盖竹编鱼护，`bobber.png` 为红白浮标。每枚均为 512 × 512 透明 PNG。[居民与界面评审板](../art_pipeline/staging/batch02/review/居民与界面评审.jpg)
- **水彩图鉴 · 8 张**　`public/assets/icons/fish/` 新增 `stillwater_koi.png`、`yellowfin_tuna.png`、`red_sea_bream.png`、`seabass.png`、`blue_diamond_discus.png`、`cutlassfish.png`、`bigfin_reef_squid.png`、`red_bee_shrimp.png`。全部采用 512 × 512 透明方图，完整侧面、头朝左，按 `src/fishCatalog.js` 中的 ID 引用。[八种鱼类拼图与 64 px 小样](../art_pipeline/staging/batch02/review/鱼类图鉴评审.jpg)
- **交付验证**　已核对三视图纯白画布与头脚对齐、18 张运行时 PNG 的尺寸和透明通道、8 张鱼卡的朝向和留白。Vite 生产构建通过，18 张输出文件与源图的 SHA-256 全部一致。[本批生成提示词](../art_pipeline/staging/batch02/prompts/)
- **下批衔接**　八张鱼卡待项目方评审。通过后继续余下 17 个物种和 Blender 角色建模。角色 BaseColor 烘焙采用均匀水粉手绘色与轻度 AO，方向性明暗交给 Three.js 实时太阳光。

---

## [v0.5.0 · 美术批次 01] - 2026-11-26（泻湖居民与渔具首轮评审）

- **角色设定**　[五位核心角色美术设定简案](../art_pipeline/brief/五位核心角色美术设定简案.md)记录了草帽垂钓者、伴游小狗、阿莲、老周与海伯的服装、道具和表演方向。
- **三视图 · 3 张**　`art_pipeline/concepts/characters/` 收录 `player_turnaround.png` 与 `dog_turnaround.png`，`art_pipeline/concepts/npcs/` 收录 `npc_market_turnaround.png`。三面从左到右依次为正面、侧面、背面。小狗采用四足对称站姿。
- **对话立绘 · 8 张**　`public/assets/portraits/` 下的 `player/` 和 `npc_market/` 各含 `neutral.png`、`happy.png`、`surprised.png`，`dog/` 含 `happy.png`、`excited.png`。全部为 1024 × 1024 透明 PNG，程序可复用同一个正方形显示框切换表情。
- **渔具图标 · 8 枚**　`public/assets/icons/rods/` 收录 `rod_bamboo`、`rod_maple`、`rod_ocean`、`rod_starlight`；`public/assets/icons/baits/` 收录 `bait_dough`、`bait_shrimp`、`bait_lure`、`bait_glow`。每项均以对应 ID 加 `.png` 命名，尺寸为 512 × 512。
- **使用与验证**　Vite 静态地址从 `/assets/` 起算，例如 `/assets/portraits/dog/excited.png` 和 `/assets/icons/rods/rod_bamboo.png`。已核对透明通道、四角透明度、三视图白底，以及图标在 64 像素下的辨识度。独立目录生产构建通过，16 张运行时 PNG 与构建副本的 SHA-256 逐一相符。对话和背包界面的实际接入由程序端维护。
- **画风评审**　[角色与表情](../art_pipeline/staging/batch01/review/角色评审.jpg)和[渔具与背包小样](../art_pipeline/staging/batch01/review/渔具评审.jpg)待项目方确认。老周、海伯、25 种鱼卡及 Blender 模型待本批评审后制作。记录的生成工具为内置 imagegen，界面未显示具体模型版本。[本批生成提示词](../art_pipeline/staging/batch01/prompts/)

---

## [v0.5.0] - 2026-11-26（当前里程碑：场景与生态封版 + 美术协作工程化）
- **Git 里程碑记号**：`v0.5.0-scene-milestone`
- **水波流体物理重构**（`src/water.js`、`src/boat.js`）：
  - 移除机械同心圆弧和尾迹端帽闭合伪影，升级为**连续有向距离场并集（SDF Union）开尔文 V 字尾浪** + 切线尾端开口遮罩，实现真实液体折射波峰、迎光波谷光影与沿流拉伸细泡。
  - 修复划桨水波延迟，按下移动键瞬间触发入水漩涡与持续拉桨水花，并加入自然划桨脉冲推进手感。
- **全海域生态扩展与互动机制**（`src/fishCatalog.js`、`src/wildlife.js`、`src/environment.js`）：
  - 25 种水生生物（近 300 只）与礁石/珊瑚/海星/睡莲铺满半径 42 的全部外围水域、东西外海岛屿与灯塔礁石区。
  - 修复船过荷叶/睡莲回弹瞬移 bug，改为帧率无关的水阻尼弹性物理避让（同时响应船身胶囊与伴游小狗）。
  - 新增**划到鱼头上惊鱼逃窜机制**：动态惊吓半径（静漂可靠近、猛划提早惊散）、群游鱼连锁惊散、爆发加速下潜、浅水惊慌水花、鱿鱼喷水倒退逃窜。
- **工程化目录、备份与美术交接框架**：
  - 独立项目目录 `I:\antigravity cli\钓鱼大冒险`，划分 `public/assets/`（游戏运行时资产）、`art_pipeline/`（Codex 美术概念与 Blender 源文件）、`docs/`、`backups/`、`scripts/`。
  - 新增自动化源码快照备份脚本 `scripts/backup.ps1`、资产总清单 `docs/ART_ASSET_MANIFEST.md` 与 Codex 美术策划总提示词 `art_pipeline/brief/CODEX_ART_DIRECTOR_PROMPT.md`。

---

## [v0.4.0] - 2026-11-25（25 种多体型自主游动生态鱼类与图鉴跟踪）
- 参考 Nachat's Aquarium 图鉴，新增 `src/fishCatalog.js`，程序化构建 **8 套差异化 3D 鱼身轮廓**（流线远洋鱼、高身鲷鱼、圆盘七彩神仙、长带鱼、底栖扁平鱼、群游小鱼、裙鳍鱿鱼/乌贼、红白水晶虾）+ 独立 Canvas 斑纹贴图。
- 实现 **25 个鱼种**从迷你（`0.45x`）到巨型黄鳍金枪鱼（`2.45x`）的跨体型差异与各自游动 AI（Boids 群游、巡游、悬停突进、贴底停顿窜动、带鱼斜浮波浪、鱿鱼往返滑行）。
- 右上角新增可折叠**「鱼种图鉴」**面板，支持点击任意鱼种平滑拉近镜头实时跟踪观赏。

---

## [v0.3.0] - 2026-11-25（扩大地图、岸边小镇与太阳天气基础）
- 新增 `src/terrain.js` 将地图拓展至 `164×164`，构建北部弯月形海湾、沙滩浅滩、梯田草坡与外围小岛。
- 新增 `src/town.js`：搭建**玩家自家临水红顶小屋**（老虎窗、前廊、院台、栅栏、飘散炊烟、伸入湖面的木质栈桥码头与暖光灯）、7 座彩绘风小镇木屋、红白条纹渔获摊位、石板滨水小路、东侧海角红白灯塔与圆冠树林。
- 新增 `src/atmosphere.js`：构建程序化天空穹顶、可见太阳光球与柔云、动态太阳方向光影与水面阳光波光反射带，预置 **晴朗午后 / 清晨微光 / 黄金日落 / 薄雾微阴** 四套天气时段，并联动日落自动点亮小屋窗灯与码头灯。

---

## [v0.2.0] - 2026-11-25（水体色彩空间修复与初版画风精修）
- 修复 `ShaderMaterial` 水面缺少 `#include <tonemapping_fragment>` / `#include <colorspace_fragment>` 导致的线性空间水下偏暗问题，还原通透明亮的青绿—深孔雀蓝彩绘泻湖质感。
- 修复 `PlaneGeometry` 顶点负零导致的 `Math.pow` `NaN` 边界球报错；优化镜头微缩俯视构图、手绘碎波光、水底有机焦散与睡莲密度。

---

## [v0.1.0] - 2026-11-25（彩绘泻湖场景初版立项）
- 搭建 Vite + Three.js 工程，完成双通道真实水深折射水面（`WebGLRenderTarget` + `DepthTexture`）、程序化手绘笔触贴图、水底焦散、青苔礁石、珊瑚水草、红边木船、草帽垂钓者、双桨动画与伴游小狗原型。

---

## 后续版本记录模板（复制追加到顶部）
```markdown
## [v0.x.x] - YYYY-MM-DD（简短标题）
- **Git 记号**：`v0.x.x-...`
- **新增 / 优化**：
- **美术资产接入**：
- **修复问题**：
```
