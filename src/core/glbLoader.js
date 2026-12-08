import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { meadowUniforms } from '../grass.js';
import { applyLagoonMaterialShader } from '../underwaterMaterial.js';

const loader = new GLTFLoader();

/**
 * Fetches `/assets/models/manifest.json` so the engine knows which Codex Blender .glb
 * models (and newly finished watercolor fish icons) are ready, avoiding any 404 console noise!
 */
export async function fetchAssetManifest() {
  try {
    const res = await fetch('./assets/models/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Prepares shadows and matte painterly material defaults cleanly on any loaded Blender GLB.
 */
function configureLoadedModel(root, { isBuilding = false } = {}) {
  const _hsl = { h: 0, s: 0, l: 0 };
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.isMeshStandardMaterial) {
          const isGlass = m.transparent || (typeof m.opacity === 'number' && m.opacity < 0.99);
          const isGlossyEye = /eye|catchlight|brass|gold|metal|glass|aqua/i.test(m.name || '');
          if (isGlass) {
            m.transparent = true;
            m.depthWrite = false;
            m.roughness = Math.min(m.roughness ?? 0.18, 0.22);
            m.envMapIntensity = 1.45;
          } else if (!isGlossyEye) {
            m.roughness = Math.max(m.roughness ?? 0.82, 0.78);
            m.metalness = Math.min(m.metalness ?? 0.0, 0.06);
            m.envMapIntensity = 0.88;
            // Warm Ghibli lift on overly dark timber/eave/shadow materials on buildings
            if (isBuilding && m.color) {
              m.color.getHSL(_hsl);
              if (_hsl.l < 0.32 && (!m.emissive || m.emissiveIntensity < 0.05)) {
                m.color.setHSL(_hsl.h, Math.min(_hsl.s, 0.52), Math.min(0.46, _hsl.l + 0.14));
              }
            }
          } else {
            m.envMapIntensity = 1.5;
          }
        }
        // Upgrade every GLB texture to 8x anisotropic filtering for razor-sharp 4K oblique surfaces!
        for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
          const tex = m[slot];
          if (tex && tex.isTexture && (tex.anisotropy || 1) < 8) {
            tex.anisotropy = 8;
            tex.needsUpdate = true;
          }
        }
      }
    }
  });
}

/**
 * Loads a Blender .glb character/dog model, auto-normalizes scale/grounding if needed,
 * binds AnimationMixer to standard clip names (Idle/Walk/Run/Sit_Row/Fish_* / Wave/Talk/Swim/Happy),
 * and returns a clean controller adapter!
 */
export function loadCharacterGlb(url, { targetHeight = 1.24, isQuadruped = false } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        configureLoadedModel(model);

        // Auto-normalize height & foot grounding so minor Blender export scale offsets never float/sink!
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const curDim = isQuadruped ? Math.max(size.x, size.z) : size.y;
        if (curDim > 0.05 && Math.abs(curDim - targetHeight) > 0.25) {
          const s = targetHeight / curDim;
          model.scale.multiplyScalar(s);
          box.setFromObject(model);
        }
        // Rest lowest vertex cleanly at y = 0
        if (Math.abs(box.min.y) > 0.01) {
          model.position.y -= box.min.y;
        }

        const mixer = gltf.animations?.length ? new THREE.AnimationMixer(model) : null;
        const actions = new Map();
        const clipMeta = [];
        if (mixer) {
          for (const clip of gltf.animations) {
            const action = mixer.clipAction(clip);
            actions.set(clip.name.toLowerCase(), action);
            clipMeta.push({ name: clip.name, key: clip.name.toLowerCase(), duration: Number(clip.duration.toFixed(4)) });
          }
        }

        // Compute read-only geometry & skeleton stats for v3.1 baseline / animation QA telemetry
        let triangles = 0;
        let skinCount = 0;
        const boneSet = new Set();
        const matSet = new Set();
        model.traverse((obj) => {
          if (obj.isMesh && obj.geometry) {
            const idx = obj.geometry.index;
            const pos = obj.geometry.attributes?.position;
            if (idx) triangles += Math.floor(idx.count / 3);
            else if (pos) triangles += Math.floor(pos.count / 3);
            if (Array.isArray(obj.material)) obj.material.forEach((m) => matSet.add(m));
            else if (obj.material) matSet.add(obj.material);
          }
          if (obj.isSkinnedMesh && obj.skeleton) {
            skinCount += 1;
            for (const b of obj.skeleton.bones) boneSet.add(b);
          }
          if (obj.isBone) boneSet.add(obj);
        });

        let currentAction = null;
        let currentName = '';
        let lastRequestedName = '';
        let playingClipName = null;
        let isFallback = false;

        function playAction(name, { fadeSec = 0.2, strict = false, forceRestart = false } = {}) {
          lastRequestedName = String(name || 'idle');
          if (!mixer || !actions.size) {
            playingClipName = null;
            isFallback = true;
            return false;
          }
          const lower = lastRequestedName.toLowerCase();
          if (lower === currentName && !forceRestart) return !isFallback;

          // Flexible clip matching (exact -> fallback map -> idle)
          const fallbacks = strict
            ? [lower]
            : [
                lower,
                lower === 'run' ? 'walk' : null,
                lower === 'fish_aim' ? 'fish_cast' : null,
                lower === 'fish_reel' ? 'fish_bite' : null,
                lower === 'board_boat' ? 'walk' : null,
                lower === 'sleep_bed' ? 'idle' : null,
                'idle',
              ].filter(Boolean);

          let nextAction = null;
          let matchedKey = null;
          for (const key of fallbacks) {
            if (actions.has(key)) {
              nextAction = actions.get(key);
              matchedKey = key;
              break;
            }
          }
          if (!nextAction) {
            playingClipName = null;
            isFallback = true;
            return false;
          }

          nextAction.reset().fadeIn(Math.max(0, fadeSec)).play();
          if (currentAction && currentAction !== nextAction) {
            currentAction.fadeOut(Math.max(0, fadeSec));
          }
          currentAction = nextAction;
          currentName = lower;
          playingClipName = nextAction.getClip()?.name || matchedKey;
          isFallback = matchedKey !== lower;
          return true;
        }

        // Extract standardized anatomical Rig_* pivot nodes exported by Antigravity Blender pipeline
        // so the live 60fps Action Pack (Walk, Run, Sit_Row, Fish_*, Sleep_Bed, Wave, Talk, Dog Trot/Swim/Wag)
        // drives real baked GLB limbs cleanly!
        const rig = {};
        model.traverse((obj) => {
          const n = obj.name || '';
          if (n === 'Rig_Torso') rig.torso = obj;
          else if (n === 'Rig_Head') rig.head = obj;
          else if (n === 'Rig_ArmL') rig.armL = obj;
          else if (n === 'Rig_ArmR') rig.armR = obj;
          else if (n === 'Rig_LegL') rig.legL = obj;
          else if (n === 'Rig_LegR') rig.legR = obj;
          else if (n === 'Rig_Body') rig.body = obj;
          else if (n === 'Rig_Tail') rig.tail = obj;
          else if (n === 'Rig_PawFL') rig.pawFL = obj;
          else if (n === 'Rig_PawFR') rig.pawFR = obj;
          else if (n === 'Rig_PawBL') rig.pawBL = obj;
          else if (n === 'Rig_PawBR') rig.pawBR = obj;
        });
        const hasRig = Boolean(rig.torso || rig.body);

        resolve({
          url,
          model,
          mixer,
          rig,
          hasRig,
          hasAnimations: actions.size > 0,
          clipMeta,
          actions,
          meshStats: {
            triangles,
            skins: skinCount,
            bones: boneSet.size,
            materials: matSet.size,
          },
          playAction,
          getActionTelemetry() {
            return {
              url,
              requestedName: lastRequestedName,
              playingClipName,
              isFallback,
              driverSource: actions.size > 0 ? (isFallback ? 'GLB_FALLBACK' : 'GLB_CLIP') : hasRig ? 'RIG_PIVOT' : 'STATIC_FALLBACK',
              normalizedTime: currentAction && currentAction.getClip()?.duration
                ? (currentAction.time % currentAction.getClip().duration) / currentAction.getClip().duration
                : 0,
              timeSec: currentAction ? currentAction.time : 0,
              durationSec: currentAction?.getClip()?.duration || 0,
              clipCount: actions.size,
              hasRig,
            };
          },
          update(dt) {
            if (mixer) mixer.update(dt);
          },
        });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a Blender seamless walk-in Building .glb (`house_player.glb`, `house_artisan.glb`, `house_neighbor_east.glb`)
 * and automatically extracts standardized nodes:
 *   - `Roof_Cutaway` (faded smoothly when walking inside)
 *   - `Door_Hinge` (rotated 0 -> -92° smoothly when pressing [E])
 *   - `Anchor_Aquarium` / `Anchor_Bed` / `Anchor_Workbench` (exact interactive/fish-tank anchors)
 */
export function loadBuildingGlb(url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        configureLoadedModel(model, { isBuilding: true });

        let roofNode = null;
        let doorHinge = null;
        const anchors = {};

        model.traverse((obj) => {
          const n = (obj.name || '').toLowerCase();
          if (!roofNode && (n === 'roof_cutaway' || n.includes('roof_cutaway'))) {
            roofNode = obj;
          }
          if (!doorHinge && (n === 'door_hinge' || n.includes('door_hinge'))) {
            doorHinge = obj;
          }
          if (n === 'anchor_aquarium') anchors.aquarium = obj;
          if (n === 'anchor_bed') anchors.bed = obj;
          if (n === 'anchor_workbench') anchors.workbench = obj;
        });

        // Clone cutaway materials so roof fades independently without side effects
        const cutawayMaterials = [];
        if (roofNode) {
          const seen = new Map();
          roofNode.traverse((child) => {
            if (!child.isMesh || !child.material) return;
            const orig = child.material;
            if (!seen.has(orig)) {
              const cloned = orig.clone();
              seen.set(orig, cloned);
              cutawayMaterials.push(cloned);
            }
            child.material = seen.get(orig);
          });
        }

        resolve({
          model,
          roofNode,
          cutawayMaterials,
          doorHinge,
          anchors,
        });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a GPU-instanceable Coastal Tree GLB (`tree_pine.glb`, `tree_fir.glb`, `tree_alder.glb`)
 * containing `Tree_Wood` and `Tree_Foliage` meshes, and injects gentle coastal wind sway
 * synchronized with `meadowUniforms` onto the foliage canopy material!
 */
export function loadTreeGlb(url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        let woodMesh = null;
        let foliageMesh = null;
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((obj) => {
          if (!obj.isMesh) return;
          const n = (obj.name || '').toLowerCase();
          if (n.includes('foliage') || n.includes('leaf') || n.includes('canopy')) {
            foliageMesh = obj;
          } else if (n.includes('wood') || n.includes('trunk') || n.includes('bark')) {
            woodMesh = obj;
          } else if (!woodMesh) {
            woodMesh = obj;
          } else if (!foliageMesh) {
            foliageMesh = obj;
          }
        });

        const prepMat = (rawMat, isFoliage) => {
          const m = (rawMat ? rawMat.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff }));
          if (m.isMeshStandardMaterial) {
            m.roughness = isFoliage ? 0.86 : 0.88;
            m.metalness = 0.0;
          }
          if (isFoliage) {
            // Enable crisp alpha-cutout with depthWrite=true (prevents GLTF alphaMode:BLEND from disabling Z-writes!)
            if (m.map || m.alphaTest > 0 || m.transparent) {
              m.alphaTest = 0.32;
              m.transparent = false;
              m.depthWrite = true;
              m.depthTest = true;
              m.side = THREE.DoubleSide;
            }
            const isDeciduous = /alder/i.test(String(url || ''));
            m.onBeforeCompile = (shader) => {
              shader.uniforms.uTime = meadowUniforms.uTime;
              shader.uniforms.uWindDir = meadowUniforms.uWindDir;
              shader.uniforms.uWindStrength = meadowUniforms.uWindStrength;
              shader.uniforms.uSeasonTint = isDeciduous ? meadowUniforms.uAlderTint : meadowUniforms.uConiferTint;
              shader.uniforms.uSeasonMix = isDeciduous ? meadowUniforms.uAlderMix : { value: 0.0 };
              shader.uniforms.uWinterFrost = meadowUniforms.uWinterFrost;
              shader.vertexShader = shader.vertexShader
                .replace(
                  '#include <common>',
                  `#include <common>
                  uniform float uTime;
                  uniform vec2 uWindDir;
                  uniform float uWindStrength;
                  varying float vTreeUpNormal;
                  varying vec3 vTreeLocalPos;
                  `
                )
                .replace(
                  '#include <begin_vertex>',
                  `#include <begin_vertex>
                  {
                    float tW = clamp((position.y - 0.8) * 0.35, 0.0, 1.0);
                    float tPhase = 0.0;
                    #ifdef USE_INSTANCING
                      tPhase = instanceMatrix[3][0] * 0.27 + instanceMatrix[3][2] * 0.31;
                    #endif
                    float gust = sin(uTime * 1.15 + tPhase) * 0.65 + sin(uTime * 2.4 + tPhase * 1.9 + position.x * 1.6) * 0.35;
                    float amp = 0.075 * uWindStrength * tW * tW;
                    transformed.x += uWindDir.x * gust * amp;
                    transformed.z += uWindDir.y * gust * amp;
                    vTreeUpNormal = clamp(objectNormal.y, -1.0, 1.0);
                    vTreeLocalPos = position;
                  }
                  `
                );
              shader.fragmentShader = shader.fragmentShader
                .replace(
                  '#include <common>',
                  `#include <common>
                  uniform vec3 uSeasonTint;
                  uniform float uSeasonMix;
                  uniform float uWinterFrost;
                  varying float vTreeUpNormal;
                  varying vec3 vTreeLocalPos;
                  `
                )
                .replace(
                  '#include <normal_fragment_begin>',
                  `#include <normal_fragment_begin>
                  // Keep spherical outward normal consistent even when DoubleSide views a leaf card from behind!
                  #ifdef DOUBLE_SIDED
                    normal = normalize(vNormal);
                  #endif
                  `
                )
                .replace(
                  '#include <map_fragment>',
                  `#include <map_fragment>
                  // Preserve foliage silhouette coverage across mip levels so distant trees never go bald
                  diffuseColor.a = clamp(diffuseColor.a * 1.45, 0.0, 1.0);
                  `
                )
                .replace(
                  '#include <color_fragment>',
                  `#include <color_fragment>
                  if (uSeasonMix > 0.01) {
                    float leafLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
                    vec3 remapped = leafLum * uSeasonTint * 1.72;
                    diffuseColor.rgb = mix(diffuseColor.rgb, remapped, uSeasonMix);
                  } else {
                    diffuseColor.rgb *= uSeasonTint;
                  }
                  if (uWinterFrost > 0.01) {
                    float snowCap = smoothstep(0.20, 0.78, vTreeUpNormal) * uWinterFrost;
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.89, 0.95, 1.0), snowCap * 0.78);
                  }
                  `
                )
                .replace(
                  '#include <lights_fragment_end>',
                  `#include <lights_fragment_end>
                  // Ghibli soft subsurface foliage wrap: lifts shadowed undersides with airy sky-teal & sunlit warmth
                  float sssTop = smoothstep(-0.35, 0.85, vTreeUpNormal);
                  vec3 ghibliLift = mix(vec3(0.10, 0.16, 0.19), vec3(0.16, 0.18, 0.09), sssTop);
                  reflectedLight.indirectDiffuse += diffuseColor.rgb * ghibliLift * 0.85;
                  `
                );
            };
            m.customProgramCacheKey = () => `coastal_tree_foliage_ghibli_v3_${isDeciduous ? 'dec' : 'con'}`;
          }
          return m;
        };

        const bakeGeo = (mesh) => {
          if (!mesh) return null;
          const g = mesh.geometry.clone();
          g.applyMatrix4(mesh.matrixWorld);
          return g;
        };

        resolve({
          woodGeo: bakeGeo(woodMesh),
          woodMat: woodMesh ? prepMat(woodMesh.material, false) : null,
          foliageGeo: bakeGeo(foliageMesh),
          foliageMat: foliageMesh ? prepMat(foliageMesh.material, true) : null,
        });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a scenic backdrop environment GLB (`backdrop_mountain.glb`) configured with
 * matte Ghibli shading, atmospheric fog support, and zero shadow-pass overhead.
 */
export function loadEnvironmentGlb(url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = false;
          obj.receiveShadow = false;
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m.isMeshStandardMaterial) {
                m.roughness = 0.92;
                m.metalness = 0.0;
                m.fog = true;
                // Gentle painted gouache sky-bounce so backlit north mountain cliffs stay warm & readable
                if (m.map) {
                  m.emissiveMap = m.map;
                  m.emissive = new THREE.Color('#dfe8d8');
                  m.emissiveIntensity = 0.26;
                }
              }
            }
          }
        });
        resolve({ model });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a GPU-instanceable sculpted Ghibli Coastal Rock or Mossy Islet GLB
 * (`rock_shore_wide.glb`, `rock_cliff_crag.glb`, `islet_plateau.glb`, `islet_peak.glb`)
 * and hooks our real-time lagoon waterline darkening + underwater caustics shader onto
 * its baked gouache material (fully compatible with InstancedMesh!).
 */
export function loadLagoonRockGlb(url, { causticsScale = 0.85, wetline = true } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        let targetMesh = null;
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((obj) => {
          if (!targetMesh && obj.isMesh) targetMesh = obj;
        });
        if (!targetMesh) {
          reject(new Error(`No mesh found in lagoon rock GLB: ${url}`));
          return;
        }
        const geo = targetMesh.geometry.clone();
        geo.applyMatrix4(targetMesh.matrixWorld);
        const rawMat = Array.isArray(targetMesh.material) ? targetMesh.material[0] : targetMesh.material;
        const mat = rawMat ? rawMat.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff });
        if (mat.isMeshStandardMaterial) {
          mat.roughness = 0.90;
          mat.metalness = 0.0;
          mat.fog = true;
        }
        applyLagoonMaterialShader(mat, {
          causticsScale,
          wetline,
          isEmergentIslet: false,
        });
        resolve({ geo, mat });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads the hero hand-painted wooden rowboat GLB (`rowboat_v1.glb`), extracting:
 *   - `model`: root scene containing `Boat_Body`, `Boat_Lantern_Glass`, `Boat_Oar_L`, `Boat_Oar_R`
 *   - `oarLeft` / `oarRight`: exact rowlock-pivoted oar nodes (note Blender +Y -> glTF -Z!)
 *   - `lanternGlassMat`: warm glowing amber glass material synced with `nightGlow`
 */
export function loadRowboatGlb(url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        let oarPort = null; // -Z in Three.js (+Y in Blender -> Boat_Oar_R)
        let oarStarboard = null; // +Z in Three.js (-Y in Blender -> Boat_Oar_L)
        let lanternGlassMat = null;

        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          const n = (obj.name || '').toLowerCase();
          if (n.includes('lantern_glass')) {
            if (obj.material) {
              obj.material = obj.material.clone();
              obj.material.emissive = new THREE.Color(0xffbe4a);
              obj.material.emissiveIntensity = 1.35;
              lanternGlassMat = obj.material;
            }
          } else if (obj.material && obj.material.isMeshStandardMaterial) {
            obj.material.roughness = 0.80;
            obj.material.metalness = 0.04;
          }
          // Match Three.js port (-Z) vs starboard (+Z) by actual pivot Z coordinate!
          if (n.includes('boat_oar')) {
            if (obj.position.z < 0) oarPort = obj;
            else oarStarboard = obj;
          }
        });

        resolve({ model, oarPort, oarStarboard, lanternGlassMat });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a GPU-instanceable Village Prop or Flowering Bush GLB (`prop_*.glb`).
 * Supports optional coastal wind sway (for hydrangea & coastal shrubs) and extracts
 * separate glowing `Lantern_Glass` mesh when present (`prop_harbor_lantern.glb`).
 */
export function loadPropGlb(url, { windSway = false } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        gltf.scene.updateMatrixWorld(true);
        let bodyMesh = null;
        let glassMesh = null;
        gltf.scene.traverse((obj) => {
          if (!obj.isMesh) return;
          const n = (obj.name || '').toLowerCase();
          if (n.includes('lantern_glass') || n.includes('window_glass')) {
            glassMesh = obj;
          } else if (!bodyMesh) {
            bodyMesh = obj;
          }
        });
        if (!bodyMesh) {
          reject(new Error(`No body mesh in prop GLB: ${url}`));
          return;
        }
        const geo = bodyMesh.geometry.clone();
        geo.applyMatrix4(bodyMesh.matrixWorld);
        const rawMat = Array.isArray(bodyMesh.material) ? bodyMesh.material[0] : bodyMesh.material;
        const mat = rawMat ? rawMat.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff });
        if (mat.isMeshStandardMaterial) {
          mat.roughness = windSway ? 0.88 : 0.84;
          mat.metalness = 0.02;
        }
        if (windSway) {
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = meadowUniforms.uTime;
            shader.uniforms.uWindDir = meadowUniforms.uWindDir;
            shader.uniforms.uWindStrength = meadowUniforms.uWindStrength;
            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                `#include <common>
                uniform float uTime;
                uniform vec2 uWindDir;
                uniform float uWindStrength;
                `
              )
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                {
                  float bW = clamp(position.y * 1.15, 0.0, 1.0);
                  float bPhase = 0.0;
                  #ifdef USE_INSTANCING
                    bPhase = instanceMatrix[3][0] * 0.65 + instanceMatrix[3][2] * 0.55;
                  #endif
                  float sway = sin(uTime * 1.65 + bPhase) * 0.65 + sin(uTime * 3.1 + bPhase * 1.7 + position.x * 2.5) * 0.35;
                  float amp = 0.028 * uWindStrength * bW * bW;
                  transformed.x += uWindDir.x * sway * amp;
                  transformed.z += uWindDir.y * sway * amp;
                }
                `
              );
          };
          mat.customProgramCacheKey = () => 'coastal_bush_sway_v1';
        }

        let glassGeo = null;
        let glassMat = null;
        if (glassMesh) {
          glassGeo = glassMesh.geometry.clone();
          glassGeo.applyMatrix4(glassMesh.matrixWorld);
          glassMat = new THREE.MeshStandardMaterial({
            color: 0xfff0b2,
            emissive: 0xffc04d,
            emissiveIntensity: 1.5,
            roughness: 0.22,
          });
        }
        resolve({ geo, mat, glassGeo, glassMat });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a Hillside Background Cottage GLB (`house_hillside_dormer.glb` / `house_hillside_stonebase.glb`)
 * returning cloned-ready `{ model, windowMat }` so multiple back-row hillside lots share one shared texture & glowing window material!
 */
export function loadHillsideCottageGlb(url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        const sharedWinMat = new THREE.MeshStandardMaterial({
          color: 0xffe4a1,
          emissive: 0xffb74d,
          emissiveIntensity: 0.45,
          roughness: 0.24,
        });
        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          const n = (obj.name || '').toLowerCase();
          if (n.includes('window_glass')) {
            obj.material = sharedWinMat;
          } else if (obj.material && obj.material.isMeshStandardMaterial) {
            obj.material.roughness = 0.87;
            obj.material.metalness = 0.0;
          }
        });
        resolve({ model, windowMat: sharedWinMat });
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * Loads a v2.0 Stillwater Isle Landmark Building or Merchant Schooner GLB.
 * Preserves matte Ghibli gouache PBR settings, extracts shared glowing `Window_Glass`,
 * plus animated sub-pivots (`Windmill_Blades` & `Ship_Sails`) when present!
 */
export function loadIslandLandmarkGlb(url) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        const windowMat = new THREE.MeshStandardMaterial({
          color: 0xffe4a1,
          emissive: 0xffb74d,
          emissiveIntensity: 0.45,
          roughness: 0.24,
        });
        let windmillBlades = null;
        let shipSails = null;

        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          const n = (obj.name || '').toLowerCase();
          if (n.includes('window_glass')) {
            obj.material = windowMat;
          } else {
            if (obj.material && obj.material.isMeshStandardMaterial) {
              obj.material.roughness = 0.86;
              obj.material.metalness = 0.0;
            }
            if (n.includes('windmill_blades')) {
              windmillBlades = obj;
            } else if (n.includes('ship_sails')) {
              shipSails = obj;
            }
          }
        });

        resolve({ model, windowMat, windmillBlades, shipSails });
      },
      undefined,
      (err) => reject(err)
    );
  });
}
