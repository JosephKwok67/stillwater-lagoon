import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultEconomyState } from '../src/data/economyCatalog.js';
import { migrateEconomyToV9 } from '../src/economy/core/migrationV9.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { renderMarketHeraldBanner, renderTavernHeraldPanel } from '../src/economy/ui/TavernHeraldPanel.js';
import { renderPortGuildPanel } from '../src/economy/ui/PortGuildPanel.js';

function makeHarness(day = 12, coins = 6000) {
  const data = {
    day,
    worldSeed: 20260401,
    coins,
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

test('v2.6 Phase 3: TavernHeraldPanel renders active positive herald, tea stats & weekly contracts', () => {
  const { engine } = makeHarness(12, 5000);
  const econ = engine.getEcon();
  econ.tavern.herald.activeEvent = {
    id: 'herald_coral_lantern_banquet',
    titleZh: '珊瑚港海灯茶会',
    portId: 'coral_port',
    goodIds: ['artisan_bread', 'seafood_chowder'],
    pulse: 0.1,
    durationDays: 3,
    summaryZh: '珊瑚港举办海灯茶会，手工面包与海鲜浓汤走旺！',
    startDay: 11,
    endDay: 13,
  };

  const banner = renderMarketHeraldBanner(econ, 12, 'coral_port');
  assert.ok(banner.includes('珊瑚港海灯茶会'));
  assert.ok(banner.includes('+10%'));
  assert.equal(renderMarketHeraldBanner(econ, 12, 'whitecliff'), '');

  const html = renderTavernHeraldPanel({ econ, economyEngine: engine, day: 12 });
  assert.ok(html.includes('珊瑚港海灯茶会'));
  assert.ok(html.includes('请一壶海风茶'));
  assert.ok(html.includes('逾期零违约金'));
});

test('v2.6 Phase 3: PortGuildPanel renders Lv.1-5 ladder, Lv.3 24-slot transfer warehouse & chart fragments', () => {
  const { engine } = makeHarness(14, 15000);
  const econ = engine.getEcon();
  econ.portsExt.whitecliff.reputationExp = 200;
  econ.ports.whitecliff.warehouse.cliff_ore = { qty: 12, reserved: 0, avgCost: 24, bondedQty: 0 };

  // Upgrade to Lv.3 to unlock transfer warehouse
  assert.equal(engine.upgradePortGuild('whitecliff').ok, true);
  assert.equal(engine.upgradePortGuild('whitecliff').ok, true);
  assert.equal(engine.upgradePortGuild('whitecliff').ok, true);
  assert.equal(engine.depositToTransferWarehouse('whitecliff', 'cliff_ore', 5).ok, true);

  const html = renderPortGuildPanel({ econ, economyEngine: engine, selectedGuildPortId: 'whitecliff' });
  assert.ok(html.includes('Lv.3 / 5'));
  assert.ok(html.includes('已用 5/24'));
  assert.ok(html.includes('白崖铁锚徽'));
  assert.ok(html.includes('南洋琉璃群岛'));
  assert.ok(html.includes('霜雾极光峡湾'));
});

test('v2.6 Phase 3: Schema v9 preserves lastTeaDay & transferWarehouse across repeated migration', () => {
  const econ = createDefaultEconomyState(15);
  migrateEconomyToV9(econ, 15);
  econ.tavern.lastTeaDay = 15;
  econ.tavern.teaTreatsCount = 4;
  econ.portsExt.coral_port.guildLevel = 3;
  econ.portsExt.coral_port.transferWarehouse = { coral_spice: 6 };

  const snap1 = JSON.stringify(migrateEconomyToV9(econ, 15));
  const snap2 = JSON.stringify(migrateEconomyToV9(econ, 15));
  assert.equal(snap1, snap2);
  assert.equal(econ.tavern.lastTeaDay, 15);
  assert.equal(econ.portsExt.coral_port.transferWarehouse.coral_spice, 6);
});
