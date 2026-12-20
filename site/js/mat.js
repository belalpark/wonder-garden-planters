// Material library. Factories take the clipping planes of the view they are for, because the detail
// view cuts the planter open and the garden view does not.
import * as THREE from 'three';
import * as TX from './tex.js';

export function makeTextures() {
  return {
    asphalt: TX.asphalt(), block: TX.blockAtlas(), cap: TX.capConcrete(), lawn: TX.lawn(), mulch: TX.mulch(),
    soilSec: TX.soilSection(), gravelSec: TX.gravelSection(), wallSec: TX.wallSection(), wicker: TX.wicker(),
    bark: TX.bark(), streaks: TX.streaks(), flora: TX.floraAtlas(), panel: TX.basketPanel(), dot: TX.softDot(),
  };
}

export function makeMaterials(T, clip = null) {
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ metalness: 0, clippingPlanes: clip }, o));

  // blocks: per-instance atlas cell (offset.xy, scale.zw)
  const block = std({ map: T.block.map, normalMap: T.block.normalMap, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.95 });
  block.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 aCell;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aCell.xy + uv * aCell.zw;\n  vNormalMapUv = vMapUv;');
  };

  const cap = std({ map: T.cap.map, normalMap: T.cap.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, color: 0xf2efe8 });
  const lawn = std({ map: T.lawn.map, normalMap: T.lawn.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 1, color: 0xd8e6c0 });
  const asphalt = std({ map: T.asphalt.map, normalMap: T.asphalt.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.93, vertexColors: true });

  // plants: double-sided cards that keep the normal they were given on both faces
  const flora = (clipped) => {
    const m = new THREE.MeshStandardMaterial({ map: T.flora, vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.74, metalness: 0, clippingPlanes: clipped ? clip : null });
    m.alphaToCoverage = true;
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
    };
    return m;
  };

  const bark = new THREE.MeshStandardMaterial({ map: T.bark.map, normalMap: T.bark.normalMap, vertexColors: true, roughness: 0.92, metalness: 0 });
  const birch = new THREE.MeshStandardMaterial({ map: T.bark.birch, vertexColors: true, roughness: 0.8, metalness: 0 });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 });
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  const matteClip = std({ vertexColors: true, roughness: 0.86 });
  const wicker = new THREE.MeshStandardMaterial({ map: T.wicker.map, roughness: 0.7, metalness: 0, color: 0xe2c794 });
  const panel = new THREE.MeshStandardMaterial({ map: T.panel, roughness: 0.6, metalness: 0 });

  return { block, cap, lawn, asphalt, flora: flora(true), floraFree: flora(false), bark, birch, metal, matte, matteClip, wicker, panel, std, T };
}
