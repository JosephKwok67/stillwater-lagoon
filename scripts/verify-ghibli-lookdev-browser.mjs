/**
 * Live 1440×900 Chrome CDP visual audit for the Ghibli Airy Lookdev & Fluffy Trees v2 upgrade.
 * Captures Spring, Summer, Autumn, Winter comparison frames + verifies 0 console/page errors!
 */
import http from 'node:http';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = process.cwd();
const OUT_DIR = resolve(ROOT, 'art_pipeline', 'staging', 'ghibli_lookdev_verify');
await mkdir(OUT_DIR, { recursive: true });
const profileDir = resolve(OUT_DIR, 'chrome-' + process.pid);

const DEV_PORT = 4197;
const CDP_PORT = 9347;
const BASE_URL = `http://127.0.0.1:${DEV_PORT}/`;

const vite = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', String(DEV_PORT), '--strictPort'], {
  cwd: ROOT,
  stdio: 'ignore',
  shell: true,
});

async function waitForHttp(url, maxMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const ok = await new Promise((res) => {
      const req = http.get(url, (r) => { r.resume(); res(r.statusCode === 200); });
      req.on('error', () => res(false));
    });
    if (ok) return;
    await delay(300);
  }
  throw new Error(`Timeout waiting for ${url}`);
}

let chrome = null;
const errors = [];

try {
  await waitForHttp(BASE_URL);
  chrome = spawn(
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    [
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${profileDir}`,
      '--headless=new',
      '--window-size=1440,900',
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/version`, 15000);
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`EXCEPTION: ${msg.params?.exceptionDetails?.text || 'unknown'}`);
    } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
      errors.push(`LOG_ERROR: ${msg.params.entry.text}`);
    }
  });
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE_URL });

  // Wait for window.__CINEMA__ and GLBs to settle
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    const r = await send('Runtime.evaluate', { expression: 'Boolean(window.__CINEMA__)', returnByValue: true });
    if (r?.result?.value) break;
    await delay(300);
  }
  await delay(3800);

  await send('Runtime.evaluate', { expression: 'window.__CINEMA__.enable(true)', returnByValue: true });

  const shots = [
    { name: 'after_01_spring_southbay.jpg', season: 'spring', weather: 'sunny', cam: [0, 12.5, 22.5, 0, 2.2, -16.0, 38] },
    { name: 'after_02_summer_southbay.jpg', season: 'summer', weather: 'breezy_clear', cam: [0, 12.5, 22.5, 0, 2.2, -16.0, 38] },
    { name: 'after_03_autumn_windmill.jpg', season: 'autumn', weather: 'sunset', cam: [-72, 22, 16, -34, 8, -28, 38] },
    { name: 'after_04_winter_panorama.jpg', season: 'winter', weather: 'snowfall', cam: [36, 26, 48, 0, 4, -22, 40] },
  ];

  for (const s of shots) {
    await send('Runtime.evaluate', {
      expression: `(async () => {
        window.__CINEMA__.setSeasonAndWeather(${JSON.stringify(s.season)}, ${JSON.stringify(s.weather)});
        window.__CINEMA__.setCamera(${s.cam.join(',')});
        for (let i = 0; i < 6; i++) await window.__CINEMA__.stepAndFlush(1 / 30);
        return true;
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    const outPath = resolve(OUT_DIR, s.name);
    await writeFile(outPath, Buffer.from(shot.data, 'base64'));
    console.log(`CAPTURED: ${outPath}`);
  }

  ws.close();
  console.log(`ERRORS_COUNT: ${errors.length}`);
  if (errors.length) console.log(errors.join('\n'));
} finally {
  if (chrome) chrome.kill('SIGTERM');
  vite.kill('SIGTERM');
  await delay(600);
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}
if (errors.length > 0) process.exit(1);
