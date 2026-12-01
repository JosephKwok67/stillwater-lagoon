import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDefaultEconomyState } from '../src/data/economyCatalog.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { createHarborFleet } from '../src/town/harborFleet.js';
import {
  renderDrydockFisheryPanel,
  renderStewardsPanel,
  renderFarSeaChartsPanel,
} from '../src/economy/ui/FisheryStewardsPanel.js';

function makeHarness(day = 15, coins = 12000) {
  const data = {
    day,
    worldSeed: 20260401,
    coins,
    echoPoints: 0,
    clock: { minuteOfDay: 450, autoAdvance: false },
    inventory: [],
    stacks: {},
    economy: createDefaultEconomyState(day),
  };
  const gameState = {
    data,
    getStackCount: (k) => data.stacks[k] || 0,
    addStackItem: () => {},
    scheduleSave() {},
    saveNow() {},
  };
  const engine = createEconomyEngine({ gameState, eventBus: null });
  engine.initializeOnBoot();
  return { gameState, engine };
}

test('v2.6 Phase 4: FisheryStewardsPanel renders drydock, 2 fishing vessels, 8 zones, wage-jar stewards & far-sea charts', () => {
  const { engine } = makeHarness(15, 15000);
  const econ = engine.getEcon();
  engine.buildDrydock();
  engine.hireSteward('farmCraft');
  engine.topUpStewardWageJar('farmCraft', 300);

  const dryHtml = renderDrydockFisheryPanel({ econ, economyEngine: engine, day: 15 });
  assert.ok(dryHtml.includes('东港干船坞'));
  assert.ok(dryHtml.includes('浅湾拖网艇'));
  assert.ok(dryHtml.includes('远洋冷链船'));
  assert.ok(dryHtml.includes('静水南湾浅海渔场'));

  const stwHtml = renderStewardsPanel({ econ, economyEngine: engine });
  assert.ok(stwHtml.includes('工钱罐余额'));
  assert.ok(stwHtml.includes('300'));
  assert.ok(stwHtml.includes('田园工坊总管'));
  assert.ok(stwHtml.includes('海务大副'));

  const chartHtml = renderFarSeaChartsPanel({ econ, economyEngine: engine });
  assert.ok(chartHtml.includes('南洋琉璃群岛'));
  assert.ok(chartHtml.includes('霜雾极光峡湾'));
  assert.ok(chartHtml.includes('南洋海青琉璃瓷'));
  assert.ok(chartHtml.includes('极光冰海蜜蜡'));
});

test('v2.6 Phase 4: HarborFleet 3D East Harbor Drydock & 2 Fishing Vessels sync cleanly one-way from fishery state', () => {
  const group = new THREE.Group();
  const berths = [
    { approachWaypoints: [[140, 0, 60], [66.6, 0, -53]] },
    { approachWaypoints: [[145, 0, 64], [73.4, 0, -47.7]] },
  ];
  const fleet = createHarborFleet(group, berths);
  fleet.attach(new THREE.Group());

  // Unbuilt drydock keeps fishery root hidden!
  fleet.sync([], 'neutral', 10, 600, null, { drydockBuilt: false, vessels: {} });
  const dryGroup = group.getObjectByName('EastHarbor_Drydock_And_Fishery');
  assert.ok(dryGroup);
  assert.equal(dryGroup.visible, false);

  // Built drydock + 1 docked trawler + 1 sailing coldchain -> only trawler & drydock visible!
  fleet.sync([], 'neutral', 10, 600, null, {
    drydockBuilt: true,
    vessels: {
      f1_trawler: { owned: true, status: 'docked' },
      f2_coldchain: { owned: true, status: 'sailing' },
    },
  });
  assert.equal(dryGroup.visible, true);
  assert.equal(group.getObjectByName('EastHarbor_Drydock').visible, true);
  assert.equal(group.getObjectByName('Fishery_Vessel_f1_trawler').visible, true);
  assert.equal(group.getObjectByName('Fishery_Vessel_f2_coldchain').visible, false);
});
