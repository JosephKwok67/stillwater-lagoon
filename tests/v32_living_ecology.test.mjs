import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as THREE from 'three';

import { MODEL_PATHS } from '../src/core/assetRegistry.js';
import { createLivingEcologyDirector } from '../src/world/livingEcologyDirector.js';
import { isNavigableWater } from '../src/terrain.js';
import { ANIM_QA_PROFILES } from '../dev/anim-studio/profiles.js';

test('v3.2 Complete: all 18 wildlife GLBs + market props exist on disk and are registered in manifest, registry & QA studio', async () => {
  const manifest = JSON.parse(await readFile(resolve('public/assets/models/manifest.json'), 'utf8'));
  assert.equal(manifest.props.prop_market_front_props, true);
  assert.equal(MODEL_PATHS.props.prop_market_front_props, './assets/models/props/prop_market_front_props.glb');
  await access(resolve('public/assets/models/props/prop_market_front_props.glb'));

  const wildlifeIds = [
    'obs_green_turtle',
    'obs_gull',
    'obs_island_cat',
    'obs_fiddler_crab',
    'obs_horizon_whale',
    'obs_dolphin',
    'obs_whale_shark',
    'obs_reef_octopus',
    'obs_tide_star',
    'obs_anemone',
    'obs_egret',
    'obs_duck',
    'obs_butterfly',
    'obs_hen',
    'obs_sheep',
    'obs_rabbit',
    'obs_fox',
    'obs_frog',
  ];
  assert.equal(wildlifeIds.length, 18);
  for (const id of wildlifeIds) {
    assert.equal(manifest.wildlife?.[id], true, `manifest.wildlife.${id} must be true`);
    assert.equal(MODEL_PATHS.wildlife?.[id], `./assets/models/wildlife/${id}.glb`);
    await access(resolve(`public/assets/models/wildlife/${id}.glb`));
    assert.ok(
      ANIM_QA_PROFILES.some((p) => p.assetId === id),
      `Animation QA Studio profile missing for ${id}`
    );
  }
});

test('v3.2 LivingEcologyDirector: strict isolation, boat avoidance, shoreline safety, density scaling & clean dispose', () => {
  const scene = new THREE.Scene();
  const dir = createLivingEcologyDirector(scene, {
    enabled: true,
    density: 'high',
    autoLoadGlbs: false,
  });

  // 1. Initial GPU instanced school count = 56 (4 schools x 14 fish across 2 draw calls)
  const initialStats = dir.getStats();
  assert.equal(initialStats.enabled, true);
  assert.equal(initialStats.schoolFishCount, 56);
  assert.equal(scene.children.includes(dir.root), true);

  // 2. Step 120 frames with moving boat right through the shallow school zone -> zero NaNs & zero beaching!
  const actorPos = new THREE.Vector3(-8.0, 0.5, -18.0);
  const boatPos = new THREE.Vector3(-2.8, 0.0, -7.6);
  for (let i = 0; i < 120; i++) {
    boatPos.x = -2.8 + Math.sin(i * 0.08) * 3.5;
    dir.update(1 / 60, i / 60, actorPos, boatPos);
  }
  const positions = dir.getSchoolPositions();
  assert.equal(positions.length, 56);
  for (const p of positions) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), 'All school fish transforms must be finite');
    assert.ok(p.y < -0.1, `School fish must remain underwater (y=${p.y})`);
    assert.ok(isNavigableWater(p.x, p.z, 0.2), `School fish must never beach onto shore (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
  }

  // 3. Low/Eco quality preset immediately halves school fish count (56 -> 28)
  dir.setDensity('low');
  assert.equal(dir.getStats().schoolFishCount, 28);
  dir.setDensity('eco');
  assert.equal(dir.getStats().schoolFishCount, 28);
  dir.setDensity('ultra');
  assert.equal(dir.getStats().schoolFishCount, 56);

  // 4. Feature-flag disable hides root cleanly
  dir.setEnabled(false);
  assert.equal(dir.root.visible, false);
  assert.equal(dir.getStats().enabled, false);

  // 5. Dispose detaches cleanly from scene without throwing
  dir.dispose();
  assert.equal(scene.children.includes(dir.root), false);
});
