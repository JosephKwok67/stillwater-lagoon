/**
 * Real-Engine 1080p 30fps 4-Season 360° Island Orbital Cinematography Capture (ZERO Game UI!)
 * Launches Vite dev server (DEV-only `window.__CINEMA__`), pre-seeds a lush thriving Stillwater Isle,
 * captures 4 seamless clockwise orbital shots (Spring -> Summer -> Autumn -> Winter, 7.0s / 210f each),
 * and streams JPEG frames straight into ffmpeg H.264 lossless-grade clips for HyperFrames composition.
 */

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const OUT_MEDIA = resolve('art_pipeline/promo_video/stillwater-trailer/media');
const OUT_PREVIEW = resolve('art_pipeline/promo_video/preview_frames');
await mkdir(OUT_MEDIA, { recursive: true });
await mkdir(OUT_PREVIEW, { recursive: true });

const profileDir = resolve('art_pipeline/staging/promo_chrome_' + process.pid);
const DEV_PORT = 5198;
const BASE_URL = `http://127.0.0.1:${DEV_PORT}/`;
const FPS = 30;
const WIDTH = 1920;
const HEIGHT = 1080;

// Smooth Catmull-Rom spline evaluator in pure JS (mirrors THREE.CatmullRomCurve3 smoothly!)
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleSpline(pts, u) {
  const clamped = Math.max(0, Math.min(1, u));
  const segs = pts.length - 1;
  const scaled = clamped * segs;
  const idx = Math.min(segs - 1, Math.floor(scaled));
  const lt = scaled - idx;
  const p0 = pts[Math.max(0, idx - 1)];
  const p1 = pts[idx];
  const p2 = pts[Math.min(segs, idx + 1)];
  const p3 = pts[Math.min(segs, idx + 2)];
  return [
    catmullRom(p0[0], p1[0], p2[0], p3[0], lt),
    catmullRom(p0[1], p1[1], p2[1], p3[1], lt),
    catmullRom(p0[2], p1[2], p2[2], p3[2], lt),
  ];
}

// Gentle filmic S-curve blend keeping continuous motion across crossfades (never stops dead!)
function filmEase(u) {
  const smooth = u * u * (3 - 2 * u);
  return u * 0.65 + smooth * 0.35;
}

const SHOTS = [
  {
    id: 'shot1_spring',
    label: 'Spring · South Bay Lagoon, Fish Market & Lighthouse',
    season: 'spring',
    weather: 'clear',
    nightGlow: 0.08,
    durationSec: 7.0,
    fovStart: 37,
    fovEnd: 39,
    camPts: [
      [-17, 10.2, 11],
      [-4, 8.6, 15],
      [15, 11.4, 13],
      [34, 16.5, 4],
    ],
    lookPts: [
      [-7.5, 1.8, -18],
      [-1.0, 2.0, -14],
      [11.0, 2.8, -16],
      [28.0, 4.2, -26],
    ],
  },
  {
    id: 'shot2_summer',
    label: 'Summer · East Harbor Schooner Fleet, Drydock & Cliffs',
    season: 'summer',
    weather: 'clear',
    nightGlow: 0.05,
    durationSec: 7.0,
    fovStart: 39,
    fovEnd: 41,
    camPts: [
      [54, 17.5, -8],
      [86, 21.5, -34],
      [88, 25.0, -68],
      [58, 30.0, -96],
    ],
    lookPts: [
      [48, 3.4, -42],
      [56, 3.8, -50],
      [44, 4.5, -54],
      [18, 5.5, -56],
    ],
  },
  {
    id: 'shot3_autumn',
    label: 'Autumn · Golden Sunset Central Plaza & Western Windmill Terraces',
    season: 'autumn',
    weather: 'sunset',
    nightGlow: 0.42,
    durationSec: 7.0,
    fovStart: 40,
    fovEnd: 37,
    camPts: [
      [18, 33.5, -108],
      [-24, 27.5, -102],
      [-72, 22.5, -76],
      [-90, 19.5, -36],
    ],
    lookPts: [
      [2, 5.0, -56],
      [-28, 6.0, -58],
      [-60, 6.4, -60],
      [-56, 5.4, -44],
    ],
  },
  {
    id: 'shot4_winter',
    label: 'Winter · Snowfall Cove to Warm Glowing Full-Island 360° Panorama',
    season: 'winter',
    weather: 'snowfall',
    nightGlow: 0.88,
    durationSec: 7.0,
    fovStart: 38,
    fovEnd: 42,
    camPts: [
      [-64, 19.5, 2],
      [-32, 24.5, 30],
      [4, 34.5, 52],
      [26, 44.5, 64],
    ],
    lookPts: [
      [-16, 3.4, -22],
      [-2, 3.6, -22],
      [2, 4.5, -26],
      [4, 5.0, -32],
    ],
  },
];

const viteBin = resolve('node_modules/vite/bin/vite.js');
const viteProc = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(DEV_PORT), '--strictPort'], {
  cwd: resolve('.'),
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});

const chrome = spawn(
  process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  [
    '--headless=new',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    `--window-size=${WIDTH},${HEIGHT}`,
    '--disable-background-networking',
    '--disable-extensions',
    '--disable-sync',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profileDir,
    'about:blank',
  ],
  { windowsHide: true, stdio: 'ignore' }
);

let ws;
const pending = new Map();
let seq = 0;

async function until(action, label, max = 45000) {
  const end = Date.now() + max;
  while (Date.now() < end) {
    try {
      const v = await action();
      if (v) return v;
    } catch { /* retry */ }
    await delay(200);
  }
  throw new Error('Timed out: ' + label);
}

function encodeFramesToMp4(outPath) {
  const ff = spawn(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(FPS),
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outPath,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] }
  );
  let stderr = '';
  ff.stderr.on('data', (d) => { stderr += d.toString(); });
  const done = new Promise((resFn, rejFn) => {
    ff.on('close', (code) => {
      if (code === 0) resFn();
      else rejFn(new Error(`ffmpeg exited ${code}: ${stderr.slice(-400)}`));
    });
  });
  return { stdin: ff.stdin, done };
}

try {
  await until(async () => (await fetch(BASE_URL)).ok, 'Vite dev server ready');

  const portFile = await until(() => readFile(resolve(profileDir, 'DevToolsActivePort'), 'utf8'), 'Chrome CDP');
  const [debugPort] = portFile.split(/\r?\n/);
  const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', fail, { once: true });
  });

  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (!m.id) return;
    const h = pending.get(m.id);
    if (!h) return;
    pending.delete(m.id);
    if (m.error) h.reject(new Error(m.error.message));
    else h.resolve(m.result);
  });

  const call = (method, params = {}) =>
    new Promise((resFn, rejFn) => {
      const id = ++seq;
      pending.set(id, { resolve: resFn, reject: rejFn });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const val = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (val.exceptionDetails) {
      throw new Error(val.exceptionDetails.exception?.description || val.exceptionDetails.text);
    }
    return val.result.value;
  };

  await Promise.all(['Runtime.enable', 'Page.enable'].map((m) => call(m)));
  await call('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // 1. Navigate once to seed a lush thriving Stillwater Island showcase save (all 4 workshops + drydock + fleet + crops!)
  await call('Page.navigate', { url: BASE_URL });
  await until(() => evaluate(`Boolean(window.__CINEMA__)`), 'Initial load & DEV cinema hook');
  await evaluate(`(() => {
    const key = 'stillwater_fishing_adventure_save_v1';
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    raw.version = 9;
    raw.introTourSeen = true;
    raw.playerMode = 'boat';
    raw.weather = 'clear';
    raw.restoration = { level: 4, coralStage: 3, coralSeeds: 12 };
    raw.economy = raw.economy || {};
    raw.economy.builtWorkshops = {
      vacant_east: { id: 'vacant_east', builtDay: 5 },
      vacant_farm: { id: 'vacant_farm', builtDay: 6 },
      vacant_west: { id: 'vacant_west', builtDay: 7 },
      vacant_industry: { id: 'vacant_industry', builtDay: 8 },
    };
    raw.economy.fishery = {
      drydockBuilt: true,
      stakedZones: { south_bay: true, east_channel: true },
      vessels: {
        f1_trawler: { owned: true, active: true, zoneId: 'south_bay' },
        f2_coldchain: { owned: true, active: true, zoneId: 'east_channel' },
      },
    };
    raw.farm = {
      plots: Array.from({ length: 12 }, (_, idx) => ({
        id: idx,
        cropId: ['crop_wheat', 'crop_tomato', 'crop_radish', 'crop_moonberry'][idx % 4],
        stage: 3,
        watered: true,
        fertilized: true,
      })),
    };
    localStorage.setItem(key, JSON.stringify(raw));
  })()`);

  await call('Page.reload', { ignoreCache: false });
  await until(
    () =>
      evaluate(`Boolean(
        window.__CINEMA__ &&
        window.__LIVING_ECOLOGY__ &&
        document.getElementById('loading-curtain')?.classList.contains('hidden')
      )`),
    'Thriving island fully loaded (all GLBs ready)',
    60000
  );
  await evaluate(`window.__LIVING_ECOLOGY__.readyPromise`);
  await evaluate(`window.__CINEMA__.enable(true)`);

  // 2. Capture all 4 seamless 360° seasonal orbital shots at locked 30.000fps Full HD!
  for (const shot of SHOTS) {
    console.log(`[CAPTURE] Starting ${shot.id}: ${shot.label}`);
    const outMp4 = resolve(OUT_MEDIA, `${shot.id}.mp4`);
    const totalFrames = Math.round(shot.durationSec * FPS);

    await evaluate(
      `window.__CINEMA__.setSeasonAndWeather(${JSON.stringify(shot.season)}, ${JSON.stringify(shot.weather)}, ${shot.nightGlow})`
    );
    // Warm up 24 frames (0.8s) at start pose so sakura petals / autumn leaves / winter snow & waves fill the frame!
    const p0 = sampleSpline(shot.camPts, 0);
    const l0 = sampleSpline(shot.lookPts, 0);
    await evaluate(`(() => {
      window.__CINEMA__.setCamera(${p0[0]}, ${p0[1]}, ${p0[2]}, ${l0[0]}, ${l0[1]}, ${l0[2]}, ${shot.fovStart});
      for (let w = 0; w < 28; w++) window.__CINEMA__.step(${1 / FPS});
    })()`);

    const enc = encodeFramesToMp4(outMp4);
    const midIdx = Math.floor(totalFrames * 0.5);

    for (let f = 0; f < totalFrames; f++) {
      const u = filmEase(f / Math.max(1, totalFrames - 1));
      const cp = sampleSpline(shot.camPts, u);
      const lp = sampleSpline(shot.lookPts, u);
      const fov = shot.fovStart + (shot.fovEnd - shot.fovStart) * u;

      await evaluate(
        `window.__CINEMA__.setCamera(${cp[0].toFixed(3)}, ${cp[1].toFixed(3)}, ${cp[2].toFixed(3)}, ${lp[0].toFixed(3)}, ${lp[1].toFixed(3)}, ${lp[2].toFixed(3)}, ${fov.toFixed(3)}); window.__CINEMA__.stepAndFlush(${1 / FPS});`
      );
      const shotRes = await call('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
      const buf = Buffer.from(shotRes.data, 'base64');

      if (f === midIdx) {
        await writeFile(resolve(OUT_PREVIEW, `preview_${shot.id}.jpg`), buf);
      }
      if (!enc.stdin.write(buf)) {
        await new Promise((r) => enc.stdin.once('drain', r));
      }
    }

    enc.stdin.end();
    await enc.done;
    console.log(`[CAPTURE] Finished ${outMp4} (${totalFrames} frames @ ${FPS}fps)`);
  }

  console.log('[CAPTURE_ALL_DONE] All 4 seasonal 360° 1080p orbital shots captured cleanly!');
} finally {
  if (ws) ws.close();
  chrome.kill();
  viteProc.kill();
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}
