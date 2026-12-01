import './economyModal.css';
import { getCalendarDayContext } from '../systems/seasonSystem.js';
import {
  WAREHOUSE_CAPACITY_PER_PORT,
  FRESH_FISH_PACK_DAILY_LIMIT,
  SHIP_CARGO_SLOTS,
  CATEGORY_LABELS,
  GOODS_CATALOG,
  GOODS_BY_ID,
  PORTS_CATALOG,
  PORTS_BY_ID,
  ROUTES_CATALOG,
  BUILDINGS_CATALOG,
  POP_GROUPS_CATALOG,
  CHARTERS_CATALOG,
  CHARTERS_BY_ID,
  SHIP_UNLOCK_SPECS,
  ECONOMY_ADVISORS,
  VACANT_WORKSHOPS_CATALOG,
  getRouteSpec,
  getGoodIconMarkup,
} from '../data/economyCatalog.js';
import { PORTRAITS } from '../core/assetRegistry.js';
import { FARM_CROPS } from '../data/farmCatalog.js';
import { renderPriceSparklineSvg, renderCrossPortSpreadChip } from '../economy/ui/PriceSparklineSvg.js';
import { renderTradeMapPanel } from '../economy/ui/TradeMapPanel.js';
import { renderAutoRoutePanel, renderShipyardModsPanel } from '../economy/ui/FleetShipyardModal.js';
import { renderMarketHeraldBanner, renderTavernHeraldPanel } from '../economy/ui/TavernHeraldPanel.js';
import { renderPortGuildPanel } from '../economy/ui/PortGuildPanel.js';
import {
  renderDrydockFisheryPanel,
  renderStewardsPanel,
  renderFarSeaChartsPanel,
} from '../economy/ui/FisheryStewardsPanel.js';
import {
  getAnyPortSpec,
  getAnyGoodSpec,
  getAnyRouteSpec,
  getActivePortsCatalog,
  getActiveGoodsCatalog,
} from '../economy/core/farSeaVoyageEngine.js';
import { PORTS_EXT_CONFIG } from '../economy/config/expansionConfig.js';

/**
 * Cozy Storybook Economic & Archipelago Maritime Trade Hub (`src/ui/economyModal.js`)
 * 5 Tabs:
 *   1. `market`   — 4-Port 18-Goods Exchange, Crop Deposit, Basket Fish Packing & Pending Orders
 *   2. `industry` — 6 Buildings PM1/PM2 Production, Auto-Loss Guard & Farm Coop Batch Helper
 *   3. `trade`    — Parchment Archipelago Trade Map, 1-4 Merchant Schooners & 8-Slot Manifest Builder
 *   4. `civic`    — 4 Resident Groups SoL 1..10, 4 Autonomous Charters & Zero-Bankruptcy Relief
 *   5. `ledger`   — Daily P&L Statement & Morning/Evening Economic Gazette
 */
export function createEconomyModal({
  gameState,
  gameClock,
  economyEngine,
  eventBus,
  showToast,
}) {
  const modalEl = document.getElementById('economy-modal');
  const btnClose = document.getElementById('btn-close-economy');
  const bodyEl = document.getElementById('economy-modal-body');
  const summaryBarEl = document.getElementById('economy-summary-bar');
  const tabBtns = document.querySelectorAll('.eco-tab-btn[data-eco-tab]');
  const badgeDotEl = document.getElementById('economy-badge-dot');

  let isOpen = false;
  let activeTab = 'market';
  let selectedPortId = 'stillwater';
  let selectedCategory = 'ALL';
  let selectedFishUids = new Set();
  let selectedCoopCrop = 'wheat';
  let allowLossByBuilding = {};
  let focusedBuildingId = null;
  let focusedVacantLotId = null;

  // Trade manifest builder state
  let tradeSubView = 'dispatch'; // 'dispatch' | 'autoroute' | 'shipyard'
  let tavernSubView = 'herald'; // 'herald' | 'guilds'
  let fisherySubView = 'drydock'; // 'drydock' | 'stewards' | 'charts'
  let selectedGuildPortId = 'whitecliff';
  let selectedShipSlot = 1;
  let selectedDestPort = 'whitecliff';
  let tradeGoodId = 'ship_rigging';
  let tradeSource = 'buy'; // 'buy' | 'warehouse'
  let tradeQty = 2;
  let tradeManifest = []; // [{ goodId, qty, source }]
  let tradeAutoSell = true;

  function toast(text, portrait = 'npc_exchange', mood = 'happy') {
    if (showToast) showToast({ text, portrait, mood });
  }

  function renderAdvisorBanner(tabKey, mood = 'happy') {
    const adv = ECONOMY_ADVISORS[tabKey] || ECONOMY_ADVISORS.market;
    const pSet = PORTRAITS[adv.portraitKey] || PORTRAITS.npc_exchange;
    const src = pSet[mood] || pSet.happy || pSet.neutral;
    return `
      <div class="eco-advisor-banner">
        <img class="eco-advisor-avatar" src="${src}" alt="${adv.nameZh}" />
        <div class="eco-advisor-text">
          <div class="eco-advisor-head">
            <b>${adv.nameZh}</b>
            <span>${adv.titleZh}</span>
          </div>
          <div class="eco-advisor-line">「${adv.lineZh}」</div>
        </div>
      </div>
    `;
  }

  function syncBadgeDot() {
    if (!badgeDotEl) return;
    const e = economyEngine.getEcon();
    const day = gameState.data.day || 1;
    const hasArrived = (e.fleet?.ships || []).some((s) => s.lastArrivedVoyage && !s.lastArrivedVoyage.settled);
    const hasRipeRelief = (e.relief?.pots || []).some((p) => p.active && p.ripe);
    const canRelief = economyEngine.canClaimEmergencyRelief().ok;
    const activeHer = economyEngine.getActiveHeraldEvent?.(day);
    const hasUnreadHerald = Boolean(activeHer && (e.tavern?.herald?.lastReadDay || 0) < activeHer.startDay);
    badgeDotEl.classList.toggle('hidden', !(hasArrived || hasRipeRelief || canRelief || hasUnreadHerald));
  }

  function renderSummaryBar() {
    if (!summaryBarEl) return;
    const e = economyEngine.getEcon();
    const avail = economyEngine.getAvailableCash();
    const reserved = economyEngine.getReservedCash();
    const avgSol = economyEngine.getWeightedIslandSoL();
    const ch = CHARTERS_BY_ID[e.charter.activeId] || CHARTERS_BY_ID.neutral;
    const pendingCh = e.charter.pendingId ? CHARTERS_BY_ID[e.charter.pendingId] : null;
    const statusText = e.marketOpen ? '☀️ 晨市收单中（18:00 结算）' : '🌙 今日已关盘（次晨 07:00 开盘）';

    const day = gameState.data.day || 1;
    const calCtx = getCalendarDayContext(gameState.data.worldSeed, day);
    const morningDoneToday = Boolean(e.processedPhases?.[`D${day}_morning`]);
    const phaseActionBtn = e.marketOpen
      ? `<button class="eco-phase-btn" data-phase-act="settle-evening" type="button" title="立刻打烊至 18:00，结算今日所有买卖单、开工工坊并派发商船">🌇 结算今日昏市 (18:00)</button>`
      : `<button class="eco-phase-btn morning" data-phase-act="open-morning" type="button" title="歇息至 07:00 晨市开盘，接收完工产品与到港商船">${morningDoneToday ? '🌅 歇息至次晨 07:00 开盘' : '🌅 歇息至今晨 07:00 开盘'}</button>`;

    summaryBarEl.innerHTML = `
      <span class="eco-stat-pill" title="${calCtx.season.spec.tradeHeadlineZh}">${calCtx.season.icon} <b>${calCtx.season.dateBadgeZh}</b> · ${calCtx.weatherIcon} ${calCtx.calendarWeatherLabel}</span>
      <span class="eco-stat-pill">💰 可用 <b>${avail}</b> 贝币${reserved > 0 ? ` <em>（预留 ${reserved}）</em>` : ''}</span>
      <span class="eco-stat-pill">🏘️ 全岛 SoL <b>${avgSol.toFixed(1)}</b> / 10</span>
      <span class="eco-stat-pill eco-seal-pill"><img class="eco-mini-seal" src="${ch.seal}" alt="${ch.nameZh}" /> ${ch.nameZh}${pendingCh ? ` → 明日 ${pendingCh.nameZh}` : ''}</span>
      <span class="eco-stat-pill ${e.marketOpen ? 'pill-open' : 'pill-closed'}">${statusText}</span>
      ${phaseActionBtn}
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 1: Market Exchange (18 Goods, 4 Ports, Deposit Crops & Pack Basket Fish)
  // ---------------------------------------------------------------------------
  function renderMarketTab() {
    const e = economyEngine.getEcon();
    const activePorts = getActivePortsCatalog(e);
    const activeGoods = getActiveGoodsCatalog(e);
    const port = getAnyPortSpec(selectedPortId) || activePorts[0];
    if (!e.ports[selectedPortId]) selectedPortId = 'stillwater';
    const usedSlots = economyEngine.getPortUsedUnits(selectedPortId);
    const portCapacity = economyEngine.getPortCapacity
      ? economyEngine.getPortCapacity(selectedPortId)
      : WAREHOUSE_CAPACITY_PER_PORT;
    const freeSlots = economyEngine.getPortFreeSpace(selectedPortId);
    const pendingOrders = (e.orders || []).filter((o) => o.status === 'pending');

    // Backpack crops available to deposit into Stillwater Warehouse
    const backpackCrops = FARM_CROPS.map((c) => ({
      crop: c,
      count: gameState.getStackCount ? gameState.getStackCount(c.cropItemId) : 0,
    })).filter((x) => x.count > 0);

    // Basket fish available to pack into Standard Fresh Fish (Stillwater only)
    const basketFish = (gameState.data.inventory || []).filter((f) => f.kind === 'fish');
    // Prune stale UIDs
    const validUidSet = new Set(basketFish.map((f) => f.uid));
    for (const uid of [...selectedFishUids]) {
      if (!validUidSet.has(uid)) selectedFishUids.delete(uid);
    }
    const fishPreview = economyEngine.previewPackBasketFish([...selectedFishUids]);

    const filteredGoods = activeGoods.filter(
      (g) => selectedCategory === 'ALL' || g.category === selectedCategory
    );

    const day = gameState.data.day || 1;
    const activeHerald = economyEngine.getActiveHeraldEvent?.(day) || null;
    const heraldBannerHtml = renderMarketHeraldBanner(e, day, selectedPortId);

    const rowsHtml = filteredGoods
      .map((g) => {
        const q = economyEngine.getQuote(selectedPortId, g.id);
        if (!q) return '';
        const whQty = economyEngine.getWarehouseQty(selectedPortId, g.id);
        const whAvail = economyEngine.getWarehouseAvailableQty(selectedPortId, g.id);
        const isHeraldHot = Boolean(
          activeHerald && activeHerald.portId === selectedPortId && (activeHerald.goodIds || []).includes(g.id)
        );
        const cat = CATEGORY_LABELS[g.category];
        const askDiff = q.ask - (q.prevAsk ?? q.ask);
        const bidDiff = q.bid - (q.prevBid ?? q.bid);
        const askDeltaHtml =
          askDiff > 0
            ? `<span class="eco-delta-up">▲${askDiff}</span>`
            : askDiff < 0
              ? `<span class="eco-delta-down">▼${Math.abs(askDiff)}</span>`
              : `<span class="eco-delta-flat">—</span>`;
        const bidDeltaHtml =
          bidDiff > 0
            ? `<span class="eco-delta-up">▲${bidDiff}</span>`
            : bidDiff < 0
              ? `<span class="eco-delta-down">▼${Math.abs(bidDiff)}</span>`
              : `<span class="eco-delta-flat">—</span>`;
        const pressureHtml =
          q.nextPressure > 0.03
            ? '<span class="eco-press up">↑涨压</span>'
            : q.nextPressure < -0.03
              ? '<span class="eco-press down">↓跌压</span>'
              : '<span class="eco-press flat">平衡</span>';
        const canBuy = e.marketOpen && q.playerBuyLeft > 0 && q.npcSupplyLeft > 0 && freeSlots > 0;
        const canSell = e.marketOpen && q.playerSellLeft > 0 && whAvail > 0;

        return `
          <tr>
            <td class="eco-good-cell">
              ${getGoodIconMarkup(g.id, 'eco-good-icon', g)}
              <div>
                <div class="eco-good-name">${g.nameZh}${g.tier === 'far' ? ' <span class="eco-perk-pill">远洋特产</span>' : ''}${isHeraldHot ? ' <span class="eco-herald-hot-tag">🔥晨报</span>' : ''}</div>
                <div class="eco-good-meta">
                  <span class="eco-cat-dot" style="background:${cat.color}"></span>${cat.nameZh} · 基价 ${g.basePrice} · ${g.cargoSlots}舱
                </div>
              </div>
            </td>
            <td class="eco-num-cell">
              <div class="eco-price-main">${q.ask} ${askDeltaHtml}</div>
              <div class="eco-price-sub">昨 ${q.prevAsk} · 供 ${q.npcSupplyLeft}</div>
            </td>
            <td class="eco-num-cell">
              <div class="eco-price-main">${q.bid} ${bidDeltaHtml}</div>
              <div class="eco-price-sub">昨 ${q.prevBid} · 需 ${q.npcDemandLeft}</div>
            </td>
            <td class="eco-center-cell eco-trend-cell">
              ${renderPriceSparklineSvg(economyEngine.getPriceHistory?.(selectedPortId, g.id) || [q.m])}
              <div class="eco-trend-meta">
                ${pressureHtml}
                <span class="eco-price-sub">${Math.round(q.m * 100)}%</span>
                ${renderCrossPortSpreadChip(e, g.id, selectedPortId)}
              </div>
            </td>
            <td class="eco-center-cell">
              <b>${whQty}</b>${whQty > whAvail ? `<div class="eco-price-sub">预留 ${whQty - whAvail}</div>` : ''}
            </td>
            <td class="eco-act-cell">
              <button class="eco-mini-btn buy" data-act="buy" data-good="${g.id}" data-qty="1" ${canBuy ? '' : 'disabled'}>买1</button>
              <button class="eco-mini-btn buy" data-act="buy" data-good="${g.id}" data-qty="4" ${canBuy && q.playerBuyLeft >= 4 && q.npcSupplyLeft >= 4 && freeSlots >= 4 ? '' : 'disabled'}>买4</button>
              <button class="eco-mini-btn sell" data-act="sell" data-good="${g.id}" data-qty="1" ${canSell ? '' : 'disabled'}>卖1</button>
              <button class="eco-mini-btn sell" data-act="sell-all" data-good="${g.id}" ${canSell ? '' : 'disabled'}>全卖</button>
            </td>
          </tr>
        `;
      })
      .join('');

    const pendingHtml = pendingOrders.length
      ? `<div class="eco-pending-strip">
          <div class="eco-strip-title">📋 今日已预留委托（18:00 昏市自动清算，关盘前可随时撤单退款）</div>
          <div class="eco-pending-list">
            ${pendingOrders
              .map(
                (o) => `
              <span class="eco-pending-chip ${o.side}">
                ${o.side === 'buy' ? '买' : '卖'} ${PORTS_BY_ID[o.portId]?.shortZh}·${GOODS_BY_ID[o.goodId]?.nameZh} ×${o.qty}（@${o.lockedPrice}）
                ${e.marketOpen ? `<button class="eco-chip-x" data-act="cancel-order" data-order="${o.id}" title="撤单">×</button>` : ''}
              </span>`
              )
              .join('')}
          </div>
        </div>`
      : '';

    const stillwaterToolsHtml =
      selectedPortId === 'stillwater'
        ? `<div class="eco-transfer-grid">
            <div class="eco-box">
              <div class="eco-box-title">🌾 随身菜园作物存入静水港仓</div>
              ${
                backpackCrops.length
                  ? `<div class="eco-crop-chips">
                      ${backpackCrops
                        .map(
                          (x) => `
                        <button class="eco-soft-btn" data-act="deposit-crop" data-crop="${x.crop.id}" data-qty="${x.count}">
                          存入 ${x.crop.nameZh} ×${x.count}
                        </button>`
                        )
                        .join('')}
                    </div>`
                  : '<div class="eco-muted">随身背包暂无待存入的菜地作物（去红顶小屋旁 12 格向阳菜地收获即可存入参与行情交易）。</div>'
              }
            </div>
            <div class="eco-box">
              <div class="eco-box-title">🐟 鱼护活鱼分装为标准鲜鱼（今日已分装 ${e.dailyCounters.freshFishPacked || 0}/${FRESH_FISH_PACK_DAILY_LIMIT} 份）</div>
              ${
                basketFish.length
                  ? `<div class="eco-fish-picker">
                      ${basketFish
                        .slice(0, 10)
                        .map((f) => {
                          const on = selectedFishUids.has(f.uid);
                          return `<button class="eco-fish-chip ${on ? 'active' : ''}" data-act="toggle-fish" data-uid="${f.uid}">${f.speciesName || f.speciesId} · ${f.lengthCm}cm</button>`;
                        })
                        .join('')}
                    </div>
                    <div class="eco-fish-pack-bar">
                      <span>已选 ${fishPreview.fishCount} 尾 · 原渔市估价 <b>${fishPreview.totalRawValue}</b> 贝币 → 可分装 <b>${fishPreview.packedUnits}</b> 份标准鲜鱼（余差 ${fishPreview.remainderValue}）</span>
                      <button class="eco-primary-btn" data-act="confirm-pack-fish" ${fishPreview.canConfirm ? '' : 'disabled'}>确认分装入仓</button>
                    </div>`
                  : '<div class="eco-muted">随身鱼护暂无活鱼（也可直接去南湾阿莲鱼市逐尾出售，或在上方直接买入港口标准鲜鱼）。</div>'
              }
            </div>
          </div>`
        : '';

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('market', e.marketOpen ? 'happy' : 'thinking')}
      <div class="eco-subbar">
        <div class="eco-port-pills">
          ${activePorts.map(
            (p) =>
              `<button class="eco-pill-tab ${p.id === selectedPortId ? 'active' : ''}" data-act="pick-port" data-port="${p.id}">${p.isFarSea ? (p.id === 'jade_glaze' ? '🏺 ' : '🌌 ') : `<img class="eco-port-emblem-sm" src="${p.emblem}" alt="${p.nameZh}" />`}${p.nameZh}</button>`
          ).join('')}
        </div>
        <div class="eco-wh-meter">
          📦 ${port.shortZh}港仓 <b>${usedSlots}/${portCapacity}</b>（余 ${freeSlots}）
        </div>
      </div>
      <div class="eco-port-role">${port.roleZh}</div>
      <div class="eco-cat-row">
        <button class="eco-cat-btn ${selectedCategory === 'ALL' ? 'active' : ''}" data-act="pick-cat" data-cat="ALL">全部 ${activeGoods.length} 品</button>
        ${Object.values(CATEGORY_LABELS)
          .map(
            (c) =>
              `<button class="eco-cat-btn ${selectedCategory === c.id ? 'active' : ''}" data-act="pick-cat" data-cat="${c.id}">${c.badge}</button>`
          )
          .join('')}
      </div>
      ${heraldBannerHtml}
      ${pendingHtml}
      ${stillwaterToolsHtml}
      <div class="eco-table-wrap">
        <table class="eco-table">
          <thead>
            <tr>
              <th>标准商品</th>
              <th>买入价 (Ask)</th>
              <th>卖出价 (Bid)</th>
              <th>14日走势 &amp; 价差</th>
              <th>港仓库存</th>
              <th>日间下单（18:00 结算）</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 2: Industry Buildings & PM1/PM2 Recipes
  // ---------------------------------------------------------------------------
  function renderIndustryTab() {
    const e = economyEngine.getEcon();
    const cardsHtml = BUILDINGS_CATALOG.map((b) => {
      const st = e.buildings[b.id];
      const isFocused = focusedBuildingId === b.id;

      if (b.isFarmCoop) {
        const up = b.pm2Upgrade;
        const canUp =
          st.pmLevel < 2 &&
          economyEngine.getAvailableCash() >= up.coins &&
          (e.milestones.harvestedTotal || 0) >= (up.minHarvestedTotal || 0);
        return `
          <div class="eco-b-card ${isFocused ? 'focused' : ''}">
            <div class="eco-b-head">
              <div>
                <div class="eco-b-title">🌱 ${b.nameZh}</div>
                <div class="eco-b-sub">PM${st.pmLevel} · ${st.pmLevel >= 2 ? b.pm2DescZh : b.pm1DescZh}</div>
              </div>
              <span class="eco-tier-badge pm${st.pmLevel}">PM${st.pmLevel} 已启用</span>
            </div>
            <div class="eco-coop-row">
              <select class="eco-select" id="eco-coop-crop">
                ${FARM_CROPS.map(
                  (c) =>
                    `<option value="${c.id}" ${c.id === selectedCoopCrop ? 'selected' : ''}>${c.nameZh}（余种 ${gameState.getStackCount ? gameState.getStackCount(c.seedId) : 0}）</option>`
                ).join('')}
              </select>
              <button class="eco-primary-btn" data-act="run-farm-coop">一键 4 格集中排种浇水</button>
            </div>
            ${
              st.pmLevel < 2
                ? `<div class="eco-b-upgrade">
                    <span>升级 PM2（自动为 2 格施鱼肥）：${up.descZh}（已收 ${e.milestones.harvestedTotal || 0} 件）</span>
                    <button class="eco-soft-btn" data-act="upgrade-pm2" data-bld="${b.id}" ${canUp ? '' : 'disabled'}>升级 PM2</button>
                  </div>`
                : '<div class="eco-b-done">✨ 已升级至 PM2 鱼肥协作模式</div>'
            }
          </div>
        `;
      }

      const recipesHtml = b.recipes
        .map((r) => {
          const lockedTier = r.tier > st.pmLevel;
          const est = economyEngine.estimateRecipeEconomics(b.id, r.id);
          const eff = est?.recipe || r;
          const inText = Object.entries(eff.inputs || {})
            .map(([gid, q]) => `${GOODS_BY_ID[gid]?.nameZh}×${q}`)
            .join(' + ');
          const outText = Object.entries(eff.outputs || {})
            .map(([gid, q]) => `${GOODS_BY_ID[gid]?.nameZh}×${q}`)
            .join(' + ');
          const allowLoss = Boolean(allowLossByBuilding[b.id]);
          const isScheduled = st.scheduledBatch?.recipeId === r.id;
          const canSched =
            st.unlocked &&
            !lockedTier &&
            e.marketOpen &&
            !st.scheduledBatch &&
            est.missingInputs.length === 0 &&
            economyEngine.getAvailableCash() >= eff.fee &&
            (est.isProfitable || allowLoss);

          return `
            <div class="eco-recipe-row ${lockedTier ? 'locked' : ''} ${isScheduled ? 'scheduled' : ''}">
              <div class="eco-recipe-info">
                <div class="eco-recipe-name">${r.nameZh} ${lockedTier ? '🔒需 PM2' : ''}${est.feeDiscount > 0 ? ` <span class="eco-perk-pill">工坊减费 -${est.feeDiscount}</span>` : ''}</div>
                <div class="eco-recipe-io">${inText ? `${inText} + ` : ''}加工费 ${eff.fee} → <b>${outText}</b></div>
                <div class="eco-recipe-profit ${est.netProfit >= 0 ? 'pos' : 'neg'}">
                  按今晨静水行情预计净利：<b>${est.netProfit >= 0 ? '+' : ''}${est.netProfit}</b> 贝币
                  ${est.missingInputs.length ? ` · 缺 ${est.missingInputs.map((m) => `${GOODS_BY_ID[m.goodId]?.nameZh}×${m.need - m.have}`).join('、')}` : ''}
                </div>
              </div>
              <div class="eco-recipe-act">
                ${
                  isScheduled
                    ? `<button class="eco-warn-btn" data-act="cancel-prod" data-bld="${b.id}" ${e.marketOpen ? '' : 'disabled'}>取消排产</button>`
                    : `<button class="eco-primary-btn" data-act="sched-prod" data-bld="${b.id}" data-recipe="${r.id}" ${canSched ? '' : 'disabled'}>安排今日 1 批</button>`
                }
              </div>
            </div>
          `;
        })
        .join('');

      const up = b.pm2Upgrade;
      const canUp =
        st.unlocked &&
        st.pmLevel < 2 &&
        economyEngine.getAvailableCash() >= up.coins &&
        Object.entries(up.goods || {}).every(
          ([gid, qty]) => economyEngine.getWarehouseAvailableQty('stillwater', gid) >= qty
        );

      return `
        <div class="eco-b-card ${!st.unlocked ? 'is-locked' : ''} ${isFocused ? 'focused' : ''}">
          <div class="eco-b-head">
            <div>
              <div class="eco-b-title">🏭 ${b.nameZh}</div>
              <div class="eco-b-sub">${st.unlocked ? `每日 1 批 · 昏结扣料开工，次晨 07:00 入静水港仓` : `🔒 ${b.unlockHintZh}`}</div>
            </div>
            <span class="eco-tier-badge ${st.unlocked ? `pm${st.pmLevel}` : 'locked'}">
              ${st.unlocked ? `PM${st.pmLevel}` : '待开放'}
            </span>
          </div>
          <div class="eco-recipes-list">${recipesHtml}</div>
          <div class="eco-b-foot">
            <label class="eco-check-inline">
              <input type="checkbox" data-act="toggle-allow-loss" data-bld="${b.id}" ${allowLossByBuilding[b.id] ? 'checked' : ''} />
              允许亏本排产（用于自用/居民保供）
            </label>
            ${
              st.overnightQueue?.length
                ? `<span class="eco-queue-pill">⏳ 夜间加工中 ${st.overnightQueue.length} 批（明晨入仓）</span>`
                : ''
            }
          </div>
          ${
            st.unlocked && st.pmLevel < 2
              ? `<div class="eco-b-upgrade">
                  <span>升级 PM2：${up.descZh}</span>
                  <button class="eco-soft-btn" data-act="upgrade-pm2" data-bld="${b.id}" ${canUp ? '' : 'disabled'}>升级 PM2</button>
                </div>`
              : st.pmLevel >= 2
                ? '<div class="eco-b-done">✨ 已升级至 PM2（PM1 与 PM2 配方可随时切换共用每日 1 批）</div>'
                : ''
          }
        </div>
      `;
    }).join('');

    const builtMap = economyEngine.getBuiltWorkshops ? economyEngine.getBuiltWorkshops() : {};
    const builtCount = Object.keys(builtMap).length;
    const availCash = economyEngine.getAvailableCash();
    const vacantCardsHtml = VACANT_WORKSHOPS_CATALOG.map((w) => {
      const builtRec = builtMap[w.lotId];
      const isBuilt = Boolean(builtRec);
      const isLotFocused = focusedVacantLotId === w.lotId;
      const matEntries = Object.entries(w.goods || {});
      const hasMats = matEntries.every(
        ([gid, qty]) => economyEngine.getWarehouseAvailableQty('stillwater', gid) >= qty
      );
      const canBuild = !isBuilt && availCash >= w.coins && hasMats;
      const costText = [
        `${w.coins} 贝币`,
        ...matEntries.map(([gid, qty]) => {
          const have = economyEngine.getWarehouseAvailableQty('stillwater', gid);
          return `${GOODS_BY_ID[gid]?.nameZh}×${qty}（仓${have}）`;
        }),
      ].join(' + ');

      return `
        <div class="eco-vacant-card ${isBuilt ? 'built' : ''} ${isLotFocused ? 'focused' : ''}">
          <div class="eco-b-head">
            <div>
              <div class="eco-b-title">🏗️ ${w.nameZh}</div>
              <div class="eco-b-sub">选址：${w.lotNameZh}</div>
            </div>
            <span class="eco-tier-badge ${isBuilt ? 'pm2' : ''}">${isBuilt ? `✨ 第 ${builtRec.builtDay} 天落成` : '待建空地'}</span>
          </div>
          <div class="eco-vacant-perk">🎁 永久增益：${w.perkSummaryZh}</div>
          <div class="eco-vacant-foot">
            <span class="eco-muted">${isBuilt ? '已实景替换岛上木围栏空地并点亮窑炉灯火！' : `建造成本：<b>${costText}</b>`}</span>
            ${
              isBuilt
                ? '<span class="eco-b-done">✅ 实景已落成</span>'
                : `<button class="eco-primary-btn" data-act="build-workshop" data-lot="${w.lotId}" ${canBuild ? '' : 'disabled'}>🔨 动工兴建</button>`
            }
          </div>
        </div>
      `;
    }).join('');

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('industry', 'happy')}
      <div class="eco-section-hdr">🏗️ 静水岛四处待建工坊（已落成 ${builtCount}/4 · 兴建后实时替换岛上木围栏空地）</div>
      <div class="eco-vacant-grid">${vacantCardsHtml}</div>
      <div class="eco-section-hdr">🏭 六大生产工坊每日排产与 PM2 产线升级</div>
      <div class="eco-b-grid">${cardsHtml}</div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 3: Archipelago Trade Map & Merchant Schooner Fleet
  // ---------------------------------------------------------------------------
  function renderTradeTab() {
    const e = economyEngine.getEcon();
    const activePorts = getActivePortsCatalog(e);
    const activeGoods = getActiveGoodsCatalog(e);
    const ships = e.fleet.ships || [];
    const activeShip = ships.find((s) => s.slot === selectedShipSlot) || ships[0];
    const fromPortId = activeShip?.portId || 'stillwater';
    if (selectedDestPort === fromPortId || !activePorts.some((p) => p.id === selectedDestPort)) {
      selectedDestPort = activePorts.find((p) => p.id !== fromPortId)?.id || 'whitecliff';
    }

    const autoEnabledCount = ships.filter((s) => s.unlocked && e.merchantFleetExt?.[String(s.slot)]?.autoRoute?.enabled).length;
    const subTabsHtml = `
      <div class="eco-trade-subtabs">
        <button class="eco-subtab-btn ${tradeSubView === 'dispatch' ? 'active' : ''}" data-act="trade-subview" data-sub="dispatch" type="button">⛵ 五外港海图与派船</button>
        <button class="eco-subtab-btn ${tradeSubView === 'autoroute' ? 'active' : ''}" data-act="trade-subview" data-sub="autoroute" type="button">🧭 4船往返托管${autoEnabledCount > 0 ? ` (${autoEnabledCount})` : ''}</button>
        <button class="eco-subtab-btn ${tradeSubView === 'shipyard' ? 'active' : ''}" data-act="trade-subview" data-sub="shipyard" type="button">⚓ 三槽改装与主帆纹章</button>
      </div>
    `;

    if (tradeSubView === 'autoroute') {
      bodyEl.innerHTML = `
        ${renderAdvisorBanner('trade', 'happy')}
        ${subTabsHtml}
        ${renderAutoRoutePanel({ econ: e, economyEngine, selectedShipSlot })}
      `;
      return;
    }

    if (tradeSubView === 'shipyard') {
      bodyEl.innerHTML = `
        ${renderAdvisorBanner('trade', 'happy')}
        ${subTabsHtml}
        ${renderShipyardModsPanel({ econ: e, economyEngine, selectedShipSlot })}
      `;
      return;
    }

    // Fleet list cards
    const fleetCardsHtml = ships
      .map((s, idx) => {
        const spec = SHIP_UNLOCK_SPECS[idx];
        const sExt = e.merchantFleetExt?.[String(s.slot)];
        const autoTag = s.unlocked && sExt?.autoRoute?.enabled ? ' <span class="eco-perk-pill">🧭托管</span>' : '';
        const statusZh = !s.unlocked
          ? `🔒 ${spec.descZh}`
          : s.status === 'sailing'
            ? `🌊 航行中 → ${PORTS_BY_ID[s.voyage.toPort]?.shortZh}（第 ${s.voyage.arrivalDay} 天晨抵）`
            : s.status === 'scheduled'
              ? `📋 今昏启航 → ${PORTS_BY_ID[s.voyage.toPort]?.shortZh}（${s.voyage.isEmptyReposition ? '免费空船调拨' : `预计净利 ${s.voyage.estimatedNetProfit >= 0 ? '+' : ''}${s.voyage.estimatedNetProfit}`}）`
              : `⚓ 停泊于 ${PORTS_BY_ID[s.portId]?.nameZh}`;
        const hasPendingArrived = s.lastArrivedVoyage && !s.lastArrivedVoyage.settled;

        return `
          <div class="eco-ship-card ${s.slot === selectedShipSlot ? 'selected' : ''} ${!s.unlocked ? 'locked' : ''}" data-act="select-ship" data-slot="${s.slot}">
            <div class="eco-ship-top">
              <b>⛵ ${s.nameZh}${autoTag}</b>
              <span class="eco-ship-status">${statusZh}</span>
            </div>
            <div class="eco-ship-actions">
              ${
                !s.unlocked
                  ? `<button class="eco-soft-btn" data-act="unlock-ship" data-slot="${s.slot}">解锁商船</button>`
                  : s.status === 'scheduled'
                    ? `<button class="eco-warn-btn" data-act="cancel-voyage" data-slot="${s.slot}">取消排航</button>`
                    : ''
              }
              ${
                hasPendingArrived
                  ? `<button class="eco-primary-btn" data-act="sell-arrived" data-slot="${s.slot}">结算到港货单（${PORTS_BY_ID[s.lastArrivedVoyage.toPort]?.shortZh}）</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    // Live manifest estimate (includes ship hull traits + equipped mods + hard 0.55 freight floor!)
    const est = economyEngine.estimateVoyage({
      fromPort: fromPortId,
      toPort: selectedDestPort,
      items: tradeManifest,
      shipSlot: selectedShipSlot,
    });
    const route = getAnyRouteSpec(fromPortId, selectedDestPort);
    const slotsUsed = est.ok ? est.totalSlots : 0;

    // Best arbitrage recommendations from current port (including unlocked Far-Sea Ports & Goods!)
    const topTips = [];
    for (const dest of activePorts) {
      if (dest.id === fromPortId) continue;
      for (const g of activeGoods) {
        const maxQty = Math.floor(SHIP_CARGO_SLOTS / g.cargoSlots);
        const test = economyEngine.estimateVoyage({
          fromPort: fromPortId,
          toPort: dest.id,
          items: [{ goodId: g.id, qty: maxQty, source: 'buy' }],
          shipSlot: selectedShipSlot,
        });
        if (test.ok && test.estimatedNetProfit >= 8) {
          topTips.push({ dest, good: g, qty: maxQty, net: test.estimatedNetProfit, days: test.travelDays });
        }
      }
    }
    topTips.sort((a, b) => b.net / b.days - a.net / a.days);

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('trade', 'happy')}
      ${subTabsHtml}
      <div class="eco-trade-layout">
        <div class="eco-trade-left">
          ${renderTradeMapPanel({ econ: e, economyEngine, fromPortId, selectedDestPort })}
          <div class="eco-box">
            <div class="eco-box-title">🧭 今日自「${PORTS_BY_ID[fromPortId]?.shortZh}」出发的优选航线参考（累计盈利航次：<b>${e.fleet.profitableVoyages || 0}</b>）</div>
            <div class="eco-tips-list">
              ${
                topTips.length
                  ? topTips
                      .slice(0, 4)
                      .map(
                        (t) => `
                      <button class="eco-tip-chip" data-act="apply-tip" data-dest="${t.dest.id}" data-good="${t.good.id}" data-qty="${t.qty}">
                        → ${t.dest.shortZh}（${t.days}晨）· ${t.good.nameZh}×${t.qty} · 预计 <b>+${t.net}</b> 贝币
                      </button>`
                      )
                      .join('')
                  : '<span class="eco-muted">当前起港暂无满载净利 ≥ 8 的即购直运航线，可考虑装运港仓自产货或空船调拨。</span>'
              }
            </div>
          </div>
        </div>
        <div class="eco-trade-right">
          <div class="eco-fleet-list">${fleetCardsHtml}</div>
          <div class="eco-box eco-manifest-box">
            <div class="eco-box-title">
              📦 派船装货台 · ${activeShip?.nameZh || ''}（起港：${PORTS_BY_ID[fromPortId]?.shortZh}）
            </div>
            ${
              !activeShip?.unlocked
                ? `<div class="eco-muted">第 5 天自治议事堂将免费交付 1 号商船「海风贸易号」（当前第 ${gameState.data.day} 天）。你可以先在左侧海图浏览各港价差与航线！</div>`
                : activeShip.status !== 'docked'
                  ? `<div class="eco-muted">该船当前处于「${activeShip.status === 'sailing' ? '航行中' : '已排航待发'}」状态，可选择其他停泊商船或取消排航。</div>`
                  : `
                    <div class="eco-form-row">
                      <label>目的港</label>
                      <select class="eco-select" id="eco-dest-port">
                        ${activePorts.filter((p) => p.id !== fromPortId)
                          .map((p) => {
                            const r = getAnyRouteSpec(fromPortId, p.id);
                            return `<option value="${p.id}" ${p.id === selectedDestPort ? 'selected' : ''}>${p.nameZh}（${r?.travelDays}晨 · 运费${r?.fixedFee}）</option>`;
                          })
                          .join('')}
                      </select>
                    </div>
                    <div class="eco-form-row">
                      <select class="eco-select" id="eco-trade-good">
                        ${activeGoods.map(
                          (g) =>
                            `<option value="${g.id}" ${g.id === tradeGoodId ? 'selected' : ''}>${g.nameZh}（${g.cargoSlots}舱 · 仓${economyEngine.getWarehouseAvailableQty(fromPortId, g.id)}）</option>`
                        ).join('')}
                      </select>
                      <select class="eco-select narrow" id="eco-trade-src">
                        <option value="buy" ${tradeSource === 'buy' ? 'selected' : ''}>现购</option>
                        <option value="warehouse" ${tradeSource === 'warehouse' ? 'selected' : ''}>港仓</option>
                      </select>
                      <input class="eco-num-input" id="eco-trade-qty" type="number" min="1" max="8" value="${tradeQty}" />
                      <button class="eco-soft-btn" data-act="add-cargo">装船</button>
                    </div>
                    <div class="eco-slot-bar">
                      <span>货舱占用：<b>${slotsUsed} / ${SHIP_CARGO_SLOTS}</b> 舱位 · 航程 ${route?.travelDays || 1} 晨</span>
                      ${tradeManifest.length ? '<button class="eco-link-btn" data-act="clear-cargo">清空货单</button>' : ''}
                    </div>
                    <div class="eco-manifest-chips">
                      ${
                        tradeManifest.length
                          ? tradeManifest
                              .map(
                                (it, i) =>
                                  `<span class="eco-pending-chip buy">${it.source === 'warehouse' ? '仓' : '购'}·${GOODS_BY_ID[it.goodId]?.nameZh}×${it.qty}<button class="eco-chip-x" data-act="rm-cargo" data-idx="${i}">×</button></span>`
                              )
                              .join('')
                          : '<span class="eco-muted">货舱为空（不装货直接派船将使用每日 1 次免费空船调拨）</span>'
                      }
                    </div>
                    ${
                      est.ok
                        ? `<div class="eco-voyage-preview">
                            <span>预留现金：<b>${est.cashRequired}</b>（含出口税 ${est.exportTaxTotal} + 运费 ${est.fixedFee}${est.baseFixedFee && est.fixedFee < est.baseFixedFee ? ` <em class="pos">原${est.baseFixedFee}</em>` : ''}）</span>
                            <span>目的港税后预估：<b>${est.destNetAfterImport}</b> · 预计净利：<b class="${est.estimatedNetProfit >= 0 ? 'pos' : 'neg'}">${est.estimatedNetProfit >= 0 ? '+' : ''}${est.estimatedNetProfit}</b></span>
                            ${est.weatherMods?.summaryZh ? `<span class="pos">✨ 今日海况增益：${est.weatherMods.summaryZh}</span>` : ''}
                          </div>`
                        : `<div class="eco-voyage-err">⚠️ ${est.reason}</div>`
                    }
                    <div class="eco-dispatch-row">
                      <label class="eco-check-inline">
                        <input type="checkbox" id="eco-trade-autosell" ${tradeAutoSell ? 'checked' : ''} />
                        到港不亏自动卖出
                      </label>
                      <button class="eco-primary-btn" data-act="dispatch-ship" ${e.marketOpen && est.ok ? '' : 'disabled'}>
                        ${tradeManifest.length ? '确认排定昏市启航' : '免费空船调拨'}
                      </button>
                    </div>
                  `
            }
          </div>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 3b: Seaside Tavern Intelligence (Herald & Contracts) + Overseas Port Guilds
  // ---------------------------------------------------------------------------
  function renderTavernTab() {
    const e = economyEngine.getEcon();
    const day = gameState.data.day || 1;
    const activeConCount = e.tavern?.contracts?.active?.length || 0;
    const subTabsHtml = `
      <div class="eco-trade-subtabs">
        <button class="eco-subtab-btn ${tavernSubView === 'herald' ? 'active' : ''}" data-act="tavern-subview" data-sub="herald" type="button">📰 海风晨报与每周契约${activeConCount > 0 ? ` (${activeConCount})` : ''}</button>
        <button class="eco-subtab-btn ${tavernSubView === 'guilds' ? 'active' : ''}" data-act="tavern-subview" data-sub="guilds" type="button">🏛️ 五港商馆与中转仓</button>
      </div>
    `;

    if (tavernSubView === 'guilds') {
      bodyEl.innerHTML = `
        ${renderAdvisorBanner('tavern', 'happy')}
        ${subTabsHtml}
        ${renderPortGuildPanel({ econ: e, economyEngine, selectedGuildPortId })}
      `;
      return;
    }

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('tavern', 'happy')}
      ${subTabsHtml}
      ${renderTavernHeraldPanel({ econ: e, economyEngine, day })}
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 3c: East Harbor Drydock, 2 Fishing Vessels, Wage-Jar Stewards & Far-Sea Charts
  // ---------------------------------------------------------------------------
  function renderFisheryTab() {
    const e = economyEngine.getEcon();
    const day = gameState.data.day || 1;
    const subTabsHtml = `
      <div class="eco-trade-subtabs">
        <button class="eco-subtab-btn ${fisherySubView === 'drydock' ? 'active' : ''}" data-act="fishery-subview" data-sub="drydock" type="button">⚓ 干船坞与 2 艘渔船</button>
        <button class="eco-subtab-btn ${fisherySubView === 'stewards' ? 'active' : ''}" data-act="fishery-subview" data-sub="stewards" type="button">🎩 两位工钱罐总管</button>
        <button class="eco-subtab-btn ${fisherySubView === 'charts' ? 'active' : ''}" data-act="fishery-subview" data-sub="charts" type="button">🗺️ 远洋二港海图启航</button>
      </div>
    `;

    let innerHtml = '';
    if (fisherySubView === 'stewards') {
      innerHtml = renderStewardsPanel({ econ: e, economyEngine });
    } else if (fisherySubView === 'charts') {
      innerHtml = renderFarSeaChartsPanel({ econ: e, economyEngine });
    } else {
      innerHtml = renderDrydockFisheryPanel({ econ: e, economyEngine, day });
    }

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('fishery', 'happy')}
      ${subTabsHtml}
      ${innerHtml}
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 4: Residents SoL 1..10, 4 Autonomous Charters & Zero-Bankruptcy Relief
  // ---------------------------------------------------------------------------
  function renderCivicTab() {
    const e = economyEngine.getEcon();
    const avgSol = economyEngine.getWeightedIslandSoL();
    const canRelief = economyEngine.canClaimEmergencyRelief();
    const activePots = (e.relief?.pots || []).filter((p) => p.active);
    const ripePots = activePots.filter((p) => p.ripe);

    const reliefBannerHtml =
      canRelief.ok || activePots.length > 0 || (e.relief?.rationUnitsRemaining || 0) > 0
        ? `<div class="eco-relief-banner">
            <div>
              <b>🛡️ 静水零破产民生保障</b>
              <div class="eco-muted">
                ${
                  ripePots.length > 0
                    ? `公共育苗盆已有 ${ripePots.length} 份救济麦成熟，收获后今昏按 20 贝币/份保底收购！`
                    : activePots.length > 0
                      ? `公共育苗盆正在培育 ${activePots.length} 袋救济麦（已浇水，经过 1 次晨结即可收获换取 40 贝币）。`
                      : (e.relief?.rationUnitsRemaining || 0) > 0
                        ? `今昏自治口粮基金将自动收购 ${e.relief.rationUnitsRemaining} 份救济麦（保底 ${e.relief.rationUnitsRemaining * 20} 贝币）。`
                        : '当前现金紧张，可免费向自治议事堂领取 2 袋救济麦种（一晨一昏保底 40 贝币）。'
                }
              </div>
            </div>
            ${
              ripePots.length > 0
                ? '<button class="eco-primary-btn" data-act="harvest-relief">收获救济麦</button>'
                : canRelief.ok
                  ? '<button class="eco-primary-btn" data-act="claim-relief">领取 2 袋救济麦种</button>'
                  : ''
            }
          </div>`
        : '';

    const popCardsHtml = POP_GROUPS_CATALOG.map((pg) => {
      const st = e.pops[pg.id];
      const dispSol = Math.round(st.sol);
      const solTier = dispSol >= 8 ? 'high' : dispSol >= 4 ? 'mid' : 'low';
      const essText = pg.essential.map((i) => `${GOODS_BY_ID[i.goodId]?.nameZh}×${i.qty}`).join('、');
      const upText = pg.upgrade.map((i) => `${GOODS_BY_ID[i.goodId]?.nameZh}×${i.qty}`).join('、');
      return `
        <div class="eco-pop-card">
          <div class="eco-pop-head">
            <div>
              <b>${pg.nameZh}</b> <span class="eco-muted">(${pg.households} 户 · 日预算 ${pg.fixedBudget}${st.jobBonusNextMorning > 0 ? ` +${st.jobBonusNextMorning}工坊补贴` : ''})</span>
            </div>
            <span class="eco-sol-badge ${solTier}">SoL ${dispSol} <small>(${st.sol.toFixed(1)})</small></span>
          </div>
          <div class="eco-pop-bars">
            <div><span>必需篮 E (${Math.round(st.lastE * 100)}%)</span><div class="eco-bar"><i style="width:${Math.round(st.lastE * 100)}%"></i></div></div>
            <div><span>改善篮 U (${Math.round(st.lastU * 100)}%)</span><div class="eco-bar up"><i style="width:${Math.round(st.lastU * 100)}%"></i></div></div>
          </div>
          <div class="eco-pop-baskets">
            <div><b>必需：</b>${essText}</div>
            <div><b>改善：</b>${upText}</div>
            ${
              st.missingEssentials?.length
                ? `<div class="eco-pop-miss">⚠️ 昨日缺口：${st.missingEssentials.map((m) => `${GOODS_BY_ID[m.goodId]?.nameZh}×${m.qty}`).join('、')}</div>`
                : '<div class="eco-pop-ok">✅ 必需品供给平稳</div>'
            }
          </div>
        </div>
      `;
    }).join('');

    const charterCardsHtml = CHARTERS_CATALOG.map((ch) => {
      const isActive = e.charter.activeId === ch.id;
      const isPending = e.charter.pendingId === ch.id;
      return `
        <div class="eco-charter-card ${isActive ? 'active' : ''} ${isPending ? 'pending' : ''}">
          <div class="eco-charter-head">
            <div class="eco-charter-title-wrap">
              <img class="eco-charter-seal" src="${ch.seal}" alt="${ch.nameZh}" />
              <b>${ch.nameZh}</b>
            </div>
            <span class="eco-tier-badge ${isActive ? 'pm2' : ''}">${isActive ? '生效中' : isPending ? '明晨生效' : ch.badge}</span>
          </div>
          <div class="eco-charter-tax">静水进口税：<b>${ch.importDescZh}</b> · 静水出口税：<b>${ch.exportDescZh}</b></div>
          <div class="eco-muted">${ch.summaryZh}</div>
          ${
            !isActive && !isPending
              ? `<button class="eco-soft-btn" data-act="set-charter" data-charter="${ch.id}">预约明日 07:00 施行</button>`
              : ''
          }
        </div>
      `;
    }).join('');

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('civic', 'happy')}
      <div class="eco-sol-hero">
        <div>
          <div class="eco-sol-hero-title">🏘️ 静水镇整体生活水准：<b>${avgSol.toFixed(2)} / 10</b></div>
          <div class="eco-muted">任意两组居民连续 3 日 SoL ≥ 8 且购得改善品，即获 1 枚街区装饰章（永久零惩罚、零人口流失）。</div>
        </div>
        <div class="eco-badge-medal">🎀 街区装饰章 ×<b>${e.decorationBadges || 0}</b></div>
      </div>
      ${reliefBannerHtml}
      <div class="eco-pop-grid">${popCardsHtml}</div>
      <div class="eco-section-hdr">📜 岛屿自治宪章（每日最多预约 1 次，次晨 07:00 切换；私家鱼获与菜地照料永久免税）</div>
      <div class="eco-charter-grid">${charterCardsHtml}</div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Tab 5: Daily Financial Ledger & Morning/Evening Gazette
  // ---------------------------------------------------------------------------
  function renderLedgerTab() {
    const e = economyEngine.getEcon();
    const t = e.ledger.today || {};
    const history = e.ledger.history || [];
    const gazette = e.ledger.gazette || [];

    bodyEl.innerHTML = `
      ${renderAdvisorBanner('ledger', 'neutral')}
      <div class="eco-ledger-cards">
        <div class="eco-l-card"><span>今日商贸营业净流</span><b class="${(t.operatingNet || 0) >= 0 ? 'pos' : 'neg'}">${(t.operatingNet || 0) >= 0 ? '+' : ''}${t.operatingNet || 0}</b></div>
        <div class="eco-l-card"><span>库存货值变动</span><b>${(t.inventoryDelta || 0) >= 0 ? '+' : ''}${t.inventoryDelta || 0}</b></div>
        <div class="eco-l-card"><span>工坊/商船升级支出</span><b>-${t.upgradeSpent || 0}</b></div>
        <div class="eco-l-card"><span>南湾旧渔市收鱼</span><b class="pos">+${t.oldFishMarketRevenue || 0}</b></div>
        <div class="eco-l-card"><span>关税与航运费</span><b>-${(t.taxPaid || 0) + (t.freightPaid || 0)}</b></div>
      </div>
      <div class="eco-ledger-split">
        <div class="eco-box">
          <div class="eco-box-title">📰 静水晨昏商报日志</div>
          <div class="eco-gazette-list">
            ${
              gazette.length
                ? gazette.map((g) => `<div class="eco-gaz-item"><b>D${g.day}</b> · ${g.text}</div>`).join('')
                : '<div class="eco-muted">尚无商报记录，每日 07:00 晨市与 18:00 昏市自动记账。</div>'
            }
          </div>
        </div>
        <div class="eco-box">
          <div class="eco-box-title">📒 往日财务报表</div>
          ${
            history.length
              ? `<table class="eco-table compact">
                  <thead><tr><th>日</th><th>营业净流</th><th>升级支出</th><th>旧渔市</th></tr></thead>
                  <tbody>
                    ${history
                      .slice(0, 10)
                      .map(
                        (h) =>
                          `<tr><td>D${h.day}</td><td>${h.operatingNet >= 0 ? '+' : ''}${h.operatingNet}</td><td>-${h.upgradeSpent || 0}</td><td>+${h.oldFishMarketRevenue || 0}</td></tr>`
                      )
                      .join('')}
                  </tbody>
                </table>`
              : '<div class="eco-muted">睡过第一晚后，将在此逐日留存营业与旧渔市分账报表。</div>'
          }
        </div>
      </div>
    `;
  }

  function render() {
    if (!isOpen || !bodyEl) return;
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.ecoTab === activeTab));
    renderSummaryBar();
    if (activeTab === 'market') renderMarketTab();
    else if (activeTab === 'industry') renderIndustryTab();
    else if (activeTab === 'trade') renderTradeTab();
    else if (activeTab === 'tavern') renderTavernTab();
    else if (activeTab === 'fishery') renderFisheryTab();
    else if (activeTab === 'civic') renderCivicTab();
    else renderLedgerTab();
  }

  // Event delegation on modal body for instant, leak-free interactivity
  bodyEl?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;

    if (act === 'pick-port') {
      selectedPortId = btn.dataset.port;
      render();
    } else if (act === 'pick-cat') {
      selectedCategory = btn.dataset.cat;
      render();
    } else if (act === 'buy' || act === 'sell') {
      const res = economyEngine.placeMarketOrder({
        portId: selectedPortId,
        goodId: btn.dataset.good,
        side: act,
        qty: Number(btn.dataset.qty || 1),
      });
      if (!res.ok) toast(res.reason, 'npc_exchange', 'thinking');
      else toast(`已挂出${act === 'buy' ? '买' : '卖'}单：${GOODS_BY_ID[btn.dataset.good]?.nameZh} ×${btn.dataset.qty}（18:00 昏市自动交割）`, 'npc_exchange', 'happy');
      render();
    } else if (act === 'sell-all') {
      const avail = economyEngine.getWarehouseAvailableQty(selectedPortId, btn.dataset.good);
      const q = economyEngine.getQuote(selectedPortId, btn.dataset.good);
      const qty = Math.min(avail, q?.playerSellLeft || 0);
      if (qty > 0) {
        const res = economyEngine.placeMarketOrder({
          portId: selectedPortId,
          goodId: btn.dataset.good,
          side: 'sell',
          qty,
        });
        if (!res.ok) toast(res.reason, 'npc_exchange', 'thinking');
        else toast(`已挂出全部可售存货：${GOODS_BY_ID[btn.dataset.good]?.nameZh} ×${qty}`, 'npc_exchange', 'happy');
      }
      render();
    } else if (act === 'cancel-order') {
      const res = economyEngine.cancelMarketOrder(btn.dataset.order);
      if (!res.ok) toast(res.reason, 'npc_exchange', 'neutral');
      render();
    } else if (act === 'deposit-crop') {
      const res = economyEngine.depositCropFromBackpack(btn.dataset.crop, Number(btn.dataset.qty || 1));
      if (!res.ok) toast(res.reason, 'player', 'neutral');
      else toast(`已将 ${GOODS_BY_ID[res.goodId]?.nameZh} ×${res.qty} 存入静水港仓！`, 'player', 'happy');
      render();
    } else if (act === 'toggle-fish') {
      const uid = btn.dataset.uid;
      if (selectedFishUids.has(uid)) selectedFishUids.delete(uid);
      else selectedFishUids.add(uid);
      render();
    } else if (act === 'confirm-pack-fish') {
      const res = economyEngine.confirmPackBasketFish([...selectedFishUids]);
      if (!res.ok) toast(res.reason, 'npc_exchange', 'thinking');
      else {
        selectedFishUids.clear();
        toast(`已分装 ${res.packedUnits} 份标准鲜鱼存入静水港仓！`, 'npc_exchange', 'happy');
      }
      render();
    } else if (act === 'build-workshop') {
      const res = economyEngine.constructVacantWorkshop(btn.dataset.lot);
      if (!res.ok) toast(res.reason, 'npc_mayor', 'surprised');
      else {
        toast(`🏗️ 「${res.spec.nameZh}」已在岛上实景落成！永久生效：${res.spec.perkSummaryZh}`, 'npc_mayor', 'happy');
      }
      render();
    } else if (act === 'sched-prod') {
      const bld = btn.dataset.bld;
      const res = economyEngine.scheduleProductionBatch(bld, {
        recipeId: btn.dataset.recipe,
        allowLoss: Boolean(allowLossByBuilding[bld]),
      });
      if (!res.ok) toast(res.reason, 'npc_chef', 'surprised');
      else toast('已排定今日生产批次，昏市扣料开工，次晨 07:00 成品入静水港仓！', 'npc_chef', 'happy');
      render();
    } else if (act === 'cancel-prod') {
      economyEngine.cancelProductionBatch(btn.dataset.bld);
      toast('已取消该工坊今日排产并释放原料与加工费预留。', 'npc_chef', 'neutral');
      render();
    } else if (act === 'upgrade-pm2') {
      const res = economyEngine.upgradeBuildingToPM2(btn.dataset.bld);
      if (!res.ok) toast(res.reason, 'npc_chef', 'surprised');
      else toast('✨ 工坊已成功升级至 PM2 进阶产线！', 'npc_chef', 'happy');
      render();
    } else if (act === 'run-farm-coop') {
      const sel = document.getElementById('eco-coop-crop');
      selectedCoopCrop = sel?.value || selectedCoopCrop;
      const res = economyEngine.runFarmCoopBatch(selectedCoopCrop);
      if (!res.ok) toast(res.reason, 'player', 'neutral');
      else toast(`🌱 向阳合作社已批量种下并浇透 ${res.planted} 格作物${res.fertilized ? `（并施天然鱼肥 ${res.fertilized} 格）` : ''}！`, 'player', 'happy');
      render();
    } else if (act === 'trade-subview') {
      tradeSubView = btn.dataset.sub || 'dispatch';
      render();
    } else if (act === 'tavern-subview') {
      tavernSubView = btn.dataset.sub || 'herald';
      render();
    } else if (act === 'treat-tea') {
      const res = economyEngine.treatTavernTea();
      if (!res.ok) toast(res.reason, 'npc_chef', 'thinking');
      else toast(`🍵 已请往来船客喝海风热茶！传闻碎片 +1，探得「${res.migratoryFish?.zoneNameZh}」最新洄游鱼讯！`, 'npc_chef', 'happy');
      render();
    } else if (act === 'accept-contract') {
      const res = economyEngine.acceptShippingContract(btn.dataset.contract);
      if (!res.ok) toast(res.reason, 'npc_chef', 'thinking');
      else toast(`📜 已承接「${res.contract.titleZh}」，第 ${res.contract.deadlineDay} 天前运交即得赏金 +${res.contract.bonusCoins} 贝币！`, 'npc_chef', 'happy');
      render();
    } else if (act === 'deliver-contract') {
      const res = economyEngine.deliverContractFromWarehouse(btn.dataset.contract);
      if (!res.ok) toast(res.reason, 'npc_chef', 'thinking');
      else if (res.completed) {
        toast(`🎉 海运长约「${res.contract.titleZh}」圆满交割！货款 +${res.proceedsCoins} & 赏金 +${res.contract.bonusCoins} 贝币！`, 'npc_chef', 'happy');
      } else {
        toast(`📦 已交割 ${res.deliveredQty} 件契约货，实收货款 +${res.proceedsCoins} 贝币！`, 'npc_chef', 'happy');
      }
      render();
    } else if (act === 'pick-guild-port') {
      selectedGuildPortId = btn.dataset.port || 'whitecliff';
      render();
    } else if (act === 'upgrade-guild') {
      const res = economyEngine.upgradePortGuild(btn.dataset.port || selectedGuildPortId);
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else {
        const msg = res.unlockedCrestId
          ? `🏆 商馆晋升至 Lv.5 满级！已永久解锁专属水彩主帆纹章，可前往「三槽改装与主帆纹章」涂装！`
          : `🏛️ 商馆已永久晋升至 Lv.${res.newLevel}！`;
        toast(msg, 'npc_harbormaster', 'happy');
      }
      render();
    } else if (act === 'transfer-deposit') {
      const res = economyEngine.depositToTransferWarehouse(
        btn.dataset.port || selectedGuildPortId,
        btn.dataset.good,
        Number(btn.dataset.qty || 1)
      );
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`📦 已将 ${GOODS_BY_ID[res.goodId]?.nameZh} ×${res.qty} 存入海外中转仓（已用 ${res.transferUsed}/24）。`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'transfer-withdraw') {
      const res = economyEngine.withdrawFromTransferWarehouse(
        btn.dataset.port || selectedGuildPortId,
        btn.dataset.good,
        Number(btn.dataset.qty || 1)
      );
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`📦 已从中转仓提取 ${getAnyGoodSpec(res.goodId)?.nameZh} ×${res.qty} 回主港仓。`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'fishery-subview') {
      fisherySubView = btn.dataset.sub || 'drydock';
      render();
    } else if (act === 'build-drydock') {
      const res = economyEngine.buildDrydock();
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast('🏗️ 东港干船坞已实景落成！现可打造浅湾拖网艇与远洋冷链船！', 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'stake-zone') {
      const res = economyEngine.stakeFishingZone(btn.dataset.zone);
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast('🚩 已完成该水域海图定标，作业渔船现可扬帆前往！', 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'build-vessel') {
      const res = economyEngine.buildFishingVessel(btn.dataset.vessel);
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`🚢 「${res.spec.nameZh}」已下水停泊在东港干船坞旁！`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'dispatch-vessel') {
      const res = economyEngine.dispatchFishingVessel(btn.dataset.vessel, { zoneId: btn.dataset.zone || null });
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast('🎣 作业渔船已出发，返港时标准鲜鱼将自动入静水港仓！', 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'hire-steward') {
      const res = economyEngine.hireSteward(btn.dataset.steward);
      if (!res.ok) toast(res.reason, 'npc_mayor', 'thinking');
      else toast(`🎩 「${res.spec.nameZh}」已登岛就职！向工钱罐存币并开启值守即可自动打理！`, 'npc_mayor', 'happy');
      render();
    } else if (act === 'steward-topup') {
      const res = economyEngine.topUpStewardWageJar(btn.dataset.steward, Number(btn.dataset.amt || 150));
      if (!res.ok) toast(res.reason, 'npc_mayor', 'thinking');
      else toast(`🏺 工钱罐预存成功！当前余额 ${res.wageJarCoins} 贝币。`, 'npc_mayor', 'happy');
      render();
    } else if (act === 'steward-withdraw') {
      const res = economyEngine.withdrawStewardWageJar(btn.dataset.steward);
      if (!res.ok) toast(res.reason, 'npc_mayor', 'thinking');
      else toast(`💰 已从工钱罐全额取回 ${res.withdrawn} 贝币至主钱包！`, 'npc_mayor', 'happy');
      render();
    } else if (act === 'assemble-chart') {
      const res = economyEngine.assembleFarSeaChart(btn.dataset.port);
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`🗺️ 远洋海图拼合完成！「${res.spec.nameZh}」已正式通航并挂牌远洋特产！`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'jump-far-market') {
      selectedPortId = btn.dataset.port || 'stillwater';
      activeTab = 'market';
      render();
    } else if (act === 'far-port-hint') {
      const fp = PORTS_EXT_CONFIG[btn.dataset.port];
      toast(
        `🧭 「${fp?.nameZh || '远洋外海'}」将在集齐 4 枚确定性远洋海图碎片（手钓大物 / 近海商馆Lv.2 / 酒馆请茶 / 海运契约）后永久通航！`,
        'npc_harbormaster',
        'thinking'
      );
    } else if (act === 'craft-mod') {
      const res = economyEngine.craftShipMod(btn.dataset.mod);
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`⚓ 已在造船厂打造「${res.spec.nameZh}」，点击即可装配上船！`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'equip-mod') {
      const slot = Number(btn.dataset.slot || selectedShipSlot);
      const kind = btn.dataset.kind;
      const modId = btn.dataset.mod || null;
      const res = economyEngine.equipShipMod(slot, kind, modId);
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(modId ? `✨ 已为 ${slot} 号商船装配完毕！` : `已卸下 ${slot} 号商船该槽位改装件。`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'select-ship') {
      selectedShipSlot = Number(btn.dataset.slot || 1);
      tradeManifest = [];
      render();
    } else if (act === 'unlock-ship') {
      const res = economyEngine.unlockMerchantShip(Number(btn.dataset.slot));
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`⛵ 新商船「${res.ship.nameZh}」已正式编入静水船队！`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'map-pick-dest') {
      const ships = economyEngine.getEcon().fleet.ships || [];
      const activeShip = ships.find((s) => s.slot === selectedShipSlot) || ships[0];
      if (btn.dataset.port !== activeShip?.portId) {
        selectedDestPort = btn.dataset.port;
        render();
      }
    } else if (act === 'apply-tip') {
      selectedDestPort = btn.dataset.dest;
      tradeManifest = [{ goodId: btn.dataset.good, qty: Number(btn.dataset.qty || 1), source: 'buy' }];
      render();
    } else if (act === 'add-cargo') {
      const gSel = document.getElementById('eco-trade-good');
      const sSel = document.getElementById('eco-trade-src');
      const qInp = document.getElementById('eco-trade-qty');
      tradeGoodId = gSel?.value || tradeGoodId;
      tradeSource = sSel?.value || tradeSource;
      tradeQty = Math.max(1, Math.min(8, Math.floor(Number(qInp?.value) || 1)));
      const existing = tradeManifest.find((x) => x.goodId === tradeGoodId && x.source === tradeSource);
      if (existing) existing.qty += tradeQty;
      else tradeManifest.push({ goodId: tradeGoodId, qty: tradeQty, source: tradeSource });
      render();
    } else if (act === 'rm-cargo') {
      tradeManifest.splice(Number(btn.dataset.idx), 1);
      render();
    } else if (act === 'clear-cargo') {
      tradeManifest = [];
      render();
    } else if (act === 'dispatch-ship') {
      const res = economyEngine.scheduleVoyage(selectedShipSlot, {
        toPort: selectedDestPort,
        items: tradeManifest,
        autoSell: tradeAutoSell,
      });
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else {
        tradeManifest = [];
        toast(`⛵ 已排定航次，将于今日 18:00 昏市扬帆启航！`, 'npc_harbormaster', 'happy');
      }
      render();
    } else if (act === 'cancel-voyage') {
      economyEngine.cancelScheduledVoyage(Number(btn.dataset.slot));
      toast('已取消该商船待发航次并退还全部预留。', 'npc_harbormaster', 'neutral');
      render();
    } else if (act === 'sell-arrived') {
      const res = economyEngine.trySellArrivedVoyage(Number(btn.dataset.slot), { enforceProfitGuard: false });
      if (!res.ok) toast(res.reason, 'npc_harbormaster', 'thinking');
      else toast(`💰 货单已结案！税后实收 ${res.grossNetAfterImport} 贝币（净利 ${res.netProfit >= 0 ? '+' : ''}${res.netProfit}）。`, 'npc_harbormaster', 'happy');
      render();
    } else if (act === 'set-charter') {
      const res = economyEngine.scheduleCharterChange(btn.dataset.charter);
      if (!res.ok) toast(res.reason, 'npc_mayor', 'surprised');
      else toast(`📜 已预约明日 07:00 生效「${CHARTERS_BY_ID[btn.dataset.charter]?.nameZh}」！`, 'npc_mayor', 'happy');
      render();
    } else if (act === 'claim-relief') {
      const res = economyEngine.claimEmergencyRelief();
      if (!res.ok) toast(res.reason, 'npc_mayor', 'neutral');
      else toast('🌱 已领取 2 袋救济麦种并种入公共育苗盆，明晨成熟、明昏保底收购 40 贝币！', 'npc_mayor', 'happy');
      render();
    } else if (act === 'harvest-relief') {
      const res = economyEngine.harvestReliefPots();
      if (!res.ok) toast(res.reason, 'player', 'neutral');
      else toast(`🌾 已收获 ${res.harvested} 份救济麦，今昏自动保底结算！`, 'player', 'happy');
      render();
    }
  });

  bodyEl?.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.dataset?.act === 'toggle-allow-loss') {
      allowLossByBuilding[t.dataset.bld] = Boolean(t.checked);
      render();
    } else if (t.id === 'eco-coop-crop') {
      selectedCoopCrop = t.value;
    } else if (t.id === 'eco-dest-port') {
      selectedDestPort = t.value;
      render();
    } else if (t.id === 'eco-trade-good') {
      tradeGoodId = t.value;
    } else if (t.id === 'eco-trade-src') {
      tradeSource = t.value;
    } else if (t.id === 'eco-trade-qty') {
      tradeQty = Math.max(1, Math.min(8, Math.floor(Number(t.value) || 1)));
    } else if (t.id === 'eco-trade-autosell') {
      tradeAutoSell = Boolean(t.checked);
    } else if (t.dataset?.act === 'auto-toggle') {
      economyEngine.configureShipAutoRoute(Number(t.dataset.slot), { enabled: Boolean(t.checked) });
      toast(t.checked ? `🧭 已开启 ${t.dataset.slot} 号商船每日昏市自动往返托管！` : `⏸️ 已切换 ${t.dataset.slot} 号商船回手动排航。`, 'npc_harbormaster', 'happy');
      render();
    } else if (t.dataset?.act === 'auto-field') {
      const slot = Number(t.dataset.slot);
      const field = t.dataset.field;
      const val = field === 'portA' || field === 'portB' ? t.value : Number(t.value);
      const patch = { [field]: val };
      const cur = economyEngine.getEcon().merchantFleetExt?.[String(slot)]?.autoRoute;
      if (field === 'portA' && cur?.portB === val) {
        patch.portB = PORTS_CATALOG.find((p) => p.id !== val)?.id || 'whitecliff';
      }
      economyEngine.configureShipAutoRoute(slot, patch);
      render();
    } else if (t.dataset?.act === 'auto-leg-mode') {
      const slot = Number(t.dataset.slot);
      const legKey = t.dataset.leg;
      economyEngine.configureShipAutoRoute(slot, { [legKey]: { mode: t.value } });
      render();
    } else if (t.dataset?.act === 'auto-leg-wl') {
      const slot = Number(t.dataset.slot);
      const legKey = t.dataset.leg;
      economyEngine.configureShipAutoRoute(slot, { [legKey]: { whitelist: t.value ? [t.value] : [] } });
      render();
    } else if (t.dataset?.act === 'auto-leg-keep') {
      const slot = Number(t.dataset.slot);
      const legKey = t.dataset.leg;
      economyEngine.configureShipAutoRoute(slot, { [legKey]: { keepInWarehouse: Boolean(t.checked) } });
      render();
    } else if (t.dataset?.act === 'vessel-zone') {
      economyEngine.configureFishingVessel(t.dataset.vessel, { targetZoneId: t.value || null });
      render();
    } else if (t.dataset?.act === 'vessel-eco') {
      economyEngine.configureFishingVessel(t.dataset.vessel, { ecoMode: Boolean(t.checked) });
      render();
    } else if (t.dataset?.act === 'vessel-auto') {
      economyEngine.configureFishingVessel(t.dataset.vessel, { autoDispatch: Boolean(t.checked) });
      render();
    } else if (t.dataset?.act === 'steward-toggle') {
      economyEngine.configureSteward(t.dataset.steward, { enabled: Boolean(t.checked) });
      render();
    } else if (t.dataset?.act === 'steward-opt') {
      economyEngine.configureSteward(t.dataset.steward, { [t.dataset.opt]: Boolean(t.checked) });
      render();
    }
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.ecoTab;
      focusedBuildingId = null;
      focusedVacantLotId = null;
      if (activeTab === 'tavern') economyEngine.markHeraldRead?.();
      render();
    });
  });

  summaryBarEl?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-phase-act]');
    if (!btn) return;
    const act = btn.dataset.phaseAct;
    const e = economyEngine.getEcon();
    const day = gameState.data.day || 1;
    if (act === 'settle-evening') {
      if (gameClock?.advanceToEvening) {
        gameClock.advanceToEvening();
      }
      economyEngine.runEveningSettlement(day);
      toast(`🌇 第 ${day} 天昏市已结盘！委托已交割、工坊已开工、商船已启航。`, 'npc_exchange', 'happy');
      render();
    } else if (act === 'open-morning') {
      const morningDoneToday = Boolean(e.processedPhases?.[`D${day}_morning`]);
      if (!morningDoneToday && gameClock?.advanceToMorningToday) {
        gameClock.advanceToMorningToday();
        economyEngine.runMorningSettlement(day);
        toast(`🌅 第 ${day} 天 07:00 晨市已开盘！四港最新报价已刷新。`, 'npc_harbormaster', 'happy');
      } else if (gameClock?.advanceToNextMorning) {
        const res = gameClock.advanceToNextMorning();
        toast(`🌅 已迎来第 ${res.day} 天 07:00 晨市！到港商船与完工批次已入静水港仓。`, 'npc_harbormaster', 'happy');
      }
      render();
    }
  });

  function open(tab = 'market', { buildingId = null, portId = null, vacantLotId = null, subView = null } = {}) {
    if (!modalEl) return;
    activeTab = tab || 'market';
    focusedBuildingId = buildingId || null;
    focusedVacantLotId = vacantLotId || null;
    if (portId && PORTS_BY_ID[portId]) selectedPortId = portId;
    if (activeTab === 'tavern') {
      if (subView === 'guilds' || subView === 'herald') tavernSubView = subView;
      if (portId && PORTS_EXT_CONFIG[portId]) selectedGuildPortId = portId;
      economyEngine.markHeraldRead?.();
    }
    if (activeTab === 'trade' && (subView === 'dispatch' || subView === 'autoroute' || subView === 'shipyard')) {
      tradeSubView = subView;
    }
    isOpen = true;
    modalEl.classList.remove('hidden');
    render();
    eventBus?.emit('ui:cardOpen', { kind: 'economy' });
  }

  function close() {
    if (!isOpen || !modalEl) return;
    isOpen = false;
    modalEl.classList.add('hidden');
  }

  btnClose?.addEventListener('click', close);
  modalEl?.addEventListener('click', (e) => {
    if (e.target === modalEl) close();
  });

  eventBus?.on('economy:changed', () => {
    syncBadgeDot();
    if (isOpen) render();
  });
  syncBadgeDot();

  return {
    open,
    close,
    isOpen: () => isOpen,
    render,
  };
}
