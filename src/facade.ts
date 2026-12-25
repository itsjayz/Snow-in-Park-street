import * as THREE from 'three';
import { BOX, PLANE, CYL, SPHERE } from './batch';
import { Ctx } from './ctx';
import { M, floodlit as wallMat, floodTrim, interiorMat, std, glow, signMat } from './materials';
import { poolMat, footprint } from './buildings';
import { ShopKind } from './textures';
import { rand } from './rng';
import { L } from './layout';

/** Placement of a façade: origin at the middle of its foot, local +z towards the viewer. */
export const place = (x: number, z: number, rot: number, y = L.kerbH) => new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
export const child = (m: THREE.Matrix4, x: number, z: number, rot = 0) => m.clone().multiply(new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z));
export function use(ctx: Ctx, m: THREE.Matrix4) {
  for (const b of [ctx.batch, ctx.glowBatch, ctx.pools]) b.base.copy(m);
}
export function done(ctx: Ctx) {
  for (const b of [ctx.batch, ctx.glowBatch, ctx.pools]) b.base.identity();
}
/** Collider from a box in local coordinates. */
export function solid(ctx: Ctx, m: THREE.Matrix4, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
  const b = new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 0.1, z1)).applyMatrix4(m);
  ctx.colliders.add(b.min.x, b.max.x, b.min.z, b.max.z, y0, y1);
}
export function lampAt(ctx: Ctx, m: THREE.Matrix4, x: number, y: number, z: number, color: number, power: number, reach: number) {
  const p = new THREE.Vector3(x, y, z).applyMatrix4(m);
  ctx.lamps.push({ x: p.x, y: p.y, z: p.z, color, power, reach, decay: 1.6 });
}
/** A lit signboard on a dark backing. */
export function board(ctx: Ctx, m: THREE.Matrix4, text: string, sub: string, bg: string, fg: string, x: number, y: number, z: number, w: number, h: number, ry = 0) {
  const s = new THREE.Mesh(PLANE, signMat(text, sub, bg, fg, w / h));
  s.scale.set(w, h, 1);
  s.position.set(x + Math.sin(ry) * 0.07, y, z + Math.cos(ry) * 0.07);
  s.rotation.y = ry;
  s.applyMatrix4(m);
  ctx.root.add(s);
  use(ctx, m);
  ctx.batch.add(M.metalDark, BOX, [x, y, z], [0, ry, 0], [w + 0.12, h + 0.12, 0.1]);
}

const HALF_DISC = new THREE.CircleGeometry(1, 20, 0, Math.PI);
const HALF_RING = new THREE.RingGeometry(0.86, 1.16, 20, 1, 0, Math.PI);
const OVAL = new THREE.TorusGeometry(0.42, 0.09, 6, 20);

export interface Look {
  wall: number; // plaster
  trim: number; // bands, hoods and pilasters
  frame?: number;
  floors: number;
  gf?: number;
  fh?: number;
  step?: number; // window spacing
  arch?: 'all' | 'top'; // round-headed windows
  pilaster?: number; // a pilaster every n windows
  ovals?: boolean; // oval lights in the pilasters
  shutters?: boolean;
  ground: 'shops' | 'arcade' | 'plain';
  shop?: ShopKind;
  lit?: number;
  bulbs?: number[];
}
export const heightOf = (o: Look) => (o.gf ?? 4.4) + (o.fh ?? 3.4) * o.floors;

/** One dressed window, on the current base. */
function windowAt(ctx: Ctx, m: THREE.Matrix4, x: number, y: number, o: Look, round: boolean, w = 1.15, h = 1.85) {
  use(ctx, m);
  const b = ctx.batch;
  const trim = floodTrim(o.trim);
  const frame = std(o.frame ?? 0xf0e9da, 0.6);
  const pane = rand() < (o.lit ?? 0.45) ? M.windowLit : M.windowDark;
  b.add(pane, PLANE, [x, y + h / 2, 0.03], [0, 0, 0], [w, h, 1]);
  for (const s of [-1, 1]) b.add(frame, BOX, [x + s * (w / 2 + 0.05), y + h / 2, 0.07], [0, 0, 0], [0.12, h + 0.1, 0.14]);
  if (round) {
    b.add(pane, HALF_DISC, [x, y + h, 0.03], [0, 0, 0], [w / 2, w / 2, 1]);
    b.add(trim, HALF_RING, [x, y + h, 0.1], [0, 0, 0], [w * 0.6, w * 0.6, 1]);
  } else {
    b.add(trim, BOX, [x, y + h + 0.16, 0.16], [0, 0, 0], [w + 0.5, 0.16, 0.32]);
    b.add(M.snow, BOX, [x, y + h + 0.28, 0.17], [0, 0, 0], [w + 0.44, 0.08, 0.3]);
  }
  b.add(trim, BOX, [x, y - 0.06, 0.15], [0, 0, 0], [w + 0.36, 0.13, 0.3]);
  b.add(M.snow, BOX, [x, y + 0.04, 0.16], [0, 0, 0], [w + 0.3, 0.08, 0.26]);
  if (o.shutters) for (const s of [-1, 1]) b.add(M.shutter, BOX, [x + s * (w / 2 + 0.26), y + h / 2, 0.24], [0, -s * 0.5, 0], [0.52, h, 0.05]);
}

/** Dress a flat wall `W` wide: windows, bands with settled snow, pilasters, ground floor, parapet. */
export function face(ctx: Ctx, m: THREE.Matrix4, W: number, o: Look) {
  const gf = o.gf ?? 4.4;
  const fh = o.fh ?? 3.4;
  const H = heightOf(o);
  const n = Math.max(1, Math.round(W / (o.step ?? 2.7)));
  const X = (i: number) => -W / 2 + (W * i) / n;
  const trim = floodTrim(o.trim);
  const b = ctx.batch;
  for (let f = 0; f < o.floors; f++) for (let i = 0; i < n; i++) windowAt(ctx, m, X(i + 0.5), gf + f * fh + 0.75, o, o.arch === 'all' || (o.arch === 'top' && f === o.floors - 1));
  use(ctx, m);
  for (let f = 0; f <= o.floors; f++) {
    const big = f === 0 || f === o.floors;
    const y = gf + f * fh;
    b.add(trim, BOX, [0, y, big ? 0.22 : 0.12], [0, 0, 0], [W, big ? 0.34 : 0.2, big ? 0.5 : 0.26]);
    b.add(M.snow, BOX, [0, y + (big ? 0.23 : 0.14), big ? 0.24 : 0.13], [0, 0, 0], [W - 0.04, 0.11, big ? 0.46 : 0.22]);
  }
  if (o.pilaster) for (let i = 0; i <= n; i += o.pilaster) {
    const x = THREE.MathUtils.clamp(X(i), -W / 2 + 0.42, W / 2 - 0.42);
    b.add(trim, BOX, [x, (H + gf) / 2, 0.09], [0, 0, 0], [0.84, H - gf, 0.2]);
    for (let y = gf + 0.5; y < H - 0.2; y += 0.56) b.add(trim, BOX, [x, y, 0.13], [0, 0, 0], [0.98, 0.34, 0.24]);
    if (o.ovals) {
      b.add(M.windowDark, SPHERE, [x, H - 1.5, 0.2], [0, 0, 0], [0.34, 0.5, 0.1]);
      b.add(M.frame, OVAL, [x, H - 1.5, 0.26], [0, 0, 0], [0.9, 1.3, 1]);
    }
  }
  // ground floor
  if (o.ground !== 'plain') {
    const k = Math.max(1, Math.round(W / 4.4));
    const w = W / k;
    for (let i = 0; i < k; i++) {
      const x = -W / 2 + w * (i + 0.5);
      const ow = w - 1.1;
      const h = o.ground === 'arcade' ? gf - 1.1 - ow / 4 : gf - 1.05;
      const mat = interiorMat(o.shop ?? 'dining', 1);
      b.add(mat, PLANE, [x, h / 2 + 0.2, 0.04], [0, 0, 0], [ow, h, 1]);
      if (o.ground === 'arcade') {
        b.add(M.windowLit, HALF_DISC, [x, h + 0.2, 0.04], [0, 0, 0], [ow / 2, ow / 4, 1]);
        b.add(trim, HALF_RING, [x, h + 0.2, 0.16], [0, 0, 0], [ow * 0.52, ow * 0.27, 1]);
      }
      b.add(M.mullion, BOX, [x, 0.12, 0.1], [0, 0, 0], [ow, 0.24, 0.16]);
      for (const s of [-1, 0, 1]) b.add(M.mullion, BOX, [x + (s * ow) / 2, h / 2 + 0.2, 0.08], [0, 0, 0], [0.08, h, 0.1]);
    }
    for (let i = 0; i <= k; i++) {
      const x = THREE.MathUtils.clamp(-W / 2 + w * i, -W / 2 + 0.5, W / 2 - 0.5);
      for (let y = 0.3; y < gf - 0.3; y += 0.6) b.add(floodTrim(o.wall), BOX, [x, y, 0.12], [0, 0, 0], [1, 0.54, 0.28]);
    }
    ctx.pools.add(poolMat(0xffa860, 0.45), PLANE, [0, 0.02, 1.9], [-Math.PI / 2, 0, 0], [W * 1.05, 4.6, 1]);
  }
  // balustrade
  b.add(trim, BOX, [0, H + 1.0, 0.05], [0, 0, 0], [W, 0.16, 0.3]);
  b.add(M.snow, BOX, [0, H + 1.12, 0.05], [0, 0, 0], [W, 0.12, 0.34]);
  for (let x = -W / 2 + 0.2; x < W / 2; x += 0.42) b.add(trim, CYL, [x, H + 0.55, 0.05], [0, 0, 0], [0.08, 0.8, 0.08]);
  if (o.bulbs) for (let x = -W / 2 + 0.2, i = 0; x < W / 2; x += 0.42, i++) ctx.bulbs.bulb([x, H + 1.28, 0.16], o.bulbs[i % o.bulbs.length], 1, m);
  done(ctx);
}

export interface BlockSpec { W: number; D: number; corner?: 1 | -1; r?: number; look: Look; flankLook?: Partial<Look>; dome?: number }
/** A corner building: a dressed front, a dressed side along the side street, and a rounded corner between them. */
export function cornerBlock(ctx: Ctx, m: THREE.Matrix4, s: BlockSpec) {
  const { W, D, look: o } = s;
  const c = s.corner ?? 0;
  const r = c ? (s.r ?? 3) : 0;
  const H = heightOf(o);
  const gf = o.gf ?? 4.4;
  const fh = o.fh ?? 3.4;
  const wall = wallMat(o.wall);
  const trim = floodTrim(o.trim);
  const b = ctx.batch;
  use(ctx, m);
  // the body, leaving the rounded corner free
  b.add(wall, BOX, [(-c * r) / 2, H / 2, -D / 2], [0, 0, 0], [W - r, H, D]);
  b.add(M.snow, BOX, [(-c * r) / 2, H + 0.1, -D / 2], [0, 0, 0], [W - r - 0.3, 0.2, D - 0.4]);
  if (c) {
    b.add(wall, BOX, [c * (W / 2 - r / 2), H / 2, -D / 2 - r / 2], [0, 0, 0], [r, H, D - r]);
    b.add(M.snow, BOX, [c * (W / 2 - r / 2), H + 0.1, -D / 2 - r / 2], [0, 0, 0], [r, 0.2, D - r - 0.3]);
    const cx = c * (W / 2 - r);
    b.add(wall, new THREE.CylinderGeometry(r, r, H, 36), [cx, H / 2, -r]);
    for (let f = 0; f <= o.floors; f++) {
      const big = f === 0 || f === o.floors;
      b.add(trim, new THREE.CylinderGeometry(r + (big ? 0.46 : 0.26), r + (big ? 0.36 : 0.22), big ? 0.34 : 0.2, 36), [cx, gf + f * fh, -r]);
      b.add(M.snow, new THREE.CylinderGeometry(r + (big ? 0.42 : 0.22), r + (big ? 0.42 : 0.22), 0.1, 36), [cx, gf + f * fh + (big ? 0.23 : 0.14), -r]);
    }
    b.add(trim, new THREE.CylinderGeometry(r + 0.1, r + 0.1, 0.9, 36), [cx, H + 0.6, -r]);
    b.add(M.snow, new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.14, 36), [cx, H + 1.1, -r]);
    const k = Math.max(2, Math.round((r * Math.PI) / 2 / 2.2));
    for (let i = 0; i < k; i++) {
      const t = ((i + 0.5) / k) * (Math.PI / 2);
      const wm = child(m, cx + c * Math.sin(t) * r, -r + Math.cos(t) * r, c * t);
      for (let f = 0; f < o.floors; f++) windowAt(ctx, wm, 0, gf + f * fh + 0.75, o, o.arch === 'all' || (o.arch === 'top' && f === o.floors - 1), 1.05);
      if (o.ground !== 'plain') {
        use(ctx, wm);
        b.add(interiorMat(o.shop ?? 'dining', 1), PLANE, [0, 1.75, 0.1], [0, 0, 0], [(r * Math.PI) / 2 / k - 0.35, 2.9, 1]);
        b.add(M.mullion, BOX, [0, 0.18, 0.1], [0, 0, 0], [(r * Math.PI) / 2 / k - 0.3, 0.3, 0.14]);
      }
      if (o.bulbs) ctx.bulbs.bulb([0, H + 1.28, 0.1], o.bulbs[i % o.bulbs.length], 1, wm);
    }
    face(ctx, child(m, (c * W) / 2, -(D + r) / 2, (c * Math.PI) / 2), D - r, { ...o, ...s.flankLook });
    face(ctx, child(m, (-c * r) / 2, 0), W - r, o);
    solid(ctx, m, Math.min(cx, cx + c * r), Math.max(cx, cx + c * r), -D, -r * 0.55, 0, H);
    solid(ctx, m, cx - r * 0.72, cx + r * 0.72, -r, -r * 0.28, 0, H);
  } else face(ctx, m, W, o);
  solid(ctx, m, c > 0 ? -W / 2 : -W / 2 + r, c > 0 ? W / 2 - r : W / 2, -D, 0, 0, H);
  footprint(ctx, m, W, D, true);
  done(ctx);
}

/** A ribbed dome on a drum, snow on its crown and a gilt finial. */
export function dome(ctx: Ctx, m: THREE.Matrix4, x: number, y: number, z: number, r: number, color: number, windows = true) {
  use(ctx, m);
  const b = ctx.batch;
  const mat = std(color, 0.55);
  const stone = std(0xf3ead6, 0.7);
  b.add(stone, new THREE.CylinderGeometry(r * 0.92, r, r * 1.1, 20), [x, y + r * 0.55, z]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    if (windows) b.add(M.windowLit, PLANE, [x + Math.sin(a) * r * 0.99, y + r * 0.55, z + Math.cos(a) * r * 0.99], [0, a, 0], [r * 0.34, r * 0.72, 1]);
    b.add(stone, CYL, [x + Math.sin(a + 0.39) * r, y + r * 0.55, z + Math.cos(a + 0.39) * r], [0, 0, 0], [r * 0.09, r * 1.1, r * 0.09]);
  }
  b.add(stone, new THREE.CylinderGeometry(r * 1.15, r * 1.08, r * 0.16, 24), [x, y + r * 1.16, z]);
  b.add(mat, new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [x, y + r * 1.2, z], [0, 0, 0], [1, 1.12, 1]);
  b.add(M.snow, new THREE.SphereGeometry(r * 1.03, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.27), [x, y + r * 1.2, z], [0, 0, 0], [1, 1.12, 1]);
  b.add(std(0xe0b04a, 0.3, 0.8), new THREE.ConeGeometry(r * 0.09, r * 0.9, 8), [x, y + r * 2.7, z]);
  ctx.glowBatch.add(glow(0xffc451, 1.6), SPHERE, [x, y + r * 3.2, z], [0, 0, 0], [0.1, 0.1, 0.1]);
  done(ctx);
}

/** A restaurant's lit double door, standing just proud of the wall. */
export function doorway(ctx: Ctx, m: THREE.Matrix4) {
  use(ctx, m);
  const b = ctx.batch;
  b.add(M.wood, BOX, [0, 1.36, 0.14], [0, 0, 0], [1.7, 2.72, 0.24]);
  for (const s of [-1, 1]) {
    b.add(M.windowLit, PLANE, [s * 0.37, 1.5, 0.27], [0, 0, 0], [0.56, 1.7, 1]);
    b.add(M.wood, BOX, [s * 0.37, 1.5, 0.275], [0, 0, 0], [0.04, 1.7, 0.02]);
    b.add(M.chrome, CYL, [s * 0.07, 1.15, 0.31], [0, 0, 0], [0.018, 0.42, 0.018]);
    b.add(M.frame, BOX, [s * 0.89, 1.4, 0.18], [0, 0, 0], [0.1, 2.8, 0.34]);
  }
  b.add(M.frame, BOX, [0, 2.82, 0.2], [0, 0, 0], [2, 0.16, 0.44]);
  b.add(M.snow, BOX, [0, 2.93, 0.21], [0, 0, 0], [1.94, 0.09, 0.4]);
  ctx.pools.add(poolMat(0xffb870, 0.4), PLANE, [0, 0.03, 1.1], [-Math.PI / 2, 0, 0], [3.4, 2.6, 1]);
  done(ctx);
}
