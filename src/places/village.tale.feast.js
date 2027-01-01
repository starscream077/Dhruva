// Story mode on the night of the lamps and on the last morning (src/storymode.js).
import * as W from './village.world.js';

export function createFeastTale({ state, player, dance, swarm, leaves, join, people }) {
  const up = name => { const p = people[name], e = p.bones.head.matrixWorld.elements; return [e[12], e[13], e[14]]; };
  const near = ([x, z]) => Math.hypot(x - player.x, z - player.z);
  let danced = null;
  // He dances badly at first, and then less badly
  function dances(dt, hands) {
    void hands; void dt;
    const q = dance.state.steps.find(q => !q.done);
    if (!q || q === danced) return;
    const bad = dance.state.sent < 5 && dance.state.missed < 2, off = q.at - dance.state.music;
    if (off > (bad ? .33 : .02)) return;
    danced = q;
    if (bad) { dance.press(q.what === 'L' ? -1 : 1); return; }
    if (q.what !== 'R') dance.press(1);
    if (q.what !== 'L') dance.press(-1);
  }
  let swing = 0;
  function throws(dt, hands) { // breathe in, and when the rings meet: up, and let go
    const s = swarm.state;
    if (s.pause > 0) { swing = 0; hands.quick = 1.4; hands.hold(false); hands.look(0, 2.4, -14); return; }
    if (swing === 0) { hands.quick = 1.4; hands.hold(true); hands.look(0, 1.1, -8); if (s.held > swarm.BREATH - .20) swing = .001; return; }
    swing += dt; hands.quick = 9; hands.look(0, 30, -14); hands.hold(swing < .24);
  }
  return function next() {
    const s = state(), t = s.tale;
    if (leaves.on) {
      const { part } = leaves.state;
      if (part === 'free') return { id: 'says goodbye', thing: leaves.bye };
      if (part === 'gives') return { id: 'takes it', here: true, face: up('old_woman'), thing: leaves.take };
      if (part === 'ties') return { id: 'waits for her', here: true, face: up('old_woman'), stay: 99 };
      if (part === 'goes') {
        if (!t.wall) return { id: 'looks: wall', at: [-6.35, .30], near: .6, face: [-8.1, 1.6, -.5], stay: 5, done() { t.wall = true; } };
        const [x, z] = leaves.BEND; return { id: 'goes up the river', at: [x, z], near: 1.2, face: [x, 1, z - 8], stay: 99 };
      }
      if (part === 'lamp') return { id: 'looks into the flame', thing: leaves.flame };
      return { id: 'listens', here: true, face: part === 'talk' ? up('headman') : undefined, stay: 99 };
    }
    if (swarm.on) {
      const { part } = swarm.state;
      if (part === 'listen') return { id: 'listens to it', here: true, face: [0, 6, -30], does(dt, hands, time) { hands.look(0, 6, -30); hands.listen(time > 1); } };
      if (part === 'basket') return { id: 'takes the basket', here: true, face: up('old_woman'), thing: swarm.take };
      if (part === 'throws') return { id: 'throws', here: true, face: [0, 1.5, -10], does: throws };
      return { id: 'looks up', here: true, face: [0, 7, -30], stay: 99 };
    }
    if (dance.on) return { id: 'dances', here: true, face: [0, 1.5, 0], does: dances };
    if (s.part === 'walks') {
      if (!t.looks) return near([W.pathX(14.5), 14.5]) < .6 ? { id: 'looks: lamps', here: true, face: [0, 1.5, 0], stay: 5, done() { t.looks = true; } } : { id: 'looks: lamps', at: [W.pathX(14.5), 14.5], near: .5, face: [0, 1.5, 0], stay: 5, done() { t.looks = true; } };
      return { id: 'joins them', thing: join };
    }
    return null;
  };
}
