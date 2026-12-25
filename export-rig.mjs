// Writes the stand-ins as GLB into character-kit/, as scale and joint references.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
const server = await createServer({ server: { port: 5194 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[error]', e.message));
await page.goto('http://localhost:5194/people.html');
await page.addScriptTag({ type: 'module', content: `
import { GLTFExporter } from '/node_modules/three/examples/jsm/exporters/GLTFExporter.js';
import { Person } from '/src/person.ts';
import { HER, HIM, YOU } from '/src/cast.ts';
window.out = {};
for (const [n, s] of [['her', HER], ['him', HIM], ['player', YOU]]) {
  const p = new Person(s);
  for (const [k, b] of Object.entries(p.bones)) b.name = k;
  p.mesh.name = 'body';
  p.group.updateMatrixWorld(true);
  const buf = await new GLTFExporter().parseAsync(p.group, { binary: true });
  let t = ''; const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768));
  window.out[n] = btoa(t);
}
window.done = true;` });
await page.waitForFunction(() => window.done, null, { timeout: 20000 });
const out = await page.evaluate(() => window.out);
for (const [n, b] of Object.entries(out)) writeFileSync(`character-kit/rig-${n}.glb`, Buffer.from(b, 'base64'));
await browser.close(); await server.close();
