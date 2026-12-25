import * as THREE from 'three';
import { Shelter } from './ctx';
import { groundY } from './layout';
import { Person } from './person';

const N = 360;
/** One shared pool of prints. The oldest are reused; none are left on dry ground under an awning. */
export class Footprints {
  private mesh: THREE.InstancedMesh;
  private at = 0;
  private last = new Map<Person, { p: THREE.Vector3; side: number }>();

  constructor(scene: THREE.Scene, private shelters: Shelter[]) {
    const foot = new THREE.CircleGeometry(0.075, 12).scale(0.72, 1.75, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(foot, new THREE.MeshBasicMaterial({ color: 0x46528a, transparent: true, opacity: 0.42, depthWrite: false }), N);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    scene.add(this.mesh);
  }

  track(who: Person, _dt: number) {
    const p = who.group.position;
    let s = this.last.get(who);
    if (!s) this.last.set(who, (s = { p: p.clone(), side: 1 }));
    if (Math.hypot(p.x - s.p.x, p.z - s.p.z) < 0.4 + who.speed * 0.1) return;
    s.p.copy(p);
    s.side *= -1;
    if (this.shelters.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ)) return;
    const q = who.local(s.side * 0.085, 0, 0);
    q.y = groundY(q.x, q.z) + 0.021;
    this.mesh.setMatrixAt(this.at++ % N, new THREE.Matrix4().makeRotationY(who.yaw).setPosition(q));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
