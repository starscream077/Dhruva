// Story mode in the night of the storm (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// He carries her, fetches what she needs, keeps the small flame alive and stays awake. The first gust blows the flame out, as it does for everybody.
// The player presses Ask at the tree and at the plant, and decides whether he goes back to thank the tree.
import * as W from '../world.js';
import * as T from './temple.world.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  temple: [[.5, 13.4], [0, 4.8, -3], 5],                // with her in his arms: the tower against the lightning
  rain: [[.7, 2.9], [-1.5, 1.4, 14], 5],                // out of the dry hall, back down the path
  hall: [[-2.6, 1.9], [.3, 2.2, -.8], 5],               // the hall in the light of the great lamp
  flames: [[.9, -1.6], [.2, 1.9, 6], 5],                // past the five flames, out into the night
};
const [RX, RZ] = T.REST, [TX, TZ] = T.TURMERIC, [LX, LY, LZ] = W.LAMP, TIP = T.boughTip(T.NEEM.down);
const BESIDE = [LX + .05, LZ + 1.0];                    // where he strikes the sparks: the first wind comes from the side

export function createTale({ state, eye, quiet, gusts, use }) {
  let s, t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });

  return function next() {
    s = state();
    t = s.tale;
    if (s.film || s.laying >= 0) return null;
    if (s.step === 'carry') return t.temple ? { id: 'lays her down', at: [RX + .1, RZ + 1.25], near: .3, thing: use.layDown } : look('temple');
    if (s.step === 'gather') return gathers();
    if (s.step === 'flame') return { id: 'keeps the flame alive', at: BESIDE, near: .25, thing: use.shelter, face: [LX, LY - .1, LZ], does: shelters };
    if (s.step === 'tend') {
      if (!t.hall) return look('hall');
      for (const [name, thing] of [['washes the wound', use.wash], ['lays on the paste', use.paste], ['binds it', use.bind]]) if (thing.ready()) return { id: name, thing };
      if (!s.bound || !quiet()) return null;
      return t.flames ? { id: 'sits down with her', thing: use.sit } : look('flames');
    }
    return s.step === 'watch' ? { id: 'stays awake', here: true, thing: use.watch } : null;
  };

  function gathers() {
    if (!t.rain) return look('rain');
    if (!s.leaves) {
      const at = [TIP[0] + 1.3, TIP[2] + .9], face = [TIP[0], TIP[1] + .5, TIP[2]];
      if (!s.neem) return { id: 'asks the tree', at, near: .5, face, yours: 'ask' };
      return use.pick.ready() ? { id: 'takes a few leaves', at, near: .8, thing: use.pick, face: TIP } : { id: 'watches the tree', face, stay: 30 };
    }
    if (t.thanks === undefined && !s.thanked) return { id: 'thanks?', face: [TIP[0], TIP[1] + .5, TIP[2]], choice: ['Thank the tree', 'Walk on'], chosen(i) { t.thanks = i === 0; } };
    if (t.thanks && !s.thanked) return { id: 'thanks the tree', at: [TIP[0] + 1.3, TIP[2] + .9], near: .8, face: [TIP[0], TIP[1] + .5, TIP[2]], voice: true };
    if (s.shed >= 0) return { id: 'leaves come down', face: [TIP[0], TIP[1] + .3, TIP[2]], stay: 9 };
    if (!s.root) {
      const at = [TX - .2, TZ + 1.25], face = [TX, .75, TZ];
      if (!s.turmeric) return { id: 'asks the plant', at, near: .4, face, yours: 'ask' };
      return use.dig.ready() ? { id: 'digs up one root', at, near: .5, thing: use.dig } : { id: 'waits for the plant', face, stay: 9 };
    }
    return s.water ? null : { id: 'fills the pot', thing: use.fill };
  }

  // The wind comes three times. He turns his back to it as soon as the leaves show where it comes from; before the first one he does not know yet
  function shelters(dt, hands) {
    hands.hold(true);
    const now = gusts.find(g => use.shelter.done * gusts.lasts < g.at + gusts.blows);
    if (!s.fails[0] || !now) { hands.look(LX, LY - .1, LZ); return; }
    hands.look(eye.x - now.from[0] * 4, eye.y - .4, eye.z - now.from[1] * 4);
  }
}
