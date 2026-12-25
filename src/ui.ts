import * as THREE from 'three';

const $ = (id: string) => document.getElementById(id)!;
/** Fingers rather than a mouse. `?touch` forces it for checking on a desktop. */
export const touch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
document.body.classList.toggle('touch', touch);

/** A phone shows more street, and gives the thumbs more room, when held sideways. */
export function goWide() {
  if (!touch) return;
  // Android can do it for the player, and hide the address bar as well; an iPhone can only be asked
  const page = self === top ? document : top!.document; // the game may sit in a turned frame of the same page
  const lock = () => (page.defaultView!.screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  void page.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(lock).catch(() => {});
  $('rotate').classList.remove('hidden'); // seen only while the screen is upright
}
$('upright').addEventListener('click', () => $('rotate').remove());

/** Something to press: a key on a keyboard, a button under a thumb. */
export const key = (code: string, cap: string, label: string) => `<button type="button" tabindex="-1" data-key="${code}"><kbd>${cap}</kbd> ${label}</button>`;

const said = new Map<string, string>();
/** The line at the bottom of the screen. Whoever comes first in this list speaks. */
export function say(owner: 'photo' | 'play', html: string) {
  if ((said.get(owner) ?? '') === html) return;
  said.set(owner, html);
  const text = said.get('photo') || said.get('play') || '';
  $('prompt').innerHTML = text;
  $('prompt').classList.toggle('hidden', !text);
}

// every on-screen button with data-key behaves exactly like that key, held or tapped
{
  const send = (type: 'keydown' | 'keyup', code: string) => dispatchEvent(new KeyboardEvent(type, { code }));
  const down = new Map<number, string>();
  addEventListener('pointerdown', (e) => {
    const b = (e.target as Element).closest?.('[data-key]') as HTMLElement | null;
    if (!b) return;
    e.preventDefault();
    down.set(e.pointerId, b.dataset.key!);
    send('keydown', b.dataset.key!);
  });
  for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, (e) => {
    const code = down.get(e.pointerId);
    if (code) send('keyup', code);
    down.delete(e.pointerId);
  });
  addEventListener('mousedown', (e) => { if ((e.target as Element).closest?.('[data-key]')) e.preventDefault(); }); // keep focus off, so Space never presses it again
  addEventListener('contextmenu', (e) => { if (touch) e.preventDefault(); });
}

interface Bubble { el: HTMLElement; at: () => THREE.Vector3; left: number }
const bubbles: Bubble[] = [];
/** A few spoken words above somebody's head. */
export function speak(text: string, at: () => THREE.Vector3, seconds = 1.8) {
  if (bubbles.length > 5) bubbles.shift()!.el.remove();
  const el = document.createElement('p');
  el.className = 'bubble';
  el.textContent = text;
  document.body.append(el);
  bubbles.push({ el, at, left: seconds });
}
export function placeBubbles(dt: number, cam: THREE.Camera, hide: boolean) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.left -= dt;
    if (b.left <= 0) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const p = b.at().project(cam);
    const on = !hide && p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
    b.el.style.visibility = on ? 'visible' : 'hidden';
    b.el.style.transform = `translate(${((p.x + 1) / 2) * innerWidth}px, ${((1 - p.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
  }
}
