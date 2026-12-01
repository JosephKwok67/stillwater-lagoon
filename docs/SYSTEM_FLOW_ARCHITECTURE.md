# 《静水群岛》30 天四季因果闭环 · 完整系统可视化流程图与规则一致性审计书

> [!IMPORTANT]
> **先画图、先定契约、先查现存暗坑，再写一行功能代码**
> 本文档确立了《静水群岛》从 `v2.4.0` 到 `v3.0.0` 的**唯一系统真相（Single Source of Truth）**：以 **30 天/季（120 天/年）** 的星露谷式四季节律为总引擎，串联 **季节天气矩阵 → 农耕与渔业 → 委托任务与料理 → 工坊加工 → 四港跨海海运贸易**，并逐行对照当前游戏源码核查规则一致性，确保全链路零死锁、零穿模、零经济崩盘、零事件串台。

---

## 一、全局「一环扣一环」系统总因果流程图

整套系统被严格设计为**单向无环数据流（DAG）**：上游只向下游下发冻结后的当日快照 `CalendarDayContext`，下游禁止反向篡改上游时间或天气，彻底消灭循环依赖与状态打架。

```mermaid
flowchart TD
  Clock["1. 日历总时钟: 30天/季, 120天/年 (clock.js + seasonSystem.js)"] --> Truth["2. 当日冻结气象真相: worldSeed + day 确定性推算 (worldRng.js)"]

  Truth --> WeatherMat["3. 四季差异化天气矩阵: 晴朗 / 顺风 / 太阳雨 / 海雾 / 微阴 / 冬雪"]

  WeatherMat --> Farm["4A. 农业系统 (farmSystem.js): 当季旺季丰产 / 太阳雨晨结自动浇水 / 霜雪润土 / 零枯死保护"]
  WeatherMat --> Fish["4B. 渔业生态 (fishRun.js + wildlife.js): 季节与天气鱼群活跃度 / 水深分区 / 每日渔汛光环"]
  WeatherMat --> SeaCond["4C. 航运海况增益: 顺风运费-25% / 太阳雨生鲜免出口税 / 冬雪热食暖舱补贴"]

  Farm --> Quests["5A. 合法任务与料理池 (dailyRequests.js + cookingSystem.js): 严格过滤当季可得作物与鱼种, 零死锁委托"]
  Fish --> Quests
  Farm --> Stock["5B. 静水港仓与随身原料: 鲜蔬入仓 / 活鱼分装 / 放生鱼肥"]
  Fish --> Stock

  Stock --> Workshops["6. 六大工坊 + 四空地扩建坊 (economyEngine.js): 夏晴增产海盐 / 顺风磨坊减费 / 亏本自动暂停保护"]
  Workshops --> Trade["7. 四港跨海贸易与自治宪章: 四季港口需求脉动 + 天气运费折扣 + 价格阻尼 ±0.12 与 [0.70, 1.45] 硬围栏"]
  SeaCond --> Trade

  Quests --> Progress["8. 玩家正向成长闭环: 贝币 / 好感羁绊 / 街区装饰章 / 船队与阳光房扩建"]
  Trade --> Progress
  Progress -->|"次日 07:00 进入新循环"| Clock
```

---

## 二、单日严格有序结算时序图（杜绝错序、漏算、重复触发）

```mermaid
sequenceDiagram
  participant P as 玩家操作 / 时钟
  participant C as 时钟与季节引擎 (clock + seasonSystem)
  participant W as 气象真相生成器 (worldRng)
  participant E as 经济总引擎 (economyEngine)
  participant F as 农田系统 (farmSystem)
  participant Q as 渔汛/委托/料理 (fishRun + dailyRequests)
  participant V as 3D视听渲染层 (atmosphere + water + audio)

  Note over P,V: 【阶段 A】 07:00 晨间幂等结算 (锁键: D{day}_morning)
  P->>C: 睡醒至次日 07:00 或 自然时钟跨过 07:00
  C->>W: 计算冻结快照 getCalendarDayContext(worldSeed, day)
  W-->>C: 返回 { year, season, dayOfSeason, calendarWeather, isFestival }
  C->>E: runMorningSettlement(day, calendarContext)
  E->>E: 1. 到港商船卸货入仓 & 过夜工坊批次完工入仓
  E->>F: 2. 结算昨夜已浇水作物成长 (单日唯一入口)
  F->>F: 3. 若今日 calendarWeather 为太阳雨/冬雪: 自动幂等润土浇水
  E->>E: 4. 生效预约的宪章与 PM 产线, 刷新建筑/船只解锁
  E->>E: 5. 结合【静态港偏 + 季节需求脉动】冻结今日四港报价 (锁死 ±0.12 与 [0.70, 1.45])
  E->>E: 6. 执行到港保税防亏自动卖出校验, 写入 processedPhases[D_morning]=true
  C->>Q: 刷新今日渔汛点、过滤合法公告板委托、更新 NPC 季节料理单
  C->>V: 平滑同步四季草树色板、环绕落英/雪粒子、水滴涟漪与分区音景

  Note over P,V: 【阶段 B】 07:00 - 17:59 白昼自由探索、种田、钓鱼、下单、排产、派船
  P->>V: 若玩家在画风面板手动点【夕阳/太阳雨预览】
  V-->>V: 仅修改 visualOverride 滤镜, 绝不改动 calendarWeather 与任何数值!

  Note over P,V: 【阶段 C】 18:00 昏市幂等结算 (锁键: D{day}_evening)
  P->>C: 点击 18:00 昏市结算 / 睡前兜底 / 自然时钟跨过 18:00
  C->>E: runEveningSettlement(day, calendarContext)
  E->>E: 1. 优先清算 4 组静水居民必需篮 E 与改善篮 U, 更新加权 SoL 与装饰章
  E->>E: 2. 原子清算玩家买卖预留单 (含公共储备回补)
  E->>E: 3. 扣除工坊原料排入过夜队列 (叠加季节/天气工坊增益)
  E->>E: 4. 扣除税费与【天气折扣运费】正式启航商船, 写入 processedPhases[D_evening]=true

  Note over P,V: 【阶段 D】 午夜 24:00 跨日安全兜底 (修复现存 Bug #4)
  C->>E: 若玩家熬夜跨过 24:00 且 D{day}_evening 尚未结算 -> 先补跑昨日昏结再推进 Day+1
```

---

## 三、双轨隔离架构：视觉预览绝不污染模拟真相

```mermaid
flowchart LR
  Seed["存档 worldSeed + 当前 day"] --> Truth["系统真相层 CalendarContext (只读不可篡改)"]
  Truth -->|"驱动数值规则"| Logic["农田自动浇水 / 渔群权重 / 委托过滤 / 四港报价 / 顺风运费"]
  Truth -->|"默认跟随"| Visual["视觉表现层 ActiveVisualState"]
  Drawer["画风与天气面板 / 拍照模式手动预览"] -.->|"仅覆盖 visualOverride"| Visual
  Visual --> Render["天空盒 / 草地色板 / 落叶雨雪 / 水面涟漪 / 环境音"]
```

---

## 四、30 天星露谷式四季 × 天气 × 农业 × 任务 × 贸易完整规则表

### 4.1 30 天季节日历与里程碑节律（120 天 = 1 完整学年）

| 季节 ID | 名称 | 全年天数区间 | 季内天数 | 季初 (D1) | 季中市集 (D14) | 盛大庆典 (D28) | 跨季提醒 (D29–30) |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| `spring` | **春 · 海樱季** | `Day 1 – 30` | `1..30` | 开港春耕特刊 | 春汛鲜鱼市集 | **海樱开港祭** | 预告入夏强日照与番茄丰产 |
| `summer` | **夏 · 碧海季** | `Day 31 – 60` | `1..30` | 碧海远航特刊 | 海盐晒场热潮 | **星夜流萤花火会** | 预告入秋金麦与月光莓季 |
| `autumn` | **秋 · 金穗季** | `Day 61 – 90` | `1..30` | 金穗丰收特刊 | 梯田烘焙商机 | **金麦丰收烘焙节** | 预告入冬柔雪与热食高景气 |
| `winter` | **冬 · 暖灯季** | `Day 91 – 120` | `1..30` | 暖灯冬航特刊 | 暖炉补给市集 | **暖灯归航夜** | 预告来年春归万物复苏 |

- **数学映射**：`year = Math.floor((day - 1) / 120) + 1`，`seasonIndex = Math.floor(((day - 1) % 120) / 30)`，`dayOfSeason = ((day - 1) % 30) + 1`。
- **防腻保护**：连续 3 天雨/雾/雪后第 4 天强制晴朗/顺风；春 1 日与 4 大庆典日（各季第 28 天）强制保证晴朗好天气。

### 4.2 四季差异化天气概率矩阵与全系统联动效果

| 季节 | `sunny` 晴朗微风 | `breezy_clear` 顺风朗晴 | `sunshower` 太阳雨 | `sea_mist` 晨海柔雾 | `overcast` 薄云舒阴 | `snowfall` 海滨柔雪 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **春 · 海樱季** | 38% | 14% | **26%** | 12% | 10% | 0% |
| **夏 · 碧海季** | **46%** | **22%** | 14% | 6% | 12% | 0% |
| **秋 · 金穗季** | 34% | **24%** | 10% | **20%** | 12% | 0% |
| **冬 · 暖灯季** | 26% | 12% | 0% | 16% | 18% | **28%** |

| 天气键 | 农业田间效应 | 渔业生态效应 | 委托任务倾向 | 工坊与海上贸易效应 |
| :--- | :--- | :--- | :--- | :--- |
| **`sunny`** 晴朗微风 | 向阳番茄收获 `+1` | 浅湾与外海标准活跃 | 阿莲/海伯常规鲜鱼与农作单 | 夏季晴日：林盐资源站额外 `+1 海盐` |
| **`breezy_clear`** 顺风朗晴 | 黄金麦 `+15%` 双穗惊喜 | 远洋大鱼活跃 `+12%` | 老周顺风远抛/外海大物手记 | **当日启航商船固定运费 `-25%`**；风车磨坊加工费 `-15%` |
| **`sunshower`** 太阳雨 | **07:00 晨结自动浇透未熟菜地** | 浅湾与淡水鱼咬钩 `+15%` | 海伯雨润寻鱼单 / 小满热汤送餐 | **当日生鲜类（F）静水出口税 0%** |
| **`sea_mist`** 晨海柔雾 | 甜萝卜与月光莓收获 `+1` | 礁石鱼与头足类活跃 `+15%` | 礁石特征寻鱼 / 萝卜浓汤委托 | 精品类（L）远港需求微升 |
| **`overcast`** 薄云舒阴 | 常规稳态生长 | 全水深中大鱼平稳游弋 | 均衡日常委托 | 标准稳态基准报价 |
| **`snowfall`** 海滨柔雪 | 甜萝卜与月光莓清晨**自动融雪微润** | 深海与夜光鱼全天活跃 | 小满暖冬浓汤/熏鱼委托（好感 `+20%`） | **发往白崖/王都的食品类（K）暖舱运费 `-20%`** |

### 4.3 农业季节差异 → 工坊产线 → 四港跨海贸易黄金闭环

| 季节 | 农业旺季主打作物（永不枯死铁律） | 静水工坊黄金产线 | 跨海高景气出口路线 | 黄金回程进货路线 |
| :--- | :--- | :--- | :--- | :--- |
| **春 · 海樱季** | **黄金麦**（收获 `+1`）+ **海盐甜萝卜**（`1天速熟`） | 磨坊麦面包 + 帆索扩建船队 | 静水 → **王都港 / 珊瑚港**（鲜鱼、萝卜、麦面包） | **珊瑚港**低价进 `hemp_fiber` 造帆索 |
| **夏 · 碧海季** | **向阳樱桃番茄**（收获 `+1`，晴天再 `+1`） | 林盐站（晴日 `+1 海盐`）+ 烟熏罐头坊 | 静水 → **白崖岛 / 珊瑚港**（番茄、海鲜罐头、帆索） | **白崖岛**进 `cliff_ore` + **珊瑚港**进 `coral_spice` |
| **秋 · 金穗季** | **黄金麦**（收获 `+1`）+ **星露月光莓**（`2天速熟`） | 烘焙麦面包 + 料理屋**星露果酱** | 静水 → **王都学士港**（星露果酱、麦面包、杉木） | **王都港**低价进 `glass_tools` 升 PM2 |
| **冬 · 暖灯季** | **海盐甜萝卜**（霜甜 `+1` + 融雪润土）+ **星露月光莓**（`2天速熟`）；麦全年稳产保底 | 烟熏罐头坊（烟熏鱼）+ 料理屋（海鲜浓汤/果酱） | 静水 → **白崖岛 / 王都港**（热汤、熏鱼、果酱）；→ **珊瑚港**卖霜萝卜 | **珊瑚暖海港**进香料与麻丝蓄力春播 |

> [!WARNING]
> **保护既有 8/8 经济基准回归的精确数学红线**：春季不对 `ship_rigging` 与 `coral_port.crop_wheat` 施加脉动偏置，`Day 1` 锚定标准初价，所有季节脉冲经由 `effD/effS` 并严格接受原有 `±0.12/日` 阻尼与 `[0.70, 1.45]` 围栏夹断。

---

## 五、全链防错与零死锁熔断机制（F1–F10）

1. **F1 永不枯死铁律**：换季第 1 天绝不清空或枯死玩家地里任何作物，仅切换丰产/速熟增益。
2. **F2 幂等雨雪润土**：仅在 `D{day}_morning` 内读不可变 `calendarWeather` 自动浇水，手动预览绝不刷水。
3. **F3 合法任务白名单**：所有公告板与 NPC 委托经 `filterLegalCandidates(season, weather, gameState)` 过滤，绝不刷出不可完成任务。
4. **F4 午夜补结兜底**：`clock.js` 跨 24:00 前先发 `day:ended` 补跑 `D{day}_evening`，杜绝熬夜丢单。
5. **F5 双轨预览隔离**：`visualOverride` 与 `clock.autoAdvance` 彻底解耦，拍照切天绝不冻结 18:00 昏结。
6. **F6 事件总线净化**：分离 `sfx:coin` / `sfx:sunriseChord` / `crop:sold` / `fish:sold`，严禁借业务事件播音效。
7. **F7 冬日零破产兜底**：救济育苗盆与黄金麦 1 日熟全年免疫冬季减速，0 贝币玩家 1 晨 1 昏必得 40 贝币。
8. **F8 物价硬围栏**：所有季节需求脉动受 `[0.70, 1.45]` 与 `±0.12/日` 硬约束，永不崩盘。
9. **F9 庆典零穿模**：庆典 NPC 驻点距全部 8 处美化基座净距 `≥ 2.4m`。
10. **F10 跨代存档无损**：季节纯函数推导自 `day`，旧 `v1–v6` 存档升级 `v7` 零报错、零 `NaN`。

---

## 六、精确到当前游戏源码的规则一致性审计表

### 6.1 提前揪出的 5 处现存系统暗坑（`v2.4.0` 第一刀清零）

| 审计项 | 精确源码位置 | 当前不合规行为 | 修复方案与测试断言 |
| :---: | :--- | :--- | :--- |
| **暗坑 1** | [`src/systems/lagoonRestoration.js`](../src/systems/lagoonRestoration.js) L48 | 伪造发射 `day:started { fromSleep: true }` 仅用于播竖琴音效 | 改为 `sfx:sunriseChord`；单测断言升级泻湖零触发晨结 |
| **暗坑 2** | [`src/systems/farmSystem.js`](../src/systems/farmSystem.js) L180–L214 vs [`src/systems/economyEngine.js`](../src/systems/economyEngine.js) L1685 | 单格发 `yieldCount` 经济读 `qty=1`；一键收获 `harvestAllRipe()` 漏发 `farm:harvested` | 统一 `{ cropId, qty, yieldCount }` 并在一键收获汇总发射 |
| **暗坑 3** | [`src/systems/farmSystem.js`](../src/systems/farmSystem.js) L239/L257、[`src/systems/dailyRequests.js`](../src/systems/dailyRequests.js) L176、[`src/systems/dexRewards.js`](../src/systems/dexRewards.js) L45 vs [`src/systems/economyEngine.js`](../src/systems/economyEngine.js) L1678 | 卖菜/领奖借发 `fish:sold` 误增 `soldOldMarketFish`；且 `gameState` 发 `totalEarned` 经济读 `price` 致旧渔市账本恒为 0 | 拆分 `sfx:coin` 与 `crop:sold`，经济引擎准确累加 `soldCrops` 与 `oldFishMarketRevenue` |
| **暗坑 4** | [`src/core/clock.js`](../src/core/clock.js) L147–L160 | 熬夜跨 24:00 跳日未补发 `day:ended` | 跨午夜前先补发 `day:ended` 确保昨日昏结幂等闭合 |
| **暗坑 5** | [`src/core/clock.js`](../src/core/clock.js) L97–L107 + [`src/systems/fishRun.js`](../src/systems/fishRun.js) L55 | 手动点天气预览改写 `gameState.data.weather` 并锁死自动结算 | 彻底隔离 `calendarContext` 与 `visualOverride` |

### 6.2 `v2.4.0` 新增系统规则对接清单

1. **四季与气象真相**：新建 `src/systems/seasonSystem.js` + 升级 [`src/core/worldRng.js`](../src/core/worldRng.js)（30 天/季、6 天气概率矩阵、连续防腻与庆典日晴朗锁）。
2. **农业四季联动**：升级 [`src/data/farmCatalog.js`](../src/data/farmCatalog.js) + [`src/systems/farmSystem.js`](../src/systems/farmSystem.js)（旺季丰产/速熟 + 太阳雨/冬雪自动润土 + 永不枯死）。
3. **渔业与合法任务池**：升级 [`src/systems/fishRun.js`](../src/systems/fishRun.js) + [`src/systems/dailyRequests.js`](../src/systems/dailyRequests.js) + [`src/systems/cookingSystem.js`](../src/systems/cookingSystem.js)（120 天合法率 `100%`）。
4. **工坊与跨海贸易联动**：升级 [`src/systems/economyEngine.js`](../src/systems/economyEngine.js) + [`src/ui/economyModal.js`](../src/ui/economyModal.js)（四季四港脉动 + 天气运费/出口税优惠，保原 8/8 经济回归全绿）。
5. **吉卜力四季视听同步**：升级 [`src/atmosphere.js`](../src/atmosphere.js) + [`src/grass.js`](../src/grass.js) + [`src/water.js`](../src/water.js) + 新建 `src/world/seasonalParticles.js` + [`src/audio/ambientBed.js`](../src/audio/ambientBed.js)。
