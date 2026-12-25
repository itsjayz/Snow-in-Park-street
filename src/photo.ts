import * as THREE from 'three';
import { Walker } from './walker';
import { Couple } from './couple';
import { groundY, L } from './layout';
import { key, say } from './ui';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SPOT = new THREE.Vector3(L.tree.x, 0, L.tree.z + 5.95); // in front of the barrier
const LENS_Z = -13.75;
type Step = 'none' | 'placing' | 'count' | 'card';

/** "Could you take my photo?": the couple part, one lifts a phone, and the player gets a postcard. */
export class PhotoMoment {
  camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 500);
  step: Step = 'none';
  due = false; // the main loop renders the postcard on the next frame
  enabled = false;
  /** Set while the player is busy with something else, so nobody is asked for a photo. */
  busy = false;
  /** A picture of something other than the tree: called to take it again, or null. */
  private again: (() => void) | null = null;
  private left = 0;
  private pose = 0;
  private kept = '';

  constructor(private me: Walker, private pair: Couple) {
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.repeat) return;
      if (e.code === 'KeyE') this.act();
      if (e.code === 'KeyR' && this.step === 'card') this.retake();
      if (e.code === 'KeyQ') this.leave();
    });
    $('keep').addEventListener('click', () => this.keep());
    $('retake').addEventListener('click', () => this.retake());
    $('kept').addEventListener('click', () => {
      if (this.step !== 'none') return;
      $('shot').setAttribute('src', this.kept);
      this.show();
    });
  }

  /** The view through the phone is on screen. */
  get live() { return this.step === 'count'; }

  private canAsk() {
    return this.step === 'none' && !this.busy && this.pair.holding && this.pair.atTree && this.me.pos.distanceTo(this.pair.centre.clone().setY(this.me.pos.y)) < 3.2;
  }
  private inFrame() {
    return Math.abs(this.me.pos.x - SPOT.x) < 1.6 && this.me.pos.z < -16.9 && this.me.pos.z > -20;
  }

  private act() {
    if (this.canAsk()) {
      this.step = 'placing';
      const y = groundY(0, LENS_Z);
      this.pair.posts.him = { p: new THREE.Vector3(L.tree.x, y, LENS_Z), yaw: Math.PI };
      this.pair.posts.her = { p: new THREE.Vector3(L.tree.x + 1.35, y, LENS_Z - 0.1), yaw: Math.PI + 0.2 };
      this.pair.help();
      this.pair.photographing = true;
    } else if (this.step === 'placing' && this.inFrame() && this.pair.settled) this.start();
    else if (this.step === 'card') this.keep();
  }

  private start() {
    this.step = 'count';
    $('caption').textContent = 'Park Street, the year it snowed';
    this.camera.fov = 66;
    this.camera.updateProjectionMatrix();
    this.left = 3.6;
    this.me.frozen = true;
    this.pose = (this.pose + 1) % 3;
    $('finder').classList.remove('hidden');
  }

  private retake() {
    if (this.step !== 'card') return;
    $('card').classList.add('hidden');
    if (this.again) {
      const again = this.again;
      this.close();
      return again();
    }
    // looking back at a kept card later: there is no one holding the phone now
    if (this.pair.mode === 'helping') this.start();
    else this.close();
  }
  private keep() {
    if (this.step !== 'card') return;
    this.kept = $('shot').getAttribute('src') ?? '';
    $('kept').querySelector('img')!.src = this.kept;
    $('kept').classList.remove('hidden');
    this.close();
  }
  private leave() {
    if (this.step !== 'none') this.close();
  }
  /** Take a picture from any view; it is developed into a postcard like the others. */
  snap(from: THREE.PerspectiveCamera, caption: string, again: () => void) {
    if (this.step !== 'none' || this.due) return;
    this.camera.position.copy(from.position);
    this.camera.quaternion.copy(from.quaternion);
    this.camera.fov = 52;
    this.again = again;
    this.due = true;
    $('caption').textContent = caption;
  }
  private close() {
    this.step = 'none';
    this.again = null;
    this.due = false;
    this.me.frozen = false;
    for (const id of ['card', 'finder']) $(id).classList.add('hidden');
    for (const s of ['L', 'R'] as const) this.me.person.goals[s].weight = 0;
    this.me.person.look = null;
    this.pair.release();
  }

  private show() {
    this.step = 'card';
    this.me.frozen = true;
    $<HTMLAnchorElement>('save').href = $('shot').getAttribute('src')!;
    $('retake').classList.toggle('hidden', !this.again && this.pair.mode !== 'helping');
    $('card').classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Called by the main loop straight after the postcard frame is drawn. */
  developed(canvas: HTMLCanvasElement) {
    this.due = false;
    $('shot').setAttribute('src', canvas.toDataURL('image/jpeg', 0.92));
    $('finder').classList.add('hidden');
    const f = $('flash');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
    this.show();
  }

  update(dt: number) {
    if (this.again) return say('photo', '');
    const p = this.me.person;
    const lens = new THREE.Vector3(L.tree.x, groundY(0, LENS_Z) + 1.5, LENS_Z - 0.55);
    this.camera.fov = 66;
    this.camera.position.copy(lens);
    this.camera.lookAt(L.tree.x, lens.y + 2.75, L.tree.z + 1.5);
    if (this.step === 'placing') {
      p.look = lens;
      if (this.me.pos.distanceTo(new THREE.Vector3(L.tree.x, this.me.pos.y, LENS_Z)) > 11) this.leave();
    }
    if (this.step === 'count') {
      // settle on the mark, turn to the lens and strike a pose
      const k = 1 - Math.exp(-dt * 4);
      this.me.pos.x += (THREE.MathUtils.clamp(this.me.pos.x, SPOT.x - 0.9, SPOT.x + 0.9) - this.me.pos.x) * k;
      this.me.pos.z += (SPOT.z - this.me.pos.z) * k;
      const a = Math.atan2(lens.x - p.group.position.x, lens.z - p.group.position.z);
      p.yaw += Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw)) * k;
      p.look = lens;
      const up = new THREE.Vector3(0, 1, 0);
      const out = new THREE.Vector3(0, 0, 1);
      const [R, Lh] = [p.goals.R, p.goals.L];
      if (this.pose === 1) Object.assign(R, { pos: p.local(-0.36, 1.42, 0.16), weight: 1, fingers: up.clone().setX(-0.25), palm: out, curl: 0.02 });
      else if (this.pose === 2) {
        for (const [g, s] of [[R, -1], [Lh, 1]] as const) Object.assign(g, { pos: p.local(s * 0.42, 1.72, 0.08), weight: 1, fingers: new THREE.Vector3(s * 0.4, 1, 0), palm: out, curl: 0.05 });
      } else {
        // catching a flake
        Object.assign(R, { pos: p.local(-0.3, 1.16, 0.3), weight: 1, fingers: new THREE.Vector3(-0.4, 0.15, 1), palm: up, curl: 0.25 });
        p.look = p.local(-0.4, 2.2, 1.6);
      }
      if (this.pose === 1) Lh.weight = 0;
      this.left -= dt;
      $('count').textContent = this.left > 0.6 ? String(Math.ceil(this.left - 0.6)) : '';
      if (this.left <= 0) this.due = true;
    }
    if (this.step === 'none') p.look = this.pair.holding && this.me.pos.distanceTo(this.pair.centre.clone().setY(this.me.pos.y)) < 3.2 ? this.pair.centre.clone().setY(1.7) : null;

    let text = '';
    if (this.canAsk()) text = key('KeyE', 'E', 'Could you take my photo?');
    else if (this.step === 'placing') {
      if (!this.pair.settled) text = 'Of course! Go and stand in front of the tree. ' + key('KeyQ', 'Q', 'Never mind');
      else text = this.inFrame() ? key('KeyE', 'E', 'Ready!') + key('KeyQ', 'Q', 'Never mind') : 'Stand in front of the tree. ' + key('KeyQ', 'Q', 'Never mind');
    }
    say('photo', text);
  }
}
