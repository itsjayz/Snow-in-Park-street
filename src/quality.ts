/** How much the game asks of the machine. Auto picks a level from the graphics chip and then adjusts sharpness as it runs. */
export type Level = 'phone' | 'light' | 'balanced' | 'full';
export type Choice = 'auto' | Level;
interface Settings { fps: number; ratio: number; samples: number; bloom: number; shadow: number; shadowEvery: number; lights: number; snow: number; walkers: number; standing: number; far: number; haze: number }

const LEVELS: Record<Level, Settings> = {
  phone: { fps: 30, ratio: 1, samples: 0, bloom: 4, shadow: 512, shadowEvery: 6, lights: 3, snow: 2600, walkers: 46, standing: 14, far: 48, haze: 88 },
  light: { fps: 30, ratio: 0.7, samples: 0, bloom: 3, shadow: 1024, shadowEvery: 4, lights: 4, snow: 5000, walkers: 90, standing: 24, far: 58, haze: 115 },
  balanced: { fps: 60, ratio: 1, samples: 2, bloom: 2, shadow: 1536, shadowEvery: 3, lights: 10, snow: 7000, walkers: 140, standing: 40, far: 78, haze: 160 },
  full: { fps: 60, ratio: 1.25, samples: 4, bloom: 2, shadow: 2048, shadowEvery: 2, lights: 14, snow: 7000, walkers: 160, standing: 46, far: 84, haze: 185 },
};
const KEY = 'park-street-graphics';
const q = new URLSearchParams(location.search);

/** The name of the chip the browser gave us. */
export const chip = (() => {
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = String((gl && info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) ?? '');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
})();
export const modest = /intel(?!.*arc)|uhd|iris|swiftshader|basic render|llvmpipe|radeon\(tm\) graphics|mali|adreno|powervr/i.test(chip);

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
/** A phone or tablet: held in the hand, whatever chip it reports. */
export const handheld = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100;

/** If the last visit ended without closing properly, the page was probably too much for the machine: start one step lighter. */
const ORDER: Level[] = ['phone', 'light', 'balanced', 'full'];
const ALIVE = 'park-street-open';
const LOW = 'park-street-lower';
const stepsDown = (() => {
  try {
    const last = localStorage.getItem(ALIVE);
    let n = Number(localStorage.getItem(LOW)) || 0;
    if (last && Date.now() - Number(last) < 86400000) localStorage.setItem(LOW, String((n = Math.min(3, n + 1))));
    return n;
  } catch { return 0; }
})();
/** Remember that the game is running, until the page is left in the ordinary way. */
export function watchOver() {
  const mark = () => { try { localStorage.setItem(ALIVE, String(Date.now())); } catch { /* private window */ } };
  const clear = () => { try { localStorage.removeItem(ALIVE); } catch { /* private window */ } };
  mark();
  addEventListener('pagehide', clear);
  // a phone may quietly drop a page in the background; that is not a crash
  addEventListener('visibilitychange', () => (document.hidden ? clear() : mark()));
}
/** After the graphics chip gave up: come back lighter. */
export function lighter() { try { localStorage.setItem(LOW, String(Math.min(3, stepsDown + 1))); localStorage.removeItem(ALIVE); if (choice !== 'auto') localStorage.setItem(KEY, ORDER[Math.max(0, ORDER.indexOf(choice) - 1)]); } catch { /* private window */ } }

export const choice = ((c) => (c === 'phone' || c === 'light' || c === 'balanced' || c === 'full' ? c : 'auto'))(q.get('graphics') ?? read()) as Choice;
export function choose(c: Choice) { try { localStorage.removeItem(LOW); localStorage.setItem(KEY, c); } catch { /* private window: lasts until the page closes */ } }
export const level: Level = choice === 'auto' ? ORDER[Math.max(0, ORDER.indexOf(handheld ? 'phone' : modest ? 'light' : 'balanced') - stepsDown)] : choice;
export const Q = LEVELS[level];

/** 60 pictures a second is plenty for a walk; a 180 Hz screen would otherwise ask for three times the work.
 *  On a modest chip a steady 30 leaves room for the rest of the computer. */
export class Pace {
  private due = 0;
  private free = q.has('uncapped');
  ready(now: number) {
    if (this.free) return true;
    const gap = document.hasFocus() ? 1000 / Q.fps : 1000 / 15; // ease off while another window is in use
    if (now < this.due - 2) return false;
    this.due = Math.max(this.due + gap, now - gap);
    return true;
  }
}

/** Lowers the drawing resolution when frames arrive late, and carefully raises it again. */
export class Sharpness {
  scale = 1;
  private n = 0;
  private from = 0;
  private calm = 0;
  private roof = 1;
  constructor(private apply: (scale: number) => void) {}
  frame(now: number) {
    if (!document.hasFocus() || now - this.from > 4000) { this.n = 0; this.from = now; return; }
    if (++this.n < 45) return;
    const fps = (1000 * this.n) / (now - this.from);
    this.n = 0;
    this.from = now;
    if (fps < Q.fps * 0.8 && this.scale > 0.7) {
      this.roof = this.scale - 0.1; // this much was too much
      this.scale = Math.max(0.7, this.scale * Math.max(0.8, Math.sqrt(fps / Q.fps)));
      this.calm = 0;
      this.apply(this.scale);
    } else if (fps > Q.fps * 0.95 && ++this.calm > 14 && this.scale + 0.1 <= this.roof) {
      this.calm = 0;
      this.scale += 0.1;
      this.apply(this.scale);
    }
  }
}
