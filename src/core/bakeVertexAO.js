import * as THREE from 'three';

/**
 * Baked Vertex Contact AO & Hand-Painted Ghibli Texture Helper (`src/core/bakeVertexAO.js`).
 *
 * Bakes smooth vertical Contact Ambient Occlusion + subtle warm-cool Ghibli sky/ground
 * shading directly into `geometry.attributes.color` at creation time (ZERO per-frame GPU cost!),
 * and provides a shared cached loader for our existing Codex hand-painted seamless PBR textures
 * (`public/assets/textures/ghibli/tex_*.jpg`) with automatic sRGB + max anisotropy setup.
 */

const _sharedTexCache = new Map();
let _texLoader = null;

/**
 * Bakes subtle contact AO darkening near the base (`minY`) and airy sunlit lift near the top (`maxY`)
 * directly into vertex colors, preserving any existing vertex colors multiplicatively.
 */
export function bakeVertexContactAO(
  geometry,
  {
    bottomShade = 0.68,
    topLift = 1.06,
    warmTint = 0xfff8ec,
    coolShadow = 0xdbe9f2,
  } = {}
) {
  if (!geometry?.attributes?.position) return geometry;
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const minY = bb ? bb.min.y : 0;
  const spanY = Math.max(0.001, (bb ? bb.max.y : 1) - minY);

  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const existing = geometry.attributes.color;
  const colors = new Float32Array(pos.count * 3);

  const cTop = new THREE.Color(warmTint);
  const cBot = new THREE.Color(coolShadow);
  const cMix = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const hNorm = Math.max(0, Math.min(1, (pos.getY(i) - minY) / spanY));
    const ny = norm ? Math.max(-1, Math.min(1, norm.getY(i))) : 0.3;
    // Contact AO combines height above base + upward sky normal exposure
    const skyVis = Math.max(0, Math.min(1, hNorm * 0.68 + (ny * 0.5 + 0.5) * 0.32));
    const shade = bottomShade + (topLift - bottomShade) * Math.pow(skyVis, 0.72);
    cMix.copy(cBot).lerp(cTop, skyVis);

    const baseR = existing ? existing.getX(i) : 1;
    const baseG = existing ? existing.getY(i) : 1;
    const baseB = existing ? existing.getZ(i) : 1;

    colors[i * 3] = Math.min(1, baseR * cMix.r * shade);
    colors[i * 3 + 1] = Math.min(1, baseG * cMix.g * shade);
    colors[i * 3 + 2] = Math.min(1, baseB * cMix.b * shade);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Loads and caches a seamless hand-painted Ghibli PBR texture from `assets/textures/ghibli/`.
 * Safe in headless Node unit tests (returns `null` when `document` is absent).
 */
export function getSharedGhibliTexture(filename, { repeatX = 1, repeatY = 1, anisotropy = 8 } = {}) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const key = `${filename}:${repeatX}x${repeatY}`;
  if (_sharedTexCache.has(key)) return _sharedTexCache.get(key);

  if (!_texLoader) _texLoader = new THREE.TextureLoader();
  const baseUrl = `assets/textures/ghibli/${filename}`;
  const tex = _texLoader.load(baseUrl);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  _sharedTexCache.set(key, tex);
  return tex;
}

/**
 * Upgrades texture anisotropic filtering across all loaded meshes in a scene/group
 * so oblique 4K views of piers, rooftops, cobblestone plazas & sandy beaches stay razor sharp!
 */
export function applyMaxAnisotropyToScene(root, maxAnisotropy = 8) {
  if (!root || typeof root.traverse !== 'function') return 0;
  const target = Math.max(1, Math.min(16, Math.floor(maxAnisotropy || 8)));
  const touched = new WeakSet();
  let count = 0;

  const boostTex = (tex) => {
    if (!tex || !tex.isTexture || touched.has(tex)) return;
    touched.add(tex);
    if ((tex.anisotropy || 1) < target) {
      tex.anisotropy = target;
      tex.needsUpdate = true;
      count += 1;
    }
  };

  root.traverse((obj) => {
    if (!obj?.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      boostTex(m.map);
      boostTex(m.normalMap);
      boostTex(m.roughnessMap);
      boostTex(m.metalnessMap);
      boostTex(m.aoMap);
      boostTex(m.emissiveMap);
    }
  });
  return count;
}
