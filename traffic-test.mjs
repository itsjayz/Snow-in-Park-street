// Moving taxis: clear road, no contact with people or each other, stopping for the player, traffic that keeps flowing
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5188 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
await page.goto('http://localhost:5188/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
await page.addStyleTag({ content: '#hud,#prompt{display:none!important}' });
console.log(await page.evaluate(() => {
  const hit = new Set();
  for (const [x, z] of traffic.path.pts) for (const b of ctx.colliders.boxes) if (b.min.y < 1.6 && x > b.min.x - 1.05 && x < b.max.x + 1.05 && z > b.min.z - 1.05 && z < b.max.z + 1.05) hit.add(`${x | 0},${z | 0}`);
  return `route ${traffic.path.length | 0} m, blocked at: ${[...hit].slice(0, 8).join(' ') || 'nowhere'}; crossings at x ${traffic.crossings.join(', ')}; ${traffic.stops.length} stop lines`;
}));
console.log(JSON.stringify(await page.evaluate(() => {
  // two minutes on Park Street with the player strolling along the pavement
  const st = crowd.stream, me = walker.person, keep = me.group.position.clone(), cam = __cam.clone(), dt = 1 / 30;
  let bumper = 99, touch = new Map(), speed = 0, n = 0, moved = 0, crossed = 0, roadOff = 0, ped = 0; const still = traffic.taxis.map(() => 0), worst = traffic.taxis.map(() => 0), side = new Map();
  for (let i = 0; i < 30 * 120; i++) {
    const x = 200 - i / 30 * 1.2;
    me.group.position.set(x, .18, -8.2); cam.position.set(x + 5, 2, -8.2); cam.lookAt(x - 9, 2, -4); cam.updateMatrixWorld();
    st.update(dt, cam, me, []); traffic.update(dt, crowd.movers());
    traffic.taxis.forEach((k, a) => {
      n++; speed += k.v; if (k.v > .5) moved++;
      still[a] = k.v < .1 ? still[a] + dt : 0; worst[a] = Math.max(worst[a], still[a]);
      for (let b = a + 1; b < traffic.taxis.length; b++) { const o = traffic.taxis[b], d = Math.hypot(o.x - k.x, o.z - k.z); if (o.dx * k.dx + o.dz * k.dz > .9 && d < bumper) bumper = d; }
      for (const w of st.all) { const rx = w.pos.x - k.x, rz = w.pos.z - k.z; if (Math.abs(rx) > 3 || Math.abs(rz) > 3) continue; if (Math.abs(rx * k.dx + rz * k.dz) < 2.3 && Math.abs(rx * k.dz - rz * k.dx) < .95) { const key = w.id + ':' + a; const e = touch.get(key) ?? { n: 0, v: 0, at: `${w.pos.x | 0},${w.pos.z.toFixed(1)}` }; e.n++; e.v = Math.max(e.v, k.v); touch.set(key, e); } }
    });
    if (i % 5 === 0) for (const w of st.all) {
      if (w.spot || w.pos.x > 999) continue; ped++;
      if (w.pos.x < 228 && Math.abs(w.pos.z) < 5.8 && !traffic.crossings.some((c) => Math.abs(c - w.pos.x) < 2) && w.pos.x > -55) roadOff++;
      const s = Math.sign(w.pos.z); if (Math.abs(w.pos.z) > 6.5) { const p = side.get(w.id); if (p && p[0] !== s && Math.abs(p[1] - w.pos.x) < 4) crossed++; side.set(w.id, [s, w.pos.x]); }
    }
  }
  me.group.position.copy(keep);
  return { averageSpeed: +(speed / n).toFixed(2), rolling: (100 * moved / n | 0) + '%', longestStop: Math.max(...worst).toFixed(0) + ' s', closestTaxis: +bumper.toFixed(2), crossings: crossed, onRoadAwayFromCrossing: (100 * roadOff / ped).toFixed(2) + '%', contacts: touch.size, ex: [...touch.values()].sort((a, b) => b.v * b.n - a.v * a.n).slice(0, 5) };
})));
// the player steps out in front of an approaching taxi, with the real game loop running
for (const lead of [14, 7, 4.5]) console.log(`stepping out ${lead} m ahead:`, await page.evaluate(async (lead) => {
  walker.pos.set(160, 0.1, -8); await new Promise((r) => setTimeout(r, 700));
  let k; for (let i = 0; i < 400 && !k; i++) { k = traffic.taxis.find((t) => t.v > 3.5 && t.dx > .99 && t.x > 60 && t.x < 200); if (!k) await new Promise((r) => setTimeout(r, 100)); }
  if (!k) return 'no taxi came';
  const v = k.v; walker.pos.set(k.x + lead + 2.35, 0.1, -3); walker.yaw = Math.PI / 2; const x0 = walker.pos.x;
  await new Promise((r) => setTimeout(r, 4600));
  window.held = k;
  return `was ${v.toFixed(1)} m/s, now ${k.v.toFixed(2)} m/s, bumper ${(walker.pos.x - k.x - 2.35).toFixed(2)} m away, player pushed ${(walker.pos.x - x0).toFixed(2)} m`;
}, lead));
await page.evaluate(() => { walker.yaw = -Math.PI / 2 + 2.6; walker.pitch = 0.12; }); await page.waitForTimeout(500); await page.screenshot({ path: 'shots/taxi-stops.png' });
console.log('after stepping aside:', await page.evaluate(async () => { walker.pos.set(held.x + 3, 0.18, -8.2); await new Promise((r) => setTimeout(r, 5000)); return held.v.toFixed(1) + ' m/s'; }));
const c = await page.evaluate(() => traffic.crossings[4]);
for (const [n, x, z, y] of [['crossing', c + 6, -7.9, 1.2], ['road', c + 12, 7.9, 1.35], ['junction', 233, -9, 2.7], ['turn', -44, 7.6, 1.2]]) {
  await page.evaluate(([x, z, y]) => { walker.pos.set(x, 0.18, z); walker.yaw = y; walker.pitch = 0.16; }, [x, z, y]);
  await page.waitForTimeout(2500); await page.screenshot({ path: `shots/taxi-${n}.png` });
}
console.log('errors', errors);
await browser.close(); await server.close();
