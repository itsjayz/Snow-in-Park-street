import * as THREE from 'three';
import { BOX, CYL, PLANE } from './batch';
import { catenary } from './bulbs';
import { Ctx } from './ctx';
import { L } from './layout';
import { M, glow } from './materials';
import { poolMat } from './buildings';
import { mulberry32 } from './rng';
import { BELL_FRAME, LUMPS, STAR_FRAME } from './shapes';

/*
 * The kinds of light seen in the photographs of the real street: strings of one colour hanging at every height,
 * small neon drawings among them, and overhead pieces that change from one arch to the next.
 * It has its own dice, so adding a light never moves a tree or a building.
 */
const r = mulberry32(2512);
const rr = (a: number, b: number) => a + (b - a) * r();
const GOLD = 0xffc451;
const WHITE = 0xeaf0ff;
const BLUE = 0x4f86ff;
const VIOLET = 0x9a5cff;
const PINK = 0xff4fa8;
const GREEN = 0x35e07a;
const RED = 0xff3b38;
const AMBER = 0xffa23a;
const CYAN = 0x58d8ff;

type Pt = [number, number];
/** A thin neon line through flat points; shapes face +z and are one unit in radius. */
function neon(pts: Pt[], closed: boolean, n: number, thick = 0.055) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed);
  return new THREE.TubeGeometry(c, n, thick, 4, closed);
}
const round = (n: number, f: (a: number) => Pt) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2));
const ring = new THREE.TorusGeometry(1, 0.05, 4, 28);
const oval = new THREE.TorusGeometry(1, 0.07, 4, 22).scale(0.42, 1, 1);
const HEART = neon(round(26, (a) => [0.92 * Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]), true, 40);
const WINGS = neon(round(40, (a) => { const k = 0.35 + 0.65 * Math.abs(Math.sin(2 * a)); return [Math.cos(a) * k * 1.1, Math.sin(a) * k]; }), true, 56);
const BOW = neon(round(24, (a) => [Math.cos(a), Math.sin(2 * a) * 0.5]), true, 36);
const tri = (up: number) => { const s = new THREE.CatmullRomCurve3([0, 1, 2].flatMap((i) => { const a = up + (i * Math.PI * 2) / 3; const b = up + ((i + 1) * Math.PI * 2) / 3; return [0.02, 0.98].map((t) => new THREE.Vector3(Math.cos(a) * (1 - t) + Math.cos(b) * t, Math.sin(a) * (1 - t) + Math.sin(b) * t, 0)); }), true, 'catmullrom', 0.02); return new THREE.TubeGeometry(s, 36, 0.05, 4, true); };
const UP = tri(Math.PI / 2);
const DOWN = tri(-Math.PI / 2);

type Shape = 'star' | 'six' | 'heart' | 'butterfly' | 'globe' | 'loop' | 'bell' | 'bow';
const SHAPES: Shape[] = ['star', 'heart', 'globe', 'bell', 'butterfly', 'loop', 'six', 'bow'];
/** One neon drawing, turned to be read by people walking along the street. */
function draw(ctx: Ctx, kind: Shape, x: number, y: number, z: number, s: number, hex: number, turn = 0) {
  const g = (geo: THREE.BufferGeometry, c: number, k = 1, dy = 0, ry = 0, power = 1.8) => ctx.glowBatch.add(glow(c, power), geo, [x, y + dy, z], [0, Math.PI / 2 + turn + ry, 0], [s * k, s * k, s * k]);
  if (kind === 'star') { g(STAR_FRAME, WHITE, 1, 0, 0, 1.5); g(STAR_FRAME, hex, 0.62); }
  else if (kind === 'six') { g(UP, hex); g(DOWN, hex); }
  else if (kind === 'heart') { g(HEART, hex); g(HEART, WHITE, 0.6, 0, 0, 1.3); }
  else if (kind === 'butterfly') g(WINGS, hex);
  else if (kind === 'globe') { g(ring, hex, 0.85); g(ring, hex, 0.85, 0, Math.PI / 3); g(ring, hex, 0.85, 0, -Math.PI / 3); }
  else if (kind === 'loop') g(oval, hex);
  else if (kind === 'bow') { g(BOW, RED, 0.8, 0.35 * s); g(BELL_FRAME, GOLD, 0.7, -0.45 * s); }
  else { g(BELL_FRAME, hex); g(ring, hex, 0.16, -0.85 * s); }
}

/** A string of one colour, hanging straight down with light running along it. */
function drop(ctx: Ctx, x: number, top: number, z: number, len: number, hex: number, step = 0.17) {
  ctx.bulbs.twinkle = 1;
  ctx.bulbs.string = r();
  for (let y = 0.1; y < len; y += step) ctx.bulbs.dot([x, top - y, z], hex);
  ctx.bulbs.twinkle = 0;
}
/** Curtains for a tree's boughs: `n` strings between the canopy and `low` metres above the ground. */
export function treeCurtain(ctx: Ctx, x: number, z: number, h: number, s: number, colours: number[], n: number) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 * 3 + rr(-0.2, 0.2);
    const q = s * Math.sqrt(rr(0.12, 1.15));
    const top = L.kerbH + h + 0.15;
    drop(ctx, x + Math.cos(a) * q, top, z + Math.sin(a) * q, top - rr(2.3, 3.5), colours[Math.floor((i / n) * colours.length)], 0.15);
  }
}

const HALF = L.roadHalf + 0.95;
/** Height of the steel hoop over the road at `z`. */
const hoop = (z: number) => 5.4 + Math.sin((Math.PI * (z + HALF)) / (2 * HALF)) * 3;

/** A glowing bar between two points of the plane across the road. */
function bar(ctx: Ctx, x: number, a: Pt, b: Pt, hex: number, w = 0.05, power = 1.7) {
  const dz = b[0] - a[0];
  const dy = b[1] - a[1];
  ctx.glowBatch.add(glow(hex, power), BOX, [x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], [-Math.atan2(dy, dz), 0, 0], [w, w, Math.hypot(dz, dy) + w * 0.5]);
}
function line(ctx: Ctx, x: number, f: (t: number) => Pt, n: number, hex: number, w = 0.05, power = 1.7) {
  for (let i = 0; i < n; i++) bar(ctx, x, f(i / n), f((i + 1) / n), hex, w, power);
}

function frame(ctx: Ctx, x: number, i: number, wrap: number) {
  for (const s of [1, -1]) {
    ctx.batch.add(M.metalDark, CYL, [x, 2.9, s * HALF], [0, 0, 0], [0.09, 5.6, 0.09]);
    ctx.batch.add(M.metalDark, BOX, [x, 0.4, s * HALF], [0, 0, 0], [0.4, 0.5, 0.4]);
    ctx.batch.add(M.snow, LUMPS[i % 4], [x, 0.66, s * HALF], [0, 0, 0], [0.26, 0.1, 0.26]);
    ctx.colliders.addCentered(x, s * HALF, 0.22, 0.22, 5);
    for (let y = 0.8; y < 5.6; y += 0.09) ctx.bulbs.dot([x + Math.cos(y * 7) * 0.13, y, s * HALF + Math.sin(y * 7) * 0.13], wrap);
  }
  const pts = Array.from({ length: 21 }, (_, k) => { const z = -HALF + (k / 20) * 2 * HALF; return new THREE.Vector3(x, hoop(z), z); });
  ctx.batch.add(M.metalDark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 4), [0, 0, 0]);
}
const at = (t: number) => -HALF + 2 * HALF * t;

/** A river of white and blue light that sweeps over the road and carries a great star. */
export function ribbonArch(ctx: Ctx, x: number, i: number) {
  frame(ctx, x, i, WHITE);
  const flip = i % 4 === 1 ? 1 : -1;
  const y = (t: number) => 6 + 2.5 * Math.sin(Math.PI * Math.min(1, t * 0.78 + 0.05)) + 0.35 * Math.sin(t * 9);
  const wide = (t: number) => 0.28 + 0.5 * Math.sin(Math.PI * Math.min(1, t + 0.1));
  for (const e of [-1, 1]) line(ctx, x, (t) => [flip * at(t), y(t) + e * wide(t)], 34, WHITE, 0.055, 1.5);
  for (const e of [-0.6, -0.2, 0.2, 0.6]) {
    ctx.bulbs.twinkle = 0;
    for (let k = 0; k <= 96; k++) { const t = k / 96; ctx.bulbs.dot([x, y(t) + e * wide(t), flip * at(t)], Math.abs(e) > 0.5 ? CYAN : BLUE); }
  }
  const z = flip * at(0.7);
  const top = y(0.7) + 0.35;
  for (const [k, c, p] of [[1.55, WHITE, 1.5], [1.12, GOLD, 1.8], [0.7, WHITE, 1.4]] as const) ctx.glowBatch.add(glow(c, p), STAR_FRAME, [x - 0.06, top, z], [0, Math.PI / 2, 0.12], [k, k, 1]);
  for (let k = 0; k < 7; k++) {
    const q = -HALF + 1.4 + k * 1.85;
    const len = 0.7 + (k % 3) * 0.45;
    drop(ctx, x, hoop(q), q, len, k % 2 ? WHITE : CYAN, 0.14);
    draw(ctx, k % 2 ? 'bell' : 'star', x, hoop(q) - len - 0.36, q, 0.36, k % 2 ? GOLD : BLUE);
  }
}

/** Frosted branches in white and violet on either side of a golden medallion. */
export function branchArch(ctx: Ctx, x: number, i: number) {
  frame(ctx, x, i, VIOLET);
  const mid = 8.35;
  for (const [a, b, c, w] of [[1.75, 1.12, GOLD, 0.07], [1.5, 0.92, AMBER, 0.05], [0.6, 0.6, GOLD, 0.05]] as const) line(ctx, x, (t) => [Math.cos(t * Math.PI * 2) * a, mid + Math.sin(t * Math.PI * 2) * b], 32, c, w, 1.7);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; bar(ctx, x, [Math.cos(a) * 0.7, mid + Math.sin(a) * 0.68], [Math.cos(a) * 1.4, mid + Math.sin(a) * 0.86], GOLD, 0.035, 1.5); }
  ctx.glowBatch.add(glow(WHITE, 1.6), STAR_FRAME, [x - 0.05, mid, 0], [0, Math.PI / 2, 0], [0.5, 0.5, 1]);
  for (const s of [-1, 1]) {
    const stem = (t: number): Pt => [s * (1.8 + t * (HALF - 1.9)), mid + 0.35 * Math.sin(t * 5) - t * t * 1.7];
    line(ctx, x, stem, 14, WHITE, 0.065, 1.6);
    for (let k = 1; k < 9; k++) {
      const p = stem(k / 9);
      for (const u of [-1, 1]) {
        const l = (1.25 - k * 0.075) * (u > 0 ? 1 : 0.72);
        const tip: Pt = [p[0] + s * l * 0.62, p[1] + u * l * 0.85];
        bar(ctx, x, p, tip, k % 2 ? WHITE : 0xc9a6ff, 0.05, 1.6);
        for (const f of [0.45, 0.72]) {
          const q: Pt = [p[0] + (tip[0] - p[0]) * f, p[1] + (tip[1] - p[1]) * f];
          bar(ctx, x, q, [q[0] + s * 0.34 * l, q[1] + u * 0.05], 0xc9a6ff, 0.035, 1.5);
          bar(ctx, x, q, [q[0] - s * 0.05, q[1] + u * 0.36 * l], WHITE, 0.035, 1.4);
        }
      }
    }
  }
  for (let k = 0; k < 8; k++) {
    const q = -HALF + 1.1 + k * 1.67;
    const len = 0.6 + ((k * 3) % 4) * 0.4;
    drop(ctx, x, hoop(q), q, len, VIOLET, 0.14);
    draw(ctx, k % 3 === 1 ? 'bell' : 'six', x, hoop(q) - len - 0.33, q, 0.34, k % 2 ? 0xc9a6ff : BLUE);
  }
}

/** Red, white and green bands, three wreaths and a crown of stars. */
export function garlandArch(ctx: Ctx, x: number, i: number) {
  frame(ctx, x, i, RED);
  const mid = 8.5;
  for (const s of [-1, 1]) {
    for (const [k, c] of [[0, RED], [1, RED], [2, WHITE], [3, GREEN], [4, GREEN]] as const) {
      const f = (t: number): Pt => [s * (0.9 + t * (HALF - 0.9)), mid + 0.1 - k * 0.17 - Math.sin(t * Math.PI) * 0.75 - t * 1.55 + (1 - t) * 0.12 * k];
      if (k % 2) { for (let n = 0; n <= 60; n++) { const p = f(n / 60); ctx.bulbs.dot([x, p[1], p[0]], c); } } else line(ctx, x, f, 18, c, 0.06, 1.7);
    }
    const wz = s * 2.35;
    const wy = mid - 0.55;
    for (const [q, c] of [[0.72, GREEN], [0.56, RED]] as const) ctx.glowBatch.add(glow(c, 1.7), ring, [x - 0.05, wy, wz], [0, Math.PI / 2, 0], [q, q, 1]);
    draw(ctx, 'star', x - 0.05, wy, wz, 0.34, GOLD);
  }
  for (const [q, c] of [[1.2, RED], [1.02, WHITE], [0.86, GREEN]] as const) ctx.glowBatch.add(glow(c, 1.7), ring, [x - 0.06, mid, 0], [0, Math.PI / 2, 0], [q, q, 1]);
  for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; ctx.bulbs.bulb([x, mid + Math.sin(a) * 1.1, Math.cos(a) * 1.1], k % 2 ? RED : GREEN, 1.1); }
  for (const s of [-1, 1]) ctx.glowBatch.add(glow(GOLD, 1.8), BELL_FRAME, [x - 0.08, mid - 0.05, s * 0.27], [0, Math.PI / 2, 0], [0.42, 0.5, 1]);
  draw(ctx, 'bow', x - 0.1, mid + 0.35, 0, 0.3, RED);
  for (let k = 0; k < 7; k++) { const a = Math.PI * (0.08 + (k / 6) * 0.84); ctx.glowBatch.add(glow(k % 2 ? WHITE : GOLD, 1.6), STAR_FRAME, [x - 0.05, mid + Math.sin(a) * 1.72, Math.cos(a) * 1.9], [0, Math.PI / 2, 0], [0.33, 0.33, 1]); }
  for (let k = 0; k < 8; k++) {
    const q = -HALF + 1.1 + k * 1.67;
    const len = 0.7 + ((k * 5) % 4) * 0.4;
    drop(ctx, x, hoop(q), q, len, k % 2 ? GREEN : WHITE, 0.14);
    draw(ctx, k % 2 ? 'star' : 'globe', x, hoop(q) - len - 0.3, q, 0.3, k % 2 ? GREEN : RED);
  }
}

/** Wires from arch to arch, hung with strings and neon drawings at every height a taxi can pass under. */
export function buildHangings(ctx: Ctx) {
  const moods = [[BLUE, VIOLET, BLUE, CYAN], [GREEN, WHITE, GREEN, AMBER], [PINK, VIOLET, PINK, AMBER], [WHITE, BLUE, CYAN, WHITE], [AMBER, PINK, GOLD, GREEN]];
  const xs = [...L.arches].sort((a, b) => b - a);
  let n = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const [a, b] = [xs[i], xs[i + 1]];
    const mood = moods[i % moods.length];
    for (const z of [-4.6, -1.9, 1.9, 4.6]) {
      const y = hoop(z) + 0.02;
      const pts = catenary(new THREE.Vector3(a, y, z), new THREE.Vector3(b, y, z), 0.3, 12);
      ctx.batch.add(M.metalDark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.012, 3), [0, 0, 0]);
      for (let x = a - 1.6 - r(); x > b + 1.4; x -= rr(1.5, 2.7)) {
        const t = (a - x) / (a - b);
        const top = y - 1.2 * t * (1 - t);
        const c = mood[Math.floor(r() * mood.length)];
        const room = top - 4.7; // clear of taxi roofs and tall hats
        if (n++ % 4 === 3) {
          const s = rr(0.3, 0.46);
          const len = rr(0.25, Math.max(0.3, room - s));
          drop(ctx, x, top, z, len, c, 0.24);
          draw(ctx, SHAPES[Math.floor(r() * SHAPES.length)], x, top - len - s, z, s, c, rr(-0.5, 0.5));
        } else drop(ctx, x, top, z, rr(room * 0.45, room), c);
      }
    }
    // the colour overhead falls on the snow and on whoever is walking under it
    const m = (a + b) / 2;
    ctx.pools.add(poolMat(mood[0], 0.16), PLANE, [m, 0.025, 0], [-Math.PI / 2, 0, 0], [(a - b) * 1.15, 13, 1]);
    ctx.lamps.push({ x: m, y: 5.6, z: 0, color: mood[0], power: 34, reach: 20, decay: 1.7 });
  }
}

/** Nets of tiny lights over the pavement railings, one colour to a length. */
export function railNet(ctx: Ctx, x: number, w: number, z: number, i: number) {
  const c = [GREEN, VIOLET, GOLD, BLUE, PINK][i % 5];
  ctx.bulbs.twinkle = 2;
  ctx.bulbs.string = (i * 0.37) % 1;
  for (let k = 0; k <= w / 0.2; k++) for (let j = 0; j < 4; j++) ctx.bulbs.dot([x + k * 0.2 + (j % 2) * 0.1, L.kerbH + 0.34 + j * 0.2 - Math.abs(Math.sin(k * 0.52)) * 0.06, z + (j % 2 ? 0.035 : -0.035)], c);
  ctx.bulbs.twinkle = 0;
}

/** A tent of warm strings from the top of the big tree out to the trees around it. */
export function buildTent(ctx: Ctx) {
  const hub = new THREE.Vector3(L.tree.x, L.kerbH + 7.6, L.tree.z);
  for (const t of ctx.trees) {
    const d = Math.hypot(t.x - hub.x, t.z - hub.z);
    if (t.big || d < 6 || d > 32 || t.z > -12) continue;
    for (const o of [-1, 1]) {
      const end = new THREE.Vector3(t.x + (o * (t.z - hub.z) * 1.5) / d, L.kerbH + t.h * 0.95, t.z - (o * (t.x - hub.x) * 1.5) / d);
      catenary(hub, end, 0.8 + d * 0.03, Math.round(d / 0.3)).slice(8).forEach((p) => ctx.bulbs.dot(p, GOLD));
    }
  }
}

