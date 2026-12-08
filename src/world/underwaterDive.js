import * as THREE from 'three';

/**
 * Underwater Periscope / Shallow-Sea Dive Exploration System (`src/world/underwaterDive.js`).
 *
 * Lets players smoothly dive beneath Stillwater Bay's turquoise ocean (`Z` key or HUD button)
 * to admire the 72-cluster 3D coral reef, 56 GPU schooling fish, turtles, octopus, starfish &
 * anemones up close — complete with volumetric underwater sun-ray caustic shafts, rising GPU
 * air bubbles (just 2 draw calls, ZERO EffectComposer!), and harvestable seabed pearls/kelp/salt!
 */
const BUBBLE_COUNT = 28;
const SHAFT_COUNT = 6;

const SEABED_FORAGE_LAYOUT = Object.freeze([
  { id: 'dive_pearl_01', kind: 'pearl_clam', nameZh: '珊瑚珍珠贝', x: -2.4, z: 7.2, drops: [{ itemId: 'pearl', nameZh: '海湾珍珠', count: 1 }, { itemId: 'sea_salt', nameZh: '海盐', count: 2 }] },
  { id: 'dive_pearl_02', kind: 'pearl_clam', nameZh: '珊瑚珍珠贝', x: 5.8, z: 8.6, drops: [{ itemId: 'pearl', nameZh: '海湾珍珠', count: 1 }, { itemId: 'sea_salt', nameZh: '海盐', count: 2 }] },
  { id: 'dive_pearl_03', kind: 'pearl_clam', nameZh: '发光珍珠贝', x: -8.6, z: 11.4, drops: [{ itemId: 'pearl', nameZh: '海湾珍珠', count: 2 }] },
  { id: 'dive_pearl_04', kind: 'pearl_clam', nameZh: '礁隙珍珠贝', x: 11.2, z: 10.2, drops: [{ itemId: 'pearl', nameZh: '海湾珍珠', count: 1 }, { itemId: 'quartz', nameZh: '白崖石英', count: 1 }] },
  { id: 'dive_kelp_01', kind: 'sea_kelp', nameZh: '碧绿海带丛', x: -5.2, z: 5.5, drops: [{ itemId: 'kelp', nameZh: '鲜海带', count: 3 }] },
  { id: 'dive_kelp_02', kind: 'sea_kelp', nameZh: '碧绿海带丛', x: 2.2, z: 11.8, drops: [{ itemId: 'kelp', nameZh: '鲜海带', count: 3 }] },
  { id: 'dive_kelp_03', kind: 'sea_kelp', nameZh: '碧绿海带丛', x: 8.4, z: 5.8, drops: [{ itemId: 'kelp', nameZh: '鲜海带', count: 3 }] },
  { id: 'dive_kelp_04', kind: 'sea_kelp', nameZh: '深湾巨藻丛', x: -11.5, z: 7.8, drops: [{ itemId: 'kelp', nameZh: '鲜海带', count: 4 }] },
  { id: 'dive_salt_01', kind: 'salt_crystal', nameZh: '海底海盐晶簇', x: 0.4, z: 4.8, drops: [{ itemId: 'sea_salt', nameZh: '海盐', count: 4 }] },
  { id: 'dive_salt_02', kind: 'salt_crystal', nameZh: '海底海盐晶簇', x: 6.2, z: 14.5, drops: [{ itemId: 'sea_salt', nameZh: '海盐', count: 4 }] },
]);

const SHAFT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHAFT_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
    float edgeFade = sin(vUv.x * 3.14159265);
    float shimmer = 0.72 + 0.28 * sin(uTime * 1.4 + vUv.x * 12.0 + vUv.y * 4.0);
    float alpha = verticalFade * edgeFade * edgeFade * shimmer * 0.20 * uIntensity;
    vec3 col = mix(vec3(0.42, 0.92, 0.96), vec3(0.88, 1.0, 0.96), vUv.y);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createUnderwaterDiveSystem({ scene, coreWorldGroup, getElevation }) {
  const fxRoot = new THREE.Group();
  fxRoot.name = 'UnderwaterDiveFX';
  fxRoot.visible = false;
  scene.add(fxRoot);

  // 1. Volumetric Underwater Sun-Ray Caustic Shafts (6 soft tilted additive planes in 1 shared ShaderMaterial)
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: SHAFT_VERT,
    fragmentShader: SHAFT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shaftGeo = new THREE.PlaneGeometry(3.2, 11.0);
  const shafts = [];
  for (let i = 0; i < SHAFT_COUNT; i++) {
    const ang = (i / SHAFT_COUNT) * Math.PI * 2 + 0.35;
    const dist = 3.2 + (i % 3) * 3.0;
    const m = new THREE.Mesh(shaftGeo, shaftMat);
    m.position.set(Math.cos(ang) * dist, -2.2, Math.sin(ang) * dist);
    m.rotation.set(0.18, ang + Math.PI * 0.5, 0.24);
    fxRoot.add(m);
    shafts.push({ mesh: m, baseAng: ang, dist });
  }

  // 2. GPU-Instanced Rising Translucent Air Bubbles (1 Draw Call!)
  const bubbleGeo = new THREE.SphereGeometry(0.07, 7, 6);
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: 0xdffbff,
    emissive: 0x62d6e8,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.72,
    roughness: 0.12,
  });
  const bubbleInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, BUBBLE_COUNT);
  bubbleInst.frustumCulled = false;
  fxRoot.add(bubbleInst);
  const bubbleDummy = new THREE.Object3D();
  const bubbleSeeds = Array.from({ length: BUBBLE_COUNT }, (_, i) => ({
    ox: (((i * 73) % 100) / 100 - 0.5) * 14,
    oz: (((i * 41) % 100) / 100 - 0.5) * 14,
    phase: (i / BUBBLE_COUNT) * 6.28,
    speed: 0.62 + (i % 5) * 0.14,
    scale: 0.55 + (i % 4) * 0.32,
  }));

  // 3. Harvestable Underwater Seabed Nodes (Pearls, Sea Kelp & Salt Crystals inside coreWorldGroup!)
  const seabedRoot = new THREE.Group();
  seabedRoot.name = 'Stillwater_SeabedDiveNodes';
  coreWorldGroup.add(seabedRoot);

  const clamGeo = new THREE.SphereGeometry(0.28, 10, 8);
  clamGeo.scale(1.25, 0.65, 1.1);
  const clamMat = new THREE.MeshStandardMaterial({
    color: 0xf4dfcc,
    emissive: 0xffd28a,
    emissiveIntensity: 0.42,
    roughness: 0.38,
  });

  const kelpGeo = new THREE.ConeGeometry(0.24, 1.15, 6);
  kelpGeo.translate(0, 0.55, 0);
  const kelpMat = new THREE.MeshStandardMaterial({
    color: 0x2e8f68,
    emissive: 0x16523d,
    emissiveIntensity: 0.25,
    roughness: 0.72,
  });

  const saltGeo = new THREE.OctahedronGeometry(0.32, 0);
  const saltMat = new THREE.MeshStandardMaterial({
    color: 0xdff6ff,
    emissive: 0x6fd4f2,
    emissiveIntensity: 0.38,
    roughness: 0.22,
  });

  const nodes = [];
  const harvestedMap = new Map();
  for (const spec of SEABED_FORAGE_LAYOUT) {
    const rawY = typeof getElevation === 'function' ? Number(getElevation(spec.x, spec.z)) : -1.8;
    const y = Math.min(-0.85, Number.isFinite(rawY) ? rawY : -1.8);
    const geo = spec.kind === 'pearl_clam' ? clamGeo : spec.kind === 'sea_kelp' ? kelpGeo : saltGeo;
    const mat = spec.kind === 'pearl_clam' ? clamMat : spec.kind === 'sea_kelp' ? kelpMat : saltMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(spec.x, y + 0.14, spec.z);
    seabedRoot.add(mesh);
    nodes.push({ ...spec, y, mesh });
  }

  let active = false;
  let savedFog = null;
  let savedBg = null;
  const underwaterFog = new THREE.Fog(0x0b657c, 4.5, 42.0);
  const underwaterBg = new THREE.Color(0x084f68);

  function setActive(nextActive) {
    const want = Boolean(nextActive);
    if (want === active) return active;
    active = want;
    fxRoot.visible = active;

    if (active) {
      savedFog = scene.fog;
      savedBg = scene.background ? scene.background.clone() : null;
      scene.fog = underwaterFog;
      scene.background = underwaterBg;
    } else {
      if (savedFog !== null) scene.fog = savedFog;
      if (savedBg !== null) scene.background = savedBg;
      savedFog = null;
      savedBg = null;
    }
    return active;
  }

  function getNearbyDiveNodes(wx, wz, radius = 9.0, currentDay = 1) {
    const r2 = radius * radius;
    const out = [];
    for (const n of nodes) {
      const rec = harvestedMap.get(n.id);
      if (rec && currentDay < rec.regrowDay) continue;
      const dx = n.x - wx;
      const dz = n.z - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 <= r2) {
        out.push({ ...n, distance: Math.sqrt(d2) });
      }
    }
    out.sort((a, b) => a.distance - b.distance);
    return out;
  }

  function harvestDiveNode(nodeId, currentDay = 1) {
    const n = nodes.find((x) => x.id === nodeId);
    if (!n) return { ok: false, reason: 'not_found' };
    const rec = harvestedMap.get(nodeId);
    if (rec && currentDay < rec.regrowDay) return { ok: false, reason: 'depleted' };
    harvestedMap.set(nodeId, { harvestedDay: currentDay, regrowDay: currentDay + 2 });
    n.mesh.visible = false;
    return { ok: true, node: n, drops: n.drops.map((d) => ({ ...d })) };
  }

  function advanceDay(newDay) {
    for (const [id, rec] of [...harvestedMap.entries()]) {
      if (newDay >= rec.regrowDay) {
        harvestedMap.delete(id);
        const n = nodes.find((x) => x.id === id);
        if (n) n.mesh.visible = true;
      }
    }
  }

  function update(elapsedTime, focusX, focusZ, nightGlow = 0) {
    if (!active) return;
    fxRoot.position.set(focusX, 0, focusZ);
    shaftMat.uniforms.uTime.value = elapsedTime;
    shaftMat.uniforms.uIntensity.value = Math.max(0.28, 1.0 - nightGlow * 0.65);

    for (let i = 0; i < BUBBLE_COUNT; i++) {
      const b = bubbleSeeds[i];
      const cyc = (elapsedTime * b.speed + b.phase) % 4.5;
      const y = -4.2 + cyc;
      const swayX = Math.sin(elapsedTime * 2.1 + b.phase) * 0.16;
      const swayZ = Math.cos(elapsedTime * 1.8 + b.phase) * 0.16;
      bubbleDummy.position.set(b.ox + swayX, Math.min(-0.15, y), b.oz + swayZ);
      bubbleDummy.scale.setScalar(b.scale * (0.7 + (cyc / 4.5) * 0.55));
      bubbleDummy.updateMatrix();
      bubbleInst.setMatrixAt(i, bubbleDummy.matrix);
    }
    bubbleInst.instanceMatrix.needsUpdate = true;
  }

  return {
    fxRoot,
    seabedRoot,
    isActive: () => active,
    setActive,
    getNearbyDiveNodes,
    harvestDiveNode,
    advanceDay,
    update,
  };
}
