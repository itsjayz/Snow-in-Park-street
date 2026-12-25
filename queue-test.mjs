// Lines outside the restaurants: places are clear, lines stay full, people go in and come out, nobody pops in sight
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const [from, to] = process.argv[2] === 'b' ? [3, 6] : process.argv[2] === 'a' ? [0, 3] : [0, 6];
const port = 5180 + from;
const server = await createServer({ server: { port }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/404/.test(m.text()) && errors.push(m.text().slice(0, 300)));
await page.goto(`http://localhost:${port}/?debug&play`);
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
await page.addStyleTag({ content: '#hud,#prompt{display:none!important}' });
for (let k = from; k < to; k++) console.log(await page.evaluate((k) => {
  const st = crowd.stream, q = st.queues[k], s = q.spec, me = walker.person, keep = me.group.position.clone(), cam = __cam.clone(), dt = 1 / 30;
  const at = (i) => { const d = s.first + i * .78; return [s.door[0] + s.along[0] * d + s.out[0] * s.gap, s.door[1] + s.along[1] * d + s.out[1] * s.gap]; };
  const blocked = []; for (let i = 0; i < s.n; i++) if (!st.ground.free(...at(i))) blocked.push(i);
  const [px, pz] = [s.door[0] + s.out[0] * 6 - s.along[0] * 3, s.door[1] + s.out[1] * 6 - s.along[1] * 3];
  me.group.position.set(px, .1, pz); cam.position.set(px + s.out[0] * 3, 2.2, pz + s.out[1] * 3); cam.lookAt(...[s.door[0] + s.along[0] * 2, 1.4, s.door[1] + s.along[1] * 2]); cam.updateMatrixWorld();
  let pops = 0, went = 0, out = 0, len = 0, tight = 0, m = 0; const ex = [], V3 = me.group.position.constructor;
  const vis = (p) => { const v = new V3(p[0], 1, p[1]).project(cam); return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; };
  st.settle(ctx.colliders, cam.position, traffic);
  for (let i = 0; i < 30 * 120; i++) {
    const was = st.all.map((w) => [w.pos.x, w.pos.z, w.phase, w.queue]);
    st.update(dt, cam, me, []); traffic.update(dt, crowd.movers());
    st.all.forEach((w, a) => {
      const now = [w.pos.x, w.pos.z];
      if (Math.hypot(now[0] - was[a][0], now[1] - was[a][1]) > 1.5 && i > 2) { const far = (p) => Math.hypot(p[0] - px, p[1] - pz) > 58; if ((vis(was[a]) && !far(was[a])) || (vis(now) && !far(now))) { pops++; ex.push(`${(i / 30).toFixed(0)}s ${was[a][2]}>${w.phase} ${was[a][0].toFixed(1)},${was[a][1].toFixed(1)}>${now.map((v) => v.toFixed(1))}`); } }
      if (w.queue === q && was[a][2] === 'line' && w.phase === 'in') went++;
      if (was[a][3] === q && was[a][2] === 'out' && !w.queue) out++;
    });
    len += q.line.length; m++;
    if (i % 10 === 0) for (const w of q.line) for (const o of st.all) if (o !== w && o.phase !== 'inside' && Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < .35) tight++;
  }
  me.group.position.copy(keep);
  return `${s.name}: blocked places ${blocked.join(',') || 'none'}; average line ${(len / m).toFixed(1)} of ${s.n}; ${went} went in, ${out} came out in 120 s; pops ${pops} ${ex.slice(0, 3).join(' | ')}; touching ${(100 * tight / (m / 10 * s.n)).toFixed(1)}%`;
}, k));
for (let k = from; k < to; k++) {
  await page.evaluate((k) => { const s = crowd.stream.queues[k].spec, narrow = Math.abs(s.door[1]) > 20 ? 3.4 : 5; walker.pos.set(s.door[0] + s.out[0] * narrow - s.along[0] * 3, .18, s.door[1] + s.out[1] * narrow - s.along[1] * 3); const dx = -s.out[0] * narrow + s.along[0] * 5, dz = -s.out[1] * narrow + s.along[1] * 5; walker.yaw = Math.atan2(-dx, -dz); walker.pitch = .1; crowd.stream.settle(ctx.colliders, walker.pos, traffic); }, k);
  await page.waitForTimeout(3500); await page.screenshot({ path: `shots/queue-${k}.png` });
}
console.log('errors', errors);
await browser.close(); await server.close();
