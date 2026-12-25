import * as THREE from 'three';
import { BOX, PLANE, CYL, SPHERE } from './batch';
import { Ctx } from './ctx';
import { M, std, glow, wallMat } from './materials';
import { poolMat } from './buildings';
import { backdropTexture, signTexture } from './textures';
import { rand, range } from './rng';
import { L } from './layout';
import { GOLD } from './street';
import { STAR_FRAME, STAR_SOLID, BELL_FRAME, LUMPS } from './shapes';
import { tree, stall, parkBench, snowmound } from './props';
import { catenary } from './bulbs';

const Y = L.kerbH;

export function buildPark(ctx: Ctx) {
  fence(ctx);
  gate(ctx);
  bigTree(ctx);
  nativity(ctx);
  stage(ctx);
  // food and gift stalls along the cross path
  stall(ctx, 45.5, -31, 0, 'food');
  stall(ctx, 50, -31, 0, 'food');
  stall(ctx, 46, -19.5, Math.PI, 'gifts');
  stall(ctx, 51, -19.5, Math.PI, 'food');
  stall(ctx, 71, -26, -Math.PI / 2, 'food');
  for (const [x, z, r] of [[30.2, -21, Math.PI / 2], [30.2, -26, Math.PI / 2], [43.4, -25, -Math.PI / 2], [25, -31, 0], [58, -21, Math.PI]] as const) parkBench(ctx, x, z, r);

  // trees hung with curtains of light, coloured by area as in the Allen Park footage
  const W = [0xfff0d0];
  const R = [0xff3b30, 0xff5a40];
  const P = [0x8a4bff, 0xcf559e];
  const B = [0x547dff, 0x6fd0ff];
  const G = [0x35d06a, 0x9cf0a0];
  const list: [number, number, number[], number][] = [
    [27, -15, W, 2.9], [47, -14.5, R, 2.8], [15.5, -28, P, 3], [26, -36, R, 3.2], [36, -37, P, 3.2],
    [47, -39, W, 3], [70, -36, B, 3], [75, -18, G, 2.9], [62, -16, P, 2.7], [18, -45, B, 3.2],
    [32, -50, G, 3.2], [45, -52, B, 3], [76, -49, P, 3.2],
  ];
  for (const [x, z, c, s] of list) tree(ctx, x, z, { h: range(5.4, 6.4), spread: s, cascade: c, strands: 42, wrap: c[0] });

  // drifts
  for (let i = 0; i < 70; i++) {
    const x = range(13, 79);
    const z = range(-57, -13);
    if (Math.abs(x - 37) < 6 && z > -32) continue;
    if (Math.abs(z + 27) < 3 || (Math.abs(x - 60) < 9 && z < -26)) continue;
    if (Math.hypot(x - L.nativity.x, z - L.nativity.z) < 6) continue;
    snowmound(ctx, x, z, range(0.7, 2.4), range(0.1, 0.34));
  }
  // strings of warm bulbs radiating from the tree to the trees around it
  const hub = new THREE.Vector3(L.tree.x, Y + 7.6, L.tree.z);
  for (const [x, z] of [[27, -15], [47, -14.5], [26, -36], [47, -39], [36, -37]]) {
    const end = new THREE.Vector3(x, Y + 5.2, z);
    const pts = catenary(hub, end, 1.0, 30);
    ctx.batch.add(M.metalDark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 4), [0, 0, 0]);
    pts.slice(6, -1).forEach((p) => ctx.bulbs.bulb(p, 0xffd08a, 0.95));
  }
  // clipped hedges and a belt of dark trees close the park in on three sides
  const hedge = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const z = z0 + ((z1 - z0) * i) / n;
      ctx.batch.add(M.leaf, LUMPS[i % 4], [x, Y + 0.6, z], [0, i, 0], [0.95, 0.85, 0.95]);
      ctx.batch.add(M.snow, LUMPS[i % 4], [x, Y + 0.98, z], [0, i, 0], [0.86, 0.55, 0.86]);
      ctx.bulbs.dot([x + 0.3, Y + 1.2, z + 0.9], 0xffd58a);
    }
  };
  hedge(12.2, -24, 12.2, -58.5);
  hedge(80.8, -24, 80.8, -58.5);
  hedge(12.2, -58.9, 80.8, -58.9);
  for (let i = 0; i < 7; i++) {
    for (const x of [7]) tree(ctx, x + range(-1.5, 1.5), -26 - i * 5.4, { h: range(6, 8), spread: 3, wrap: 0xffd58a });
  }
  // boundaries
  ctx.colliders.add(L.parkStartX - 0.5, L.parkStartX, L.parkZMin, L.fenceZ, 0, 1);
  ctx.colliders.add(L.parkEndX, L.parkEndX + 0.5, L.parkZMin, L.fenceZ, 0, 1);
  ctx.colliders.add(L.parkStartX, L.parkEndX, L.parkZMin - 1, L.parkZMin, 0, 1);
}

export function railRun(ctx: Ctx, x0: number, x1: number, z: number) {
  const b = ctx.batch;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  b.add(wallMat(0xd8cbb2), BOX, [cx, Y + 0.35, z], [0, 0, 0], [w, 0.7, 0.32]);
  b.add(M.snow, BOX, [cx, Y + 0.74, z], [0, 0, 0], [w, 0.09, 0.3]);
  b.add(M.metalDark, BOX, [cx, Y + 1.85, z], [0, 0, 0], [w, 0.05, 0.05]);
  b.add(M.snow, BOX, [cx, Y + 1.9, z], [0, 0, 0], [w, 0.05, 0.08]);
  for (let x = x0; x <= x1; x += 0.24) b.add(M.metalDark, BOX, [x, Y + 1.3, z], [0, 0, 0], [0.024, 1.1, 0.024]);
  for (let x = x0; x <= x1 + 0.01; x += w / Math.round(w / 4)) {
    b.add(wallMat(0xd8cbb2), BOX, [x, Y + 1.05, z], [0, 0, 0], [0.42, 2.1, 0.42]);
    b.add(M.snow, LUMPS[1], [x, Y + 2.12, z], [0, x, 0], [0.31, 0.17, 0.31]);
  }
}

/** The illuminated fence: curtains of light by colour, with stars and bells between them. */
function fence(ctx: Ctx) {
  const z = L.fenceZ;
  const cols = [0x547dff, 0xcf559e, 0x35d06a, 0x547dff, 0xffc451, 0xcf559e, 0x35d06a, 0x547dff, 0xcf559e, 0xffc451];
  for (const [a, b] of [[L.parkStartX, L.gateX - L.gateHalf - 0.6], [L.gateX + L.gateHalf + 0.6, L.parkEndX]]) {
    railRun(ctx, a, b, z);
    ctx.colliders.add(a, b, z - 0.2, z + 0.2, 0, 1.4);
    let i = 0;
    for (let x = a + 0.3; x < b; x += 0.36, i++) {
      const c = cols[Math.floor((x - L.parkStartX) / 6.8) % cols.length];
      const len = 0.9 + 0.35 * Math.sin(i * 0.8);
      for (let y = 0; y < len; y += 0.12) ctx.bulbs.dot([x, Y + 1.88 - y, z + 0.09], c);
    }
    for (let x = a + 3.4; x < b - 1; x += 6.8) {
      ctx.batch.add(M.metalDark, CYL, [x, Y + 1.7, z], [0, 0, 0], [0.035, 3.4, 0.035]);
      const star = Math.floor(x) % 2 === 0;
      ctx.glowBatch.add(glow(star ? GOLD : 0xffe3a0, 1.7), star ? STAR_FRAME : BELL_FRAME, [x, Y + 3.1, z], [0, 0, 0], [0.55, 0.55, 1]);
    }
  }
  for (const [x, c] of [[24, 0x7a86ff], [52, 0xe070c0], [70, 0x60d890]] as const) ctx.pools.add(poolMat(c, 0.4), PLANE, [x, Y + 0.02, z + 1.6], [-Math.PI / 2, 0, 0], [16, 4.4, 1]);
}

function gate(ctx: Ctx) {
  const b = ctx.batch;
  const z = L.fenceZ;
  for (const s of [-1, 1]) {
    const x = L.gateX + s * (L.gateHalf + 0.35);
    b.add(M.cream, BOX, [x, Y + 1.9, z], [0, 0, 0], [0.85, 3.8, 0.85]);
    b.add(M.cream, BOX, [x, Y + 3.86, z], [0, 0, 0], [1.1, 0.2, 1.1]);
    b.add(M.snow, LUMPS[2], [x, Y + 3.96, z], [0, 0, 0], [0.55, 0.22, 0.55]);
    ctx.colliders.addCentered(x, z, 0.45, 0.45, 4);
  }
  // tunnel of light leading in
  const cols = [GOLD, 0xffe3a0, 0xe65a55, GOLD, 0xffe3a0, 0x35d06a, GOLD];
  for (let j = 0; j < 4; j++) {
    const tz = z - 0.2 - j * 0.95;
    const r = 3.05;
    b.add(M.metalDark, new THREE.TorusGeometry(r, 0.035, 5, 36, Math.PI), [L.gateX, Y + 1.15, tz]);
    for (const s of [-1, 1]) {
      b.add(M.metalDark, CYL, [L.gateX + s * r, Y + 0.6, tz], [0, 0, 0], [0.035, 1.2, 0.035]);
      for (let y = 0.1; y < 1.15; y += 0.1) ctx.bulbs.dot([L.gateX + s * (r - 0.05), Y + y, tz], cols[j]);
    }
    for (let a = 0; a <= Math.PI; a += 0.034) ctx.bulbs.dot([L.gateX + Math.cos(a) * (r - 0.05), Y + 1.15 + Math.sin(a) * (r - 0.05), tz], cols[j]);
  }
  for (const s of [-1, 1]) ctx.colliders.add(L.gateX + s * 3 - 0.1, L.gateX + s * 3 + 0.1, z - 3.2, z, 0, 1);
  const sign = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: signTexture('ALLEN PARK', 'CHRISTMAS FESTIVAL', '#16233C', '#FFC451') }));
  sign.scale.set(5.4, 1, 1);
  sign.position.set(L.gateX, Y + 4.75, z + 0.12);
  ctx.root.add(sign);
  b.add(M.metalDark, BOX, [L.gateX, Y + 4.75, z], [0, 0, 0], [5.6, 1.12, 0.16]);
  b.add(M.snow, BOX, [L.gateX, Y + 5.36, z], [0, 0, 0], [5.6, 0.14, 0.26]);
  for (const s of [-1, 1]) b.add(M.metalDark, CYL, [L.gateX + s * 2.6, Y + 4.1, z], [0, 0, 0], [0.05, 0.6, 0.05]);
  ctx.lamps.push({ x: L.gateX, y: 3.2, z: z - 3, color: 0xffb860, power: 15, reach: 13, decay: 1.5 });
}

function bigTree(ctx: Ctx) {
  const { x, z } = L.tree;
  ctx.trees.push({ x, z, h: 9.4, s: 2.95, big: true });
  const b = ctx.batch;
  const H = 9.4;
  const tiers = 8;
  b.add(M.trunk, CYL, [x, Y + 0.5, z], [0, 0, 0], [0.35, 1, 0.35]);
  b.add(std(0x24406e, 0.8), CYL, [x, Y + 0.2, z], [0, 0, 0], [3.4, 0.4, 3.4]);
  b.add(M.snow, CYL, [x, Y + 0.42, z], [0, 0, 0], [3.42, 0.06, 3.42]);
  const radius = (t: number) => 2.95 * Math.pow(1 - t, 0.9) + 0.12;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const r = radius(t);
    const y = Y + 0.9 + t * H;
    // scalloped skirt so each tier reads as boughs
    const g = new THREE.ConeGeometry(r, 2.3 - t * 0.7, 40, 4, true);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const px = p.getX(k);
      const pz = p.getZ(k);
      const rr = Math.hypot(px, pz) / r;
      const w = 1 + Math.sin(Math.atan2(pz, px) * 9 + i * 1.3) * 0.1 * rr;
      p.setXYZ(k, px * w, p.getY(k) - rr * rr * 0.16 * (1 + Math.sin(Math.atan2(pz, px) * 9 + i * 1.3)), pz * w);
    }
    g.computeVertexNormals();
    b.add(M.pine, g, [x, y + 1.0, z]);
    const n = Math.max(4, Math.round(r * 5));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * 0.7 + range(-0.15, 0.15);
      const q = r * range(0.72, 0.9);
      const s = range(0.24, 0.42) * (1 - t * 0.45);
      b.add(M.snow, LUMPS[k % 4], [x + Math.cos(a) * q, y + 0.28 + (1 - q / r) * 1.6, z + Math.sin(a) * q], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], [s * 1.25, s * 0.45, s * 1.1]);
    }
  }
  const balls = [std(0xffc04a, 0.22, 0.75), std(0xd42f35, 0.22, 0.45), std(0xdfe5f2, 0.18, 0.85)];
  for (let i = 0; i < 190; i++) {
    const t = Math.pow(rand(), 1.25) * 0.93;
    const a = i * 2.39996;
    const r = radius(t) * 0.99 + 0.06;
    const s = range(0.09, 0.2) * (1 - t * 0.35);
    b.add(balls[i % 3], SPHERE, [x + Math.cos(a) * r, Y + 1.05 + t * H, z + Math.sin(a) * r], [0, 0, 0], [s, s, s]);
  }
  for (let i = 0; i < 900; i++) {
    const t = i / 900;
    const a = t * Math.PI * 2 * 17;
    const r = radius(t) + 0.12;
    ctx.bulbs.dot([x + Math.cos(a) * r, Y + 1 + t * H + rand() * 0.08, z + Math.sin(a) * r], i % 9 === 0 ? 0xff5a40 : 0xffc46a);
  }
  // red bows from the key art
  const red = std(0xd23a3a, 0.5);
  for (let i = 0; i < 17; i++) {
    const t = 0.05 + (i / 17) * 0.78;
    const a = i * 2.05 + 0.6;
    const r = radius(t) + 0.16;
    const s = 0.34 * (1 - t * 0.35);
    b.base.makeRotationY(-a + Math.PI / 2).setPosition(x + Math.cos(a) * r, Y + 1.15 + t * H, z + Math.sin(a) * r);
    for (const k of [-1, 1]) {
      b.add(red, SPHERE, [k * s * 0.62, s * 0.12, 0], [0, 0, k * 0.35], [s * 0.6, s * 0.36, s * 0.2]);
      b.add(red, BOX, [k * s * 0.32, -s * 0.72, 0.02], [0, 0, k * 0.28], [s * 0.3, s * 1.2, 0.03]);
    }
    b.add(red, SPHERE, [0, 0.03, s * 0.12], [0, 0, 0], [s * 0.2, s * 0.22, s * 0.2]);
  }
  b.base.identity();
  for (const r of [0, Math.PI / 2]) ctx.glowBatch.add(glow(GOLD, 1.35), STAR_SOLID, [x, Y + H + 1.85, z], [0, r, 0], [0.8, 0.8, 0.8]);
  // presents
  const wraps = [0xd23a3a, 0x2f57c4, 0x2b8a57, 0xcf559e];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    const s = range(0.45, 0.85);
    const h = s * range(0.7, 1.1);
    b.base.makeRotationY(a * 1.7).setPosition(x + Math.cos(a) * 2.95, Y + 0.42, z + Math.sin(a) * 2.95);
    b.add(std(wraps[i % 4], 0.5), BOX, [0, h / 2, 0], [0, 0, 0], [s, h, s]);
    b.add(M.cream, BOX, [0, h / 2, 0], [0, 0, 0], [s * 1.02, h * 1.01, s * 0.17]);
    b.add(M.cream, BOX, [0, h / 2, 0], [0, 0, 0], [s * 0.17, h * 1.01, s * 1.02]);
    b.add(M.snow, LUMPS[i % 4], [0, h, 0], [0, 0, 0], [s * 0.48, 0.07, s * 0.46]);
  }
  b.base.identity();
  // low barrier, open to photographs over the top
  const R = 4.7;
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const px = x + Math.cos(a) * R;
    const pz = z + Math.sin(a) * R;
    const w = 2 * R * Math.tan(Math.PI / 16);
    for (const y of [0.35, 0.85]) b.add(std(0xe0b22c, 0.5), CYL, [px, Y + y, pz], [0, -a + Math.PI / 2, Math.PI / 2], [0.028, w, 0.028]);
    b.add(M.snow, BOX, [px, Y + 0.9, pz], [0, -a + Math.PI / 2, 0], [w, 0.045, 0.07]);
    const e = (i / 16) * Math.PI * 2;
    b.add(M.metalDark, CYL, [x + Math.cos(e) * (R + 0.08), Y + 0.46, z + Math.sin(e) * (R + 0.08)], [0, 0, 0], [0.045, 0.92, 0.045]);
    ctx.colliders.addCentered(px, pz, 0.75, 0.75, 0.9);
  }
  ctx.colliders.addCentered(x, z, 3, 3, 0.9);
  ctx.pools.add(poolMat(0xffb050, 0.32), PLANE, [x, Y + 0.03, z], [-Math.PI / 2, 0, 0], [17, 17, 1]);
  for (const [dx, dz, y, i] of [[3.6, 5.6, 3.4, 16], [-3.6, 5.6, 3.4, 16]] as const) {
    ctx.lamps.push({ x: x + dx, y: y, z: z + dz, color: 0xffb860, power: i, reach: 16, decay: 1.6 });
  }
}

/** Stable, manger and star. The figures wait for the character pass. */
function nativity(ctx: Ctx) {
  const { x, z } = L.nativity;
  const b = ctx.batch;
  const straw = std(0xc99a4a, 0.95);
  b.base.makeRotationY(0.25).setPosition(x, Y, z);
  b.add(M.wood, BOX, [0, 0.12, 0], [0, 0, 0], [5, 0.24, 3.2]);
  b.add(straw, BOX, [0, 0.27, 0], [0, 0, 0], [4.7, 0.07, 2.9]);
  for (const sx of [-2.2, 0, 2.2]) for (const sz of [-1.3, 1.3]) if (sx || sz < 0) b.add(M.wood, CYL, [sx, 1.5, sz], [0, 0, 0], [0.09, 2.6, 0.09]);
  for (let i = 0; i < 9; i++) b.add(M.wood, BOX, [0, 0.45 + i * 0.27, -1.36], [0, 0, 0], [4.6, 0.23, 0.06]);
  for (const s of [-1, 1]) {
    b.add(straw, BOX, [s * 1.32, 3.35, 0], [0, 0, -s * 0.5], [3.1, 0.16, 3.6]);
    b.add(M.snow, BOX, [s * 1.3, 3.48, 0], [0, 0, -s * 0.5], [2.9, 0.15, 3.45]);
    for (let k = 0; k < 40; k++) ctx.bulbs.dot([s * (2.7 - k * 0.067), 2.58 + k * 0.037, 1.84], GOLD, b.base);
  }
  // manger filled with straw
  for (const s of [-1, 1]) {
    b.add(M.wood, BOX, [0, 0.72, s * 0.2], [s * 0.5, 0, 0], [1.1, 0.38, 0.05]);
    b.add(M.wood, BOX, [s * 0.45, 0.48, 0], [0.6, 0, 0], [0.07, 0.75, 0.07]);
    b.add(M.wood, BOX, [s * 0.45, 0.48, 0], [-0.6, 0, 0], [0.07, 0.75, 0.07]);
  }
  b.add(straw, LUMPS[1], [0, 0.82, 0], [0, 0, 0], [0.52, 0.16, 0.27]);
  for (let i = 0; i < 4; i++) b.add(straw, LUMPS[i], [-1.7 + i * 1.15, 0.34, -0.85], [0, i, 0], [0.55, 0.26, 0.38]);
  ctx.glowBatch.base.copy(b.base);
  ctx.glowBatch.add(glow(0xffd27a, 1.5), STAR_SOLID, [0, 5.0, 0.2], [0, 0, 0], [0.7, 0.7, 0.7]);
  b.add(M.metalDark, CYL, [0, 4.4, 0.2], [0, 0, 0], [0.03, 1, 0.03]);
  ctx.glowBatch.base.identity();
  b.base.identity();
  ctx.colliders.addCentered(x, z, 2.7, 1.9, 1.2);
  ctx.shelters.push({ minX: x - 2.6, maxX: x + 2.6, minZ: z - 1.8, maxZ: z + 1.8, y: 3.2 });
  ctx.lamps.push({ x: x + 0.2, y: 2.4, z: z + 0.8, color: 0xffa850, power: 24, reach: 9, decay: 1.6 });
  ctx.pools.add(poolMat(0xffb060, 0.5), PLANE, [x, Y + 0.02, z + 2.6], [-Math.PI / 2, 0, 0], [8, 6, 1]);
}

function stage(ctx: Ctx) {
  const { x, z } = L.stage;
  const b = ctx.batch;
  b.add(M.stage, BOX, [x, Y + 0.5, z], [0, 0, 0], [12, 1, 6]);
  b.add(M.snow, BOX, [x, Y + 1.0, z + 2.93], [0, 0, 0], [12, 0.07, 0.2]);
  for (let i = 0; i < 3; i++) b.add(M.wood, BOX, [x - 5, Y + 0.17 + i * 0.27, z + 3.9 - i * 0.32], [0, 0, 0], [1.4, 0.16, 0.36]);
  const back = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: backdropTexture() }));
  back.scale.set(10.8, 4.6, 1);
  back.position.set(x, Y + 3.4, z - 2.7);
  ctx.root.add(back);
  b.add(M.metalDark, BOX, [x, Y + 3.4, z - 2.8], [0, 0, 0], [11, 4.8, 0.12]);
  // truss and roof
  const cols = [0xcf559e, 0x547dff, GOLD, 0xcf559e, 0x547dff, GOLD];
  for (const sx of [-6, 6]) for (const sz of [-2.8, 2.9]) {
    for (const [ox, oz] of [[-0.14, -0.14], [0.14, -0.14], [0.14, 0.14], [-0.14, 0.14]]) b.add(M.chrome, CYL, [x + sx + ox, Y + 3.2, z + sz + oz], [0, 0, 0], [0.025, 6.4, 0.025]);
    for (let y = 0.3; y < 6.2; y += 0.42) b.add(M.chrome, BOX, [x + sx, Y + y, z + sz], [0, 0, y % 0.84 < 0.42 ? 0.7 : -0.7], [0.36, 0.025, 0.28]);
  }
  b.add(M.metalDark, BOX, [x, Y + 6.45, z], [0.06, 0, 0], [12.8, 0.16, 6.6]);
  b.add(M.snow, BOX, [x, Y + 6.6, z], [0.06, 0, 0], [12.7, 0.17, 6.5]);
  for (let i = 0; i < 6; i++) {
    b.add(M.metalDark, CYL, [x - 4.6 + i * 1.84, Y + 6.05, z + 2.8], [0.5, 0, 0], [0.16, 0.36, 0.16]);
    ctx.glowBatch.add(glow(cols[i], 1.9), SPHERE, [x - 4.6 + i * 1.84, Y + 5.9, z + 2.72], [0, 0, 0], [0.14, 0.08, 0.14]);
  }
  for (let i = 0; i <= 90; i++) ctx.bulbs.dot([x - 6.2 + i * 0.138, Y + 6.35 - Math.abs(Math.sin(i * 0.21)) * 0.32, z + 3.3], GOLD);
  // choir risers and microphones, ready for the singers
  for (let i = 0; i < 3; i++) b.add(M.wood, BOX, [x, Y + 1.12 + i * 0.24, z - 0.4 - i * 0.7], [0, 0, 0], [7, 0.24 + i * 0.02, 0.7]);
  for (const sx of [-1.6, 1.6]) {
    b.add(M.metalDark, CYL, [x + sx, Y + 1.75, z + 1.5], [0, 0, 0], [0.018, 1.5, 0.018]);
    b.add(M.metalDark, SPHERE, [x + sx, Y + 2.52, z + 1.5], [0, 0, 0], [0.055, 0.075, 0.055]);
  }
  ctx.colliders.add(x - 6.3, x + 6.3, z - 3.2, z + 3.1, 0, 1.2);
  ctx.shelters.push({ minX: x - 6.3, maxX: x + 6.3, minZ: z - 3.2, maxZ: z + 3.2, y: 6.4 });
  // audience: plastic chairs, a dusting of snow on the empty ones
  for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) {
    const cx = x - 6.4 + c * 0.95 + (c > 5 ? 2.35 : 0);
    const cz = z + 6.2 + r * 1.35;
    const m = rand() < 0.3 ? M.chairRed : M.chairWhite;
    b.base.makeRotationY(Math.PI + range(-0.14, 0.14)).setPosition(cx, Y, cz);
    b.add(m, BOX, [0, 0.44, 0], [0, 0, 0], [0.44, 0.04, 0.42]);
    b.add(m, BOX, [0, 0.72, -0.21], [-0.14, 0, 0], [0.44, 0.5, 0.035]);
    for (const s of [-1, 1]) {
      b.add(m, BOX, [s * 0.21, 0.62, 0], [0, 0, 0], [0.035, 0.035, 0.4]);
      for (const q of [-0.17, 0.17]) b.add(m, BOX, [s * 0.19, 0.22, q], [0, 0, 0], [0.035, 0.44, 0.035]);
    }
    if (rand() < 0.6) b.add(M.snow, LUMPS[c % 4], [0, 0.46, 0.02], [0, 0, 0], [0.19, 0.05, 0.18]);
  }
  b.base.identity();
  for (let r = 0; r < 5; r++) for (const [a, w] of [[x - 6.6, x - 1.4], [x + 1.4, x + 6.8]]) ctx.colliders.add(a, w, z + 6 + r * 1.35, z + 6.4 + r * 1.35, 0, 1);
  for (const [dx, c, i] of [[-3, 0xcf559e, 60], [3, 0x6a86ff, 60]] as const) {
    ctx.lamps.push({ x: x + dx, y: 5, z: z + 2.4, color: c, power: i, reach: 14, decay: 1.6 });
  }
}
