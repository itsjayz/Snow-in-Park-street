import * as THREE from 'three';
import * as T from './textures';

const plaster = T.plasterTexture();

export const M = {
  snow: new THREE.MeshStandardMaterial({ color: 0xeef3ff, roughness: 0.88 }),
  snowGround: (() => {
    const t = T.snowTexture();
    t.repeat.set(60, 60);
    return new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: 0.9 });
  })(),
  metalDark: new THREE.MeshStandardMaterial({ color: 0x22242e, roughness: 0.5, metalness: 0.6 }),
  railGreen: new THREE.MeshStandardMaterial({ color: 0x2c5a45, roughness: 0.55, metalness: 0.3 }),
  railBlue: new THREE.MeshStandardMaterial({ color: 0x2f86b8, roughness: 0.5, metalness: 0.25 }),
  brick: new THREE.MeshStandardMaterial({ map: T.brickTexture(), color: 0xb8232c, roughness: 0.75 }),
  brickPale: new THREE.MeshStandardMaterial({ map: T.brickTexture(), color: 0xf0e6e0, roughness: 0.75 }),
  mosaic: new THREE.MeshStandardMaterial({ map: T.mosaicTexture(), roughness: 0.45 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.7 }),
  frame: new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.6 }),
  mullion: new THREE.MeshStandardMaterial({ color: 0x2a1c1c, roughness: 0.6 }),
  windowDark: new THREE.MeshStandardMaterial({ color: 0x1a2140, roughness: 0.25, metalness: 0.4, emissive: 0x0b1030, emissiveIntensity: 1 }),
  windowLit: (() => {
    const t = T.windowLitTexture();
    return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.15 });
  })(),
  shutter: new THREE.MeshStandardMaterial({ map: T.shutterTexture(), roughness: 0.7 }),
  acUnit: new THREE.MeshStandardMaterial({ color: 0xb9bcc4, roughness: 0.5, metalness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b3f26, roughness: 0.7 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x4a3a34, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3f7356, roughness: 0.85 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x1b4a34, roughness: 0.8 }),
  asphaltSide: new THREE.MeshStandardMaterial({ color: 0x3a3a48, roughness: 0.9 }),
  kerb: (() => {
    const t = T.kerbTexture();
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 });
  })(),
  glass: new THREE.MeshStandardMaterial({ color: 0x101828, roughness: 0.1, metalness: 0.6 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd0d4dc, roughness: 0.2, metalness: 1 }),
  canopy: new THREE.MeshStandardMaterial({ color: 0xf4f4f8, roughness: 0.7, side: THREE.DoubleSide }),
  chairWhite: new THREE.MeshStandardMaterial({ color: 0xe8e8ee, roughness: 0.5 }),
  chairRed: new THREE.MeshStandardMaterial({ color: 0xb8262e, roughness: 0.5 }),
  stage: new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.7 }),
};

const plasterCache = new Map<number, THREE.MeshStandardMaterial>();
/** Weathered façade plaster in a given colour. */
export function wallMat(hex: number) {
  let m = plasterCache.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, map: plaster, roughness: 0.85 });
    plasterCache.set(hex, m);
  }
  return m;
}

const floodCache = new Map<string, THREE.MeshStandardMaterial>();
/** Landmark walls carry a little warm floodlight of their own, so their colours read at night without glare on the street. */
export function floodlit(hex: number) {
  return flood(hex, 0.2, plaster);
}
export const floodTrim = (hex: number) => flood(hex, 0.17, null);
function flood(hex: number, k: number, map: THREE.Texture | null) {
  const key = `${hex}-${k}`;
  let m = floodCache.get(key);
  if (!m) {
    const warm = new THREE.Color(hex).multiply(new THREE.Color(1, 0.86, 0.7));
    m = new THREE.MeshStandardMaterial({ color: hex, map, emissive: warm, emissiveMap: map, emissiveIntensity: k, roughness: 0.82 });
    m.userData.floodlit = k;
    floodCache.set(key, m);
  }
  return m;
}

const stdCache = new Map<string, THREE.MeshStandardMaterial>();
export function std(hex: number, rough = 0.6, metal = 0) {
  const k = `${hex}-${rough}-${metal}`;
  let m = stdCache.get(k);
  if (!m) stdCache.set(k, (m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal })));
  return m;
}

const leafCache = new Map<number, THREE.Material>();
let leafLit: THREE.MeshStandardMaterial | null = null;
/** Leaves lit from below by a coloured lamp in the boughs. Every colour shares one material; the light is painted on the shapes. */
export function litLeaf(hex: number) {
  if (!leafLit) {
    const m = (leafLit = M.leaf.clone());
    m.vertexColors = true;
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUnder;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUnder = 0.5 - 0.5 * normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUnder;')
        .replace('#include <color_fragment>', '')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (0.015 + 0.3 * vUnder * vUnder * vUnder);');
    };
    m.customProgramCacheKey = () => 'lit leaves';
  }
  let k = leafCache.get(hex);
  if (!k) {
    leafCache.set(hex, (k = new THREE.Material()));
    const c = new THREE.Color(hex);
    k.userData.painted = { mat: leafLit, paint: [c.r, c.g, c.b, 1] };
  }
  return k;
}

const glowCache = new Map<string, THREE.MeshBasicMaterial>();
/** Unlit emissive colour, pushed above 1.0 so the bloom pass picks it up. */
export function glow(hex: number, strength = 2.4) {
  const k = `${hex}-${strength}`;
  let m = glowCache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(strength) });
    glowCache.set(k, m);
  }
  return m;
}

const interiorCache = new Map<string, THREE.MeshStandardMaterial>();
/** `rep` repeats the shelves so goods keep their proportions on wide shopfronts. */
export function interiorMat(kind: T.ShopKind, rep = 1) {
  const key = `${kind}-${rep}`;
  let m = interiorCache.get(key);
  if (!m) {
    const t = T.interiorTexture(kind);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = rep;
    m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: kind === 'dark' ? 0.5 : 1 });
    interiorCache.set(key, m);
  }
  return m;
}

export function signMat(name: string, sub: string, bg: string, fg: string, aspect = 5) {
  const t = signTexture(name, sub, bg, fg, '#d9b25a', aspect);
  return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.25 });
}
const signTexture = T.signTexture;

const awningCache = new Map<string, THREE.MeshStandardMaterial>();
export function awningMat(a: string, b: string) {
  const k = a + b;
  let m = awningCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: T.awningTexture(a, b), roughness: 0.8, side: THREE.DoubleSide });
    awningCache.set(k, m);
  }
  return m;
}

export const GLOW_TEX = T.glowTexture();
export const POOL_TEX = T.poolTexture();
export const WASH_TEX = T.washTexture();
