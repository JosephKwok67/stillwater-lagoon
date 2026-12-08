import * as THREE from 'three';
import { clamp } from './noise.js';

/**
 * Weather & Time-of-Day presets designed as a clean extensible foundation
 * for future dynamic weather (rain, mist, golden hour, dawn, sunny lagoon).
 */
export const WEATHER_PRESETS = {
  sunny: {
    label: '晴朗午后',
    elevation: 44,
    azimuth: 34,
    sunColor: '#fff2d4',
    sunIntensity: 2.34,
    hemiSky: '#d0f2ff',
    hemiGround: '#4a8f8c',
    hemiIntensity: 1.38,
    fillColor: '#8fdcf0',
    fillIntensity: 0.56,
    skyZenith: '#4ca6d2',
    skyHorizon: '#d4f2f0',
    sunGlow: '#fff5cf',
    fogColor: '#a6dce6',
    fogNear: 138,
    fogFar: 415,
    cloudShadow: 0.14,
    sparkleBoost: 1.08,
    exposure: 1.08,
    nightGlow: 0.20,
  },
  morning: {
    label: '清晨微光',
    elevation: 24,
    azimuth: 62,
    sunColor: '#ffe2b8',
    sunIntensity: 2.12,
    hemiSky: '#dceefa',
    hemiGround: '#549490',
    hemiIntensity: 1.28,
    fillColor: '#a4d9ee',
    fillIntensity: 0.54,
    skyZenith: '#64aad2',
    skyHorizon: '#f8e9d2',
    sunGlow: '#ffe7b6',
    fogColor: '#c4e2e6',
    fogNear: 128,
    fogFar: 390,
    cloudShadow: 0.10,
    sparkleBoost: 1.18,
    exposure: 1.06,
    nightGlow: 0.42,
  },
  sunset: {
    label: '黄金日落',
    elevation: 15,
    azimuth: -38,
    sunColor: '#ffa35e',
    sunIntensity: 2.40,
    hemiSky: '#fabc94',
    hemiGround: '#615d66',
    hemiIntensity: 1.16,
    fillColor: '#7eaad4',
    fillIntensity: 0.48,
    skyZenith: '#406290',
    skyHorizon: '#f8b37c',
    sunGlow: '#ffd78a',
    fogColor: '#dbb196',
    fogNear: 125,
    fogFar: 385,
    cloudShadow: 0.12,
    sparkleBoost: 1.30,
    exposure: 1.05,
    nightGlow: 1.0,
  },
  overcast: {
    label: '薄雾微阴',
    elevation: 52,
    azimuth: 18,
    sunColor: '#e0eef2',
    sunIntensity: 1.28,
    hemiSky: '#c6dce4',
    hemiGround: '#558791',
    hemiIntensity: 1.46,
    fillColor: '#9cc2ce',
    fillIntensity: 0.54,
    skyZenith: '#7fa5b6',
    skyHorizon: '#cfe0e4',
    sunGlow: '#eff5f6',
    fogColor: '#b0cfd6',
    fogNear: 112,
    fogFar: 345,
    cloudShadow: 0.26,
    sparkleBoost: 0.55,
    exposure: 1.04,
    nightGlow: 0.58,
  },
  night: {
    label: '静谧星夜',
    elevation: 36,
    azimuth: -28,
    sunColor: '#b0d4fc',
    sunIntensity: 1.02,
    hemiSky: '#4e78b0',
    hemiGround: '#1e3e5c',
    hemiIntensity: 0.88,
    fillColor: '#6898d0',
    fillIntensity: 0.36,
    skyZenith: '#0d2040',
    skyHorizon: '#274a72',
    sunGlow: '#daecff',
    fogColor: '#1f4262',
    fogNear: 145,
    fogFar: 410,
    cloudShadow: 0.08,
    sparkleBoost: 1.24,
    exposure: 1.04,
    nightGlow: 1.42,
    isNight: true,
  },
  breezy_clear: {
    label: '顺风朗晴',
    elevation: 49,
    azimuth: 42,
    sunColor: '#fff6de',
    sunIntensity: 2.46,
    hemiSky: '#c4f2ff',
    hemiGround: '#4d9694',
    hemiIntensity: 1.42,
    fillColor: '#8adcf2',
    fillIntensity: 0.58,
    skyZenith: '#3c9dd0',
    skyHorizon: '#cdf4f6',
    sunGlow: '#fff7d6',
    fogColor: '#a2dfea',
    fogNear: 150,
    fogFar: 435,
    cloudShadow: 0.11,
    sparkleBoost: 1.25,
    exposure: 1.09,
    nightGlow: 0.16,
  },
  sunshower: {
    label: '晴空太阳雨',
    elevation: 38,
    azimuth: 50,
    sunColor: '#ffe9be',
    sunIntensity: 1.96,
    hemiSky: '#d2e8ee',
    hemiGround: '#558b92',
    hemiIntensity: 1.42,
    fillColor: '#9acee0',
    fillIntensity: 0.56,
    skyZenith: '#5e98b8',
    skyHorizon: '#ddebe2',
    sunGlow: '#ffefbe',
    fogColor: '#b4d6dc',
    fogNear: 105,
    fogFar: 330,
    cloudShadow: 0.22,
    sparkleBoost: 1.16,
    exposure: 1.06,
    nightGlow: 0.54,
    rainIntensity: 1.0,
    rainbowStrength: 1.0,
    wetness: 1.0,
  },
  sea_mist: {
    label: '晨海柔雾',
    elevation: 28,
    azimuth: 54,
    sunColor: '#f9e9ce',
    sunIntensity: 1.56,
    hemiSky: '#d8e8ec',
    hemiGround: '#5c8f96',
    hemiIntensity: 1.44,
    fillColor: '#aad2dc',
    fillIntensity: 0.56,
    skyZenith: '#7faac0',
    skyHorizon: '#e2edea',
    sunGlow: '#fff2d8',
    fogColor: '#c8e0de',
    fogNear: 56,
    fogFar: 225,
    cloudShadow: 0.20,
    sparkleBoost: 0.72,
    exposure: 1.05,
    nightGlow: 0.76,
    wetness: 0.35,
  },
  snowfall: {
    label: '海滨柔雪',
    elevation: 32,
    azimuth: 22,
    sunColor: '#ebf3ff',
    sunIntensity: 1.54,
    hemiSky: '#d2e4f8',
    hemiGround: '#6b91b0',
    hemiIntensity: 1.46,
    fillColor: '#a4c4e2',
    fillIntensity: 0.58,
    skyZenith: '#6f94be',
    skyHorizon: '#dfe9f5',
    sunGlow: '#f4f8ff',
    fogColor: '#c0d6ea',
    fogNear: 88,
    fogFar: 295,
    cloudShadow: 0.20,
    sparkleBoost: 0.85,
    exposure: 1.06,
    nightGlow: 0.90,
    snowIntensity: 1.0,
  },
};

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlowColor;
  uniform float uTime;
  uniform float uCloudStrength;
  uniform float uNightAmount;
  uniform float uRainbowStrength;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.02 + vec2(13.4, 29.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, 0.0, 1.0);

    // Painterly sky vertical gradient
    vec3 col = mix(uSkyHorizon, uSkyZenith, pow(up, 0.62));

    // Warm sun corona (or luminous silver moon halo at night) & crisp glowing orb
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float scatter = pow(sunDot, 5.0) * mix(0.36, 0.22, uNightAmount);
    float halo = pow(sunDot, 42.0) * mix(0.62, 0.48, uNightAmount);
    float disc = smoothstep(0.9965, 0.9985, sunDot);

    col += uSunGlowColor * (scatter + halo);
    vec3 orbCol = mix(vec3(1.0, 0.99, 0.94) * 1.45, vec3(0.92, 0.96, 1.0) * 1.38, uNightAmount);
    col = mix(col, orbCol, disc);

    // Delicate Ghibli twinkling starfield across upper night sky
    if (uNightAmount > 0.02 && dir.y > 0.08) {
      vec2 starUV = dir.xz / (dir.y + 0.35) * 46.0;
      vec2 cell = floor(starUV);
      vec2 f = fract(starUV) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.935) {
        vec2 off = vec2(hash21(cell + 19.3) - 0.5, hash21(cell + 73.1) - 0.5) * 0.52;
        float d = length(f - off);
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.8 + fract(rnd * 31.0) * 2.5) + rnd * 90.0);
        float star = smoothstep(0.16, 0.02, d) * smoothstep(0.08, 0.32, dir.y) * twinkle;
        vec3 starTint = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.95, 0.82), fract(rnd * 17.0));
        col += starTint * star * uNightAmount * 0.92;
      }
    }

    // Soft Ghibli-like painterly clouds floating across upper sky
    if (dir.y > 0.03) {
      vec2 cloudUV = dir.xz / (dir.y + 0.22) * 1.15 + vec2(uTime * 0.012, -uTime * 0.008);
      float c = fbm(cloudUV * 1.65);
      float cloudMask = smoothstep(0.48, 0.74, c) * smoothstep(0.03, 0.22, dir.y);
      vec3 dayCloud = mix(vec3(0.96, 0.97, 0.98), uSunGlowColor, 0.35 + scatter * 0.6);
      vec3 nightCloud = mix(vec3(0.18, 0.28, 0.44), uSunGlowColor * 0.45, 0.25 + scatter * 0.5);
      vec3 cloudCol = mix(dayCloud, nightCloud, uNightAmount);
      col = mix(col, cloudCol, cloudMask * clamp(0.48 + uCloudStrength * 1.1, 0.0, 0.85) * mix(1.0, 0.55, uNightAmount));
    }

    // Dreamy Ghibli pastel double rainbow arc right above Twin Peaks during Sunshower!
    if (uRainbowStrength > 0.01 && dir.y > 0.01 && uNightAmount < 0.5) {
      vec3 bowAxis = normalize(vec3(0.08, -0.24, -0.967));
      float ang = acos(clamp(dot(dir, bowAxis), -1.0, 1.0));
      float primaryBand = (ang - 0.34) / 0.075;
      float horizonFade = smoothstep(0.01, 0.10, dir.y) * (1.0 - smoothstep(0.45, 0.72, dir.y));
      if (primaryBand > 0.0 && primaryBand < 1.0) {
        vec3 rb = 0.55 + 0.45 * cos(6.28318 * (primaryBand * 0.78 + vec3(0.0, 0.33, 0.67)));
        float edge = sin(primaryBand * 3.14159);
        col += rb * edge * horizonFade * uRainbowStrength * 0.32;
      }
      float secondBand = (ang - 0.46) / 0.055;
      if (secondBand > 0.0 && secondBand < 1.0) {
        vec3 rb2 = 0.55 + 0.45 * cos(6.28318 * ((1.0 - secondBand) * 0.78 + vec3(0.0, 0.33, 0.67)));
        float edge2 = sin(secondBand * 3.14159);
        col += rb2 * edge2 * horizonFade * uRainbowStrength * 0.14;
      }
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds the interactive Sun, Sky Dome, Dynamic Lights, Atmospheric Fog, and Weather Foundation
 */
export function createAtmosphereSystem(scene, renderer) {
  const state = {
    presetKey: 'sunny',
    elevation: WEATHER_PRESETS.sunny.elevation,
    azimuth: WEATHER_PRESETS.sunny.azimuth,
    sunDir: new THREE.Vector3(),
    sunColor: new THREE.Color(WEATHER_PRESETS.sunny.sunColor),
    cloudShadow: WEATHER_PRESETS.sunny.cloudShadow,
    sparkleBoost: WEATHER_PRESETS.sunny.sparkleBoost,
    nightGlow: WEATHER_PRESETS.sunny.nightGlow,
  };

  // Hemisphere sky-to-lagoon bounce light
  const hemiLight = new THREE.HemisphereLight(
    WEATHER_PRESETS.sunny.hemiSky,
    WEATHER_PRESETS.sunny.hemiGround,
    WEATHER_PRESETS.sunny.hemiIntensity
  );
  scene.add(hemiLight);

  // Main Sun DirectionalLight with generous shadow frustum covering both lagoon & lakeside town
  const sunLight = new THREE.DirectionalLight(
    WEATHER_PRESETS.sunny.sunColor,
    WEATHER_PRESETS.sunny.sunIntensity
  );
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 190;
  const shadowBound = 48;
  sunLight.shadow.camera.left = -shadowBound;
  sunLight.shadow.camera.right = shadowBound;
  sunLight.shadow.camera.top = shadowBound;
  sunLight.shadow.camera.bottom = -shadowBound;
  sunLight.shadow.bias = -0.00032;
  sunLight.shadow.normalBias = 0.028;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Baked Procedural Ghibli Sky + Turquoise Lagoon PMREM IBL Environment Map (cached per weather preset!)
  // Gives every roof tile, brass lantern, boat hull, water edge, stone wall & 3D tool true physical sky-bounce
  // reflections with ZERO EffectComposer and ZERO per-frame GPU cost!
  const pmremGenerator =
    renderer && typeof renderer.getRenderTarget === 'function'
      ? new THREE.PMREMGenerator(renderer)
      : null;
  if (pmremGenerator) pmremGenerator.compileEquirectangularShader();
  const pmremCache = new Map();
  let envIntensityScale = 1.0;

  function buildPmremForPreset(key, p) {
    if (!pmremGenerator) return null;
    if (pmremCache.has(key)) return pmremCache.get(key);

    const envScene = new THREE.Scene();
    const envSphereGeo = new THREE.SphereGeometry(20, 24, 16);
    const envMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(p.skyZenith) },
        uHoriz: { value: new THREE.Color(p.skyHorizon) },
        uBot: { value: new THREE.Color(p.hemiGround) },
        uSun: { value: new THREE.Color(p.sunGlow) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uHoriz;
        uniform vec3 uBot;
        uniform vec3 uSun;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(uHoriz, uTop, pow(clamp(h, 0.0, 1.0), 0.6))
            : mix(uHoriz * 0.85, uBot, pow(clamp(-h, 0.0, 1.0), 0.55));
          float sunSpot = pow(max(dot(normalize(vDir), normalize(vec3(0.45, 0.62, -0.52))), 0.0), 18.0);
          col += uSun * sunSpot * 1.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const envSphere = new THREE.Mesh(envSphereGeo, envMat);
    envScene.add(envSphere);

    // Three soft Ghibli studio bounce panels (warm sunlit cloud, cool sky fill, turquoise sea bounce)
    const panelGeo = new THREE.PlaneGeometry(14, 7);
    const warmPanel = new THREE.Mesh(
      panelGeo,
      new THREE.MeshBasicMaterial({ color: p.sunGlow, side: THREE.DoubleSide })
    );
    warmPanel.position.set(8, 7, -9);
    warmPanel.lookAt(0, 0, 0);
    const coolPanel = new THREE.Mesh(
      panelGeo,
      new THREE.MeshBasicMaterial({ color: p.fillColor, side: THREE.DoubleSide })
    );
    coolPanel.position.set(-9, 6, 8);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(warmPanel, coolPanel);

    const rt = pmremGenerator.fromScene(envScene, 0.045);
    envSphereGeo.dispose();
    envMat.dispose();
    panelGeo.dispose();
    warmPanel.material.dispose();
    coolPanel.material.dispose();

    pmremCache.set(key, rt);
    return rt;
  }

  // Light-space basis vectors for exact shadow-map texel snapping (eliminates all shadow crawling/shimmering!)
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _lightRight = new THREE.Vector3();
  const _lightUp = new THREE.Vector3();
  const _snappedTarget = new THREE.Vector3();
  let shadowTexelSize = (shadowBound * 2) / 2048;

  // Soft counter-fill directional light
  const fillLight = new THREE.DirectionalLight(
    WEATHER_PRESETS.sunny.fillColor,
    WEATHER_PRESETS.sunny.fillIntensity
  );
  fillLight.position.set(16, 12, 16);
  scene.add(fillLight);

  // Subtle horizon atmospheric fog (keeps distant hills/water painterly)
  const fog = new THREE.Fog(
    WEATHER_PRESETS.sunny.fogColor,
    WEATHER_PRESETS.sunny.fogNear,
    WEATHER_PRESETS.sunny.fogFar
  );
  scene.fog = fog;

  // Painterly Sky Dome with glowing sun orb & clouds
  const skyUniforms = {
    uSkyZenith: { value: new THREE.Color(WEATHER_PRESETS.sunny.skyZenith) },
    uSkyHorizon: { value: new THREE.Color(WEATHER_PRESETS.sunny.skyHorizon) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
    uSunGlowColor: { value: new THREE.Color(WEATHER_PRESETS.sunny.sunGlow) },
    uTime: { value: 0 },
    uCloudStrength: { value: WEATHER_PRESETS.sunny.cloudShadow },
    uNightAmount: { value: 0.0 },
    uRainbowStrength: { value: 0.0 },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(480, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // Hand-painted 3D Ghibli Cumulus Cloud Puffs (2×2 atlas, drifting gently around upper sky ring)
  const cloudRing = new THREE.Group();
  cloudRing.name = 'Ghibli_CumulusCloudRing';
  const cloudMats = [];
  const cloudSlots = [];
  if (typeof document !== 'undefined') {
    const texLoader = new THREE.TextureLoader();
    const baseCloudTex = texLoader.load('assets/textures/ghibli/cloud_puff_atlas.png');
    baseCloudTex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 4; i++) {
      const t = i === 0 ? baseCloudTex : baseCloudTex.clone();
      if (i > 0) {
        t.needsUpdate = true;
        t.colorSpace = THREE.SRGBColorSpace;
      }
      t.repeat.set(0.5, 0.5);
      t.offset.set((i % 2) * 0.5, i < 2 ? 0.5 : 0.0);
      const mat = new THREE.SpriteMaterial({
        map: t,
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        fog: false,
      });
      cloudMats.push(mat);
    }
    const cloudCount = 16;
    for (let i = 0; i < cloudCount; i++) {
      const mat = cloudMats[i % 4];
      const sp = new THREE.Sprite(mat);
      const angle = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.14;
      const radius = 245 + (i % 4) * 26;
      const height = 56 + ((i * 19) % 44);
      const scaleW = 54 + (i % 5) * 14;
      const scaleH = scaleW * 0.52;
      sp.scale.set(scaleW, scaleH, 1);
      sp.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      sp.renderOrder = -6;
      cloudRing.add(sp);
      cloudSlots.push({ sprite: sp, baseAngle: angle, radius, height, speed: 0.0045 + (i % 3) * 0.0014 });
    }
    scene.add(cloudRing);
  }
  const _cloudTintTmp = new THREE.Color();

  // Shared shader uniforms that water & terrain materials can read directly
  const sharedUniforms = {
    uSunDir: skyUniforms.uSunDir,
    uSunColor: { value: new THREE.Color(WEATHER_PRESETS.sunny.sunColor) },
    uSkyHorizon: skyUniforms.uSkyHorizon,
    uCloudShadow: { value: WEATHER_PRESETS.sunny.cloudShadow },
    uRainIntensity: { value: 0.0 },
    uWetness: { value: 0.0 },
  };

  function recomputeSunVector() {
    const elev = THREE.MathUtils.degToRad(clamp(state.elevation, 6, 84));
    const azim = THREE.MathUtils.degToRad(state.azimuth);
    // Azimuth 0 = straight north (-Z, behind the town & across the lagoon!)
    // Positive = northeast (+X, -Z), Negative = northwest (-X, -Z)
    state.sunDir
      .set(Math.sin(azim) * Math.cos(elev), Math.sin(elev), -Math.cos(azim) * Math.cos(elev))
      .normalize();

    skyUniforms.uSunDir.value.copy(state.sunDir);

    // Subtle automatic warmth shift when the user lowers the sun manually (kept cool silver at night!)
    const lowSun = 1.0 - clamp((state.elevation - 10) / 30, 0, 1);
    const preset = WEATHER_PRESETS[state.presetKey];
    const baseSun = new THREE.Color(preset.sunColor);
    if (preset.isNight) {
      state.sunColor.copy(baseSun);
    } else {
      const warmAmber = new THREE.Color('#ff964a');
      state.sunColor.copy(baseSun).lerp(warmAmber, lowSun * 0.52);
    }

    sunLight.color.copy(state.sunColor);
    sharedUniforms.uSunColor.value.copy(state.sunColor);

    // Auto-brighten cozy house windows & dock lanterns when sun dips low or at night!
    state.nightGlow = Math.max(preset.nightGlow, lowSun * 0.95);
  }

  function applyPreset(key) {
    const p = WEATHER_PRESETS[key];
    if (!p) return;
    state.presetKey = key;
    state.elevation = p.elevation;
    state.azimuth = p.azimuth;
    state.cloudShadow = p.cloudShadow;
    state.sparkleBoost = p.sparkleBoost;
    state.nightGlow = p.nightGlow;
    state.rainIntensity = p.rainIntensity || 0.0;
    state.snowIntensity = p.snowIntensity || 0.0;
    state.wetness = p.wetness || 0.0;
    state.rainbowStrength = p.rainbowStrength || 0.0;

    sunLight.intensity = p.sunIntensity;
    hemiLight.color.set(p.hemiSky);
    hemiLight.groundColor.set(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;
    fillLight.color.set(p.fillColor);
    fillLight.intensity = p.fillIntensity;

    skyUniforms.uSkyZenith.value.set(p.skyZenith);
    skyUniforms.uSkyHorizon.value.set(p.skyHorizon);
    skyUniforms.uSunGlowColor.value.set(p.sunGlow);
    skyUniforms.uCloudStrength.value = p.cloudShadow;
    skyUniforms.uNightAmount.value = p.isNight ? 1.0 : 0.0;
    skyUniforms.uRainbowStrength.value = state.rainbowStrength;
    sharedUniforms.uCloudShadow.value = p.cloudShadow;
    sharedUniforms.uRainIntensity.value = state.rainIntensity;
    sharedUniforms.uWetness.value = state.wetness;

    fog.color.set(p.fogColor);
    fog.near = p.fogNear;
    fog.far = p.fogFar;
    scene.background = new THREE.Color(p.fogColor);
    renderer.toneMappingExposure = p.exposure;

    // Bind cached PMREM IBL environment map matching the active Ghibli weather/time-of-day
    const envRT = buildPmremForPreset(key, p);
    if (envRT?.texture) {
      scene.environment = envRT.texture;
      const baseEnvInt = p.isNight ? 0.28 : key === 'sunset' ? 0.44 : 0.56;
      scene.environmentIntensity = baseEnvInt * envIntensityScale;
    }

    if (cloudMats.length > 0) {
      _cloudTintTmp.set('#ffffff').lerp(new THREE.Color(p.sunGlow), p.isNight ? 0.15 : 0.24);
      if (p.isNight) _cloudTintTmp.multiplyScalar(0.32);
      const op = p.isNight ? 0.34 : 0.86;
      for (const cm of cloudMats) {
        cm.color.copy(_cloudTintTmp);
        cm.opacity = op;
      }
    }

    recomputeSunVector();
  }

  applyPreset('sunny');

  return {
    state,
    sharedUniforms,
    sunLight,
    applyPreset,
    setShadowQuality(mapSize = 2048) {
      const gpuMax = renderer?.capabilities?.maxTextureSize || 4096;
      const size = Math.max(512, Math.min(Math.min(4096, gpuMax), mapSize));
      if (sunLight.shadow.mapSize.x === size && sunLight.shadow.mapSize.y === size) return;
      sunLight.shadow.mapSize.set(size, size);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      shadowTexelSize = (shadowBound * 2) / size;
    },
    setEnvironmentIntensityScale(scale = 1.0) {
      envIntensityScale = clamp(Number(scale) || 1.0, 0.0, 1.5);
      const p = WEATHER_PRESETS[state.presetKey];
      if (scene.environment && p) {
        const baseEnvInt = p.isNight ? 0.28 : state.presetKey === 'sunset' ? 0.44 : 0.56;
        scene.environmentIntensity = baseEnvInt * envIntensityScale;
      }
    },
    setSunAngles(elevationDeg, azimuthDeg) {
      if (typeof elevationDeg === 'number') state.elevation = clamp(elevationDeg, 8, 82);
      if (typeof azimuthDeg === 'number') state.azimuth = clamp(azimuthDeg, -180, 180);
      recomputeSunVector();
    },
    update(elapsedTime, focusTarget) {
      skyUniforms.uTime.value = elapsedTime;
      if (cloudSlots.length > 0) {
        if (focusTarget) {
          cloudRing.position.set(focusTarget.x, 0, focusTarget.z);
        }
        for (let i = 0; i < cloudSlots.length; i++) {
          const c = cloudSlots[i];
          const a = c.baseAngle + elapsedTime * c.speed;
          c.sprite.position.set(
            Math.cos(a) * c.radius,
            c.height + Math.sin(elapsedTime * 0.25 + i) * 1.4,
            Math.sin(a) * c.radius
          );
        }
      }
      if (focusTarget) {
        skyDome.position.set(focusTarget.x, 0, focusTarget.z);
        // Quantize shadow target in light-space to exact shadow texel increments while staying on y=0 -> ZERO shadow shimmering!
        _lightRight.crossVectors(_worldUp, state.sunDir).normalize();
        _lightUp.crossVectors(state.sunDir, _lightRight).normalize();
        const rawU = focusTarget.x * _lightRight.x + focusTarget.z * _lightRight.z;
        const rawV = focusTarget.x * _lightUp.x + focusTarget.z * _lightUp.z;
        const snapU = Math.round(rawU / shadowTexelSize) * shadowTexelSize;
        const snapV = Math.round(rawV / shadowTexelSize) * shadowTexelSize;
        // Shift purely along sunDir so _snappedTarget.y === 0 without disturbing (snapU, snapV)!
        const w = -(snapV * _lightUp.y) / Math.max(0.08, state.sunDir.y);
        _snappedTarget
          .copy(_lightRight)
          .multiplyScalar(snapU)
          .addScaledVector(_lightUp, snapV)
          .addScaledVector(state.sunDir, w);

        const sunDist = 78;
        sunLight.position.set(
          _snappedTarget.x + state.sunDir.x * sunDist,
          _snappedTarget.y + state.sunDir.y * sunDist,
          _snappedTarget.z + state.sunDir.z * sunDist
        );
        sunLight.target.position.copy(_snappedTarget);
        sunLight.target.updateMatrixWorld();
      }
    },
  };
}
