import * as THREE from 'three';
import { Colliders } from './colliders';
import { Couple } from './couple';
import { Crowd } from './crowd';
import { groundY } from './layout';
import { M } from './materials';
import { Person } from './person';
import { LUMPS } from './shapes';
import { Sound } from './sound';
import { Traffic } from './traffic';
import { speak } from './ui';
import { Walker } from './walker';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = 9.8;
const any = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const towards = (me: Person, p: THREE.Vector3, dt: number, k = 7) => {
  const a = Math.atan2(p.x - me.group.position.x, p.z - me.group.position.z) - me.yaw;
  me.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * k));
};

/** Somebody who can be hit, and how to stop them and let them go again. */
interface Mark { person: Person; hold: (on: boolean) => void }
type Phase = 'surprise' | 'scoop' | 'wait' | 'throw' | 'watch' | 'laugh';
interface Prank { mark: Mark; phase: Phase; t: number; tries: number }
/** Thrown by the player it flies freely; thrown back, it follows a planned arc that ends at the player, or just beside them. */
interface Ball { mesh: THREE.Mesh; p: THREE.Vector3; v: THREE.Vector3; back: { prank: Prank; from: THREE.Vector3; t: number; T: number; miss: THREE.Vector3 | null } | null }

/** One arm's way through a throw; `k` runs from 0 (wound up behind the ear) to 1 (let go in front). */
function hurl(me: Person, k: number) {
  const s = THREE.MathUtils.smoothstep(k, 0.35, 1);
  me.goals.R = { pos: me.local(-0.3 + 0.12 * s, me.eyeHeight + 0.12 - 0.2 * s, -0.22 + 0.75 * s), weight: 1, fingers: V(0, 1 - s, 0.3 + s), palm: V(0, -s, 1), curl: 1 - 0.8 * s };
}
function stoop(me: Person, k: number) {
  me.crouch = 0.85 * Math.sin(Math.PI * Math.min(1, k));
  me.goals.R = { pos: me.local(-0.2, 0.14 + (1 - Math.sin(Math.PI * k)) * 0.8, 0.42), weight: 1, fingers: V(0, -0.7, 1), palm: V(0.3, -1, 0), curl: 0.8 };
}

export class Snowballs {
  /** What is in the player's hand. */
  ready = false;
  /** Chance that somebody's first throw goes wide. The next one never does. */
  wide = 0.5;
  /** Kept for checks: what happened so far. */
  score = { thrown: 0, hits: 0, returned: 0, missed: 0, caught: 0 };
  pranks: Prank[] = [];
  private balls: Ball[] = [];
  private held: THREE.Mesh;
  private act: { kind: 'scoop' | 'throw'; t: number } | null = null;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private puffs: THREE.InstancedMesh;
  private marks: THREE.InstancedMesh;
  private stuck: { mesh: THREE.Mesh; at: THREE.Vector3; left: number }[] = [];
  private n = 0;
  private splats = 0;
  private aim: Mark | null = null;
  private flake = document.getElementById('flake')!;
  private ring = document.getElementById('aim')!;

  constructor(private scene: THREE.Scene, private me: Walker, private crowd: Crowd, private couple: Couple, private traffic: Traffic, private col: Colliders, private sound: Sound, private solid: () => { p: THREE.Vector3; r: number; h: number }[]) {
    this.held = this.ball(0.075);
    this.held.visible = false;
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.028, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x8090c0, emissiveIntensity: 0.35 }), 140);
    this.marks = new THREE.InstancedMesh(LUMPS[1], M.snow, 24);
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [m, c] of [[this.puffs, 140], [this.marks, 24]] as const) {
      for (let i = 0; i < c; i++) m.setMatrixAt(i, none);
      m.frustumCulled = false;
      scene.add(m);
    }
    this.bits = Array.from({ length: 140 }, () => ({ p: V(), v: V(), life: 0 }));
    for (const at of [V(-0.09, 0.1, 0.15), V(0.07, 0.03, 0.16), V(0.0, 0.17, 0.13)]) {
      const mesh = this.ball(0.05);
      mesh.scale.set(1.1, 0.8, 0.5);
      mesh.visible = false;
      this.stuck.push({ mesh, at, left: 0 });
    }
  }
  private ball(r: number) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), M.snow);
    m.castShadow = true;
    this.scene.add(m);
    return m;
  }

  /** F or a click: bend down for snow, and the next time throw it. */
  use() {
    if (this.act || this.me.frozen || !this.me.enabled) return;
    this.act = { kind: this.ready ? 'throw' : 'scoop', t: 0 };
    if (!this.ready) {
      this.me.pause = 0.75;
      this.sound.fx('scoop', this.me.pos);
    }
  }
  drop() { this.ready = false; this.act = null; this.held.visible = false; this.me.person.crouch = 0; }

  /** The player's own arms, just before each pose. */
  pose(me: Person, dt: number) {
    if (!this.act) {
      if (this.ready) me.goals.R = { pos: me.local(-0.24, 1.02, 0.26), weight: 1, fingers: V(0, 0.1, 1), palm: V(0.2, 1, 0), curl: 0.9 };
      return;
    }
    const a = this.act;
    a.t += dt;
    if (a.kind === 'scoop') {
      stoop(me, a.t / 0.75);
      if (a.t > 0.4) this.ready = true;
      if (a.t >= 0.75) { this.act = null; me.crouch = 0; }
      return;
    }
    const aim = this.target();
    towards(me, aim, dt, 14);
    hurl(me, a.t / 0.34);
    if (a.t > 0.28 && this.ready) {
      this.ready = false;
      this.launch(aim);
    }
    if (a.t > 0.5) { this.act = null; me.goals.R.weight = 0; }
  }

  private cam: THREE.Camera | null = null;
  /** Every person near enough to throw at. */
  private people(): Mark[] {
    const s = this.crowd.stream;
    const p = this.me.pos;
    return [
      ...s.all.filter((w) => w.phase !== 'inside' && w.person.group.visible && Math.abs(w.pos.x - p.x) < 32 && Math.abs(w.pos.z - p.z) < 32).map((w) => ({ person: w.person, hold: (on: boolean) => s.hold(w, on) })),
      ...this.crowd.people.map((c) => ({ person: c.person, hold: (on: boolean) => { c.held = on; } })),
      ...[this.couple.her, this.couple.him].map((person) => ({ person, hold: (on: boolean) => this.couple.hold(on || this.pranks.some((k) => k.mark.person !== person && (k.mark.person === this.couple.her || k.mark.person === this.couple.him))) })),
    ];
  }
  private chest = (m: Person) => m.group.position.clone().add(V(0, m.eyeHeight * 0.76, 0));

  /** Where the throw is going: whoever is closest to the middle of the view, or a point up the street. */
  private target() {
    const cam = this.cam!;
    const f = cam.getWorldDirection(V());
    let best = 0.13;
    this.aim = null;
    for (const m of this.people()) {
      const v = this.chest(m.person).sub(cam.position);
      const d = v.length();
      if (d > 26 || v.dot(f) < 0 || m.person.group.position.distanceTo(this.me.pos) < 0.7) continue;
      const a = v.angleTo(f);
      if (a < best) { best = a; this.aim = m; }
    }
    if (this.aim) return this.chest(this.aim.person);
    const flat = f.clone().setY(0).normalize();
    return this.me.pos.clone().addScaledVector(flat, 13).setY(this.me.pos.y + THREE.MathUtils.clamp(1 + f.y * 13, 0, 8));
  }

  private launch(aim: THREE.Vector3) {
    const from = this.me.person.wrist('R').add(V(0, 0.08, 0));
    const T = Math.max(0.18, from.distanceTo(aim) / 15);
    const who = this.aim?.person;
    if (who) aim.add(V(Math.sin(who.yaw), 0, Math.cos(who.yaw)).multiplyScalar(who.speed * T)); // lead a moving target
    this.balls.push({ mesh: this.ball(0.075), p: from, v: aim.sub(from).divideScalar(T).add(V(0, G * T / 2, 0)), back: null });
    this.score.thrown++;
    this.sound.fx('throw', from);
  }

  private burst(p: THREE.Vector3, away: THREE.Vector3, count = 18) {
    for (let i = 0; i < count; i++) {
      const b = this.bits[this.n++ % this.bits.length];
      b.p.copy(p);
      b.v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(3.2).addScaledVector(away, -0.9);
      b.life = 0.7 + Math.random() * 0.4;
    }
    this.sound.fx('splat', p, 0.85 + Math.random() * 0.3);
  }
  /** A flat blob left on the ground or a wall. */
  private splat(p: THREE.Vector3, n: THREE.Vector3) {
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n), V(0.13, 0.03, 0.12));
    this.marks.setMatrixAt(this.splats++ % 24, m);
    this.marks.instanceMatrix.needsUpdate = true;
  }

  private struck(m: Mark) {
    this.score.hits++;
    const was = this.pranks.find((k) => k.mark.person === m.person);
    if (was) {
      if (was.phase === 'laugh') { was.phase = 'surprise'; was.t = 0; was.tries = 0; speak(any(['Again?!', 'Oh, it is on!']), () => this.over(m.person)); }
      return;
    }
    const k: Prank = { mark: m, phase: 'surprise', t: 0, tries: 0 };
    this.pranks.push(k);
    m.hold(true);
    m.person.act = (me, dt) => this.play(k, me, dt);
    speak(any(['Arrey!', 'Oi! Who was that?', 'Ha! Just you wait!', 'Oh, now you have done it!']), () => this.over(m.person));
  }
  private over = (p: Person) => p.group.position.clone().add(V(0, p.eyeHeight + 0.32, 0));

  /** How the person hit moves through their part of the game. */
  private play(k: Prank, me: Person, dt: number) {
    towards(me, this.me.pos, dt);
    me.look = this.me.pos.clone().add(V(0, 1.45, 0));
    me.goals.L = { pos: me.goals.L.pos, weight: 0 };
    me.goals.R = { pos: me.goals.R.pos, weight: 0 };
    me.crouch = 0;
    if (k.phase === 'surprise') {
      const j = Math.max(0, 1 - k.t * 2.2);
      me.crouch = 0.12 * j;
      for (const [s, x] of [['L', 1], ['R', -1]] as const) me.goals[s] = { pos: me.local(x * 0.3, 1.22, 0.24), weight: k.t < 0.9 ? 1 : 0, fingers: V(x * 0.4, 1, 0.2), palm: V(0, 0, 1), curl: 0.1 };
    } else if (k.phase === 'scoop') stoop(me, k.t / 0.8);
    else if (k.phase === 'wait') hurl(me, 0);
    else if (k.phase === 'throw') hurl(me, k.t / 0.32);
    else if (k.phase === 'laugh') {
      me.crouch = 0.05 + 0.045 * Math.sin(k.t * 17); // shoulders shaking
      const w = Math.sin(k.t * 9) * 0.12;
      if (k.t > 0.8) me.goals.R = { pos: me.local(-0.34 + w, 1.55, 0.14), weight: 1, fingers: V(w * 2, 1, 0), palm: V(0, 0, 1), curl: 0.05 };
      me.goals.L = { pos: me.local(0.1, 1.05, 0.2), weight: 1, fingers: V(-1, 0, 0.1), palm: V(0, 0, -1), curl: 0.3 };
    }
  }

  private step(k: Prank, dt: number) {
    k.t += dt;
    const p = k.mark.person;
    const next = (phase: Phase) => { k.phase = phase; k.t = 0; };
    const gone = p.group.position.distanceTo(this.me.pos) > 75;
    if (gone) return this.free(k); // the player has left the neighbourhood altogether
    if (k.phase === 'surprise' && k.t > 1) { next('scoop'); this.sound.fx('scoop', p.group.position); }
    else if (k.phase === 'scoop' && k.t > 0.8) next('wait');
    // no fun throwing at someone who is reading the map or posing
    else if (k.phase === 'wait' && k.t > 0.25 && this.me.enabled && !this.me.frozen) next('throw');
    else if (k.phase === 'throw' && k.t > 0.26) {
      const from = p.group.position.clone().add(V(Math.sin(p.yaw) * 0.45, p.eyeHeight + 0.05, Math.cos(p.yaw) * 0.45));
      const d = from.distanceTo(this.me.pos);
      const side = Math.random() < 0.5 ? 1 : -1;
      const miss = k.tries === 0 && Math.random() < this.wide ? V(Math.cos(p.yaw) * side * 0.95, -0.2, -Math.sin(p.yaw) * side * 0.95) : null;
      this.balls.push({ mesh: this.ball(0.075), p: from.clone(), v: V(), back: { prank: k, from, t: 0, T: THREE.MathUtils.clamp(d / 13, 0.3, 2.4), miss } });
      k.tries++;
      this.score.returned++;
      this.sound.fx('throw', from);
      next('watch');
    } else if (k.phase === 'laugh' && k.t > 2.4) this.free(k);
  }
  private free(k: Prank) {
    const p = k.mark.person;
    this.pranks.splice(this.pranks.indexOf(k), 1);
    p.act = null;
    p.crouch = 0;
    p.look = null;
    p.goals.L.weight = p.goals.R.weight = 0;
    k.mark.hold(false);
  }

  /** Runs after everybody has moved. */
  update(dt: number, cam: THREE.Camera, playing: boolean) {
    this.cam = cam;
    if (this.ready && playing && !this.act) this.target();
    this.held.visible = this.ready && this.me.person.group.visible;
    if (this.held.visible) this.held.position.copy(this.me.person.wrist('R')).add(V(0, this.act?.kind === 'scoop' ? -0.06 : 0.07, 0).addScaledVector(V(Math.sin(this.me.person.yaw), 0, Math.cos(this.me.person.yaw)), 0.07));
    this.ring.classList.toggle('hidden', !this.ready || !playing);
    this.ring.classList.toggle('on', !!this.aim);
    for (const k of [...this.pranks]) this.step(k, dt);

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.back ? this.comeBack(b, dt) : this.fly(b, dt)) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        this.balls.splice(i, 1);
      } else b.mesh.position.copy(b.p);
    }
    const m = new THREE.Matrix4();
    let live = false;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      live = true;
      b.life -= dt;
      b.v.y -= 7 * dt;
      b.p.addScaledVector(b.v, dt);
      const s = Math.max(0, Math.min(1, b.life * 2));
      this.puffs.setMatrixAt(i, m.makeScale(s, s, s).setPosition(b.p));
    });
    if (live) this.puffs.instanceMatrix.needsUpdate = true;
    const body = this.me.person.bones.chest;
    for (const s of this.stuck) {
      s.left -= dt;
      s.mesh.visible = s.left > 0 && this.me.person.group.visible;
      if (s.mesh.visible) {
        s.mesh.position.copy(body.localToWorld(s.at.clone()));
        body.getWorldQuaternion(s.mesh.quaternion);
      }
    }
  }

  private fly(b: Ball, dt: number) {
    const from = b.p.clone();
    b.v.y -= G * dt;
    b.p.addScaledVector(b.v, dt);
    const dir = b.p.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const n = Math.max(1, Math.ceil(len / 0.12));
    const people = this.people();
    const snowmen = this.solid();
    for (let i = 1; i <= n; i++) {
      const q = from.clone().addScaledVector(dir, (len * i) / n);
      const hit = people.find(({ person: w }) => { const o = w.group.position; return Math.hypot(q.x - o.x, q.z - o.z) < 0.34 && q.y > o.y && q.y < o.y + w.eyeHeight + 0.22; });
      if (hit) { this.burst(q, dir); this.struck(hit); return true; }
      if (snowmen.some((s) => Math.hypot(q.x - s.p.x, q.z - s.p.z) < s.r && q.y < s.p.y + s.h)) { this.burst(q, dir, 10); return true; }
      if (this.traffic.solidAt(q.x, q.z) && q.y < 1.5) { this.burst(q, dir, 12); return true; }
    }
    const wall = this.col.raycast(from, dir, len + 0.05);
    if (wall < len) {
      const q = from.addScaledVector(dir, wall);
      this.burst(q, dir, 12);
      if (Math.abs(q.z) > 10) this.splat(q, V(0, 0, -Math.sign(q.z)));
      return true;
    }
    const y = groundY(b.p.x, b.p.z);
    if (b.p.y < y + 0.04) {
      this.burst(b.p.setY(y + 0.05), dir, 8);
      this.splat(b.p.clone().setY(y + 0.02), V(0, 1, 0));
      return true;
    }
    return b.p.y < -5;
  }

  private comeBack(b: Ball, dt: number) {
    const r = b.back!;
    r.t += dt;
    const k = Math.min(1, r.t / r.T);
    // always measured from where the player is now, so running does not help
    const end = this.chest(this.me.person);
    if (r.miss) end.add(r.miss);
    b.p.lerpVectors(r.from, end, k).y += 4 * k * (1 - k) * Math.min(3, 0.12 + r.T * r.T * 1.1);
    if (k < 1) return false;
    const dir = end.clone().sub(r.from).normalize();
    const p = r.prank.mark.person;
    if (r.miss) {
      this.score.missed++;
      this.burst(b.p, dir, 10);
      speak(any(['Missed! Wait, wait…', 'Hold still! One more.', 'That was only practice!']), () => this.over(p));
      if (this.pranks.includes(r.prank)) { r.prank.phase = 'scoop'; r.prank.t = -0.5; }
      return true;
    }
    this.score.caught++;
    this.burst(b.p, dir, 24);
    for (const s of this.stuck) s.left = 5 + Math.random() * 4;
    this.flake.classList.remove('go');
    void this.flake.offsetWidth;
    this.flake.classList.add('go');
    this.me.pause = Math.max(this.me.pause, 0.25);
    speak(any(['Ha! Got you!', 'Now we are even!', 'Merry Christmas!', 'Bullseye!']), () => this.over(p), 2.4);
    if (this.pranks.includes(r.prank)) { r.prank.phase = 'laugh'; r.prank.t = 0; }
    return true;
  }
}
