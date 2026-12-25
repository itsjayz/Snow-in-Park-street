// What a frame costs: script time and graphics-chip time. node perf-test.mjs [low] (low = the integrated chip)
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const low = process.argv.includes('low');
const server = await createServer({ server: { port: low ? 5194 : 5193 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', low ? '--force_low_power_gpu' : '--force_high_performance_gpu'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 950 } });
page.on('pageerror', (e) => console.log('error', e.message));
await page.goto(`http://localhost:${low ? 5194 : 5193}/?debug&play&uncapped${process.env.Q ?? ''}`);
await page.waitForSelector('body[data-ready]', { timeout: 60000 });
console.log(await page.evaluate(() => { const gl = renderer.getContext(); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) + ', pixel ratio ' + renderer.getPixelRatio(); }));
await page.evaluate(() => {
  const gl = renderer.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2'); window.P = { gpu: [], cpu: [], gap: [], wait: [] };
  const draw = composer.render.bind(composer); let last = 0, t0 = 0;
  const up = traffic.update.bind(traffic); traffic.update = (...a) => { t0 = performance.now(); up(...a); };
  composer.render = () => {
    const n = performance.now(); P.gap.push(n - last); last = n;
    const q = X && P.wait.length < 8 && gl.createQuery(); if (q) gl.beginQuery(X.TIME_ELAPSED_EXT, q);
    draw(); if (q) { gl.endQuery(X.TIME_ELAPSED_EXT); P.wait.push(q); }
    P.cpu.push(performance.now() - t0);
    while (P.wait[0] && gl.getQueryParameter(P.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const o = P.wait.shift(); P.gpu.push(gl.getQueryParameter(o, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(o); }
  };
});
const at = async (label) => {
  await page.evaluate(() => { P.gpu.length = P.cpu.length = P.gap.length = 0; });
  await page.waitForTimeout(1500);
  console.log(label.padEnd(22), await page.evaluate(() => { const m = (a) => a.slice(3).sort((x, y) => x - y)[(a.length - 3) >> 1]?.toFixed(1); const f = 1000 / m(P.gap); return `gpu ${m(P.gpu)} ms, script ${m(P.cpu)} ms, ${f.toFixed(0)} fps, gpu busy ${(m(P.gpu) * f / 10).toFixed(0)}%, ${renderer.info.render.calls} calls, ${(renderer.info.render.triangles / 1e6).toFixed(2)}M tris`; }));
};
const go = (x, z, yaw) => page.evaluate(([x, z, y]) => { walker.pos.set(x, 0.18, z); walker.yaw = y; }, [x, z, yaw]);
for (const [n, x, z, y] of [['start', 232, -16.6, 2.72], ['street', 200, -8, 1.57], ['tree', 37, -14, 0]]) { await go(x, z, y); await at(n); }
await go(200, -8, 1.57);
if (process.argv.includes('parts')) for (const [n, on, off] of [
  ['no shadows', 'renderer.shadowMap.autoUpdate=false', 'renderer.shadowMap.autoUpdate=true'],
  ['no bloom', 'composer.passes[1].enabled=false', 'composer.passes[1].enabled=true'],
['no crowd','window.H=[];scene.children.forEach(c=>{if(c.isGroup&&c.children[0]?.isSkinnedMesh&&c!==walker.person.group){c.scale.setScalar(1e-4)}});crowd.stream.all.forEach(w=>{w.person.mesh.visible=false})','crowd.stream.all.forEach(w=>{w.person.mesh.visible=true})'],
  ['no fairy-light glow','window.G=[];scene.traverse(o=>{if(o.isPoints&&o.visible){o.visible=false;G.push(o)}})','G.forEach(o=>o.visible=true)'],
  ['no light pools','window.G=[];scene.traverse(o=>{if(o.isMesh&&o.material.transparent&&o.visible){o.visible=false;G.push(o)}})','G.forEach(o=>o.visible=true)'],
  ['no smoothing', 'window.S0=composer.renderTarget1.samples;composer.renderTarget1.samples=composer.renderTarget2.samples=0;composer.renderTarget1.dispose();composer.renderTarget2.dispose()', 'window.S0=composer.renderTarget1.samples;composer.renderTarget1.samples=composer.renderTarget2.samples=window.S0;composer.renderTarget1.dispose();composer.renderTarget2.dispose()'],
  ['3/4 resolution', 'composer.setPixelRatio(renderer.getPixelRatio()*.75)', 'composer.setPixelRatio(renderer.getPixelRatio())'],
  ['no lamps', 'window.K=scene.children.filter(c=>c.isPointLight);scene.remove(...K)', 'scene.add(...K)'],
]) { await page.evaluate(on); await at(n); await page.evaluate(off); await page.waitForTimeout(300); }
await browser.close(); await server.close();
