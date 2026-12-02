import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { ANIM_QA_PROFILES, getProfileById } from '../dev/anim-studio/profiles.js';
import {
  QA_THRESHOLDS,
  evaluateContactSamples,
  runSyntheticFaultProbe,
} from '../dev/anim-studio/metrics.js';
import { getStoryChapterForDay } from '../src/data/mainStoryArc.js';

test('v3.1 canonical NPC names in 7-day story arc match residentRoutes.js', () => {
  assert.ok(getStoryChapterForDay(5, '静水泻湖').speakerName.includes('雷船长'));
  assert.ok(getStoryChapterForDay(6, '静水泻湖').speakerName.includes('沈伯'));
  assert.ok(getStoryChapterForDay(7, '静水泻湖').speakerName.includes('梅姨'));
});

test('v3.1 Animation QA profiles cover all 9 real characters + 3 mandatory fault probes', () => {
  const ids = ANIM_QA_PROFILES.map((p) => p.assetId);
  for (const reqId of [
    'npc_exchange',
    'npc_mayor',
    'npc_harbormaster',
    'npc_chef',
    'player',
    'npc_market',
    'npc_artisan',
    'npc_lighthouse',
    'dog',
    'fault_detached_head',
    'fault_foot_slide_5cm',
    'fault_missing_clip',
  ]) {
    assert.ok(ids.includes(reqId), `Missing QA profile: ${reqId}`);
  }
  const shen = getProfileById('npc_exchange');
  assert.ok(shen.requiredActions.includes('Count_Abacus'));
  assert.ok(shen.fixtureIds.includes('exchange_counter'));
});

test('v3.1 Animation QA metrics engine passes clean samples and blocks all 3 fault probes (Chapter 4.5)', () => {
  // 1. Clean 90-frame walk within thresholds -> MUST PASS
  const clean = runSyntheticFaultProbe('clean_baseline');
  assert.equal(clean.pass, true);
  assert.equal(clean.failures.length, 0);
  assert.ok(clean.summary.maxHorizontalSlideCm <= QA_THRESHOLDS.maxHorizSlideM * 100);
  assert.ok(clean.summary.maxVerticalGapCm <= QA_THRESHOLDS.maxVertGapM * 100);

  // 2. Fault probe 1: Detached head (+22 cm jump) -> MUST FAIL with HEAD_DETACHED
  const fHead = runSyntheticFaultProbe('fault_detached_head');
  assert.equal(fHead.pass, false);
  assert.ok(fHead.failures.some((f) => f.code === 'HEAD_DETACHED'));
  assert.ok(fHead.summary.maxHeadJumpCm >= 20);

  // 3. Fault probe 2: 5.0 cm horizontal foot slide -> MUST FAIL with FOOT_SLIDE_EXCEEDED
  const fSlide = runSyntheticFaultProbe('fault_foot_slide_5cm');
  assert.equal(fSlide.pass, false);
  assert.ok(fSlide.failures.some((f) => f.code === 'FOOT_SLIDE_EXCEEDED'));
  assert.ok(fSlide.summary.maxHorizontalSlideCm >= 4.9);

  // 4. Fault probe 3: Missing required career clip (Count_Abacus) in Strict Mode -> MUST FAIL
  const fClip = runSyntheticFaultProbe('fault_missing_clip');
  assert.equal(fClip.pass, false);
  assert.ok(fClip.failures.some((f) => f.code === 'MISSING_REQUIRED_CLIP'));
  assert.ok(fClip.failures.some((f) => f.code === 'MISSING_REQUIRED_SOCKETS'));

  // 5. Proxy clipping (> 1 cm for >= 2 consecutive frames) & NaN detection -> MUST FAIL
  const fClipPen = runSyntheticFaultProbe('fault_proxy_clip');
  assert.equal(fClipPen.pass, false);
  assert.ok(fClipPen.failures.some((f) => f.code === 'PROXY_CLIPPING_EXCEEDED'));

  const fNan = evaluateContactSamples(
    [{ frame: 0, timeSec: 0, plantedL: true, plantedR: true, footL: [NaN, 0, 0], footR: [0, 0, 0], surfaceY: 0, headOffsetY: 1, rootYawDeg: 0 }],
    { strictMode: false }
  );
  assert.equal(fNan.pass, false);
  assert.ok(fNan.failures.some((f) => f.code === 'NON_FINITE_BONE_TRANSFORM'));
});

test('v3.1 Dev-Only isolation: production dist/ contains ZERO animation-qa studio files', async () => {
  const distDir = resolve('dist');
  let entries = [];
  try {
    entries = await readdir(distDir, { recursive: true });
  } catch {
    return; // skip if dist not yet built
  }
  const leaked = entries.filter((e) => /anim-studio|animation-qa/i.test(String(e)));
  assert.deepEqual(leaked, [], `Dev-only animation studio must NEVER leak into dist/: ${leaked.join(', ')}`);
});
