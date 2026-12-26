// The hill: a path beside a small stream, up out of the wet forest and the mist, to a bare top with snow peaks to the north and cloud below.
// Every shape and position is made here from numbers. No drawing code in this file, because "npm run bake -- hill" reads it too.
// x is to the right as he climbs, north is -z, y up; all in metres.
import { Mesh, boulder, tube, noise, fbm, smooth, clamp, lerp, rng, makeGround, LEAVES as PICTURES, TREES as FOREST } from '../world.js';

// The moon stands in the east, behind his right shoulder. One day the sun will rise in the same place.
export const SUN = [.80, .40, .38];
export const POLE = [0, .45399, -.89101];         // the star that never moves: 27 degrees above the northern horizon

// ---------- the shape of the hill ----------
const RISE = .413, FOOT = 31;                     // how steep it is, and the z where it is 0 m high
export const TOP = { x: 0, z: -25.2, y: 22.6, r: 5.6 };
export const PATH = { swing: 6.6, start: 24.5, bend: .215, grow: [-1e4, -9e3], end: -16.5 }; // the shaders read these too, through uPath
export const pathX = z => PATH.swing * Math.sin((z - PATH.start) * PATH.bend) * smooth(-23, -13, z);
const slope = z => RISE * (FOOT - z);
// without path, stream and stones: a ridge that falls away on both sides and behind the top
function ridge(x, z) {
  const up = z > -15 ? slope(z) : lerp(slope(-15), TOP.y, smooth(-15, -21.5, z)), side = Math.max(0, Math.abs(x) - 11);
  const back = Math.max(0, -z - 30.2);
  return up - .052 * side ** 1.75 * smooth(28, 6, z) - 1.0 * back * smooth(0, 3.5, back) - .014 * back ** 2;
}

// ---------- the stream ----------
export const WATER = { level: RISE * FOOT - .42, slope: -RISE }; // height at z = 0, and how much it changes for every metre to the south
export const waterY = z => WATER.level + WATER.slope * z;
export const SPRING = -13.2;                      // where it comes out of the rock
export const streamX = z => 1.1 * Math.sin(z * .19 + 1.2) + .5 * Math.sin(z * .47);
export const streamHalf = z => (.62 + .16 * noise(z * .5, 3)) * smooth(SPRING - .4, SPRING + 1.6, z) + .001;
const streamLean = z => (streamX(z + .2) - streamX(z - .2)) / .4;
// metres from the water's edge: below 0 is in the water
export const shore = (x, z) => z < SPRING ? 99 : Math.abs(x - streamX(z)) / Math.hypot(1, streamLean(z)) - streamHalf(z);

// ---------- the way ----------
const WAY = Array.from({ length: 100 }, (_, i) => { const z = lerp(FOOT - 1, TOP.z + 1.5, i / 99); return [pathX(z), z]; });
const LENGTHS = WAY.map(([x, z], i) => i ? Math.hypot(x - WAY[i - 1][0], z - WAY[i - 1][1]) : 0);
export const WAY_AT = LENGTHS.reduce((list, l) => [...list, (list.at(-1) ?? 0) + l], []); // metres from the start for each point
const near = { far: 0, along: 0 };
export function onWay(x, z) { // the nearest point of the way: { far: metres to it, along: metres from the start }
  near.far = 99;
  for (let i = 1; i < WAY.length; i++) {
    const [ax, az] = WAY[i - 1];
    if (Math.abs(az - z) > near.far + 1) continue;
    const dx = WAY[i][0] - ax, dz = WAY[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (LENGTHS[i] * LENGTHS[i])), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < near.far) { near.far = d; near.along = WAY_AT[i - 1] + LENGTHS[i] * t; }
  }
  return near;
}
export function wayPoint(along, out = [0, 0]) { // the point so many metres along the way
  let i = 1;
  while (i < WAY.length - 1 && WAY_AT[i] < along) i++;
  const t = clamp((along - WAY_AT[i - 1]) / LENGTHS[i]);
  out[0] = lerp(WAY[i - 1][0], WAY[i][0], t);
  out[1] = lerp(WAY[i - 1][1], WAY[i][1], t);
  return out;
}
export const LONG = WAY_AT.at(-1);

// ---------- places that matter ----------
const CROSSINGS = [24.5, 9.9, -4.7];              // z where path and stream meet
// flat stones in the stream: x, z, radius, height above the water
export const STEPS = CROSSINGS.flatMap((z, i) => { const s = i % 2 ? -1 : 1; return [-1, 0, 1].map(k => { const a = z + k * .52, x = pathX(a) * .55 + streamX(z) * .45 + s * k * .22; return [x, a, .40 + .05 * noise(i, k), .07]; }); });
// broad rocks across the path: x, z, radius, how high they stand above the path. They take a hop.
export const LEDGES = [[...onPath(17.0), 1.55, .33], [...onPath(1.6), 1.6, .34], [...onPath(-12.6), 1.6, .33]];
function onPath(z) { return [pathX(z), z]; }
export const SEAT = { x: .15, z: -27.3, r: .85, h: .34 };   // the flat rock on the top, where he sits
const FLANKS = LEDGES.flatMap(([x, z, r], i) => [[x - r - .75, z + .3, .95, 1.05, 3 + i], [x + r + .75, z - .2, .9, .95, 7 + i]]); // boulders on both sides, so that the way goes over the rock

// ---------- ground ----------
const open = (x, z) => Math.hypot((x - TOP.x) * .82, z - TOP.z) - TOP.r;   // metres outside the open top
export function outside(x, z) { return Math.min(onWay(x, z).far - 1.3, open(x, z)); } // how far outside the way and the top a point lies; below 0 is inside
export function groundH(x, z) {
  const o = outside(x, z), base = ridge(x, z), rough = smooth(.2, 5, o);
  const h = base + rough * (.25 + 1.5 * fbm(x * .11 + 4, z * .11, 6, 3) + .5 * fbm(x * .33, z * .33, 2, 2)) + .05 * fbm(x * .7, z * .7, 3, 3) + .015 * noise(x * 2.4, z * 2.4, 5);
  const s = shore(x, z);
  if (s > 2.2) return h;
  const water = waterY(z), stones = .05 * noise(x * 2.1, z * 2.1, 7) + .03 * noise(x * 4.7, z * 4.7, 2);
  const bed = s < 0 ? water - .15 * (1 - Math.exp(s * 3)) + stones * .5 : water + s * .22 + stones * .5;
  return lerp(bed, h, smooth(.12, 1.7, s));
}
const inside = (list, x, z, more = 0) => list.find(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + more) ** 2);
const ledgeTop = ([x, z, r, up]) => groundH(x, z + r * .8) + up;
const TOPS = LEDGES.map(ledgeTop);
export function floorAt(x, z) {
  let h = groundH(x, z);
  const step = inside(STEPS, x, z, -.03), i = LEDGES.findIndex(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r * .92) ** 2);
  if (step) h = Math.max(h, waterY(step[1]) + step[3]);
  if (i >= 0) h = Math.max(h, TOPS[i]);
  if ((x - SEAT.x) ** 2 + (z - SEAT.z) ** 2 < (SEAT.r * .9) ** 2) h = Math.max(h, groundH(SEAT.x, SEAT.z) + SEAT.h);
  return h;
}
export const onRock = (x, z) => !!inside(STEPS, x, z) || !!inside(LEDGES, x, z, -.1) || (x - SEAT.x) ** 2 + (z - SEAT.z) ** 2 < SEAT.r ** 2;
export const inWater = (x, z) => shore(x, z) < .05 && !inside(STEPS, x, z);
export const canStand = (x, z) => outside(x, z) < .15 && onWay(x, z).along > .4 && z > TOP.z - 4.6;

// ---------- stones ----------
// on a slope a rock has to stand as deep as the ground on its lower side
const mossy = (m, x, z, r, h, seed, o = {}) => { const low = o.on ?? Math.min(groundH(x, z), groundH(x, z + r * .8)) - .04, lift = o.on === undefined ? groundH(x, z) - low : 0; boulder(m, [x, low, z], r, h + lift * .8, seed, o.flat && o.on === undefined ? { ...o, flat: o.flat + lift } : o); };
export const BREAKS = [...STEPS.map(([x, z, r]) => [x, z, r])]; // where the water breaks: x, z, radius
export const BLOCKS = [...FLANKS.map(([x, z, r]) => [x, z, r * .92])];
function buildStones() {
  const m = new Mesh(), R = rng(271);
  STEPS.forEach(([x, z, r, up], i) => mossy(m, x, z, r * 1.12, .62, i * 3.7 + 2, { on: waterY(z) - .33, flat: .33 + up - .01, sides: 18, rows: 7 }));
  LEDGES.forEach(([x, z, r], i) => mossy(m, x, z, r * 1.06, 1.35, 21 + i * 5, { on: TOPS[i] - .95, flat: .94, sides: 30, rows: 9 }));
  FLANKS.forEach(([x, z, r, h, seed]) => mossy(m, x, z, r, h, seed * 2.3));
  mossy(m, SEAT.x, SEAT.z, SEAT.r * 1.05, SEAT.h + .30, 44.2, { flat: SEAT.h - .01, sides: 26, rows: 8 });
  // the rock the water comes out of
  mossy(m, streamX(SPRING) - .75, SPRING - .55, 1.05, 1.15, 31.7); mossy(m, streamX(SPRING) + .85, SPRING - .40, .85, .85, 35.1); mossy(m, streamX(SPRING) + .05, SPRING - 1.1, 1.0, 1.0, 38.4);
  // stones along the stream
  for (let i = 0; i < 120; i++) {
    const z = lerp(SPRING, 34, R()), side = R() < .5 ? -1 : 1, x = streamX(z) + side * (streamHalf(z) + .05 + 1.0 * R() * R()), r = .10 + .30 * R() * R();
    if (onWay(x, z).far < 1.3 && r > .16) continue;
    mossy(m, x, z, r, r * (.7 + .6 * R()), i * 2.9, { sides: 10, rows: 4 });
  }
  // the bones of the hill, more of them the higher he comes
  for (let i = 0, t = 0; i < 105 && t < 3000; t++) {
    const z = 30 - 62 * R() ** .8, x = (R() - .5) * 46, r = .28 + 1.35 * R() ** 3, o = outside(x, z);
    if (o < r * .95 + .1 || shore(x, z) < r + .3) continue;
    mossy(m, x, z, r, r * (.65 + .8 * R()), i * 3.3 + 1, { sides: r > .8 ? 20 : 12, rows: r > .8 ? 7 : 5 });
    i++;
  }
  // a few low rocks at the edge of the top, black against the cloud
  for (const [x, z, r, h] of [[-5.6, -28.6, .95, .75], [5.9, -28.2, .8, .62], [-3.9, -30.2, .7, .45], [3.7, -30.4, .85, .5], [-6.3, -24.9, 1.45, 2.05], [6.9, -23.8, .9, .8]]) mossy(m, x, z, r, h, x * 3 + 60);
  return m;
}

// ---------- wood: roots across the path, and a dead pine at the edge ----------
function buildWood() {
  const m = new Mesh(), R = rng(93);
  for (let i = 0; i < 15; i++) {
    const z0 = 29 - 24 * R(), side = R() < .5 ? -1 : 1, pts = []; let x = pathX(z0) + side * 1.9, z = z0;
    for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push([x, groundH(x, z) + .035 - .09 * t ** 3 - .06 * (k === 0), z, .045 * (1 - .7 * t)]); x -= side * (.22 + .08 * R()); z += .20 * (R() - .5); }
    tube(m, pts, 6, 1);
  }
  const [bx, bz] = [-7.4, -27.0], g = groundH(bx, bz), line = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [bx + .9 * t * t, g - .2 + 3.6 * t, bz + .35 * t, h => .13 * (1 - .78 * t) * (1 + .14 * noise(Math.cos(h) * 1.5, Math.sin(h) * 1.5, t * 6))]; });
  tube(m, line, 9, 1);
  for (let i = 0; i < 9; i++) { const t = .35 + .062 * i, [x, y, z] = line[Math.round(t * 12)], a = i * 2.4, l = .95 - .07 * i; tube(m, [[x, y, z, .03], [x + Math.cos(a) * l * .5, y + .05, z + Math.sin(a) * l * .5, .018], [x + Math.cos(a) * l, y - .06, z + Math.sin(a) * l, .006]], 5, 1); }
  return m;
}

// ---------- plants and trees ----------
// Himalayan pine: straight, with short limbs in tiers that hang a little, and long needles. The fern's picture serves as its sprays.
const PINE = { h: 9.5, r: .17, tile: 1, bare: .24, limbs: 28, twigs: 3, reach: 2.7, cards: 3, card: .95, leaves: PICTURES.fern, buttress: .15, lean: .05, sides: 9, rise: [-.18, .75], top: .16 };
export const TREES = [FOREST[0], FOREST[1], FOREST[2], PINE];
export const GROUND = { x0: -52, z0: -57, size: 104, n: 220, bake: 420 };
export const POSTS = [], postFlame = () => [0, 0, 0];   // no lamps here, but the light-baking tool asks for them
export const LAMP = [0, -90, 0];

export function buildWorld() {
  const R = rng(3307), trees = [[], [], [], []], trunks = [];
  const free = (x, z, d) => trunks.every(t => Math.hypot(t[0] - x, t[1] - z) > d + t[2]);
  const put = (k, x, z, s, a) => {
    trees[k].push([x, groundH(x, z) - .12, z, s, a, (R() - .5) * .06]);
    trunks.push([x, z, k === 0 ? 1.3 * s : k === 1 ? .6 * s : k === 3 ? .35 * s : .2]);
  };
  // the moon must reach these points
  const l = Math.hypot(SUN[0], SUN[2]), sx = SUN[0] / l, sz = SUN[2] / l;
  const inTheMoon = (x, z, px, pz, wide) => { const dx = x - px, dz = z - pz, t = dx * sx + dz * sz; return t > 0 && t < 26 && Math.abs(dx * sz - dz * sx) < wide; };
  const lit = (x, z) => inTheMoon(x, z, pathX(20), 20, 1.8) || inTheMoon(x, z, pathX(9.5), 9.5, 2.6) || inTheMoon(x, z, pathX(1), 1, 2.2) || inTheMoon(x, z, pathX(-6), -6, 2.6);
  // the forest he comes out of: dense at the foot, thinner with every metre
  put(0, -4.6, 33.4, 1.0, .5); put(1, 5.2, 31.6, 1.0, 2.0); put(0, 7.6, 25.2, .95, 4.1); put(1, -6.4, 26.6, .95, 1.2); put(0, 0.6, 37.6, 1.05, 3.0);
  for (let i = 0, t = 0; i < 34 && t < 4000; t++) {
    const x = -34 + 68 * R(), z = 44 - 32 * R() ** .8, k = R() < .4 ? 0 : 1;
    if (outside(x, z) < 1.9 || shore(x, z) < 1.8 || !free(x, z, k ? 1.7 : 2.6) || lit(x, z) || R() < smooth(20, 12, z)) continue;
    put(k, x, z, .75 + .35 * R(), R() * 6.28);
    i++;
  }
  // pines take over, and grow smaller towards the top. None stands in front of the north
  for (let i = 0, t = 0; i < 58 && t < 6000; t++) {
    const z = 26 - 52 * R(), x = (R() - .5) * 52, o = outside(x, z), high = smooth(22, -22, z);
    if (o < 1.5 + 2.4 * high || shore(x, z) < 1.3 || !free(x, z, 1.5) || lit(x, z) || (z < -13 && Math.abs(x) < 10.5) || R() < .35 * high) continue;
    put(3, x, z, lerp(1.05, .50, high) * (.75 + .5 * R()), R() * 6.28);
    i++;
  }
  put(3, 8.6, -21.4, .46, 1.0); put(3, -9.4, -22.8, .52, 4.0); put(3, 10.4, -25.6, .40, 2.2);
  for (let i = 0, t = 0; i < 32 && t < 4000; t++) {
    const x = -22 + 44 * R(), z = 34 - 34 * R();
    if (outside(x, z) < 1.7 || shore(x, z) < .8 || !free(x, z, .7) || lit(x, z) || LEDGES.some(([a, b]) => Math.hypot(x - a, z - b) < 4)) continue;
    put(2, x, z, .45 + .55 * R(), R() * 6.28);
    i++;
  }

  // undergrowth: ferns below, long grass above
  const inst = { fern: [], broad: [], tuft: [], leaf: [], pebble: [] };
  const clear = (x, z) => !inside(LEDGES, x, z, .1) && !inside(STEPS, x, z, .1) && Math.hypot(x - SEAT.x, z - SEAT.z) > SEAT.r + .15;
  const scatter = (list, n, box, likes) => {
    for (let i = 0, t = 0; i < n && t < n * 40; t++) {
      const x = box[0] + (box[1] - box[0]) * R(), z = box[2] + (box[3] - box[2]) * R(), q = likes(x, z, shore(x, z), outside(x, z), onWay(x, z).far);
      if (q <= 0 || R() > q || !clear(x, z)) continue;
      list.push([x, groundH(x, z) - .02, z, q, R() * 6.28, R()]);
      i++;
    }
  };
  scatter(inst.fern, 520, [-20, 20, -10, 38], (x, z, s, o, w) => s < .4 || w < 1.1 ? 0 : clamp(.2 + noise(x * .35, z * .35, 3) * .9 + .5 * smooth(1.8, .6, s)) * smooth(-10, 16, z));
  scatter(inst.broad, 200, [-20, 20, -6, 38], (x, z, s, o, w) => s < .5 || w < 1.5 ? 0 : clamp(.18 - noise(x * .35, z * .35, 3)) * smooth(-6, 16, z));
  scatter(inst.tuft, 9500, [-15, 15, -31.5, 34], (x, z, s, o, w) => Math.abs(x - pathX(z)) > 8.5 && z > -18 ? 0 : s < .22 ? 0 : clamp(.55 + noise(x * .4, z * .4, 77) * .7 + .4 * smooth(6, -16, z)) * Math.max(smooth(.45, 1.2, w), z < -20 ? .55 + .45 * smooth(1.0, 2.4, Math.hypot(x - SEAT.x, z - SEAT.z)) : 0) * smooth(10, 4, o));
  scatter(inst.leaf, 700, [-14, 14, 2, 34], (x, z, s, o, w) => s < .4 ? 0 : (.30 + .6 * smooth(3, 0, w)) * smooth(2, 16, z));
  for (let i = 0, t = 0; i < 1100 && t < 50000; t++) {
    const z = lerp(SPRING, 32, R()), x = streamX(z) + (R() - .5) * 2 * (streamHalf(z) + .8), s = shore(x, z);
    if (R() > smooth(.8, .05, s) * (.6 + .5 * noise(x * .8, z * .8, 21)) || inside(STEPS, x, z)) continue;
    const size = .024 + .075 * R() ** 2.6;
    inst.pebble.push([x, groundH(x, z) + size * .12, z, size, R() * 6.28, R()]);
    i++;
  }
  return { stone: buildStones(), roots: buildWood(), liana: new Mesh(), trees, trunks, inst };
}
export const buildGround = () => makeGround(GROUND, groundH);

// The water: a ribbon down the hill. Beside the usual lists it has `flow`: for each corner the depth, metres along the stream, metres across it, and speed.
export function buildStream() {
  const m = new Mesh(), flow = [], N = 8, step = .28;
  let along = 0, last = null, rows = 0;
  for (let z = SPRING - .1; z <= 38; z += step, rows++) {
    const x = streamX(z), lean = streamLean(z), l = Math.hypot(1, lean), half = streamHalf(z) * 1.3 + .08;
    if (last) along += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    for (let i = 0; i <= N; i++) {
      const c = (i / N * 2 - 1) * half, px = x + c / l, pz = z - lean / l * c, y = waterY(pz);
      m.p.push(px, y, pz);
      m.n.push(0, 1, 0);
      m.uv.push(i / N, along);
      flow.push(y - groundH(px, pz), along, c, 1.9 + 2.6 * smooth(-.15, .45, noise(along * .55, 4))); // it tumbles, then runs, then tumbles
    }
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, r = q + N + 1; m.i.push(q, r, q + 1, q + 1, r, r + 1); }
  return { ...m, flow };
}

// ---------- the snow peaks ----------
// Far away, so they are drawn around the eye like the sky: `p` is a direction with a height, in units of their distance.
// The highest summit stands right under the star.
// [direction from north, how far back, height, width]
const SUMMITS = [[-.01, .50, .300, .30], [.17, .62, .205, .20], [-.20, .60, .190, .22], [.40, .48, .215, .24], [.62, .66, .165, .22], [-.44, .52, .235, .26], [-.68, .64, .180, .24], [.86, .50, .185, .26], [-.93, .50, .200, .28], [1.12, .62, .150, .26], [-1.20, .60, .160, .28], [1.38, .52, .130, .26], [-1.45, .54, .130, .26]];
export function buildPeaks(across = 380, deep = 60) {
  const m = new Mesh(), WIDE = 1.75;             // radians to each side of north
  const fold = (x, y, s) => 1 - Math.abs(noise(x, y, s)) * 2; // a sharp crest where the noise passes zero
  const high = (a, d) => {
    let h = 0;
    for (const [i, [a0, d0, up, wide]] of SUMMITS.entries()) { // pyramids with a few sharp ridges running down from the top
      const dx = a - a0 + .030 * noise(a * 9, d * 6, i), dy = (d - d0) * .62 + .030 * noise(a * 8, d * 7, i + 20), r = Math.hypot(dx, dy), w = Math.atan2(dy, dx);
      if (r > wide * 1.5) continue;
      const ridges = 1 + .22 * Math.cos(w * 3 + i * 1.7) + .13 * Math.cos(w * 5 + i * 2.9) + .10 * noise(w * 2.2, r * 9, i + 40);
      h = Math.max(h, up * (1 - (r / (wide * ridges)) ** .86));
    }
    let s = 0, k = .5, f = 1;
    let x = a * 10, y = d * 9;
    for (let i = 0; i < 5; i++) { const r = Math.max(0, fold(x * f, y * f, i + 2)); s += k * r * r; [x, y] = [x * .80 - y * .60 + 3.1, x * .60 + y * .80 + 1.7]; f *= 1.95; k *= .50; } // turned a little each time, or one would see the squares of the noise
    return (Math.max(h, 0) * (.84 + .28 * s) + .030 * s * smooth(0, .3, d) + .012 * s + .010) * smooth(WIDE, WIDE - .35, Math.abs(a)) - .018;
  };
  for (let j = 0; j <= deep; j++) for (let i = 0; i <= across; i++) {
    const a = (i / across * 2 - 1) * WIDE, d = j / deep, R = 1 + d * .55, e = .0085, hx = high(a + e, d) - high(a - e, d), hd = high(a, Math.min(1, d + e * 2)) - high(a, Math.max(0, d - e * 2));
    m.p.push(Math.sin(a) * R, high(a, d), -Math.cos(a) * R);
    // slopes across and away, turned into the world
    const sx = -hx / (2 * e * R), sd = -hd / (4 * e * .55), l = Math.hypot(sx, 1, sd), nx = sx / l, ny = 1 / l, nd = sd / l;
    m.n.push(nx * Math.cos(a) + nd * Math.sin(a), ny, nx * Math.sin(a) - nd * Math.cos(a));
    m.uv.push(a, d);
    m.k.push(0);
  }
  for (let j = 0; j < deep; j++) for (let i = 0; i < across; i++) { const q = j * (across + 1) + i, r = q + across + 1; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return m;
}
