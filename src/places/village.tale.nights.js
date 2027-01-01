// Story mode in the two nights (src/storymode.js): what Dhruva does by himself, worked out anew from what has happened so far.
import * as W from './village.world.js';

export function createNightTale({ state, player, people, herd, riders, names, quiet }) {
  const up = name => { const p = people[name], e = p.bones.head.matrixWorld.elements; return [e[12], e[13], e[14]]; };
  const near = ([x, z]) => Math.hypot(x - player.x, z - player.z);
  const beast = i => { const { at } = herd.herd[i].beast; return [at.x, at.y + 1.2, at.z]; };
  // he walks no faster than they follow
  const leads = ([x, z]) => (dt, hands) => {
    const d = near([x, z]) || 1, { at } = herd.herd[1].beast, waits = near([at.x, at.z]) > 9.5 || herd.state.scared > 0;
    if (waits) { hands.walk(0, 0); hands.look(at.x, at.y + 1.6, at.z); return; }
    hands.walk((x - player.x) / d * 1.15, (z - player.z) / d * 1.15);
    hands.look(x, W.floorAt(x, z) + 1.2, z);
  };
  void names;
  return function next() {
    const s = state();
    if (s.up < 1) return null;
    if (riders()?.on) return riders().tale();
    const { part } = herd.state;
    if (part === 'wakes') return { id: 'listens', here: true, face: up('headman'), stay: 99 };
    if (part === 'torch') return { id: 'takes the torch', thing: herd.take, waits: !quiet() };
    if (part === 'field') return { id: 'goes to the field', at: [2.2, 11.4], near: .7, face: beast(0), stay: 99 };
    if (part === 'meets') return { id: 'looks at her', here: true, face: beast(0), stay: 99 };
    if (part === 'asks') return herd.state.asked ? { id: 'waits for them', here: true, face: beast(1), stay: 99 } : { id: 'asks them', here: true, face: beast(1), yours: 'ask' };
    if (part === 'leads') { const { mark } = herd.goal; return { id: 'leads them', here: true, face: mark, does: leads([mark[0], mark[2]]) }; }
    return { id: 'watches them', here: true, face: beast(0), stay: 99 };
  };
}
