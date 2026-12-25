// node shot-people.mjs front back ... -> shots/cast-<name>.png
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(process.argv.slice(2).map(async (v) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  page.on('pageerror', (e) => console.log('[error]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('[page]', m.text().slice(0, 500)));
  await page.goto(`http://localhost:5197/people.html?shot=${v}`);
  await page.waitForSelector('body[data-ready]', { timeout: 40000 });
  await page.screenshot({ path: `shots/cast-${v}.png` });
}));
await browser.close();
await server.close();
