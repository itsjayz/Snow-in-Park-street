import * as THREE from 'three';
import { L } from './layout';
import { std } from './materials';
import { Person } from './person';
import { level } from './quality';
import { Sound } from './sound';
import { Stream } from './stream';
import song from './song.json';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const Y = L.kerbH;
export const LINES = song.lines as { at: number; end: number; words: [string, number][] }[];
type Tune = 'own' | 'along';
const FILE: Record<Tune, string> = { own: 'audio/the-night-it-snowed.mp3', along: 'audio/sing-along.mp3' };

/** The singers on the risers beside the big tree. They sing whenever somebody is near enough to hear. */
export class Choir {
  people: Person[] = [];
  tune: Tune = 'along';
  private mouths: THREE.Mesh[] = [];
  private rest = 1;
  private open = 0;
  private t = 0;
  private frame = 0;
  private missing = new Set<Tune>();

  constructor(private scene: THREE.Scene, private sound: Sound) {
    sound.choir.addEventListener('ended', () => {
      this.rest = 5;
      this.tune = this.tune === 'own' ? 'along' : 'own';
    });
    sound.choir.addEventListener('error', () => {
      // a missing recording: carry on with the other one
      this.missing.add(this.tune);
      this.tune = this.tune === 'own' ? 'along' : 'own';
      this.rest = 1;
    });
  }

  /** Uses the same bodies as the street, once they are loaded. */
  gather(stream: Stream) {
    if (!stream.bodies.length) return;
    const rows = level === 'phone' ? [4, 3] : [4, 4, 3];
    const folder = new THREE.BoxGeometry(0.3, 0.22, 0.012);
    const page = new THREE.BoxGeometry(0.27, 0.2, 0.012);
    const red = std(0xa8262a, 0.6);
    const white = std(0xfff6e5, 0.9);
    const dark = new THREE.MeshBasicMaterial({ color: 0x3a0c10 });
    let i = 0;
    rows.forEach((n, r) => {
      for (let k = 0; k < n; k++, i++) {
        const b = stream.bodies[(i * 3) % stream.bodies.length];
        const p = new Person({ ...b.look, seed: 50 + i * 2.1 }, b.shapes[level === 'phone' ? 2 : 1]);
        p.thrifty();
        p.group.position.set(L.stage.x + (k - (n - 1) / 2) * 1.35 + (r % 2 ? 0 : 0.2), Y + 1.25 + r * 0.25, L.stage.z - 0.4 - r * 0.7);
        const hands = new THREE.Group();
        hands.add(new THREE.Mesh(folder, red));
        const sheet = new THREE.Mesh(page, white);
        sheet.position.z = -0.006;
        hands.add(sheet);
        hands.position.set(0, 1.12 * (b.look.height / 1.7), 0.4);
        hands.rotation.x = 0.75;
        p.group.add(hands);
        const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), dark);
        m.position.set(0, -0.08, 0.139);
        m.scale.setScalar(0.003); // closed until the first note
        p.bones.head.add(m);
        this.mouths.push(m);
        p.act = (me, dt) => this.pose(me, dt, b.look.height / 1.7);
        this.people.push(p);
        this.scene.add(p.group);
      }
    });
  }

  private pose(me: Person, _dt: number, k: number) {
    const s = me.spec.seed;
    const on = this.singing ? 1 : 0;
    me.yaw = Math.sin(this.t * 1.05 + (s % 2) * 0.4) * 0.09 * on; // swaying together
    me.crouch = 0.012 + 0.012 * Math.sin(this.t * 2.1) * on;
    const look = (this.t * 0.2 + s) % 3;
    me.look = look < 1 ? me.local(0, 1.1, 0.9) : V(L.stage.x + Math.sin(s) * 6, 2.2, L.stage.z + 14);
    for (const [side, x] of [['L', 1], ['R', -1]] as const) me.goals[side] = { pos: me.local(x * 0.15, 1.02 * k, 0.31), weight: 1, fingers: V(-x * 0.2, 0.55, 1), palm: V(-x, 0.4, 0), curl: 0.7 };
  }

  get singing() { return !this.sound.choir.paused && !this.sound.choir.muted; }
  get time() { return this.sound.choir.currentTime; }

  /** Start from the top, because somebody has come up to sing. */
  join() {
    this.sound.start();
    this.start(this.missing.has('along') ? 'own' : 'along');
  }
  private start(tune: Tune) {
    this.tune = tune;
    const a = this.sound.choir;
    if (!a.src.endsWith(FILE[tune])) a.src = FILE[tune];
    else a.currentTime = 0;
    this.sound.sing();
  }

  update(dt: number, ear: THREE.Vector3, busy: boolean) {
    this.t += dt;
    const d = Math.hypot(ear.x - L.stage.x, ear.z - L.stage.z);
    const a = this.sound.choir;
    if (this.singing && d > 48) a.pause();
    else if (!this.singing && d < 40 && this.sound.playing && this.missing.size < 2) {
      if (!a.ended && a.currentTime > 0.5 && !a.muted) this.sound.sing();
      else if ((this.rest -= dt) < 0 && !a.muted) { this.rest = 5; this.start(busy && !this.missing.has('along') ? 'along' : this.missing.has(this.tune) ? (this.tune === 'own' ? 'along' : 'own') : this.tune); }
    }
    this.open += ((this.singing ? this.sound.loud : 0) - this.open) * (1 - Math.exp(-dt * 14));
    const near = d < 52;
    this.frame++;
    this.people.forEach((p, i) => {
      p.group.visible = near;
      if (!near || (this.frame + i) % 2) return;
      const o = this.open * (0.7 + 0.3 * Math.sin(this.t * 3 + i));
      this.mouths[i].scale.set(0.016 + 0.006 * o, 0.003 + 0.022 * o, 0.012);
      p.update(dt * 2);
    });
  }
}
