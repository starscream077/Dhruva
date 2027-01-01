// A village where the river bends, at harvest time. Every shape and position is made here from numbers.
// No drawing code in this file, because "npm run bake -- village" reads it too.
// x is to the right, z towards the player as he arrives, y up; all in metres. He comes from the south, on a path through the fields.
// The threshing floor is the first thing he reaches; behind it two lanes with seven houses. The river lies in the east, low between dry stones.
import { Mesh, boulder, turn, tube, noise, fbm, smooth, clamp, lerp, rng, makeGround, TREES as FOREST } from '../world.js';

export const SUN = [-.66, .43, .62];              // low, over the fields in the south-west: whoever stands on the threshing floor looks into it
export const PATH = { swing: 1.5, start: 13, bend: .17, grow: [13, 20] }; // the shaders read these too, through uPath
export const pathX = z => PATH.swing * Math.sin((z - PATH.start) * PATH.bend) * smooth(PATH.grow[0], PATH.grow[1], z);

// ---------- places that matter ----------
// Houses: x, z, turn, width, depth, colour. `turn` is where the front looks: 0 is south, towards the player as he comes.
export const HOUSES = [
  [-8.8, -3.4, .95, 5.8, 4.2, 0], [9.0, -2.6, -.95, 5.4, 4.0, 1], [-8.4, -14.6, 1.40, 5.6, 4.2, 2], [8.3, -14.4, -1.45, 6.0, 4.2, 0],
  [-18.4, -4.4, .45, 5.2, 4.0, 1], [18.0, -12.6, -.60, 5.6, 4.2, 2], [.3, -25.6, 0, 6.4, 4.4, 1],
];
export const FLOOR = [0, 5.6], ROUND = 5.4;       // the threshing floor and its radius
export const GRAIN = [-1.15, 6.75];                // the heap that still has to be winnowed
export const CLEAN = [1.35, 7.25];                 // where the clean grain goes
export const WINNOWS = [-.15, 5.55];               // where one stands to winnow, looking into the sun
export const WELL = [3.3, -9.0];
export const COURT = [-13.6, -10.2];               // where the village cooks and eats
export const GRANARY = [12.4, 5.6];
export const SHADE = [-11.6, 5.4];                 // the big tree beside the threshing floor
export const LINE = [[-6.1, 12.0], [-2.2, 13.7]];  // the washing line, from post to post

// Strips of cloth on tall poles keep the birds off the millet: x, z, height. As the winnower sees them, the wind lifts one after the other, about four, three and two seconds before it reaches him.
export const STRIPS = [[-1.9, 24.5, 3.5], [-4.6, 19.8, 3.5], [-8.8, 17.2, 3.4], [-9.8, 10.9, 3.1], [7.4, 19.0, 3.3], [14.5, 13.6, 3.4]];

// The wind comes in slow gusts, always from the same side: over the fields, across the threshing floor, and away between the houses.
// dir: where it blows; long: metres from one gust to the next; speed: metres a second
// Whoever winnows looks into the sun, and the wind comes from ahead of him on the left: so he sees it run through the field towards him.
export const WIND = { dir: [-.34, -.94], long: 34, speed: 3.8 };

// ---------- ground ----------
const riverLean = z => .16 * Math.cos(z * .058 + .4) * .9;
export const riverX = z => 31 + 2.8 * Math.sin(z * .058 + .4);
export const riverHalf = z => 2.1 + .3 * noise(z * .2, 4);
export const WATER = { level: -2.42 };
export const across = (x, z) => Math.abs(x - riverX(z)) / riverHalf(z);
const segment = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
// a point as this house sees it: metres to its right and to its front
export const inHouse = ([hx, hz, a], x, z) => { const dx = x - hx, dz = z - hz, c = Math.cos(a), s = Math.sin(a); return [dx * c - dz * s, dx * s + dz * c]; };
export const VERANDA = 1.25;
const beside = (h, x, z) => { const [a, b] = inHouse(h, x, z), w = h[3] / 2, d = h[4] / 2; return Math.hypot(Math.max(Math.abs(a) - w, 0), Math.max(b - d - VERANDA, -b - d, 0)); }; // metres from its plinth
// How far outside the trodden earth a point lies; below 0 he stands on it: lanes, courts, the threshing floor and the way in
export function outside(x, z) {
  const way = z > 9 ? Math.abs(x - pathX(z)) - .62 : 99;
  return Math.min(Math.hypot(x - FLOOR[0], z - FLOOR[1]) - ROUND - .5, segment(x, z, 0, 2, 0, -21) - 2.0, segment(x, z, -19, -9, 17.5, -8) - 1.8, Math.hypot(x - COURT[0], z - COURT[1]) - 4.0, Math.hypot(x - WELL[0], z - WELL[1]) - 2.5,
    Math.hypot(x - GRANARY[0], z - GRANARY[1]) - 3.0, segment(x, z, 5, 5, 11, 5) - 1.6, segment(x, z, 17, -8, 26.5, -5.5) - 1.1, segment(x, z, -10.5, 5, -5, 5) - 1.4, ...HOUSES.map(h => beside(h, x, z) - 1.1), way) + .22 * noise(x * .9, z * .9, 12);
}
export const trodden = (x, z) => smooth(.35, -.45, outside(x, z));
// Where the millet stands, 0 to 1: everywhere around the village, right up to the path and the threshing floor
const core = (x, z) => Math.hypot(Math.max(Math.abs(x + .5) - 21.5, 0), Math.max(-28 - z, z - 9.5, 0)); // metres from the village itself
export function inside(x, z) { // how many metres inside the field a point lies; below 0 it is outside
  if (x > 20.5) return -9;
  const line = segment(x, z, ...LINE[0], ...LINE[1]) - .75;
  return Math.min(core(x, z) - .8 * (.5 + .5 * noise(x * .25, z * .25, 5)), outside(x, z) - .12, line, 19.6 + .8 * noise(z * .3, 2) - x, Math.hypot(x - SHADE[0], z - SHADE[1]) - 3.2);
}
export const field = (x, z) => smooth(.0, .55, inside(x, z));
export function groundH(x, z) {
  const d = Math.abs(x - riverX(z)), west = x < riverX(z), o = core(x, z);
  const fields = smooth(1, 16, o) * (.55 * (fbm(x * .045 + 3, z * .045, 7, 3)) - .5 * smooth(8, 34, z) - .35 * smooth(-24, -44, x)); // they fall away a little to the south and the west, so that one looks out over them
  const flat = .03 * fbm(x * .5, z * .5, 9, 3) + .010 * noise(x * 2.1, z * 2.1, 4);
  const bank = -2.55 * smooth(west ? 13.5 : 10, 2.6, d) * (1 + .10 * noise(x * .3, z * .3, 3)), base = flat + fields + bank;
  const stones = smooth(11, 7, d) * (.05 * noise(x * 1.7, z * 1.7, 7) + .035 * noise(x * 4.1, z * 4.1, 2));
  const s = across(x, z), water = WATER.level;
  if (s > 1.9) return base + stones;
  const bed = s < 1 ? water - .32 * (1 - s * s) + stones * .6 : water + (s - 1) * .16 + stones * .5;
  return lerp(bed, base + stones, smooth(1.0, 1.9, s));
}
const PLINTH = .34;
export function floorAt(x, z) {
  for (const h of HOUSES) { const [a, b] = inHouse(h, x, z), w = h[3] / 2, d = h[4] / 2; if (Math.abs(a) < w + .02 && b > -d && b < d + VERANDA + .06) return groundH(h[0], h[1]) + PLINTH; }
  return groundH(x, z);
}
// Into the millet he can go a few steps, everywhere; into a house he cannot.
export function canStand(x, z) {
  if (x > 26.8 || z > 37 || z < -34 || x < -30 || groundH(x, z) < WATER.level + .04) return false;
  if (Math.min(outside(x, z), core(x, z) - 1, z > 9 ? Math.abs(x - pathX(z)) - 1 : 99) > 6) return false;
  return HOUSES.every(h => { const [a, b] = inHouse(h, x, z), w = h[3] / 2 + .30, d = h[4] / 2 + .30; return Math.abs(a) > w || Math.abs(b) > d; });
}

// ---------- the seven houses ----------
// A raised floor of mud, thick walls, a veranda with thin posts, and a roof of straw that hangs low over it.
const WALL = 2.30;                                  // metres from the raised floor to the top of the walls
const DOOR = [-.95, .43, 1.72], WINDOW = [1.35, .27, 1.02, 1.52]; // middle, half the width, height; middle, half the width, from, to
export const place = ([hx, hz, a]) => { const c = Math.cos(a), s = Math.sin(a), y = groundH(hx, hz); return (right, up, front) => [hx + right * c + front * s, y + up, hz - right * s + front * c]; };
// a flat piece of mud wall between four corners, not quite even
function mud(m, at, a, b, c, d, flip = false, ds = .42, seed = 0) { // a b below, c d above; each [right, up, front]
  const wide = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), high = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), nu = Math.max(1, Math.round(wide / ds)), nv = Math.max(1, Math.round(high / ds));
  m.patch(nu, nv, (u, v) => {
    const p = [0, 1, 2].map(k => lerp(lerp(a[k], b[k], u), lerp(c[k], d[k], u), v)), w = .022 * noise(p[0] * 1.3 + seed, p[1] * 1.3, p[2] * 1.3) + .008 * noise(p[0] * 5 + seed, p[1] * 5, p[2] * 5);
    return at(p[0] + w, p[1] + w * .5, p[2] + w);
  }, (u, v) => [u * wide * 2.3, v * high * 2.3], 0, flip);
}
function buildHouse(m, h, i) {
  const at = place(h), w = h[3] / 2, d = h[4] / 2, P = PLINTH, T = P + WALL, f = d + VERANDA, e = .22, wall = (...a) => mud(m, at, ...a, .42, i * 7.3);
  // the raised floor; its edge is rounded by many feet
  mud(m, at, [-w - .12, P, -d - .12], [w + .12, P, -d - .12], [-w - .12, P, f], [w + .12, P, f], true, .5, i);
  mud(m, at, [-w - .20, -.15, f + .10], [w + .20, -.15, f + .10], [-w - .12, P, f], [w + .12, P, f], false, .4, i);
  mud(m, at, [w + .20, -.15, f + .10], [w + .20, -.15, -d - .20], [w + .12, P, f], [w + .12, P, -d - .12], false, .5, i);
  mud(m, at, [-w - .20, -.15, -d - .20], [-w - .20, -.15, f + .10], [-w - .12, P, -d - .12], [-w - .12, P, f], false, .5, i);
  mud(m, at, [w + .20, -.15, -d - .20], [-w - .20, -.15, -d - .20], [w + .12, P, -d - .12], [-w - .12, P, -d - .12], false, .5, i);
  // front, with a door and a small window
  const X = [-w, DOOR[0] - DOOR[1], DOOR[0] + DOOR[1], WINDOW[0] - WINDOW[1], WINDOW[0] + WINDOW[1], w], Y = [0, WINDOW[2], WINDOW[3], DOOR[2], WALL];
  for (let x = 0; x < 5; x++) for (let y = 0; y < 4; y++) { if ((x === 1 && y < 3) || (x === 3 && y === 1)) continue; wall([X[x], P + Y[y], d], [X[x + 1], P + Y[y], d], [X[x], P + Y[y + 1], d], [X[x + 1], P + Y[y + 1], d], false); }
  for (const [x0, x1, y0, y1, open] of [[X[1], X[2], 0, DOOR[2], true], [X[3], X[4], WINDOW[2], WINDOW[3], false]]) { // how thick the wall is
    mud(m, at, [x0, P + y0, d], [x0, P + y0, d - e], [x0, P + y1, d], [x0, P + y1, d - e], false, .4); mud(m, at, [x1, P + y0, d - e], [x1, P + y0, d], [x1, P + y1, d - e], [x1, P + y1, d], false, .4);
    mud(m, at, [x0, P + y1, d], [x1, P + y1, d], [x0, P + y1, d - e], [x1, P + y1, d - e], true, .4); if (!open) mud(m, at, [x0, P + y0, d - e], [x1, P + y0, d - e], [x0, P + y0, d], [x1, P + y0, d], true, .4);
  }
  wall([w, P, d], [w, P, -d], [w, T, d], [w, T, -d], false); wall([-w, P, -d], [-w, P, d], [-w, T, -d], [-w, T, d], false); wall([w, P, -d], [-w, P, -d], [w, T, -d], [-w, T, -d], false);
  // the dark room behind the door
  mud(m, at, [-w + e, P, -d + e], [w - e, P, -d + e], [-w + e, T, -d + e], [w - e, T, -d + e], false, .9); mud(m, at, [-w + e, P, d - e], [-w + e, P, -d + e], [-w + e, T, d - e], [-w + e, T, -d + e], false, .9); mud(m, at, [w - e, P, -d + e], [w - e, P, d - e], [w - e, T, -d + e], [w - e, T, d - e], false, .9);
}
// How high the roof is over a point of the house, and where its edge runs
const EAVES = .62, LOW = 1.98, HIGH = 1.62;         // how far it hangs over the walls; its edge over the veranda; how much the ridge stands above the walls
function roofShape(h) {
  const w = h[3] / 2, d = h[4] / 2, P = PLINTH, T = P + WALL, ridge = w - d * .72, mid = VERANDA * .38, front = d + VERANDA + .42, back = -d - EAVES, side = w + EAVES, top = T + HIGH, back_ = T - .30, low = P + LOW, sides = lerp(low, back_, .55);
  const R = [[-ridge, top, mid], [ridge, top, mid]], E = { fl: [-side, low + .06, front], fr: [side, low + .06, front], bl: [-side, back_, back], br: [side, back_, back] };
  const mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
  const slopes = [ // from the ridge down to the edge: [upper left, upper right, lower left, lower right] as one looks at it from outside
    [R[0], R[1], E.fl, E.fr], [R[1], R[0], E.br, E.bl], [R[1], R[1], E.fr, E.br], [R[0], R[0], E.bl, E.fl]];
  return { slopes: slopes.map(([a, b, c, e]) => (u, v) => { const p = mix(mix(a, b, u), mix(c, e, u), v); p[1] -= .13 * Math.sin(Math.PI * v) - .05 * (Math.abs(u * 2 - 1) ** 6) * v; return p; }), ridge: R, sides };
}
function buildRoof(m, h, i) {
  const at = place(h), { slopes, ridge } = roofShape(h);
  slopes.forEach((s, k) => {
    const wide = k < 2 ? h[3] + 1.2 : h[4] + 2.4, n = Math.round(wide / .34), bump = (u, v) => .035 * noise(u * wide * 1.3 + i * 9, v * 5 + k * 3) + .02 * noise(u * wide * 4, v * 14, k);
    const layer = (v0, v1, lift) => m.patch(n, 5, (u, v) => { const p = s(u, lerp(v0, v1, v)); return at(p[0], p[1] + lift * (1 - v) + bump(u, lerp(v0, v1, v)), p[2]); }, (u, v) => [u * wide * .55, v0 * 3 + v * 1.2], 1);
    layer(.62, 1, .10); layer(.30, .68, .10); layer(0, .36, .10); // three courses of straw, one over the other
    m.patch(n, 1, (u, v) => { const p = s(u, 1); return at(p[0], p[1] + bump(u, 1) - .13 * v, p[2] ); }, (u, v) => [u * wide * .55, v * .3], 1); // the cut edge
    m.patch(n, 3, (u, v) => { const p = s(u, v); return at(p[0], p[1] - .14, p[2]); }, (u, v) => [u * wide * .55, v * 3], 1, true); // and from below
  });
  tube(m, Array.from({ length: 9 }, (_, k) => { const t = k / 8, p = ridge[0].map((v, c) => lerp(v, ridge[1][c], t)); return [...at(lerp(-1, 1, t) * (ridge[1][0] + .12), p[1] + .05 + .03 * noise(k, i), p[2]), .15 + .02 * noise(k * 2, i)]; }), 9, 1, [2, 1]);
}
// the blades of straw along every edge are planted by village.js: x, y, z, and the direction they point to
export function eaves() {
  const list = [];
  for (const h of HOUSES) { const at = place(h), { slopes } = roofShape(h); slopes.forEach((s, k) => { const wide = k < 2 ? h[3] + 1.2 : h[4] + 2.4; for (const [v, dense] of [[1, .17], [.64, .24], [.33, .30]]) { const n = Math.max(2, Math.round(wide / dense)); for (let j = 0; j < n; j++) { const u = (j + .5) / n, p = s(u, v), o = [h[2], h[2] + Math.PI, h[2] + Math.PI / 2, h[2] - Math.PI / 2][k]; list.push([...at(p[0], p[1] + .02, p[2]), o, v]); } } }); }
  const [gx, gz] = GRANARY, y = groundH(gx, gz); // and around the granary
  for (const [r, n] of [[1, 44], [.66, 30], [.36, 18]]) for (let j = 0; j < n; j++) { const a = (j + .5 * r) / n * Math.PI * 2; list.push([gx + Math.sin(a) * COAT * r, y + hatY(COAT * r) + .02, gz + Math.cos(a) * COAT * r, a, r]); }
  return list;
}

// ---------- granary, well, threshing floor ----------
const COAT = 2.25, hatY = r => 4.05 - 1.75 * clamp(r / COAT) ** .92; // the granary's hat of straw
function buildGranary(m, straw) {
  const [x, z] = GRANARY, y = groundH(x, z);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3; boulder(m, [x + Math.cos(a) * 1.05, y, z + Math.sin(a) * 1.05], .26, .62, i * 3.1 + 5, { sides: 10, rows: 5 }); }
  turn(m, [[.02, .56, 0], [1.52, .56, 0], [1.58, .62, 0], [1.55, .70, 0], [1.46, .72, 0], [1.56, 1.2, 0], [1.60, 1.7, 0], [1.52, 2.25, 0], [1.38, 2.62, 0]], [x, y, z], 34, { wear: .3, ds: .3 });
  for (const [a, b, l] of [[COAT * .66, COAT, 0], [COAT * .32, COAT * .72, .09], [.03, COAT * .38, .18]]) straw.patch(40, 4, (u, v) => { const t = u * 6.283, r = lerp(a, b, v), w = .03 * noise(Math.cos(t) * r * 1.6 + 5, Math.sin(t) * r * 1.6); return [x + Math.sin(t) * r, y + hatY(r) + l * (1 - v) * .9 + w, z + Math.cos(t) * r]; }, (u, v) => [u * 7, a + v], 1, false, true);
  straw.patch(40, 1, (u, v) => { const t = u * 6.283; return [x + Math.sin(t) * COAT, y + hatY(COAT) - .14 * v, z + Math.cos(t) * COAT]; }, (u, v) => [u * 7, v * .3], 1, false, true);
  straw.patch(30, 2, (u, v) => { const t = u * 6.283, r = lerp(.05, COAT, v); return [x + Math.sin(t) * r, y + hatY(r) - .14, z + Math.cos(t) * r]; }, (u, v) => [u * 7, v * 2], 1, true, true);
}
function buildWell(m, wood) {
  const [x, z] = WELL, y = groundH(x, z);
  turn(m, [[1.28, -.12, 0], [1.24, .10, 0], [1.02, .14, 0]], [x, y, z], 34, { wear: .5, ds: .25 });
  turn(m, [[1.0, .10, 0], [.98, .74, 0], [.93, .82, 0], [.74, .83, 0], [.70, .76, 0], [.70, -1.6, 0], [.02, -1.62, 0]], [x, y, z], 36, { wear: .55, ds: .24 });
  const post = (px, pz) => tube(wood, [[px, y - .1, pz, .075], [px + .02, y + 1.2, pz, .068], [px, y + 2.18, pz, .058]], 9, 1), along = [Math.cos(.5), Math.sin(.5)];
  post(x + along[0] * 1.12, z + along[1] * 1.12); post(x - along[0] * 1.12, z - along[1] * 1.12);
  tube(wood, Array.from({ length: 6 }, (_, k) => { const t = k / 5 * 2.6 - 1.3; return [x + along[0] * t, y + 2.12 + .02 * noise(k, 3), z + along[1] * t, .055]; }), 9, 1);
  tube(wood, Array.from({ length: 25 }, (_, k) => { const a = k / 24 * 6.283; return [x - along[1] * Math.cos(a) * .17, y + 2.02 + Math.sin(a) * .17, z + along[0] * Math.cos(a) * .17, .026]; }), 7, 1); // the wheel the rope runs over
  tube(wood, [[x - along[1] * .17, y + 2.02, z + along[0] * .17, .013], [x - along[1] * .17, y + 1.25, z + along[0] * .17, .013]], 6, 1);
}
function buildFloor(m, wood) { // a low rim of mud around the threshing floor, open towards the path and the lane, and the post the bullocks go round
  const [x, z] = FLOOR, y = groundH(x, z);
  for (const [a0, a1] of [[.30, 2.75], [3.55, 5.98]]) m.patch(44, 5, (u, v) => { const a = lerp(a0, a1, u), end = smooth(0, .06, u) * smooth(1, .94, u), h = Math.PI * v, r = ROUND + .02 - Math.cos(h) * .20 * (1 + .1 * noise(a * 3, 2)); return [x + Math.sin(a) * r, y - .03 + Math.sin(h) * .15 * end * (1 + .2 * noise(a * 4, 5)), z + Math.cos(a) * r]; }, (u, v) => [u * 30, v], 0, true);
  tube(wood, [[x + .1, y - .1, z - 1.9, .085], [x + .12, y + .8, z - 1.9, .078], [x + .10, y + 1.42, z - 1.9, .060], [x + .10, y + 1.45, z - 1.9, .01]], 10, 1);
}
// how high that rim is at a point, 0 where there is none: for the feet of those who step over it
export function rimAt(x, z) {
  const dx = x - FLOOR[0], dz = z - FLOOR[1], off = (Math.hypot(dx, dz) - ROUND - .02) / .20;
  if (Math.abs(off) >= 1) return 0;
  const a = (Math.atan2(dx, dz) + 6.2832) % 6.2832, along = ([a0, a1]) => smooth(0, .06, (a - a0) / (a1 - a0)) * smooth(1, .94, (a - a0) / (a1 - a0));
  return Math.max(0, .14 * Math.sqrt(1 - off * off) * Math.max(along([.30, 2.75]), along([3.55, 5.98])) - .03);
}
const ROCKS = [[16.8, 2.6, .55, .4], [-21.6, -11.5, .6, .5], [21.5, -3.4, .7, .5], [-4.6, -20.4, .5, .4]];
function buildRocks() {
  const m = new Mesh(), R = rng(58);
  ROCKS.forEach(([x, z, r, h], i) => boulder(m, [x, groundH(x, z), z], r, h, i * 3.3 + 1));
  for (let i = 0; i < 230; i++) { // the wide band of dry stones where there used to be water
    const z = -40 + 76 * R(), side = R() < .82 ? -1 : 1, d = 2.2 + 8.2 * R() ** .8, x = riverX(z) + side * d, r = (.10 + .42 * R() ** 2.4) * (d > 7 ? .7 : 1);
    if (segment(x, z, 17, -8, 27, -5.5) < .8 + r) continue;
    boulder(m, [x, Math.max(groundH(x, z), WATER.level - .1), z], r, r * (.55 + .45 * R()), i * 2.9, { sides: r > .25 ? 12 : 8, rows: r > .25 ? 5 : 3 });
  }
  return m;
}
function buildWood(m) {
  const R = rng(31);
  for (const h of HOUSES) { // posts of the verandas, and the beam they carry
    const at = place(h), w = h[3] / 2, f = h[4] / 2 + VERANDA - .10, top = PLINTH + LOW - .02, n = 4;
    for (let k = 0; k < n; k++) { const x = lerp(-w + .12, w - .12, k / (n - 1)) + (k === 1 ? .28 : 0); tube(m, [[...at(x, PLINTH - .05, f), .062], [...at(x + .02 * (R() - .5), PLINTH + 1, f + .02), .054], [...at(x, top, f), .050]], 8, 1); }
    tube(m, Array.from({ length: 7 }, (_, k) => [...at(lerp(-w - .3, w + .3, k / 6), top + .02 + .015 * noise(k, h[0]), f), .052]), 8, 1);
    const [dx, dw, dh] = DOOR; // the frame of the door
    tube(m, [[...at(dx - dw - .02, PLINTH, h[4] / 2 + .02), .045], [...at(dx - dw - .02, PLINTH + dh + .04, h[4] / 2 + .02), .045]], 7, 1); tube(m, [[...at(dx + dw + .02, PLINTH, h[4] / 2 + .02), .045], [...at(dx + dw + .02, PLINTH + dh + .04, h[4] / 2 + .02), .045]], 7, 1); tube(m, [[...at(dx - dw - .14, PLINTH + dh + .05, h[4] / 2 + .02), .055], [...at(dx + dw + .14, PLINTH + dh + .05, h[4] / 2 + .02), .055]], 7, 1);
  }
  for (const [x, z] of LINE) { const g = groundH(x, z); tube(m, [[x, g - .2, z, .045], [x + .03, g + 1.1, z, .040], [x, g + 2.12, z, .032]], 7, 1); }
}

// ---------- trees and plants ----------
export const TREES = FOREST.slice(0, 3);
export const GROUND = { x0: -58, z0: -56, size: 112, n: 200, bake: 420 };
export const POSTS = [], postFlame = () => [0, 0, 0];
export const LAMP = [COURT[0], groundH(...COURT) + .75, COURT[1]]; // the light-baking tool calls it the lamp: here it is the cooking fire
const join = parts => { const all = new Mesh(); for (const m of parts) { const b = all.count; for (const key of ['p', 'n', 'uv', 'k']) for (const v of m[key]) all[key].push(v); for (const i of m.i) all.i.push(i + b); } return all; };

export function buildWorld() {
  const R = rng(3307), trees = [[], [], []], trunks = [], parts = { rock: buildRocks(), mud0: new Mesh(), mud1: new Mesh(), mud2: new Mesh(), wood: new Mesh(), straw: new Mesh() };
  HOUSES.forEach((h, i) => { buildHouse(parts['mud' + h[5]], h, i); buildRoof(parts.straw, h, i); });
  buildGranary(parts.mud1, parts.straw); buildWell(parts.rock, parts.wood); buildFloor(parts.mud0, parts.wood); buildWood(parts.wood);
  const put = (k, x, z, s, a) => { trees[k].push([x, groundH(x, z) - .1, z, s, a, (R() - .5) * .06]); trunks.push([x, z, k === 0 ? 1.3 * s : k === 1 ? .6 * s : .2]); };
  put(1, ...SHADE, 1.0, .8); put(1, 15.2, -5.4, .9, 2.4); put(1, -14.6, -18.5, 1.0, 4.4); put(0, 6.4, -30.5, .85, 1.0); put(1, -4.6, -31.4, .9, 3.0); put(1, 14.6, -21.8, 1.0, 5.1); put(1, -25.4, -9.0, 1.05, 1.9);
  for (const [x, z, s, a] of [[20.6, 8.4, .8, .4], [20.2, -23.5, .9, 2.2], [38.8, 3.0, 1.0, 1.1], [40.6, -14, 1.1, 4.0], [39.5, 18, 1.0, 5.0], [41, -28, 1.0, .3]]) put(1, x, z, s, a);
  // far away the fields end at the forest
  for (let i = 0, t = 0; i < 74 && t < 4000; t++) { const a = R() * 6.283, d = 44 + 11 * R(), x = -2 + Math.cos(a) * d, z = -4 + Math.sin(a) * d; const open = (x + 2) * SUN[0] + (z + 4) * SUN[2] > .25 * d; // towards the sun one looks out over the fields as far as one can see
    if (open && R() < .86) continue;
    if (across(x, z) < 2.4 || Math.abs(x) > 55 || Math.abs(z + 3) > 51 || !trunks.every(q => Math.hypot(q[0] - x, q[1] - z) > 2.4)) continue; put(R() < .4 ? 0 : 1, x, z, (open ? .32 : .50) + .3 * R(), R() * 6.28); i++; }
  const inst = { fern: [], broad: [], tuft: [], leaf: [], pebble: [] };
  const scatter = (list, n, [x0, x1, z0, z1], likes) => { for (let i = 0, t = 0; i < n && t < n * 40; t++) { const x = lerp(x0, x1, R()), z = lerp(z0, z1, R()), q = likes(x, z, outside(x, z), field(x, z)); if (q <= 0 || R() > q || HOUSES.some(h => beside(h, x, z) < .12)) continue; list.push([x, groundH(x, z) - .02, z, q, R() * 6.28, R()]); i++; } };
  scatter(inst.tuft, 3000, [-24, 27, -30, 34], (x, z, o, f) => f > .5 || across(x, z) < 1.2 ? 0 : o < 0 ? .05 * smooth(-1, 0, o) : clamp(.55 + noise(x * .55, z * .55, 77)) * (x > 20 ? .35 : 1));
  scatter(inst.broad, 170, [-24, 24, -30, 14], (x, z, o, f) => f > .2 || o < .35 || x > 21 ? 0 : clamp(.35 + noise(x * .3, z * .3, 3)));
  scatter(inst.leaf, 420, [-18, 20, -26, 12], (x, z, o) => o > 1.5 ? 0 : .35 + .65 * smooth(9, 2, Math.min(Math.hypot(x - SHADE[0], z - SHADE[1]), Math.hypot(x - 15, z + 5))));
  // the dry bed is full of pebbles, larger ones near the water
  for (let i = 0, t = 0; i < 1500 && t < 40000; t++) { const z = -34 + 62 * R(), d = 1.9 + 10.5 * R() ** .75, x = riverX(z) - d; if (R() > .35 + .65 * smooth(-.3, .5, noise(x * .5, z * .5, 21)) || segment(x, z, 17, -8, 27, -5.5) < .5) continue; inst.pebble.push([x, groundH(x, z) + .004, z, .035 + .085 * R() ** 2.5, R() * 6.28, R()]); i++; }
  // this order is the order of the stored light: see `base` in village.js
  return { parts, stone: join([parts.rock, parts.mud0, parts.mud1, parts.mud2]), roots: parts.wood, liana: parts.straw, trees, trunks, inst };
}
export const buildGround = () => makeGround(GROUND, groundH);

// The river, a third of what it was: a ribbon with `flow`: depth, metres along it, metres across it, and speed.
export function buildRiver() {
  const m = new Mesh(), flow = [], N = 12, step = .6;
  let along = 0, last = null, rows = 0;
  for (let z = -52; z <= 52; z += step, rows++) {
    const x = riverX(z), lean = riverLean(z), l = Math.hypot(1, lean), half = riverHalf(z) * 1.3;
    if (last) along += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    for (let i = 0; i <= N; i++) { const c = (i / N * 2 - 1) * half, px = x + c / l, pz = z - lean / l * c; m.p.push(px, WATER.level, pz); m.n.push(0, 1, 0); m.uv.push(i / N, along); flow.push(WATER.level - groundH(px, pz), along, c, .9 / riverHalf(z) * (1 - .55 * Math.min(1, Math.abs(c) / riverHalf(z)) ** 2)); }
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, r = q + N + 1; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return { ...m, flow };
}

// ---------- the winnowing basket ----------
// Flat like a scoop: a straight front edge, a raised rim behind. Its middle is at 0, its front looks along -z.
export function makeBasket() {
  const m = new Mesh(), W = .27, D = .23, shape = (u, v) => { const x = (u * 2 - 1), z = v * 2 - 1, back = smooth(-.55, 1, z), round = 1 - .10 * (1 - back) - .16 * Math.max(0, z) * x * x, rim = .085 * Math.max(Math.abs(x) ** 3.2 * smooth(-1, .1, z), smooth(.35, 1, z) ** 1.6); return [x * W * round, rim + .012 * Math.cos(z * 1.5), z * D]; };
  m.patch(18, 16, shape, (u, v) => [u * 5, v * 4], 1, true);
  m.patch(18, 16, (u, v) => { const p = shape(u, v); return [p[0], p[1] - .008, p[2]]; }, (u, v) => [u * 5, v * 4], 1, false);
  tube(m, Array.from({ length: 25 }, (_, i) => { const t = i / 24, side = t < .3 ? [0, 1 - t / .3] : t < .7 ? [(t - .3) / .4, 0] : [1, (t - .7) / .3], p = shape(side[0], 1 - side[1]); return [p[0], p[1] + .004, p[2], .0085]; }), 6, 1); // the rim, bound with a cane
  return m;
}
// sheaves of cut millet that lean against one another; what one looks like is in engine/millet.js
export const SHEAVES = (() => { const R = rng(12), list = []; for (const [cx, cz, n] of [[3.6, 3.2, 7], [-4.0, 3.0, 6], [3.9, 9.0, 4], [9.4, 7.6, 5]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(), d = .30 + .10 * R(); list.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d, a, .20 + .08 * R(), .95 + .15 * R()]); } return list; })(); // x, z, which way it leans, how far, size
