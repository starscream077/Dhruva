// Story mode in the ashram after the first day (src/storymode.js): the day of the rhymes, the bow, the three nights, the last morning.
// The player asks, bows, finds the words, and decides what happens to somebody who is cold. Whatever needs skill Dhruva does himself.
import * as W from './ashram.world.js';
import { createArcher } from '../archer.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  leaves: [[-.6, 2.4], [-6.4, 3.6, -4.4], 5],           // leaves come down, one after the other
  cooking: [[4.4, 3.0], [8.8, 2.4, -2.4], 4.5],         // the kitchen and the huts in the sun
  mango: [[2.4, 5.4], [5.0, 3.0, 10.4], 4.5],           // the mango tree
  morning: [[.4, 6.2], [5.6, 2.6, -7], 4.5],            // before the lesson
  mist: [[-1.2, -14.0], [-7, .6, -20.4], 5],            // mist on the river
  back: [[.2, 7.0], [2.4, 1.6, -6], 5],                 // one more look at all of it
};
const [rx, rz] = W.ROOT, [ax, az] = W.ALTAR, [hx, hz] = W.HEARTH;
const STANDS = [.7, -.2];                               // by the fire, at night
const HIDES = [9.95, -9.05];                            // where something is cold
const EARLY = 1.1;                                      // seconds after which his first breath fails
const NEAR_FIRE = 13;                                   // metres: whoever is closer to it than this has to go
const LISTENS = 1.6, EVERY = 6;                         // seconds that he listens in the rain, and how often; in between he shoots at whoever he has heard

export function createDays({ player, eye, looking, sage, nandan, work, curse, hearing, nights, dawn, quiet }) {
  const shoots = createArcher({ eye, looking, bow: hearing.bow }), up = (who, h) => [who.at.x, who.at.y + h, who.at.z];
  let t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });

  // ---------- the day of the rhymes ----------
  function second() {
    const c = curse.state, { cow } = work;
    t = c.tale;
    if (c.asking || c.answered === c.step) return null; // the player finds the words
    if (c.step === 'leaves') {
      if (!t.leaves) return look('leaves');
      return { id: 'sweeps under the tree', at: [rx + 2.2, rz + 1.5], near: .4, face: [rx + .3, .5, rz + .2], does(dt, hands) { hands.hold(true); hands.look(rx, .2, rz); } };
    }
    if (c.step === 'flour') return quiet() ? { id: 'asks for flour', at: [nandan.at.x, nandan.at.z], near: 3.2, face: up(nandan, 1.35), yours: 'ask' } : null;
    if (c.step === 'brings') return !t.cooking && (t.goes ||= nandan.busy) ? look('cooking') : { id: 'watches Nandan', face: up(nandan, 1.2), stay: 99 };
    if (c.step === 'loose') {
      if (cow.walking) return !t.mango ? look('mango') : { id: 'watches the cow', face: up(cow, 1.0), stay: 99 };
      return { id: 'asks the cow', at: [cow.at.x, cow.at.z], near: 3.4, face: up(cow, 1.0), yours: 'ask' };
    }
    if (c.step === 'comes') return { id: 'watches the cow', face: up(cow, 1.0), stay: 99 };
    if (c.step === 'sorry') return { id: 'says sorry', at: [rx, rz], near: 2.8, face: [rx, .8, rz], yours: 'bow' };
    if (c.step === 'dinner') return quiet() ? { id: 'saves dinner', at: [hx - .72, hz + .72], near: .45, thing: work.use.cook, does(dt, hands, time) { hands.hold(time % 1.5 < .1); } } : null;
    return null;
  }

  // ---------- the bow, and the cloth ----------
  function third() {
    const c = hearing.state;
    t = c.tale;
    if (c.step === 'bow') return !t.morning ? look('morning') : { id: 'bows', at: LOOKS.morning[0], near: 1.2, face: up(sage, 1.35), yours: 'bow' };
    if (c.step === 'takes') return hearing.use.take.ready() ? { id: 'takes the bow', thing: hearing.use.take } : { id: 'watches the sage', at: [sage.at.x, sage.at.z], near: 2.2, face: up(sage, 1.3), stay: 99 };
    if (c.step === 'listen' || c.step === 'first') return { id: 'listens', here: true, does(dt, hands) { hands.listen(true); } };
    return c.step === 'mangoes' ? { id: 'shoots with his ears', here: true, does: hits } : null;
  }
  // He hears it in the leaves, draws, and lets go when it falls
  function hits(dt, hands) {
    const { fall } = hearing.state, target = hearing.target();
    hands.quick = 1.6;
    if (!fall) { hands.hold(false); hands.listen(!hearing.bow.state.drawing); return; }
    hands.listen(false);
    shoots(fall.t > 1.0 ? target : { at: target.at, r: target.r }, hands, { now: fall.t > 1.45 });
  }

  // ---------- the nights ----------
  function night() {
    const n = nights.state;
    t = n.tale;
    if (n.wiping) return null;
    if (n.step === 'watch') return watch(n);
    if (n.step === 'calm') return { id: 'looks at the stars', face: [eye.x - 4, eye.y + 4.5, eye.z - 7], stay: 99 };
    if (n.step === 'teeth') {
      if (!t.heard) return { id: 'hears something', here: true, waits: !quiet(), does(dt, hands, time) { hands.look(HIDES[0], .6, HIDES[1]); hands.listen(time < 3.2); if (time > 3.6) t.heard = true; } };
      return { id: 'goes to see', at: HIDES, near: 2.7, face: up(nights.tiny, .35), stay: 99 };
    }
    if (n.step !== 'coal' || n.given) return null;
    if (t.gives === undefined) return { id: 'coal?', face: up(nights.tiny, .4), choice: ['Give it a coal from the fire', 'Stay where he is'], chosen(i) { t.gives = i === 0; } };
    if (!t.gives) return { id: 'stays', face: up(nights.tiny, .4), stay: 99 };
    return n.hasCoal ? { id: 'gives it the coal', thing: nights.use.gives } : { id: 'takes one coal', thing: nights.use.takeCoal };
  }
  function watch(n) {
    const { boar, throwers } = nights, { stack, feeds } = nights.use, calm = !boar.coming && !throwers.coming;
    if (n.carries) { t.wood = false; t.fed = n.clock; return { id: 'feeds the fire', thing: feeds }; }
    if (stack.ready() && (t.wood ||= n.fire < .55 && calm && !(n.clock - t.fed < 2))) return { id: 'fetches wood', thing: stack };
    if (Math.hypot(player.x - ax, player.z - az) > (calm ? 4.8 : 6)) return { id: 'goes back to the fire', at: STANDS, near: .8, face: [ax, .9, az], stay: 0 };
    return { id: 'watches over the fire', here: true, does: guards };
  }
  const spot = { at: { x: 0, y: 0, z: 0 }, r: .8 };
  function guards(dt, hands) {
    const { boar, throwers, state: n } = nights;
    hands.quick = 1.7;
    if (boar.coming) { // an arrow in the ground, a few steps in front of him
      const dx = ax - boar.at.x, dz = az - boar.at.z, far = Math.hypot(dx, dz) || 1, ahead = Math.min(3.6, Math.max(.6, far - 2.4));
      spot.at.x = boar.at.x + dx / far * ahead; spot.at.z = boar.at.z + dz / far * ahead; spot.at.y = W.floorAt(spot.at.x, spot.at.z);
      shoots(spot, hands, { now: boar.state === 'comes' && far < 15 });
      return;
    }
    // whoever has something in his hand comes first, then the nearest one. In the rain nobody sees the others who wait among the trees, but he has heard them
    t.ears = ((t.ears ?? 0) + dt) % EVERY;
    const rain = n.night === 3, heard = rain && t.ears > LISTENS;
    let one = null, least = 99;
    for (const o of throwers.list) {
      const { state } = o, far = Math.hypot(o.at.x - ax, o.at.z - az), waits = state === 'waits';
      if (state === 'gone' || state === 'flees' || (waits ? !heard : far > NEAR_FIRE)) continue;
      const d = far + (state === 'throws' ? -5 : waits ? 6 : 0) - (o === t.foe ? 1.5 : 0);
      if (d < least) { least = d; one = o; }
    }
    t.foe = one;
    const listens = rain && !one && throwers.coming > 0 && t.ears < LISTENS;
    hands.listen(listens);
    if (one) { shoots({ at: one.target.at, way: one.target.way, r: .7 }, hands); return; }
    hands.hold(false);
    if (!listens) hands.look(ax, .95, az);
  }

  // ---------- the last morning ----------
  function last() {
    const d = dawn.state;
    t = d.tale;
    if (d.step === 'river') return !t.mist ? look('mist') : { id: 'asks the water', at: W.LANDING, near: .7, face: [-.35, .3, -20.35], yours: 'ask' };
    if (d.step === 'ask') return d.pause <= 0 ? { id: 'asks again ' + d.tries, face: [-.35, .3, -20.35], yours: 'ask' } : null;
    if (d.step === 'breath') return { id: 'breathes', here: true, does(dt, hands) { hands.hold(d.pause <= 0 && (!d.holding || d.held < (d.slips ? 2.5 : EARLY))); } };
    if (d.step !== 'leaves') return null;
    return !t.back ? look('back') : { id: 'goes on his way', at: [W.pathX(14), 14], near: .5 };
  }
  return { curse: second, hearing: third, night, dawn: last };
}
