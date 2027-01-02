// Story mode in the village (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
// The player greets, and chooses whether he goes round and meets everybody, or only works.
import * as W from './village.world.js';

const LOOKS = {                                        // where he stops, only because it is beautiful: where he stands, what he looks at, seconds
  field: [[W.pathX(25), 25], [-1.5, 1.6, 2], 5],       // the village behind the millet
  floor: [[1.2, 9.6], [-6, 2.0, 13], 4.5],             // the field against the sun
  washing: [[-1.5, 10.2], [-4.4, 1.7, 13.0], 4.5],     // cloth in the wind
  well: [[1.0, -6.0], [5.2, 1.2, -12.5], 4.5],         // the lane behind the houses
};
const ROUND = ['wrestler', 'village_woman', 'headman', 'cartman', 'water_woman', 'weaver']; // whom he meets, one after the other
const INTO = [-5, 1.25, 11];                           // where he looks while he winnows: there the wind comes from
const BLOWS = .50;                                     // so much wind is enough for him

export function createTale({ state, player, people, morning, names, work, cook, meal, wall, games, begins, quiet }) {
  const up = (name, h = 1.0) => { const p = people[name], e = p.bones.head.matrixWorld.elements; return [e[12], p.at.y + (e[13] - p.at.y) * h, e[14]]; };
  const near = ([x, z]) => Math.hypot(x - player.x, z - player.z);
  let s, t, swing = { part: 'waits', time: 0 };
  const look = (name, [at, face, stay] = LOOKS[name]) => ({ id: 'looks: ' + name, at, near: .5, face, stay, done() { t[name] = true; } });
  const listens = name => ({ id: 'listens to ' + name, here: true, face: up(name), stay: 99 });

  // He waits for the wind, lifts his eyes quickly, and lets go
  function throws(dt, hands) {
    swing.time += dt;
    const { part, time } = swing, go = next => { swing = { part: next, time: 0 }; }, [x, y, z] = INTO;
    hands.quick = 1;
    if (part === 'waits') { hands.hold(false); hands.look(x, y - .9, z); if (time > 1.2 && work.state.wait <= 0) go('holds'); }
    else if (part === 'holds') { hands.hold(true); hands.look(x, y - .9, z); if (time > .5 && work.wind > BLOWS) go('swings'); }
    else if (part === 'swings') { hands.hold(true); hands.quick = 9; hands.look(x, y + 9, z); if (time > .24) go('lets go'); }
    else { hands.hold(false); hands.look(x, y + 2.6, z); if (time > 2.4) go('waits'); }
  }
  // salt, turning and stirring, as somebody does it who listens to her
  const until = (thing, much) => (dt, hands, time) => hands.hold(time > .6 && thing.done < much);
  const turns = (dt, hands) => { if (cook.state.clock > 4.9 && !t.turned) { t.turned = true; hands.tap(); } else hands.hold(false); };

  // ---------- kabaddi ----------
  // Over the line to whoever is nearest, a hand on his shoulder, and home again. Whoever spreads his arms is given a wide berth.
  function raids(dt, hands) {
    const { men, state: k, LINE } = games.game, far = man => Math.hypot(man.person.at.x - player.x, man.person.at.z - player.z), danger = men.find(man => (man.part === 'steps' || man.part === 'lunges') && far(man) < 2.6);
    hands.quick = 1.7;
    if (k.part !== 'raid') { hands.walk(0, player.z < LINE + 2.1 ? 1.6 : 0); hands.look(0, 1.3, 3); return; }
    if (k.touched) { hands.walk(-player.x * .35, 3.5); hands.look(player.x * .5, 1.3, 12); return; }
    const man = men.filter(m => m.part !== 'lunges').reduce((a, b) => far(a) < far(b) ? a : b), { x, z } = man.person.at, d = far(man) || 1;
    hands.look(x, 1.3, z);
    if (danger) { const dx = player.x - danger.person.at.x, dz = player.z - danger.person.at.z, l = Math.hypot(dx, dz) || 1, side = dx * player.x > 0 ? 1 : -1; hands.walk(dx / l * 1.6 - dz / l * 1.6 * side, dz / l * 2.2 + .8); return; }
    hands.walk((x - player.x) / d * 2.5, (z - player.z) / d * 2.5);
    if (games.game.tag.ready() && player.z < LINE) hands.tap();
  }
  function plays() {
    const g = games, { part } = g.state, { game } = g;
    if (part === 'sleeps') return { id: 'gets up', here: true, thing: g.rise };
    if (part === 'free' && !g.state.gave) {
      if (g.state.holds) { const { x, z } = people.headman.at; return { id: 'gives it back', at: [x, z], near: 1.25, thing: g.give, face: up('headman') }; }
      if (t.shawl === undefined && g.state.up >= 1) return { id: 'the shawl?', here: true, face: up('headman'), choice: ['Give the shawl back', 'Leave it there'], chosen(i) { t.shawl = i === 0; } };
      if (t.shawl) return { id: 'folds it', thing: g.take };
    }
    if (part === 'free') return { id: 'goes to the granary', at: [6.2, 5.2], near: 1, face: [10, 1.2, 4.2], stay: 99 };
    if (part === 'sack') return listens('wrestler');
    if (part === 'follows' || part === 'calls') return { id: 'goes to the floor', at: [1.0, 7.4], near: .8, face: up('wrestler'), stay: 99 };
    if (part === 'plays') {
      if (game.state.part === 'talks' || game.state.part === 'over') return listens('wrestler');
      if (game.state.part === 'ready' && player.z > game.LINE + 1.7) return { id: 'breathes', here: true, face: up('wrestler'), thing: game.breathe };
      return { id: 'plays', here: true, face: up('wrestler'), does: raids };
    }
    if (part === 'rests') return t.more ? { id: 'lies down', thing: g.shade } : { id: 'once more?', here: true, face: up('wrestler'), choice: ['Play once more', 'Lie down in the shade'], chosen(i) { if (i === 0) g.more.use(); else t.more = true; } };
    return null;
  }

  return function next() {
    s = state();
    t = s.tale;
    if (games.on) return plays();
    if (meal.on) return { id: 'eats', here: true, face: meal.state.part === 'eats' ? [...W.COURT.slice(0, 1), .55, W.COURT[1]] : up(meal.state.part === 'gathers' ? meal.state.speaks ?? 'headman' : 'village_woman'), stay: 99 };
    if (cook.on) {
      if (cook.part === 'salt') return { id: 'salts', here: true, thing: cook.salt, does: until(cook.salt, .52) };
      if (cook.part === 'turn') return { id: 'turns', here: true, thing: cook.turn, does: turns };
      if (cook.part === 'stop') return { id: 'stirs', here: true, thing: cook.stop, does: until(cook.stop, .64) };
      return listens('old_woman');
    }
    if (morning.on) {
      if (morning.part === 'way') return !t.field && player.z > 22 ? look('field') : { id: 'goes to the village', at: [.2, 14.6], near: .8, face: up('headman'), stay: 99 };
      if (morning.part === 'greet') return { id: 'greets the boy', here: true, face: up('village_child'), yours: 'greet' };
      return listens(morning.part === 'asks' ? 'headman' : 'village_child');
    }
    if (names.talks) return listens(names.talks);
    if (s.harvested) return near(W.COURT) > 7 && !t.washing ? look('washing') : { id: 'goes to the fire', thing: begins, waits: !quiet() };
    if (!t.floor) return look('floor');
    const { state: w, use } = work;
    if (use.take.ready() && (w.load > 0 || !t.round)) return { id: 'takes the basket', thing: use.take };
    if (w.load > 0) return w.chaff > .10 ? { id: 'throws', at: W.WINNOWS, near: .6, thing: use.toss, face: INTO, does: throws } : { id: 'pours', thing: use.pour };
    if (w.clean >= 1 && t.round === undefined && quiet()) return { id: 'round?', face: [2, 1.3, -8], choice: ['Go round and greet people', 'Go on with the harvest'], chosen(i) { t.round = i === 0; } };
    if (t.round) {
      const who = ROUND.find(name => !names.knows(name));
      if (who) { const p = people[who]; return { id: 'goes to ' + who, at: [p.at.x, p.at.z], near: 2.35, face: up(who, .96), yours: 'greet' }; }
      if (!t.well) return look('well');
      if (!t.wall && wall.shown.filter(x => x === 1).length > 2) return look('wall', [[wall.way[0][0] + .5, wall.way[0][1] + .55], wall.spot(3), 5]);
    }
    return use.take.ready() ? { id: 'takes the basket', thing: use.take } : { id: 'fills the basket', thing: use.fill, waits: !quiet() };
  };
}
