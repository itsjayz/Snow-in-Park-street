import * as THREE from 'three';
import { Sculpt, W, Ring } from './sculpt';
import { mulberry32 } from './rng';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const DOWN = V(0, -1, 0);

export interface Look {
  height: number;
  shoulder: number; // half width
  skin: number;
  lips: number;
  hair: 'curls' | 'swept' | 'bob';
  hairColor: number;
  coat: number;
  lining: number;
  hem: number; // fraction of height where the coat ends
  flare: number;
  open: number; // how far the coat front stands open
  top: number;
  skirt?: number;
  legs: number;
  shoes: number;
  scarf?: { color: number; pattern?: number; fly?: boolean };
  glasses?: boolean;
  earrings?: boolean;
  bag?: number;
  backpack?: number;
  beanie?: number;
  puffer?: boolean;
  smile: 'open' | 'soft';
  lashes: number;
  seed: number;
}

const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'fingL', 'armR', 'foreR', 'handR', 'fingR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'eyeL', 'eyeR', 'lidL', 'lidR', 'brow', 'tail'] as const;
type BoneName = (typeof NAMES)[number];
const B = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<BoneName, number>;

function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, side: THREE.DoubleSide });
  // gentle rim so silhouettes stay readable against the dark street
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
       totalEmissiveRadiance += diffuseColor.rgb * 0.05 + (diffuseColor.rgb * 0.5 + 0.06) * vec3(0.75, 0.82, 1.15) * rim * 0.55;`,
    );
  };
  return m;
}
const MAT = material();

export interface Goal { pos: THREE.Vector3; weight: number; fingers?: THREE.Vector3; palm?: THREE.Vector3; curl?: number }

/** A stylised, fully skinned figure built in code. Faces +z; the left side is +x. */
export class Person {
  group = new THREE.Group();
  mesh: THREE.SkinnedMesh;
  bones = {} as Record<BoneName, THREE.Bone>;
  yaw = 0;
  phase = 0;
  speed = 0;
  /** World point to look at, or null for ahead. */
  look: THREE.Vector3 | null = null;
  /** Takes over from ordinary behaviour just before each pose: throwing, singing, lying down. */
  act: ((me: Person, dt: number) => void) | null = null;
  /** 0 standing, 1 squatting. */
  crouch = 0;
  /** 0 upright, 1 flat on the back with the feet where they stood; `wings` spreads arms and legs. */
  lie = 0;
  wings = 0;
  goals: Record<'L' | 'R', Goal> = { L: { pos: V(0, 0, 0), weight: 0 }, R: { pos: V(0, 0, 0), weight: 0 } };
  private w = { L: 0, R: 0 };
  private lookYaw = 0;
  private lookPitch = 0;
  private t: number;
  private blink = 2;
  private d: ReturnType<typeof dims>;

  /** `body` shares one mesh between many people. */
  constructor(public spec: Look, body?: THREE.BufferGeometry) {
    this.group.rotation.order = 'YXZ';
    this.d = dims(spec);
    this.t = spec.seed * 3.7;
    const bind = this.skeleton();
    const mesh = new THREE.SkinnedMesh(body ?? sculpt(spec, this.d), MAT);
    mesh.add(this.bones.hips);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bind));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.group.add(mesh);
  }

  /** Set when something moved after the last pose. */
  stale = true;
  private posed = true;
  /** For a crowd: the scene would otherwise recompute every joint of every person on every frame, posed or not. */
  thrifty() {
    const all = this.group.updateMatrixWorld.bind(this.group);
    this.group.updateMatrixWorld = () => {
      if (!this.stale) return;
      this.stale = false;
      this.posed = true;
      all(true);
    };
    const s = this.mesh.skeleton;
    const send = s.update.bind(s);
    s.update = () => {
      if (!this.posed) return;
      this.posed = false;
      send();
    };
  }

  private skeleton() {
    const p = positions(this.d);
    const parents: Partial<Record<BoneName, BoneName>> = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', foreL: 'armL', handL: 'foreL', fingL: 'handL', armR: 'chest', foreR: 'armR', handR: 'foreR', fingR: 'handR', legL: 'hips', shinL: 'legL', footL: 'shinL', legR: 'hips', shinR: 'legR', footR: 'shinR', eyeL: 'head', eyeR: 'head', lidL: 'head', lidR: 'head', brow: 'head', tail: 'chest' };
    for (const n of NAMES) {
      const b = (this.bones[n] = new THREE.Bone());
      const par = parents[n];
      b.position.copy(p[n]);
      if (par) {
        b.position.sub(p[par]);
        this.bones[par].add(b);
      }
    }
    return NAMES.map((n) => this.bones[n]);
  }

  private worn: { bone: THREE.Object3D; from: THREE.Bone; rest: THREE.Quaternion }[] = [];
  private wornHips = { offset: V(0, 0, 0), bone: null as THREE.Object3D | null };
  private wornBrow: { bone: THREE.Object3D; rest: THREE.Vector3 } | null = null;
  private lift = 0;
  private import: THREE.Object3D | null = null;
  private blinkers: { mesh: THREE.Mesh; i: number }[] = [];

  /** Wear an imported character. The built-in skeleton keeps doing the acting and the import copies it. */
  adopt(model: THREE.Object3D, found: Record<string, THREE.Object3D>, next: Record<string, string>) {
    if (this.import) this.group.remove(this.import);
    this.import = model;
    this.blinkers = [];
    const at = (j: string) => found[j].getWorldPosition(new THREE.Vector3());
    const gap = (a: string, b: string) => at(a).distanceTo(at(b));
    const eye = found.eyeL ? at('eyeL').y : at('head').y + 0.1;
    const d = this.d;
    Object.assign(d, { hips: at('legL').y, knee: at('shinL').y, ankle: at('footL').y, thigh: gap('legL', 'shinL'), shin: gap('shinL', 'footL'), shoulder: at('armL').y, sw: Math.abs(at('armL').x) - 0.018, upper: gap('armL', 'foreL'), fore: gap('foreL', 'handL'), headC: at('head').y, head: eye });
    const p = positions(d);
    p.hips.y = d.hips;
    for (const n of NAMES) {
      const par = this.bones[n].parent as THREE.Bone;
      const pn = NAMES.find((k) => this.bones[k] === par);
      this.bones[n].position.copy(p[n]);
      if (pn) this.bones[n].position.sub(p[pn]);
    }
    const rootInv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.worn = NAMES.filter((n) => found[n]).map((n) => {
      const rest = rootInv.clone().multiply(found[n].getWorldQuaternion(new THREE.Quaternion()));
      // limbs may rest in a T or A pose; swing them to hang straight down first
      const tip = n.startsWith('hand') || n.startsWith('fing'); // these follow the forearm's line
      const from = tip ? `fore${n.slice(4)}` : next[n] ? n : null;
      const to = tip ? `hand${n.slice(4)}` : next[n];
      if (from && to) rest.premultiply(new THREE.Quaternion().setFromUnitVectors(at(to).sub(at(from)).normalize(), DOWN));
      return { bone: found[n], from: this.bones[n], rest };
    });
    // parents before children, whatever order the file used
    const depth = (o: THREE.Object3D): number => (o.parent ? 1 + depth(o.parent) : 0);
    this.worn.sort((a, b) => depth(a.bone) - depth(b.bone));
    this.wornBrow = found.brow ? { bone: found.brow, rest: found.brow.position.clone() } : null;
    this.wornHips = { bone: found.hips, offset: at('hips').sub(V(0, d.hips, 0)) };
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      const i = m.morphTargetDictionary?.blink;
      if (i !== undefined) this.blinkers.push({ mesh: m, i });
    });
    this.mesh.visible = false;
    this.group.add(model);
  }

  private wear(shut: number) {
    if (!this.worn.length) return;
    const g = this.group.getWorldQuaternion(new THREE.Quaternion());
    const inv = g.clone().invert();
    const q = new THREE.Quaternion();
    const hips = this.wornHips.bone!;
    const pos = this.bones.hips.getWorldPosition(new THREE.Vector3()).add(this.wornHips.offset.clone().applyQuaternion(g));
    hips.parent!.updateWorldMatrix(true, false);
    hips.position.copy(hips.parent!.worldToLocal(pos));
    for (const { bone, from, rest } of this.worn) {
      const want = g.clone().multiply(inv.clone().multiply(from.getWorldQuaternion(q))).multiply(rest);
      bone.parent!.updateWorldMatrix(true, false);
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want));
    }
    if (this.wornBrow) {
      const { bone, rest } = this.wornBrow;
      const up = V(0, this.lift, 0).applyQuaternion(this.bones.head.getWorldQuaternion(q));
      bone.parent!.updateWorldMatrix(true, false);
      bone.position.copy(bone.parent!.worldToLocal(bone.parent!.localToWorld(rest.clone()).add(up)));
    }
    hips.updateWorldMatrix(false, true);
    for (const { mesh, i } of this.blinkers) mesh.morphTargetInfluences![i] = shut;
  }

  get eyeHeight() { return this.d.head; }

  update(dt: number) {
    const b = this.bones;
    const d = this.d;
    this.t += dt;
    this.act?.(this, dt);
    this.group.rotation.set(-this.lie * Math.PI / 2, this.yaw, 0);
    if (this.lie) this.group.position.y += 0.15 * this.lie;
    const c = this.crouch;
    let slide = 0;
    const amp = clamp(this.speed / 1.25, 0, 1.25);
    const stride = (0.82 + 0.3 * this.speed) * (this.spec.height / 1.7);
    this.phase += (this.speed * dt * Math.PI * 2) / stride;
    const s = Math.sin(this.phase);
    const breathe = Math.sin(this.t * 1.5);
    let reach = 0;
    for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      const sw = s * k;
      const lift = Math.max(0, Math.cos(this.phase) * k);
      const th = -sw * 0.47 * amp - lift * 0.12 * amp - 1.45 * c;
      const kn = 0.04 + lift * 0.85 * amp + Math.max(0, -sw) * 0.12 * amp + 2.05 * c;
      slide += (d.thigh * Math.sin(th) + d.shin * Math.sin(th + kn)) / 2;
      b[`leg${side}`].rotation.set(th, 0, k * 0.015);
      b[`shin${side}`].rotation.x = kn;
      b[`foot${side}`].rotation.x = -(th + kn) + (lift * 0.35 - Math.max(0, sw) * 0.2 + Math.max(0, -sw) * 0.25) * amp;
      reach = Math.max(reach, d.thigh * Math.cos(th) + d.shin * Math.cos(th + kn));
      b[`arm${side}`].rotation.set(sw * 0.42 * amp - 0.02, 0, k * (0.1 + 0.02 * breathe * (1 - amp)));
      b[`fore${side}`].rotation.set(-0.2 - 0.25 * amp - Math.max(0, -sw) * 0.25 * amp, 0, 0);
      b[`hand${side}`].rotation.set(0, 0, 0);
      b[`fing${side}`].rotation.set(0, 0, -k * 0.35);
    }
    if (this.lie > 0) for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      const open = this.wings * this.lie;
      b[`arm${side}`].rotation.set(-0.1 * this.lie, 0, k * (0.1 + (0.25 + 1.95 * open) * this.lie));
      b[`fore${side}`].rotation.x = -0.2 * (1 - this.lie);
      b[`leg${side}`].rotation.z = k * (0.05 + 0.34 * open);
    }
    const sway = Math.sin(this.t * 0.6) * (1 - Math.min(amp, 1));
    b.hips.position.y = d.ankle + reach + 0.004;
    b.hips.position.x = sway * 0.012;
    b.hips.position.z = c ? slide * Math.min(1, c * 4) : 0; // keep the feet under the body

    b.hips.rotation.set(0, s * 0.09 * amp, Math.cos(this.phase) * 0.03 * amp);
    b.spine.rotation.set(0.62 * c + 0.03 * amp + 0.012 * breathe, -s * 0.07 * amp, -Math.cos(this.phase) * 0.025 * amp);
    b.chest.rotation.set(0.014 * breathe, -s * 0.08 * amp, 0);
    b.tail.rotation.set(Math.sin(this.t * 2.1) * 0.08 + 0.12 * amp, Math.sin(this.t * 1.3) * 0.1, Math.sin(this.t * 1.7) * 0.07);

    // gaze: head takes most of the turn, the eyes finish it
    let ty = Math.sin(this.t * 0.31) * 0.12;
    let tp = 0;
    if (this.look) {
      const v = this.look.clone().sub(this.group.position);
      v.y -= d.head;
      ty = Math.atan2(v.x, v.z) - this.yaw;
      ty = clamp(Math.atan2(Math.sin(ty), Math.cos(ty)), -1.35, 1.35);
      tp = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.85, 0.6);
    }
    const k = 1 - Math.exp(-dt * 4);
    this.lookYaw += (ty - this.lookYaw) * k;
    this.lookPitch += (tp - this.lookPitch) * k;
    b.neck.rotation.set(this.lookPitch * 0.3, this.lookYaw * 0.35, 0);
    b.head.rotation.set(this.lookPitch * 0.5, this.lookYaw * 0.45, Math.sin(this.t * 0.7) * 0.025);
    const ey = clamp(ty - this.lookYaw * 0.8, -0.38, 0.38);
    const ep = clamp(tp - this.lookPitch * 0.8, -0.28, 0.24);
    for (const side of ['L', 'R'] as const) b[`eye${side}`].rotation.set(ep, ey, 0);
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.8 + Math.random() * 3.6;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    b.lidL.rotation.x = b.lidR.rotation.x = clamp(shut * 1.3 + ep * 0.6, -0.2, 1.3);
    this.lift = clamp(-this.lookPitch, 0, 0.5) * 0.014;
    b.brow.position.y = positions(d).brow.y - d.headC + this.lift;

    this.stale = true;
    this.group.updateMatrixWorld(true);
    for (const side of ['L', 'R'] as const) {
      const g = this.goals[side];
      this.w[side] += (g.weight - this.w[side]) * (1 - Math.exp(-dt * 7));
      if (this.w[side] > 0.004) this.reachFor(side, g, smoothstep(this.w[side], 0, 1));
    }
    this.wear(shut);
  }

  /** Two-bone reach so the wrist lands on the goal. */
  private reachFor(side: 'L' | 'R', g: Goal, w: number) {
    const b = this.bones;
    const k = side === 'L' ? 1 : -1;
    const [arm, fore, hand] = [b[`arm${side}`], b[`fore${side}`], b[`hand${side}`]];
    const p = b.chest.worldToLocal(g.pos.clone()).sub(arm.position);
    const [a, c] = [this.d.upper, this.d.fore];
    const len = clamp(p.length(), Math.abs(a - c) + 0.02, a + c - 0.002);
    const dir = p.normalize();
    const pole = V(k * 0.5, -0.45, -0.75);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = (a * a + len * len - c * c) / (2 * a * len);
    const up = dir.clone().multiplyScalar(cos).addScaledVector(pole, Math.sqrt(Math.max(0, 1 - cos * cos)));
    const lo = dir.clone().multiplyScalar(len).addScaledVector(up, -a).normalize();
    const qa = new THREE.Quaternion().setFromUnitVectors(DOWN, up);
    const qf = new THREE.Quaternion().setFromUnitVectors(DOWN, lo.applyQuaternion(qa.clone().invert()));
    arm.quaternion.slerp(qa, w);
    fore.quaternion.slerp(qf, w);
    if (g.fingers && g.palm) {
      // fingers and palm are given relative to the way the person faces
      const Y = g.fingers.clone().negate().normalize();
      const X = g.palm.clone().multiplyScalar(-k);
      X.addScaledVector(Y, -X.dot(Y)).normalize();
      const m = new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y));
      arm.updateMatrixWorld(true);
      const world = this.group.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromRotationMatrix(m));
      hand.quaternion.slerp(fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world), w);
    }
    if (g.curl !== undefined) b[`fing${side}`].rotation.z = lerp(b[`fing${side}`].rotation.z, -k * g.curl, w);
    arm.updateMatrixWorld(true);
  }

  /** A point given in the person's own space (x left, y up, z forward), in world space. */
  local(x: number, y: number, z: number) {
    return V(x, y, z).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.group.position);
  }
  wrist(side: 'L' | 'R') {
    const worn = this.worn.find((x) => x.from === this.bones[`hand${side}`]);
    return (worn?.bone ?? this.bones[`hand${side}`]).getWorldPosition(new THREE.Vector3());
  }
}

/* ------------------------------------------------------------------ proportions */
function dims(s: Look) {
  const H = s.height;
  const hips = H * 0.505;
  const knee = H * 0.275;
  const ankle = 0.075;
  return { H, hips, knee, ankle, thigh: hips - knee, shin: knee - ankle, headC: H - 0.185, head: H - 0.18, shoulder: H - 0.415, sw: s.shoulder, upper: H * 0.163, fore: H * 0.147 };
}
type D = ReturnType<typeof dims>;
const EYE = { x: 0.054, y: 0.002, z: 0.1, r: 0.04 };

function positions(d: D): Record<BoneName, THREE.Vector3> {
  const ax = d.sw + 0.018;
  const el = d.shoulder - d.upper;
  const wr = el - d.fore;
  const h = V(0, d.headC, 0);
  const mk = (k: number) => ({ arm: V(k * ax, d.shoulder, 0), fore: V(k * ax, el, 0), hand: V(k * ax, wr, 0), fing: V(k * ax, wr - 0.09, 0), leg: V(k * 0.082, d.hips, 0), shin: V(k * 0.082, d.knee, 0), foot: V(k * 0.082, d.ankle, 0), eye: h.clone().add(V(k * EYE.x, EYE.y, EYE.z)) });
  const [l, r] = [mk(1), mk(-1)];
  return {
    hips: V(0, d.hips, 0), spine: V(0, d.hips + 0.12, 0), chest: V(0, d.shoulder - 0.15, 0), neck: V(0, d.shoulder + 0.045, -0.008), head: h,
    armL: l.arm, foreL: l.fore, handL: l.hand, fingL: l.fing, armR: r.arm, foreR: r.fore, handR: r.hand, fingR: r.fing,
    legL: l.leg, shinL: l.shin, footL: l.foot, legR: r.leg, shinR: r.shin, footR: r.foot,
    eyeL: l.eye, eyeR: r.eye, lidL: l.eye.clone(), lidR: r.eye.clone(), brow: h.clone().add(V(0, 0.066, 0.12)), tail: V(0.09, d.shoulder + 0.05, -0.05),
  };
}

/* ------------------------------------------------------------------ modelling */
const mix = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(k, 0, 1)).getHex();

export const JOINTS = B;
/** A lighter body for the crowd, and where its joints sit at rest. */
export function crowdBody(s: Look, detail: number) {
  const d = dims(s);
  return { geometry: sculpt(s, d, detail), joints: positions(d), index: B };
}

function sculpt(s: Look, d: D, detail = 1) {
  const g = new Sculpt(detail);
  const R = mulberry32(s.seed * 97);
  const P = positions(d);
  const HC = d.headC;
  const body = (p: THREE.Vector3): W => {
    const a = smoothstep(p.y, d.hips + 0.02, d.hips + 0.2);
    const c = smoothstep(p.y, d.shoulder - 0.22, d.shoulder - 0.08);
    return [[B.hips, (1 - a) + 1e-4], [B.spine, a * (1 - c)], [B.chest, a * c]];
  };
  // cloth below the hips swings partly with whichever leg it lies over
  const cloth = (follow: number) => (p: THREE.Vector3): W => {
    if (p.y > d.hips) return body(p);
    const k = smoothstep(d.hips - p.y, 0, 0.42) * follow;
    const l = smoothstep(p.x, -0.13, 0.13);
    return [[B.hips, 1 - k + 1e-4], [B.legL, k * l], [B.legR, k * (1 - l)]];
  };

  /* legs and shoes */
  for (const [k, leg, shin, foot] of [[1, B.legL, B.shinL, B.footL], [-1, B.legR, B.shinR, B.footR]] as const) {
    const x = k * 0.082;
    const w = (p: THREE.Vector3): W => {
      const q = smoothstep(p.y, d.knee - 0.06, d.knee + 0.06);
      return [[leg, q + 1e-4], [shin, 1 - q]];
    };
    g.loft([{ y: d.hips + 0.03, rx: 0.062, rz: 0.088, x }, { y: d.hips - 0.1, rx: 0.074, rz: 0.09, x }, { y: d.knee, rx: 0.064, rz: 0.068, x }, { y: d.knee - 0.14, rx: 0.058, rz: 0.062, x }, { y: d.ankle + 0.03, rx: 0.057, rz: 0.062, x }, { y: d.ankle, rx: 0.05, rz: 0.055, x }], 16, s.legs, w);
    const fw: W = [[foot, 1]];
    g.blob(V(x, 0.055, 0.045), [0.05, 0.055, 0.122], s.shoes, fw, { e: 0.75, seg: 16 });
    g.blob(V(x, 0.014, 0.045), [0.052, 0.015, 0.125], mix(s.shoes, 0x0a0808, 0.6), fw, { e: 0.5, seg: 16 });
    g.loft([{ y: 0.19, rx: 0.062, rz: 0.068, x }, { y: 0.12, rx: 0.056, rz: 0.066, x, z: 0.005 }, { y: 0.06, rx: 0.053, rz: 0.075, x, z: 0.01 }], 14, s.shoes, () => [[foot, 0.6], [shin, 0.4]]);
  }

  /* jumper, skirt */
  const sh = d.shoulder;
  g.loft([{ y: sh + 0.075, rx: 0.062, rz: 0.062 }, { y: sh + 0.045, rx: 0.075, rz: 0.072 }, { y: sh, rx: s.shoulder * 0.8, rz: 0.088 }, { y: sh - 0.15, rx: s.shoulder * 0.86, rz: 0.108, z: 0.008 }, { y: d.hips + 0.12, rx: s.shoulder * 0.74, rz: 0.098 }, { y: d.hips - 0.03, rx: s.shoulder * 0.8 + 0.012, rz: 0.11 }], 28, (p, a) => mix(s.top, 0x6a5040, 0.13 + 0.13 * Math.sin(a * 34 + Math.sin(p.y * 70) * 0.7)), body);
  if (s.skirt) g.loft([{ y: d.hips + 0.12, rx: s.shoulder * 0.76, rz: 0.1 }, { y: d.hips - 0.05, rx: 0.138, rz: 0.122 }, { y: d.H * 0.225, rx: 0.185, rz: 0.165 }], 30, (_p, a) => mix(s.skirt!, 0x1a0808, 0.25 + 0.25 * Math.sin(a * 15)), cloth(0.62));
  // neck
  const neckW = (p: THREE.Vector3): W => {
    const q = smoothstep(p.y, sh + 0.05, sh + 0.12);
    return [[B.chest, 1 - q + 1e-4], [B.neck, q]];
  };
  g.loft([{ y: HC - 0.07, rx: 0.052, rz: 0.054, z: -0.01 }, { y: sh + 0.05, rx: 0.052, rz: 0.054, z: -0.008 }, { y: sh + 0.01, rx: 0.07, rz: 0.06 }], 14, mix(s.skin, 0x5a2a1a, 0.2), neckW);
  g.loft([{ y: sh + 0.1, rx: 0.061, rz: 0.062, z: -0.006 }, { y: sh + 0.075, rx: 0.068, rz: 0.068, z: -0.005 }, { y: sh + 0.035, rx: 0.08, rz: 0.075 }], 18, s.top, neckW);

  /* coat */
  const hem = d.H * s.hem;
  const f = s.flare;
  const coat: Ring[] = [
    { y: sh + 0.062, rx: 0.075, rz: 0.073, z: -0.008 },
    { y: sh + 0.035, rx: s.shoulder * 0.72, rz: 0.092, z: -0.004 },
    { y: sh - 0.005, rx: s.shoulder + 0.012, rz: 0.108 },
    { y: sh - 0.13, rx: s.shoulder + 0.006, rz: 0.13, z: 0.006 },
    { y: d.hips + 0.13, rx: s.shoulder * 0.86 + 0.012, rz: 0.122 },
    { y: d.hips - 0.04, rx: s.shoulder * 0.92 + 0.02, rz: 0.142 },
    { y: (d.hips + hem) / 2, rx: s.shoulder + 0.02 + f * 0.5, rz: 0.158 + f * 0.45 },
    { y: hem, rx: s.shoulder + 0.03 + f, rz: 0.17 + f * 0.9 },
  ];
  if (s.puffer) coat.splice(5, 3, { y: d.hips - 0.02, rx: s.shoulder * 0.95 + 0.02, rz: 0.145 }, { y: hem, rx: s.shoulder * 0.9 + 0.012, rz: 0.135 });
  const gap = (y: number) => {
    const v = smoothstep(y, d.hips + 0.16, sh + 0.03) * 0.62;
    const low = smoothstep(d.hips - y, 0, 0.4) * 0.32;
    return s.puffer ? smoothstep(y, sh - 0.02, sh + 0.05) * 0.5 : s.open + v + low;
  };
  g.snow = 0.85;
  const dark = mix(s.coat, 0x05050c, 0.35);
  const lapel = mix(s.coat, 0xffffff, 0.09);
  const rings = g.openLoft(coat, 64, gap, (p, a) => {
    const e = Math.abs(a) - gap(p.y);
    const weave = (Math.sin(p.y * 170) * Math.sin(a * 60)) * 0.035;
    if (s.puffer) return mix(s.coat, 0x04060c, 0.42 * Math.pow(Math.abs(Math.cos((p.y - hem) * 38)), 9) + (Math.abs(a) < 0.05 ? 0.4 : 0));
    if (p.y > d.hips + 0.16 && e < 0.42) return e > 0.36 ? dark : lapel;
    if (e < 0.06) return dark;
    return mix(s.coat, 0x04040a, 0.06 + weave + (p.y < hem + 0.02 ? 0.2 : 0));
  }, s.puffer ? body : cloth(0.5));
  /** Point on the coat surface at height y and angle a, pushed out by `o`. */
  const on = (y: number, a: number, o = 0) => {
    let i = 0;
    while (i < rings.length - 2 && rings[i + 1].y > y) i++;
    const [u, v] = [rings[i], rings[i + 1]];
    const t = clamp((u.y - y) / Math.max(1e-5, u.y - v.y), 0, 1);
    return V(Math.sin(a) * (lerp(u.rx, v.rx, t) + o), y, lerp(u.z, v.z, t) + Math.cos(a) * (lerp(u.rz, v.rz, t) + o));
  };
  // collar
  g.tube(Array.from({ length: 9 }, (_, i) => {
    const a = lerp(0.75, Math.PI * 2 - 0.75, i / 8);
    return V(Math.sin(a) * 0.088, sh + 0.06 - Math.max(0, Math.cos(a)) * 0.05, Math.cos(a) * 0.088 - 0.006);
  }), () => 0.03, lapel, () => [[B.chest, 1]], { seg: 8, n: 26, flat: 0.5, face: (p) => V(p.x, 0.02, p.z).normalize() });
  g.snow = 0;
  if (!s.puffer) for (const y of [d.hips + 0.13, d.hips + 0.01, d.hips - 0.12]) {
    const p = on(y, -(gap(y) + 0.17), 0.006);
    g.blob(p, [0.014, 0.014, 0.008], 0x2a1a14, cloth(0.5)(p), { seg: 10 });
  }

  /* sleeves and hands */
  for (const [k, arm, fore, hand, fing] of [[1, B.armL, B.foreL, B.handL, B.fingL], [-1, B.armR, B.foreR, B.handR, B.fingR]] as const) {
    const x = P.armL.x * k;
    const el = P.foreL.y;
    const wr = P.handL.y;
    const w = (p: THREE.Vector3): W => {
      const q = smoothstep(p.y, el - 0.055, el + 0.055);
      const c = smoothstep(p.y, sh - 0.01, sh + 0.05) * 0.55;
      return [[arm, q * (1 - c) + 1e-4], [fore, 1 - q], [B.chest, q * c]];
    };
    const fat = s.puffer ? 0.01 : 0;
    g.snow = 0.8;
    g.loft([{ y: sh + 0.024, rx: 0.012, rz: 0.02, x: x - k * 0.045 }, { y: sh + 0.012, rx: 0.04, rz: 0.05, x: x - k * 0.026 }, { y: sh - 0.03, rx: 0.06 + fat, rz: 0.07 + fat, x: x - k * 0.004 }, { y: sh - 0.12, rx: 0.064 + fat, rz: 0.07 + fat, x }, { y: el, rx: 0.058 + fat, rz: 0.062 + fat, x }, { y: wr + 0.09, rx: 0.056 + fat, rz: 0.06 + fat, x }, { y: wr + 0.012, rx: s.puffer ? 0.045 : 0.06, rz: s.puffer ? 0.048 : 0.064, x }], 20,
      (p) => s.puffer ? mix(s.coat, 0x04060c, 0.42 * Math.pow(Math.abs(Math.cos((p.y - wr) * 40)), 9)) : p.y < wr + 0.07 && p.y > wr + 0.06 ? dark : s.coat, w, undefined, 5);
    g.snow = 0;
    g.loft([{ y: wr + 0.05, rx: 0.044, rz: 0.047, x }, { y: wr - 0.004, rx: 0.036, rz: 0.04, x }, { y: wr - 0.014, rx: 0.026, rz: 0.03, x }], 14, s.top, () => [[fore, 1]]);
    const hw: W = [[hand, 1]];
    const tone = mix(s.skin, 0xd86a4a, 0.12);
    g.loft([{ y: wr + 0.02, rx: 0.019, rz: 0.024, x }, { y: wr - 0.03, rx: 0.02, rz: 0.034, x }, { y: wr - 0.075, rx: 0.018, rz: 0.04, x }, { y: wr - 0.1, rx: 0.012, rz: 0.036, x }], 14, tone, () => hw);
    for (let i = 0; i < 4; i++) {
      const z = 0.029 - i * 0.0195;
      const l = [0.068, 0.076, 0.07, 0.056][i];
      g.tube([V(x, wr - 0.085, z), V(x - k * 0.002, wr - 0.09 - l * 0.55, z * 1.05), V(x - k * 0.01, wr - 0.09 - l, z)], (t) => 0.0112 - t * 0.0025, tone, (_p, t) => (t < 0.15 ? hw : [[fing, 1]]), { seg: 7, n: 6 });
    }
    g.tube([V(x, wr - 0.025, 0.024), V(x - k * 0.006, wr - 0.055, 0.054), V(x - k * 0.012, wr - 0.09, 0.06)], (t) => 0.0135 - t * 0.003, tone, () => hw, { seg: 7, n: 6 });
  }

  /* head */
  const hw: W = [[B.head, 1]];
  const slim = s.hair === 'swept' ? 1 : 0;
  const skull = (v: THREE.Vector3, o = 0) => {
    const low = Math.max(0, -v.y);
    const x = v.x * (0.133 - slim * 0.006 + o) * (1 - 0.34 * Math.pow(low, 1.5));
    const y = v.y * (0.158 + o) * (1 + slim * 0.05 * low);
    const z = v.z * (0.146 + o) * (1 - 0.1 * low) + low * low * 0.022 * (v.z > 0 ? 1 : 0.2);
    return V(x, y + HC, z);
  };
  const face = (x: number, y: number, out = 0) => {
    const v = V(x / 0.13, y / 0.16, 0);
    for (let i = 0; i < 10; i++) {
      v.z = Math.sqrt(Math.max(0.05, 1 - v.x * v.x - v.y * v.y));
      const p = skull(v);
      v.x += (x - p.x) / 0.14;
      v.y += (y - (p.y - HC)) / 0.16;
    }
    v.z = Math.sqrt(Math.max(0.05, 1 - v.x * v.x - v.y * v.y));
    return skull(v).add(V(0, 0, out));
  };
  const cheek = face(0.074, -0.042);
  g.grid(27, 36, (i, a) => {
    const th = lerp(0.001, Math.PI - 0.001, i / 26);
    return skull(V(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th)));
  }, (p) => {
    const c = Math.min(p.distanceTo(cheek), p.distanceTo(V(-cheek.x, cheek.y, cheek.z)));
    const n = p.distanceTo(V(0, HC - 0.035, 0.15));
    return mix(s.skin, 0xe0503a, 0.32 * (1 - smoothstep(c, 0.008, 0.05)) + 0.22 * (1 - smoothstep(n, 0.01, 0.035)));
  }, () => hw);
  const ear = s.beanie ? 0 : 1;
  for (const k of [1, -1]) if (ear) {
    g.blob(V(k * 0.131, HC - 0.012, -0.004), [0.016, 0.036, 0.024], mix(s.skin, 0xd8604a, 0.18), hw, { rot: new THREE.Euler(0, k * 0.35, k * -0.12) });
    g.blob(V(k * 0.142, HC - 0.01, 0.002), [0.008, 0.022, 0.013], mix(s.skin, 0x8a3020, 0.4), hw, { rot: new THREE.Euler(0, k * 0.35, 0), seg: 8 });
  }
  // eyes, lids, brows
  for (const [k, eye, lid] of [[1, B.eyeL, B.lidL], [-1, B.eyeR, B.lidR]] as const) {
    const c = V(k * EYE.x, HC + EYE.y, EYE.z);
    g.blob(c, [EYE.r, EYE.r * 1.12, EYE.r], 0xf6f3ee, hw, { seg: 18 });
    const ew: W = [[eye, 1]];
    g.blob(c.clone().add(V(-k * 0.002, 0, 0.0318)), [0.0215, 0.0228, 0.0102], 0x4a2412, ew, { seg: 16 });
    g.blob(c.clone().add(V(-k * 0.002, 0, 0.0372)), [0.0122, 0.013, 0.0062], 0x0a0504, ew, { seg: 12 });
    g.blob(c.clone().add(V(0.006, 0.0085, 0.0412)), [0.0048, 0.0052, 0.0034], 0xffffff, ew, { seg: 8 });
    g.blob(c, [EYE.r * 1.09, EYE.r * 1.2, EYE.r * 1.1], mix(s.skin, 0x7a3424, 0.22), [[lid, 1]], { seg: 20, to: Math.PI * 0.235 });
    const edge = (a: number, o: number) => V(Math.sin(a) * Math.sin(Math.PI * 0.245) * EYE.r * (1.1 + o), Math.cos(Math.PI * 0.245) * EYE.r * 1.2 + o * 0.012, Math.cos(a) * Math.sin(Math.PI * 0.245) * EYE.r * (1.12 + o)).add(c);
    g.tube([-1.45, -0.8, 0, 0.8, 1.45].map((a) => edge(a, a * k > 1 ? s.lashes * 22 : 0)), (t) => s.lashes * (0.5 + Math.sin(t * Math.PI) * 0.7), 0x120a0a, () => [[lid, 1]], { seg: 6, n: 14 });
    const by = 0.064;
    g.tube([face(k * 0.022, by + 0.006, 0.003), face(k * 0.054, by + 0.016, 0.004), face(k * 0.092, by - 0.002, 0.002)], (t) => (slim ? 0.0088 : 0.0066) * (1 - t * 0.55), mix(s.hairColor, 0x2a1810, 0.3), () => [[B.brow, 1]], { seg: 7, n: 10 });
  }
  // nose and mouth
  g.tube([face(0, 0.018, -0.006), face(0, -0.012, 0.002), face(0, -0.03, 0.012)], (t) => 0.008 + t * 0.006, s.skin, () => hw, { seg: 10, n: 8 });
  g.blob(face(0, -0.034, 0.011), [0.0165 + slim * 0.002, 0.0135, 0.0155], mix(s.skin, 0xe0503a, 0.24), hw, { seg: 12 });
  for (const k of [1, -1]) g.blob(face(k * 0.0145, -0.037, 0.003), [0.0085, 0.0085, 0.009], mix(s.skin, 0xe0503a, 0.18), hw, { seg: 9 });
  const my = -0.079;
  if (s.smile === 'open') {
    const c = face(0, my - 0.003, -0.001);
    g.blob(c, [0.034, 0.0165, 0.0105], 0x4a0d12, hw, { seg: 18 });
    g.blob(c.clone().add(V(0, 0.0062, 0.0038)), [0.027, 0.0062, 0.0085], 0xfffaf0, hw, { seg: 14 });
    g.blob(c.clone().add(V(0, -0.0095, 0.0025)), [0.017, 0.0065, 0.008], 0xd8505a, hw, { seg: 12 });
    const lip = (y: number, b: number) => [-1, -0.5, 0, 0.5, 1].map((t) => face(t * 0.037, my + y + b * (1 - t * t), 0.0025));
    g.tube(lip(0.013, -0.0075), (t) => 0.0024 + Math.sin(t * Math.PI) * 0.0026, s.lips, () => hw, { seg: 7, n: 14 });
    g.tube(lip(0.013, -0.034), (t) => 0.0024 + Math.sin(t * Math.PI) * 0.0034, s.lips, () => hw, { seg: 7, n: 14 });
  } else {
    g.tube([face(-0.034, my + 0.008, 0.001), face(-0.018, my - 0.0015, 0.0015), face(0.006, my - 0.004, 0.0015), face(0.024, my + 0.001, 0.0015), face(0.039, my + 0.013, 0.001)], (t) => 0.0018 + Math.sin(t * Math.PI) * 0.0022, s.lips, () => hw, { seg: 7, n: 16 });
    g.blob(face(0.003, my - 0.013, -0.0025), [0.019, 0.0062, 0.0062], mix(s.skin, s.lips, 0.45), hw, { seg: 12 });
  }

  /* hair */
  g.snow = 0.7;
  const shade = () => mix(s.hairColor, 0x5a5a86, R() * 0.2);
  const cover = (out: number, front: number, side: number, back: number) => {
    g.snow = 0;
    g.grid(22, 40, (i, a) => {
    const th = lerp(0.001, Math.PI * 0.8, i / 21);
    return skull(V(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th)), out);
  }, s.hairColor, () => hw, (i, a) => {
    const y = Math.cos(lerp(0, Math.PI * 0.8, i / 21));
    const q = Math.abs(a);
    const line = q < 0.9 ? front : q < 1.5 ? lerp(front, side, (q - 0.9) / 0.6) : lerp(side, back, (q - 1.5) / 1.64);
    return y < line;
  });
    g.snow = 0.7;
  };
  const lock = (pts: THREE.Vector3[], r: number, w: (p: THREE.Vector3) => W = () => hw) => g.tube(pts, (t) => r * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12))) * (1 - t * 0.35), shade(), w, { seg: 7, n: Math.max(12, pts.length * 2) });
  const dir = (a: number, th: number) => V(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th));
  if (s.hair === 'curls') {
    cover(0.02, 0.56, 0.0, -0.75);
    // hair falls to the shoulders, so the lower part leans on the chest a little
    const hang = (p: THREE.Vector3): W => {
      const q = smoothstep(HC - 0.1 - p.y, 0, 0.16) * 0.45;
      return [[B.head, 1 - q], [B.neck, q]];
    };
    for (let i = 0; i < 84; i++) {
      const a = lerp(1.0, Math.PI * 2 - 1.0, (i + R() * 0.8) / 84);
      const layer = i % 3;
      const top = 0.35 + layer * 0.3 + R() * 0.15;
      const len = 0.13 + R() * 0.085 - layer * 0.03;
      const spin = R() < 0.5 ? 11 : -11;
      const ph = R() * 6;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 14; j++) {
        const t = j / 14;
        const out = 0.03 + Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.62) * (0.085 - layer * 0.012);
        const base = t < 0.4 ? skull(dir(a, lerp(top, 1.62, t / 0.4)), out) : skull(dir(a, 1.62), out).add(V(0, -(t - 0.4) * len * 1.67, 0));
        const c = 0.008 + 0.024 * t;
        pts.push(base.add(V(Math.cos(ph + t * spin) * c, Math.sin(ph * 2 + t * spin) * c * 0.35, Math.sin(ph + t * spin) * c)));
      }
      lock(pts, 0.02 + R() * 0.008, hang);
    }
    // crown, swept from a side parting
    for (let i = 0; i < 26; i++) {
      const k = i / 25;
      const z = lerp(0.128, -0.12, k);
      for (const e of [1, -1]) {
        const x0 = 0.028;
        const wob = R() * 6;
        const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((j) => {
          const t = j / 7;
          const v = V(x0 / 0.13 + e * t * (e > 0 ? 0.92 : 1.18), 1, z / 0.146);
          v.y = 1 - t * t * 0.8;
          return skull(v.normalize(), 0.018 + Math.sin(t * Math.PI * 0.8) * 0.03).add(V(0, Math.sin(wob + t * 10) * 0.006, Math.cos(wob + t * 10) * 0.013));
        });
        lock(pts, 0.021 + R() * 0.006);
      }
    }
    // framing curls beside the face
    for (const k of [1, -1]) for (let i = 0; i < 3; i++) {
      const pts = [0, 1, 2, 3, 4, 5].map((j) => {
        const t = j / 5;
        return V(k * (0.104 + i * 0.013 + Math.sin(t * 7 + i) * 0.011), HC + 0.085 - t * (0.21 + i * 0.03), 0.096 - i * 0.026 - t * 0.02 + Math.cos(t * 7 + i) * 0.01);
      });
      lock(pts, 0.0145, hang);
    }
  } else if (s.hair === 'swept') {
    cover(0.012, 0.6, 0.16, -0.55);
    for (let i = 0; i < 46; i++) {
      // full waves pushed up from the forehead and over to one side
      const a = lerp(-1.25, 1.25, (i % 16) / 15) + (R() - 0.5) * 0.1;
      const row = Math.floor(i / 16);
      const th0 = 0.98 - row * 0.32;
      const pts = [0, 1, 2, 3, 4, 5].map((j) => {
        const t = j / 5;
        const lift = 0.014 + Math.sin(t * Math.PI) * (0.082 - row * 0.016) * (1 - Math.abs(a) * 0.28) + Math.sin(t * 8 + i) * 0.006;
        return skull(dir(a - t * 0.75, th0 - t * 0.86), lift);
      });
      lock(pts, 0.027 + R() * 0.009);
    }
    for (let i = 0; i < 34; i++) {
      const a = lerp(1.35, Math.PI * 2 - 1.35, i / 33);
      const pts = [0, 1, 2, 3].map((j) => skull(dir(a + j * 0.05, 0.55 + j * (0.33 + (Math.abs(a - Math.PI) < 1.2 ? 0.14 : 0))), 0.018 - j * 0.003));
      lock(pts, 0.02 + R() * 0.004);
    }
    for (const [x, l] of [[0.055, 0.052], [0.02, 0.036], [-0.03, 0.03]] as const) lock([face(x - 0.02, 0.118, 0.02), face(x, 0.108, 0.034), face(x + 0.014, 0.108 - l * 0.6, 0.026), face(x + 0.004, 0.108 - l, 0.014)], 0.013);
  } else {
    cover(0.012, 0.62, -0.05, -0.8);
    for (let i = 0; i < 50; i++) {
      const a = lerp(0.95, Math.PI * 2 - 0.95, (i + R() * 0.5) / 50);
      const l = 0.13 + R() * 0.03;
      const pts = [0, 1, 2, 3, 4].map((j) => {
        const t = j / 4;
        const p = skull(dir(a, 1.25 + Math.min(t, 0.4) * 0.9), 0.02 + Math.sin(t * 2.4) * 0.014);
        p.y -= Math.max(0, t - 0.4) * l * 1.6;
        if (t === 1) p.multiply(V(0.86, 1, 0.86));
        return p;
      });
      lock(pts, 0.022);
    }
    for (let i = 0; i < 7; i++) lock([face(-0.08 + i * 0.025, 0.115, 0.012), face(-0.086 + i * 0.026, 0.088, 0.014), face(-0.088 + i * 0.027, 0.064 - (i % 2) * 0.006, 0.01)], 0.0135);
  }

  /* extras */
  if (s.beanie) {
    const knit = (p: THREE.Vector3, a: number) => mix(s.beanie!, 0x200808, 0.12 + 0.12 * Math.sin(a * 26));
    g.grid(16, 40, (i, a) => {
      const p = skull(dir(a, lerp(0.001, 1.2, i / 15)), 0.034);
      p.y += (1 - i / 15) * 0.03;
      p.z -= (1 - i / 15) * 0.014;
      return p;
    }, knit, () => hw);
    g.tube(Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      const p = skull(dir(a, 1.13), 0.036);
      p.y += Math.cos(a) * 0.014;
      return p;
    }), () => 0.03, (p) => mix(s.beanie!, 0xffffff, 0.12 + 0.08 * Math.sin(Math.atan2(p.x, p.z) * 40)), () => hw, { seg: 10, n: 48, flat: 0.5, face: (p) => V(p.x, 0, p.z).normalize() });
    g.blob(V(0, HC + 0.245, -0.018), [0.046, 0.044, 0.046], 0xfff2dc, hw, { seg: 14 });
  }
  g.snow = 0;
  if (s.glasses) {
    for (const k of [1, -1]) {
      const c = V(k * 0.055, HC + 0.002, 0.152);
      g.tube(Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.72);
        return c.clone().add(V(q(Math.cos(a)) * 0.047, q(Math.sin(a)) * 0.043, -Math.abs(Math.cos(a) * k > 0 ? Math.cos(a) : 0) * 0.014));
      }), () => 0.0046, 0x14121a, () => hw, { seg: 6, n: 32 });
      g.tube([V(k * 0.099, HC + 0.014, 0.138), V(k * 0.133, HC + 0.014, 0.08), V(k * 0.14, HC + 0.01, 0)], () => 0.004, 0x14121a, () => hw, { seg: 6 });
    }
    g.tube([V(-0.01, HC + 0.01, 0.154), V(0, HC + 0.014, 0.158), V(0.01, HC + 0.01, 0.154)], () => 0.004, 0x14121a, () => hw, { seg: 6 });
  }
  if (s.earrings) for (const k of [1, -1]) {
    const x = k * 0.146;
    g.blob(V(x, HC - 0.05, 0.012), [0.008, 0.008, 0.008], 0xd8d8e2, hw, { seg: 8 });
    g.loft([{ y: HC - 0.056, rx: 0.003, rz: 0.003, x, z: 0.012 }, { y: HC - 0.066, rx: 0.013, rz: 0.013, x, z: 0.012 }, { y: HC - 0.086, rx: 0.021, rz: 0.021, x, z: 0.012 }, { y: HC - 0.09, rx: 0.023, rz: 0.023, x, z: 0.012 }], 14, (_p, a, t) => (t > 0.85 || Math.sin(a * 14) > 0.3 ? 0xeeeef6 : 0x8a8a9a), () => hw);
    for (let i = 0; i < 7; i++) g.blob(V(x + Math.sin(i * 0.9) * 0.019, HC - 0.096, 0.012 + Math.cos(i * 0.9) * 0.019), [0.004, 0.005, 0.004], 0xe6e6ee, hw, { seg: 6 });
  }
  if (s.scarf) {
    const sc = s.scarf;
    const cw: W = [[B.chest, 0.8], [B.neck, 0.2]];
    const wool = (p: THREE.Vector3) => mix(sc.color, 0x3a2008, 0.1 + 0.1 * Math.sin((p.x + p.z) * 210) * Math.sin(p.y * 160));
    g.snow = 0.55;
    for (let j = 0; j < (sc.fly ? 3 : 1); j++) g.tube(Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + j * 1.9;
      const r = (sc.fly ? 0.094 : 0.108) + j * 0.008 + 0.006 * Math.sin(a * 2 + j);
      return V(Math.sin(a) * r, sh + (sc.fly ? 0.075 + (j - 1) * 0.024 : 0.058) + Math.cos(a) * -0.016 + Math.sin(a + j) * 0.012, Math.cos(a) * r * 0.95 + 0.004);
    }), () => 0.034, wool, () => cw, { seg: 10, n: 40, flat: 0.72, face: (p) => V(p.x, 0, p.z).normalize() });
    const tail = (pts: THREE.Vector3[], w: (p: THREE.Vector3, t: number) => W, nrm: THREE.Vector3) => {
      const len = new THREE.CatmullRomCurve3(pts).getLength();
      g.tube(pts, () => 0.05, (p, a, t) => {
        if (!sc.pattern) return mix(wool(p), 0x000000, Math.abs(Math.sin(a)) > 0.8 ? 0.12 : 0);
        const v = t * len;
        const band = (v % 0.105) / 0.105;
        const u = Math.sin(a);
        if (band < 0.1 || (band > 0.16 && band < 0.21)) return sc.pattern;
        // eight-petalled winter flower between the stripes
        const [q, r] = [u * 1.05, (band - 0.6) / 0.33];
        const rad = Math.hypot(q, r);
        return rad < 0.98 && Math.abs(Math.cos(Math.atan2(r, q) * 4)) > 0.42 && rad > 0.12 ? sc.pattern : sc.color;
      }, w, { seg: 28, n: 60, flat: 0.17, face: nrm });
      const end = pts[pts.length - 1];
      const d2 = end.clone().sub(pts[pts.length - 2]).normalize();
      const across = d2.clone().cross(nrm).normalize();
      for (let i = 0; i < 9; i++) {
        const p = end.clone().addScaledVector(across, (i - 4) * 0.011);
        g.tube([p, p.clone().addScaledVector(d2, 0.03).add(V(0, 0, 0.002 * (i % 2))), p.clone().addScaledVector(d2, 0.062).addScaledVector(across, (i % 3 - 1) * 0.004)], () => 0.0042, wool, () => w(end, 1), { seg: 5, n: 4 });
      }
    };
    const front = (a: number, to: number) => [V(Math.sin(a) * 0.1, sh + 0.055, 0.1), ...[0.03, 0.12, 0.24, to].map((q) => on(sh - q, a, 0.022))];
    tail(front(sc.fly ? 0.3 : 0.46, 0.4), (p) => body(p), V(0, 0, 1));
    if (sc.fly) tail([V(0.09, sh + 0.075, -0.05), V(0.17, sh + 0.085, -0.13), V(0.27, sh + 0.04, -0.2), V(0.36, sh - 0.01, -0.24), V(0.44, sh - 0.1, -0.27)], (_p, t) => [[B.chest, 1 - t * 0.95], [B.tail, t * 0.95]], V(0.2, 0.55, 1).normalize());
    g.snow = 0;
  }
  const strap = (color: number, pts: THREE.Vector3[], w: (p: THREE.Vector3) => W = body, r = 0.014) => g.tube(pts, () => r, color, w, { seg: 8, n: pts.length * 3, flat: 0.35, face: (p) => V(p.x, 0.1, p.z).normalize() });
  if (s.bag) {
    // crossbody bag resting on the right hip, strap over the left shoulder
    const by = d.hips - 0.1;
    const c = on(by, -1.15, 0.062);
    const rot = new THREE.Euler(0, -1.0, 0);
    const bw = cloth(0.25)(V(-0.12, by, 0));
    g.snow = 0.6;
    g.blob(c, [0.115, 0.082, 0.045], s.bag, bw, { rot, e: 0.62, seg: 24 });
    g.blob(c.clone().add(V(0, 0.018, 0).add(V(0, 0, 0.012).applyEuler(rot))), [0.119, 0.068, 0.046], mix(s.bag, 0xffffff, 0.12), bw, { rot, e: 0.62, seg: 24 });
    g.snow = 0;
    g.blob(c.clone().add(V(0, -0.022, 0.06).applyEuler(rot)), [0.013, 0.013, 0.008], 0xf0b848, bw, { seg: 10 });
    const n = 9;
    const half = (s0: number) => Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return on(lerp(by + 0.07, sh + 0.036, Math.pow(t, 0.92)), s0 > 0 ? lerp(-0.85, 1.0, t) : lerp(-1.55, -Math.PI * 1.36, t), 0.012 + (s.scarf && s0 > 0 ? 0.004 : 0));
    });
    strap(mix(s.bag, 0x000000, 0.15), half(1));
    strap(mix(s.bag, 0x000000, 0.15), half(-1));
  }
  if (s.backpack) {
    const c = V(0, sh - 0.17, -0.2);
    const cw: W = [[B.chest, 0.7], [B.spine, 0.3]];
    g.snow = 0.9;
    g.blob(c, [0.135, 0.175, 0.085], s.backpack, cw, { e: 0.6, seg: 26 });
    g.blob(c.clone().add(V(0, -0.065, -0.055)), [0.1, 0.075, 0.05], mix(s.backpack, 0xffffff, 0.1), cw, { e: 0.6, seg: 20 });
    g.snow = 0;
    for (const k of [1, -1]) strap(mix(s.backpack, 0x000000, 0.25), [V(k * 0.085, sh + 0.02, -0.12), V(k * 0.1, sh + 0.062, -0.03), V(k * 0.108, sh + 0.035, 0.07), on(sh - 0.08, k * 0.72, 0.012), on(sh - 0.17, k * 0.85, 0.012), on(sh - 0.25, k * 1.3, 0.012), V(k * 0.12, sh - 0.27, -0.14)], body, 0.019);
  }
  return g.build();
}
