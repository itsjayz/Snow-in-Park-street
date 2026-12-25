import * as THREE from 'three';
import { Colliders } from './colliders';
import { groundY, L } from './layout';
import { Person } from './person';
import { YOU } from './cast';
import { Footprints } from './footprints';
import { touch } from './ui';

const R = 0.32;
export class Walker {
  pos = new THREE.Vector3(L.metro.x, L.kerbH, L.metro.z + 2.4); // just out of the metro
  yaw = Math.PI - 0.42; // looking north to the corner of Park Street
  pitch = 0.1;
  zoom = 5;
  person = new Person(YOU);
  /** Set while the player is posing or reading a postcard. */
  frozen = false;
  /** Held at this exact place, for example on the stage. */
  anchor: THREE.Vector3 | null = null;
  /** Seconds to stand still, for example while scooping up snow. */
  pause = 0;
  /** Thumb stick: right and forward, up to 1. */
  stick = new THREE.Vector2();
  /** How much the player is trying to move, 0 to 1. */
  effort = 0;
  private keys = new Set<string>();
  private vel = new THREE.Vector3();
  private dist = 5;
  enabled = false;

  constructor(scene: THREE.Scene, private col: Colliders, private prints: Footprints, dom: HTMLElement) {
    this.person.yaw = this.yaw + Math.PI;
    scene.add(this.person.group);
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    dom.addEventListener('click', () => {
      if (this.enabled && !this.frozen && !touch && document.pointerLockElement !== dom) void Promise.resolve(dom.requestPointerLock()).catch(() => {});
    });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== dom) return;
      this.turn(e.movementX, e.movementY);
    });
    addEventListener('wheel', (e) => this.enabled && (this.zoom = THREE.MathUtils.clamp(this.zoom + e.deltaY * 0.004, 2.4, 9)), { passive: true });
  }

  turn(dx: number, dy: number) {
    if (this.anchor) return;
    this.yaw -= dx * 0.0024;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.002, -0.55, 0.9);
  }
  holding(...codes: string[]) { return codes.some((c) => this.keys.has(c)); }

  /** Stop taking input, for example while the map is open. */
  rest() {
    this.enabled = false;
    this.keys.clear();
    this.stick.set(0, 0);
  }

  update(dt: number, cam: THREE.PerspectiveCamera) {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0);
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.y;
    const s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const want = new THREE.Vector3(-sin * f + cos * s, 0, -cos * f - sin * s);
    this.pause -= dt;
    if (this.frozen || this.anchor || this.pause > 0) want.set(0, 0, 0);
    this.effort = Math.min(1, want.length());
    // a thumb pushed all the way hurries; a gentle push strolls
    const pace = k('ShiftLeft', 'ShiftRight') || this.stick.length() > 0.94 ? 4.4 : this.stick.length() ? 0.6 + 1.7 * this.effort : 2.1;
    if (want.lengthSq() > 0.01) want.normalize().multiplyScalar(pace);
    else want.set(0, 0, 0);
    this.vel.lerp(want, 1 - Math.exp(-dt * 9));
    const from = this.pos.clone();
    this.pos.addScaledVector(this.vel, dt);
    if (this.anchor) this.vel.set(0, 0, 0);
    else this.col.resolveCircle(this.pos, R);
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, L.xMin, L.xMax);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, L.zMin, L.zMax);
    if (this.anchor) this.pos.copy(this.anchor);
    else this.pos.y += (groundY(this.pos.x, this.pos.z) - this.pos.y) * (1 - Math.exp(-dt * 16));
    const me = this.person;
    if (this.vel.lengthSq() > 0.1) {
      const a = Math.atan2(this.vel.x, this.vel.z);
      const d = Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw));
      me.yaw += d * (1 - Math.exp(-dt * 10));
    }
    // step at the speed actually covered, so feet do not run on the spot against a wall
    const moved = Math.hypot(this.pos.x - from.x, this.pos.z - from.z) / Math.max(dt, 1e-4);
    me.speed += (Math.min(moved, 5) - me.speed) * (1 - Math.exp(-dt * 12));
    me.group.position.copy(this.pos);
    me.update(dt);
    this.prints.track(me, 0);
    this.place(cam, dt);
  }

  private place(cam: THREE.PerspectiveCamera, dt: number) {
    const target = this.pos.clone();
    target.y += 1.55;
    // over the shoulder, so the player does not cover whoever they are talking to
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    target.addScaledVector(right, Math.min(0.55, Math.max(0, this.col.raycast(target, right, 0.9) - 0.35)));
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    let d = Math.max(0.7, this.col.raycast(target, dir, this.zoom + 0.3) - 0.3);
    if (dir.y < 0) d = Math.min(d, Math.max(0.7, (target.y - 0.35) / -dir.y)); // stay above the snow
    this.dist = d < this.dist ? d : this.dist + (d - this.dist) * (1 - Math.exp(-dt * 5));
    cam.position.copy(target).addScaledVector(dir, this.dist);
    // look slightly up the street so the arches stay in frame
    cam.lookAt(target.x, target.y + 0.45, target.z);
    this.person.group.visible = this.dist > 1;
  }
}
