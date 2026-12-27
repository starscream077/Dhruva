// Story mode at the river (src/storymode.js): what Dhruva does by himself on this morning, worked out anew from what has happened so far.
// The player decides whether he washes the elephant, how he gets his turban back, whether he greets before he drinks, and answers the three questions.
import * as W from './river.world.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  bend: [[-.4, 12.7], [3.4, 2.4, -20], 5],            // the waterfall shows for the first time
  light: [[1.2, 9.5], [5, .3, 17], 4.5],              // down the river, against the light
  rainbow: [[.75, 1.6], [4.6, .8, -14], 4.5],         // up the river
  fall: [[-1.0, -15.9], [4.3, 3.4, -25], 5.5],        // at its foot
};
const FILLS = [3.5, 5.6], POURS = [-1.85, 6.1];       // at the water, and beside her
const PIECE = 4;                                      // metres: he always sees the way one or two such pieces ahead, or he would stop at each

export function createTale({ state, player, elephant, monkey, turban, mudLeft, talking, quiet, use }) {
  const face = (a, up) => [a.at.x, a.at.y + up, a.at.z];
  let s, t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });
  const along = to => { const leg = Math.min(to, (Math.floor(s.along / PIECE) + 2) * PIECE), [x, z] = W.wayPoint(leg); return { id: 'follows the way to ' + leg.toFixed(0), at: [x, z], near: .6 }; };
  const choose = (name, at, face, near, a, b) => ({ id: name + '?', at, near, face, choice: [a, b], chosen(i) { t[name] = i === 0; } });

  return function next() {
    s = state();
    t = s.tale;
    if (s.film || talking()) return null;
    if (s.lights) return along(W.EXIT + 1);
    if (s.pond === 'free') return croaks();

    if (s.turban === 'monkey' || s.turban === 'laid') return chase();
    if (s.turban === 'back' && !s.copying && t.seen !== true) return { id: 'watches the monkey', face: face(monkey, .3), stay: 9, done() { t.seen = true; } };

    if (s.along < W.AT.elephant + 7) {
      if (!t.bend) return s.along < 19 ? along(21.8) : look('bend');
      if (!t.light) return look('light');
      if (!s.met) return { id: 'meets the elephant', at: [-.65, 7.7], near: .5, face: face(elephant, .8), stay: 20 };
      const bath = bathes();
      if (bath !== undefined) return bath;
      if (!t.rainbow) return look('rainbow');
    }
    if (s.pond === 'waiting' || s.along > W.AT.pond - 2.5) return pond();
    return along(W.AT.pond);
  };

  // Does he wash her? undefined: that is settled
  function bathes() {
    if (s.washed) return s.washedAt > 0 && !t.waves && t.washes ? { id: 'she is clean', face: face(elephant, .8), stay: 7, done() { t.waves = true; } } : undefined;
    if (t.washes === false) return undefined;
    if (elephant.spraying) return null;
    if (t.washes === undefined) return quiet() ? choose('washes', [-.7, 7.5], face(elephant, .7), .6, 'Wash the elephant', 'Walk on') : null;
    if (s.water) return { id: 'pours ' + s.fills, at: POURS, near: .35, thing: use.pour, face: face(elephant, .8) };
    if (!s.soft) return { id: 'fills the pot ' + s.fills, at: FILLS, near: .35, thing: use.fill, face: [4.2, -.9, 5.6] };
    // the patch of mud that is closest to him; he walks round her for it
    let best = -1, least = 99, spot = null;
    use.patches.forEach((patch, i) => {
      if (elephant.mud[i] <= .02) return;
      patch.ready(); // it moves with her
      const [x, , z] = patch.at, dx = x - elephant.at.x, dz = z - elephant.at.z, l = Math.hypot(dx, dz) || 1, r = i === 3 ? 1.0 : l + .55, at = [elephant.at.x + dx / l * r, elephant.at.z + dz / l * r], d = Math.hypot(at[0] - player.x, at[1] - player.z) + (i === t.patch ? -3 : 0);
      if (d < least) { best = i; least = d; spot = at; }
    });
    if (best < 0 || !mudLeft()) return null;
    t.patch = best;
    return { id: 'rubs ' + best, at: spot, near: .3, thing: use.patches[best], alike: use.patches, face: use.patches[best].at };
  }

  // The monkey has his turban. A mango, or a race? Both end well
  function chase() {
    if (s.turban === 'laid') return { id: 'takes his turban', thing: use.pickTurban };
    if (s.perch < 0 || monkey.busy) return { id: 'looks after him', face: face(monkey, .3), stay: 30 };
    if (s.mango >= 0) return { id: 'offers the mango ' + s.perch, thing: use.offer };
    if (t.trades === undefined) return quiet() ? choose('trades', undefined, face(monkey, .3), 0, 'Offer him a mango', 'Run after him') : null;
    if (!t.trades) return { id: 'runs after him ' + s.perch, at: [monkey.at.x, monkey.at.z], near: 2.35, face: face(monkey, .3), stay: 20 };
    const near = ({ at }) => Math.hypot(at[0] - player.x, at[2] - player.z), [a, b] = use.mangoes, mango = !b.ready() || a.ready() && near(a) < near(b) ? a : b;
    return { id: 'takes a mango', thing: mango };
  }

  // Too many wrong answers, and his voice is a frog's. He tries it out, and then he walks home, croaking; the light comes after him
  function croaks() {
    if (!s.frog || !quiet()) return null;
    for (const [name, face] of [['the waterfall', [W.FALL.x, 4.5, W.FALL.foot]], ['a tree', [-6.5, 4.6, -11]]]) if (!t[name]) return { id: 'orders ' + name, face, voice: true, done() { t[name] = true; } };
    return along(W.AT.pond + 8);
  }

  // The pond. Somebody is watching how he does it
  function pond() {
    if (!t.fall) return look('fall');
    if (s.pond !== 'waiting' || !quiet()) return null;
    if (t.greets === undefined) return choose('greets', [-1.15, -17.4], [-1.2, .5, -20.6], .5, 'Greet the stone figure', 'Drink');
    return t.greets ? { id: 'greets', thing: use.greet } : { id: 'drinks', at: [.1, -15.8], near: .4, thing: use.drink, face: [2.2, -.5, -17.8] };
  }
}
