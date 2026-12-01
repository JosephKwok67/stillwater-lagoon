import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v26_p4_browser');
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
  const settle = async (frames = 30) =>
    evaluate(
      `new Promise(r => { let n=${frames}; const f=()=>{ if(--n>0) requestAnimationFrame(f); else r(true); }; requestAnimationFrame(f); })`
    );
  const shot = async (name) => {
    await settle(25);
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

  // Rich endgame Schema v9 save: ready to build Drydock + 2 Vessels, hire Stewards, and unlock Jade Glaze Far-Sea Port!
  const { createGameState } = await import('../src/core/gameState.js');
  const { createEventBus } = await import('../src/core/eventBus.js');
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} }, setTimeout: () => 1 };
  const seed = createGameState(createEventBus()).data;
  seed.day = 18;
  seed.lastPostcardDay = 18;
  seed.coins = 26000;
  seed.playerMode = 'walking';
  seed.clock.autoAdvance = false;
  seed.clock.minuteOfDay = 650;
  seed.weather = 'sunny';
  seed.tutorial.dismissed = true;
  seed.economy.processedPhases = { D18_morning: true };
  seed.economy.settlementMarks = { lastMorningDay: 18, lastEveningDay: 17 };
  seed.economy.fleet.ships[0].unlocked = true;
  seed.economy.fleet.ships[1].unlocked = true;
  seed.economy.ports.stillwater.warehouse.timber = { qty: 14, reserved: 0, avgCost: 22, bondedQty: 0 };
  seed.economy.ports.stillwater.warehouse.ship_rigging = { qty: 8, reserved: 0, avgCost: 66, bondedQty: 0 };
  seed.economy.ports.stillwater.warehouse.glass_tools = { qty: 6, reserved: 0, avgCost: 92, bondedQty: 0 };
  seed.economy.fishery.stakedZones.near_shallows.discoveredSpecies = ['koi', 'bream', 'horse_mackerel'];
  seed.economy.fishery.stakedZones.reef_driftwood.discoveredSpecies = ['seahorse', 'tuna', 'squid'];
  seed.economy.portsExt.whitecliff.guildLevel = 2;
  seed.economy.tavern.teaTreatsCount = 3;
  seed.economy.tavern.contracts.completedCount = 2;

  await call('Page.navigate', { url });
  await wait('document.readyState === "complete"', 'initial load');
  await evaluate(`localStorage.setItem(${JSON.stringify(saveKey)}, ${JSON.stringify(JSON.stringify(seed))});`);
  await call('Page.reload');
  await wait(
    'document.getElementById("loading-curtain")?.classList.contains("is-hidden") || getComputedStyle(document.getElementById("loading-curtain")).opacity === "0"',
    'loading curtain gone'
  );
  await settle(45);

  // 1. Open Economy Modal -> Fishery & Stewards tab -> Build Drydock, stake 2 zones, build BOTH fishing vessels!
  await key('KeyT');
  await wait('!document.getElementById("economy-modal")?.classList.contains("hidden")', 'economy modal open');
  await evaluate(`document.querySelector('.eco-tab-btn[data-eco-tab="fishery"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="build-drydock"]')?.click()`);
  await settle(15);
  await evaluate(`document.querySelector('[data-act="stake-zone"][data-zone="near_shallows"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="stake-zone"][data-zone="reef_driftwood"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="build-vessel"][data-vessel="f1_trawler"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="build-vessel"][data-vessel="f2_coldchain"]')?.click()`);
  await settle(20);
  await shot('p4_01_drydock_and_vessels');

  // 2. Switch to Wage-Jar Stewards sub-view -> hire both stewards, top up jars, enable ON!
  await evaluate(`document.querySelector('[data-act="fishery-subview"][data-sub="stewards"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="hire-steward"][data-steward="farmCraft"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="hire-steward"][data-steward="maritime"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="steward-topup"][data-steward="farmCraft"][data-amt="350"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="steward-topup"][data-steward="maritime"][data-amt="350"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="steward-toggle"][data-steward="farmCraft"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('[data-act="steward-toggle"][data-steward="maritime"]')?.click()`);
  await settle(20);
  await shot('p4_02_wage_jar_stewards');

  // 3. Switch to Far-Sea Charts sub-view -> assemble Jade Glaze chart (4/4 ready!) -> jump straight to Jade Glaze market!
  await evaluate(`document.querySelector('[data-act="fishery-subview"][data-sub="charts"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="assemble-chart"][data-port="jade_glaze"]')?.click()`);
  await settle(20);
  await shot('p4_03_farsea_chart_unlocked');

  // Jump to Jade Glaze live Market tab to verify Far-Sea specialty goods quoting cleanly!
  await evaluate(`document.querySelector('[data-act="jump-far-market"][data-port="jade_glaze"]')?.click()`);
  await settle(20);
  const hasJadePorc = await evaluate(`document.body.innerText.includes('南洋海青琉璃瓷')`);
  assert.equal(hasJadePorc, true, 'Unlocked Jade Glaze market must quote Far-Sea Jade Porcelain');
  await shot('p4_04_jade_glaze_live_market');

  // 4. Close modal & open 4K Photo Mode "East Harbor & Schooner" to inspect 3D Drydock + 2 Moored Fishing Vessels!
  await key('Escape');
  await settle(15);
  await key('KeyP');
  await wait('!document.getElementById("photo-mode-bar")?.classList.contains("hidden")', 'photo mode bar open');
  await evaluate(`document.querySelector('.photo-preset-btn[data-photo-preset="lighthouse_cape"]')?.click()`);
  await settle(55);
  await shot('p4_05_east_harbor_3d_drydock_trawlers');

  console.log('[ISSUES]', issues);
  assert.equal(issues.length, 0, 'Expected 0 console/network/page errors: ' + issues.join(' | '));
  console.log('[PASS] v2.6 Phase 4 1440x900 live browser visual QA verified with 0 errors!');
} finally {
  try { ws?.close(); } catch {}
  try { chrome.kill(); } catch {}
  server.close();
}
