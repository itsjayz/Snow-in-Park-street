import * as THREE from 'three';

/** A simpler copy of a skinned body: points of the same part closer together than `size` become one. */
export function coarse(g: THREE.BufferGeometry, size: number, face: Set<number>) {
  const [pos, nor, col, bone, weight] = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'].map((n) => g.attributes[n]);
  const seen = new Map<string, number>();
  const keep: number[] = [];
  const to = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    let main = 0;
    for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, main)) main = k;
    // faces are read from farther away than coats, so they keep more
    const cell = face.has(bone.getComponent(i, main)) ? size * 0.5 : size;
    const r = (v: number) => Math.round(v / cell);
    const key = `${r(pos.getX(i))},${r(pos.getY(i))},${r(pos.getZ(i))},${bone.getComponent(i, main)}`;
    let at = seen.get(key);
    if (at === undefined) {
      seen.set(key, (at = keep.length));
      keep.push(i);
    }
    to[i] = at;
  }
  const out = new THREE.BufferGeometry();
  const copy = (name: string, a: typeof pos, make: (n: number) => THREE.BufferAttribute) => {
    const b = make(keep.length * a.itemSize);
    keep.forEach((i, j) => { for (let k = 0; k < a.itemSize; k++) b.setComponent(j, k, a.getComponent(i, k)); });
    out.setAttribute(name, b);
  };
  copy('position', pos, (n) => new THREE.BufferAttribute(new Float32Array(n), 3));
  copy('normal', nor, (n) => new THREE.BufferAttribute(new Float32Array(n), 3));
  copy('color', col, (n) => new THREE.BufferAttribute(new Float32Array(n), 3));
  copy('skinIndex', bone, (n) => new THREE.BufferAttribute(new Uint16Array(n), 4));
  copy('skinWeight', weight, (n) => new THREE.BufferAttribute(new Float32Array(n), 4));
  const index: number[] = [];
  const done = new Set<string>();
  for (let i = 0; i < g.index!.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => to[g.index!.getX(i + k)]);
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join();
    if (done.has(key)) continue; // thin parts fold onto themselves
    done.add(key);
    index.push(a, b, c);
  }
  out.setIndex(index);
  return out;
}
