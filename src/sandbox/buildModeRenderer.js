import * as THREE from 'three';
import {
  ALL_PARTS,
  getDirVector,
  getPartSpec,
  normalizeOrientation,
} from './partRegistry.js';
import { getSandboxCropSpec, keyFromWorld } from './buildGrid.js';
import { MAX_ITEM_ENTITIES, getChestSummary } from '../sim/itemTransport.js';
import { MAX_ACTIVE_WATER_CELLS, MAX_WATER_LEVEL } from '../sim/waterSim.js';

/**
 * YOIsland (YourOwnIsland) v4.0-alpha — M1/M2 Three.js InstancedMesh Build-Mode Renderer
 * (`src/sandbox/buildModeRenderer.js`).
 *
 * Rendering Guarantees (GDD §11 & §12.2–12.3):
 *   - NEVER uses `EffectComposer` (direct MSAA + ACESFilmicToneMapping only!).
 *   - One `THREE.InstancedMesh` per part type (all 4 structures + 9 M2 contraptions).
 *   - Single `THREE.InstancedMesh` for ALL rolling/floating item entities (up to 2,000 items = 1 Draw Call).
 *   - Shared UV-scrolling `InstancedMesh` for animated water-flow strips (1 Draw Call).
 *   - Translucent ghost placement preview with valid/invalid color & direction arrow.
 *   - `C`-key 60° build-mode camera pose helper & `inspectCell(wx, wy, wz)` hover inspector data getter.
 *   - Safe in headless Node tests (guards `document` cleanly).
 */

export const BUILD_MODE_CAMERA_DEFAULTS = Object.freeze({
  mode: 'build',
  pitchDeg: 60,
  distance: 26.0,
  yawDeg: 38,
  fov: 24,
});

/**
 * Computes a clean 60° elevated build-mode camera pose compatible with `src/core/cameraDirector.js`.
 */
export function getBuildModeCameraPose(
  focusTarget = { x: 0, y: 0, z: 0 },
  {
    pitchDeg = BUILD_MODE_CAMERA_DEFAULTS.pitchDeg,
    distance = BUILD_MODE_CAMERA_DEFAULTS.distance,
    yawDeg = BUILD_MODE_CAMERA_DEFAULTS.yawDeg,
    fov = BUILD_MODE_CAMERA_DEFAULTS.fov,
  } = {}
) {
  const tx = Number(focusTarget?.x) || 0;
  const ty = Number(focusTarget?.y) || 0;
  const tz = Number(focusTarget?.z) || 0;
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const yawRad = THREE.MathUtils.degToRad(yawDeg);
  const horiz = Math.cos(pitchRad) * distance;
  const vert = Math.sin(pitchRad) * distance;

  return {
    mode: 'build',
    pitchDeg,
    distance,
    yawDeg,
    fov,
    target: { x: tx, y: ty, z: tz },
    position: {
      x: tx + Math.sin(yawRad) * horiz,
      y: Math.max(1.5, ty + vert),
      z: tz + Math.cos(yawRad) * horiz,
    },
  };
}

/**
 * Applies the 60° build-mode camera pose directly to a Three.js PerspectiveCamera.
 */
export function applyBuildModeCameraPose(camera, focusTarget, options = {}) {
  const pose = getBuildModeCameraPose(focusTarget, options);
  if (camera) {
    if (Math.abs((camera.fov || 0) - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      if (typeof camera.updateProjectionMatrix === 'function') {
        camera.updateProjectionMatrix();
      }
    }
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
  }
  return pose;
}

function createWaterFlowTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#59c7ea');
  grad.addColorStop(0.5, '#7adcf7');
  grad.addColorStop(1, '#59c7ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);

  // Cozy hand-painted foam chevrons
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let y = 16; y < 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(14, y + 10);
    ctx.lineTo(32, y);
    ctx.lineTo(50, y + 10);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createPartGeometry(spec) {
  const [sx, sy, sz] = spec.visual?.size || [0.8, 0.5, 0.8];
  const shape = spec.visual?.shape || 'box';

  if (shape === 'shaft') {
    const g = new THREE.CylinderGeometry(sx * 0.5, sx * 0.5, sz, 8);
    g.rotateX(Math.PI / 2);
    return g;
  }
  if (shape === 'hand_pump' || shape === 'wind_pump') {
    const g = new THREE.CylinderGeometry(sx * 0.42, sx * 0.48, sy, 10);
    g.translate(0, sy * 0.5, 0);
    return g;
  }
  if (shape === 'windmill') {
    const g = new THREE.CylinderGeometry(0.16, 0.28, sy, 8);
    g.translate(0, sy * 0.5, 0);
    return g;
  }
  if (shape === 'chute') {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.rotateX(0.14);
    g.translate(0, sy * 0.5, 0);
    return g;
  }
  const g = new THREE.BoxGeometry(sx, sy, sz);
  g.translate(0, sy * 0.5, 0);
  return g;
}

export function createBuildModeRenderer({
  scene = null,
  buildGrid,
  waterSim = null,
  powerNet = null,
  itemTransport = null,
  maxInstancesPerPart = 1024,
  maxItemInstances = MAX_ITEM_ENTITIES,
  maxWaterStrips = MAX_ACTIVE_WATER_CELLS,
} = {}) {
  if (!buildGrid) throw new Error('createBuildModeRenderer requires buildGrid');

  const root = new THREE.Group();
  root.name = 'YOIsland_SandboxBuildRoot';

  const geometries = [];
  const materials = [];
  /** @type {Map<string, THREE.InstancedMesh>} */
  const partMeshes = new Map();

  // 1. One InstancedMesh per part type (4 structures + 9 M2 contraptions)
  // NOTE: Material color stays white (0xffffff) because Three.js multiplies `material.color * instanceColor`.
  for (const spec of ALL_PARTS) {
    const geom = createPartGeometry(spec);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: spec.id === 'wind_pump' || spec.id === 'collect_chest' ? 0.14 : 0.04,
    });
    const mesh = new THREE.InstancedMesh(geom, mat, maxInstancesPerPart);
    mesh.name = `InstancedPart_${spec.id}`;
    mesh.count = 0;
    mesh.castShadow = spec.layer === 'body';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    geometries.push(geom);
    materials.push(mat);
    partMeshes.set(spec.id, mesh);
    root.add(mesh);
  }

  // Dedicated InstancedMesh for rotating windmill cloth sails (cozy motion!)
  const sailGeom = new THREE.BoxGeometry(1.75, 0.24, 0.06);
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.85 });
  const windmillSailMesh = new THREE.InstancedMesh(sailGeom, sailMat, 256);
  windmillSailMesh.name = 'InstancedWindmillSails';
  windmillSailMesh.count = 0;
  windmillSailMesh.frustumCulled = false;
  geometries.push(sailGeom);
  materials.push(sailMat);
  root.add(windmillSailMesh);

  // Dedicated InstancedMesh for 3D crop shoots growing on free-tilled `tilled_soil` (1 Draw Call!)
  const cropGeom = new THREE.ConeGeometry(0.24, 0.56, 6);
  cropGeom.translate(0, 0.34, 0);
  const cropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const cropInstancedMesh = new THREE.InstancedMesh(cropGeom, cropMat, maxInstancesPerPart);
  cropInstancedMesh.name = 'InstancedSandboxCrops';
  cropInstancedMesh.count = 0;
  cropInstancedMesh.castShadow = true;
  cropInstancedMesh.frustumCulled = false;
  geometries.push(cropGeom);
  materials.push(cropMat);
  root.add(cropInstancedMesh);

  // Dedicated InstancedMesh for bubbling natural freshwater spring stone basins (1 Draw Call!)
  const springGeom = new THREE.TorusGeometry(0.42, 0.12, 7, 14);
  springGeom.rotateX(Math.PI / 2);
  springGeom.translate(0, 0.14, 0);
  const springMat = new THREE.MeshStandardMaterial({ color: 0x72c8e8, emissive: 0x26759c, emissiveIntensity: 0.35, roughness: 0.38 });
  const springInstancedMesh = new THREE.InstancedMesh(springGeom, springMat, 64);
  springInstancedMesh.name = 'InstancedWaterSprings';
  springInstancedMesh.count = 0;
  springInstancedMesh.frustumCulled = false;
  geometries.push(springGeom);
  materials.push(springMat);
  root.add(springInstancedMesh);

  // 2. Single InstancedMesh for ALL rolling/floating item entities (max 2000 = 1 Draw Call)
  const itemGeom = new THREE.DodecahedronGeometry(0.18, 0);
  const itemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
  const itemInstancedMesh = new THREE.InstancedMesh(itemGeom, itemMat, Math.min(maxItemInstances, MAX_ITEM_ENTITIES));
  itemInstancedMesh.name = 'InstancedTransportItems';
  itemInstancedMesh.count = 0;
  itemInstancedMesh.frustumCulled = false;
  geometries.push(itemGeom);
  materials.push(itemMat);
  root.add(itemInstancedMesh);

  // 3. Shared UV-scrolling animated water-flow strip InstancedMesh (1 Draw Call)
  // NOTE: Material color stays white (0xffffff) so freshwater/seawater instanceColors aren't darkened.
  const waterFlowTexture = createWaterFlowTexture();
  const waterStripGeom = new THREE.PlaneGeometry(0.46, 0.96);
  waterStripGeom.rotateX(-Math.PI / 2);
  const waterStripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: waterFlowTexture,
    transparent: true,
    opacity: 0.82,
    roughness: 0.25,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const waterStripMesh = new THREE.InstancedMesh(
    waterStripGeom,
    waterStripMat,
    Math.min(maxWaterStrips, MAX_ACTIVE_WATER_CELLS)
  );
  waterStripMesh.name = 'InstancedWaterFlowStrips';
  waterStripMesh.count = 0;
  waterStripMesh.frustumCulled = false;
  geometries.push(waterStripGeom);
  materials.push(waterStripMat);
  root.add(waterStripMesh);

  // 4. Ghost placement preview mesh (translucent mint valid / coral invalid + direction arrow)
  const ghostGroup = new THREE.Group();
  ghostGroup.name = 'BuildGhostPreview';
  ghostGroup.visible = false;

  const ghostBoxGeom = new THREE.BoxGeometry(0.92, 0.56, 0.92);
  ghostBoxGeom.translate(0, 0.28, 0);
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x5ee098,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const ghostBodyMesh = new THREE.Mesh(ghostBoxGeom, ghostMat);
  ghostGroup.add(ghostBodyMesh);

  const arrowGeom = new THREE.ConeGeometry(0.16, 0.42, 6);
  arrowGeom.rotateX(-Math.PI / 2);
  arrowGeom.translate(0, 0.64, -0.34);
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
  const ghostArrowMesh = new THREE.Mesh(arrowGeom, arrowMat);
  ghostGroup.add(ghostArrowMesh);

  geometries.push(ghostBoxGeom, arrowGeom);
  materials.push(ghostMat, arrowMat);
  root.add(ghostGroup);

  // 5. Subtle 1m grid helper shown only in Build Mode
  const gridHelper = new THREE.GridHelper(32, 32, 0xf2d084, 0xd9e8df);
  gridHelper.position.y = 0.03;
  gridHelper.visible = false;
  root.add(gridHelper);

  if (scene) {
    scene.add(root);
  }

  // Internal state & reusable transform scratchpad
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const windmillPositions = [];

  let buildModeActive = false;
  let sliceY = null; // Tab floor-slice filter (null = show all layers)
  let lastGridVersion = -1;
  let bladeAngle = 0;
  let lastWaterStripCount = -1;
  let lastItemCount = -1;
  let lastSailCount = -1;
  let lastSpringCount = -1;
  let lastSpringSliceY = undefined;
  let waterSyncAccum = 1;

  function setBuildModeActive(active, { focusX = 0, focusY = 0, focusZ = 0 } = {}) {
    buildModeActive = Boolean(active);
    gridHelper.visible = buildModeActive;
    if (buildModeActive) {
      gridHelper.position.set(Math.floor(focusX), Math.floor(focusY) + 0.03, Math.floor(focusZ));
    } else {
      ghostGroup.visible = false;
    }
    return buildModeActive;
  }

  function setGridFocus(focusX = 0, focusY = 0, focusZ = 0) {
    if (!buildModeActive) return;
    const gx = Math.floor(Number(focusX) || 0);
    const gy = Math.max(0, Math.floor(Number(focusY) || 0));
    const gz = Math.floor(Number(focusZ) || 0);
    gridHelper.position.set(gx, gy + 0.03, gz);
  }

  function setSliceY(y) {
    sliceY = y === null || y === undefined ? null : Math.floor(Number(y));
    lastGridVersion = -1;
    return sliceY;
  }

  function setGhostPreview({ visible = true, wx = 0, wy = 0, wz = 0, partId = null, orientation = 0, valid = true } = {}) {
    if (!visible || !partId) {
      ghostGroup.visible = false;
      return;
    }
    const spec = getPartSpec(partId);
    const dir = getDirVector(normalizeOrientation(orientation));
    const [sx, sy, sz] = spec?.visual?.size || [0.9, 0.55, 0.9];

    ghostGroup.visible = true;
    ghostGroup.position.set(Math.floor(wx) + 0.5, Math.floor(wy), Math.floor(wz) + 0.5);
    ghostGroup.rotation.y = dir.yaw;
    ghostBodyMesh.scale.set(sx / 0.92, Math.max(0.2, sy / 0.56), sz / 0.92);
    ghostMat.color.setHex(valid ? 0x5ee098 : 0xe85d56);
    ghostArrowMesh.visible = spec?.rotatable !== false;
  }

  function syncGridInstances(force = false) {
    const ver = buildGrid.getVersion();
    if (!force && ver === lastGridVersion) return;
    lastGridVersion = ver;

    /** @type {Map<string, number>} */
    const counts = new Map();
    for (const id of partMeshes.keys()) counts.set(id, 0);
    windmillPositions.length = 0;
    let cropIdx = 0;

    for (const cell of buildGrid.cells.values()) {
      if (sliceY !== null && cell.wy > sliceY) continue;

      const layers = [cell.ground, cell.body];
      for (const part of layers) {
        if (!part) continue;
        const mesh = partMeshes.get(part.partId);
        if (!mesh) continue;
        const idx = counts.get(part.partId) || 0;
        if (idx >= maxInstancesPerPart) continue;

        const spec = getPartSpec(part.partId);
        const dir = getDirVector(part.orientation);

        dummy.position.set(cell.wx + 0.5, cell.wy, cell.wz + 0.5);
        dummy.rotation.set(0, dir.yaw, 0);
        dummy.scale.set(1, 1, 1);

        // Visual state feedback (e.g. open wood_sluice raises gate; wet soil darkens)
        if (part.partId === 'wood_sluice' && part.state?.open) {
          dummy.position.y += 0.24;
          dummy.scale.set(1, 0.45, 1);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);

        // Per-instance color tinting
        let tintHex = spec?.visual?.colorHex ?? 0xffffff;
        if (part.partId === 'tilled_soil') {
          if (part.state?.cropId) {
            const crop = getSandboxCropSpec(part.state.cropId);
            const stage = Math.max(1, Number(part.state.growthStage) || 1);
            if (stage >= 3) {
              tintHex = crop?.fruitHex ?? 0xf0c24b;
            } else if (part.state?.soilState === 'watered') {
              tintHex = spec?.visual?.wetColorHex ?? 0x543620;
            }
            if (cropIdx < maxInstancesPerPart) {
              const sScale = stage >= 3 ? 1.15 : stage === 2 ? 0.78 : 0.44;
              dummy.position.set(cell.wx + 0.5, cell.wy + 0.06, cell.wz + 0.5);
              dummy.rotation.set(0, ((cell.wx * 13 + cell.wz * 7) % 6) * 0.5, 0);
              dummy.scale.set(sScale, sScale, sScale);
              dummy.updateMatrix();
              cropInstancedMesh.setMatrixAt(cropIdx, dummy.matrix);
              tmpColor.setHex(stage >= 3 ? (crop?.fruitHex ?? 0xf0c24b) : (crop?.leafHex ?? 0x76b852));
              cropInstancedMesh.setColorAt(cropIdx, tmpColor);
              cropIdx += 1;
            }
          } else if (part.state?.soilState === 'watered') {
            tintHex = spec?.visual?.wetColorHex ?? 0x543620;
          }
        } else if (part.partId === 'wood_sluice' && part.state?.open) {
          tintHex = 0x7cb862;
        }
        tmpColor.setHex(tintHex);
        mesh.setColorAt(idx, tmpColor);

        if (part.partId === 'windmill') {
          windmillPositions.push({
            wx: cell.wx + 0.5,
            wy: cell.wy + 1.65,
            wz: cell.wz + 0.5,
            yaw: dir.yaw,
            cellX: cell.wx,
            cellY: cell.wy,
            cellZ: cell.wz,
          });
        }

        counts.set(part.partId, idx + 1);
      }
    }

    for (const [partId, mesh] of partMeshes.entries()) {
      const c = counts.get(partId) || 0;
      mesh.count = c;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    cropInstancedMesh.count = cropIdx;
    cropInstancedMesh.instanceMatrix.needsUpdate = true;
    if (cropInstancedMesh.instanceColor) cropInstancedMesh.instanceColor.needsUpdate = true;
  }

  function syncSpringMarkers() {
    const curSize = waterSim?.naturalSources ? waterSim.naturalSources.size : 0;
    if (curSize === lastSpringCount && lastSpringSliceY === sliceY) return;
    lastSpringSliceY = sliceY;
    if (!waterSim?.naturalSources || curSize === 0) {
      springInstancedMesh.count = 0;
      lastSpringCount = 0;
      return;
    }
    let idx = 0;
    for (const s of waterSim.naturalSources.values()) {
      if (sliceY !== null && s.wy > sliceY) continue;
      if (idx >= springInstancedMesh.instanceMatrix.count) break;
      dummy.position.set(s.wx + 0.5, s.wy + 0.02, s.wz + 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      springInstancedMesh.setMatrixAt(idx, dummy.matrix);
      idx += 1;
    }
    springInstancedMesh.count = idx;
    springInstancedMesh.instanceMatrix.needsUpdate = true;
    lastSpringCount = curSize;
  }

  function syncWaterStrips() {
    if (!waterSim) {
      if (lastWaterStripCount !== 0) {
        waterStripMesh.count = 0;
        lastWaterStripCount = 0;
      }
      return;
    }
    let idx = 0;
    for (const w of waterSim.waterCells.values()) {
      if (w.level <= 0) continue;
      if (sliceY !== null && w.wy > sliceY) continue;
      if (idx >= waterStripMesh.instanceMatrix.count) break;

      const dir = getDirVector(w.flowDir ?? 1);
      const heightRatio = Math.max(0.2, w.level / MAX_WATER_LEVEL);
      dummy.position.set(w.wx + 0.5, w.wy + (w.inChannel ? 0.24 : 0.08 + heightRatio * 0.14), w.wz + 0.5);
      dummy.rotation.set(0, dir.yaw, 0);
      dummy.scale.set(w.inChannel ? 0.85 : 1.75, 1, 1);
      dummy.updateMatrix();
      waterStripMesh.setMatrixAt(idx, dummy.matrix);

      tmpColor.setHex(w.waterType === 'seawater' ? 0x2e82ad : 0x62ccf0);
      waterStripMesh.setColorAt(idx, tmpColor);
      idx += 1;
    }
    if (idx === 0 && lastWaterStripCount === 0) return;
    waterStripMesh.count = idx;
    waterStripMesh.instanceMatrix.needsUpdate = true;
    if (waterStripMesh.instanceColor) waterStripMesh.instanceColor.needsUpdate = true;
    lastWaterStripCount = idx;
  }

  function syncItemEntities(elapsedTime = 0) {
    if (!itemTransport) {
      if (lastItemCount !== 0) {
        itemInstancedMesh.count = 0;
        lastItemCount = 0;
      }
      return;
    }
    const list = itemTransport.getEntities();
    let idx = 0;
    for (let i = 0; i < list.length && idx < itemInstancedMesh.instanceMatrix.count; i++) {
      const it = list[i];
      if (sliceY !== null && it.cellY > sliceY) continue;
      const bob = Math.sin(elapsedTime * 5 + it.id) * 0.04;
      dummy.position.set(it.wx, it.wy + bob, it.wz);
      dummy.rotation.set(elapsedTime * 2.2 + it.id, elapsedTime * 1.4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      itemInstancedMesh.setMatrixAt(idx, dummy.matrix);

      tmpColor.setHex(it.colorHex || 0xf0c24b);
      itemInstancedMesh.setColorAt(idx, tmpColor);
      idx += 1;
    }
    if (idx === 0 && lastItemCount === 0) return;
    itemInstancedMesh.count = idx;
    itemInstancedMesh.instanceMatrix.needsUpdate = true;
    if (itemInstancedMesh.instanceColor) itemInstancedMesh.instanceColor.needsUpdate = true;
    lastItemCount = idx;
  }

  function syncWindmillSails(dt, windSpeed = 1.0) {
    if (windmillPositions.length === 0) {
      if (lastSailCount !== 0) {
        windmillSailMesh.count = 0;
        lastSailCount = 0;
      }
      return;
    }
    bladeAngle = (bladeAngle + dt * 2.2 * Math.max(0.2, windSpeed)) % (Math.PI * 2);
    let idx = 0;
    for (const wm of windmillPositions) {
      const info = powerNet ? powerNet.getNodeInfo(wm.cellX, wm.cellY, wm.cellZ) : null;
      const spin = info && !info.clearanceOk ? 0 : bladeAngle;
      // Two crossed blades per windmill
      for (let b = 0; b < 2 && idx < windmillSailMesh.instanceMatrix.count; b++) {
        dummy.position.set(wm.wx, wm.wy, wm.wz);
        dummy.rotation.set(0, wm.yaw, spin + (b * Math.PI) / 2);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        windmillSailMesh.setMatrixAt(idx, dummy.matrix);
        idx += 1;
      }
    }
    windmillSailMesh.count = idx;
    windmillSailMesh.instanceMatrix.needsUpdate = true;
    lastSailCount = idx;
  }

  function update(dt = 0.016, elapsedTime = 0, { windSpeed = 1.0 } = {}) {
    syncGridInstances(false);
    syncSpringMarkers();
    waterSyncAccum += Math.min(dt, 0.1);
    if (waterSyncAccum >= 0.25) {
      waterSyncAccum = 0;
      syncWaterStrips();
    }
    syncItemEntities(elapsedTime);
    syncWindmillSails(dt, windSpeed);

    if (waterFlowTexture && lastWaterStripCount > 0) {
      waterFlowTexture.offset.y = (waterFlowTexture.offset.y - dt * 1.35) % 1;
    }
  }

  /**
   * Hover Contraption Inspector (GDD §11.2: water level, power satisfaction, chest stock, crop status).
   */
  function inspectCell(wx, wy, wz) {
    const gx = Math.floor(Number(wx) || 0);
    const gy = Math.floor(Number(wy) || 0);
    const gz = Math.floor(Number(wz) || 0);
    const key = keyFromWorld(gx, gy, gz);
    const cell = buildGrid.getCell(gx, gy, gz);
    const water = waterSim ? waterSim.getWaterAt(gx, gy, gz) : null;
    const power = powerNet ? powerNet.getNodeInfo(gx, gy, gz) : null;
    const chest = cell?.body?.partId === 'collect_chest' ? getChestSummary(cell) : null;
    const itemsHere = itemTransport ? itemTransport.getItemsAt(gx, gy, gz) : [];

    let groundPart = null;
    if (cell?.ground) {
      const gSpec = getPartSpec(cell.ground.partId);
      let cropSummary = null;
      if (cell.ground.partId === 'tilled_soil') {
        const st = cell.ground.state;
        const crop = st.cropId ? getSandboxCropSpec(st.cropId) : null;
        cropSummary = {
          soilState: st.soilState,
          cropId: st.cropId,
          cropNameZh: crop?.nameZh || null,
          growthDays: st.growthDays || 0,
          growthStage: st.growthStage || 0,
          ripe: buildGrid.isCropRipe(gx, gy, gz),
        };
      }
      groundPart = {
        partId: cell.ground.partId,
        nameZh: gSpec?.nameZh || cell.ground.partId,
        orientation: cell.ground.orientation,
        state: cell.ground.state,
        cropSummary,
      };
    }

    let bodyPart = null;
    if (cell?.body) {
      const bSpec = getPartSpec(cell.body.partId);
      bodyPart = {
        partId: cell.body.partId,
        nameZh: bSpec?.nameZh || cell.body.partId,
        orientation: cell.body.orientation,
        state: cell.body.state,
      };
    }

    const summaryLinesZh = [];
    if (bodyPart) summaryLinesZh.push(`机关：${bodyPart.nameZh}（朝向 ${getDirVector(bodyPart.orientation).labelZh}）`);
    if (groundPart) {
      if (groundPart.cropSummary) {
        const cs = groundPart.cropSummary;
        const soilText = cs.soilState === 'watered' ? '已润水' : '待浇水';
        const cropText = cs.cropNameZh
          ? `${cs.cropNameZh}（${cs.ripe ? '已成熟' : `生长第 ${cs.growthDays} 天`}）`
          : '空田';
        summaryLinesZh.push(`田地：${soilText} · ${cropText}`);
      } else {
        summaryLinesZh.push(`地面：${groundPart.nameZh}`);
      }
    }
    if (water) {
      summaryLinesZh.push(
        `水位：${water.level}/${MAX_WATER_LEVEL}（${water.waterType === 'seawater' ? '海水' : '淡水'}）`
      );
    }
    if (power) {
      const pct = Math.round(power.satisfaction * 100);
      const clearWarn = power.role === 'generator' && !power.clearanceOk ? ' · 需离地 ≥ 3 格' : '';
      summaryLinesZh.push(
        `转力网 #${power.networkId}：供给 ${power.supply.toFixed(1)} / 需求 ${power.demand.toFixed(1)}（满足率 ${pct}%${clearWarn}）`
      );
    }
    if (chest) {
      summaryLinesZh.push(`收集箱库存：${chest.usedSlots}/${chest.maxSlots} 格（共 ${chest.totalItems} 件）`);
    }
    if (itemsHere.length > 0) {
      summaryLinesZh.push(`流动中物品：${itemsHere.length} 件`);
    }

    return {
      wx: gx,
      wy: gy,
      wz: gz,
      key,
      chunkKey: cell?.chunkKey || key.split('|')[0],
      hasContent: Boolean(groundPart || bodyPart || water || itemsHere.length > 0),
      groundPart,
      bodyPart,
      water: water
        ? {
            level: water.level,
            maxLevel: MAX_WATER_LEVEL,
            waterType: water.waterType,
            flowDir: water.flowDir,
            inChannel: water.inChannel,
          }
        : null,
      power,
      chest,
      itemsHere: itemsHere.length,
      summaryLinesZh,
    };
  }

  function getRenderStats() {
    let activePartInstances = 0;
    for (const m of partMeshes.values()) activePartInstances += m.count;
    return {
      partMeshTypes: partMeshes.size,
      activePartInstances,
      activeWaterStrips: waterStripMesh.count,
      activeItemInstances: itemInstancedMesh.count,
      activeWindmillSails: windmillSailMesh.count,
      buildModeActive,
      sliceY,
    };
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    if (waterFlowTexture) waterFlowTexture.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    gridHelper.geometry?.dispose?.();
    if (Array.isArray(gridHelper.material)) {
      gridHelper.material.forEach((m) => m.dispose());
    } else {
      gridHelper.material?.dispose?.();
    }
  }

  return {
    root,
    partMeshes,
    itemInstancedMesh,
    waterStripMesh,
    windmillSailMesh,
    ghostGroup,
    setBuildModeActive,
    setGridFocus,
    setSliceY,
    setGhostPreview,
    syncGridInstances,
    update,
    inspectCell,
    getBuildModeCameraPose,
    applyBuildModeCameraPose,
    getRenderStats,
    dispose,
  };
}
