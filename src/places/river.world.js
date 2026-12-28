// The river: a forest path that comes to a river, follows it upstream, and ends at a pond under a waterfall.
// Every shape and position is made here from numbers. No drawing code in this file, because "npm run bake -- river" reads it too.
// x is to the right, z towards the player as he looks at the waterfall, y up; all in metres. The water runs from -z to +z.
import { Mesh, boulder, flatStone, tube, card, noise, fbm, smooth, clamp, lerp, rng, makeGround, LEAVES as PICTURES, TREES as FOREST } from '../world.js';

// Morning: behind him when he looks at the waterfall, so that a rainbow can stand in its spray, 42 degrees around his own shadow.
export const SUN = [.20, .52, .82];

// ---------- the water ----------
export const WATER = { level: -.55, slope: -.008 };      // height at z = 0, and how much it falls for every metre downstream
export const waterY = (x, z) => WATER.level + WATER.slope * z;
export const POND = { x: 4.2, z: -20.3, r: 5.4 };
export const riverX = z => lerp(4.9 + Math.sin(z * .17 + .5), POND.x, smooth(-10, -17, z));
const pondHalf = z => Math.sqrt(Math.max(0, POND.r ** 2 - (z - POND.z) ** 2));
export const riverHalf = z => Math.max((2.25 + .4 * noise(z * .3, 5)) * smooth(-19.5, -15, z), pondHalf(z));
const riverLean = z => z < -15 ? 0 : (riverX(z + .2) - riverX(z - .2)) / .4;
// metres from the water's edge: below 0 is in the water
export function shore(x, z) {
  const river = z < -19 ? 99 : (Math.abs(x - riverX(z)) - (2.25 + .4 * noise(z * .3, 5)) * smooth(-19.5, -15, z)) / Math.hypot(1, riverLean(z));
  const a = Math.atan2(z - POND.z, x - POND.x), pond = Math.hypot(x - POND.x, z - POND.z) - POND.r - .35 * Math.sin(a * 3 + 1) - .2 * Math.sin(a * 5);
  return Math.min(river, pond);
}

// ---------- the way ----------
export const PATH = { swing: .6, start: 2, bend: .30, grow: [-1e4, -9e3] }; // the part along the river; the shaders read these too, through uPath
export const pathX = z => PATH.swing * Math.sin((z - PATH.start) * PATH.bend);
// from the camp's side through the forest, along the river to the pond, and out on the other side
export const WAY = [[-18.5, 4.5], [-15, 6.7], [-11.5, 9.3], [-8, 12], [-4.8, 14], [-2, 14.2], [-.2, 12.8], ...[11, 9, 7, 5, 3, 1, -1, -3, -5, -7, -9, -11, -13].map(z => [pathX(z), z]), [-.6, -15.2], [-2.3, -17], [-4.6, -18.7], [-7.6, -20.2], [-10.6, -21.7], [-14, -23.6], [-18, -25.4], [-23, -27.2]];
const LENGTHS = WAY.map(([x, z], i) => i ? Math.hypot(x - WAY[i - 1][0], z - WAY[i - 1][1]) : 0);
export const WAY_AT = LENGTHS.reduce((list, l) => [...list, (list.at(-1) ?? 0) + l], []); // metres from the start for each point
// the nearest point of the way: { far: metres to it, along: metres from the start }
const near = { far: 0, along: 0 };
export function onWay(x, z) {
  near.far = 99;
  for (let i = 1; i < WAY.length; i++) {
    const [ax, az] = WAY[i - 1], dx = WAY[i][0] - ax, dz = WAY[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (LENGTHS[i] * LENGTHS[i])), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < near.far) { near.far = d; near.along = WAY_AT[i - 1] + LENGTHS[i] * t; }
  }
  return near;
}
// the point so many metres along the way
export function wayPoint(along, out = [0, 0]) {
  let i = 1;
  while (i < WAY.length - 1 && WAY_AT[i] < along) i++;
  const t = clamp((along - WAY_AT[i - 1]) / LENGTHS[i]);
  out[0] = lerp(WAY[i - 1][0], WAY[i][0], t);
  out[1] = lerp(WAY[i - 1][1], WAY[i][1], t);
  return out;
}
const ALONG = (x, z) => onWay(x, z).along;

// ---------- places that matter ----------
export const ELEPHANT = [-2.9, 5.4];               // where she stands, in her mud
export const TREE = [-4.0, -4.3];                  // the big tree with the monkey in it
export const BRANCH = [-.95, 2.42, -3.55];         // where he waits: over the path
export const MANGOES = [[-2.3, -6.3, .4], [-2.75, -1.5, 2.6]]; // x, z, turn: two heaps, the second one is the first he comes to, just before the monkey's branch
export const SUNNY = MANGOES.map(([x, z], i) => [x, z, i ? 1.05 : .80]); // there the crowns above have a gap, and the sun shines on them: x, z, radius
// How the fruit lie in a heap: aside, ahead, up, and three turns. The last one is on top, and is the one he takes.
export const HEAPS = [5, 9].map((n, k) => Array.from({ length: n }, (_, i) => {
  const low = n > 5 ? 6 : 4, ring = i < low ? 0 : i < n - 1 ? 1 : 2, many = [low, n - 1 - low, 1][ring] || 1, a = (ring ? i - low : i) / many * 6.283 + ring * .5 + k, r = ring === 2 ? 0 : ring ? .058 : n < 9 ? .076 : i % 3 === 2 ? .175 : .108;
  return [Math.cos(a) * r, Math.sin(a) * r, [.0, .070, .135][ring] * (n > 5 ? 1 : .92), a * 2.1 + i, 1.30 + .25 * Math.sin(i * 5), .5 * Math.sin(i * 3)];
}));
// where he sits with the turban, one after the other: x, height above the ground, z
export const PERCHES = [[2.05, .78, -6.4], [-2.15, 1.12, -8.9], [1.85, .66, -11.3], [-2.55, 1.05, -13.3], [-4.0, .74, -15.7]];
export const STONE = { x: -2.7, z: -20.9, turn: .52 };  // the old Yaksha of stone
export const STEPS = [[.75, -17.35, .52, .13], [1.75, -18.45, .50, .12], [2.55, -19.75, .52, .13], [3.35, -21.2, .85, .16]]; // flat stones in the pond: x, z, radius, height above the water
// Gravel lies knee-deep under them, from the shore on. Whoever misses a stone gets wet, no more.
const BAR = [[-.2, -16.5], ...STEPS.map(([x, z]) => [x, z])];
function offBar(x, z) { // metres from the middle of the gravel
  if (z > -14.5 || z < -23.5 || x < -2 || x > 5.5) return 99;
  let d = 99;
  for (let i = 1; i < BAR.length; i++) { const [ax, az] = BAR[i - 1], dx = BAR[i][0] - ax, dz = BAR[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return d;
}
export const HIDE = [[-4.3, -19.6], [-5.2, -20.8], [-5.0, -22.0]]; // the deer's last steps, behind the boulder
const HIDING = [-4.35, -21.7, .85, 1.35];         // that boulder
export const EXIT = ALONG(-10.6, -21.7);          // so far along the way the forest takes him back
export const AT = { elephant: ALONG(0, 6), tree: ALONG(-.6, -3), pond: ALONG(-1.6, -16.4) }; // the same measure for what lies on the way
export const PARROT = [[-14.6, 2.6, 4.9], [-3.3, 1.95, 8.5], [2.5, 1.7, .9], [-5.2, 2.2, -16.7]]; // branches for the parrot, along the way

// ---------- the cliff and the waterfall ----------
export const FALL = { x: 4.5, z: -25.7, top: 8.55, half: 1.65, foot: -24.05 }; // the lip, and the z where the water lands
const CLIFF = 9;
const cliffZ = x => -25.6 + (x > 4.2 ? .032 * (x - 4.2) ** 2 : 2.2 * smooth(4.2, -3, x) - 6.5 * smooth(-4.5, -11, x));
const cliffTop = x => CLIFF * smooth(-13.5, -6, x) * smooth(22, 13, x); // on both sides it runs out into the hills
const behind = (x, z) => cliffZ(x) - z;           // metres behind the foot of the cliff

// ---------- ground ----------
const between = (x, z, [ax, az], r) => Math.hypot(x - ax, z - az) - r;
// how far outside the open part a point lies; below 0 is inside
export function outside(x, z) {
  const way = onWay(x, z).far - (z < -17.5 && x < -3.5 ? 1.0 : 1.35);
  const bank = z > -16 && z < 15.5 ? Math.max(pathX(z) - x, x - riverX(z)) - .2 : 99;       // everything between path and river
  return Math.min(way, bank, between(x, z, ELEPHANT, 2.7), between(x, z, [-2.0, -4.2], 2.5), between(x, z, [-1.7, -17.7], 2.7), between(x, z, [-2.2, -19.8], 1.5));
}
export function groundH(x, z) {
  const s = shore(x, z), water = waterY(x, z), across = x > riverX(z) || z < -19;
  const o = across ? Math.max(0, Math.min(outside(x, z), s * .9)) : outside(x, z);
  const hills = smooth(.3, 9, o) * (.45 + 1.4 * (fbm(x * .07 + 5, z * .07, 8, 3) + .15) + 1.1 * smooth(5, 24, o));
  const flat = .06 * fbm(x * .6, z * .6, 2, 3) + .02 * noise(x * 2.3, z * 2.3, 6);
  const c = behind(x, z) - 1.15, notch = 1.1 * smooth(2.7, 1.6, Math.abs(x - FALL.x));   // the river has cut into the lip
  let base = Math.max(flat, 0) + hills;
  if (c > 0) base = lerp(base, Math.max(base, cliffTop(x) - notch + smooth(4, 16, c) * 1.4 * (fbm(x * .1, z * .1, 4, 2) + .4)), smooth(0, 2, c));
  if (s > 2.6) return base;
  const stones = .05 * noise(x * 1.9, z * 1.9, 7) + .03 * noise(x * 4.3, z * 4.3, 2), pool = smooth(-14, -18, z);
  let bed = s < 0 ? water - lerp(.60, 1.35, pool) * (1 - Math.exp(s * lerp(1.0, .75, pool))) + stones * Math.min(1, .3 - s) : water + s * .17 + stones * .5 * Math.min(1, s + .3);
  if (s < 0) bed = lerp(bed, Math.max(bed, water - .33 + stones * .6), smooth(1.5, .7, offBar(x, z)));
  return lerp(bed, base, smooth(.15, 2.4, s));
}
const onStone = (x, z, more = 0) => STEPS.some(([sx, sz, r]) => (x - sx) ** 2 + (z - sz) ** 2 < (r + more) ** 2);
export function floorAt(x, z) {
  let h = groundH(x, z);
  for (const [sx, sz, r, up] of STEPS) if ((x - sx) ** 2 + (z - sz) ** 2 < r * r) h = Math.max(h, waterY(sx, sz) + up); // to its very edge, see camp.world.js
  return h;
}
export const onWetStone = (x, z) => onStone(x, z);
export const inWater = (x, z) => shore(x, z) < .1 && !onStone(x, z);
const WADE = .16;                                  // everywhere else he goes in up to his ankles, no deeper
export function canStand(x, z) {
  if (onStone(x, z) || offBar(x, z) < .7) return true;
  return outside(x, z) < .8 && groundH(x, z) > waterY(x, z) - WADE && onWay(x, z).along > 1.2 && behind(x, z) < -.4;
}

// ---------- stones ----------
const mossy = (m, x, z, r, h, seed, o = {}) => boulder(m, [x, o.on ?? groundH(x, z), z], r, h, seed, o);
const ISLANDS = [[5.7, -8.4, .42, .42], [4.9, -13.2, .36, .34], [5.7, 1.4, .40, .36], [5.4, 9.4, .34, .32], [6.6, -22.9, .75, .85], [2.35, -23.4, .55, .5]];
// where the water breaks: x, z, radius (the shader has room for ten)
export const BREAKS = [...ISLANDS.map(([x, z, r]) => [x, z, r * .95]), ...STEPS.map(([x, z, r]) => [x, z, r])];
export const BLOCKS = [[HIDING[0], HIDING[1], HIDING[2] * .95], [STONE.x, STONE.z, .62], [PERCHES[0][0], PERCHES[0][2], .58], [PERCHES[1][0], PERCHES[1][2], .30], [PERCHES[2][0], PERCHES[2][2], .52], [PERCHES[3][0], PERCHES[3][2], .34], [PERCHES[4][0], PERCHES[4][2], .52], [-6.9, -17.2, .8], [2.75, 2.9, .5]];

// The face of the cliff, seen from the pond: ledges and hollows, leaning back a little. v runs from its foot, 0, to its edge, 1.
function face(x, v) {
  const y = lerp(-1.3, cliffTop(x) + .35, v), up = Math.max(0, y) / CLIFF, d = Math.abs(x - FALL.x);
  // layers of unequal thickness, some worn back to nothing, and cracks from top to bottom
  const layer = (y + 1.9 * noise(x * .11, y * .10, 3) + .55 * noise(x * .45, y * .3, 9)) / (1.25 + .55 * noise(x * .06, 2, 5)), ledge = layer - Math.floor(layer), worn = clamp(.35 + 1.3 * noise(x * .21, Math.floor(layer) * 1.7, 12));
  const crack = smooth(.80, 1, 1 - Math.abs(noise(x * .42 + .3 * noise(y * .5, x * .2, 6), y * .05, 14) * 1.6)), hollow = 1.25 * smooth(3.2, 1.4, d) * smooth(7.6, 5.6, y) * smooth(-1.5, .8, y);
  const out = .95 * fbm(x * .30, y * .34, 5, 4) + .62 * worn * smooth(0, .7, ledge) * smooth(1, .86, ledge) - .55 * crack + .24 * noise(x * 1.5, y * 1.9, 8) + .11 * noise(x * 3.6, y * 4.2, 1);
  const notch = smooth(2.4, 1.65, d) * smooth(CLIFF - 1.0, CLIFF - .2, y);
  return [x + .25 * noise(y * .8, x * .4, 4), y - notch * .75, cliffZ(x) + .55 - 1.75 * up ** 1.3 + out - hollow - .3 * notch];
}
function buildStones() {
  const m = new Mesh(), R = rng(57);
  STEPS.forEach(([x, z, r, up], i) => flatStone(m, [x, waterY(x, z) + up, z], r, i * 1.7 + 3, up + 1.0));
  m.patch(132, 46, (u, v) => face(lerp(-13, 21.5, u), v), (u, v) => [u * 60, v * 20]);
  // broken rock at the foot of the cliff, on both sides of the pond
  for (let i = 0; i < 46; i++) {
    const x = -7 + 27 * R(), z = cliffZ(x) + .4 + 1.5 * R(), r = .28 + .75 * R() * R();
    if (Math.abs(x - FALL.x) < 2.2 || outside(x, z) < r * .6) continue;
    mossy(m, x, z, r, r * (.8 + .7 * R()), i * 2.7, { sides: 14, rows: 5, on: Math.max(groundH(x, z), waterY(x, z) - .25) });
  }
  mossy(m, HIDING[0], HIDING[1], HIDING[2], HIDING[3], 4.4);
  mossy(m, -6.9, -17.2, .85, .95, 8.1);
  mossy(m, 2.75, 2.9, .60, .34, 6.1);
  // the rocks where the monkey sits are worn flat on top
  for (const i of [0, 2, 4]) { const [x, h, z] = PERCHES[i]; mossy(m, x, z, .62, h + .30, 11.3 + i * 3, { flat: h - .01 }); }
  for (const [x, z, r, h] of ISLANDS) mossy(m, x, z, r * 1.3, h + .12, x * 3 + z, { on: waterY(x, z) - .16, sides: 16, rows: 6, flat: h - .10 });
  // stones along both banks
  for (let i = 0; i < 70; i++) {
    const z = -14 + 38 * R(), side = R() < .62 ? 1 : -1, x = riverX(z) + side * (riverHalf(z) + .1 + 1.3 * R() * R()), r = .12 + .34 * R() * R();
    if (side < 0 && r > .2 && Math.abs(z - 5.5) < 3) continue; // free water where he fills his pot
    mossy(m, x, z, r, r * (.6 + .5 * R()), i * 2.9, { sides: 11, rows: 4 });
  }
  for (let i = 0; i < 26; i++) {
    const a = .6 + 2.5 * R() + (R() < .5 ? Math.PI * 1.15 : 0), d = POND.r + .1 + .9 * R(), x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d, r = .12 + .30 * R() * R();
    if (behind(x, z) > -.6 || Math.abs(shore(x, z)) > 1.6) continue;
    mossy(m, x, z, r, r * (.6 + .5 * R()), i * 3.7, { sides: 11, rows: 4 });
  }
  return m;
}

// ---------- wood ----------
function buildWood() {
  const m = new Mesh(), R = rng(83);
  const limb = (from, to, r0, r1, sag, seed, n = 12) => tube(m, Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [lerp(from[0], to[0], t) + .10 * noise(t * 3, seed), lerp(from[1], to[1], t) + sag * Math.sin(t * Math.PI) + .05 * noise(t * 4, seed + 4), lerp(from[2], to[2], t) + .10 * noise(t * 3, seed + 8), h => lerp(r0, r1, t) * (1 + .14 * noise(Math.cos(h) * 1.5, Math.sin(h) * 1.5, t * 6 + seed))]; }), 9, 1);
  // the monkey's branch: from the big tree out over the path
  const [bx, by, bz] = BRANCH, [tx, tz] = TREE, reach = 1.28, tip = [lerp(tx, bx, reach), by + .08, lerp(tz, bz, reach)];
  limb([tx, by - .75, tz], tip, .15, .030, .12, 3, 16);
  limb([lerp(tx, bx, .62), by - .08, lerp(tz, bz, .62)], [bx - .2, by + 1.1, bz - 1.3], .05, .014, 0, 7, 8);
  limb([lerp(tx, bx, .8), by - .02, lerp(tz, bz, .8)], [bx + .5, by + .9, bz + 1.1], .045, .012, 0, 9, 8);
  // a stump, and a dead tree that leans: two more seats for him
  for (const [i, lean] of [[1, .12], [3, -.16]]) {
    const [x, h, z] = PERCHES[i], g = groundH(x, z);
    tube(m, Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [x + lean * (t - 1), g - .15 + (h + .13) * t, z + .04 * noise(t * 3, i), a => (t === 1 ? .12 : .20 + .16 * Math.exp(-t * 6)) * (1 + .14 * noise(Math.cos(a) * 1.6, Math.sin(a) * 1.6, t * 3 + i))]; }), 12, 1);
    tube(m, [[x, g + h - .035, z, .17], [x, g + h - .015, z, .10], [x, g + h - .012, z, .01]], 12, 1);
  }
  // branches for the parrot, each on a thin dead tree beside the way
  for (const [i, [x, y, z]] of PARROT.entries()) {
    const side = i === 2 ? 1 : -1, px = x + side * .55, g = groundH(px, z - .15);
    limb([px, g - .2, z - .15], [px + side * .25, g + y + .75, z - .25], .075, .03, 0, 20 + i);
    limb([px + side * .12, g + y - .28, z - .2], [x - side * .22, groundH(x, z) + y - .02, z + .02], .035, .014, .05, 26 + i, 7);
  }
  // roots that hold the banks together
  for (let i = 0; i < 26; i++) {
    const z0 = -13 + 34 * R(), s = R() < .8 ? 1 : -1, pts = [];
    if (s < 0 && Math.abs(z0 - 5.5) < 3.5) continue;
    let z = z0;
    for (let k = 0; k <= 9; k++) { const t = k / 9; z += .32 * (R() - .5); const x = riverX(z) + s * (riverHalf(z) + lerp(1.9, -.1, t)); pts.push([x, groundH(x, z) + .05 - .05 * t * t, z, .055 * (1 - .7 * t)]); }
    tube(m, pts, 6, 1);
  }
  // and roots that hang down the cliff
  for (let i = 0; i < 22; i++) {
    const x0 = R() < .55 ? -5 + 7 * R() : 7 + 9 * R(), pts = [], r = .02 + .04 * R() * R(), end = .25 + .5 * R();
    let x = x0;
    for (let k = 0; k <= 16; k++) { const t = k / 16, p = face(x += .10 * noise(k * .5, i, 3), lerp(.985, end, t)); pts.push([p[0], p[1], p[2] + .05 + r, r * (1 - .6 * t)]); }
    tube(m, pts, 5, 1);
  }
  return m;
}

// ---------- plants and trees ----------
// Leafy shoots on the monkey's branch, on both sides of him. They are apart from the wood because they shake when he does. Seen from the branch under him.
export function makeTwig() {
  const m = new Mesh(), R = rng(41), dx = BRANCH[0] - TREE[0], dz = BRANCH[2] - TREE[1], l = Math.hypot(dx, dz), ax = dx / l, az = dz / l;
  for (const [far, many, down] of [[-.78, 9, .30], [-.50, 7, .22], [.42, 8, .26], [.66, 9, .30]]) for (let i = 0; i < many; i++) {
    const w = R() * 6.28, s = far + .16 * (R() - .5), dir = [Math.cos(w) * .8 + ax * Math.sign(far) * .5, -.35 - .6 * R(), Math.sin(w) * .8 + az * Math.sign(far) * .5], n = Math.hypot(...dir), size = .26 + .12 * R();
    card(m, [ax * s, .21 * s - .01 - down * R() * .5, az * s], dir.map(v => v / n), [.3 * (R() - .5), 1, .3 * (R() - .5)], size, size * .8, PICTURES.small[R() * 2 | 0], .14, [.2 * (R() - .5), .92, .2 * (R() - .5)]);
  }
  return m;
}

// A low branch full of mangoes over the first heap, from the big tree. Apart from the baked wood; measured from the place of the heap.
export function makeMangoBranch() { // wood, leaves, and where its mangoes hang
  const wood = new Mesh(), leaf = new Mesh(), R = rng(67), twigs = [], hangs = [], [hx, hz] = MANGOES[1], g = groundH(hx, hz), x0 = TREE[0] - hx, z0 = TREE[1] - hz;
  const limb = (pts, r0, r1, w) => { const line = Array.from({ length: 15 }, (_, i) => { const t = i / 14 * (pts.length - 1), k = Math.min(pts.length - 2, t | 0), f = smooth(0, 1, t - k); return [...[0, 1, 2].map(c => lerp(pts[k][c], pts[k + 1][c], f) + .05 * noise(i * .5, w + c * 3)), lerp(r0, r1, i / 14)]; }); tube(wood, line, 8, 1, [1.4, .7]); return line; };
  const main = limb([[x0 + .1, 1.75, z0 + .25], [x0 * .55, 2.12, z0 * .55], [.02, 2.16, .05], [.42, 1.98, .80]], .115, .016, 5), side = limb([[x0 * .42, 2.14, z0 * .42], [-.62, 2.20, -.30], [-1.05, 2.05, .25]], .040, .012, 13), more = limb([[.0, 2.16, -.05], [.50, 2.22, -.35], [.95, 2.10, -.45]], .036, .012, 23);
  for (const [line, from] of [[main, 6], [side, 4], [more, 3]]) for (let i = from; i < 15; i++) for (let k = 0; k < 2; k++) {
    const [x, y, z] = line[i], a = R() * 6.28, l = .16 + .22 * R(), end = [x + Math.cos(a) * l, y + .12 * (R() - .5), z + Math.sin(a) * l];
    tube(wood, [[x, y, z, .009], [...end, .004]], 5, 1);
    twigs.push([[x, y, z], end]);
    if (hangs.length < 14 && R() < .75 && hangs.every(h => Math.hypot(h[0] - end[0], h[2] - end[2]) > .13)) { const down = .20 + .16 * R(); hangs.push([end[0], end[1] - down - .125, end[2], R() * 6]); tube(wood, [[...end, .0045], [end[0], end[1] - down, end[2], .0035]], 4, 1); }
  }
  for (const [a, b] of twigs) for (let k = 0; k < 2; k++) { // long leaves that hang
    const t = .3 + .7 * R(), at = [0, 1, 2].map(i => lerp(a[i], b[i], t)), w = R() * 6.28, dir = [Math.cos(w) * .75, -.55 - .4 * R(), Math.sin(w) * .75], l = Math.hypot(...dir), size = .24 + .12 * R();
    card(leaf, at, dir.map(v => v / l), [.3 * (R() - .5), 1, .3 * (R() - .5)], size, size * .80, PICTURES.jamun[R() * 2 | 0], .14, [.2 * (R() - .5), .92, .2 * (R() - .5)], 2, { foot: .45 + .4 * R(), tip: .65 + .35 * R(), dice: R() });
  }
  for (const m of [wood, leaf]) for (let i = 1; i < m.p.length; i += 3) m.p[i] += g;
  for (const h of hangs) h[1] += g;
  return { wood, leaf, hangs };
}

export const TREES = FOREST.slice(0, 3); // the forest trees of world.js, without the last one, the peepal of the temple
export const GROUND = { x0: -36, z0: -40, size: 74, n: 190, bake: 400 };
export const POSTS = [], postFlame = () => [0, 0, 0];         // no lamps here, but the light-baking tool asks for them
export const LAMP = [STONE.x + 2, groundH(STONE.x + 2, STONE.z + 2) + 1, STONE.z + 2];

export function buildWorld() {
  const R = rng(2207), trees = [[], [], [], []], trunks = [];
  const free = (x, z, d) => trunks.every(t => Math.hypot(t[0] - x, t[1] - z) > d + t[2]);
  const put = (k, x, z, s, a) => {
    trees[k].push([x, groundH(x, z) - .1, z, s, a, (R() - .5) * .06]);
    trunks.push([x, z, k === 0 ? 1.3 * s : k === 1 ? .6 * s : .2]);
  };
  // planted by hand: the monkey's tree, and giants that frame the way and the view of the waterfall
  put(0, ...TREE, 1.12, .9);
  put(0, -11.4, 3.4, 1.05, 2.1); put(1, -17.2, 12.6, 1.0, 4.4); put(0, -7.2, 16.4, 1.0, 1.2); put(1, -6.6, 8.2, .95, 5.5); put(0, -6.4, 1.6, 1.0, 3.3); put(1, -4.6, 10.9, .9, .6);
  put(0, 7.6, 18.6, 1.0, 5.1); put(1, -5.2, -9.4, 1.0, 2.7); put(0, -7.6, -13.4, 1.08, 4.0); put(1, -9.9, -17.2, .95, .3); put(0, 14.2, -13.0, 1.05, 1.9); put(1, 14.8, -5.8, .95, 3.6); put(0, 18.0, 2.4, 1.0, .2);
  put(1, -.6, -30.6, .85, 1.0); put(0, 9.6, -31.4, .9, 2.0); put(1, -4.6, -29.6, .8, 4.1); put(1, 13.6, -30.0, .9, 5.0); put(0, .8, -34.6, 1.0, .7);
  put(0, -13.4, -19.2, 1.0, 2.9); put(1, -11.8, -26.6, .95, 1.4); put(0, -17.4, -21.4, 1.05, 4.6); put(1, -16.2, -28.0, 1.0, .5); put(0, -20.6, -18.2, 1.0, 1.7); put(1, -20.4, -30.2, 1.1, 3.1); put(0, -14.2, -32.2, 1.1, 5.2); put(1, -9.4, -30.6, .9, 2.2);
  // the far side of the bend, towards the sun: far enough away, or low enough, to leave the light on the path alone
  put(1, 9.4, 13.2, .95, 2.4); put(1, 3.2, 28.6, .80, 1.3); put(1, 8.2, 25.6, .82, 4.2); put(1, 12.6, 21.8, .90, .2); put(1, 16.4, 17.2, .95, 5.4); put(1, -2.4, 30.4, .80, 3.7); put(1, 6.0, 31.6, .85, 2.2); put(0, 15.4, 27.4, .95, 1.8); put(0, 21.6, 22.0, 1.0, 4.9); put(0, 25.0, 12.4, 1.05, .9); put(1, 11.2, 30.6, .9, 5.9); put(1, 20.4, 9.6, .95, 3.0);
  // the sun must reach these points, so nothing may stand in its way
  const l = Math.hypot(SUN[0], SUN[2]), sx = SUN[0] / l, sz = SUN[2] / l;
  const inTheSun = (x, z, px, pz, wide) => { const dx = x - px, dz = z - pz, t = dx * sx + dz * sz; return t > 0 && t < 37 && Math.abs(dx * sz - dz * sx) < wide; };
  const lit = (x, z) => inTheSun(x, z, 3.8, -24.5, 5.4) || inTheSun(x, z, 1.0, -18.5, 2.8) || inTheSun(x, z, -2.2, -16, 1.3) || inTheSun(x, z, -2.4, 5.6, 4.6) || inTheSun(x, z, -.4, -4, 1.7) || inTheSun(x, z, .4, 11, 1.6) || inTheSun(x, z, -12, 9, 1.6) || inTheSun(x, z, -15.5, 6.6, 1.8);
  const wall = (x, z) => behind(x, z) > -1.2 && behind(x, z) < 4.5 && cliffTop(x) > 1;
  for (let i = 0, t = 0; i < 88 && t < 7000; t++) {
    const x = -34 + 68 * R(), z = -37 + 70 * R(), k = R() < .42 ? 0 : 1;
    if (outside(x, z) < 1.9 || shore(x, z) < 2.4 || wall(x, z) || !free(x, z, k ? 1.7 : 2.6) || lit(x, z)) continue;
    put(k, x, z, .8 + .4 * R(), R() * 6.28);
    i++;
  }
  for (let i = 0, t = 0; i < 100 && t < 7000; t++) {
    const x = -27 + 47 * R(), z = -33 + 56 * R();
    if (outside(x, z) < 1.1 || shore(x, z) < 1.6 || wall(x, z) || !free(x, z, .7) || inTheSun(x, z, 4.5, -24.5, 1.8) || inTheSun(x, z, -2.4, 5.6, 1.0)) continue;
    if (HIDE.some(([a, b]) => Math.hypot(x - a, z - b) < 1.2)) continue;
    put(2, x, z, .6 + .7 * R(), R() * 6.28);
    i++;
  }

  // undergrowth; each kind asks how much it likes a spot, from 0 to 1
  const inst = { fern: [], broad: [], tuft: [], leaf: [], pebble: [], creeper: [] };
  const bare = [[...ELEPHANT, 2.0], [3.5, 5.6, 1.5], [...STONE_FEET, 1.0], ...MANGOES.map(([x, z]) => [x, z, .5]), ...PERCHES.map(([x, , z]) => [x, z, .8]), [HIDING[0], HIDING[1], 1.0], ...HIDE.map(p => [...p, .5])];
  const clear = (x, z) => bare.every(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 > r * r);
  const scatter = (list, n, box, likes) => {
    for (let i = 0, t = 0; i < n && t < n * 40; t++) {
      const x = box[0] + (box[1] - box[0]) * R(), z = box[2] + (box[3] - box[2]) * R();
      if (behind(x, z) > -.5 && cliffTop(x) > 1) continue;
      const q = likes(x, z, shore(x, z), outside(x, z), onWay(x, z).far);
      if (q <= 0 || R() > q) continue;
      list.push([x, groundH(x, z) - .02, z, q, R() * 6.28, R()]);
      i++;
    }
  };
  const wide = [-26, 22, -31, 24], close = [-20, 14, -27, 20];
  scatter(inst.fern, 860, wide, (x, z, s, o, w) => s < .45 || w < 1.2 || !clear(x, z) || (o < .1 && s > 1.6) ? 0 : clamp(.25 + noise(x * .35, z * .35, 3) * .9 + .45 * smooth(0, 1.6, o) + .5 * smooth(2.2, .8, s) * (x > riverX(z) ? 1 : .25)));
  scatter(inst.broad, 460, wide, (x, z, s, o) => s < .6 || o < .3 || !clear(x, z) ? 0 : clamp(.18 - noise(x * .35, z * .35, 3)));
  scatter(inst.tuft, 5000, close, (x, z, s, o, w) => s < .30 || !clear(x, z) ? 0 : clamp(.34 + noise(x * .55, z * .55, 77) * 1.2) * smooth(.35, 1.5, w) * smooth(9, 4, w) + .4 * smooth(1.6, .5, s) * smooth(.8, 1.6, w));
  scatter(inst.leaf, 1500, close, (x, z, s, o, w) => s < .6 ? 0 : .30 + .6 * smooth(3, 0, w));
  // round pebbles in the water and along its edge
  for (let i = 0, t = 0; i < 1500 && t < 60000; t++) {
    const z = -17 + 34 * R(), x = R() < .22 ? POND.x - POND.r - 1 + 6 * R() : riverX(z) + (R() - .5) * 2 * (riverHalf(z) + 1.3), s = shore(x, z);
    if (R() > smooth(1.2, .1, s) * (.55 + .5 * noise(x * .8, z * .8, 21)) || onStone(x, z)) continue;
    const size = .028 + .085 * R() ** 2.6;
    inst.pebble.push([x, groundH(x, z) + size * .12, z, size, R() * 6.28, R()]);
    i++;
  }
  // green on the wet rock: ferns on the ledges, creepers hanging from them; none where the water falls
  for (let i = 0, t = 0; i < 95 && t < 3000; t++) {
    const x = -7 + 24 * R(), v = .16 + .82 * R(), d = Math.abs(x - FALL.x), p = face(x, v), below = face(x, v - .03);
    if (d < 1.9 || p[1] < waterY(x, p[2]) + .4 || p[2] > below[2] + .02) continue; // only where the rock steps back
    if (i % 3 === 0) inst.creeper.push([p[0], p[1] + .05, p[2] + .06, .7 + .9 * R(), .4 * (R() - .5), R()]);
    else inst.fern.push([p[0], p[1] - .06, p[2] - .02, 1, R() * 6.28, R()]);
    i++;
  }
  for (let i = 0; i < 30; i++) { const x = -6 + 23 * R(), p = face(x, .985); if (Math.abs(x - FALL.x) > 1.7) inst.creeper.push([p[0], p[1] + .1, p[2] + .08, .9 + 1.0 * R(), .4 * (R() - .5), R()]); }

  // creepers slung between the giants
  const liana = new Mesh();
  [[-11.4, 9, 3.4, -6.4, 8, 1.6, 2.8], [-7.2, 9, 16.4, -4.6, 7.5, 10.9, 2.8], [-4.0, 8.5, -4.3, -5.2, 8, -9.4, 2.4], [-7.6, 9, -13.4, -9.9, 8, -17.2, 2.6], [14.2, 9, -13, 14.8, 8, -5.8, 2.6]].forEach((c, i) => {
    for (let j = 0; j < 2; j++) tube(liana, Array.from({ length: 23 }, (_, k) => { const t = k / 22, s = 4 * t * (1 - t); return [lerp(c[0], c[3], t) + .3 * noise(k * .3, i, j) + j * .3, lerp(c[1], c[4], t) - s * (c[6] + j * 1.1), lerp(c[2], c[5], t) + .3 * noise(k * .3, i + 9, j), .022 + .014 * j]; }), 5, 1);
  });
  return { stone: buildStones(), roots: buildWood(), liana, trees, trunks, inst };
}
const STONE_FEET = [STONE.x, STONE.z];
export const buildGround = () => makeGround(GROUND, groundH);

// The water: a ribbon along the river and across the pond, a little wider than the water itself, so that the ground cuts its edge.
// Beside the usual lists it has `flow`: for each corner the depth, metres along the river, metres across it, and speed.
export function buildRiver() {
  const m = new Mesh(), flow = [], N = 16, step = .4;
  let along = 0, last = null, rows = 0;
  for (let z = -26.2; z <= 32; z += step, rows++) {
    const x = riverX(z), lean = riverLean(z), l = Math.hypot(1, lean), pond = smooth(-14, -17.5, z), half = lerp(riverHalf(z) * 1.35, POND.r + 1.1, pond);
    if (last) along += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    for (let i = 0; i <= N; i++) {
      const c = (i / N * 2 - 1) * half, px = x + c / l, pz = z - lean / l * c, y = waterY(px, pz);
      m.p.push(px, y, pz);
      m.n.push(0, 1, 0);
      m.uv.push(i / N, along);
      flow.push(y - groundH(px, pz), along, c, lerp(2.1 / riverHalf(z) * (1 - .55 * Math.min(1, Math.abs(c) / riverHalf(z)) ** 2), .32, pond));
    }
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, r = q + N + 1; m.i.push(q, r, q + 1, q + 1, r, r + 1); }
  return { ...m, flow };
}
