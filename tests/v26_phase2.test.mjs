import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEventBus } from '../src/core/eventBus.js';
import { createGameState } from '../src/core/gameState.js';
import { createEconomyEngine } from '../src/systems/economyEngine.js';
import { renderPriceSparklineSvg, renderCrossPortSpreadChip } from '../src/economy/ui/PriceSparklineSvg.js';
import { renderTradeMapPanel } from '../src/economy/ui/TradeMapPanel.js';
import {
  renderSailCrestSvg,
  renderAutoRoutePanel,
  renderShipyardModsPanel,
} from '../src/economy/ui/FleetShipyardModal.js';

function makeEnv(day = 6, coins = 3000) {
  globalThis.window = {
    localStorage: { getItem: () => null, setItem: () => {} },
    setTimeout: () => 1,
  };
  const eventBus = createEventBus();
  const gameState = createGameState(eventBus);
  gameState.data.day = day;
  gameState.data.coins = coins;
  const economy = createEconomyEngine({ gameState, eventBus });
  economy.initializeOnBoot();
  return { gameState, economy };
}

test('v2.6 Phase 2: PriceSparklineSvg generates valid native SVG for 1..14 day series & cross-port spread chips', () => {
  const flatSvg = renderPriceSparklineSvg([1.0]);
  assert.ok(flatSvg.startsWith('<svg') && flatSvg.includes('<polyline') && flatSvg.includes('100%'));

  const upSvg = renderPriceSparklineSvg([0.85, 0.92, 1.05, 1.18, 1.24]);
  assert.ok(upSvg.includes('#268468'), 'Rising trend must render emerald stroke');

  const downSvg = renderPriceSparklineSvg([1.22, 1.14, 1.02, 0.91]);
  assert.ok(downSvg.includes('#c84b34'), 'Falling trend must render coral stroke');

  const { economy } = makeEnv(5, 800);
  const spreadHtml = renderCrossPortSpreadChip(economy.getEcon(), 'ship_rigging', 'stillwater');
  assert.ok(spreadHtml.includes('白崖岛') && spreadHtml.includes('+'), `Expected positive Whitecliff spread for ship_rigging, got: ${spreadHtml}`);
});

test('v2.6 Phase 2: TradeMapPanel renders all 5 overseas ports (3 near + 2 far mystery/unlocked) & live sailing ships', () => {
  const { economy } = makeEnv(6, 2000);
  const econ = economy.getEcon();
  const htmlLocked = renderTradeMapPanel({
    econ,
    economyEngine: economy,
    fromPortId: 'stillwater',
    selectedDestPort: 'whitecliff',
  });
  assert.ok(htmlLocked.includes('珊瑚港') && htmlLocked.includes('白崖岛') && htmlLocked.includes('王都港'));
  assert.ok(htmlLocked.includes('琉璃岛') && htmlLocked.includes('极光湾'));
  assert.ok(htmlLocked.includes('🔒 海图 0/4'), 'Locked far-sea ports must show 4-fragment chart progress');

  // Unlock Jade Glaze & simulate a sailing ship
  econ.portsExt.jade_glaze.unlocked = true;
  econ.portsExt.jade_glaze.guildLevel = 2;
  econ.fleet.ships[0].status = 'sailing';
  econ.fleet.ships[0].voyage = { fromPort: 'stillwater', toPort: 'whitecliff', arrivalDay: 7, isAutoDispatched: true };
  const htmlUnlocked = renderTradeMapPanel({
    econ,
    economyEngine: economy,
    fromPortId: 'stillwater',
    selectedDestPort: 'whitecliff',
  });
  assert.ok(htmlUnlocked.includes('琉璃岛') && htmlUnlocked.includes('🏛️Lv.2'));
  assert.ok(htmlUnlocked.includes('eco-sailing-marker') && htmlUnlocked.includes('托管'));
});

test('v2.6 Phase 2: FleetShipyardModal renders auto-route workbench, 6 craftable mods & 6 SVG sail crests', () => {
  const { economy } = makeEnv(6, 3000);
  const econ = economy.getEcon();
  econ.fleet.ships[0].unlocked = true;

  const autoHtml = renderAutoRoutePanel({ econ, economyEngine: economy, selectedShipSlot: 1 });
  assert.ok(autoHtml.includes('零花钱安全垫') && autoHtml.includes('去程') && autoHtml.includes('回程'));

  const yardHtml = renderShipyardModsPanel({ econ, economyEngine: economy, selectedShipSlot: 1 });
  assert.ok(yardHtml.includes('亚麻顺风球帆') && yardHtml.includes('碎冰保鲜货舱') && yardHtml.includes('尾流轻曳拖网'));
  assert.ok(yardHtml.includes('静水碧波徽') && yardHtml.includes('极光蓝鲸徽'));

  const crestSvg = renderSailCrestSvg('crest_aurora_whale', 32);
  assert.ok(crestSvg.includes('<svg') && crestSvg.includes('#3978a8'));
});
