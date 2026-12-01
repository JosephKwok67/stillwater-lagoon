import { COOKING_RECIPES, MEAL_BUFFS, RECIPE_BY_ID, RESIDENT_BY_ID, STARTER_RECIPES } from '../data/cookingCatalog.js';
import { GOODS_BY_ID, PORTS_BY_ID } from '../data/economyCatalog.js';
import { getCalendarDayContext } from './seasonSystem.js';

const WARM_DISH_IDS = new Set([
  'dish_seafood_chowder',
  'dish_radish_fish_stew',
  'dish_spice_fish_pot',
  'dish_smoked_chowder_bowl',
]);

const shellfish = new Set(['bigfin_reef_squid', 'golden_cuttlefish', 'red_bee_shrimp']);
const fishGrade = { 普通: 0, 大物: 1, 王冠: 2 };
const lessonFlag = 'coastal_bait_recipe';
const fail = (reason) => ({ ok: false, reason });

export function createCookingSystem({ gameState, eventBus, npcRelations, economyEngine }) {
  function kitchen() {
    return gameState.data.cooking ??= {
      unlockedRecipes: [...STARTER_RECIPES], dishes: {}, activeBuff: null, mealsCooked: 0, commissions: {},
    };
  }

  function notify() {
    gameState.scheduleSave();
    eventBus?.emit('state:changed', gameState.data);
    eventBus?.emit('cooking:changed');
  }

  function portionCount(id) { return kitchen().dishes[id] || 0; }

  function takePortion(id) {
    const dishes = kitchen().dishes;
    if (--dishes[id] === 0) delete dishes[id];
  }

  function getActiveBuff() {
    const buff = kitchen().activeBuff;
    return buff?.day === gameState.data.day ? buff : null;
  }

  function getPreview(id, fishChoices = {}) {
    const recipe = RECIPE_BY_ID.get(id);
    if (!recipe) return fail('未收录的食谱。');
    const data = gameState.data;
    const open = kitchen().unlockedRecipes.includes(id);
    const ingredients = recipe.ingredients.map((item) => {
      if (item.source === 'crop') return { ...item, have: gameState.getStackCount(item.id) };
      if (item.source === 'port') {
        const slot = data.economy?.ports?.stillwater?.warehouse?.[item.id];
        return { ...item, have: Math.max(0, (slot?.qty || 0) - (slot?.reserved || 0)) };
      }
      const choices = data.inventory.filter((f) => f.kind === 'fish' && f.uid && (item.id === 'finfish'
        ? !shellfish.has(f.speciesId) : item.id === f.speciesId));
      choices.sort((a, b) => (fishGrade[a.grade] ?? 0) - (fishGrade[b.grade] ?? 0) ||
        (a.price || 0) - (b.price || 0) || (a.lengthCm || 0) - (b.lengthCm || 0));
      const selected = fishChoices[item.id] === undefined ? choices[0] : choices.find((f) => f.uid === fishChoices[item.id]);
      return { ...item, choices, selectedUid: selected?.uid, have: choices.length };
    });
    const missing = ingredients.find((item) => item.have < item.qty || (item.source === 'fish' && !item.selectedUid));
    const reason = !open ? `再做 ${Math.max(0, recipe.unlockAfter - kitchen().mealsCooked)} 道料理即可学会。`
      : missing ? `请备好${missing.label} ×${missing.qty}。` : '';
    return { ok: open && !missing, reason, ingredients };
  }

  function cook(id, fishChoices) {
    // The entire selection is checked against live stocks before modifying any source.
    const plan = getPreview(id, fishChoices);
    if (!plan.ok) return plan;
    const data = gameState.data;
    const book = kitchen();
    const fishUids = new Set();
    let usedPort = false;
    for (const item of plan.ingredients) {
      if (item.source === 'fish') fishUids.add(item.selectedUid);
      else if (item.source === 'crop') gameState.addStackItem(item.id, -item.qty, { silent: true });
      else {
        const slot = data.economy.ports.stillwater.warehouse[item.id];
        slot.qty -= item.qty;
        slot.bondedQty = Math.min(slot.bondedQty || 0, slot.qty);
        usedPort = true;
      }
    }
    if (fishUids.size) {
      for (let i = data.inventory.length - 1; i >= 0; i--) {
        if (data.inventory[i].kind === 'fish' && fishUids.delete(data.inventory[i].uid)) data.inventory.splice(i, 1);
      }
    }
    book.dishes[id] = portionCount(id) + 1;
    book.mealsCooked += 1;
    const learned = COOKING_RECIPES.filter((r) => r.unlockAfter <= book.mealsCooked && !book.unlockedRecipes.includes(r.id));
    book.unlockedRecipes.push(...learned.map((r) => r.id));
    if (plan.ingredients.some((item) => item.source === 'fish')) eventBus?.emit('inventory:updated', data.inventory);
    if (usedPort) eventBus?.emit('economy:changed', data.economy);
    notify();
    const learnedText = learned.length ? ` · 学会了${learned.map((r) => r.name).join('、')}` : '';
    return { ok: true, message: `${RECIPE_BY_ID.get(id).name}做好了${learnedText}。`, learned: learned.map((r) => r.id) };
  }

  function eat(id) {
    const recipe = RECIPE_BY_ID.get(id);
    if (!recipe || portionCount(id) < 1) return fail('餐篮里还没有这道料理。');
    const buff = MEAL_BUFFS[recipe.buff];
    takePortion(id);
    kitchen().activeBuff = { kind: recipe.buff, value: buff.value, day: gameState.data.day, dishId: id };
    notify();
    return { ok: true, message: `享用${recipe.name}，今日${buff.label}。` };
  }

  function getResident(npcId) {
    const profile = RESIDENT_BY_ID.get(npcId);
    if (!profile) return null;
    const rec = gameState.data.npcs[npcId];
    return {
      profile, friendship: rec?.friendship || 0, giftedToday: rec?.lastGiftDay === gameState.data.day,
      hasLesson: rec?.flags?.includes(lessonFlag) || false,
    };
  }

  function gift(npcId, dishId) {
    const resident = getResident(npcId);
    if (!resident || !RECIPE_BY_ID.has(dishId)) return fail('请选择一位邻居和一道料理。');
    if (resident.giftedToday) return fail('今天已经送过一份心意，明天再来吧。');
    if (portionCount(dishId) < 1) return fail('请先把这道料理装进餐篮。');
    const ctx = getCalendarDayContext(gameState.data.worldSeed, gameState.data.day);
    const baseDelta = resident.profile.favorites.includes(dishId) ? 24 : 10;
    const delta = ctx.isFestivalDay ? Math.round(baseDelta * 1.5) : baseDelta;
    const learned = !resident.hasLesson && resident.friendship + delta >= 30;
    const record = gameState.data.npcs[npcId] ??= { friendship: 0, lastTalkDay: 0, flags: [] };
    takePortion(dishId);
    record.lastGiftDay = gameState.data.day;
    if (learned) record.flags.push(lessonFlag);
    npcRelations.addFriendship(npcId, delta, 'cookingGift');
    notify();
    const extra = learned ? `，还教会了你「${resident.profile.baitRecipe.name}」` : '';
    const festNote = ctx.isFestivalDay ? `（${ctx.festival?.nameZh || '庆典'} ×1.5）` : '';
    return { ok: true, delta, learned, message: `${resident.profile.name}收下料理，好感 +${delta}${festNote}${extra}。` };
  }

  function craftBait(npcId) {
    const resident = getResident(npcId);
    if (!resident?.hasLesson) return fail('收到这份回礼手札后就能调制。');
    const recipe = resident.profile.baitRecipe;
    if (gameState.getStackCount(recipe.ingredient.id) < recipe.ingredient.qty) return fail(`还需要${recipe.ingredient.label}。`);
    gameState.addStackItem(recipe.ingredient.id, -recipe.ingredient.qty, { silent: true });
    gameState.addBait(recipe.baitId, recipe.qty);
    notify();
    return { ok: true, message: `${recipe.name} ×${recipe.qty} 已收进渔具箱。` };
  }

  function getCommission(npcId) {
    const profile = RESIDENT_BY_ID.get(npcId);
    if (!profile) return null;
    const book = kitchen();
    const day = gameState.data.day;
    const saved = book.commissions[npcId];
    if (saved && RECIPE_BY_ID.has(saved.dishId) && (!saved.completed || saved.completedDay === day)) {
      return { ...saved, accepted: true };
    }
    const ctx = getCalendarDayContext(gameState.data.worldSeed, day);
    const known = profile.favorites.filter((id) => book.unlockedRecipes.includes(id));
    const wantsWarm = ctx.seasonId === 'winter' || ctx.calendarWeather === 'sunshower' || ctx.calendarWeather === 'snowfall';
    const seasonalKnown = wantsWarm ? known.filter((id) => WARM_DISH_IDS.has(id)) : known;
    const pool = seasonalKnown.length ? seasonalKnown : known;
    const dishId = pool[(day - 1) % pool.length] || STARTER_RECIPES[0];
    return { dishId, accepted: false, completed: false, issuedDay: day };
  }

  function acceptCommission(npcId) {
    const offer = getCommission(npcId);
    if (!offer || offer.accepted) return fail('这份委托已经记入手册。');
    kitchen().commissions[npcId] = { dishId: offer.dishId, issuedDay: offer.issuedDay, completed: false };
    notify();
    return { ok: true, message: '委托已记下，做好饭再带来就行。' };
  }

  function deliverCommission(npcId) {
    const order = getCommission(npcId);
    if (!order?.accepted || order.completed) return fail('请先领一份今日委托。');
    if (portionCount(order.dishId) < 1) return fail('餐篮里还缺这道委托料理。');
    const record = kitchen().commissions[npcId];
    record.completed = true;
    record.completedDay = gameState.data.day;
    takePortion(order.dishId);
    gameState.addCoins(32);
    npcRelations.addFriendship(npcId, 12, 'cookingCommission');
    eventBus?.emit('request:completed', { request: { npcId, id: `kitchen_${npcId}_${order.issuedDay}` }, rewardCoins: 32 });
    notify();
    return { ok: true, message: '送餐完成，收到 32 贝币与 12 点好感。' };
  }

  function getTip(npcId) {
    const resident = RESIDENT_BY_ID.get(npcId);
    if (!resident) return '';
    const quote = economyEngine?.getQuote(resident.port, resident.good);
    const port = PORTS_BY_ID[resident.port].nameZh;
    const good = GOODS_BY_ID[resident.good].nameZh;
    if (!quote || !Number.isFinite(quote.ask) || !Number.isFinite(quote.bid)) return `${port}的${good}要等晨市开盘才有报价。`;
    return `第 ${gameState.data.day} 天，${port}的${good}买入要 ${quote.ask} 贝币，卖出可得 ${quote.bid} 贝币。`;
  }

  return { getPreview, cook, eat, gift, craftBait, getResident, getCommission, acceptCommission,
    deliverCommission, getTip, getActiveBuff, portionCount, getBook: kitchen };
}
