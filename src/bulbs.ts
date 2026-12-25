import * as THREE from 'three';
import { mulberry32 } from './rng';
import { GLOW_TEX } from './materials';
import { level } from './quality';

type P = THREE.Vector3 | [number, number, number];
interface Cell { pos: number[]; col: number[]; tw: number[]; size: number[]; bulbs: THREE.Matrix4[]; cols: THREE.Color[] }
interface Patch { points: THREE.Points; balls: THREE.InstancedMesh | null; total: number; at: THREE.Vector3; r: number }

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = level === 'phone' || level === 'light';
/** From here on, some of the lights are left out and the rest burn brighter: they are closer together than the screen's own dots. */
const THIN = small ? 34 : 50;
const LEAST = small ? 0.3 : 0.4;
const DOT = 0.2;
const HALO = 0.6;
const BALLS = small ? 26 : 38; // beyond this a bulb is only its glow

/** How a string behaves: a quiet shimmer, light running down it, or a slow swell of the whole string. */
export type Twinkle = 0 | 1 | 2;

/**
 * Every small festival light on the street, in patches so that only those in view are drawn.
 * "Dots" are fairy lights; "bulbs" are larger painted ones with a soft halo. Twinkling is done entirely on the graphics chip.
 */
export class Bulbs {
  private cells = new Map<string, Cell>();
  private patches: Patch[] = [];
  private r = mulberry32(404);
  private _c = new THREE.Color();
  private _v = new THREE.Vector3();
  private u = { uTime: { value: 0 }, uH: { value: 500 }, uFog: { value: 0.0115 }, map: { value: GLOW_TEX } };
  /** Behaviour given to the dots that follow, and the string they belong to. */
  twinkle: Twinkle = 0;
  string = 0;

  private cell(v: THREE.Vector3) {
    const key = `${Math.floor(v.x / 24)},${Math.abs(v.z) < 11.5 ? 'street' : Math.floor(v.z / 30)}`;
    let c = this.cells.get(key);
    if (!c) this.cells.set(key, (c = { pos: [], col: [], tw: [], size: [], bulbs: [], cols: [] }));
    return c;
  }

  dot(p: P, hex: number, base?: THREE.Matrix4) {
    const v = Array.isArray(p) ? this._v.set(p[0], p[1], p[2]) : this._v.copy(p);
    if (base) v.applyMatrix4(base);
    const c = this.cell(v);
    this._c.set(hex);
    c.pos.push(v.x, v.y, v.z);
    c.col.push(this._c.r * 1.75, this._c.g * 1.75, this._c.b * 1.75);
    c.tw.push(this.twinkle ? this.string : this.r(), this.twinkle);
    c.size.push(DOT);
  }

  bulb(p: P, hex: number, size = 1, base?: THREE.Matrix4) {
    const v = Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : p.clone();
    if (base) v.applyMatrix4(base);
    const c = this.cell(v);
    const k = new THREE.Color(hex);
    c.bulbs.push(new THREE.Matrix4().compose(v, new THREE.Quaternion(), new THREE.Vector3(size, size * 1.3, size)));
    c.cols.push(k);
    c.pos.push(v.x, v.y, v.z);
    c.col.push(k.r, k.g, k.b);
    c.tw.push(this.r(), 0);
    c.size.push(HALO);
  }

  build(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime, uH, uFog;
        attribute vec3 aCol; attribute vec2 aTw; attribute vec2 aSize; // size, order of leaving
        varying vec3 vC; varying float vCore;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = max(-mv.z, 0.1);
          float share = clamp(${THIN.toFixed(1)} / d, ${LEAST.toFixed(2)}, 1.0);
          float stay = clamp((share * 1.06 - aSize.y) / 0.06, 0.0, 1.0);
          float b = 0.86 + 0.14 * sin(uTime * (1.2 + aTw.x * 2.0) + aTw.x * 40.0);
          if (aTw.y > 1.5) b = 0.74 + 0.4 * sin(uTime * 1.1 + aTw.x * 6.2832);
          else if (aTw.y > 0.5) b = 0.72 + 1.5 * pow(fract(position.y * 0.24 + uTime * 0.3 + aTw.x), 7.0);
          float px = aSize.x * uH * 0.5 / d;
          float fog = uFog * d;
          vCore = step(0.5, aSize.x);
          vC = aCol * b * stay * (1.0 + (1.0 / share - 1.0) * 0.6) * exp(-fog * fog * 0.8);
          gl_PointSize = stay > 0.0 ? max(px, 1.6) : 0.0;
          gl_Position = stay > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying vec3 vC; varying float vCore;
        void main() {
          float a = texture2D(map, gl_PointCoord).a;
          // a bulb keeps its bright middle when its glass is too far off to draw
          float core = vCore * smoothstep(0.2, 0.12, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vC * mix(a, a * 0.5 + core * 1.3, vCore), 1.0);
        }`,
    });
    const ball = new THREE.SphereGeometry(0.075, 8, 5);
    const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.7, 1.7) });
    for (const c of this.cells.values()) {
      // a fixed shuffle decides who leaves first, so lights fade out singly and never in a block
      const n = c.size.length;
      const order = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const tw = new Float32Array(n * 2);
      const size = new Float32Array(n * 2);
      order.forEach((o, i) => {
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = c.pos[o * 3 + k]; col[i * 3 + k] = c.col[o * 3 + k]; }
        tw[i * 2] = c.tw[o * 2];
        tw[i * 2 + 1] = c.tw[o * 2 + 1];
        size[i * 2] = c.size[o];
        size[i * 2 + 1] = i / n;
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aTw', new THREE.BufferAttribute(tw, 2));
      geo.setAttribute('aSize', new THREE.BufferAttribute(size, 2));
      geo.computeBoundingSphere();
      const points = new THREE.Points(geo, mat);
      g.add(points);
      let balls: THREE.InstancedMesh | null = null;
      if (c.bulbs.length) {
        balls = new THREE.InstancedMesh(ball, glass, c.bulbs.length);
        c.bulbs.forEach((m, i) => { balls!.setMatrixAt(i, m); balls!.setColorAt(i, c.cols[i]); });
        balls.computeBoundingSphere();
        g.add(balls);
      }
      this.patches.push({ points, balls, total: n, at: geo.boundingSphere!.center, r: geo.boundingSphere!.radius });
    }
    this.cells.clear();
    g.traverse((o) => { o.updateMatrixWorld(true); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });
    return g;
  }

  /** `height` is that of the picture being drawn, in its own dots. */
  update(t: number, eye: THREE.Vector3, height: number, haze: number) {
    if (!still) this.u.uTime.value = t % 3600;
    this.u.uH.value = height;
    for (const p of this.patches) {
      const d = Math.max(0, eye.distanceTo(p.at) - p.r);
      p.points.visible = d < haze;
      const share = THREE.MathUtils.clamp(THIN / Math.max(d, 1), LEAST, 1);
      p.points.geometry.setDrawRange(0, Math.ceil(p.total * Math.min(1, share * 1.06)));
      if (p.balls) p.balls.visible = d < BALLS;
    }
  }
}

/** Points along a hanging wire between a and b. */
export function catenary(a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    out.push(p);
  }
  return out;
}
