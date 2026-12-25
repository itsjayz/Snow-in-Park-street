import * as THREE from 'three';
import { BOX, PLANE, CYL, SPHERE, Batch } from './batch';
import { Ctx } from './ctx';
import { M, std, awningMat, litLeaf, signMat } from './materials';
import { poolMat } from './buildings';
import { rand, range, pick } from './rng';
import { L, groundY } from './layout';
import { LUMPS } from './shapes';
import { GOLD } from './street';
import { treeCurtain } from './festival';

const UP = new THREE.Vector3(0, 1, 0);
function limb(b: Batch, mat: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number) {
  const d = c.clone().sub(a);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), 8);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
  b.addMatrix(mat, g, new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}

export interface TreeOpts { h?: number; spread?: number; wrap?: number; cascade?: number[]; hang?: number[]; strands?: number; lit?: number }

/** Broad street tree: forked trunk, clumped canopy carrying snow, bulbs round the trunk, optional light curtain. */
export function tree(ctx: Ctx, x: number, z: number, o: TreeOpts = {}) {
  const h = o.h ?? range(4.2, 5.2);
  const s = o.spread ?? range(1.9, 2.5);
  ctx.trees.push({ x, z, h, s });
  const y0 = L.kerbH;
  const top = new THREE.Vector3(x + range(-0.25, 0.25), y0 + h * 0.62, z + range(-0.25, 0.25));
  const root = new THREE.Vector3(x, y0, z);
  limb(ctx.batch, M.trunk, root, top, 0.27, 0.17);
  ctx.batch.add(M.snow, LUMPS[0], [x, y0, z], [0, rand() * 6, 0], [0.85, 0.16, 0.75]);
  const n = 6;
  const lit = o.lit ?? (o.cascade ?? o.hang)?.[0];
  const leaf = lit === undefined ? M.leaf : litLeaf(lit);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + range(-0.2, 0.2);
    const r = s * range(0.55, 0.75);
    const c = new THREE.Vector3(x + Math.cos(a) * r, y0 + h + range(-0.25, 0.45), z + Math.sin(a) * r);
    limb(ctx.batch, M.trunk, top, c, 0.13, 0.05);
    // each bough is a spray of smaller clumps, so the edge breaks up like leaves
    for (let k = 0; k < 4; k++) {
      const q = k ? s * 0.3 : 0;
      const e = a + k * 2.1;
      clump(ctx, new THREE.Vector3(c.x + Math.cos(e) * q, c.y + (k ? range(-0.2, 0.3) : 0.1), c.z + Math.sin(e) * q), s * (k ? range(0.2, 0.3) : 0.38), i + k, leaf);
    }
  }
  for (let k = 0; k < 6; k++) clump(ctx, new THREE.Vector3(x + range(-0.45, 0.45) * s, y0 + h + s * range(0.3, 0.6), z + range(-0.45, 0.45) * s), s * range(0.3, 0.42), k, leaf);
  const wrap = o.wrap ?? GOLD;
  for (let y = 0.25; y < h * 0.62; y += 0.035) {
    const t = y / (h * 0.62);
    const rr = 0.31 - t * 0.09;
    ctx.bulbs.dot([x + (top.x - x) * t + Math.cos(y * 11) * rr, y0 + y, z + (top.z - z) * t + Math.sin(y * 11) * rr], wrap);
  }
  if (o.cascade) for (let i = 0; i < (o.strands ?? 22) * 3; i++) rand(); // keeps the rest of the street as it was
  const hang = o.cascade ?? o.hang;
  if (hang) treeCurtain(ctx, x, z, h, s, hang, Math.round((o.strands ?? 24) * 1.6));
  ctx.colliders.addCentered(x, z, 0.3, 0.3, 3);
}
function clump(ctx: Ctx, c: THREE.Vector3, k: number, i: number, leaf: THREE.Material) {
  const ry = rand() * 6;
  ctx.batch.add(leaf, LUMPS[i % 4], [c.x, c.y, c.z], [0, ry, 0], [k, k * 0.8, k]);
  ctx.batch.add(M.snow, LUMPS[i % 4], [c.x, c.y + k * 0.36, c.z], [0, ry, 0], [k * 0.88, k * 0.56, k * 0.88]);
}

/** White-roofed festive stall. Local +z is the customer side. */
export function stall(ctx: Ctx, x: number, z: number, rot: number, kind: 'food' | 'gifts' | 'books') {
  const b = ctx.batch;
  const base = new THREE.Matrix4().makeRotationY(rot).setPosition(x, L.kerbH, z);
  b.base.copy(base);
  const W = 3;
  const cloth = pick([0xb8322f, 0x24507a, 0x2b6a4b, 0x7a2f63]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(M.frame, CYL, [sx * (W / 2 - 0.08), 1.2, sz * 0.72], [0, 0, 0], [0.035, 2.4, 0.035]);
  // peaked canopy, snow on both slopes, striped valance
  for (const s of [-1, 1]) {
    b.add(M.canopy, BOX, [0, 2.62, s * 0.45], [s * 0.42, 0, 0], [W + 0.3, 0.04, 1.02]);
    b.add(M.snow, BOX, [0, 2.7, s * 0.43], [s * 0.42, 0, 0], [W + 0.2, 0.1, 0.94]);
    b.add(awningMat('#c8323a', '#fff6e5'), PLANE, [0, 2.29, s * 0.92], [0, 0, 0], [W + 0.3, 0.26, 1]);
  }
  for (let k = 0; k < 5; k++) b.add(M.snow, LUMPS[k % 4], [-1.3 + k * 0.65, 2.84, 0], [0, k, 0], [0.42, 0.13, 0.3]);
  b.add(std(cloth, 0.85), BOX, [0, 0.45, 0.3], [0, 0, 0], [W - 0.2, 0.9, 0.72]);
  b.add(M.wood, BOX, [0, 0.92, 0.32], [0, 0, 0], [W - 0.1, 0.06, 0.86]);
  b.add(std(cloth, 0.85), BOX, [0, 1.5, -0.74], [0, 0, 0], [W - 0.15, 1.6, 0.04]);
  const goods = { food: [0xd98a3a, 0xc55a2a, 0xf0c070, 0x8f3a20], gifts: [0xe65a55, 0xffc451, 0x3fa06a, 0x547dff, 0xcf559e], books: [0x2f5fa8, 0xa83a3a, 0xe0b050, 0x2f7a52] }[kind];
  for (let i = 0; i < 26; i++) {
    const gx = -1.3 + (i % 13) * 0.215;
    const gz = 0.12 + Math.floor(i / 13) * 0.3;
    const m = std(goods[i % goods.length], 0.45);
    if (kind === 'books') b.add(m, BOX, [gx, 1.0 + rand() * 0.05, gz], [0, range(-0.2, 0.2), 0], [0.16, 0.1 + rand() * 0.12, 0.22]);
    else if (kind === 'gifts') b.add(m, SPHERE, [gx, 1.05, gz], [0, 0, 0], [0.095, 0.095, 0.095]);
    else b.add(m, SPHERE, [gx, 0.99, gz], [0, 0, 0], [0.09, 0.06, 0.09]);
  }
  if (kind === 'food') {
    b.add(M.metalDark, new THREE.CylinderGeometry(0.34, 0.2, 0.16, 18), [0.9, 1.04, 0.28]);
    b.add(M.chrome, CYL, [-0.95, 1.14, 0.1], [0, 0, 0], [0.16, 0.36, 0.16]);
  }
  if (kind === 'gifts') for (let i = 0; i < 9; i++) ctx.bulbs.bulb([-1.25 + i * 0.31, 2.0 + (i % 2) * 0.12, 0.6], goods[i % 5], 1.3, base);
  for (let i = 0; i < 20; i++) ctx.bulbs.dot([-W / 2 + i * 0.158, 2.17 - Math.abs(Math.sin(i * 0.63)) * 0.07, 0.95], 0xffd58a, base);
  ctx.bulbs.bulb([0, 2.1, 0.1], 0xffd9a0, 1.7, base);
  ctx.pools.base.copy(base);
  ctx.pools.add(poolMat(0xffa860, 0.55), PLANE, [0, 0.03, 1.1], [-Math.PI / 2, 0, 0], [5, 4, 1]);
  ctx.pools.add(poolMat(0xffb870, 0.4), PLANE, [0, 1.45, -0.71], [0, 0, 0], [3.4, 2.2, 1]);
  ctx.pools.base.identity();
  b.base.identity();
  const turned = Math.abs(Math.sin(rot)) > 0.7;
  const hx = turned ? 0.8 : W / 2;
  const hz = turned ? W / 2 : 0.8;
  ctx.colliders.addCentered(x, z, hx, hz, 2.8);
  ctx.shelters.push({ minX: x - hx - 0.1, maxX: x + hx + 0.1, minZ: z - hz - 0.1, maxZ: z + hz + 0.1, y: 2.6 });
}

export function parkBench(ctx: Ctx, x: number, z: number, rot: number) {
  const b = ctx.batch;
  b.base.makeRotationY(rot).setPosition(x, L.kerbH, z);
  for (let i = 0; i < 3; i++) b.add(M.wood, BOX, [0, 0.46, -0.16 + i * 0.17], [0, 0, 0], [1.8, 0.05, 0.14]);
  for (let i = 0; i < 2; i++) b.add(M.wood, BOX, [0, 0.68 + i * 0.2, -0.27 - i * 0.04], [-0.18, 0, 0], [1.8, 0.14, 0.05]);
  for (const s of [-0.8, 0.8]) b.add(M.metalDark, BOX, [s, 0.23, 0], [0, 0, 0], [0.06, 0.46, 0.44]);
  b.add(M.snow, LUMPS[1], [0.4, 0.49, 0], [0, 0, 0], [0.45, 0.07, 0.2]);
  b.add(M.snow, BOX, [0, 0.98, -0.32], [0, 0, 0], [1.76, 0.05, 0.08]);
  b.base.identity();
  const t = Math.abs(Math.sin(rot)) > 0.7;
  ctx.colliders.addCentered(x, z, t ? 0.35 : 0.9, t ? 0.9 : 0.35, 1);
}

export function snowmound(ctx: Ctx, x: number, z: number, r: number, h: number) {
  rand(); // keeps the rest of the street as it was
  ctx.drifts.add(x, groundY(x, z) - 0.03, z, rand() * 6, r, h, r * range(0.6, 1));
}

/** Yellow police barricades, closing a street to walkers. Runs along x, or along z when `across`. */
export function barricade(ctx: Ctx, x0: number, x1: number, z: number, across: boolean) {
  const len = across ? 23 : x1 - x0;
  const n = Math.max(1, Math.round(len / 2.2));
  const w = len / n;
  const paint = [std(0xf0c22e, 0.5), M.frame];
  for (let i = 0; i < n; i++) {
    const o = -len / 2 + w * (i + 0.5);
    const cx = across ? x0 : (x0 + x1) / 2 + o;
    const cz = across ? z + o : z;
    ctx.batch.base.makeRotationY(across ? Math.PI / 2 : 0).setPosition(cx, groundY(cx, cz), cz);
    const m = paint[i % 2];
    for (const y of [0.25, 1.1]) ctx.batch.add(m, CYL, [0, y, 0], [0, 0, Math.PI / 2], [0.035, w - 0.12, 0.035]);
    for (let k = 0; k <= 8; k++) ctx.batch.add(m, CYL, [-w / 2 + 0.06 + ((w - 0.12) * k) / 8, 0.67, 0], [0, 0, 0], [k % 8 ? 0.016 : 0.035, k % 8 ? 0.85 : 1.15, k % 8 ? 0.016 : 0.035]);
    ctx.batch.add(M.snow, BOX, [0, 1.15, 0], [0, 0, 0], [w - 0.14, 0.05, 0.08]);
    for (const s of [-1, 1]) ctx.batch.add(m, BOX, [s * (w / 2 - 0.15), 0.04, 0], [0, 0, 0], [0.06, 0.05, 0.7]);
  }
  ctx.batch.base.identity();
  if (across) ctx.colliders.add(x0 - 0.2, x0 + 0.2, z - len / 2, z + len / 2, 0, 1.2);
  else ctx.colliders.add(x0, x1, z - 0.2, z + 0.2, 0, 1.2);
}

/** Blue enamel street name on two posts, readable from both directions along Park Street. */
export function plate(ctx: Ctx, name: string, x: number, z: number, sub = '') {
  const w = 2.3;
  const y = L.kerbH;
  for (const s of [-1, 1]) ctx.batch.add(M.metalDark, CYL, [x, y + 1.25, z + s * (w / 2 - 0.1)], [0, 0, 0], [0.035, 2.5, 0.035]);
  ctx.batch.add(M.metalDark, BOX, [x, y + 2.3, z], [0, 0, 0], [0.06, 0.62, w + 0.06]);
  ctx.batch.add(M.snow, BOX, [x, y + 2.64, z], [0, 0, 0], [0.1, 0.08, w]);
  const mat = signMat(name, sub, '#17418f', '#ffffff', w / 0.56);
  mat.emissiveIntensity = 0.8;
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(PLANE, mat);
    f.scale.set(w, 0.56, 1);
    f.position.set(x + s * 0.035, y + 2.3, z);
    f.rotation.y = (s * Math.PI) / 2;
    ctx.root.add(f);
  }
  for (const s of [-1, 1]) ctx.colliders.addCentered(x, z + s * (w / 2 - 0.1), 0.06, 0.06, 2.6);
}
