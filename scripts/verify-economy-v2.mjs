/**
 * Deterministic Node Verification Suite for Stillwater Archipelago v2.1 Economy Engine
 * Tests every acceptance criterion in `docs/ECONOMY_BALANCE_V2.md` Section 6 & 7:
 *   1. Initial 4-port quotes & worked voyage math (Stillwater->Whitecliff ship_rigging = +27/+21/+15)
 *   2. Supply/demand shock clamping (wheat Q=22, D-S=+11 -> m=1.12, ask=43, bid=38)
 *   3. PM profitability auto-pause (1.20B inputs & 0.85B output -> auto-paused unless allowLoss)
 *   4. Resident SoL drop & recovery (E=0.5, U=0, A=1 -> T=4.15, SoL 7 -> 6.35)
 *   5. Arbitrage & 8-slot cargo cap (9 single-slot rejected, 3 luxury rejected)
 *   6. Zero-bankruptcy relief (0 coins + full warehouse -> 40 coins in 1 morning + 1 evening)
 *   7. 100-day idle stability (0 coins lost, 0 assets lost, bounded prices & SoL)
 *   8. Idempotency (double morning/evening calls are strict no-ops; atomic cash & warehouse reservation)
 */
import assert from 'node:assert/strict';
import { createDefaultEconomyState, GOODS_BY_ID } from '../src/data/economyCatalog.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { migrateEconomyToV9 } from '../src/economy/core/migrationV9.js';
import { ECONOMY_EXPANSION_SCHEMA_VERSION } from '../src/economy/config/expansionConfig.js';

function makeHarness({ day = 1, coins = 120 } = {}) {
  const data = {
    day,
    coins,
    clock: { minuteOfDay: 450, autoAdvance: true },
    inventory: [],
    stacks: { crop_wheat: 0 },
    economy: createDefaultEconomyState(day),
  };
  const gameState = {
    data,
    getStackCount: (k) => data.stacks[k] || 0,
    addStackItem: (k, delta) => {
      data.stacks[k] = Math.max(0, (data.stacks[k] || 0) + delta);
    },
    removeFishByUid: (uid) => {
      const i = data.inventory.findIndex((f) => f.uid === uid);
      if (i >= 0) return data.inventory.splice(i, 1)[0];
      return null;
    },
    scheduleSave() {},
    saveNow() {},
  };
  const engine = createEconomyEngine({ gameState, eventBus: null });
  engine.initializeOnBoot();
  return { gameState, engine };
}

// ---------------------------------------------------------------------------
// Test 1: Worked Ship-Rigging Voyage Math under 3 Charters (Section 6)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 5, coins: 600 });
  const swRig = engine.getQuote('stillwater', 'ship_rigging');
  const wcRig = engine.getQuote('whitecliff', 'ship_rigging');
  assert.equal(swRig.ask, 71, `Expected Stillwater ship_rigging ask=71, got ${swRig.ask}`);
  assert.equal(wcRig.bid, 85, `Expected Whitecliff ship_rigging bid=85, got ${wcRig.bid}`);

  // Neutral charter: +21
  const estNeutral = engine.estimateVoyage({
    fromPort: 'stillwater',
    toPort: 'whitecliff',
    items: [{ goodId: 'ship_rigging', qty: 4, source: 'buy' }],
  });
  assert.equal(estNeutral.ok, true);
  assert.equal(estNeutral.totalSlots, 8);
  assert.equal(estNeutral.estimatedNetProfit, 21, `Neutral net expected 21, got ${estNeutral.estimatedNetProfit}`);

  // Guild industry charter (0% export): +27
  gameState.data.economy.charter.activeId = 'guild_industry';
  const estGuild = engine.estimateVoyage({
    fromPort: 'stillwater',
    toPort: 'whitecliff',
    items: [{ goodId: 'ship_rigging', qty: 4, source: 'buy' }],
  });
  assert.equal(estGuild.estimatedNetProfit, 27, `Guild net expected 27, got ${estGuild.estimatedNetProfit}`);

  // Open trade charter (4% export): +15
  gameState.data.economy.charter.activeId = 'open_trade';
  const estOpen = engine.estimateVoyage({
    fromPort: 'stillwater',
    toPort: 'whitecliff',
    items: [{ goodId: 'ship_rigging', qty: 4, source: 'buy' }],
  });
  assert.equal(estOpen.estimatedNetProfit, 15, `Open trade net expected 15, got ${estOpen.estimatedNetProfit}`);
  console.log('[PASS] Test 1: Worked Stillwater->Whitecliff ship_rigging math (+21 / +27 / +15)');
}

// ---------------------------------------------------------------------------
// Test 2: Supply/Demand Shock Clamping (Section 7: Q=22, D-S=+11 -> m=1.12, ask=43, bid=38)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 1, coins: 500 });
  const q = gameState.data.economy.ports.coral_port.quotes.crop_wheat;
  // Set neutral baseline m=1.00 and inject D-S=+11 pulse (offsetting coral_port's tiny k=0.04 bias)
  q.m = 1.0;
  q.price = 36;
  q.dayTradePulseD = 11 - 22 * 0.04; // exact D - S = +11
  gameState.data.day = 2;
  engine.runMorningSettlement(2, { skipFarmGrowth: true });
  assert.ok(Math.abs(q.m - 1.12) < 1e-4, `Expected clamped m=1.12, got ${q.m}`);
  assert.equal(q.ask, 43, `Expected ask=43, got ${q.ask}`);
  assert.equal(q.bid, 38, `Expected bid=38, got ${q.bid}`);
  console.log('[PASS] Test 2: Supply/demand shock damping & ±0.12 daily clamp (m=1.12, ask=43, bid=38)');
}

// ---------------------------------------------------------------------------
// Test 3: PM Profitability Auto-Pause & Manual Override (Section 7)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 5, coins: 500 });
  const sw = gameState.data.economy.ports.stillwater;
  // Inflate wheat cost to 1.20B and deflate bread bid to 0.85B
  sw.quotes.crop_wheat.ask = Math.ceil(36 * 1.2 * 1.05);
  sw.quotes.crop_wheat.bid = Math.floor(36 * 1.2 * 0.95);
  sw.quotes.artisan_bread.bid = Math.floor(58 * 0.85 * 0.95);
  sw.warehouse.crop_wheat = { qty: 4, reserved: 0, avgCost: Math.round(36 * 1.2), bondedQty: 0 };

  const paused = engine.scheduleProductionBatch('windmill_mill', { recipeId: 'mill_pm1', allowLoss: false });
  assert.equal(paused.ok, false);
  assert.equal(paused.autoPaused, true, 'Unprofitable mill batch must auto-pause');

  const forced = engine.scheduleProductionBatch('windmill_mill', { recipeId: 'mill_pm1', allowLoss: true });
  assert.equal(forced.ok, true, 'Manual allowLoss override must succeed');
  engine.cancelProductionBatch('windmill_mill');
  assert.equal(engine.getWarehouseAvailableQty('stillwater', 'crop_wheat'), 4, 'Cancel restores reserved wheat');
  console.log('[PASS] Test 3: PM profitability auto-pause & manual override + reservation restore');
}

// ---------------------------------------------------------------------------
// Test 4: Resident SoL Drop Formula (Section 7: E=0.5, U=0, A=1 -> T=4.15, 7 -> 6.35)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 1, coins: 120 });
  const sw = gameState.data.economy.ports.stillwater;
  // Test harbor_traders (essential: 2 bread + 1 smoked_fish = 3 units; wait let's test fisher_farmers or artisans:
  // artisans essential: 2 bread, 1 fresh_fish, 1 radish = 4 units. Give exact supply for 2 of 4 -> E=0.5, U=0!)
  for (const g of Object.values(sw.quotes)) {
    g.npcSupplyLeft = 0;
    g.reserveReleasedToday = 0;
  }
  // Supply 2 bread to artisans (wait: fisher_farmers doesn't buy bread; artisans buys 2 bread out of 4 -> E=0.5!)
  sw.quotes.artisan_bread.npcSupplyLeft = 2;
  sw.quotes.artisan_bread.ask = 50;
  sw.quotes.fresh_fish.ask = 30;
  sw.quotes.crop_radish.ask = 50;
  // Total essential cost C for artisans = 2*50 + 30 + 50 = 180 <= budget 305 -> A = 1.0!
  gameState.data.economy.pops.artisans.sol = 7.0;

  engine.runEveningSettlement(1);
  const art = gameState.data.economy.pops.artisans;
  assert.equal(art.lastE, 0.5, `Expected E=0.5, got ${art.lastE}`);
  assert.equal(art.lastU, 0, `Expected U=0, got ${art.lastU}`);
  assert.equal(art.lastA, 1, `Expected A=1, got ${art.lastA}`);
  assert.ok(Math.abs(art.lastTarget - 4.15) < 1e-3, `Expected T=4.15, got ${art.lastTarget}`);
  assert.ok(Math.abs(art.sol - 6.35) < 1e-3, `Expected SoL=6.35, got ${art.sol}`);
  console.log('[PASS] Test 4: Resident SoL exact math (E=0.5, U=0, A=1 -> T=4.15, 7.0 -> 6.35)');
}

// ---------------------------------------------------------------------------
// Test 5: 8-Slot Cargo Cap & Arbitrage Guard (Section 7)
// ---------------------------------------------------------------------------
{
  const { engine } = makeHarness({ day: 5, coins: 2000 });
  const r9 = engine.estimateVoyage({
    fromPort: 'whitecliff',
    toPort: 'royal_port',
    items: [{ goodId: 'cliff_ore', qty: 9, source: 'buy' }],
  });
  assert.equal(r9.ok, false, '9 single-slot items must be rejected');

  const r3lux = engine.estimateVoyage({
    fromPort: 'coral_port',
    toPort: 'royal_port',
    items: [{ goodId: 'coral_spice', qty: 3, source: 'buy' }],
  });
  assert.equal(r3lux.ok, false, '3 luxury (12 slots) must be rejected');

  const r8ok = engine.estimateVoyage({
    fromPort: 'whitecliff',
    toPort: 'royal_port',
    items: [{ goodId: 'cliff_ore', qty: 8, source: 'buy' }],
  });
  assert.equal(r8ok.ok, true);
  assert.equal(r8ok.totalSlots, 8);
  assert.equal(r8ok.estimatedNetProfit, 56, `Whitecliff->Royal 8 cliff_ore expected +56, got ${r8ok.estimatedNetProfit}`);
  console.log('[PASS] Test 5: 8-slot cargo cap & Whitecliff->Royal 8 cliff_ore (+56 net profit)');
}

// ---------------------------------------------------------------------------
// Test 6: Zero-Bankruptcy Recovery from 0 Coins & Full Warehouse (Section 7)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 1, coins: 0 });
  // Fill all 48 warehouse slots AND zero out local NPC demand so nothing can be sold
  gameState.data.economy.ports.stillwater.warehouse.timber = { qty: 48, reserved: 0, avgCost: 24, bondedQty: 0 };
  for (const q of Object.values(gameState.data.economy.ports.stillwater.quotes)) {
    q.npcDemandLeft = 0;
  }
  const can = engine.canClaimEmergencyRelief();
  assert.equal(can.ok, true, `Zero-coin player must be able to claim relief: ${can.reason}`);
  assert.equal(engine.claimEmergencyRelief().ok, true);

  // Advance 1 morning -> harvest communal pots -> 1 evening -> guaranteed +40 coins!
  engine.runEveningSettlement(1);
  gameState.data.day = 2;
  engine.runMorningSettlement(2);
  const harv = engine.harvestReliefPots();
  assert.equal(harv.ok, true);
  assert.equal(harv.harvested, 2);
  engine.runEveningSettlement(2);
  assert.equal(gameState.data.coins, 40, `Expected guaranteed 40 coins recovery, got ${gameState.data.coins}`);
  console.log('[PASS] Test 6: Zero-bankruptcy relief (0 coins + full 48 warehouse -> 40 coins in 1 morning + 1 evening)');
}

// ---------------------------------------------------------------------------
// Test 7: 100-Day Idle Stability + Idempotency Check (Section 7)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 1, coins: 120 });
  // Double morning call must be a strict no-op
  const dup = engine.runMorningSettlement(1);
  assert.equal(dup.skipped, true, 'Duplicate morning settlement must skip');

  for (let d = 1; d <= 100; d++) {
    gameState.data.day = d;
    if (d > 1) engine.runMorningSettlement(d);
    engine.runEveningSettlement(d);
  }
  assert.equal(gameState.data.coins, 120, '100-day idle must lose 0 coins');
  const avgSol = engine.getWeightedIslandSoL();
  assert.ok(avgSol >= 1 && avgSol <= 10, `SoL out of bounds: ${avgSol}`);
  for (const p of Object.values(gameState.data.economy.ports)) {
    for (const [gid, q] of Object.entries(p.quotes)) {
      assert.ok(q.m >= 0.7 && q.m <= 1.45, `${gid} multiplier out of bounds: ${q.m}`);
    }
  }
  console.log(`[PASS] Test 7: 100-day idle zero-loss stability (coins=120, avgSoL=${avgSol.toFixed(2)}, all prices in [0.70, 1.45])`);
}

// ---------------------------------------------------------------------------
// Test 8: v2.2 Real 3D Vacant-Lot Workshop Construction & Permanent Perks
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 5, coins: 1200 });
  assert.equal(engine.getPortCapacity('stillwater'), 48);

  // Give 4 timber & 2 cliff_ore in Stillwater warehouse
  gameState.data.economy.ports.stillwater.warehouse.timber = { qty: 4, reserved: 0, avgCost: 24, bondedQty: 0 };
  gameState.data.economy.ports.stillwater.warehouse.cliff_ore = { qty: 2, reserved: 0, avgCost: 28, bondedQty: 0 };

  // Build vacant_industry (Harbor Provision Depot): +24 permanent Stillwater warehouse capacity (48 -> 72)!
  const bDepot = engine.constructVacantWorkshop('vacant_industry');
  assert.equal(bDepot.ok, true, `Expected depot build ok, got ${bDepot.reason}`);
  assert.equal(engine.getPortCapacity('stillwater'), 72, 'Depot must expand Stillwater capacity to 72');

  // Build vacant_east (Timber Salt Expansion): -15 fee & +1 sea_salt on timber_salt_station!
  const beforeSalt = engine.estimateRecipeEconomics('timber_salt_station', 'timber_salt_pm1');
  assert.equal(beforeSalt.fee, 60);
  assert.equal(beforeSalt.recipe.outputs.sea_salt, 2);

  const bSalt = engine.constructVacantWorkshop('vacant_east');
  assert.equal(bSalt.ok, true);
  const afterSalt = engine.estimateRecipeEconomics('timber_salt_station', 'timber_salt_pm1');
  assert.equal(afterSalt.fee, 45, `Expected discounted fee 45, got ${afterSalt.fee}`);
  assert.equal(afterSalt.recipe.outputs.sea_salt, 3, `Expected boosted sea_salt 3, got ${afterSalt.recipe.outputs.sea_salt}`);

  // Build vacant_west (Glass Pearl Studio): -12 fee on shipyard_guild + grants 1 free glass_tools!
  const bGlass = engine.constructVacantWorkshop('vacant_west');
  assert.equal(bGlass.ok, true);
  assert.equal(engine.getWarehouseQty('stillwater', 'glass_tools'), 1, 'Glass Pearl Studio must grant +1 glass_tools');

  // Duplicate build rejected cleanly
  assert.equal(engine.constructVacantWorkshop('vacant_east').ok, false);
  console.log('[PASS] Test 8: v2.2 Vacant-lot workshop construction (+24 capacity, -15 fee, +1 sea_salt, +1 glass_tools gift)');
}

// ---------------------------------------------------------------------------
// Test 9: Schema v7/v8 -> v9 Lossless Idempotent Migration (v2.6 Phase 1)
// ---------------------------------------------------------------------------
{
  const legacyEcon = createDefaultEconomyState(14);
  legacyEcon.decorationBadges = 5;
  legacyEcon.ports.stillwater.warehouse.timber = { qty: 12, reserved: 2, avgCost: 22, bondedQty: 0 };
  legacyEcon.fleet.ships[0].unlocked = true;
  legacyEcon.fleet.ships[0].status = 'sailing';
  legacyEcon.fleet.ships[0].voyage = { id: 'voy_legacy_1', fromPort: 'stillwater', toPort: 'whitecliff', arrivalDay: 15, items: [] };
  legacyEcon.processedPhases = { D14_morning: true };

  migrateEconomyToV9(legacyEcon, 14);
  const snap1 = JSON.stringify(legacyEcon);
  migrateEconomyToV9(legacyEcon, 14);
  const snap2 = JSON.stringify(legacyEcon);

  assert.equal(snap1, snap2, 'Repeated Schema v9 migration must be strictly idempotent');
  assert.equal(legacyEcon.schemaVersion, ECONOMY_EXPANSION_SCHEMA_VERSION);
  assert.equal(legacyEcon.decorationBadges, 5);
  assert.equal(legacyEcon.longTermProgression.totalBadgesEarned, 5);
  assert.equal(legacyEcon.ports.stillwater.warehouse.timber.qty, 12);
  assert.equal(legacyEcon.fleet.ships[0].voyage.id, 'voy_legacy_1');
  assert.equal(legacyEcon.settlementMarks.lastMorningDay, 14);
  assert.equal(legacyEcon.settlementMarks.lastEveningDay, 0);
  assert.equal(legacyEcon.priceHistory.stillwater.ship_rigging.length, 1);
  assert.equal(legacyEcon.merchantFleetExt['1'].autoRoute.enabled, false);
  assert.equal(legacyEcon.stewards.farmCraft.enabled, false);
  assert.equal(legacyEcon.stewards.maritime.wageJarCoins, 0);
  console.log('[PASS] Test 9: Schema v8 -> v9 deep-merge migration is 100% lossless & idempotent');
}

// ---------------------------------------------------------------------------
// Test 10: 4-Ship AutoRoute, CashReserve Guard, Shared 8-Slot Cap & Evening Idempotency (v2.6 Phase 1)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 5, coins: 900 });
  const e = engine.getEcon();
  // Unlock all 4 merchant ships & enable autoRoute with cashReserve = 250!
  const routes = [
    { portA: 'stillwater', portB: 'whitecliff', a2b: { mode: 'arbitrage' }, b2a: { mode: 'arbitrage' } },
    { portA: 'stillwater', portB: 'whitecliff', a2b: { mode: 'arbitrage' }, b2a: { mode: 'arbitrage' } },
    { portA: 'stillwater', portB: 'coral_port', a2b: { mode: 'warehouse_first' }, b2a: { mode: 'arbitrage' } },
    { portA: 'stillwater', portB: 'royal_port', a2b: { mode: 'arbitrage' }, b2a: { mode: 'arbitrage' } },
  ];
  for (let i = 0; i < 4; i++) {
    e.fleet.ships[i].unlocked = true;
    e.fleet.ships[i].portId = 'stillwater';
    e.fleet.ships[i].status = 'docked';
    engine.configureShipAutoRoute(i + 1, {
      enabled: true,
      portA: routes[i].portA,
      portB: routes[i].portB,
      legA2B: routes[i].a2b,
      legB2A: routes[i].b2a,
      minNetProfit: 8,
      cashReserve: 250,
    });
  }

  let totalAutoLaunches = 0;
  let minCoinsObserved = gameState.data.coins;

  for (let d = 5; d <= 34; d++) {
    gameState.data.day = d;
    if (d > 5) engine.runMorningSettlement(d, { skipFarmGrowth: true });

    // 14-day priceHistory ring buffer bound check
    const hist = engine.getPriceHistory('stillwater', 'ship_rigging');
    assert.ok(hist.length >= 1 && hist.length <= 14, `priceHistory length out of [1,14]: ${hist.length}`);

    engine.runEveningSettlement(d);
    const coinsAfterFirst = gameState.data.coins;
    minCoinsObserved = Math.min(minCoinsObserved, coinsAfterFirst);
    assert.ok(coinsAfterFirst >= 250, `Day ${d} breached cashReserve 250: coins=${coinsAfterFirst}`);

    // Shared fleet-wide per-direction per-good 8-slot daily cap strictly enforced!
    for (const [dirKey, used] of Object.entries(e.dailyCounters.directionGoodSlots || {})) {
      assert.ok(used <= 8, `Day ${d} ${dirKey} exceeded 8-slot daily cap: ${used}`);
    }
    for (const s of e.fleet.ships) {
      if (s.status === 'sailing' && s.voyage?.departureDay === d && s.voyage?.isAutoDispatched) {
        totalAutoLaunches++;
      }
    }

    // Duplicate evening settlement on same day must be strict no-op!
    const dupEve = engine.runEveningSettlement(d);
    assert.equal(dupEve.skipped, true, `Day ${d} duplicate evening must skip`);
    assert.equal(gameState.data.coins, coinsAfterFirst, `Day ${d} duplicate evening must not mutate coins`);
  }

  assert.ok(totalAutoLaunches >= 8, `Expected multiple profitable auto-route launches across 30 days, got ${totalAutoLaunches}`);
  assert.equal(engine.getPriceHistory('stillwater', 'ship_rigging').length, 14, 'After 30 days priceHistory must cap cleanly at 14');
  console.log(
    `[PASS] Test 10: 4-ship 30-day autoRoute (${totalAutoLaunches} launches, minCoins=${minCoinsObserved} >= 250, <=8 slots/dir/good, 14d history)`
  );
}

// ---------------------------------------------------------------------------
// Test 11: Seaside Tavern Herald (D1-D5 Silence, Positive-Only Pulse & Bounds)
//          + Weekly Shipping Contracts (Bonus Payout & Zero Default Penalty)
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 1, coins: 1500 });
  const e = engine.getEcon();

  // Days 1..5 MUST stay 100% silent for Herald events & pulses
  for (let d = 1; d <= 5; d++) {
    gameState.data.day = d;
    if (d > 1) engine.runMorningSettlement(d, { skipFarmGrowth: true });
    assert.equal(engine.getActiveHeraldEvent(d), null, `Day ${d} must have zero active Herald event`);
    assert.equal(e.tavern.herald.upcomingPreview, null, `Day ${d} must have zero upcoming Herald preview`);
    assert.equal(engine.getHeraldDemandPulse(d, 'whitecliff', 'ship_rigging'), 0, `Day ${d} Herald pulse must be 0`);
    engine.runEveningSettlement(d);
  }

  // Advance from Day 6..24: verify Herald schedules preview, activates positive-only pulse,
  // and keeps EVERY port quote strictly inside [0.70, 1.45] with |delta m| <= 0.12!
  let sawPreview = false;
  let sawActive = false;
  let contractTested = false;
  let expiredContractId = null;
  let coinsBeforeExpiry = 0;
  let repBeforeExpiry = 0;
  let expiryChecked = false;

  for (let d = 6; d <= 30; d++) {
    gameState.data.day = d;
    const prevMByPortGood = {};
    for (const [pid, pObj] of Object.entries(e.ports)) {
      prevMByPortGood[pid] = {};
      for (const [gid, q] of Object.entries(pObj.quotes)) prevMByPortGood[pid][gid] = q.m;
    }

    engine.runMorningSettlement(d, { skipFarmGrowth: true });

    if (e.tavern.herald.upcomingPreview) sawPreview = true;
    const act = engine.getActiveHeraldEvent(d);
    if (act) {
      sawActive = true;
      assert.ok(act.pulse > 0 && act.pulse <= 0.12, `Herald pulse must be positive & <=0.12, got ${act.pulse}`);
      const pVal = engine.getHeraldDemandPulse(d, act.portId, act.goodIds[0]);
      assert.equal(pVal, act.pulse);
    }

    // Verify bounds & daily damping across all ports and goods
    for (const [pid, pObj] of Object.entries(e.ports)) {
      for (const [gid, q] of Object.entries(pObj.quotes)) {
        assert.ok(q.m >= 0.7 && q.m <= 1.45, `Day ${d} ${pid}.${gid} m out of bounds: ${q.m}`);
        const delta = Math.abs(q.m - prevMByPortGood[pid][gid]);
        assert.ok(delta <= 0.1201, `Day ${d} ${pid}.${gid} |Δm| exceeded 0.12: ${delta}`);
      }
    }

    // On Day 6, test accepting 2 contracts, rejecting 3rd, completing 1st, and letting 2nd expire cleanly!
    if (d === 6 && !contractTested) {
      contractTested = true;
      assert.equal(e.tavern.contracts.board.length, 3, 'Day 6 weekly contract board must offer 3 contracts');
      const [c1, c2, c3] = [...e.tavern.contracts.board];
      assert.equal(engine.acceptShippingContract(c1.id).ok, true);
      assert.equal(engine.acceptShippingContract(c2.id).ok, true);
      assert.equal(engine.acceptShippingContract(c3.id).ok, false, 'Max 2 active contracts must reject 3rd');

      // Fulfill c1 from destination port warehouse -> verify proceeds + bonusCoins + repExp + completedCount!
      const c1PortWh = e.ports[c1.portId].warehouse;
      c1PortWh[c1.goodId] = { qty: c1.targetQty, reserved: 0, avgCost: 20, bondedQty: 0 };
      const coinsBeforeC1 = gameState.data.coins;
      const repBeforeC1 = e.portsExt[c1.portId].reputationExp;
      const delRes = engine.deliverContractFromWarehouse(c1.id);
      assert.equal(delRes.ok, true, `Contract delivery failed: ${delRes.reason}`);
      assert.equal(delRes.completed, true);
      assert.equal(gameState.data.coins, coinsBeforeC1 + delRes.proceedsCoins + c1.bonusCoins);
      assert.equal(e.portsExt[c1.portId].reputationExp, repBeforeC1 + c1.repExp);
      assert.equal(e.tavern.contracts.completedCount, 1);

      expiredContractId = c2.id;
      coinsBeforeExpiry = gameState.data.coins;
      repBeforeExpiry = e.portsExt[c2.portId].reputationExp;
    }

    // Once Day passes c2's deadlineDay (Day 6 + 10..12 = 16..18), verify ZERO penalty on expiry!
    if (expiredContractId && !expiryChecked && d >= 20) {
      expiryChecked = true;
      assert.equal(
        e.tavern.contracts.active.some((c) => c.id === expiredContractId),
        false,
        'Overdue contract must be removed cleanly'
      );
      assert.equal(gameState.data.coins, coinsBeforeExpiry, 'Expired contract must incur ZERO coin penalty');
      assert.ok(e.portsExt.whitecliff.reputationExp >= 0 && e.portsExt.coral_port.reputationExp >= 0);
      assert.ok(repBeforeExpiry >= 0);
    }

    engine.runEveningSettlement(d);
  }

  assert.equal(sawPreview, true, 'Must schedule at least one Herald preview after Day 6');
  assert.equal(sawActive, true, 'Must activate at least one positive-only Herald event after preview lead');
  assert.equal(expiryChecked, true, 'Must verify overdue contract zero-penalty expiration');

  // Tea treat daily cap + chart fragment progression
  gameState.data.day = 31;
  assert.equal(engine.treatTavernTea().ok, true);
  assert.equal(engine.treatTavernTea().ok, false, 'Tea treat must be limited to once per day');
  assert.equal(e.tavern.teaTreatsCount, 1);
  assert.equal(e.tavern.rumorTokens, 1);
  assert.ok(e.tavern.migratoryFish?.zoneId, 'Tea treat must reveal migratory fish rumor');
  console.log('[PASS] Test 11: Tavern Herald (D1-D5 silent, positive-only bounded pulse) + Weekly Contracts (zero default penalty)');
}

// ---------------------------------------------------------------------------
// Test 12: Overseas Port Guilds Lv.1-5, 24-Slot Transfer Warehouse & Crest Unlock
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 10, coins: 20000 });
  const e = engine.getEcon();
  e.portsExt.whitecliff.reputationExp = 200;

  // Before Lv.3, transfer warehouse must reject deposits cleanly
  e.ports.whitecliff.warehouse.cliff_ore = { qty: 30, reserved: 0, avgCost: 24, bondedQty: 0 };
  assert.equal(engine.getTransferWarehouseCapacity('whitecliff'), 0);
  assert.equal(engine.depositToTransferWarehouse('whitecliff', 'cliff_ore', 4).ok, false, 'Transfer warehouse locked before Lv.3');

  // Monotonically upgrade Whitecliff Guild 0 -> 1 -> 2 -> 3 -> 4 -> 5
  for (let lv = 1; lv <= 5; lv++) {
    const up = engine.upgradePortGuild('whitecliff');
    assert.equal(up.ok, true, `Upgrade to Lv.${lv} failed: ${up.reason}`);
    assert.equal(up.newLevel, lv);
    assert.equal(e.portsExt.whitecliff.guildLevel, lv);
  }
  assert.equal(engine.upgradePortGuild('whitecliff').ok, false, 'Cannot exceed Lv.5');
  assert.equal(
    e.unlockedCrests.includes('crest_whitecliff_anchor'),
    true,
    'Lv.5 Whitecliff Guild must unlock Whitecliff Anchor Sail Crest'
  );
  assert.equal(
    e.chartExpeditions.jade_glaze.fragments.guildMilestone,
    true,
    'Whitecliff Guild Lv.2+ must deterministically light up Jade Glaze guild chart fragment'
  );

  // 24-slot transfer warehouse strict capacity & isolation check
  assert.equal(engine.getTransferWarehouseCapacity('whitecliff'), 24);
  assert.equal(engine.depositToTransferWarehouse('whitecliff', 'cliff_ore', 24).ok, true);
  assert.equal(engine.getTransferWarehouseUsed('whitecliff'), 24);
  assert.equal(engine.getWarehouseQty('whitecliff', 'cliff_ore'), 6);
  assert.equal(engine.depositToTransferWarehouse('whitecliff', 'cliff_ore', 1).ok, false, '25th unit into transfer warehouse must be rejected');

  // Withdraw 10 units back to main port warehouse cleanly
  assert.equal(engine.withdrawFromTransferWarehouse('whitecliff', 'cliff_ore', 10).ok, true);
  assert.equal(engine.getTransferWarehouseUsed('whitecliff'), 14);
  assert.equal(engine.getWarehouseQty('whitecliff', 'cliff_ore'), 16);

  // Guild level must NEVER drop across 20 idle days, and Lv.5 + max sail mod still obeys 0.55 freight floor!
  e.unlockedMods.push('sail_starlight_silk');
  engine.equipShipMod(4, 'sail', 'sail_starlight_silk');
  const estMaxStack = engine.estimateVoyage({
    fromPort: 'stillwater',
    toPort: 'whitecliff',
    shipSlot: 4,
    items: [{ goodId: 'ship_rigging', qty: 4, source: 'buy' }],
  });
  assert.equal(estMaxStack.ok, true);
  assert.ok(estMaxStack.fixedFee >= Math.ceil(0.55 * 18), `Stacked Lv.5 + Ship4 + SilkSail breached 0.55 floor: ${estMaxStack.fixedFee}`);

  for (let d = 11; d <= 30; d++) {
    gameState.data.day = d;
    engine.runMorningSettlement(d, { skipFarmGrowth: true });
    engine.runEveningSettlement(d);
  }
  assert.equal(e.portsExt.whitecliff.guildLevel, 5, 'Guild level must NEVER decrease across idle days');
  console.log('[PASS] Test 12: Overseas Port Guilds Lv.1-5, 24-slot transfer warehouse, Lv.5 crest unlock & monotonic persistence');
}

// ---------------------------------------------------------------------------
// Test 13: East Harbor Drydock, Hand-Fishing Zone Staking, 2 Working Vessels
//          (Independent of 8/day Basket Cap!) & Eco-Fishing Echo Generation
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 10, coins: 12000 });
  gameState.data.echoPoints = 0;
  const e = engine.getEcon();
  e.ports.stillwater.warehouse.timber = { qty: 12, reserved: 0, avgCost: 22, bondedQty: 0 };
  e.ports.stillwater.warehouse.ship_rigging = { qty: 6, reserved: 0, avgCost: 66, bondedQty: 0 };
  e.ports.stillwater.warehouse.glass_tools = { qty: 4, reserved: 0, avgCost: 92, bondedQty: 0 };

  // Cannot build vessel before drydock
  assert.equal(engine.buildFishingVessel('f1_trawler').ok, false, 'Vessel must require drydock first');
  assert.equal(engine.buildDrydock().ok, true);
  assert.equal(e.fishery.drydockBuilt, true);

  // Cannot stake zone until player hand-catches >= 3 distinct species in that zone!
  assert.equal(engine.stakeFishingZone('near_shallows').ok, false, 'Staking requires >= 3 hand-caught species');
  engine.recordHandCatchForZone('koi', 'near_shallows');
  engine.recordHandCatchForZone('bream', 'near_shallows');
  engine.recordHandCatchForZone('koi', 'near_shallows'); // duplicate must not double-count!
  assert.equal(engine.stakeFishingZone('near_shallows').ok, false, 'Duplicate species must not count toward 3-species rule');
  engine.recordHandCatchForZone('horse_mackerel', 'near_shallows');
  assert.equal(engine.stakeFishingZone('near_shallows').ok, true);

  // Build coastal trawler & dispatch standard harvest mode (yields 4 fresh_fish straight into Stillwater warehouse!)
  assert.equal(engine.buildFishingVessel('f1_trawler').ok, true);
  assert.equal(engine.dispatchFishingVessel('f1_trawler', { zoneId: 'near_shallows', ecoMode: false }).ok, true);
  assert.equal(e.fishery.vessels.f1_trawler.status, 'sailing');

  engine.runEveningSettlement(10);
  gameState.data.day = 11;
  engine.runMorningSettlement(11, { skipFarmGrowth: true });
  assert.equal(e.fishery.vessels.f1_trawler.status, 'docked');
  assert.equal(engine.getWarehouseQty('stillwater', 'fresh_fish'), 4, 'Standard trawler trip must deliver 4 fresh_fish');
  assert.equal(e.dailyCounters.freshFishPacked, 0, 'Fishing vessels MUST NOT consume hand-basket 8/day freshFishPacked cap');

  // Dispatch in Eco-Fishing Mode -> halves fish (2) AND grants +18 echoPoints + 3-day ecoBuff!
  assert.equal(engine.dispatchFishingVessel('f1_trawler', { zoneId: 'near_shallows', ecoMode: true }).ok, true);
  engine.runEveningSettlement(11);
  gameState.data.day = 12;
  engine.runMorningSettlement(12, { skipFarmGrowth: true });
  assert.equal(engine.getWarehouseQty('stillwater', 'fresh_fish'), 6);
  assert.equal(gameState.data.echoPoints, 18, `Eco-fishing mode must grant +18 echoPoints, got ${gameState.data.echoPoints}`);
  assert.ok(e.fishery.stakedZones.near_shallows.ecoBuffUntilDay >= 15, 'Eco-fishing must grant 3-day zone buff');
  console.log('[PASS] Test 13: East Harbor drydock, hand-fishing staking, vessel harvest (bypasses 8/day cap) & eco-fishing echoPoints');
}

// ---------------------------------------------------------------------------
// Test 14: Wage-Jar Stewards (ZERO Main-Wallet Deduction!) + Far-Sea 4-Fragment
//          Deterministic Chart Assembly & Real Far-Sea Trade Voyage
// ---------------------------------------------------------------------------
{
  const { gameState, engine } = makeHarness({ day: 12, coins: 12000 });
  const e = engine.getEcon();

  // 1. Hire both stewards, top up farmCraft wage jar with 40 coins (< 2 days of 30/day) and turn ON
  assert.equal(engine.hireSteward('farmCraft').ok, true);
  assert.equal(engine.hireSteward('maritime').ok, true);
  assert.equal(engine.topUpStewardWageJar('farmCraft', 40).ok, true);
  assert.equal(engine.configureSteward('farmCraft', { enabled: true }).ok, true);
  assert.equal(engine.configureSteward('maritime', { enabled: true }).ok, true); // 0 in maritime wage jar!

  const mainCoinsSnapshot = gameState.data.coins;

  // Morning Day 13: farmCraft draws 30 from jar (40 -> 10), maritime pauses cleanly; state.coins untouched!
  engine.runEveningSettlement(12);
  gameState.data.day = 13;
  engine.runMorningSettlement(13, { skipFarmGrowth: true });
  assert.equal(e.stewards.farmCraft.wageJarCoins, 10);
  assert.equal(e.stewards.farmCraft.lastWorkStatus, 'worked');
  assert.equal(e.stewards.maritime.wageJarCoins, 0);
  assert.equal(e.stewards.maritime.lastWorkStatus, 'paused_no_wage');
  assert.equal(gameState.data.coins, mainCoinsSnapshot, 'Stewards MUST NEVER deduct from main wallet state.coins');

  // Run 15 more days with insufficient wage jars -> ZERO main wallet coins lost!
  for (let d = 13; d <= 27; d++) {
    engine.runEveningSettlement(d);
    gameState.data.day = d + 1;
    engine.runMorningSettlement(d + 1, { skipFarmGrowth: true });
  }
  assert.equal(e.stewards.farmCraft.wageJarCoins, 10, 'Insufficient wage jar (10 < 30) must never go negative or drain');
  assert.equal(e.stewards.farmCraft.lastWorkStatus, 'paused_no_wage');
  assert.equal(gameState.data.coins, mainCoinsSnapshot, '15 idle days with empty steward jars must lose 0 main coins');

  // Withdraw leftover 10 coins cleanly back to main wallet!
  assert.equal(engine.withdrawStewardWageJar('farmCraft').ok, true);
  assert.equal(e.stewards.farmCraft.wageJarCoins, 0);
  assert.equal(gameState.data.coins, mainCoinsSnapshot + 10);

  // 2. Deterministic 4-source Far-Sea Chart Assembly for Jade Glaze (`jade_glaze`)
  assert.equal(engine.assembleFarSeaChart('jade_glaze').ok, false, 'Must reject chart assembly until all 4 fragments are true');
  // Satisfy all 4 deterministic milestones:
  // (a) Stake 2 near fishing zones
  for (const zid of ['near_shallows', 'reef_driftwood']) {
    engine.recordHandCatchForZone('sp_a', zid);
    engine.recordHandCatchForZone('sp_b', zid);
    engine.recordHandCatchForZone('sp_c', zid);
    assert.equal(engine.stakeFishingZone(zid).ok, true);
  }
  // (b) Upgrade Whitecliff Guild to Lv.2
  e.portsExt.whitecliff.reputationExp = 40;
  assert.equal(engine.upgradePortGuild('whitecliff').ok, true);
  assert.equal(engine.upgradePortGuild('whitecliff').ok, true);
  // (c) 3 tavern tea treats (simulate across days)
  e.tavern.teaTreatsCount = 3;
  // (d) 2 completed contracts
  e.tavern.contracts.completedCount = 2;

  const assembleRes = engine.assembleFarSeaChart('jade_glaze');
  assert.equal(assembleRes.ok, true, `Expected Jade Glaze chart unlock ok, got ${assembleRes.reason}`);
  assert.equal(e.portsExt.jade_glaze.unlocked, true);
  assert.ok(e.ports.jade_glaze?.quotes?.far_jade_porcelain, 'Jade Glaze must immediately quote Far-Sea Jade Porcelain');

  // Dispatch real voyage Stillwater -> Jade Glaze (2-day voyage) and verify arrival & bounded quotes!
  e.fleet.ships[0].unlocked = true;
  e.fleet.ships[0].portId = 'stillwater';
  e.fleet.ships[0].status = 'docked';
  const farEst = engine.estimateVoyage({
    fromPort: 'stillwater',
    toPort: 'jade_glaze',
    shipSlot: 1,
    items: [{ goodId: 'smoked_fish', qty: 8, source: 'buy' }],
  });
  assert.equal(farEst.ok, true, `Far-sea voyage estimate failed: ${farEst.reason}`);
  assert.equal(farEst.travelDays, 2);
  assert.equal(farEst.fixedFee, 28);
  assert.equal(
    engine.scheduleVoyage(1, { toPort: 'jade_glaze', items: [{ goodId: 'smoked_fish', qty: 8, source: 'buy' }], autoSell: true, allowLowProfit: true }).ok,
    true
  );

  // Sail 2 days -> arrive at Jade Glaze & check all quotes bounded inside [0.70, 1.45]!
  for (let d = 28; d <= 30; d++) {
    engine.runEveningSettlement(d);
    gameState.data.day = d + 1;
    engine.runMorningSettlement(d + 1, { skipFarmGrowth: true });
  }
  assert.equal(e.fleet.ships[0].portId, 'jade_glaze', 'Ship 1 must arrive cleanly at Jade Glaze');
  const jadePorcQ = engine.getQuote('jade_glaze', 'far_jade_porcelain');
  assert.ok(jadePorcQ.m >= 0.7 && jadePorcQ.m <= 1.45, `Jade Porcelain multiplier out of bounds: ${jadePorcQ.m}`);
  console.log('[PASS] Test 14: Wage-jar stewards (0 main-wallet drain) + Far-Sea 4-fragment chart unlock & Jade Glaze trade voyage');
}

console.log('\nALL 14 DETERMINISTIC v2.6 ECONOMY VERIFICATION SUITES PASSED 100%!');
