import * as THREE from 'three';

/**
 * Shared uniform state for all underwater materials (seabed, rocks, corals, kelp, islets)
 * so animated caustics, wet waterline darkening, and gentle flora sway stay synchronized.
 */
export const underwaterSharedUniforms = {
  uTime: { value: 0 },
  uCausticsIntensity: { value: 0.75 },
  uSeasonGrassTint: { value: new THREE.Color('#ffffff') },
  uSeasonGrassMix: { value: 0.0 },
  uWinterFrost: { value: 0.0 },
  uWetness: { value: 0.0 },
};

/**
 * Enhances a MeshStandardMaterial with:
 * 1. Organic domain-warped underwater water caustics below y = 0
 * 2. Subtle wet waterline darkening around y = 0 on emergent rocks/islets
 * 3. Optional gentle underwater current sway for corals & kelp
 * 4. Painterly mossy flanks + warm sunlit sandy-stone cap on emergent islets
 */
export function applyLagoonMaterialShader(
  material,
  {
    causticsScale = 1.0,
    swayAmount = 0.0,
    swaySpeed = 1.4,
    isEmergentIslet = false,
    wetline = true,
    splatTexture = null,
    cobbleTexture = null,
    sandTexture = null,
    causticsTexture = null,
    splatBounds = null,
  } = {}
) {
  const hasSplat = Boolean(splatTexture);
  const hasSandTex = Boolean(sandTexture);
  const hasCausticsTex = Boolean(causticsTexture);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = underwaterSharedUniforms.uTime;
    shader.uniforms.uCausticsIntensity = underwaterSharedUniforms.uCausticsIntensity;
    shader.uniforms.uSeasonGrassTint = underwaterSharedUniforms.uSeasonGrassTint;
    shader.uniforms.uSeasonGrassMix = underwaterSharedUniforms.uSeasonGrassMix;
    shader.uniforms.uWinterFrost = underwaterSharedUniforms.uWinterFrost;
    shader.uniforms.uWetness = underwaterSharedUniforms.uWetness;
    shader.uniforms.uCausticsScale = { value: causticsScale };
    shader.uniforms.uSwayAmount = { value: swayAmount };
    shader.uniforms.uSwaySpeed = { value: swaySpeed };
    if (hasSplat) {
      shader.uniforms.uSplatMap = { value: splatTexture };
      shader.uniforms.uCobbleMap = { value: cobbleTexture };
      shader.uniforms.uSplatMin = {
        value: new THREE.Vector2(splatBounds?.minX ?? -180, splatBounds?.minZ ?? -180),
      };
      shader.uniforms.uSplatSpan = {
        value: new THREE.Vector2(
          (splatBounds?.maxX ?? 180) - (splatBounds?.minX ?? -180),
          (splatBounds?.maxZ ?? 180) - (splatBounds?.minZ ?? -180)
        ),
      };
    }
    if (hasSandTex) {
      shader.uniforms.uSandMap = { value: sandTexture };
    }
    if (hasCausticsTex) {
      shader.uniforms.uCausticsMap = { value: causticsTexture };
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uSwayAmount;
        uniform float uSwaySpeed;
        varying vec3 vLagoonWorldPos;
        varying vec3 vLagoonWorldNormal;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uSwayAmount > 0.0001) {
          float tipWeight = clamp(position.y * 1.15, 0.0, 1.5);
          float worldPhase = 0.0;
          #ifdef USE_INSTANCING
            worldPhase = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.9;
          #endif
          float swayX = sin(uTime * uSwaySpeed + worldPhase + position.y * 2.4) * uSwayAmount * tipWeight;
          float swayZ = cos(uTime * uSwaySpeed * 0.82 + worldPhase * 1.3 + position.y * 1.8) * uSwayAmount * 0.7 * tipWeight;
          transformed.x += swayX;
          transformed.z += swayZ;
        }
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 lagoonWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lagoonWp = instanceMatrix * lagoonWp;
        #endif
        lagoonWp = modelMatrix * lagoonWp;
        vLagoonWorldPos = lagoonWp.xyz;

        vec3 lagoonWn = objectNormal;
        #ifdef USE_INSTANCING
          lagoonWn = mat3(instanceMatrix) * lagoonWn;
        #endif
        vLagoonWorldNormal = normalize(mat3(modelMatrix) * lagoonWn);
        `
      );

    const isletSnippet = isEmergentIslet
      ? `
        // Emergent rocky islets: lush mossy olive flanks, warm sunlit sandy-beige rock tops
        float upDot = clamp(vLagoonWorldNormal.y, 0.0, 1.0);
        float heightAbove = vLagoonWorldPos.y;
        float mossNoise = sin(vLagoonWorldPos.x * 2.4 + vLagoonWorldPos.z * 1.9) * 0.5
                        + cos(vLagoonWorldPos.x * 5.1 - vLagoonWorldPos.z * 4.2) * 0.3;
        float mossBand = smoothstep(-0.02, 0.16, heightAbove) * (1.0 - smoothstep(0.42, 0.85, heightAbove + mossNoise * 0.18));
        float slopeMoss = smoothstep(0.28, 0.74, 1.0 - upDot * 0.8);
        float mossMask = clamp(mossBand * (0.62 + slopeMoss * 0.65) + smoothstep(0.02, 0.25, heightAbove) * (1.0 - smoothstep(0.72, 0.92, upDot)) * 0.62, 0.0, 0.92);
        vec3 mossCol = mix(vec3(0.16, 0.30, 0.10), vec3(0.30, 0.44, 0.15), clamp(mossNoise * 0.5 + 0.5, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossMask);

        // Submerged base of islet transitions smoothly to cool mossy-teal stone
        float subBlend = smoothstep(0.06, -0.32, heightAbove);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.36, 0.36), subBlend * 0.72);
      `
      : '';

    const wetlineSnippet = wetline
      ? `
        // Subtle darkened wet stone/sand ring right along the waterline
        float wetBand = smoothstep(-0.18, 0.02, vLagoonWorldPos.y) * (1.0 - smoothstep(0.05, 0.24, vLagoonWorldPos.y));
        diffuseColor.rgb *= mix(1.0, 0.72, wetBand * 0.85);
        // Organic non-repeating gouache brushstroke mottling on land terrain (zero directional stripes!)
        if (vLagoonWorldPos.y > 0.25) {
          float brush1 = terrainNoise2D(vLagoonWorldPos.xz * 0.34) * 2.0 - 1.0;
          float brush2 = terrainNoise2D(vLagoonWorldPos.xz * 1.15 + vec2(17.3, -9.1)) * 2.0 - 1.0;
          float landBlend = smoothstep(0.25, 0.75, vLagoonWorldPos.y);
          diffuseColor.rgb *= 1.0 + (brush1 * 0.075 + brush2 * 0.04) * landBlend;
        }
      `
      : '';

    const splatUniformDecl = `${
      hasSplat
        ? `
        uniform sampler2D uSplatMap;
        uniform sampler2D uCobbleMap;
        uniform vec2 uSplatMin;
        uniform vec2 uSplatSpan;
      `
        : ''
    }${hasSandTex ? '\n        uniform sampler2D uSandMap;' : ''}${
      hasCausticsTex ? '\n        uniform sampler2D uCausticsMap;' : ''
    }`;

    const splatSnippet = hasSplat
      ? `
        // 4-Channel Ghibli Watercolour Island Splatmap (R=Road/Plaza, G=Meadow, B=Sand/Rock, A=Farm Terrace)
        float landMask = smoothstep(0.06, 0.36, vLagoonWorldPos.y);
        if (landMask > 0.001) {
          vec2 spUV = clamp((vLagoonWorldPos.xz - uSplatMin) / uSplatSpan, 0.0, 1.0);
          vec4 sp = texture2D(uSplatMap, spUV);
          float wSum = sp.r + sp.g + sp.b + sp.a;
          if (wSum > 0.02) {
            sp /= wSum;
            float macroN = terrainNoise2D(vLagoonWorldPos.xz * 0.085) * 0.65 + terrainNoise2D(vLagoonWorldPos.xz * 0.21 + vec2(5.2, 11.4)) * 0.35;
            float microN = terrainNoise2D(vLagoonWorldPos.xz * 0.68 + vec2(-8.3, 4.7));

            // R: Warm cobblestone Market Square & East Harbor vs sunlit dirt roads in West Valley & North Forest
            vec3 cobTex = texture2D(uCobbleMap, vLagoonWorldPos.xz * 0.28).rgb;
            float isDirtZone = clamp(
              smoothstep(-16.0, -24.0, vLagoonWorldPos.x) + smoothstep(-68.0, -78.0, vLagoonWorldPos.z),
              0.0,
              1.0
            );
            vec3 plazaCol = mix(vec3(0.43, 0.40, 0.34), vec3(0.57, 0.53, 0.45), cobTex.r);
            vec3 dirtCol = mix(vec3(0.44, 0.33, 0.20), vec3(0.55, 0.43, 0.27), microN * 0.65 + macroN * 0.35);
            vec3 roadCol = mix(plazaCol, dirtCol, isDirtZone * 0.88);
            // Sunshower / wet cobblestone subtle rain darkening & damp contrast
            roadCol *= mix(1.0, 0.78, uWetness * (1.0 - isDirtZone * 0.4));

            // G: Luminous Ghibli meadow green matching grass.js roots + warm sunlit ridge variation
            float highLift = smoothstep(5.5, 13.5, vLagoonWorldPos.y);
            vec3 grassCol = mix(vec3(0.09, 0.26, 0.06), vec3(0.19, 0.39, 0.09), macroN * 0.72 + microN * 0.28);
            grassCol = mix(grassCol, vec3(0.15, 0.34, 0.11), highLift * 0.52);
            if (uSeasonGrassMix > 0.01) {
              float gLum = dot(grassCol, vec3(0.299, 0.587, 0.114));
              grassCol = mix(grassCol, gLum * uSeasonGrassTint * 2.1, uSeasonGrassMix);
            } else {
              grassCol *= uSeasonGrassTint;
            }

            // B: Warm coastal golden sand near water -> sunlit weathered coastal granite on steep/high cliffs
            float slopeAmt = clamp(1.0 - vLagoonWorldNormal.y, 0.0, 1.0);
            float rockMix = clamp(smoothstep(1.35, 3.6, vLagoonWorldPos.y) + smoothstep(0.15, 0.36, slopeAmt), 0.0, 1.0);
            ${
              hasSandTex
                ? `vec3 sandSamp = texture2D(uSandMap, vLagoonWorldPos.xz * 0.22).rgb;
            vec3 sandCol = mix(vec3(0.66, 0.58, 0.36), sandSamp * vec3(0.95, 0.90, 0.78), 0.68);`
                : `vec3 sandCol = mix(vec3(0.66, 0.58, 0.36), vec3(0.76, 0.68, 0.45), microN);`
            }
            vec3 rockCol = mix(vec3(0.28, 0.27, 0.23), vec3(0.45, 0.42, 0.35), macroN * 0.65 + microN * 0.35);
            vec3 sandRockCol = mix(sandCol, rockCol, rockMix);

            // A: Sun-warmed furrowed farmland terrace soil (with delicate parallel furrow stripes!)
            float furrow = sin((vLagoonWorldPos.x * 0.14 + vLagoonWorldPos.z * 0.99) * 14.0) * 0.5 + 0.5;
            vec3 farmCol = mix(vec3(0.22, 0.12, 0.06), vec3(0.35, 0.21, 0.10), furrow * 0.75 + microN * 0.25);

            vec3 splatRgb = roadCol * sp.r + grassCol * sp.g + sandRockCol * sp.b + farmCol * sp.a;
            // Steep coastal embankments (e.g., East Harbor cliff rim & Twin Peaks outcrops) naturally show warm granite!
            float steepCliff = smoothstep(0.14, 0.36, slopeAmt) * smoothstep(0.32, 1.45, vLagoonWorldPos.y);
            splatRgb = mix(splatRgb, rockCol, steepCliff * 0.82);

            // Winter soft pastel snow-dusting on upper meadows & twin peaks (preserves cobblestone legibility!)
            if (uWinterFrost > 0.01) {
              float peakFrost = smoothstep(1.6, 10.5, vLagoonWorldPos.y) * smoothstep(0.55, 0.92, vLagoonWorldNormal.y);
              float grassFrost = sp.g * smoothstep(0.25, 0.85, macroN) * 0.45;
              float snowBlend = clamp((peakFrost * 0.82 + grassFrost) * uWinterFrost, 0.0, 0.78);
              splatRgb = mix(splatRgb, vec3(0.84, 0.90, 0.95), snowBlend);
            }

            // Blend seamlessly over vertex bathymetry color above waterline
            diffuseColor.rgb = mix(diffuseColor.rgb, splatRgb, landMask);
          }
        }
      `
      : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uCausticsIntensity;
        uniform float uCausticsScale;
        uniform vec3 uSeasonGrassTint;
        uniform float uSeasonGrassMix;
        uniform float uWinterFrost;
        uniform float uWetness;
        ${splatUniformDecl}
        varying vec3 vLagoonWorldPos;
        varying vec3 vLagoonWorldNormal;

        float terrainHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float terrainNoise2D(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(terrainHash(i + vec2(0.0, 0.0)), terrainHash(i + vec2(1.0, 0.0)), u.x),
            mix(terrainHash(i + vec2(0.0, 1.0)), terrainHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Organic non-grid domain-warped caustic shimmer
        float causticPattern(vec2 uv, float t) {
          vec2 warp = vec2(
            sin(uv.y * 0.75 + t * 0.45) + cos(uv.x * 0.62 - t * 0.38),
            cos(uv.x * 0.81 + t * 0.41) - sin(uv.y * 0.58 + t * 0.33)
          ) * 0.48;
          vec2 p1 = uv * 0.56 + warp + vec2(t * 0.14, t * 0.09);
          vec2 p2 = mat2(0.76, -0.65, 0.65, 0.76) * (uv * 0.71 - warp * 0.85) + vec2(-t * 0.11, t * 0.15);

          float a = sin(p1.x * 1.9 + sin(p1.y * 1.7 + t * 0.6)) * cos(p1.y * 2.1 + cos(p1.x * 1.5 - t * 0.5));
          float b = sin(p2.x * 2.2 - cos(p2.y * 1.8 - t * 0.7)) * cos(p2.y * 1.9 + sin(p2.x * 2.1 + t * 0.4));
          float ridge1 = pow(clamp(1.0 - abs(a), 0.0, 1.0), 4.2);
          float ridge2 = pow(clamp(1.0 - abs(b), 0.0, 1.0), 4.2);
          return clamp((ridge1 * 0.55 + ridge2 * 0.52) * 1.12 - 0.22, 0.0, 1.0);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${splatSnippet}
        ${isletSnippet}
        ${wetlineSnippet}
        `
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Delicate animated underwater caustics in linear space
        if (vLagoonWorldPos.y < 0.02 && uCausticsScale > 0.001) {
          float subDepth = max(0.0, -vLagoonWorldPos.y);
          float depthFade = smoothstep(0.0, 0.22, subDepth) * exp(-subDepth * 0.42);
          float upFacing = smoothstep(0.0, 0.78, vLagoonWorldNormal.y);
          float c = causticPattern(vLagoonWorldPos.xz, uTime);
          ${
            hasCausticsTex
              ? `vec2 cUvA = vLagoonWorldPos.xz * 0.14 + vec2(uTime * 0.028, uTime * 0.019);
          vec2 cUvB = vLagoonWorldPos.xz * 0.19 - vec2(uTime * 0.021, -uTime * 0.025);
          float texCaustic = (texture2D(uCausticsMap, cUvA).g + texture2D(uCausticsMap, cUvB).b) * 0.5;
          c = mix(c, smoothstep(0.28, 0.88, texCaustic), 0.52);`
              : ''
          }
          vec3 causticColor = vec3(0.28, 0.85, 0.80);
          gl_FragColor.rgb += causticColor * c * depthFade * upFacing * 0.22 * uCausticsIntensity * uCausticsScale;
        }
        #include <dithering_fragment>
        `
      );
  };

  material.customProgramCacheKey = () =>
    `lagoon_v33_${causticsScale}_${swayAmount}_${isEmergentIslet ? 1 : 0}_${wetline ? 1 : 0}_${hasSplat ? 1 : 0}_${hasSandTex ? 1 : 0}_${hasCausticsTex ? 1 : 0}`;

  return material;
}
