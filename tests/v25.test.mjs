import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventBus } from '../src/core/eventBus.js';
import { createGameState, CURRENT_SAVE_VERSION } from '../src/core/gameState.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { createFarmSystem } from '../src/systems/farmSystem.js';
import {
  createHomeDecorSystem,
  snapToHomeGrid,
} from '../src/systems/homeDecorSystem.js';
import { FISH_SPECIES } from '../src/fishCatalog.js';
import { SPECIES_ECOLOGY, getSpeciesEcology } from '../src/data/speciesEcology.js';
import { DELIVERED_FISH_ICONS, FESTIVAL_BADGE_ICONS } from '../src/core/assetRegistry.js';
import { DEX_MILESTONES } from '../src/data/milestones.js';
import {
  SUNROOM_UPGRADE_SPEC,
  HOME_FURNITURE_CATALOG,
  HOME_RED_ZONES,
} from '../src/data/homeDecorCatalog.js';
import { OUTER_REEF_SPECS, DRIFTWOOD_BOTTLE_STORIES } from '../src/data/outerReefsCatalog.js';

function makeV25Env({ day = 1, coins = 600, saved = null } = {}) {
  let persisted = saved ? JSON.stringify(saved) : null;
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
  if (!saved) {
    gameState.data.day = day;
    gameState.data.coins = coins;
  }
  const farm = createFarmSystem({ gameState, eventBus, adapters: {} });
  const economy = createEconomyEngine({ gameState, eventBus, farmSystem: farm });
  economy.initializeOnBoot();
  let syncCalls = 0;
  const homeDecor = createHomeDecorSystem({
    gameState,
    eventBus,
    economyEngine: economy,
    adapters: {
      syncHomeVisuals: () => {
        syncCalls += 1;
      },
    },
  });
  return {
    eventBus,
    gameState,
    farm,
    economy,
    homeDecor,
    getSyncCalls: () => syncCalls,
    getPersisted: () => JSON.parse(persisted || '{}'),
  };
}

test('35-fish full archipelago ecosystem, ecology database, Codex icons & dex_30/dex_35 milestones', () => {
  assert.equal(FISH_SPECIES.length, 35, 'Must have 35 distinct marine & freshwater species');
  const ids = new Set(FISH_SPECIES.map((s) => s.id));
  assert.equal(ids.size, 35, 'All 35 species IDs must be unique');

  const new10 = [
    'sakura_sea_bream',
    'ocean_sunfish',
    'giant_manta',
    'golden_autumn_salmon',
    'frost_sea_angel',
    'driftwood_seahorse',
    'quartz_nautilus',
    'pearl_butterflyfish',
    'starlight_jellyfish',
    'imperial_king_crab',
  ];
  for (const id of new10) {
    assert.ok(ids.has(id), `Missing species ${id} in FISH_SPECIES`);
    assert.ok(SPECIES_ECOLOGY[id], `Missing ecology record for ${id}`);
    assert.ok(DELIVERED_FISH_ICONS.has(id), `Missing delivered icon flag for ${id}`);
    const eco = getSpeciesEcology(id);
    assert.ok(eco.scienceFact.length >= 12, `Science fact too short for ${id}`);
  }
  assert.equal(DELIVERED_FISH_ICONS.size, 35);

  const badgeKeys = Object.keys(FESTIVAL_BADGE_ICONS);
  assert.equal(badgeKeys.length, 4, 'All 4 seasonal festival enamel badges must be registered');
  assert.ok(DEX_MILESTONES.some((m) => m.id === 'dex_30' && m.target === 30));
  assert.ok(DEX_MILESTONES.some((m) => m.id === 'dex_35' && m.target === 35));
});

test('Home decor 0.25m snapping, 16-piece shop, strict red-zone defense, solid overlap rejection & rug stacking', () => {
  const { gameState, homeDecor } = makeV25Env({ coins: 800 });
  assert.equal(HOME_FURNITURE_CATALOG.length, 16);
  assert.equal(snapToHomeGrid(0.37), 0.25);
  assert.equal(snapToHomeGrid(0.38), 0.5);

  // Starter items exist & pre-placed items never violate red zones
  const h = homeDecor.getHome();
  assert.ok(h.placedFurniture.length >= 2);
  assert.equal(homeDecor.getAquariumCapacity(), 6);

  // Buy a rattan chair & nautical globe
  const boughtChair = homeDecor.buyFurniture('furn_rattan_chair');
  assert.equal(boughtChair.ok, true);
  const boughtRug = homeDecor.buyFurniture('furn_sea_rug');
  assert.equal(boughtRug.ok, true);

  // Red-zone rejection (doorway, bed, aquarium, kitchen, side_cab)
  for (const rz of HOME_RED_ZONES) {
    const cx = (rz.minX + rz.maxX) * 0.5;
    const cz = (rz.minZ + rz.maxZ) * 0.5;
    const blocked = homeDecor.validatePlacement('furn_rattan_chair', cx, cz, 0);
    assert.equal(blocked.ok, false, `Must reject placement inside red zone ${rz.id}`);
  }

  // Sunroom wing rejected before Tier-2 upgrade
  const beforeUpgrade = homeDecor.placeFurniture('furn_rattan_chair', 3.25, 0.0, 0);
  assert.equal(beforeUpgrade.ok, false, 'East sunroom wing must stay locked before upgrade');

  // Clear open floor spot works & snaps to 0.25m
  const clearPlace = homeDecor.placeFurniture('furn_rattan_chair', 0.48, -0.24, 0);
  assert.equal(clearPlace.ok, true);
  assert.equal(clearPlace.record.x, 0.5);
  assert.equal(clearPlace.record.z, -0.25);

  // Solid-on-solid overlap rejected
  const buyChair2 = homeDecor.buyFurniture('furn_rattan_chair');
  assert.equal(buyChair2.ok, true);
  const overlap = homeDecor.placeFurniture('furn_rattan_chair', 0.5, -0.25, 0);
  assert.equal(overlap.ok, false, 'Solid furniture cannot overlap another solid furniture');

  // Walkable rug CAN be placed underneath solid furniture!
  const rugUnder = homeDecor.placeFurniture('furn_sea_rug', 0.5, -0.25, 0);
  assert.equal(rugUnder.ok, true, 'Walkable rug must be allowed under solid furniture');

  // Rotate & remove
  const rot = homeDecor.rotateFurniture(clearPlace.record.uid);
  assert.equal(rot.ok, true);
  assert.equal(rot.record.rot, 1);

  const rem = homeDecor.removeFurniture(clearPlace.record.uid);
  assert.equal(rem.ok, true);
  assert.ok(gameState.data.home.placedFurniture.every((p) => p.uid !== clearPlace.record.uid));
});

test('Tier-2 Sea-View Glass Sunroom atomic upgrade, aquarium cap 6 -> 10 & winter-immune greenhouse pots', () => {
  const { gameState, economy, homeDecor, eventBus } = makeV25Env({ coins: 600, day: 95 }); // Winter day 95!
  // Without materials in warehouse -> rejected atomically (coins unchanged!)
  const failMat = homeDecor.upgradeSunroom();
  assert.equal(failMat.ok, false);
  assert.equal(gameState.data.coins, 600);

  // Stock required timber x4 and glass_tools x2 in stillwater warehouse
  const wh = economy.getEcon().ports.stillwater.warehouse;
  wh.timber = { qty: 5, avgCost: 20, bondedQty: 0 };
  wh.glass_tools = { qty: 3, avgCost: 60, bondedQty: 0 };

  const up = homeDecor.upgradeSunroom();
  assert.equal(up.ok, true);
  assert.equal(gameState.data.coins, 600 - SUNROOM_UPGRADE_SPEC.coins);
  assert.equal(wh.timber.qty, 1);
  assert.equal(wh.glass_tools.qty, 1);
  assert.equal(homeDecor.getAquariumCapacity(), 10);
  assert.equal(gameState.getMaxAquariumFish(), 10);

  // Now east sunroom wing accepts furniture placement!
  const buyPlant = homeDecor.buyFurniture('furn_monstera_pot');
  assert.equal(buyPlant.ok, true);
  const inSunroom = homeDecor.placeFurniture('furn_monstera_pot', 3.25, 0.0, 0);
  assert.equal(inSunroom.ok, true, 'Sunroom wing must accept placement once upgraded');

  // Dynamic aquarium cap strictly enforces 10 after upgrade (was 6 before)
  for (let i = 0; i < 8; i++) {
    gameState.addFishToInventory({ speciesId: 'sakura_sea_bream', lengthCm: 32, grade: '普通', price: 40 });
  }
  const initialAq = gameState.data.aquariumFish.length; // 3 starters
  let moved = 0;
  for (const item of [...gameState.data.inventory]) {
    if (gameState.moveFishToAquarium(item.uid)) moved++;
  }
  assert.equal(initialAq + moved, 10, 'Aquarium must hold exactly 10 fish after Sunroom upgrade');

  // Greenhouse pot grows warm-season tomato at full 2-day speed even in Winter!
  gameState.addStackItem('seed_tomato', 2);
  const p0 = homeDecor.plantGreenhousePot(0, 'tomato'); // growDays = 2, auto-watered on day 1
  assert.equal(p0.ok, true);
  eventBus.emit('day:started', { day: 96, fromSleep: true });
  homeDecor.waterGreenhousePot(0);
  eventBus.emit('day:started', { day: 97, fromSleep: true });
  const harv = homeDecor.harvestGreenhousePot(0);
  assert.equal(harv.ok, true, 'Greenhouse pot must ripen tomato in 2 nights even in Winter');
  assert.ok(gameState.getStackCount('crop_tomato') >= 4);
});

test('Outer Three Reefs daily idempotent foraging, warehouse deposit & Driftwood Bottle story collection', () => {
  const { gameState, economy } = makeV25Env({ coins: 100, day: 12 });
  assert.equal(OUTER_REEF_SPECS.length, 3);
  assert.equal(DRIFTWOOD_BOTTLE_STORIES.length, 8);

  const [driftwood, quartz, pearl] = OUTER_REEF_SPECS;

  // Driftwood reef -> +1 timber in stillwater warehouse, +28 coins, bottle story #0
  const r1 = gameState.claimReefForage(driftwood, economy);
  assert.equal(r1.ok, true);
  assert.equal(r1.coinsAwarded, 28);
  assert.equal(r1.goodsAwarded.timber, 1);
  assert.equal(r1.bottleStory, DRIFTWOOD_BOTTLE_STORIES[0]);
  assert.equal(economy.getEcon().ports.stillwater.warehouse.timber.qty >= 1, true);

  // Re-collecting same day is idempotent & rejected
  const dup = gameState.claimReefForage(driftwood, economy);
  assert.equal(dup.ok, false);
  assert.equal(dup.alreadyCollected, true);

  // Quartz reef -> +1 cliff_ore, +1 sea_salt, +32 coins
  const r2 = gameState.claimReefForage(quartz, economy);
  assert.equal(r2.ok, true);
  assert.equal(r2.goodsAwarded.cliff_ore, 1);
  assert.equal(r2.goodsAwarded.sea_salt, 1);

  // Pearl reef -> +1 seed_moonberry, +15 echo, +42 coins
  const r3 = gameState.claimReefForage(pearl, economy);
  assert.equal(r3.ok, true);
  assert.equal(r3.echoAwarded, 15);
  assert.ok(gameState.getStackCount('seed_moonberry') >= 1);

  // Advancing calendar day resets daily reef forage while preserving collected bottles & unlocking bottle #1!
  gameState.advanceCalendarDay('morning', 420);
  const rNext = gameState.claimReefForage(driftwood, economy);
  assert.equal(rNext.ok, true);
  assert.equal(rNext.bottleStory, DRIFTWOOD_BOTTLE_STORIES[1]);
  assert.deepEqual(gameState.data.reefs.bottlesFound, [0, 1]);
});

test('Schema v7 -> v8 lossless migration preserves coins, dex, economy & initializes home + reefs cleanly', () => {
  const v7Save = {
    version: 7,
    day: 28,
    coins: 912,
    echoPoints: 45,
    fishDex: { stillwater_koi: { caughtCount: 4, maxLengthCm: 55, bestGrade: '王冠' } },
    festivals: { claimedBadges: ['festival_spring_sakura'], participatedDays: { d28_festival_spring_sakura: true } },
    home: { tier: 1, aquariumCapacity: 10, furniture: [] },
  };
  const { gameState } = makeV25Env({ saved: v7Save });
  assert.equal(gameState.data.version, CURRENT_SAVE_VERSION);
  assert.equal(CURRENT_SAVE_VERSION, 8);
  assert.equal(gameState.data.coins, 912);
  assert.equal(gameState.data.fishDex.stillwater_koi.caughtCount, 4);
  assert.deepEqual(gameState.data.festivals.claimedBadges, ['festival_spring_sakura']);
  assert.equal(gameState.data.home.sunroomBuilt, false);
  assert.ok(Object.keys(gameState.data.home.ownedFurniture).length >= 4);
  assert.equal(gameState.data.home.greenhousePots.length, 2);
  assert.equal(gameState.data.reefs.forageDay, 28);
  assert.deepEqual(gameState.data.reefs.collectedIds, []);
});
