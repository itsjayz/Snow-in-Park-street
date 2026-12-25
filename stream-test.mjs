// The street crowd: walk the whole street at speed and look for people who pop, stand in solid things, overlap or jam
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5189 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
await page.goto('http://localhost:5189/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
await page.addStyleTag({ content: '#hud,#prompt{display:none!important}' });
if (errors.length) console.log('start errors', errors.slice(0, 3));
console.log(await page.evaluate(() => {
  const st = crowd.stream; let bad = 0, n = 0;
  for (const l of st.loops) for (const [x, z] of l.pts) { n++; if (!st.ground.free(x, z)) bad++; }
  return `loops ${st.loops.length}, points inside something solid ${bad}/${n}, standing places ${st.spots.length}, triangles per body ${st.bodies.map((b) => b.shapes[0].index.count / 3 | 0)}`;
}));
// simulated walk: camera behind the player heading east along the street, then turning round
console.log('walk', JSON.stringify(await page.evaluate(() => {
  const st = crowd.stream, cam = __cam.clone(), me = walker.person, keep = me.group.position.clone();
  let pops = 0, moved = 0, solid = 0, jam = 0, samples = 0, close = 0; const counts = [], ex = [];
  const V3 = me.group.position.constructor, dt = 1 / 30;
  for (let i = 0; i < 30 * 75; i++) {
    const t = i / 30, back = t > 60, x = back ? 226 - 60 * 3 + (t - 60) * 3 : 226 - t * 3;
    me.group.position.set(x, 0, -1.9);
    cam.position.set(x + (back ? -5 : 5), 2, -1.9); cam.lookAt(x + (back ? 20 : -20), 2, -1.9); cam.updateMatrixWorld();
    const was = st.all.map((w) => [w.pos.x, w.pos.z]);
    const vis = (p) => { const q = new V3(p[0], 1, p[1]).project(cam); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; };
    st.update(dt, cam, me, [couple.her, couple.him]);
    st.all.forEach((w, k) => {
      if (Math.hypot(w.pos.x - was[k][0], w.pos.z - was[k][1]) < 1.5) return;
      moved++;
      const d = (p) => Math.hypot(p[0] - x, p[1] + 1.9), now = [w.pos.x, w.pos.z];
      if (i > 2 && (vis(was[k]) && d(was[k]) < 60 || vis(now) && d(now) < 58)) { pops++; ex.push([t.toFixed(1), was[k].map((v) => v | 0), now.map((v) => v | 0)].join('/')); }
    });
    if (i % 10 === 0) for (const w of st.all) { if (w.pos.x > 999) continue; samples++; if (!st.ground.free(w.pos.x, w.pos.z)) solid++; if (!w.spot && !w.mate && w.v < 0.1) jam++; for (const o of st.all) if (o.id > w.id && Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < 0.3) close++; }
    if (i % 300 === 0) counts.push(`${t}s x${x | 0}: ${st.all.filter((w) => w.person.group.visible).length} drawn`);
  }
  me.group.position.copy(keep);
  const pc = (n) => (100 * n / samples).toFixed(2) + '%';
  return { reused: moved, pops, ex: ex.slice(0, 5), inSolid: pc(solid), standingStill: pc(jam), overlapping: pc(close), counts };
}), null, 1));
const fps = () => page.evaluate(async () => { const t = []; await new Promise((r) => { let n = 0, last = 0; const k = (now) => { if (n++ > 60) t.push(now - last); last = now; n < 240 ? requestAnimationFrame(k) : r(); }; requestAnimationFrame(k); }); t.sort((a, b) => a - b); return `median ${(1000 / t[t.length >> 1]).toFixed(0)} fps, slowest 5% ${(1000 / t[Math.floor(t.length * .95)]).toFixed(0)}, drawn ${crowd.stream.all.filter((w) => w.person.group.visible).length}`; });
for (const [n, x, z, yaw, s] of [['street', 222, 0.2, 1.57], ['middle', 160, -8.2, 1.4], ['road', 112, 1.9, 1.57], ['north', 60, 8.6, -1.4], ['chowringhee', 232.5, -11, 3.0], ['tree', 38, -14.5, 0.1], ['stalls', 48, -25, -0.9], ['college', -20, 1, 1.0]]) {
  await page.evaluate(([x, z, y]) => { walker.pos.set(x, 0.18, z); walker.yaw = y; walker.pitch = 0.12; }, [x, z, yaw]);
  await page.waitForTimeout(1500); console.log(n, await fps());
  await page.screenshot({ path: `shots/full-${n}.png` });
}
console.log('errors', errors);
await browser.close(); await server.close();
