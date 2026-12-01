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
    sunColor: '#fff1d1',
    sunIntensity: 2.38,
    hemiSky: '#c6eef5',
    hemiGround: '#115165',
    hemiIntensity: 1.2,
    fillColor: '#81d4e0',
    fillIntensity: 0.42,
    skyZenith: '#4ea7c9',
    skyHorizon: '#cdeee9',
    sunGlow: '#fff4cb',
    fogColor: '#84c9d2',
    fogNear: 195,
    fogFar: 495,
    cloudShadow: 0.14,
    sparkleBoost: 1.08,
    exposure: 1.08,
    nightGlow: 0.22,
  },
  morning: {
    label: '清晨微光',
    elevation: 24,
    azimuth: 62,
    sunColor: '#ffe0b3',
    sunIntensity: 2.15,
    hemiSky: '#d9ecf8',
    hemiGround: '#195c6b',
    hemiIntensity: 1.08,
    fillColor: '#9ed6e8',
    fillIntensity: 0.45,
    skyZenith: '#62a4cc',
    skyHorizon: '#f8e6ce',
    sunGlow: '#ffe5b0',
    fogColor: '#b9dcd9',
    fogNear: 175,
    fogFar: 455,
    cloudShadow: 0.10,
    sparkleBoost: 1.18,
    exposure: 1.06,
    nightGlow: 0.45,
  },
  sunset: {
    label: '黄金日落',
    elevation: 15,
    azimuth: -38,
    sunColor: '#ff9f5a',
    sunIntensity: 2.45,
    hemiSky: '#f7b58c',
    hemiGround: '#153b54',
    hemiIntensity: 0.96,
    fillColor: '#6d9ec8',
    fillIntensity: 0.36,
    skyZenith: '#3c5d8a',
    skyHorizon: '#f8ae76',
    sunGlow: '#ffd485',
    fogColor: '#cf9f88',
    fogNear: 180,
    fogFar: 460,
    cloudShadow: 0.12,
    sparkleBoost: 1.32,
    exposure: 1.04,
    nightGlow: 1.0,
  },
  overcast: {
    label: '薄雾微阴',
    elevation: 52,
    azimuth: 18,
    sunColor: '#dcecf0',
    sunIntensity: 1.25,
    hemiSky: '#bed5dc',
    hemiGround: '#184b58',
    hemiIntensity: 1.38,
    fillColor: '#93b9c4',
    fillIntensity: 0.48,
    skyZenith: '#7da1b0',
    skyHorizon: '#c8d9dc',
    sunGlow: '#edf4f5',
    fogColor: '#9ebec4',
    fogNear: 145,
    fogFar: 395,
    cloudShadow: 0.28,
    sparkleBoost: 0.55,
    exposure: 1.02,
    nightGlow: 0.6,
  },
  night: {
    label: '静谧星夜',
    elevation: 36,
    azimuth: -28,
    sunColor: '#a8cdf8',
    sunIntensity: 0.96,
    hemiSky: '#43699e',
    hemiGround: '#0d2b40',
    hemiIntensity: 0.78,
    fillColor: '#5c8bc2',
    fillIntensity: 0.30,
    skyZenith: '#0c1d3b',
    skyHorizon: '#234469',
    sunGlow: '#d7ebff',
    fogColor: '#1b3a57',
    fogNear: 185,
    fogFar: 470,
    cloudShadow: 0.08,
    sparkleBoost: 1.24,
    exposure: 1.02,
    nightGlow: 1.42,
    isNight: true,
  },
  breezy_clear: {
    label: '顺风朗晴',
    elevation: 49,
    azimuth: 42,
    sunColor: '#fff6dc',
    sunIntensity: 2.52,
    hemiSky: '#bceeff',
    hemiGround: '#0f566b',
    hemiIntensity: 1.26,
    fillColor: '#78d4e8',
    fillIntensity: 0.45,
    skyZenith: '#3b98c7',
    skyHorizon: '#c5f0f2',
    sunGlow: '#fff7d4',
    fogColor: '#82cedb',
    fogNear: 215,
    fogFar: 520,
    cloudShadow: 0.11,
    sparkleBoost: 1.26,
    exposure: 1.10,
    nightGlow: 0.18,
  },
  sunshower: {
    label: '晴空太阳雨',
    elevation: 38,
    azimuth: 50,
    sunColor: '#ffe7b8',
    sunIntensity: 1.98,
    hemiSky: '#cde2ea',
    hemiGround: '#164c58',
    hemiIntensity: 1.32,
    fillColor: '#90c7d6',
    fillIntensity: 0.48,
    skyZenith: '#5b93b2',
    skyHorizon: '#d9e6dc',
    sunGlow: '#ffeeb8',
    fogColor: '#a2c9cf',
    fogNear: 125,
    fogFar: 360,
    cloudShadow: 0.24,
    sparkleBoost: 1.16,
    exposure: 1.06,
    nightGlow: 0.56,
    rainIntensity: 1.0,
    rainbowStrength: 1.0,
    wetness: 1.0,
  },
  sea_mist: {
    label: '晨海柔雾',
    elevation: 28,
    azimuth: 54,
    sunColor: '#f8e6cb',
    sunIntensity: 1.56,
    hemiSky: '#d4e4e8',
    hemiGround: '#1a535e',
    hemiIntensity: 1.34,
    fillColor: '#a2cbd4',
    fillIntensity: 0.50,
    skyZenith: '#7ca7ba',
    skyHorizon: '#dfe9e6',
    sunGlow: '#fff1d4',
    fogColor: '#c2dad8',
    fogNear: 56,
    fogFar: 225,
    cloudShadow: 0.20,
    sparkleBoost: 0.72,
    exposure: 1.04,
    nightGlow: 0.78,
    wetness: 0.35,
  },
  snowfall: {
    label: '海滨柔雪',
    elevation: 32,
    azimuth: 22,
    sunColor: '#e7f0fb',
    sunIntensity: 1.48,
    hemiSky: '#cadbef',
    hemiGround: '#1e4256',
    hemiIntensity: 1.32,
    fillColor: '#9ab7d4',
    fillIntensity: 0.46,
    skyZenith: '#6c8eb3',
    skyHorizon: '#dbe6f2',
    sunGlow: '#f2f7ff',
    fogColor: '#b9cde0',
    fogNear: 95,
    fogFar: 310,
    cloudShadow: 0.22,
    sparkleBoost: 0.85,
    exposure: 1.05,
    nightGlow: 0.92,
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
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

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

    recomputeSunVector();
  }

  applyPreset('sunny');

  return {
    state,
    sharedUniforms,
    sunLight,
    applyPreset,
    setShadowQuality(mapSize = 2048) {
      const size = Math.max(512, Math.min(2048, mapSize));
      if (sunLight.shadow.mapSize.x === size && sunLight.shadow.mapSize.y === size) return;
      sunLight.shadow.mapSize.set(size, size);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      shadowTexelSize = (shadowBound * 2) / size;
    },
    setSunAngles(elevationDeg, azimuthDeg) {
      if (typeof elevationDeg === 'number') state.elevation = clamp(elevationDeg, 8, 82);
      if (typeof azimuthDeg === 'number') state.azimuth = clamp(azimuthDeg, -180, 180);
      recomputeSunVector();
    },
    update(elapsedTime, focusTarget) {
      skyUniforms.uTime.value = elapsedTime;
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
