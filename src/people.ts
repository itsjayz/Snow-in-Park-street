// Neutral review stage for the cast: people.html?shot=front|back|side|faces|walk|her|him|you
import * as THREE from 'three';
import { Person } from './person';
import { HER, HIM, YOU } from './cast';
import { adoptModel } from './adopt';

const shot = new URLSearchParams(location.search).get('shot') ?? 'front';
const r = new THREE.WebGLRenderer({ antialias: true });
r.setSize(innerWidth, innerHeight);
r.toneMapping = THREE.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a4580);
scene.add(new THREE.HemisphereLight(0xb8c4ff, 0x5a4a80, 1.8));
const key = new THREE.DirectionalLight(0xffd2a0, 2.4);
key.position.set(2.5, 4, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.normalBias = 0.04;
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -2.5 });
scene.add(key);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe6fa }));
floor.receiveShadow = true;
scene.add(floor);
const cast = [new Person(HER), new Person(HIM), new Person(YOU)];
cast.forEach((p, i) => {
  p.group.position.x = [-0.75, 0, 0.8][i];
  p.yaw = shot === 'back' ? Math.PI : shot === 'side' ? Math.PI / 2 : 0;
  p.speed = shot === 'walk' ? 1.2 : 0;
  if (shot === 'walk') p.yaw = 0.9;
  p.phase = i * 1.4;
  scene.add(p.group);
});
const { Hero } = await import('./hero');
const hero = new Hero(cast[2]);
await Promise.all([adoptModel(cast[0], 'her'), adoptModel(cast[1], 'him'), hero.wear()]);
Object.assign(window, { cast });
const cam = new THREE.PerspectiveCamera(shot === 'front' || shot === 'back' || shot === 'side' || shot === 'walk' ? 30 : 16, innerWidth / innerHeight, 0.1, 50);
const at = { her: [-0.75, 1.42], him: [0, 1.6], you: [0.8, 1.5], faces: [0, 1.5] }[shot];
cam.position.set(at?.[0] ?? 0, at?.[1] ?? 1.1, shot === 'faces' ? 6.2 : at ? 3 : 4.2);
cam.lookAt(at?.[0] ?? 0, at?.[1] ?? 0.93, 0);
let n = 0;
r.setAnimationLoop(() => {
  cast.forEach((p) => p.update(1 / 60));
  r.render(scene, cam);
  if (++n === 40) document.body.dataset.ready = '1';
});
