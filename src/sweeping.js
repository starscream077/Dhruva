// Sweeping: a yard full of leaves that really move. The broom pushes them, they roll, hop and heap up in front of it, and the
// ground remembers every stroke: where he has swept, the earth is bare and shows the fine lines of the broom.
import * as THREE from 'three';
import { clamp, smooth, rng, makeLeaflet } from './world.js';
import { toGeometry } from './engine/materials.js';

const CELLS = 320;               // the memory of the ground is a picture of so many dots along each side
const REACH = .30;               // metres: half of what the broom takes in one stroke
const HEAP = .16;                // metres: leaves are counted in squares of this size, to know how high they lie
const RELEASE = .010;            // square metres of cleared ground that let one more leaf fly

// at: [x, z, size] of the square that is remembered      yard(x, z): how much of a spot is yard, 0 to 1      groundH(x, z): its height
// walls: [x, z, radius] of round things that no leaf goes through      material: for the leaves      cover(x, z): how thick the leaves lie at first, 0 to 1
export function createSweeping(engine, { at, yard, groundH, cover, material, walls = [] }) {
  const { renderer, slow, phone } = engine, [x0, z0, size] = at, cell = size / CELLS, random = rng(77);

  // ---------- the memory of the ground ----------
  const data = new Uint8Array(CELLS * CELLS * 4), first = new Uint8Array(CELLS * CELLS * 4);
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const x = x0 + (i + .5) * cell, z = z0 + (j + .5) * cell, k = (j * CELLS + i) * 4;
    first[k] = first[k + 1] = 128;
    first[k + 2] = 255 * cover(x, z);
    first[k + 3] = 255 * yard(x, z);
  }
  data.set(first);
  const picture = () => { const t = new THREE.DataTexture(data, CELLS, CELLS); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const map = picture(), patch = picture(); // only the part that has changed is sent again: `patch` never goes to the graphics card itself
  const area = new THREE.Box2(), corner = new THREE.Vector3();
  let dirty = null;
  function send() {
    if (!dirty) return;
    const [a, b, c, d] = dirty;
    dirty = null;
    if ((c - a) * (d - b) > 9000 || !renderer.properties.get(map).__webglTexture) { map.needsUpdate = true; return; }
    renderer.copyTextureToTexture(patch, map, area.set(new THREE.Vector2(a, b), new THREE.Vector2(c + 1, d + 1)), corner.set(a, b, 0));
  }

  // ---------- the leaves ----------
  const count = slow ? 700 : phone ? 1250 : 1700, lying = Math.round(count * .55);
  const mesh = new THREE.InstancedMesh(toGeometry(makeLeaflet()), material, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const X = new Float32Array(count), Y = new Float32Array(count), Z = new Float32Array(count), VX = new Float32Array(count), VY = new Float32Array(count), VZ = new Float32Array(count);
  const turn = new Float32Array(count), lean = new Float32Array(count), roll = new Float32Array(count), spin = new Float32Array(count), long = new Float32Array(count), awake = new Uint8Array(count), hidden = new Uint8Array(count);
  const heaps = new Map(), key = (x, z) => Math.floor((x - x0) / HEAP) * 4096 + Math.floor((z - z0) / HEAP);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3();
  const rest = (x, z) => groundH(x, z) + .012 + Math.min(.17, .0085 * (heaps.get(key(x, z)) ?? 0)); // leaves lie on leaves
  const count1 = (i, by) => { const k = key(X[i], Z[i]), n = (heaps.get(k) ?? 0) + by; if (n > 0) heaps.set(k, n); else heaps.delete(k); };
  function put(i) {
    if (hidden[i]) { p.set(0, -50, 0); s.setScalar(.001); } else { p.set(X[i], Y[i], Z[i]); s.set(long[i], long[i], long[i] * 1.15); }
    mesh.setMatrixAt(i, m4.compose(p, q.setFromEuler(e.set(lean[i], turn[i], roll[i])), s));
  }
  function settle(i, x, z) { X[i] = x; Z[i] = z; Y[i] = rest(x, z); VX[i] = VY[i] = VZ[i] = 0; awake[i] = 0; count1(i, 1); }
  let free = [], swept = 0, owed = 0;
  function reset() {
    data.set(first);
    map.needsUpdate = true;
    heaps.clear();
    free = [];
    swept = owed = 0;
    for (let i = 0; i < count; i++) {
      turn[i] = random() * 6.28;
      lean[i] = .5 * (random() - .5);
      roll[i] = .5 * (random() - .5);
      long[i] = .070 + .055 * random();
      hidden[i] = i < lying ? 0 : 1;
      if (hidden[i]) free.push(i);
      else for (let t = 0; t < 60; t++) { const x = x0 + size * random(), z = z0 + size * random(); if (yard(x, z) * cover(x, z) > random() && walls.every(w => Math.hypot(w[0] - x, w[1] - z) > w[2])) { settle(i, x, z); break; } if (t === 59) { hidden[i] = 1; free.push(i); } }
      put(i);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  // a leaf that was only painted on the ground comes loose
  function loosen(x, z, vx, vz) {
    let i = free.pop();
    if (i === undefined) { // all of them are lying somewhere: take one that is far away from him
      let far = 6;
      for (let t = 0; t < 14; t++) { const k = random() * count | 0, d = Math.hypot(X[k] - x, Z[k] - z); if (!awake[k] && d > far) { far = d; i = k; } }
      if (i === undefined) return;
      count1(i, -1);
    }
    hidden[i] = 0;
    X[i] = x + (random() - .5) * .3; Z[i] = z + (random() - .5) * .3; Y[i] = groundH(X[i], Z[i]) + .02;
    VX[i] = vx * (.7 + .6 * random()); VZ[i] = vz * (.7 + .6 * random()); VY[i] = .5 + .7 * random();
    spin[i] = (random() - .5) * 16;
    awake[i] = 1;
  }

  // One piece of a stroke: the tip of the broom goes from a to b. (fx, fz) is the way he looks: leaves run a little that way too.
  // Gives back how many square metres it has cleared.
  function stroke(ax, az, bx, bz, dt, fx, fz) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), v = Math.min(3.2, d / dt);
    if (v < .10) return 0;
    const ux = dx / d, uz = dz / d, firm = smooth(.10, .7, v);
    // the ground
    const i0 = clamp(Math.floor((Math.min(ax, bx) - REACH - x0) / cell), 0, CELLS - 1), i1 = clamp(Math.ceil((Math.max(ax, bx) + REACH - x0) / cell), 0, CELLS - 1), j0 = clamp(Math.floor((Math.min(az, bz) - REACH - z0) / cell), 0, CELLS - 1), j1 = clamp(Math.ceil((Math.max(az, bz) + REACH - z0) / cell), 0, CELLS - 1);
    let gone = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + .5) * cell - ax, z = z0 + (j + .5) * cell - az, t = clamp((x * dx + z * dz) / (d * d)), off = Math.hypot(x - dx * t, z - dz * t);
      if (off > REACH) continue;
      const k = (j * CELLS + i) * 4, press = firm * smooth(REACH, REACH * .45, off) * Math.min(1, d / .02) * .55;
      const was = data[k + 2], now = was * (1 - press);
      data[k + 2] = now < 6 ? 0 : now;
      gone += (was - data[k + 2]) / 255 * (data[k + 3] / 255);
      data[k] += (128 + 120 * ux - data[k]) * press * .8;
      data[k + 1] += (128 + 120 * uz - data[k + 1]) * press * .8;
    }
    dirty = dirty ? [Math.min(dirty[0], i0), Math.min(dirty[1], j0), Math.max(dirty[2], i1), Math.max(dirty[3], j1)] : [i0, j0, i1, j1];
    gone *= cell * cell;
    swept += gone;
    // the leaves: carried along, with a push to the front
    const px = ux * v * .80 + fx * v * .55, pz = uz * v * .80 + fz * v * .55;
    owed += gone;
    while (owed > RELEASE) { owed -= RELEASE; loosen(bx + (random() - .5) * REACH, bz + (random() - .5) * REACH, px, pz); }
    for (let i = 0; i < count; i++) {
      if (hidden[i]) continue;
      const x = X[i] - ax, z = Z[i] - az;
      if (Math.abs(x) > 2 || Math.abs(z) > 2) continue;
      const t = clamp((x * dx + z * dz) / (d * d)), ox = x - dx * t, oz = z - dz * t, off = Math.hypot(ox, oz);
      if (off > REACH * .95 || Y[i] - groundH(X[i], Z[i]) > .35) continue;
      if (!awake[i]) { count1(i, -1); awake[i] = 1; spin[i] = (random() - .5) * 14; }
      const give = .75 + .5 * random();
      VX[i] = px * give + ox / (off + .05) * .25;
      VZ[i] = pz * give + oz / (off + .05) * .25;
      if (Y[i] < rest(X[i], Z[i]) + .05) VY[i] = Math.max(VY[i], v * (.16 + .42 * random()));
    }
    return gone;
  }

  function update(dt) {
    send();
    let any = false;
    for (let i = 0; i < count; i++) {
      if (!awake[i]) continue;
      any = true;
      VY[i] -= 5.5 * dt; // a leaf falls slowly
      const drag = Math.exp(-dt * (Y[i] > rest(X[i], Z[i]) + .02 ? 1.8 : 6.5));
      VX[i] *= drag; VZ[i] *= drag; VY[i] *= Math.exp(-dt * 1.5);
      X[i] = clamp(X[i] + VX[i] * dt, x0 + .1, x0 + size - .1);
      Z[i] = clamp(Z[i] + VZ[i] * dt, z0 + .1, z0 + size - .1);
      Y[i] += VY[i] * dt;
      for (const [wx, wz, r] of walls) {
        const ox = X[i] - wx, oz = Z[i] - wz, d = Math.hypot(ox, oz);
        if (d < r && d > .01) { X[i] = wx + ox / d * r; Z[i] = wz + oz / d * r; const into = (VX[i] * ox + VZ[i] * oz) / d; if (into < 0) { VX[i] -= ox / d * into * 1.2; VZ[i] -= oz / d * into * 1.2; } }
      }
      const speed = Math.hypot(VX[i], VZ[i]), low = rest(X[i], Z[i]);
      turn[i] += spin[i] * speed * .5 * dt;
      lean[i] += speed * 7 * dt; // it tumbles over itself
      if (Y[i] < low) {
        Y[i] = low;
        VY[i] = VY[i] < -.5 ? -VY[i] * .22 : 0;
        if (speed < .09) { // and lies still, more or less flat
          lean[i] = .7 * (random() - .5);
          roll[i] = .6 * (random() - .5);
          settle(i, X[i], Z[i]);
        }
      }
      put(i);
    }
    if (any) mesh.instanceMatrix.needsUpdate = true;
  }
  reset();
  // everything is swept, except where `keep(x, z)` says so
  function tidy(keep) {
    reset();
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) if (!keep(x0 + (i + .5) * cell, z0 + (j + .5) * cell)) data[(j * CELLS + i) * 4 + 2] = 0;
    for (let i = 0; i < count; i++) if (!hidden[i] && !keep(X[i], Z[i])) { count1(i, -1); hidden[i] = 1; free.push(i); put(i); }
    map.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, map, stroke, update, reset, tidy, get swept() { return swept; }, at: [x0, z0, size], leaves: { X, Y, Z, awake, hidden }, dispose() { map.dispose(); patch.dispose(); } };
}
