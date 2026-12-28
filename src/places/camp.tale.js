// Story mode on the first evening (src/storymode.js): what Dhruva does by himself, and in which order. It is worked out anew from what has
// happened so far, so that he can go on wherever the player has led him meanwhile.
//
// He does what every player does here, the funny mistakes too: he gives orders, slips on the wet stones, lays wet wood on the fire, blows too
// hard, burns his supper, and builds a hut that slides. Five times he stops, only because something is beautiful.
// The player decides whether he shares his fruit and his supper. Nothing says what is right.
import * as W from './camp.world.js';

// Where he stops and looks for a few seconds: where he stands, what he looks at, seconds
const LOOKS = {
  light: [[.2, 6.6], [-3, 5.6, -2], 4.5],               // on the way in: the sun falls through the trees
  stream: [[-3.5, -3.4], [-9, .4, -8], 5],              // up the stream, against the light
  ferns: [[-4.3, 1.9], [-10, 1.4, -1.4], 4],            // between the trunks, while he looks for wood
  fire: [[.9, 3.35], [W.FIRE[0], .45, W.FIRE[1]], 5],   // it burns
  moon: [[-.5, -2.75], [-3, 2.6, -12], 5.5],            // the last thing before he goes to bed
};
const STANDS = [.35, -3.02];                            // at the stream, where he gives his order and then drinks
const STONES = [[-1.0, -4.2], [2.1, -4.03]];            // to and fro over the wet stones, until he slips
const DRY_FEET = { at: [.9, -1.75], near: .45, face: [.7, .25, .9] }; // back from the water, or he would only want to drink again
const BLOWS = [1.0, .32, 1.7];                          // seconds before each breath on the fire: the second one comes too soon
const EVENLY = 1.05;                                    // and all the others

export function createTale({ state, player, parrot, monkey, deer, dry, soaked, bundles, quiet, waits, use }) {
  const near = ([x, , z]) => Math.hypot(x - player.x, z - player.z);
  const closest = (items, fits) => { let best = -1; items.forEach((item, i) => { if (fits(item, i) && (best < 0 || near(item.at) < near(items[best].at))) best = i; }); return best; };
  let t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });
  const order = (name, at, face) => ({ id: 'orders: ' + name, at, face, voice: true, waits: !quiet(), done() { t['order ' + name] = true; } });
  const uses = (name, thing, more) => ({ id: name, thing, ...more });

  return function next() {
    const s = state();
    t = s.tale;
    if (s.film || waits()) return null;
    if (s.morning >= 0) return morning(s);

    // he arrives, and gives orders
    if (!s.lit) {
      if (!t.light) return look('light');
      if (!t['order tree'] && s.commands < 3) return order('tree', undefined, LOOKS.light[1]);
      const { x, y, z } = parrot.at;
      if (!s.drunk) {
        if (!t['order parrot'] && s.commands < 3) return order('parrot', [-1.55, .75], [x, y + .15, z]);
        const fed = feeds(s);
        if (fed !== undefined) return fed;
        if (!t['order stream'] && s.commands < 3) return order('stream', STANDS, [.45, -.5, -5.8]);
        return quiet() ? uses('drinks', use.drink, { at: STANDS, face: [.45, W.waterY(.4) + .2, -5.0] }) : null;
      }
      // the wet stones, and the golden sandals
      if (s.sandals) {
        if (s.slips < 2) return { id: 'stones ' + (t.cross ?? 0) % 2, at: STONES[(t.cross ?? 0) % 2], near: .3, done() { t.cross = (t.cross ?? 0) + 1; } };
        return quiet() ? uses('sandals', use.shed, DRY_FEET) : null;
      }
      if (!t.stream) return look('stream');
      return fire(s);
    }
    if (!t.fire) return look('fire');

    // supper
    if (s.roots === 'basket') return quiet() ? uses('takes the roots', use.takeRoots) : null;
    if (s.roots === 'held') return uses('turns the roots', use.roast);
    if (s.roots === 'given') return null; // the monkey is thinking about it
    if (s.roots === 'burnt' && t.offers !== false) {
      if (!s.monkeyHere || monkey.busy || !quiet()) return null;
      const { x, y, z } = monkey.at, face = [x, y + .3, z];
      if (t.offers) return uses('offers the roots', use.offer);
      return { id: 'supper?', at: [x - 1.35, z - .55], near: .45, face, choice: ['Offer it to the monkey', 'Walk on'], chosen(i) { t.offers = i === 0; } };
    }

    // the hut
    if (!s.hut) {
      if (s.bundle >= 0) return uses('lays leaves ' + s.roof, use.layLeaves);
      const i = closest(bundles, b => b.shown && !b.moving);
      return i < 0 || !quiet() ? null : uses('takes leaves ' + i, use.bundles[i]);
    }
    if (!t.moon) return look('moon');
    if (s.sandals) return uses('sandals at last', use.shed, { at: [W.HUT.x - 1.7, W.HUT.z - .2], near: .4, face: [W.HUT.x - .8, .05, W.HUT.z - .1] }); // whoever has never slipped takes them off beside his bed
    return uses('goes to bed', use.bed);
  };

  // Does he share his fruit with the parrot? The player says it, once. undefined: that is settled
  function feeds(s) {
    if (s.ate || t.feeds === false) return undefined;
    const { x, y, z } = parrot.at, face = [x, y + .15, z];
    if (parrot.flying || !quiet()) return null;
    if (t.feeds === undefined) return { id: 'fruit?', at: [-1.55, .75], near: .8, face, choice: ['Feed the parrot', 'Walk on'], chosen(i) { t.feeds = i === 0; } };
    return s.fruit ? uses('shares the fruit', use.share, { at: [-1.75, .55], near: .35, face }) : uses('takes a fruit', use.takeFruit);
  }

  // Wood for the fire. One of the first three branches is wet, because it lies right there; the fire does not want it.
  function fire(s) {
    if (s.smoking) return uses('blows', use.blow, { beat: n => BLOWS[n] ?? EVENLY });
    if (s.laid >= 3) return uses('strikes sparks', use.strike);
    const missing = 3 - s.laid, hands = s.wood.length;
    if (hands === 3 || (hands && s.dryInHand >= missing)) return uses('lays wood ' + s.laid, use.layWood);
    if (!t.wet && !hands) { const i = closest(soaked, b => b.shown && !b.used); if (i >= 0) return { ...uses('takes wet wood ' + i, use.soaked[i]), id: 'takes wet wood' }; }
    if (hands) t.wet = true;
    const i = closest(dry, (b, k) => b.shown && !b.used && k < 4); // not the one on the boulder: that takes a hop
    if (!t.ferns && hands >= 2) return look('ferns');
    return i < 0 ? null : uses('takes wood ' + i, use.dry[i]);
  }

  // The next morning she shows him where one can cross.
  function morning(s) {
    if (s.off) return null;
    const { x, y, z } = deer.at;
    if (!s.led) return { id: 'sees the deer', at: [-.6, -2.4], near: .5, face: [x, y + .7, z], stay: 60 };
    return { id: 'follows her', at: W.STEPS[1].slice(0, 2), near: .3, face: [x, y + .7, z] };
  }
}
