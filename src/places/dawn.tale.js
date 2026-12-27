// Story mode at dawn on the hill (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// He wakes, sees who has stayed with him, and walks down. The player bows.
import * as W from './hill.world.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  east: [[2.8, -25.6], [30, 23, -34], 5],               // the first light on the peaks
  clouds: [[-1.4, -26], [-52, 27, -46], 5],             // over the sea of cloud, and the thin smoke far away
  valley: [[.6, -21.8], [-6, 17, 5], 5],                // back over the forest he came from
};
const SMOKE = [-52, W.TOP.y + 5, -46];

export function createTale({ state, down }) {
  let t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });

  return function next() {
    const s = state();
    t = s.tale;
    if (s.film || s.step === 'wakes' || s.step === 'sees') return null; // his eyes are led; there is nothing to do yet
    if (s.step === 'goes') return s.gone && !t.east ? look('east') : null;
    if (s.step === 'smoke') return !s.word ? null : !t.clouds ? look('clouds') : { id: 'bows', face: SMOKE, yours: 'bow' };
    if (s.step !== 'down') return null;
    if (!t.valley) return look('valley');
    const [x, z] = W.wayPoint(W.LONG - down - .8, [0, 0]);
    return { id: 'walks down', at: [x, z], near: .4 };
  };
}
