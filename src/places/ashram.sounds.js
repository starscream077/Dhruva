// Where everything that sounds in the ashram is, so that Dhruva can find it with his eyes shut (src/ears.js).
import * as W from './ashram.world.js';
import { createEars } from '../ears.js';
import { LINES } from '../lines.js';

const STRIDE = .62; // metres between two steps of somebody who walks

export function createSounds(ctx, root, { nandan, sage, parrot, work, friends }) {
  const { player, sound } = ctx, points = [];
  for (let x = -19; x <= 19; x += 1) points.push([x, W.waterY(x) + .12, W.streamZ(x)]);
  const ears = createEars(ctx, root, { bands: [{ points, high: 2.2 }] }), { hear } = ears;
  const head = who => [who.at.x, who.at.y + 1.45, who.at.z], cow = [W.COW[0], W.groundH(...W.COW) + 1.0, W.COW[1] + .75], hearth = [W.HEARTH[0], W.groundH(...W.HEARTH) + .35, W.HEARTH[1]], of = who => [who.at.x, who.at.y + .25, who.at.z];
  const { monkey, elephant } = friends, big = () => [elephant.at.x, elephant.at.y + .9, elephant.at.z];
  // the sounds that come from somewhere: who makes them, and what they look like
  const FROM = {
    moo: () => [cow, 'beast', 1], snort: () => [cow, 'beast', .8], milk: () => [[work.cowSide[0] - .6, cow[1] - .5, work.cowSide[1]], 'work', .5],
    squawk: () => [of(parrot), 'bird', 1], wings: () => [of(parrot), 'bird', .6], monkey: () => [of(monkey), 'bird', .8],
    trumpet: () => [big(), 'beast', 1], purr: () => [big(), 'beast', .7], spray: () => [big(), 'work', .8],
    hiss: () => [hearth, 'fire', 1], sparks: () => [hearth, 'fire', .8], chew: () => [hearth, 'work', .5],
  };
  const WHO = { ND: () => head(nandan), SG: () => head(sage), P: () => of(parrot) };
  let grazes = 1, burns = 0, sings = 2, said = null;
  const walkers = [nandan, sage].map(who => ({ who, x: 0, z: 0, gone: 0 }));
  sound.heard = (name, gain) => {
    if (gain < .05) return;
    if (name.startsWith('voice/')) { const line = LINES[name.slice(6).split('_')[0]], from = line && WHO[line.who]; if (from) said = { from, left: line.voice ?? 1, next: 0 }; return; }
    const it = FROM[name]?.();
    if (it) hear(...it[0], it[1], it[2]);
  };
  return {
    ears,
    update(dt, night) {
      ears.update(dt);
      for (const w of walkers) { // every step of theirs
        const { x, y, z } = w.who.at, d = Math.hypot(x - w.x, z - w.z);
        w.x = x; w.z = z;
        if (d > 1) continue; // he was put somewhere else
        if ((w.gone += d) > STRIDE) { w.gone = 0; hear(x, y + .05, z, 'step', .9); }
      }
      if ((grazes -= dt) < 0) { grazes = 1.9 + .5 * Math.random(); if (!night) hear(...cow, 'beast', .75); } // she chews, slowly
      if (!night && (burns -= dt) < 0) { burns = .28 + .3 * Math.random(); hear(hearth[0] + .2 * (Math.random() - .5), hearth[1], hearth[2] + .2 * (Math.random() - .5), 'fire', .7); }
      if (!night && (sings -= dt) < 0) { sings = 1.5 + 3.5 * Math.random(); const a = Math.random() * 6.28, r = 13 + 6 * Math.random(); hear(Math.cos(a) * r, 4 + 4 * Math.random(), Math.sin(a) * r - 2, 'bird', .6); }
      if (said && (said.left -= dt) > 0) { if ((said.next -= dt) < 0) { said.next = .55; hear(...said.from(), 'voice', 1); } } else said = null;
    },
    leave() { if (sound.heard) sound.heard = null; ears.stop(); player.still = false; },
  };
}
