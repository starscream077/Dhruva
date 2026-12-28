// What an arrow meets, exactly as big and as high as one sees it: the triangles of the things themselves, sorted once into a grid while
// the place is built. (The `blocks` of a place only say where nobody can walk. They are rounder and have no height: never use them for arrows.)
//
//   const things = createSolid({ reach: 24 });                metres from the middle of the place; further away nothing is kept
//   things.add(shape, 'wood', { copies, skip });              shape: { p, i } as in world.js; copies: a list of 16 numbers for each; skip: [from, to] in shape.i
//   things.add(object, 'stone');                              or a model that already stands where it belongs
//   things.ready();
//   things.meets(a, b)                                        how far along the line from a to b, 0 to 1, or -1;  things.kind: what it was
import * as THREE from 'three';

const CELL = .5, HIGH = 6, LOW = -3; // metres: size of a cell, and between which heights anything is kept

export function createSolid({ reach = 24, x = 0, z = 0 } = {}) {
  const N = Math.ceil(2 * reach / CELL), M = Math.ceil((HIGH - LOW) / CELL), x0 = x - reach, z0 = z - reach;
  let corners = [], kinds = [], starts = null, list = null;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), place = new THREE.Matrix4();
  const clampTo = (v, n) => v < 0 ? 0 : v >= n ? n - 1 : v, column = v => clampTo(Math.floor((v - x0) / CELL), N), row = v => clampTo(Math.floor((v - z0) / CELL), N), level = v => clampTo(Math.floor((v - LOW) / CELL), M);
  // calls `then` for every cell that this triangle may touch
  function cells(t, then) {
    const o = t * 9, C = corners, i0 = column(Math.min(C[o], C[o + 3], C[o + 6])), i1 = column(Math.max(C[o], C[o + 3], C[o + 6])), j0 = level(Math.min(C[o + 1], C[o + 4], C[o + 7])), j1 = level(Math.max(C[o + 1], C[o + 4], C[o + 7])), k0 = row(Math.min(C[o + 2], C[o + 5], C[o + 8])), k1 = row(Math.max(C[o + 2], C[o + 5], C[o + 8]));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) then((k * M + j) * N + i);
  }
  function put(p, index, count, matrix, kind, skip) {
    for (let n = 0; n < count; n += 3) {
      if (skip && n >= skip[0] && n < skip[1]) continue;
      [a, b, c].forEach((v, k) => { const q = 3 * (index ? index[n + k] : n + k); v.set(p[q], p[q + 1], p[q + 2]); if (matrix) v.applyMatrix4(matrix); });
      if (Math.min(a.y, b.y, c.y) > HIGH || Math.max(a.y, b.y, c.y) < LOW || Math.min(Math.abs(a.x - x), Math.abs(b.x - x), Math.abs(c.x - x)) > reach || Math.min(Math.abs(a.z - z), Math.abs(b.z - z), Math.abs(c.z - z)) > reach) continue;
      corners.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      kinds.push(kind);
    }
  }
  // Is it met between 0 and `most` along the way d from the point o? From both sides
  function crossed(t, ox, oy, oz, dx, dy, dz, most) {
    const C = corners, n = t * 9, ax = C[n], ay = C[n + 1], az = C[n + 2], ex = C[n + 3] - ax, ey = C[n + 4] - ay, ez = C[n + 5] - az, fx = C[n + 6] - ax, fy = C[n + 7] - ay, fz = C[n + 8] - az;
    const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz;
    if (Math.abs(det) < 1e-12) return most;
    const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return most;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) return most;
    const far = (fx * qx + fy * qy + fz * qz) / det;
    return far >= 0 && far < most ? far : most;
  }
  return {
    kind: null,
    get size() { return kinds.length; },
    add(what, kind, { copies = null, skip = null } = {}) {
      if (what.isObject3D) {
        what.updateWorldMatrix(true, true);
        what.traverse(o => { if (o.isMesh) { const { position } = o.geometry.attributes, index = o.geometry.index; put(position.isInterleavedBufferAttribute ? Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(i / 3 | 0, i % 3)) : position.normalized ? Float32Array.from(position.array, (_, i) => position.getComponent(i / 3 | 0, i % 3)) : position.array, index?.array, index ? index.count : position.count, o.matrixWorld, kind); } });
      } else if (copies) for (let i = 0; i < copies.length; i += 16) { place.fromArray(copies, i); if (Math.hypot(place.elements[12] - x, place.elements[14] - z) < reach + 2) put(what.p, what.i, what.i.length, place, kind, skip); }
      else put(what.p, what.i, what.i.length, null, kind, skip);
    },
    ready() {
      corners = new Float32Array(corners);
      starts = new Int32Array(N * N * M + 1);
      for (let t = 0; t < kinds.length; t++) cells(t, i => { starts[i + 1]++; });
      for (let i = 0; i < N * N * M; i++) starts[i + 1] += starts[i];
      list = new Int32Array(starts[N * N * M]);
      const at = starts.slice();
      for (let t = 0; t < kinds.length; t++) cells(t, i => { list[at[i]++] = t; });
    },
    meets(from, to) {
      const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, parts = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / CELL));
      let best = 1, met = -1;
      for (let n = 0; n < parts && met < 0; n++) { // piece by piece, so that a long line looks only into the cells beside it
        const s = n / parts, e = (n + 1) / parts, ax = from.x + dx * s, ay = from.y + dy * s, az = from.z + dz * s, bx = from.x + dx * e, by = from.y + dy * e, bz = from.z + dz * e;
        if (Math.min(ay, by) > HIGH || Math.max(ay, by) < LOW || Math.min(Math.abs(ax - x), Math.abs(bx - x)) > reach || Math.min(Math.abs(az - z), Math.abs(bz - z)) > reach) continue;
        const i0 = column(Math.min(ax, bx)), i1 = column(Math.max(ax, bx)), j0 = level(Math.min(ay, by)), j1 = level(Math.max(ay, by)), k0 = row(Math.min(az, bz)), k1 = row(Math.max(az, bz));
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const cell = (k * M + j) * N + i;
          for (let q = starts[cell]; q < starts[cell + 1]; q++) { const far = crossed(list[q], from.x, from.y, from.z, dx, dy, dz, best); if (far < best) { best = far; met = list[q]; } }
        }
      }
      this.kind = met < 0 ? null : kinds[met];
      return met < 0 ? -1 : best;
    },
  };
}
