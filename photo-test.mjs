// Plays the encounter with real keys: ask, stand, ready, retake, keep, resume. Checks hands stay joined.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const server = await createServer({ server: { port: 5196 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:5196/?debug&play');
await page.waitForSelector('body[data-ready]', { timeout: 40000 });
const shot = (n) => page.screenshot({ path: `shots/${n}.png` });
const cam = (x, z, yaw, pitch = 0.05, zoom = 4) => page.evaluate((a) => { walker.pos.set(a[0], 0.18, a[1]); walker.yaw = a[2]; walker.pitch = a[3]; walker.zoom = a[4]; }, [x, z, yaw, pitch, zoom]);
// a full lap of the walk, simulated quickly: hands must stay joined, and nobody may pass through anything solid
const lap = await page.evaluate(() => {
  let worst = 0, at = '', n = 0, hits = new Set(), pauses = 0, was = couple.mode;
  for (let i = 0; i < 60 * 520; i++) {
    couple.update(1 / 60, null);
    if (couple.mode !== was) { was = couple.mode; if (was === 'pause') pauses++; }
    if (i < 60) continue;
    const d = couple.her.wrist('L').distanceTo(couple.him.wrist('R')); n++;
    if (d > worst) { worst = d; at = couple.mode + ' ' + couple.centre.toArray().map((v) => v.toFixed(1)); }
    for (const w of [couple.her, couple.him]) { const p = w.group.position; ctx.colliders.boxes.forEach((b, k) => { if (b.min.y < 1.6 && p.x > b.min.x - 0.2 && p.x < b.max.x + 0.2 && p.z > b.min.z - 0.2 && p.z < b.max.z + 0.2) hits.add(k + '@' + p.x.toFixed(1) + ',' + p.z.toFixed(1)); }); }
  }
  return { worstHandGapCm: +(worst * 100).toFixed(1), at, pauses, hits: [...hits].slice(0, 5) };
});
console.log('lap', JSON.stringify(lap));
const until = (f, t = 12000) => page.waitForFunction(f, null, { timeout: t });
// bring them to mid-street, then the tree, without waiting for the whole walk
const skip = (cond) => page.evaluate(async (c) => { walker.pos.set(50, 0.18, 8); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const ok = new Function('return ' + c); for (let i = 0; i < 40000 && !ok(); i++) couple.update(1 / 60, null); }, cond);
await skip("couple.mode==='stroll' && couple.centre.x<108 && couple.centre.x>104 && couple.centre.z<-9.2");
await cam(100.5, -8.6, -Math.PI / 2 + 0.05, 0.02, 1.4); await page.waitForTimeout(900); await shot('couple-walk');
await skip("couple.mode==='pause' && couple.atTree");
await cam(35.6, -18.2, Math.PI + 0.75, 0.02, 1.1); await page.waitForTimeout(1800); await shot('couple-pause');
await cam(37.3, -14.6, 0, 0.1, 4.4); await page.waitForTimeout(500);
console.log('prompt:', await page.textContent('#prompt')); await shot('ask');
await page.keyboard.press('KeyE');
await cam(37, -18.0, 0.3, 0.05, 3.2);
await until(() => couple.settled); await page.waitForTimeout(900);
console.log('prompt:', await page.textContent('#prompt'));
await page.evaluate(() => { walker.yaw = Math.PI; walker.zoom = 2.6; }); await page.waitForTimeout(500); await shot('photographer');
for (let i = 1; i <= 2; i++) {
  await page.keyboard.press(i === 1 ? 'KeyE' : 'KeyR');
  await page.waitForTimeout(1900); if (i === 1) await shot('finder');
  await until(() => photo.step === 'card', 9000); await page.waitForTimeout(600); await shot(`card${i}`);
}
const from = await page.evaluate(() => walker.pos.toArray());
await page.keyboard.press('KeyE'); await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD');
const to = await page.evaluate(() => walker.pos.toArray());
console.log('controls back:', Math.hypot(to[0] - from[0], to[2] - from[2]).toFixed(2), 'm; postcard kept:', await page.isVisible('#kept'));
await page.evaluate(() => walker.pos.set(31, 0.18, -13));
await until(() => couple.mode === 'pause', 12000); await page.evaluate(() => walker.pos.set(60, 0.18, 8)); await until(() => couple.mode === 'stroll', 12000); await page.waitForTimeout(1500);
console.log('resumed, hand gap cm:', await page.evaluate(() => (couple.her.wrist('L').distanceTo(couple.him.wrist('R')) * 100).toFixed(1)));
console.log('errors', errors.filter((e) => !/404/.test(e)));
await browser.close(); await server.close();
