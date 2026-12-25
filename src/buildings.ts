import * as THREE from 'three';
import { BOX, PLANE, CYL, V3 } from './batch';
import { Ctx } from './ctx';
import { M, wallMat, interiorMat, signMat, awningMat, POOL_TEX, WASH_TEX, std as stdCached } from './materials';
import { ShopKind, verticalSignTexture, ledgeSnowCanvas } from './textures';
import { rand, range } from './rng';
import { L } from './layout';

const GF = 4.2; // ground-floor height
const FH = 3.3; // upper-floor height
const AH = 0.62; // awning rise
const AD = 1.55; // awning reach

export interface BuildingSpec {
  cx: number;
  width: number;
  floors: number;
  color: number;
  side: 1 | -1;
  shop: ShopKind;
  sign: string;
  sub?: string;
  signBg: string;
  signFg: string;
  depth?: number;
  awning?: [string, string];
  net?: number; // fairy-light net colour over the façade
  netFloors?: number;
  strand?: number[]; // a strand of bulbs at door height, alternating colours
  columns?: boolean;
  balcony?: boolean;
  projSign?: string;
  roofBulbs?: number[];
  lit?: number;
  cafe?: boolean;
  frontZ?: number; // overrides the street façade line
  at?: { x: number; z: number; rot: number }; // free placement, for side streets
  flank?: 1 | -1; // which end (local x) stands on a corner and gets a lit side window
}

const quarterCyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true, 0, Math.PI / 2);
const snowQuarter = new THREE.CylinderGeometry(1.05, 1.05, 1, 18, 1, true, Math.PI * 0.2, Math.PI * 0.3);
const quarterDisk = new THREE.CircleGeometry(1, 16, 0, Math.PI / 2);

export function buildBuilding(s: BuildingSpec, ctx: Ctx) {
  const { batch, bulbs } = ctx;
  const W = s.width;
  const D = s.depth ?? 12;
  const H = GF + FH * s.floors;
  const base = s.at
    ? new THREE.Matrix4().makeRotationY(s.at.rot).setPosition(s.at.x, L.kerbH, s.at.z)
    : new THREE.Matrix4().makeRotationY(s.side === 1 ? Math.PI : 0).setPosition(s.cx, L.kerbH, s.frontZ ?? s.side * L.front);
  footprint(ctx, base, W, D);
  batch.base.copy(base);
  ctx.glowBatch.base.copy(base);
  const wall = wallMat(s.color);
  const trim = stdCached(new THREE.Color(s.color).lerp(new THREE.Color(0xffffff), 0.45).getHex(), 0.75);

  // body: upper storeys flush with the façade line, ground floor recessed behind columns
  batch.add(wall, BOX, [0, GF + (H - GF) / 2, -D / 2], [0, 0, 0], [W, H - GF, D]);
  batch.add(wall, BOX, [0, GF / 2, -D / 2 - 0.45], [0, 0, 0], [W, GF, D - 0.9]);
  batch.add(trim, BOX, [-W / 2 + 0.22, GF / 2, -0.45], [0, 0, 0], [0.44, GF, 0.9]);
  batch.add(trim, BOX, [W / 2 - 0.22, GF / 2, -0.45], [0, 0, 0], [0.44, GF, 0.9]);

  // shop window with interior
  const winH = GF - 1.05;
  batch.add(interiorMat(s.shop, Math.max(1, Math.round((W - 0.9) / 6.3))), PLANE, [0, winH / 2 + 0.25, -0.88], [0, 0, 0], [W - 0.9, winH, 1]);
  batch.add(M.mullion, BOX, [0, 0.15, -0.8], [0, 0, 0], [W - 0.9, 0.3, 0.16]);
  // fascia sign
  const sign = new THREE.Mesh(PLANE, signMat(s.sign, s.sub ?? '', s.signBg, s.signFg, (W - 0.9) / 0.95));
  sign.scale.set(W - 0.9, 0.95, 1);
  sign.position.set(0, GF - 0.5, 0.03);
  sign.applyMatrix4(base);
  ctx.root.add(sign);
  batch.add(M.metalDark, BOX, [0, GF - 0.5, -0.02], [0, 0, 0], [W - 0.7, 1.05, 0.08]);

  // fluted columns along the front (Park Street colonial arcade)
  if (s.columns) {
    const n = Math.max(2, Math.round(W / 3.2));
    for (let i = 0; i <= n; i++) {
      const x = -W / 2 + 0.55 + ((W - 1.1) * i) / n;
      batch.add(M.cream, CYL, [x, (GF - 1) / 2, -0.32], [0, 0, 0], [0.26, GF - 1, 0.26]);
      batch.add(M.cream, BOX, [x, 0.12, -0.32], [0, 0, 0], [0.7, 0.24, 0.7]);
      batch.add(M.cream, BOX, [x, GF - 0.98, -0.32], [0, 0, 0], [0.66, 0.16, 0.66]);
      const w = base.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, -0.32));
      const p = new THREE.Vector3().setFromMatrixPosition(w);
      ctx.colliders.addCentered(p.x, p.z, 0.3, 0.3, 3);
      // white fairy wrap on columns
      if (s.net) for (let y = 0.4; y < GF - 1.1; y += 0.16) bulbs.dot([x + Math.cos(y * 9) * 0.28, y, -0.32 + Math.sin(y * 9) * 0.28], s.net, base);
    }
  }

  // cornice and floor ledges, each with settled snow
  for (let f = 0; f <= s.floors; f++) {
    const y = GF + f * FH;
    if (f === s.floors) break;
    batch.add(trim, BOX, [0, y, 0.18], [0, 0, 0], [W + 0.2, 0.22, 0.42]);
    batch.add(M.snow, BOX, [0, y + 0.16, 0.2], [0, 0, 0], [W + 0.1, 0.1, 0.36]);
  }

  // upper windows
  const nWin = Math.max(1, Math.floor((W - 0.8) / 2.5));
  const spacing = W / nWin;
  for (let fl = 0; fl < s.floors; fl++) {
    const y0 = GF + fl * FH + 0.75;
    const balcony = s.balcony && fl % 2 === 0;
    for (let j = 0; j < nWin; j++) {
      const x = -W / 2 + spacing * (j + 0.5);
      const lit = rand() < (s.lit ?? 0.45);
      batch.add(lit ? M.windowLit : M.windowDark, PLANE, [x, y0 + 0.95, 0.02], [0, 0, 0], [1.1, 1.9, 1]);
      // frame
      batch.add(M.frame, BOX, [x, y0 + 1.92, 0.06], [0, 0, 0], [1.3, 0.1, 0.12]);
      batch.add(M.frame, BOX, [x - 0.6, y0 + 0.95, 0.06], [0, 0, 0], [0.1, 1.95, 0.12]);
      batch.add(M.frame, BOX, [x + 0.6, y0 + 0.95, 0.06], [0, 0, 0], [0.1, 1.95, 0.12]);
      // arched hood on colonial frontages
      if (s.columns) {
        batch.add(trim, BOX, [x, y0 + 2.12, 0.14], [0, 0, 0], [1.6, 0.12, 0.3]);
        batch.add(M.snow, BOX, [x, y0 + 2.21, 0.15], [0, 0, 0], [1.54, 0.07, 0.28]);
        batch.add(trim, BOX, [x, y0 + 2.02, 0.09], [0, 0, 0], [1.3, 0.12, 0.18]);
      }
      // sill with snow
      if (!balcony) {
        batch.add(trim, BOX, [x, y0 - 0.05, 0.14], [0, 0, 0], [1.45, 0.12, 0.3]);
        batch.add(M.snow, BOX, [x, y0 + 0.04, 0.15], [0, 0, 0], [1.38, 0.08, 0.26]);
      }
      // green louvred shutters, half open
      if (rand() < 0.65) {
        const a = range(0.25, 0.9);
        batch.add(M.shutter, BOX, [x - 0.62 - Math.sin(a) * 0.27, y0 + 0.95, 0.05 + Math.sin(a) * 0.27], [0, a, 0], [0.56, 1.9, 0.04]);
        batch.add(M.shutter, BOX, [x + 0.62 + Math.sin(a) * 0.27, y0 + 0.95, 0.05 + Math.sin(a) * 0.27], [0, -a, 0], [0.56, 1.9, 0.04]);
      }
      // window air-conditioner, a very Kolkata silhouette
      if (rand() < 0.18 && !balcony) {
        const ax = x + (rand() < 0.5 ? -0.25 : 0.25);
        batch.add(M.acUnit, BOX, [ax, y0 - 0.38, 0.28], [0, 0, 0], [0.75, 0.5, 0.5]);
        batch.add(M.snow, BOX, [ax, y0 - 0.09, 0.28], [0, 0, 0], [0.72, 0.08, 0.48]);
      }
    }
    if (balcony) {
      const bw = W * 0.82;
      const by = GF + fl * FH + 0.12;
      batch.add(trim, BOX, [0, by, 0.55], [0, 0, 0], [bw, 0.16, 1.1]);
      batch.add(M.snow, BOX, [0, by + 0.1, 0.62], [0, 0, 0], [bw - 0.05, 0.06, 0.9]);
      batch.add(M.railGreen, BOX, [0, by + 1.0, 1.06], [0, 0, 0], [bw, 0.06, 0.06]);
      batch.add(M.snow, BOX, [0, by + 1.06, 1.06], [0, 0, 0], [bw, 0.05, 0.08]);
      for (let x = -bw / 2; x <= bw / 2 + 0.01; x += 0.16) batch.add(M.railGreen, BOX, [x, by + 0.55, 1.06], [0, 0, 0], [0.035, 0.9, 0.035]);
    }
  }

  // gable windows, seen wherever a building ends or rises above its neighbour
  for (const sx of [-1, 1]) for (let fl = 0; fl < s.floors; fl++) for (let j = 0; j < 4; j++) {
    const z = -D * (0.14 + j * 0.24);
    const y = GF + fl * FH + 1.7;
    const X = (sx * W) / 2;
    batch.add(rand() < 0.35 ? M.windowLit : M.windowDark, PLANE, [X + sx * 0.02, y, z], [0, (sx * Math.PI) / 2, 0], [1, 1.7, 1]);
    batch.add(trim, BOX, [X, y - 0.92, z], [0, 0, 0], [0.3, 0.12, 1.3]);
    batch.add(M.snow, BOX, [X + sx * 0.03, y - 0.83, z], [0, 0, 0], [0.24, 0.07, 1.24]);
    batch.add(trim, BOX, [X, y + 0.93, z], [0, 0, 0], [0.2, 0.14, 1.3]);
  }

  if (s.flank) {
    const X = (s.flank * W) / 2;
    batch.add(interiorMat(s.shop, 1), PLANE, [X + s.flank * 0.03, 1.75, -D * 0.55], [0, (s.flank * Math.PI) / 2, 0], [D * 0.6, 2.5, 1]);
    batch.add(trim, BOX, [X, 0.36, -D * 0.55], [0, 0, 0], [0.24, 0.24, D * 0.64]);
    batch.add(trim, BOX, [X, 3.15, -D * 0.55], [0, 0, 0], [0.4, 0.22, D * 0.66]);
    batch.add(M.snow, BOX, [X, 3.3, -D * 0.55], [0, 0, 0], [0.36, 0.09, D * 0.64]);
    for (let y = 0.5; y < H; y += 1.1) batch.add(trim, BOX, [X - s.flank * 0.12, y, -0.12], [0, 0, 0], [0.42, 0.7, 0.42]);
  }

  // parapet and roof snow
  batch.add(trim, BOX, [0, H + 0.45, -0.15], [0, 0, 0], [W, 0.9, 0.3]);
  batch.add(M.snow, BOX, [0, H + 0.96, -0.15], [0, 0, 0], [W + 0.06, 0.16, 0.38]);
  batch.add(M.snow, BOX, [0, H + 0.1, -D / 2 - 0.2], [0, 0, 0], [W - 0.2, 0.2, D - 0.6]);

  if (s.roofBulbs) {
    let k = 0;
    for (let x = -W / 2 + 0.15; x < W / 2; x += 0.42) bulbs.bulb([x, H + 1.12, 0.06], s.roofBulbs[k++ % s.roofBulbs.length], 1, base);
    for (let y = H + 0.9; y > GF + 0.3; y -= 0.42) {
      bulbs.bulb([-W / 2 + 0.05, y, 0.08], s.roofBulbs[k++ % s.roofBulbs.length], 1, base);
      bulbs.bulb([W / 2 - 0.05, y, 0.08], s.roofBulbs[k++ % s.roofBulbs.length], 1, base);
    }
  }

  // fairy-light net hanging over the upper storeys
  if (s.net) {
    const top = H + 0.6;
    const bottom = Math.max(GF + 0.2, H - (s.netFloors ?? s.floors) * FH);
    for (let x = -W / 2 + 0.2; x < W / 2; x += 0.5) {
      for (let y = bottom; y < top; y += 0.46) {
        const droop = Math.sin((x / W) * Math.PI * 6) * 0.08;
        bulbs.dot([x + (rand() - 0.5) * 0.06, y + droop, 0.32 + rand() * 0.05], s.net, base);
      }
    }
  }

  // a strand of coloured bulbs at door height (the Flurys-style purple and green line)
  if (s.strand) {
    let k = 0;
    for (let x = -W / 2 + 0.3; x < W / 2 - 0.2; x += 0.09) {
      const y = GF - 1.25 - Math.sin(((x + W / 2) / W) * Math.PI * 4) * 0.05;
      bulbs.dot([x, y, 0.06], s.strand[Math.floor(k++ / 14) % s.strand.length], base);
    }
  }

  // rounded striped awning with snow along its crown
  if (s.awning) {
    const aw = W - 0.8;
    const ay = GF - 1.12 - AH;
    const mat = awningMat(s.awning[0], s.awning[1]);
    batch.add(mat, quarterCyl, [0, ay, 0], [0, 0, Math.PI / 2], [AH, aw, AD]);
    batch.add(mat, quarterDisk, [-aw / 2, ay, 0], [0, -Math.PI / 2, 0], [AD, AH, 1]);
    batch.add(mat, quarterDisk, [aw / 2, ay, 0], [0, -Math.PI / 2, 0], [AD, AH, 1]);
    batch.add(mat, BOX, [0, ay - 0.1, AD], [0, 0, 0], [aw, 0.2, 0.03]);
    batch.add(M.snow, snowQuarter, [0, ay, 0], [0, 0, Math.PI / 2], [AH * 1.03, aw - 0.1, AD * 1.02]);
    batch.add(M.snow, BOX, [0, ay + AH + 0.02, 0.2], [0, 0, 0], [aw - 0.1, 0.1, 0.4]);
    // world-space shelter so snowfall stops underneath
    const p1 = new THREE.Vector3(-aw / 2, 0, 0).applyMatrix4(base);
    const p2 = new THREE.Vector3(aw / 2, 0, 2.0).applyMatrix4(base);
    ctx.shelters.push({ minX: Math.min(p1.x, p2.x), maxX: Math.max(p1.x, p2.x), minZ: Math.min(p1.z, p2.z), maxZ: Math.max(p1.z, p2.z), y: ay + AH });
    ctx.colliders.add(p1.x, p2.x, p1.z, p2.z, ay - 0.25, GF); // keeps the camera out of the canvas
  }

  // projecting vertical sign
  if (s.projSign) {
    const t = verticalSignTexture(s.projSign, '#1b2a5a', '#7fd6ff');
    const mat = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.4 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.75), [M.metalDark, M.metalDark, M.metalDark, M.metalDark, M.metalDark, M.metalDark]);
    const face = new THREE.PlaneGeometry(0.75, 2.6);
    const f1 = new THREE.Mesh(face, mat);
    f1.rotation.y = Math.PI / 2;
    f1.position.x = 0.065;
    const f2 = f1.clone();
    f2.rotation.y = -Math.PI / 2;
    f2.position.x = -0.065;
    m.add(f1, f2);
    m.position.set(W / 2 - 0.9, GF + 1.9, 0.6);
    m.applyMatrix4(base);
    ctx.root.add(m);
  }

  // warm wash climbing the façade from the shopfront lamps
  ctx.pools.base.copy(base);
  ctx.pools.add(washMat(s.shop === 'dark' ? 0x7a78c8 : 0xffa45c, s.shop === 'dark' ? 0.12 : 0.3), PLANE, [0, GF + 3.6, 0.025], [0, 0, 0], [W, 7.2, 1]);
  // warm light pool spilling onto the pavement
  ctx.pools.add(poolMat(s.shop === 'dark' ? 0x553355 : 0xffa860, s.cafe ? 0.4 : 0.5), PLANE, [0, 0.015, 1.7], [-Math.PI / 2, 0, 0], [W * 1.05, 4.2, 1]);
  ctx.pools.base.identity();

  // colliders: ground floor (recessed) and upper body
  const a = new THREE.Vector3(-W / 2, 0, -D).applyMatrix4(base);
  const b = new THREE.Vector3(W / 2, 0, -0.75).applyMatrix4(base);
  ctx.colliders.add(a.x, b.x, a.z, b.z, 0, GF);
  const c2 = new THREE.Vector3(W / 2, 0, 0).applyMatrix4(base);
  ctx.colliders.add(a.x, c2.x, a.z, c2.z, GF, H + 1);
  const e1 = new THREE.Vector3(-W / 2, 0, -0.9).applyMatrix4(base);
  const e2 = new THREE.Vector3(-W / 2 + 0.44, 0, 0).applyMatrix4(base);
  ctx.colliders.add(e1.x, e2.x, e1.z, e2.z, 0, GF);
  const e3 = new THREE.Vector3(W / 2 - 0.44, 0, -0.9).applyMatrix4(base);
  const e4 = new THREE.Vector3(W / 2, 0, 0).applyMatrix4(base);
  ctx.colliders.add(e3.x, e4.x, e3.z, e4.z, 0, GF);

  if (s.cafe) cafeExtras(ctx, base, W);

  batch.base.identity();
  ctx.glowBatch.base.identity();
}

/** Record a building's outline for the map. */
export function footprint(ctx: Ctx, m: THREE.Matrix4, W: number, D: number, landmark = false) {
  const a = new THREE.Vector3(-W / 2, 0, 0).applyMatrix4(m);
  const b = new THREE.Vector3(W / 2, 0, -D).applyMatrix4(m);
  ctx.blocks.push({ minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z), landmark });
}

const washCache = new Map<string, THREE.MeshBasicMaterial>();
function washMat(hex: number, opacity: number) {
  const k = `${hex}-${opacity}`;
  let m = washCache.get(k);
  if (!m) washCache.set(k, (m = new THREE.MeshBasicMaterial({ color: hex, map: WASH_TEX, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })));
  return m;
}

const poolCache = new Map<string, THREE.MeshBasicMaterial>();
export function poolMat(hex: number, opacity: number) {
  const k = `${hex}-${opacity}`;
  let m = poolCache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hex, map: POOL_TEX, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    poolCache.set(k, m);
  }
  return m;
}

/** The hero café: window bench, a drawable snowy ledge, a cake-box sign, and warm light that reaches faces. */
export function cafeExtras(ctx: Ctx, base: THREE.Matrix4, W: number, ledgeX = 0, ledgeW = W - 1.2, queue = false) {
  const b = ctx.batch;
  // window ledge (the drawable snow strip sits on top)
  b.add(M.cream, BOX, [ledgeX, 1.05, -0.62], [0, 0, 0], [ledgeW, 0.12, 0.5]);
  const ledge = ledgeSnowCanvas();
  const ledgeMat = new THREE.MeshStandardMaterial({ map: ledge.texture, roughness: 0.85 });
  const lm = new THREE.Mesh(new THREE.BoxGeometry(ledgeW - 0.1, 0.07, 0.44), ledgeMat);
  lm.position.set(ledgeX, 1.145, -0.62);
  lm.applyMatrix4(base);
  lm.receiveShadow = true;
  ctx.root.add(lm);
  ctx.ledge = { ...ledge, mesh: lm };

  // window bench, facing the street (and the tree beyond the park gate)
  // one side of the front stays clear where people queue
  for (const bx of queue ? [-W / 4] : [-W / 4, W / 4]) {
    b.add(M.wood, BOX, [bx, 0.48, 0.55], [0, 0, 0], [2.4, 0.08, 0.5]);
    b.add(M.wood, BOX, [bx, 0.82, 0.3], [-0.15, 0, 0], [2.4, 0.4, 0.06]);
    for (const lx of [-1.05, 1.05]) b.add(M.metalDark, BOX, [bx + lx, 0.24, 0.55], [0, 0, 0], [0.07, 0.48, 0.45]);
    b.add(M.snow, BOX, [bx + 0.7, 0.54, 0.62], [0, 0, 0], [0.8, 0.04, 0.3]);
    const p = new THREE.Vector3(bx, 0, 0.5).applyMatrix4(base);
    ctx.colliders.addCentered(p.x, p.z, 1.25, 0.32, 1);
  }
  // planters with little snow-capped trees either side of the door
  for (const px of queue ? [-W / 2 + 1.0] : [-W / 2 + 1.0, W / 2 - 1.0]) {
    b.add(M.wood, BOX, [px, 0.35, 0.45], [0, 0, 0], [0.7, 0.7, 0.7]);
    b.add(M.pine, new THREE.ConeGeometry(0.45, 1.3, 10), [px, 1.35, 0.45]);
    b.add(M.snow, new THREE.ConeGeometry(0.28, 0.45, 10), [px, 1.85, 0.45]);
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const a = t * Math.PI * 7;
      ctx.bulbs.dot([px + Math.cos(a) * 0.42 * (1 - t), 0.75 + t * 1.25, 0.45 + Math.sin(a) * 0.42 * (1 - t)], [0xffd27a, 0xff4a5a, 0x7dff9a][i % 3], base);
    }
    const p = new THREE.Vector3(px, 0, 0.45).applyMatrix4(base);
    ctx.colliders.addCentered(p.x, p.z, 0.4, 0.4, 1.5);
  }
  // projecting decoration: a giant glowing cake box hanging from the corner, original to this café
  const cx = W / 2 - 1.4;
  const cy = GF + 1.6;
  b.add(std(0xf6efe6, 0.6), BOX, [cx, cy, 1.2], [0, 0.15, 0], [1.4, 1.0, 1.4]);
  b.add(std(0xc8243c, 0.5), BOX, [cx, cy, 1.2], [0, 0.15, 0], [1.42, 1.02, 0.18]);
  b.add(std(0xc8243c, 0.5), BOX, [cx, cy, 1.2], [0, 0.15, 0], [0.18, 1.02, 1.42]);
  b.add(M.snow, BOX, [cx, cy + 0.56, 1.2], [0, 0.15, 0], [1.38, 0.12, 1.38]);
  b.add(M.metalDark, BOX, [cx, cy + 0.95, 0.6], [0, 0, 0], [0.08, 0.08, 1.4]);
  b.add(std(0xc8243c, 0.5), new THREE.TorusGeometry(0.22, 0.07, 8, 16), [cx - 0.2, cy + 0.62, 1.2], [0, 0.15, 0.6]);
  b.add(std(0xc8243c, 0.5), new THREE.TorusGeometry(0.22, 0.07, 8, 16), [cx + 0.2, cy + 0.62, 1.2], [0, 0.15, -0.6]);
  // outline it in light so it catches the eye from the pavement
  const edges: V3[] = [];
  for (let i = 0; i < 4; i++) {
    const a = 0.15 + (i * Math.PI) / 2;
    edges.push([cx + Math.cos(a) * 0.99, cy - 0.5, 1.2 + Math.sin(a) * 0.99]);
  }
  for (let i = 0; i < 4; i++) {
    const p = edges[i];
    const q = edges[(i + 1) % 4];
    for (let t = 0; t < 1; t += 0.08) {
      ctx.bulbs.dot([p[0] + (q[0] - p[0]) * t, p[1], p[2] + (q[2] - p[2]) * t], 0xffe2a0, base);
      ctx.bulbs.dot([p[0] + (q[0] - p[0]) * t, p[1] + 1.02, p[2] + (q[2] - p[2]) * t], 0xffe2a0, base);
    }
  }

  // warm interior light so faces at the window read warm against the blue street
  for (const k of [-1, 1]) {
    const p = new THREE.Vector3(k * W * 0.36, 1.7, 1.1).applyMatrix4(base);
    ctx.lamps.push({ x: p.x, y: p.y, z: p.z, color: 0xffb070, power: 6, reach: 9, decay: 1.5 });
  }
}

function std(hex: number, rough: number) {
  return stdCached(hex, rough);
}
