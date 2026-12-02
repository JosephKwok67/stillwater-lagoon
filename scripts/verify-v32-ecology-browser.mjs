import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v32_wave1/live_browser');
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

async function until(action, label, max = 45000) {
  const end = Date.now() + max;
  while (Date.now() < end) {
    try {
      const val = await action();
      if (val) return val;
    } catch (e) {
      if (e.name === 'AssertionError') throw e;
    }
    await delay(200);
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
    } else if (m.method === 'Network.responseReceived' && m.params.response.url.startsWith(url)) {
      if (m.params.response.status >= 400) {
        issues.push('HTTP ' + m.params.response.status + ' ' + m.params.response.url);
      }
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
  const wait = (expression, label, max = 35000) => until(() => evaluate(expression), label, max);
  const settle = async (frames = 30) =>
    evaluate(
      `new Promise(r => { let n=${frames}; const f=()=>{ if(--n>0) requestAnimationFrame(f); else r(true); }; requestAnimationFrame(f); })`
    );
  const shot = async (name) => {
    await settle(24);
    const img = await call('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    const p = resolve(out, name + '.jpg');
    await writeFile(p, Buffer.from(img.data, 'base64'));
    console.log('[V32_SHOT]', p);
  };

  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable', 'Log.enable'].map((m) => call(m)));
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // 1. Enter live South Bay Lagoon on rowboat & wait for all Wave-1 wildlife GLBs!
  await call('Page.navigate', { url });
  await wait(`document.getElementById('loading-curtain')?.classList.contains('hidden')`, 'Loading curtain dismissed', 45000);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));`);
  await delay(500);
  await evaluate(`document.getElementById('btn-close-postcard')?.click(); document.getElementById('btn-skip-tutorial')?.click();`);
  await evaluate(`window.__LIVING_ECOLOGY__?.readyPromise`);

  const ecoStats = await evaluate(`window.__LIVING_ECOLOGY__.getStats()`);
  console.log('[V32_ECO_STATS]', JSON.stringify(ecoStats));
  assert.equal(ecoStats.enabled, true);
  assert.equal(ecoStats.schoolFishCount, 56);
  assert.equal(ecoStats.turtles, 2);
  assert.equal(ecoStats.gulls, 5);
  assert.equal(ecoStats.cats, 2);
  assert.equal(ecoStats.crabs, 4);
  assert.equal(ecoStats.whaleLoaded, true);
  assert.equal(ecoStats.speciesLoadedCount, 18, 'ALL 18/18 v3.2 wildlife species must load cleanly: ' + JSON.stringify(ecoStats.speciesCounts));
  assert.ok(ecoStats.totalWildlifeActors >= 55, 'Expected >= 55 live wildlife actors across Stillwater Isle');
  await shot('v32_01_south_bay_lagoon_ecology');

  // 2. Reload walking right at South Bay Market Pier (`dock_market`) and walk straight up to Fish Market stall!
  await evaluate(`(() => {
    const key = 'stillwater_fishing_adventure_save_v1';
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    raw.playerMode = 'walking';
    raw.mooredDockId = 'dock_market';
    raw.introTourSeen = true;
    raw.weather = 'clear';
    localStorage.setItem(key, JSON.stringify(raw));
  })()`);
  await call('Page.reload', { ignoreCache: false });
  await wait(`document.getElementById('loading-curtain')?.classList.contains('hidden')`, 'Reload at market dock ready', 45000);
  await evaluate(`document.getElementById('btn-close-postcard')?.click(); document.getElementById('btn-skip-tutorial')?.click();`);
  await evaluate(`window.__LIVING_ECOLOGY__?.readyPromise`);
  await settle(20);
  await shot('v32_02_market_dock_approach');

  // Walk north toward Ah Lian's South Bay Fish Market stall (`KeyW` held 2.1s)
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));`);
  await delay(2100);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));`);
  await settle(30);
  await shot('v32_03_south_bay_market_props_and_cat');

  assert.equal(issues.length, 0, 'Zero errors/404s allowed in v3.2 live verification: ' + issues.join(' | '));
  console.log('[PASS] v3.2 Living Island Ecology Wave 1 live 1440x900 browser verification passed with 0 errors!');
} finally {
  if (ws) ws.close();
  chrome.kill();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
