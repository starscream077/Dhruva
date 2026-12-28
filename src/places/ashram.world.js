// The ashram: a clearing on a rise above the river. Every shape and position is made here from numbers.
// No drawing code in this file, because "npm run bake -- ashram" reads it too.
// x is to the right, z towards the player as he arrives, y up; all in metres. The river runs behind it, in the north.
import { Mesh, box, boulder, flatStone, turn, tube, card, noise, fbm, smooth, clamp, lerp, rng, makeGround, LEAVES, TREES as FOREST } from '../world.js';

export const SUN = [-.62, .47, -.63];
export const PATH = { swing: 1.3, start: 6, bend: .19, grow: [9, 15] }; // the shaders read these too, through uPath
export const pathX = z => PATH.swing * Math.sin((z - PATH.start) * PATH.bend) * smooth(PATH.grow[0], PATH.grow[1], z);

// ---------- the river ----------
export const WATER = { level: -1.62, slope: -.008 };
export const waterY = x => WATER.level + WATER.slope * x;
export const streamZ = x => -20.6 + 1.1 * Math.sin(x * .15 + .5) + .4 * Math.sin(x * .41);
export const streamHalf = x => 2.7 + .4 * noise(x * .25, 5);
const streamLean = x => (streamZ(x + .2) - streamZ(x - .2)) / .4;
export const across = (x, z) => Math.abs(z - streamZ(x)) / Math.hypot(1, streamLean(x)) / streamHalf(x);

// ---------- places that matter ----------
// huts: x, z, size. Each door looks to the middle of the yard
export const HUTS = [[5.2, -9.6, 1.08], [11.6, -3.4, 1], [10.6, 5.8, .94], [-3.6, -11.2, .98]];
const MIDDLE = [.4, -1.2];
export const doorOf = ([x, z]) => Math.atan2(-(MIDDLE[1] - z), MIDDLE[0] - x); // the angle whose cos and -sin point through the door
export const WALL = 1.92, EAVES = 2.85;            // radius of a hut's wall and of its roof, times its size
export const BANYAN = [-8.6, -4.6];
export const ALTAR = [1.0, -4.2];                 // the square fire altar
export const COW = [-10.2, 4.6];
export const HEARTH = [6.9, .6];
export const JAR = [5.0, -.9];                    // the big water jar of the kitchen
export const YOKE = [1.9, -8.7, .5];              // x, z, turn: where the carrying pole waits
export const WOODPILE = [8.7, -8.2, -.5];           // x, z, turn
export const LANDING = [-1.0, -17.2];              // where water is drawn

// ---------- ground ----------
const segment = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const clearing = (x, z) => (Math.hypot(x / 13.6, (z + 1.6) / 11.8) - 1) * 11 + .55 * noise(x * .33, z * .33, 6);
const toRiver = (x, z) => Math.min(segment(x, z, .6, -11.2, .5, -14), segment(x, z, .5, -14, LANDING[0], LANDING[1] - .4)) - 1.1;
// how far outside the open part of the ashram a point lies; below 0 is inside
export function outside(x, z) {
  const path = z > 7 ? Math.abs(x - pathX(z)) - 1.3 : 99, bank = z > streamZ(x) ? Math.max(Math.hypot(x - LANDING[0], (z - LANDING[1]) * 1.6) - 2.6, 0) : 99;
  return Math.min(clearing(x, z), path, toRiver(x, z), bank || -.1);
}
// Where the ground is trodden earth that can be swept, from 0 to 1.
export const yard = (x, z) => smooth(-.1, -1.5, clearing(x, z) + .5 * noise(x * .8, z * .8, 12));
export function groundH(x, z) {
  const o = outside(x, z), beyond = z < streamZ(x);
  const falls = -1.42 * smooth(-12.6, -17.4, z); // the rise ends here, and it goes down to the river
  const hills = smooth(.3, 9, o) * (.35 + 1.3 * (fbm(x * .07 + 5, z * .07, 8, 3) + .15) + (beyond ? 1.9 : .8) * smooth(5, 24, o));
  const flat = .045 * fbm(x * .5, z * .5, 9, 3) + .012 * noise(x * 2.1, z * 2.1, 4);
  const base = flat + hills + falls, s = across(x, z), water = waterY(x);
  if (s > 2.4) return base;
  const stones = .05 * noise(x * 1.9, z * 1.9, 7) + .03 * noise(x * 4.3, z * 4.3, 2);
  const bed = s < 1 ? water - .55 * (1 - s * s) + stones * .8 : water + (s - 1) * .24 + stones * .4 * (2 - Math.min(2, s));
  return lerp(bed, base, smooth(1.02, 2.1, s));
}
const STEPS = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [lerp(.5, LANDING[0], t) + .12 * Math.sin(i * 2.3), lerp(-13.4, LANDING[1] - .5, t)]; });
export function floorAt(x, z) {
  let h = groundH(x, z);
  for (const [sx, sz] of STEPS) if ((x - sx) ** 2 + (z - sz) ** 2 < .30) h = Math.max(h, groundH(sx, sz) + .06);
  return h;
}
export const canStand = (x, z) => z < 19 && outside(x, z) < .7 && groundH(x, z) > waterY(x) - .06;

// ---------- things made of mud, brick and stone ----------
const mossy = (m, x, z, r, h, seed, o = {}) => boulder(m, [x, o.on ?? groundH(x, z), z], r, h, seed, o);
const ROCKS = [[-12.4, -1.0, .8, .7], [-5.9, 9.0, .75, .6], [5.6, 10.6, .85, .75], [-13.0, 1.2, .5, .45], [13.2, 1.4, .7, .6], [1.9, -14.6, .6, .5], [-3.4, -15.0, .7, .65], [-3.7, -17.6, .8, .7], [2.2, -17.9, .6, .5]];
function buildStones() {
  const m = new Mesh(), R = rng(41);
  ROCKS.forEach(([x, z, r, h], i) => mossy(m, x, z, r, h, i * 3.3 + 1));
  STEPS.forEach(([x, z], i) => flatStone(m, [x, groundH(x, z) + .06, z], .56, i * 1.9 + 2, .3));
  for (let i = 0; i < 30; i++) { // stones along the river
    const x = -15 + 30 * R(), side = R() < .6 ? 1 : -1, z = streamZ(x) + side * streamHalf(x) * (1.0 + .5 * R()), r = .12 + .30 * R() * R();
    if (side > 0 && Math.abs(x - LANDING[0]) < 1.6) continue;
    mossy(m, x, z, r, r * (.6 + .5 * R()), i * 2.9, { sides: 12, rows: 4 });
  }
  HUTS.forEach((h, i) => { const a = doorOf(h), r = WALL * h[2] + .55; flatStone(m, [h[0] + Math.cos(a) * r, groundH(h[0], h[1]) + .13, h[1] - Math.sin(a) * r], .46, i * 2.2, .2); }); // a step before each door
  return m;
}
// Four round huts of mud: a low plinth, a wall with an opening, and the dark inside.
function buildMud() {
  const m = new Mesh();
  HUTS.forEach((hut, i) => {
    const [x, z, s] = hut, y = groundH(x, z) - .05, door = doorOf(hut), half = .37, R = WALL * s, high = 1.85 * s, at = (a, r, h) => [x + Math.cos(a) * r, y + h, z - Math.sin(a) * r];
    turn(m, [[R + .50, -.1, 0], [R + .46, .15, 0], [R + .30, .20, 0], [R - .4, .20, 0]], [x, y, z], 40, { wear: .35, ds: .3 });
    const round = (r0, r1, flip) => m.patch(44, 7, (u, v) => { const a = door + half + u * (2 * Math.PI - 2 * half), r = lerp(r0, r1, v) * (1 + .018 * noise(Math.cos(a) * 2 + i, Math.sin(a) * 2, v * 2)); return at(a, r, .16 + v * high); }, (u, v) => [u * R * 14, v * high * 2.3], 0, flip);
    round(R + .05, R - .03, false);
    round(R - .13, R - .18, true);
    for (const side of [-1, 1]) m.patch(1, 7, (u, v) => at(door + side * half, lerp(R + .03, R - .15, side > 0 ? 1 - u : u), .16 + v * high), (u, v) => [u, v * 4], 0, false); // the sides of the door
    turn(m, [[R - .2, .205, 0], [.01, .21, 0]], [x, y, z], 24, { wear: .1, ds: .6 }); // the floor inside
  });
  return m;
}
function buildBricks() {
  const m = new Mesh(), [x, z] = ALTAR, y = groundH(x, z), R = rng(5);
  [[.98, 0, .10], [.76, .19, .10], [.55, .38, .09]].forEach(([half, up, h], tier) => {
    const n = [9, 7, 5][tier], long = half * 2 / n;
    for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
      const t = -half + long * (i + .5) + (tier % 2 ? .04 : 0), a = side * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = half - .10;
      box(m, [x + t * c + q * s, y + up + h * .8, z - t * s + q * c], [long * .485, h, .115], [.02 * (R() - .5), a + .03 * (R() - .5), .02 * (R() - .5)], { ds: .13, seed: i + side * 7 + tier * 31, round: .012, rough: .10, wear: .3 });
    }
  });
  m.patch(4, 4, (u, v) => [x + lerp(-.46, .46, u), y + .16 + .03 * noise(u * 5, v * 5), z + lerp(.46, -.46, v)], (u, v) => [u, v], 0, false); // ash at the bottom
  return m;
}

// ---------- wood ----------
function buildWood() {
  const m = new Mesh(), R = rng(88), [bx, bz] = BANYAN, g = groundH(bx, bz);
  // The banyan lets roots down from its branches. Some have reached the ground and become trunks of their own.
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + .7 * R(), d = 1.7 + 3.3 * R(), x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d * .9, r = .05 + .11 * R() * R(), top = 4.9 + .8 * R(), low = groundH(x, z) - .1, w = R() * 40;
    tube(m, Array.from({ length: 13 }, (_, k) => { const t = k / 12; return [x + .16 * noise(t * 3, w) - Math.cos(a) * .5 * (1 - t) ** 2, lerp(top, low, t), z + .16 * noise(t * 3, w + 9) - Math.sin(a) * .5 * (1 - t) ** 2, h => r * (.25 + .75 * smooth(0, .45, t)) * (1 + .5 * Math.exp((t - 1) * 9) + .22 * noise(Math.cos(h) * 1.5, Math.sin(h) * 1.5, t * 6 + w))]; }), 7, 1);
  }
  const strands = m.i.length;
  for (let i = 0; i < 46; i++) { // the others hang free, in strands
    const a = R() * 6.28, d = 1.4 + 4.6 * R(), x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d * .9, top = 4.4 + 1.2 * R(), low = 1.0 + 2.1 * R(), w = R() * 40;
    if (Math.hypot(x - bx, z - bz) < 1.3) continue;
    tube(m, Array.from({ length: 8 }, (_, k) => { const t = k / 7; return [x + .13 * noise(t * 2.4, w), g + lerp(top, low, t), z + .13 * noise(t * 2.4, w + 5), .017 * (1 - .75 * t) + .004]; }), 4, 1);
  }
  m.strands = [strands, m.i.length]; // too thin to stop an arrow
  // door posts, and a pole around each roof's edge
  for (const hut of HUTS) {
    const [x, z, s] = hut, a0 = doorOf(hut), y = groundH(x, z) - .05;
    for (const side of [-1, 1]) { const a = a0 + side * .40, r = WALL * s + .02; tube(m, [0, .5, 1].map(t => [x + Math.cos(a) * r, y + .1 + t * 1.75 * s, z - Math.sin(a) * r, .045]), 7, 1); }
    for (let i = 0; i < 9; i++) { const a = a0 + .55 + (i + .5) / 9 * (2 * Math.PI - 1.1), r = EAVES * s * .82; tube(m, [0, .5, 1].map(t => [x + Math.cos(a) * r, y - .1 + t * 1.80 * s, z - Math.sin(a) * r, .034 + .008 * noise(i, t * 3)]), 6, 1); }
  }
  // the woodpile: two short posts and split logs between them
  const [wx, wz, turned] = WOODPILE, c = Math.cos(turned), s = Math.sin(turned), y = groundH(wx, wz);
  for (let row = 0; row < 6; row++) for (let i = 0; i < 9 - (row >> 1); i++) {
    const u = (i - 4 + row % 2 * .5 + (row >> 1) * .5) * .165, r = .060 + .022 * R(), e = .42 + .10 * R(), v = .05 * (R() - .5);
    tube(m, [-1, -.98, 0, .98, 1].map(t => { const w = t * e + v; return [wx + u * c + w * s, y + .08 + row * .125, wz - u * s + w * c, Math.abs(t) === 1 ? .01 : r]; }), 7, 1);
  }
  // the cow's corner: posts and rails
  const fence = [[-12.6, 2.6], [-12.9, 4.6], [-12.4, 6.6], [-10.6, 7.9], [-8.6, 8.2]];
  fence.forEach(([x, z], i) => {
    const h = groundH(x, z);
    tube(m, [[x, h - .2, z, .05], [x + .02, h + .5, z, .048], [x, h + 1.05, z, .04]], 7, 1);
    if (!i) return;
    const [px, pz] = fence[i - 1], ph = groundH(px, pz);
    for (const up of [.45, .85]) tube(m, Array.from({ length: 5 }, (_, k) => { const t = k / 4 * 1.1 - .05; return [lerp(px, x, t), lerp(ph, h, t) + up + .03 * noise(k, i, up * 9), lerp(pz, z, t), .030]; }), 6, 1);
  });
  return m;
}

// ---------- thatch ----------
// A cone of straw, hollow below, thicker at its edge, with a knot on top. The blades at its edge are planted by ashram.js.
export const roofY = (hut, r) => { const s = hut[2], t = clamp(r / (EAVES * s)); return groundH(hut[0], hut[1]) - .05 + s * (3.85 - 2.12 * t ** .92); };
function buildStraw() {
  const m = new Mesh();
  HUTS.forEach((hut, i) => {
    const [x, z, s] = hut, R = EAVES * s, wave = (a, r) => .035 * noise(Math.cos(a) * r * 1.4 + i * 9, Math.sin(a) * r * 1.4);
    const layer = (r0, r1, lift) => m.patch(48, 5, (u, v) => { const a = u * Math.PI * 2, r = lerp(r0, r1, v); return [x + Math.cos(a) * r, roofY(hut, r) + lift * (1 - v) + wave(a, r), z - Math.sin(a) * r]; }, (u, v) => [u * 9, r0 / R * 3 + v * 1.2], 1, false, true);
    layer(R, R * .66, .09); layer(R * .72, R * .36, .09); layer(R * .42, .05, .09);
    m.patch(48, 2, (u, v) => { const a = u * Math.PI * 2, r = lerp(R * .90, R, v); return [x + Math.cos(a) * r, roofY(hut, R) - .10 * (1 - v) + .09 * v + wave(a, r), z - Math.sin(a) * r]; }, (u, v) => [u * 9, v * .3], 1, false, true); // the cut edge
    m.patch(36, 3, (u, v) => { const a = u * Math.PI * 2, r = lerp(.05, R * .92, v); return [x + Math.cos(a) * r, roofY(hut, r) - .14, z - Math.sin(a) * r]; }, (u, v) => [u * 9, v * 3], 1, false, true); // its underside
    turn(m, [[.17, 3.72 * s, 0, 1], [.13, 3.95 * s, 0, 1], [.20, 4.02 * s, 0, 1], [.05, 4.28 * s, 0, 1]], [x, groundH(x, z) - .05, z], 14, { wear: .3 });
  });
  return m;
}

// ---------- trees and plants ----------
export const TREES = [...FOREST.slice(0, 3), { h: 7.6, r: 1.05, tile: 5, bare: .40, limbs: 13, twigs: 7, reach: 7.4, cards: 5, card: 1.20, leaves: LEAVES.peepal, buttress: .9, lean: .10, sides: 26, rise: [.10, .85], top: .62 }];
export const GROUND = { x0: -33, z0: -38, size: 66, n: 176, bake: 384 };
export const POSTS = [], postFlame = () => [0, 0, 0];
export const LAMP = [ALTAR[0], groundH(...ALTAR) + .95, ALTAR[1]]; // the light-baking tool calls it the lamp: here it is the fire on the altar

const join = parts => { const all = new Mesh(); for (const m of parts) { const b = all.count; for (const key of ['p', 'n', 'uv', 'k']) for (const v of m[key]) all[key].push(v); for (const i of m.i) all.i.push(i + b); } return all; };
export function buildWorld() {
  const R = rng(2207), trees = [[], [], [], []], trunks = [];
  const free = (x, z, d) => trunks.every(t => Math.hypot(t[0] - x, t[1] - z) > d + t[2]) && HUTS.every(h => Math.hypot(h[0] - x, h[1] - z) > d + 2.6);
  const put = (k, x, z, s, a) => { trees[k].push([x, groundH(x, z) - .1, z, s, a, (R() - .5) * .06]); trunks.push([x, z, k === 0 ? 1.3 * s : k === 1 ? .6 * s : k === 3 ? 1.5 : .2]); };
  put(3, ...BANYAN, 1, .6);
  // planted by hand: giants that frame the clearing
  put(0, -7.4, 12.6, 1.0, .4); put(0, 7.6, 12.8, 1.05, 2.2); put(1, 14.8, 2.2, .95, 1.1); put(1, -15.6, 3.4, 1.0, 4.0); put(1, -4.0, 14.6, .9, 2.0); put(0, 15.6, -8.6, 1.05, 5.0);
  put(0, -14.4, -11.8, 1.0, 1.0); put(1, 4.2, 17.6, .9, 3.0); put(0, 9.6, -15.4, .95, .3); put(1, -8.4, -15.6, 1.0, 1.7); put(0, -2.8, 22.6, 1.1, 1.9); put(0, 5.0, 24.0, 1.0, .7);
  put(0, -6.5, -27.5, 1.1, .3); put(1, 5.4, -27.0, 1.0, 2.7);
  // the sun must reach the middle of the yard, so nothing may stand in its way
  const l = Math.hypot(SUN[0], SUN[2]), sx = SUN[0] / l, sz = SUN[2] / l;
  const lit = (x, z) => [[1, 2.5, 4.5], [4.5, -2, 3]].some(([px, pz, wide]) => { const dx = x - px, dz = z - pz, t = dx * sx + dz * sz; return t > 0 && t < 30 && Math.abs(dx * sz - dz * sx) < wide; });
  for (let i = 0, t = 0; i < 80 && t < 6000; t++) {
    const x = -32 + 64 * R(), z = -36 + 62 * R(), k = R() < .42 ? 0 : 1;
    if (outside(x, z) < 1.9 || across(x, z) < 1.9 || !free(x, z, k ? 1.7 : 2.6) || lit(x, z)) continue;
    put(k, x, z, .8 + .4 * R(), R() * 6.28);
    i++;
  }
  for (let i = 0, t = 0; i < 70 && t < 6000; t++) {
    const x = -23 + 46 * R(), z = -26 + 48 * R();
    if (outside(x, z) < 1.0 || across(x, z) < 1.5 || !free(x, z, .7)) continue;
    put(2, x, z, .6 + .7 * R(), R() * 6.28);
    i++;
  }
  // undergrowth; each kind asks how much it likes a spot, from 0 to 1. The yard itself is bare.
  const inst = { fern: [], broad: [], tuft: [], leaf: [] };
  const hut = (x, z, more) => HUTS.some(h => Math.hypot(h[0] - x, h[1] - z) < WALL * h[2] + more), sties = (x, z) => Math.hypot(x - COW[0], z - COW[1]) < 2;
  const scatter = (list, n, area, likes) => {
    for (let i = 0, t = 0; i < n && t < n * 40; t++) {
      const x = area[0] + (area[1] - area[0]) * R(), z = area[2] + (area[3] - area[2]) * R(), q = likes(x, z, across(x, z), outside(x, z));
      if (q <= 0 || R() > q || hut(x, z, .35)) continue;
      list.push([x, groundH(x, z) - .02, z, q, R() * 6.28, R()]);
      i++;
    }
  };
  const wide = [-25, 25, -27, 24], near = [-18, 18, -19, 20];
  scatter(inst.fern, 620, wide, (x, z, s, o) => s < 1.25 || o < .15 ? 0 : clamp(.25 + noise(x * .35, z * .35, 3) * .9 + .5 * smooth(.2, 1.6, o)));
  scatter(inst.broad, 330, wide, (x, z, s, o) => s < 1.3 || o < .3 ? 0 : clamp(.20 - noise(x * .35, z * .35, 3)));
  scatter(inst.tuft, 3600, near, (x, z, s, o) => s < 1.2 || sties(x, z) ? 0 : o < -.2 ? (hut(x, z, .85) ? .5 : .10 * smooth(.35, .8, noise(x * .5, z * .5, 31)) * smooth(-3.4, -.6, o)) : clamp(.42 + noise(x * .55, z * .55, 77) * 1.1) * smooth(-.4, .7, o));
  scatter(inst.leaf, 800, near, (x, z, s, o) => s < 1.4 || o < .1 ? 0 : 1);

  const parts = { rock: buildStones(), mud: buildMud(), brick: buildBricks(), wood: buildWood(), straw: buildStraw() };
  // this order is the order of the stored light: see `base` in ashram.js
  return { parts, stone: join([parts.rock, parts.mud, parts.brick]), roots: parts.wood, liana: parts.straw, trees, trunks, inst };
}
export const buildGround = () => makeGround(GROUND, groundH);

// The river: a ribbon like the camp's stream, with `flow`: depth, metres along it, metres across it, and speed.
export function buildStream() {
  const m = new Mesh(), flow = [], N = 12, step = .5;
  let along = 0, last = null, rows = 0;
  for (let x = -30; x <= 30; x += step, rows++) {
    const z = streamZ(x), lean = streamLean(x), long = Math.hypot(1, lean), half = streamHalf(x) * 1.32;
    if (last) along += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    for (let i = 0; i <= N; i++) {
      const c = (i / N * 2 - 1) * half, px = x - lean / long * c, pz = z + c / long, y = waterY(px);
      m.p.push(px, y, pz);
      m.n.push(0, 1, 0);
      m.uv.push(i / N, along);
      flow.push(y - groundH(px, pz), along, c, 2.6 / streamHalf(x) * (1 - .55 * Math.min(1, Math.abs(c) / streamHalf(x)) ** 2));
    }
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, r = q + N + 1; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return { ...m, flow };
}
export const BREAKS = [];

// ---------- the broom ----------
// It stands on its tip at 0, and its handle points up along y.
export const BROOM = { long: 1.88, brush: .46 };
export function makeHandle() {
  const m = new Mesh(), { long, brush } = BROOM;
  tube(m, Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [.022 * noise(t * 2.6, 4), lerp(brush - .10, long, t), .022 * noise(t * 2.6, 9), (i === 11 ? .4 : 1) * (.0165 - .003 * t)]; }), 8, 1, [1, .7]);
  for (const y of [brush - .06, brush - .015, brush + .03]) tube(m, Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 6.283; return [Math.cos(a) * .027, y + .006 * Math.sin(a * 2), Math.sin(a) * .024, .0062]; }), 5, 1); // the string around it
  return m;
}
// dry grass, spread out like a fan towards its tip
export function makeBrush() {
  const m = new Mesh(), R = rng(17), { brush } = BROOM;
  for (let i = 0; i < 26; i++) {
    const t = (i + .5) / 26 * 2 - 1, spread = t * .42 + .10 * (R() - .5), deep = .22 * (R() - .5), l = Math.hypot(spread, 1, deep), cell = R() * 4 | 0, u = (cell % 2) / 2, v = cell < 2 ? .5 : 0;
    card(m, [spread * .03, brush + .05, deep * .05], [spread / l, -1 / l, deep / l], [.25 * (R() - .5), 0, 1], brush + .05 + .03 * (R() - .5), .13, [u + .06, v + .02, u + .44, v + .40], 0, [.3 * t, .35, .9], 3);
  }
  return m;
}

// ---------- a low bough of a mango tree, by the way in ----------
export const MANGO = [7.6, 12.8];         // its trunk is one of the big ones of the forest
export const SEAT = [4.55, 2.62, 10.0];   // where somebody can sit on the bough: x, height above the ground of the yard, z
export function makeMangoBough() { // wood, leaves, and where its mangoes hang
  const wood = new Mesh(), leaf = new Mesh(), R = rng(29), twigs = [], hangs = [], limb = (pts, r0, r1, w) => {
    const line = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12 * (pts.length - 1), k = Math.min(pts.length - 2, t | 0), f = smooth(0, 1, t - k), [a, b] = [pts[k], pts[k + 1]];
      return [lerp(a[0], b[0], f) + .05 * noise(i * .5, w), lerp(a[1], b[1], f) + .04 * noise(i * .5, w + 7), lerp(a[2], b[2], f) + .05 * noise(i * .5, w + 3), lerp(r0, r1, i / 12)];
    });
    tube(wood, line, 9, 1, [1.4, .7]);
    return line;
  };
  const main = limb([[7.2, 1.75, 12.5], [6.3, 2.25, 11.7], [5.4, 2.46, 10.8], [SEAT[0], SEAT[1] - .10, SEAT[2]], [3.75, 2.72, 9.15]], .19, .035, 5);
  const up = limb([[6.0, 2.36, 11.4], [5.9, 3.0, 10.9], [5.5, 3.5, 10.3]], .07, .02, 13), out = limb([[5.6, 2.44, 11.0], [6.0, 2.62, 10.2], [6.5, 2.70, 9.5]], .055, .016, 23);
  limb([[4.0, 2.68, 9.4], [3.5, 2.95, 9.3], [3.0, 3.05, 9.35]], .032, .012, 31); // bare: from the yard one looks at him from there
  for (const [line, from] of [[main, 1], [up, 4], [out, 4]]) for (let i = from; i < 13; i++) {
    const [x, y, z] = line[i], near = Math.hypot(x - SEAT[0], z - SEAT[2]);
    if (near < .95 || (line === main && i > 7)) continue; // nobody could see who sits there
    for (let k = 0; k < 2; k++) { const a = R() * 6.28, l = .30 + .28 * R(), end = [x + Math.cos(a) * l, y + .16 * (R() - .35), z + Math.sin(a) * l]; tube(wood, [[x, y, z, .011], [...end, .004]], 5, 1); twigs.push([[x, y, z], end]); if (R() < .30 && hangs.length < 8) hangs.push([end[0], end[1] - .16, end[2], R() * 6]); }
  }
  for (const [a, b] of twigs) for (let k = 0; k < 2; k++) { // long leaves that hang
    const t = .3 + .7 * R(), at = [0, 1, 2].map(i => lerp(a[i], b[i], t)), w = R() * 6.28, dir = [Math.cos(w) * .7, -.75 - .4 * R(), Math.sin(w) * .7], l = Math.hypot(...dir), size = .38 + .18 * R();
    card(leaf, at, dir.map(v => v / l), [.3 * (R() - .5), 1, .3 * (R() - .5)], size, size * .80, LEAVES.jamun[R() * 2 | 0], .14, [.2 * (R() - .5), .92, .2 * (R() - .5)], 2, { foot: .35 + .45 * R(), tip: .55 + .45 * R(), dice: R() });
  }
  for (const m of [wood, leaf]) for (let i = 0; i < m.p.length; i += 3) { m.p[i] -= SEAT[0]; m.p[i + 2] -= SEAT[2]; } // measured from below the seat: the light is looked up there
  return { wood, leaf, hangs };
}

// ---------- something mossy between the roots of the banyan ----------
export const ROOT = [-6.95, -3.35];       // where it is; as high as somebody who sits
export function makeRoot() { // measured from ROOT; it looks like one more root of the banyan
  const m = new Mesh(), y = groundH(...ROOT), [x, z] = ROOT, a = Math.atan2(BANYAN[1] - z, BANYAN[0] - x), c = Math.cos(a), s = Math.sin(a), at = (ahead, side, up) => [c * ahead - s * side, y + up, s * ahead + c * side];
  const run = (pts, w) => tube(m, Array.from({ length: 23 }, (_, i) => { const t = i / 22 * (pts.length - 1), k = Math.min(pts.length - 2, t | 0), f = smooth(0, 1, t - k), [p, q] = [pts[k], pts[k + 1]], v = [0, 1, 2, 3].map(n => lerp(p[n], q[n], f)); return [...at(v[0] + .03 * noise(i * .6, w), v[1] + .03 * noise(i * .6, w + 4), v[2]), v[3] * (1 + .16 * noise(i * .9, w + 8))]; }), 12, 1, [2.2, 1.1]);
  run([[2.9, .05, 1.75, .34], [2.1, .05, 1.42, .30], [1.45, .03, 1.14, .28], [.85, -.02, .92, .26], [.38, .03, .74, .28], [.02, -.02, .50, .30], [-.36, .03, .24, .26], [-.78, -.03, .02, .17], [-1.25, .06, -.16, .08]], 2); // from the trunk down into the ground
  run([[.30, -.12, .46, .20], [.02, -.40, .22, .17], [-.22, -.72, .03, .11], [-.42, -1.15, -.12, .05]], 9);
  run([[.45, .14, .48, .19], [.22, .46, .20, .16], [.10, .84, .02, .10], [-.12, 1.3, -.12, .05]], 15);
  return m;
}

// ---------- a dry branch, high up: x, height above the ground of the yard, z, from the trunk to its end ----------
const alongPerch = ([x0, h0, z0], [x1, h1, z1]) => (t, up = 0, off = 0) => [lerp(x0, x1, t) + .10 * noise(t * 5, x0) + off, lerp(h0, h1, t ** .8) + .08 * noise(t * 5, z0) + up, lerp(z0, z1, t) + .10 * noise(t * 5, x1)];
export const onPerch = (from, to) => alongPerch(from, to)(11 / 12, .028); // where feet stand on it, close to its end
export function makePerch(from, to) {
  const m = new Mesh(), at = alongPerch(from, to);
  tube(m, Array.from({ length: 13 }, (_, i) => [...at(i / 12), lerp(.11, .022, i / 12)]), 8, 1, [1.2, .7]);
  tube(m, Array.from({ length: 6 }, (_, i) => [...at(.55 + i * .03, i * .11, i * .07), lerp(.035, .010, i / 5)]), 6, 1, [.8, .5]);
  return m;
}

// ---------- three split logs, carried together ----------
export function makeLogs() {
  const m = new Mesh();
  [[-.075, 0, .072], [.075, .004, .066], [.004, .118, .070]].forEach(([x, y, r], n) => tube(m, [-1, -.97, 0, .97, 1].map(t => [x + .012 * noise(t * 2, n), y + r, t * .33 + .02 * noise(n, 3), Math.abs(t) === 1 ? .008 : r * (1 + .05 * noise(t * 3, n + 5))]), 8, 1));
  return m;
}

// ---------- a leaf as a plate, and a spoonful of supper on it ----------
export function makePlate() {
  const m = new Mesh();
  turn(m, [[.112, 0, 0], [.118, .020, 0], [.098, .011, 0], [.01, .006, 0]], [0, 0, 0], 14, { wear: .5, ds: .05 });
  return m;
}
export function makeFood() {
  const m = new Mesh();
  turn(m, [[.062, 0, 0], [.056, .020, 0], [.034, .036, 0], [.004, .041, 0]], [0, 0, 0], 11, { wear: .9, ds: .05 });
  return m;
}

// ---------- the ladle ----------
// It stands in the middle of the cauldron at 0 and leans outwards along x.
export function makeLadle() {
  const m = new Mesh();
  tube(m, Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [lerp(.02, .235, t), lerp(.26, .66, t), .006 * noise(t * 3, 2), i === 7 ? .006 : .013 + .003 * noise(t * 5, 7)]; }), 7, 1, [1, .8]);
  return m;
}
