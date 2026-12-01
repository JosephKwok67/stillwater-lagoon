import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MODEL_PATHS } from '../core/assetRegistry.js';

const loader = new GLTFLoader();
const TILE = 1024;

export async function createDecorBatch(ids, capacity, night) {
  const models = await Promise.all(ids.map((id) => loader.loadAsync(MODEL_PATHS.props[`decor_${id}`])));
  const canvas = document.createElement('canvas');
  canvas.width = TILE * 2;
  canvas.height = TILE;
  const paint = canvas.getContext('2d');
  const geometries = [];

  for (let lane = 0; lane < models.length; lane++) {
    const scene = models[lane].scene;
    scene.updateMatrixWorld(true);
    const pieces = [];
    scene.traverse((child) => { if (child.isMesh) pieces.push(child); });
    const solid = pieces.find((child) => !/lamp_glass/i.test(child.name));
    if (!solid?.material?.map?.image) throw new Error(`Missing gouache atlas in decor_${ids[lane]}`);
    paint.drawImage(solid.material.map.image, lane * TILE, 0, TILE, TILE);

    for (const child of pieces) {
      const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
      geo.applyMatrix4(child.matrixWorld);
      for (const key of Object.keys(geo.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'uv') geo.deleteAttribute(key);
      }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const count = geo.attributes.position.count;
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      const uv = geo.attributes.uv;
      for (let i = 0; i < count; i++) {
        uv.setXY(i, (lane + (0.5 + THREE.MathUtils.clamp(uv.getX(i), 0, 1) * (TILE - 1)) / TILE) * 0.5, uv.getY(i));
      }
      geo.setAttribute('decorLane', new THREE.BufferAttribute(new Float32Array(count).fill(lane), 1));
      geo.setAttribute('decorLamp', new THREE.BufferAttribute(new Float32Array(count).fill(/lamp_glass/i.test(child.name) ? 1 : 0), 1));
      geometries.push(geo);
    }
  }

  const geometry = mergeGeometries(geometries);
  for (const piece of geometries) piece.dispose();
  if (!geometry) throw new Error('Decor atlas mesh is incompatible');
  const variants = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  geometry.setAttribute('decorVariant', variants);
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.86 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.decorNight = night;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float decorLane;
      attribute float decorLamp;
      attribute float decorVariant;
      varying float decorEmissive;
    `).replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed *= 1.0 - step(0.5, abs(decorLane - decorVariant));
      decorEmissive = decorLamp;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float decorNight;
      varying float decorEmissive;
    `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.44, 0.12) * decorEmissive * decorNight;
    `);
  };
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float decorLane;
      attribute float decorVariant;
    `).replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed *= 1.0 - step(0.5, abs(decorLane - decorVariant));
    `);
  };
  depthMat.customProgramCacheKey = () => 'v23_decor_depth_v1';

  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = `V23_Decor_${ids.join('_')}`;
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = depthMat;
  mesh.frustumCulled = false;
  return { ids, mesh, variants };
}
