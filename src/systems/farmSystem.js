import { FARM_CROPS, BAIT_CRAFT_RECIPES, FERTILIZER_ITEM_ID, getCropSpec } from '../data/farmCatalog.js';

/**
 * Pure Logic 12-Plot Sunny Farm Garden System (`src/systems/farmSystem.js`).
 * Handles tilling, sowing, watering, natural fish fertilizer, overnight growth,
 * harvesting, seed purchasing, crop selling, and homemade eco-bait crafting.
 */
export function createFarmSystem({ gameState, eventBus, adapters = {} }) {
  function computeGrowthStage(crop, growthDays) {
    if (!crop) return 0;
    if (growthDays >= crop.growDays) return 3; // Ripe & harvestable!
    if (growthDays > 0 && crop.growDays >= 2) return 2; // Leafy mid-stage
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

  function getSummary() {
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
        if (crop && (p.growthDays || 0) >= crop.growDays) {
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
    return { ripeCount, needsWaterCount, plantedCount, tilledCount, emptyCount };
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

    gameState.addStackItem(crop.seedId, -1, { silent: true });
    if (plot.soilState === 'grass') plot.soilState = 'tilled';
    plot.cropId = crop.id;
    plot.growthDays = 0;
    plot.growthStage = 1;
    plot.plantedDay = gameState.data.day;
    plot.fertilized = false;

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
    let count = 0;
    for (const plot of gameState.data.farmPlots) {
      if (plot.cropId && plot.soilState !== 'watered') {
        const crop = getCropSpec(plot.cropId);
        if (crop && (plot.growthDays || 0) >= crop.growDays) continue;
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
    const plot = gameState.data.farmPlots[index];
    if (!plot || !plot.cropId) return { ok: false, reason: '请先种下作物再施天然鱼肥' };
    const crop = getCropSpec(plot.cropId);
    if (crop && (plot.growthDays || 0) >= crop.growDays) {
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

  function harvestPlot(index) {
    const plot = gameState.data.farmPlots[index];
    if (!plot || !plot.cropId) return { ok: false, reason: '这块地暂时没有作物' };
    const crop = getCropSpec(plot.cropId);
    if (!crop) return { ok: false };
    if ((plot.growthDays || 0) < crop.growDays) {
      const left = crop.growDays - (plot.growthDays || 0);
      return { ok: false, reason: `还差 ${left} 天成熟（记得每天浇水后回家睡一觉哦）` };
    }

    const baseYield =
      crop.yieldMin + Math.floor(Math.random() * (crop.yieldMax - crop.yieldMin + 1));
    const bonus = plot.fertilized ? 1 : 0;
    const totalYield = baseYield + bonus;

    gameState.addStackItem(crop.cropItemId, totalYield, { silent: true });
    plot.cropId = null;
    plot.growthDays = 0;
    plot.growthStage = 0;
    plot.plantedDay = null;
    plot.fertilized = false;
    plot.soilState = 'tilled';

    eventBus.emit('farm:sfx', { kind: 'harvest' });
    eventBus.emit('farm:harvested', { index, cropId: crop.id, yieldCount: totalYield, fertilized: bonus > 0 });
    notifyChanged();
    return { ok: true, crop, yieldCount: totalYield, fertilized: bonus > 0 };
  }

  function harvestAllRipe() {
    const totals = new Map();
    let plotCount = 0;
    for (const plot of gameState.data.farmPlots) {
      if (!plot.cropId) continue;
      const crop = getCropSpec(plot.cropId);
      if (!crop || (plot.growthDays || 0) < crop.growDays) continue;

      const baseYield =
        crop.yieldMin + Math.floor(Math.random() * (crop.yieldMax - crop.yieldMin + 1));
      const totalYield = baseYield + (plot.fertilized ? 1 : 0);
      gameState.addStackItem(crop.cropItemId, totalYield, { silent: true });
      totals.set(crop.nameZh, (totals.get(crop.nameZh) || 0) + totalYield);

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
    notifyChanged();
    const summaryText = Array.from(totals.entries())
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
    eventBus.emit('fish:sold', { count: sellQty, totalEarned: earned, isCrop: true });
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
    eventBus.emit('fish:sold', { count: totalCount, totalEarned, isCrop: true });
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

  function advanceOvernight() {
    let grewCount = 0;
    let newlyRipe = 0;
    for (const plot of gameState.data.farmPlots) {
      const crop = plot.cropId ? getCropSpec(plot.cropId) : null;
      if (crop) {
        const wasRipe = (plot.growthDays || 0) >= crop.growDays;
        if (plot.soilState === 'watered' && !wasRipe) {
          const step = plot.fertilized ? 2 : 1;
          plot.growthDays = Math.min(crop.growDays, (plot.growthDays || 0) + step);
          plot.growthStage = computeGrowthStage(crop, plot.growthDays);
          grewCount += 1;
          if (plot.growthDays >= crop.growDays) newlyRipe += 1;
        }
        // Morning sun dries watered soil back to tilled (ready for today's watering)
        if (plot.soilState === 'watered') {
          plot.soilState = 'tilled';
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
    return { grewCount, newlyRipe };
  }

  // Advance crop growth automatically on sleep ONLY if v2.1 economyEngine is not installed
  // (when v2.1 economy is active, 07:00 Morning Settlement triggers advanceOvernight idempotently once/day!).
  eventBus.on('day:started', ({ fromSleep }) => {
    if (fromSleep && !gameState.data.economy?.ports) {
      advanceOvernight();
    }
  });

  // Initial 3D visual sync
  if (adapters.syncFarmVisuals) {
    adapters.syncFarmVisuals(gameState.data.farmPlots);
  }

  return {
    getPlots,
    getSummary,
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
