import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v25_browser');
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
  const settle = async (frames = 45) =>
    evaluate(
      `new Promise(r => { let n=${frames}; const f=()=>{ if(--n>0) requestAnimationFrame(f); else r(true); }; requestAnimationFrame(f); })`
    );
  const shot = async (name) => {
    await settle(40);
    const img = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    const p = resolve(out, name + '.jpg');
    await writeFile(p, Buffer.from(img.data, 'base64'));
    console.log('[SHOT]', p);
  };
  const key = (code) =>
    evaluate(
      `window.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(code)},bubbles:true})); window.dispatchEvent(new KeyboardEvent('keyup',{code:${JSON.stringify(code)},bubbles:true}));`
    );
  const holdKey = async (code, ms) => {
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(code)},bubbles:true}));`);
    await delay(ms);
    await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup',{code:${JSON.stringify(code)},bubbles:true}));`);
  };

  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable', 'Log.enable'].map((m) => call(m)));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // Build rich Schema v8 seed save
  const { createGameState } = await import('../src/core/gameState.js');
  const { createEventBus } = await import('../src/core/eventBus.js');
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} }, setTimeout: () => 1 };
  const seed = createGameState(createEventBus()).data;
  seed.day = 14;
  seed.lastPostcardDay = 14;
  seed.coins = 2000;
  seed.playerMode = 'walking';
  seed.mooredDockId = 'dock_home';
  seed.clock.autoAdvance = false;
  seed.clock.minuteOfDay = 640; // bright sunlit morning
  seed.weather = 'sunny';
  seed.tutorial.dismissed = true;
  seed.festivals.claimedBadges = ['festival_spring_sakura', 'festival_summer_fireworks'];
  seed.economy.ports.stillwater.warehouse.timber = { qty: 10, avgCost: 20, bondedQty: 0 };
  seed.economy.ports.stillwater.warehouse.glass_tools = { qty: 6, avgCost: 60, bondedQty: 0 };

  await call('Page.navigate', { url });
  await wait('document.readyState === "complete"', 'initial page load');
  await evaluate(`localStorage.setItem(${JSON.stringify(saveKey)}, ${JSON.stringify(JSON.stringify(seed))});`);
  await call('Page.reload');
  await wait(
    'document.getElementById("loading-curtain")?.classList.contains("is-hidden") || document.getElementById("loading-curtain")?.style.display === "none" || getComputedStyle(document.getElementById("loading-curtain")).opacity === "0"',
    'loading curtain gone'
  );
  await settle(60);

  // 1. Check top HUD zero overlap at 1440x900!
  const hudRects = await evaluate(`(() => {
    const l = document.querySelector('.hud-top-left').getBoundingClientRect();
    const r = document.querySelector('.hud-top-right').getBoundingClientRect();
    return { leftRight: Math.round(l.right), rightLeft: Math.round(r.left), gap: Math.round(r.left - l.right) };
  })()`);
  console.log('[HUD GAP]', hudRects);
  assert.ok(hudRects.gap >= 40, `Top HUD bars must have >=40px clean gap, got ${hudRects.gap}px`);
  await shot('v25_00_hud_clean_1440');

  // 2. Open Home Decor (KeyH), upgrade Tier-2 Glass Sunroom, place oak table + rug inside East Sunroom!
  await key('KeyH');
  await wait('Boolean(document.getElementById("home-decor-dialog")?.open)', 'home decor modal open');
  await evaluate(`document.querySelector('#home-decor-dialog button[data-tab="sunroom"]')?.click()`);
  await settle(15);
  await evaluate(`document.querySelector('#home-decor-dialog button[data-act="upgrade-sunroom"]')?.click()`);
  await settle(25);
  const afterCap = await evaluate(`document.querySelector('#home-decor-dialog .hd-sub')?.textContent || ''`);
  console.log('[SUNROOM HEADER]', afterCap);
  assert.ok(afterCap.includes('10 尾'), 'Aquarium capacity must upgrade to 10 尾');

  // Plant a tomato in greenhouse pot 0!
  await evaluate(`document.querySelector('#home-decor-dialog button[data-gh-crop="tomato"]')?.click()`);
  await settle(10);
  await evaluate(`document.querySelector('#home-decor-dialog button[data-pot-plant="0"]')?.click()`);
  await settle(15);

  // Switch back to layout tab & place woven rug + oak table inside East Glass Sunroom!
  await evaluate(`document.querySelector('#home-decor-dialog button[data-tab="layout"]')?.click()`);
  await settle(20);
  const placeRes = await evaluate(`(() => {
    const pick = (id) => document.querySelector('#home-decor-dialog button[data-pick-item="' + id + '"]')?.click();
    const clickPlan = (u, v) => {
      const fp = document.getElementById('hd-floorplan');
      const r = fp.getBoundingClientRect();
      fp.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * u, clientY: r.top + r.height * v }));
    };
    pick('furn_woven_rug');
    clickPlan(0.82, 0.48);
    pick('furn_oak_table');
    clickPlan(0.82, 0.48);
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(saveKey)}) || '{}');
    return { sunroomBuilt: saved.home?.sunroomBuilt, placedCount: saved.home?.placedFurniture?.length, placed: saved.home?.placedFurniture };
  })()`);
  console.log('[SUNROOM PLACEMENT]', placeRes);
  assert.equal(placeRes.sunroomBuilt, true);
  assert.ok(placeRes.placedCount >= 3, 'Should have placed furniture into the sunroom');
  await shot('v25_01_sunroom_modal');

  // Close Home Decor modal
  await key('Escape');
  await wait('!document.getElementById("home-decor-dialog")?.open', 'home decor closed');

  // 3. Walk straight from Home Pier -> South Bay fast-travel spot (right in front of player_home porch stairs!) -> enter home -> walk east into Glass Sunroom!
  await key('KeyM');
  await wait('!document.getElementById("island-map-modal")?.classList.contains("hidden")', 'map open for home');
  await evaluate(`document.querySelector('[data-travel-spot="south_bay"]')?.click()`);
  await settle(35);
  // South Bay walkPos is (2.2, -19.8) directly aligned with player_home front stairs & door (2.5, -22.2)!
  for (let step = 0; step < 12; step++) {
    const prompt = await evaluate(`document.getElementById('interact-text')?.textContent || ''`);
    if (prompt.includes('推开门进入')) break;
    await holdKey('KeyW', 260);
    await delay(50);
  }
  const doorPrompt = await evaluate(`document.getElementById('interact-text')?.textContent || ''`);
  console.log('[HOME DOOR PROMPT]', doorPrompt);
  assert.ok(doorPrompt.includes('推开门进入'), `Expected home door prompt, got: ${doorPrompt}`);
  await key('KeyE'); // open front door
  await delay(450);
  await holdKey('KeyW', 850); // walk cleanly inside player_home
  await delay(300);
  await holdKey('KeyD', 1200); // walk east right through the open archway into the Tier-2 Sea-View Glass Sunroom!
  await delay(550);
  const insideMode = await evaluate(`document.getElementById('hud-mode-badge')?.textContent || ''`);
  console.log('[INSIDE MODE]', insideMode);
  assert.ok(insideMode.includes('小屋'), `Player must remain inside player_home while standing in Glass Sunroom, got: ${insideMode}`);
  await shot('v25_02_sunroom_3d_interior');

  // 4. Warp via Map (M) to Market Square, walk into Grand Market Hall & inspect polished interior!
  await key('KeyM');
  await wait('!document.getElementById("island-map-modal")?.classList.contains("hidden")', 'map open');
  await evaluate(`document.querySelector('[data-travel-spot="market_plaza"]')?.click()`);
  await settle(40);
  for (let step = 0; step < 14; step++) {
    const prompt = await evaluate(`document.getElementById('interact-text')?.textContent || ''`);
    if (prompt.includes('静水中央市集交易所')) break;
    await holdKey('KeyW', 360);
    await delay(60);
  }
  await key('KeyE'); // open grand market door
  await delay(450);
  await holdKey('KeyW', 900); // walk into grand market hall
  await delay(450);
  await shot('v25_03_market_walkin_polished');

  // 5. Warp via Map (M) to Driftwood Reef (`reef_driftwood`): verify [E] Disembark prompt appears IMMEDIATELY!
  await key('KeyM');
  await wait('!document.getElementById("island-map-modal")?.classList.contains("hidden")', 'map open for reef');
  await evaluate(`document.querySelector('[data-travel-spot="reef_driftwood"]')?.click()`);
  await settle(45);
  const reefDockPrompt = await evaluate(`document.getElementById('interact-text')?.textContent || ''`);
  console.log('[REEF INSTANT DOCK PROMPT]', reefDockPrompt);
  assert.ok(reefDockPrompt.includes('杉木礁系船栈桥'), `Expected instant dock prompt at Driftwood Reef, got: ${reefDockPrompt}`);

  // Press E to disembark onto Driftwood Reef jetty
  await key('KeyE');
  await settle(35);

  // 6. CRITICAL BUG REGRESSION CHECK: While WALKING on Driftwood Reef, open Map (M) and click South Bay (`south_bay`)!
  await key('KeyM');
  await wait('!document.getElementById("island-map-modal")?.classList.contains("hidden")', 'map open on reef');
  await evaluate(`document.querySelector('[data-travel-spot="south_bay"]')?.click()`);
  await settle(45);
  const mapStillHidden = await evaluate(`document.getElementById('island-map-modal')?.classList.contains('hidden')`);
  const toastText = await evaluate(`document.getElementById('toast-text')?.textContent || document.querySelector('.toast-text')?.textContent || ''`);
  const savedAfterRecall = await evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(saveKey)}) || '{}')`);
  console.log('[AUTO RECALL CHECK]', {
    mapClosed: mapStillHidden,
    mooredDockId: savedAfterRecall.mooredDockId,
    toastText,
  });
  assert.equal(mapStillHidden, true, 'Map modal must close cleanly with zero error');
  assert.equal(savedAfterRecall.mooredDockId, 'dock_home', 'Auto-Boat-Recall must reset mooredDockId to dock_home');
  await shot('v25_04_auto_recall_south_bay');

  assert.equal(issues.length, 0, 'Expected ZERO browser/HTTP/console errors, got: ' + JSON.stringify(issues));
  console.log('ALL v2.5.0 LIVE PC 1440x900 CHROME CDP CHECKS PASSED WITH 0 ERRORS!');
} finally {
  try {
    ws?.close();
  } catch {}
  try {
    chrome.kill();
  } catch {}
  server.close();
}
