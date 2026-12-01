import { FARM_CROPS, BAIT_CRAFT_RECIPES, FERTILIZER_ITEM_ID, getCropSpec } from '../data/farmCatalog.js';
import { getCalendarDayContext, getCropSeasonStatus } from './seasonSystem.js';

/**
 * Pure Logic 12-Plot Sunny Farm Garden System (`src/systems/farmSystem.js`).
 * Handles tilling, sowing, watering, natural fish fertilizer, overnight growth,
 * 30-day seasonal peak/speed perks (zero-wither policy!), rain/snow idempotent moistening,
 * harvesting, seed purchasing, crop selling, and homemade eco-bait crafting.
 */
export function createFarmSystem({ gameState, eventBus, adapters = {} }) {
  function getTodayContext(dayOverride = null) {
    const day = dayOverride || gameState.data.day || 1;
    return getCalendarDayContext(gameState.data.worldSeed, day);
  }

  function getEffectiveGrowDays(crop, seasonId = null) {
    if (!crop) return 1;
    const sId = seasonId || getTodayContext().seasonId;
    const st = getCropSeasonStatus(crop.id, sId);
    return Math.max(1, crop.growDays + (st.growDaysDelta || 0));
  }

  function computeGrowthStage(crop, growthDays, seasonId = null) {
    if (!crop) return 0;
    const reqDays = getEffectiveGrowDays(crop, seasonId);
    if (growthDays >= reqDays) return 3; // Ripe & harvestable!
    if (growthDays > 0 && reqDays >= 2) return 2; // Leafy mid-stage
    return 1; // Fresh sprout
  }

  function notifyChanged() {
    const plots = gameState.data.farmPlots;
    if (adapters.syncFarmVisuals) {
      adapters.syncFarmVisuals(plots);
    }
    eventBus.emit('farm:changed', { plots, summary: getSummary() });
    eventBus.emit('state:changed', gameState.data);
    gameState.scheduleSave();
  }

  function getPlots() {
    return gameState.data.farmPlots;
  }

  function getCalendarCropMeta(cropId) {
    const ctx = getTodayContext();
    const crop = getCropSpec(cropId);
    const status = getCropSeasonStatus(cropId, ctx.seasonId, ctx.calendarWeather);
    return {
      ...status,
      effectiveGrowDays: crop ? getEffectiveGrowDays(crop, ctx.seasonId) : 1,
      calendarContext: ctx,
    };
  }

  function getSummary() {
    const ctx = getTodayContext();
    const plots = gameState.data.farmPlots || [];
    let ripeCount = 0;
    let needsWaterCount = 0;
    let plantedCount = 0;
    let tilledCount = 0;
    let emptyCount = 0;
    for (const p of plots) {
      if (p.cropId) {
        plantedCount += 1;
        const crop = getCropSpec(p.cropId);
        const reqDays = getEffectiveGrowDays(crop, ctx.seasonId);
        if (crop && (p.growthDays || 0) >= reqDays) {
          ripeCount += 1;
        } else if (p.soilState !== 'watered') {
          needsWaterCount += 1;
        }
      } else if (p.soilState === 'tilled' || p.soilState === 'watered') {
        tilledCount += 1;
      } else {
        emptyCount += 1;
      }
    }
    return { ripeCount, needsWaterCount, plantedCount, tilledCount, emptyCount, calendarContext: ctx };
  }

  function tillPlot(index) {
    const plot = gameState.data.farmPlots[index];
    if (!plot || plot.cropId) return { ok: false, reason: '这块地已经种上作物啦' };
    if (plot.soilState === 'tilled' || plot.soilState === 'watered') {
      return { ok: false, reason: '这块土已经翻松好了' };
    }
    plot.soilState = 'tilled';
    eventBus.emit('farm:sfx', { kind: 'till' });
    notifyChanged();
    return { ok: true };
  }

  function tillAllEmpty() {
    let count = 0;
    for (const plot of gameState.data.farmPlots) {
      if (!plot.cropId && plot.soilState === 'grass') {
        plot.soilState = 'tilled';
        count += 1;
      }
    }
    if (!count) return { ok: false, count: 0 };
    eventBus.emit('farm:sfx', { kind: 'till' });
    notifyChanged();
    return { ok: true, count };
  }

  function plantPlot(index, cropId) {
    const plot = gameState.data.farmPlots[index];
    const crop = getCropSpec(cropId);
    if (!plot || !crop) return { ok: false, reason: '请选择有效种子' };
    if (plot.cropId) return { ok: false, reason: '这块地已经有作物在生长' };
    if (gameState.getStackCount(crop.seedId) <= 0) {
      return { ok: false, reason: `「${crop.nameZh}种子」已用完，可在下方种子小铺补充` };
    }

    const ctx = getTodayContext();
    gameState.addStackItem(crop.seedId, -1, { silent: true });
    if (plot.soilState === 'grass') plot.soilState = 'tilled';
    plot.cropId = crop.id;
    plot.growthDays = 0;
    plot.growthStage = 1;
    plot.plantedDay = gameState.data.day;
    plot.fertilized = false;

    // On a sunshower morning, newly sowed seeds get gentle rain hydration right away!
    if (ctx.calendarWeather === 'sunshower') {
      plot.soilState = 'watered';
      plot.lastWateredDay = gameState.data.day;
    }

    eventBus.emit('farm:sfx', { kind: 'plant' });
    eventBus.emit('farm:planted', { index, cropId });
    notifyChanged();
    return { ok: true, crop };
  }

  function waterPlot(index) {
    const plot = gameState.data.farmPlots[index];
    if (!plot) return { ok: false };
    if (plot.soilState === 'grass') {
      return { ok: false, reason: '先翻松泥土再浇水哦' };
    }
    if (plot.soilState === 'watered') {
      return { ok: false, reason: '今天已经浇透水啦' };
    }
    plot.soilState = 'watered';
    plot.lastWateredDay = gameState.data.day;
    eventBus.emit('farm:sfx', { kind: 'water' });
    notifyChanged();
    return { ok: true };
  }

  function waterAllPlanted() {
    const ctx = getTodayContext();
    let count = 0;
    for (const plot of gameState.data.farmPlots) {
      if (plot.cropId && plot.soilState !== 'watered') {
        const crop = getCropSpec(plot.cropId);
        const reqDays = getEffectiveGrowDays(crop, ctx.seasonId);
        if (crop && (plot.growthDays || 0) >= reqDays) continue;
        plot.soilState = 'watered';
        plot.lastWateredDay = gameState.data.day;
        count += 1;
      }
    }
    if (!count) return { ok: false, count: 0 };
    eventBus.emit('farm:sfx', { kind: 'water' });
    notifyChanged();
    return { ok: true, count };
  }

  function fertilizePlot(index) {
    const ctx = getTodayContext();
    const plot = gameState.data.farmPlots[index];
    if (!plot || !plot.cropId) return { ok: false, reason: '请先种下作物再施天然鱼肥' };
    const crop = getCropSpec(plot.cropId);
    const reqDays = getEffectiveGrowDays(crop, ctx.seasonId);
    if (crop && (plot.growthDays || 0) >= reqDays) {
      return { ok: false, reason: '这株作物已经成熟，直接收获吧！' };
    }
    if (plot.fertilized) return { ok: false, reason: '这块地已经施过天然鱼肥了' };
    if (gameState.getStackCount(FERTILIZER_ITEM_ID) <= 0) {
      return { ok: false, reason: '没有天然鱼肥了，可在「鱼肥与制饵」页签用回响或小鱼堆制' };
    }

    gameState.addStackItem(FERTILIZER_ITEM_ID, -1, { silent: true });
    plot.fertilized = true;
    eventBus.emit('farm:sfx', { kind: 'fertilize' });
    notifyChanged();
    return { ok: true };
  }

  function computeHarvestYield(crop, plot, ctx) {
    const baseYield =
      crop.yieldMin + Math.floor(Math.random() * (crop.yieldMax - crop.yieldMin + 1));
    const fertBonus = plot.fertilized ? 1 : 0;
    const st = getCropSeasonStatus(crop.id, ctx.seasonId, ctx.calendarWeather);
    const seasonBonus = st.harvestBonus || 0;
    const weatherBonus = st.weatherBonus || 0;
    return {
      totalYield: baseYield + fertBonus + seasonBonus + weatherBonus,
      fertBonus,
      seasonBonus,
      weatherBonus,
      weatherNote: st.weatherNote || '',
    };
  }

  function harvestPlot(index) {
    const ctx = getTodayContext();
    const plot = gameState.data.farmPlots[index];
    if (!plot || !plot.cropId) return { ok: false, reason: '这块地暂时没有作物' };
    const crop = getCropSpec(plot.cropId);
    if (!crop) return { ok: false };
    const reqDays = getEffectiveGrowDays(crop, ctx.seasonId);
    if ((plot.growthDays || 0) < reqDays) {
      const left = reqDays - (plot.growthDays || 0);
      return { ok: false, reason: `还差 ${left} 天成熟（记得每天浇水后回家睡一觉哦）` };
    }

    const { totalYield, fertBonus, seasonBonus, weatherBonus, weatherNote } = computeHarvestYield(crop, plot, ctx);

    gameState.addStackItem(crop.cropItemId, totalYield, { silent: true });
    plot.cropId = null;
    plot.growthDays = 0;
    plot.growthStage = 0;
    plot.plantedDay = null;
    plot.fertilized = false;
    plot.soilState = 'tilled';

    eventBus.emit('farm:sfx', { kind: 'harvest' });
    // BUG #2 FIX: Emit both `qty` and `yieldCount` consistently!
    eventBus.emit('farm:harvested', {
      index,
      cropId: crop.id,
      qty: totalYield,
      yieldCount: totalYield,
      fertilized: fertBonus > 0,
      seasonBonus,
      weatherBonus,
    });
    notifyChanged();
    return { ok: true, crop, yieldCount: totalYield, fertilized: fertBonus > 0, seasonBonus, weatherBonus, weatherNote };
  }

  function harvestAllRipe() {
    const ctx = getTodayContext();
    const totalsByName = new Map();
    const totalsByCropId = new Map();
    let plotCount = 0;
    for (const plot of gameState.data.farmPlots) {
      if (!plot.cropId) continue;
      const crop = getCropSpec(plot.cropId);
      const reqDays = getEffectiveGrowDays(crop, ctx.seasonId);
      if (!crop || (plot.growthDays || 0) < reqDays) continue;

      const { totalYield } = computeHarvestYield(crop, plot, ctx);
      gameState.addStackItem(crop.cropItemId, totalYield, { silent: true });
      totalsByName.set(crop.nameZh, (totalsByName.get(crop.nameZh) || 0) + totalYield);
      totalsByCropId.set(crop.id, (totalsByCropId.get(crop.id) || 0) + totalYield);

      plot.cropId = null;
      plot.growthDays = 0;
      plot.growthStage = 0;
      plot.plantedDay = null;
      plot.fertilized = false;
      plot.soilState = 'tilled';
      plotCount += 1;
    }
    if (!plotCount) return { ok: false, plotCount: 0, summaryText: '' };
    eventBus.emit('farm:sfx', { kind: 'harvest' });
    // BUG #2 FIX: Emit `farm:harvested` per crop on batch harvest so economy milestones stay 100% accurate!
    for (const [cropId, qty] of totalsByCropId.entries()) {
      eventBus.emit('farm:harvested', { cropId, qty, yieldCount: qty, batch: true });
    }
    notifyChanged();
    const summaryText = Array.from(totalsByName.entries())
      .map(([name, cnt]) => `${name} ×${cnt}`)
      .join('、');
    return { ok: true, plotCount, summaryText };
  }

  function buySeed(cropId, qty = 1) {
    const crop = getCropSpec(cropId);
    if (!crop) return { ok: false, reason: '未知种子' };
    const totalCost = crop.seedPrice * qty;
    if (gameState.data.coins < totalCost) {
      return { ok: false, reason: `贝币不足，需要 ${totalCost} 贝币` };
    }
    gameState.addCoins(-totalCost);
    gameState.addStackItem(crop.seedId, qty, { silent: true });
    eventBus.emit('shop:bought', { kind: 'seed', id: crop.seedId, price: totalCost });
    notifyChanged();
    return { ok: true, crop, qty, totalCost };
  }

  function sellCrop(cropId, qty = 1) {
    const crop = getCropSpec(cropId);
    if (!crop) return { ok: false };
    const owned = gameState.getStackCount(crop.cropItemId);
    const sellQty = Math.min(owned, qty);
    if (sellQty <= 0) return { ok: false, reason: '库存不足' };
    const earned = crop.sellPrice * sellQty;
    gameState.addStackItem(crop.cropItemId, -sellQty, { silent: true });
    gameState.addCoins(earned);
    // BUG #3 FIX: Dedicated `crop:sold` event (never inflates old fish market counters!)
    eventBus.emit('crop:sold', { cropId: crop.id, count: sellQty, totalEarned: earned });
    notifyChanged();
    return { ok: true, crop, sellQty, earned };
  }

  function sellAllCrops() {
    let totalEarned = 0;
    let totalCount = 0;
    for (const crop of FARM_CROPS) {
      const owned = gameState.getStackCount(crop.cropItemId);
      if (owned > 0) {
        totalCount += owned;
        totalEarned += owned * crop.sellPrice;
        gameState.addStackItem(crop.cropItemId, -owned, { silent: true });
      }
    }
    if (!totalCount) return { ok: false, totalCount: 0, totalEarned: 0 };
    gameState.addCoins(totalEarned);
    // BUG #3 FIX: Dedicated `crop:sold` event!
    eventBus.emit('crop:sold', { count: totalCount, totalEarned, batch: true });
    notifyChanged();
    return { ok: true, totalCount, totalEarned };
  }

  function craftFertilizerFromEcho() {
    const cost = 3;
    if ((gameState.data.echoPoints || 0) < cost) {
      return { ok: false, reason: `需要 ${cost} 点放生回响（当前 ${gameState.data.echoPoints || 0} 点）` };
    }
    gameState.addEcho(-cost);
    gameState.addStackItem(FERTILIZER_ITEM_ID, 2, { silent: true });
    eventBus.emit('farm:sfx', { kind: 'fertilize' });
    notifyChanged();
    return { ok: true, outCount: 2 };
  }

  function craftFertilizerFromFish(fishUid = null) {
    const fishes = gameState.data.inventory.filter((i) => i.kind === 'fish');
    if (!fishes.length) {
      return { ok: false, reason: '随身鱼护里暂时没有鲜鱼，先去抛竿钓一条吧！' };
    }
    const target = fishUid ? fishes.find((f) => f.uid === fishUid) : fishes[0];
    if (!target) return { ok: false, reason: '未找到指定鱼获' };
    const removed = gameState.removeFishByUid(target.uid);
    if (!removed) return { ok: false };
    const outCount = removed.grade === '王冠' || removed.grade === '大物' ? 3 : 2;
    gameState.addStackItem(FERTILIZER_ITEM_ID, outCount, { silent: true });
    eventBus.emit('farm:sfx', { kind: 'fertilize' });
    notifyChanged();
    return { ok: true, outCount, fish: removed };
  }

  function craftBait(recipeId) {
    const recipe = BAIT_CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, reason: '无效配方' };
    for (const ing of recipe.ingredients) {
      if (gameState.getStackCount(ing.itemId) < ing.count) {
        return { ok: false, reason: `缺少「${ing.label} ×${ing.count}」` };
      }
    }
    if (recipe.echoCost > 0 && (gameState.data.echoPoints || 0) < recipe.echoCost) {
      return { ok: false, reason: `放生回响不足（需要 ${recipe.echoCost} 点）` };
    }

    for (const ing of recipe.ingredients) {
      gameState.addStackItem(ing.itemId, -ing.count, { silent: true });
    }
    if (recipe.echoCost > 0) {
      gameState.addEcho(-recipe.echoCost);
    }
    gameState.addBait(recipe.baitId, recipe.outCount);
    eventBus.emit('farm:sfx', { kind: 'craft' });
    notifyChanged();
    return { ok: true, recipe };
  }

  /**
   * Idempotent morning growth + authoritative morning weather auto-hydration.
   * ZERO-WITHER POLICY: Season transitions NEVER destroy or reset crops!
   */
  function advanceOvernight({ day = null, calendarContext = null } = {}) {
    const ctx = calendarContext || getTodayContext(day);
    let grewCount = 0;
    let newlyRipe = 0;
    let autoWateredCount = 0;

    for (const plot of gameState.data.farmPlots) {
      const crop = plot.cropId ? getCropSpec(plot.cropId) : null;
      if (crop) {
        const reqDays = getEffectiveGrowDays(crop, ctx.seasonId);
        const wasRipe = (plot.growthDays || 0) >= reqDays;
        if (plot.soilState === 'watered' && !wasRipe) {
          const step = plot.fertilized ? 2 : 1;
          plot.growthDays = Math.min(reqDays, (plot.growthDays || 0) + step);
          plot.growthStage = computeGrowthStage(crop, plot.growthDays, ctx.seasonId);
          grewCount += 1;
          if (plot.growthDays >= reqDays) newlyRipe += 1;
        } else {
          plot.growthStage = computeGrowthStage(crop, plot.growthDays || 0, ctx.seasonId);
        }

        // Morning sun dries yesterday's watering back to tilled
        if (plot.soilState === 'watered') {
          plot.soilState = 'tilled';
        }

        // Authoritative calendar weather morning hydration (strictly inside D{day}_morning!)
        const stillUnripe = (plot.growthDays || 0) < reqDays;
        if (stillUnripe) {
          const st = getCropSeasonStatus(crop.id, ctx.seasonId, ctx.calendarWeather);
          if (st.rainAutoWater || st.snowAutoMoist) {
            plot.soilState = 'watered';
            plot.lastWateredDay = ctx.day;
            autoWateredCount += 1;
          }
        }
      } else if (plot.soilState === 'watered') {
        plot.soilState = 'tilled';
      }
    }

    if (adapters.syncFarmVisuals) {
      adapters.syncFarmVisuals(gameState.data.farmPlots);
    }
    eventBus.emit('farm:changed', { plots: gameState.data.farmPlots, summary: getSummary() });
    gameState.saveNow();
    return { grewCount, newlyRipe, autoWateredCount, calendarWeather: ctx.calendarWeather };
  }

  // Fallback ONLY if economyEngine is not installed (normally 07:00 Morning Settlement calls advanceOvernight once/day)
  eventBus.on('day:started', ({ day, fromSleep, calendarContext }) => {
    if (fromSleep && !gameState.data.economy?.ports) {
      advanceOvernight({ day, calendarContext });
    }
  });

  if (adapters.syncFarmVisuals) {
    adapters.syncFarmVisuals(gameState.data.farmPlots);
  }

  return {
    getPlots,
    getSummary,
    getEffectiveGrowDays,
    getCalendarCropMeta,
    tillPlot,
    tillAllEmpty,
    plantPlot,
    waterPlot,
    waterAllPlanted,
    fertilizePlot,
    harvestPlot,
    harvestAllRipe,
    buySeed,
    sellCrop,
    sellAllCrops,
    craftFertilizerFromEcho,
    craftFertilizerFromFish,
    craftBait,
    advanceOvernight,
  };
}
