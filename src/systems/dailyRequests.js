import { seededRandom, getDailyForecast } from '../core/worldRng.js';
import { getSpeciesEcology, DEPTH_ZONES } from '../data/speciesEcology.js';

/**
 * Daily Village Noticeboard Requests (`src/systems/dailyRequests.js`).
 * Generates 3 deterministic, low-stress daily quests per calendar day:
 *   1. Hai Bo's Ecology Trait-Clue Quest (habitat depth + appearance/behavior clue ->
 *      rewards coins, friendship & pops open the full Marine Ecology Collector Card!)
 *   2. Ah Lian's Fresh Market Order (deliver a fish from today's hot species or habitat zone)
 *   3. Old Zhou's Cozy Angler Note (release a fish for echo OR land a Big/Crown fish OR catch 2 fish)
 */
export function createDailyRequestsSystem({ gameState, eventBus, speciesCatalog, npcRelations }) {
  const specMap = new Map(speciesCatalog.map((sp) => [sp.id, sp]));

  function ensureRequestsState() {
    const today = gameState.data.day || 1;
    if (!gameState.data.requests || gameState.data.requests.day !== today) {
      gameState.data.requests = { day: today, completedIds: [] };
    }
    return gameState.data.requests;
  }

  function getTodayRequests() {
    const day = gameState.data.day || 1;
    const seed = gameState.data.worldSeed || 20261129;
    const rng = seededRandom(seed, day, 'daily_requests_v1');
    const forecast = getDailyForecast(seed, day, speciesCatalog);
    const completed = new Set(ensureRequestsState().completedIds || []);
    const bonusMul = npcRelations ? npcRelations.getRequestCoinBonus() : 1.0;

    // 1. ECOLOGY TRAIT-CLUE DISCOVERY QUEST (Hai Bo!)
    // Day 1 favors shallow/reef approachable species; Day 2+ can also assign deep-sea giants!
    const ownedRods = gameState.data.equipment?.ownedRods || ['rod_bamboo'];
    const canGoDeep = day >= 2 || ownedRods.length > 1;
    const ecoPool = speciesCatalog.filter((sp) => {
      const eco = getSpeciesEcology(sp.id);
      if (!canGoDeep && eco.depthZone === 'deep') return false;
      return true;
    });
    // Prefer today's weather/season featured species when legal, keeping 100% completable pool!
    const featLegal =
      forecast.featured &&
      ecoPool.some((sp) => sp.id === forecast.featured.id) &&
      rng() < 0.45;
    const clueSpec = featLegal
      ? ecoPool.find((sp) => sp.id === forecast.featured.id)
      : ecoPool[Math.floor(rng() * ecoPool.length)] || speciesCatalog[0];
    const clueEco = getSpeciesEcology(clueSpec.id);
    const clueZone = DEPTH_ZONES[clueEco.depthZone] || DEPTH_ZONES.shallow;
    const clueBaseReward = clueEco.depthZone === 'deep' ? 190 : clueEco.depthZone === 'reef' ? 135 : 95;
    const clueReward = Math.round(clueBaseReward * bonusMul);

    const reqEcology = {
      id: `d${day}_ecology`,
      slot: 'ecology',
      npcId: 'npc_lighthouse',
      npcName: '海伯',
      tag: `${forecast.weatherIcon} ${forecast.dayWeatherLabel} · 生态寻鱼`,
      title: `寻找神秘的「${clueZone.nameZh}」住民`,
      depthZone: clueEco.depthZone,
      zoneLabel: `${clueZone.icon} ${clueZone.nameZh}（${clueZone.depthLabel}）`,
      // Gives vivid natural feature clue WITHOUT spoiling the species name until caught/delivered!
      description: `海伯的${forecast.season.shortZh}季潮汐笔记（${forecast.dayWeatherLabel}）：“请去【${clueZone.nameZh}】，帮我寻一条『${clueEco.traitClue}』带回看看。推荐鱼饵：${clueEco.preferredBait}。”`,
      targetSpeciesId: clueSpec.id,
      rewardCoins: clueReward,
      rewardFriendship: 28,
      completed: completed.has(`d${day}_ecology`),
      canDeliver(inventory) {
        return inventory.some((f) => f.kind === 'fish' && f.speciesId === clueSpec.id);
      },
      findMatchingFish(inventory) {
        return inventory.find((f) => f.kind === 'fish' && f.speciesId === clueSpec.id) || null;
      },
    };

    // 2. AH LIAN'S FRESH MARKET ORDER (zone or hot species delivery!)
    const hotId = forecast.hotIds[0] || speciesCatalog[0].id;
    const hotSpec = specMap.get(hotId) || speciesCatalog[0];
    const hotEco = getSpeciesEcology(hotSpec.id);
    const hotZone = DEPTH_ZONES[hotEco.depthZone] || DEPTH_ZONES.shallow;
    const marketReward = Math.round((hotEco.depthZone === 'deep' ? 165 : 110) * bonusMul);

    const reqMarket = {
      id: `d${day}_market`,
      slot: 'market',
      npcId: 'npc_market',
      npcName: '阿莲',
      tag: '渔市今日鲜味',
      title: `阿莲求购：任意「${hotZone.nameZh}」鲜鱼`,
      depthZone: hotEco.depthZone,
      zoneLabel: `${hotZone.icon} ${hotZone.nameZh}（${hotZone.depthLabel}）`,
      description: `阿莲：“今天酒馆急需来自【${hotZone.nameZh}】的新鲜渔获（比如「${hotSpec.nameZh}」或同海域其他鱼儿），随便带一条来交单就行！”`,
      targetZoneId: hotEco.depthZone,
      rewardCoins: marketReward,
      rewardFriendship: 25,
      completed: completed.has(`d${day}_market`),
      canDeliver(inventory) {
        return inventory.some(
          (f) => f.kind === 'fish' && getSpeciesEcology(f.speciesId).depthZone === hotEco.depthZone
        );
      },
      findMatchingFish(inventory) {
        return (
          inventory.find(
            (f) => f.kind === 'fish' && getSpeciesEcology(f.speciesId).depthZone === hotEco.depthZone
          ) || null
        );
      },
    };

    // 3. OLD ZHOU'S WEATHER-AWARE COZY DAILY ACTIVITY (no fish consumption — 100% legal every day!)
    const weatherKey = forecast.dayWeather || 'sunny';
    const cozyMode =
      weatherKey === 'sunshower' || weatherKey === 'breezy_clear'
        ? 'catch2'
        : weatherKey === 'snowfall'
        ? 'release'
        : day % 2 === 1
        ? 'release'
        : 'catch2';
    const log = gameState.getDailySummarySnapshot();
    const cozyCur = cozyMode === 'release' ? log.releasedCount : log.caughtCount;
    const cozyNeed = cozyMode === 'release' ? 1 : 2;
    const cozyReward = Math.round((forecast.isFestivalDay ? 120 : 90) * bonusMul);
    const cozyWeatherFlavor =
      weatherKey === 'sunshower'
        ? '趁着太阳雨浅湾鱼群欢跃，轻松钓起 2 条任意鱼儿吧！'
        : weatherKey === 'breezy_clear'
        ? '顺风朗晴最适合出海甩竿，钓起 2 条任意鱼儿来换几份虾仁饵。'
        : weatherKey === 'snowfall'
        ? '海滨飘起柔雪，放生 1 条鱼把暖意送回静水泻湖吧。'
        : cozyMode === 'release'
        ? '钓鱼不只图收获，把一条鱼温柔放回湖里，静水会记住这份善意。放生 1 条鱼即可来领我的饵料谢礼。'
        : '今天风平浪静，顺手钓起 2 条任意鱼儿活动活动筋骨，来我这儿领几份虾仁饵和贝币吧。';

    const reqCozy = {
      id: `d${day}_cozy`,
      slot: 'cozy',
      npcId: 'npc_artisan',
      npcName: '老周',
      tag: `${forecast.season.icon} ${forecast.season.shortZh}季气象手记`,
      title: cozyMode === 'release' ? '温柔放生 1 条鱼感受回响' : '今日悠闲钓起 2 条任意鱼儿',
      depthZone: null,
      zoneLabel: '🌊 静水泻湖全海域',
      description: `老周：“${cozyWeatherFlavor}”`,
      progressText: `${Math.min(cozyCur, cozyNeed)} / ${cozyNeed}`,
      rewardCoins: cozyReward,
      rewardBait: { id: 'bait_shrimp', qty: 4, nameZh: '鲜甜虾仁' },
      rewardFriendship: 22,
      completed: completed.has(`d${day}_cozy`),
      canDeliver() {
        return cozyCur >= cozyNeed;
      },
      findMatchingFish: () => null,
    };

    return [reqEcology, reqMarket, reqCozy];
  }

  function deliverRequest(requestId) {
    const reqs = getTodayRequests();
    const req = reqs.find((r) => r.id === requestId);
    if (!req || req.completed) return { ok: false, reason: '该委托已完成或不存在' };

    const inv = gameState.data.inventory;
    if (!req.canDeliver(inv)) {
      return { ok: false, reason: '还未满足交付条件，继续去对应水域垂钓吧！' };
    }

    let deliveredFish = null;
    if (req.slot === 'ecology' || req.slot === 'market') {
      const match = req.findMatchingFish(inv);
      if (!match) return { ok: false, reason: '随身鱼护里没有符合条件的鱼哦' };
      const idx = inv.indexOf(match);
      if (idx >= 0) {
        [deliveredFish] = inv.splice(idx, 1);
      }
      eventBus.emit('inventory:updated', inv);
    }

    const st = ensureRequestsState();
    st.completedIds.push(req.id);
    gameState.addCoins(req.rewardCoins);

    if (req.rewardBait) {
      const bc = gameState.data.equipment.baitCounts;
      bc[req.rewardBait.id] = (bc[req.rewardBait.id] || 0) + req.rewardBait.qty;
    }

    npcRelations?.addFriendship(req.npcId, req.rewardFriendship, 'request');
    gameState.saveNow();

    eventBus.emit('request:completed', {
      request: req,
      deliveredFish,
      rewardCoins: req.rewardCoins,
    });
    eventBus.emit('sfx:coin'); // pure coin chime — does not inflate old fish market counters!

    // For Ecology Trait-Clue Discovery Quest: pop open the collectible Marine Ecology Card!!
    if (req.slot === 'ecology' && req.targetSpeciesId) {
      eventBus.emit('ecology:showcase', {
        speciesId: req.targetSpeciesId,
        npcId: req.npcId,
        npcName: req.npcName,
        rewardCoins: req.rewardCoins,
        caughtFish: deliveredFish,
        isQuestTurnIn: true,
      });
    } else {
      eventBus.emit('ui:toast', {
        text: `✅ 委托完成！${req.npcName}送给你 +${req.rewardCoins} 贝币${req.rewardBait ? ` 与 ${req.rewardBait.nameZh}×${req.rewardBait.qty}` : ''}！`,
        portrait: req.npcId,
        mood: 'happy',
      });
    }

    return { ok: true, request: req, deliveredFish };
  }

  function getReadyCount() {
    const inv = gameState.data.inventory;
    return getTodayRequests().filter((r) => !r.completed && r.canDeliver(inv)).length;
  }

  return {
    getTodayRequests,
    deliverRequest,
    getReadyCount,
  };
}
