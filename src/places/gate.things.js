// The burning heap in the courtyard: beams of a fallen roof, thrown over one another. Nothing here is baked.
import { Mesh, tube, noise, rng } from '../world.js';
import { PYRE } from './gate.world.js';

export function heap() {
  const m = new Mesh(), R = rng(64), [x, z] = PYRE;
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + R(), out = .55 + .75 * R(), long = 1.3 + 1.1 * R(), up = .10 + .055 * i, tip = R() < .5 ? .35 + .9 * R() : .1, r = .065 + .05 * R(), bx = x + Math.cos(a) * out, bz = z + Math.sin(a) * out, w = a + Math.PI + (R() - .5) * 1.5;
    tube(m, Array.from({ length: 6 }, (_, k) => { const t = k / 5; return [bx + Math.cos(w) * long * t, up * (1 - t) + (up + tip) * t + .02 * noise(t * 4, i), bz + Math.sin(w) * long * t, r * (1 + .15 * noise(t * 5, i * 3))]; }), 7, 1);
  }
  return m;
}
