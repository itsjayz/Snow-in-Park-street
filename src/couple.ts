import * as THREE from 'three';
import { Person } from './person';
import { HER, HIM } from './cast';
import { Footprints } from './footprints';
import { groundY, L } from './layout';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const SIDE = 0.34; // each partner's distance from the middle
const PACE = 1.05;
const TREE_STOP = V(37, 0, -16.6);
const CAFE_STOP = V(141, 0, -8.75); // by the tea room's corner window
const LANE = -9.35; // the clear walking line along the south pavement
const KEEN = V(L.tree.x, 9, L.tree.z);

export type Mode = 'stroll' | 'pause' | 'helping' | 'rejoin';

/** Two residents walking hand in hand along Park Street, from the tea room on Middleton Row to the tree in Allen Park. */
export class Couple {
  her = new Person(HER);
  him = new Person(HIM);
  mode: Mode = 'stroll';
  /** Where each stands while helping with a photo, and which way they face. */
  posts = { her: { p: V(0, 0, 0), yaw: 0 }, him: { p: V(0, 0, 0), yaw: 0 } };
  photographing = false;
  /** Stopped by a snowball. */
  private stopped = false;
  hold(on: boolean) {
    if (!on && this.stopped) this.mode = 'rejoin';
    this.stopped = on;
  }
  phone: THREE.Mesh;
  private curve: THREE.CatmullRomCurve3;
  private len: number;
  private s: number;
  private v = 0;
  private stops: { s: number; at: 'tree' | 'cafe' }[];
  private next = 0;
  private wait = 0;
  private mid = V(0, 0, 0);
  private yaw = Math.PI;
  private t = 0;
  private near: THREE.Vector3 | null = null;

  constructor(scene: THREE.Scene, private prints: Footprints) {
    const pts: [number, number][] = [[140, -9.2], [138, LANE], [120, LANE], [100, LANE], [80, LANE], [60, LANE], [42, -9.2], [38.8, -9.9], [38.1, -12], [38.1, -14], [37.9, -16.1], [37, -16.6], [36.1, -16.1], [35.7, -14], [35.8, -11.4], [36.4, -9.4], [38.4, -8.75], [44, -8.75], [60, -8.75], [80, -9.1], [100, -8.75], [120, -8.75], [138, -8.75], [141, -8.75], [141.4, -9.05]];
    this.curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), true, 'centripetal');
    this.curve.arcLengthDivisions = 2400;
    this.len = this.curve.getLength();
    const nearest = (p: THREE.Vector3) => {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < 4800; i++) {
        const d = this.curve.getPointAt(i / 4800).distanceToSquared(p);
        if (d < bd) { bd = d; best = i / 4800; }
      }
      return best * this.len;
    };
    this.stops = [{ s: nearest(TREE_STOP), at: 'tree' }, { s: nearest(CAFE_STOP), at: 'cafe' }];
    // they are looking in at the cakes; they set off when the player comes by, or after a while
    this.next = 1;
    this.s = this.stops[1].s;
    this.mode = 'pause';
    this.wait = 90;
    this.phone = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.155, 0.011), new THREE.MeshStandardMaterial({ color: 0x15151d, roughness: 0.35 }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.142), new THREE.MeshBasicMaterial({ color: 0xbfd4ff }));
    screen.position.z = -0.0062;
    screen.rotation.y = Math.PI;
    this.phone.add(screen);
    this.phone.visible = false;
    scene.add(this.her.group, this.him.group, this.phone);
    this.anchor();
    this.slots(1);
  }

  get atTree() { return this.mid.z < -11.5; }
  get centre() { return this.mid; }
  get holding() { return !this.stopped && (this.mode === 'stroll' || this.mode === 'pause'); }
  /** Both have reached their photo positions. */
  get settled() {
    return this.mode === 'helping' && (['her', 'him'] as const).every((k) => Math.hypot(this[k].group.position.x - this.posts[k].p.x, this[k].group.position.z - this.posts[k].p.z) < 0.12);
  }

  help() { this.mode = 'helping'; }
  release() {
    this.photographing = false;
    if (this.mode === 'helping') this.mode = 'rejoin';
  }

  /** Keep the player from walking through them, and note when they come close. */
  avoid(p: THREE.Vector3, active: boolean) {
    this.near = active && p.distanceTo(this.mid.clone().setY(p.y)) < 5 ? p : null;
    if (!active) return;
    for (const who of [this.her, this.him]) {
      const q = who.group.position;
      const dx = p.x - q.x;
      const dz = p.z - q.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.58 && d > 1e-4) {
        p.x = q.x + (dx / d) * 0.58;
        p.z = q.z + (dz / d) * 0.58;
      }
    }
  }

  private anchor() {
    this.mid.copy(this.curve.getPointAt((this.s % this.len) / this.len));
  }
  private slot(k: number) {
    return V(k * SIDE, 0, 0).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.mid);
  }
  /** Move both to their places beside the shared anchor; `k` is how tightly they follow it. */
  private slots(k: number) {
    for (const [who, side] of [[this.her, -1], [this.him, 1]] as const) {
      const q = this.slot(side);
      who.group.position.x += (q.x - who.group.position.x) * k;
      who.group.position.z += (q.z - who.group.position.z) * k;
    }
  }

  update(dt: number, player: Person | null) {
    this.t += dt;
    const before = [this.her, this.him].map((w) => w.group.position.clone());
    const stop = this.stops[this.next];
    if (this.stopped) this.v = 0;
    else if (this.mode === 'stroll') {
      const left = (stop.s - this.s + this.len) % this.len;
      let want = Math.min(PACE, Math.sqrt(2 * 0.55 * Math.max(0, left - 0.01)) + 0.04);
      // give way when the player is standing right in front
      if (this.near) {
        const f = this.near.clone().sub(this.mid);
        const ahead = f.x * Math.sin(this.yaw) + f.z * Math.cos(this.yaw);
        const across = Math.abs(f.x * Math.cos(this.yaw) - f.z * Math.sin(this.yaw));
        if (ahead > 0 && ahead < 1.5 && across < 0.85) want = 0;
      }
      this.v += (want - this.v) * damp(4, dt);
      const step = Math.min(this.v * dt, left);
      this.s = (this.s + step) % this.len;
      if (left - step < 0.02) {
        this.mode = 'pause';
        this.wait = stop.at === 'tree' ? 70 : 20;
        this.v = 0;
      }
      this.anchor();
    } else if (this.mode === 'pause') {
      // linger while the player is close by the tree, so there is time to ask; from the café, set off as company arrives
      if (stop.at === 'cafe' && this.near) this.wait = Math.min(this.wait, 3);
      if (!(stop.at === 'tree' && this.near && this.wait < 3)) this.wait -= dt;
      if (this.wait <= 0) {
        this.mode = 'stroll';
        this.next = (this.next + 1) % this.stops.length;
      }
    }

    if (this.holding) {
      const tan = this.curve.getTangentAt((this.s % this.len) / this.len);
      const face = this.mode === 'pause' ? Math.PI : Math.atan2(tan.x, tan.z);
      const d = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw));
      const turn = d * damp(3, dt);
      this.yaw += THREE.MathUtils.clamp(turn, -1.5 * dt, 1.5 * dt);
      this.slots(damp(14, dt));
      for (const w of [this.her, this.him]) w.yaw = this.yaw;
    } else if (!this.stopped) {
      let there = true;
      for (const [k, side] of [['her', -1], ['him', 1]] as const) {
        const who = this[k];
        const post = this.mode === 'helping' ? this.posts[k] : { p: this.slot(side), yaw: this.yaw };
        const p = who.group.position;
        const v = V(post.p.x - p.x, 0, post.p.z - p.z);
        const d = v.length();
        const go = Math.min(1.35 * dt, d * damp(5, dt));
        if (d > 0.002) p.addScaledVector(v.divideScalar(d), go);
        const face = d > 0.22 ? Math.atan2(v.x, v.z) : post.yaw;
        const a = Math.atan2(Math.sin(face - who.yaw), Math.cos(face - who.yaw));
        who.yaw += a * damp(6, dt);
        there &&= d < 0.05 && Math.abs(a) < 0.12;
      }
      if (this.mode === 'rejoin' && there) {
        this.mode = 'pause';
        this.wait = 3.5;
      }
    }

    const { her, him } = this;
    [her, him].forEach((w, i) => {
      const p = w.group.position;
      p.y += (groundY(p.x, p.z) - p.y) * damp(12, dt);
      const v = Math.hypot(p.x - before[i].x, p.z - before[i].z) / Math.max(dt, 1e-4);
      w.speed += (Math.min(v, 2) - w.speed) * damp(10, dt);
    });
    if (this.mode === 'stroll') her.phase = him.phase; // in step

    this.act(player);
    her.update(dt);
    him.update(dt);
    this.prints.track(her, dt);
    this.prints.track(him, dt);
    this.holdPhone();
  }

  private act(player: Person | null) {
    const { her, him } = this;
    const eyes = (p: Person) => p.group.position.clone().add(V(0, p.eyeHeight, 0));
    const pausing = this.mode === 'pause';
    // joined hands: both wrists reach for the same point between them
    const g = Math.max(her.group.position.y, him.group.position.y);
    const swing = this.mode === 'stroll' ? Math.sin(him.phase) * 0.07 * Math.min(1, him.speed) : 0;
    const grip = her.group.position.clone().lerp(him.group.position, 0.49).setY(g + 0.865);
    grip.add(V(0, 0, 0.07 + swing).applyAxisAngle(V(0, 1, 0), this.yaw));
    const off = V(0.024, 0, 0).applyAxisAngle(V(0, 1, 0), this.yaw);
    her.goals.L = { pos: grip.clone().sub(off), weight: this.holding ? 1 : 0, fingers: V(0.12, -1, 0.12), palm: V(1, 0.1, 0), curl: 1.9 };
    him.goals.R = { pos: grip.clone().add(off), weight: this.holding ? 1 : 0, fingers: V(-0.12, -1, 0.12), palm: V(-1, 0.1, 0), curl: 1.9 };

    // her free palm lifts to the flakes whenever they stop
    her.goals.R = { pos: her.local(-0.3, 1.13 + Math.sin(this.t * 1.1) * 0.012, 0.32), weight: pausing ? 1 : 0, fingers: V(-0.35, 0.12, 1), palm: V(0, 1, -0.1), curl: 0.28 };
    him.goals.L = { pos: V(0, 0, 0), weight: 0 };

    const cycle = this.t % 11;
    if (this.mode === 'stroll') {
      her.look = cycle < 3.2 ? eyes(him) : cycle > 7 ? her.local(-0.8, 3.6, 4) : null;
      him.look = cycle > 2 && cycle < 5.5 ? eyes(her) : null;
    } else {
      const sight = this.atTree ? KEEN : this.mid.clone().add(V(1, 1.2, -4));
      her.look = pausing ? (cycle < 7.5 ? her.local(-0.55, 3.1, 1.9) : sight) : null;
      him.look = pausing ? (cycle < 9 ? eyes(her) : sight) : null;
    }
    // a glance for someone walking up, more often from him
    if (player && this.near) {
      if (cycle > 5.5 && cycle < 8.5) him.look = eyes(player);
      if (cycle > 8 && cycle < 9.6) her.look = eyes(player);
    }
    if (this.mode === 'helping' && player) {
      her.look = eyes(player);
      him.look = eyes(player);
      if (this.photographing) {
        const w = V(0.02, him.eyeHeight - 0.23, 0.36);
        him.goals.L = { pos: him.local(w.x + 0.066, w.y, w.z), weight: 1, fingers: V(-0.05, 1, 0.12), palm: V(-1, 0, -0.2), curl: 0.5 };
        him.goals.R = { pos: him.local(w.x - 0.098, w.y, w.z), weight: 1, fingers: V(0.05, 1, 0.12), palm: V(1, 0, -0.2), curl: 0.5 };
        // she coaxes a smile from beside him
        her.goals.L = { pos: her.local(0.4, 1.3 + Math.sin(this.t * 7) * 0.02, 0.22), weight: 1, fingers: V(0.25 + Math.sin(this.t * 7) * 0.3, 1, 0), palm: V(0, 0, 1), curl: 0.05 };
      }
    }
  }

  private holdPhone() {
    this.phone.visible = this.photographing && this.settled;
    if (!this.phone.visible) return;
    const p = this.him.wrist('L').add(this.him.wrist('R')).multiplyScalar(0.5);
    this.phone.position.copy(p).add(V(0, 0.135, 0));
    this.phone.rotation.y = this.him.yaw;
  }
}
