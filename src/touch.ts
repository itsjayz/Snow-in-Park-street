import * as THREE from 'three';
import { touch } from './ui';
import { Walker } from './walker';

/** Left thumb walks (push further to hurry), right thumb looks round, two fingers on the right zoom. */
export function thumbs(walker: Walker, dom: HTMLElement) {
  if (!touch) return;
  const ring = document.getElementById('stick')!;
  const knob = ring.firstElementChild as HTMLElement;
  let walk: { id: number; x: number; y: number } | null = null;
  const look = new Map<number, { x: number; y: number }>();
  const REACH = 52;
  const drop = () => {
    walk = null;
    walker.stick.set(0, 0);
    ring.classList.add('hidden');
  };
  dom.addEventListener('pointerdown', (e) => {
    if (!walker.enabled) return;
    dom.setPointerCapture(e.pointerId);
    if (!walk && e.clientX < innerWidth * 0.45) {
      walk = { id: e.pointerId, x: e.clientX, y: e.clientY };
      ring.classList.remove('hidden');
      ring.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      knob.style.transform = '';
    } else look.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  dom.addEventListener('pointermove', (e) => {
    if (walk?.id === e.pointerId) {
      if (!walker.enabled) return drop();
      const v = new THREE.Vector2(e.clientX - walk.x, e.clientY - walk.y);
      if (v.length() > REACH) v.setLength(REACH);
      knob.style.transform = `translate(${v.x}px, ${v.y}px)`;
      walker.stick.set(v.x / REACH, -v.y / REACH);
      return;
    }
    const was = look.get(e.pointerId);
    if (!was) return;
    const spread = () => { const [a, b] = [...look.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const before = look.size === 2 ? spread() : 0;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    was.x = e.clientX;
    was.y = e.clientY;
    if (!walker.enabled) return;
    if (before) walker.zoom = THREE.MathUtils.clamp(walker.zoom * (before / Math.max(1, spread())), 2.4, 9);
    else walker.turn(dx * 2.2, dy * 1.8);
  });
  for (const t of ['pointerup', 'pointercancel'] as const) dom.addEventListener(t, (e) => {
    if (walk?.id === e.pointerId) drop();
    look.delete(e.pointerId);
  });
  addEventListener('blur', () => { drop(); look.clear(); });
}
