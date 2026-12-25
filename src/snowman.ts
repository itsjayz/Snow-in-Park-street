import * as THREE from 'three';
import { BOX, CYL, SPHERE } from './batch';
import { glow, M, std } from './materials';
import { LUMPS, STAR_SOLID } from './shapes';

export interface Look { nose: string; eyes: string; mouth: string; hat: string; hatColor: number; scarf: number; arms: string; extra: string; size: string }
export interface Kept { x: number; z: number; y: number; yaw: number; look: Look }
type Choice = [value: string, label: string];
const WOOL: [string, number][] = [['Red', 0xc8302c], ['Marigold', 0xe39a1c], ['Pine', 0x1f6a55], ['Sky', 0x4a8ec8], ['Raspberry', 0xb8325a], ['Lavender', 0x9a86c8], ['Cream', 0xeadbc2]];
/** What the panel offers, in order. */
export const OPTIONS: { title: string; name: keyof Look; list: Choice[] }[] = [
  { title: 'Size', name: 'size', list: [['small', 'Little one'], ['medium', 'Just right'], ['big', 'Big one']] },
  { title: 'Hat', name: 'hat', list: [['none', 'None'], ['santa', 'Santa hat'], ['bobble', 'Bobble hat'], ['topper', 'Top hat'], ['bucket', 'Bucket'], ['taxi', 'Taxi sign']] },
  { title: 'Nose', name: 'nose', list: [['carrot', 'Carrot'], ['bulb', 'Red bulb'], ['orange', 'Nolen gur sweet'], ['none', 'None']] },
  { title: 'Eyes', name: 'eyes', list: [['coal', 'Coal'], ['buttons', 'Buttons'], ['glasses', 'Round glasses'], ['sleepy', 'Sleepy']] },
  { title: 'Mouth', name: 'mouth', list: [['smile', 'Smile'], ['ooh', 'Singing'], ['smirk', 'Smirk']] },
  { title: 'Arms', name: 'arms', list: [['twigs', 'Twigs'], ['wave', 'Waving'], ['mittens', 'Mittens'], ['none', 'None']] },
  { title: 'Extra', name: 'extra', list: [['none', 'None'], ['lights', 'Fairy lights'], ['tea', 'Cup of cha'], ['star', 'Star badge']] },
];
export const PLAIN: Look = { nose: 'carrot', eyes: 'coal', mouth: 'smile', hat: 'none', hatColor: 0, scarf: -1, arms: 'none', extra: 'none', size: 'medium' };
const SCALE: Record<string, number> = { small: 0.72, medium: 1, big: 1.28 };
export const heightOf = (l: Look) => 1.62 * (SCALE[l.size] ?? 1);

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Centres and radii of the three balls. */
export const BALLS = [{ y: 0.36, r: 0.46 }, { y: 0.96, r: 0.335 }, { y: 1.4, r: 0.235 }];

/** A finished snowman facing +z. */
export function snowman(l: Look) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number], s: [number, number, number], r: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.scale.set(...s);
    m.rotation.set(...r);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  BALLS.forEach((b, i) => add(LUMPS[i], M.snow, [0, b.y, 0], [b.r, b.r * 0.93, b.r], [0, i * 2, 0]));
  add(LUMPS[3], M.snow, [0, 0.02, 0], [0.62, 0.09, 0.6]);
  const [head, body] = [BALLS[2], BALLS[1]];
  /** A point on the face: right and up in metres from the middle of the head. */
  const face = (x: number, y: number, out = 0): [number, number, number] => [x, head.y + y, Math.sqrt(Math.max(0.001, 1 - (x / head.r) ** 2 - (y / (head.r * 0.93)) ** 2)) * head.r + out];
  const coal = std(0x17151c, 0.6);
  const wood = M.trunk;
  // eyes
  for (const s of [-1, 1]) {
    if (l.eyes === 'sleepy') add(BOX, coal, face(s * 0.08, 0.045, 0.002), [0.062, 0.014, 0.02], [0, 0, s * -0.18]);
    else if (l.eyes === 'buttons') add(CYL, std(s < 0 ? 0x2f57c4 : 0xc8302c, 0.4), face(s * 0.082, 0.05, 0.002), [0.038, 0.012, 0.038], [Math.PI / 2, 0, 0]);
    else add(SPHERE, coal, face(s * 0.08, 0.05, 0), [0.026, 0.03, 0.02]);
    if (l.eyes === 'glasses') add(new THREE.TorusGeometry(0.056, 0.008, 6, 20), std(0x24506e, 0.35), face(s * 0.08, 0.05, 0.02), [1, 1, 1]);
  }
  if (l.eyes === 'glasses') add(BOX, std(0x24506e, 0.35), face(0, 0.055, 0.02), [0.05, 0.009, 0.009]);
  // nose
  if (l.nose === 'carrot') add(new THREE.ConeGeometry(0.036, 0.26, 10), std(0xf07a1c, 0.6), face(0, 0, 0.1), [1, 1, 1], [Math.PI / 2 + 0.08, 0, 0]);
  if (l.nose === 'bulb') add(SPHERE, glow(0xff3b30, 1.8), face(0, 0, 0.02), [0.048, 0.048, 0.048]);
  if (l.nose === 'orange') add(SPHERE, std(0xb06a34, 0.5), face(0, 0, 0.02), [0.045, 0.042, 0.045]);
  // mouth
  if (l.mouth === 'ooh') add(SPHERE, coal, face(0, -0.105, -0.004), [0.034, 0.042, 0.016]);
  else for (let i = -3; i <= 3; i++) {
    const x = i * 0.027 + (l.mouth === 'smirk' ? 0.02 : 0);
    add(SPHERE, coal, face(x, -0.115 + (l.mouth === 'smirk' ? 0.008 * (i + 1) * (i > -1 ? 1 : 0) : i * i * 0.0052), 0), [0.0125, 0.0125, 0.01]);
  }
  for (let i = 0; i < 3; i++) add(SPHERE, coal, [0, body.y + 0.14 - i * 0.12, Math.sqrt(1 - ((0.14 - i * 0.12) / body.r) ** 2) * body.r - 0.002], [0.026, 0.026, 0.018]);
  // arms
  if (l.arms !== 'none') for (const s of [-1, 1]) {
    const up = l.arms === 'wave' && s === 1 ? 1.05 : 0.32;
    const from = V(s * body.r * 0.88, body.y + 0.1, 0.03);
    const to = from.clone().add(V(s * Math.cos(up) * 0.5, Math.sin(up) * 0.5, 0.08));
    const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const m = add(CYL, wood, [0, 0, 0], [r, a.distanceTo(b), r]);
      m.position.copy(a).lerp(b, 0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    };
    limb(from, to, 0.015);
    if (l.arms === 'mittens') {
      const wool = std(WOOL[l.scarf >= 0 ? l.scarf : l.hatColor][1], 0.95);
      add(SPHERE, wool, [to.x, to.y, to.z], [0.075, 0.085, 0.05]);
      add(SPHERE, wool, [to.x - s * 0.045, to.y + 0.06, to.z + 0.02], [0.03, 0.045, 0.03]);
    } else for (const k of [-0.5, 0.1, 0.7]) limb(to.clone().lerp(from, 0.12), to.clone().add(V(s * Math.cos(up + k) * 0.13, Math.sin(up + k) * 0.13, 0.02)), 0.008);
  }
  // scarf
  if (l.scarf >= 0) {
    const wool = std(WOOL[l.scarf][1], 0.95);
    add(new THREE.TorusGeometry(0.185, 0.055, 8, 28), wool, [0, 1.2, 0], [1, 1, 0.9], [Math.PI / 2, 0, 0]);
    add(BOX, wool, [0.13, 1.02, 0.31], [0.11, 0.34, 0.035], [0.12, 0.25, 0.08]);
    for (let i = -2; i <= 2; i++) add(BOX, wool, [0.143 + i * 0.022, 0.835, 0.325], [0.012, 0.06, 0.02], [0.12, 0.25, 0.08]);
  }
  // hats
  const wool = std(WOOL[l.hatColor][1], 0.95);
  const top = head.y + head.r * 0.62;
  if (l.hat === 'santa' || l.hat === 'bobble') {
    const c = l.hat === 'santa' ? std(0xc8302c, 0.95) : wool;
    const pale = std(0xfff2dc, 1);
    add(new THREE.TorusGeometry(0.175, 0.045, 8, 26), l.hat === 'santa' ? pale : c, [0, top, -0.01], [1, 1, 1], [Math.PI / 2 - 0.1, 0, 0]);
    if (l.hat === 'santa') {
      add(new THREE.ConeGeometry(0.18, 0.34, 18), c, [0.02, top + 0.17, -0.02], [1, 1, 1], [-0.1, 0, -0.2]);
      add(SPHERE, pale, [0.1, top + 0.33, -0.04], [0.055, 0.055, 0.055]);
    } else {
      add(new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, [0, top, -0.01], [1, 0.95, 1], [-0.1, 0, 0]);
      add(SPHERE, pale, [0, top + 0.21, -0.03], [0.065, 0.065, 0.065]);
    }
  }
  if (l.hat === 'topper') {
    add(CYL, coal, [0, top + 0.02, 0], [0.27, 0.022, 0.27], [-0.08, 0, 0.06]);
    add(CYL, coal, [0, top + 0.17, -0.01], [0.165, 0.3, 0.165], [-0.08, 0, 0.06]);
    add(CYL, wool, [0, top + 0.065, 0], [0.17, 0.06, 0.17], [-0.08, 0, 0.06]);
  }
  if (l.hat === 'bucket') {
    add(new THREE.CylinderGeometry(0.15, 0.205, 0.27, 18), std(WOOL[l.hatColor][1], 0.35, 0.2), [0, top + 0.1, 0], [1, 1, 1], [-0.14, 0, 0.12]);
    add(new THREE.TorusGeometry(0.2, 0.008, 5, 20, Math.PI), M.chrome, [0, top - 0.02, 0.02], [1, 1, 1], [-0.5, 0, Math.PI]);
  }
  if (l.hat === 'taxi') {
    add(BOX, coal, [0, top + 0.03, 0], [0.3, 0.03, 0.17]);
    add(BOX, glow(0xffc451, 1.25), [0, top + 0.1, 0], [0.27, 0.12, 0.13]);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(BOX, coal, [-0.11 + i * 0.044, top + 0.06 + (i % 2) * 0.016, s * 0.0665], [0.022, 0.016, 0.004]);
  }
  // extras
  if (l.extra === 'lights') {
    const cols = [0xffc451, 0xff4b42, 0x35d06a, 0x547dff, 0xff6fc0];
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const y = 0.62 - 0.48 * t + 0.1;
      const a = t * Math.PI * 4.2;
      const r = Math.sqrt(Math.max(0.05, 1 - ((y - BALLS[0].y) / (BALLS[0].r * 0.93)) ** 2)) * BALLS[0].r + 0.012;
      add(SPHERE, glow(cols[i % 5], 1.9), [Math.sin(a) * r, y, Math.cos(a) * r], [0.021, 0.027, 0.021]);
    }
  }
  if (l.extra === 'tea') {
    // a little clay cup, steaming in the crook of the arm
    add(new THREE.CylinderGeometry(0.062, 0.042, 0.1, 14), std(0xb5623a, 0.9), [-0.2, body.y - 0.03, 0.33], [1, 1, 1]);
    add(CYL, std(0xc98a50, 0.4), [-0.2, body.y + 0.014, 0.33], [0.055, 0.008, 0.055]);
    add(LUMPS[2], M.snow, [-0.2, body.y - 0.12, 0.29], [0.1, 0.05, 0.1]);
  }
  if (l.extra === 'star') add(STAR_SOLID, glow(0xffc451, 1.3), [-0.15, body.y + 0.1, 0.27], [0.06, 0.06, 0.06], [-0.1, -0.5, 0]);
  g.scale.setScalar(SCALE[l.size] ?? 1);
  return g;
}

/** Built shapes that belong to one snowman only. */
const SHARED = new Set<THREE.BufferGeometry>([BOX, CYL, SPHERE, STAR_SOLID, ...LUMPS]);
export function melt(g: THREE.Object3D) {
  g.removeFromParent();
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !SHARED.has(m.geometry)) m.geometry.dispose(); });
}

/** The dressing-up panel. `change` runs on every choice. */
export function panel(root: HTMLElement, look: Look, change: () => void) {
  const body = root.querySelector<HTMLElement>('.choices')!;
  const row = (title: string, name: string, options: { label: string; value: string; hex?: number }[], current: string, pick: (v: string) => void) => {
    const f = document.createElement('fieldset');
    f.innerHTML = `<legend>${title}</legend><div class="${options.some((o) => o.hex !== undefined) ? 'swatches' : 'pills'}"></div>`;
    for (const o of options) {
      const label = document.createElement('label');
      label.title = o.label;
      const input = document.createElement('input');
      Object.assign(input, { type: 'radio', name: `snow-${name}`, value: o.value, checked: o.value === current });
      input.addEventListener('change', () => { pick(o.value); show(); change(); });
      const span = document.createElement('span');
      if (o.hex !== undefined) {
        span.className = 'dot';
        span.style.background = `#${o.hex.toString(16).padStart(6, '0')}`;
        input.setAttribute('aria-label', o.label);
      } else span.textContent = o.label;
      label.append(input, span);
      f.lastElementChild!.append(label);
    }
    return f;
  };
  const wool = WOOL.map(([label, hex], i) => ({ label, hex, value: String(i) }));
  function show() {
    const on = document.activeElement as HTMLInputElement | null;
    const held = on && body.contains(on) ? [on.name, on.value] : null;
    const scroll = body.scrollTop;
    body.replaceChildren(...OPTIONS.flatMap((o) => {
      const all = [row(o.title, o.name, o.list.map(([value, label]) => ({ value, label })), look[o.name] as string, (v) => Object.assign(look, { [o.name]: v }))];
      if (o.name === 'hat') {
        if (['bobble', 'topper', 'bucket'].includes(look.hat)) all.push(row('Hat colour', 'hatColor', wool, String(look.hatColor), (v) => (look.hatColor = +v)));
        all.push(row('Scarf', 'scarf', [{ label: 'None', value: '-1' }, ...wool], String(look.scarf), (v) => (look.scarf = +v)));
      }
      return all;
    }));
    body.scrollTop = scroll;
    if (held) [...body.querySelectorAll('input')].find((i) => i.name === held[0] && i.value === held[1])?.focus({ preventScroll: true });
  }
  show();
  return show;
}
export function surprise(look: Look) {
  for (const o of OPTIONS) Object.assign(look, { [o.name]: o.list[Math.floor(Math.random() * o.list.length)][0] });
  look.hatColor = Math.floor(Math.random() * WOOL.length);
  look.scarf = Math.floor(Math.random() * (WOOL.length + 1)) - 1;
}
/** Is this a snowman we know how to build? Saves from other versions may not be. */
export const sound = (k: Kept) => !!k?.look && [k.x, k.y, k.z, k.yaw].every(Number.isFinite) && OPTIONS.every((o) => o.list.some(([v]) => v === k.look[o.name])) && !!WOOL[k.look.hatColor] && (k.look.scarf === -1 || !!WOOL[k.look.scarf]);
