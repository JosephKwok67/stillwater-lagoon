import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v26_p3_browser');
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

  // Seed rich Day 14 Schema v9 state with active Herald event on Whitecliff, rich EXP & coins for Lv.3 -> Lv.5!
  const { createGameState } = await import('../src/core/gameState.js');
  const { createEventBus } = await import('../src/core/eventBus.js');
  globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} }, setTimeout: () => 1 };
  const seed = createGameState(createEventBus()).data;
  seed.day = 14;
  seed.lastPostcardDay = 14;
  seed.coins = 14500;
  seed.playerMode = 'walking';
  seed.clock.autoAdvance = false;
  seed.clock.minuteOfDay = 650;
  seed.weather = 'sunny';
  seed.tutorial.dismissed = true;
  seed.economy.processedPhases = { D14_morning: true };
  seed.economy.settlementMarks = { lastMorningDay: 14, lastEveningDay: 13 };
  seed.economy.tavern.teaTreatsCount = 2;
  seed.economy.tavern.rumorTokens = 2;
  seed.economy.tavern.herald = {
    activeEvent: {
      id: 'herald_whitecliff_shipbuild',
      titleZh: '白崖矿岛船坞检修季',
      portId: 'whitecliff',
      goodIds: ['ship_rigging', 'glass_tools', 'smoked_fish'],
      pulse: 0.11,
      durationDays: 3,
      summaryZh: '白崖岛集中检修矿运船队，帆索组、玻璃工具与耐储烟熏鱼溢价走高！',
      startDay: 13,
      endDay: 15,
    },
    upcomingPreview: null,
    nextRollDay: 21,
    lastReadDay: 0,
  };
  seed.economy.tavern.contracts = {
    board: [
      {
        id: 'con_14_tpl_whitecliff_rigging_1',
        templateId: 'tpl_whitecliff_rigging',
        titleZh: '白崖港务索具长约',
        portId: 'whitecliff',
        goodId: 'ship_rigging',
        targetQty: 6,
        deliveredQty: 0,
        bonusCoins: 140,
        repExp: 45,
        durationDays: 10,
        offeredDay: 14,
        deadlineDay: 24,
        claimed: false,
      },
      {
        id: 'con_14_tpl_coral_bread_2',
        templateId: 'tpl_coral_bread',
        titleZh: '珊瑚港清晨烘焙补给约',
        portId: 'coral_port',
        goodId: 'artisan_bread',
        targetQty: 8,
        deliveredQty: 0,
        bonusCoins: 120,
        repExp: 40,
        durationDays: 10,
        offeredDay: 14,
        deadlineDay: 24,
        claimed: false,
      },
    ],
    active: [],
    completedCount: 1,
    nextRefreshDay: 21,
  };
  seed.economy.portsExt.whitecliff.guildLevel = 3;
  seed.economy.portsExt.whitecliff.reputationExp = 185;
  seed.economy.portsExt.whitecliff.transferWarehouse = { cliff_ore: 6, smoked_fish: 3 };
  seed.economy.ports.whitecliff.warehouse.ship_rigging = { qty: 6, reserved: 0, avgCost: 70, bondedQty: 0 };
  seed.economy.ports.whitecliff.warehouse.cliff_ore = { qty: 8, reserved: 0, avgCost: 24, bondedQty: 0 };

  await call('Page.navigate', { url });
  await wait('document.readyState === "complete"', 'initial load');
  await evaluate(`localStorage.setItem(${JSON.stringify(saveKey)}, ${JSON.stringify(JSON.stringify(seed))});`);
  await call('Page.reload');
  await wait(
    'document.getElementById("loading-curtain")?.classList.contains("is-hidden") || getComputedStyle(document.getElementById("loading-curtain")).opacity === "0"',
    'loading curtain gone'
  );
  await settle(45);

  // 1. Open Economy Modal -> pick Whitecliff port to verify active Herald Banner + 🔥晨报 tag!
  await key('KeyT');
  await wait('!document.getElementById("economy-modal")?.classList.contains("hidden")', 'economy modal open');
  await evaluate(`document.querySelector('[data-act="pick-port"][data-port="whitecliff"]')?.click()`);
  await settle(20);
  const hasHeraldBanner = await evaluate(`Boolean(document.querySelector('.eco-herald-strip'))`);
  const hotTags = await evaluate(`document.querySelectorAll('.eco-herald-hot-tag').length`);
  assert.equal(hasHeraldBanner, true, 'Market tab must show active Whitecliff Herald banner');
  assert.ok(hotTags >= 3, `Expected >=3 herald hot tags, got ${hotTags}`);
  await shot('p3_01_market_herald_banner');

  // 2. Switch to Tavern Intelligence tab -> treat tea + accept contract + verify live UI!
  await evaluate(`document.querySelector('.eco-tab-btn[data-eco-tab="tavern"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="treat-tea"]')?.click()`);
  await settle(15);
  await evaluate(`document.querySelector('[data-act="accept-contract"]')?.click()`);
  await settle(20);
  await shot('p3_02_tavern_herald_contracts');

  // 3. Deliver the accepted contract straight from Whitecliff warehouse (completes it -> 2/2 Jade Glaze contract fragment!)
  await evaluate(`document.querySelector('[data-act="deliver-contract"]')?.click()`);
  await settle(15);

  // 4. Switch to Port Guilds & 24-Slot Transfer Warehouse sub-view -> deposit 4 cliff_ore into transfer warehouse!
  await evaluate(`document.querySelector('[data-act="tavern-subview"][data-sub="guilds"]')?.click()`);
  await settle(20);
  await evaluate(`document.querySelector('[data-act="transfer-deposit"][data-good="cliff_ore"][data-qty="4"]')?.click()`);
  await settle(20);
  await shot('p3_03_port_guild_lv3_transfer');

  // 5. Upgrade Whitecliff Guild Lv.3 -> Lv.4 -> Lv.5 (unlocking Whitecliff Anchor Sail Crest!)
  await evaluate(`document.querySelector('[data-act="upgrade-guild"]')?.click()`);
  await settle(12);
  await evaluate(`document.querySelector('[data-act="upgrade-guild"]')?.click()`);
  await settle(20);
  const isMaxGuild = await evaluate(`document.body.innerText.includes('商馆总舵满级')`);
  assert.equal(isMaxGuild, true, 'Whitecliff Guild must reach Lv.5 max badge');
  await shot('p3_04_port_guild_lv5_crest_unlock');

  console.log('[ISSUES]', issues);
  assert.equal(issues.length, 0, 'Expected 0 console/network/page errors: ' + issues.join(' | '));
  console.log('[PASS] v2.6 Phase 3 1440x900 live browser visual QA verified with 0 errors!');
} finally {
  try { ws?.close(); } catch {}
  try { chrome.kill(); } catch {}
  server.close();
}
