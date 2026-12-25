import * as THREE from 'three';
import { BOX, PLANE, CYL, SPHERE } from './batch';
import { Ctx } from './ctx';
import { M, glow } from './materials';
import { poolMat } from './buildings';
import { roadTextures, pavementTexture, snowTexture, emblemTexture } from './textures';
import { catenary } from './bulbs';
import { rand, range } from './rng';
import { L, inOpening, streetsOn, stretches } from './layout';
import { BRAND } from './brand';
import { branchArch, garlandArch, railNet, ribbonArch } from './festival';
import { STAR_FRAME, BELL_FRAME, LUMPS } from './shapes';

const FLAT = -Math.PI / 2;
export const GOLD = 0xffc451;

function flat(ctx: Ctx, mat: THREE.Material, x0: number, x1: number, z0: number, z1: number, y: number, rotate = false) {
  const m = new THREE.Mesh(PLANE, mat);
  const w = x1 - x0;
  const d = z1 - z0;
  m.rotation.set(FLAT, 0, rotate ? Math.PI / 2 : 0);
  m.scale.set(rotate ? d : w, rotate ? w : d, 1);
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  m.receiveShadow = true;
  ctx.root.add(m);
}

const FAR = -210; // the road carries on east into the haze
export function buildGround(ctx: Ctx) {
  const tar = roadTextures();
  const roadMat = (len: number) => {
    const map = tar.map.clone();
    const roughnessMap = tar.roughMap.clone();
    map.repeat.set(len / 12, 1);
    roughnessMap.repeat.set(len / 12, 1);
    return new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0.05 });
  };
  flat(ctx, roadMat(L.chowX0 - FAR), FAR, L.chowX0, -L.roadHalf, L.roadHalf, 0);
  flat(ctx, roadMat(400), L.chowX0, L.chowX1, -200, 200, 0.004, true);

  const snowT = snowTexture();
  const snowMat = (w: number, d: number) => {
    const t = snowT.clone();
    t.repeat.set(w / 7, d / 7);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  };
  const paveT = pavementTexture();
  const paveMat = (len: number) => {
    const t = paveT.clone();
    t.repeat.set(len / 4.5, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 });
  };
  for (const side of [1, -1]) {
    const band = (a: number, b: number): [number, number] => (side === 1 ? [a, b] : [-b, -a]);
    for (const [x0, x1] of stretches(side, FAR, L.chowX0)) {
      flat(ctx, snowMat(x1 - x0, 194), x0, x1, ...band(L.roadHalf, 200), L.kerbH - 0.01);
      flat(ctx, paveMat(x1 - x0), x0, x1, ...band(L.roadHalf, L.front + 0.9), L.kerbH);
      kerb(ctx, x0, x1, side);
    }
    for (const s of streetsOn(side)) {
      flat(ctx, roadMat(194), s.x - L.sideHalf, s.x + L.sideHalf, ...band(L.roadHalf, 200), 0, true);
      for (const e of [-1, 1]) {
        const xs = [s.x + e * L.sideHalf, s.x + e * (L.corridor + 0.9)].sort((p, q) => p - q);
        flat(ctx, paveMat(s.end), xs[0], xs[1], ...band(L.front, s.end + 8), L.kerbH + 0.003, true);
        for (let d = L.roadHalf; d < s.end + 6; d += 2) ctx.batch.add(M.kerb, BOX, [s.x + e * (L.sideHalf - 0.02), L.kerbH / 2, side * (d + 1)], [0, Math.PI / 2, 0], [2, L.kerbH + 0.02, 0.24]);
        for (let d = L.roadHalf + 1; d < s.end; d += range(1.6, 4)) ctx.batch.add(M.snow, LUMPS[Math.floor(rand() * 4)], [s.x + e * (L.sideHalf + 0.1), L.kerbH, side * d], [0, 0, 0], [range(0.16, 0.34), range(0.06, 0.15), range(0.5, 1.2)]);
      }
      // a zebra crossing across the mouth, so walking on along Park Street reads clearly
      for (let k = -3; k <= 3; k++) ctx.batch.add(M.frame, BOX, [s.x + k * 0.8, 0.004, side * 8.6], [0, 0, 0], [0.4, 0.012, 2.6]);
    }
  }
  // Chowringhee: pavement on this side, then the Maidan beyond
  for (const s of [1, -1]) {
    const [a, b] = s === 1 ? [L.roadHalf, 200] : [-200, -L.roadHalf];
    flat(ctx, paveMat(194), L.junctionX, L.chowX0, a, b, L.kerbH + 0.003, true);
    for (let z = L.roadHalf; z < 76; z += 2) ctx.batch.add(M.kerb, BOX, [L.chowX0 - 0.02, L.kerbH / 2, s * (z + 1)], [0, Math.PI / 2, 0], [2, L.kerbH + 0.02, 0.24]);
  }
  flat(ctx, snowMat(200, 400), L.chowX1, L.chowX1 + 200, -200, 200, L.kerbH - 0.01);
  flat(ctx, paveMat(400), L.chowX1, L.chowX1 + 4, -200, 200, L.kerbH, true);

  // trodden paths in the park: gate to tree, then on to the stable, stalls and stage
  const path = (x0: number, z0: number, x1: number, z1: number, w: number, y: number) => {
    const t = pavementTexture(77, 0.8);
    const l = Math.hypot(x1 - x0, z1 - z0);
    t.repeat.set(l / 4.5, 1);
    const m = new THREE.Mesh(PLANE, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    const holder = new THREE.Group();
    m.rotation.x = FLAT;
    m.scale.set(l, w, 1);
    m.receiveShadow = true;
    holder.add(m);
    holder.position.set((x0 + x1) / 2, L.kerbH + y, (z0 + z1) / 2);
    holder.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    ctx.root.add(holder);
  };
  path(37, -10, 37, -19, 5, 0.004);
  path(18, -27, 66, -27, 3.4, 0.006);
  path(60, -26, 60, -44, 3.2, 0.008);

  // ploughed banks in the gutters
  for (let i = 0; i < 150; i++) {
    const s = rand() < 0.5 ? 1 : -1;
    const x = range(-100, L.chowX0 - 2);
    if (inOpening(x, s, 1.5)) continue;
    ctx.batch.add(M.snow, LUMPS[i % 4], [x, 0, s * range(5.35, 5.75)], [0, rand() * 6, 0], [range(0.5, 1.5), range(0.1, 0.3), range(0.2, 0.45)]);
  }
}

/** Kerbstones along one stretch, broken by the snow lying on them. */
function kerb(ctx: Ctx, x0: number, x1: number, side: number) {
  M.kerb.map!.repeat.set(1, 1);
  const from = Math.max(x0, -130);
  const n = Math.max(1, Math.round((x1 - from) / 2));
  const w = (x1 - from) / n;
  for (let i = 0; i < n; i++) ctx.batch.add(M.kerb, BOX, [from + w * (i + 0.5), L.kerbH / 2, side * (L.roadHalf - 0.02)], [0, 0, 0], [w, L.kerbH + 0.02, 0.24]);
  for (let x = from; x < x1 - 2.6; x += range(1.4, 3.6)) {
    const l = range(0.8, 2.6);
    ctx.batch.add(M.snow, LUMPS[Math.floor(rand() * 4)], [x + l / 2, L.kerbH, side * (L.roadHalf + range(0, 0.25))], [0, 0, 0], [l / 2, range(0.06, 0.16), range(0.16, 0.38)]);
  }
}

/** Blue and white pavement railings, as on the real street, with gaps at corners and doors. */
export function buildRailings(ctx: Ctx) {
  let net = 0;
  const doors: Record<number, number[]> = { 1: [103, 145, 157, 170, 183, 195, 220], [-1]: [L.gateX, L.cafeX + 3, L.college.x, 178] };
  for (const side of [1, -1]) {
    const z = side * (L.roadHalf + 0.3);
    const w = 6;
    for (let x = -60; x < L.junctionX - w; x += 8) {
      const mid = x + w / 2;
      if (doors[side].some((d) => Math.abs(mid - d) < 7) || L.crossings.some((c) => Math.abs(mid - c) < 4.7) || inOpening(mid, side, 4.6)) continue;
      for (const y of [0.45, 0.98]) ctx.batch.add(M.railBlue, CYL, [mid, L.kerbH + y, z], [0, 0, Math.PI / 2], [0.03, w, 0.03]);
      ctx.batch.add(M.snow, BOX, [mid, L.kerbH + 1.03, z], [0, 0, 0], [w, 0.05, 0.08]);
      for (let p = 0; p <= w; p += 2) ctx.batch.add(M.railBlue, CYL, [x + p, L.kerbH + 0.5, z], [0, 0, 0], [0.045, 1.02, 0.045]);
      for (let p = 0.25; p < w; p += 0.25) ctx.batch.add(M.frame, BOX, [x + p, L.kerbH + 0.71, z], [0, 0, 0], [0.018, 0.52, 0.018]);
      if (net++ % 3) railNet(ctx, x, w, z, net);
      ctx.colliders.add(x, x + w, z - 0.08, z + 0.08, 0, 1.1);
    }
  }
}

const LANTERN = new THREE.CylinderGeometry(0.2, 0.13, 0.42, 6);
const LANTERN_CAP = new THREE.ConeGeometry(0.29, 0.24, 6);

export function buildLamps(ctx: Ctx) {
  const colours = [0xffc451, 0xff4b42, 0xffe0a0, 0x3fd07a, 0xffc451, 0x547dff];
  for (const side of [1, -1]) {
    const z = side * (L.roadHalf + 0.55);
    const xs = Array.from({ length: 30 }, (_, i) => -60 + i * 10).filter((x) => !inOpening(x, side, 0.6) && (side === 1 || Math.abs(x - L.gateX) > 4));
    for (const x of xs) {
      const b = ctx.batch;
      const y = L.kerbH;
      b.add(M.metalDark, CYL, [x, y + 0.3, z], [0, 0, 0], [0.16, 0.6, 0.16]);
      b.add(M.metalDark, CYL, [x, y + 1.9, z], [0, 0, 0], [0.065, 3.2, 0.065]);
      b.add(M.metalDark, SPHERE, [x, y + 0.64, z], [0, 0, 0], [0.13, 0.08, 0.13]);
      b.add(M.metalDark, CYL, [x, y + 3.42, z], [0, 0, 0], [0.16, 0.06, 0.16]);
      ctx.glowBatch.add(glow(0xffb75e, 1.7), LANTERN, [x, y + 3.68, z]);
      b.add(M.metalDark, LANTERN_CAP, [x, y + 4.0, z]);
      b.add(M.snow, LUMPS[0], [x, y + 4.04, z], [0, 0, 0], [0.26, 0.13, 0.26]);
      ctx.pools.add(poolMat(0xffa860, 0.3), PLANE, [x, y + 0.02, z + side * 0.6], [FLAT, 0, 0], [5, 4, 1]);
      ctx.colliders.addCentered(x, z, 0.14, 0.14, 4);
    }
    for (let i = 0; i < xs.length - 1; i++) {
      if (xs[i + 1] - xs[i] > 12) continue;
      const pts = catenary(new THREE.Vector3(xs[i], L.kerbH + 3.95, z), new THREE.Vector3(xs[i + 1], L.kerbH + 3.95, z), 0.75, 22);
      wire(ctx, pts, 0.014);
      pts.slice(1, -1).forEach((p, k) => ctx.bulbs.bulb(p.setY(p.y - 0.09), colours[k % colours.length], 1.05));
    }
  }
}

function wire(ctx: Ctx, pts: THREE.Vector3[], r: number) {
  ctx.batch.add(M.metalDark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, r, 4), [0, 0, 0]);
}

/** Gold star arches from the key art, with a coloured inner row taken from the street photographs. */
export function buildArches(ctx: Ctx) {
  const accents = [0x547dff, 0xcf559e];
  const half = L.roadHalf + 0.95;
  const arc = (t: number, lift: number): [number, number] => [-half + 2 * half * t, 5.4 + lift + Math.sin(Math.PI * t) * 3];
  L.arches.forEach((x, i) => {
    // the photographs never show the same piece twice in a row
    if (i % 4 && x !== L.emblemArch) {
      [ribbonArch, branchArch, garlandArch][(i % 4) - 1](ctx, x, i);
      return;
    }
    const accent = accents[i % accents.length];
    for (const s of [1, -1]) {
      ctx.batch.add(M.metalDark, CYL, [x, 2.9, s * half], [0, 0, 0], [0.09, 5.6, 0.09]);
      ctx.batch.add(M.metalDark, BOX, [x, 0.4, s * half], [0, 0, 0], [0.4, 0.5, 0.4]);
      ctx.batch.add(M.snow, LUMPS[i % 4], [x, 0.66, s * half], [0, 0, 0], [0.26, 0.1, 0.26]);
      ctx.colliders.addCentered(x, s * half, 0.22, 0.22, 5);
      for (let y = 0.8; y < 5.6; y += 0.09) ctx.bulbs.dot([x + Math.cos(y * 7) * 0.13, y, s * half + Math.sin(y * 7) * 0.13], GOLD);
    }
    for (const lift of [0, 0.75]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 30; k++) {
        const [z, y] = arc(k / 30, lift);
        pts.push(new THREE.Vector3(x, y, z));
      }
      wire(ctx, pts, 0.03);
      pts.length = 0;
      for (let k = 1; k < 74; k++) {
        const [z, y] = arc(k / 74, lift);
        ctx.bulbs.bulb([x, y, z], lift ? 0xffd98a : GOLD, 0.95);
      }
    }
    for (let k = 0; k <= 150; k++) {
      const t = k / 150;
      for (const [lift, c] of [[0.3, accent], [0.45, accent]] as const) {
        const [z, y] = arc(t, lift);
        ctx.bulbs.dot([x, y, z], c);
      }
    }
    // stars along the crown
    for (const [t, r] of [[0.5, 0.95], [0.3, 0.52], [0.7, 0.52], [0.13, 0.4], [0.87, 0.4]] as const) {
      const [z, y] = arc(t, t === 0.5 ? 0.9 : 0.4);
      ctx.glowBatch.add(glow(GOLD, 1.9), STAR_FRAME, [x - 0.04, y, z], [0, Math.PI / 2, 0], [r, r, 1]);
    }
    // hanging bells and small stars, at differing heights
    for (let k = 0; k < 6; k++) {
      const t = 0.17 + (k / 5) * 0.66;
      const [z, y] = arc(t, 0);
      const drop = 0.7 + (k % 2) * 0.55;
      for (let d = 0.1; d < drop - 0.3; d += 0.12) ctx.bulbs.dot([x, y - d, z], accent);
      if (k % 2) ctx.glowBatch.add(glow(0xffe3a0, 1.5), BELL_FRAME, [x - 0.04, y - drop - 0.05, z], [0, Math.PI / 2, 0], [0.32, 0.32, 1]);
      else ctx.glowBatch.add(glow(accent, 2), STAR_FRAME, [x - 0.04, y - drop, z], [0, Math.PI / 2, 0], [0.3, 0.3, 1]);
    }
    ctx.lamps.push({ x, y: 6.4, z: 0, color: i % 2 ? 0xffb45c : accent, power: i % 2 ? 60 : 80, reach: 20, decay: 1.7 });
  });

  // round festival emblem on the arch that lines up with the park gate
  const mat = new THREE.MeshBasicMaterial({ map: emblemTexture(BRAND.festival), color: new THREE.Color(1.15, 1.15, 1.15) });
  for (const s of [1, -1]) {
    const e = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), mat);
    e.position.set(L.emblemArch + s * 0.12, 7.35, 0);
    e.rotation.y = (s * Math.PI) / 2;
    ctx.root.add(e);
  }
  ctx.glowBatch.add(glow(GOLD, 1.8), new THREE.TorusGeometry(1, 0.05, 6, 48), [L.emblemArch, 7.35, 0], [0, Math.PI / 2, 0]);
}

/** The tangle overhead: sagging lines from façade to façade and bundled runs along the north side. */
export function buildWires(ctx: Ctx) {
  for (let i = 0; i < 52; i++) {
    const x = range(-60, 224);
    const overPark = x > L.parkStartX - 4 && x < L.parkEndX;
    const a = new THREE.Vector3(x, range(7.5, 10.5), L.front);
    const b = new THREE.Vector3(x + range(-9, 9), range(6.8, 9), overPark ? -L.roadHalf - 1.2 : -L.front);
    wire(ctx, catenary(a, b, range(0.4, 1.2), 10), range(0.012, 0.022));
  }
  for (let k = 0; k < 5; k++) {
    for (let x = -62; x < 212; x += 16) {
      const y = 7.6 + k * 0.14;
      wire(ctx, catenary(new THREE.Vector3(x, y, L.front - 0.55 - k * 0.04), new THREE.Vector3(x + 16, y, L.front - 0.55), range(0.3, 0.9), 8), 0.016);
    }
  }
}

/** The ceiling of white fairy lights strung over the road between the restaurants. */
export function buildCanopy(ctx: Ctx) {
  for (let x = 143; x < 189; x += 1.15) {
    const pts = catenary(new THREE.Vector3(x, 8.7, L.front - 0.2), new THREE.Vector3(x, 8.7, -L.front + 0.2), 0.95, 42);
    pts.forEach((p, i) => ctx.bulbs.dot(p, (i + Math.round(x)) % 9 ? 0xdfe8ff : 0xffe0a0));
  }
}
