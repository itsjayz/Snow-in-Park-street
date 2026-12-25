import * as THREE from 'three';
import { Tree } from './ctx';
import { groundY, L } from './layout';
import { GLOW_TEX } from './materials';
import { STAR_SOLID } from './shapes';

export type Kind = 'bulb' | 'star' | 'bell';
interface Piece { kind: Kind; color: number; m: THREE.Matrix4 }
export const COLOURS: [string, number][] = [['Gold', 0xffb52e], ['Red', 0xff3b30], ['Green', 0x2fcf68], ['Blue', 0x4f7dff], ['Pink', 0xff62b4], ['White', 0xfff1d6]];
const MAX = 200; // of each kind
const KEY = 'park-street-ornaments';

const BELL = new THREE.LatheGeometry([[0.02, 1], [0.24, 0.94], [0.42, 0.66], [0.5, 0.1], [0.62, -0.32], [0.9, -0.62], [0.84, -0.68], [0, -0.55]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
const SHAPES: Record<Kind, { g: THREE.BufferGeometry; s: number }> = { bulb: { g: new THREE.SphereGeometry(1, 14, 10), s: 0.1 }, star: { g: STAR_SOLID, s: 0.13 }, bell: { g: BELL, s: 0.13 } };

/** Ornaments the player has hung, on any tree. */
export class Ornaments {
  list: Piece[] = [];
  private mesh = {} as Record<Kind, THREE.InstancedMesh>;
  private halo: THREE.Points;
  private ray = new THREE.Raycaster();

  constructor(scene: THREE.Scene) {
    for (const k of ['bulb', 'star', 'bell'] as const) {
      // self-lit enough to read at night, with a shine from the street
      const m = new THREE.InstancedMesh(SHAPES[k].g, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: k === 'bell' ? 0.6 : 0.2 }), MAX);
      (m.material as THREE.MeshStandardMaterial).onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.95;');
      };
      m.count = 0;
      m.setColorAt(0, new THREE.Color());
      m.frustumCulled = false;
      scene.add((this.mesh[k] = m));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 9), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 9), 3));
    g.setDrawRange(0, 0);
    this.halo = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.75, map: GLOW_TEX, vertexColors: true, color: new THREE.Color(0.7, 0.7, 0.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.frustumCulled = false;
    scene.add(this.halo);
    try {
      for (const [k, c, ...n] of JSON.parse(localStorage.getItem(KEY) ?? '[]') as [Kind, number, ...number[]][]) {
        if (!(k in SHAPES) || !COLOURS[c] || n.length !== 7 || !n.every(Number.isFinite)) continue;
        this.list.push({ kind: k, color: c, m: new THREE.Matrix4().compose(new THREE.Vector3(n[0], n[1], n[2]), new THREE.Quaternion(n[3], n[4], n[5], n[6]).normalize(), new THREE.Vector3().setScalar(SHAPES[k].s)) });
      }
    } catch { /* unreadable save: start with bare trees */ }
    this.draw();
  }

  /** Simple shapes standing in for a tree's boughs and trunk, to find where a tap lands. */
  shape(t: Tree) {
    const g = new THREE.Group();
    const y = L.kerbH;
    if (t.big) {
      const pts = Array.from({ length: 24 }, (_, i) => new THREE.Vector2(2.95 * Math.pow(1 - i / 23, 0.9) + 0.2, (i / 23) * t.h));
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      m.position.set(t.x, y + 1.05, t.z);
      g.add(m);
    } else {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18));
      crown.position.set(t.x, y + t.h + 0.12 * t.s, t.z);
      crown.scale.set(t.s * 0.98, t.s * 0.56, t.s * 0.98);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, t.h * 0.8, 14));
      trunk.position.set(t.x, y + t.h * 0.4, t.z);
      g.add(crown, trunk);
    }
    g.updateMatrixWorld(true);
    return g;
  }

  /** Hang something where this screen point (−1 to 1) meets the tree. Returns the place, or null for a miss. */
  hang(shape: THREE.Group, x: number, y: number, cam: THREE.Camera, kind: Kind, color: number) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), cam);
    const h = this.ray.intersectObject(shape, true)[0];
    if (!h?.face) return null;
    if (this.list.filter((p) => p.kind === kind).length >= MAX) this.list.splice(this.list.findIndex((p) => p.kind === kind), 1);
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    if (n.dot(this.ray.ray.direction) > 0) n.negate();
    const p = h.point.clone().addScaledVector(n, 0.05);
    p.y = Math.max(p.y, groundY(p.x, p.z) + 0.3);
    // upright, turned to face outwards, with a slight tilt so no two hang alike
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(n.x, n.z), (Math.random() - 0.5) * 0.35, 'YXZ'));
    this.list.push({ kind, color, m: new THREE.Matrix4().compose(p, q, new THREE.Vector3().setScalar(SHAPES[kind].s)) });
    this.draw();
    this.save();
    return p;
  }
  undo() {
    this.list.pop();
    this.draw();
    this.save();
  }
  private save() {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const round = (n: number) => Math.round(n * 1000) / 1000;
    try { localStorage.setItem(KEY, JSON.stringify(this.list.map((o) => { o.m.decompose(p, q, s); return [o.kind, o.color, ...[p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(round)]; }))); } catch { /* private window */ }
  }
  private draw() {
    const n = { bulb: 0, star: 0, bell: 0 };
    const at = this.halo.geometry.attributes;
    const v = new THREE.Vector3();
    this.list.forEach((o, i) => {
      const c = new THREE.Color(COLOURS[o.color][1]);
      this.mesh[o.kind].setMatrixAt(n[o.kind], o.m);
      this.mesh[o.kind].setColorAt(n[o.kind]++, c);
      v.setFromMatrixPosition(o.m);
      at.position.setXYZ(i, v.x, v.y, v.z);
      at.color.setXYZ(i, c.r, c.g, c.b);
    });
    for (const k of ['bulb', 'star', 'bell'] as const) {
      const m = this.mesh[k];
      m.count = n[k];
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
    }
    at.position.needsUpdate = at.color.needsUpdate = true;
    this.halo.geometry.setDrawRange(0, this.list.length);
  }
}
