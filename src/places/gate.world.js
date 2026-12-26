// The courtyard behind the palace gate, at night and in the middle of a war: walls, towers, gate, paving and rubble.
// Every shape and position is made here from numbers. No drawing code in this file, because "npm run bake -- gate" reads it too.
// x is to the right as he looks at the gate, the gate is in the north (-z), y up; all in metres.
import { Mesh, box, turn, boulder, noise, fbm, smooth, clamp, lerp, rng, makeGround } from '../world.js';

export const SUN = [.42, .60, .68];               // the moon, behind him: it only just finds the wall
export const ARENA = { x: 12.4, z: 8.4 };         // half the width and half the depth of the place where one can fight
export const WALL = { z: -9.6, high: 5.6, thick: .75 };
export const GATE = { half: 1.75, spring: 2.9, top: 4.75, z: -9.75 }; // the opening: half its width, where the arch begins, its tip, and where the doors stand
export const TOWER = { x: 3.35, half: 1.15, high: 7.2 };
export const BREACH = [[-11.4, -8.9], [11.4, -8.9]];   // where the wall has fallen: the demons come through here
export const PYRE = [9.3, 1.6];                   // a burning heap of beams: the light of this place
export const LAMP = [PYRE[0], 1.75, PYRE[1]];
export const POSTS = [[-3.3, -7.25], [3.3, -7.25]]; // fire bowls on both sides of the gate
export const BOWL = 1.18;
export const postFlame = ([x, z]) => [x, BOWL + .22, z];
export const CHARIOT = [-8.3, 2.9, 2.3];          // x, z, turn
export const BANNERS = [[-5.4, -8.45, 1.75, .06], [5.3, -8.4, 1.45, -.07], [-10.9, 5.6, 2.4, .16], [10.8, -4.6, .75, -.14]]; // x, z, turn, how far it leans
export const START = [.4, 5.4];

// ---------- ground ----------
export const GROUND = { x0: -21, z0: -21, size: 42, n: 96, bake: 256 };
const outside = (x, z) => Math.max(Math.abs(x) - ARENA.x - .5, Math.abs(z) - ARENA.z - .6);
export function groundH(x, z) {
  const o = outside(x, z);
  return -.022 + smooth(0, 2.5, o) * (.10 + .35 * fbm(x * .23, z * .23, 3, 3)) + (.006 + .014 * smooth(0, 1, o)) * fbm(x * .9, z * .9, 5, 2);
}
export const FLOOR = .015;
export const floorAt = (x, z) => outside(x, z) < 0 ? FLOOR : Math.max(groundH(x, z), -.04);
export const canStand = (x, z) => Math.abs(x) < ARENA.x && z < ARENA.z && z > -8.3 + .9 * smooth(8.2, 10, Math.abs(x)) && !(Math.abs(x) < 2.2 && z < -8.9);
export const PATH = { swing: 0, start: 0, bend: 0, grow: [0, 1] };
export const buildGround = () => makeGround(GROUND, groundH);
export const TREES = [];

// round things nobody can walk through: x, z, radius
export const BLOCKS = [[...PYRE, 1.35], ...POSTS.map(p => [...p, .42]), [CHARIOT[0], CHARIOT[1], 1.25], [CHARIOT[0] + 1.35, CHARIOT[1] - .55, .55], [CHARIOT[0] - 1.1, CHARIOT[1] + .6, .8], [-TOWER.x, -8.8, 1.0], [TOWER.x, -8.8, 1.0], [-9.2, -6.6, .62], [9.0, -7.1, .55]];

// ---------- masonry ----------
// Rows of blocks between two x values. `high(x)` is how far up the wall still stands there.
function courses(m, R, x0, x1, z, thick, high, { row = .56, long = 1.15 } = {}) {
  for (let j = 0; j * row < WALL.high - .01; j++) {
    const y = j * row, shift = (j % 2 ? .5 : 0) * long;
    for (let x = x0 - shift; x < x1 - .05;) {
      const l = long * (.82 + .36 * R()), a = Math.max(x, x0), b = Math.min(x + l, x1);
      x += l;
      if (b - a < .12) continue;
      const mid = (a + b) / 2, loose = high(mid) - y;
      if (loose < row * (.35 + .5 * R())) continue;
      const edge = loose < row * 2.2 && high(mid) < WALL.high - .2, out = (R() - .5) * (edge ? .10 : .035);
      box(m, [mid, y + row / 2, z + out], [(b - a) / 2 - .002, row / 2 - .001, thick / 2], [0, edge ? (R() - .5) * .14 : 0, edge ? (R() - .5) * .06 : 0], { ds: .42, seed: j * 7.3 + mid, tile: .9, wear: edge ? .8 : .42, round: .008, skip: z < WALL.z + .5 && !edge ? [1] : [] });
    }
  }
}
const merlon = (m, x, y, z, w = .24) => { box(m, [x, y + .24, z], [w, .24, .19], [0, 0, 0], { ds: .3, seed: x }); box(m, [x, y + .55, z], [w * .72, .10, .17], [0, 0, 0], { ds: .3, seed: x + 2 }); box(m, [x, y + .70, z], [w * .36, .07, .15], [0, 0, 0], { ds: .3, seed: x + 4 }); };

function tower(m, R, side) {
  const { x, half, high } = TOWER, z = WALL.z + .35;
  for (let j = 0; j * .6 < high - .01; j++) {
    const y = j * .6 + .3, h = half * (1.06 - .06 * y / high), cut = j % 2 ? .34 : -.30;
    // each course is two blocks, with the joint a little to one side and then to the other
    box(m, [side * x - h / 2 + cut / 2, y, z], [(h + cut) / 2 - .002, .299, h], [0, 0, 0], { wear: .4, round: .008, ds: .4, seed: j * 3.1 + side, tile: .9, skip: [1] });
    box(m, [side * x + h / 2 + cut / 2, y, z], [(h - cut) / 2 - .002, .299, h], [0, 0, 0], { wear: .4, round: .008, ds: .4, seed: j * 5.7 - side, tile: .9, skip: [1] });
  }
  for (const [y, out, h] of [[.18, .16, .18], [2.95, .10, .10], [high + .02, .20, .12], [high + .22, .12, .09]]) box(m, [side * x, y, z], [half + out, h, half + out], [0, 0, 0], { ds: .3, seed: y, row: y > 2 && y < 3 ? 3 : 0 });
  // the little pavilion on top: four pillars, a roof and a dome
  const top = high + .30;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) turn(m, [[.12, top, 0], [.10, top + .1, 0], [.085, top + .25, 8], [.085, top + .95, 8], [.13, top + 1.05, 0]], [side * x + a * .72, 0, z + b * .72], 10);
  box(m, [side * x, top + 1.13, z], [1.10, .07, 1.10], [0, 0, 0], { ds: .3, seed: 8 });
  turn(m, [[.86, top + 1.20, 0], [.92, top + 1.34, 0], [.90, top + 1.55, 0], [.74, top + 1.82, 0], [.44, top + 2.06, 0], [.14, top + 2.20, 0], [.07, top + 2.34, 0], [.10, top + 2.42, 0], [.02, top + 2.62, 0]], [side * x, 0, z], 20, { ds: .3 });
}
export const archAt = x => GATE.spring + (GATE.top - GATE.spring) * Math.max(0, 1 - Math.abs(x) / GATE.half) ** .58;
function portal(m) {
  const front = WALL.z + .62, back = WALL.z - .5, half = TOWER.x - TOWER.half + .06, top = 6.35, W = GATE.half;
  // the face above the arch, and the two strips beside it
  m.patch(28, 7, (u, v) => { const x = lerp(-W, W, u), a = archAt(x); return [x, lerp(a, top, v), front]; }, (u, v) => [u * 4.2 / .9, v * 3], 0);
  for (const s of [-1, 1]) m.patch(3, 14, (u, v) => { const x = s < 0 ? lerp(-half, -W, u) : lerp(W, half, u); return [x, lerp(-.1, top, v), front]; }, (u, v) => [u, v * 7], 0);
  // the inside of the arch
  const line = [...Array.from({ length: 6 }, (_, i) => [-W, lerp(-.1, GATE.spring, i / 6)]), ...Array.from({ length: 25 }, (_, i) => { const x = lerp(-W, W, i / 24); return [x, archAt(x)]; }), ...Array.from({ length: 6 }, (_, i) => [W, lerp(GATE.spring, -.1, (i + 1) / 6)])];
  m.patch(line.length - 1, 4, (u, v) => { const [x, y] = line[Math.round(u * (line.length - 1))]; return [x, y, lerp(front, back, v)]; }, (u, v) => [u * 14, v * 1.2], 0, true);
  // a raised band that follows the arch, one step in front of the face
  const outer = line.map(([x, y]) => { const k = y > GATE.spring - .01 ? .24 : 0, a = Math.atan2(y - GATE.spring + .9, x); return y > GATE.spring - .01 ? [x + Math.cos(a) * .24, y + Math.sin(a) * k] : [x + Math.sign(x) * .24, y]; });
  m.patch(line.length - 1, 2, (u, v) => { const i = Math.round(u * (line.length - 1)), [x, y] = line[i], [p, q] = outer[i]; return [lerp(x, p, v), lerp(y, q, v), front + .09 - .03 * v]; }, (u, v) => [u * 30, v], 3);
  m.patch(line.length - 1, 1, (u, v) => { const [x, y] = line[Math.round(u * (line.length - 1))]; return [x, y, lerp(front, front + .09, v)]; }, (u, v) => [u * 14, v * .1], 0, false);
  m.patch(line.length - 1, 1, (u, v) => { const [x, y] = outer[Math.round(u * (line.length - 1))]; return [x, y, lerp(front + .06, front, v)]; }, (u, v) => [u * 14, v * .1], 0, false);
  box(m, [0, top + .10, WALL.z + .35], [half + .02, .11, .55], [0, 0, 0], { ds: .3, seed: 3, row: 2 });
  for (let i = 0; i < 6; i++) merlon(m, lerp(-1.75, 1.75, i / 5), top + .20, WALL.z + .45);
}

// ---------- the two doors ----------
// Heavy planks with iron bands. They stand in the closed gate; gate.js lets them fall. `side` -1 is the left one.
export const DOOR = { thick: .13 };
function door(side) {
  const m = new Mesh(), n = 5, w = GATE.half / n, z = GATE.z;
  for (let i = 0; i < n; i++) {
    const x = side * (w * (i + .5)), high = Math.min(archAt(x - w * .45), archAt(x + w * .45)) - .03;
    box(m, [x, high / 2 - .02, z], [w / 2 - .001, high / 2, DOOR.thick / 2], [0, 0, 0], { ds: .35, seed: i * 2.7 + side, wear: .12, round: .004, skip: [1] });
  }
  { const a = side < 0 ? -GATE.half + .03 : .01, b = side < 0 ? -.01 : GATE.half - .03; m.patch(8, 10, (u, v) => { const x = lerp(a, b, u); return [x, lerp(.02, archAt(x) - .06, v), z - DOOR.thick * .2]; }, (u, v) => [u, v * 3], 1); } // no light through the cracks
  for (const y of [.55, 1.45, 2.35, 3.15]) {
    const reach = side < 0 ? [-GATE.half + .10, -.06] : [.06, GATE.half - .10];
    box(m, [(reach[0] + reach[1]) / 2, y, z + DOOR.thick / 2 + .012], [(reach[1] - reach[0]) / 2, .075, .018], [0, 0, 0], { ds: .3, seed: y, wear: .1, skip: [1] });
    for (let i = 0; i < 5; i++) boulder(m, [lerp(reach[0], reach[1], (i + .5) / 5), y - .035, z + DOOR.thick / 2 + .025], .045, .07, i + y, { sides: 6, rows: 3 });
  }
  return m;
}

// ---------- everything together ----------
const crumbling = side => x => { const a = side * x; return a < 8.1 ? WALL.high : a < 9.9 ? lerp(WALL.high, .9, smooth(8.1, 9.9, a) + .16 * noise(x * 2.1, 4)) : a < 12.8 ? .15 : lerp(1.2, 4.6, smooth(12.8, 14.6, a)); };
export function buildWorld() {
  const stone = new Mesh(), R = rng(613);
  for (const side of [-1, 1]) {
    const inner = TOWER.x + TOWER.half - .05;
    courses(stone, R, side < 0 ? -17 : inner, side < 0 ? -inner : 17, WALL.z, WALL.thick, crumbling(side));
    for (let i = 0; i < 6; i++) { const x = side * (inner + .45 + i * .62); if (Math.abs(x) < 8.0) merlon(stone, x, WALL.high, WALL.z + .12); }
    // the heart of the wall, a little behind the blocks, so that no joint lets the light through
    stone.patch(16, 8, (u, v) => { const x = side * lerp(inner, 9.6, u); return [x, lerp(0, Math.max(.1, crumbling(side)(x) - .75), v), WALL.z + WALL.thick / 2 - .10]; }, (u, v) => [u * 6, v * 5], 0, side < 0);
    tower(stone, R, side);
    // what fell down: blocks on both sides of the gap
    for (let i = 0; i < 46; i++) {
      const near = R() < .5, x = side * (near ? 8.2 + 1.9 * R() : 12.3 + 1.7 * R()), z = WALL.z + .2 + (near ? 2.6 : 2.2) * (R() - .32), s = .16 + .30 * R() * R() + (i < 9 ? .12 : 0), heap = Math.max(0, .75 - .32 * Math.hypot(Math.abs(x) - (near ? 9.1 : 13.2), z - WALL.z));
      box(stone, [x, s * .55 + heap * R(), z], [s * (1 + .8 * R()), s * .62, s * .8], [(R() - .5) * .9, R() * 3, (R() - .5) * .9], { ds: .5, seed: i * 1.9 + side, tile: .9 });
    }
    for (const [x, z, s] of [[-9.2, -6.6, .52], [9.0, -7.1, .46]]) if (Math.sign(x) === side) box(stone, [x, s * .5, z], [s * 1.15, s * .62, s * .85], [.18, 1.1 * side, .12], { ds: .3, seed: x, tile: .9 });
    // a stand for the fire bowl
    const [px, pz] = POSTS[side < 0 ? 0 : 1];
    turn(stone, [[.36, -.05, 4], [.36, .12, 4], [.26, .18, 0], [.13, .30, 0], [.11, .72, 8], [.15, .84, 0], [.12, .90, 0], [.30, 1.0, 0], [.42, BOWL, 0], [.40, BOWL + .04, 0], [.30, BOWL - .02, 0], [.02, BOWL - .06, 0]], [px, 0, pz], 18, { ds: .2, wear: .3 });
  }
  portal(stone);

  // the floor: large slabs, worn, some cracked and tilted
  const roots = new Mesh(), Q = rng(227);
  for (let z = -ARENA.z - .9; z < ARENA.z + .9;) {
    const deep = 1.05 + .5 * Q();
    for (let x = -ARENA.x - .9 - Q(); x < ARENA.x + .9;) {
      const wide = 1.1 + .9 * Q(), broken = Q() < .16, cx = x + wide / 2, cz = z + deep / 2, edge = Math.max(Math.abs(cx) - ARENA.x, Math.abs(cz) - ARENA.z);
      x += wide;
      if (edge > -.6 && Q() < .3 + edge) continue;
      const lay = (a, b, w, d, k) => box(roots, [a, -.105 - .008 * Q(), b], [w / 2 - .012, .115, d / 2 - .012], [(Q() - .5) * k, (Q() - .5) * k * .6, (Q() - .5) * k], { ds: .62, seed: a * 3 + b, wear: .35, tile: .8, skip: [5, 4].filter(() => false) });
      if (broken) { const t = .35 + .3 * Q(); lay(x - wide + wide * t / 2, cz, wide * t, deep, .035); lay(x - wide * (1 - t) / 2, cz, wide * (1 - t), deep, .05); } else lay(cx, cz, wide, deep, .012);
    }
    z += deep;
  }
  const doors = [door(-1), door(1)], liana = new Mesh();
  for (const d of doors) { const b = liana.count; for (const k of ['p', 'n', 'uv', 'k']) for (const v of d[k]) liana[k].push(v); for (const i of d.i) liana.i.push(i + b); }
  return { stone, roots, liana, doors, trees: [], trunks: [] };
}
