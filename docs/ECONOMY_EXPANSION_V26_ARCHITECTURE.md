# 《钓鱼大冒险 · 静水群岛》v2.6 终极经济与海运渔业架构蓝图

> **状态**：已定版归档（2026-12-02），自 `v2.5.0`（commit `835d9ed`）起按 `Phase 1 → Phase 4` 分批落地。
>
> ### 与 `v2.5.0` 现有代码的 4 项对齐注记（执行规范）
> 1. **存档版本号**：因 `v2.5.0` 已启用顶层 `CURRENT_SAVE_VERSION = 8`（二阶阳光房 + 外海三礁），本蓝图落盘时统一升级为 **`Schema v8 → v9`**（顶层 `version = 9`、`economy.schemaVersion = 9`），保证 `v1–v8` 全量老存档无损深层合并迁移。
> 2. **既有 ID 100% 冻结保留**：严格沿用既有 4 港与 18 商品 ID（`stillwater`、`coral_port`、`whitecliff`、`royal_port`、`ship_rigging`、`cliff_ore` 等），零修改保障 `verify-economy-v2.mjs` Test 1–8 基线。
> 3. **手钓定标直连现有外海三礁**：近海 4 处渔场直接映射现有浅水内湾与外海三礁（`near_shallows`、`reef_driftwood`、`reef_quartz`、`reef_pearl`），与 35 鱼生态图鉴双向联动。
> 4. **PC 旗舰性能与懒加载**：`src/economy/ui/` 全部按需动态加载（纯原生 SVG 走势图零第三方库依赖），严守 PC 主入口 `< 250 kB gzip` 预算。

---

## 一、存档数据结构定版（`Schema v8 → v9`）

坚持“静态配置不入存档，存档只存动态状态”原则，新增字段总序列化体积控制在 `8–12 KB` 以内。以下为挂载在 `gameState.data.economy` 下的完整扩展结构（与顶层 `coins`、`echoPoints`、`economy.decorationBadges` 严格隔离）：

- `schemaVersion: 9`
- `settlementMarks: { lastMorningDay, lastEveningDay }`（双拍幂等锁）
- `priceHistory`: `portId -> goodId -> 最近 14 天倍率环形数组`
- `merchantFleetExt`: `1..4` 号商船往返托管 `autoRoute`（`warehouse_first | arbitrage | restock`、`minNetProfit`、`cashReserve`、`pauseReason`）+ 三槽轻改装 `mods`（`sailModId / holdModId / crestId`）
- `unlockedMods[]` / `unlockedCrests[]`
- `fishery`: 东港干船坞 `drydockBuilt` + 渔场手钓定标 `stakedZones` + 2 艘独立作业渔船（`f1_trawler` 浅湾拖网艇、`f2_coldchain` 远洋冷链船，支持 `ecoMode` 护渔产回响与 `autoDispatch`）
- `portsExt`: 5 座外港商馆（近海 `coral_port / whitecliff / royal_port` + 远洋 `jade_glaze / frost_fjord`），`guildLevel 0..5` 只升不降（Lv.3 解锁 24 格海外中转仓）
- `chartExpeditions`: 远洋 2 港确定性四源拼图（零随机卡关）
- `tavern`: 请茶计数、传闻碎片、海风晨报 `herald`（强制 `nextRollDay >= 6` 保 D1–D5 静默）、洄游鱼讯 `migratoryFish`、每周长期契约 `contracts`（无违约罚款）
- `stewards`: 两位总管（`farmCraft` 田园工坊总管日薪 30、`maritime` 海务大副日薪 35）与「预存工钱罐」机制（余额不足自动停工，绝不扣 `state.coins`）
- `longTermProgression`: 放生回响珊瑚礁培育、海域祝福、8 基座四季皮肤、累计荣誉装饰章 `totalBadgesEarned`

---

## 二、静态配置注册表（只读常量层）

| 配置表名 | 核心条目与关键字段 | 数值红线约束 |
| :--- | :--- | :--- |
| `PORTS_EXT_CONFIG` | 6 港（`stillwater` + 3 近海 + 2 远洋）：`tier`、`routes`、`guildCosts[1..5]`、`lv4ExclusiveGoods`、`lv5Reward` | 近海 3 港航程/运费与既有完全一致；远洋 2 港航程 `2–3` 晨、运费 `28–36` |
| `GOODS_EXT_CONFIG` | 在原 18 种基础商品外，扩展 **PM3 精工品（4 种）** 与 **远洋特产（4 种）** | 全部受 `[0.70, 1.45]` 倍率与 `±0.12` 日阻尼管控 |
| `SHIP_SPECS_MODS` | 1–4 号船天生特性（1 号船为空基准）+ 6 件可打造改装件（`sail` 3 / `hold` 3）+ 船帆纹章 | 运费叠加折扣硬下限 `ceil(0.55 × baseFreight)`；鲜度津贴上限 `+7%`；减震架单船限 2 件大件 |
| `FISHING_ZONES_CONFIG` | 近海 4 处 + 远洋 4 处渔场 | 仅手钓可定标与钓鱼王；渔船产出走总仓不占鱼护 8 份分装日限 |
| `SINK_BUDGET_CONFIG` | `~75,000` 贝币总消耗池（L1–L4） | 均为一次性买断或自愿预存，无强制持续扣费项 |

---

## 三、分阶段落地计划与回归矩阵（Test 1–14）

- **Phase 1（当前阶段）**：`Schema v8 → v9` 无损迁移 + `expansionConfig` / `heraldEventsConfig` + 14 日行情快照 + 4 商船往返托管与三槽改装 + `voyageEstimator` / `autoDispatchPlanner` / `settlementPipeline` + **Test 9 & Test 10** 回归全绿。
- **Phase 2**：按需懒加载商贸 UI 重构（`TradeMapPanel` 羊皮纸五外港海图、`PriceSparklineSvg` 14 日迷你走势图、`FleetShipyardModal` 商船托管与改装预览）+ 3D 主帆水彩纹章 `CanvasTexture`。
- **Phase 3**：海风酒馆情报中枢（晨报正向事件、长期海运契约、近海三港商馆 Lv.1–5 与海外中转仓）+ **Test 11 & Test 12**。
- **Phase 4**：东港干船坞 + 2 艘作业渔船（手钓定标 + 生态护渔回响）+ 两位总管工钱罐 + 远洋 2 港四源海图拼图解锁 + 3D 干船坞泊位与信封气泡 + **Test 13 & Test 14** + `1440×900` 实机 QA。
