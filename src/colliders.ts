import * as THREE from 'three';

/** Axis-aligned boxes used for walking (xz circle push-out) and for keeping the camera out of walls. */
export class Colliders {
  boxes: THREE.Box3[] = [];
  private ray = new THREE.Ray();
  private hit = new THREE.Vector3();

  add(minX: number, maxX: number, minZ: number, maxZ: number, minY = 0, maxY = 3) {
    this.boxes.push(new THREE.Box3(new THREE.Vector3(Math.min(minX, maxX), minY, Math.min(minZ, maxZ)), new THREE.Vector3(Math.max(minX, maxX), maxY, Math.max(minZ, maxZ))));
  }

  /** Box centred on (x,z) with half sizes; rotated boxes are approximated by their footprint. */
  addCentered(x: number, z: number, hx: number, hz: number, maxY = 3) {
    this.add(x - hx, x + hx, z - hz, z + hz, 0, maxY);
  }

  resolveCircle(p: THREE.Vector3, r: number) {
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.boxes) {
        if (b.min.y > 1.6) continue;
        const cx = Math.max(b.min.x, Math.min(p.x, b.max.x));
        const cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
        const dx = p.x - cx;
        const dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          // centre inside the box: leave by the nearest face
          const opts = [p.x - b.min.x, b.max.x - p.x, p.z - b.min.z, b.max.z - p.z];
          const i = opts.indexOf(Math.min(...opts));
          if (i === 0) p.x = b.min.x - r;
          else if (i === 1) p.x = b.max.x + r;
          else if (i === 2) p.z = b.min.z - r;
          else p.z = b.max.z + r;
        }
      }
    }
  }

  /** Distance to the first box along a ray, or maxDist. */
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) {
    this.ray.set(origin, dir);
    let best = maxDist;
    for (const b of this.boxes) {
      if (b.containsPoint(origin)) continue;
      if (this.ray.intersectBox(b, this.hit)) {
        const d = this.hit.distanceTo(origin);
        if (d < best) best = d;
      }
    }
    return best;
  }
}
