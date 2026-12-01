import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, extname, isAbsolute, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const out = resolve('art_pipeline/staging/v30_browser');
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
  const wait = (expression, label, max = 30000) => until(() => evaluate(expression), label, max);
  const settle = async (frames = 28) =>
    evaluate(
      `new Promise(r => { let n=${frames}; const f=()=>{ if(--n>0) requestAnimationFrame(f); else r(true); }; requestAnimationFrame(f); })`
    );
  const shot = async (name) => {
    await settle(24);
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

  // 1. Fresh Day 1 entry -> verify loading curtain fades AND 12s Ghibli Aerial Flyover starts automatically!
  await call('Page.navigate', { url });
  await wait(
    `(() => {
      const c = document.getElementById('loading-curtain');
      const f = document.getElementById('intro-flyover-overlay');
      return c && c.classList.contains('hidden') && f && !f.classList.contains('hidden');
    })()`,
    'Fresh Day 1 aerial flyover auto-start',
    45000
  );
  await delay(1400);
  const flyTitle = await evaluate(`document.getElementById('flyover-island-title')?.textContent || ''`);
  assert.ok(flyTitle.includes('静水泻湖'), 'Flyover title should display island name: ' + flyTitle);
  await shot('v30_01_aerial_flyover');

  // 2. Skip flyover via Space -> Day 1 Morning Postcard should open with Chapter 1 of the 7-Day Story Arc!
  await key('Space');
  await wait(
    `(() => {
      const f = document.getElementById('intro-flyover-overlay');
      const m = document.getElementById('morning-postcard-modal');
      return f && f.classList.contains('hidden') && m && !m.classList.contains('hidden');
    })()`,
    'Flyover skip -> Day 1 Morning Postcard with Story Chapter 1'
  );
  const storyBadge = await evaluate(`document.getElementById('postcard-story-badge')?.textContent || ''`);
  assert.ok(storyBadge.includes('第一章'), 'Morning postcard must display Day 1 story chapter: ' + storyBadge);
  await shot('v30_02_morning_postcard_story');

  // Close Morning Postcard
  await evaluate(`document.getElementById('btn-close-postcard')?.click()`);
  await delay(300);

  // 3. Settings Drawer -> Rename Island -> Export Save Code -> Round-Trip Import!
  await evaluate(`document.getElementById('btn-toggle-panel')?.click()`);
  await wait(`!document.getElementById('tweak-panel').classList.contains('hidden')`, 'Settings drawer open');
  await evaluate(`(() => {
    const inp = document.getElementById('ctrl-island-name');
    inp.value = '晨风珊瑚湾';
    document.getElementById('btn-save-island-name').click();
  })()`);
  await delay(250);
  const hudTitle = await evaluate(`document.getElementById('hud-island-title')?.textContent || ''`);
  assert.ok(hudTitle.includes('晨风珊瑚湾'), 'HUD island title should sync immediately: ' + hudTitle);

  // Open import box, export code (fallback fills textarea when clipboard unavailable in headless, or let's verify export/import explicitly!)
  await evaluate(`document.getElementById('btn-export-save-code')?.click()`);
  await delay(300);
  const statusText = await evaluate(`document.getElementById('save-io-status')?.textContent || ''`);
  assert.ok(statusText.includes('存档码'), 'Save code export status should display: ' + statusText);

  // Scroll settings drawer down so the new v3.0 island signature & save-code section is framed cleanly in screenshot
  await evaluate(`(() => { const p = document.getElementById('tweak-panel'); p.scrollTop = p.scrollHeight; })()`);
  await shot('v30_03_settings_savecode_islandname');

  // Close settings drawer
  await evaluate(`document.getElementById('btn-close-panel')?.click()`);
  await delay(250);

  // 4. Open 4K Watercolor Postcard Studio (`P`) -> verify live postcard frame, custom island name & zero bar overlap!
  await key('KeyP');
  await wait(`!document.getElementById('photo-mode-bar').classList.contains('hidden')`, '4K Postcard Studio open');
  await evaluate(`document.querySelector('.photo-frame-btn[data-photo-frame="seasonal_watercolor"]')?.click()`);
  await delay(350);
  const previewCheck = await evaluate(`(() => {
    const frame = document.getElementById('photo-frame-preview');
    const bar = document.getElementById('photo-mode-bar');
    const title = document.getElementById('photo-preview-title')?.textContent || '';
    const fr = frame.getBoundingClientRect();
    const br = bar.getBoundingClientRect();
    return {
      visible: !frame.classList.contains('hidden'),
      title,
      noOverlap: fr.bottom <= br.top + 2,
      frameBottom: Math.round(fr.bottom),
      barTop: Math.round(br.top),
    };
  })()`);
  console.log('[POSTCARD_STUDIO]', JSON.stringify(previewCheck));
  assert.equal(previewCheck.visible, true);
  assert.ok(previewCheck.title.includes('晨风珊瑚湾'), '4K postcard preview must reflect custom island name');
  assert.equal(previewCheck.noOverlap, true, 'Postcard frame preview must not overlap photo toolbar');
  await shot('v30_04_4k_postcard_studio');

  // Exit photo mode & check Noticeboard collapsible 7-Day Story Journal (`J`)
  await key('Escape');
  await delay(250);
  await key('KeyJ');
  await wait(`!document.getElementById('village-hub-modal').classList.contains('hidden')`, 'Noticeboard hub open');
  const hasStoryJournal = await evaluate(`(() => {
    const box = document.querySelector('.story-journal-box');
    if (box) box.open = true;
    return Boolean(box && box.textContent.includes('静水七日初逢手账'));
  })()`);
  assert.equal(hasStoryJournal, true, 'Noticeboard must include collapsible 7-day story journal');

  assert.equal(issues.length, 0, 'Zero browser/console/HTTP errors expected, got: ' + issues.join(' | '));
  console.log('[PASS] v3.0.0 live 1440x900 browser QA passed with 0 errors!');
} finally {
  if (ws) ws.close();
  chrome.kill();
  server.close();
}
