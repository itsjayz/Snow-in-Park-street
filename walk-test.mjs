// Walk test: reachability of every attraction, solid walls, camera clearance, real key input.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5198 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
await page.goto('http://localhost:5198/?debug');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
await page.screenshot({ path: 'shots/title.png' });
await page.click('#begin');
await page.waitForTimeout(300);
const pos = () => page.evaluate(() => walker.pos.toArray().map((v) => +v.toFixed(2)));
const reach = await page.evaluate(() => {
  const S = 0.25, wall = new Set();
  for (const b of ctx.colliders.boxes) if (b.min.y <= 1.6) for (let i = Math.floor((b.min.x - 0.32) / S); i <= (b.max.x + 0.32) / S; i++) for (let j = Math.floor((b.min.z - 0.32) / S); j <= (b.max.z + 0.32) / S; j++) {
    const x = i * S, z = j * S, dx = x - Math.max(b.min.x, Math.min(x, b.max.x)), dz = z - Math.max(b.min.z, Math.min(z, b.max.z));
    if (dx * dx + dz * dz < 0.32 * 0.32) wall.add(i * 10000 + j);
  }
  const blocked = (x, z) => x < L.xMin || x > L.xMax || z < L.zMin || z > L.zMax || wall.has(Math.round(x / S) * 10000 + Math.round(z / S));
  const key = (i, j) => i * 10000 + j, seen = new Set(), todo = [[Math.round(walker.pos.x / S), Math.round(walker.pos.z / S)]];
  while (todo.length) {
    const [i, j] = todo.pop(); const k = key(i, j);
    if (seen.has(k) || blocked(i * S, j * S)) continue;
    seen.add(k); todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  const spots = { ...Object.fromEntries(way.places.map((p) => [p.id, [p.x, p.z]])), eastEnd: [-60, 0], russell: [196, -38], camac: [87, -52], rafi: [15, 31], porch: [149, -9], gate: [37, -12], treeFront: [37, -18], treeBack: [37, -30.5], nativity: [19, -18], foodStall: [45.5, -29.3], giftStall: [46, -21.5], stage: [60, -42], bookStall: [160, 9], NOT_outsideHedge: [6, -40], NOT_behindShops: [50, 30], NOT_pastBarricade: [87, -58.5], NOT_behindCollege: [-33, -45] };
  return Object.fromEntries(Object.entries(spots).map(([n, [x, z]]) => [n, seen.has(key(Math.round(x / S), Math.round(z / S)))]));
});
const wrong = Object.entries(reach).filter(([k, v]) => v === k.startsWith('NOT_')).map(([k]) => k);
console.log(`reachable: ${Object.keys(reach).length} places checked, wrong: ${wrong.join(', ') || 'none'}`);
const go = async (yaw, ms, start) => {
  await page.evaluate(([y, s]) => { walker.yaw = y; walker.pitch = 0.1; if (s) walker.pos.set(...s); }, [yaw, start]);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(ms); await page.keyboard.up('KeyW');
  return pos();
};
console.log('walk gate->tree', await go(0, 4500, [37, 0.18, -8]));
await page.screenshot({ path: 'shots/walk-gate.png' });
console.log('into shop wall', await go(Math.PI, 1800, [26, 0.18, 8]));
console.log('road height', await go(-Math.PI / 2, 700, [0, 0.18, 0]));
// camera must not sit inside anything solid at sample points and angles
const bad = await page.evaluate(async () => {
  let n = 0, t = 0; const cam = walker;
  for (const p of [[232, -16], [150, -9], [135.5, -28], [125.5, 35], [170, 9.2], [37, -13], [60, -40], [-33, -20], [232, 50]]) for (let a = 0; a < 6; a++) {
    walker.pos.set(p[0], 0.18, p[1]); walker.yaw = a; walker.pitch = 0.1;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c = __cam.position; t++;
    if (ctx.colliders.boxes.some((b) => b.containsPoint(c))) n++;
  }
  return `${n}/${t}`;
});
console.log('camera inside solids', bad);
console.log('errors', errors);
await browser.close();
await server.close();
