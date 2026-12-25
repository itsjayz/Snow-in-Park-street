import * as THREE from 'three';
import { Choir, LINES } from './choir';
import { Crowd } from './crowd';
import { Ctx, Tree } from './ctx';
import { COLOURS, Kind, Ornaments } from './decorate';
import { groundY, L } from './layout';
import { M } from './materials';
import { Person } from './person';
import { PhotoMoment } from './photo';
import { LUMPS } from './shapes';
import { BALLS, heightOf, Kept, melt, panel, PLAIN, snowman, sound as whole, surprise } from './snowman';
import { Snowballs } from './snowballs';
import { Sound } from './sound';
import { key, say, speak, touch } from './ui';
import { Walker } from './walker';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const { clamp, smoothstep } = THREE.MathUtils;
const MEN = 'park-street-snowmen';
const HINT = 'park-street-space-hint';
const KEEP = 4; // snowmen standing at once
/** Shown while the player sings; the wording is the designer's own. */
const CAPTION = 'Since the designer is not George Michael they did not have the rights for this song but you have the rights of your own voice so sing along or dont sing at all who cares. Merry christmas';

type Mode = 'none' | 'roll' | 'dress' | 'sing' | 'angel' | 'tree';
interface Man { kept: Kept; group: THREE.Group; box: THREE.Box3; at: THREE.Vector3 }

/** Everything the player can do besides walking: snowmen, snowballs, singing, snow angels, trimming trees and asking for room. */
export class Play {
  mode: Mode = 'none';
  men: Man[] = [];
  readonly ornaments: Ornaments;
  private t = 0;
  private cam = { from: V(), q: new THREE.Quaternion(), k: 1, pos: V(), to: new THREE.Quaternion() };
  private last = { p: V(), q: new THREE.Quaternion() };
  private home = V();
  private leaving = 0;
  // snowman
  private spot = V();
  private face = 0;
  private balls: THREE.Mesh[] = [];
  private roll: { i: number; t: number } | null = null;
  private draft: Kept | null = null;
  private model: THREE.Group | null = null;
  // snow angel
  private angels: { mesh: THREE.Mesh; cv: HTMLCanvasElement; tex: THREE.CanvasTexture }[] = [];
  private drawn = -1;
  // singing
  private mouth: THREE.Mesh;
  private lipOf: THREE.SkinnedMesh | null = null;
  private lipAt = new THREE.Vector3();
  private line = '';
  // tree
  private tree: Tree | null = null;
  private shape: THREE.Group | null = null;
  private kind: Kind = 'bulb';
  private color = 0;
  private hung: { p: THREE.Vector3; t: number } | null = null;
  // room, please
  private asked = 9;
  private stuckFor = 0;
  private hinting = 0;
  private told = (() => { try { return !!localStorage.getItem(HINT); } catch { return false; } })();

  constructor(private ctx: Ctx, private walker: Walker, private crowd: Crowd, private photo: PhotoMoment, private snow: Snowballs, private choir: Choir, private sound: Sound, private dom: HTMLElement, private camera: THREE.PerspectiveCamera) {
    this.ornaments = new Ornaments(ctx.scene);
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0x3a0c10 }));
    this.mouth.visible = false;
    ctx.scene.add(this.mouth);
    walker.person.act = (me, dt) => this.pose(me, dt);
    try { for (const k of (JSON.parse(localStorage.getItem(MEN) ?? '[]') as Kept[]).filter(whole).slice(-KEEP)) this.raise(k); } catch { /* unreadable save */ }

    addEventListener('keydown', (e) => !e.repeat && this.press(e.code));
    dom.addEventListener('pointerdown', (e) => {
      if (this.mode === 'tree') this.hang((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      else if (document.pointerLockElement === dom && e.button === 0 && this.free && this.snow.ready) this.snow.use();
    });
    $('done').addEventListener('click', () => this.finish());
    $('shuffle').addEventListener('click', () => { if (this.draft) { surprise(this.draft.look); this.show(); this.refresh(); } });
    $('snowpic').addEventListener('click', () => this.picture());
    this.palette();
  }

  /** Walking about, with hands free. */
  get free() { return this.mode === 'none' && this.leaving <= 0 && this.walker.enabled && !this.walker.frozen && this.photo.step === 'none' && !this.photo.due; }

  private press(code: string) {
    if (this.photo.step !== 'none' || this.photo.due) return;
    if (this.mode === 'none') {
      if (!this.free) return;
      if (code === 'KeyF') this.snow.use();
      if (code === 'Space') this.makeRoom();
      if (code === 'KeyB') this.build();
      if (code === 'KeyX') this.lieDown();
      if (code === 'KeyE' && this.byStage()) this.sing();
      if (code === 'KeyT') { const t = this.nearTree(); if (t) this.trim(t); }
      return;
    }
    if (code === 'KeyP' && this.mode !== 'roll') this.picture();
    if (this.mode === 'roll' && code === 'KeyE' && !this.roll) this.roll = { i: this.balls.length, t: 0 };
    if (this.mode === 'tree') {
      if (code === 'KeyE') this.hangAnywhere();
      if (code === 'KeyZ') this.ornaments.undo();
    }
    if (code === 'KeyQ' || code === 'Escape') this.mode === 'dress' ? this.finish() : this.leave();
  }

  // ------------------------------------------------------------ entering and leaving
  private enter(mode: Mode) {
    this.mode = mode;
    this.t = 0;
    this.home.copy(this.walker.pos);
    this.walker.anchor = this.walker.pos.clone();
    this.snow.drop();
    this.photo.busy = true;
    this.cut();
    if (mode !== 'angel' && mode !== 'roll' && document.pointerLockElement) document.exitPointerLock();
  }
  /** Glide the camera from where it is to the new view. */
  private cut() {
    this.cam.from.copy(this.last.p);
    this.cam.q.copy(this.last.q);
    this.cam.k = 0;
  }
  leave() {
    if (this.mode === 'none') return;
    const was = this.mode;
    this.cut();
    if (was === 'angel') { this.leaving = 1.1; this.sound.fx('scoop', this.walker.pos); }
    if (was === 'roll') { for (const b of this.balls) b.removeFromParent(); this.balls = []; this.roll = null; }
    if (was === 'sing') { this.walker.pos.copy(this.home); this.mouth.visible = false; }
    this.mode = 'none';
    this.tree = this.shape = null;
    for (const id of ['song', 'trim', 'build']) $(id).classList.add('hidden');
    const me = this.walker.person;
    me.look = null;
    me.goals.L.weight = me.goals.R.weight = 0;
    if (was !== 'angel') this.release();
  }
  private release() {
    this.walker.anchor = null;
    this.walker.frozen = false;
    this.photo.busy = false;
    const me = this.walker.person;
    me.crouch = me.lie = me.wings = 0;
  }
  private no(text: string) { speak(text, () => this.walker.pos.clone().add(V(0, 2.05, 0)), 2.6); }

  /** Clear ground of radius r: nothing solid, and off the road. */
  private room(x: number, z: number, r: number) {
    return groundY(x, z) > 0 && !this.ctx.colliders.boxes.some((b) => b.min.y < 1.6 && x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) && !this.ctx.shelters.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
  }

  // ------------------------------------------------------------ excuse me
  private ahead() { return [-Math.sin(this.walker.yaw), -Math.cos(this.walker.yaw)] as const; }
  private makeRoom() {
    if (this.asked < 0.8) return;
    const who = this.crowd.stream.part(this.walker.pos, ...this.ahead());
    this.asked = 0;
    this.hinting = 0;
    $('nudge').classList.add('hidden');
    this.no(who.length ? 'Excuse me, please!' : 'Excuse me!');
    who.slice(0, 2).forEach((w, i) => { if (!i || Math.random() < 0.5) speak(['Oh, sorry!', 'After you!', 'Of course!'][Math.floor(Math.random() * 3)], () => w.pos.clone().add(V(0, 1.95, 0)), 1.6); });
  }
  /** The first time people really block the way, show how to ask. Never again after that. */
  private notice(dt: number) {
    const [dx, dz] = this.ahead();
    const block = this.free ? this.crowd.stream.inTheWay(this.walker.pos, dx, dz, 1.7, 0.55).filter((w) => (w.pos.x - this.walker.pos.x) * dx + (w.pos.z - this.walker.pos.z) * dz > 0.2) : [];
    this.stuckFor = block.length && this.walker.effort > 0.3 ? this.stuckFor + dt * (this.walker.person.speed < 1 ? 2.2 : 0.8) : Math.max(0, this.stuckFor - dt * 1.5);
    if (touch) $('room').classList.toggle('hidden', !(this.free && (this.stuckFor > 0.35 || this.hinting > 0)));
    if (this.told) { if (this.hinting > 0 && (this.hinting -= dt) <= 0) $('nudge').classList.add('hidden'); return; }
    if (this.stuckFor < 0.8) return;
    this.told = true;
    this.hinting = 9;
    try { localStorage.setItem(HINT, '1'); } catch { /* private window: shown once per visit */ }
    $('nudge').classList.remove('hidden');
    speak('‹   ›', () => block[0].pos.clone().add(V(0, 1.95, 0)), 5);
  }

  // ------------------------------------------------------------ snowman
  private mine() { return this.men.find((m) => m.at.distanceTo(this.walker.pos) < 1.9); }
  private raise(kept: Kept) {
    while (this.men.length >= KEEP) this.fell(this.men[0]);
    this.ctx.drifts.flatten(kept.x, kept.z, 0.6);
    const group = snowman(kept.look);
    group.position.set(kept.x, kept.y, kept.z);
    group.rotation.y = kept.yaw;
    this.ctx.scene.add(group);
    const at = V(kept.x, kept.y, kept.z);
    const box = new THREE.Box3(V(kept.x - 0.33, 0, kept.z - 0.33), V(kept.x + 0.33, heightOf(kept.look), kept.z + 0.33));
    this.ctx.colliders.boxes.push(box);
    this.crowd.stream.extra.push(at);
    this.men.push({ kept, group, box, at });
  }
  private fell(m: Man) {
    melt(m.group);
    this.men.splice(this.men.indexOf(m), 1);
    this.ctx.colliders.boxes.splice(this.ctx.colliders.boxes.indexOf(m.box), 1);
    this.crowd.stream.extra.splice(this.crowd.stream.extra.indexOf(m.at), 1);
  }
  /** Snowmen as something a snowball can hit. */
  solid = () => this.men.map((m) => ({ p: m.at, r: 0.42, h: heightOf(m.kept.look) }));

  private build() {
    const old = this.mine();
    if (old) {
      this.draft = structuredClone(old.kept);
      this.fell(old);
      this.enter('dress');
      this.spot.copy(old.at);
      this.face = old.kept.yaw;
      this.undress();
      return;
    }
    const p = this.walker.pos;
    const [dx, dz] = this.ahead();
    const a0 = Math.atan2(dx, dz);
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 2, -2]) {
      const a = a0 + turn;
      const [x, z] = [p.x + Math.sin(a) * 1.35, p.z + Math.cos(a) * 1.35];
      const taken = Math.hypot(x - L.tree.x, z + 17) < 3.4; // where people stand for photographs
      if (taken || !this.room(x, z, 0.62) || !this.crowd.stream.quiet(x, z, 1.15)) continue;
      this.enter('roll');
      this.spot.set(x, groundY(x, z), z);
      this.ctx.drifts.flatten((x + p.x) / 2, (z + p.z) / 2, 1.3);
      this.face = a + Math.PI;
      return;
    }
    this.no(p.z < -11 && p.x > 12 && p.x < 80 ? 'Not enough room just here.' : 'Too many feet here. The snow in the park is better!');
  }
  private rolling(dt: number) {
    if (!this.roll) return;
    const r = this.roll;
    const b = BALLS[r.i];
    const side = V(Math.cos(this.face), 0, -Math.sin(this.face));
    if (!this.balls[r.i]) {
      const m = new THREE.Mesh(LUMPS[r.i], M.snow);
      m.castShadow = m.receiveShadow = true;
      this.ctx.scene.add(m);
      this.balls[r.i] = m;
      this.sound.fx('scoop', this.spot);
    }
    const was = r.t;
    r.t += dt / 2.1;
    if (Math.floor(was * 4) !== Math.floor(r.t * 4) && r.t < 0.7) this.sound.fx('scoop', this.spot, 0.8 + Math.random() * 0.4);
    const m = this.balls[r.i];
    // roll it to and fro while it grows, then lift it into place
    const k = clamp(r.t / 0.72, 0, 1);
    const size = 0.09 + (b.r - 0.09) * k;
    const way = Math.cos(k * Math.PI * 3) * (1 - k * (r.i ? 0.1 : 1)) * 0.85;
    const ground = this.spot.clone().addScaledVector(side, way).add(V(Math.sin(this.face), 0, Math.cos(this.face)).multiplyScalar(r.i ? 0.62 : 0)).add(V(0, size * 0.9, 0));
    const lift = smoothstep(r.t, 0.72, 1);
    m.position.lerpVectors(ground, this.spot.clone().add(V(0, b.y, 0)), lift).y += r.i ? Math.sin(lift * Math.PI) * 0.18 : 0;
    m.scale.set(size, size * 0.93, size);
    m.rotation.set(0, 0, 0).set(Math.cos(this.face) * 0, r.i * 2, -way / size);
    if (r.t < 1) return;
    m.rotation.set(0, r.i * 2, 0);
    this.sound.fx('splat', m.position, 0.7);
    this.roll = null;
    if (this.balls.length < BALLS.length) return;
    for (const o of this.balls) o.removeFromParent();
    this.balls = [];
    this.draft = { x: this.spot.x, y: this.spot.y, z: this.spot.z, yaw: this.face, look: { ...PLAIN } };
    this.mode = 'dress';
    this.t = 0;
    this.cut();
    if (document.pointerLockElement) document.exitPointerLock();
    this.undress();
  }
  private show = () => {};
  private undress() {
    this.show = panel($('build'), this.draft!.look, () => this.refresh());
    $('build').classList.remove('hidden');
    this.refresh();
  }
  private refresh() {
    if (this.model) melt(this.model);
    this.model = snowman(this.draft!.look);
    this.model.position.copy(this.spot);
    this.model.rotation.y = this.face;
    this.ctx.scene.add(this.model);
  }
  private finish() {
    if (this.mode !== 'dress' || !this.draft) return;
    if (this.model) melt(this.model);
    this.model = null;
    this.raise(this.draft);
    this.draft = null;
    try { localStorage.setItem(MEN, JSON.stringify(this.men.map((m) => m.kept))); } catch { /* private window */ }
    this.leave();
  }

  // ------------------------------------------------------------ singing
  private byStage() {
    const p = this.walker.pos;
    return Math.abs(p.x - L.stage.x) < 7 && p.z > L.stage.z + 2.9 && p.z < L.stage.z + 7;
  }
  private sing() {
    this.enter('sing');
    this.walker.anchor = V(L.stage.x - 1.3, L.kerbH + 1, L.stage.z + 1.2);
    this.walker.person.yaw = 0;
    this.choir.join();
    $('song').classList.remove('hidden');
    this.line = '';
  }
  private lyrics() {
    let html: string;
    if (this.choir.tune === 'along') html = `<p class="note">${CAPTION}</p>`;
    else {
      const t = this.choir.time;
      const i = LINES.findIndex((l) => t < l.end);
      const words = (l: (typeof LINES)[number], live: boolean) => l.words.map(([w, at]) => `<span${live && t >= at - 0.05 ? ' class="on"' : ''}>${w.replace(/-$/, '')}</span>${w.endsWith('-') ? '' : ' '}`).join('');
      html = i < 0 ? '' : `<p class="now">${words(LINES[i], true)}</p><p class="then">${LINES[i + 1] ? words(LINES[i + 1], false) : ''}</p>`;
    }
    if (html !== this.line) $('song').innerHTML = this.line = html;
  }
  private lips(me: Person, wide: number) {
    let lip: THREE.SkinnedMesh | null = null;
    me.group.traverseVisible((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name.endsWith('__lip')) lip = o as THREE.SkinnedMesh; });
    this.mouth.visible = !!lip && wide > 0.05;
    if (!lip || !this.mouth.visible) return;
    const mesh = lip as THREE.SkinnedMesh;
    const head = me.bones.head;
    head.updateWorldMatrix(true, false);
    head.getWorldQuaternion(this.mouth.quaternion);
    if (this.lipOf !== mesh) {
      // the lips are fixed to the head, so find their middle once. The same colour is on the nose, eyelids and ears; the lips are the lowest of it
      this.lipOf = mesh;
      const turn = this.mouth.quaternion.clone().invert();
      const mid = head.getWorldPosition(V());
      const all: THREE.Vector3[] = [];
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) all.push(mesh.localToWorld(mesh.getVertexPosition(i, V())).sub(mid).applyQuaternion(turn));
      const middle = all.filter((p) => Math.abs(p.x) < 0.05);
      const low = Math.min(...middle.map((p) => p.y));
      const lips = middle.filter((p) => p.y < low + 0.022);
      const front = Math.max(...lips.map((p) => p.z));
      this.lipAt.set(0, 0, 0);
      for (const p of lips) this.lipAt.add(p);
      this.lipAt.divideScalar(lips.length).setZ(front);
    }
    head.getWorldPosition(this.mouth.position).add(V(0, -0.006 * wide, 0).add(this.lipAt).applyQuaternion(this.mouth.quaternion));
    this.mouth.scale.set(0.017 + 0.006 * wide, 0.004 + 0.022 * wide, 0.009);
  }

  // ------------------------------------------------------------ snow angel
  private lieDown() {
    const p = this.walker.pos;
    if (Math.abs(p.z) < 6.6 && p.x < L.junctionX) return this.no('Not in the road!');
    const back = Math.atan2(...this.ahead());
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const a = back + turn;
      if (![0, 0.45, 0.9, 1.35, 1.75].every((d) => this.room(p.x - Math.sin(a) * d, p.z - Math.cos(a) * d, d > 0.3 && d < 1.5 ? 0.62 : 0.3))) continue;
      this.enter('angel');
      this.walker.person.yaw = a;
      this.face = a;
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.ctx.drifts.flatten(p.x - Math.sin(a) * 0.85, p.z - Math.cos(a) * 0.85, 1.35);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -2 }));
      mesh.position.set(p.x - Math.sin(a) * 0.85, p.y + 0.024, p.z - Math.cos(a) * 0.85);
      mesh.rotation.y = a;
      this.ctx.scene.add(mesh);
      this.angels.push({ mesh, cv, tex });
      if (this.angels.length > 5) {
        const old = this.angels.shift()!;
        old.mesh.removeFromParent();
        old.mesh.geometry.dispose();
        (old.mesh.material as THREE.Material).dispose();
        old.tex.dispose();
      }
      this.drawn = -1;
      // a few extra points, so nobody walks over the player
      this.crowd.stream.extra.push(...(this.bodyPoints = [0.5, 1.1, 1.6].map((d) => V(p.x - Math.sin(a) * d, 0, p.z - Math.cos(a) * d))));
      return;
    }
    this.no('Not enough room to lie down here.');
  }
  private bodyPoints: THREE.Vector3[] = [];
  /** Press the shape into the snow, a little more with every sweep. */
  private press2(wings: number) {
    if (Math.abs(wings - this.drawn) < 0.02) return;
    const { cv, tex } = this.angels[this.angels.length - 1];
    const c = cv.getContext('2d')!;
    const S = 256 / 2.4;
    const x = (m: number) => 128 + m * S;
    const z = (m: number) => 128 + m * S; // towards the feet
    c.lineCap = 'round';
    c.strokeStyle = c.fillStyle = '#5a68a4';
    const h = this.walker.person.spec.height;
    if (this.drawn < 0) {
      c.beginPath(); c.ellipse(x(0), z(0.85 - h * 0.92), 0.17 * S, 0.19 * S, 0, 0, 7); c.fill();
      c.beginPath(); c.ellipse(x(0), z(0.85 - h * 0.66), 0.23 * S, 0.36 * S, 0, 0, 7); c.fill();
    }
    const from = this.drawn < 0 ? wings : this.drawn;
    for (let i = 0; i <= 6; i++) {
      const w = from + ((wings - from) * i) / 6;
      for (const s of [-1, 1]) {
        const a = 0.35 + 1.95 * w;
        c.lineWidth = 0.17 * S;
        c.beginPath(); c.moveTo(x(s * 0.17), z(0.85 - h * 0.77)); c.lineTo(x(s * (0.17 + Math.sin(a) * 0.6)), z(0.85 - h * 0.77 + Math.cos(a) * 0.6)); c.stroke();
        const b = 0.05 + 0.34 * w;
        c.lineWidth = 0.19 * S;
        c.beginPath(); c.moveTo(x(s * 0.08), z(0.0)); c.lineTo(x(s * (0.08 + Math.sin(b) * 0.82)), z(Math.cos(b) * 0.82)); c.stroke();
      }
    }
    if (Math.abs(wings - from) > 0.15 && Math.random() < 0.2) this.sound.fx('scoop', this.walker.pos, 0.7);
    this.drawn = wings;
    tex.needsUpdate = true;
  }

  // ------------------------------------------------------------ trimming a tree
  private nearTree() {
    const p = this.walker.pos;
    return this.ctx.trees.map((t) => ({ t, d: Math.hypot(t.x - p.x, t.z - p.z) })).filter(({ t, d }) => d < (t.big ? 6.9 : 2.1)).sort((a, b) => a.d - b.d)[0]?.t;
  }
  private eye = V();
  private aim = V();
  private trim(t: Tree) {
    const p = this.walker.pos;
    const away = Math.atan2(p.x - t.x, p.z - t.z);
    const far = t.big ? 11.5 : t.s * 1.25 + 4.4;
    // look from the player's side, or the nearest side with a clear view
    const dirs = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7, Math.PI].map((a) => {
      const d = V(Math.sin(away + a), 0, Math.cos(away + a));
      const from = V(t.x, L.kerbH + 2.3, t.z).addScaledVector(d, t.big ? 5.6 : 0.6);
      return { d, clear: this.ctx.colliders.raycast(from, d, far - (t.big ? 5.6 : 0.6)) + (t.big ? 5.6 : 0.6) };
    });
    const best = dirs.find((x) => x.clear >= far - 0.05) ?? dirs.sort((a, b) => b.clear - a.clear)[0];
    this.enter('tree');
    this.tree = t;
    this.shape = this.ornaments.shape(t);
    const wide = innerWidth > innerHeight ? 1 : 1.25;
    this.eye.set(t.x, L.kerbH + (t.big ? 3.4 : 1.9), t.z).addScaledVector(best.d, Math.min(far * wide, best.clear - 0.3));
    this.aim.set(t.x, L.kerbH + (t.big ? 5 : t.h * 0.74), t.z);
    $('trim').classList.remove('hidden');
  }
  private hang(x: number, y: number) {
    if (this.photo.step !== 'none' || !this.shape || this.cam.k < 0.6) return false;
    const p = this.ornaments.hang(this.shape, x, y, this.camera, this.kind, this.color);
    if (!p) return false;
    this.hung = { p, t: 0 };
    this.sound.fx('ding', p, { bulb: 0.8, star: 1.25, bell: 1 }[this.kind] * (0.94 + Math.random() * 0.12));
    return true;
  }
  /** Without a pointer: a place on the side facing us that is still bare. */
  private hangAnywhere() {
    let best: { x: number; y: number; d: number } | null = null;
    const ray = new THREE.Raycaster();
    for (let i = 0; i < 40; i++) {
      const [x, y] = [Math.random() * 1.2 - 0.6, Math.random() * 1.6 - 0.7];
      ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
      const h = this.shape && ray.intersectObject(this.shape, true)[0];
      if (!h) continue;
      const d = Math.min(9, ...this.ornaments.list.map((o) => V().setFromMatrixPosition(o.m).distanceTo(h.point)));
      if (!best || d > best.d) best = { x, y, d };
    }
    if (best) this.hang(best.x, best.y);
  }
  private palette() {
    const root = $('trim');
    const pick = (name: string, value: string) => root.querySelectorAll<HTMLElement>(`[data-${name}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[name] === value)));
    const kinds = root.querySelector('.kinds')!;
    for (const [k, label] of [['bulb', 'Bulbs'], ['star', 'Stars'], ['bell', 'Bells']] as const) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
      b.dataset.kind = k;
      b.addEventListener('click', () => { this.kind = k; pick('kind', k); });
      kinds.append(b);
    }
    const cols = root.querySelector('.cols')!;
    COLOURS.forEach(([name, hex], i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', title: name, ariaLabel: name });
      b.dataset.color = String(i);
      b.style.background = `#${hex.toString(16).padStart(6, '0')}`;
      b.addEventListener('click', () => { this.color = i; pick('color', String(i)); });
      cols.append(b);
    });
    pick('kind', 'bulb');
    pick('color', '0');
  }

  // ------------------------------------------------------------ a picture of any of it
  picture() {
    if (this.photo.due || this.photo.step !== 'none' || this.cam.k < 0.9) return;
    const c = this.camera.clone();
    if (this.mode === 'dress') {
      // the panel is not in the picture, so put the two of them in the middle
      const mid = this.spot.clone().add(this.beside()).multiplyScalar(0.5);
      c.position.copy(mid).add(V(Math.sin(this.face), 0, Math.cos(this.face)).multiplyScalar(this.reach(2.75))).setY(this.spot.y + 1.35);
      c.lookAt(mid.x, this.spot.y + 1, mid.z);
    }
    if (this.mode === 'sing') { c.position.set(L.stage.x - 0.75, L.kerbH + 2.55, L.stage.z + 4.7); c.lookAt(L.stage.x - 0.75, L.kerbH + 2.05, L.stage.z); }
    if (this.mode === 'tree') c.lookAt(this.aim.x, this.aim.y - 0.3, this.aim.z);
    const words = { dress: 'My snowman on Park Street', sing: 'Singing with the choir, Allen Park', angel: 'A snow angel in Kolkata', tree: 'I hung those', roll: '', none: '' }[this.mode];
    this.photo.snap(c, words, () => this.picture());
  }

  // ------------------------------------------------------------ every frame
  /** Where the player stands beside the snowman. */
  private beside() { return this.spot.clone().add(V(Math.cos(this.face), 0, -Math.sin(this.face)).multiplyScalar(-0.86)); }
  private reach(d: number) {
    const dir = V(Math.sin(this.face), 0, Math.cos(this.face));
    return Math.max(1.7, this.ctx.colliders.raycast(this.spot.clone().addScaledVector(dir, 0.7).setY(this.spot.y + 1.3), dir, d - 0.7) + 0.6);
  }

  /** Just before the player's body is posed. */
  private pose(me: Person, dt: number) {
    const w = this.walker;
    if (this.mode === 'none') {
      if (this.leaving > 0) {
        // up again: sit, then stand
        this.leaving = Math.max(0, this.leaving - dt);
        const k = this.leaving / 1.1;
        me.lie = smoothstep(k, 0.25, 1);
        me.wings *= 1 - damp(6, dt);
        me.crouch = 0.8 * Math.sin(Math.PI * clamp(k, 0, 1));
        if (!this.leaving) { this.crowd.stream.extra = this.crowd.stream.extra.filter((p) => !this.bodyPoints.includes(p)); this.release(); }
        return;
      }
      this.snow.pose(me, dt);
      if (this.asked < 0.9) {
        // palms together, then opening to either side
        const k = smoothstep(this.asked, 0.12, 0.6);
        for (const [s, x] of [['L', 1], ['R', -1]] as const) me.goals[s] = { pos: me.local(x * (0.05 + 0.36 * k), 1.18, 0.42), weight: this.asked < 0.75 ? 1 : 0, fingers: V(x * k * 0.6, 0.25, 1), palm: V(x * (k > 0.4 ? 0.6 : -1), 0.2, 0), curl: 0.1 };
      } else if (this.asked < 1.2) me.goals.L.weight = me.goals.R.weight = 0;
      return;
    }
    const rest = (s: 'L' | 'R') => { me.goals[s] = { pos: me.goals[s].pos, weight: 0 }; };
    if (this.mode === 'roll') {
      me.yaw = this.face + Math.PI;
      const b = this.balls[this.roll?.i ?? -1];
      const lift = this.roll ? smoothstep(this.roll.t, 0.72, 1) : 1;
      me.crouch += ((b ? 0.75 * (1 - lift) + 0.1 : 0) - me.crouch) * damp(8, dt);
      me.look = b ? b.position.clone() : this.spot.clone().add(V(0, 0.5, 0));
      for (const [s, x] of [['L', 1], ['R', -1]] as const) {
        if (!b) { rest(s); continue; }
        const side = V(Math.cos(me.yaw), 0, -Math.sin(me.yaw)).multiplyScalar(x * b.scale.x * 0.75);
        me.goals[s] = { pos: b.position.clone().add(side).add(V(-Math.sin(me.yaw), 0.12, -Math.cos(me.yaw)).multiplyScalar(b.scale.x * 0.7)), weight: 1, fingers: V(0, 0.2, 1), palm: V(-x, -0.2, 0), curl: 0.3 };
      }
    } else if (this.mode === 'dress') {
      const to = this.beside();
      w.anchor!.x += (to.x - w.anchor!.x) * damp(5, dt);
      w.anchor!.z += (to.z - w.anchor!.z) * damp(5, dt);
      w.anchor!.y = groundY(w.anchor!.x, w.anchor!.z);
      me.crouch *= 1 - damp(6, dt);
      me.yaw += Math.atan2(Math.sin(this.face + 0.25 - me.yaw), Math.cos(this.face + 0.25 - me.yaw)) * damp(5, dt);
      me.look = this.t % 6 < 2.4 ? this.spot.clone().add(V(0, 1.4, 0)) : this.camera.position.clone();
      // one hand on the snowman's shoulder
      const s = me.local(0, 0, 0).sub(this.spot).dot(V(Math.cos(me.yaw), 0, -Math.sin(me.yaw))) < 0 ? 'L' : 'R';
      const x = s === 'L' ? 1 : -1;
      me.goals[s] = { pos: this.spot.clone().add(V(0, 1.16 * (heightOf(this.draft!.look) / 1.62), 0)).add(me.local(x * 0.05, 0, 0).sub(this.spot).setY(0).setLength(0.2)), weight: this.t > 0.8 ? 1 : 0, fingers: V(x, 0.1, 0.1), palm: V(0, -1, 0), curl: 0.3 };
      rest(s === 'L' ? 'R' : 'L');
    } else if (this.mode === 'sing') {
      const big = w.holding('KeyE', 'Space');
      const beat = this.t * 5.2;
      me.yaw = Math.sin(beat / 2) * 0.12;
      me.crouch = 0.02 + 0.02 * Math.abs(Math.sin(beat / 2));
      me.look = big ? me.local(0, 4.2, 5) : V(L.stage.x + Math.sin(this.t * 0.5) * 5, 1.6, L.stage.z + 13);
      me.goals.R = big ? { pos: me.local(-0.46, 1.62, 0.16), weight: 1, fingers: V(-0.6, 1, 0.2), palm: V(0, 0.4, 1), curl: 0.05 } : { pos: me.local(-0.24, 1.22, 0.3), weight: 1, fingers: V(0.3, 0.6, 1), palm: V(1, 0, 0), curl: 1.4 };
      me.goals.L = big ? { pos: me.local(0.46, 1.62, 0.16), weight: 1, fingers: V(0.6, 1, 0.2), palm: V(0, 0.4, 1), curl: 0.05 } : { pos: me.local(0.26, 1.06 + Math.sin(beat) * 0.05, 0.3), weight: this.t % 9 > 4 ? 1 : 0, fingers: V(0.2, 0.4, 1), palm: V(-0.2, 1, 0), curl: 0.2 };
    } else if (this.mode === 'angel') {
      const k = clamp(this.t / 1.25, 0, 1);
      me.crouch = 0.75 * Math.sin(Math.PI * clamp(k * 1.05, 0, 1));
      me.lie = smoothstep(k, 0.3, 1);
      me.look = null;
      rest('L');
      rest('R');
      const open = this.t > 1.4 && w.holding('KeyE', 'Space', 'KeyW', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight') ? 1 : 0;
      me.wings += (open - me.wings) * damp(4.2, dt);
      if (this.t > 1.25) this.press2(me.wings);
    } else if (this.mode === 'tree') {
      const t = this.tree!;
      const a = Math.atan2(t.x - w.pos.x, t.z - w.pos.z);
      me.yaw += Math.atan2(Math.sin(a - me.yaw), Math.cos(a - me.yaw)) * damp(7, dt);
      me.look = this.hung?.p ?? V(t.x, L.kerbH + t.h * 0.7, t.z);
      rest('L');
      if (this.hung && (this.hung.t += dt) < 0.8) me.goals.R = { pos: me.local(-0.16, 1.86, 0.34), weight: 1, fingers: V(0, 1, 0.5), palm: V(0.3, 0, 1), curl: 0.7 };
      else rest('R');
    }
  }

  /** After everyone has moved and the walking camera is placed; may move the camera. */
  update(dt: number) {
    const cam = this.camera;
    const was = this.t;
    this.t += dt;
    this.asked += dt;
    this.notice(dt);
    const busy = this.mode !== 'none';
    if (busy) this.walker.frozen = true;
    if (this.photo.step !== 'none') this.snow.drop(); // both hands free for the photo
    if (busy || this.leaving > 0) this.walker.person.group.visible = true;
    let text = '';
    const pos = this.cam.pos.copy(cam.position);
    const to = this.cam.to.copy(cam.quaternion);
    const gaze = (p: THREE.Vector3, at: THREE.Vector3, up = UP) => { pos.copy(p); to.setFromRotationMatrix(new THREE.Matrix4().lookAt(p, at, up)); };
    const front = V(Math.sin(this.face), 0, Math.cos(this.face));
    const right = V(Math.cos(this.face), 0, -Math.sin(this.face));
    if (this.mode === 'roll') {
      this.rolling(dt);
      if ((this.mode as Mode) === 'roll') {
        gaze(this.spot.clone().addScaledVector(front, 0.6).addScaledVector(right, 3.1).add(V(0, 1.7, 0)), this.spot.clone().addScaledVector(front, 0.55).add(V(0, 0.75, 0)));
        const n = this.balls.length;
        text = this.roll ? '' : key('KeyE', 'E', ['Roll the first snowball', 'Roll the tummy', 'Roll the head'][n] ?? '') + key('KeyQ', 'Q', 'Never mind');
      }
    } else if (this.mode === 'dress') {
      const wide = innerWidth > 700;
      const d = this.reach(wide ? 3.1 : 3.6);
      const mid = this.spot.clone().addScaledVector(right, -0.4);
      const p = mid.clone().addScaledVector(front, d).add(V(0, 1.35, 0));
      const at = mid.clone().add(V(0, wide ? 0.95 : 0.25, 0));
      // seen from the front, the panel on the right covers what lies towards −right
      if (wide) at.addScaledVector(right, d * cam.aspect * 0.55 * (410 / innerWidth));
      gaze(p, at);
    } else if (this.mode === 'sing') {
      const s = Math.sin(this.t * 0.14);
      const near = innerWidth < innerHeight ? 0.8 : 0;
      gaze(V(L.stage.x - 0.2 + s * 1.1, L.kerbH + 2.75, L.stage.z + 5 + near), V(L.stage.x - 0.55, L.kerbH + 2, L.stage.z));
      this.lyrics();
      const me = this.walker.person;
      const big = this.walker.holding('KeyE', 'Space');
      this.lips(me, this.choir.singing || big ? (big ? 0.9 : 0.25 + 0.75 * Math.abs(Math.sin(this.t * 5.2) * Math.sin(this.t * 1.7 + 1))) : 0);
      text = key('KeyE', 'E', 'Big note!') + key('KeyP', 'P', 'Take a photo') + key('KeyQ', 'Q', 'Step down');
    } else if (this.mode === 'angel') {
      if (was < 0.95 && this.t >= 0.95) this.sound.fx('puff', this.walker.pos);
      const mid = this.walker.anchor!.clone().addScaledVector(front, -0.88);
      const h = 2.7 + 1.1 * smoothstep(this.t, 1, 14);
      const tilt = Math.sin(this.t * 0.12) * 0.14;
      gaze(mid.clone().add(V(0, h * (innerWidth < innerHeight ? 1.25 : 1), 0)), mid, front.clone().negate().applyAxisAngle(UP, tilt));
      if (this.t > 1.5) text = key('KeyE', 'E', touch ? 'Hold to wave' : 'Hold and let go to wave your arms') + key('KeyP', 'P', 'Take a photo') + key('KeyQ', 'Q', 'Get up');
    } else if (this.mode === 'tree') gaze(this.eye, this.aim);
    else if (this.free) {
      if (this.byStage()) text += key('KeyE', 'E', 'Sing with the choir');
      if (this.mine()) text += key('KeyB', 'B', 'Change your snowman');
      if (this.nearTree()) text += key('KeyT', 'T', 'Decorate the tree');
      if (this.snow.ready) text = key('KeyF', 'F', 'Throw!');
    }
    say('play', text);
    if (this.cam.k < 1) {
      this.cam.k = Math.min(1, this.cam.k + dt / 0.95);
      const k = this.cam.k * this.cam.k * (3 - 2 * this.cam.k);
      cam.position.lerpVectors(this.cam.from, pos, k);
      cam.quaternion.slerpQuaternions(this.cam.q, to, k);
    } else if (busy) {
      cam.position.copy(pos);
      cam.quaternion.copy(to);
    }
    cam.updateMatrixWorld();
    // nobody strolls between the camera and the picture
    if (busy && this.mode !== 'sing') this.crowd.part(cam.position, this.mode === 'tree' ? 2.6 : 2);
    if (this.mode === 'dress' || this.mode === 'roll') this.crowd.part(this.spot, 1.3);
    this.last.p.copy(cam.position);
    this.last.q.copy(cam.quaternion);
    for (const id of ['tools', 'hud']) $(id).classList.toggle('hidden', !this.free);
  }
}
