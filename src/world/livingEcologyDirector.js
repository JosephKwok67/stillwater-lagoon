import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getShoreZ, getWorldElevation, isNavigableWater } from '../terrain.js';
import { PIER_SPECS, MARKET_STALL_SPEC } from './layout.js';

/**
 * v3.2 Living Island Ecology Director (`src/world/livingEcologyDirector.js`)
 *
 * Strictly observational (`obs_*` namespace):
 *   - NEVER modifies fishCatalog, fishingSystem bite tables, fishery staking, or economy prices.
 *   - Toggleable (`setEnabled`) & quality-scalable (`setDensity`) with full `dispose()` cleanup.
 *
 * Wave 1 Active Habitats:
 *   1. Shallow Lagoon Baitfish Schools (4 schools x 14 fish = 56 fish in 2 GPU InstancedMesh draw calls,
 *      custom head-locked / tail-wagging vertex-phase shader + boat-avoidance boids steering).
 *   2. Green Sea Turtles (`obs_green_turtle.glb`, 2 gliding + surfacing along South Bay seagrass/coral rim).
 *   3. Harbor Seagulls (`obs_gull.glb`, 2 perched on pier pilings with flush-takeoff + 3 coastal soaring).
 *   4. Fish-Market Island Cats (`obs_island_cat.glb`, 2 — cozy market lounger/groomer + cobble wall stroller).
 *   5. Shore Fiddler Crabs (`obs_fiddler_crab.glb`, 4 — rhythmic right-claw wave, rock scuttle & shy duck).
 *   6. Horizon Humpback Whale Spectacle (`obs_horizon_whale.glb`, 1 periodic deep-sea horizon arc + spout mist).
 */

const gltfLoader = new GLTFLoader();
const gltfCache = new Map();

function loadCachedGltf(url) {
  if (!gltfCache.has(url)) {
    const p = new Promise((resolve, reject) => {
      gltfLoader.load(url, resolve, undefined, reject);
    }).catch((err) => {
      gltfCache.delete(url);
      throw err;
    });
    gltfCache.set(url, p);
  }
  return gltfCache.get(url);
}

async function loadWildlifeInstance(url) {
  const gltf = await loadCachedGltf(url);
  const model = SkeletonUtils.clone(gltf.scene);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m && m.isMeshStandardMaterial) {
        m.roughness = Math.max(m.roughness ?? 0.8, 0.72);
      }
    }
  });
  const mixer = gltf.animations?.length ? new THREE.AnimationMixer(model) : null;
  const actions = new Map();
  if (mixer) {
    for (const clip of gltf.animations) {
      actions.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }
  }
  let current = null;
  let currentKey = '';
  function play(name, fade = 0.22) {
    const key = String(name || '').toLowerCase();
    if (key === currentKey || !actions.has(key)) return;
    const next = actions.get(key);
    next.reset().fadeIn(fade).play();
    if (current && current !== next) current.fadeOut(fade);
    current = next;
    currentKey = key;
  }
  return { model, mixer, actions, play };
}

/**
 * Builds a sleek stylized fish geometry oriented +Z forward (head at +Z, tail at -Z)
 * with vertex attribute `aTailMask` (0 at head -> 1 at tail tip) for GPU tail-wag shader!
 */
function createSchoolFishGeometry(length = 0.24, width = 0.055, height = 0.075) {
  const geo = new THREE.SphereGeometry(0.5, 8, 6);
  const pos = geo.attributes.position;
  const tailMasks = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Elongate along Z (+Z = nose, -Z = tail fork)
    const t = (0.5 - z); // 0 at nose (+0.5), 1 at tail (-0.5)
    const taper = t > 0.65 ? Math.max(0.18, 1.0 - (t - 0.65) * 2.1) : 1.0;
    // Slight caudal fin flare right at tail tip
    const finFlare = t > 0.86 ? 1.0 + (t - 0.86) * 6.5 : 1.0;
    pos.setXYZ(i, x * width * taper, y * height * taper * finFlare, z * length);
    tailMasks[i] = Math.max(0, Math.min(1, (t - 0.22) / 0.78));
  }
  geo.setAttribute('aTailMask', new THREE.BufferAttribute(tailMasks, 1));
  geo.computeVertexNormals();
  return geo;
}

function createFishSchoolMaterial(colorHex, phaseUniform) {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.42,
    metalness: 0.14,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uEcoTime = phaseUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aTailMask;
        attribute float aFishPhase;
        uniform float uEcoTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wag = sin(uEcoTime * 9.5 + aFishPhase - transformed.z * 14.0) * 0.036 * aTailMask * aTailMask;
        transformed.x += wag;`
      );
  };
  return mat;
}

export function createLivingEcologyDirector(
  scene,
  { enabled = true, density = 'high', autoLoadGlbs = typeof window !== 'undefined' } = {}
) {
  const root = new THREE.Group();
  root.name = 'Living_Ecology_v32';
  root.visible = enabled;
  scene.add(root);

  let isEnabled = Boolean(enabled);
  let densityMode = density;
  let disposed = false;

  const isLowDensity = () => densityMode === 'eco' || densityMode === 'low';

  const uEcoTime = { value: 0 };
  const disposableGeos = [];
  const disposableMats = [];
  const activeMixers = [];

  // =========================================================================
  // 1. SHALLOW LAGOON GPU INSTANCED FISH SCHOOLS (2 Draw Calls, 56 Fish!)
  // =========================================================================
  const SCHOOL_SPECS = [
    // 2 Anchovy schools (silver-teal shimmer in South Bay sunlit sand windows)
    { kind: 'anchovy', cx: -2.8, cz: -7.6, rx: 2.8, rz: 1.9, depthY: -0.46, count: 14, speed: 0.72, dir: 1 },
    { kind: 'anchovy', cx: 8.6, cz: -6.2, rx: 3.1, rz: 2.1, depthY: -0.52, count: 14, speed: 0.68, dir: -1 },
    // 2 Horse Mackerel schools (sea-gold sheen near outer pier edge & west reef window)
    { kind: 'mackerel', cx: -11.5, cz: -5.4, rx: 3.4, rz: 2.3, depthY: -0.62, count: 14, speed: 0.84, dir: 1 },
    { kind: 'mackerel', cx: 15.2, cz: -3.8, rx: 3.2, rz: 2.2, depthY: -0.58, count: 14, speed: 0.78, dir: -1 },
  ];

  const anchovyGeo = createSchoolFishGeometry(0.22, 0.048, 0.064);
  const mackerelGeo = createSchoolFishGeometry(0.30, 0.068, 0.088);
  const anchovyMat = createFishSchoolMaterial(0x7ec2cb, uEcoTime);
  const mackerelMat = createFishSchoolMaterial(0x529b8e, uEcoTime);
  disposableGeos.push(anchovyGeo, mackerelGeo);
  disposableMats.push(anchovyMat, mackerelMat);

  const anchovyAgents = [];
  const mackerelAgents = [];

  for (let si = 0; si < SCHOOL_SPECS.length; si++) {
    const sp = SCHOOL_SPECS[si];
    const targetArr = sp.kind === 'anchovy' ? anchovyAgents : mackerelAgents;
    for (let i = 0; i < sp.count; i++) {
      const ang = (i / sp.count) * Math.PI * 2;
      const offR = 0.25 + ((i * 7) % 10) * 0.095;
      const offY = (((i * 3) % 5) - 2) * 0.055;
      targetArr.push({
        schoolIdx: si,
        spec: sp,
        angle: ang + si * 1.1,
        radScale: 0.72 + offR * 0.45,
        yOff: offY,
        phase: (si * 17 + i) * 1.37,
        scale: sp.kind === 'anchovy' ? 0.85 + (i % 4) * 0.1 : 0.88 + (i % 4) * 0.11,
        x: sp.cx + Math.cos(ang) * sp.rx,
        y: sp.depthY + offY,
        z: sp.cz + Math.sin(ang) * sp.rz,
        vx: 0,
        vz: 1,
        fleeX: 0,
        fleeZ: 0,
      });
    }
  }

  function buildSchoolMesh(geo, mat, agents, name) {
    const phases = new Float32Array(agents.length);
    for (let i = 0; i < agents.length; i++) phases[i] = agents[i].phase;
    geo.setAttribute('aFishPhase', new THREE.InstancedBufferAttribute(phases, 1));
    const mesh = new THREE.InstancedMesh(geo, mat, agents.length);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);
    return mesh;
  }

  const anchovyMesh = buildSchoolMesh(anchovyGeo, anchovyMat, anchovyAgents, 'Obs_School_Anchovy');
  const mackerelMesh = buildSchoolMesh(mackerelGeo, mackerelMat, mackerelAgents, 'Obs_School_Mackerel');
  const dummy = new THREE.Object3D();

  function syncSchoolCounts() {
    const half = isLowDensity();
    anchovyMesh.count = half ? Math.ceil(anchovyAgents.length * 0.5) : anchovyAgents.length;
    mackerelMesh.count = half ? Math.ceil(mackerelAgents.length * 0.5) : mackerelAgents.length;
  }
  syncSchoolCounts();

  function updateSchool(mesh, agents, dt, boatPos) {
    const activeCount = isLowDensity() ? Math.ceil(agents.length * 0.5) : agents.length;
    mesh.count = activeCount;
    for (let i = 0; i < activeCount; i++) {
      const a = agents[i];
      const sp = a.spec;
      a.angle += (sp.speed * 0.24 * sp.dir) * dt;
      const tx = sp.cx + Math.cos(a.angle) * sp.rx * a.radScale;
      const tz = sp.cz + Math.sin(a.angle) * sp.rz * a.radScale;

      // Gentle boat avoidance (parts cleanly when rowboat glides near, regroups naturally!)
      if (boatPos) {
        const dx = a.x - boatPos.x;
        const dz = a.z - boatPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 12.96 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (3.6 - d) * 1.45;
          a.fleeX += (dx / d) * push * dt;
          a.fleeZ += (dz / d) * push * dt;
        }
      }
      a.fleeX *= Math.max(0, 1 - dt * 1.8);
      a.fleeZ *= Math.max(0, 1 - dt * 1.8);

      const nx = tx + a.fleeX;
      const nz = tz + a.fleeZ;
      // Strict shoreline/navigable depth guard: never swim onto beach or rocks!
      const safeTargetX = isNavigableWater(nx, nz, 0.32) ? nx : tx;
      const safeTargetZ = isNavigableWater(nx, nz, 0.32) ? nz : tz;

      const prevX = a.x;
      const prevZ = a.z;
      a.x += (safeTargetX - a.x) * Math.min(1, dt * 3.4);
      a.z += (safeTargetZ - a.z) * Math.min(1, dt * 3.4);
      a.y = sp.depthY + a.yOff + Math.sin(uEcoTime.value * 1.8 + a.phase) * 0.04;

      const mvx = a.x - prevX;
      const mvz = a.z - prevZ;
      if (mvx * mvx + mvz * mvz > 1e-7) {
        a.vx = THREE.MathUtils.lerp(a.vx, mvx, Math.min(1, dt * 6));
        a.vz = THREE.MathUtils.lerp(a.vz, mvz, Math.min(1, dt * 6));
      }

      dummy.position.set(a.x, a.y, a.z);
      dummy.rotation.set(0, Math.atan2(a.vx, a.vz), 0);
      dummy.scale.setScalar(a.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // =========================================================================
  // 2. RIGGED WAVE 1 + WAVE 2 WILDLIFE ACTORS (18/18 Species, Cached Clones!)
  // =========================================================================
  const turtles = [];
  const gulls = [];
  const cats = [];
  const crabs = [];
  let whaleActor = null;
  // Wave 2 arrays (13 remaining species completing full 18/18 roster!)
  const dolphins = [];
  let whaleShark = null;
  const octopuses = [];
  const tideStars = [];
  const anemones = [];
  const egrets = [];
  const ducks = [];
  const butterflies = [];
  const hens = [];
  const sheepList = [];
  const rabbits = [];
  const foxes = [];
  const frogs = [];

  // Water spout mist puffs for Horizon Whale spectacle
  const spoutGeo = new THREE.SphereGeometry(0.45, 7, 5);
  const spoutMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.72,
    roughness: 0.9,
    depthWrite: false,
  });
  disposableGeos.push(spoutGeo,);
  disposableMats.push(spoutMat);
  const spoutGroup = new THREE.Group();
  spoutGroup.visible = false;
  const spoutPuffs = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(spoutGeo, spoutMat);
    spoutGroup.add(p);
    spoutPuffs.push(p);
  }
  root.add(spoutGroup);

  async function spawnWildlifeRoster() {
    // A. 2 Green Sea Turtles gliding in South Bay seagrass/coral outer rim
    const turtleSpecs = [
      { cx: -6.5, cz: 3.5, rx: 5.5, rz: 3.4, speed: 0.16, phase: 0.4, scale: 1.05 },
      { cx: 11.2, cz: 2.2, rx: 6.2, rz: 3.8, speed: -0.14, phase: 3.1, scale: 0.95 },
    ];
    for (const ts of turtleSpecs) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_green_turtle.glb');
        if (disposed) return;
        inst.model.scale.setScalar(ts.scale);
        inst.play('Swim_Glide', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        turtles.push({ ...ts, inst, angle: ts.phase, surfaceTimer: 6 + ts.phase * 3 });
      } catch { /* graceful no-op if GLB absent */ }
    }

    // B. 5 Harbor Seagulls (2 perched on pier pilings + 3 soaring above lagoon & East Harbor!)
    const dockHome = PIER_SPECS[0] || { pierX: 4.2, pierEndZ: -11.6, pierY: 0.44 };
    const dockMarket = PIER_SPECS[1] || { pierX: -6.8, pierEndZ: -11.8, pierY: 0.44 };
    const gullSpecs = [
      { mode: 'perch', px: dockMarket.pierX + 1.08, py: dockMarket.pierY + 0.44, pz: dockMarket.pierEndZ + 0.14, yaw: -0.5, r: 7.5, h: 4.6, spd: 0.42 },
      { mode: 'perch', px: dockHome.pierX + 1.15, py: dockHome.pierY + 0.44, pz: dockHome.pierEndZ + 0.14, yaw: -0.6, r: 8.2, h: 5.1, spd: -0.38 },
      { mode: 'soar', cx: -2.0, cz: -4.0, r: 14.5, h: 8.4, spd: 0.34, phase: 0.2 },
      { mode: 'soar', cx: 12.0, cz: -8.0, r: 16.0, h: 9.6, spd: -0.30, phase: 2.3 },
      { mode: 'soar', cx: 64.0, cz: -46.0, r: 18.0, h: 10.5, spd: 0.28, phase: 4.1 }, // East Harbor seabird!
    ];
    for (const gs of gullSpecs) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_gull.glb');
        if (disposed) return;
        inst.model.scale.setScalar(0.95);
        inst.play(gs.mode === 'perch' ? 'Perch_Idle' : 'Glide', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        gulls.push({
          ...gs,
          inst,
          angle: gs.phase || 0,
          flushedTimer: 0,
          cx: gs.cx ?? gs.px,
          cz: gs.cz ?? gs.pz,
          y: gs.mode === 'perch' ? gs.py : gs.h,
        });
      } catch { /* graceful no-op */ }
    }

    // C. 2 Island Tabby Cats (Fish Market sunny cobble corner + promenade stroller, never blocking doorways!)
    const catSpecs = [
      {
        mode: 'lounger',
        x: MARKET_STALL_SPEC.x + 1.85,
        z: MARKET_STALL_SPEC.z + 1.55,
        yaw: 0.25,
        phase: 0.7,
      },
      {
        mode: 'stroll',
        waypoints: [
          [-11.8, -17.6],
          [-4.2, -17.3],
          [-2.8, -18.5],
          [-10.4, -18.6],
        ],
        wpIdx: 0,
        pauseTimer: 2.5,
        phase: 2.2,
      },
    ];
    for (const cs of catSpecs) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_island_cat.glb');
        if (disposed) return;
        inst.model.scale.setScalar(1.0);
        inst.play('Sit_Idle', 0);
        const startX = cs.mode === 'lounger' ? cs.x : cs.waypoints[0][0];
        const startZ = cs.mode === 'lounger' ? cs.z : cs.waypoints[0][1];
        const startY = getWorldElevation(startX, startZ);
        inst.model.position.set(startX, startY, startZ);
        inst.model.rotation.y = cs.yaw || 0;
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        cats.push({ ...cs, inst, x: startX, z: startZ, yaw: cs.yaw || 0 });
      } catch { /* graceful no-op */ }
    }

    // D. 4 Shore Fiddler Crabs on sunlit sandy beach edges (strictly off cobble walls & above sand!)
    const crabSpots = [
      [-13.6, getShoreZ(-13.6) + 0.32, 0.35],
      [-15.4, getShoreZ(-15.4) + 0.48, -0.35],
      [11.8, getShoreZ(11.8) + 0.38, 0.5],
      [16.0, getShoreZ(16.0) + 0.44, -0.6],
    ];
    for (let i = 0; i < crabSpots.length; i++) {
      const [cx, cz, yaw] = crabSpots[i];
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_fiddler_crab.glb');
        if (disposed) return;
        inst.model.scale.setScalar(1.15);
        const cy = Math.max(0.08, getWorldElevation(cx, cz) + 0.02);
        inst.model.position.set(cx, cy, cz);
        inst.model.rotation.y = yaw;
        inst.play('Idle_Wave', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        crabs.push({ inst, baseX: cx, baseZ: cz, x: cx, z: cz, yaw, phase: i * 1.7 });
      } catch { /* graceful no-op */ }
    }

    // E. 1 Majestic Horizon Humpback Whale Spectacle (outer deep sea ~92m offshore)
    try {
      const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_horizon_whale.glb');
      if (disposed) return;
      inst.model.scale.setScalar(1.0);
      inst.model.visible = false;
      inst.play('Surface_Arc', 0);
      root.add(inst.model);
      activeMixers.push(inst.mixer);
      whaleActor = {
        inst,
        cycleTimer: 8.0, // First gentle sighting 8s after launch, then every ~52s!
        activeSec: -1,
        durationSec: 11.0,
        sectorAngle: 0.42,
      };
    } catch { /* graceful no-op */ }

    // ---- Wave 2 Marine Habitats (Dolphins, Whale Shark, Reef Octopus, Tide Stars, Anemones) ----
    for (const ds of [
      { cx: 12.0, cz: 18.0, rx: 16.0, rz: 9.0, speed: 0.24, phase: 0.0, scale: 1.0 },
      { cx: 12.0, cz: 18.0, rx: 14.2, rz: 8.2, speed: 0.24, phase: -0.22, scale: 0.92 },
    ]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_dolphin.glb');
        if (disposed) return;
        inst.model.scale.setScalar(ds.scale);
        inst.play('Swim_Glide', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        dolphins.push({ ...ds, inst, angle: ds.phase, leapTimer: 7.0 + Math.abs(ds.phase) * 4 });
      } catch { /* graceful no-op */ }
    }

    try {
      const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_whale_shark.glb');
      if (disposed) return;
      inst.model.scale.setScalar(1.0);
      inst.play('Swim_Glide', 0);
      root.add(inst.model);
      activeMixers.push(inst.mixer);
      whaleShark = { inst, cx: -6.0, cz: 28.0, rx: 19.0, rz: 8.5, speed: 0.09, angle: 1.1 };
    } catch { /* graceful no-op */ }

    for (const [ox, oz, yaw, ph] of [[-5.6, -4.5, 0.4, 0.2], [8.2, -5.0, -0.5, 2.4]]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_reef_octopus.glb');
        if (disposed) return;
        inst.model.scale.setScalar(1.05);
        const oy = Math.min(-0.48, getWorldElevation(ox, oz) + 0.02);
        inst.model.position.set(ox, oy, oz);
        inst.model.rotation.y = yaw;
        inst.play('Idle_Pulse', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        octopuses.push({ inst, x: ox, z: oz, phase: ph });
      } catch { /* graceful no-op */ }
    }

    for (const [sx, offZ, yaw] of [
      [-14.2, 0.45, 0.2], [-9.2, 1.15, 1.1], [1.6, 1.05, 2.3], [12.4, 0.55, 0.8], [16.8, 0.72, 1.9],
    ]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_tide_star.glb');
        if (disposed) return;
        const sz = getShoreZ(sx) + offZ;
        const sy = getWorldElevation(sx, sz) + 0.015;
        inst.model.position.set(sx, sy, sz);
        inst.model.rotation.y = yaw;
        inst.play('Idle_Rest', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        tideStars.push({ inst });
      } catch { /* graceful no-op */ }
    }

    for (const [ax, az, sc, yaw] of [
      [-4.2, -5.2, 1.0, 0.3], [2.6, -4.8, 0.92, 1.4], [7.4, -6.2, 1.08, 2.6], [-8.8, -3.5, 0.95, 0.9], [11.0, -3.2, 1.0, 2.1],
    ]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_anemone.glb');
        if (disposed) return;
        inst.model.scale.setScalar(sc);
        inst.model.position.set(ax, Math.min(-0.45, getWorldElevation(ax, az) - 0.02), az);
        inst.model.rotation.y = yaw;
        inst.play('Sway_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        anemones.push({ inst });
      } catch { /* graceful no-op */ }
    }

    // ---- Wave 2 Land / Sky / Meadow / Hillside Habitats (Egret, Duck, Butterfly, Hen, Sheep, Rabbit, Fox, Frog) ----
    for (const [ex, offZ, yaw, ph] of [[-16.4, 0.72, 0.5, 0.4], [17.2, 0.70, -0.6, 2.7]]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_egret.glb');
        if (disposed) return;
        const ez = getShoreZ(ex) + offZ;
        const ey = Math.max(-0.08, getWorldElevation(ex, ez));
        inst.model.position.set(ex, ey, ez);
        inst.model.rotation.y = yaw;
        inst.play('Wade_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        egrets.push({ inst, bx: ex, by: ey, bz: ez, yaw, phase: ph, flushed: 0 });
      } catch { /* graceful no-op */ }
    }

    for (const ds of [
      { cx: -4.2, cz: -2.4, rx: 1.6, rz: 1.1, speed: 0.42, phase: 0.3 },
      { cx: 3.1, cz: -3.6, rx: 1.8, rz: 1.2, speed: -0.38, phase: 2.1 },
      { cx: 6.8, cz: -1.9, rx: 1.5, rz: 1.0, speed: 0.36, phase: 4.0 },
    ]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_duck.glb');
        if (disposed) return;
        inst.play('Swim_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        ducks.push({ ...ds, inst, angle: ds.phase });
      } catch { /* graceful no-op */ }
    }

    const bfSpots = [
      [-11.8, -16.5], [-1.2, -20.5], [0.8, -21.2], [2.0, -48.0],
      [-54.0, -56.0], [-58.0, -64.0], [-48.0, -48.0], [-64.0, -52.0],
    ];
    for (let i = 0; i < bfSpots.length; i++) {
      const [bx, bz] = bfSpots[i];
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_butterfly.glb');
        if (disposed) return;
        inst.model.scale.setScalar(1.15);
        inst.play('Flutter', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        butterflies.push({ inst, cx: bx, cz: bz, baseY: getWorldElevation(bx, bz) + 0.85, phase: i * 1.15, idx: i });
      } catch { /* graceful no-op */ }
    }

    for (const [hx, hz, ph] of [[-1.9, -18.8, 0.2], [-52.5, -56.5, 1.8], [-55.2, -58.8, 3.6]]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_hen.glb');
        if (disposed) return;
        inst.model.position.set(hx, getWorldElevation(hx, hz), hz);
        inst.play('Peck_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        hens.push({ inst, cx: hx, cz: hz, angle: ph, phase: ph });
      } catch { /* graceful no-op */ }
    }

    for (const [sx, sz, ph] of [[-46.0, -54.0, 0.4], [-49.5, -58.5, 2.3], [-43.0, -61.0, 4.1]]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_sheep.glb');
        if (disposed) return;
        inst.model.position.set(sx, getWorldElevation(sx, sz), sz);
        inst.play('Graze_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        sheepList.push({ inst, cx: sx, cz: sz, angle: ph, phase: ph });
      } catch { /* graceful no-op */ }
    }

    for (const [rx, rz, ph] of [[-18.5, -34.0, 0.5], [-28.0, -42.0, 2.1], [18.0, -38.0, 3.8]]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_rabbit.glb');
        if (disposed) return;
        inst.model.position.set(rx, getWorldElevation(rx, rz), rz);
        inst.play('Sit_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        rabbits.push({ inst, cx: rx, cz: rz, angle: ph, phase: ph });
      } catch { /* graceful no-op */ }
    }

    for (const [fx, fz, ph] of [[-12.0, -76.0, 0.7], [14.0, -78.0, 3.1]]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_fox.glb');
        if (disposed) return;
        inst.model.position.set(fx, getWorldElevation(fx, fz), fz);
        inst.play('Sit_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        foxes.push({ inst, cx: fx, cz: fz, angle: ph, phase: ph });
      } catch { /* graceful no-op */ }
    }

    for (const [fgx, offZ, yaw, ph] of [
      [-10.5, 0.25, 0.3, 0.2], [-2.2, 0.22, -0.4, 1.6], [8.2, 0.25, 0.5, 3.0], [13.5, 0.25, -0.5, 4.4],
    ]) {
      try {
        const inst = await loadWildlifeInstance('./assets/models/wildlife/obs_frog.glb');
        if (disposed) return;
        const fgz = getShoreZ(fgx) + offZ;
        const fgy = Math.max(0.05, getWorldElevation(fgx, fgz) + 0.01);
        inst.model.scale.setScalar(1.25);
        inst.model.position.set(fgx, fgy, fgz);
        inst.model.rotation.y = yaw;
        inst.play('Croak_Idle', 0);
        root.add(inst.model);
        activeMixers.push(inst.mixer);
        frogs.push({ inst, x: fgx, z: fgz, phase: ph });
      } catch { /* graceful no-op */ }
    }
  }

  // Kick off async non-blocking wildlife spawning right away in browser runtimes
  let readyPromise = Promise.resolve();
  if (autoLoadGlbs) {
    readyPromise = spawnWildlifeRoster();
  }

  // =========================================================================
  // 3. PER-FRAME ECOLOGY UPDATE (60fps Lightweight Steering + Mixer Step)
  // =========================================================================
  function update(dt, elapsedTime, actorPos = null, boatPos = null) {
    if (!isEnabled || disposed) return;
    const clampedDt = Math.min(dt, 0.05);
    uEcoTime.value += clampedDt;

    // 1. Update GPU Instanced Baitfish Schools
    updateSchool(anchovyMesh, anchovyAgents, clampedDt, boatPos);
    updateSchool(mackerelMesh, mackerelAgents, clampedDt, boatPos);

    // 2. Update Green Sea Turtles
    for (const t of turtles) {
      if (t.inst.mixer) t.inst.mixer.update(clampedDt);
      t.angle += t.speed * clampedDt;
      const nx = t.cx + Math.cos(t.angle) * t.rx;
      const nz = t.cz + Math.sin(t.angle) * t.rz;
      const dx = -Math.sin(t.angle) * t.rx * Math.sign(t.speed);
      const dz = Math.cos(t.angle) * t.rz * Math.sign(t.speed);
      t.surfaceTimer -= clampedDt;
      const surfacing = t.surfaceTimer < 3.4;
      if (t.surfaceTimer < 0) t.surfaceTimer = 15.0 + (t.phase % 5.0);

      const targetY = surfacing ? -0.14 : -0.68 + Math.sin(elapsedTime * 0.9 + t.phase) * 0.12;
      t.inst.model.position.x = nx;
      t.inst.model.position.z = nz;
      t.inst.model.position.y = THREE.MathUtils.lerp(t.inst.model.position.y || -0.6, targetY, clampedDt * 2.2);
      t.inst.model.rotation.y = Math.atan2(dx, dz);
      t.inst.play(surfacing ? 'Surface_Breathe' : 'Swim_Glide', 0.35);
    }

    // 3. Update Harbor Seagulls (Perch flush-takeoff + Coastal Thermal Soaring)
    for (const g of gulls) {
      if (g.inst.mixer) g.inst.mixer.update(clampedDt);
      if (g.mode === 'perch') {
        const distPlayer = actorPos ? Math.hypot(actorPos.x - g.px, actorPos.z - g.pz) : 99;
        if (g.flushedTimer <= 0 && distPlayer < 2.8) {
          g.flushedTimer = 10.5;
          g.angle = 0;
        }
        if (g.flushedTimer > 0) {
          g.flushedTimer -= clampedDt;
          g.angle += g.spd * 1.45 * clampedDt;
          const lift = Math.sin(Math.min(1, (10.5 - g.flushedTimer) / 10.5) * Math.PI);
          const gx = g.px + Math.sin(g.angle) * g.r * lift;
          const gz = g.pz + (1 - Math.cos(g.angle)) * g.r * 0.55 * lift;
          const gy = g.py + lift * g.h;
          const vx = Math.cos(g.angle) * g.r * g.spd;
          const vz = Math.sin(g.angle) * g.r * 0.55 * g.spd;
          g.inst.model.position.set(gx, gy, gz);
          g.inst.model.rotation.y = Math.atan2(vx, vz);
          g.inst.play(lift > 0.72 ? 'Glide' : 'Fly_Flap', 0.2);
        } else {
          g.inst.model.position.set(g.px, g.py, g.pz);
          g.inst.model.rotation.y = g.yaw;
          g.inst.play('Perch_Idle', 0.25);
        }
      } else {
        g.angle += g.spd * clampedDt;
        const gx = g.cx + Math.cos(g.angle) * g.r;
        const gz = g.cz + Math.sin(g.angle) * g.r;
        const gy = g.h + Math.sin(elapsedTime * 0.7 + g.angle) * 0.9;
        const vx = -Math.sin(g.angle) * g.spd;
        const vz = Math.cos(g.angle) * g.spd;
        g.inst.model.position.set(gx, gy, gz);
        g.inst.model.rotation.y = Math.atan2(vx, vz);
        const flapWindow = Math.sin(elapsedTime * 0.55 + (g.phase || 0)) > 0.45;
        g.inst.play(flapWindow ? 'Fly_Flap' : 'Glide', 0.3);
      }
    }

    // 4. Update Island Tabby Cats
    for (const c of cats) {
      if (c.inst.mixer) c.inst.mixer.update(clampedDt);
      if (c.mode === 'lounger') {
        const slot = Math.floor((elapsedTime + c.phase) / 5.0) % 3;
        c.inst.play(slot === 1 ? 'Groom' : 'Sit_Idle', 0.3);
      } else {
        if (c.pauseTimer > 0) {
          c.pauseTimer -= clampedDt;
          c.inst.play(c.pauseTimer > 1.8 ? 'Groom' : 'Sit_Idle', 0.25);
        } else {
          const [tx, tz] = c.waypoints[c.wpIdx];
          const dx = tx - c.x;
          const dz = tz - c.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.25) {
            c.wpIdx = (c.wpIdx + 1) % c.waypoints.length;
            c.pauseTimer = 4.2;
            c.inst.play('Sit_Idle', 0.25);
          } else {
            const spd = 0.72 * clampedDt;
            c.x += (dx / d) * spd;
            c.z += (dz / d) * spd;
            const tyaw = Math.atan2(dx, dz);
            let diff = tyaw - c.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            c.yaw += diff * Math.min(1, clampedDt * 5);
            c.inst.model.position.set(c.x, getWorldElevation(c.x, c.z), c.z);
            c.inst.model.rotation.y = c.yaw;
            c.inst.play('Walk', 0.2);
          }
        }
      }
    }

    // 5. Update Shore Fiddler Crabs (Wave big right claw / sideways scuttle / shy duck)
    for (const cr of crabs) {
      if (cr.inst.mixer) cr.inst.mixer.update(clampedDt);
      const distP = actorPos ? Math.hypot(actorPos.x - cr.x, actorPos.z - cr.z) : 99;
      if (distP < 2.6) {
        cr.inst.play('Duck', 0.15);
      } else {
        const slot = Math.floor((elapsedTime + cr.phase) / 3.4) % 3;
        if (slot === 2) {
          const off = Math.sin(elapsedTime * 1.4 + cr.phase) * 0.42;
          cr.x = cr.baseX + Math.cos(cr.yaw) * off;
          cr.z = cr.baseZ - Math.sin(cr.yaw) * off;
          cr.inst.model.position.set(cr.x, Math.max(0.08, getWorldElevation(cr.x, cr.z) + 0.02), cr.z);
          cr.inst.play('Scuttle', 0.15);
        } else {
          cr.inst.play('Idle_Wave', 0.2);
        }
      }
    }

    // 6. Update Horizon Humpback Whale Spectacle (single distant horizon event!)
    if (whaleActor) {
      if (whaleActor.inst.mixer) whaleActor.inst.mixer.update(clampedDt);
      if (whaleActor.activeSec < 0) {
        whaleActor.cycleTimer -= clampedDt;
        if (whaleActor.cycleTimer <= 0) {
          whaleActor.activeSec = 0;
          whaleActor.sectorAngle = 0.25 + ((Math.floor(elapsedTime) * 7) % 10) * 0.14;
          whaleActor.inst.model.visible = true;
          whaleActor.inst.play('Surface_Arc', 0);
        }
      } else {
        whaleActor.activeSec += clampedDt;
        const u = whaleActor.activeSec / whaleActor.durationSec;
        if (u >= 1.0) {
          whaleActor.activeSec = -1;
          whaleActor.cycleTimer = 52.0;
          whaleActor.inst.model.visible = false;
          spoutGroup.visible = false;
        } else {
          const radius = 88.0;
          const ang = whaleActor.sectorAngle + (u - 0.5) * 0.26;
          const wx = Math.sin(ang) * radius;
          const wz = Math.cos(ang) * radius;
          // Rise smoothly above waves (u=0.2..0.75) then slip beneath
          const archY = -4.2 + Math.sin(u * Math.PI) * 4.4;
          whaleActor.inst.model.position.set(wx, archY, wz);
          whaleActor.inst.model.rotation.y = ang + Math.PI * 0.5;

          // Mist spout during crest (u in 0.22..0.52)
          const showSpout = u > 0.22 && u < 0.52;
          spoutGroup.visible = showSpout;
          if (showSpout) {
            const su = (u - 0.22) / 0.30;
            spoutGroup.position.set(wx, Math.max(0.2, archY + 2.2), wz);
            for (let i = 0; i < spoutPuffs.length; i++) {
              const p = spoutPuffs[i];
              const h = su * (2.5 + i * 0.85);
              const spread = su * (i % 2 === 0 ? 1 : -1) * (0.4 + i * 0.22);
              p.position.set(spread, h, (i - 2.5) * 0.25);
              p.scale.setScalar(0.55 + su * 1.15);
            }
          }
        }
      }
    }

    // 7. Wave 2 Marine & Coastal Habitats (Dolphins, Whale Shark, Octopus, Stars, Anemones)
    for (const d of dolphins) {
      if (d.inst.mixer) d.inst.mixer.update(clampedDt);
      d.angle += d.speed * clampedDt;
      const nx = d.cx + Math.cos(d.angle) * d.rx;
      const nz = d.cz + Math.sin(d.angle) * d.rz;
      const vx = -Math.sin(d.angle) * d.rx * d.speed;
      const vz = Math.cos(d.angle) * d.rz * d.speed;
      d.leapTimer -= clampedDt;
      const leaping = d.leapTimer < 1.8;
      if (d.leapTimer < 0) d.leapTimer = 11.5;
      const leapPhase = leaping ? Math.sin(((1.8 - d.leapTimer) / 1.8) * Math.PI) : 0;
      const ny = leaping ? -0.45 + leapPhase * 1.65 : -0.52 + Math.sin(elapsedTime * 1.4 + d.phase) * 0.12;
      d.inst.model.position.set(nx, ny, nz);
      d.inst.model.rotation.y = Math.atan2(vx, vz);
      d.inst.play(leaping ? 'Leap_Arc' : 'Swim_Glide', 0.25);
    }

    if (whaleShark) {
      if (whaleShark.inst.mixer) whaleShark.inst.mixer.update(clampedDt);
      whaleShark.angle += whaleShark.speed * clampedDt;
      const wx = whaleShark.cx + Math.cos(whaleShark.angle) * whaleShark.rx;
      const wz = whaleShark.cz + Math.sin(whaleShark.angle) * whaleShark.rz;
      const vx = -Math.sin(whaleShark.angle) * whaleShark.rx * whaleShark.speed;
      const vz = Math.cos(whaleShark.angle) * whaleShark.rz * whaleShark.speed;
      whaleShark.inst.model.position.set(wx, -1.15 + Math.sin(elapsedTime * 0.45) * 0.14, wz);
      whaleShark.inst.model.rotation.y = Math.atan2(vx, vz);
    }

    for (const o of octopuses) {
      if (o.inst.mixer) o.inst.mixer.update(clampedDt);
      const db = boatPos ? Math.hypot(boatPos.x - o.x, boatPos.z - o.z) : 99;
      o.inst.play(db < 5.5 ? 'Wave_Arm' : 'Idle_Pulse', 0.25);
    }
    for (const st of tideStars) if (st.inst.mixer) st.inst.mixer.update(clampedDt);
    for (const an of anemones) if (an.inst.mixer) an.inst.mixer.update(clampedDt);

    // 8. Wave 2 Land, Pond, Meadow & Hillside Habitats (Egrets, Ducks, Butterflies, Hens, Sheep, Rabbits, Foxes, Frogs)
    for (const e of egrets) {
      if (e.inst.mixer) e.inst.mixer.update(clampedDt);
      const dp = actorPos ? Math.hypot(actorPos.x - e.bx, actorPos.z - e.bz) : 99;
      if (e.flushed <= 0 && dp < 3.0) e.flushed = 6.5;
      if (e.flushed > 0) {
        e.flushed -= clampedDt;
        const u = (6.5 - e.flushed) / 6.5;
        const lift = Math.sin(u * Math.PI);
        e.inst.model.position.set(e.bx + Math.sin(u * Math.PI * 2) * 3.8, e.by + lift * 2.8, e.bz + lift * 3.2);
        e.inst.model.rotation.y = e.yaw + u * Math.PI * 2;
        e.inst.play('Fly_Glide', 0.2);
      } else {
        e.inst.model.position.set(e.bx, e.by, e.bz);
        e.inst.model.rotation.y = e.yaw;
        const slot = Math.floor((elapsedTime + e.phase) / 4.5) % 3;
        e.inst.play(slot === 1 ? 'Peck' : 'Wade_Idle', 0.25);
      }
    }

    for (const dk of ducks) {
      if (dk.inst.mixer) dk.inst.mixer.update(clampedDt);
      dk.angle += dk.speed * clampedDt;
      const dx = dk.cx + Math.cos(dk.angle) * dk.rx;
      const dz = dk.cz + Math.sin(dk.angle) * dk.rz;
      const vx = -Math.sin(dk.angle) * dk.rx * dk.speed;
      const vz = Math.cos(dk.angle) * dk.rz * dk.speed;
      dk.inst.model.position.set(dx, -0.02 + Math.sin(elapsedTime * 2.0 + dk.phase) * 0.015, dz);
      dk.inst.model.rotation.y = Math.atan2(vx, vz);
      dk.inst.play(Math.sin(elapsedTime * 0.6 + dk.phase) > 0 ? 'Paddle' : 'Swim_Idle', 0.25);
    }

    const lowDen = isLowDensity();
    for (const bf of butterflies) {
      const visible = !lowDen || bf.idx % 2 === 0;
      bf.inst.model.visible = visible;
      if (!visible) continue;
      if (bf.inst.mixer) bf.inst.mixer.update(clampedDt);
      const t = elapsedTime * 1.15 + bf.phase;
      const bx = bf.cx + Math.sin(t) * 1.45;
      const bz = bf.cz + Math.sin(t * 2.0) * 0.85;
      const by = bf.baseY + Math.sin(t * 2.7) * 0.32;
      bf.inst.model.position.set(bx, by, bz);
      bf.inst.model.rotation.y = Math.atan2(Math.cos(t) * 1.45, Math.cos(t * 2.0) * 1.7);
    }

    for (const h of hens) {
      if (h.inst.mixer) h.inst.mixer.update(clampedDt);
      const walking = Math.floor((elapsedTime + h.phase) / 3.8) % 2 === 0;
      if (walking) {
        h.angle += 0.55 * clampedDt;
        const hx = h.cx + Math.cos(h.angle) * 1.35;
        const hz = h.cz + Math.sin(h.angle) * 1.15;
        h.inst.model.position.set(hx, getWorldElevation(hx, hz), hz);
        h.inst.model.rotation.y = Math.atan2(-Math.sin(h.angle) * 1.35, Math.cos(h.angle) * 1.15);
        h.inst.play('Walk', 0.2);
      } else {
        h.inst.play('Peck_Idle', 0.2);
      }
    }

    for (const sh of sheepList) {
      if (sh.inst.mixer) sh.inst.mixer.update(clampedDt);
      const walking = Math.floor((elapsedTime + sh.phase) / 5.5) % 3 === 0;
      if (walking) {
        sh.angle += 0.24 * clampedDt;
        const sx = sh.cx + Math.cos(sh.angle) * 2.4;
        const sz = sh.cz + Math.sin(sh.angle) * 2.0;
        sh.inst.model.position.set(sx, getWorldElevation(sx, sz), sz);
        sh.inst.model.rotation.y = Math.atan2(-Math.sin(sh.angle) * 2.4, Math.cos(sh.angle) * 2.0);
        sh.inst.play('Walk', 0.25);
      } else {
        sh.inst.play('Graze_Idle', 0.3);
      }
    }

    for (const rb of rabbits) {
      if (rb.inst.mixer) rb.inst.mixer.update(clampedDt);
      const hopping = Math.floor((elapsedTime + rb.phase) / 3.6) % 2 === 0;
      if (hopping) {
        rb.angle += 0.65 * clampedDt;
        const rx = rb.cx + Math.cos(rb.angle) * 1.9;
        const rz = rb.cz + Math.sin(rb.angle) * 1.6;
        rb.inst.model.position.set(rx, getWorldElevation(rx, rz), rz);
        rb.inst.model.rotation.y = Math.atan2(-Math.sin(rb.angle) * 1.9, Math.cos(rb.angle) * 1.6);
        rb.inst.play('Hop', 0.15);
      } else {
        rb.inst.play('Sit_Idle', 0.2);
      }
    }

    for (const fx of foxes) {
      if (fx.inst.mixer) fx.inst.mixer.update(clampedDt);
      const trotting = Math.floor((elapsedTime + fx.phase) / 5.0) % 2 === 0;
      if (trotting) {
        fx.angle += 0.34 * clampedDt;
        const x = fx.cx + Math.cos(fx.angle) * 3.6;
        const z = fx.cz + Math.sin(fx.angle) * 2.6;
        fx.inst.model.position.set(x, getWorldElevation(x, z), z);
        fx.inst.model.rotation.y = Math.atan2(-Math.sin(fx.angle) * 3.6, Math.cos(fx.angle) * 2.6);
        fx.inst.play('Trot', 0.2);
      } else {
        fx.inst.play('Sit_Idle', 0.25);
      }
    }

    for (const fg of frogs) {
      if (fg.inst.mixer) fg.inst.mixer.update(clampedDt);
      const dp = actorPos ? Math.hypot(actorPos.x - fg.x, actorPos.z - fg.z) : 99;
      fg.inst.play(dp < 2.8 ? 'Hop' : 'Croak_Idle', 0.15);
    }
  }

  return {
    root,
    readyPromise,
    update,
    setEnabled(flag) {
      isEnabled = Boolean(flag);
      root.visible = isEnabled;
    },
    setDensity(mode) {
      densityMode = mode || 'high';
      syncSchoolCounts();
    },
    getSchoolPositions() {
      return [...anchovyAgents, ...mackerelAgents].map((a) => ({ x: a.x, y: a.y, z: a.z }));
    },
    getStats() {
      const speciesCounts = {
        obs_green_turtle: turtles.length,
        obs_gull: gulls.length,
        obs_island_cat: cats.length,
        obs_fiddler_crab: crabs.length,
        obs_horizon_whale: whaleActor ? 1 : 0,
        obs_dolphin: dolphins.length,
        obs_whale_shark: whaleShark ? 1 : 0,
        obs_reef_octopus: octopuses.length,
        obs_tide_star: tideStars.length,
        obs_anemone: anemones.length,
        obs_egret: egrets.length,
        obs_duck: ducks.length,
        obs_butterfly: butterflies.length,
        obs_hen: hens.length,
        obs_sheep: sheepList.length,
        obs_rabbit: rabbits.length,
        obs_fox: foxes.length,
        obs_frog: frogs.length,
      };
      const speciesLoadedCount = Object.values(speciesCounts).filter((n) => n > 0).length;
      const totalWildlifeActors = Object.values(speciesCounts).reduce((a, b) => a + b, 0);
      return {
        enabled: isEnabled,
        density: densityMode,
        schoolFishCount: anchovyMesh.count + mackerelMesh.count,
        turtles: turtles.length,
        gulls: gulls.length,
        cats: cats.length,
        crabs: crabs.length,
        whaleLoaded: Boolean(whaleActor),
        speciesLoadedCount,
        totalWildlifeActors,
        speciesCounts,
      };
    },
    dispose() {
      disposed = true;
      for (const mx of activeMixers) mx?.stopAllAction?.();
      activeMixers.length = 0;
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      if (root.parent) root.parent.remove(root);
    },
  };
}
