import * as THREE from 'three';
import { SIMPLER } from './batch';

function starPts(r: number, inner: number, points: number) {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 ? r * inner : r;
    out.push(new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k));
  }
  return out;
}
/** Star outline, one unit in radius, facing +z. */
export const STAR_FRAME = (() => {
  const s = new THREE.Shape(starPts(1, 0.45, 5));
  s.holes.push(new THREE.Path(starPts(0.76, 0.42, 5).reverse()));
  return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
})();
export const STAR_SOLID = new THREE.ExtrudeGeometry(new THREE.Shape(starPts(1, 0.45, 5)), {
  depth: 0.12, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.05, bevelSegments: 1,
});
function bellPts(k: number) {
  const p: [number, number][] = [[-0.8, -0.7], [-0.52, -0.3], [-0.45, 0.35], [-0.2, 0.75], [0.2, 0.75], [0.45, 0.35], [0.52, -0.3], [0.8, -0.7]];
  return p.map(([x, y]) => new THREE.Vector2(x * k, y * k));
}
export const BELL_FRAME = (() => {
  const s = new THREE.Shape(bellPts(1));
  s.holes.push(new THREE.Path(bellPts(0.78).reverse()));
  return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
})();

/** Soft irregular mound or foliage clump: a sphere pushed about by smooth waves. */
export function lump(seed: number, amount = 0.16, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 3.7 + seed * 1.7) + Math.sin(v.z * 4.3 + seed * 2.3) * 0.6;
    v.multiplyScalar(1 + n * amount);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // analytic-ish smooth normals: the clump is close to a sphere
  const nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
export const LUMPS = [1, 2, 3, 4].map((s) => {
  const g = lump(s * 7.3, 0.07);
  SIMPLER.set(g, [lump(s * 7.3, 0.07, 2), lump(s * 7.3, 0.07, 1)]);
  return g;
});
/** Upper cap of a lump, for snow resting on top. */
export const CAP = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
