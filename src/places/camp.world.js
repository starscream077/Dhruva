// The camp: a clearing beside a small stream. Every shape and position is made here from numbers.
// No drawing code in this file, because "npm run bake -- camp" reads it too.
// x is to the right, z towards the player as he arrives, y up; all in metres. The stream runs from the north-west to the east.
import { Mesh, box, boulder, flatStone, tube, card, noise, fbm, smooth, clamp, lerp, rng, makeGround, LEAVES as PICTURES, TREES as FOREST } from '../world.js';

export const SUN = [-.50, .275, -.82];           // low over the stream; at night the moon stands in the same place
export const PATH = { swing: 1.1, start: 5, bend: .21, grow: [5, 11] }; // the shaders read these too, through uPath
export const pathX = z => PATH.swing * Math.sin((z - PATH.start) * PATH.bend) * smooth(PATH.grow[0], PATH.grow[1], z);

// ---------- the stream ----------
export const WATER = { level: -.40, slope: -.009 }; // height at x = 0, and how much it falls for every metre to the east
export const waterY = x => WATER.level + WATER.slope * x;
export function streamZ(x) {
  const west = Math.max(0, -x - 4);
  return -6.2 + .8 * Math.sin(x * .23 + .6) - .045 * west * west / (1 + .035 * west);
}
export const streamHalf = x => 1.75 + .35 * noise(x * .31, 5) + .5 * smooth(-14, -24, x);
const streamLean = x => (streamZ(x + .2) - streamZ(x - .2)) / .4;
// how far from the middle of the stream: 0 in the middle, 1 at the water's edge
export function across(x, z) { return Math.abs(z - streamZ(x)) / Math.hypot(1, streamLean(x)) / streamHalf(x); }

// ---------- places that matter ----------
export const FIRE = [.5, 1.7];
export const HUT = { x: 4.5, z: 2.0 };    // open towards the fire, which is to the west
export const DRINK = [.7, -3.72];                 // where he kneels
export const PERCH = [-2.55, 1.86, -.72];           // the parrot's branch
export const ROCK = [3.7, -2.35, .95];             // a boulder that is worth giving orders to: x, z, radius
export const SEAT = [2.35, 4.45, .50];            // the monkey's flat rock
export const BASKET = [-1.3, 3.15], POT = [-1.55, 2.45];
export const LOG = [[-2.5, .45], [-1.95, 4.55]];  // a fallen trunk to sit on: from here to there
export const DEER = [2.15, -8.1];                  // where she stands, across the water
export const DRY = [[-3.2, .55, .5], [3.0, -.95, 2.2], [-4.7, 2.5, 1.2], [1.6, 5.6, 2.9], [-4.95, -7.35, .4]]; // x, z, turn; the last one takes a hop
export const SOAKED = [[2.25, -3.62, .3], [-1.75, -4.05, 2.7]];
export const LEAVES = [[6.6, -1.3, .4], [-5.5, 4.3, 2.0], [2.9, 7.3, 4.1]];
// Flat stones he can stand on: x, z, radius, height above the water. The last one is high: it takes a hop.
export const STEPS = [[-4.05, -4.55, .50, .13], [-4.30, -5.45, .46, .12], [-4.50, -6.35, .50, .14], [-4.95, -7.35, .85, .56]];
const SLABS = [[-.35, -3.98, .50, .15], [.55, -4.12, .58, .12], [1.40, -3.90, .48, .16], [.1, -3.30, .42, .25], [1.0, -3.35, .40, .27], [-1.2, -4.25, .42, .12], [2.2, -4.05, .40, .12]];

// ---------- ground ----------
const between = (x, z, ax, az, r) => Math.hypot(x - ax, z - az) - r;
// how far outside the open part of the camp a point lies; below 0 is inside
function outside(x, z) {
  const clearing = Math.hypot((x - .6) * .88, z - 1.4) - 6.4;
  const path = z > 3 ? Math.abs(x - pathX(z)) - 1.3 : 99;
  const bank = Math.abs(x) < 9 && z > streamZ(x) ? Math.max(across(x, z) * streamHalf(x) - 3.4, Math.abs(x) - 7) : 99;
  return Math.min(clearing, path, bank);
}
export function groundH(x, z) {
  const o = outside(x, z), beyond = z < streamZ(x);
  const hills = smooth(.3, 9, o) * (.45 + 1.5 * (fbm(x * .07 + 11, z * .07, 3, 3) + .15) + (beyond ? 1.5 : .9) * smooth(5, 24, o));
  const flat = .06 * fbm(x * .6, z * .6, 9, 3) + .02 * noise(x * 2.3, z * 2.3, 4);
  const base = Math.max(flat, .0) + hills - .13 * smooth(3.5, -3.8, z) * smooth(6, 1, o), s = across(x, z), water = waterY(x);
  if (s > 2.5) return base;
  const stones = .05 * noise(x * 1.9, z * 1.9, 7) + .03 * noise(x * 4.3, z * 4.3, 2);
  const bed = s < 1 ? water - .42 * (1 - s * s) + stones * .8 : water + (s - 1) * .20 + stones * .4 * (2 - Math.min(2, s));
  return lerp(bed, base, smooth(1.02, 2.1, s));
}
// As high as the stone all the way to its edge: wherever he may stand on it (onStone), or he would step down beside it and not get up again.
export function floorAt(x, z) {
  let h = groundH(x, z);
  for (const [sx, sz, r, up] of STEPS) if ((x - sx) ** 2 + (z - sz) ** 2 < r * r) h = Math.max(h, waterY(sx) + up);
  for (const [sx, sz, r, up] of SLABS) if ((x - sx) ** 2 + (z - sz) ** 2 < r * r) h = Math.max(h, waterY(sx) + up);
  return h;
}
const onStone = (list, x, z, more = 0) => list.some(([sx, sz, r]) => (x - sx) ** 2 + (z - sz) ** 2 < (r + more) ** 2);
export const onWetStone = (x, z, more) => onStone(STEPS, x, z, more) || onStone(SLABS, x, z, more);
export function canStand(x, z) {
  if (z > 17.5 || outside(x, z) > .9) return onStone(STEPS, x, z);
  return groundH(x, z) > waterY(x) - .05 || onStone(STEPS, x, z) || onStone(SLABS, x, z);
}

// ---------- stones and wood ----------
const mossy = (m, x, z, r, h, seed, o = {}) => boulder(m, [x, o.on ?? groundH(x, z), z], r, h, seed, o);
const slab = (m, x, z, r, up, seed, thick) => flatStone(m, [x, waterY(x) + up, z], r, seed, thick); // `up`: its top above the water

function buildStones() {
  const m = new Mesh(), R = rng(31);
  STEPS.slice(0, 3).forEach(([x, z, r, up], i) => slab(m, x, z, r, up, i * 1.7 + 1, up + .5));
  const [bx, bz, br, high] = STEPS[3];
  mossy(m, bx, bz, br * 1.12, high + .62, 6.6, { on: waterY(bx) - .35, flat: high + .34 });
  SLABS.forEach(([x, z, r, up], i) => slab(m, x, z, r, up, i * 2.1 + 4));
  mossy(m, ROCK[0], ROCK[1], ROCK[2], 1.05, 3.1);
  mossy(m, 5.05, -3.05, .55, .5, 7.7);
  mossy(m, 2.75, -3.05, .34, .3, 5.2);
  mossy(m, -5.6, -3.4, .75, .62, 9.4);
  mossy(m, -6.9, -4.3, .5, .5, 12.4);
  mossy(m, 7.6, -5.6, .9, .7, 14.1);
  mossy(m, 8.3, 4.9, .8, .75, 1.3);
  mossy(m, -7.2, 1.2, .7, .6, 2.6);
  // the monkey's rock is flat on top
  mossy(m, SEAT[0], SEAT[1], .60, SEAT[2] + .30, 17.3, { flat: SEAT[2] - .01 });
  // rocks that stand in the water, with foam around them
  for (const [x, z, r, h] of ISLANDS) mossy(m, x, z, r, h, x * 3 + z, { on: waterY(x) - .12, sides: 16, rows: 5 });
  // a ring of stones for the fire
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 6.283 + .2 * R(), x = FIRE[0] + Math.cos(a) * .46, z = FIRE[1] + Math.sin(a) * .46;
    box(m, [x, groundH(x, z) + .045, z], [.11 + .03 * R(), .075 + .03 * R(), .085 + .02 * R()], [.2 * R(), -a + .4 * R(), .2 * R()], { ds: .07, seed: i * 3.7, round: .035, rough: .45 });
  }
  // stones that rolled down the far bank
  for (let i = 0; i < 26; i++) {
    const x = -13 + 26 * R(), side = R() < .7 ? -1 : 1, z = streamZ(x) + side * streamHalf(x) * (1.02 + .7 * R()), r = .13 + .30 * R() * R();
    if (side > 0 && Math.abs(x) < 6.5) continue;
    mossy(m, x, z, r, r * (.6 + .5 * R()), i * 2.9, { sides: 12, rows: 4 });
  }
  return m;
}
const ISLANDS = [[2.4, -6.6, .34, .34], [3.3, -5.9, .22, .24], [-1.9, -7.3, .40, .36], [-7.4, -7.7, .42, .40], [6.1, -6.3, .36, .34]];
// where the water breaks: x, z, radius (the shader has room for ten)
export const BREAKS = [...ISLANDS.map(([x, z, r]) => [x, z, r * .95]), ...STEPS.map(([x, z, r]) => [x, z, r])];

function buildWood() {
  const m = new Mesh();
  // the parrot's tree: long dead, leaning, one good branch left
  const [px, , pz] = PERCH, x = px - .75, z = pz - .25, g = groundH(x, z);
  const lean = t => [x + .30 * t * t, g - .15 + 3.1 * t, z + .10 * t];
  tube(m, Array.from({ length: 15 }, (_, i) => { const t = i / 14, [a, b, c] = lean(t); return [a + .05 * noise(t * 4, 1), b, c + .05 * noise(t * 4, 9), h => (.17 * (1 - .55 * t) + .09 * Math.exp(-t * 9)) * (1 + .16 * noise(Math.cos(h) * 1.6, Math.sin(h) * 1.6, t * 6)) * (t > .985 ? .25 : 1)]; }), 12, 1);
  const limb = (t0, to, r0, r1, sag, seed) => {
    const a = lean(t0);
    tube(m, Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [lerp(a[0], to[0], t), lerp(a[1], to[1], t) - sag * Math.sin(t * Math.PI), lerp(a[2], to[2], t), lerp(r0, r1, t) * (1 + .15 * noise(t * 5, seed))]; }), 7, 1);
  };
  // the branch he sits on goes from the trunk through PERCH and a little further
  const a = lean(.52), reach = 1.4, tip = [0, 1, 2].map(i => a[i] + (PERCH[i] - (i === 1 ? .038 : 0) - a[i]) * reach);
  limb(.52, tip, .060, .022, 0, 3);
  limb(.74, [x - .75, g + 2.85, z + .35], .05, .012, -.05, 5);
  limb(.88, [x + .75, g + 3.35, z - .4], .042, .010, .04, 8);
  const y = Math.max(...LOG.map(([a, b]) => groundH(a, b)));
  tube(m, Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [lerp(LOG[0][0], LOG[1][0], t) + .05 * noise(t * 3, 2), y + .17 + .02 * noise(t * 5, 7), lerp(LOG[0][1], LOG[1][1], t), h => (t === 0 || t === 1 ? .05 : .185) * (1 + .12 * noise(Math.cos(h) * 1.5, Math.sin(h) * 1.5, t * 7))]; }), 12, 1);
  // roots that hold the bank together
  const R = rng(77);
  for (let i = 0; i < 16; i++) {
    const x0 = -9 + 18 * R(), s = R() < .75 ? -1 : 1, z0 = streamZ(x0) + s * streamHalf(x0) * 2.0;
    if (s > 0 && Math.abs(x0) < 6) continue;
    const pts = []; let a = x0;
    for (let k = 0; k <= 9; k++) { const t = k / 9; a += .16 * (R() - .5) * 2; const c = lerp(z0, streamZ(a) + s * streamHalf(a) * .92, t); pts.push([a, groundH(a, c) + .05 - .05 * t * t, c, .05 * (1 - .7 * t)]); }
    tube(m, pts, 6, 1);
  }
  return m;
}

// ---------- plants and trees ----------
// the forest trees of world.js, without the last one, the peepal of the temple
export const TREES = FOREST.slice(0, 3);
export const GROUND = { x0: -32, z0: -36, size: 64, n: 176, bake: 384 };
export const POSTS = [], postFlame = () => [0, 0, 0]; // no small lamps here
export const LAMP = [FIRE[0], groundH(...FIRE) + .78, FIRE[1]]; // the light-baking tool calls it the lamp: here it is the fire

// second: for the second evening, with nothing growing where the snare will be
export function buildWorld(second = false) {
  const R = rng(1201), trees = [[], [], [], []], trunks = [];
  const free = (x, z, d) => trunks.every(t => Math.hypot(t[0] - x, t[1] - z) > d + t[2]);
  const put = (k, x, z, s, a) => {
    trees[k].push([x, groundH(x, z) - .1, z, s, a, (R() - .5) * .06]);
    trunks.push([x, z, k === 0 ? 1.3 * s : k === 1 ? .6 * s : .2]);
  };
  // planted by hand: giants that frame the clearing
  put(0, -6.6, 5.9, 1.0, .4); put(0, 8.4, -.6, 1.02, 2.2); put(1, -7.4, -1.3, .95, 1.1); put(1, 6.8, 7.2, .9, 4.0);
  put(1, -3.6, 9.8, .9, 2.0); put(0, 4.8, 12.6, 1.05, 5.0); put(0, -5.0, 15.4, 1.0, 1.0); put(1, 3.6, 17.2, .9, 3.0);
  put(0, 5.6, -13.6, 1.1, .3); put(1, 1.9, -14.0, 1.0, 1.7); put(0, -6.2, -13.0, .95, 5.1); put(1, 10.4, -10.4, 1.05, .8);
  put(0, .4, 21.5, 1.1, 1.9); put(1, -3.4, 20.6, 1.0, .7);
  // the evening sun must reach these points, so nothing may stand in its way
  const l = Math.hypot(SUN[0], SUN[2]), sx = SUN[0] / l, sz = SUN[2] / l;
  const inTheSun = (x, z, px, pz, wide) => { const dx = x - px, dz = z - pz, t = dx * sx + dz * sz; return t > 0 && t < 32 && Math.abs(dx * sz - dz * sx) < wide; };
  const lit = (x, z) => inTheSun(x, z, .5, 1.6, 2.4) || inTheSun(x, z, .7, -4, 2.6) || inTheSun(x, z, 4.2, 2, 1.6) || inTheSun(x, z, 1, 9, 1.5);
  for (let i = 0, t = 0; i < 78 && t < 5000; t++) {
    const x = -31 + 62 * R(), z = -34 + 60 * R(), k = R() < .42 ? 0 : 1;
    if (outside(x, z) < 1.9 || across(x, z) < 2.3 || !free(x, z, k ? 1.7 : 2.6) || lit(x, z)) continue;
    put(k, x, z, .8 + .4 * R(), R() * 6.28);
    i++;
  }
  for (let i = 0, t = 0; i < 78 && t < 5000; t++) {
    const x = -22 + 44 * R(), z = -24 + 44 * R();
    if (outside(x, z) < 1.1 || across(x, z) < 1.7 || !free(x, z, .7) || inTheSun(x, z, .7, -4, 1.2)) continue;
    if (Math.hypot(x - DEER[0], z - DEER[1]) < 2.2) continue;
    put(2, x, z, .6 + .7 * R(), R() * 6.28);
    i++;
  }

  // undergrowth; each kind asks how much it likes a spot, from 0 to 1
  const inst = { fern: [], broad: [], tuft: [], leaf: [], pebble: [] };
  const bare = [[...FIRE, 2.5], [HUT.x, HUT.z, 1.9], [...BASKET, .5], [...POT, .4], [SEAT[0], SEAT[1], .8], [ROCK[0], ROCK[1], 1.1], [...DEER, 1.0], ...DRY.map(([x, z]) => [x, z, .5]), ...LEAVES.map(([x, z]) => [x, z, .8])];
  const clear = (x, z) => bare.every(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 > r * r);
  const scatter = (list, n, box, likes) => {
    for (let i = 0, t = 0; i < n && t < n * 40; t++) {
      const x = box[0] + (box[1] - box[0]) * R(), z = box[2] + (box[3] - box[2]) * R(), q = likes(x, z, across(x, z), outside(x, z));
      if (q <= 0 || R() > q) continue;
      list.push([x, groundH(x, z) - .02, z, q, R() * 6.28, R()]);
      i++;
    }
  };
  const near = [-13, 13, -16, 19], wide = [-24, 24, -26, 24];
  scatter(inst.fern, 600, wide, (x, z, s, o) => s < 1.28 || (o < .1 && s > 2.4) || !clear(x, z) ? 0 : clamp(.25 + noise(x * .35, z * .35, 3) * .9 + .45 * smooth(0, 1.6, o) + .5 * smooth(2.4, 1.4, s) * (z < streamZ(x) ? 1 : .15)));
  scatter(inst.broad, 340, wide, (x, z, s, o) => s < 1.35 || o < .3 || !clear(x, z) ? 0 : clamp(.18 - noise(x * .35, z * .35, 3)));
  scatter(inst.tuft, 3600, near, (x, z, s, o) => s < 1.22 || !clear(x, z) || onWetStone(x, z, .12) ? 0 : clamp(.30 + noise(x * .55, z * .55, 77) * 1.2) * (.14 + .86 * smooth(-2.6, .2, o)) + .5 * smooth(2.0, 1.4, s) * (z > streamZ(x) && Math.abs(x) < 3 ? .15 : 1));
  scatter(inst.leaf, 1300, near, (x, z, s, o) => s < 1.45 ? 0 : .35 + .65 * smooth(1, -3, o));
  if (second) for (const kind of ['fern', 'broad', 'tuft']) inst[kind] = inst[kind].filter(([x, , z]) => Math.hypot(x - SNARE[0], z - SNARE[1]) > .95 && YAMS.every(([a, b]) => Math.hypot(x - a, z - b) > .45));
  // round pebbles in the water and along its edge
  for (let i = 0, t = 0; i < 1300 && t < 60000; t++) {
    const x = -13 + 26 * R(), z = streamZ(x) + (R() - .5) * 2 * streamHalf(x) * 1.9, s = across(x, z);
    if (R() > smooth(1.75, 1.0, s) * (.55 + .5 * noise(x * .8, z * .8, 21)) || onWetStone(x, z)) continue;
    const size = .028 + .085 * R() ** 2.6;
    inst.pebble.push([x, groundH(x, z) + size * .12, z, size, R() * 6.28, R()]);
    i++;
  }

  // creepers slung between the giants
  const liana = new Mesh();
  [[-6.6, 9.5, 5.9, -3.6, 8, 9.8, 2.6], [8.4, 9, -.6, 6.8, 7.5, 7.2, 3.0], [-7.4, 8, -1.3, -6.6, 9, 5.9, 3.0], [5.6, 9, -13.6, 1.9, 8, -14, 2.0]].forEach((c, i) => {
    for (let j = 0; j < 2; j++) tube(liana, Array.from({ length: 23 }, (_, k) => { const t = k / 22, s = 4 * t * (1 - t); return [lerp(c[0], c[3], t) + .3 * noise(k * .3, i, j) + j * .3, lerp(c[1], c[4], t) - s * (c[6] + j * 1.1), lerp(c[2], c[5], t) + .3 * noise(k * .3, i + 9, j), .022 + .014 * j]; }), 5, 1);
  });
  return { stone: buildStones(), roots: buildWood(), liana, trees, trunks, inst };
}

export const buildGround = () => makeGround(GROUND, groundH);

// The water: a ribbon along the stream, a little wider than the water itself, so that the ground cuts its edge.
// Beside the usual lists it has `flow`: for each corner the depth, metres along the stream, metres across it, and speed.
export function buildStream() {
  const m = new Mesh(), flow = [], N = 12, step = .4;
  let along = 0, last = null, rows = 0;
  for (let x = -27; x <= 30; x += step, rows++) {
    const z = streamZ(x), lean = streamLean(x), l = Math.hypot(1, lean), half = streamHalf(x) * 1.32;
    if (last) along += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    for (let i = 0; i <= N; i++) {
      const c = (i / N * 2 - 1) * half, px = x - lean / l * c, pz = z + c / l, y = waterY(px);
      m.p.push(px, y, pz);
      m.n.push(0, 1, 0);
      m.uv.push(i / N, along);
      flow.push(y - groundH(px, pz), along, c, 1.9 / streamHalf(x) * (1 - .55 * Math.min(1, Math.abs(c) / streamHalf(x)) ** 2));
    }
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, r = q + N + 1; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return { ...m, flow };
}

// ---------- things made of sticks and leaves ----------
// a broken branch, lying along x
export function makeStick(seed) {
  const m = new Mesh(), R = rng(seed), long = .95 + .2 * R(), w = R() * 9;
  tube(m, Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [(t - .5) * long, .035 + .05 * noise(t * 3, w), .08 * noise(t * 3, w + 5), (i === 0 || i === 6 ? .5 : 1) * (.036 - .014 * t)]; }), 6, 1);
  for (let k = 0; k < 2; k++) { const a = (.1 + .3 * R()) * long, s = R() < .5 ? -1 : 1; tube(m, [[a, .04, 0, .017], [a + .13, .10 + .05 * R(), s * .11, .012], [a + .23, .15, s * .20, .005]], 5, 1); }
  return m;
}
// single big leaves and fronds in a heap; `pose` says where each one starts, points and faces
function leafy(count, seed, pose) {
  const m = new Mesh(), R = rng(seed);
  for (let i = 0; i < count; i++) {
    const { at, dir, up, long, wide = long, bend = .12 } = pose(i, R), l = Math.hypot(...dir), frond = R() > .72, which = frond ? PICTURES.fern[R() * 2 | 0] : PICTURES.broad[R() * 4 | 0];
    card(m, at, dir.map(v => v / l), up, long, frond ? wide * .5 : wide, which, bend, up);
  }
  for (let i = 0; i < m.k.length; i++) m.k[i] = .35 + .65 * R() * m.k[i]; // stirs a little, each its own way
  return m;
}
// a big armful of leafy branches, lying on the ground along x
export const makeBundle = seed => leafy(54, seed, (i, R) => {
  const a = R() * Math.PI, side = R() < .5 ? -1 : 1, up = [.2 * (R() - .5), Math.sin(a) * .9 + .25, Math.cos(a) * .8], x = (R() - .5) * .75;
  return { at: [x - side * .16, .05 + .16 * Math.sin(a) * R(), Math.cos(a) * .20 * R()], dir: [side * (.8 + .4 * R()), .12 + .25 * R(), Math.cos(a) * .55], up, long: .42 + .26 * R(), bend: .22 };
});

// The hut, seen from the fire: a ridge on two forked posts, and three poles that slope from it down to the ground at the back.
// In its own space the open front looks to -x, the ridge runs along z, and the floor is y = 0.
export const RIDGE = { x: -.85, y: 1.78, half: 1.22, back: 1.35 };
export const POLES = [-.82, 0, .82];           // where along the ridge the three sloping poles lie; one bundle for each
export function makeFrame() {
  const m = new Mesh(), { x, y, half, back } = RIDGE;
  const pole = (a, b, r, seed) => tube(m, Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [lerp(a[0], b[0], t) + .06 * noise(t * 2.4, seed), lerp(a[1], b[1], t) + .05 * noise(t * 2.4, seed + 7), lerp(a[2], b[2], t) + .06 * noise(t * 2.4, seed + 3), (i === 0 || i === 8 ? .7 : 1) * r * (1 - .25 * t)]; }), 7, 1);
  for (const s of [-1, 1]) {
    pole([x - .06 * s, -.2, s * (half - .04)], [x + .05, y + .02, s * (half - .16)], .042, s + 4);
    pole([x + .04, y - .28, s * (half - .17)], [x - .16, y + .16, s * (half - .02)], .024, s + 9); // the fork
  }
  pole([x, y + .05, -half - .16], [x, y + .02, half + .2], .036, 21);
  POLES.forEach((z, i) => pole([x - .20, y + .20, z + .04], [back, -.12, z * 1.12], .032, 30 + i * 5));
  pole([lerp(x, back, .55), y * .47, -half - .05], [lerp(x, back, .55), y * .46, half + .08], .020, 50);
  return m;
}
// one third of the roof: leafy twigs laid over each other like tiles, tips pointing down
export const makeThatch = (seed, z0) => leafy(150, seed, (i, R) => {
  const { x, y, back } = RIDGE, row = Math.floor(i / 15) / 9, t = row * .93 + .05 * R(), z = z0 + (R() - .5) * 1.06, slope = [back - x, -y];
  const l = Math.hypot(...slope), n = [y / l, (back - x) / l], lift = .03 + .13 * R();
  return { at: [lerp(x - .12, back, t) + n[0] * lift, lerp(y + .12, -.02, t) + n[1] * lift, z], dir: [slope[0] / l + .16 * (R() - .5) + n[0] * .06, slope[1] / l + n[1] * .06, .55 * (R() - .5)], up: [n[0], n[1], .15 * (R() - .5)], long: .40 + .22 * R(), wide: .34 + .08 * R(), bend: .10 * (R() - .3) };
});

// ---------- the second evening: a snare on the path of the deer ----------
export const HUT_ROOF = [HUT.x - .95, HUT.z - 1.35, HUT.x + 1.35, HUT.z + 1.35, groundH(HUT.x, HUT.z) + 1.8]; // no rain below it
export const SNARE = [-5.25, -.15];            // the noose
export const SAPLING = [-6.25, -.85];          // the young tree it hangs from
export const YAMS = [[-3.55, 1.60, .4, 1], [-3.95, 1.15, 2.6, .85], [-3.25, .95, 4.4, .7]]; // roots that are still in the ground: x, z, turn, size
// The young tree, from upright (k = 0) to bent down over the path (k = 1). The same number of corners every time, so it can be bent while he watches.
const LONG = 2.1, SEGMENTS = 14;
export function saplingLine(k) {
  const a = Math.atan2(SNARE[0] - SAPLING[0], SNARE[1] - SAPLING[1]), pts = [], base = groundH(...SAPLING) - .1;
  let out = 0, up = 0;
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS, e = 1.45 - .10 * t - k * 2.35 * t ** 1.8; // how steeply this piece climbs
    pts.push([SAPLING[0] + Math.sin(a) * out + .03 * noise(t * 5, 3), base + up, SAPLING[1] + Math.cos(a) * out + .03 * noise(t * 5, 8), .026 * (1 - .72 * t) + .010 * Math.exp(-t * 14)]);
    out += Math.cos(e) * LONG / SEGMENTS;
    up += Math.sin(e) * LONG / SEGMENTS;
  }
  return pts;
}
export function makeSapling(k) { const m = new Mesh(); tube(m, saplingLine(k), 6, 1, [1, 1.2]); return m; }
export function saplingTip(k) { const [x, y, z] = saplingLine(k)[SEGMENTS]; return [x, y, z]; }
const band = (wide, thick) => h => thick + wide * Math.abs(Math.cos(h)); // silk is flat
// The cloth: a knot at the tip of the young tree, a band down to `at`, and a noose of this radius. `slack` lets it sag. `shown`: how much of it is there already.
export function makeNoose(tip, at, radius, slack = .1, shown = 1) {
  const m = new Mesh(), pts = [], down = 12, round = 16, n = down + round, dx = at[0] - tip[0], dz = at[2] - tip[2];
  const point = t => {
    if (t <= down / n) { const q = t * n / down; return [tip[0] + dx * q, lerp(tip[1], at[1] + radius * .25, q) - slack * Math.sin(q * Math.PI), tip[2] + dz * q]; }
    const a = (t * n - down) / round * 6.6; return [at[0] + radius * Math.sin(a), at[1] + radius * .25 * Math.cos(a), at[2] + radius * (Math.cos(a) - 1) + radius];
  };
  for (let i = 0; i <= n; i++) { const [x, y, z] = point(i / n * shown); pts.push([x, y, z, band(.017, .003)]); }
  tube(m, pts, 6, 0);
  return m;
}
