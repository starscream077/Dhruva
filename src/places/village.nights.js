// Two nights in the village: first the elephants (village.herd.js), and two nights later riders with covered faces (village.riders.js).
//   "?scene=visitors" begins with the elephants, "&at=riders" with the riders, "&at=field" after them, when it is quiet again
// This file builds what both nights share: the people, the torches and their light, help that grows, and what he mutters.
import * as W from './village.world.js';
import { createTouch, WORKING_HAND } from '../hands.js';
import { createDirector } from '../director.js';
import { createPeople, PEOPLE_MODELS } from './village.people.js';
import { createNames, NAME_SOUNDS, WHO } from './village.names.js';
import { createStarWall, createPainter } from './village.wall.js';
import { createShawl } from './village.shawl.js';
import { createHerd, HERD_MODELS, HERD_SOUNDS } from './village.herd.js';
import { createRiders, RIDER_MODELS, RIDER_SOUNDS } from './village.riders.js';
import { createTorches } from '../torches.js';
import { createLampLight } from '../engine/lamplight.js';
import { createWind, FIREFLIES } from '../wind.js';
import { createHelp } from '../help.js';
import { createNightTale } from './village.tale.nights.js';
import { smooth } from '../world.js';

export const NIGHT_SOUNDS = [...new Set(['rustle', 'lay', 'night', 'owl', 'frog', 'wind', ...NAME_SOUNDS, ...HERD_SOUNDS, ...RIDER_SOUNDS])];
export const NIGHT_MODELS = [...new Set([WORKING_HAND, ...PEOPLE_MODELS, ...HERD_MODELS, ...RIDER_MODELS])];
export const AREA = [-34, -38, 76];               // the square for the light of many flames: a corner, metres
const BED = [-9.75, 4.75], FEET = Math.atan2(9.75, .6), LOW = 1.27; // where he sleeps, as in village.games.js

export async function createNights(ctx, { root, tex, millet, blocks, stands }) {
  const { engine, player, things, sound, hud, say } = ctx, { camera } = engine, eye = camera.position, director = createDirector({ say });
  const touch = await createTouch(engine, root), people = await createPeople(ctx, { root, blocks }), light = createLampLight(engine, AREA), torches = createTorches(ctx, root, light, 9, { tex }), wall = createStarWall(engine), shawl = createShawl(engine, root, people.headman);
  root.add(wall.mesh);
  let herd = null, riders = null;
  const busy = () => (herd?.talks || riders?.talks) ?? false, names = createNames(ctx, { people, director, touch, free: () => !busy(), full: () => herd.has });
  const painter = createPainter({ people, wall, names: Object.keys(WHO), knows: names.knows, free: () => false });
  [herd, riders] = [await createHerd(ctx, { root, people, director, touch, names, millet, torches, blocks }), await createRiders(ctx, { root, tex, people, director, touch, torches, millet, blocks, stands })];

  const solid = [...W.HOUSES.map(([x, z]) => [x, z, 3.2]), [...W.GRANARY, 2.0], [...W.WELL, 1.2]], wind = createWind(ctx, root, FIREFLIES, { floorAt: W.floorAt, solid }), help = createHelp(ctx, { wind, mutter: () => mutters() });
  const now = () => riders?.on ? riders : herd.on ? herd : null;
  let s;
  const fresh = () => ({ part: '', up: 1, tale: {}, said: new Set(), owl: 6, began: -1 });
  s = fresh();
  function mutters() {
    const id = now()?.mutter?.();
    if (!id || s.said.has(id) || !director.quiet || director.expecting) return;
    s.said.add(id);
    director.sayNow(id);
  }
  function arrange() {
    s = fresh();
    director.restart(); herd.hide(); riders?.hide(); torches.clear(); touch.hide(); help.reset(); names.begin(); painter.begin(); people.begin();
    shawl.worn(true);
    player.burden = false; player.roll = 0;
    for (const name of people.names) { people.holds(name, true); people[name].vanish(); } // everybody sleeps
  }
  function wakes(lying) {
    const y = W.floorAt(...BED);
    s.up = 0;
    player.stand(...BED, y, FEET + Math.PI + .35, .05);
    player.low = player.sunk = lying;
  }
  const night = {
    people, director, touch, torches, herd, riders, names, wall, shawl, help, wind, lights: light,
    get state() { return s; }, get hour() { return 'night'; }, get dusk() { return 0; }, get fire() { return 0; }, flicker: () => 1,
    get lamp() { const t = torches.list[0]; return t.burns > .02 ? { at: t.tip, strength: 12 * t.burns * torches.flicker(0) } : null; },
    get tale() { return createdTale; },
    begin(at) {
      arrange();
      s.began = 0;
      for (const name of ['village_child', 'headman', 'village_woman', 'wrestler']) names.learn(name); // whoever comes here by a test link knows them too
      painter.begin();
      sound.mood({ forest: 0, village: 0, tanpura: .10, night: .55 }, 1);
      if (at === 'riders' || at === 'field') later(at);
      else { herd.begin(); wakes(LOW); }
    },
    reset: arrange,
    command() { if (!now()?.press?.() && !names.press()) player.bow(); },
    goal: () => now()?.goal ?? null,
    guide: () => now()?.guide?.() ?? null,
    where: () => now()?.where() ?? '',
    light(height) { herd.light(height); riders.light(height); },
    idle(dt) { people.update(dt, eye); shawl.update(); herd.idle(dt); torches.update(dt); shines(); },
    sift() { people.sift(); riders.sift(); },
    pretend(name) { night.begin(name === 'riders' ? 'riders' : null); for (let i = 0; i < 40; i++) { s.up = 1; if (riders.on) riders.update(.05); else herd.update(.05); people.update(.05, eye); torches.update(.05); } player.low = 0; shawl.update(); shines(); },
    update(dt) {
      s.began += dt;
      director.update(dt);
      player.burden = false;
      if (s.up < 1 && s.began > 2.0) s.up = Math.min(1, s.up + dt / 1.5);
      player.low = now()?.low || LOW * (1 - smooth(0, 1, s.up));
      player.pace = 1;
      player.roll = now()?.roll ?? 0;
      player.still = s.up < 1 || !!now()?.still;
      camera.updateMatrixWorld();
      people.update(dt, eye, !!ctx.tour?.drives);
      herd.update(dt);
      riders?.update(dt);
      torches.update(dt);
      shines();
      names.update(dt, !busy() && !now()?.words);
      shawl.update();
      if ((s.owl -= dt) < 0) { s.owl = 14 + 16 * Math.random(); sound.play(Math.random() < .5 ? 'owl' : 'frog', .10 + .08 * Math.random(), 0, undefined, undefined, Math.random() * 1.4 - .7); }
      help.update(dt, ctx.tour.drives ? null : night.goal(), { busy: !!things.working || !!names.talks || player.still || player.inAir, quiet: director.quiet && !director.expecting });
      touch.update(dt);
      const d = Math.abs(player.x - W.riverX(player.z));
      sound.near('stream', .34 / (1 + (Math.max(0, d - 3) / 5) ** 1.6), .5 * Math.cos(player.yaw));
    },
    leave() { names.hide(); touch.leave(); herd.leave(); riders?.leave(); light.leave(); shawl.leave(); people.leave(); player.roll = 0; },
  };
  function shines() { light.clear(); torches.shines(1); riders?.shines?.(); light.send(1); }
  const createdTale = createNightTale({ state: () => s, player, people, herd, riders: () => riders, names, quiet: () => director.quiet && !director.expecting });
  function later(at) { s.up = 1; player.low = player.sunk = 0; riders.begin(at); ctx.safe(at); }
  herd.ended = () => ctx.wipe(() => { arrange(); s.began = 0; sound.near('herd_drinks', 0, 0); later('riders'); });
  arrange();
  return night;
}
