// Frame rate with one page open: median over a few seconds at several places
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5192 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5192/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
for (const [n, x, z, yaw] of [['start', 232, -16.6, 2.72], ['junction', 226, 0, 1.57], ['mid-street', 150, 0, 1.57], ['Camac', 95, 0, 1.57], ['tree', 37, -14, 0], ['tea room', 150, -5, 0], ['college', -33, 0, 0]]) {
  const f = await page.evaluate(async ([x, z, yaw]) => {
    walker.pos.set(x, 0.18, z); walker.yaw = yaw; const t = [];
    await new Promise((r) => { let n = 0, last = 0; const k = (now) => { if (n++ > 40) t.push(now - last); last = now; n < 220 ? requestAnimationFrame(k) : r(); }; requestAnimationFrame(k); });
    t.sort((a, b) => a - b); return [t[t.length >> 1], t[Math.floor(t.length * 0.95)]];
  }, [x, z, yaw]);
  console.log(`${n}: median ${(1000 / f[0]).toFixed(0)} fps, slowest 5% ${(1000 / f[1]).toFixed(0)} fps`);
}
await browser.close(); await server.close();
