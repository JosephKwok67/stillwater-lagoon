import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventBus } from '../src/core/eventBus.js';
import { createGameState, CURRENT_SAVE_VERSION, getDailyCookingBuff } from '../src/core/gameState.js';
import { createCookingSystem } from '../src/systems/cookingSystem.js';
import { createNpcRelationsSystem } from '../src/systems/npcRelations.js';
import { COOKING_RECIPES } from '../src/data/cookingCatalog.js';
import { placeDecoration } from '../src/town/plazaDecor.js';
import { createHarborFleet, getFleetPlacement } from '../src/town/harborFleet.js';
import { createLazyPanel } from '../src/core/lazyPanel.js';
import * as THREE from 'three';

const fish = (uid, speciesId = 'red_sea_bream') => ({ kind: 'fish', uid, speciesId, grade: '普通', lengthCm: 24 });
const stack = (qty, reserved = 0) => ({ qty, reserved, avgCost: 16, bondedQty: 0 });
const bread = 'dish_wheat_fish_sandwich';
const bream = 'dish_grilled_bream';

function game(saved) {
  let persisted = saved ? JSON.stringify(saved) : null;
  globalThis.window = {
    localStorage: { getItem: () => persisted, setItem: (_, value) => { persisted = value; } },
    setTimeout: () => 1,
  };
  const eventBus = createEventBus();
  const gameState = createGameState(eventBus);
  const npcRelations = createNpcRelationsSystem({ gameState, eventBus });
  const cooking = createCookingSystem({ gameState, eventBus, npcRelations, economyEngine: { getQuote: () => ({ ask: 44, bid: 40 }) } });
  return { gameState, cooking, npcRelations, persisted: () => JSON.parse(persisted) };
}

test('versions 1, 4 and 5 load all existing content and v6 round trips idempotently', () => {
  for (const version of [1, 4, 5]) {
    const base = game().gameState.data;
    const save = { ...base, version, day: 15, coins: 817, inventory: [fish('old')], fishDex: { red_sea_bream: { caughtCount: 5 } },
      stacks: { crop_wheat: 5 }, farmPlots: base.farmPlots.map((plot) => ({ ...plot, cropId: 'crop_tomato' })) };
    if (version < 5) delete save.economy;
    else {
      save.economy.builtWorkshops.vacant_west = { id: 'workshop_glass_pearl', builtDay: 10 };
      save.economy.decorationBadges = 3;
    }
    delete save.plazaDecor;
    delete save.cooking;
    const state = game(save);
    const migrated = state.gameState.data;
    assert.equal(migrated.version, CURRENT_SAVE_VERSION);
    assert.equal(migrated.coins, 817);
    assert.deepEqual(migrated.inventory, save.inventory);
    assert.deepEqual(migrated.fishDex, save.fishDex);
    assert.deepEqual(migrated.stacks, save.stacks);
    assert.deepEqual(migrated.farmPlots, save.farmPlots);
    if (version === 5) assert.deepEqual(migrated.economy, save.economy);
    assert.equal(Object.keys(migrated.npcs).length, 7);
    assert.deepEqual(game(state.persisted()).gameState.data, migrated);
  }
});

test('cooking respects reserved stock and cannot partially consume a failed order', () => {
  const { gameState, cooking } = game();
  const data = gameState.data;
  data.inventory = [fish('protected'), fish('chosen')];
  const salt = data.economy.ports.stillwater.warehouse.sea_salt = stack(2, 2);
  assert.equal(cooking.cook(bream, { red_sea_bream: 'chosen' }).ok, false);
  assert.equal(data.inventory.length, 2);
  salt.reserved = 1;
  assert.equal(cooking.cook(bream, { red_sea_bream: 'missing' }).ok, false);
  assert.equal(salt.qty, 2);
  assert.equal(cooking.cook(bream, { red_sea_bream: 'chosen' }).ok, true);
  assert.equal(salt.qty, salt.reserved);
  assert.deepEqual(data.inventory.map(({ uid }) => uid), ['protected']);
  assert.equal(cooking.portionCount(bream), 1);
});

test('an islander can eat one buff at a time and the next day clears it', () => {
  const { gameState, cooking } = game();
  assert.equal(COOKING_RECIPES.length, 12);
  gameState.data.cooking.dishes = { [bread]: 1, [bream]: 1 };
  assert.ok(cooking.eat(bread).ok);
  assert.equal(getDailyCookingBuff(gameState.data, 'walk'), .15);
  assert.ok(cooking.eat(bream).ok);
  assert.equal(getDailyCookingBuff(gameState.data, 'walk'), 0);
  assert.equal(getDailyCookingBuff(gameState.data, 'cast'), .15);
  assert.equal(cooking.eat(bream).ok, false);
  gameState.advanceCalendarDay();
  assert.equal(cooking.getActiveBuff(), null);
  assert.equal(gameState.data.cooking.activeBuff, null);
});

test('all seven residents accept one gift per day and teach a usable recipe', () => {
  const { gameState, cooking, npcRelations } = game();
  const residents = npcRelations.getAllSummaries();
  assert.equal(residents.length, 7);
  for (const { npcId } of residents) {
    const resident = cooking.getResident(npcId);
    const favorite = resident.profile.favorites[0];
    npcRelations.addFriendship(npcId, 20);
    gameState.data.cooking.dishes[favorite] = 2;
    const result = cooking.gift(npcId, favorite);
    assert.ok(result.ok && result.learned && result.delta === 24);
    assert.equal(cooking.gift(npcId, favorite).ok, false);
    assert.match(cooking.getTip(npcId), /44 贝币/);
    const { ingredient, baitId, qty } = resident.profile.baitRecipe;
    gameState.addStackItem(ingredient.id, ingredient.qty);
    const before = gameState.data.equipment.baitCounts[baitId] || 0;
    assert.ok(cooking.craftBait(npcId).ok);
    assert.equal(gameState.data.equipment.baitCounts[baitId], before + qty);
  }
});

test('a commission can cross dawn until delivered, with one reward per day', () => {
  const { gameState, cooking } = game();
  const id = 'npc_chef';
  assert.ok(cooking.acceptCommission(id).ok);
  const pending = cooking.getCommission(id);
  gameState.advanceCalendarDay();
  assert.equal(cooking.getCommission(id).issuedDay, pending.issuedDay);
  const before = gameState.data.coins;
  assert.equal(cooking.deliverCommission(id).ok, false);
  gameState.data.cooking.dishes[pending.dishId] = 1;
  assert.ok(cooking.deliverCommission(id).ok);
  assert.equal(cooking.deliverCommission(id).ok, false);
  assert.equal(gameState.data.coins, before + 32);
});

test('decor records cost exactly one badge and cannot be repeated or overdrawn', () => {
  const state = game().gameState.data;
  state.economy.decorationBadges = 1;
  assert.equal(placeDecoration(state, 'invalid'), false);
  assert.equal(placeDecoration(state, 'market_fountain'), true);
  assert.equal(placeDecoration(state, 'market_fountain'), false);
  assert.equal(placeDecoration(state, 'bay_tree'), false);
  assert.equal(state.economy.decorationBadges, 0);
  assert.deepEqual(game(state).gameState.data.plazaDecor, { market_fountain: true });
});

test('fleet uses existing berth/voyage state and updates four real slots', () => {
  const ships = [1, 2, 3, 4].map((slot) => ({ slot, unlocked: true, portId: 'stillwater', status: 'docked' }));
  const group = new THREE.Group();
  const berths = [
    { approachWaypoints: [[88, 0, 5], [67, 0, -53]] },
    { approachWaypoints: [[89, 0, 6], [74, 0, -48]] },
  ];
  const fleet = createHarborFleet(group, berths);
  fleet.sync(ships, 'open_trade', 8, 420);
  assert.ok(fleet.attach(new THREE.Group()));
  fleet.update(.05, 1);
  assert.equal(group.children.filter((item) => item.visible).length, 4);
  assert.equal(fleet.colliders.filter((c) => c.radius > 0).length, 8);
  const sailing = { ...ships[0], status: 'sailing', voyage: { arrivalDay: 9, travelDays: 1, fromPort: 'stillwater', toPort: 'whitecliff' } };
  assert.equal(getFleetPlacement(sailing, 8, 1080).position, 1);
  assert.equal(getFleetPlacement(sailing, 9, 420).position, 0);
  fleet.sync([{ ...ships[0], portId: 'whitecliff' }, ships[2]], 'neutral', 9, 420);
  fleet.update(.05, 2);
  assert.equal(group.children.filter((item) => item.visible).length, 1);
  assert.equal(fleet.colliders.filter((c) => c.radius > 0).length, 2);
});

test('a pending lazy panel can be canceled and can retry failed imports', async () => {
  let resolve;
  let active = false;
  const panel = { open() { active = true; }, close() { active = false; }, isOpen: () => active };
  const proxy = createLazyPanel(() => new Promise((done) => { resolve = done; }), assert.fail);
  const opening = proxy.open();
  assert.equal(proxy.isOpen(), true);
  proxy.close();
  resolve(panel);
  await opening;
  assert.equal(active, false);
  await proxy.open();
  assert.equal(active, true);
  let attempts = 0;
  let errors = 0;
  const retry = createLazyPanel(async () => { if (++attempts === 1) throw new Error('chunk unavailable'); return panel; }, () => errors++);
  await retry.open();
  await retry.open();
  assert.equal(errors, 1);
  assert.equal(attempts, 2);
});
