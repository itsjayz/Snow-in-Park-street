// The two crowd people: a full routine each (nothing solid touched), then pictures -> shots/crowd-*.png
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5191 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
await page.goto('http://localhost:5191/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
await page.addStyleTag({ content: '#hud,#prompt{display:none!important}' });
console.log(JSON.stringify(await page.evaluate(() => {
  const hits = new Set(); let gap = 9; const span = crowd.people.map(() => [1e9, -1e9]);
  for (let i = 0; i < 60 * 90; i++) crowd.people.forEach((p, k) => {
    p.update(1 / 60, null);
    span[k] = [Math.min(span[k][0], p.pos.x), Math.max(span[k][1], p.pos.x)];
    if (![p.pos.x, p.pos.z, p.person.yaw].every(Number.isFinite)) hits.add('NaN');
    for (const b of ctx.colliders.boxes) if (b.min.y < 1.6 && p.pos.x > b.min.x - .2 && p.pos.x < b.max.x + .2 && p.pos.z > b.min.z - .2 && p.pos.z < b.max.z + .2) hits.add(`${k}@${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`);
  });
  return { span, hits: [...hits].slice(0, 6) };
})));
const spy = async (name, f) => { await page.evaluate(f); await page.waitForTimeout(250); await page.screenshot({ path: `shots/crowd-${name}.png` }); };
const look = (k, a, r, h = 1.25, y = 1.0) => `{const p=crowd.people[${k}],w=p.person.yaw+${a};window.spy=[[p.pos.x+Math.sin(w)*${r},${h},p.pos.z+Math.cos(w)*${r}],[p.pos.x,${y},p.pos.z]];}`;
const run = (k, cond) => page.evaluate(([k, c]) => { const p = crowd.people[k], ok = new Function('p', 'return ' + c); for (let i = 0; i < 6000 && !ok(p); i++) p.update(1 / 60, null); }, [k, cond]);
await page.evaluate(() => walker.pos.set(152, 0.18, 2)); await page.waitForTimeout(300);
await run(0, 'p.wait>3&&p.wait<5&&p.i===0');
await spy('customer-front', look(0, 0.25, 2.7)); await spy('customer-face', look(0, 0.35, 1.15, 1.55, 1.48));
await run(0, 'p.wait<=0&&p.pos.x>152&&p.pos.x<153&&p.i===0');
await spy('customer-walk', look(0, 0.9, 2.7)); await spy('customer-back', look(0, 3.0, 2.7));
await page.evaluate(() => walker.pos.set(27, 0.18, -12)); await page.waitForTimeout(300);
await run(1, 'p.t%24>10&&p.t%24<10.2'); await spy('friend-back', look(1, 2.6, 3.4, 1.7, 1.5));
await run(1, 'p.t%24>13&&p.t%24<13.2'); await spy('friend-front', look(1, 0.6, 2.7)); 
await run(1, 'p.t%24>18&&p.t%24<18.2'); await spy('friend-check', look(1, 0.7, 1.5, 1.55, 1.4));
await run(1, 'p.t%24>21&&p.t%24<21.2'); await spy('friend-side', look(1, 1.6, 2.7));
console.log('errors', errors);
await browser.close(); await server.close();
