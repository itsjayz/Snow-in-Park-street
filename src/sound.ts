import * as THREE from 'three';
import { BOX, CYL } from './batch';
import { Ctx } from './ctx';
import { L } from './layout';
import { M, std } from './materials';
import { level } from './quality';

const SONGS = ['sing-along', 'jingle-bells', 'silent-night', 'deck-the-halls', 'joy-to-the-world'];
/** The recordings differ in loudness; this evens them out so that no song jumps out of the speakers. */
const TRIM: Record<string, number> = { 'sing-along': 2.1 };
const CAROL = 0.58;
const KEY = 'park-street-sound';
/** Overall loudness. */
const VOLUME = 0.6;
const small = level === 'phone' || level === 'light';

/** Horn loudspeakers on the lamp posts. Call before the street geometry is merged. */
export function hangSpeakers(ctx: Ctx) {
  const at: THREE.Vector3[] = [];
  const cone = new THREE.CylinderGeometry(0.07, 0.24, 0.34, 14, 1, true).rotateX(-Math.PI / 2); // the wide end faces +z
  const back = new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12).rotateX(Math.PI / 2);
  const paint = std(0x8f9a94, 0.5, 0.3);
  paint.side = THREE.DoubleSide;
  const red = std(0xd23a3a, 0.5);
  const horns = (x: number, y: number, z: number, yaws: number[]) => {
    for (const a of yaws) {
      ctx.batch.base.makeRotationY(a).setPosition(x, y, z);
      ctx.batch.add(paint, cone, [0, 0, 0.34], [0.12, 0, 0]);
      ctx.batch.add(M.metalDark, back, [0, 0.02, 0.13]);
      ctx.batch.add(M.snow, BOX, [0, 0.2, 0.36], [0.12, 0, 0], [0.24, 0.05, 0.26]);
    }
    ctx.batch.base.identity();
    for (const s of [-1, 1]) ctx.batch.add(red, BOX, [x + s * 0.07, y - 0.2, z], [0, 0, s * 0.5], [0.13, 0.09, 0.05]);
    at.push(new THREE.Vector3(x, y, z));
  };
  const z = L.roadHalf + 0.55;
  for (const x of [-50, 0, 50, 100, 150, 200]) horns(x, L.kerbH + 2.95, z, [Math.PI / 2, -Math.PI / 2]);
  for (const x of [-30, 20, 70, 120, 170, 220]) horns(x, L.kerbH + 2.95, -z, [Math.PI / 2, -Math.PI / 2]);
  // one more on its own post beside the big tree
  ctx.batch.add(M.metalDark, CYL, [43.1, L.kerbH + 1.7, -18.3], [0, 0, 0], [0.06, 3.4, 0.06]);
  ctx.colliders.addCentered(43.1, -18.3, 0.12, 0.12, 3.4);
  horns(43.1, L.kerbH + 3.2, -18.3, [-Math.PI / 2, 0]);
  return at;
}

interface Horn { gain: GainNode; pan: PannerNode; delay: DelayNode; far: BiquadFilterNode; i: number; quiet: number }
export type Noise = 'scoop' | 'throw' | 'splat' | 'ding' | 'puff';

/** Carols from the street loudspeakers, the choir from its stage, and small sounds of snow. Nothing plays before the first tap or click. */
export class Sound {
  on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
  private ac: AudioContext | null = null;
  private master!: GainNode;
  private duck!: GainNode;
  private horns: Horn[] = [];
  private carol = new Audio();
  private trim!: GainNode;
  readonly choir = new Audio();
  private meter: AnalyserNode | null = null;
  private wave = new Uint8Array(256);
  private next = 0;
  private failed = 0;
  private hiss!: AudioBuffer;
  private stage = new THREE.Vector3(L.stage.x, 3.2, L.stage.z + 2);

  constructor(private speakers: THREE.Vector3[]) {
    this.choir.preload = 'none';
    addEventListener('visibilitychange', () => this.rest(document.hidden));
    addEventListener('pagehide', () => this.rest(true));
  }

  toggle() {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? 'on' : 'off'); } catch { /* private window */ }
    if (this.on) this.start();
    if (this.ac) this.master.gain.setTargetAtTime(this.on ? VOLUME : 0, this.ac.currentTime, 0.08);
    if (!this.on) this.carol.pause();
    else void this.carol.play().catch(() => {});
    return this.on;
  }
  private rest(away: boolean) {
    if (!this.ac) return;
    if (away) { this.carol.pause(); this.choir.pause(); void this.ac.suspend(); }
    else { void this.ac.resume(); if (this.on) void this.carol.play().catch(() => {}); }
  }

  /** Must be called from a tap, click or key press. */
  start() {
    if (this.ac) { if (this.ac.state === 'suspended' && !document.hidden) void this.ac.resume(); return; }
    if (!('AudioContext' in window)) return;
    const ac = (this.ac = new AudioContext({ latencyHint: 'playback' }));
    this.master = ac.createGain();
    this.master.gain.value = this.on ? VOLUME : 0;
    const limit = ac.createDynamicsCompressor();
    this.master.connect(limit).connect(ac.destination);
    // a tinny horn: no bass, little treble, a nasal peak and a trace of strain
    const filter = (type: BiquadFilterType, f: number, q = 0.7, g = 0) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
    const strain = ac.createWaveShaper();
    strain.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.2) / Math.tanh(2.2));
    this.duck = ac.createGain();
    this.trim = ac.createGain();
    ac.createMediaElementSource(this.carol).connect(this.trim).connect(filter('highpass', 330)).connect(filter('peaking', 1500, 1.1, 6)).connect(strain).connect(filter('lowpass', 4200)).connect(this.duck);
    for (let i = 0; i < (small ? 2 : 4); i++) {
      const h: Horn = { gain: ac.createGain(), pan: ac.createPanner(), delay: ac.createDelay(0.5), far: filter('lowpass', 4200), i: -1, quiet: 0 };
      h.gain.gain.value = 0;
      Object.assign(h.pan, { panningModel: small ? 'equalpower' : 'HRTF', distanceModel: 'inverse', refDistance: 4.5, rolloffFactor: 1.25, maxDistance: 160 });
      this.duck.connect(h.delay).connect(h.far).connect(h.gain).connect(h.pan).connect(this.master);
      this.horns.push(h);
    }
    // the choir has a proper sound system
    const pan = ac.createPanner();
    Object.assign(pan, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 9, rolloffFactor: 1.6, maxDistance: 160 });
    this.put(pan, this.stage);
    this.meter = ac.createAnalyser();
    this.meter.fftSize = 256;
    const voice = ac.createMediaElementSource(this.choir);
    const mix = ac.createGain();
    mix.gain.value = 0.7;
    voice.connect(mix).connect(pan).connect(this.master);
    voice.connect(this.meter);
    this.hiss = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
    const d = this.hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.carol.addEventListener('ended', () => setTimeout(() => this.play(), 2600));
    this.carol.addEventListener('playing', () => (this.failed = 0));
    this.carol.addEventListener('error', () => { if (++this.failed < SONGS.length) setTimeout(() => this.play(), 1500); });
    this.play();
    // phones only let a player start by itself later if it was first started by a finger
    this.choir.src = 'audio/the-night-it-snowed.mp3';
    this.choir.muted = true;
    void this.choir.play().then(() => { if (this.choir.muted) { this.choir.pause(); this.choir.currentTime = 0; this.choir.muted = false; } }).catch(() => (this.choir.muted = false));
  }

  private play() {
    const song = SONGS[this.next++ % SONGS.length];
    this.trim.gain.value = TRIM[song] ?? CAROL;
    this.carol.src = `audio/${song}.mp3`;
    if (this.on && !document.hidden) void this.carol.play().catch(() => {});
  }
  get playing() { return !this.carol.paused && !!this.ac; }

  sing() { if (this.ac && !document.hidden) { this.choir.muted = false; void this.choir.play().catch(() => {}); } }
  /** How loud the choir is right now, 0 to 1. */
  get loud() {
    if (!this.meter || this.choir.paused) return 0;
    this.meter.getByteTimeDomainData(this.wave);
    let s = 0;
    for (const v of this.wave) s += (v - 128) ** 2;
    return Math.min(1, Math.sqrt(s / this.wave.length) / 34);
  }

  private put(p: PannerNode, v: THREE.Vector3) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; }

  update(cam: THREE.Camera) {
    const ac = this.ac;
    if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    const ear = cam.position;
    const f = cam.getWorldDirection(new THREE.Vector3());
    const l = ac.listener;
    if (l.positionX) {
      l.positionX.value = ear.x; l.positionY.value = ear.y; l.positionZ.value = ear.z;
      l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(ear.x, ear.y, ear.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    const near = this.speakers.map((p, i) => ({ i, d: p.distanceTo(ear) })).sort((a, b) => a.d - b.d).slice(0, this.horns.length);
    for (const h of this.horns) {
      if (!near.some((n) => n.i === h.i)) {
        // fade out where it was, then start again at a speaker nobody else has
        if (h.quiet === 0) { h.quiet = now + (h.i < 0 ? 0 : 0.35); h.gain.gain.setTargetAtTime(0, now, 0.08); }
        if (now < h.quiet) continue;
        const free = near.find((n) => !this.horns.some((o) => o.i === n.i));
        if (!free) continue;
        h.i = free.i;
        h.quiet = 0;
        this.put(h.pan, this.speakers[h.i]);
        h.delay.delayTime.value = Math.min(0.45, free.d / 343);
        h.gain.gain.setTargetAtTime(0.42, now, 0.3);
      } else h.quiet = 0;
      // sound takes time to arrive, so farther horns echo down the street, and duller
      const d = this.speakers[h.i].distanceTo(ear);
      h.delay.delayTime.setTargetAtTime(Math.min(0.45, d / 343), now, 0.6);
      h.far.frequency.setTargetAtTime(THREE.MathUtils.clamp(4600 - d * 55, 1300, 4200), now, 0.3);
    }
    const s = this.stage.distanceTo(ear);
    const hush = this.choir.paused || this.choir.muted ? 0 : THREE.MathUtils.clamp((44 - s) / 20, 0, 1);
    this.duck.gain.setTargetAtTime(1 - hush * 0.95, now, 0.6);
  }

  fx(kind: Noise, at: THREE.Vector3, pitch = 1) {
    const ac = this.ac;
    if (!ac || !this.on || ac.state !== 'running') return;
    const t = ac.currentTime;
    const pan = ac.createPanner();
    Object.assign(pan, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 4, rolloffFactor: 1.2 });
    this.put(pan, at);
    const g = ac.createGain();
    g.connect(pan).connect(this.master);
    if (kind === 'ding') {
      for (const [r, a] of [[1, 0.2], [2.76, 0.07], [5.4, 0.03]]) {
        const o = ac.createOscillator();
        const e = ac.createGain();
        o.frequency.value = 1050 * pitch * r;
        e.gain.setValueAtTime(a, t);
        e.gain.exponentialRampToValueAtTime(0.0004, t + 1.1 / Math.sqrt(r));
        o.connect(e).connect(g);
        o.start(t);
        o.stop(t + 1.2);
        if (r === 1) o.onended = () => pan.disconnect();
      }
      return;
    }
    const [f0, f1, len, vol] = { scoop: [900, 2200, 0.32, 0.5], throw: [500, 1700, 0.2, 0.28], splat: [1700, 320, 0.24, 1.1], puff: [700, 160, 0.5, 0.9] }[kind];
    const n = ac.createBufferSource();
    n.buffer = this.hiss;
    const b = ac.createBiquadFilter();
    b.type = 'bandpass';
    b.Q.value = 0.9;
    b.frequency.setValueAtTime(f0 * pitch, t);
    b.frequency.exponentialRampToValueAtTime(f1 * pitch, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.connect(b).connect(g);
    n.start(t, Math.random() * 0.05, len + 0.02);
    n.onended = () => pan.disconnect();
  }
}
