import * as THREE from 'three';

export type W = [number, number][]; // bone index, weight
export type Paint = number | ((p: THREE.Vector3, a: number, t: number) => number);
export interface Ring { y: number; rx: number; rz: number; x?: number; z?: number }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SNOW = new THREE.Color(0xe9f0ff);

/** Collects smooth, vertex-coloured, skinned pieces into a single mesh. */
export class Sculpt {
  private pos: number[] = [];
  private col: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[] = [];
  private dust: number[] = [];
  /** 0..1: how much settled snow the next pieces collect on upward faces. */
  snow = 0;
  private c = new THREE.Color();
  /** `detail` below 1 uses fewer polygons, for people seen in a crowd. */
  constructor(private detail = 1) {}
  private few(n: number, min: number) { return Math.max(min, Math.round(n * this.detail)); }

  private vert(p: THREE.Vector3, hex: number, w: W) {
    this.pos.push(p.x, p.y, p.z);
    this.c.set(hex);
    this.col.push(this.c.r, this.c.g, this.c.b);
    let sum = 0;
    for (const x of w) sum += x[1];
    for (let i = 0; i < 4; i++) {
      this.si.push(w[i]?.[0] ?? 0);
      this.sw.push((w[i]?.[1] ?? 0) / sum);
    }
    this.dust.push(this.snow);
    return this.pos.length / 3 - 1;
  }

  /** Generic grid of rings; `at(ring, angleIndex)` gives positions. Welded around, optionally skipping faces. */
  grid(rings: number, seg: number, at: (i: number, a: number) => THREE.Vector3, paint: Paint, w: (p: THREE.Vector3) => W, skip?: (i: number, a: number, p: THREE.Vector3) => boolean) {
    const base = this.pos.length / 3;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const p = at(i, a);
      pts.push(p);
      this.vert(p, typeof paint === 'number' ? paint : paint(p, a > Math.PI ? a - Math.PI * 2 : a, i / (rings - 1)), w(p));
    }
    for (let i = 0; i < rings - 1; i++) for (let k = 0; k < seg; k++) {
      const n = (k + 1) % seg;
      if (skip) {
        let a = ((k + 0.5) / seg) * Math.PI * 2;
        if (a > Math.PI) a -= Math.PI * 2;
        if (skip(i, a, pts[i * seg + k])) continue;
      }
      const [A, B, C, D] = [base + i * seg + k, base + i * seg + n, base + (i + 1) * seg + n, base + (i + 1) * seg + k];
      this.idx.push(A, D, B, B, D, C);
    }
  }

  /** Vertical loft, rings listed top to bottom. Angle 0 faces +z (the front). */
  loft(r: Ring[], seg: number, paint: Paint, w: (p: THREE.Vector3) => W, skip?: (i: number, a: number, p: THREE.Vector3) => boolean, sub = 4) {
    seg = this.few(seg, 6);
    sub = this.few(sub, 1);
    const rings = smooth(r, sub);
    this.grid(rings.length, seg, (i, a) => V((rings[i].x ?? 0) + Math.sin(a) * rings[i].rx, rings[i].y, (rings[i].z ?? 0) + Math.cos(a) * rings[i].rz), paint, w, skip);
    return rings;
  }

  /** Loft that stands open at the front: columns run edge to edge, so the opening stays a clean line. */
  openLoft(r: Ring[], seg: number, gap: (y: number) => number, paint: Paint, w: (p: THREE.Vector3) => W, sub = 5) {
    seg = this.few(seg, 14);
    sub = this.few(sub, 2);
    const rings = smooth(r, sub);
    const turn = (a: number, y: number) => {
      const g = Math.max(0.002, gap(y));
      return g + ((a / (Math.PI * 2)) * seg / (seg - 1)) * (Math.PI * 2 - 2 * g);
    };
    this.grid(rings.length, seg, (i, a) => {
      const q = turn(a, rings[i].y);
      // edges lift away from the body a touch, like a real lapel
      const lift = 1 + 0.05 * Math.max(0, 1 - Math.min(q, Math.PI * 2 - q) / (gap(rings[i].y) + 0.25)) * Math.min(1, gap(rings[i].y) * 4);
      return V((rings[i].x ?? 0) + Math.sin(q) * rings[i].rx * lift, rings[i].y, (rings[i].z ?? 0) + Math.cos(q) * rings[i].rz * lift);
    }, (p, a, t) => {
      if (typeof paint === 'number') return paint;
      let q = turn(a < 0 ? a + Math.PI * 2 : a, p.y);
      if (q > Math.PI) q -= Math.PI * 2;
      return paint(p, q, t);
    }, w, (_i, a) => Math.abs(a) < (Math.PI / seg) * 1.5 && a < 0);
    return rings;
  }

  /** Rounded blob. `e` below 1 squares it off like a soft box. */
  blob(c: THREE.Vector3, r: [number, number, number], paint: Paint, w: W, o: { rot?: THREE.Euler; e?: number; seg?: number; from?: number; to?: number } = {}) {
    const seg = this.few(o.seg ?? 14, 6);
    const n = Math.max(5, Math.round(seg * 0.6));
    const e = o.e ?? 1;
    const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
    this.grid(n + 1, seg, (i, a) => {
      const th = THREE.MathUtils.lerp(o.from ?? 0.001, o.to ?? Math.PI - 0.001, i / n);
      const p = V(pw(Math.sin(a)) * pw(Math.sin(th)) * r[0], pw(Math.cos(th)) * r[1], pw(Math.cos(a)) * pw(Math.sin(th)) * r[2]);
      if (o.rot) p.applyEuler(o.rot);
      return p.add(c);
    }, paint, () => w);
  }

  /** Tapered tube along points; `flat` squashes it across the given normal. */
  tube(points: THREE.Vector3[], radius: (t: number) => number, paint: Paint, w: (p: THREE.Vector3, t: number) => W, o: { seg?: number; n?: number; flat?: number; face?: THREE.Vector3 | ((p: THREE.Vector3) => THREE.Vector3) } = {}) {
    const curve = new THREE.CatmullRomCurve3(points);
    const n = this.few(o.n ?? points.length * 3, 3);
    const seg = this.few(o.seg ?? 8, 4);
    let ref = V(0.13, 0.31, 0.94).normalize();
    const frames = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const p = curve.getPoint(t);
      const d = curve.getTangent(t);
      if (o.face) ref = (typeof o.face === 'function' ? o.face(p) : o.face).clone();
      const u = ref.clone().addScaledVector(d, -ref.dot(d)).normalize();
      if (!o.face) ref = u;
      return { p, u, v: u.clone().cross(d), r: i === 0 || i === n ? 0.0004 : radius(t), t };
    });
    // rounded ends: repeat the first and last centres with full radius
    const list = [frames[0], { ...frames[0], r: radius(0) }, ...frames.slice(1, -1), { ...frames[n], r: radius(1) }, frames[n]];
    this.grid(list.length, seg, (i, a) => {
      const f = list[i];
      return f.p.clone().addScaledVector(f.v, Math.sin(a) * f.r).addScaledVector(f.u, Math.cos(a) * f.r * (o.flat ?? 1));
    }, paint, (p) => {
      let best = list[0];
      let bd = Infinity;
      for (const f of list) {
        const q = f.p.distanceToSquared(p);
        if (q < bd) { bd = q; best = f; }
      }
      return w(best.p, best.t);
    });
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const n = g.attributes.normal;
    for (let i = 0; i < this.dust.length; i++) {
      if (!this.dust[i]) continue;
      const [x, y, z] = this.pos.slice(i * 3, i * 3 + 3);
      const speck = Math.sin(x * 61 + z * 47) * Math.sin(z * 83 - x * 29 + y * 37) * 0.5 + 0.5;
      const k = THREE.MathUtils.smoothstep(n.getY(i), 0.42, 0.85) * THREE.MathUtils.smoothstep(speck, 0.42, 0.72) * this.dust[i];
      this.c.fromArray(this.col, i * 3).lerp(SNOW, k).toArray(this.col, i * 3);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

function smooth(r: Ring[], sub: number): Required<Ring>[] {
  const c = new THREE.CatmullRomCurve3(r.map((k) => V(k.rx, k.y, k.rz)), false, 'centripetal');
  const o = new THREE.CatmullRomCurve3(r.map((k) => V(k.x ?? 0, k.y, k.z ?? 0)), false, 'centripetal');
  const n = (r.length - 1) * sub;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = c.getPoint(i / n);
    const b = o.getPoint(i / n);
    return { y: a.y, rx: Math.max(a.x, 0.0005), rz: Math.max(a.z, 0.0005), x: b.x, z: b.z };
  });
}
