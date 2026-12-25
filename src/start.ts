/**
 * On a phone the game always opens sideways. The page that loads first only holds a frame with the real game in it:
 * while the phone is upright the frame is turned a quarter, so it works with rotation lock on; once the phone or the
 * browser turns by itself, the frame simply fills the screen. Inside, everything sees an ordinary wide window.
 */
const q = new URLSearchParams(location.search);
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
if (phone && self === top && !q.has('flat')) {
  const f = document.createElement('iframe');
  f.src = location.href;
  f.title = document.title;
  f.allow = 'fullscreen; autoplay; screen-wake-lock';
  const fit = () => {
    const [w, h] = [innerWidth, innerHeight];
    const up = h > w;
    f.style.cssText = `position:fixed;left:0;top:0;border:0;touch-action:none;transform-origin:0 0;width:${up ? h : w}px;height:${up ? w : h}px;${up ? `transform:translateX(${w}px) rotate(90deg)` : ''}`;
  };
  document.body.replaceChildren(f);
  document.documentElement.classList.remove('outer');
  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 250));
} else void import('./main');
export {};
