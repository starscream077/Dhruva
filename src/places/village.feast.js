// The darkest night of autumn and the morning after it: hundreds of lamps (village.lamps.js), a dance (village.dance.js), a cloud that is not a cloud (village.swarm.js),
// and the way on (village.leaves.js).
//   "?scene=lamps" begins on the path through the field, "&at=swarm" with the basket in his hands, "&at=leaves" on the last morning; "&at=dance" in the circle
import * as W from './village.world.js';
import { createTouch, WORKING_HAND } from '../hands.js';
import { createDirector } from '../director.js';
import { createPeople, PEOPLE_MODELS } from './village.people.js';
import { createNames, NAME_SOUNDS, WHO } from './village.names.js';
import { createStarWall, createPainter } from './village.wall.js';
import { createShawl } from './village.shawl.js';
import { createLamps } from './village.lamps.js';
import { createDance, DANCE_SOUNDS } from './village.dance.js';
import { createSwarm, SWARM_MODELS, SWARM_SOUNDS } from './village.swarm.js';
import { createLeaves, LEAVE_SOUNDS } from './village.leaves.js';
import { createFeastTale } from './village.tale.feast.js';
import { createPot } from './village.pot.js';
import { MEAL_MODELS, PARROT } from './village.meal.js';
import { createParrot } from '../creatures.js';
import { createSash } from '../sash.js';
import { createLampLight } from '../engine/lamplight.js';
import { createWind, FIREFLIES, LEAVES } from '../wind.js';
import { createHelp } from '../help.js';
import { loadShape, unloadModel } from '../models.js';
import { clamp, smooth } from '../world.js';
import { AREA } from './village.nights.js';

export const FEAST_SOUNDS = [...new Set(['rustle', 'lay', 'wind', 'squawk', 'wings', 'voice/3e01', ...NAME_SOUNDS, ...DANCE_SOUNDS, ...SWARM_SOUNDS, ...LEAVE_SOUNDS])];
export const FEAST_MODELS = [...new Set([WORKING_HAND, 'cauldron', ...PEOPLE_MODELS, ...MEAL_MODELS, ...SWARM_MODELS])];
const START = 20.5, PERCH = [2.3, 9.9];                // where he comes from; where the parrot watches the dance
const WHERE = { walks: 'Every lamp in the village is lit. I can hear a drum.', joins: 'They are dancing on the threshing floor, and there is a gap in the circle.', dances: 'I am dancing. I think.', sky: 'The stars are going out, along one edge of the sky.', listen: 'That is no cloud. I should listen to it.', basket: 'The old woman is bringing me the winnowing basket.', throws: 'The swarm is eating the light of the lamps, row by row. Breathe in, and throw it up, and let the wind decide.', turned: 'The wind has taken them.', lit: 'The lamps are burning again.' };

export async function createFeast(ctx, { root, tex, millet, blocks }) {
  const { engine, player, things, sound, hud, say, phone, input, pipeline } = ctx, { camera } = engine, eye = camera.position, director = createDirector({ say }), { later } = director, ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z);
  const touch = await createTouch(engine, root), people = await createPeople(ctx, { root, blocks }), light = createLampLight(engine, AREA), lamps = createLamps(ctx, { root, light }), wall = createStarWall(engine), shawl = createShawl(engine, root, people.headman), pot = await createPot(ctx, { root, tex }), sash = createSash(engine);
  root.add(wall.mesh, sash.group);
  const birds = await Promise.all(Object.entries(PARROT).map(([name, how]) => loadShape(name, how))), parrot = createParrot(engine, { sit: birds[0], fly: birds[1], sound });
  root.add(parrot.group);
  let swarm = null, leaves = null;
  const names = createNames(ctx, { people, director, touch, free: () => s.part === 'walks' || (leaves.on && !leaves.talks), full: () => !!swarm?.carries }), painter = createPainter({ people, wall, names: Object.keys(WHO), knows: names.knows, free: () => false });
  const dance = await createDance(ctx, { root, people, director, touch });
  swarm = await createSwarm(ctx, { root, tex, people, director, touch, lamps, dance, parrot });
  leaves = createLeaves(ctx, { root, people, director, touch, lamps, pot, wall, sash, names });
  const hearth = [pot.at[0], pot.at[2], 0];
  blocks.push(hearth);

  const solid = [...W.HOUSES.map(([x, z]) => [x, z, 3.2]), [...W.GRANARY, 2.0], [...W.WELL, 1.2]], flies = createWind(ctx, root, FIREFLIES, { floorAt: W.floorAt, solid }), blows = createWind(ctx, root, LEAVES, { floorAt: W.floorAt, solid }), night = createHelp(ctx, { wind: flies, mutter: () => {} }), day = createHelp(ctx, { wind: blows, mutter: () => {} });
  let s;
  const fresh = () => ({ part: '', time: 0, tale: {}, said: false });
  s = fresh();
  const go = part => { s.part = part; s.time = 0; };
  const join = things.add({ at: [dance.PLACE[0], ground(...dance.PLACE) + 1.0, dance.PLACE[1]], size: .6, mark: [dance.PLACE[0], ground(...dance.PLACE) + 1.3, dance.PLACE[1]], word: 'Join the dance', icon: 'hand', ready: () => s.part === 'walks' && director.quiet, use() { go('dances'); dance.begin(); } });
  function arrange() {
    s = fresh();
    director.restart(); dance.hide(); swarm.hide(); leaves.hide(); lamps.hide(); pot.show(''); touch.hide(); sash.begin(); night.reset(); day.reset(); names.begin(); people.begin(); painter.begin(); shawl.worn(true); hearth[2] = 0;
    for (const name of people.names) people.holds(name, true);
    player.burden = false; player.roll = 0; sound.near('festival', 0, 0); sound.near('locusts', 0, 0);
    parrot.group.visible = true;
    parrot.sitAt(PERCH[0], ground(...PERCH) + .02, PERCH[1], Math.PI);
  }
  // the whole floor sees the last step, and then somebody looks up
  dance.ended = () => { go('sky'); later(3.0, () => swarm.begins()); };
  leaves.alone = () => { parrot.group.visible = false; };
  swarm.ended = () => ctx.wipe(() => { arrange(); morning(); });
  function morning() { go('leaves'); hearth[2] = .42; leaves.begin(); parrot.sitAt(-9.9, ground(-9.9, -6.5), -6.5, 2.4); names.knowsHer(); }

  const feast = {
    people, director, touch, lamps, lights: light, dance, get swarm() { return swarm; }, get leaves() { return leaves; }, names, wall, shawl, sash, pot, parrot, join,
    get state() { return s; }, get hour() { return leaves.on ? 'dawn' : 'feast'; }, get dusk() { return 0; }, get fire() { return pot.on ? 1 : 0; }, flicker: t => pot.flicker(t), get dims() { return leaves.on ? leaves.dims : 1 - .55 * swarm.heard; },
    lamp: null,
    get tale() { return tale; },
    begin(at) {
      arrange();
      for (const name of Object.keys(WHO).slice(0, 4)) names.learn(name);
      painter.begin();
      if (at === 'leaves') { morning(); return; }
      lamps.begin();
      sound.mood({ forest: 0, village: 0, tanpura: 0, night: 0 }, 1);
      if (at === 'swarm') { go('sky'); swarm.again(); return; }
      dance.gathers();
      go('walks');
      if (at === 'dance') { player.stand(...dance.PLACE, W.floorAt(...dance.PLACE), 0, 0); join.use(); return; }
      player.stand(W.pathX(START), START, W.floorAt(W.pathX(START), START), Math.atan2(W.pathX(START) - W.pathX(START - 6), 6) * .6, .02);
      later(1.6, () => director.sayNow('3e01'));
    },
    reset: arrange,
    command() {
      if (dance.on) return;
      if (swarm.on) { if (swarm.state.part === 'listen' || swarm.talks) return; player.bow(); return; }
      if (!names.press()) player.bow();
    },
    goal: () => leaves.on ? leaves.goal : s.part === 'walks' ? join : null,
    // after a throw his eyes come down again, or he would not see what the wind does
    guide() {
      if (dance.leads) return dance.leads;
      if (leaves.on) return leaves.guide();
      const look = swarm.look; if (look && swarm.state.part === 'sky') { led.yaw = Math.atan2(eye.x - look[0], eye.z - look[2]); led.pitch = .24; led.pull = .9; return led; }
      if (swarm.state.part === 'basket') { const { x, y, z } = people.old_woman.at; led.yaw = Math.atan2(eye.x - x, eye.z - z); led.pitch = Math.atan2(y + 1.15 - eye.y, Math.hypot(x - eye.x, z - eye.z)); led.pull = 1.2; return led; }
      if (swarm.state.part === 'throws' || swarm.state.part === 'turned') { const [x, z] = swarm.STANDS; stays.vx = (x - player.x) * 2; stays.vz = (z - player.z) * 2; stays.yaw = 0; stays.pitch = swarm.state.holding ? -.05 : .05; stays.pull = swarm.state.holding ? 0 : swarm.state.looks > 0 && swarm.state.looks < 2.05 ? 3.2 : .5; return stays; }
      return null;
    },
    where: () => leaves.on ? leaves.where() : WHERE[swarm.on ? swarm.state.part : s.part === 'walks' && player.z < 13 ? 'joins' : s.part] ?? '',
    light() {},
    idle(dt) { people.update(dt, eye); lamps.update(dt); dance.update(dt); pot.update(dt); parrot.update(dt, eye); shawl.update(); },
    sift() { if (leaves.on) people.sift(); else people.sift(7.5, 14); }, // by lamplight nobody sees the difference
    pretend(name) { const at = { swarm: 'swarm', eats: 'swarm', leaves: 'leaves', sash: 'leaves' }[name] ?? null; feast.begin(at); for (let i = 0; i < 50; i++) { director.clock = -99; if (dance.shown) dance.update(.05); if (swarm.on) { swarm.update(.05); } if (name === 'eats') { swarm.state.front = -6; lamps.reached(-6); } if (leaves.on) leaves.update(.05); people.update(.05, eye); lamps.update(.05); pot.update(.05); } shawl.update(); },
    update(dt) {
      s.time += dt;
      director.update(dt);
      player.burden = false;
      player.low = dance.on ? dance.low : leaves.low;
      player.roll = dance.roll;
      player.still = dance.still || swarm.still || leaves.still || !!things.working?.kneel;
      camera.updateMatrixWorld();
      people.update(dt, eye, !!ctx.tour?.drives);
      dance.update(dt);
      if (swarm.on) { swarm.listens((input.voice.down || ctx.tour.listens) && !things.working); swarm.update(dt); }
      leaves.update(dt);
      pot.update(dt);
      lamps.update(dt);
      parrot.update(dt, eye);
      names.update(dt, s.part === 'walks' || (leaves.on && !leaves.talks));
      shawl.update();
      sash.look(player, W.floorAt, leaves.on && !leaves.still && ctx.tour?.drives !== true, dt);
      const help = leaves.on ? day : night;
      help.update(dt, ctx.tour.drives ? null : feast.goal(), { busy: !!things.working || !!names.talks || player.still || player.inAir, quiet: director.quiet && !director.expecting });
      touch.update(dt);
      const d = Math.hypot(player.x - W.FLOOR[0], player.z - W.FLOOR[1]), river = Math.abs(player.x - W.riverX(player.z));
      if (!leaves.on) sound.near('festival', dance.state.plays ? .42 / (1 + (d / 9) ** 1.7) : dance.shown && !swarm.on ? .16 : 0, 0);
      sound.near('stream', .34 / (1 + (Math.max(0, river - 3) / 5) ** 1.6), .5 * Math.cos(player.yaw));
    },
    leave() { names.hide(); touch.leave(); swarm.leave(); dance.leave(); lamps.hide(); light.leave(); shawl.leave(); sash.leave(); people.leave(); MEAL_MODELS.forEach(unloadModel); unloadModel('cauldron'); player.roll = 0; removeEventListener('keydown', keys); canvas.removeEventListener('pointerdown', taps); },
  };
  const led = { yaw: 0, pitch: 0, pull: 1 }, stays = { yaw: 0, pitch: 0, pull: 1, vx: 0, vz: 0 };
  // left and right in the dance: the two halves of the screen, or A and D
  const canvas = engine.renderer.domElement, side = { KeyA: 1, ArrowLeft: 1, KeyD: -1, ArrowRight: -1 };
  const keys = e => { if (!e.repeat && side[e.code] && dance.on && input.on) dance.press(side[e.code]); };
  const taps = e => { if (!dance.on || !input.on) return; if (phone || e.pointerType === 'touch') dance.press(e.clientX < innerWidth / 2 ? 1 : -1); else if (e.button === 0) dance.press(1); else if (e.button === 2) dance.press(-1); };
  addEventListener('keydown', keys);
  canvas.addEventListener('pointerdown', taps);
  const tale = createFeastTale({ state: () => s, player, dance, swarm, leaves, join, people });
  arrange();
  void clamp; void smooth; void pipeline; void millet;
  return feast;
}
