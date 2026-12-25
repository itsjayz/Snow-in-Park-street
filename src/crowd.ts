import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { adoptModel } from './adopt';
import { Footprints } from './footprints';
import { groundY, L } from './layout';
import { Colliders } from './colliders';
import { Couple } from './couple';
import { Stream } from './stream';
import { Body, Traffic } from './traffic';
import { Look, Person } from './person';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const UP = V(0, 1, 0);
const NEAR = 75; // farther than this from the camera, nobody is drawn or moved

/*
 * Bodies are plain stand-ins. A finished character saved as public/models/characters/crowd-customer.glb or
 * crowd-friend.glb replaces its stand-in by itself; the accessories stay on.
 */
const CUSTOMER: Look = {
  height: 1.64, shoulder: 0.156, skin: 0xd9a078, lips: 0xa84848, hair: 'bob', hairColor: 0x1c100c,
  coat: 0x3a3d47, lining: 0x1c1e26, hem: 0.36, flare: 0.03, open: 0.2, top: 0xe9dcc6, legs: 0x2c2a3a, shoes: 0x4a2c20,
  smile: 'soft', lashes: 0.0038, seed: 12,
};
const FRIEND: Look = {
  height: 1.74, shoulder: 0.172, skin: 0xc98a60, lips: 0x8a4038, hair: 'swept', hairColor: 0x24140e,
  coat: 0x1f5148, lining: 0x0c2622, hem: 0.33, flare: 0.02, open: 0.16, top: 0xd8c8a8, legs: 0x2a2c3c, shoes: 0x3a2418,
  smile: 'soft', lashes: 0.0026, seed: 21,
};

const props = new Map<string, Promise<THREE.Object3D>>();
/** Each prop file is read once; wearers get clones that share its geometry and materials. */
export function prop(name: string) {
  let p = props.get(name);
  if (!p) props.set(name, (p = new GLTFLoader().loadAsync(`models/crowd/${name}.glb`).then((g) => g.scene)));
  return p.then((o) => {
    const c = o.clone();
    c.traverse((m) => (m.castShadow = m.receiveShadow = true));
    return c;
  });
}

/** Someone with their own errand. */
abstract class Passer {
  person: Person;
  protected t = 0;
  /** Stopped by a snowball. */
  held = false;
  private hats: { o: THREE.Object3D; at: THREE.Matrix4 }[] = [];

  constructor(look: Look, public pos: THREE.Vector3, protected prints: Footprints) {
    this.person = new Person(look);
    this.pos.y = groundY(pos.x, pos.z);
    this.person.group.position.copy(this.pos);
  }

  /** Fix a prop to the head: `y` above the head joint, `s` its size. */
  protected async wearOnHead(name: string, y: number, s: THREE.Vector3, z = 0) {
    const o = await prop(name);
    o.matrixAutoUpdate = false;
    this.person.group.add(o);
    this.hats.push({ o, at: new THREE.Matrix4().compose(V(0, y, z), new THREE.Quaternion(), s) });
  }

  /** Walk towards a point; true on arrival. `back` steps backwards without turning. */
  protected go(x: number, z: number, dt: number, pace: number, back = false) {
    const v = V(x - this.pos.x, 0, z - this.pos.z);
    const d = v.length();
    const step = Math.min(pace * dt, d * damp(4, dt) + 0.02 * dt);
    if (d > 0.01) {
      this.pos.addScaledVector(v.divideScalar(d), Math.min(step, d));
      if (!back && d > 0.15) this.face(Math.atan2(v.x, v.z), dt);
    }
    return d < 0.05;
  }
  protected face(yaw: number, dt: number, k = 4) {
    const p = this.person;
    p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * damp(k, dt);
  }

  abstract act(dt: number, player: Person | null): void;
  /** Things held in the hands, placed after the body has moved. */
  protected hold() {}

  update(dt: number, player: Person | null) {
    this.t += dt;
    const p = this.person;
    const [x, z] = [this.pos.x, this.pos.z];
    if (!this.held) this.act(dt, player);
    this.pos.y += (groundY(this.pos.x, this.pos.z) - this.pos.y) * damp(12, dt);
    const v = Math.hypot(this.pos.x - x, this.pos.z - z) / Math.max(dt, 1e-4);
    const back = (this.pos.x - x) * Math.sin(p.yaw) + (this.pos.z - z) * Math.cos(p.yaw) < 0;
    p.speed += (Math.min(v, 2) - p.speed) * damp(10, dt);
    p.group.position.copy(this.pos);
    const phase = p.phase;
    p.update(dt);
    if (back) p.phase = phase - (p.phase - phase); // legs run the other way when stepping back
    const inv = p.group.matrixWorld.clone().invert();
    for (const h of this.hats) {
      h.o.matrix.multiplyMatrices(inv, p.bones.head.matrixWorld).multiply(h.at);
      h.o.matrixWorldNeedsUpdate = true;
    }
    this.hold();
    this.prints.track(p, dt);
  }

  distance(p: THREE.Vector3) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
}

/** Leaves the tea room with a cake, looks in at the next window, comes back, and makes room when someone passes. */
class Customer extends Passer {
  private static STOPS = [
    { x: 148.4, z: -8.35, yaw: 0.35, wait: 9 }, // under the porch, watching the street
    { x: 157.6, z: -8.45, yaw: Math.PI - 0.15, wait: 7 }, // at the neighbour's window
  ];
  private i = 0;
  private wait = 6;
  private bag: THREE.Object3D | null = null;
  private swing = 0;

  constructor(prints: Footprints) { super(CUSTOMER, V(148.4, 0, -8.35), prints); this.person.yaw = 0.35; }
  async dress() {
    await adoptModel(this.person, 'crowd-customer');
    await this.wearOnHead('02_Berry_beret', 0.088, V(1.14, 1.1, 1.14), -0.012);
    this.bag = await prop('06_Bakery_carrier');
    this.person.group.add(this.bag);
  }

  act(dt: number, player: Person | null) {
    const me = this.person;
    const s = Customer.STOPS[this.i];
    const met = player && this.distance(player.group.position) < 2.6 ? player : null;
    const eyes = met ? met.group.position.clone().add(V(0, met.eyeHeight, 0)) : null;
    if (this.wait > 0) {
      this.wait -= dt;
      // step in towards the window so the pavement stays free
      const close = met && this.distance(met.group.position) < 1.7;
      this.go(s.x, close ? -9.05 : s.z, dt, 0.7, true);
      this.face(close ? Math.atan2(met!.group.position.x - this.pos.x, met!.group.position.z - this.pos.z) : s.yaw, dt, 3);
      if (close) this.wait = Math.max(this.wait, 1.5);
      const c = this.t % 10;
      me.look = eyes ?? (this.i ? V(158, 1.25, -10.6) : c < 4 ? me.local(0.9, 3.4, 4) : c < 6 ? me.local(0.5, 0.6, 0.7) : null); // sky, then the cake box
    } else if (met && this.ahead(met.group.position)) {
      me.look = eyes; // stand still until the way is clear
    } else {
      const n = Customer.STOPS[(this.i + 1) % 2];
      me.look = eyes;
      if (this.go(n.x, n.z, dt, 0.95)) {
        this.i = (this.i + 1) % 2;
        this.wait = n.wait;
      }
    }
    me.goals.L = { pos: me.local(0.3, 0.76, 0.03 + Math.sin(me.phase) * 0.05 * Math.min(1, me.speed)), weight: 1, fingers: V(0.1, -1, 0), palm: V(-1, 0, 0), curl: 1.7 };
  }
  private ahead(p: THREE.Vector3) {
    const y = this.person.yaw;
    const f = (p.x - this.pos.x) * Math.sin(y) + (p.z - this.pos.z) * Math.cos(y);
    return f > 0 && f < 1.3 && Math.abs((p.x - this.pos.x) * Math.cos(y) - (p.z - this.pos.z) * Math.sin(y)) < 0.7;
  }
  protected hold() {
    if (!this.bag) return;
    // hangs straight from the curled fingers, edge-on to the leg
    const at = this.person.bones.handL.localToWorld(V(-0.012, -0.112, 0));
    this.bag.position.copy(this.person.group.worldToLocal(at));
    this.swing = Math.sin(this.person.phase - 0.6) * 0.1 * Math.min(1, this.person.speed);
    this.bag.rotation.set(0, Math.PI / 2, this.swing, 'YXZ');
  }
}

/** Fits the whole tree into a photo: lifts the phone, steps back for more, takes it, and checks the result. */
class Friend extends Passer {
  private static FROM = V(31.2, 0, -17.8);
  private static TO = V(30.1, 0, -16.6);
  private phone: THREE.Mesh;
  private up = false;

  constructor(prints: Footprints) {
    super(FRIEND, Friend.FROM.clone(), prints);
    this.person.yaw = this.aim();
    this.t = 5; // out of step with everyone else
    this.phone = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.155, 0.011), new THREE.MeshStandardMaterial({ color: 0x1c1420, roughness: 0.35 }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.142).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    screen.position.z = -0.0062;
    this.phone.add(screen);
    this.person.group.add(this.phone);
  }
  async dress() {
    await adoptModel(this.person, 'crowd-friend');
    await this.wearOnHead('03_Apricot_earmuffs', -0.012, V(1.06, 1.42, 1.1), -0.015);
  }
  private aim() { return Math.atan2(L.tree.x - this.pos.x, L.tree.z - this.pos.z); }

  act(dt: number, player: Person | null) {
    const me = this.person;
    const c = this.t % 24;
    // 0-4 looks at the tree, 4-8 frames it, 8-12 steps back, 12-16 holds and takes it, 16-20 checks, 20-24 walks in again
    this.up = c > 4 && c < 16.4;
    if (c > 8 && c < 13) {
      const behind = player && this.distance(player.group.position) < 1.2; // never back into somebody
      if (!behind) this.go(Friend.TO.x, Friend.TO.z, dt, 0.5, true);
    } else if (c > 20) this.go(Friend.FROM.x, Friend.FROM.z, dt, 0.7);
    if (c < 20) this.face(this.aim(), dt);
    const passer = player && this.distance(player.group.position) < 2.4 && !this.up;
    const checking = c >= 16.4 && c < 20;
    me.look = passer ? player.group.position.clone().add(V(0, player.eyeHeight, 0)) : checking ? me.local(0, 1.2, 0.4) : V(L.tree.x, this.up ? 5 : 7, L.tree.z);
    // both hands on the phone: at eye level to frame, lowered to look at the picture
    const y = this.up ? me.eyeHeight - 0.23 : 1.12;
    const z = this.up ? 0.36 : 0.32;
    const w = this.up || checking ? 1 : 0;
    me.goals.L = { pos: me.local(0.066, y, z), weight: w, fingers: V(-0.05, 1, 0.12), palm: V(-1, 0, -0.2), curl: 0.5 };
    me.goals.R = { pos: me.local(-0.098, y, z), weight: w, fingers: V(0.05, 1, 0.12), palm: V(1, 0, -0.2), curl: 0.5 };
  }
  protected hold() {
    const c = this.t % 24;
    this.phone.visible = c > 4.7 && c < 19.8;
    const p = this.person.wrist('L').add(this.person.wrist('R')).multiplyScalar(0.5).addScaledVector(UP, 0.135);
    this.phone.position.copy(this.person.group.worldToLocal(p));
    this.phone.rotation.x = this.up ? -0.12 : -0.5;
  }
}

/** Everyone else out tonight: two people with their own errands, and the stream that fills the street. The couple and the player are not part of this. */
export class Crowd {
  people: Passer[];
  stream: Stream;
  constructor(scene: THREE.Scene, prints: Footprints) {
    this.people = [new Customer(prints), new Friend(prints)];
    for (const p of this.people) scene.add(p.person.group);
    this.stream = new Stream(scene, prints);
  }
  async load() {
    // a missing prop must not stop the game from starting
    await Promise.all([this.stream.load(), ...this.people.map((p) => (p as Customer | Friend).dress())].map((p) => p.catch((e) => console.error('[crowd]', e))));
  }
  /** Call once everything solid is in place. */
  settle(col: Colliders, eye: THREE.Vector3, traffic: Traffic) { this.stream.settle(col, eye, traffic); }
  /** People the taxis must stop for. */
  movers(): Body[] { return this.stream.movers(); }
  /** Keep people out of the picture while the player looks at themselves. */
  part(p: THREE.Vector3, r: number) { for (const w of this.stream.all) if (Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < r) w.person.group.visible = false; }
  /** Keep the player from walking through them. */
  avoid(p: THREE.Vector3) {
    for (const { pos } of [...this.people, ...this.stream.close(p)]) {
      const [dx, dz] = [p.x - pos.x, p.z - pos.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.58 && d > 1e-4) {
        p.x = pos.x + (dx / d) * 0.58;
        p.z = pos.z + (dz / d) * 0.58;
      }
    }
  }
  update(dt: number, cam: THREE.Camera, player: Person | null, couple: Couple) {
    const eye = cam.position;
    for (const p of this.people) {
      const near = p.distance(eye) < NEAR;
      p.person.group.visible = near;
      if (near) p.update(dt, player);
    }
    this.stream.update(dt, cam, player, [couple.her, couple.him, ...this.people.map((p) => p.person)]);
  }
}
