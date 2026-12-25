import * as THREE from 'three';
import { mulberry32 } from './rng';
import { BRAND } from './brand';

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return { cv, c: cv.getContext('2d')! };
}

function tex(cv: HTMLCanvasElement, srgb = true, repeat = false) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function blob(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/* ---------------------------------------------------------------- snow ground */
export function snowTexture() {
  const R = mulberry32(11);
  const { cv, c } = canvas(512, 512);
  c.fillStyle = '#eef2fc';
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    blob(c, R() * 512, R() * 512, 6 + R() * 30, `rgba(170,180,225,${0.03 + R() * 0.05})`);
  }
  for (let i = 0; i < 2500; i++) blob(c, R() * 512, R() * 512, 0.6 + R() * 1.2, `rgba(140,150,200,${0.1 + R() * 0.2})`);
  for (let i = 0; i < 600; i++) blob(c, R() * 512, R() * 512, 0.7, 'rgba(255,255,255,0.9)');
  return tex(cv, true, true);
}

/* ---------------------------------------------------------------- road (12 m × 12 m tile) */
export function roadTextures() {
  const R = mulberry32(21);
  const S = 512;
  const px = S / 12; // pixels per metre; u runs along the street, v across
  const col = canvas(S, S);
  const rough = canvas(S, S);
  const c = col.c;
  const r = rough.c;
  c.fillStyle = '#e3e8f6';
  c.fillRect(0, 0, S, S);
  r.fillStyle = '#e6e6e6';
  r.fillRect(0, 0, S, S);
  const lanes = [-4.3, -1.55, 1.55, 4.3];
  const wave = (x: number, k: number) => Math.sin((x / S) * Math.PI * 4 + k) * 3 + Math.sin((x / S) * Math.PI * 10 + k * 2.1) * 1.6;
  const band = (ctx2: Ctx, y: number, w: number, k: number, style: string) => {
    ctx2.strokeStyle = style;
    ctx2.lineWidth = w;
    ctx2.beginPath();
    for (let x = -8; x <= S + 8; x += 8) ctx2.lineTo(x, y + wave(x, k));
    ctx2.stroke();
  };
  lanes.forEach((lane, li) => {
    const y0 = (lane + 6) * px;
    band(c, y0, 2.5 * px, li, 'rgba(92,99,138,0.55)');
    band(c, y0, 2.2 * px, li, 'rgba(66,72,106,0.6)');
    band(r, y0, 2.3 * px, li, 'rgba(70,70,70,0.7)');
    for (let i = 0; i < 260; i++) {
      // broken slush left between the wheels
      const x = R() * S;
      const y = y0 + (R() + R() - 1) * 0.32 * px + wave(x, li);
      const q = 1 + R() * 4;
      blob(c, x, y, q, 'rgba(196,205,230,0.5)');
      blob(r, x, y, q, 'rgba(190,190,190,0.5)');
    }
    for (const off of [-0.76, 0.76]) {
      const y = y0 + off * px;
      for (const [w, a] of [[0.95, 0.2], [0.78, 0.35], [0.6, 0.55]]) {
        band(c, y, w * px, li + off, `rgba(50,55,86,${a})`);
        band(r, y, w * px, li + off, `rgba(40,40,40,${a})`);
      }
      for (let i = 0; i < 60; i++) {
        // crumbs of snow at the edge of each track
        const x = R() * S;
        const s = R() < 0.5 ? -1 : 1;
        const e = y + wave(x, li + off) + s * (0.36 + R() * 0.18) * px;
        const q = 1 + R() * 3.4;
        blob(c, x, e, q, 'rgba(222,229,246,0.85)');
        blob(r, x, e, q, 'rgba(225,225,225,0.85)');
      }
    }
  });
  // faded yellow centre line peeking through the slush
  for (let x = 0; x < S; x += 64) {
    c.fillStyle = 'rgba(214,176,70,0.55)';
    c.fillRect(x + 6, 6 * px - 2, 36, 4);
  }
  for (let i = 0; i < 3000; i++) blob(c, R() * S, R() * S, 0.6 + R(), `rgba(120,125,160,${R() * 0.25})`);
  const map = tex(col.cv, true, true);
  const roughMap = tex(rough.cv, false, true);
  return { map, roughMap };
}

/* ---------------------------------------------------------------- pavement (4.5 m tile) */
export function pavementTexture(seed = 31, worn = 1) {
  const R = mulberry32(seed);
  const S = 512;
  const { cv, c } = canvas(S, S);
  c.fillStyle = '#4c4858';
  c.fillRect(0, 0, S, S);
  const tile = S / 7.5;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const o = ty % 2 ? tile / 2 : 0;
      const v = 118 + R() * 30;
      c.fillStyle = `rgb(${v | 0},${(v - 6) | 0},${(v + 14) | 0})`;
      c.fillRect(tx * tile + o + 2, ty * tile + 2, tile - 4, tile - 4);
    }
  }
  // snow: heavier at the edges (walls, kerb), worn through in the walking line
  for (let i = 0; i < 17000; i++) {
    const x = R() * S;
    const y = R() * S;
    const edge = Math.abs(y - S / 2) / (S / 2);
    const p = 0.18 + (1 - worn) * 0.6 + 0.82 * Math.pow(edge, 1.4);
    if (R() < p) blob(c, x, y, 2 + R() * 6, 'rgb(232,237,251)');
  }
  for (let i = 0; i < 1500; i++) blob(c, R() * S, R() * S, 0.7, 'rgba(255,255,255,0.8)');
  return tex(cv, true, true);
}

/* ---------------------------------------------------------------- blue-and-white kerb */
export function kerbTexture() {
  const R = mulberry32(41);
  const { cv, c } = canvas(256, 64);
  c.fillStyle = '#e6e8ee';
  c.fillRect(0, 0, 128, 64);
  c.fillStyle = '#2a6da6';
  c.fillRect(128, 0, 128, 64);
  for (let i = 0; i < 400; i++) blob(c, R() * 256, R() * 64, 1 + R() * 3, `rgba(60,50,40,${R() * 0.25})`);
  for (let i = 0; i < 200; i++) blob(c, R() * 256, R() * 20, 1 + R() * 4, 'rgba(235,240,252,0.8)');
  return tex(cv, true, true);
}

/* ---------------------------------------------------------------- brick and metro tile */
export function brickTexture() {
  const R = mulberry32(61);
  const { cv, c } = canvas(256, 256);
  c.fillStyle = '#8d8a88';
  c.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) {
    const v = 205 + R() * 50;
    c.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
    c.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
  }
  const t = tex(cv, true, true);
  t.repeat.set(3, 3);
  return t;
}
export function mosaicTexture() {
  const R = mulberry32(62);
  const { cv, c } = canvas(256, 256);
  const inks = ['#2b4c93', '#3a66b4', '#22386e', '#5f8fd0', '#c9d8f0', '#d98a3a'];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const k = (x % 4 === 0 && y % 4 === 0) ? 5 : (x + y) % 8 === 0 ? 4 : Math.floor(R() * 4);
    c.fillStyle = inks[k];
    c.fillRect(x * 16, y * 16, 15, 15);
  }
  const t = tex(cv, true, true);
  t.repeat.set(2, 2);
  return t;
}

/* ---------------------------------------------------------------- weathered plaster */
export function plasterTexture() {
  const R = mulberry32(51);
  const { cv, c } = canvas(256, 256);
  c.fillStyle = '#e4e4e4';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) blob(c, R() * 256, R() * 256, 4 + R() * 22, `rgba(${150 + R() * 60 | 0},${150 + R() * 50 | 0},${150 + R() * 50 | 0},${0.05 + R() * 0.08})`);
  // monsoon streaks running down from ledges
  for (let i = 0; i < 70; i++) {
    const x = R() * 256;
    const y = R() * 256;
    const g = c.createLinearGradient(0, y, 0, y + 40 + R() * 80);
    g.addColorStop(0, 'rgba(90,90,96,0.22)');
    g.addColorStop(1, 'rgba(90,90,96,0)');
    c.fillStyle = g;
    c.fillRect(x, y, 2 + R() * 5, 120);
  }
  return tex(cv, true, true);
}

/* ---------------------------------------------------------------- signs */
export function signTexture(name: string, sub: string, bg: string, fg: string, border = '#d9b25a', aspect = 5) {
  const H = 160;
  const W = Math.round(H * aspect);
  const { cv, c } = canvas(W, H);
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = border;
  c.lineWidth = 4;
  c.strokeRect(9, 9, W - 18, H - 18);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = fg;
  c.shadowBlur = 10;
  c.letterSpacing = '6px';
  c.font = `bold ${sub ? 84 : 98}px ${BRAND.signFont}`;
  c.fillText(name, W / 2, sub ? 68 : 86, W - 70);
  if (sub) {
    c.shadowBlur = 4;
    c.letterSpacing = '4px';
    c.font = `600 25px ${BRAND.signFont}`;
    c.fillText(sub, W / 2, 128, W - 70);
  }
  return tex(cv);
}

export function verticalSignTexture(name: string, bg: string, fg: string) {
  const { cv, c } = canvas(128, 512);
  c.fillStyle = bg;
  c.fillRect(0, 0, 128, 512);
  c.strokeStyle = fg;
  c.lineWidth = 5;
  c.strokeRect(8, 8, 112, 496);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = fg;
  c.shadowBlur = 12;
  c.font = `bold 64px ${BRAND.signFont}`;
  const letters = name.split('');
  const step = 470 / letters.length;
  letters.forEach((ch, i) => c.fillText(ch, 64, 30 + step * (i + 0.5)));
  return tex(cv);
}

export function emblemTexture(lines: string[]) {
  const { cv, c } = canvas(512, 512);
  const g = c.createRadialGradient(256, 256, 40, 256, 256, 256);
  g.addColorStop(0, '#0f6b4a');
  g.addColorStop(1, '#063a2a');
  c.fillStyle = g;
  c.beginPath();
  c.arc(256, 256, 250, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#f5e7a8';
  c.lineWidth = 10;
  c.beginPath();
  c.arc(256, 256, 228, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#fff6cc';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#fff2a0';
  c.shadowBlur = 16;
  const sizes = [46, 86, 52];
  const ys = [150, 256, 360];
  lines.forEach((l, i) => {
    c.font = `bold ${sizes[i] ?? 48}px ${BRAND.signFont}`;
    c.fillText(l, 256, ys[i] ?? 256, 420);
  });
  return tex(cv);
}

/* ---------------------------------------------------------------- shop interiors */
export type ShopKind = 'cafe' | 'books' | 'festive' | 'clothes' | 'music' | 'sweets' | 'dining' | 'dark';

export function interiorTexture(kind: ShopKind, seed = 7) {
  const R = mulberry32(seed + kind.length * 13);
  const W = 512;
  const H = 256;
  const { cv, c } = canvas(W, H);
  const warm = kind === 'dark' ? ['#3a2c3a', '#1b1622'] : ['#ffd49a', '#b8662e'];
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, warm[0]);
  g.addColorStop(1, warm[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // ceiling lamps
  for (let x = 40; x < W; x += 90) {
    const lg = c.createRadialGradient(x, 18, 2, x, 18, 60);
    lg.addColorStop(0, 'rgba(255,244,214,0.6)');
    lg.addColorStop(1, 'rgba(255,230,180,0)');
    c.fillStyle = lg;
    c.fillRect(x - 60, 0, 120, 90);
  }
  // shelves
  c.fillStyle = 'rgba(90,45,25,0.55)';
  for (const y of [70, 120, 170]) c.fillRect(0, y, W, 6);
  const colors = {
    cafe: ['#fff1e0', '#f7b6c8', '#7a3b22', '#f4d27a', '#ffffff'],
    books: ['#2f5fa8', '#b33a3a', '#e3b34a', '#2f7a52', '#6a3f8a', '#e8e0d0'],
    festive: ['#e33b3b', '#f2c94c', '#3bb273', '#4a8ff0', '#ff7ac6'],
    clothes: ['#c0392b', '#2c3e50', '#e1b12c', '#8e44ad', '#f5f6fa'],
    music: ['#1d1d1d', '#c47a2c', '#d9d9d9', '#8b1e2e'],
    sweets: ['#f8e1a1', '#ffb347', '#fff7e0', '#e05a7a', '#9fd18b'],
    dining: ['#7a2030', '#2f5a3a', '#c9a050', '#8a3a24'],
    dark: ['#3a3040'],
  }[kind];
  for (const y of [70, 120, 170]) {
    for (let x = 6; x < W - 10; ) {
      const col = colors[Math.floor(R() * colors.length)];
      c.fillStyle = col;
      if (kind === 'books') {
        const w = 6 + R() * 8;
        const h = 22 + R() * 18;
        c.fillRect(x, y - h, w, h);
        x += w + 1;
      } else if (kind === 'cafe' || kind === 'sweets') {
        // cakes and pastries
        const w = 26 + R() * 18;
        const h = 14 + R() * 18;
        c.fillRect(x, y - h, w, h);
        c.fillStyle = 'rgba(255,255,255,0.8)';
        c.fillRect(x, y - h, w, 4);
        if (R() < 0.5) blob(c, x + w / 2, y - h - 4, 4, '#d6324a');
        x += w + 8;
      } else if (kind === 'festive') {
        blob(c, x + 9, y - 10, 8 + R() * 3, col);
        blob(c, x + 6, y - 13, 2, 'rgba(255,255,255,0.8)');
        x += 22;
      } else if (kind === 'clothes') {
        c.beginPath();
        c.moveTo(x, y - 45);
        c.lineTo(x + 26, y - 45);
        c.lineTo(x + 30, y);
        c.lineTo(x - 4, y);
        c.fill();
        x += 34;
      } else if (kind === 'music') {
        c.fillRect(x, y - 30, 18, 30);
        x += 26;
      } else if (kind === 'dining') {
        // bottles behind the bar
        c.fillRect(x, y - 24, 8, 24);
        c.fillRect(x + 2, y - 33, 4, 10);
        x += 15;
      } else x += 40;
    }
  }
  // counter
  c.fillStyle = kind === 'dark' ? '#140f18' : 'rgba(110,52,30,0.85)';
  c.fillRect(0, 200, W, 56);
  c.fillStyle = 'rgba(255,230,190,0.5)';
  c.fillRect(0, 200, W, 3);
  if (kind === 'cafe') {
    // glass cake display along the window
    for (let x = 20; x < W; x += 60) {
      c.fillStyle = ['#fff3e6', '#f6b9cc', '#6b3420', '#f7d98a'][Math.floor(R() * 4)];
      c.beginPath();
      c.ellipse(x + 20, 198, 20, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(x, 182, 40, 16);
      blob(c, x + 20, 178, 3.5, '#c8243c');
    }
  }
  // a couple of patrons in silhouette
  if (kind !== 'dark') {
    for (let i = 0; i < 2 + Math.floor(R() * 2); i++) {
      const x = 60 + R() * (W - 120);
      const s = 0.8 + R() * 0.3;
      c.fillStyle = 'rgba(60,28,20,0.55)';
      blob(c, x, 140 * s + 30, 13 * s, 'rgba(60,28,20,0.55)');
      c.beginPath();
      c.ellipse(x, 215, 26 * s, 50 * s, 0, Math.PI, 0);
      c.fill();
    }
  }
  // window mullions
  c.fillStyle = 'rgba(30,18,18,0.85)';
  for (let x = 0; x <= W; x += W / 4) c.fillRect(x - 3, 0, 6, H);
  c.fillRect(0, 0, W, 5);
  return tex(cv);
}

/* ---------------------------------------------------------------- windows & shutters */
export function windowLitTexture() {
  const { cv, c } = canvas(128, 192);
  const g = c.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#ffdca6');
  g.addColorStop(1, '#d9813a');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 192);
  c.fillStyle = 'rgba(150,40,40,0.55)';
  c.fillRect(0, 0, 26, 192);
  c.fillRect(102, 0, 26, 192);
  c.fillStyle = '#3a2a2a';
  c.fillRect(60, 0, 8, 192);
  c.fillRect(0, 70, 128, 8);
  return tex(cv);
}

export function shutterTexture() {
  const { cv, c } = canvas(64, 128);
  c.fillStyle = '#2f6b4f';
  c.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 7) {
    c.fillStyle = 'rgba(10,30,20,0.55)';
    c.fillRect(4, y, 56, 2);
    c.fillStyle = 'rgba(160,220,190,0.25)';
    c.fillRect(4, y + 2, 56, 1);
  }
  c.strokeStyle = '#1d4031';
  c.lineWidth = 6;
  c.strokeRect(0, 0, 64, 128);
  return tex(cv);
}

export function awningTexture(a: string, b: string) {
  const { cv, c } = canvas(64, 256);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? a : b;
    c.fillRect(0, i * 32, 64, 32);
  }
  return tex(cv);
}

/* ---------------------------------------------------------------- glows */
export function glowTexture() {
  const { cv, c } = canvas(64, 64);
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return tex(cv, false);
}

export function washTexture() {
  const { cv, c } = canvas(8, 128);
  const g = c.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 8, 128);
  return tex(cv, false);
}

export function poolTexture() {
  const { cv, c } = canvas(128, 128);
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return tex(cv, false);
}

export function backdropTexture() {
  const R = mulberry32(61);
  const { cv, c } = canvas(1024, 512);
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1a1960');
  g.addColorStop(0.6, '#5a1f7a');
  g.addColorStop(1, '#b02c78');
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 160; i++) blob(c, R() * 1024, R() * 512, 1 + R() * 2.5, 'rgba(255,255,255,0.8)');
  c.fillStyle = '#fff4d8';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#ffd27a';
  c.shadowBlur = 24;
  c.font = `bold 110px ${BRAND.signFont}`;
  c.fillText('Carols Tonight', 512, 230);
  c.font = `600 44px ${BRAND.signFont}`;
  c.fillText('ALL ARE WELCOME', 512, 330);
  return tex(cv);
}

/** Café ledge snow, kept as a live canvas so the player can later draw through it. */
export function ledgeSnowCanvas() {
  const R = mulberry32(71);
  const { cv, c } = canvas(1024, 64);
  c.fillStyle = '#eef3ff';
  c.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 600; i++) blob(c, R() * 1024, R() * 64, 1 + R() * 4, `rgba(175,185,225,${R() * 0.25})`);
  const t = tex(cv);
  return { canvas: cv, ctx: c, texture: t };
}
