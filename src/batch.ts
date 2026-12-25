import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

const CELL = 36;

/** One material that takes its paint from the shapes, standing in for many plain ones that differ only in colour, roughness or metalness. */
interface Folded { mat: THREE.Material; paint: [number, number, number, number] }
const shared = new Map<string, THREE.Material>();
const plain = THREE.Material.prototype.onBeforeCompile;
const BRIGHT = 8; // lights are painted brighter than white
function fold(m: THREE.Material): Folded | null {
  if (m.userData.painted) return m.userData.painted as Folded;
  if (m.onBeforeCompile !== plain || m.alphaTest) return null;
  const once = (key: string, make: () => THREE.Material) => {
    let x = shared.get(key);
    if (!x) shared.set(key, (x = make()));
    return x;
  };
  if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
    const b = m as THREE.MeshBasicMaterial;
    const c = b.color;
    if (b.transparent) {
      if (b.blending !== THREE.AdditiveBlending || b.depthWrite) return null;
      return { paint: [c.r, c.g, c.b, b.opacity], mat: once(`pool ${b.map?.uuid} ${b.side}`, () => new THREE.MeshBasicMaterial({ map: b.map, vertexColors: true, transparent: true, blending: b.blending, depthWrite: false, side: b.side })) };
    }
    if (b.map || Math.max(c.r, c.g, c.b) > BRIGHT) return null;
    return { paint: [c.r / BRIGHT, c.g / BRIGHT, c.b / BRIGHT, 1], mat: once(`glow ${b.side}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(BRIGHT, BRIGHT, BRIGHT), vertexColors: true, side: b.side })) };
  }
  const s = m as THREE.MeshStandardMaterial;
  if (s.type !== 'MeshStandardMaterial' || s.transparent || s.normalMap || s.bumpMap || s.roughnessMap || s.metalnessMap || s.aoMap || s.lightMap || s.envMap) return null;
  const warm = (s.userData.floodlit as number | undefined) ?? 0; // this wall gives off some of its own colour
  if (!warm && (s.emissiveMap || s.emissive.r + s.emissive.g + s.emissive.b > 0)) return null;
  // roughness and metalness travel together in the fourth channel
  const code = Math.round(s.metalness * 20) * 101 + Math.round(s.roughness * 100);
  return {
    paint: [s.color.r, s.color.g, s.color.b, code / 65535],
    mat: once(`solid ${s.map?.uuid} ${s.side} ${warm}`, () => {
      const x = new THREE.MeshStandardMaterial({ map: s.map, side: s.side, vertexColors: true });
      x.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <roughnessmap_fragment>', 'float paintCode = floor(vColor.a * 65535.0 + 0.5);\nfloat roughnessFactor = mod(paintCode, 101.0) / 100.0;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = floor(paintCode / 101.0) / 20.0;')
          .replace('#include <emissivemap_fragment>', warm ? `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7084, 0.4479) * ${warm.toFixed(3)};` : '');
      };
      x.customProgramCacheKey = () => `painted ${warm}`;
      return x;
    }),
  };
}
/** Shapes with plainer versions: [for large copies, for small ones]. */
export const SIMPLER = new Map<THREE.BufferGeometry, [THREE.BufferGeometry, THREE.BufferGeometry]>();
export type V3 = [number, number, number];

/** Collects geometry per material and merges it into a few draw calls. */
export class Batch {
  private groups = new Map<THREE.Material, Map<number, THREE.BufferGeometry[]>>();
  private folds = new Map<THREE.Material, Folded | null>();
  base = new THREE.Matrix4();

  add(mat: THREE.Material, geo: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    _p.set(pos[0], pos[1], pos[2]);
    _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
    _s.set(scale[0], scale[1], scale[2]);
    _m.compose(_p, _q, _s).premultiply(this.base);
    this.addMatrix(mat, geo, _m);
  }

  addMatrix(mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    const simple = SIMPLER.get(geo);
    if (simple) geo = simple[m.getMaxScaleOnAxis() < 0.5 ? 1 : 0];
    // small balls do not need a round outline
    if (geo === SPHERE && m.getMaxScaleOnAxis() < 0.32) geo = m.getMaxScaleOnAxis() < 0.12 ? BEAD : PEBBLE;
    // corners shared by several triangles are kept once
    const g = geo.clone();
    const count = g.attributes.position.count;
    if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i));
    let f = this.folds.get(mat);
    if (f === undefined) this.folds.set(mat, (f = fold(mat)));
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (f) {
      mat = f.mat;
      const p = f.paint.map((v) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 65535));
      const c = new Uint16Array(count * 4);
      for (let i = 0; i < c.length; i++) c[i] = p[i & 3];
      g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
    }
    if (f && !(mat as THREE.MeshStandardMaterial).map) g.deleteAttribute('uv');
    else if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    g.clearGroups();
    g.applyMatrix4(m);
    // split along the street, so stretches out of sight are not drawn
    const cell = Math.floor(g.attributes.position.getX(0) / CELL);
    let cells = this.groups.get(mat);
    if (!cells) this.groups.set(mat, (cells = new Map()));
    let list = cells.get(cell);
    if (!list) cells.set(cell, (list = []));
    list.push(g);
  }

  build(cast = true, receive = true): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, cells] of this.groups) for (const list of cells.values()) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = cast && !(mat as THREE.MeshBasicMaterial).isMeshBasicMaterial;
      mesh.receiveShadow = receive;
      group.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.groups.clear();
    return group;
  }
}

export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const PLANE = new THREE.PlaneGeometry(1, 1);
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
export const SPHERE = new THREE.SphereGeometry(1, 16, 10);
const PEBBLE = new THREE.SphereGeometry(1, 9, 6);
const BEAD = new THREE.SphereGeometry(1, 6, 4);
