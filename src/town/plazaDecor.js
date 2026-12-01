import * as THREE from 'three';
import { createDecorBatch } from './plazaDecorMeshes.js';
import { PEDESTAL_SKINS_BY_ID } from '../systems/longTermEcologySystem.js';

const PAIRS = [['archway', 'bunting'], ['fountain', 'clock_planter'], ['blossom_tree', 'gazebo']];
const SITES = [
  ['market_arch', 'archway', '市集花藤拱门', -4.6, -53.7, 0],
  ['market_fountain', 'fountain', '广场海豚喷泉', 0, -48.7, 0],
  ['market_clock', 'clock_planter', '广场时钟花箱', -5.2, -46.5, 0.22],
  ['market_bunting', 'bunting', '市集彩旗灯串', 5.5, -53.5, 0],
  ['bay_tree', 'blossom_tree', '南湾花树石坛', -4.7, -27.8, 0.14],
  ['bay_gazebo', 'gazebo', '南湾休憩凉亭', 5.5, -29, -0.12],
  // Straddling East Harbor cobblestone entrance & open seaside plaza (zero clipping with Customs Wharf, signpost, bench or Captain Lei!)
  ['harbor_arch', 'archway', '东港迎客拱门', 42.2, -56.4, 1.38],
  ['harbor_bunting', 'bunting', '东港彩旗灯串', 49.8, -51.4, 0.08],
];

const COLLISION = {
  archway: [[-1.42, 0, .25], [1.42, 0, .25]], bunting: [[-2.08, 0, .23], [2.08, 0, .23]],
  fountain: [[0, 0, 1.26]], clock_planter: [[0, 0, .55]],
  blossom_tree: [[0, 0, .84]], gazebo: [[-.95, -.65, .27], [.95, -.65, .27], [0, -.8, .54],
    [-.95, .7, .26], [.95, .7, .26]],
};

export function placeDecoration(state, siteId) {
  if (!SITES.some(([id]) => id === siteId) || state.plazaDecor[siteId] || !(state.economy.decorationBadges >= 1)) return false;
  state.economy.decorationBadges--;
  state.plazaDecor[siteId] = true;
  return true;
}

export function createPlazaDecor({ town, gameState, interactionSystem, eventBus, showToast, canInteract }) {
  const sites = SITES.filter(([, , , x, z]) => town.isWalkableLand(x, z)).map(([id, model, label, x, z, yaw]) => ({
    id, model, label, yaw, position: new THREE.Vector3(x, town.getWalkableElevation(x, z) + .025, z),
    circles: [],
  }));
  const night = { value: 0 };
  const batches = [];
  const requests = [];
  const shape = new THREE.CylinderGeometry(.44, .52, .075, 8);
  const base = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ color: 0xc9b182, roughness: .88 }), sites.length);
  base.name = 'V23_Decor_Foundations';
  base.castShadow = true;
  base.receiveShadow = true;
  base.frustumCulled = false;
  town.inlandVisualGroup.add(base);

  // v2.7 Single-Draw-Call Seasonal Halo Rings for customized plaza monuments
  const haloGeo = new THREE.TorusGeometry(0.95, 0.065, 8, 24);
  haloGeo.rotateX(Math.PI * 0.5);
  const haloMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfff1cc),
    emissiveIntensity: 0.45,
    roughness: 0.45,
  });
  const seasonHalos = new THREE.InstancedMesh(haloGeo, haloMat, sites.length);
  seasonHalos.name = 'V27_Pedestal_Season_Glows';
  seasonHalos.frustumCulled = false;
  seasonHalos.count = 0;
  town.inlandVisualGroup.add(seasonHalos);
  const haloColorTmp = new THREE.Color();
  const transform = new THREE.Object3D();
  let panel;
  let openSerial = 0;

  const built = (site) => Boolean(gameState.data.plazaDecor[site.id]);
  const pairIndex = (site) => PAIRS.findIndex((set) => set.includes(site.model));

  function ensureBatch(i) {
    return requests[i] ??= createDecorBatch(PAIRS[i], sites.length, night).then((batch) => {
      batches[i] = batch;
      town.inlandVisualGroup.add(batch.mesh);
      render();
      return batch;
    }).catch((error) => {
      requests[i] = undefined;
      throw error;
    });
  }

  function render() {
    base.count = 0;
    seasonHalos.count = 0;
    const skinsMap = gameState.data.economy?.longTermProgression?.pedestalSeasons || {};
    for (const batch of batches) if (batch) batch.mesh.count = 0;
    for (const site of sites) {
      transform.position.copy(site.position);
      transform.rotation.y = site.yaw;
      transform.updateMatrix();
      const batch = batches[pairIndex(site)];
      if (built(site) && batch) {
        batch.variants.setX(batch.mesh.count, batch.ids.indexOf(site.model));
        batch.mesh.setMatrixAt(batch.mesh.count++, transform.matrix);
        const skinSpec = PEDESTAL_SKINS_BY_ID[skinsMap[site.id]];
        if (skinSpec) {
          transform.position.y = site.position.y + 0.09;
          transform.updateMatrix();
          seasonHalos.setMatrixAt(seasonHalos.count, transform.matrix);
          seasonHalos.setColorAt(seasonHalos.count, haloColorTmp.setHex(skinSpec.glowHex));
          seasonHalos.count++;
        }
        if (!site.circles.length) {
          for (const [x, z, radius] of COLLISION[site.model]) {
            const loc = new THREE.Vector3(x, 0, z).applyMatrix4(transform.matrix);
            const circle = { x: loc.x, z: loc.z, radius, fullRadius: radius };
            town.addLandCollider(circle);
            site.circles.push(circle);
          }
        } else for (const circle of site.circles) circle.radius = circle.fullRadius;
      } else {
        base.setMatrixAt(base.count++, transform.matrix);
        for (const circle of site.circles) circle.radius = 0;
      }
    }
    base.instanceMatrix.needsUpdate = true;
    seasonHalos.instanceMatrix.needsUpdate = true;
    if (seasonHalos.instanceColor) seasonHalos.instanceColor.needsUpdate = true;
    for (const batch of batches) if (batch) {
      batch.variants.needsUpdate = true;
      batch.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  async function open(site) {
    const serial = ++openSerial;
    try {
      const { createDecorPanel } = await import('./plazaDecorPanel.js');
      if (serial !== openSerial) return;
      panel ??= createDecorPanel();
      panel.open(site.label, gameState.data.economy.decorationBadges, async () => {
        const state = gameState.data;
        await ensureBatch(pairIndex(site));
        if (gameState.data !== state || !placeDecoration(state, site.id)) return false;
        gameState.saveNow();
        eventBus.emit('economy:changed', state.economy);
        eventBus.emit('state:changed', state);
        showToast({ text: `「${site.label}」落成了！`, portrait: 'npc_mayor', mood: 'happy' });
        return true;
      });
    } catch (error) {
      console.error('[Plaza decor]', error);
    }
  }

  function restore() {
    render();
    for (const i of new Set(sites.filter(built).map(pairIndex))) {
      if (!batches[i]) ensureBatch(i).catch((error) => console.error('[Plaza decor]', error));
    }
  }
  for (const site of sites) {
    interactionSystem.register({
      id: `decor_${site.id}`, getPosition: () => site.position, radius: 2.1, priority: 4,
      modes: ['walking'], promptYOffset: .64, getLabel: () => `装扮街区 · ${site.label}`, canInteract: () => !built(site) && canInteract(),
      onInteract: () => open(site),
    });
  }
  restore();
  let decorState = gameState.data.plazaDecor;
  eventBus.on('ecology:pedestalSkinChanged', () => render());
  eventBus.on('state:changed', () => {
    if (decorState !== gameState.data.plazaDecor) {
      decorState = gameState.data.plazaDecor;
      restore();
    } else if (sites.some((site) => built(site) !== Boolean(site.circles.some((circle) => circle.radius)))) {
      render();
    }
  });
  return {
    isOpen: () => Boolean(panel?.isOpen()),
    close() { openSerial++; panel?.close(); },
    updateNight(amount) { night.value = Math.max(0, amount) * 1.9; },
  };
}
