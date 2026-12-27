// Story mode on the second evening at the camp (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// From the rain on he is as alone as in normal play. The player presses Ask: nobody can do that for them.
import * as W from './camp.world.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  rock: [[2.2, -1.4], [3.9, .4, -3.4], 4.5],            // the mossy rock, and the stream behind it
  leaves: [[-.8, 2.7], [-6, 6.2, -4], 4.5],             // the last light in the leaves
  rain: [[-1.6, -2.2], [-7, .1, -6], 5],                // the first drops on the water
};
const [SX, SZ] = W.SNARE;

export function createTale({ state, deer, ground, quiet, use }) {
  let t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });

  return function next() {
    const s = state();
    t = s.tale;
    if (s.film) return null;

    // he is hungry
    if (!s.tied) {
      if (!t.rock) return look('rock');
      if (!t.leaves) return look('leaves');
      if (!s.scorned) { const [x, z] = W.YAMS[0]; return { id: 'finds the roots', at: [x + .5, z - 1.5], near: .4, face: [x, ground(x, z) + .1, z], stay: 9 }; }
      if (!quiet()) return null;
      return s.bent < 1 ? { id: 'bends the tree', thing: use.bend } : { id: 'ties the silk', thing: use.tie };
    }

    // the rain. He looks at it for a while, and then he creeps under his roof
    if (s.rain < 7) return null;
    if (!s.cried) return !t.rain && s.rain < 30 ? look('rain') : { id: 'waits for the rain to pass', thing: use.hide };

    // the cry
    const [x, y, z] = [deer.at.x, deer.at.y + .72, deer.at.z];
    if (s.asked < 0) {
      if (s.asks) return { id: 'asks her', at: [SX + 1.9, SZ + 1.5], near: .8, face: [x, y, z], yours: 'ask' };
      return { id: 'goes to her', at: [SX + 1.9, SZ + 1.5], near: .8, face: [x, y, z], stay: 99 };
    }
    if (!s.free) return use.untie.ready() ? { id: 'unties the silk', thing: use.untie } : null;
    return use.lift.ready() ? { id: 'lifts her up', thing: use.lift } : null;
  };
}
