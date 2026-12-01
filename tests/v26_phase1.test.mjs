import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventBus } from '../src/core/eventBus.js';
import { createGameState, CURRENT_SAVE_VERSION } from '../src/core/gameState.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { computeEffectiveFreight, computeFreshnessBonus } from '../src/economy/core/voyageEstimator.js';
import { FREIGHT_FLOOR_RATIO, FRESHNESS_BONUS_CAP } from '../src/economy/config/expansionConfig.js';
import { GOODS_BY_ID } from '../src/data/economyCatalog.js';

function makePhase1Env({ day = 6, coins = 3000 } = {}) {
  let persisted = null;
  globalThis.window = {
    localStorage: {
      getItem: () => persisted,
      setItem: (_, v) => {
        persisted = v;
      },
    },
    setTimeout: () => 1,
  };
  const eventBus = createEventBus();
  const gameState = createGameState(eventBus);
  gameState.data.day = day;
  gameState.data.coins = coins;
  const economy = createEconomyEngine({ gameState, eventBus });
  economy.initializeOnBoot();
  return { gameState, economy };
}

test('v2.6 Phase 1: hard 0.55 freight floor & <= +7% freshness cap hold under maximum stacked modifiers', () => {
  // Slot 1 baseline with no mods & sunny weather -> exact 100% baseFreight
  assert.equal(
    computeEffectiveFreight({ baseFreight: 24, shipSlot: 1, mods: null, weatherMultiplier: 1.0, guildLevel: 0 }),
    24
  );

  // Max stack: Slot 4 (-15%) + Starlight Silk Sail (-28%) + Lv.5 Guild (-10%) + Breezy Clear (0.75x) + Shock Rack (2 heavy items -8)
  const base = 24;
  const floor = Math.ceil(FREIGHT_FLOOR_RATIO * base);
  const stacked = computeEffectiveFreight({
    baseFreight: base,
    shipSlot: 4,
    mods: { sailModId: 'sail_starlight_silk', holdModId: 'hold_shock_rack' },
    weatherMultiplier: 0.75,
    guildLevel: 5,
    heavyItemUnits: 5,
  });
  assert.equal(stacked, floor, `Stacked freight must never drop below floor ${floor}, got ${stacked}`);

  // Freshness bonus strictly capped at 7% and only applies to F/K categories (never M/L/R!)
  const fresh = computeFreshnessBonus({
    items: [
      { goodId: 'artisan_bread', qty: 4 },
      { goodId: 'ship_rigging', qty: 2 },
    ],
    destGrossByItem: { artisan_bread: 400, ship_rigging: 400 },
    shipSlot: 4, // +3%
    mods: { holdModId: 'hold_ice_box' }, // +5% -> raw 8% clamped to 7%
    goodsById: GOODS_BY_ID,
  });
  assert.equal(fresh.rate, FRESHNESS_BONUS_CAP);
  assert.equal(fresh.bonusCoins, Math.floor(400 * 0.07));
});

test('v2.6 Phase 1: craft & equip 3-slot ship mods, wake-net passive fish & restock keepInWarehouse', () => {
  assert.equal(CURRENT_SAVE_VERSION, 9);
  const { gameState, economy } = makePhase1Env({ day: 6, coins: 3500 });
  const e = economy.getEcon();
  e.fleet.ships[1].unlocked = true;
  e.fleet.ships[1].portId = 'whitecliff';
  e.fleet.ships[1].status = 'docked';

  // Stock materials to craft sail_linen_spinnaker & hold_wake_net
  const swWh = e.ports.stillwater.warehouse;
  swWh.ship_rigging = { qty: 6, reserved: 0, avgCost: 65, bondedQty: 0 };
  swWh.hemp_fiber = { qty: 4, reserved: 0, avgCost: 22, bondedQty: 0 };

  assert.equal(economy.craftShipMod('sail_linen_spinnaker').ok, true);
  assert.equal(economy.craftShipMod('hold_wake_net').ok, true);
  assert.equal(economy.equipShipMod(2, 'sail', 'sail_linen_spinnaker').ok, true);
  assert.equal(economy.equipShipMod(2, 'hold', 'hold_wake_net').ok, true);
  assert.equal(economy.equipShipMod(2, 'crest', 'crest_stillwater_wave').ok, true);

  // Configure Ship 2 to restock cliff_ore from Whitecliff -> Stillwater and keepInWarehouse = true!
  economy.configureShipAutoRoute(2, {
    enabled: true,
    portA: 'stillwater',
    portB: 'whitecliff',
    legA2B: { mode: 'warehouse_first', whitelist: [] },
    legB2A: { mode: 'restock', whitelist: ['cliff_ore'], keepInWarehouse: true },
    minNetProfit: 10,
    cashReserve: 200,
  });

  const preview = economy.estimateRoundTrip(2);
  assert.equal(preview.ok, true);

  // Run Day 6 evening -> Ship 2 auto-dispatches from Whitecliff to Stillwater carrying cliff_ore
  economy.runEveningSettlement(6);
  assert.equal(e.fleet.ships[1].status, 'sailing');
  assert.equal(e.fleet.ships[1].voyage.autoSell, false, 'keepInWarehouse restock must not auto-sell on arrival');

  // Arrive Day 7 morning -> cliff_ore stays in Stillwater warehouse + wake net deposits +1 fresh_fish!
  gameState.data.day = 7;
  economy.runMorningSettlement(7, { skipFarmGrowth: true });
  assert.equal(e.fleet.ships[1].status, 'docked');
  assert.equal(e.fleet.ships[1].portId, 'stillwater');
  assert.ok(economy.getWarehouseQty('stillwater', 'cliff_ore') >= 1, 'Restocked cliff_ore must stay in Stillwater warehouse');
  assert.ok(economy.getWarehouseQty('stillwater', 'fresh_fish') >= 1, 'Wake net hold mod must yield +1 fresh_fish on arrival');
});
