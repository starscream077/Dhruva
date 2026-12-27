// Story mode on the hill (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// He climbs, looks around, finds the star that never moves, sits down and breathes: too quickly at first, like everybody. The player bows.
import * as W from './hill.world.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  sky: [[-.1, 24.3], [-3, 12, 6], 5],                   // the first stars, between the leaves
  moon: [[6.4, 3.0], [22, 17.6, 10], 5],                // the moon over the sea of cloud
  west: [[-2.6, -25.4], [-30, 22, -30], 5],             // at the top: the peaks on one side
  east: [[2.8, -25.6], [30, 23, -34], 5],               // and on the other
};
const ON_WAY = { sky: 7, moon: 36 };                    // metres along the way at which the first two come
const PIECE = 5;                                        // metres: he always sees the way one or two such pieces ahead
const HASTY = 1.1;                                      // seconds: his first two breaths are far too quick

export function createTale({ state, eye, quiet, lasts, use }) {
  let s, t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });
  const star = [0, 0, 0], toStar = () => { star[0] = eye.x + W.POLE[0] * 40; star[1] = eye.y + W.POLE[1] * 40; star[2] = eye.z + W.POLE[2] * 40; return star; };

  return function next() {
    s = state();
    t = s.tale;
    if (s.film) return null;
    if (s.step === 'climb') {
      for (const name in ON_WAY) if (!t[name] && s.along > ON_WAY[name] && s.along < ON_WAY[name] + 14) return look(name);
      const leg = Math.min(W.LONG, (Math.floor(s.along / PIECE) + 2) * PIECE), [x, z] = W.wayPoint(leg, [0, 0]);
      return { id: 'climbs to ' + leg.toFixed(0), at: [x, z], near: .6 };
    }
    if (s.step === 'top') {
      if (!s.told || !quiet()) return null;
      for (const name of ['west', 'east']) if (!t[name]) return look(name);
      return { id: 'finds the star', at: [0, -24.7], near: .6, face: toStar(), stay: 60 };
    }
    if (s.step === 'found') return s.word ? { id: 'bows', face: toStar(), yours: 'bow' } : { id: 'watches the sky', face: toStar(), stay: 60 };
    if (s.step === 'bowed') return s.seated ? { id: 'sits down', thing: use.sit } : null;
    return s.step === 'breathe' ? { id: 'breathes', here: true, thing: use.breath, does: breathes } : null;
  };

  function breathes(dt, hands) {
    if (s.phase === 'in') hands.hold(s.inFor < (s.breaths === 0 && s.hurried < 2 ? HASTY : lasts + .25));
    else hands.hold(s.phase === 'rest' && s.rested > .9);
  }
}
