import * as THREE from 'three';
import { Ctx } from './ctx';
import { M } from './materials';
import { Q } from './quality';
import { LUMPS } from './shapes';

/** Low drifts of loose snow. They can be trodden flat, for a snowman or a snow angel. */
export class Drifts {
  private all: { p: THREE.Vector3; yaw: number; s: THREE.Vector3 }[] = [];
  private mesh: THREE.InstancedMesh | null = null;
  add(x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number) { this.all.push({ p: new THREE.Vector3(x, y, z), yaw, s: new THREE.Vector3(sx, sy, sz) }); }
  private put(i: number) {
    const d = this.all[i];
    this.mesh!.setMatrixAt(i, new THREE.Matrix4().compose(d.p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw), d.s));
  }
  build() {
    this.mesh = new THREE.InstancedMesh(LUMPS[0], M.snow, this.all.length);
    this.mesh.receiveShadow = true;
    this.all.forEach((_, i) => this.put(i));
    this.mesh.computeBoundingSphere();
    return this.mesh;
  }
  /** Tread down whatever lies within r of this place. */
  flatten(x: number, z: number, r: number) {
    this.all.forEach((d, i) => {
      if (Math.hypot(d.p.x - x, d.p.z - z) > r + Math.max(d.s.x, d.s.z) || d.s.y < 0.03) return;
      d.s.y = 0.02;
      if (this.mesh) { this.put(i); this.mesh.instanceMatrix.needsUpdate = true; }
    });
  }
}

const MAX = 24;
/** Flakes in a box that travels with the camera. None fall inside the registered shelters. */
export function fallingSnow(ctx: Ctx, count = Q.snow) {
  const B = new THREE.Vector3(38, 20, 38);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([Math.random() * B.x, Math.random() * B.y, Math.random() * B.z], i * 3);
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const rects = Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 0));
  const tops = new Float32Array(MAX);
  // the shader takes a couple of dozen shelters, so hand it the nearest ones
  const seen = new THREE.Vector3(1e6, 0, 0);
  const nearest = (c: THREE.Vector3) => {
    if (c.distanceToSquared(seen) < 9) return;
    seen.copy(c);
    const d = (s: (typeof ctx.shelters)[number]) => Math.hypot((s.minX + s.maxX) / 2 - c.x, (s.minZ + s.maxZ) / 2 - c.z);
    [...ctx.shelters].sort((a, b) => d(a) - d(b)).slice(0, MAX).forEach((s, i) => {
      rects[i].set(s.minX, s.maxX, s.minZ, s.maxZ);
      tops[i] = s.y + 0.18;
    });
  };
  const u = { uTime: { value: 0 }, uC: { value: new THREE.Vector3() }, uB: { value: B }, uScale: { value: innerHeight }, uRect: { value: rects }, uTop: { value: tops } };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale; uniform vec3 uC, uB; uniform vec4 uRect[${MAX}]; uniform float uTop[${MAX}];
      attribute float aSeed; varying float vA;
      void main() {
        vec3 p = position;
        p.y -= uTime * (0.65 + aSeed * 0.75);
        p.x += sin(uTime * 0.6 + aSeed * 40.0) * 0.5 + uTime * 0.18;
        p.z += cos(uTime * 0.5 + aSeed * 70.0) * 0.45;
        p = uC - uB * 0.5 + mod(p - uC, uB);
        float keep = step(0.0, p.y);
        for (int i = 0; i < ${MAX}; i++) {
          vec4 r = uRect[i];
          if (p.x > r.x && p.x < r.y && p.z > r.z && p.z < r.w && p.y < uTop[i]) keep = 0.0;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = keep * smoothstep(19.0, 10.0, d) * smoothstep(0.6, 2.2, d) * (0.45 + aSeed * 0.5);
        gl_PointSize = keep * uScale * (0.022 + aSeed * 0.03) / max(d, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.18, length(gl_PointCoord - 0.5)) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.86, 0.91, 1.0, a);
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  ctx.scene.add(pts);
  return (t: number, cam: THREE.Vector3, pixelH: number) => {
    u.uTime.value = t;
    u.uC.value.copy(cam);
    nearest(cam);
    u.uScale.value = pixelH;
  };
}
