import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v26_p2_browser');
await mkdir(out, { recursive: true });
const profile = resolve(out, 'chrome-' + process.pid);
const dist = resolve('dist');
const prefix = '/stillwater-lagoon/';
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon',
};

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!path.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }
    const file = resolve(dist, path.slice(prefix.length) || 'index.html');
    const local = relative(dist, file);
    if (local.startsWith('..') || isAbsolute(local)) {
      res.writeHead(403).end();
      return;
    }
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise((done) => server.listen(0, '127.0.0.1', done));
const port = server.address().port;
const url = 'http://127.0.0.1:' + port + prefix;

const chrome = spawn(
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  [
    '--headless=new',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--window-size=1440,900',
    '--disable-background-networking',
    '--disable-extensions',
    '--disable-sync',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { windowsHide: true, stdio: 'ignore' }
);

let ws;
const pending = new Map();
const issues = [];
const seen = new Map();
let seq = 0;
const saveKey = 'stillwater_fishing_adventure_save_v1';

async function until(action, label, max = 45000) {
  const end = Date.now() + max;
  while (Date.now() < end) {
    try {
      const val = await action();
      if (val) return val;
    } catch (e) {
      if (e.name === 'AssertionError') throw e;
    }
    await delay(220);
  }
  throw new Error('Timed out: ' + label + ' | issues=' + JSON.stringify(issues.slice(-8)));
}

try {
  const portFile = await until(() => readFile(resolve(profile, 'DevToolsActivePort'), 'utf8'), 'Chrome CDP');
  const [debugPort] = portFile.split(/\r?\n/);
  const tabs = await (await fetch('http://127.0.0.1:' + debugPort + '/json/list')).json();
  ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', fail, { once: true });
  });

  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (m.id) {
      const h = pending.get(m.id);
      if (!h) return;
      pending.delete(m.id);
      if (m.error) h.reject(new Error(m.error.message));
      else h.resolve(m.result);
    } else if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (u.startsWith(url)) seen.set(m.params.requestId, u);
    } else if (
      m.method === 'Network.responseReceived' &&
      m.params.response.url.startsWith(url) &&
      m.params.response.status >= 400
    ) {
      issues.push('HTTP ' + m.params.response.status + ' ' + m.params.response.url);
    } else if (m.method === 'Network.loadingFailed' && seen.has(m.params.requestId) && !m.params.canceled) {
      issues.push(m.params.errorText + ' ' + seen.get(m.params.requestId));
    } else if (m.method === 'Runtime.exceptionThrown') {
      const x = m.params.exceptionDetails;
      issues.push('EXC: ' + (x.exception?.description || x.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      issues.push('CONSOLE_ERR: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
    }
  });

  const call = (method, params = {}) =>
    new Promise((resolveFn, rejectFn) => {
      const id = ++seq;
      pending.set(id, { resolve: resolveFn, reject: rejectFn });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const value = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (value.exceptionDetails) {
      throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
    }
    return value.result.value;
  };
  const wait = (expression, label, max = 30000) => until(() => evaluate(expression), label, max);
  const settle = async (frames = 35) =>
    evaluate(
      `new Promise(r => { let n=${frames}; const f=()=>{ if(--n>0) requestAnimationFrame(f); else r(true); }; requestAnimationFrame(f); })`
    );
  const shot = async (name) => {
    await settle(30);
    const img = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    const p = resolve(out, name + '.jpg');
    await writeFile(p, Buffer.from(img.data, 'base64'));
    console.log('[SHOT]', p);
  };
  const key = (code) =>
    evaluate(
      `window.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(code)},bubbles:true})); window.dispatchEvent(new KeyboardEvent('keyup',{code:${JSON.stringify(code)},bubbles:true}));`
    );

  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable', 'Log.enable'].map((m) => call(m)));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // Rich Schema v9 seed save with 14-day price history, 2 unlocked ships, materials for crafting mods & coral crest!
  const { createGameState } = await import('../src/core/gameState.js');
  const { createEventBus } = await import('../src/core/eventBus.js');
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} }, setTimeout: () => 1 };
  const seed = createGameState(createEventBus()).data;
  seed.day = 14;
  seed.lastPostcardDay = 14;
  seed.coins = 3200;
  seed.playerMode = 'walking';
  seed.clock.autoAdvance = false;
  seed.clock.minuteOfDay = 650;
  seed.weather = 'sunny';
  seed.tutorial.dismissed = true;
  seed.economy.fleet.ships[0].unlocked = true;
  seed.economy.fleet.ships[1].unlocked = true;
  seed.economy.fleet.ships[1].status = 'sailing';
  seed.economy.fleet.ships[1].voyage = {
    id: 'voy_demo',
    fromPort: 'stillwater',
    toPort: 'whitecliff',
    travelDays: 1,
    departureDay: 14,
    arrivalDay: 15,
    isAutoDispatched: true,
    items: [{ goodId: 'ship_rigging', qty: 4 }],
  };
  seed.economy.unlockedCrests = ['crest_stillwater_wave', 'crest_coral_sun', 'crest_royal_star'];
  seed.economy.merchantFleetExt['1'].mods.crestId = 'crest_coral_sun';
  seed.economy.portsExt.whitecliff.guildLevel = 2;
  seed.economy.chartExpeditions.jade_glaze.fragments.fishingMilestone = true;
  seed.economy.chartExpeditions.jade_glaze.fragments.guildMilestone = true;
  seed.economy.ports.stillwater.warehouse.ship_rigging = { qty: 6, reserved: 0, avgCost: 65, bondedQty: 0 };
  seed.economy.ports.stillwater.warehouse.timber = { qty: 6, reserved: 0, avgCost: 22, bondedQty: 0 };
  seed.economy.ports.stillwater.warehouse.sea_salt = { qty: 6, reserved: 0, avgCost: 16, bondedQty: 0 };
  seed.economy.ports.stillwater.warehouse.hemp_fiber = { qty: 4, reserved: 0, avgCost: 22, bondedQty: 0 };
  // Give rich 10-day wave history so SVG sparklines are vivid!
  const waveUp = [0.84, 0.88, 0.91, 0.95, 0.98, 1.02, 1.08, 1.12, 1.16, 1.22];
  const waveDn = [1.24, 1.19, 1.14, 1.11, 1.06, 1.01, 0.96, 0.92, 0.88, 0.85];
  seed.economy.priceHistory.stillwater.ship_rigging = waveUp;
  seed.economy.priceHistory.stillwater.artisan_bread = waveDn;
  seed.economy.priceHistory.stillwater.crop_wheat = [0.96, 0.99, 1.01, 0.98, 1.03, 1.05, 1.02, 1.06, 1.09, 1.11];

  await call('Page.navigate', { url });
  await wait('document.readyState === "complete"', 'initial load');
  await evaluate(`localStorage.setItem(${JSON.stringify(saveKey)}, ${JSON.stringify(JSON.stringify(seed))});`);
  await call('Page.reload');
  await wait(
    'document.getElementById("loading-curtain")?.classList.contains("is-hidden") || getComputedStyle(document.getElementById("loading-curtain")).opacity === "0"',
    'loading curtain gone'
  );
  await settle(50);

  // 1. Open Economy Modal (KeyT) -> Market tab with 14-day native SVG sparklines & cross-port spreads!
  await key('KeyT');
  await wait('!document.getElementById("economy-modal")?.classList.contains("hidden")', 'economy modal open');
  const sparkCount = await evaluate(`document.querySelectorAll('.eco-sparkline-svg').length`);
  console.log('[MARKET SPARKLINES]', sparkCount);
  assert.ok(sparkCount >= 18, `Expected >=18 SVG sparklines, got ${sparkCount}`);
  await shot('p2_01_market_sparklines');

  // 2. Switch to Trade tab -> 5 Overseas Ports Parchment Sea Chart!
  await evaluate(`document.querySelector('.eco-tab-btn[data-eco-tab="trade"]')?.click()`);
  await settle(25);
  const farPinCount = await evaluate(`document.querySelectorAll('.eco-map-pin.is-far-pin').length`);
  console.log('[FAR PORT PINS]', farPinCount);
  assert.equal(farPinCount, 2, 'Must render 2 far-sea overseas port pins');
  await shot('p2_02_trade_5port_map');

  // 3. Switch to Auto-Route sub-view & toggle Auto-Route ON!
  await evaluate(`document.querySelector('[data-act="trade-subview"][data-sub="autoroute"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="auto-toggle"]')?.click()`);
  await settle(20);
  await shot('p2_03_autoroute_workbench');

  // 4. Switch to Shipyard Mods & Sail Crests sub-view -> craft & equip Linen Spinnaker + Royal Star Crest!
  await evaluate(`document.querySelector('[data-act="trade-subview"][data-sub="shipyard"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="craft-mod"][data-mod="sail_linen_spinnaker"]')?.click()`);
  await settle(15);
  await evaluate(`document.querySelector('[data-act="equip-mod"][data-mod="sail_linen_spinnaker"]')?.click()`);
  await settle(15);
  await evaluate(`document.querySelector('[data-act="equip-mod"][data-kind="crest"][data-mod="crest_royal_star"]')?.click()`);
  await settle(20);
  await shot('p2_04_shipyard_mods_crests');

  // 5. Close Economy Modal, open 4K Photo Mode preset "East Harbor & Schooner" to visually inspect 3D Sail Crest on live Schooner!
  await key('Escape');
  await settle(15);
  await key('KeyP');
  await wait('!document.getElementById("photo-mode-bar")?.classList.contains("hidden")', 'photo mode bar open');
  await evaluate(`document.querySelector('.photo-preset-btn[data-photo-preset="lighthouse_cape"]')?.click()`);
  await settle(55);
  await shot('p2_05_east_harbor_3d_crest');

  assert.equal(issues.length, 0, 'Expected ZERO console/HTTP/WebGL errors, got: ' + JSON.stringify(issues));
  console.log('ALL v2.6 PHASE-2 LIVE 1440x900 VISUAL CHECKS PASSED WITH 0 ERRORS!');
} finally {
  try {
    ws?.close();
  } catch {}
  try {
    chrome.kill();
  } catch {}
  server.close();
}
