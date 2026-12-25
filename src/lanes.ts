import { Colliders } from './colliders';
import { groundY, L } from './layout';

type P = [number, number];
const C = 0.25; // cell size
const [X0, X1, Z0, Z1] = [L.xMin - 2, L.xMax + 2, L.zMin - 2, L.zMax + 2];
const W = Math.ceil((X1 - X0) / C);
const H = Math.ceil((Z1 - Z0) / C);

/** Where a person can stand: every solid thing, widened by half a body. */
export class Ground {
  private solid = new Uint8Array(W * H);
  constructor(col: Colliders, r = 0.29) {
    for (const b of col.boxes) {
      if (b.min.y > 1.6) continue;
      const [i0, i1] = [Math.max(0, Math.ceil((b.min.x - r - X0) / C)), Math.min(W - 1, (b.max.x + r - X0) / C)];
      const [j0, j1] = [Math.max(0, Math.ceil((b.min.z - r - Z0) / C)), Math.min(H - 1, (b.max.z + r - Z0) / C)];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) this.solid[i * H + j] = 1;
    }
  }
  /** Free, and not in the traffic. */
  footpath(x: number, z: number) { return this.free(x, z) && !carriageway(x, z); }
  free(x: number, z: number) {
    const [i, j] = [Math.round((x - X0) / C), Math.round((z - Z0) / C)];
    return i >= 0 && j >= 0 && i < W && j < H && !this.solid[i * H + j];
  }
}

/** The carriageway of Park Street itself, where only the crossings are for walking. */
const carriageway = (x: number, z: number) => Math.abs(z) < 6.2 && x < L.junctionX && groundY(x, z) === 0;

/** A closed walk: out along one line and back along another, bent around whatever stands in the way. */
export class Loop {
  pts: P[] = [];
  readonly step = 0.5;
  /** `busy` is how popular the walk is compared with the main street. */
  constructor(g: Ground, axis: 'x' | 'z', out: number, back: number, from: number, to: number, readonly busy = 1, exact = false) {
    const at = (u: number, v: number): P => (axis === 'x' ? [u, v] : [v, u]);
    const free = (u: number, v: number) => g.free(...at(u, v));
    // the ends cross from one line to the other where nothing blocks the way
    const [lo, hi] = [Math.min(out, back), Math.max(out, back)];
    const clear = (u0: number, dir: number) => {
      for (let u = u0; Math.abs(u - u0) < 16; u += dir * C) {
        let ok = true;
        for (let v = lo - 0.25; v <= hi + 0.25; v += 0.125) ok &&= free(u, v) && free(u + 0.25, v) && free(u - 0.25, v);
        if (ok) return u;
      }
      throw new Error(`no crossing near ${u0} on ${axis} ${out}/${back}`);
    };
    const [a, b] = exact ? [from, to] : [clear(from, 1), clear(to, -1)];
    const path = (u: number, v: number) => g.footpath(...at(u, v));
    const there = this.line(path, out, a, b);
    const home = this.line(path, back, a, b).reverse();
    const cross = (u: number, v0: number, v1: number) => {
      const n = Math.max(1, Math.round(Math.abs(v1 - v0) / this.step));
      return Array.from({ length: n - 1 }, (_, i): P => [u, v0 + ((v1 - v0) * (i + 1)) / n]);
    };
    const all = [...there, ...cross(b, there[there.length - 1][1], home[0][1]), ...home, ...cross(a, home[home.length - 1][1], there[0][1])];
    this.pts = all.map(([u, v]) => at(u, v));
  }

  /** Cheapest way along the line: stay near `base`, bend early, never cross anything solid. */
  private line(free: (u: number, v: number) => boolean, base: number, a: number, b: number): P[] {
    const n = Math.max(2, Math.round((b - a) / this.step) + 1);
    const K = 21;
    const off = (k: number) => (k - (K - 1) / 2) * 0.125 * 1.6;
    let cost = Array.from({ length: K }, (_, k) => Math.abs(off(k)) * 20);
    const came: number[][] = [];
    for (let i = 1; i < n; i++) {
      const u = a + ((b - a) * i) / (n - 1);
      const row: number[] = [];
      cost = Array.from({ length: K }, (_, k) => {
        let best = Infinity;
        for (let q = Math.max(0, k - 1); q <= Math.min(K - 1, k + 1); q++) {
          const c = cost[q] + Math.abs(q - k) * 0.25;
          if (c < best) { best = c; row[k] = q; }
        }
        const v = base + off(k);
        const shut = !free(u, v) || !free(u - 0.25, v);
        return best + Math.abs(off(k)) * 0.5 + (shut ? 1000 : 0) + (i === n - 1 ? Math.abs(off(k)) * 20 : 0);
      });
      came.push(row);
    }
    let k = cost.indexOf(Math.min(...cost));
    const out: P[] = [];
    for (let i = n - 1; i >= 0; i--) {
      out.push([a + ((b - a) * i) / (n - 1), base + off(k)]);
      if (i) k = came[i - 1][k];
    }
    out.reverse();
    // take the corners off, where there is room to
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n - 1; i++) {
      const v = (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4;
      if (free(out[i][0], v)) out[i][1] = v;
    }
    return out;
  }

  get length() { return this.pts.length * this.step; }
  /** Position and direction at a distance along the walk. */
  at(s: number) {
    const n = this.pts.length;
    const f = (((s / this.step) % n) + n) % n;
    const i = Math.floor(f);
    const t = f - i;
    const [p, q] = [this.pts[i], this.pts[(i + 1) % n]];
    const [e, g] = [this.pts[(i + n - 1) % n], this.pts[(i + 2) % n]];
    const [dx, dz] = [g[0] - e[0], g[1] - e[1]];
    const d = Math.hypot(dx, dz) || 1;
    return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, dx: dx / d, dz: dz / d };
  }
}

/** The crossings that really are free from footpath to footpath. */
function crossings(g: Ground) {
  return L.crossings.filter((c) => {
    for (let u = c - 1; u <= c + 1; u += 0.25) for (let z = -8; z <= 8; z += 0.25) if (!g.free(u, z)) {
      console.error(`[crowd] the crossing at ${c} is blocked at ${u}, ${z}`);
      return false;
    }
    return true;
  });
}

/** Everybody keeps to the footpaths and crosses Park Street only at the zebra crossings. */
export function walks(g: Ground): { loops: Loop[]; zebras: number[] } {
  const loops: Loop[] = [];
  const add = (...a: ['x' | 'z', number, number, number, number, number?, boolean?]) => {
    // one bad line must not stop the game
    try { loops.push(new Loop(g, ...a)); } catch (e) { console.error('[crowd]', e); }
  };
  const zebras = crossings(g);
  // out along the south footpath, over a crossing, and back along the north
  for (let i = 0; i + 1 < zebras.length; i++) add('x', -7.75, 7.8, zebras[i] + 0.55, zebras[i + 1] - 0.55, 1, true);
  add('x', 9.1, 7.8, -57, 226, 1.1);
  add('x', -7.75, -9.2, 160, 226);
  add('x', -7.75, -9.2, -57, 31);
  add('z', 231.2, 233.6, -13.5, 67); // Chowringhee pavement
  for (const s of L.streets) add('z', s.x - 3.6, s.x + 3.6, ...((s.side > 0 ? [12, s.end - 1.4] : [-(s.end - 1.4), -12]) as P), 0.8);
  add('x', -15.8, -13.2, 43.5, 77, 1.8); // Allen Park, either side of the gate
  add('x', -15.8, -13.2, 14.5, 27.5, 1.8);
  return { loops, zebras };
}

export interface Spot { x: number; z: number; look: [number, number, number]; kind: 'look' | 'photo' | 'chat' }
/** Places where people stop. The front of the big tree is left clear for the couple and the player's photo. */
export function spots(g: Ground): Spot[] {
  const list: Spot[] = [];
  const add = (x: number, z: number, look: [number, number, number], kind: Spot['kind'] = 'look') => { if (g.free(x, z)) list.push({ x, z, look, kind }); };
  const chat = (x: number, z: number, turn = 0) => {
    const [c, s] = [Math.cos(turn) * 0.46, Math.sin(turn) * 0.46];
    if (!g.free(x - c, z - s) || !g.free(x + c, z + s)) return;
    add(x - c, z - s, [x + c, 1.5, z + s], 'chat');
    add(x + c, z + s, [x - c, 1.5, z - s], 'chat');
  };
  const t = L.tree;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (0.86 + (i / 12) * 1.28);
    add(t.x + Math.cos(a) * 6.3, t.z + Math.sin(a) * 6.3, [t.x, i % 3 ? 6 : 9, t.z], i % 4 === 1 ? 'photo' : 'look');
  }
  for (const [x, z, sx, sz] of [[45, -29.5, 0, -1], [46.1, -29.4, 0, -1], [49.6, -29.5, 0, -1], [50.7, -29.5, 0, -1], [45.6, -21, 0, 1], [46.7, -21, 0, 1], [51, -21, 0, 1], [69.5, -25.5, 1, 0], [69.5, -26.7, 1, 0]]) add(x, z, [x + sx * 1.6, 1, z + sz * 1.6]);
  for (const x of [16.8, 18.2, 19.7, 21.2]) add(x, -18.1, [19, 1.6, -21], x === 19.7 ? 'photo' : 'look');
  for (let i = 0; i < 8; i++) add(53.5 + i * 1.8, -33.4 + (i % 2) * 0.7, [60, 2.4, -47], i === 3 ? 'photo' : 'look');
  for (const [x, z] of [[-35.5, -15.5], [-31, -16.5], [-29.6, -14.6]]) add(x, z, [-33, 7, -30], x === -31 ? 'photo' : 'look');
  chat(65, -18.5, 0.5); chat(25, -27.5, 1.2); chat(-38, -13.5, 0.4); chat(74, -20, 1);
  // shop windows and doorways on both sides of the street
  for (let x = -54, i = 0; x < 224; x += 6.5, i++) {
    if (i % 3 === 2) chat(x, 9.75);
    else add(x, 9.95, [x + 0.3, 1.4, 12.5]);
    if (i % 2 && (x < 30 || x > 158)) add(x + 2, -9.9, [x + 2, 1.4, -12.5]);
  }
  add(192.8, 11.3, [195.5, 3, 12.6], 'photo'); add(198.4, 11.4, [195.5, 3, 12.6]);
  for (const [x, z, k] of [[231, 9.5, 0], [231, -12, 1], [230.6, 40, 0]]) if (k) chat(x, z, 1.5); else chat(x, z, 1.2);
  return list;
}

/** A line outside a restaurant. `out` points from the wall to the street, `along` from the door down the line. */
export interface QueueSpec { name: string; door: P; out: P; along: P; first: number; n: number; gap: number; depth: number }
export const QUEUES: QueueSpec[] = [
  { name: "Nolen's", door: [151.4, -10.5], out: [0, 1], along: [1, 0], first: 0.95, n: 6, gap: 0.66, depth: 0.5 },
  { name: 'Lal Charki', door: [145, 10.5], out: [0, -1], along: [1, 0], first: 1.1, n: 6, gap: 0.8, depth: 0.5 },
  { name: 'The Firefly Room', door: [183, 10.5], out: [0, -1], along: [1, 0], first: 0.95, n: 5, gap: 0.62, depth: 0.5 },
  { name: 'Kahwa & Co.', door: [109.4, 10.5], out: [0, -1], along: [1, 0], first: 0.95, n: 5, gap: 0.62, depth: 0.5 },
  { name: 'The Marmalade Cat', door: [137, -28.6], out: [-1, 0], along: [0, 1], first: 3.2, n: 4, gap: 0.62, depth: 1.9 },
  { name: 'Cafe Marimba', door: [127, 35], out: [-1, 0], along: [0, 1], first: 0.95, n: 6, gap: 0.62, depth: 0.5 },
];
export const slot = (q: QueueSpec, i: number): P => {
  const d = q.first + i * 0.78;
  return [q.door[0] + q.along[0] * d + q.out[0] * q.gap, q.door[1] + q.along[1] * d + q.out[1] * q.gap];
};
