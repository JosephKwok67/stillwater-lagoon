/**
 * v3.1 Step 1 — Freeze Gold v3.0.0 Baseline & 9-Character Driver/GLB Audit
 * Outputs to `art_pipeline/staging/v31_baseline/`:
 *  - dist_byte_ledger.json
 *  - character_glb_audit.json
 *  - anonymous_v9_fixture.json
 *  - live_browser_baseline.json + gold_01_south_bay.jpg / gold_02_market_exchange.jpg / gold_03_east_harbor.jpg
 *  - BASELINE_REPORT.md
 */

import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readdir, readFile, stat, writeFile, rm } from 'node:fs/promises';
import { resolve, extname, relative, isAbsolute } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createGameState } from '../src/core/gameState.js';
import { createEventBus } from '../src/core/eventBus.js';

const OUT_DIR = resolve('art_pipeline/staging/v31_baseline');
const DIST_DIR = resolve('dist');
const CHAR_DIR = resolve('public/assets/models/characters');
const MANIFEST_PATH = resolve('public/assets/models/manifest.json');
const WEB_LIMIT_BYTES = 120_000_000; // 120 MB decimal Web release ceiling

await mkdir(OUT_DIR, { recursive: true });

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function fmtMB(bytes) {
  return Number((bytes / 1_000_000).toFixed(3));
}

async function walkFiles(dir, baseDir = dir) {
  const results = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = resolve(dir, e.name);
    if (e.isDirectory()) {
      results.push(...(await walkFiles(full, baseDir)));
    } else if (e.isFile()) {
      const st = await stat(full);
      results.push({
        rel: relative(baseDir, full).replace(/\\/g, '/'),
        full,
        bytes: st.size,
      });
    }
  }
  return results;
}

function parseGlbHeader(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) {
    throw new Error('Not a valid binary glTF (.glb) file');
  }
  const version = buf.readUInt32LE(4);
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  if (chunk0Type !== 0x4e4f534a) {
    throw new Error('Missing JSON chunk in GLB');
  }
  const json = JSON.parse(buf.subarray(20, 20 + chunk0Len).toString('utf8'));
  const accessors = json.accessors || [];
  let triangles = 0;
  let primitives = 0;
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      primitives += 1;
      const mode = prim.mode ?? 4;
      if (mode !== 4) continue;
      if (prim.indices !== undefined && accessors[prim.indices]) {
        triangles += Math.floor((accessors[prim.indices].count || 0) / 3);
      } else if (prim.attributes?.POSITION !== undefined && accessors[prim.attributes.POSITION]) {
        triangles += Math.floor((accessors[prim.attributes.POSITION].count || 0) / 3);
      }
    }
  }
  const skins = (json.skins || []).map((s, idx) => ({
    index: idx,
    name: s.name || `skin_${idx}`,
    jointCount: (s.joints || []).length,
  }));
  const nodes = (json.nodes || []).map((n) => n.name || '').filter(Boolean);
  const rigPivots = nodes.filter((n) => n.startsWith('Rig_'));
  const animations = (json.animations || []).map((a) => {
    let maxDur = 0;
    for (const sampler of a.samplers || []) {
      const inp = accessors[sampler.input];
      if (inp?.max && Number.isFinite(inp.max[0])) {
        maxDur = Math.max(maxDur, inp.max[0]);
      }
    }
    return {
      name: a.name || '(unnamed)',
      channels: (a.channels || []).length,
      durationSec: Number(maxDur.toFixed(3)),
    };
  });
  return {
    gltfVersion: version,
    meshCount: (json.meshes || []).length,
    primitiveCount: primitives,
    triangles,
    materialCount: (json.materials || []).length,
    imageCount: (json.images || []).length,
    skinCount: skins.length,
    jointCount: skins.reduce((sum, s) => sum + s.jointCount, 0),
    rigPivots,
    animations,
  };
}

// 1. Git & Package Snapshot
const pkg = JSON.parse(await readFile(resolve('package.json'), 'utf8'));
const gitCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const gitBranch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));

// 2. Exact byte-by-byte dist/ ledger
const distFiles = await walkFiles(DIST_DIR);
const buckets = {
  js: { count: 0, bytes: 0 },
  css: { count: 0, bytes: 0 },
  models: { count: 0, bytes: 0 },
  icons: { count: 0, bytes: 0 },
  portraits: { count: 0, bytes: 0 },
  other: { count: 0, bytes: 0 },
};
let pcEntryFile = null;
let pcEntryGzipBytes = 0;

for (const f of distFiles) {
  if (f.rel.startsWith('assets/models/')) {
    buckets.models.count++;
    buckets.models.bytes += f.bytes;
  } else if (f.rel.startsWith('assets/icons/')) {
    buckets.icons.count++;
    buckets.icons.bytes += f.bytes;
  } else if (f.rel.startsWith('assets/portraits/')) {
    buckets.portraits.count++;
    buckets.portraits.bytes += f.bytes;
  } else if (f.rel.endsWith('.js')) {
    buckets.js.count++;
    buckets.js.bytes += f.bytes;
    if (/^assets\/index-[^/]+\.js$/.test(f.rel)) {
      pcEntryFile = f.rel;
      pcEntryGzipBytes = gzipSync(await readFile(f.full), { level: 9 }).length;
    }
  } else if (f.rel.endsWith('.css')) {
    buckets.css.count++;
    buckets.css.bytes += f.bytes;
  } else {
    buckets.other.count++;
    buckets.other.bytes += f.bytes;
  }
}

const totalDistBytes = distFiles.reduce((s, f) => s + f.bytes, 0);
const distLedger = {
  generatedAt: new Date().toISOString(),
  version: pkg.version,
  gitBranch,
  gitCommit,
  totalFiles: distFiles.length,
  totalBytes: totalDistBytes,
  totalMBDecimal: fmtMB(totalDistBytes),
  webBudgetLimitBytes: WEB_LIMIT_BYTES,
  remainingWebHeadroomBytes: WEB_LIMIT_BYTES - totalDistBytes,
  remainingWebHeadroomMB: fmtMB(WEB_LIMIT_BYTES - totalDistBytes),
  pcEntryFile,
  pcEntryGzipBytes,
  pcEntryGzipKB: Number((pcEntryGzipBytes / 1024).toFixed(2)),
  pcEntryBudgetBytes: 250_000,
  buckets: Object.fromEntries(
    Object.entries(buckets).map(([k, v]) => [k, { ...v, mbDecimal: fmtMB(v.bytes) }])
  ),
  top15LargestFiles: [...distFiles]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 15)
    .map((f) => ({ rel: f.rel, bytes: f.bytes, mbDecimal: fmtMB(f.bytes) })),
};
await writeFile(resolve(OUT_DIR, 'dist_byte_ledger.json'), JSON.stringify(distLedger, null, 2));

// 3. 9-Character GLB Binary Header Audit
const CHARACTER_ROSTER = [
  { id: 'player', file: 'player.glb', nameZh: '草帽主角', role: 'playable', expectedSignature: ['Fish_Aim', 'Fish_Cast', 'Fish_Reel', 'Sit_Row'] },
  { id: 'dog', file: 'dog.glb', nameZh: '陪伴小狗', role: 'companion', expectedSignature: ['Idle', 'Run', 'Swim', 'Happy'] },
  { id: 'npc_market', file: 'npc_market.glb', nameZh: '阿莲（渔市）', role: 'legacy_npc', expectedSignature: ['Weigh_Catch', 'Offer_Basket'] },
  { id: 'npc_artisan', file: 'npc_artisan.glb', nameZh: '老周（渔具坊）', role: 'legacy_npc', expectedSignature: ['Inspect_Rod', 'Wind_Line'] },
  { id: 'npc_lighthouse', file: 'npc_lighthouse.glb', nameZh: '海伯（灯塔）', role: 'legacy_npc', expectedSignature: ['Lift_Lantern', 'Point_Sea'] },
  { id: 'npc_exchange', file: 'npc_exchange.glb', nameZh: '沈伯（交易所）', role: 'town_npc', expectedSignature: ['Count_Abacus'] },
  { id: 'npc_mayor', file: 'npc_mayor.glb', nameZh: '梅姨（自治议事堂）', role: 'town_npc', expectedSignature: ['Unroll_Charter'] },
  { id: 'npc_harbormaster', file: 'npc_harbormaster.glb', nameZh: '雷船长（东港）', role: 'town_npc', expectedSignature: ['Scan_Horizon'] },
  { id: 'npc_chef', file: 'npc_chef.glb', nameZh: '小满（海滨酒馆）', role: 'town_npc', expectedSignature: ['Stir_Soup', 'Serve_Soup'] },
];

const characterAudit = [];
for (const c of CHARACTER_ROSTER) {
  const fullPath = resolve(CHAR_DIR, c.file);
  const buf = await readFile(fullPath);
  const parsed = parseGlbHeader(buf);
  const clipNames = parsed.animations.map((a) => a.name);
  const lowerClips = new Set(clipNames.map((n) => n.toLowerCase()));
  const missingSignatureClips = c.expectedSignature.filter((sig) => !lowerClips.has(sig.toLowerCase()));
  const driverMode =
    parsed.animations.length > 0
      ? 'GLB_CLIP'
      : parsed.rigPivots.length > 0
      ? 'RIG_PIVOT_PROCEDURAL'
      : 'STATIC_OR_SKIN_NO_CLIPS';
  const v31GapNotes = [];
  if (parsed.triangles > 15000) v31GapNotes.push(`High poly (${parsed.triangles} tris): build reversible LOD1 (1,200-2,200 tris)`);
  if (parsed.skinCount === 0 && c.role !== 'playable') v31GapNotes.push('No glTF skin (procedural Rig_* pivot driven)');
  if (parsed.animations.length === 0) v31GapNotes.push('No embedded animation clips');
  if (missingSignatureClips.length) v31GapNotes.push(`Missing signature actions: ${missingSignatureClips.join(', ')}`);

  characterAudit.push({
    ...c,
    relPath: `public/assets/models/characters/${c.file}`,
    manifestEnabled: Boolean(manifest.characters?.[c.id]),
    fileBytes: buf.length,
    fileMB: fmtMB(buf.length),
    sha256: sha256(buf),
    driverMode,
    ...parsed,
    missingSignatureClips,
    v31GapNotes,
  });
}

await writeFile(resolve(OUT_DIR, 'character_glb_audit.json'), JSON.stringify(characterAudit, null, 2));

// 4. Frozen Anonymous Schema v9 Fixture (for future v9 -> v10 lossless migration tests)
const prevWin = globalThis.window;
const mem = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  },
  setTimeout: (fn) => {
    fn();
    return 1;
  },
  clearTimeout: () => {},
};
let v9Fixture;
try {
  const gs = createGameState(createEventBus());
  gs.setIslandName('静水泻湖');
  gs.addCoins(480);
  gs.addEcho(35);
  gs.markIntroTourSeen();
  v9Fixture = structuredClone(gs.data);
  v9Fixture.worldSeed = 20261202;
  v9Fixture.day = 7;
  v9Fixture.lastPostcardDay = 7;
} finally {
  globalThis.window = prevWin;
}
await writeFile(resolve(OUT_DIR, 'anonymous_v9_fixture.json'), JSON.stringify(v9Fixture, null, 2));

// 5. Live 1440x900 Headless Chrome Baseline & 3 Gold Reference Camera Captures
const profileDir = resolve(OUT_DIR, 'chrome-' + process.pid);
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
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }
    const file = resolve(DIST_DIR, pathname.slice(prefix.length) || 'index.html');
    const local = relative(DIST_DIR, file);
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
const url = `http://127.0.0.1:${port}${prefix}`;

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
const charResponses = {};
const seen = new Map();
let seq = 0;

async function until(action, label, max = 45000) {
  const end = Date.now() + max;
  while (Date.now() < end) {
    try {
      const val = await action();
      if (val) return val;
    } catch {}
    await delay(200);
  }
  throw new Error('Timed out: ' + label);
}

let liveBaseline = null;
try {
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
    } else if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (u.startsWith(url)) seen.set(m.params.requestId, u);
    } else if (m.method === 'Network.responseReceived' && m.params.response.url.startsWith(url)) {
      const u = m.params.response.url;
      if (m.params.response.status >= 400) {
        issues.push(`HTTP ${m.params.response.status} ${u}`);
      }
      if (u.includes('/assets/models/characters/')) {
        const fname = u.split('/').pop();
        charResponses[fname] = { status: m.params.response.status, url: u };
      }
    } else if (m.method === 'Network.loadingFailed' && seen.has(m.params.requestId) && !m.params.canceled) {
      issues.push(`${m.params.errorText} ${seen.get(m.params.requestId)}`);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const x = m.params.exceptionDetails;
      issues.push(`EXC: ${x.exception?.description || x.text}`);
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
  const settle = (frames = 28) =>
    evaluate(`new Promise(r=>{let n=${frames};const f=()=>{if(--n>0)requestAnimationFrame(f);else r(true);};requestAnimationFrame(f);})`);
  const shot = async (name) => {
    await settle(28);
    const img = await call('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    await writeFile(resolve(OUT_DIR, `${name}.jpg`), Buffer.from(img.data, 'base64'));
  };

  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable'].map((m) => call(m)));
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  // Seed our frozen v9 fixture so it starts calmly on South Bay without flyover blocking shots
  await call('Page.navigate', { url });
  await until(() => evaluate(`document.readyState === 'complete'`), 'initial page ready');
  await evaluate(`localStorage.setItem('stillwater_fishing_adventure_save_v1', ${JSON.stringify(JSON.stringify(v9Fixture))})`);
  await call('Page.reload', { ignoreCache: true });

  await until(
    () =>
      evaluate(`(() => {
        const c = document.getElementById('loading-curtain');
        return Boolean(c && c.classList.contains('hidden'));
      })()`),
    'Gold scene loaded',
    45000
  );
  await delay(1800);

  // Shot 1: Gold South Bay baseline
  await shot('gold_01_south_bay');

  // Shot 2: Central Market / Exchange doorway via Island Map signpost fast-travel
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))`);
  await until(() => evaluate(`!document.getElementById('island-map-modal').classList.contains('hidden')`), 'Island map open');
  await evaluate(`(() => {
    const btns = Array.from(document.querySelectorAll('#island-travel-grid button'));
    const marketBtn = btns.find((b) => /中央|市集|交易所|广场/.test(b.textContent || ''));
    if (marketBtn) marketBtn.click();
  })()`);
  await delay(600);
  await shot('gold_02_market_exchange');

  // Shot 3: East Harbor scenic vista via Photo Mode preset (`lighthouse_cape`, frameless)
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
  await until(() => evaluate(`!document.getElementById('photo-mode-bar').classList.contains('hidden')`), 'Photo mode open');
  await evaluate(`(() => {
    document.querySelector('.photo-frame-btn[data-photo-frame="none"]')?.click();
    document.querySelector('.photo-preset-btn[data-photo-preset="lighthouse_cape"]')?.click();
  })()`);
  await delay(500);
  await shot('gold_03_east_harbor');

  liveBaseline = {
    capturedAt: new Date().toISOString(),
    viewport: '1440x900',
    loadedCharacterGlbs: charResponses,
    loadedCharacterCount: Object.keys(charResponses).length,
    issues,
    shots: ['gold_01_south_bay.jpg', 'gold_02_market_exchange.jpg', 'gold_03_east_harbor.jpg'],
  };
  await writeFile(resolve(OUT_DIR, 'live_browser_baseline.json'), JSON.stringify(liveBaseline, null, 2));
} finally {
  if (ws) ws.close();
  chrome.kill();
  server.close();
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}

// 6. Write concise human-readable BASELINE_REPORT.md
const legacyHeroTris = characterAudit
  .filter((c) => ['player', 'npc_market', 'npc_artisan', 'npc_lighthouse'].includes(c.id))
  .reduce((s, c) => s + c.triangles, 0);

const reportLines = [
  `# Stillwater Lagoon v3.0.0 Gold Baseline Freeze Report`,
  ``,
  `- **Version / Commit**: \`v${pkg.version}\` (\`${gitBranch} @ ${gitCommit}\`)`,
  `- **Generated**: ${new Date().toISOString()}`,
  `- **Total \`dist/\` Footprint**: **${distLedger.totalMBDecimal} MB** (${distLedger.totalBytes.toLocaleString()} bytes) / Web ceiling \`120 MB\` → **${distLedger.remainingWebHeadroomMB} MB remaining headroom**`,
  `- **PC Entry Gzip**: **${distLedger.pcEntryGzipKB} kB** (\`${distLedger.pcEntryFile}\`, budget \`< 250 kB\`)`,
  `- **Live Browser QA**: ${liveBaseline.loadedCharacterCount}/9 character GLBs HTTP 200 loaded, **${liveBaseline.issues.length} errors**`,
  `- **Legacy 4-Hero Poly Total**: **${legacyHeroTris.toLocaleString()} tris** (Player + Ah Lian + Old Zhou + Hai Bo — prime candidate for reversible LOD1 in v3.1!)`,
  ``,
  `## 9-Character GLB & Driver Audit`,
  ``,
  `| ID | 角色 | 文件体积 | 三角面 | Skin / 骨数 | 驱动模式 | 内嵌动画 | 缺失招牌动作 / v3.1 缺口 |`,
  `|---|---|---:|---:|---:|---|---|---|`,
  ...characterAudit.map(
    (c) =>
      `| \`${c.id}\` | ${c.nameZh} | ${c.fileMB} MB | ${c.triangles.toLocaleString()} | ${c.skinCount} / ${c.jointCount} | \`${c.driverMode}\` | ${c.animations.map((a) => `${a.name}(${a.durationSec}s)`).join(', ') || '无'} | ${c.v31GapNotes.join('；') || '无'} |`
  ),
  ``,
  `## dist/ Byte Breakdown`,
  ``,
  ...Object.entries(distLedger.buckets).map(
    ([k, v]) => `- **${k}**: ${v.count} files, **${v.mbDecimal} MB** (${v.bytes.toLocaleString()} B)`
  ),
];

await writeFile(resolve(OUT_DIR, 'BASELINE_REPORT.md'), reportLines.join('\n') + '\n');
console.log('[BASELINE] Frozen cleanly to', OUT_DIR);
console.log('[BASELINE] dist =', distLedger.totalMBDecimal, 'MB | PC entry =', distLedger.pcEntryGzipKB, 'kB gzip | char GLBs loaded =', liveBaseline.loadedCharacterCount, '| errors =', liveBaseline.issues.length);
if (liveBaseline.issues.length > 0) {
  console.error('[BASELINE ISSUES]', liveBaseline.issues);
  process.exit(1);
}
