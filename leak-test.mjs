// Does anything pile up while the game runs? Memory, objects and script time over half a minute
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5195 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('error', e.message)); page.on('crash', () => console.log('CRASHED'));
await page.goto('http://localhost:5195/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 60000 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
await page.evaluate(() => { walker.pos.set(200, .18, -8); walker.yaw = 1.57; window.F = 0; const k = () => { F++; requestAnimationFrame(k); }; k(); });
for (let i = 0; i < 5; i++) {
  if (i === 4) await cdp.send('Profiler.start');
  const f = await page.evaluate(() => { const f = F; F = 0; return f; });
  await page.waitForTimeout(6000);
  console.log(await page.evaluate(() => { gc(); let n = 0, vis = 0, skinned = 0, tris = 0; scene.traverse((o) => n++); scene.traverseVisible((o) => { if (o.isMesh) { vis++; if (o.isSkinnedMesh) { skinned++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } } }); const m = renderer.info.memory; return `${(F / 6).toFixed(0)} fps, heap ${(performance.memory.usedJSHeapSize / 1e6).toFixed(0)} MB, objects ${n}, visible meshes ${vis}, skinned ${skinned} (${(tris / 1e6).toFixed(2)}M tris), geometries ${m.geometries}, textures ${m.textures}, programs ${renderer.info.programs.length}, calls ${renderer.info.render.calls}, ${(renderer.info.render.triangles / 1e6).toFixed(1)}M`; }));
}
const { profile } = await cdp.send('Profiler.stop');
const self = new Map(), dt = new Map(); profile.samples.forEach((s, i) => dt.set(s, (dt.get(s) ?? 0) + profile.timeDeltas[i]));
const tot = profile.timeDeltas.reduce((a, b) => a + b); for (const n of profile.nodes) { const c = n.callFrame, k = `${c.functionName || '(anon)'} ${c.url.split('/').pop().split('?')[0]}:${c.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + (dt.get(n.id) ?? 0)); }
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${(100 * v / tot).toFixed(1)}% ${k}`).join('\n'));
await browser.close(); await server.close();
