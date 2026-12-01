import * as THREE from 'three';
import { mulberry32 } from '../noise.js';
import { getSeasonVisualPalette } from '../data/seasonPalettes.js';

/**
 * GPU-Wrapped Toroidal Seasonal Atmosphere Field (`src/world/seasonalParticles.js`).
 * - Single InstancedMesh (128 instances desktop / 48 low) wrapped around cameraPosition
 *   purely in the vertex shader -> ZERO per-frame CPU matrix updates, ZERO GC!
 * - Single InstancedMesh (64 sunlit diagonal rain streaks) active ONLY during `sunshower`
 * - Single InstancedMesh (32 pastel firework bursts) active ONLY on Festival nights
 * - Automatically hidden inside buildings (`insideBuilding === true`) -> NEVER rains/snows indoors!
 */

const FLAKE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSeed;
  attribute float aPhase;
  uniform float uTime;
  uniform vec3 uCamAnchor;
  uniform vec3 uBoxSize;
  uniform float uFallSpeed;
  uniform float uSwayAmp;
  uniform float uSize;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec3 vCol;
  varying vec2 vUv;
  varying float vFade;

  void main() {
    vUv = uv;
    vCol = mix(uColorA, uColorB, fract(aPhase * 3.17));

    // Wrap base seed seamlessly inside camera-centered toroidal volume
    vec3 drift = vec3(
      sin(uTime * (0.55 + aSeed.x * 0.4) + aPhase * 6.283) * uSwayAmp + uTime * 0.42,
      -uTime * uFallSpeed * (0.78 + aSeed.y * 0.44),
      cos(uTime * (0.48 + aSeed.z * 0.35) + aPhase * 5.11) * uSwayAmp * 0.85
    );
    vec3 rel = mod((aSeed * uBoxSize + drift) - uCamAnchor, uBoxSize) - uBoxSize * 0.5;
    vec3 worldCenter = uCamAnchor + rel;
    // Keep flakes gracefully above lagoon waterline
    worldCenter.y = max(0.35, worldCenter.y);

    // Gentle tumble rotation per flake
    float rot = uTime * (1.2 + aPhase * 1.4) + aPhase * 6.283;
    float c = cos(rot);
    float s = sin(rot);
    vec2 spun = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * uSize;

    // Soft billboard facing camera
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 wp = worldCenter + camRight * spun.x + camUp * spun.y;

    float edgeDist = length(rel.xz / (uBoxSize.xz * 0.5));
    float yEdge = abs(rel.y) / (uBoxSize.y * 0.5);
    float nearCamFade = smoothstep(3.4, 6.4, length(worldCenter - cameraPosition));
    vFade = (1.0 - smoothstep(0.65, 1.0, edgeDist)) * (1.0 - smoothstep(0.7, 1.0, yEdge)) * nearCamFade;

    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const FLAKE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  varying vec3 vCol;
  varying vec2 vUv;
  varying float vFade;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    // Soft organic petal/leaf/snowflake disc
    float d = length(vec2(p.x * 1.15, p.y * 0.88));
    float alpha = (1.0 - smoothstep(0.55, 0.98, d)) * uOpacity * vFade;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(vCol, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const RAIN_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSeed;
  attribute float aPhase;
  uniform float uTime;
  uniform vec3 uCamAnchor;
  uniform vec3 uBoxSize;
  varying float vFade;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 drift = vec3(
      uTime * 1.65,
      -uTime * (13.5 + aPhase * 4.5),
      uTime * 0.65
    );
    vec3 rel = mod((aSeed * uBoxSize + drift) - uCamAnchor, uBoxSize) - uBoxSize * 0.5;
    vec3 worldCenter = uCamAnchor + rel;
    worldCenter.y = max(0.25, worldCenter.y);

    // Delicate slanted warm raindrop streak facing camera horizontally
    vec3 camRight = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
    float rLen = length(camRight);
    camRight = rLen > 0.001 ? camRight / rLen : vec3(1.0, 0.0, 0.0);
    vec3 streakUp = normalize(vec3(-0.12, 1.0, -0.05));
    vec3 wp = worldCenter + camRight * (position.x * 0.018) + streakUp * (position.y * 0.72);

    float edgeDist = length(rel.xz / (uBoxSize.xz * 0.5));
    float nearCamFade = smoothstep(2.4, 4.8, length(worldCenter - cameraPosition));
    vFade = (1.0 - smoothstep(0.6, 1.0, edgeDist)) * smoothstep(0.2, 1.2, worldCenter.y) * nearCamFade;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const RAIN_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform float uRainIntensity;
  varying float vFade;
  varying vec2 vUv;

  void main() {
    float tip = sin(vUv.y * 3.14159);
    float core = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float alpha = tip * core * vFade * uRainIntensity * 0.34;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vec3(0.96, 0.97, 0.92), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSeasonalAtmosphereEffects(parentGroup) {
  const root = new THREE.Group();
  root.name = 'Seasonal_Atmosphere_FX';
  parentGroup.add(root);

  const MAX_FLAKES = 192;
  const MAX_RAIN = 96;
  const rng = mulberry32(20261201);

  // 1. GPU Toroidal Seasonal Flakes (petals / summer motes / autumn leaves / winter snow)
  const flakeBaseGeo = new THREE.PlaneGeometry(1, 1);
  const flakeGeo = new THREE.InstancedBufferGeometry();
  flakeGeo.index = flakeBaseGeo.index;
  flakeGeo.attributes.position = flakeBaseGeo.attributes.position;
  flakeGeo.attributes.uv = flakeBaseGeo.attributes.uv;
  flakeGeo.instanceCount = MAX_FLAKES;

  const fSeeds = new Float32Array(MAX_FLAKES * 3);
  const fPhases = new Float32Array(MAX_FLAKES);
  for (let i = 0; i < MAX_FLAKES; i++) {
    fSeeds[i * 3 + 0] = rng();
    fSeeds[i * 3 + 1] = rng();
    fSeeds[i * 3 + 2] = rng();
    fPhases[i] = rng();
  }
  flakeGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fSeeds, 3));
  flakeGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(fPhases, 1));

  const initPal = getSeasonVisualPalette('spring').particle;
  const flakeUniforms = {
    uTime: { value: 0 },
    uCamAnchor: { value: new THREE.Vector3() },
    uBoxSize: { value: new THREE.Vector3(28, 13, 28) },
    uFallSpeed: { value: initPal.fallSpeed },
    uSwayAmp: { value: initPal.swayAmp },
    uSize: { value: initPal.size },
    uOpacity: { value: initPal.opacity },
    uColorA: { value: new THREE.Color(initPal.colorA) },
    uColorB: { value: new THREE.Color(initPal.colorB) },
  };
  const flakeMat = new THREE.ShaderMaterial({
    uniforms: flakeUniforms,
    vertexShader: FLAKE_VERTEX_SHADER,
    fragmentShader: FLAKE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flakeMesh = new THREE.Mesh(flakeGeo, flakeMat);
  flakeMesh.frustumCulled = false;
  flakeMesh.renderOrder = 14;
  root.add(flakeMesh);

  // 2. GPU Sunshower Diagonal Rain Streaks (only visible during sunshower outdoors)
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.index = flakeBaseGeo.index;
  rainGeo.attributes.position = flakeBaseGeo.attributes.position;
  rainGeo.attributes.uv = flakeBaseGeo.attributes.uv;
  rainGeo.instanceCount = MAX_RAIN;

  const rSeeds = new Float32Array(MAX_RAIN * 3);
  const rPhases = new Float32Array(MAX_RAIN);
  for (let i = 0; i < MAX_RAIN; i++) {
    rSeeds[i * 3 + 0] = rng();
    rSeeds[i * 3 + 1] = rng();
    rSeeds[i * 3 + 2] = rng();
    rPhases[i] = rng();
  }
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(rSeeds, 3));
  rainGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(rPhases, 1));

  const rainUniforms = {
    uTime: { value: 0 },
    uCamAnchor: flakeUniforms.uCamAnchor,
    uBoxSize: { value: new THREE.Vector3(24, 14, 24) },
    uRainIntensity: { value: 0.0 },
  };
  const rainMat = new THREE.ShaderMaterial({
    uniforms: rainUniforms,
    vertexShader: RAIN_VERTEX_SHADER,
    fragmentShader: RAIN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rainMesh = new THREE.Mesh(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  rainMesh.renderOrder = 15;
  root.add(rainMesh);

  // 3. Cozy Festival Night Pastel Fireworks (1 InstancedMesh, zero allocations!)
  const FW_COUNT = 32;
  const fwGeo = new THREE.SphereGeometry(0.28, 6, 5);
  const fwMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fwMesh = new THREE.InstancedMesh(fwGeo, fwMat, FW_COUNT);
  fwMesh.frustumCulled = false;
  fwMesh.visible = false;
  const fwDirs = [];
  const fwPalette = [
    new THREE.Color('#ff8fb8'),
    new THREE.Color('#ffd966'),
    new THREE.Color('#7ce8df'),
    new THREE.Color('#b6a4ff'),
  ];
  for (let i = 0; i < FW_COUNT; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / FW_COUNT);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    fwDirs.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)));
    fwMesh.setColorAt(i, fwPalette[i % fwPalette.length]);
  }
  if (fwMesh.instanceColor) fwMesh.instanceColor.needsUpdate = true;
  root.add(fwMesh);

  const _dummy = new THREE.Object3D();
  let targetSeason = 'spring';
  let qualityRatio = 1.0;

  function applySeason(seasonId, isSnowWeather = false) {
    targetSeason = seasonId || 'spring';
    const pal = isSnowWeather
      ? getSeasonVisualPalette('winter').particle
      : getSeasonVisualPalette(targetSeason).particle;
    flakeUniforms.uColorA.value.set(pal.colorA);
    flakeUniforms.uColorB.value.set(pal.colorB);
    flakeUniforms.uFallSpeed.value = isSnowWeather ? 1.48 : pal.fallSpeed;
    flakeUniforms.uSwayAmp.value = pal.swayAmp;
    flakeUniforms.uSize.value = isSnowWeather ? 0.13 : pal.size;
    flakeUniforms.uOpacity.value = isSnowWeather ? 0.94 : pal.opacity;
  }

  function setQualityScale(scale = 1.0) {
    qualityRatio = Math.max(0.35, Math.min(1.0, scale));
    flakeGeo.instanceCount = Math.max(36, Math.round(MAX_FLAKES * qualityRatio));
    rainGeo.instanceCount = Math.max(24, Math.round(MAX_RAIN * qualityRatio));
  }

  function update(elapsed, camera, {
    seasonId = 'spring',
    rainIntensity = 0,
    snowIntensity = 0,
    insideBuilding = false,
    festivalFireworks = false,
  } = {}) {
    // STRICT INDOOR SHIELD: never rain or snow inside buildings!
    if (insideBuilding) {
      root.visible = false;
      return;
    }
    root.visible = true;

    const isSnow = snowIntensity > 0.15;
    applySeason(seasonId, isSnow);

    flakeUniforms.uTime.value = elapsed;
    rainUniforms.uTime.value = elapsed;
    rainUniforms.uRainIntensity.value = rainIntensity;

    if (camera) {
      flakeUniforms.uCamAnchor.value.set(camera.position.x, Math.max(5.5, camera.position.y + 1.5), camera.position.z);
    }

    // Show seasonal flakes gently outdoors (reduced slightly during midday bright summer sun, vivid at dusk/spring/autumn/winter)
    flakeMesh.visible = true;
    rainMesh.visible = rainIntensity > 0.05;

    // Festival Night Fireworks over northern lagoon / harbor sky
    if (festivalFireworks) {
      fwMesh.visible = true;
      const cycle = elapsed % 5.5;
      const burstIdx = Math.floor(elapsed / 5.5);
      const t = cycle / 5.5;
      const originX = ((burstIdx * 37) % 70) - 35;
      const originZ = -95 - ((burstIdx * 23) % 35);
      const originY = 24 + ((burstIdx * 11) % 10);
      const radius = Math.pow(t, 0.55) * 14.5;
      const gravityDrop = t * t * 6.5;
      const fade = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      fwMat.opacity = Math.max(0, fade * 0.92);
      for (let i = 0; i < FW_COUNT; i++) {
        const d = fwDirs[i];
        _dummy.position.set(
          originX + d.x * radius,
          originY + d.y * radius - gravityDrop,
          originZ + d.z * radius
        );
        _dummy.scale.setScalar(Math.max(0.05, fade * 1.1));
        _dummy.updateMatrix();
        fwMesh.setMatrixAt(i, _dummy.matrix);
      }
      fwMesh.instanceMatrix.needsUpdate = true;
    } else {
      fwMesh.visible = false;
    }
  }

  return {
    root,
    setQualityScale,
    update,
  };
}
