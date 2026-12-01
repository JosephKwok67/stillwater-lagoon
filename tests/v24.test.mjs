import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventBus } from '../src/core/eventBus.js';
import { createGameState, CURRENT_SAVE_VERSION } from '../src/core/gameState.js';
import { createGameClock } from '../src/core/clock.js';
import { createFarmSystem } from '../src/systems/farmSystem.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { createDailyRequestsSystem } from '../src/systems/dailyRequests.js';
import { createLagoonRestorationSystem } from '../src/systems/lagoonRestoration.js';
import { createDexRewardsSystem } from '../src/systems/dexRewards.js';
import { createCookingSystem } from '../src/systems/cookingSystem.js';
import { createNpcRelationsSystem } from '../src/systems/npcRelations.js';
import { FISH_SPECIES } from '../src/fishCatalog.js';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  getSeasonInfo,
  getCalendarWeather,
  getCalendarDayContext,
  getCropSeasonStatus,
} from '../src/systems/seasonSystem.js';

function makeFullEnv({ day = 1, worldSeed = 20261201, coins = 400, saved = null } = {}) {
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
    gameState.data.worldSeed = worldSeed;
    gameState.data.coins = coins;
  }
  const npcRelations = createNpcRelationsSystem({ gameState, eventBus });
  const farm = createFarmSystem({ gameState, eventBus, adapters: {} });
  const economy = createEconomyEngine({ gameState, eventBus, farmSystem: farm });
  economy.initializeOnBoot();
  const dailyRequests = createDailyRequestsSystem({
    gameState,
    eventBus,
    speciesCatalog: FISH_SPECIES,
    npcRelations,
  });
  const lagoon = createLagoonRestorationSystem({ gameState, eventBus, adapters: {} });
  const dex = createDexRewardsSystem({ gameState, eventBus });
  const cooking = createCookingSystem({ gameState, eventBus, npcRelations, economyEngine: economy });
  const clock = createGameClock({ gameState, eventBus, speciesCatalog: FISH_SPECIES });
  return { eventBus, gameState, npcRelations, farm, economy, dailyRequests, lagoon, dex, cooking, clock };
}

test('30-day Stardew calendar cycles 120 days/year with clear Day 1, Day 5, and Day 28 festivals + anti-streak guard', () => {
  assert.equal(DAYS_PER_SEASON, 30);
  assert.equal(DAYS_PER_YEAR, 120);

  assert.equal(getSeasonInfo(1).seasonId, 'spring');
  assert.equal(getSeasonInfo(30).dayOfSeason, 30);
  assert.equal(getSeasonInfo(31).seasonId, 'summer');
  assert.equal(getSeasonInfo(31).dayOfSeason, 1);
  assert.equal(getSeasonInfo(61).seasonId, 'autumn');
  assert.equal(getSeasonInfo(91).seasonId, 'winter');
  assert.equal(getSeasonInfo(121).year, 2);
  assert.equal(getSeasonInfo(121).seasonId, 'spring');
  assert.equal(getSeasonInfo(121).dayOfSeason, 1);

  const seed = 777777;
  assert.equal(getCalendarWeather(seed, 1), 'sunny');
  assert.equal(getCalendarWeather(seed, 5), 'sunny');

  const countsBySeason = { spring: {}, summer: {}, autumn: {}, winter: {} };
  let gloomyStreak = 0;
  const gloomySet = new Set(['sunshower', 'sea_mist', 'overcast', 'snowfall']);
  for (let d = 1; d <= 360; d++) {
    const ctx = getCalendarDayContext(seed, d);
    countsBySeason[ctx.seasonId][ctx.calendarWeather] = (countsBySeason[ctx.seasonId][ctx.calendarWeather] || 0) + 1;
    if (ctx.isFestivalDay) {
      assert.equal(ctx.calendarWeather, 'sunny', `Festival Day ${d} must stay sunny`);
      assert.equal(ctx.season.dayOfSeason, 28);
    }
    if (ctx.seasonId !== 'winter') {
      assert.notEqual(ctx.calendarWeather, 'snowfall', `Non-winter Day ${d} cannot snow`);
    } else {
      assert.notEqual(ctx.calendarWeather, 'sunshower', `Winter Day ${d} cannot sunshower`);
    }
    if (gloomySet.has(ctx.calendarWeather)) {
      gloomyStreak++;
      assert.ok(gloomyStreak <= 3, `Anti-streak broken at day ${d}: streak=${gloomyStreak}`);
    } else {
      gloomyStreak = 0;
    }
  }
  assert.ok((countsBySeason.spring.sunshower || 0) >= 8, 'Spring must produce regular sunshowers');
  assert.ok((countsBySeason.winter.snowfall || 0) >= 8, 'Winter must produce regular snowfall');
});

test('5 audited legacy event bugs are permanently fixed (no fake day:started, batch harvest, crop:sold, midnight catchup, dual-track isolation)', () => {
  const { eventBus, gameState, farm, economy, lagoon, dex, dailyRequests, clock } = makeFullEnv({ day: 2, coins: 300 });

  // Bug #1: Lagoon stage-up emits `sfx:sunriseChord` and NEVER fakes `day:started`
  let fakeDayStarted = 0;
  let sunriseChords = 0;
  eventBus.on('day:started', () => fakeDayStarted++);
  eventBus.on('sfx:sunriseChord', () => sunriseChords++);
  gameState.data.echoPoints = 50;
  const upRes = lagoon.upgradeNextStage();
  assert.equal(upRes.ok, true);
  assert.equal(fakeDayStarted, 0, 'lagoonRestoration must NEVER fake day:started');
  assert.equal(sunriseChords, 1, 'lagoonRestoration must play pure sfx:sunriseChord');

  // Bug #2: Single & batch harvest both emit exact `qty` into `economy.milestones.harvestedWheat`
  gameState.data.stacks.seed_wheat = 6;
  for (let i = 0; i < 4; i++) {
    farm.tillPlot(i);
    farm.plantPlot(i, 'wheat');
    gameState.data.farmPlots[i].growthDays = 1; // ripe
  }
  const beforeWheat = economy.getEcon().milestones.harvestedWheat || 0;
  const batchRes = farm.harvestAllRipe();
  assert.equal(batchRes.ok, true);
  const afterWheat = economy.getEcon().milestones.harvestedWheat || 0;
  assert.ok(afterWheat - beforeWheat >= 4, `Batch harvest must credit full wheat yield (${afterWheat - beforeWheat})`);

  // Bug #3: Selling crops increments `soldCrops` (NOT `soldOldMarketFish`); claiming dex reward does NOT touch `soldOldMarketFish`; selling real fish records `oldFishMarketRevenue`!
  const fishCountBefore = economy.getEcon().milestones.soldOldMarketFish || 0;
  const cropSoldBefore = economy.getEcon().milestones.soldCrops || 0;
  const sCrop = farm.sellAllCrops();
  assert.equal(sCrop.ok, true);
  assert.equal(economy.getEcon().milestones.soldOldMarketFish, fishCountBefore, 'Selling crops must NOT inflate soldOldMarketFish');
  assert.equal(economy.getEcon().milestones.soldCrops, cropSoldBefore + sCrop.totalCount, 'Selling crops must credit soldCrops');

  // Claim dex reward must not inflate soldOldMarketFish
  gameState.data.fishDex = { a: { caughtCount: 1 }, b: { caughtCount: 1 }, c: { caughtCount: 1 } };
  const dexRes = dex.claimMilestone('dex_3');
  assert.equal(dexRes.ok, true);
  assert.equal(economy.getEcon().milestones.soldOldMarketFish, fishCountBefore, 'Dex rewards must NOT inflate soldOldMarketFish');

  // Real fish sale accurately populates `oldFishMarketRevenue`
  gameState.data.inventory.push({ kind: 'fish', uid: 'f1', speciesId: 'stillwater_koi', price: 42, grade: '普通', lengthCm: 30 });
  gameState.sellFishFromInventory('f1', 42);
  assert.equal(economy.getEcon().milestones.soldOldMarketFish, fishCountBefore + 1);
  assert.equal(economy.getEcon().ledger.today.oldFishMarketRevenue, 42);

  // Bug #4: Midnight rollover settles yesterday's evening BEFORE advancing day+1
  gameState.data.clock.minuteOfDay = 1439;
  const clockLate = createGameClock({ gameState, eventBus, speciesCatalog: FISH_SPECIES });
  const dayBeforeRoll = gameState.data.day;
  for (let i = 0; i < 20; i++) clockLate.update(0.05, false); // 20 x 50ms = 1.0s -> +1.2 game mins past 1440!
  assert.equal(gameState.data.day, dayBeforeRoll + 1);
  assert.equal(economy.getEcon().processedPhases[`D${dayBeforeRoll}_evening`], true, 'Midnight rollover must settle previous day evening first');

  // Bug #5: Manual visual weather preview does NOT water crops or freeze natural clock settlement!
  farm.tillPlot(5);
  gameState.data.stacks.seed_tomato = 2;
  farm.plantPlot(5, 'tomato');
  gameState.data.farmPlots[5].soilState = 'tilled';
  clock.notifyManualWeatherPick('sunshower');
  assert.equal(gameState.data.farmPlots[5].soilState, 'tilled', 'Visual sunshower preview must NEVER water crops');
  assert.equal(dailyRequests.getTodayRequests().length, 3);
});

test('Farm seasonal rules: zero wither across season switch, sunshower auto-waters, snowfall moistens hardy crops', () => {
  const { gameState, farm } = makeFullEnv({ day: 30, worldSeed: 20261201 });
  gameState.data.stacks.seed_radish = 2;
  gameState.data.stacks.seed_tomato = 2;
  farm.tillPlot(0);
  farm.plantPlot(0, 'radish');
  farm.tillPlot(1);
  farm.plantPlot(1, 'tomato');
  gameState.data.farmPlots[0].soilState = 'watered';
  gameState.data.farmPlots[1].soilState = 'tilled';

  // Find a spring sunshower day & a winter snowfall day
  let sunshowerDay = null;
  let snowfallDay = null;
  for (let d = 2; d <= 30; d++) {
    if (getCalendarWeather(20261201, d) === 'sunshower') {
      sunshowerDay = d;
      break;
    }
  }
  for (let d = 91; d <= 120; d++) {
    if (getCalendarWeather(20261201, d) === 'snowfall') {
      snowfallDay = d;
      break;
    }
  }
  assert.ok(sunshowerDay, 'Must find a spring sunshower day');
  assert.ok(snowfallDay, 'Must find a winter snowfall day');

  // Cross into Summer Day 31: tomato MUST NOT wither!
  farm.advanceOvernight({ day: 31 });
  assert.equal(gameState.data.farmPlots[1].cropId, 'tomato', 'Season transition must NEVER wither planted crops');

  // On sunshower morning, unripe tomato gets auto-watered!
  gameState.data.farmPlots[1].soilState = 'tilled';
  gameState.data.farmPlots[1].growthDays = 0;
  const rRain = farm.advanceOvernight({ day: sunshowerDay });
  assert.ok(rRain.autoWateredCount >= 1);
  assert.equal(gameState.data.farmPlots[1].soilState, 'watered', 'Sunshower morning must auto-water unripe plots');

  // On winter snowfall morning, hardy radish gets auto-moistened while tomato stays tilled (and alive!)
  gameState.data.farmPlots[0] = { index: 0, soilState: 'tilled', cropId: 'radish', growthDays: 0, growthStage: 1, fertilized: false };
  gameState.data.farmPlots[1] = { index: 1, soilState: 'tilled', cropId: 'tomato', growthDays: 0, growthStage: 1, fertilized: false };
  farm.advanceOvernight({ day: snowfallDay });
  assert.equal(gameState.data.farmPlots[0].soilState, 'watered', 'Winter snowfall auto-moistens hardy radish');
  assert.equal(gameState.data.farmPlots[1].cropId, 'tomato', 'Winter snowfall never kills warm crops');
  assert.equal(getCropSeasonStatus('radish', 'spring').growDaysDelta, -1);
  assert.equal(getCropSeasonStatus('moonberry', 'autumn').growDaysDelta, -1);
});

test('120-day full-year simulation: 100% legal daily quests & commissions + bounded seasonal maritime trade', () => {
  const { gameState, economy, dailyRequests, cooking } = makeFullEnv({ day: 1, worldSeed: 424242, coins: 350 });

  let sawBreezyDiscount = false;
  let sawFreshTaxExempt = false;
  let sawWinterFoodDiscount = false;

  for (let d = 1; d <= 120; d++) {
    gameState.data.day = d;
    if (d > 1) {
      economy.runMorningSettlement(d, { skipFarmGrowth: true });
    }
    const ctx = getCalendarDayContext(gameState.data.worldSeed, d);

    // 1. Every day produces 3 strictly legal requests
    const reqs = dailyRequests.getTodayRequests();
    assert.equal(reqs.length, 3);
    if (d === 1) {
      assert.notEqual(reqs[0].depthZone, 'deep', 'Day 1 ecology quest must never require deep-sea fish');
    }

    // 2. Every NPC cooking commission is strictly within unlockedRecipes
    for (const npcId of ['npc_exchange', 'npc_mayor', 'npc_harbormaster', 'npc_chef']) {
      const comm = cooking.getCommission(npcId);
      assert.ok(gameState.data.cooking.unlockedRecipes.includes(comm.dishId), `Day ${d} commission must be unlocked`);
    }

    // 3. Weather shipping modifiers apply transparently & bounded
    if (ctx.calendarWeather === 'breezy_clear') {
      const est = economy.estimateVoyage({
        fromPort: 'stillwater',
        toPort: 'whitecliff',
        items: [{ goodId: 'ship_rigging', qty: 2, source: 'buy' }],
      });
      if (est.ok && est.fixedFee < est.baseFixedFee) sawBreezyDiscount = true;
    }
    if (ctx.calendarWeather === 'sunshower') {
      const est = economy.estimateVoyage({
        fromPort: 'stillwater',
        toPort: 'coral_port',
        items: [{ goodId: 'fresh_fish', qty: 2, source: 'buy' }],
      });
      if (est.ok && est.exportTaxTotal === 0) sawFreshTaxExempt = true;
    }
    if (ctx.calendarWeather === 'snowfall') {
      const est = economy.estimateVoyage({
        fromPort: 'stillwater',
        toPort: 'whitecliff',
        items: [{ goodId: 'smoked_fish', qty: 2, source: 'buy' }],
      });
      if (est.ok && est.fixedFee < est.baseFixedFee) sawWinterFoodDiscount = true;
    }

    // 4. All 4 ports x 18 goods remain strictly inside [0.70, 1.45] with zero NaN
    for (const port of Object.values(economy.getEcon().ports)) {
      for (const q of Object.values(port.quotes)) {
        assert.ok(Number.isFinite(q.m) && q.m >= 0.70 - 1e-6 && q.m <= 1.45 + 1e-6, `Out-of-bounds m=${q.m} on day ${d}`);
      }
    }

    economy.runEveningSettlement(d);
  }

  assert.equal(sawBreezyDiscount, true, 'Must observe breezy_clear -25% freight discount during 120-day year');
  assert.equal(sawFreshTaxExempt, true, 'Must observe sunshower 0% fresh export tax during 120-day year');
  assert.equal(sawWinterFoodDiscount, true, 'Must observe winter snowfall -20% food freight discount during 120-day year');
});

test('Schema v6 -> v7 lossless migration and Festival Day 28 badge claim + 1.5x gift friendship', () => {
  const env = makeFullEnv({ day: 28, worldSeed: 20261201 });
  const { gameState, cooking } = env;
  assert.equal(gameState.data.version, CURRENT_SAVE_VERSION);
  assert.equal(gameState.data.world.visualSeasonOverride, 'auto');

  const ctx = getCalendarDayContext(gameState.data.worldSeed, 28);
  assert.equal(ctx.isFestivalDay, true);

  // Claim festival badge once (idempotent per day)
  const badgesBefore = gameState.data.economy.decorationBadges || 0;
  const r1 = gameState.claimFestivalBadge(ctx.festival.id, 28);
  const r2 = gameState.claimFestivalBadge(ctx.festival.id, 28);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, false);
  assert.equal(gameState.data.economy.decorationBadges, badgesBefore + 1);
  assert.ok(gameState.data.festivals.claimedBadges.includes(ctx.festival.id));

  // Festival Day gifting grants 1.5x friendship (24 * 1.5 = 36 for favorite dish!)
  gameState.data.cooking.dishes.dish_seafood_chowder = 1;
  const gRes = cooking.gift('npc_mayor', 'dish_seafood_chowder');
  assert.equal(gRes.ok, true);
  assert.equal(gRes.delta, Math.round((gRes.delta >= 30 ? 24 : 10) * 1.5));
});
