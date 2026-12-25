// The activities, with real keys: node play-test.mjs snow|make|sing|tree|phone
import { chromium, devices } from 'playwright-core';
import { createServer } from 'vite';
const part = process.argv[2] ?? 'snow';
const port = { snow: 5171, make: 5172, sing: 5174, tree: 5175, phone: 5176 }[part];
const server = await createServer({ server: { port }, cacheDir: `node_modules/.vite-${part}`, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(part === 'phone' ? { ...devices['Pixel 7'], deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message + (e.stack ?? '').split('\n')[1]));
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text().slice(0, 300)));
const say = (...a) => console.log(part + ':', ...a);
const shot = (n) => page.screenshot({ path: `shots/play-${n}.png` });
const wait = (ms) => page.waitForTimeout(ms);
const until = (f, a, t = 15000) => page.waitForFunction(f, a, { timeout: t }).then(() => true, () => false);
const at = (x, z, yaw, pitch = 0.1, zoom = 5) => page.evaluate((a) => { walker.pos.set(a[0], 0.18, a[1]); Object.assign(walker, { yaw: a[2], pitch: a[3], zoom: a[4] }); }, [x, z, yaw, pitch, zoom]);
const tap = (k) => page.keyboard.press(k);
const prompt = () => page.evaluate(() => document.getElementById('prompt').textContent.trim());
await page.goto(`http://localhost:${port}/?debug${part === 'phone' ? '&flat' : '&play'}`);

if (part === 'phone') {
  await page.waitForSelector('#begin:not([disabled])', { timeout: 60000 });
  say('level', await page.evaluate(() => level), '| title', await shot('phone-title') && 'ok');
  await page.tap('#begin'); await wait(900); if (await page.isVisible('#upright')) await page.tap('#upright'); await wait(300); await shot('phone-dress');
  await page.tap('#ready'); await wait(1500); await shot('phone-walk');
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const p0 = await page.evaluate(() => walker.pos.toArray()); const y0 = await page.evaluate(() => walker.yaw);
  await touch('touchStart', [[90, 650, 1]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[90, 650 - i * 8, 1]]);
  await wait(1200); await shot('phone-stick');
  await touch('touchStart', [[90, 586, 1], [320, 400, 2]]); for (let i = 1; i <= 8; i++) { await touch('touchMove', [[90, 586, 1], [320 - i * 8, 400, 2]]); await wait(20); }
  await touch('touchEnd', []); await wait(300);
  say('walked', await page.evaluate((p) => Math.hypot(walker.pos.x - p[0], walker.pos.z - p[2]).toFixed(1), p0), 'm; turned', await page.evaluate((y) => (walker.yaw - y).toFixed(2), y0), '; stops after letting go:', await page.evaluate(() => walker.stick.length() === 0));
  await at(31, -31.5, 0.4); await wait(500);
  await page.tap('#tools [data-key=KeyF]'); await wait(1000); say('snowball in hand', await page.evaluate(() => snowballs.ready)); await shot('phone-ball');
  await page.tap('#prompt [data-key=KeyF]'); await wait(700); say('thrown', await page.evaluate(() => snowballs.score.thrown));
  await page.tap('#tools [data-key=KeyB]'); await wait(300); say('mode', await page.evaluate(() => play.mode), '|', await prompt());
  for (let i = 0; i < 3; i++) { await page.tap('#prompt [data-key=KeyE]'); await wait(2700); }
  await wait(900); await shot('phone-snowman'); await page.tap('#done'); await wait(1300);
  await page.tap('#tools [data-key=KeyX]'); await wait(2600); const b = await (await page.$('#prompt [data-key=KeyE]')).boundingBox();
  await touch('touchStart', [[b.x + 40, b.y + 15, 5]]); await wait(900); say('arms open while held', await page.evaluate(() => walker.person.wings.toFixed(2))); await shot('phone-angel'); await touch('touchEnd', []);
  await page.tap('#prompt [data-key=KeyQ]'); await wait(1600);
  await at(60, -42.3, 0); await wait(500); await page.tap('#prompt [data-key=KeyE]'); await wait(2500); await shot('phone-sing'); await page.tap('#prompt [data-key=KeyQ]'); await wait(1300);
  await at(37, -17.5, 0); await wait(400); await page.tap('#prompt [data-key=KeyT]'); await wait(1500); await page.touchscreen.tap(200, 380); await wait(300); say('hung', await page.evaluate(() => play.ornaments.list.length)); await shot('phone-tree');
  await page.tap('#trim [data-key=KeyQ]'); await wait(1200); await page.tap('#tools [data-key=KeyM]'); await wait(500); await shot('phone-map');
  await page.tap('#fold'); await page.setViewportSize({ width: 840, height: 390 }); await wait(900); await shot('phone-wide');
  // the chip gives up: a plain message, and lighter next time
  await page.evaluate(() => renderer.forceContextLoss()); await wait(500); await shot('phone-lost'); say('told the player', await page.isVisible('#trouble'), '| next time', await page.evaluate(() => localStorage.getItem('park-street-lower')));
  await page.tap('#again'); say('starts again', await page.waitForSelector('#begin:not([disabled])', { timeout: 60000 }).then(() => true));
} else {
  await page.waitForSelector('body[data-ready]', { timeout: 60000 });
  await page.mouse.move(400, 300); await tap('ShiftLeft'); await wait(300);
}
if (part === 'snow') {
  // throw at walkers, twice each way: once when their first throw misses, once when it does not
  for (const wide of [1, 0]) {
    const ok = await page.evaluate((wide) => {
      snowballs.wide = wide; snowballs.score = { thrown: 0, hits: 0, returned: 0, missed: 0, caught: 0 };
      walker.pos.set(wide ? 60 : 170, 0.18, -8.6); return true;
    }, wide);
    await wait(700);
    let hit = false;
    for (let n = 0; n < 8 && !hit; n++) {
      await page.evaluate(() => { const c = crowd.stream.all.filter((w) => w.phase === 'line' && w.person.group.visible | 1 && !w.held).map((w) => ({ w, d: Math.hypot(w.pos.x - walker.pos.x, w.pos.z - walker.pos.z) })).filter((o) => o.d > 3 && o.d < 9 && Math.abs(o.w.pos.z) > 6.5 && Math.sign(o.w.pos.z) === Math.sign(walker.pos.z)).sort((a, b) => a.d - b.d)[0]; if (c) { walker.yaw = Math.atan2(walker.pos.x - c.w.pos.x, walker.pos.z - c.w.pos.z); walker.pitch = 0.06; } });
      if (!(await page.evaluate(() => snowballs.ready))) { await tap('KeyF'); await wait(850); }
      if (n === 0) await shot(`hold-${wide}`);
      await page.evaluate(() => { const c = crowd.stream.all.map((w) => ({ w, d: Math.hypot(w.pos.x - walker.pos.x, w.pos.z - walker.pos.z) })).filter((o) => o.d > 2.5 && o.d < 10 && Math.sign(o.w.pos.z) === Math.sign(walker.pos.z) && Math.abs(o.w.pos.z) > 6.5).sort((a, b) => a.d - b.d)[0]; if (c) walker.yaw = Math.atan2(walker.pos.x - c.w.pos.x, walker.pos.z - c.w.pos.z); });
      await wait(120); await tap('KeyF'); hit = await until(() => snowballs.score.hits > 0, null, 1600);
    }
    await wait(500); await shot(`hit-${wide}`);
    if (wide) { await page.keyboard.down('KeyS'); await page.keyboard.down('ShiftLeft'); } // run away: it must still land
    const back = await until(() => snowballs.score.caught > 0, null, 14000);
    await page.keyboard.up('KeyS'); await page.keyboard.up('ShiftLeft');
    await wait(150); await shot(`back-${wide}`);
    say(wide ? 'first throw misses, player runs:' : 'first throw lands:', 'hit back', back, JSON.stringify(await page.evaluate(() => snowballs.score)));
    say('lets them go again', await until(() => snowballs.pranks.length === 0 && !crowd.stream.all.some((w) => w.held), null, 6000));
  }
  // the couple too
  await page.evaluate(() => { snowballs.wide = 0; const c = couple.centre; walker.pos.set(c.x - 5, 0.18, c.z + 0.3); walker.yaw = Math.atan2(-5, 0.3); walker.pitch = 0.05; snowballs.score.caught = 0; });
  await tap('KeyF'); await wait(900); await page.evaluate(() => { const c = couple.him.group.position; walker.yaw = Math.atan2(walker.pos.x - c.x, walker.pos.z - c.z); }); await wait(100);
  await page.evaluate(() => { for (const w of crowd.stream.all) if (Math.hypot(w.pos.x - couple.centre.x, w.pos.z - couple.centre.z) < 6) { w.pos.x += 12; } }); await tap('KeyF');
  say('couple throws back', await until(() => snowballs.score.caught > 0, null, 9000)); await wait(4500);
  say('couple hand in hand again', await page.evaluate(() => couple.holding + ' ' + (couple.her.wrist('L').distanceTo(couple.him.wrist('R')) * 100).toFixed(1) + ' cm'));
  // excuse me: the hint appears once, people step aside, and it never returns
  await page.evaluate(() => { play.told = false; }); const crowdIn = () => page.evaluate(() => { const s = crowd.stream; let k = 0; const p = walker.pos; for (const w of s.all.filter((w) => s.single(w)).slice(0, 5)) { w.pos.set(p.x - 1 - (k % 3) * 0.9, 0.18, p.z + (k - 2) * 0.16); w.v = 0; w.loop && (w.ghost = 0); w.keep ??= w.pace; w.pace = 0; k++; } walker.yaw = Math.PI / 2; });
  await at(110, -8.5, Math.PI / 2, 0.15, 4); await wait(500); await page.evaluate(() => { crowd.stream.walk = () => {}; }); await crowdIn(); await page.keyboard.down('KeyW'); say('hint shown', await until(() => !document.getElementById('nudge').classList.contains('hidden'), null, 5000)); await wait(200); await shot('nudge');
  const x0 = await page.evaluate(() => { return walker.pos.x; }); await tap('Space'); await wait(900); await shot('aside'); await wait(1100); await page.keyboard.up('KeyW');
  say('way opened, walked', await page.evaluate((x) => (x - walker.pos.x).toFixed(1), x0), 'm in 2 s; hint gone', await page.evaluate(() => document.getElementById('nudge').classList.contains('hidden')));
  await crowdIn(); await page.keyboard.down('KeyW'); say('hint a second time', await until(() => !document.getElementById('nudge').classList.contains('hidden'), null, 3500)); await page.keyboard.up('KeyW'); await page.evaluate(() => { for (const w of crowd.stream.all) w.held = false; });
}
if (part === 'make') {
  await at(200, -8.5, 1.2); await wait(300); await tap('KeyB'); await wait(300); say('on a busy pavement:', await page.evaluate(() => play.mode + ' | ' + document.querySelector('.bubble')?.textContent));
  await at(31, -31.5, 0.4); await wait(600); await tap('KeyB'); await wait(1100); say('in the park:', await page.evaluate(() => play.mode), '|', await prompt());
  await tap('KeyE'); await wait(900); await shot('roll'); await wait(1600); await tap('KeyE'); await wait(1900); await shot('lift'); await wait(700); await tap('KeyE'); await wait(3600); await shot('plain');
  const pick = (n, v) => page.locator(`#build input[name=snow-${n}][value="${v}"]`).check({ force: true });
  await pick('hat', 'taxi'); await pick('scarf', '1'); await pick('arms', 'wave'); await pick('eyes', 'glasses'); await pick('extra', 'tea'); await wait(400); await shot('dressed');
  await pick('hat', 'santa'); await pick('nose', 'bulb'); await pick('arms', 'mittens'); await pick('extra', 'lights'); await pick('mouth', 'ooh'); await pick('size', 'big'); await wait(400); await shot('dressed2');
  for (let i = 0; i < 10; i++) await page.click('#shuffle'); await pick('hat', 'topper'); await pick('nose', 'carrot'); await pick('size', 'medium'); await page.click('#snowpic'); await until(() => photo.step === 'card'); await wait(600); await shot('snowpic'); await page.click('#keep'); await wait(300);
  await page.click('#done'); await wait(1400); await shot('built'); say('standing', await page.evaluate(() => play.men.length + ', mode ' + play.mode + ', free ' + play.free), '|', await prompt());
  await tap('KeyB'); await wait(1300); say('edit again', await page.evaluate(() => play.mode + ' ' + play.men.length)); await page.click('#done'); await wait(1200);
  await at(27.6, -44, 1.0); await wait(500); await tap('KeyX'); await wait(700); await shot('fall'); await wait(1300);
  for (let i = 0; i < 3; i++) { await page.keyboard.down('KeyE'); await wait(800); if (i === 1) await shot('angel-open'); await page.keyboard.up('KeyE'); await wait(800); } await shot('angel');
  await tap('KeyP'); await until(() => photo.step === 'card'); await wait(600); await shot('angel-card'); await page.click('#keep'); await wait(200);
  await tap('KeyQ'); await wait(500); await shot('rise'); await wait(1200); await page.evaluate(() => { walker.pitch = 0.75; walker.zoom = 6; }); await page.keyboard.down('KeyD'); await wait(900); await page.keyboard.up('KeyD'); await wait(300); await shot('angel-left');
  say('up again', await page.evaluate(() => `${play.free} lie ${walker.person.lie} crouch ${walker.person.crouch}`));
  await page.reload(); await page.waitForSelector('body[data-ready]', { timeout: 60000 }); say('snowman still there after reload:', await page.evaluate(() => play.men.length));
}
if (part === 'sing') {
  await at(60, -36, 0, 0.12, 5); await wait(1500); await shot('choir');
  say('carol playing', await page.evaluate(() => sound.playing), '| choir', await until(() => choir.singing, null, 9000), await page.evaluate(() => choir.tune));
  await page.evaluate(() => choir.start('own')); await wait(1500); say('own song running', await page.evaluate(() => choir.time.toFixed(1)));
  await at(60, -42.3, 0); await wait(400); say('prompt:', await prompt()); await tap('KeyE'); await wait(2500); await shot('sing');
  say('tune', await page.evaluate(() => `${choir.tune} ${choir.time.toFixed(1)} s, loud ${sound.loud.toFixed(2)}, street hushed to ${sound.duck.gain.value.toFixed(2)}`));
  await page.keyboard.down('KeyE'); await wait(900); await shot('bignote'); await page.keyboard.up('KeyE');
  await page.evaluate(() => (window.spy = [[59.2, 2.9, -44.7], [58.7, 2.72, -45.8]])); await wait(500); await shot('mouth'); await page.evaluate(() => (window.spy = [[60.6, 3.2, -45.6], [60.2, 2.85, -47.6]])); await wait(500); await shot('singers'); await page.evaluate(() => (window.spy = null));
  await tap('KeyP'); await until(() => photo.step === 'card'); await wait(600); await shot('sing-card'); await page.click('#keep'); await wait(300);
  await page.evaluate(() => { choir.start('own'); }); await wait(300); await page.evaluate(() => { sound.choir.currentTime = 26; }); await wait(700); await shot('lyrics');
  await tap('KeyQ'); await wait(1300); say('back down', await page.evaluate(() => `${play.free} z ${walker.pos.z.toFixed(1)}`));
  await tap('KeyN'); await wait(500); say('sound off', await page.evaluate(() => `${sound.on} gain ${sound.master.gain.value.toFixed(2)}`)); await tap('KeyN');
  // louder near a speaker than between them
  const level = (x, z) => page.evaluate(async ([x, z]) => { walker.pos.set(x, 0.18, z); const a = sound.ac.createAnalyser(); a.fftSize = 2048; sound.master.connect(a); await new Promise((r) => setTimeout(r, 1500)); const b = new Float32Array(2048); let s = 0; for (let i = 0; i < 25; i++) { a.getFloatTimeDomainData(b); for (const v of b) s += v * v; await new Promise((r) => setTimeout(r, 40)); } sound.master.disconnect(a); return +(10 * Math.log10(s / 25 / 2048)).toFixed(1); }, [x, z]);
  say('loudness dB: under a speaker', await level(150, 5), '| halfway', await level(135, 0), '| down a side street', await level(132, -38));
  await at(150, 1.5, -0.4, 0.0, 3); await page.evaluate(() => (window.spy = [[147.2, 2.4, 3.6], [150, 3.1, 6.55]])); await wait(600); await shot('speaker');
}
if (part === 'tree') {
  await at(37, -17.4, 0); await wait(500); say('prompt:', await prompt()); await tap('KeyT'); await wait(1500); await shot('tree-start');
  const pick = async (k, c) => { await page.click(`#trim [data-kind=${k}]`); await page.click(`#trim [data-color="${c}"]`); };
  await pick('star', 5); for (const [x, y] of [[640, 520], [720, 480], [800, 520], [690, 380], [760, 360]]) { await page.mouse.click(x, y); await wait(150); }
  await pick('bell', 0); for (const [x, y] of [[660, 440], [740, 420], [790, 460]]) { await page.mouse.click(x, y); await wait(150); }
  await pick('bulb', 4); for (let i = 0; i < 8; i++) { await tap('KeyE'); await wait(120); }
  say('hung', await page.evaluate(() => play.ornaments.list.length)); await tap('KeyZ'); await page.mouse.click(60, 200); say('after undo and a miss', await page.evaluate(() => play.ornaments.list.length)); await wait(300); await shot('tree');
  await tap('KeyP'); await until(() => photo.step === 'card'); await wait(500); await shot('tree-card'); await page.click('#keep'); await wait(200); await tap('KeyQ'); await wait(1200);
  for (const [i, x, z] of [[0, 24, -9.4], [1, 5, 8.9], [2, 47, -16.2]]) {
    await at(x, z, 0); await wait(500); say('street tree prompt:', await prompt()); await tap('KeyT'); await wait(1300); await pick('star', 0); for (let k = 0; k < 9; k++) { await tap('KeyE'); await wait(60); } await pick('bell', 1); for (let k = 0; k < 7; k++) { await tap('KeyE'); await wait(60); } await wait(300); await shot(`tree-${i}`);
    say('total', await page.evaluate(() => play.ornaments.list.length)); await tap('KeyQ'); await wait(1100);
  }
  await page.reload(); await page.waitForSelector('body[data-ready]', { timeout: 60000 }); say('kept after reload', await page.evaluate(() => play.ornaments.list.length));
}
say('errors', JSON.stringify(errors));
await browser.close(); await server.close(); process.exit(0);
