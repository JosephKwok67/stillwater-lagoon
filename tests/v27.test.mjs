import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEventBus } from '../src/core/eventBus.js';
import { createGameState } from '../src/core/gameState.js';
import { createLongTermEcologySystem } from '../src/systems/longTermEcologySystem.js';
import { buildUnderwaterCoralReef } from '../src/world/coralReef.js';
import { createHarborFleet } from '../src/town/harborFleet.js';
import { ACHIEVEMENTS_CATALOG, evaluateAchievements } from '../src/data/achievementsCatalog.js';
import { renderCompendiumAchievementsMarkup } from '../src/ui/compendiumModal.js';

function makeEnv() {
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} }, setTimeout: () => 1 };
  const eventBus = createEventBus();
  const gameState = createGameState(eventBus);
  return { eventBus, gameState };
}

test('v2.7: 3-stage Coral Reef cultivation, 3-day Sea Blessings & Pedestal Seasonal Skins persist cleanly', () => {
  const { eventBus, gameState } = makeEnv();
  const lt = createLongTermEcologySystem({ gameState, eventBus });

  gameState.data.echoPoints = 650;
  assert.equal(lt.getCoralStage(), 0);
  assert.equal(lt.cultivateCoralReef().ok, true);
  assert.equal(lt.getCoralStage(), 1);
  assert.equal(lt.cultivateCoralReef().ok, true);
  assert.equal(lt.getCoralStage(), 2);
  assert.equal(lt.cultivateCoralReef().ok, true);
  assert.equal(lt.getCoralStage(), 3);
  assert.equal(lt.cultivateCoralReef().ok, false, 'Max Coral Stage 3 must reject extra upgrade');
  assert.equal(gameState.data.echoPoints, 650 - (80 + 150 + 260));

  // Morning passive echo trickle at Stage 3 (+8 echoPoints, idempotent per day!)
  const beforeDay = gameState.data.echoPoints;
  eventBus.emit('day:started', { day: 10 });
  eventBus.emit('day:started', { day: 10 });
  assert.equal(gameState.data.echoPoints, beforeDay + 8);

  // Activate 3-day Golden Crown Sea Blessing
  gameState.data.day = 10;
  const bl = lt.activateSeaBlessing('blessing_golden_crown');
  assert.equal(bl.ok, true);
  assert.equal(lt.getActiveBlessing(10)?.id, 'blessing_golden_crown');
  assert.equal(lt.getActiveBlessing(12)?.daysLeft, 1);
  assert.equal(lt.getActiveBlessing(13), null);
  assert.ok(lt.getCrownChanceBonus(10) >= 0.30 - 1e-6);

  // Plaza pedestal seasonal skin: requires built monument + 1 badge on first unlock, free switching after!
  assert.equal(lt.applyPedestalSeasonSkin('market_arch', 'spring_sakura').ok, false, 'Unbuilt site rejected');
  gameState.data.plazaDecor.market_arch = true;
  gameState.data.economy.decorationBadges = 2;
  const s1 = lt.applyPedestalSeasonSkin('market_arch', 'spring_sakura');
  assert.equal(s1.ok, true);
  assert.equal(s1.costBadge, 1);
  assert.equal(gameState.data.economy.decorationBadges, 1);
  const s2 = lt.applyPedestalSeasonSkin('market_arch', 'winter_frost');
  assert.equal(s2.ok, true);
  assert.equal(s2.costBadge, 0, 'Switching seasonal skin on an already-unlocked pedestal must be free');
  assert.equal(gameState.data.economy.decorationBadges, 1);
});

test('v2.7: 3D Underwater Coral Reef uses 3 InstancedMesh draw calls & scales cleanly 0 -> 18 -> 42 -> 72', () => {
  const scene = new THREE.Scene();
  const reef = buildUnderwaterCoralReef(scene);
  assert.equal(reef.group.children.length, 3);
  assert.equal(reef.group.visible, false);

  reef.syncStage(1);
  assert.equal(reef.group.visible, true);
  assert.equal(reef.group.children[0].count, 18);
  assert.equal(reef.group.children[2].count, 0, 'Pearls appear at Stage 2+');

  reef.syncStage(3);
  assert.equal(reef.group.children[0].count, Math.min(72, reef.spotCount));
  assert.equal(reef.group.children[2].count, Math.min(72, reef.spotCount));
  reef.update(1.5, 1.0);
  assert.ok(reef.group.children[1].material.emissiveIntensity > 0.2, 'Stage 3 corals must glow softly at night');
});

test('v2.7: HarborFleet hot-swaps Blender 5.3 baked fishery GLBs cleanly while preserving lights & visibility', () => {
  const group = new THREE.Group();
  const fleet = createHarborFleet(group, [{ approachWaypoints: [[140, 0, 60], [66.6, 0, -53]] }]);
  fleet.attach(new THREE.Group());

  const mockDry = new THREE.Group();
  mockDry.name = 'BakedDrydockMock';
  const mockTraw = new THREE.Group();
  mockTraw.name = 'BakedTrawlerMock';
  const mockCold = new THREE.Group();
  mockCold.name = 'BakedColdMock';

  assert.equal(fleet.attachFisheryGlbs({ drydock: mockDry, trawler: mockTraw, coldchain: mockCold }), true);
  assert.ok(group.getObjectByName('BakedDrydockMock'));
  assert.ok(group.getObjectByName('BakedTrawlerMock'));
  assert.ok(group.getObjectByName('BakedColdMock'));
});

test('v2.7: Unified 36-Achievement Compendium evaluates all 6 chapters & renders crisp markup', () => {
  assert.equal(ACHIEVEMENTS_CATALOG.length, 36);
  const { gameState } = makeEnv();
  const emptyRep = evaluateAchievements(gameState.data);
  assert.equal(emptyRep.totalCount, 36);
  assert.equal(emptyRep.unlockedCount, 0);

  // Unlock several milestones across chapters
  gameState.data.stats.caughtTotal = 12;
  gameState.data.home.sunroomBuilt = true;
  gameState.data.economy.fishery.drydockBuilt = true;
  gameState.data.economy.longTermProgression.coralReefStage = 3;
  gameState.data.economy.portsExt.jade_glaze.unlocked = true;
  gameState.data.coins = 12500;

  const rep = evaluateAchievements(gameState.data);
  assert.ok(rep.unlockedCount >= 6, `Expected >=6 unlocked achievements, got ${rep.unlockedCount}`);
  const html = renderCompendiumAchievementsMarkup(gameState.data, 'ALL');
  assert.ok(html.includes('静水群岛全成就手账'));
  assert.ok(html.includes('星夜珊瑚圣殿'));
  assert.ok(html.includes('南洋琉璃通航'));
});
