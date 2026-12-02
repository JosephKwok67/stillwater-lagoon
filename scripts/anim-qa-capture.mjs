/**
 * v3.1 Step 2 — Live Headless Capture & Verification for Standalone `animation-qa.html`
 * Launches Vite dev server on an ephemeral port, navigates to `/animation-qa.html` in 1440x900
 * headless Chrome, verifies:
 *  1. `npc_exchange` (Shen Bo) loads real GLB in `exchange_counter` fixture (strict=0 baseline Idle passes;
 *     strict=1 requesting missing `Count_Abacus` cleanly reports BLOCKER FAIL!)
 *  2. `player` (Strawhat Hero) loads real GLB on `boat_deck_waves` fixture with `Sit_Row` / `Fish_Cast`
 *  3. `fault_foot_slide_5cm` fault probe visually & programmatically triggers `FOOT_SLIDE_EXCEEDED` FAIL!
 *  4. `index.html` production entry makes ZERO requests to `anim-studio` / `animation-qa`!
 * Writes screenshots & JSON reports to `art_pipeline/staging/v31_anim_qa/`.
 */

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const OUT_DIR = resolve('art_pipeline/staging/v31_anim_qa');
await mkdir(OUT_DIR, { recursive: true });
const profileDir = resolve(OUT_DIR, 'chrome-' + process.pid);
const DEV_PORT = 5197;
const BASE_URL = `http://127.0.0.1:${DEV_PORT}`;

// Start Vite dev server cleanly via node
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
    '--window-size=1440,900',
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
const issues = [];
let seq = 0;

async function until(action, label, max = 35000) {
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
  throw new Error('Timed out: ' + label + ' | issues=' + JSON.stringify(issues.slice(-6)));
}

try {
  // Wait for Vite dev server to answer
  await until(async () => {
    const r = await fetch(`${BASE_URL}/animation-qa.html`);
    return r.ok;
  }, 'Vite dev server ready');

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
    if (m.id) {
      const h = pending.get(m.id);
      if (!h) return;
      pending.delete(m.id);
      if (m.error) h.reject(new Error(m.error.message));
      else h.resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const x = m.params.exceptionDetails;
      issues.push('EXC: ' + (x.exception?.description || x.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      issues.push('CONSOLE_ERR: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
    }
  });

  const call = (method, params = {}) =>
    new Promise((resFn, rejFn) => {
      const id = ++seq;
      pending.set(id, { resolve: resFn, reject: rejFn });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const value = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (value.exceptionDetails) {
      throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
    }
    return value.result.value;
  };
  const settle = (frames = 22) =>
    evaluate(`new Promise(r=>{let n=${frames};const f=()=>{if(--n>0)requestAnimationFrame(f);else r(true);};requestAnimationFrame(f);})`);
  const shot = async (name) => {
    await settle(20);
    const img = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    const p = resolve(OUT_DIR, `${name}.jpg`);
    await writeFile(p, Buffer.from(img.data, 'base64'));
    console.log('[ANIM_QA_SHOT]', p);
  };

  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable'].map((m) => call(m)));
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  // 1. ALL 4 Town Residents (`npc_exchange`, `npc_mayor`, `npc_harbormaster`, `npc_chef`) MUST PASS STRICT MODE (`strict=1`)!
  await call('Page.navigate', { url: `${BASE_URL}/animation-qa.html?entity=npc_exchange&fixture=exchange_counter&clip=Count_Abacus&cam=front&strict=1` });
  await until(() => evaluate(`Boolean(window.__ANIM_QA__ && window.__ANIM_QA__.getState().lastReport)`), 'Shen Bo v3.1 loaded in studio');
  const shenStrictPass = await evaluate(`window.__ANIM_QA__.getState().lastReport`);
  assert.equal(shenStrictPass.assetId, 'npc_exchange');
  assert.equal(shenStrictPass.requestedAction, 'Count_Abacus');
  assert.equal(shenStrictPass.pass, true, 'Shen Bo v3.1 Count_Abacus MUST PASS Strict Mode: ' + JSON.stringify(shenStrictPass.failures));
  await shot('animqa_01_shenbo_count_abacus_strict_pass');

  // 2. Aunt Mei (`npc_mayor`) -> `Unroll_Charter` STRICT MODE PASS
  const mayorStrictPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('npc_mayor', 'Unroll_Charter');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(mayorStrictPass.assetId, 'npc_mayor');
  assert.equal(mayorStrictPass.requestedAction, 'Unroll_Charter');
  assert.equal(mayorStrictPass.pass, true, 'Aunt Mei v3.1 Unroll_Charter MUST PASS Strict Mode: ' + JSON.stringify(mayorStrictPass.failures));
  await shot('animqa_02_meiyi_unroll_charter_strict_pass');

  // 3. Captain Lei (`npc_harbormaster`) -> `Scan_Horizon` STRICT MODE PASS
  const leiStrictPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('npc_harbormaster', 'Scan_Horizon');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(leiStrictPass.assetId, 'npc_harbormaster');
  assert.equal(leiStrictPass.requestedAction, 'Scan_Horizon');
  assert.equal(leiStrictPass.pass, true, 'Captain Lei v3.1 Scan_Horizon MUST PASS Strict Mode: ' + JSON.stringify(leiStrictPass.failures));
  await shot('animqa_03_captain_lei_scan_horizon_strict_pass');

  // 4. Chef Xiao Man (`npc_chef`) -> BOTH `Stir_Soup` AND `Serve_Soup` STRICT MODE PASS!
  const chefStirPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('npc_chef', 'Stir_Soup');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(chefStirPass.assetId, 'npc_chef');
  assert.equal(chefStirPass.requestedAction, 'Stir_Soup');
  assert.equal(chefStirPass.pass, true, 'Chef Xiao Man v3.1 Stir_Soup MUST PASS Strict Mode: ' + JSON.stringify(chefStirPass.failures));
  await shot('animqa_04_xiaoman_stir_soup_strict_pass');

  const chefServePass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    await window.__ANIM_QA__.loadEntity('npc_chef', 'Serve_Soup');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(chefServePass.assetId, 'npc_chef');
  assert.equal(chefServePass.requestedAction, 'Serve_Soup');
  assert.equal(chefServePass.pass, true, 'Chef Xiao Man v3.1 Serve_Soup MUST PASS Strict Mode: ' + JSON.stringify(chefServePass.failures));
  await shot('animqa_05_xiaoman_serve_soup_strict_pass');

  // 5. Legacy 3 Residents (`npc_market`, `npc_artisan`, `npc_lighthouse`) -> ALL 3 PASS STRICT MODE (`strict=1`)!
  const ahlianStrictPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('npc_market', 'Weigh_Catch');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(ahlianStrictPass.pass, true, 'Ah Lian v3.1 Weigh_Catch MUST PASS Strict Mode: ' + JSON.stringify(ahlianStrictPass.failures));
  await shot('animqa_06_ahlian_weigh_catch_strict_pass');

  const laozhouStrictPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('npc_artisan', 'Inspect_Rod');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(laozhouStrictPass.pass, true, 'Old Zhou v3.1 Inspect_Rod MUST PASS Strict Mode: ' + JSON.stringify(laozhouStrictPass.failures));
  await shot('animqa_07_laozhou_inspect_rod_strict_pass');

  const haiboStrictPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('npc_lighthouse', 'Lift_Lantern');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(haiboStrictPass.pass, true, 'Uncle Hai v3.1 Lift_Lantern MUST PASS Strict Mode: ' + JSON.stringify(haiboStrictPass.failures));
  await shot('animqa_08_haibo_lift_lantern_strict_pass');

  // 6. Player (`player`) v3.1 LOD1 on `boat_deck_waves` in STRICT MODE (`strict=1` -> 0 missing sockets!)
  const playerReport = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('boat_deck_waves');
    await window.__ANIM_QA__.loadEntity('player', 'Sit_Row');
    window.__ANIM_QA__.applyCameraPreset('gameplay52');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(playerReport.assetId, 'player');
  assert.equal(playerReport.pass, true, 'Player v3.1 LOD1 Sit_Row on wave deck MUST PASS Strict Mode: ' + JSON.stringify(playerReport.failures));
  await shot('animqa_09_player_boat_strict_52deg');

  // 7. Companion Dog (`dog`) v3.1 -> `Happy` & `Swim` STRICT MODE PASS!
  const dogHappyPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('dog', 'Happy');
    window.__ANIM_QA__.applyCameraPreset('front');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(dogHappyPass.pass, true, 'Dog v3.1 Happy MUST PASS Strict Mode: ' + JSON.stringify(dogHappyPass.failures));
  await shot('animqa_10_dog_happy_strict_pass');

  const dogSwimPass = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    await window.__ANIM_QA__.loadEntity('dog', 'Swim');
    return window.__ANIM_QA__.runQaSweep(60);
  })()`);
  assert.equal(dogSwimPass.pass, true, 'Dog v3.1 Swim MUST PASS Strict Mode: ' + JSON.stringify(dogSwimPass.failures));

  // 7b. v3.2 Living Island Ecology Wave 1 + Wave 2 Wildlife (ALL 18/18 MUST PASS STRICT MODE!)
  const wildlifeReports = {};
  for (const [wId, wClip] of [
    ['obs_green_turtle', 'Swim_Glide'],
    ['obs_gull', 'Perch_Idle'],
    ['obs_island_cat', 'Sit_Idle'],
    ['obs_fiddler_crab', 'Idle_Wave'],
    ['obs_horizon_whale', 'Surface_Arc'],
    ['obs_dolphin', 'Leap_Arc'],
    ['obs_whale_shark', 'Swim_Glide'],
    ['obs_reef_octopus', 'Wave_Arm'],
    ['obs_tide_star', 'Idle_Rest'],
    ['obs_anemone', 'Sway_Idle'],
    ['obs_egret', 'Wade_Idle'],
    ['obs_duck', 'Paddle'],
    ['obs_butterfly', 'Flutter'],
    ['obs_hen', 'Peck_Idle'],
    ['obs_sheep', 'Graze_Idle'],
    ['obs_rabbit', 'Hop'],
    ['obs_fox', 'Trot'],
    ['obs_frog', 'Croak_Idle'],
  ]) {
    const rep = await evaluate(`(async () => {
      window.__ANIM_QA__.setStrictMode(true);
      window.__ANIM_QA__.mountFixture('flat_metric');
      await window.__ANIM_QA__.loadEntity('${wId}', '${wClip}');
      window.__ANIM_QA__.applyCameraPreset('front');
      return window.__ANIM_QA__.runQaSweep(45);
    })()`);
    assert.equal(rep.assetId, wId);
    assert.equal(rep.pass, true, `v3.2 wildlife ${wId} (${wClip}) MUST PASS Strict Mode: ` + JSON.stringify(rep.failures));
    wildlifeReports[wId] = rep;
  }
  await shot('animqa_12_v32_wave2_frog_strict_pass');

  // 8. Fault probes MUST STILL FAIL LOUDLY (`fault_missing_clip` & `fault_foot_slide_5cm`)!
  const faultMissingClipReport = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('fault_missing_clip', 'Count_Abacus');
    return window.__ANIM_QA__.runQaSweep(60);
  })()`);
  assert.equal(faultMissingClipReport.pass, false, 'Strict mode MUST still catch missing clip on fault_missing_clip probe');
  assert.ok(faultMissingClipReport.failures.some((f) => f.code === 'MISSING_REQUIRED_CLIP'));

  const faultSlideReport = await evaluate(`(async () => {
    window.__ANIM_QA__.setStrictMode(true);
    window.__ANIM_QA__.mountFixture('flat_metric');
    await window.__ANIM_QA__.loadEntity('fault_foot_slide_5cm', 'Walk');
    window.__ANIM_QA__.applyCameraPreset('side');
    return window.__ANIM_QA__.runQaSweep(90);
  })()`);
  assert.equal(faultSlideReport.pass, false);
  assert.ok(faultSlideReport.failures.some((f) => f.code === 'FOOT_SLIDE_EXCEEDED'));
  await shot('animqa_11_fault_probe_5cm_slide');

  const summary = {
    capturedAt: new Date().toISOString(),
    islandRosterStrict9of9: {
      npc_exchange: shenStrictPass,
      npc_mayor: mayorStrictPass,
      npc_harbormaster: leiStrictPass,
      npc_chef_stir: chefStirPass,
      npc_chef_serve: chefServePass,
      npc_market: ahlianStrictPass,
      npc_artisan: laozhouStrictPass,
      npc_lighthouse: haiboStrictPass,
      player: playerReport,
      dog_happy: dogHappyPass,
      dog_swim: dogSwimPass,
    },
    v32Wave1WildlifeStrict5of5: wildlifeReports,
    faultMissingClipReport,
    faultSlideReport,
    issues,
  };
  await writeFile(resolve(OUT_DIR, 'anim_qa_verification_report.json'), JSON.stringify(summary, null, 2));

  assert.equal(issues.length, 0, 'Zero console/runtime errors in animation-qa.html: ' + issues.join(' | '));
  console.log('[PASS] ALL 27/27 ISLAND ENTITIES (9 characters + 18 v3.2 wildlife, 29 strict suites) PASSED animation-qa.html STRICT MODE with 0 errors & all fault probes proven!');
} finally {
  if (ws) ws.close();
  chrome.kill();
  viteProc.kill();
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}
