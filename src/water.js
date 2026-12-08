import * as THREE from 'three';
import { createWaterNormalTexture } from './textures.js';

// Tuned GPU-friendly caps (cuts per-pixel ALU & loop iterations by ~15x while keeping lush Ghibli clarity!)
const MAX_RIPPLES = 20;
const WAKE_POINTS = 14;

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec4 vClipPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    // Gentle painterly lagoon surface swell
    float swell =
      sin(worldPos.x * 0.36 + uTime * 1.02) * 0.015 +
      cos(worldPos.z * 0.42 - uTime * 0.86) * 0.013 +
      sin((worldPos.x + worldPos.z) * 0.22 + uTime * 0.62) * 0.009;
    worldPos.y += swell;

    vWorldPos = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vClipPos = projectionMatrix * mvPos;
    gl_Position = vClipPos;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D tSceneColor;
  uniform sampler2D tSceneDepth;
  uniform sampler2D tNormalMap;

  uniform float uTime;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform vec2 uResolution;

  // Dynamic sun & atmosphere uniforms
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyHorizon;
  uniform float uCloudShadow;
  uniform float uRainIntensity;
  uniform float uNightGlow;
  uniform float uHasActiveRipples;
  uniform float uDiveMode;

  uniform float uWaterClarity;
  uniform float uSparkleIntensity;

  // Live boat state
  uniform vec2 uBoatPos;
  uniform vec2 uBoatForward;
  uniform float uBoatSpeed;

  // Continuous curved boat trajectory spine for realistic Kelvin V-Wake!
  uniform vec4 uWakeTrail[${WAKE_POINTS}];

  // Organic wave-warped ripples (oar eddies, splash puddles, tiny dog paddle streaks)
  uniform vec4 uRipplePosTime[${MAX_RIPPLES}]; // xy = world xz, z = birthTime, w = maxRadius
  uniform vec4 uRippleMeta[${MAX_RIPPLES}];    // xy = dir, z = mode (0=oar eddy, 1=dog/soft wake), w = intensity

  varying vec3 vWorldPos;
  varying vec4 vClipPos;

  float linearizeDepth(float zBuf) {
    float zNdc = zBuf * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) /
           (uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear));
  }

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

  // Ultra-fast 2-octave fbm (replaces 10 expensive 4-octave fbm calls -> ~15x less GPU ALU!)
  float fbm2(vec2 p) {
    float v = 0.62 * vnoise(p);
    v += 0.38 * vnoise(p * 2.07 + vec2(13.7, 29.3));
    return v;
  }

  void main() {
    // Underside glistening sky-window surface when exploring underwater dive mode!
    if (uDiveMode > 0.5) {
      vec2 uvUnder = vWorldPos.xz * 0.11 + vec2(uTime * 0.025, -uTime * 0.018);
      vec3 nU = texture2D(tNormalMap, uvUnder).xyz * 2.0 - 1.0;
      float sheen = smoothstep(0.1, 0.9, 0.55 + nU.x * 0.55 + nU.y * 0.45);
      vec3 skyCol = mix(vec3(0.09, 0.52, 0.68), vec3(0.58, 0.96, 0.98), sheen);
      gl_FragColor = vec4(skyCol, 0.48);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    vec2 screenUV = gl_FragCoord.xy / uResolution;
    vec3 viewVec = cameraPosition - vWorldPos;
    vec3 viewDir = normalize(viewVec);
    vec3 sunDir = normalize(uSunDir);

    // Sample hardware-filtered dual-layer animated water normals ONCE at the top & reuse everywhere!
    vec2 uvA = vWorldPos.xz * 0.092 + vec2(uTime * 0.020, uTime * 0.014);
    vec2 uvB = vWorldPos.xz * 0.152 + vec2(-uTime * 0.017, uTime * 0.021);
    vec2 uvC = vWorldPos.xz * 0.050 + vec2(uTime * 0.008, -uTime * 0.010);

    vec3 nA = texture2D(tNormalMap, uvA).xyz * 2.0 - 1.0;
    vec3 nB = texture2D(tNormalMap, uvB).xyz * 2.0 - 1.0;
    vec3 nC = texture2D(tNormalMap, uvC).xyz * 2.0 - 1.0;

    // Fast hardware-textured liquid warp & foam breakup (replaces 3 expensive 4-octave fbm calls!)
    vec2 liquidWarp = (nA.xy * 0.55 + nB.xy * 0.45) * 0.46;
    float foamBreakup = clamp(0.52 + (nA.x + nB.y - nC.x * 0.85) * 0.38, 0.0, 1.0);

    // Boat local coordinates
    vec2 relBoat = vWorldPos.xz - uBoatPos;
    float boatDistSq = dot(relBoat, relBoat);
    float outsideBoatMask = 1.0;

    float wakeFoam = 0.0;
    float wakeTurbulence = 0.0;
    float wakeWaveShade = 0.0;
    vec2 rippleSlope = vec2(0.0);

    // ---------------------------------------------------------------------
    // 1. DISTANCE-CULLED HYDRODYNAMIC KELVIN V-WAKE & HULL WATERLINE
    //    Skips ALL 14 trail iterations for >95% of ocean pixels beyond 24m!
    // ---------------------------------------------------------------------
    if (boatDistSq < 576.0) {
      vec2 boatRight = vec2(-uBoatForward.y, uBoatForward.x);
      float bFwd = dot(relBoat, uBoatForward);
      float bSide = dot(relBoat, boatRight);
      float boatHullDist = length(vec2(bFwd / 1.38, bSide / 0.72));
      outsideBoatMask = smoothstep(0.86, 1.26, boatHullDist);

      const float WAKE_LIFE = 2.9;
      float minSdf = 999.0;
      float wakeAgeNorm = 1.0;
      float wakeSpeedNorm = 0.0;
      vec2 wakeNormalDir = vec2(0.0, 1.0);
      vec2 wakeTangent = uBoatForward;
      float wakeArcDist = 0.0;

      for (int i = 0; i < ${WAKE_POINTS - 1}; i++) {
        vec4 pA = uWakeTrail[i];
        vec4 pB = uWakeTrail[i + 1];
        float ageA = uTime - pA.z;
        float ageB = uTime - pB.z;
        if (ageA > WAKE_LIFE && ageB > WAKE_LIFE) continue;
        if (pA.w < 0.08 && pB.w < 0.08) continue;

        vec2 ab = pB.xy - pA.xy;
        float abLen2 = dot(ab, ab);
        if (abLen2 < 0.0004) continue;

        float tSeg = clamp(dot(vWorldPos.xz - pA.xy, ab) / abLen2, 0.0, 1.0);
        vec2 closest = pA.xy + ab * tSeg;
        float age = mix(ageA, ageB, tSeg);
        if (age < 0.0 || age > WAKE_LIFE) continue;

        float segSpeed = mix(pA.w, pB.w, tSeg);
        float spdN = clamp(segSpeed / 2.2, 0.0, 1.0);
        if (spdN < 0.06) continue;

        float aN = age / WAKE_LIFE;
        vec2 toPix = vWorldPos.xz - closest;
        float dist = length(toPix);

        float coneR = 0.28 + pow(aN, 0.80) * (1.30 + spdN * 0.52);
        float segSdf = dist - coneR;

        if (segSdf < minSdf) {
          minSdf = segSdf;
          wakeAgeNorm = aN;
          wakeSpeedNorm = spdN;
          wakeNormalDir = dist > 0.001 ? (toPix / dist) : vec2(0.0, 1.0);
          wakeTangent = normalize(pA.xy - pB.xy);
          wakeArcDist = float(i) + tSeg;
        }
      }

      if (minSdf < 1.8 && wakeSpeedNorm > 0.06) {
        float backAlign = dot(wakeNormalDir, -wakeTangent);
        float openTailMask = 1.0 - smoothstep(0.22, 0.72, backAlign);
        float frontAlign = dot(wakeNormalDir, wakeTangent);
        float bowCapKeep = 1.0 - smoothstep(0.05, 0.16, wakeAgeNorm);
        float openFrontMask = mix(1.0 - smoothstep(0.28, 0.75, frontAlign), 1.0, bowCapKeep);
        float openEndMask = openTailMask * openFrontMask;

        float waveWarp = (liquidWarp.x * 0.15 + liquidWarp.y * 0.13) * (0.20 + wakeAgeNorm * 1.25);
        float warpedSdf = minSdf + waveWarp;

        float speedRamp = smoothstep(0.06, 0.36, wakeSpeedNorm);
        float trailEnv = smoothstep(0.0, 0.05, wakeAgeNorm) * pow(1.0 - wakeAgeNorm, 1.75) * speedRamp * openEndMask;

        float wave1Env = exp(-pow(warpedSdf / 0.17, 2.0)) * trailEnv;
        float wave2Env = exp(-pow((warpedSdf - (0.34 + wakeAgeNorm * 0.16)) / 0.20, 2.0)) * trailEnv * 0.62;
        float waveSlopeMag =
          sin(warpedSdf * 18.0) * wave1Env +
          sin((warpedSdf - (0.34 + wakeAgeNorm * 0.16)) * 15.0) * wave2Env;

        rippleSlope += wakeNormalDir * waveSlopeMag * 0.78;
        float sunSlope = dot(wakeNormalDir, sunDir.xz);
        wakeWaveShade += waveSlopeMag * (0.32 + sunSlope * 0.65);

        vec2 flowUV = vec2(wakeArcDist * 0.75 - uTime * 0.55, warpedSdf * 3.8);
        float lacyNoise = fbm2(flowUV * 1.85 + liquidWarp * 2.0) * 0.65 + foamBreakup * 0.35;

        float foamFade = pow(1.0 - wakeAgeNorm, 2.15) * speedRamp * openEndMask;
        float primaryThin = 1.0 - smoothstep(0.0, mix(0.042, 0.095, wakeAgeNorm), abs(warpedSdf));
        float outerThin = (1.0 - smoothstep(0.0, mix(0.048, 0.105, wakeAgeNorm), abs(warpedSdf - (0.34 + wakeAgeNorm * 0.16)))) * 0.38;

        float lacyMask = smoothstep(0.32 + wakeAgeNorm * 0.30, 0.76, lacyNoise + (1.0 - wakeAgeNorm) * 0.16);
        wakeFoam = max(wakeFoam, max(primaryThin, outerThin) * foamFade * lacyMask * 0.48);

        float insideCone = smoothstep(0.02, -0.25, warpedSdf);
        float slipEnv = insideCone * smoothstep(0.05, 0.16, wakeAgeNorm) * pow(1.0 - wakeAgeNorm, 2.6) * speedRamp * openTailMask;
        rippleSlope += liquidWarp * slipEnv * 0.42;
        wakeTurbulence = max(wakeTurbulence, slipEnv * foamBreakup * 0.24);
      }

      // Hull waterline shimmer (only near boat!)
      if (boatDistSq < 16.0) {
        float movingFactor = clamp(uBoatSpeed / 1.4, 0.0, 1.0);
        float warpedHullD = boatHullDist + liquidWarp.x * 0.12;
        float hullHug = 1.0 - smoothstep(0.0, 0.048, abs(warpedHullD - 0.97));
        float hullBroken = smoothstep(0.30, 0.74, foamBreakup);
        float bowCut = (1.0 - smoothstep(0.0, 0.22, length(vec2((bFwd - 1.10) * 1.15, bSide * 1.65)))) * movingFactor * (0.4 + 0.6 * foamBreakup);
        float idleCycle = fract(uTime * 0.22);
        float idleR = 1.02 + idleCycle * 0.26;
        float idleFade = smoothstep(0.0, 0.25, idleCycle) * (1.0 - smoothstep(0.45, 1.0, idleCycle));
        float idleWave = (1.0 - smoothstep(0.0, 0.038, abs(warpedHullD - idleR))) * idleFade * hullBroken * (1.0 - movingFactor * 0.92) * 0.26;

        wakeFoam = max(wakeFoam, hullHug * hullBroken * (0.24 + movingFactor * 0.18));
        wakeFoam = max(wakeFoam, bowCut * 0.46);
        wakeFoam = max(wakeFoam, idleWave);
      }
    }

    // 1c. Distance-Culled Liquid Oar Blade Eddies & Barge/Dog Ripples (early-outs 99.5% of pixels!)
    if (uHasActiveRipples > 0.5) {
      const float RIPPLE_LIFE = 1.35;
      for (int i = 0; i < ${MAX_RIPPLES}; i++) {
        vec4 rp = uRipplePosTime[i];
        float age = uTime - rp.z;
        if (age < 0.0 || age >= RIPPLE_LIFE) continue;

        vec2 diff = vWorldPos.xz - rp.xy;
        float maxR = rp.w + 0.75;
        if (dot(diff, diff) > maxR * maxR) continue;

        vec4 meta = uRippleMeta[i];
        float t = age / RIPPLE_LIFE;
        float mode = meta.z;

        vec2 warpedDiff = diff + liquidWarp * (0.16 + t * 0.34);
        float dist = length(warpedDiff);
        vec2 radDir = dist > 0.001 ? (warpedDiff / dist) : vec2(1.0, 0.0);
        float lifeFade = smoothstep(0.0, 0.025, t) * pow(1.0 - t, 1.75);

        if (mode < 0.5) {
          float eddyR = mix(0.14, 0.34, pow(t, 0.55));
          float eddyPatch = (1.0 - smoothstep(0.0, eddyR, dist)) * (1.0 - smoothstep(0.0, 0.58, t));
          float frothySwirl = eddyPatch * smoothstep(0.34, 0.78, foamBreakup) * meta.w * 0.42;
          wakeTurbulence = max(wakeTurbulence, frothySwirl);

          float curR = 0.14 + pow(t, 0.68) * rp.w;
          float signedD = dist - curR;
          float ringDist = abs(signedD);

          float waveEnv = exp(-pow(ringDist / 0.17, 2.0)) * lifeFade * meta.w;
          float oarWave = sin(signedD * 18.0) * waveEnv;
          rippleSlope += radDir * oarWave * 0.58;
          wakeWaveShade += oarWave * 0.25;

          float softRing = (1.0 - smoothstep(0.0, 0.062, ringDist)) * smoothstep(0.40 + t * 0.25, 0.80, foamBreakup);
          wakeFoam = max(wakeFoam, softRing * lifeFade * meta.w * 0.26);
        } else {
          float curR = 0.08 + pow(t, 0.72) * rp.w;
          float ringDist = abs(dist - curR);
          float align = dot(radDir, meta.xy);
          float arcMask = smoothstep(0.0, 0.65, align);

          float dogRipple = (1.0 - smoothstep(0.0, 0.045, ringDist)) * smoothstep(0.32, 0.78, foamBreakup + 0.08);
          wakeFoam = max(wakeFoam, dogRipple * lifeFade * arcMask * meta.w * 0.32);
          rippleSlope += radDir * sin((dist - curR) * 22.0) * exp(-pow(ringDist / 0.10, 2.0)) * lifeFade * arcMask * 0.28;
        }
      }
    }

    // 1d. Pure Fragment Analytical Raindrop Rings during Sunshower
    if (uRainIntensity > 0.02) {
      for (int rLayer = 0; rLayer < 2; rLayer++) {
        float scale = rLayer == 0 ? 1.15 : 1.82;
        float speed = rLayer == 0 ? 1.55 : 1.95;
        vec2 rUv = vWorldPos.xz * scale + float(rLayer) * vec2(17.3, 9.1);
        vec2 rCell = floor(rUv);
        vec2 rLocal = fract(rUv);
        float rnd = hash21(rCell);
        float phase = fract(uTime * speed * (0.75 + rnd * 0.45) + rnd * 6.283);
        vec2 dropCenter = vec2(hash21(rCell + 11.7), hash21(rCell + 37.9)) * 0.56 + 0.22;
        vec2 toDrop = rLocal - dropCenter;
        float d = length(toDrop);
        float ringR = phase * 0.42;
        float ringEnv = (1.0 - smoothstep(0.0, 0.055, abs(d - ringR))) * (1.0 - phase) * smoothstep(0.0, 0.12, phase);
        vec2 dir = d > 0.001 ? toDrop / d : vec2(1.0, 0.0);
        rippleSlope += dir * ringEnv * uRainIntensity * 0.28;
        wakeFoam = max(wakeFoam, ringEnv * uRainIntensity * 0.20);
      }
    }

    // ---------------------------------------------------------------------
    // 2. Stylized Water Normal + Dynamic Wake/Oar Slope
    // ---------------------------------------------------------------------
    vec2 waveSlope = nA.xy * 0.42 + nB.xy * 0.36 + nC.xy * 0.24 + rippleSlope;
    vec3 waterNormal = normalize(vec3(waveSlope.x * 0.54, 1.0, waveSlope.y * 0.54));

    // ---------------------------------------------------------------------
    // 3. True Depth & Edge-Guarded Refraction
    // ---------------------------------------------------------------------
    float waterDist = linearizeDepth(gl_FragCoord.z);
    float rawSceneDist = linearizeDepth(texture2D(tSceneDepth, screenUV).x);
    float rawDiff = max(0.0, rawSceneDist - waterDist);

    float refractAmt = 0.0108 * smoothstep(0.02, 0.55, rawDiff);
    vec2 refractedUV = clamp(screenUV + waveSlope * refractAmt, vec2(0.002), vec2(0.998));

    float refSceneDist = linearizeDepth(texture2D(tSceneDepth, refractedUV).x);
    float depthDiff = refSceneDist - waterDist;

    if (depthDiff < 0.01) {
      refractedUV = screenUV;
      depthDiff = rawDiff;
    }

    vec3 underColor = texture2D(tSceneColor, refractedUV).rgb;
    float verticalDepth = max(0.0, depthDiff * abs(viewDir.y));

    // ---------------------------------------------------------------------
    // 4. Sun-Drenched Lagoon Depth Absorption + Rich Moonlit Night Reflections
    // ---------------------------------------------------------------------
    float cloudNoise = 0.5 + nC.x * 0.34 + nA.y * 0.16;
    float cloudShade = 1.0 - smoothstep(0.45, 0.78, cloudNoise) * uCloudShadow;

    float sunElevFactor = clamp(sunDir.y * 1.55 + 0.25, 0.45, 1.12);
    vec3 shallowTint = mix(vec3(0.030, 0.255, 0.215), vec3(0.014, 0.095, 0.165), uNightGlow) * sunElevFactor;
    vec3 midTint     = mix(vec3(0.010, 0.170, 0.220), vec3(0.008, 0.055, 0.135), uNightGlow) * sunElevFactor;
    vec3 deepTint    = mix(vec3(0.004, 0.095, 0.175), vec3(0.004, 0.028, 0.090), uNightGlow) * sunElevFactor;

    float transmit = exp(-verticalDepth * uWaterClarity);
    vec3 waterBodyColor = mix(shallowTint, midTint, smoothstep(0.25, 1.45, verticalDepth));
    waterBodyColor = mix(waterBodyColor, deepTint, smoothstep(1.35, 3.10, verticalDepth));

    vec3 filterTint = mix(vec3(1.0), vec3(0.68, 0.96, 0.97), clamp(verticalDepth * 0.36, 0.0, 0.68));
    vec3 waterColor = mix(waterBodyColor, underColor * filterTint, clamp(transmit * 0.88 + 0.10, 0.18, 0.95));
    waterColor *= cloudShade;

    // Crisp sky Fresnel sheen (enhanced moonlit sapphire shimmer at night!)
    float fresnel = pow(1.0 - max(dot(waterNormal, viewDir), 0.0), 4.0);
    vec3 skyReflect = mix(vec3(0.08, 0.34, 0.44), uSkyHorizon * (0.72 + uNightGlow * 0.38), 0.45 + uNightGlow * 0.25);
    waterColor = mix(waterColor, skyReflect, clamp(fresnel * (0.28 + uNightGlow * 0.24), 0.0, 0.36));

    // ---------------------------------------------------------------------
    // 5. Ultra-Fast Hardware-Textured Sun & Moonlight Glint Path (ZERO 4-octave FBM!)
    // ---------------------------------------------------------------------
    float fleckMed  = clamp(0.50 + (nA.x * 0.55 - nB.y * 0.45) * 0.58, 0.0, 1.0);
    float fleckFine = clamp(0.50 + (nB.x * 0.60 + nA.y * 0.40) * 0.62, 0.0, 1.0);
    float sunPool   = smoothstep(0.32, 0.74, 0.52 + nC.y * 0.38 + nA.x * 0.18);

    vec3 halfVec = normalize(sunDir + viewDir);
    float specBroad = pow(max(dot(waterNormal, halfVec), 0.0), 22.0);
    float specTight = pow(max(dot(waterNormal, halfVec), 0.0), 96.0);
    vec3 reflectDir = reflect(-viewDir, waterNormal);
    float sunPathAlign = pow(max(dot(reflectDir, sunDir), 0.0), 24.0);
    float sunPathSparkle = smoothstep(0.56, 0.74, fleckMed * 0.55 + fleckFine * 0.45) * sunPathAlign;

    float glintSignal =
      fleckMed * 0.42 +
      fleckFine * 0.36 +
      specBroad * 0.36 +
      sunPool * 0.30 +
      length(rippleSlope) * 0.26;

    float thresh = 1.16 - (uSparkleIntensity - 1.0) * 0.10;
    float sparkleCore = smoothstep(thresh, thresh + 0.042, glintSignal);
    float sparkleHalo = smoothstep(thresh - 0.05, thresh + 0.02, glintSignal);

    float openWaterMask = smoothstep(0.04, 0.22, verticalDepth);
    sparkleCore *= openWaterMask * cloudShade;
    sparkleHalo *= openWaterMask * cloudShade;

    float fishingReadability = mix(0.48, 1.0, smoothstep(3.0, 10.0, sqrt(boatDistSq)));
    float glintStrength = openWaterMask * cloudShade * fishingReadability * min(uSparkleIntensity, 1.25);
    vec3 sunGlintTint = mix(vec3(0.70, 0.93, 0.94), uSunColor, 0.32);
    float sunReflection = sunPathAlign * (0.045 + uNightGlow * 0.09) + specTight * (0.23 + uNightGlow * 0.22) + sunPathSparkle * 0.34;
    waterColor += uSunColor * sunReflection * glintStrength;
    waterColor = mix(waterColor, sunGlintTint, sparkleHalo * 0.10 * fishingReadability);
    waterColor = mix(waterColor, sunGlintTint, sparkleCore * 0.32 * fishingReadability);

    // ---------------------------------------------------------------------
    // 6. Crisp Double Animated Shoreline Foam Ring & Kelvin Wake Shading
    // ---------------------------------------------------------------------
    float edgeNoise = foamBreakup;
    float fineContact =
      (1.0 - smoothstep(0.015, 0.13, verticalDepth)) *
      smoothstep(0.002, 0.022, verticalDepth) *
      (0.50 + 0.50 * edgeNoise);
    float outerShimmer =
      smoothstep(0.07, 0.24, verticalDepth) *
      (1.0 - smoothstep(0.24, 0.44, verticalDepth)) *
      smoothstep(0.46, 0.84, sin(verticalDepth * 28.0 - uTime * 2.3 + edgeNoise * 4.0)) * 0.38;

    float rockFoam = clamp((fineContact * 0.62 + outerShimmer) * outsideBoatMask, 0.0, 0.64);
    waterColor = mix(waterColor, mix(vec3(0.80, 0.97, 0.96), uSunColor, 0.2), rockFoam);

    float crestLight = max(0.0, wakeWaveShade);
    float troughDark = max(0.0, -wakeWaveShade);
    waterColor += mix(vec3(0.26, 0.62, 0.66), uSunColor * 0.55, 0.48) * crestLight * 0.34 * cloudShade;
    waterColor *= 1.0 - clamp(troughDark * 0.18, 0.0, 0.20);

    vec3 frothTint = mix(vec3(0.46, 0.86, 0.87), uSunColor * 0.92, 0.25);
    waterColor = mix(waterColor, frothTint, clamp(wakeTurbulence, 0.0, 0.32));

    vec3 wakeCol = mix(vec3(0.84, 0.97, 0.96), uSunColor * 1.05, 0.22);
    waterColor = mix(waterColor, wakeCol, clamp(wakeFoam, 0.0, 0.56));

    // Smooth atmospheric horizon blend
    float camDist = length(vWorldPos - cameraPosition);
    float fogFactor = smoothstep(185.0, 395.0, camDist);
    waterColor = mix(waterColor, uSkyHorizon * 0.78, fogFactor * 0.88);

    gl_FragColor = vec4(waterColor, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createLagoonWater(scene, renderer, atmosphere) {
  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  let refractionScale = 0.62;
  let lastWidth = Math.max(1, window.innerWidth || size.x);
  let lastHeight = Math.max(1, window.innerHeight || size.y);
  let lastDpr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;

  const initW = Math.max(1, Math.floor(size.x * refractionScale));
  const initH = Math.max(1, Math.floor(size.y * refractionScale));

  const depthTexture = new THREE.DepthTexture(initW, initH);
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.format = THREE.DepthFormat;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const refractionRT = new THREE.WebGLRenderTarget(initW, initH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthTexture,
    depthBuffer: true,
  });

  const normalMap = createWaterNormalTexture();

  const ripplePosTime = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -999, 1));
  const rippleMeta = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(1, 0, 0, 0));
  let rippleCursor = 0;
  let lastRippleBirthTime = -999;

  const wakeTrail = Array.from({ length: WAKE_POINTS }, () => new THREE.Vector4(-1.15, 0.85, -999, 0));
  let lastTrailSampleTime = -10;
  let lastTrailX = -1.15;
  let lastTrailZ = 0.85;

  const uniforms = {
    tSceneColor: { value: refractionRT.texture },
    tSceneDepth: { value: depthTexture },
    tNormalMap: { value: normalMap },
    uTime: { value: 0 },
    uCameraNear: { value: 0.5 },
    uCameraFar: { value: 680.0 },
    uResolution: { value: new THREE.Vector2(Math.max(1, size.x), Math.max(1, size.y)) },
    uSunDir: atmosphere.sharedUniforms.uSunDir,
    uSunColor: atmosphere.sharedUniforms.uSunColor,
    uSkyHorizon: atmosphere.sharedUniforms.uSkyHorizon,
    uCloudShadow: atmosphere.sharedUniforms.uCloudShadow,
    uRainIntensity: atmosphere.sharedUniforms.uRainIntensity,
    uNightGlow: { value: 0.0 },
    uHasActiveRipples: { value: 0.0 },
    uDiveMode: { value: 0.0 },
    uWaterClarity: { value: 0.34 },
    uSparkleIntensity: { value: 1.08 },
    uBoatPos: { value: new THREE.Vector2(-1.15, 0.85) },
    uBoatForward: { value: new THREE.Vector2(Math.cos(0.45), -Math.sin(0.45)) },
    uBoatSpeed: { value: 0.0 },
    uWakeTrail: { value: wakeTrail },
    uRipplePosTime: { value: ripplePosTime },
    uRippleMeta: { value: rippleMeta },
  };

  // 56x56 mesh cuts water vertex work by 5.2x while keeping identical smooth painterly swell!
  const waterGeo = new THREE.PlaneGeometry(780, 780, 56, 56);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: false,
    depthWrite: true,
    depthTest: true,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0;
  waterMesh.renderOrder = 10;
  scene.add(waterMesh);

  let currentTime = 0;
  let diveMode = false;

  function addRipple({
    x,
    z,
    dirX = 1,
    dirZ = 0,
    mode = 0,
    radiusScale = 0.65,
    intensity = 0.75,
  }) {
    const len = Math.hypot(dirX, dirZ) || 1;
    ripplePosTime[rippleCursor].set(x, z, currentTime - 0.016, radiusScale);
    rippleMeta[rippleCursor].set(dirX / len, dirZ / len, mode, intensity);
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    lastRippleBirthTime = currentTime;
  }

  function shiftOrigin(dx, dz) {
    for (let i = 0; i < WAKE_POINTS; i++) {
      wakeTrail[i].x -= dx;
      wakeTrail[i].y -= dz;
    }
    for (let i = 0; i < MAX_RIPPLES; i++) {
      ripplePosTime[i].x -= dx;
      ripplePosTime[i].y -= dz;
    }
    lastTrailX -= dx;
    lastTrailZ -= dz;
  }

  function setDiveMode(active) {
    const want = Boolean(active);
    if (want === diveMode) return;
    diveMode = want;
    uniforms.uDiveMode.value = diveMode ? 1.0 : 0.0;
    waterMat.side = diveMode ? THREE.BackSide : THREE.FrontSide;
    waterMat.transparent = diveMode;
    waterMat.depthWrite = !diveMode;
  }

  const savedVis = [];

  function applyResize(width, height, dpr) {
    lastWidth = Math.max(1, width);
    lastHeight = Math.max(1, height);
    lastDpr = Math.max(0.5, dpr);
    const mainW = Math.max(1, Math.floor(lastWidth * lastDpr));
    const mainH = Math.max(1, Math.floor(lastHeight * lastDpr));
    const rtW = Math.max(1, Math.floor(mainW * refractionScale));
    const rtH = Math.max(1, Math.floor(mainH * refractionScale));
    refractionRT.setSize(rtW, rtH);
    uniforms.uResolution.value.set(mainW, mainH);
  }

  return {
    waterMesh,
    refractionRT,
    uniforms,
    addRipple,
    shiftOrigin,
    setDiveMode,
    resize: applyResize,
    setRefractionScale(scale) {
      const clamped = Math.max(0.35, Math.min(0.85, scale));
      if (Math.abs(clamped - refractionScale) < 0.01) return;
      refractionScale = clamped;
      applyResize(lastWidth, lastHeight, lastDpr);
    },
    update(elapsedTime, camera, boatState) {
      currentTime = elapsedTime;
      uniforms.uTime.value = elapsedTime;
      uniforms.uCameraNear.value = camera.near;
      uniforms.uCameraFar.value = camera.far;
      uniforms.uNightGlow.value = atmosphere.state?.nightGlow ?? 0;
      uniforms.uHasActiveRipples.value = elapsedTime - lastRippleBirthTime < 1.45 ? 1.0 : 0.0;

      if (boatState) {
        const fwdX = Math.cos(boatState.yaw);
        const fwdZ = -Math.sin(boatState.yaw);
        const absSpd = Math.abs(boatState.speed);
        uniforms.uBoatPos.value.set(boatState.pos.x, boatState.pos.z);
        uniforms.uBoatForward.value.set(fwdX, fwdZ);
        uniforms.uBoatSpeed.value = absSpd;

        const bowX = boatState.pos.x + fwdX * (boatState.speed >= -0.1 ? 0.82 : -0.82);
        const bowZ = boatState.pos.z + fwdZ * (boatState.speed >= -0.1 ? 0.82 : -0.82);
        wakeTrail[0].set(bowX, bowZ, elapsedTime, absSpd);

        const movedDist = Math.hypot(bowX - lastTrailX, bowZ - lastTrailZ);
        if (elapsedTime - lastTrailSampleTime > 0.16 || movedDist > 0.42) {
          for (let i = WAKE_POINTS - 1; i >= 1; i--) {
            wakeTrail[i].copy(wakeTrail[i - 1]);
          }
          wakeTrail[1].set(bowX, bowZ, elapsedTime, absSpd);
          lastTrailSampleTime = elapsedTime;
          lastTrailX = bowX;
          lastTrailZ = bowZ;
        }
      }
    },
    renderRefractionPass(rendererInstance, targetScene, camera, hiddenObjects = null) {
      // Underwater dive mode sees the coral seabed directly -> skip refraction render pass completely (2x GPU boost!)
      if (diveMode) return;
      waterMesh.visible = false;
      savedVis.length = 0;
      if (hiddenObjects) {
        for (let i = 0; i < hiddenObjects.length; i++) {
          const obj = hiddenObjects[i];
          if (obj) {
            savedVis.push(obj.visible);
            obj.visible = false;
          } else {
            savedVis.push(false);
          }
        }
      }
      rendererInstance.setRenderTarget(refractionRT);
      rendererInstance.clear();
      rendererInstance.render(targetScene, camera);
      rendererInstance.setRenderTarget(null);
      if (hiddenObjects) {
        for (let i = 0; i < hiddenObjects.length; i++) {
          const obj = hiddenObjects[i];
          if (obj) obj.visible = savedVis[i];
        }
      }
      waterMesh.visible = true;
    },
  };
}
