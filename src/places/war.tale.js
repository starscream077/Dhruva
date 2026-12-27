// Story mode at the gate (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// He aims and shoots, and nobody can defeat him. His first breath goes wrong, as it does for everybody. The player asks for help.
import { createArcher } from '../archer.js';

// Where he stops, only because there is something to see: where he stands, what he looks at, seconds
const LOOKS = {
  gate: [[.4, 5.2], [0, 3.4, -9], 3],                   // the gate and its fires
  chariot: [[-2.2, 4.4], [-6, 1.2, 1], 3.5],            // what is left of a chariot, and the elephants behind it
  pyre: [[1.6, 4.2], [7, 1.4, .8], 3.5],                // the burning beams
  armies: [[.6, 5.0], [0, 2.4, 16], 3.5],               // the two armies in the smoke, once the first ones are gone
};
const BEFORE = { wait: ['gate', 'chariot', 'pyre'], first: ['armies'] }; // before the first wave, and after it
const FAR = 12, CLOSE = 5;                              // metres: he shoots at whoever is nearer than this; and if a friend is on the way, he waits for this
const QUICK = 1.8;                                      // in a fight he turns a little faster than usual
const EARLY = 1.1;                                      // seconds after which his first breath fails

export function createTale({ state, eye, looking, bow, demons, giant, due, breath }) {
  const shoots = createArcher({ eye, looking, bow });
  let s, t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], near: .5, face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });

  return function next() {
    s = state();
    t = s.tale;
    if (s.film || s.watch >= 0) return null;
    const left = s.step === 'wait' || s.step === 'first' && s.left <= 0 && s.stepTime > 2 ? BEFORE[s.step].find(name => !t[name]) : null;
    t.looks = !!left; // the next wave waits until he has seen it
    if (left) return look(left);
    if (s.step === 'wait' || s.step === 'first' || s.step === 'second') return { id: 'fights', here: true, does: fights };
    if (s.step === 'great') {
      if (s.asked) return { id: 'breathes', here: true, face: chest(), does: breathes };
      if (s.canAsk) return { id: 'asks the sky', here: true, face: chest(), yours: 'ask' };
      return { id: 'shoots at the great one', here: true, does: s.sage ? backsAway : shootsGreat };
    }
    if (s.step === 'wounded') return { id: 'three arrows', here: true, does: shootsGreat };
    return s.step === 'lord' && s.lastAt !== undefined && !t.reached ? { id: 'reaches for an arrow', here: true, does(dt, hands, time) { hands.hold(time > .8 && time < 1); if (time > 1.1) t.reached = true; } } : null;
  };
  function chest() { return [giant.at.x, 2.2, giant.at.z]; }

  // the nearest of them, however far away: his eyes follow whoever comes out of the smoke. But rather the one he is aiming at already
  function nearest() {
    let best = null, least = 99;
    for (const d of demons) {
      if (!['looks', 'comes', 'strikes', 'backs', 'hurt', 'held'].includes(d.state)) continue;
      const far = Math.hypot(d.at.x - eye.x, d.at.z - eye.z) - (d === t.foe && bow.state.drawing ? 2 : 0);
      if (far < least) { least = far; best = d; }
    }
    return t.foe = best;
  }
  function fights(dt, hands) {
    hands.quick = QUICK;
    const foe = nearest();
    if (!foe) { hands.hold(false); hands.look(0, 1.7, -8); return; }
    shoots(foe.target, hands, { reach: due() ? CLOSE : FAR });
  }
  function shootsGreat(dt, hands) { // big and slow: there is time to aim
    hands.quick = 1.2;
    if (['gone', 'enters', 'kneels', 'breaks', 'soaked'].includes(giant.state)) { hands.hold(false); if (giant.state !== 'gone') hands.look(...chest()); return; }
    shoots(giant.target, hands);
  }
  // his arrows do nothing. He keeps away from him until he knows what does
  function backsAway(dt, hands) {
    hands.hold(false);
    hands.look(...chest());
    const dx = eye.x - giant.at.x, dz = eye.z - giant.at.z, far = Math.hypot(dx, dz) || 1;
    if (far < 8) hands.walk(dx / far * 1.5, dz / far * 1.5);
  }
  function breathes(dt, hands) {
    if (s.pause > 0) { hands.hold(false); return; }
    hands.hold(!s.holding || s.held < (s.tries ? breath : EARLY));
  }
}
