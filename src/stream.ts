import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Colliders } from './colliders';
import { prop } from './crowd';
import { Footprints } from './footprints';
import { groundY } from './layout';
import { Body as Mover, Traffic } from './traffic';
import { Ground, Loop, QueueSpec, QUEUES, slot, Spot, spots, walks } from './lanes';
import { crowdBody, JOINTS, Look, Person } from './person';
import { mulberry32 } from './rng';
import { level, Q } from './quality';
import { coarse } from './simplify';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const WALKERS = Q.walkers;
const STANDING = Q.standing;
const FAR = Q.far; // nobody is kept farther away than this
const BEHIND = 46; // out of sight behind the player, people are reused sooner
const HAZE = Math.min(60, Q.far - 14); // from here on, someone may appear without being noticed

type Wear = 'cap' | 'beret' | 'muffs' | 'river' | 'knot' | 'bag';
const PIECES: Record<Wear, { file: string; bone: 'head' | 'chest' | 'handL'; at: [number, number, number]; size: [number, number, number]; turn?: number }> = {
  cap: { file: '01_Mint_pom_cap', bone: 'head', at: [0, 0.07, -0.01], size: [1.2, 1.1, 1.24] },
  beret: { file: '02_Berry_beret', bone: 'head', at: [0, 0.088, -0.012], size: [1.14, 1.1, 1.14] },
  muffs: { file: '03_Apricot_earmuffs', bone: 'head', at: [0, -0.012, -0.015], size: [1.06, 1.42, 1.1] },
  river: { file: '04_River_scarf', bone: 'chest', at: [0, 0.2, 0.012], size: [1, 1, 1.06] },
  knot: { file: '05_Knotted_scarf', bone: 'chest', at: [0, 0.215, 0.01], size: [1, 1, 1.04] },
  bag: { file: '06_Bakery_carrier', bone: 'handL', at: [-0.012, -0.112, 0], size: [1, 1, 1], turn: Math.PI / 2 },
};

/** Coats keep away from brick red, indigo and teal, which belong to the couple and the player. */
const base = { lining: 0x1a1a22, flare: 0.03, open: 0.18, top: 0xe6d8c0, legs: 0x2a2a38, shoes: 0x3a261c, smile: 'soft', lashes: 0.003 } as const;
const WARDROBE: { look: Look; wear: Wear[] }[] = [
  { look: { ...base, height: 1.62, shoulder: 0.153, skin: 0xc98a5e, lips: 0xa84848, hair: 'bob', hairColor: 0x17100e, coat: 0x6b3f5e, hem: 0.3, seed: 31 }, wear: ['cap'] },
  { look: { ...base, height: 1.76, shoulder: 0.176, skin: 0xb8794e, lips: 0x7a3a30, hair: 'swept', hairColor: 0x0f0c0e, coat: 0x5a5348, hem: 0.36, seed: 32 }, wear: ['river'] },
  { look: { ...base, height: 1.6, shoulder: 0.15, skin: 0xdda67c, lips: 0xb04a50, hair: 'bob', hairColor: 0x2a1810, coat: 0xb9955f, hem: 0.27, seed: 33, skirt: 0x4a3a38 }, wear: ['knot', 'bag'] },
  { look: { ...base, height: 1.79, shoulder: 0.18, skin: 0xd09a70, lips: 0x8a4038, hair: 'swept', hairColor: 0x1a1210, coat: 0x2f4a3a, hem: 0.42, flare: 0, open: 0, puffer: true, seed: 34 }, wear: [] },
  { look: { ...base, height: 1.66, shoulder: 0.157, skin: 0xa86a44, lips: 0x8a3a38, hair: 'bob', hairColor: 0x0c0a0c, coat: 0xd8cbb6, hem: 0.3, top: 0x7a4a58, seed: 35 }, wear: ['beret'] },
  { look: { ...base, height: 1.72, shoulder: 0.174, skin: 0xc48658, lips: 0x7a3a30, hair: 'swept', hairColor: 0x3a3438, coat: 0x474c5a, hem: 0.3, seed: 36, glasses: true }, wear: ['knot'] },
  { look: { ...base, height: 1.58, shoulder: 0.15, skin: 0xc08055, lips: 0xb0484e, hair: 'bob', hairColor: 0x120d0e, coat: 0xc9788a, hem: 0.42, flare: 0, open: 0, puffer: true, seed: 37 }, wear: ['muffs'] },
  { look: { ...base, height: 1.82, shoulder: 0.182, skin: 0x9c6240, lips: 0x6a3028, hair: 'swept', hairColor: 0x0c0a0c, coat: 0x7a5a3a, hem: 0.33, seed: 38 }, wear: ['muffs'] },
  { look: { ...base, height: 1.64, shoulder: 0.155, skin: 0xd29468, lips: 0xa84848, hair: 'curls', hairColor: 0x1c1210, coat: 0x4f6a78, hem: 0.28, seed: 39, skirt: 0x3a3040 }, wear: [] },
  { look: { ...base, height: 1.7, shoulder: 0.17, skin: 0xb07048, lips: 0x7a3a30, hair: 'bob', hairColor: 0x161012, coat: 0x8a8f9c, hem: 0.44, flare: 0, open: 0, puffer: true, seed: 40 }, wear: ['cap', 'river'] },
];

/** Smallest feature kept on a body, in metres, and how far away that version is used: always finer than a pixel or two. */
const FACE = new Set((['head', 'eyeL', 'eyeR', 'lidL', 'lidR', 'brow'] as const).map((n) => JOINTS[n]));
const NEAR = level === 'phone' ? 0.4 : level === 'light' ? 0.6 : 1;
const DETAIL = [[0, 7 * NEAR], [0.02, 18 * NEAR], [0.042, 36 * NEAR], [0.075, Infinity]] as const;
interface Body { shapes: THREE.BufferGeometry[]; look: Look; bag: boolean }
/** Someone in the stream. `mate` walks beside the person they came with. */
export interface Queue { spec: QueueSpec; line: Stroller[]; next: number; cool: number }
export interface Stroller { held: boolean; yield: number; side2: THREE.Vector3 | null; queue: Queue | null; phase: 'line' | 'in' | 'inside' | 'out'; stay: number; id: number; person: Person; body: Body; pos: THREE.Vector3; loop: Loop | null; s: number; pace: number; v: number; off: number; stuck: number; ghost: number; waits: boolean; mate: Stroller | null; led: boolean; side: number; spot: Spot | null; t: number; owed: number; phone: THREE.Mesh | null; hx: number; hz: number }

/**
 * A full street from a fixed number of people. Those left behind the player are moved ahead, out of sight:
 * outside the camera's view, or far enough away to be lost in the lights.
 */
export class Stream {
  all: Stroller[] = [];
  bodies: Body[] = [];
  private ground!: Ground;
  private loops: Loop[] = [];
  private spots: Spot[] = [];
  private total = 0;
  private rnd = mulberry32(2025);
  private view = new THREE.Frustum();
  private frame = 0;
  /** Someone lying in the snow, or a snowman: more to steer around. */
  extra: THREE.Vector3[] = [];
  queues: Queue[] = QUEUES.map((spec) => ({ spec, line: [], next: 4, cool: 0 }));
  private traffic!: Traffic;
  private lens = V(0, 0, 0);
  private last = V(1e9, 0, 0);

  constructor(private scene: THREE.Scene, private prints: Footprints) {}

  async load() {
    this.bodies = await Promise.all(WARDROBE.map(async ({ look, wear }) => {
      const whole = await this.shape(look, wear);
      return { shapes: DETAIL.map(([cell]) => (cell ? coarse(whole, cell, FACE) : whole)), look, bag: wear.includes('bag') };
    }));
  }

  private async shape(look: Look, wear: Wear[]) {
      const { geometry, joints, index } = crowdBody(look, 0.55);
      const parts = [geometry];
      for (const w of wear) {
        const k = PIECES[w];
        const o = await prop(k.file).catch(() => null);
        if (!o) { console.warn(`[crowd] ${k.file} is missing; carrying on without it`); continue; }
        const m = new THREE.Matrix4().compose(joints[k.bone].clone().add(V(...k.at)), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), k.turn ?? 0), V(...k.size));
        o.updateMatrixWorld(true);
        o.traverse((c) => {
          const mesh = c as THREE.Mesh;
          if (!mesh.isMesh) return;
          const src = mesh.geometry;
          const n = src.attributes.position.count;
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => src.attributes.position.getComponent(Math.floor(i / 3), i % 3)), 3));
          g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => src.attributes.normal.getComponent(Math.floor(i / 3), i % 3)), 3));
          g.applyMatrix4(m.clone().multiply(mesh.matrixWorld));
          const c3 = (mesh.material as THREE.MeshStandardMaterial).color;
          g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c3.r, c3.g, c3.b][i % 3]), 3));
          g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : index[k.bone])), 4));
          g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
          g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i));
          parts.push(g);
        });
      }
      const merged = parts.length > 1 ? mergeGeometries(parts) : geometry;
      if (!merged) throw new Error('accessory does not match the body');
      return merged;
  }

  settle(col: Colliders, eye: THREE.Vector3, traffic: Traffic) {
    if (!this.bodies.length) return;
    if (this.all.length) return this.fill(eye);
    this.ground = new Ground(col);
    this.traffic = traffic;
    const { loops, zebras } = walks(this.ground);
    this.loops = loops;
    traffic.zebras(zebras);
    this.total = this.loops.reduce((a, l) => a + l.length * l.busy, 0);
    const taken = QUEUES.flatMap((q) => [q.door, ...Array.from({ length: q.n }, (_, i) => slot(q, i))]);
    this.spots = spots(this.ground).filter((s) => !taken.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 1.1));
    const phone = new THREE.BoxGeometry(0.076, 0.155, 0.011);
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1822, roughness: 0.35 });
    for (let i = 0; i < WALKERS + STANDING; i++) {
      const body = this.bodies[(i * 7 + Math.floor(i / 10)) % this.bodies.length];
      const person = new Person({ ...body.look, seed: i * 1.37 }, body.shapes[0]);
      person.thrifty();
      person.group.scale.setScalar(0.96 + this.rnd() * 0.07);
      person.phase = this.rnd() * 6;
      const w: Stroller = { held: false, yield: 0, side2: null, queue: null, phase: 'line', stay: 0, id: i, person, body, pos: V(1e4, 0, 1e4), loop: null, s: 0, pace: 0.85 + this.rnd() * 0.4, v: 0, off: 0, stuck: 0, ghost: 0, waits: false, mate: null, led: false, side: 1, spot: null, t: this.rnd() * 30, owed: 0, phone: null, hx: 0, hz: 1 };
      if (i >= WALKERS) {
        w.phone = new THREE.Mesh(phone, dark);
        w.phone.visible = false;
        person.group.add(w.phone);
      } else if (i % 5 === 1) {
        // two in five walk with a friend
        const lead = this.all[i - 1];
        w.mate = lead;
        lead.led = true;
        w.side = this.rnd() < 0.5 ? 1 : -1;
      }
      person.group.visible = false;
      this.all.push(w);
    }
    this.fill(eye);
  }

  /** Everyone who is on the road or about to be, for the taxis to watch. */
  movers(): Mover[] {
    return this.all.filter((w) => (w.loop || w.mate) && !w.queue && Math.abs(w.pos.z) < 75 && (w.pos.y < 0.15 || Math.abs(w.pos.z) < 7)).map((w) => ({ x: w.pos.x, z: w.pos.z, vx: w.hx * (w.waits ? 1 : w.v), vz: w.hz * (w.waits ? 1 : w.v), waiting: w.waits && w.pos.y > 0.1 }));
  }

  /** People near enough to bump into. */
  close(p: THREE.Vector3) { return this.all.filter((w) => w.phase !== 'inside' && Math.abs(w.pos.x - p.x) < 1 && Math.abs(w.pos.z - p.z) < 1); }

  /** Everyone placed at once: at the start, or after the player jumps somewhere else. */
  private fill(eye: THREE.Vector3) {
    this.last.copy(eye);
    for (const w of this.all) { w.pos.set(1e4, 0, 1e4); w.spot = null; this.leave(w); }
    for (const w of this.all) for (let k = 0; k < 80 && !this.place(w, eye, () => true); k++);
    const spare = this.all.filter((w) => this.single(w));
    for (const q of this.queues) {
      q.next = 3 + this.rnd() * 8;
      if (Math.hypot(q.spec.door[0] - eye.x, q.spec.door[1] - eye.z) < FAR) while (q.line.length < q.spec.n && spare.length) this.enlist(q, spare.pop()!, true);
    }
  }

  /** Someone on their own, free to join a line. */
  private single(w: Stroller) { return !!w.loop && !w.mate && !w.led && !w.queue && !w.waits; }
  private leave(w: Stroller) {
    if (w.queue) w.queue.line = w.queue.line.filter((o) => o !== w);
    w.queue = null;
    w.phase = 'line';
  }
  private enlist(q: Queue, w: Stroller, there: boolean) {
    q.line.push(w);
    Object.assign(w, { queue: q, phase: 'line', loop: null, v: 0, waits: false });
    if (!there) return;
    const [x, z] = slot(q.spec, q.line.length - 1);
    w.pos.set(x, groundY(x, z), z);
    [w.hx, w.hz] = [-q.spec.along[0], -q.spec.along[1]];
    w.person.yaw = Math.atan2(w.hx, w.hz);
  }

  /** The lines outside the restaurants: the front person goes in, everyone moves up, and somebody passing joins the end. */
  private host(q: Queue, dt: number, eye: THREE.Vector3, seen: (x: number, z: number) => boolean) {
    const s = q.spec;
    const d = Math.hypot(s.door[0] - eye.x, s.door[1] - eye.z);
    if (d > FAR) return;
    q.next -= dt;
    q.cool -= dt;
    const front = q.line[0];
    const [fx, fz] = slot(s, 0);
    if (front && q.next <= 0 && Math.hypot(front.pos.x - fx, front.pos.z - fz) < 0.25) {
      q.line.shift();
      front.phase = 'in';
      front.stay = 0;
      q.next = (8 + this.rnd() * 9) * (q.line.length < 3 ? 2 : 1);
    }
    if (q.line.length >= s.n) return;
    const [tx, tz] = slot(s, q.line.length);
    const hidden = (x: number, z: number) => { const r = Math.hypot(x - eye.x, z - eye.z); return r > HAZE || (r > 14 && !seen(x, z)); };
    if (hidden(tx, tz)) {
      const w = this.all.find((o) => this.single(o) && hidden(o.pos.x, o.pos.z));
      if (w) this.enlist(q, w, true);
    } else if (q.cool <= 0) {
      // whoever is nearest on this pavement, with a clear way over
      const clear = (o: Stroller) => { for (let t = 0; t <= 1; t += 0.04) if (!this.ground.footpath(o.pos.x + (tx - o.pos.x) * t, o.pos.z + (tz - o.pos.z) * t)) return false; return true; };
      const w = this.all.filter((o) => this.single(o) && Math.hypot(o.pos.x - tx, o.pos.z - tz) < 13).sort((a, b) => Math.hypot(a.pos.x - tx, a.pos.z - tz) - Math.hypot(b.pos.x - tx, b.pos.z - tz)).find(clear);
      if (w) { this.enlist(q, w, false); q.cool = 4; }
    }
  }

  private queued(w: Stroller, dt: number, player: Person | null) {
    const s = w.queue!.spec;
    const me = w.person;
    const wall = (o: number): [number, number] => [s.door[0] + s.out[0] * o, s.door[1] + s.out[1] * o];
    const go = (x: number, z: number, pace: number) => {
      const [dx, dz] = [x - w.pos.x, z - w.pos.z];
      const d = Math.hypot(dx, dz);
      const step = Math.min(pace * dt, d);
      const far = d > 0.07;
      w.v = far ? pace : 0;
      const [hx, hz] = far ? [dx / d, dz / d] : [-s.along[0] + s.out[0] * 0.5 * Math.sin(w.t * 0.23 + w.id), -s.along[1] + s.out[1] * 0.5 * Math.sin(w.t * 0.23 + w.id)];
      this.move(w, far ? w.pos.x + (dx / d) * step : w.pos.x, far ? w.pos.z + (dz / d) * step : w.pos.z, dt, hx, hz);
      return !far;
    };
    if (w.phase === 'line') {
      const i = w.queue!.line.indexOf(w);
      const [x, z] = slot(s, i);
      go(x, z, Math.hypot(x - w.pos.x, z - w.pos.z) > 1.5 ? w.pace : 0.8);
      const c = (w.t + w.id * 3.1) % 15;
      const pal = w.queue!.line[i + (i % 2 ? -1 : 1)];
      const near = player && Math.hypot(player.group.position.x - w.pos.x, player.group.position.z - w.pos.z) < 2.6;
      me.look = near && c < 5 ? player.group.position.clone().add(V(0, player.eyeHeight, 0)) : pal && c < 8 ? pal.pos.clone().add(V(0, pal.person.eyeHeight, 0)) : c > 12 ? me.local(0.6, 3.6, 4) : c > 10 ? V(...([wall(-0.6)[0], 1.5, wall(-0.6)[1]] as const)) : null;
    } else if (w.phase === 'in') {
      me.look = null;
      const [x, z] = w.stay ? wall(-s.depth) : wall(s.depth > 1 ? 0.9 : 0.75);
      if (go(x, z, 0.9)) {
        if (w.stay) { w.phase = 'inside'; w.stay = 14 + this.rnd() * 22; } else w.stay = 1;
      }
    } else if (w.phase === 'inside') {
      w.v = 0;
      w.stay -= dt;
      // come out when nobody is on the way in
      if (w.stay <= 0 && !this.all.some((o) => o !== w && o.queue === w.queue && (o.phase === 'in' || o.phase === 'out'))) w.phase = 'out';
    } else {
      const [x, z] = wall(1.15);
      if (go(x, z, 0.9)) this.rejoin(w);
    }
  }

  /** Back into the stream at the nearest footpath. */
  private rejoin(w: Stroller) {
    let best = Infinity;
    let loop = this.loops[0];
    let s = 0;
    for (const l of this.loops) l.pts.forEach(([x, z], i) => {
      const d = (x - w.pos.x) ** 2 + (z - w.pos.z) ** 2;
      if (d < best) { best = d; loop = l; s = i * l.step; }
    });
    this.leave(w);
    const p = loop.at(s);
    Object.assign(w, { loop, s, off: (w.pos.z - p.z) * p.dx - (w.pos.x - p.x) * p.dz, stuck: 0, ghost: 1 });
  }

  /** Try one new position; `ok` says whether appearing there would go unnoticed. */
  private place(w: Stroller, eye: THREE.Vector3, ok: (x: number, z: number, d: number) => boolean) {
    if (w.mate) {
      const m = w.mate;
      if (Math.hypot(m.pos.x - eye.x, m.pos.z - eye.z) > FAR || !ok(m.pos.x, m.pos.z, Math.hypot(m.pos.x - eye.x, m.pos.z - eye.z))) return false;
      w.pos.set(m.pos.x - m.hx * 0.5, m.pos.y, m.pos.z - m.hz * 0.5);
      w.person.yaw = m.person.yaw;
      return true;
    }
    let x: number;
    let z: number;
    let yaw: number;
    let spot: Spot | null = null;
    let loop: Loop | null = null;
    let s = 0;
    if (w.phone) {
      spot = this.spots[Math.floor(this.rnd() * this.spots.length)];
      ({ x, z } = spot);
      if (this.all.some((o) => o.spot === spot)) return false;
      yaw = Math.atan2(spot.look[0] - x, spot.look[2] - z);
    } else {
      let r = this.rnd() * this.total;
      loop = this.loops.find((l) => (r -= l.length * l.busy) < 0) ?? this.loops[0];
      s = this.rnd() * loop.length;
      const p = loop.at(s);
      ({ x, z } = p);
      yaw = Math.atan2(p.dx, p.dz);
      w.hx = p.dx;
      w.hz = p.dz;
    }
    const d = Math.hypot(x - eye.x, z - eye.z);
    if (d > FAR - 4 || d < 2 || !ok(x, z, d)) return false;
    if (this.all.some((o) => o !== w && Math.abs(o.pos.x - x) < 0.85 && Math.abs(o.pos.z - z) < 0.6)) return false;
    this.leave(w);
    Object.assign(w, { yield: 0, spot, loop, s, off: 0, v: w.pace, stuck: 0, ghost: 0, waits: false });
    w.pos.set(x, groundY(x, z), z);
    w.person.yaw = yaw;
    return true;
  }

  update(dt: number, cam: THREE.Camera, player: Person | null, others: Person[]) {
    if (!this.all.length) return;
    this.frame++;
    this.lens.copy(cam.position);
    cam.updateMatrixWorld();
    this.view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices((cam as THREE.PerspectiveCamera).projectionMatrix, cam.matrixWorldInverse));
    const eye = player ? player.group.position : cam.position;
    if (Math.hypot(eye.x - this.last.x, eye.z - this.last.z) > 15) this.fill(eye);
    this.last.copy(eye);
    const ball = new THREE.Sphere(V(0, 0, 0), 1.25);
    const seen = (x: number, z: number) => this.view.intersectsSphere((ball.center.set(x, 1, z), ball));
    const ahead = cam.getWorldDirection(V(0, 0, 0));

    // bodies everyone steers around, with the way each is heading
    const near = [...(player ? [player] : []), ...others].map((p) => ({ x: p.group.position.x, z: p.group.position.z, hx: Math.sin(p.yaw), hz: Math.cos(p.yaw), v: p.speed, w: null as Stroller | null }));
    for (const p of this.extra) near.push({ x: p.x, z: p.z, hx: 0, hz: 0, v: 0, w: null });
    for (const q of this.queues) this.host(q, dt, eye, seen);
    for (const w of this.all) if (w.phase !== 'inside') near.push({ x: w.pos.x, z: w.pos.z, hx: w.hx, hz: w.hz, v: w.spot ? 0 : w.v, w });

    for (const w of this.all) {
      const d = Math.hypot(w.pos.x - eye.x, w.pos.z - eye.z);
      const inView = seen(w.pos.x, w.pos.z);
      if (w.held) {
        w.v = 0;
        w.waits = false;
        w.person.speed *= 1 - damp(10, dt);
        this.show(w, dt, d, inView, player);
        continue;
      }
      if (w.yield > 0) {
        this.giveWay(w, dt, player);
        this.show(w, dt, d, inView, player);
        continue;
      }
      if (d > FAR || (d > BEHIND && !inView && !w.queue)) {
        // reuse: mostly ahead of the player, some behind so that turning round still shows a busy street
        const front = this.rnd() < 0.75;
        for (let k = 0; k < 6; k++) if (this.place(w, eye, (x, z, q) => (q > HAZE || (q > 14 && !seen(x, z))) && (w.mate ? true : ((x - eye.x) * ahead.x + (z - eye.z) * ahead.z > 0) === front && (front || q < BEHIND)))) break;
      }
      if (w.spot) this.stand(w, dt, player);
      else if (w.queue) this.queued(w, dt, player);
      else if (w.mate) this.beside(w, dt);
      else this.walk(w, dt, near);
      this.show(w, dt, d, inView, player);
    }
  }

  private walk(w: Stroller, dt: number, near: { x: number; z: number; hx: number; hz: number; v: number; w: Stroller | null }[]) {
    if (!w.loop) return;
    const p = w.loop.at(w.s);
    const [nx, nz] = [-p.dz, p.dx];
    const crossing = Math.abs(p.z) < 6.2;
    let want = w.pace;
    let shift = 0;
    let queue = false;
    w.ghost -= dt;
    if (w.ghost <= 0) for (const o of near) {
      if (o.w === w || (o.w && o.w.mate === w)) continue;
      const [rx, rz] = [o.x - w.pos.x, o.z - w.pos.z];
      if (Math.abs(rx) > 2.6 || Math.abs(rz) > 2.6) continue;
      const f = rx * p.dx + rz * p.dz;
      const l = rx * nx + rz * nz;
      if (f < 0 || f > 2.4 || Math.abs(l) > 0.64) continue;
      if (o.v > 0.3 && o.hx * p.dx + o.hz * p.dz > 0.4) {
        if (f < 1.3) want = Math.min(want, o.v * (f < 0.8 ? 0.7 : 1)); // walk behind them
        continue;
      }
      // people waiting to cross form a queue
      if (o.w?.waits && o.hx * p.dx + o.hz * p.dz > 0.4) {
        if (f < 1) { want = 0; queue = true; }
        continue;
      }
      // step to whichever side has room
      const away = l > 0 ? -1 : 1;
      const room = (k: number) => this.ground[crossing ? 'free' : 'footpath'](w.pos.x + p.dx * 0.6 + nx * k * 0.6, w.pos.z + p.dz * 0.6 + nz * k * 0.6);
      const k = room(away) ? away : room(-away) ? -away : 0;
      if (k) shift = w.off + k * (0.7 - Math.min(0.6, Math.abs(l)));
      if (f < 0.72 && Math.abs(l) < 0.46) want = 0;
    }
    // look before stepping off the kerb, and never walk into a car
    const onRoad = groundY(w.pos.x + p.dx * 0.9, w.pos.z + p.dz * 0.9) === 0;
    const wait = onRoad && this.traffic.coming(w.pos.x, w.pos.z, p.dx, p.dz);
    if (wait) want = 0;
    w.waits = wait || queue;
    w.v += (want - w.v) * damp(want < w.v ? 9 : 3, dt);
    w.stuck = w.v < 0.12 && !w.waits ? w.stuck + dt : 0;
    if (w.stuck > 3.5) { w.stuck = 0; w.ghost = 1.6; } // a knot in the crowd: squeeze through
    const goal = THREE.MathUtils.clamp(shift, -0.9, 0.9);
    const off = w.off + THREE.MathUtils.clamp(goal - w.off, -0.75 * dt, 0.75 * dt);
    if (this.ground[crossing ? 'free' : 'footpath'](p.x + nx * off, p.z + nz * off)) w.off = off;
    else w.off += THREE.MathUtils.clamp(-w.off, -1.4 * dt, 1.4 * dt);
    w.s += w.v * dt;
    const q = w.loop.at(w.s);
    this.move(w, q.x - q.dz * w.off, q.z + q.dx * w.off, dt, q.dx, q.dz);
  }

  /** Is this patch away from where people walk, stop and queue? */
  quiet(x: number, z: number, r: number) {
    return this.ground.footpath(x, z) && !this.loops.some((l) => l.pts.some(([a, b]) => Math.abs(a - x) < r && Math.abs(b - z) < r)) && !this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < r);
  }
  /** Stop someone where they are, or let them carry on. */
  hold(w: Stroller, on: boolean) {
    w.held = on;
    w.yield = 0;
    if (w.phone) w.phone.visible = false;
    if (!on) [w.hx, w.hz] = [Math.sin(w.person.yaw), Math.cos(w.person.yaw)];
  }

  /** Those in front of the player and close enough to be in the way. */
  inTheWay(p: THREE.Vector3, dx: number, dz: number, reach: number, wide: number) {
    return this.all.filter((w) => {
      if (w.held || w.yield > 0 || w.phase === 'inside' || w.phase === 'in') return false;
      const [x, z] = [w.pos.x - p.x, w.pos.z - p.z];
      const f = x * dx + z * dz;
      return f > -0.25 && f < reach && Math.abs(x * dz - z * dx) < wide;
    });
  }
  /** "Excuse me!": people ahead step to the side they are already on. Returns who did. */
  part(p: THREE.Vector3, dx: number, dz: number) {
    const asked = this.inTheWay(p, dx, dz, 4.6, 0.95);
    for (const w of asked) {
      const across = (w.pos.x - p.x) * dz - (w.pos.z - p.z) * dx;
      const at = (s: number, by: number) => V(p.x + dx * ((w.pos.x - p.x) * dx + (w.pos.z - p.z) * dz) + dz * s * by, 0, p.z + dz * ((w.pos.x - p.x) * dx + (w.pos.z - p.z) * dz) - dx * s * by);
      const s = across >= 0 ? 1 : -1;
      // room on their own side, else the other side, else they stay close to the edge
      w.side2 = [at(s, 1.15), at(-s, 1.15), at(s, 0.85), at(-s, 0.85)].find((q) => this.ground.footpath(q.x, q.z) && this.ground.footpath((q.x + w.pos.x) / 2, (q.z + w.pos.z) / 2)) ?? null;
      if (w.side2) w.yield = 3.2;
    }
    return asked.filter((w) => w.yield > 0);
  }
  private giveWay(w: Stroller, dt: number, player: Person | null) {
    w.yield -= dt;
    const q = w.side2!;
    const [dx, dz] = [q.x - w.pos.x, q.z - w.pos.z];
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 1.7 * dt);
    const me = player?.group.position ?? w.pos;
    const f = Math.hypot(me.x - w.pos.x, me.z - w.pos.z) || 1;
    this.move(w, w.pos.x + (d ? (dx / d) * step : 0), w.pos.z + (d ? (dz / d) * step : 0), dt, (me.x - w.pos.x) / f, (me.z - w.pos.z) / f);
    w.v = 0;
    w.waits = false;
    if (w.yield <= 0 && w.loop && !w.queue) this.rejoin(w);
  }

  /** Keep level with a friend, or fall in behind where the way is narrow. */
  private beside(w: Stroller, dt: number) {
    const m = w.mate!;
    let [x, z] = [m.pos.x - m.hz * 0.58 * w.side, m.pos.z + m.hx * 0.58 * w.side];
    if (!this.ground[Math.abs(m.pos.z) < 6.2 ? 'free' : 'footpath'](x, z)) [x, z] = [m.pos.x - m.hx * 0.72, m.pos.z - m.hz * 0.72];
    const [dx, dz] = [x - w.pos.x, z - w.pos.z];
    const d = Math.hypot(dx, dz);
    const step = Math.min(d * damp(3.5, dt), 1.9 * dt);
    if (d > 1e-3) this.move(w, w.pos.x + (dx / d) * step, w.pos.z + (dz / d) * step, dt, m.hx, m.hz);
    if (Math.abs(w.pos.z) < 6.2) this.traffic.push(w.pos, 0.2);
    w.v = m.v;
    w.waits = false;
  }

  private move(w: Stroller, x: number, z: number, dt: number, hx: number, hz: number) {
    const v = Math.hypot(x - w.pos.x, z - w.pos.z) / Math.max(dt, 1e-4);
    w.person.speed += (Math.min(v, 2) - w.person.speed) * damp(8, dt);
    const k = damp(4, dt);
    w.hx += (hx - w.hx) * k;
    w.hz += (hz - w.hz) * k;
    w.person.yaw = Math.atan2(w.hx, w.hz);
    w.pos.set(x, w.pos.y + (groundY(x, z) - w.pos.y) * damp(12, dt), z);
  }

  private stand(w: Stroller, dt: number, player: Person | null) {
    const s = w.spot!;
    const me = w.person;
    me.speed = 0;
    const [bx, bz] = [s.x - w.pos.x, s.z - w.pos.z];
    const back = Math.hypot(bx, bz);
    if (back > 0.04) {
      const step = Math.min(back, 0.9 * dt);
      return this.move(w, w.pos.x + (bx / back) * step, w.pos.z + (bz / back) * step, dt, bx / back, bz / back);
    }
    me.yaw += Math.atan2(Math.sin(Math.atan2(s.look[0] - s.x, s.look[2] - s.z) - me.yaw), Math.cos(Math.atan2(s.look[0] - s.x, s.look[2] - s.z) - me.yaw)) * damp(4, dt);
    const c = (w.t + dt) % 16;
    const up = s.kind === 'photo' && c < 8;
    me.look = V(...s.look);
    if (s.kind === 'chat' && c > 12) me.look = me.local(0.8, 3, 3); // up at the lights
    if (!up && player && c > 9 && c < 12 && me.group.position.distanceTo(player.group.position) < 3.5) me.look = player.group.position.clone().add(V(0, player.eyeHeight, 0));
    const y = me.eyeHeight - 0.23;
    if (s.kind === 'chat') {
      const talk = c < 5 ? 1 : 0;
      me.goals.R = { pos: me.local(-0.24, 1.02 + Math.sin(w.t * 5) * 0.05, 0.3), weight: talk, fingers: V(0.1, 0.5, 1), palm: V(0.4, 1, 0), curl: 0.3 };
      if (!w.body.bag) me.goals.L = { pos: me.goals.L.pos, weight: 0 };
    } else {
      me.goals.L = { pos: me.local(0.066, y, 0.36), weight: up ? 1 : 0, fingers: V(-0.05, 1, 0.12), palm: V(-1, 0, -0.2), curl: 0.5 };
      me.goals.R = { pos: me.local(-0.098, y, 0.36), weight: up ? 1 : 0, fingers: V(0.05, 1, 0.12), palm: V(1, 0, -0.2), curl: 0.5 };
    }
    w.phone!.visible = up && c > 0.7;
  }

  /** Pose and draw only those who can be seen; people farther off move at a lower rate. */
  private show(w: Stroller, dt: number, d: number, inView: boolean, player: Person | null) {
    const p = w.person;
    w.t += dt;
    w.owed += dt;
    // someone right against the lens would fill the screen, so they are not drawn
    const was = p.group.visible;
    p.group.visible = d < FAR && (inView || d < 7) && Math.hypot(w.pos.x - this.lens.x, w.pos.z - this.lens.z) > 1.1;
    if (w.phase === 'inside') p.group.visible = false;
    // people out of sight leave the scene altogether, so they cost nothing
    if (p.group.visible !== was) p.group.visible ? this.scene.add(p.group) : this.scene.remove(p.group);
    if (!p.group.visible) { w.owed = 0; p.group.position.copy(w.pos); return; }
    const every = d < 16 ? 1 : d < 34 ? 2 : 3;
    if (was && (this.frame + w.id) % every) return;
    p.group.position.copy(w.pos);
    p.mesh.geometry = w.body.shapes[DETAIL.findIndex(([, to]) => d < to)];
    if (!w.spot) {
      const c = w.t % 13;
      const met = player && d < 4 && c < 6 && (player.group.position.x - w.pos.x) * w.hx + (player.group.position.z - w.pos.z) * w.hz > 0.4;
      const m = w.mate ?? null;
      if (!w.queue) p.look = met ? player!.group.position.clone().add(V(0, player!.eyeHeight, 0)) : m && c < 5 ? m.pos.clone().add(V(0, m.person.eyeHeight, 0)) : c > 9 ? p.local(Math.sin(w.t) * 2, 4.5, 6) : null;
      p.goals.L = w.body.bag ? { pos: p.local(0.3, 0.74, 0.03 + Math.sin(p.phase) * 0.05), weight: 1, fingers: V(0.1, -1, 0), palm: V(-1, 0, 0), curl: 1.7 } : { pos: p.goals.L.pos, weight: 0 };
      p.goals.R.weight = 0;
    }
    p.mesh.castShadow = d < (level === 'phone' ? 5 : level === 'light' ? 9 : 18);
    p.update(w.owed);
    w.owed = 0;
    if (w.phone?.visible) {
      const at = p.wrist('L').add(p.wrist('R')).multiplyScalar(0.5).add(V(0, 0.135, 0));
      w.phone.position.copy(p.group.worldToLocal(at));
      p.stale = true;
    }
    if (d < 16 && !w.spot) this.prints.track(p, dt);
  }
}
