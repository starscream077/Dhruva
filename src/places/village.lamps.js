// The darkest night of autumn: hundreds of small clay lamps on walls, steps, the well, along the lanes and on the river. Each of them gives its own light, and can go out.
//   const lamps = createLamps(ctx, { root, light });       light: from engine/lamplight.js
//   lamps.begin(share)   all of them burn (or only those from the south on)     lamps.reached(z, hard)   whatever lies north of this line goes out     lamps.lights(z)   and burns again
//   lamps.left   how many burn, 0 to 1      lamps.lean(x, z)   the wind in the flames      lamps.hide()      lamps.update(dt)
import * as THREE from 'three';
import * as W from './village.world.js';
import { belong } from '../lit.js';
import { makeFlames } from '../engine/effects.js';
import { clamp, noise, rng } from '../world.js';

const PLINTH = .34, REACH = 3.3, STRONG = .92, TICK = 1 / 14; // metres and strength of the light of one lamp; how often the picture of the light is made anew
const SIZE = .14;                                              // metres: how high a flame is
const FLOATS = 14;                                             // lamps on the river

export function spots() { // x, y, z
  const list = [], R = rng(77), put = (x, y, z) => list.push([x + .05 * (R() - .5), y, z + .05 * (R() - .5)]), ground = (x, z) => put(x, W.groundH(x, z) + .01, z);
  for (const h of W.HOUSES) {
    const at = W.place(h), w = h[3] / 2, f = h[4] / 2 + W.VERANDA - .02;
    for (let x = -w + .1; x <= w; x += .66) put(...at(x, PLINTH + .005, f));
    for (const x of [1.22, 1.48]) put(...at(x, PLINTH + 1.03, h[4] / 2 - .06));
  }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; put(W.WELL[0] + Math.cos(a) * .86, W.groundH(...W.WELL) + .825, W.WELL[1] + Math.sin(a) * .86); }
  for (const [a0, a1] of [[.40, 2.68], [3.64, 5.9]]) for (let a = a0; a <= a1; a += .215) { const x = W.FLOOR[0] + Math.sin(a) * 5.42, z = W.FLOOR[1] + Math.cos(a) * 5.42; put(x, W.groundH(...W.FLOOR) + .11, z); }
  for (const [n, r] of [[11, .52], [19, 1.0]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283; ground(W.FLOOR[0] + .1 + Math.cos(a) * r, W.FLOOR[1] - 1.9 + Math.sin(a) * r); } // two rings around the post
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; put(W.GRANARY[0] + Math.cos(a) * 1.56, W.groundH(...W.GRANARY) + .71, W.GRANARY[1] + Math.sin(a) * 1.56); }
  for (let z = -1.4; z > -21; z -= 1.3) if (Math.abs(z + 8.6) > 2.3) for (const s of [-1, 1]) if (!(s > 0 && z < -6.5 && z > -11.5)) ground(s * 2.05, z);
  for (let x = -18; x < 17; x += 1.35) if (Math.abs(x) > 2.8) for (const s of [-1, 1]) { const z = -8.55 + s * 1.9 + .025 * x; if (W.outside(x, z) < .6 && Math.hypot(x - W.WELL[0], z - W.WELL[1]) > 1.6) ground(x, z); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; ground(W.COURT[0] + Math.cos(a) * 3.5, W.COURT[1] + Math.sin(a) * 3.5); }
  for (let z = 12.4; z < 23; z += 1.5) for (const s of [-1, 1]) ground(W.pathX(z) + s * .78, z);
  return list.filter(([x, , z]) => W.HOUSES.every(h => { const [a, b] = W.inHouse(h, x, z); return Math.abs(a) > h[3] / 2 - .2 || Math.abs(b) > h[4] / 2 - .3; }));
}

export function createLamps({ engine }, { root, light }) {
  const list = spots(), all = list.length + FLOATS, clay = new THREE.LatheGeometry([[.001, .004], [.036, .005], [.056, .036], [.047, .033], [.001, .017]].map(p => new THREE.Vector2(...p)), engine.slow ? 6 : 8);
  const dishes = new THREE.InstancedMesh(clay, new THREE.MeshStandardMaterial({ color: new THREE.Color(.30, .125, .060), roughness: .85, metalness: 0, side: THREE.DoubleSide }), all), holder = new THREE.Group(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  holder.add(dishes);
  belong(holder, engine.U, { radius: .01 });
  const plates = holder.children[0];
  plates.frustumCulled = false;
  root.add(holder);
  const flames = makeFlames([...list.map(([x, y, z]) => [[x, y + .036, z], SIZE]), ...Array.from({ length: FLOATS }, () => [[0, -50, 0], SIZE])]), burns = new Float32Array(all), wants = new Float32Array(all), dice = Float32Array.from({ length: all }, (_, i) => .5 + .5 * noise(i * 3.7, 5)), rows = list.map(([, , z], i) => z + 1.1 * (dice[i] - .5));
  flames.mesh.renderOrder = 5.2;
  root.add(flames.mesh);
  list.forEach(([x, y, z], i) => plates.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromAxisAngle(up, i * 2.4), one)));
  const moored = new Map(), flares = new Map(); // one that the bank holds fast, and one that somebody looks into
  let on = false, time = 0, tick = 0, wind = 0, steady = 1, drift = 0;
  const floats = i => { if (moored.has(i)) { const [x, z] = moored.get(i); return [x, W.WATER.level + .012 + .006 * Math.sin(time * 1.3), z]; } // they drift down the river, one after the other
    const along = (i / FLOATS * 46 + drift) % 46, z = -26 + along, x = W.riverX(z) + 1.1 * Math.sin(i * 2.4 + along * .12);
    return [x, W.WATER.level + .012 + .008 * Math.sin(time * 1.4 + i), z];
  };
  const lamps = {
    list, get on() { return on; }, get many() { return list.length; },
    get left() { let n = 0; for (let i = 0; i < list.length; i++) n += wants[i] > 0 ? 1 : 0; return n / list.length; },
    // from: only the lamps south of this z burn
    begin(from = -99, at = 1) { on = true; holder.visible = flames.mesh.visible = true; for (let i = 0; i < all; i++) wants[i] = i >= list.length || rows[i] > from ? 1 : 0; if (at) burns.set(wants); tick = 0; },
    hide() { moored.clear(); flares.clear(); on = false; holder.visible = flames.mesh.visible = false; burns.fill(0); wants.fill(0); light.off(); },
    reached(z) { let n = 0; for (let i = 0; i < list.length; i++) if (wants[i] && rows[i] < z) { wants[i] = 0; n++; } return n; },
    lights(z) { for (let i = 0; i < list.length; i++) if (rows[i] > z) wants[i] = 1; },
    moor(i, x, z) { moored.clear(); moored.set(i, [x, z]); lamps.only(i); },
    flares(i, k) { flares.set(i, k); },
    only(i) { on = true; holder.visible = flames.mesh.visible = true; wants.fill(0); burns.fill(0); wants[list.length + i] = burns[list.length + i] = 1; }, // one that still drifts there in the morning
    floating: i => floats(i),
    drifts(metres) { drift = metres; },
    lean(x, z) { flames.lean.set(x, z); wind = Math.hypot(x, z); },
    steady(k) { steady = k; },
    update(dt) {
      if (!on) return;
      time += dt; drift += dt * .16;
      flames.time.value = time;
      const quick = 1 - Math.exp(-dt * 5);
      for (let i = 0; i < all; i++) { burns[i] += (wants[i] - burns[i]) * quick; flames.burning[i] = burns[i] * (.90 + .16 * Math.sin(time * (7 + 3 * dice[i]) + i * 1.9)) * (1 - .45 * clamp(wind)); }
      for (let k = 0; k < FLOATS; k++) { const i = list.length + k, [x, y, z] = floats(k); { const flare = flares.get(k) ?? 0; flames.move(i, x, y + .034 + .07 * flare, z, SIZE + .34 * flare); } plates.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromAxisAngle(up, k + time * .1), one)); }
      plates.instanceMatrix.needsUpdate = true;
      flames.changed();
      if ((tick -= dt) > 0) return;
      tick = TICK;
      light.clear();
      const groups = [0, 1, 2, 3, 4, 5, 6].map(k => .88 + .09 * Math.sin(time * (5.1 + k) + k * 2) + .06 * Math.sin(time * (11.3 + 2 * k)));
      for (let i = 0; i < list.length; i++) if (burns[i] > .02) light.add(list[i][0], list[i][2], STRONG * burns[i] * groups[i % 7], REACH);
      for (let k = 0; k < FLOATS; k++) if (burns[list.length + k] > .02) { const [x, , z] = floats(k); light.add(x, z, STRONG, REACH); }
      lamps.more?.();
      light.send(steady);
    },
    more: null, // somebody else who wants to add light: called after the lamps
  };
  lamps.hide();
  return lamps;
}
