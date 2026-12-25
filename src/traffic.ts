import * as THREE from 'three';
import { Q } from './quality';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLANE } from './batch';
import { poolMat } from './buildings';
import { Ctx } from './ctx';
import { groundY } from './layout';
import { M, glow } from './materials';

const N = 18;
const CRUISE = 4.6; // m/s: a crowded festival evening
const BRAKE = 4.2;
const FRONT = 2.35; // from the middle of the car to its bumper
const WHEEL = { x: 1.29, y: 0.332, r: 0.332 };
const REACH = 13; // how far ahead a driver looks
const LANE = 3; // distance from the middle of Park Street
const NEAR_SIDE = 237.8; // Chowringhee, southbound, beside the pavement
const FAR_SIDE = 246.2; // northbound, beyond the flyover's pillars

export interface Body { x: number; z: number; vx: number; vz: number; player?: boolean; waiting?: boolean }
interface Taxi { s: number; v: number; want: number; brake: number; held: number; x: number; z: number; dx: number; dz: number }

/** The round the taxis drive, always on the left: down Park Street, round Chowringhee under the flyover, and back. */
function route() {
  const pts: [number, number][] = [];
  const step = 0.25;
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / step);
    for (let i = 0; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
  };
  const arc = (cx: number, cz: number, r: number, a0: number, a1: number) => {
    const n = Math.round((Math.abs(a1 - a0) * r) / step);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  };
  const h = Math.PI / 2;
  const [u, w] = [(NEAR_SIDE + FAR_SIDE) / 2, (FAR_SIDE - NEAR_SIDE) / 2];
  const R = 5;
  const turn = NEAR_SIDE - R;
  line(-51, -LANE, turn, -LANE);
  arc(turn, -LANE - R, R, h, 0);
  line(NEAR_SIDE, -LANE - R, NEAR_SIDE, -36);
  arc(u, -36, w, -2 * h, 0);
  line(FAR_SIDE, -36, FAR_SIDE, 63);
  arc(u, 63, w, 0, 2 * h);
  line(NEAR_SIDE, 63, NEAR_SIDE, LANE + R);
  arc(turn, LANE + R, R, 0, -h);
  line(turn, LANE, -51, LANE);
  arc(-51, 0, LANE, h, 3 * h);
  return { pts, length: pts.length * step, step };
}

/** Taxis that keep moving, queue behind each other, and stop for anyone in front of them. */
export class Traffic {
  taxis: Taxi[] = [];
  crossings: number[] = [];
  readonly path = route();
  private parts: { mesh: THREE.InstancedMesh; wheel?: [number, number] }[] = [];
  private lamps!: THREE.InstancedMesh;
  private tails!: THREE.InstancedMesh;
  private pools: { mesh: THREE.InstancedMesh; ahead: number }[] = [];
  private stops: number[] = [];
  private t = 0;

  constructor(private ctx: Ctx) {
    for (let i = 0; i < N; i++) this.taxis.push({ s: ((i + 0.35 * Math.sin(i * 5.1)) / N) * this.path.length, v: CRUISE, want: 0.9 + 0.2 * Math.abs(Math.sin(i * 2.7)), brake: 0, held: 0, x: 0, z: 0, dx: 1, dz: 0 });
    for (const k of this.taxis) this.put(k);
  }

  async load() {
    const gltf = await new GLTFLoader().loadAsync('models/taxi.glb');
    gltf.scene.updateMatrixWorld(true);
    const make = (g: THREE.BufferGeometry, m: THREE.Material, wheel?: [number, number], shadow = true) => {
      const mesh = new THREE.InstancedMesh(g, m, N);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = shadow;
      mesh.frustumCulled = false;
      this.ctx.scene.add(mesh);
      return { mesh, wheel };
    };
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (src.name === 'taxi_headlight' || src.name === 'taxi_taillight') {
        const front = src.name === 'taxi_headlight';
        const p = make(g, front ? glow(0xffd79a, 2.2) : glow(0xff2a1e, 1.7), undefined, false);
        for (let i = 0; i < N; i++) p.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
        if (front) this.lamps = p.mesh;
        else this.tails = p.mesh;
        this.parts.push(p);
        return;
      }
      const mat = src.name === 'taxi_snow' ? M.snow : src;
      if (src.name !== 'taxi_rubber' && src.name !== 'taxi_chrome') { this.parts.push(make(g, mat)); return; }
      // tyres and hubcaps come away from the body so that they can roll
      const flat = g.index ? g.toNonIndexed() : g;
      const at = flat.attributes.position;
      const owner = (i: number) => {
        for (const wx of [WHEEL.x, -WHEEL.x]) if ([0, 1, 2].every((k) => Math.hypot(at.getX(i + k) - wx, at.getY(i + k) - WHEEL.y) < WHEEL.r + 0.012 && Math.abs(at.getZ(i + k)) > 0.6)) return wx;
        return 0;
      };
      const sort = new Map<number, number[]>([[0, []], [WHEEL.x, []], [-WHEEL.x, []]]);
      for (let i = 0; i < at.count; i += 3) sort.get(owner(i))!.push(i, i + 1, i + 2);
      for (const [wx, idx] of sort) {
        if (!idx.length) continue;
        const part = flat.clone();
        part.setIndex(idx);
        const solid = part.toNonIndexed();
        if (wx) solid.translate(-wx, -WHEEL.y, 0);
        this.parts.push(make(solid, mat, wx ? [wx, WHEEL.y] : undefined));
      }
    });
    for (const [hex, a, ahead, w, h] of [[0xffc27a, 0.42, 4.6, 6, 2.6], [0xff3322, 0.3, -3, 2.4, 2]]) {
      const { mesh } = make(PLANE.clone().scale(w, h, 1).rotateX(-Math.PI / 2), poolMat(hex, a), undefined, false);
      this.pools.push({ mesh, ahead });
    }
    this.draw();
  }

  private view = new THREE.Frustum();
  private eye: THREE.Vector3 | null = null;
  /** Taxis outside this camera's view are driven but not drawn. */
  watch(cam: THREE.PerspectiveCamera) {
    this.eye = cam.position;
    const far = cam.far;
    cam.far = Q.haze;
    cam.updateProjectionMatrix();
    this.view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    cam.far = far;
    cam.updateProjectionMatrix();
  }

  /** Stripes where people cross; taxis keep them clear when they queue. */
  zebras(xs: number[]) {
    this.crossings = xs;
    for (const x of xs) for (let z = -5.2; z <= 5.21; z += 0.8) this.ctx.batch.add(M.frame, PLANE, [x, 0.012, z], [-Math.PI / 2, 0, 0], [2.5, 0.42, 1]);
    const { pts, step } = this.path;
    pts.forEach(([x, z], i) => {
      if (Math.abs(z) !== LANE) return;
      const next = pts[(i + 1) % pts.length][0];
      for (const c of xs) if ((x - c) * (next - c) <= 0 && x !== next && next !== c) this.stops.push(i * step);
    });
  }

  private at(s: number) {
    const { pts, step } = this.path;
    const f = (((s / step) % pts.length) + pts.length) % pts.length;
    const i = Math.floor(f);
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
    return [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)];
  }
  private put(k: Taxi) {
    // both axles stay on the line, so the body swings round corners
    const [fx, fz] = this.at(k.s + WHEEL.x);
    const [bx, bz] = this.at(k.s - WHEEL.x);
    const d = Math.hypot(fx - bx, fz - bz) || 1;
    Object.assign(k, { x: (fx + bx) / 2, z: (fz + bz) / 2, dx: (fx - bx) / d, dz: (fz - bz) / d });
  }

  /**
   * How far a taxi may roll before its bumper reaches someone; also whether that someone is the player.
   * `path` holds points along its way every half metre, starting just inside the front bumper.
   */
  private clear(k: Taxi, people: { b: Body; at: [number, number][] }[]) {
    let free = Infinity;
    let polite = Infinity; // someone at the kerb, waiting to be let across
    let you = false;
    let path: number[][] | null = null;
    for (const { b, at } of people) {
      if (Math.abs(b.x - k.x) > REACH + 5 || Math.abs(b.z - k.z) > REACH + 5) continue;
      for (const [x, z] of at) {
        if ((x - k.x) ** 2 + (z - k.z) ** 2 > (REACH + 1) ** 2) continue;
        path ??= Array.from({ length: Math.ceil((REACH - FRONT) * 2) + 1 }, (_, n) => this.at(k.s + FRONT - 0.5 + n * 0.5));
        for (let n = 0; n < path.length && n * 0.5 - 0.5 < free; n++) if ((path[n][0] - x) ** 2 + (path[n][1] - z) ** 2 < 1.74) { if (b.waiting) polite = Math.min(polite, n * 0.5 - 0.5); else free = n * 0.5 - 0.5; you = !!b.player; break; }
      }
    }
    return { free: free - 1.5, polite, you };
  }

  update(dt: number, people: Body[]) {
    this.t += dt;
    const L = this.path.length;
    // where each person is, and where they will be in a moment, as far as that is on the road
    const onRoad = people.map((b) => ({ b, at: (b.waiting ? [2, 3] : b.player ? [0, 0.35, 0.7] : [0, 0.5, 1]).map((t): [number, number] => [b.x + b.vx * t, b.z + b.vz * t]).filter(([x, z], n) => (n === 0 && b.player) || groundY(x, z) === 0) })).filter((p) => p.at.length);
    const order = [...this.taxis].sort((a, b) => a.s - b.s);
    order.forEach((k, i) => {
      const next = order[(i + 1) % N];
      const gap = ((next.s - k.s + L) % L) - FRONT * 2 - 1.3;
      const { free, polite, you } = this.clear(k, onRoad);
      let room = Math.min(gap, free);
      // do not stop on a crossing: wait before it until there is space on the other side
      for (const c of this.stops) {
        const to = ((c - k.s + L) % L) - FRONT - 1.5;
        if (to < -0.4 || to > 12) continue;
        // someone on the crossing: hold at the line, leaving all of it free
        const busy = free < to + 5 || (polite < to + 5 && to > (k.v * k.v) / (2 * BRAKE));
        if (busy || (next.v < 1.2 && gap < to + 1.5 + 3 + FRONT * 2)) room = Math.min(room, to);
      }
      const [ax, az] = this.at(k.s + 1);
      const [bx, bz] = this.at(k.s + 6);
      const [cx, cz] = this.at(k.s + 3.5);
      const bend = Math.hypot((ax + bx) / 2 - cx, (az + bz) / 2 - cz);
      const top = (bend > 0.1 ? 2.6 : CRUISE) * k.want;
      const safe = room <= 0 ? 0 : Math.sqrt(2 * BRAKE * room);
      const goal = Math.min(top, safe);
      const was = k.v;
      k.v = goal < k.v ? Math.max(goal, k.v - (room < 1 ? 14 : BRAKE * 1.6) * dt) : Math.min(goal, k.v + 1.7 * dt);
      if (room <= 0 && k.v < 0.4) k.v = 0;
      k.brake = was - k.v > 0.4 * dt || k.v < 0.15 ? 1 : Math.max(0, k.brake - dt * 5);
      k.held = you && k.v < 0.1 ? k.held + dt : 0;
      k.s = (k.s + k.v * dt) % L;
      this.put(k);
    });
    this.draw();
  }

  private draw() {
    const m = new THREE.Matrix4();
    const w = new THREE.Matrix4();
    const shown = this.taxis.filter((k) => !this.eye || Math.hypot(k.x - this.eye.x, k.z - this.eye.z) < 14 || this.view.intersectsSphere(new THREE.Sphere(new THREE.Vector3(k.x, 1, k.z), 6)));
    for (const p of [...this.parts, ...this.pools]) p.mesh.count = shown.length;
    shown.forEach((k, i) => {
      m.makeRotationY(Math.atan2(-k.dz, k.dx)).setPosition(k.x, 0.01, k.z);
      for (const p of this.parts) {
        if (p.wheel) w.makeRotationZ(-k.s / WHEEL.r).setPosition(p.wheel[0], p.wheel[1], 0).premultiply(m);
        p.mesh.setMatrixAt(i, p.wheel ? w : m);
      }
      for (const p of this.pools) p.mesh.setMatrixAt(i, w.makeTranslation(p.ahead, 0.025, 0).premultiply(m));
      // two polite flashes of the headlights for a player who stays in the way
      const c = k.held % 7;
      const flash = k.held > 3 && (c < 0.18 || (c > 0.34 && c < 0.52)) ? 2.6 : 1;
      this.lamps?.setColorAt(i, new THREE.Color(flash, flash, flash));
      const b = 0.55 + 1.5 * k.brake;
      this.tails?.setColorAt(i, new THREE.Color(b, b, b));
    });
    for (const p of [...this.parts, ...this.pools]) p.mesh.instanceMatrix.needsUpdate = true;
    for (const l of [this.lamps, this.tails]) if (l?.instanceColor) l.instanceColor.needsUpdate = true;
  }

  /** Is it safe to walk on from here, or is a taxi about to pass? */
  coming(x: number, z: number, hx: number, hz: number) {
    for (const k of this.taxis) {
      if (Math.abs(k.x - x) > 14 || Math.abs(k.z - z) > 14) continue;
      const [ex, ez] = [x - k.x, z - k.z];
      if (Math.abs(ex * k.dx + ez * k.dz) < FRONT + 0.2 && Math.abs(ex * k.dz - ez * k.dx) < 1.1) continue; // already beside it: keep going
      for (let t = 0; t <= 2.4; t += 0.3) {
        const [px, pz] = [x + hx * (0.4 + t), z + hz * (0.4 + t)];
        const go = k.v * t;
        const [rx, rz] = [px - k.x - k.dx * go, pz - k.z - k.dz * go];
        const f = rx * k.dx + rz * k.dz;
        const l = Math.abs(rx * k.dz - rz * k.dx);
        if (l < 1.25 && f > -FRONT - 0.35 && f < FRONT + (k.v > 0.5 ? 1.1 : 0.35)) return true;
      }
    }
    return false;
  }

  solidAt(x: number, z: number) {
    return this.taxis.some((k) => Math.abs((x - k.x) * k.dx + (z - k.z) * k.dz) < FRONT && Math.abs((z - k.z) * k.dx - (x - k.x) * k.dz) < 0.85);
  }

  /** Cars are solid: keep a walker of radius `r` outside them. */
  push(p: THREE.Vector3, r: number) {
    for (const k of this.taxis) {
      const [rx, rz] = [p.x - k.x, p.z - k.z];
      const f = rx * k.dx + rz * k.dz;
      const l = rz * k.dx - rx * k.dz;
      const [a, b] = [FRONT - 0.05 + r - Math.abs(f), 0.93 + r - Math.abs(l)];
      if (a <= 0 || b <= 0) continue;
      const [df, dl] = a < b ? [Math.sign(f) * a, 0] : [0, Math.sign(l || 1) * b];
      p.x += df * k.dx - dl * k.dz;
      p.z += df * k.dz + dl * k.dx;
    }
  }
}
