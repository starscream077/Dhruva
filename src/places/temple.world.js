// What the storm adds to the temple of world.js: where things are, and the shapes of a neem branch, a turmeric plant and a bandage.
// Nothing here is baked, so it can be changed freely.
import { Mesh, tube, card, noise, lerp, rng, groundH, PLATFORM, LEAVES as PICTURES } from '../world.js';

export const START = 24.6;                       // z on the path where he comes out of the forest with her
export const REST = [.15, 1.25, Math.PI - .15];  // where she lies: x, z, turn. Her head is towards the lamp
export const SEAT = { x: -1.02, z: -1.62, at: [.10, 2.05, 1.5] }; // where he sits with her, and what he looks at
export const POT = [1.55, 2.78], SPOUT = [1.95, 4.02, 3.36];      // an old pot, and rain that runs from the broken roof
export const NEEM = { trunk: [-7.4, 6.4], from: [-7.18, 2.95, 6.62], turn: -.2, up: .16, down: -.60 }; // `from`: where the bough leaves the trunk
export const boughTip = roll => { const long = 1.95, out = Math.cos(roll) * long; return [NEEM.from[0] + out * Math.cos(NEEM.turn), NEEM.from[1] + Math.sin(roll) * long + .1, NEEM.from[2] - out * Math.sin(NEEM.turn)]; };
export const TURMERIC = [5.46, -1.45];

// [x0, z0, x1, z1, height]: dry places. The front right corner of the hall has fallen, so it rains in there.
export const ROOFS = [[-3.98, -3.1, 2.35, 3.33, 4.1], [2.35, -3.1, 3.98, 1.3, 4.1], [-3.1, -9, 3.1, -2.5, 12]];
export const EAVES = (() => {
  const R = rng(52), list = [], edge = (x0, z0, x1, z1, n, keep) => { for (let i = 0; i < n; i++) { const t = (i + R()) / n; list.push([lerp(x0, x1, t), 4.02 + .03 * R(), lerp(z0, z1, t) + .03 * (R() - .5), keep, R() * .3]); } };
  edge(-3.95, 3.37, 2.3, 3.37, 44, PLATFORM);
  edge(-4.01, -2.6, -4.01, 3.3, 24, PLATFORM);
  edge(4.01, -2.6, 4.01, 1.2, 14, PLATFORM);
  edge(2.4, 1.4, 3.9, 1.15, 12, PLATFORM);
  for (let i = 0; i < 16; i++) list.push([SPOUT[0] + .035 * (R() - .5), SPOUT[1], SPOUT[2] + .035 * (R() - .5), PLATFORM, 1]);
  return list;
})();

// A bough of the neem, along +x from the trunk, with drooping leaves. Turned around its foot it comes down to him.
export function makeBough() {
  const m = new Mesh(), leaf = new Mesh(), R = rng(88), line = [], twigs = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; line.push([2.35 * t, .22 * Math.sin(t * 2.4) + .03 * noise(t * 5, 2), .12 * noise(t * 3, 7), .045 * (1 - .78 * t)]); }
  tube(m, line, 7, 1);
  for (let i = 0; i < 11; i++) {
    const t = .30 + .066 * i, [x, y, z] = line[Math.round(t * 12)], side = i % 2 ? 1 : -1, long = .34 + .24 * R(), end = [x + long * .8, y - .10 - .12 * R(), z + side * long * .75];
    tube(m, [[x, y, z, .014], [lerp(x, end[0], .5), lerp(y, end[1], .5) + .04, lerp(z, end[2], .5), .010], [...end, .005]], 5, 1);
    twigs.push([[x, y, z], end]);
  }
  twigs.push([line[10].slice(0, 3), line[12].slice(0, 3)]);
  for (const [a, b] of twigs) for (let k = 0; k < 7; k++) {
    const t = .15 + .85 * (k + R()) / 7, at = [0, 1, 2].map(i => lerp(a[i], b[i], t)), w = R() * 6.28, dir = [Math.cos(w) * .75 + .35, -.55 - .5 * R(), Math.sin(w) * .75], l = Math.hypot(...dir), size = .30 + .14 * R();
    card(leaf, at, dir.map(v => v / l), [.3 * (R() - .5), 1, .3 * (R() - .5)], size, size * .82, PICTURES.small[R() * 2 | 0], .16, [.2 * (R() - .5), .92, .2 * (R() - .5)]);
  }
  return { wood: m, leaf };
}
// a handful of its leaves
export function makeSprig(seed = 4) {
  const m = new Mesh(), R = rng(seed);
  for (let i = 0; i < 7; i++) { const a = R() * 6.28, dir = [Math.cos(a) * .7, .35 + .5 * R(), Math.sin(a) * .7], l = Math.hypot(...dir); card(m, [0, 0, 0], dir.map(v => v / l), [0, 1, 0], .20 + .08 * R(), .17, PICTURES.small[i % 2], .10, [0, 1, 0]); }
  return m;
}
// turmeric: long leaves that stand up from the ground
export function makeTurmeric(seed = 12) {
  const m = new Mesh(), R = rng(seed);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + R(), out = .10 + .22 * R(), lean = .16 + .34 * R(), dir = [Math.cos(a) * lean, 1, Math.sin(a) * lean], l = Math.hypot(...dir), long = .52 + .30 * R();
    card(m, [Math.cos(a) * out * .5, -.02, Math.sin(a) * out * .5], dir.map(v => v / l), [Math.cos(a + 1.3), .15, Math.sin(a + 1.3)], long, long * .26, PICTURES.broad[(R() * 4) | 0], -.05 - .22 * R(), [Math.cos(a) * .45, .8, Math.sin(a) * .45], 4);
  }
  return m;
}
// A band of silk wound around her leg, in the space of the model `deer_rest` after it has been turned (see MODELS in temple.storm.js).
export const LEG = [[-.098, .046, .336], [-.018, .036, .438]];
export const LYING = { neck: [-.06, .28, .25], gaze: 1.03, eyes: [[-.012, .502, .368], [.040, .502, .262]], leg: LEG }; // where things are on that model, for createLyingDeer
export function makeBandage() {
  const m = new Mesh(), [a, b] = LEG, turns = 6.4, n = 150, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), u = d.map(v => v / l);
  const flat = Math.hypot(u[0], u[2]), side = [u[2] / flat, 0, -u[0] / flat], up = [side[1] * u[2] - side[2] * u[1], side[2] * u[0] - side[0] * u[2], side[0] * u[1] - side[1] * u[0]].map(v => -v);
  for (let i = 0; i <= n; i++) { // four corners across the band: its edge lies on the turn before, like tiles
    const t = i / n, w = t * turns * 6.283, out = [0, 1, 2].map(k => side[k] * Math.cos(w) + up[k] * Math.sin(w)), thick = .0262 + .0035 * Math.sin(t * 3.14) + .0010 * noise(t * 34, 2);
    for (let j = 0; j < 4; j++) {
      const across = j / 3, r = thick + .0032 * across + (j === 3 ? -.0026 : 0) + .0006 * noise(t * 60, j), along = t * l + (across - .4) * .023 + .0012 * noise(t * 22, 7);
      m.p.push(...[0, 1, 2].map(k => a[k] + u[k] * along + out[k] * r));
      m.n.push(...[0, 1, 2].map(k => out[k] * .93 + u[k] * (j === 3 ? .75 : -.22)));
      m.uv.push(across, t * 8);
      m.k.push(0);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const q = i * 4 + j, r = q + 4; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return m;
}
// a splint of dry wood, to carry a flame on its end (at x = .13)
export function makeSplint() { const m = new Mesh(); tube(m, [[-.16, 0, 0, .007], [-.05, .004, .002, .0075], [.06, -.002, .001, .006], [.13, .003, 0, .004]], 5, 1); return m; }
// a knobbly root of turmeric
export function makeRhizome() {
  const m = new Mesh(), finger = (a, b, r) => tube(m, Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + .006 * noise(t * 6, 3), lerp(a[2], b[2], t), r * (.35 + .75 * Math.sin(Math.PI * Math.min(1, t * .9 + .07)) ** .6) * (1 + .10 * Math.sin(t * 28))]; }), 8, 0);
  finger([-.08, 0, 0], [.08, .01, .01], .022);
  finger([-.01, 0, 0], [.03, .012, .075], .015);
  finger([.02, 0, 0], [.055, .015, -.065], .014);
  return m;
}
