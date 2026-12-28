// Story mode in the ashram (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// The first day is here; the days after it, the nights and the last morning are in ashram.tale.days.js.
// The player bows and asks, and decides about the monkey, the elephant and the parrot, if they are not his friends yet.
import * as W from './ashram.world.js';
import { createDays } from './ashram.tale.days.js';

// Where he stops, only because it is beautiful: where he stands, what he looks at, seconds
const LOOKS = {
  yard: [[.5, 12.8], [4.2, 1.6, -6], 5],                // he comes out of the forest
  sun: [[2.6, .6], [4.6, 7.4, -13], 5],                 // the rain is over
  river: [[-2.0, -15.6], [.8, -.2, -20.4], 5],          // the river, and somebody who stands in it
  washing: [[2.2, -10.7], [4.8, 1.1, -13.4], 4.5],      // the washing in the wind
  dusk: [[3.4, 3.0], [9.2, 2.6, -2.2], 5],              // the huts in the evening
};
const ROWS = [[3.4, 6.2], [-3.6, 6.0], [-4.2, 4.7], [3.6, 4.7], [3.8, 3.3], [-4.4, 3.3], [-4.2, 1.9], [3.8, 1.9], [3.0, .6], [-3.6, .6]]; // the way he sweeps
const SLOWLY = .52;                                     // metres a second behind the broom
const LAYS = [2.9, 6.6], KEEPS_AWAY = [.6, 4.0];        // where he puts the mango down, and where he waits then
const LETS_EAT = [4.4, 3.6];                            // far enough from the food on the ledge
const [cx, cz] = W.COW, [hx, hz] = W.HEARTH, BY_HER = { at: [cx + .72, cz - .5], near: .25 }; // where one kneels to milk her

export function createTale(o) {
  const { state, player, eye, sage, nandan, work, friends, curse, hearing, nights, dawn, quiet, use } = o, days = createDays(o), up = (who, h) => [who.at.x, who.at.y + h, who.at.z];
  let s, t;
  const look = name => ({ id: 'looks: ' + name, at: LOOKS[name][0], face: LOOKS[name][1], stay: LOOKS[name][2], done() { t[name] = true; } });
  const choose = (name, face, a, b, more) => ({ id: name + '?', face, choice: [a, b], chosen(i) { t[name] = i === 0; }, ...more });

  return function next() {
    s = state();
    t = s.tale;
    if (curse.runs) return days.curse();
    if (hearing.runs) return days.hearing();
    if (nights.runs) return days.night();
    if (dawn.runs) return days.dawn();
    if (friends.shows || friends.state.runs > 0) return null; // his eyes are led to one of them
    if (s.part === 'arrive') return !t.yard ? look('yard') : { id: s.seen ? 'bows' : 'goes to the sage', at: [sage.at.x, sage.at.z], near: 3.5, face: up(sage, 1.35), ...s.seen ? { yours: 'bow' } : { stay: 99 } };
    if (s.part === 'greet') return { id: 'watches', face: s.sageHas ? up(sage, 1.0) : up(sage, 1.35), stay: 99 };
    if (s.part === 'offer') return { id: 'takes the broom', thing: use.offered };
    if (s.part === 'sweep') return yard();
    if (s.part === 'cow') return cow();
    if (s.part === 'carry') return work.state.carries ? { id: 'puts the milk down', at: [hx - 1.2, hz + .9], near: .8, thing: work.use.putDown, face: [hx, .7, hz] } : { id: 'takes the milk', thing: work.use.lift };
    if (s.part === 'yoke') return water();
    if (s.part === 'cook') return { id: 'cooks', at: [hx - .72, hz + .72], near: .45, thing: work.use.cook, does: stirs };
    if (s.part === 'left') return evening();
    return null;
  };

  // ---------- the broom ----------
  function yard() {
    if (s.leaning) return null;
    const monkey = friends.state.monkey;
    if (!friends.tameMonkey) {
      if (monkey === 'watches' && t.mango === undefined && quiet()) return choose('mango', up(friends.monkey, .3), 'Give him a mango', 'Go on sweeping');
      if (t.mango && ['watches', 'fetches', 'eats'].includes(monkey)) {
        if (friends.state.laid) return { id: 'steps back', at: KEEPS_AWAY, near: .6, face: up(friends.monkey, .3), stay: 99 };
        if (friends.state.mango >= 0) return { id: 'puts the mango down', at: LAYS, near: .5, thing: friends.use.lay, face: [4.0, .5, 9.4] };
        let take = null, least = 99; // the nearest one, or he would reach for the wrong one
        for (const thing of friends.use.takes) { const d = Math.hypot(thing.at[0] - player.x, thing.at[2] - player.z); if (thing.ready() && d < least) { least = d; take = thing; } }
        return take ? { id: 'takes a mango', thing: take, alike: friends.use.takes } : null;
      }
    }
    if (monkey === 'comes' && !t.sees) return { id: 'sees who has come', face: up(friends.monkey, .3), stay: 6, done() { t.sees = true; } };
    if (!s.enough) return { id: 'sweeps', here: true, does: sweeps };
    if (!t.sun) return look('sun');
    if (s.called < 0 && s.began < (t.tired ??= s.began + 30)) return { id: 'waits', face: up(nandan, 1.3), stay: 99 }; // until Nandan calls him
    if (s.calling > 0 || !quiet()) return null;
    return { id: 'leans the broom on the wall', at: [2.5, -7.0], near: .5, /* not where the old sage kneels at the altar */ thing: use.away, face: [use.away.at[0], .9, use.away.at[2]] };
  }
  // He goes to and fro over the yard, slowly, and turns where a row ends
  function sweeps(dt, hands) {
    hands.hold(true);
    t.row ??= ROWS.reduce((best, [x, z], i) => Math.hypot(x - player.x, z - player.z) < Math.hypot(ROWS[best][0] - player.x, ROWS[best][1] - player.z) ? i : best, 0);
    const [x, z] = ROWS[t.row], dx = x - player.x, dz = z - player.z, far = Math.hypot(dx, dz), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    hands.look(eye.x + dx / (far || 1) * 2.4, eye.y - 1.55, eye.z + dz / (far || 1) * 2.4);
    const ahead = -(sin * dx + cos * dz) / (far || 1), v = SLOWLY * Math.max(0, ahead - .3) / .7;
    hands.walk(-sin * v, -cos * v);
    t.stands = Math.hypot(player.x - (t.x ?? 9), player.z - (t.z ?? 9)) > .3 ? (t.x = player.x, t.z = player.z, 0) : t.stands + dt;
    if (far < .8 || t.stands > 4) { t.row = (t.row + 1) % ROWS.length; t.stands = 0; } // something stands in his way: the next row then
  }

  // ---------- the cow ----------
  function cow() {
    const { milking } = work.use, her = [cx, 1.0, cz];
    if (s.shown >= 0) return { id: 'watches how Nandan does it', face: [cx + .3, .9, cz], stay: 99 };
    if (!t.tried && !s.asking) return milking.ready() && nandan.at.z > cz + .8 ? { id: 'milks without asking', ...BY_HER, thing: milking, face: milking.at, does(dt, hands, time) { hands.hold(time < .1); if (time > 1.6) t.tried = true; } } : null; // she does not like that
    if (!s.asking) return s.told && quiet() ? { id: 'asks her', at: [cx + 1.9, cz + .5], near: .7, face: her, yours: 'ask' } : { id: 'looks at her', at: [cx + 1.9, cz + .5], near: .7, face: her, stay: 99 };
    return work.state.asked ? { id: 'milks her', ...BY_HER, thing: milking, face: milking.at, beat: () => .62 } : null;
  }

  // ---------- the water ----------
  function water() {
    const { takeYoke, fill, pour } = work.use, { yoked, level } = work.state, elephant = friends.state.elephant;
    if (s.part !== 'yoke' || !quiet()) return null;
    if (!t.washing) return look('washing');
    if (!yoked) return work.state.jar < .5 ? { id: 'takes the yoke', thing: takeYoke } : null;
    if (elephant === 'clean' && !t.waves) return { id: 'she is clean', face: up(friends.elephant, .9), stay: 9, done() { t.waves = true; } };
    if (level > .55 && fill.done === 0 && elephant === 'watches') {
      if (t.bath === undefined) return choose('bath', up(friends.elephant, .8), 'Pour it over the elephant', 'Carry it home');
      if (t.bath) return { id: 'pours it over her', at: [-.2, -17.2], near: .5, thing: friends.use.wash, face: up(friends.elephant, .8) };
    }
    const fills = { id: 'fills the pots', at: W.LANDING, near: .4, thing: fill };
    if (fill.done > 0 && fill.ready()) return fills;
    if (level > .3) return { id: 'pours the water', thing: pour };
    if (!t.river) return look('river');
    return fills;
  }

  // ---------- the evening ----------
  // Once he waits too long, and it burns a little
  function stirs(dt, hands) {
    const { rounds, need, fails } = work.state, due = rounds >= 4 ? (t.serves = (t.serves ?? 0) + dt) > 1.6 : need > (rounds === 1 && !fails.cook ? 9 : .25);
    if (due && !t.taps) { t.taps = true; t.serves = 0; hands.tap(); } else { t.taps = false; hands.hold(false); }
  }
  function evening() {
    if (t.food === undefined) return quiet() ? choose('food', friends.bird(), 'Leave some food for the parrot', 'Lie down to sleep') : null;
    if (!t.food) return !t.dusk ? look('dusk') : { id: 'lies down', here: true, done() { friends.tonight(); } };
    const { food } = friends.state;
    if (food === 'pot') return { id: 'takes some food', thing: friends.use.takeFood };
    if (food === 'hand') return { id: 'leaves it on the ledge', thing: friends.use.leave };
    return { id: 'steps back', at: LETS_EAT, near: .6, face: friends.bird(), stay: 99 };
  }
}
