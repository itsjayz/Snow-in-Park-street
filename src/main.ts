import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Batch } from './batch';
import { Bulbs } from './bulbs';
import { Colliders } from './colliders';
import { Ctx } from './ctx';
import { L } from './layout';
import { buildDistrict } from './district';
import { buildGround, buildRailings, buildLamps, buildArches, buildWires, buildCanopy } from './street';
import { buildPark } from './park';
import { tree, stall } from './props';
import { Traffic } from './traffic';
import { Drifts, fallingSnow } from './snow';
import { Walker } from './walker';
import { Footprints } from './footprints';
import { Couple } from './couple';
import { PhotoMoment } from './photo';
import { adoptModel } from './adopt';
import { Crowd } from './crowd';
import { Wayfinder } from './wayfinding';
import { choice, choose, Choice, level, lighter, modest, Pace, Q, Sharpness, watchOver } from './quality';
import { Choir } from './choir';
import { Play } from './play';
import { buildHangings, buildTent } from './festival';
import { Snowballs } from './snowballs';
import { hangSpeakers, Sound } from './sound';
import { thumbs } from './touch';
import { goWide, placeBubbles, touch } from './ui';
import { dressing, Hero } from './hero';

const q = new URLSearchParams(location.search);
const $ = (id: string) => document.getElementById(id)!;

/** Say plainly what went wrong instead of leaving a black page. */
function trouble(text: string) {
  $('trouble').classList.remove('hidden');
  $('troubletext').textContent = text;
}
$('again').addEventListener('click', () => location.reload());
const renderer = (() => {
  try { return new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) {
    trouble('This browser could not start 3D graphics. Try the latest Chrome, Edge, Safari or Firefox, or restart the browser.');
    throw e;
  }
})();
/** Drawing resolution: the quality level's ceiling, lowered further when the machine falls behind. */
let sharp = 1;
const ratio = () => Math.min(devicePixelRatio, Q.ratio) * sharp;
renderer.setPixelRatio(ratio());
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const HAZE = new THREE.Color(0x343a78);
scene.fog = new THREE.FogExp2(HAZE, 0.0115);
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(380, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(0x0b1238) }, b: { value: HAZE }, c: { value: new THREE.Color(0x4d4688) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 a,b,c; varying vec3 d; void main(){ float h = max(normalize(d).y, 0.0); vec3 k = mix(b, c, smoothstep(0.0,0.09,h)*(1.0-smoothstep(0.09,0.3,h))*0.55); gl_FragColor = vec4(mix(k, a, smoothstep(0.08,0.65,h)), 1.0); }',
  }),
);
sky.renderOrder = 5; // last, so nothing is painted behind the houses
scene.add(sky);
// nearest things first: whatever they hide is then never coloured in
renderer.setOpaqueSort((a: THREE.RenderItem, b: THREE.RenderItem) => {
  const near = (i: THREE.RenderItem) => (i.object?.userData.near as number | undefined) ?? i.z;
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || Math.floor(near(a) / 10) - Math.floor(near(b) / 10) || (a.material?.id ?? 0) - (b.material?.id ?? 0) || near(a) - near(b) || a.id - b.id;
});

// soft reflections for baubles, wet tyre tracks and taxi paint
{
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x1c2458);
  for (const [x, y, z, c, k] of [[4, 3, 0, 0xffb050, 9], [-4, 2, 1, 0xff9040, 7], [0, 5, -4, 0x547dff, 7], [1, 3, 4, 0xcf559e, 5]] as const) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
    m.position.set(x, y, z);
    env.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.05).texture;
  scene.environmentIntensity = 0.45;
}
scene.add(new THREE.HemisphereLight(0x8c9df0, 0x4a4078, 1.15));
const moon = new THREE.DirectionalLight(0xa9baff, 0.95);
moon.castShadow = true;
moon.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 130 });
moon.shadow.bias = -0.0006;
moon.shadow.normalBias = 0.05;
scene.add(moon, moon.target);

const ctx: Ctx = {
  scene, batch: new Batch(), glowBatch: new Batch(), pools: new Batch(), root: new THREE.Group(),
  trees: [], drifts: new Drifts(), bulbs: new Bulbs(), colliders: new Colliders(), shelters: [], animated: [], lamps: [], blocks: [],
};
buildGround(ctx);
buildDistrict(ctx);
buildRailings(ctx);
buildLamps(ctx);
buildArches(ctx);
buildWires(ctx);
buildPark(ctx);
buildCanopy(ctx);
buildHangings(ctx);
const curtains = [[0x547dff, 0x8a4bff], [0xcf559e, 0xff80c0], [0x35d06a, 0x9cf0a0], [0xffc451, 0xffe3a0]];
// street trees and stalls stand between the landmarks, never in front of them
[-9, 24, 65, 99, 120, 160, 208].forEach((x, i) => tree(ctx, x, -7.9, { cascade: curtains[i % 4], strands: 24 }));
[-55, -27, 5, 32, 63, 91, 131, 152.5, 188.5, 206].forEach((x, i) => tree(ctx, x, 7.7, { hang: curtains[(i + 2) % 4], strands: 20 }));
buildTent(ctx);
stall(ctx, 160, 7.5, 0, 'books');
stall(ctx, 46, 7.5, 0, 'gifts');
stall(ctx, -14, 7.5, 0, 'food');
stall(ctx, 18, -7.35, Math.PI, 'gifts');
stall(ctx, 107, -7.35, Math.PI, 'food');
stall(ctx, 216, -7.35, Math.PI, 'gifts');

const sound = new Sound(hangSpeakers(ctx));
const prints = new Footprints(scene, ctx.shelters);
const walker = new Walker(scene, ctx.colliders, prints, renderer.domElement);
const hero = new Hero(walker.person);
const couple = new Couple(scene, prints);
const crowd = new Crowd(scene, prints);
const traffic = new Traffic(ctx);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 500);
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Q.samples });
const composer = new EffectComposer(renderer, target);
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(innerWidth, innerHeight);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.55, 1.0);
// the glow is soft anyway, so a smaller copy looks the same
const bloomSize = bloom.setSize.bind(bloom);
bloom.setSize = (w, h) => bloomSize(w / Q.bloom, h / Q.bloom);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const photo = new PhotoMoment(walker, couple);
const choir = new Choir(scene, sound);
const snowballs: Snowballs = new Snowballs(scene, walker, crowd, couple, traffic, ctx.colliders, sound, () => play.solid());
const play: Play = new Play(ctx, walker, crowd, photo, snowballs, choir, sound, renderer.domElement, camera);
thumbs(walker, renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', () => {
  renderer.setAnimationLoop(null);
  lighter();
  trouble('The graphics chip ran out of breath. Start again and the street will use lighter graphics.');
});
const way = new Wayfinder(ctx, walker, () => photo.step !== 'none' || play.mode !== 'none', () => couple.centre);
/** A tall phone screen needs a wider view to see the street. */
const lensFor = () => { camera.fov = innerWidth < innerHeight * 0.8 ? 70 : 58; };
lensFor();
addEventListener('resize', () => {
  lensFor();
  photo.camera.aspect = innerWidth / innerHeight;
  photo.camera.updateProjectionMatrix();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

/** Fixed viewpoints for reviewing the environment: ?view=<name> */
type P3 = [number, number, number];
const VIEWS: Record<string, [P3, P3]> = {
  start: [[233.5, 2.2, -13], [222, 5, 14]],
  metro: [[236.5, 1.9, -10.5], [231.5, 3, -20]],
  museum: [[247, 2, 38], [229, 6, 55]],
  asiatic: [[222, 2.2, -8.5], [215, 7.5, 12]],
  street: [[227, 2.4, 0], [180, 5.6, 0]],
  queens: [[205, 2, 6.5], [183, 9, -14]],
  hotel: [[180, 2, -7], [170, 9, 14]],
  canopy: [[190, 2, -1], [150, 6.5, 0]],
  mill: [[149, 1.9, -5], [145, 7, 11]],
  tea: [[133.5, 2, 5], [146, 7.4, -11]],
  porch: [[143, 1.7, -5], [151, 3, -11]],
  cat: [[129, 1.8, -20.5], [138, 4.6, -29]],
  marimba: [[118.6, 1.9, 24], [127.5, 4.4, 35]],
  mansion: [[124, 2, -7], [108, 9, 13]],
  camac: [[95, 2.2, 3], [77, 3, -14]],
  row: [[70, 2.4, 0.5], [20, 5, 1.5]],
  college: [[-31, 2.2, 4], [-33.5, 6.4, -28]],
  gate: [[33.5, 1.9, -1], [37.6, 4, -24]],
  tree: [[33, 1.9, -13.5], [37.5, 5.2, -24]],
  nativity: [[21.5, 1.9, -13.5], [18.8, 2.4, -21]],
  stalls: [[42.5, 2, -27.4], [56, 2.2, -26]],
  stage: [[62.5, 2.4, -31], [59.5, 3, -47]],
  taxi: [[111, 1.7, -1], [104, 1.1, -4.6]],
  above: [[175, 70, -75], [130, 0, 5]],
};
const view = VIEWS[q.get('view') ?? ''];
const hour = q.has('fps') || view;

/** A fixed set of real lights, lent to whichever lamps are closest. */
const LIGHTS = Q.lights;
const lent = Array.from({ length: LIGHTS }, () => new THREE.PointLight(0xffffff, 0, 10, 1.6));
scene.add(...lent);
function lend(eye: THREE.Vector3) {
  const near = ctx.lamps.map((l) => ({ l, d: Math.hypot(l.x - eye.x, l.z - eye.z) })).sort((a, b) => a.d - b.d);
  const edge = Math.min(near[LIGHTS]?.d ?? 1e9, 95);
  lent.forEach((p, i) => {
    const n = near[i];
    if (!n) return;
    p.position.set(n.l.x, n.l.y, n.l.z);
    p.color.set(n.l.color);
    p.distance = n.l.reach;
    p.decay = n.l.decay;
    p.intensity = n.l.power * THREE.MathUtils.clamp((edge - n.d) / 8, 0, 1); // fade at the edge, so none pops
  });
}
/** Stretches lost in the haze are not drawn at all. */
const HAZE_END = Q.haze;
function cull(eye: THREE.Vector3, groups: THREE.Group[]) {
  for (const g of groups) for (const c of g.children) {
    const s = (c as THREE.Mesh).geometry.boundingSphere!;
    const d = eye.distanceTo(s.center) - s.radius;
    c.visible = d < HAZE_END;
    c.userData.near = Math.max(0, d);
  }
}

async function boot() {
  await Promise.all([traffic.load(), adoptModel(couple.her, 'her'), adoptModel(couple.him, 'him'), hero.wear(), crowd.load()]);
  choir.gather(crowd.stream);
  crowd.settle(ctx.colliders, view ? new THREE.Vector3(...view[0]) : walker.pos, traffic);
  const parts = [ctx.batch.build(), ctx.glowBatch.build(false, false), ctx.pools.build(false, false)];
  scene.add(...parts, ctx.root, ctx.bulbs.build(), ctx.drifts.build());
  // nothing in these ever moves
  for (const p of parts) {
    p.updateMatrixWorld(true);
    p.traverse((o) => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });
  }
  const snow = fallingSnow(ctx);
  const pace = new Pace();
  const sharpness = new Sharpness((s) => {
    sharp = s;
    renderer.setPixelRatio(ratio());
    composer.setPixelRatio(ratio());
  });
  const timer = new THREE.Timer();
  const off = new THREE.Vector3(26, 52, -30);
  let frames = 0;
  let acc = 0;
  renderer.info.autoReset = false;
  const place = (p: P3, look: P3) => {
    camera.position.set(...p);
    camera.lookAt(...look);
  };
  if (view) {
    place(...view);
    walker.person.group.visible = false;
  }
  renderer.setAnimationLoop((now) => {
    // behind the title picture there is nothing to see
    if (frames > 3 && !view && !walker.enabled && !$('start').classList.contains('hidden')) return;
    if (!pace.ready(now)) return;
    if (frames > 90 && !photo.live) sharpness.frame(now);
    renderer.shadowMap.needsUpdate = frames % Q.shadowEvery === 0;
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    const before = walker.pos.clone();
    couple.avoid(walker.pos, !view);
    if (!view && !walker.frozen) crowd.avoid(walker.pos); // nobody nudges the player during a photo
    if (!view) walker.update(dt, camera);
    if (mirror) reflect(dt);
    couple.update(dt, view ? null : walker.person);
    if (!view) traffic.push(walker.pos, 0.3);
    const step = walker.pos.clone().sub(before).divideScalar(Math.max(dt, 1e-3));
    traffic.watch(photo.live ? photo.camera : camera);
    traffic.update(dt, [...crowd.movers(), ...(view ? [] : [{ x: walker.pos.x, z: walker.pos.z, vx: THREE.MathUtils.clamp(step.x, -5, 5), vz: THREE.MathUtils.clamp(step.z, -5, 5), player: true }])]);
    if (!view) photo.update(dt);
    if (!view) {
      if (!mirror) play.update(dt);
      snowballs.update(dt, camera, play.free);
      choir.update(dt, walker.pos, play.mode === 'sing');
    }
    const spy = q.has('debug') && (window as unknown as { spy?: [P3, P3] }).spy; // review close-ups only
    if (spy) place(...spy);
    crowd.update(dt, photo.live ? photo.camera : camera, view ? null : walker.person, couple);
    const eye = photo.live ? photo.camera : camera;
    sound.update(eye);
    placeBubbles(dt, eye, photo.live || way.open || mirror);
    if (mirror) crowd.part(walker.pos, 4.6);
    if (!view) way.update(dt);
    lend(eye.position);
    if (mirror) {
      // borrow one street light to see the face by
      for (const l of lent) if (l.position.distanceTo(walker.pos) < 8) l.intensity *= 0.12; // the metro lamps would bleach the snow
      const p = lent[LIGHTS - 1];
      p.position.copy(walker.pos).lerp(camera.position, 0.6).setY(walker.pos.y + 2.3);
      p.color.set(0xffe2c0);
      Object.assign(p, { intensity: 3.2, distance: 5, decay: 1.6 });
    }
    if (frames % 10 === 0) cull(eye.position, parts);
    for (const f of ctx.animated) f(timer.getElapsed());
    renderPass.camera = eye;
    const focus = view ? new THREE.Vector3(...view[1]) : walker.pos;
    // snap the shadow frame so it does not shimmer while walking
    moon.target.position.set(Math.round(focus.x), 0, Math.round(focus.z));
    moon.position.copy(moon.target.position).add(off);
    sky.position.copy(eye.position);
    snow(timer.getElapsed(), eye.position, renderer.domElement.height);
    ctx.bulbs.update(timer.getElapsed(), eye.position, renderer.domElement.height, HAZE_END);
    renderer.info.reset();
    composer.render();
    if (photo.due) {
      // develop the postcard at its own size, then restore the window
      const [w, h] = [900, 1200];
      const cam = photo.camera;
      renderPass.camera = cam;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      composer.setPixelRatio(1);
      composer.setSize(w, h);
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      snow(timer.getElapsed(), cam.position, h);
      ctx.bulbs.update(timer.getElapsed(), cam.position, h, HAZE_END);
      composer.render();
      photo.developed(renderer.domElement);
      renderer.setPixelRatio(ratio());
      renderer.setSize(innerWidth, innerHeight);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(innerWidth, innerHeight);
      cam.aspect = innerWidth / innerHeight;
      cam.updateProjectionMatrix();
    }
    acc += timer.getDelta();
    if (++frames % 30 === 0) {
      const i = renderer.info.render;
      const text = `${(30 / acc).toFixed(0)} fps · ${i.calls} calls · ${(i.triangles / 1e6).toFixed(2)}M tris`;
      acc = 0;
      $('fps').textContent = text;
    }
    if (frames === 3) document.body.dataset.ready = '1';
  });
}

/** Choosing a look: the player stands on the street and turns when dragged. */
let mirror = false;
let spin = 0;
let front = 0;
const dress = dressing(hero, $('dress'), () => {
  mirror = false;
  dress.close();
  walker.person.look = null;
  walker.person.yaw = front + Math.PI;
  begin();
  if (!touch) void Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {});
});
function openDress() {
  $('start').classList.add('hidden');
  $('hud').classList.add('hidden');
  document.exitPointerLock();
  snowballs.drop();
  $('tools').classList.add('hidden');
  walker.rest();
  photo.enabled = false;
  front = walker.yaw; // towards the camera, with the street behind
  spin = 0;
  mirror = true;
  dress.open();
}
let lastX = 0;
renderer.domElement.addEventListener('pointerdown', (e) => (lastX = e.clientX));
renderer.domElement.addEventListener('pointermove', (e) => { if (mirror && e.buttons) spin += (e.clientX - lastX) * 0.011; lastX = e.clientX; });
function reflect(dt: number) {
  const me = walker.person;
  me.yaw = front + spin;
  me.speed = 0;
  const wide = innerWidth > 700;
  const ahead = new THREE.Vector3(Math.sin(front), 0, Math.cos(front));
  const side = new THREE.Vector3(ahead.z, 0, -ahead.x);
  const far = Math.max(1.6, ctx.colliders.raycast(walker.pos.clone().setY(walker.pos.y + 1.3), ahead, 3.2) - 0.3);
  camera.position.copy(walker.pos).addScaledVector(ahead, far).add(new THREE.Vector3(0, 1.35, 0));
  // leave room for the panel
  const aim = walker.pos.clone().add(new THREE.Vector3(0, wide ? 0.95 : 0.55, 0));
  if (wide) aim.addScaledVector(side, 0.32 * far * camera.aspect * 0.5 * (410 / innerWidth) * 2.2);
  camera.lookAt(aim);
  me.look = Math.abs(Math.sin(spin / 2)) < 0.5 ? camera.position.clone() : null;
  me.update(dt);
}
addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat && play.free) openDress(); });

function begin() {
  $('start').classList.add('hidden');
  $('hud').classList.remove('hidden');
  walker.enabled = true;
  photo.enabled = true;
}
if (hour) $('fps').classList.toggle('hidden', !q.has('fps'));
if (view || q.has('play')) $('start').classList.add('hidden');
if (q.has('play')) begin();
$('begin').addEventListener('click', () => { goWide(); sound.start(); openDress(); });
{
  // how much of the street has arrived
  let got = 0;
  THREE.DefaultLoadingManager.onProgress = (_url, n, all) => { got = Math.max(got, Math.round((95 * n) / Math.max(all, 14))); $('begin').style.setProperty('--got', `${got}%`); };
}
for (const t of ['pointerup', 'keydown'] as const) addEventListener(t, () => { if (walker.enabled) sound.start(); });
{
  const show = () => { $('sound').setAttribute('aria-pressed', String(sound.on)); $('sound').title = sound.on ? 'Turn the sound off (N)' : 'Turn the sound on (N)'; };
  addEventListener('keydown', (e) => { if (e.code === 'KeyN' && !e.repeat) { sound.toggle(); show(); } });
  show();
}
{
  const g = $('graphics') as HTMLSelectElement;
  g.value = choice;
  g.addEventListener('change', () => { choose(g.value as Choice); location.reload(); });
  $('chip').classList.toggle('hidden', !(modest && /Windows/.test(navigator.userAgent)));
}
if (q.has('debug')) Object.assign(window, { play, snowballs, choir, sound, level, hero, openDress, couple, crowd, traffic, photo, walker, way, L, scene, ctx, renderer, composer, moon, __cam: camera });
void boot().then(() => { (($('begin') as HTMLButtonElement).disabled = false); $('begin').firstElementChild!.textContent = 'Explore'; watchOver(); }, (e) => { trouble('The street could not be loaded. Check your connection and start again.'); console.error(e); });
