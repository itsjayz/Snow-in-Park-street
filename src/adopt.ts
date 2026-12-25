import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Person } from './person';

/** Game joint -> accepted names in a character file (own names first, then Mixamo-style). */
const ALIASES: Record<string, string[]> = {
  hips: ['hips'], spine: ['spine'], chest: ['chest', 'spine2', 'spine1', 'upperchest'], neck: ['neck'], head: ['head'],
  armL: ['arml', 'leftarm', 'leftupperarm'], foreL: ['forel', 'leftforearm', 'leftlowerarm'], handL: ['handl', 'lefthand'], fingL: ['fingl'],
  armR: ['armr', 'rightarm', 'rightupperarm'], foreR: ['forer', 'rightforearm', 'rightlowerarm'], handR: ['handr', 'righthand'], fingR: ['fingr'],
  legL: ['legl', 'leftupleg', 'leftupperleg'], shinL: ['shinl', 'leftleg', 'leftlowerleg'], footL: ['footl', 'leftfoot'],
  legR: ['legr', 'rightupleg', 'rightupperleg'], shinR: ['shinr', 'rightleg', 'rightlowerleg'], footR: ['footr', 'rightfoot'],
  eyeL: ['eyel', 'lefteye'], eyeR: ['eyer', 'righteye'], lidL: ['lidl'], lidR: ['lidr'], brow: ['brow'], tail: ['tail'],
};
const OPTIONAL = new Set(['fingL', 'fingR', 'eyeL', 'eyeR', 'lidL', 'lidR', 'brow', 'tail']);
const NEXT: Record<string, string> = { armL: 'foreL', foreL: 'handL', armR: 'foreR', foreR: 'handR', legL: 'shinL', shinL: 'footL', legR: 'shinR', shinR: 'footR' };
const plain = (s: string) => s.toLowerCase().replace(/^mixamorig\d*/, '').replace(/[^a-z0-9]/g, '');

/** Replace a stand-in with public/models/characters/<name>.glb when that file exists. */
export async function adoptModel(person: Person, name: string, wanted = () => true): Promise<THREE.Object3D | null> {
  const url = `models/characters/${name}.glb`;
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) return null;
  const data = await res.arrayBuffer();
  // the dev server answers a missing file with the page itself, so check it really is a GLB
  if (data.byteLength < 20 || new DataView(data).getUint32(0, true) !== 0x46546c67) return null;
  try {
    const { scene } = await new GLTFLoader().parseAsync(data, 'models/characters/');
    scene.updateMatrixWorld(true);
    const found: Record<string, THREE.Object3D> = {};
    scene.traverse((o) => {
      for (const [joint, names] of Object.entries(ALIASES)) if (names.includes(plain(o.name)) && (o as THREE.Bone).isBone) {
        const had = found[joint];
        if (!had || names.indexOf(plain(o.name)) < names.indexOf(plain(had.name))) found[joint] = o;
      }
    });
    const missing = Object.keys(ALIASES).filter((j) => !found[j] && !OPTIONAL.has(j));
    if (missing.length) throw new Error(`missing joints: ${missing.join(', ')}`);
    const at = (j: string) => found[j].getWorldPosition(new THREE.Vector3());
    const height = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y;
    if (height < 1.2 || height > 2.3) throw new Error(`height is ${height.toFixed(2)} m; expected about 1.6 to 1.9 m`);
    if (at('armL').x < at('armR').x) throw new Error('the character faces backwards; it must face +Z with its left arm on +X');
    if (!wanted()) return null;
    person.adopt(scene, found, NEXT);
    console.info(`[characters] using ${url}`);
    return scene;
  } catch (e) {
    console.error(`[characters] ${url} not used, keeping the stand-in: ${(e as Error).message}`);
    return null;
  }
}
