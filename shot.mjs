// node shot.mjs [view ...]  -> shots/<view>.png (three pages at a time)
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const views = process.argv.slice(2);
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const worker = async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('[page]', m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('[error]', e.message));
  for (let v; (v = views.shift()); ) {
    await page.goto(`http://localhost:5199/${v === 'title' ? '' : v === 'play' ? '?play&fps' : `?view=${v}&fps`}`);
    await page.waitForSelector('body[data-ready]', { timeout: 60000 });
    await page.waitForTimeout(900);
    console.log(v, await page.textContent('#fps'));
    await page.screenshot({ path: `shots/${v}.png` });
  }
};
await Promise.all([worker(), worker(), worker()]);
await browser.close();
await server.close();
