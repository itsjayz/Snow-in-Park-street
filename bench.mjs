// node bench.mjs high|low [level]: real drawing time per picture at fixed spots, at 1920x950 (or a phone-sized screen for "phone")
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const low = process.argv[2] === 'low';
const lv = process.argv[3] ?? (low ? 'light' : 'balanced');
const port = 5180 + (low ? 1 : 0) + (lv === 'phone' ? 2 : 0);
const root = process.argv[4];
const server = await createServer({ ...(root ? { root } : {}), server: { port, hmr: false, watch: null }, cacheDir: `${process.cwd()}/node_modules/.vite-bench${port}${root ? 'o' : ''}`, logLevel: 'error' });
await server.listen();
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', low ? '--force_low_power_gpu' : '--force_high_performance_gpu'] });
const p = await b.newPage({ viewport: lv === 'phone' ? { width: 412, height: 839 } : { width: 1920, height: 950 } });
p.on('pageerror', (e) => console.log('[error]', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('[page]', m.text().slice(0, 300)));
await p.goto(`http://localhost:${port}/?debug&play&graphics=${lv}`);
await p.waitForSelector('body[data-ready]', { timeout: 60000 });
for (const [name, x, z, yaw] of [['west end', 210, 0, 1.57], ['middle', 125, 0, 1.57], ['by the park', 60, -8, 1.57], ['tree', 37, -13, 0]]) {
  const r = await p.evaluate(async ([x, z, yaw]) => {
    walker.pos.set(x, 0.18, z); walker.yaw = yaw;
    await new Promise((r) => setTimeout(r, 1800));
    const gl = renderer.getContext(), px = new Uint8Array(4), out = [];
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let k = 0; k < 9; k++) { composer.render(); sync(); const t = performance.now(); for (let i = 0; i < 12; i++) composer.render(); sync(); out.push((performance.now() - t) / 12); }
    renderer.info.reset(); composer.render(); const i = renderer.info.render;
    return `${out.sort((a, b) => a - b)[4].toFixed(2)} ms, ${i.calls} calls, ${(i.triangles / 1e6).toFixed(2)}M triangles, ${i.points} points`;
  }, [x, z, yaw]);
  console.log(`${root ? 'OLD ' : 'new '}${low ? 'Intel' : 'RTX'} ${lv} ${name}: ${r}`);
}
await b.close(); await server.close();
