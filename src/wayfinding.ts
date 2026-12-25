import * as THREE from 'three';
import { Ctx } from './ctx';
import { L } from './layout';
import { Walker } from './walker';

/** `x, z` is where you arrive; `fx, fz` the thing itself, so directions can say which side it is on. */
export interface Place { id: string; name: string; note: string; x: number; z: number; fx: number; fz: number }
const at = (id: string, name: string, note: string, x: number, z: number, fx: number, fz: number): Place => ({ id, name, note, x, z, fx, fz });
export const PLACES: Place[] = [
  at('metro', 'Park Street Metro', 'Gate 3, on Chowringhee', 232, -16, 232, -19),
  at('museum', 'Indian Museum', 'White arcades, north on Chowringhee', 232, 53, 228, 53),
  at('asiatic', 'The Asiatic Society', 'On the corner of Chowringhee', 222, 8.6, 222, 12),
  at('firefly', 'The Firefly Room', 'Live music and dinner', 183, 8.6, 183, 12),
  at('queens', "Queen's Mansion", 'Orange domes, corner of Russell Street', 180, -8.6, 180, -12),
  at('hotel', 'The Maidan Hotel', 'White arcade', 170.5, 8.6, 170.5, 12),
  at('books', 'Saraswati Books', 'Red front, books to the ceiling', 157, 8.6, 157, 12),
  at('mill', 'Lal Charki', 'The red windmill', 145, 8.6, 145, 12),
  at('tea', "Nolen's Tea Room", 'Stephen Court, corner of Middleton Row', 146.5, -8.6, 149, -12),
  at('cat', 'The Marmalade Cat', 'Down Middleton Row', 135.4, -28.6, 138, -28.6),
  at('marimba', 'Cafe Marimba', 'Up Mirza Ghalib Street', 125.4, 35, 128, 35),
  at('mansion', 'Park Mansion', 'Dome, corner of Mirza Ghalib Street', 104, 8.6, 104, 12),
  at('teresa', 'Mother Teresa statue', 'By the Camac Street crossing', 77.5, -9.5, 77.5, -8),
  at('tree', 'Allen Park and the big tree', 'Nativity, stalls and stage', 37, -17.5, 37, -24),
  at('college', "St Xavier's College", 'Forecourt and statue', -33, -20, -33, -28),
];

interface Zone { id: string; name: string; gate: THREE.Vector2 }
const MAIN: Zone = { id: 'main', name: 'Park Street', gate: new THREE.Vector2(0, 0) };
/** Which street or ground a point is on, and where that meets Park Street. */
export function zoneOf(x: number, z: number): Zone {
  if (x >= L.junctionX) return { id: 'chow', name: 'Chowringhee Road', gate: new THREE.Vector2(232, 0) };
  if (Math.abs(z) <= 10.7) return MAIN;
  if (z < 0 && x > L.parkStartX - 0.5 && x < L.parkEndX + 1) return { id: 'park', name: 'Allen Park', gate: new THREE.Vector2(L.gateX, 0) };
  if (z < 0 && x > -50 && x < -16) return { id: 'college', name: "St Xavier's College", gate: new THREE.Vector2(L.college.x, 0) };
  const s = L.streets.find((t) => t.side === Math.sign(z) && Math.abs(x - t.x) < 6);
  return s ? { id: s.id, name: s.name, gate: new THREE.Vector2(s.x, 0) } : MAIN;
}

const turn = (a: THREE.Vector2, b: THREE.Vector2) => (-a.y * b.x + a.x * b.y > 0 ? 'right' : 'left'); // right of (x, z) is (-z, x)
const metres = (d: number) => `${Math.max(5, Math.round(d / 5) * 5)} m`;

/** The way there: written steps, the point to head for now, and the line to draw on the map. */
export function route(x: number, z: number, to: Place) {
  const here = new THREE.Vector2(x, z);
  const a = zoneOf(x, z);
  const b = zoneOf(to.x, to.z);
  const dest = new THREE.Vector2(to.x, to.z);
  const line: { p: THREE.Vector2; along: string }[] = [];
  if (a.id !== b.id) {
    if (a.id !== 'main') line.push({ p: a.gate, along: a.name });
    if (b.id !== 'main') line.push({ p: b.gate, along: 'Park Street' });
  }
  line.push({ p: b.id === 'main' ? new THREE.Vector2(to.x, 0) : dest, along: b.name });
  // walking along Park Street, only the distance along it matters
  let from = a.id === 'main' ? new THREE.Vector2(x, 0) : here;
  const steps: string[] = [];
  let dir: THREE.Vector2 | null = null;
  let aim: THREE.Vector2 | null = null;
  for (const { p, along } of line) {
    const v = p.clone().sub(from);
    const d = v.length();
    if (d < (steps.length || line.length > 1 ? 4 : 2)) { from = p; continue; }
    v.divideScalar(d);
    aim ??= p;
    const enter = along === 'Allen Park' || along.startsWith('St X');
    if (!dir) steps.push(enter ? `Go ${p.y === 0 ? 'out' : 'in'} through the gate, ${metres(d)}` : along === 'Park Street' ? `Follow Park Street towards ${v.x < 0 ? "St Xavier's" : 'Chowringhee'}, ${metres(d)}` : along === 'Chowringhee Road' || Math.abs(v.y) < 0.5 ? `Walk along ${along}, ${metres(d)}` : p.y === 0 ? `Walk back up ${along} to Park Street, ${metres(d)}` : `Walk down ${along}, ${metres(d)}`);
    else {
      const t = Math.abs(dir.dot(v)) > 0.9 ? 'Carry straight on along' : `Turn ${turn(dir, v)} into`;
      steps.push(`${t} ${along}, ${metres(d)}`);
    }
    dir = v;
    from = p;
  }
  const face = new THREE.Vector2(to.fx, to.fz).sub(b.id === 'main' ? new THREE.Vector2(to.x, 0) : dest);
  const near = here.distanceTo(dest) < 7;
  if (near || !dir) steps.length = 0;
  const ahead = !dir || (face.length() && Math.abs(dir.dot(face.clone().normalize())) > 0.75);
  steps.push(near ? `You have arrived: ${to.name}` : `${to.name}: ${ahead ? 'in front of you' : `on your ${turn(dir!, face)}`}`);
  return { steps, aim: near ? null : (aim ?? dest), near, line: [here, ...line.map((l) => l.p), dest] };
}

const $ = (id: string) => document.getElementById(id)!;
/** The folding map (M), the list of places, and the small direction card while walking. */
export class Wayfinder {
  dest: Place | null = null;
  readonly places = PLACES;
  open = false;
  private wait = 0;
  private seen = '';
  private base: HTMLCanvasElement;
  private cv = $('chart') as HTMLCanvasElement;

  constructor(private ctx: Ctx, private me: Walker, private busy: () => boolean, private friends: () => THREE.Vector3) {
    this.base = document.createElement('canvas');
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyM') this.toggle();
      if (e.code === 'Escape' && this.open) this.toggle(false);
    });
    $('fold').addEventListener('click', () => this.toggle(false));
    $('stopguide').addEventListener('click', () => this.go(null));
    PLACES.forEach((p, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.innerHTML = `<b>${i + 1}</b><span>${p.name}<small>${p.note}</small></span>`;
      b.addEventListener('click', () => this.go(p));
      b.dataset.id = p.id;
      li.append(b);
      $('places').append(li);
    });
  }

  toggle(on = !this.open) {
    if (on && (this.busy() || !this.me.enabled)) return;
    if (on === this.open) return;
    this.open = on;
    $('map').classList.toggle('hidden', !on);
    if (on) {
      this.me.rest();
      if (document.pointerLockElement) document.exitPointerLock();
      if (!this.base.width || this.base.width === 300) this.paint();
      this.draw();
      this.list();
      ($('places').querySelector(this.dest ? '.on' : 'button') as HTMLElement | null)?.focus();
    } else this.me.enabled = true;
  }

  go(p: Place | null) {
    this.dest = p;
    this.wait = 0;
    if (this.open) {
      this.draw();
      this.list();
    }
    this.update(1);
  }

  private list() {
    $('places').querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.id === this.dest?.id);
      b.setAttribute('aria-pressed', String(b.dataset.id === this.dest?.id));
    });
    const steps = this.dest ? route(this.me.pos.x, this.me.pos.z, this.dest).steps : [];
    $('steps').replaceChildren(...steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
    $('ask').classList.toggle('hidden', !!steps.length);
    $('stopguide').classList.toggle('hidden', !steps.length);
  }

  // ---- map drawing: north up, so west (Chowringhee) is on the left
  private K = 5;
  private px(x: number) { return (258 - x) * this.K; }
  private pz(z: number) { return (76 - z) * this.K; }
  private paint() {
    const { K } = this;
    this.base.width = this.cv.width = 326 * K;
    this.base.height = this.cv.height = 144 * K;
    const c = this.base.getContext('2d')!;
    const rect = (x0: number, x1: number, z0: number, z1: number, col: string) => {
      c.fillStyle = col;
      c.fillRect(this.px(x1), this.pz(z1), (x1 - x0) * K, (z1 - z0) * K);
    };
    c.fillStyle = '#dfe6f3';
    c.fillRect(0, 0, this.base.width, this.base.height);
    rect(249, 260, -80, 80, '#bfd9c4');
    rect(12, 80, -58, -10.6, '#bfd9c4');
    const road = '#ffffff';
    rect(-80, 235, -6, 6, road);
    rect(235, 249, -80, 80, road);
    for (const s of L.streets) rect(s.x - 3, s.x + 3, s.side > 0 ? 6 : -s.end, s.side > 0 ? s.end : -6, road);
    for (const b of this.ctx.blocks) rect(b.minX + 0.2, b.maxX - 0.2, b.minZ + 0.2, b.maxZ - 0.2, b.landmark ? '#e3a45c' : '#b9bfd2');
    c.fillStyle = '#2b6a4b';
    c.beginPath();
    c.arc(this.px(37), this.pz(-24), 3.4 * K, 0, 7);
    c.fill();
    c.fillStyle = '#33425f';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const label = (t: string, x: number, z: number, size: number, turnBy = 0) => {
      c.save();
      c.translate(this.px(x), this.pz(z));
      c.rotate(turnBy);
      c.font = `600 ${size * K}px "Trebuchet MS", "Segoe UI", sans-serif`;
      c.fillText(t, 0, 0);
      c.restore();
    };
    label('PARK STREET', 160, 3, 4.2);
    label('PARK STREET', 62, 3, 4.2);
    label('CHOWRINGHEE ROAD', 242, 32, 4, -Math.PI / 2);
    label('ALLEN PARK', 58, -34, 4.4);
    label('MAIDAN', 254.4, -40, 3.6, -Math.PI / 2);
    for (const s of L.streets) label(s.name.replace('Rafi Ahmed Kidwai Road', 'R. A. Kidwai Rd').replace('Mirza Ghalib Street', 'Mirza Ghalib St'), s.x, s.side * (s.side > 0 ? 24 : 27), 3.1, -Math.PI / 2);
    // compass
    label('N', -56, 66, 5);
    c.beginPath();
    c.moveTo(this.px(-56), this.pz(74.5));
    c.lineTo(this.px(-54), this.pz(70));
    c.lineTo(this.px(-58), this.pz(70));
    c.fill();
  }

  private draw() {
    const { K } = this;
    const c = this.cv.getContext('2d')!;
    c.drawImage(this.base, 0, 0);
    const p = this.me.pos;
    if (this.dest) {
      c.strokeStyle = '#d23a3a';
      c.lineWidth = 1.3 * K;
      c.lineJoin = c.lineCap = 'round';
      c.setLineDash([2.4 * K, 2.2 * K]);
      c.beginPath();
      route(p.x, p.z, this.dest).line.forEach((q, i) => (i ? c.lineTo(this.px(q.x), this.pz(q.y)) : c.moveTo(this.px(q.x), this.pz(q.y))));
      c.stroke();
      c.setLineDash([]);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    PLACES.forEach((q, i) => {
      const [x, y] = [this.px(q.fx), this.pz(q.fz + Math.sign(q.fz) * 3)];
      c.fillStyle = q === this.dest ? '#d23a3a' : '#16233c';
      c.beginPath();
      c.arc(x, y, 3.3 * K, 0, 7);
      c.fill();
      c.fillStyle = '#fff6e5';
      c.font = `700 ${3.9 * K}px "Trebuchet MS", "Segoe UI", sans-serif`;
      c.fillText(String(i + 1), x, y + 0.2 * K);
    });
    const f = this.friends();
    c.fillStyle = '#cf559e';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(this.px(f.x) + s * 1.1 * K, this.pz(f.z), 1.5 * K, 0, 7);
      c.fill();
    }
    // the player, pointing the way they face
    c.save();
    c.translate(this.px(p.x), this.pz(p.z));
    c.rotate(Math.atan2(Math.cos(this.me.yaw), Math.sin(this.me.yaw)) + Math.PI / 2);
    c.fillStyle = '#547dff';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 0.7 * K;
    c.beginPath();
    c.moveTo(0, -4 * K);
    c.lineTo(2.8 * K, 3 * K);
    c.lineTo(0, 1.6 * K);
    c.lineTo(-2.8 * K, 3 * K);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  update(dt: number) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.2;
    const p = this.me.pos;
    const near = PLACES.map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((a, b) => a.d - b.d)[0];
    const street = zoneOf(p.x, p.z).name;
    const show = !this.busy() && !this.open && (this.me.enabled || !!this.dest);
    $('guide').classList.toggle('hidden', !show);
    const r = this.dest && route(p.x, p.z, this.dest);
    const main = r ? r.steps[0] : street;
    const next = r ? (r.steps[1] ? `Then ${r.steps[1][0].toLowerCase()}${r.steps[1].slice(1)}`.replace(/^Then the /, 'Then the ') : street) : near.d < 14 ? near.q.name : '';
    const text = `${main}|${r ? next.replace(/^Then (?!turn|carry|go|follow|walk)/, 'Then: ') : next}`;
    if (text !== this.seen) {
      this.seen = text;
      const [a, b] = text.split('|');
      $('where').textContent = a;
      $('then').textContent = b;
    }
    $('arrow').classList.toggle('hidden', !r?.aim);
    if (r?.aim) {
      const a = Math.atan2(r.aim.x - p.x, r.aim.y - p.z);
      $('arrow').style.transform = `rotate(${(-(a - this.me.yaw - Math.PI) * 180) / Math.PI}deg)`;
    }
    if (r?.near && this.me.enabled) this.dest = null; // arrived; the card returns to the street name after a moment
    if (r?.near) this.wait = 4;
  }
}
