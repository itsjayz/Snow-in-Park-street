// The map, and written directions between places -> shots/map*.png
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5193 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('[error]', e.message));
await page.goto('http://localhost:5193/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
await page.waitForTimeout(700);
await page.screenshot({ path: 'shots/arrive.png' });
await page.keyboard.press('KeyM');
await page.click('#places button[data-id=cat]');
await page.screenshot({ path: 'shots/map.png' });
await page.keyboard.press('KeyM');
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/guiding.png' });
const trips = [['metro', 'cat'], ['metro', 'museum'], ['museum', 'mill'], ['cat', 'marimba'], ['marimba', 'tree'], ['tree', 'college'], ['college', 'metro'], ['tea', 'queens'], ['mansion', 'teresa']];
for (const [a, b] of trips) console.log(`${a} -> ${b}:`, await page.evaluate(async ([a, b]) => {
  const { route, PLACES } = await import('/src/wayfinding.ts');
  const f = PLACES.find((p) => p.id === a), t = PLACES.find((p) => p.id === b);
  return route(f.x, f.z, t).steps.join(' | ');
}, [a, b]));
await browser.close(); await server.close();
