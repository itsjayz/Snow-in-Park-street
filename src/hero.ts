import * as THREE from 'three';
import { adoptModel } from './adopt';
import { Person } from './person';

/** Who the player is and what they wear. Kept in the browser, so a friend opening the link makes their own. */
export interface Style { who: 'man' | 'woman'; skin: number; hair: string; hairColor: number; coat: number; legs: string; hat: string; hatColor: number; scarf: number; glasses: boolean; earrings: boolean; bindi: boolean }
type Swatch = [name: string, hex: number];

const SKIN: Swatch[] = [['Fair', 0xecb298], ['Light', 0xe3a57e], ['Honey', 0xd6935f], ['Warm brown', 0xbd7748], ['Brown', 0x9a5c38], ['Deep brown', 0x744327], ['Deepest', 0x55301f]];
const HAIR: Swatch[] = [['Black', 0x17121a], ['Espresso', 0x2a1a16], ['Dark brown', 0x382320], ['Chestnut', 0x5e3421], ['Auburn', 0x7d3420], ['Copper', 0xa8562a], ['Honey blonde', 0xb98a4e], ['Silver', 0xa9a7b0], ['Plum', 0x56254a], ['Midnight blue', 0x23305e]];
const COAT: Swatch[] = [['Pine', 0x145252], ['Forest', 0x2c5c3c], ['Raspberry', 0xa52c55], ['Brick', 0x9a2f24], ['Marigold', 0xc98a1e], ['Sky', 0x3f78a8], ['Lavender', 0x7a68a8], ['Blush', 0xcf8590], ['Camel', 0xb0824e], ['Charcoal', 0x35343f], ['Cream', 0xdccbb0]];
const KNIT: Swatch[] = [['Raspberry', 0xb8325a], ['Mustard', 0xd8923a], ['Cream', 0xeadbc2], ['Mint', 0x7fb89c], ['Sky', 0x5b95c4], ['Lavender', 0x9a86c8], ['Red', 0xb8302a], ['Charcoal', 0x3a3944]];
const STYLES: [string, string][] = [['waves', 'Loose waves'], ['crop', 'Short'], ['curls', 'Tight curls'], ['bob', 'Curly bob'], ['long', 'Long'], ['bun', 'Bun']];
const HATS: [string, string][] = [['none', 'None'], ['beanie', 'Bobble hat'], ['beret', 'Beret']];
const LEGS: [string, string][] = [['trousers', 'Trousers'], ['skirt', 'Skirt']];

export const DEFAULTS: Record<Style['who'], Style> = {
  man: { who: 'man', skin: 0, hair: 'waves', hairColor: 2, coat: 0, legs: 'trousers', hat: 'none', hatColor: 1, scarf: -1, glasses: true, earrings: false, bindi: false },
  woman: { who: 'woman', skin: 3, hair: 'bob', hairColor: 0, coat: 1, legs: 'trousers', hat: 'beanie', hatColor: 0, scarf: -1, glasses: false, earrings: true, bindi: true },
};
/** Colours nobody chooses. */
const FIXED: Record<string, number> = { ink: 0xffffff, toggle: 0xb9803e, cord: 0xefe2c6, knit: 0xefd9bc, shoes: 0x7c4430, sole: 0x3a241a, metal: 0xe0a94a, tights: 0x2b2430, legs: 0x34333e, glasses: 0x24506e };
const ROUGH: Record<string, number> = { skin: 0.62, lip: 0.5, ink: 0.35, hair: 0.5, metal: 0.3, glasses: 0.35, shoes: 0.55, sole: 0.8, toggle: 0.5 };
const WOOL = new Set(['coat', 'hood', 'knit', 'hat', 'scarf', 'legs']);

const KEY = 'park-street-hero';
export function saved(): Style | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Style | null;
    if (!s || !(s.who in DEFAULTS)) return null;
    // a look saved by an older version may lack or misname something
    const d = { ...DEFAULTS[s.who], ...s };
    const fits = (list: unknown[], i: number, least = 0) => Number.isInteger(i) && i >= least && i < list.length;
    return fits(SKIN, d.skin) && fits(HAIR, d.hairColor) && fits(COAT, d.coat) && fits(KNIT, d.hatColor) && fits(KNIT, d.scarf, -1) && STYLES.some(([k]) => k === d.hair) && HATS.some(([k]) => k === d.hat) && LEGS.some(([k]) => k === d.legs) ? d : null;
  } catch { return null; }
}

function material(slot: string) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: ROUGH[slot] ?? 0.92, metalness: slot === 'metal' ? 0.65 : 0, side: THREE.DoubleSide });
  const wool = WOOL.has(slot);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest;
        float fleck(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); 
          #define H(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.5453)
          return mix(mix(mix(H(vec3(0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y), mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>${wool ? '\ndiffuseColor.rgb *= 0.84 + 0.2 * fleck(vRest * vec3(420.0, 260.0, 420.0)) + 0.12 * fleck(vRest * 60.0);' : ''}`)
      // the same gentle rim the couple have, so the player reads against the dark street
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * 0.05 + (diffuseColor.rgb * 0.5 + 0.05) * vec3(0.75, 0.82, 1.15) * rim * 0.5;`);
  };
  m.customProgramCacheKey = () => (wool ? 'hero-wool' : 'hero');
  return m;
}

export class Hero {
  style: Style = saved() ?? { ...DEFAULTS.man };
  private wearing: Style['who'] | null = null;
  private parts: { part: string; mesh: THREE.Mesh }[] = [];
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private turn = 0;
  constructor(private person: Person) {}

  /** Load the chosen body if it is not on yet, then dress it. */
  async wear() {
    const turn = ++this.turn;
    const who = this.style.who;
    if (this.wearing !== who) {
      const model = await adoptModel(this.person, `hero-${who}`, () => turn === this.turn);
      if (!model) return turn === this.turn ? false : true; // a later choice has taken over
      this.wearing = who;
      this.parts = [];
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const [part, slot] = mesh.name.split('__');
        if (!this.mats.has(slot)) this.mats.set(slot, material(slot));
        mesh.material = this.mats.get(slot)!;
        this.parts.push({ part, mesh });
      });
    }
    this.dress();
    return true;
  }

  private dress() {
    const s = this.style;
    const hat = s.hat !== 'none';
    for (const { part, mesh } of this.parts) mesh.visible =
      part === 'body' || part === s.legs || part === `hair_${s.hair}` || (part === `hair_${s.hair}_top` && !hat) || part === `hat_${s.hat}` ||
      (part === 'scarf' && s.scarf >= 0) || (part === 'glasses' && s.glasses) || (part === 'earrings' && s.earrings) || (part === 'bindi' && s.bindi);
    const skin = new THREE.Color(SKIN[s.skin][1]);
    const coat = new THREE.Color(COAT[s.coat][1]);
    const paint: Record<string, THREE.Color> = {
      skin, hair: new THREE.Color(HAIR[s.hairColor][1]), coat,
      lip: skin.clone().lerp(new THREE.Color(0xb23c44), 0.52),
      hood: coat.clone().lerp(new THREE.Color(0xd9e2c8), 0.62), // a pale lining that goes with any coat
      hat: new THREE.Color(KNIT[s.hatColor][1]), scarf: new THREE.Color(KNIT[Math.max(0, s.scarf)][1]),
    };
    for (const [slot, m] of this.mats) m.color.copy(paint[slot] ?? new THREE.Color(FIXED[slot] ?? 0xffffff));
  }

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.style)); } catch { /* private window */ } }
}

/** The dressing panel. `done` is called when the player is ready to step out. */
export function dressing(hero: Hero, panel: HTMLElement, done: () => void) {
  const body = panel.querySelector<HTMLElement>('#choices')!;
  const note = panel.querySelector<HTMLElement>('#dressnote')!;
  const set = async (change: Partial<Style>) => {
    Object.assign(hero.style, change);
    render();
    note.textContent = '';
    if (!(await hero.wear())) note.textContent = 'That character could not be loaded. Check your connection and choose again.';
  };
  type Option = { label: string; value: string; hex?: number };
  const group = (title: string, name: string, options: Option[], current: string, pick: (v: string) => Partial<Style>) => {
    const f = document.createElement('fieldset');
    const l = document.createElement('legend');
    l.textContent = title;
    const row = document.createElement('div');
    row.className = options[0].hex !== undefined || options.some((o) => o.hex !== undefined) ? 'swatches' : 'pills';
    for (const o of options) {
      const label = document.createElement('label');
      label.title = o.label;
      const input = document.createElement('input');
      Object.assign(input, { type: 'radio', name, value: o.value, checked: o.value === current });
      input.addEventListener('change', () => void set(pick(o.value)));
      const face = document.createElement('span');
      if (o.hex !== undefined) {
        face.className = 'dot';
        face.style.background = `#${o.hex.toString(16).padStart(6, '0')}`;
        input.setAttribute('aria-label', o.label);
      } else face.textContent = o.label;
      label.append(input, face);
      row.append(label);
    }
    f.append(l, row);
    return f;
  };
  const colours = (list: Swatch[]): Option[] => list.map(([label, hex], i) => ({ label, hex, value: String(i) }));
  const words = (list: [string, string][]): Option[] => list.map(([value, label]) => ({ value, label }));
  function render() {
    const s = hero.style;
    // keep the keyboard where it was
    const on = document.activeElement as HTMLInputElement | null;
    const held = on && body.contains(on) ? [on.name, on.value] : null;
    const scroll = body.scrollTop;
    const extras = document.createElement('fieldset');
    extras.innerHTML = '<legend>Extras</legend><div class="pills"></div>';
    for (const [key, label] of [['glasses', 'Glasses'], ['earrings', 'Earrings'], ['bindi', 'Bindi']] as const) {
      const l = document.createElement('label');
      const input = document.createElement('input');
      Object.assign(input, { type: 'checkbox', name: key, value: key, checked: s[key] });
      input.addEventListener('change', () => void set({ [key]: input.checked }));
      const face = document.createElement('span');
      face.textContent = label;
      l.append(input, face);
      extras.lastElementChild!.append(l);
    }
    body.replaceChildren(
      group('Character', 'who', [{ label: 'Young woman', value: 'woman' }, { label: 'Young man', value: 'man' }], s.who, (v) => ({ ...looks[v as Style['who']], who: v as Style['who'] })),
      group('Skin', 'skin', colours(SKIN), String(s.skin), (v) => ({ skin: +v })),
      group('Hair', 'hair', words(STYLES), s.hair, (v) => ({ hair: v })),
      group('Hair colour', 'hairColor', colours(HAIR), String(s.hairColor), (v) => ({ hairColor: +v })),
      group('Coat', 'coat', colours(COAT), String(s.coat), (v) => ({ coat: +v })),
      group('With', 'legs', words(LEGS), s.legs, (v) => ({ legs: v })),
      group('Hat', 'hat', words(HATS), s.hat, (v) => ({ hat: v })),
      ...(s.hat === 'none' ? [] : [group('Hat colour', 'hatColor', colours(KNIT), String(s.hatColor), (v) => ({ hatColor: +v }))]),
      group('Scarf', 'scarf', [{ label: 'None', value: '-1' }, ...colours(KNIT)], String(s.scarf), (v) => ({ scarf: +v })),
      extras,
    );
    body.scrollTop = scroll;
    if (held) [...body.querySelectorAll('input')].find((i) => i.name === held[0] && i.value === held[1])?.focus({ preventScroll: true });
    looks[s.who] = { ...s };
  }
  /** Each character remembers their outfit while you switch between them. */
  const looks = { man: { ...DEFAULTS.man }, woman: { ...DEFAULTS.woman } };
  looks[hero.style.who] = { ...hero.style };
  const any = (n: number, least = 0) => least + Math.floor(Math.random() * (n - least));
  panel.querySelector('#surprise')!.addEventListener('click', () => void set({
    skin: any(SKIN.length), hair: STYLES[any(STYLES.length)][0], hairColor: any(HAIR.length), coat: any(COAT.length), legs: LEGS[any(LEGS.length)][0], hat: HATS[any(HATS.length)][0], hatColor: any(KNIT.length),
    scarf: any(KNIT.length, -1), glasses: Math.random() < 0.4, earrings: Math.random() < 0.5, bindi: Math.random() < 0.3,
  }));
  panel.querySelector('#ready')!.addEventListener('click', () => { hero.save(); done(); });
  return { open() { render(); panel.classList.remove('hidden'); }, close() { panel.classList.add('hidden'); } };
}
