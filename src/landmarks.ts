import * as THREE from 'three';
import { BOX, PLANE, CYL, SPHERE, Batch } from './batch';
import { Ctx } from './ctx';
import { M, std, glow, interiorMat, floodlit as wallMat } from './materials';
import { cafeExtras, footprint, poolMat } from './buildings';
import { railRun } from './park';
import { tree } from './props';
import { STAR_FRAME, STAR_SOLID, LUMPS } from './shapes';
import { place, child, use, done, solid, lampAt, board, face, cornerBlock, dome } from './facade';
import { BRAND } from './brand';
import { rand } from './rng';
import { L } from './layout';

const NORTH = Math.PI; // fronts on the north side look south
const gold = [0xffc451, 0xffe0a0];

/** Asiatic Society: pale concrete, a wall of small square lights, red-brown bands and a row of tall fins. */
export function asiatic(ctx: Ctx) {
  const W = 26;
  const D = 12;
  const H = 16.6;
  const m = place(216, L.front, NORTH);
  const b = ctx.batch;
  const pale = wallMat(0xe6e0d6);
  const rust = std(0x8f4a3c, 0.85);
  use(ctx, m);
  b.add(pale, BOX, [0, H / 2, -D / 2], [0, 0, 0], [W, H, D]);
  b.add(M.snow, BOX, [0, H + 0.12, -D / 2], [0, 0, 0], [W - 0.2, 0.24, D - 0.2]);
  // perforated wall towards Chowringhee, and again round the corner
  const holes = (h: THREE.Matrix4, w: number) => {
    use(ctx, h);
    for (let r = 0; r < 12; r++) for (let c = 0; c < Math.floor(w / 0.95); c++) {
      if ((r + c) % 2) continue;
      b.add(rand() < 0.5 ? M.windowLit : M.windowDark, PLANE, [-w / 2 + 0.6 + c * 0.95, 4.9 + r * 0.72, 0.03], [0, 0, 0], [0.3, 0.3, 1]);
      b.add(M.snow, BOX, [-w / 2 + 0.6 + c * 0.95, 4.73 + r * 0.72, 0.05], [0, 0, 0], [0.32, 0.04, 0.1]);
    }
  };
  holes(child(m, -8.6, 0), 8.2);
  holes(child(m, -W / 2, -D / 2, -Math.PI / 2), 11);
  use(ctx, m);
  b.add(rust, BOX, [-3.9, 9, 0.2], [0, 0, 0], [0.9, 10, 0.5]);
  for (const [y, h] of [[4.2, 0.5], [9.5, 0.35], [13.9, 1.0]]) {
    b.add(rust, BOX, [0, y, 0.2], [0, 0, 0], [W, h, 0.5]);
    b.add(M.snow, BOX, [0, y + h / 2 + 0.05, 0.22], [0, 0, 0], [W - 0.1, 0.1, 0.46]);
  }
  for (let x = -3.1; x < 13; x += 0.52) b.add(pale, BOX, [x, 11.55, 0.24], [0, 0, 0], [0.13, 3.7, 0.56]);
  b.add(M.windowLit, PLANE, [4.8, 11.5, 0.03], [0, 0, 0], [16, 1.2, 1]);
  for (let i = 0; i < 6; i++) {
    const x = -2 + i * 2.75;
    b.add(pale, BOX, [x - 1.32, 6.8, 0.2], [0, 0, 0], [0.34, 4.9, 0.5]);
    for (const y of [5.4, 7.7]) {
      b.add(rand() < 0.5 ? M.windowLit : M.windowDark, PLANE, [x, y, 0.03], [0, 0, 0], [1.5, 1.5, 1]);
      b.add(M.snow, BOX, [x, y - 0.78, 0.1], [0, 0, 0], [1.6, 0.08, 0.2]);
    }
    b.add(M.windowDark, PLANE, [x, 15.4, 0.03], [0, 0, 0], [2.1, 1.5, 1]);
    b.add(pale, BOX, [x - 1.32, 15.5, 0.5], [0, 0, 0], [0.22, 1.9, 1]);
    // small shops below
    b.add(interiorMat(i % 2 ? 'books' : 'music'), PLANE, [x, 1.9, 0.04], [0, 0, 0], [2.3, 3.2, 1]);
    b.add(rust, BOX, [x - 1.32, 2, 0.14], [0, 0, 0], [0.36, 4, 0.3]);
  }
  // entrance under a long blue board
  b.add(M.windowLit, PLANE, [-8.4, 1.6, 0.05], [0, 0, 0], [3.4, 3, 1]);
  for (const s of [-1.8, 0, 1.8]) b.add(M.mullion, BOX, [-8.4 + s, 1.6, 0.1], [0, 0, 0], [0.12, 3.1, 0.12]);
  b.add(rust, BOX, [-8.4, 3.3, 0.9], [0, 0, 0], [6.6, 0.24, 1.9]);
  b.add(M.snow, BOX, [-8.4, 3.48, 0.9], [0, 0, 0], [6.4, 0.14, 1.8]);
  board(ctx, m, 'THE ASIATIC SOCIETY', 'FOUNDED 1784', '#1d3f8c', '#ffffff', -8.4, 4.35, 0.75, 7.4, 1.25);
  use(ctx, m);
  ctx.pools.add(poolMat(0xffb878, 0.45), PLANE, [0, 0.02, 1.8], [-Math.PI / 2, 0, 0], [W, 4.4, 1]);
  for (let x = -W / 2 + 0.2, i = 0; x < W / 2; x += 0.42, i++) ctx.bulbs.bulb([x, H + 0.4, 0.1], gold[i % 2], 1, m);
  lampAt(ctx, m, -8, 2.8, 2, 0xffc890, 10, 10);
  solid(ctx, m, -W / 2, W / 2, -D, 0, 0, H);
  footprint(ctx, m, W, D, true);
  done(ctx);
}

/** The Indian Museum's white arcades, a short walk north along Chowringhee. */
export function museum(ctx: Ctx) {
  const W = 34;
  const D = 12;
  const m = place(L.junctionX, 53, Math.PI / 2);
  const white = std(0xf4f1ea, 0.75);
  const b = ctx.batch;
  const H = 12.6;
  use(ctx, m);
  b.add(wallMat(0xf4f1ea), BOX, [0, H / 2, -D / 2], [0, 0, 0], [W, H, D]);
  b.add(M.snow, BOX, [0, H + 0.1, -D / 2], [0, 0, 0], [W, 0.2, D]);
  const disc = new THREE.CircleGeometry(1, 20, 0, Math.PI);
  const ring = new THREE.RingGeometry(0.95, 1.2, 20, 1, 0, Math.PI);
  const n = 11;
  for (let f = 0; f < 2; f++) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 3.05;
    const mid = Math.abs(i - 5) < 2;
    const y0 = f ? 7 : 0.3;
    const h = f ? 2.6 : 3.4;
    const pane = f && !mid ? M.windowDark : M.windowLit;
    b.add(pane, PLANE, [x, y0 + h / 2, 0.03], [0, 0, 0], [1.9, h, 1]);
    b.add(pane, disc, [x, y0 + h, 0.03], [0, 0, 0], [0.95, 0.95, 1]);
    b.add(white, ring, [x, y0 + h, 0.14], [0, 0, 0], [0.98, 0.98, 1]);
    if (!f) for (let k = -0.7; k <= 0.71; k += 0.2) b.add(M.metalDark, BOX, [x + k, 1.3, 0.1], [0, 0, 0], [0.03, 2, 0.03]);
  }
  for (let i = 0; i <= n; i++) {
    const x = (i - n / 2) * 3.05;
    for (const [y, h] of [[3, 6], [9.3, 5.4]]) {
      b.add(white, CYL, [x, y, 0.3], [0, 0, 0], [0.3, h - 0.7, 0.3]);
      b.add(white, BOX, [x, y - h / 2 + 0.3, 0.3], [0, 0, 0], [0.8, 0.6, 0.8]);
      b.add(white, BOX, [x, y + h / 2 - 0.25, 0.3], [0, 0, 0], [0.76, 0.3, 0.76]);
    }
  }
  for (const y of [6.1, 12.3]) {
    b.add(white, BOX, [0, y, 0.4], [0, 0, 0], [W, 0.45, 1]);
    b.add(M.snow, BOX, [0, y + 0.29, 0.4], [0, 0, 0], [W, 0.13, 0.96]);
  }
  for (let x = -W / 2 + 0.3; x < W / 2; x += 0.5) b.add(white, CYL, [x, 13, 0.4], [0, 0, 0], [0.1, 0.9, 0.1]);
  b.add(white, BOX, [0, 13.5, 0.4], [0, 0, 0], [W, 0.18, 0.4]);
  b.add(M.snow, BOX, [0, 13.65, 0.4], [0, 0, 0], [W, 0.12, 0.42]);
  board(ctx, m, 'INDIAN MUSEUM', 'ESTABLISHED 1814', '#4a1a14', '#ffd9a0', 0, 5.0, 0.75, 7, 1.1);
  use(ctx, m);
  for (let x = -W / 2 + 0.2; x < W / 2; x += 0.42) ctx.bulbs.bulb([x, 13.85, 0.4], 0xffe0a0, 1, m);
  ctx.pools.add(poolMat(0xffb878, 0.45), PLANE, [0, 0.02, 2.2], [-Math.PI / 2, 0, 0], [W, 4.6, 1]);
  lampAt(ctx, m, -8, 4, 3, 0xffd9a8, 16, 13);
  lampAt(ctx, m, 8, 4, 3, 0xffd9a8, 16, 13);
  solid(ctx, m, -W / 2, W / 2, -D, 0.5, 0, H);
  footprint(ctx, m, W, D, true);
  done(ctx);
}

/** Queen's Mansion: white with orange bands and pilasters, a curved corner on Russell Street under twin domes. */
export function queens(ctx: Ctx) {
  const m = place(178, -L.front, 0);
  const W = 26;
  const r = 4.4;
  const look = { wall: 0xf4f0ea, trim: 0xd9772f, floors: 4, fh: 3.5, step: 2.9, pilaster: 3, ovals: true, ground: 'shops' as const, shop: 'clothes' as const, lit: 0.5, bulbs: gold };
  cornerBlock(ctx, m, { W, D: 30, corner: 1, r, look, flankLook: { ground: 'arcade', shop: 'dark', lit: 0.35 } });
  const H = 4.4 + 3.5 * 4;
  for (const t of [0.12, 0.88]) {
    const a = (t * Math.PI) / 2;
    dome(ctx, m, W / 2 - r + Math.sin(a) * (r - 1.2), H + 0.9, -r + Math.cos(a) * (r - 1.2), 1.25, 0xd9772f);
  }
  board(ctx, m, "QUEEN'S MANSION", '', '#f1e6cf', '#7a3a10', 0, 4.45, 0.55, 8, 0.85);
  lampAt(ctx, m, 0, 3, 2.6, 0xffb878, 10, 11);
  done(ctx);
}

/** Park Mansion: cream arcades, round-headed top windows, and the domed corner on Mirza Ghalib Street. */
export function parkMansion(ctx: Ctx) {
  const m = place(103.5, L.front, NORTH);
  const W = 27;
  const r = 3.4;
  const look = { wall: 0xeee3cb, trim: 0xf7efdd, floors: 3, gf: 4.8, fh: 3.7, step: 2.6, arch: 'top' as const, pilaster: 3, ground: 'arcade' as const, shop: 'cafe' as const, lit: 0.55, bulbs: gold };
  cornerBlock(ctx, m, { W, D: 22, corner: -1, r, look, flankLook: { shop: 'clothes' } });
  const H = 4.8 + 3.7 * 3;
  dome(ctx, m, -W / 2 + r, H + 1, -r, 2.5, 0xe9dfc6);
  // dormers along the roof
  use(ctx, m);
  for (let i = 0; i < 4; i++) {
    const x = -5 + i * 5;
    ctx.batch.add(std(0xf7efdd, 0.75), BOX, [x, H + 1.5, -0.5], [0, 0, 0], [2, 2, 1]);
    ctx.batch.add(M.windowLit, PLANE, [x, H + 1.5, 0.02], [0, 0, 0], [0.9, 1.2, 1]);
    ctx.batch.add(std(0xf7efdd, 0.75), new THREE.CylinderGeometry(1.2, 1.2, 1.1, 3), [x, H + 2.75, -0.5], [Math.PI / 2, Math.PI / 6 + Math.PI, 0], [1, 1, 0.6]);
    ctx.batch.add(M.snow, LUMPS[i % 4], [x, H + 3.2, -0.5], [0, 0, 0], [0.9, 0.22, 0.5]);
  }
  board(ctx, m, 'PARK MANSION', '', '#1c2b26', '#f4dfa8', 4, 5.0, 0.6, 7, 0.85);
  board(ctx, m, 'KAHWA & CO.', 'COFFEE', '#2a1712', '#ffe2b8', -6, 5.0, 0.6, 5, 0.85);
  lampAt(ctx, m, 2, 3, 2.6, 0xffb878, 10, 11);
  done(ctx);
}

/** The tea room on its real corner: a tall round tower, a clock, and a columned porch with a lit maroon canopy. */
export function teaRoom(ctx: Ctx) {
  const W = 18;
  const m = place(L.cafeX, -L.front, 0);
  const look = { wall: 0xd9d3d6, trim: 0xece6e4, floors: 5, gf: 4.6, step: 2.5, pilaster: 2, ground: 'plain' as const, lit: 0.45 };
  cornerBlock(ctx, m, { W, D: 12, corner: -1, r: 3.2, look: { ...look, shop: 'cafe', ground: 'shops' }, flankLook: { ground: 'shops', shop: 'cafe' } });
  const H = 4.6 + 3.4 * 5;
  use(ctx, m);
  const b = ctx.batch;
  // the tower rises above the roof, washed in light
  const tx = -W / 2 + 3.2;
  b.add(wallMat(0xd9d3d6), new THREE.CylinderGeometry(2.9, 3, 4.4, 32), [tx, H + 2.6, -3.2]);
  b.add(M.cream, new THREE.CylinderGeometry(3.3, 3, 0.4, 32), [tx, H + 4.8, -3.2]);
  b.add(M.snow, SPHERE, [tx, H + 4.95, -3.2], [0, 0, 0], [3.1, 0.7, 3.1]);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    ctx.bulbs.dot([tx + Math.sin(a) * 3.35, H + 4.7, -3.2 + Math.cos(a) * 3.35], 0xffd27a, m);
    ctx.bulbs.dot([tx + Math.sin(a) * 3.55, 4.95, -3.2 + Math.cos(a) * 3.55], 0xffd27a, m);
  }
  // porch
  const px = 3;
  for (const s of [-1, 1]) for (const z of [3.05]) {
    b.add(M.cream, CYL, [px + s * 2.1, 2.05, z], [0, 0, 0], [0.36, 4.1, 0.36]);
    b.add(M.cream, BOX, [px + s * 2.1, 0.15, z], [0, 0, 0], [0.95, 0.3, 0.95]);
    b.add(M.cream, BOX, [px + s * 2.1, 4.0, z], [0, 0, 0], [0.9, 0.24, 0.9]);
    solid(ctx, m, px + s * 2.1 - 0.4, px + s * 2.1 + 0.4, z - 0.4, z + 0.4, 0, 4);
  }
  b.add(std(0x5a1414, 0.6), BOX, [px, 4.62, 1.85], [0, 0, 0], [6.2, 1.05, 3.6]);
  b.add(M.cream, BOX, [px, 5.22, 1.85], [0, 0, 0], [6.5, 0.18, 3.85]);
  b.add(M.snow, BOX, [px, 5.4, 1.85], [0, 0, 0], [6.4, 0.24, 3.75]);
  ctx.glowBatch.add(glow(0xffcf8a, 1.1), PLANE, [px, 4.08, 1.85], [Math.PI / 2, 0, 0], [5.2, 2.8, 1]);
  const { name, sub } = BRAND.cafe;
  board(ctx, m, name, sub, '#7a1a1c', '#ffe2a0', px, 4.62, 3.66, 5.9, 0.95);
  board(ctx, m, name, '', '#7a1a1c', '#ffe2a0', px - 3.1, 4.62, 1.85, 3.3, 0.9, -Math.PI / 2);
  board(ctx, m, name, '', '#7a1a1c', '#ffe2a0', px + 3.1, 4.62, 1.85, 3.3, 0.9, Math.PI / 2);
  board(ctx, m, 'STEPHEN COURT', '', '#2a2a38', '#e8e0f0', 3, 8.1, 0.3, 5.4, 0.6);
  const p1 = new THREE.Vector3(px - 3.1, 0, 0).applyMatrix4(m);
  const p2 = new THREE.Vector3(px + 3.1, 0, 3.6).applyMatrix4(m);
  ctx.shelters.push({ minX: p1.x, maxX: p2.x, minZ: p1.z, maxZ: p2.z, y: 4.2 });
  solid(ctx, m, px - 3.1, px + 3.1, 0, 3.65, 4.05, 5.4);
  clock(ctx, m, tx + 4.4, H - 2.2, 0.7);
  cafeExtras(ctx, child(m, 3, 0.85), 12, -1.4, 3.7, true); // the ledge fills the window bay beneath the porch
  use(ctx, m);
  ctx.pools.add(poolMat(0xffb060, 0.5), PLANE, [px, 0.03, 2.4], [-Math.PI / 2, 0, 0], [11, 5, 1]);
  done(ctx);
}

/** An amber street clock that tells the player's own time. */
function clock(ctx: Ctx, m: THREE.Matrix4, x: number, y: number, z: number) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const c = cv.getContext('2d')!;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  let shown = '';
  const draw = () => {
    const d = new Date();
    const text = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (text === shown) return;
    shown = text;
    c.fillStyle = '#0c0d18';
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#ffab3a';
    c.font = 'bold 92px "Courier New", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 68, 236);
    t.needsUpdate = true;
  };
  draw();
  ctx.animated.push(draw);
  const s = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) }));
  s.scale.set(3, 1.5, 1);
  s.position.set(x, y, z + 0.12);
  s.applyMatrix4(m);
  ctx.root.add(s);
  use(ctx, m);
  ctx.batch.add(M.metalDark, BOX, [x, y, z], [0, 0, 0], [3.2, 1.7, 0.2]);
  for (const k of [-1, 1]) ctx.batch.add(M.metalDark, BOX, [x + k, y, z - 0.4], [0, 0, 0], [0.08, 0.08, 0.8]);
}

/** A white hotel over a slim-columned arcade, with a lit cube on the roof. */
export function hotel(ctx: Ctx) {
  const W = 15;
  const m = place(170.5, L.front, NORTH);
  const b = ctx.batch;
  const white = wallMat(0xf2f2f4);
  use(ctx, m);
  b.add(white, BOX, [0, 2.2, -7], [0, 0, 0], [W, 4.4, 9]);
  b.add(white, BOX, [0, 5.3, -5.6], [0, 0, 0], [W, 1.8, 11.8]);
  b.add(std(0x6fae9e, 0.25, 0.3), BOX, [0, 6.5, -0.2], [0, 0, 0], [W, 0.6, 0.12]);
  b.add(M.snow, BOX, [0, 6.3, -5.6], [0, 0, 0], [W, 0.22, 11.4]);
  b.add(white, BOX, [0, 14, -8], [0, 0, 0], [W, 16, 8]);
  b.add(M.snow, BOX, [0, 22.1, -8], [0, 0, 0], [W, 0.22, 8]);
  for (let f = 0; f < 5; f++) {
    const y = 8.4 + f * 2.8;
    for (let i = 0; i < 6; i++) b.add(rand() < 0.55 ? M.windowLit : M.windowDark, PLANE, [-6 + i * 2.4, y, -3.97], [0, 0, 0], [2.2, 1.3, 1]);
    b.add(white, BOX, [0, y - 0.85, -3.7], [0, 0, 0], [W, 0.16, 0.7]);
    b.add(M.snow, BOX, [0, y - 0.74, -3.7], [0, 0, 0], [W, 0.09, 0.66]);
  }
  const kinds = ['clothes', 'festive', 'music', 'clothes'] as const;
  for (let i = 0; i < 4; i++) {
    b.add(interiorMat(kinds[i]), PLANE, [-5.6 + i * 3.73, 1.9, -2.46], [0, 0, 0], [3.4, 3.4, 1]);
    b.add(M.metalDark, BOX, [-5.6 + i * 3.73, 3.95, -2.4], [0, 0, 0], [3.4, 0.6, 0.12]);
  }
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 0.4 + i * ((W - 0.8) / 5);
    b.add(M.cream, CYL, [x, 2.2, -0.5], [0, 0, 0], [0.16, 4.4, 0.16]);
    solid(ctx, m, x - 0.18, x + 0.18, -0.68, -0.32, 0, 4);
    for (let y = 0.3; y < 4.3; y += 0.14) ctx.bulbs.dot([x + Math.cos(y * 9) * 0.19, y, -0.5 + Math.sin(y * 9) * 0.19], 0xfff0d0, m);
  }
  for (let x = -W / 2 + 0.2; x < W / 2; x += 0.2) ctx.bulbs.dot([x, 4.36, 0.32], 0xffe0a0, m);
  board(ctx, m, 'THE MAIDAN', 'HOTEL', '#f4f4f4', '#20222c', 3.6, 24, -4.6, 5, 2.4);
  use(ctx, m);
  ctx.pools.add(poolMat(0xffc890, 0.5), PLANE, [0, 0.02, 0.6], [-Math.PI / 2, 0, 0], [W, 6, 1]);
  lampAt(ctx, m, 0, 3.4, 0.8, 0xffd0a0, 9, 10);
  const a = new THREE.Vector3(-W / 2, 0, -2.4).applyMatrix4(m);
  const c = new THREE.Vector3(W / 2, 0, 0.3).applyMatrix4(m);
  ctx.shelters.push({ minX: Math.min(a.x, c.x), maxX: Math.max(a.x, c.x), minZ: Math.min(a.z, c.z), maxZ: Math.max(a.z, c.z), y: 4.4 });
  solid(ctx, m, -W / 2, W / 2, -12, -2.5, 0, 22);
  solid(ctx, m, -W / 2, W / 2, -4, 0.3, 4.4, 6.8);
  footprint(ctx, m, W, 12, true);
  done(ctx);
}

/** Lal Charki, the red pinwheel: a brick windmill climbing the front, its sails turning in red bulbs. */
export function windmill(ctx: Ctx) {
  const W = 12;
  const m = place(145, L.front, NORTH);
  const b = ctx.batch;
  const H = 13.4;
  use(ctx, m);
  b.add(M.brickPale, BOX, [0, H / 2, -6], [0, 0, 0], [W, H, 12]);
  b.add(M.snow, BOX, [0, H + 0.1, -6], [0, 0, 0], [W, 0.22, 12]);
  b.add(M.cream, BOX, [0, H, 0.1], [0, 0, 0], [W, 0.4, 0.5]);
  for (const x of [-4.7, 4.7]) for (const y of [6.6, 10.2]) {
    b.add(M.windowLit, PLANE, [x, y, 0.03], [0, 0, 0], [1.3, 2, 1]);
    b.add(M.cream, BOX, [x, y + 1.1, 0.12], [0, 0, 0], [1.7, 0.16, 0.3]);
    b.add(M.cream, BOX, [x, y - 1.05, 0.12], [0, 0, 0], [1.7, 0.14, 0.3]);
    b.add(M.snow, BOX, [x, y - 0.95, 0.14], [0, 0, 0], [1.6, 0.08, 0.26]);
  }
  // the mill tower, half out of the wall
  b.add(M.brick, new THREE.CylinderGeometry(1.75, 2.7, 6.8, 28), [0, 8.8, -0.4]);
  b.add(M.cream, new THREE.CylinderGeometry(2.0, 1.9, 0.3, 28), [0, 12.3, -0.4]);
  b.add(std(0x5a1a20, 0.6), new THREE.SphereGeometry(1.85, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, 12.4, -0.4]);
  b.add(M.snow, new THREE.SphereGeometry(1.92, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.3), [0, 12.4, -0.4]);
  for (const [x, y, z] of [[-0.9, 6.9, 2.15], [0.9, 6.9, 2.15]] as const) b.add(M.windowLit, PLANE, [x, y, z], [-0.15, x * 0.35, 0], [0.7, 1, 1]);
  // red-lit doorway under a gilt fascia
  b.add(M.brick, BOX, [0, 2, 0.12], [0, 0, 0], [W, 4, 0.3]);
  b.add(interiorMat('dining', 1), PLANE, [0, 1.75, 0.3], [0, 0, 0], [7.4, 3.1, 1]);
  for (const s of [-3.7, -1.2, 1.2, 3.7]) b.add(std(0xb98a2a, 0.4, 0.5), BOX, [s, 1.8, 0.36], [0, 0, 0], [0.16, 3.4, 0.16]);
  const arch = new THREE.Shape();
  arch.moveTo(-5.4, 0);
  arch.quadraticCurveTo(0, 1.3, 5.4, 0);
  arch.lineTo(5.4, 1.2);
  arch.quadraticCurveTo(0, 2.7, -5.4, 1.2);
  b.add(std(0xc9982f, 0.4, 0.45), new THREE.ExtrudeGeometry(arch, { depth: 0.9, bevelEnabled: false }), [0, 3.3, 0.2]);
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = -5.4 + 10.8 * t;
    b.add(M.snow, SPHERE, [x, 4.5 + 4 * 0.375 * t * (1 - t) * 2 + 0.04, 0.7], [0, 0, 0], [0.2, 0.1, 0.44]);
    ctx.bulbs.dot([x, 3.27 + 4 * 0.325 * t * (1 - t) * 2, 1.14], 0xff4a3a, m);
  }
  board(ctx, m, 'LAL CHARKI', '', '#5a0f14', '#ff5a48', 0, 4.62, 1.16, 6.4, 0.86);
  use(ctx, m);
  for (const x of [-3, 0, 3]) ctx.glowBatch.add(glow(0xffb060, 1.8), STAR_FRAME, [x, 3.05, 1.0], [0, 0, 0], [0.42, 0.42, 1]);
  for (let i = 0; i < 260; i++) ctx.bulbs.dot([(rand() - 0.5) * (W - 0.6), 5.4 + rand() * 7.6, 0.18], [0x547dff, 0xff5a48, 0xffc451][i % 3], m);
  ctx.pools.add(poolMat(0xff4a3a, 0.55), PLANE, [0, 0.02, 2], [-Math.PI / 2, 0, 0], [W, 5, 1]);
  lampAt(ctx, m, 0, 9.4, 4.6, 0xff3a30, 60, 14);
  lampAt(ctx, m, 0, 3, 2.6, 0xff7a50, 12, 9);
  // sails, turning
  const sails = new Batch();
  const lights = new Batch();
  for (let k = 0; k < 4; k++) {
    const q = new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2);
    sails.base.copy(q);
    lights.base.copy(q);
    sails.add(M.frame, BOX, [0, 1.9, 0], [0, 0, 0], [0.12, 3.8, 0.12]);
    for (const x of [0.12, 0.95]) sails.add(M.frame, BOX, [x, 2.3, 0], [0, 0, 0], [0.06, 2.9, 0.06]);
    for (let y = 0.95; y < 3.8; y += 0.47) sails.add(M.frame, BOX, [0.53, y, 0], [0, 0, 0], [0.9, 0.06, 0.05]);
    for (let y = 0.9; y < 3.85; y += 0.24) for (const x of [0, 0.95]) lights.add(glow(0xff3a2c, 2.1), SPHERE, [x, y, 0.1], [0, 0, 0], [0.075, 0.075, 0.075]);
  }
  sails.base.identity();
  sails.add(std(0xc9982f, 0.35, 0.6), SPHERE, [0, 0, 0.05], [0, 0, 0], [0.32, 0.32, 0.25]);
  const g = new THREE.Group();
  g.add(sails.build(), lights.build(false, false));
  const holder = new THREE.Group();
  holder.add(g);
  holder.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 10.7, 2.1)));
  ctx.scene.add(holder);
  ctx.animated.push((t) => (g.rotation.z = -t * 0.35));
  solid(ctx, m, -W / 2, W / 2, -12, 0.3, 0, H);
  solid(ctx, m, -5.4, 5.4, 0, 1.15, 3.3, 6);
  footprint(ctx, m, W, 12, true);
  done(ctx);
}

/** The Marmalade Cat, just inside Middleton Row: white columns, a tiled eave and red lampshades. */
export function catHouse(ctx: Ctx) {
  const W = 12;
  const m = place(L.streets[1].x + L.corridor, -28.6, -Math.PI / 2);
  const b = ctx.batch;
  const H = 11.6;
  use(ctx, m);
  b.add(std(0xece4d8, 0.8), BOX, [0, H / 2 + 2.1, -6], [0, 0, 0], [W, H - 4.2, 12]);
  b.add(std(0xece4d8, 0.8), BOX, [0, 2.1, -7], [0, 0, 0], [W, 4.2, 10]);
  b.add(M.snow, BOX, [0, H + 0.1, -6], [0, 0, 0], [W, 0.22, 12]);
  for (const s of [-1, 1]) b.add(std(0xece4d8, 0.8), BOX, [s * (W / 2 - 0.6), 2.1, -1], [0, 0, 0], [1.2, 4.2, 2]);
  b.add(interiorMat('dining', 1), PLANE, [0, 1.9, -1.96], [0, 0, 0], [W - 2.4, 3.6, 1]);
  b.add(M.wood, BOX, [0, 1.6, -1.9], [0, 0, 0], [2.6, 3.2, 0.12]);
  b.add(M.windowLit, PLANE, [0, 1.8, -1.82], [0, 0, 0], [1.9, 2.3, 1]);
  for (const x of [-2.6, -1.9, 1.9, 2.6]) b.add(M.cream, CYL, [x, 2, -0.45], [0, 0, 0], [0.27, 4, 0.27]);
  for (const s of [-1, 1]) solid(ctx, m, s * 2.25 - 0.62, s * 2.25 + 0.62, -0.72, -0.18, 0, 4);
  b.add(M.cream, BOX, [0, 4.75, 0.25], [0, 0, 0], [W, 1.2, 0.7]);
  // tiled eave in red and gold
  const red = std(0xb0281f, 0.45);
  for (let i = 0; i < 24; i++) b.add(red, CYL, [-W / 2 + 0.25 + i * 0.5, 5.75, 0.35], [1.0, 0, 0], [0.22, 1.2, 0.22]);
  b.add(std(0xd9a53a, 0.35, 0.5), BOX, [0, 5.4, 0.86], [0, 0, 0], [W, 0.14, 0.12]);
  b.add(M.snow, BOX, [0, 6.12, 0.14], [0.5, 0, 0], [W - 0.1, 0.14, 0.6]);
  board(ctx, m, 'THE MARMALADE CAT', 'KEBABS · SIZZLERS · SINCE THE SIXTIES', '#f3ead8', '#8a2a14', 0, 4.75, 0.62, 8.2, 1.05);
  use(ctx, m);
  // hanging lampshades
  for (const x of [-4, -1, 1, 4]) {
    b.add(M.metalDark, CYL, [x, 3.8, -1.2], [0, 0, 0], [0.015, 0.8, 0.015]);
    ctx.glowBatch.add(glow(0xff4a2a, 1.5), new THREE.ConeGeometry(0.42, 0.36, 12, 1, true), [x, 3.25, -1.2]);
  }
  for (let i = 0; i < 4; i++) {
    b.add(rand() < 0.6 ? M.windowLit : M.windowDark, PLANE, [-4.2 + i * 2.8, 8.4, 0.03], [0, 0, 0], [1.4, 2.2, 1]);
    b.add(M.cream, BOX, [-4.2 + i * 2.8, 7.2, 0.14], [0, 0, 0], [1.8, 0.14, 0.3]);
    b.add(M.snow, BOX, [-4.2 + i * 2.8, 7.3, 0.15], [0, 0, 0], [1.7, 0.08, 0.26]);
  }
  // a curled neon cat, original to this place
  const neon = glow(0xff9a3a, 2.2);
  const line = (pts: [number, number][]) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)));
    ctx.glowBatch.add(neon, new THREE.TubeGeometry(c, 40, 0.035, 5), [0, 10.35, 0.3]);
  };
  line([[-1.5, 0], [-1.2, 0.75], [-0.2, 0.95], [0.8, 0.7], [1.1, 0], [0.4, -0.35], [-0.7, -0.35], [-1.5, -0.1]]);
  line([[0.75, 0.62], [0.72, 1.25], [1.0, 1.0], [1.35, 1.0], [1.62, 1.25], [1.62, 0.6], [1.2, 0.3], [0.75, 0.6]]);
  line([[-1.5, 0], [-1.95, -0.2], [-1.6, -0.62], [-0.5, -0.6], [0.4, -0.55]]);
  for (let x = -W / 2 + 0.2, i = 0; x < W / 2; x += 0.42, i++) ctx.bulbs.bulb([x, H + 0.4, 0.1], [0xff5a48, 0xffc451][i % 2], 1, m);
  ctx.pools.add(poolMat(0xff8a50, 0.55), PLANE, [0, 0.02, 0.6], [-Math.PI / 2, 0, 0], [W, 4.6, 1]);
  lampAt(ctx, m, 0, 3, 0.4, 0xff9a60, 14, 10);
  solid(ctx, m, -W / 2, W / 2, -12, -1.9, 0, H);
  for (const s of [-1, 1]) solid(ctx, m, s > 0 ? W / 2 - 1.2 : -W / 2, s > 0 ? W / 2 : -W / 2 + 1.2, -2, 0, 0, H);
  solid(ctx, m, -W / 2, W / 2, -2, 0.7, 4.2, H);
  footprint(ctx, m, W, 12, true);
  done(ctx);
}

/** Park Street metro: a blue mosaic portal with bright stairs, at the mouth of the street. */
export function metro(ctx: Ctx) {
  const { x, z } = L.metro;
  const m = place(x, z, 0);
  const b = ctx.batch;
  use(ctx, m);
  for (const s of [-1, 1]) b.add(M.mosaic, BOX, [s * 2, 1.7, -2], [0, 0, 0], [0.5, 3.4, 5]);
  b.add(M.mosaic, BOX, [0, 3.85, -2], [0, 0, 0], [4.7, 0.95, 5.3]);
  b.add(M.snow, BOX, [0, 4.42, -2], [0, 0, 0], [4.7, 0.22, 5.3]);
  b.add(M.cream, BOX, [0, 1.7, -4.4], [0, 0, 0], [3.6, 3.4, 0.1]);
  // steps up to the landing, then the lit passage falling away
  for (let i = 0; i < 3; i++) b.add(M.stage, BOX, [0, 0.08 + i * 0.16, 0.1 - i * 0.34], [0, 0, 0], [3.5, 0.16 + i * 0.02, 0.36]);
  b.add(M.stage, BOX, [0, 0.24, -2.6], [0, 0, 0], [3.5, 0.5, 3.8]);
  ctx.glowBatch.add(glow(0xf4fff4, 0.85), PLANE, [0, 1.95, -4.3], [0, 0, 0], [3.4, 2.9, 1]);
  for (let i = 0; i < 9; i++) ctx.glowBatch.add(glow(i % 2 ? 0xb8c8c4 : 0x8ea09c, 0.8), BOX, [0, 0.55 + i * 0.11, -4.2 + i * 0.004], [0, 0, 0], [2.6 - i * 0.14, 0.1, 0.02]);
  for (const s of [-1, 1]) ctx.glowBatch.add(glow(0xe8fff4, 1.5), BOX, [s * 1.1, 3.3, -2.2], [0, 0, 0], [0.12, 0.05, 3]);
  board(ctx, m, 'PARK STREET', 'METRO · GATE NO. 3', '#1b2f7a', '#ffffff', 0, 4.95, 0.6, 3.8, 0.95);
  board(ctx, m, 'NEXT TRAIN 3 MIN', '', '#0b0c12', '#ffae3a', 0, 3.2, 0.1, 2.3, 0.3);
  use(ctx, m);
  ctx.pools.add(poolMat(0xd8f0ff, 0.6), PLANE, [0, 0.03, 2.4], [-Math.PI / 2, 0, 0], [6, 6, 1]);
  lampAt(ctx, m, 0, 2.9, 0.6, 0xe4f4ff, 14, 10);
  solid(ctx, m, -2.3, 2.3, -4.6, 0.3, 0, 4.4);
  footprint(ctx, m, 4.6, 4.6, true);
  done(ctx);
}

/** The flyover along Chowringhee, with bare Maidan trees and lamps beyond. */
export function chowringhee(ctx: Ctx) {
  const b = ctx.batch;
  const x = 242;
  const deck = std(0x8f93a4, 0.9);
  b.add(deck, BOX, [x, 6.6, 0], [0, 0, 0], [8.4, 0.9, 400]);
  for (const s of [-1, 1]) {
    b.add(std(0x3b6fb0, 0.7), BOX, [x + s * 4.2, 7.35, 0], [0, 0, 0], [0.24, 0.9, 400]);
    b.add(M.snow, BOX, [x + s * 4.2, 7.85, 0], [0, 0, 0], [0.34, 0.14, 400]);
    for (let z = -110; z < 110; z += 0.4) ctx.bulbs.dot([x + s * 4.38, 7.2 + Math.abs(Math.sin(z * 0.4)) * 0.35, z], z % 8 < 4 ? 0x7fb0ff : 0xffe0a0);
  }
  for (let z = -99; z <= 100; z += 18) {
    b.add(deck, BOX, [x, 3.1, z], [0, 0, 0], [1.5, 6.2, 1.2]);
    b.add(deck, BOX, [x, 5.8, z], [0, 0, 0], [5.6, 0.8, 1.3]);
    ctx.colliders.addCentered(x, z, 0.8, 0.65, 6);
  }
  solid(ctx, new THREE.Matrix4(), x - 4.3, x + 4.3, -200, 200, 6.1, 8);
  for (let i = 0; i < 11; i++) tree(ctx, 257 + (i % 3) * 5, -60 + i * 12.5, { h: 6 + (i % 3), spread: 3, wrap: 0xffd58a });
  for (let z = -60; z < 72; z += 6) {
    for (const y of [0.45, 0.98]) b.add(M.railBlue, CYL, [252.6, L.kerbH + y, z + 3], [Math.PI / 2, 0, 0], [0.035, 6, 0.035]);
    for (let p = 0; p < 6; p += 0.5) b.add(M.frame, BOX, [252.6, L.kerbH + 0.55, z + p], [0, 0, 0], [0.03, 1, 0.03]);
  }
  board(ctx, place(253, -2, -Math.PI / 2), 'THE MAIDAN', '', '#1f5a3a', '#ffffff', 0, 2.3, 0, 3.2, 0.6);
  done(ctx);
}

/** St Xavier's College: cream and green, wings folding round a forecourt with a saint on a plinth. */
export function college(ctx: Ctx) {
  const { x, z } = L.college;
  const look = { wall: 0xf0e2b8, trim: 0x2c6a52, frame: 0x2c6a52, floors: 3, gf: 4.4, fh: 3.5, step: 2.9, ground: 'arcade' as const, shop: 'dark' as const, lit: 0.6, bulbs: gold };
  const b = ctx.batch;
  const H = 4.4 + 3.5 * 3;
  const m = place(x, z, 0);
  const part = (p: THREE.Matrix4, w: number) => {
    use(ctx, p);
    b.add(wallMat(look.wall), BOX, [0, H / 2, -5], [0, 0, 0], [w, H, 10]);
    b.add(M.snow, BOX, [0, H + 0.1, -5], [0, 0, 0], [w, 0.2, 10]);
    face(ctx, p, w, look);
    solid(ctx, p, -w / 2, w / 2, -10, 0, 0, H);
  };
  part(m, 15);
  const a = 0.42;
  for (const s of [-1, 1]) part(child(m, s * (7.5 + Math.cos(a) * 5.6), Math.sin(a) * 5.6, -s * a), 11.6);
  // the green centre bay
  use(ctx, m);
  const green = std(0x2c6a52, 0.7);
  b.add(wallMat(look.wall), BOX, [0, H / 2 + 0.8, 0.4], [0, 0, 0], [5.4, H + 1.6, 0.9]);
  b.add(M.snow, BOX, [0, H + 1.7, 0.4], [0, 0, 0], [5.6, 0.22, 1.1]);
  for (const s of [-1, 1]) b.add(green, BOX, [s * 1.5, 7.6, 0.95], [0, 0, 0], [0.55, 7.4, 0.3]);
  b.add(green, BOX, [0, 11.5, 0.95], [0, 0, 0], [4.4, 1, 0.5]);
  b.add(M.snow, BOX, [0, 12.05, 0.95], [0, 0, 0], [4.4, 0.12, 0.5]);
  for (const k of [-1, 0, 1]) b.add(M.cream, SPHERE, [k * 1, 11.5, 1.2], [0, 0, 0], [0.26, 0.26, 0.08]);
  for (const y of [6.4, 9.6]) b.add(M.windowLit, PLANE, [0, y, 0.88], [0, 0, 0], [2.3, 2.1, 1]);
  board(ctx, m, "ST XAVIER'S COLLEGE", '', '#1f4f3d', '#fff2c8', 0, 4.5, 1.1, 8, 0.9);
  statue(ctx, x, z + 6.4, 1.9, true);
  // forecourt gate and railings on the street
  for (const [p, q] of [[-49.6, x - 3.4], [x + 3.4, -16.4]]) {
    railRun(ctx, p, q, L.fenceZ);
    ctx.colliders.add(p, q, L.fenceZ - 0.2, L.fenceZ + 0.2, 0, 1.4);
    for (let i = p; i < q; i += 0.18) ctx.bulbs.dot([i, L.kerbH + 1.95 - Math.abs(Math.sin(i)) * 0.3, L.fenceZ + 0.08], 0xffe0a0);
  }
  for (const s of [-1, 1]) {
    b.add(M.cream, BOX, [x + s * 3, L.kerbH + 1.9, L.fenceZ], [0, 0, 0], [0.8, 3.8, 0.8]);
    b.add(M.snow, LUMPS[1], [x + s * 3, L.kerbH + 3.9, L.fenceZ], [0, 0, 0], [0.55, 0.24, 0.55]);
    ctx.colliders.addCentered(x + s * 3, L.fenceZ, 0.42, 0.42, 4);
  }
  for (const [tx, tz] of [[-46, -15], [-20, -15], [-42, -20.5], [-24, -20.5]]) tree(ctx, tx, tz, { h: 5, spread: 2, cascade: [0xffe0a0, 0x35d06a], strands: 20 });
  ctx.colliders.add(-50.6, -50, -34, L.fenceZ, 0, 3);
  ctx.colliders.add(-16, -15.4, -34, L.fenceZ, 0, 3);
  ctx.blocks.push({ minX: -50, maxX: -16, minZ: -40, maxZ: -27, landmark: true });
  done(ctx);
}

/** A robed figure on a plinth, plain and pale, with snow on the shoulders. */
export function statue(ctx: Ctx, x: number, z: number, h: number, cross: boolean) {
  const b = ctx.batch;
  const stone = std(0xf2f2f4, 0.55);
  const base = std(0x3a3340, 0.5);
  use(ctx, place(x, z, 0));
  b.add(base, BOX, [0, 0.12, 0], [0, 0, 0], [1.9, 0.24, 1.9]);
  b.add(base, BOX, [0, 0.8, 0], [0, 0, 0], [1.1, 1.3, 1.1]);
  b.add(M.snow, BOX, [0, 1.48, 0], [0, 0, 0], [1.14, 0.08, 1.14]);
  const k = h / 1.8;
  const pts = [[0.34, 0], [0.32, 0.2], [0.25, 0.7], [0.23, 1.05], [0.26, 1.3], [0.17, 1.46], [0.08, 1.52], [0, 1.53]].map(([r, y]) => new THREE.Vector2(r * k, y * k));
  b.add(stone, new THREE.LatheGeometry(pts, 20), [0, 1.5, 0], [0, 0, 0], [1.15, 1, 0.85]);
  b.add(stone, SPHERE, [0, 1.5 + 1.64 * k, 0.03], [0, 0, 0], [0.125 * k, 0.155 * k, 0.135 * k]);
  // a veil or hood falling to the shoulders
  b.add(stone, new THREE.SphereGeometry(0.17 * k, 16, 10, Math.PI * 0.98, Math.PI * 1.04, 0, Math.PI * 0.7), [0, 1.5 + 1.64 * k, 0], [0, 0, 0], [1.05, 1.2, 1.05]);
  if (cross) {
    b.add(stone, CYL, [0.36 * k, 1.5 + 1.48 * k, 0.12], [0, 0, -0.75], [0.06 * k, 0.5 * k, 0.06 * k]);
    b.add(stone, BOX, [0.54 * k, 1.5 + 1.95 * k, 0.14], [0, 0, 0], [0.05, 0.62 * k, 0.05]);
    b.add(stone, BOX, [0.54 * k, 1.5 + 2.06 * k, 0.14], [0, 0, 0], [0.32 * k, 0.05, 0.05]);
  } else for (const s of [-1, 1]) b.add(stone, CYL, [s * 0.11 * k, 1.5 + 1.1 * k, 0.24 * k], [-0.8, 0, s * 0.5], [0.05 * k, 0.36 * k, 0.05 * k]);
  b.add(M.snow, SPHERE, [0, 1.5 + 1.4 * k, 0], [0, 0, 0], [0.27 * k, 0.08 * k, 0.17 * k]);
  ctx.colliders.addCentered(x, z, 0.9, 0.9, 3);
  ctx.pools.add(poolMat(0xfff0d0, 0.45), PLANE, [0, 0.03, 0], [-Math.PI / 2, 0, 0], [5, 5, 1]);
  done(ctx);
}

/** The slim tree of tinsel and gold stars that stands in an office forecourt near the hotel. */
export function coneTree(ctx: Ctx, x: number, z: number, h = 8) {
  const b = ctx.batch;
  const y = L.kerbH;
  b.add(M.pine, new THREE.ConeGeometry(1.35, h, 28), [x, y + h / 2 + 0.3, z]);
  b.add(std(0xc0302c, 0.6), CYL, [x, y + 0.2, z], [0, 0, 0], [1.45, 0.4, 1.45]);
  for (let i = 0; i < 520; i++) {
    const t = i / 520;
    const a = t * Math.PI * 2 * 13;
    const r = 1.42 * (1 - t);
    ctx.bulbs.dot([x + Math.cos(a) * r, y + 0.4 + t * h, z + Math.sin(a) * r], i % 6 ? 0xffc451 : 0x7dff9a);
  }
  for (const r of [0, Math.PI / 2]) ctx.glowBatch.add(glow(0xff4a42, 1.7), STAR_SOLID, [x, y + h + 0.9, z], [0, r, 0], [0.75, 0.75, 0.75]);
  ctx.colliders.addCentered(x, z, 1.4, 1.4, 4);
}
