// What happens in the village by day. Until now: he comes through the millet, on the threshing floor there is a heap of grain and a basket, and five people do their work (village.people.js). Before the granary stand a cart and its bullock (village.cart.js).
//   "?scene=village&at=floor" begins on the threshing floor, "&at=meal" at the evening pot (village.meal.js)
import * as W from './village.world.js';
import { clamp } from '../world.js';
import { toGeometry } from '../engine/materials.js';
import { createTouch, WORKING_HAND } from '../hands.js';
import { createWinnowing } from '../winnowing.js';
import { createDirector } from '../director.js';
import { gustAt, makeSheaf } from '../engine/millet.js';
import { createPeople, PEOPLE_MODELS } from './village.people.js';
import { createCart, CART_MODELS } from './village.cart.js';
import { createMeal, MEAL_MODELS, MEAL_SOUNDS } from './village.meal.js';
import { createNames, NAME_SOUNDS, WHO } from './village.names.js';
import { createMorning, MORNING_SOUNDS } from './village.morning.js';
import { createPainter, createStarWall } from './village.wall.js';
import { doDeed } from '../story.js';

export const DAY_SOUNDS = ['rustle', 'lay', 'broom', 'stick', 'gust', 'wind', 'koel', 'bulbul', 'robin', 'flute_ashram', 'voice/3c04', ...MORNING_SOUNDS, ...NAME_SOUNDS, ...MEAL_SOUNDS];
export const DAY_MODELS = [WORKING_HAND, ...PEOPLE_MODELS, ...CART_MODELS, ...MEAL_MODELS];

export async function createDay(ctx, { root, tex, flocks, millet, blocks }) {
  const { engine, player, things, sound, hud, say, phone } = ctx, { camera, U } = engine, eye = camera.position;
  const director = createDirector({ say }), { later } = director, gust = (x, z) => gustAt(W.WIND, x, z, U.uLit.value.z);
  const touch = await createTouch(engine, root);

  // sheaves that lean against one another
  const sheaf = lite => [{ geometry: toGeometry(makeSheaf(lite)), material: millet.still, cast: true, order: 1 }];
  flocks.add(W.SHEAVES, ([x, z, a, lean, size], position, turn, scale) => { position.set(x, W.groundH(x, z) - .02, z); turn.set(-lean, Math.PI / 2 - a, 0, 'YXZ'); scale.setScalar(size); }, sheaf(false), sheaf(true), { simplify: 5 });

  const work = await createWinnowing(ctx, { root, tex, touch, heap: W.GRAIN, clean: W.CLEAN, stands: W.WINNOWS, basket: W.makeBasket(), groundH: W.groundH, gust, wind: W.WIND });
  blocks.push([...W.GRAIN, .55], [...W.CLEAN, .50]);
  const people = await createPeople(ctx, { root, blocks }), cart = await createCart(ctx, { root, blocks }), meal = await createMeal(ctx, { root, tex, people, director });

  const names = createNames(ctx, { people, director, touch, free: () => !morning.on && !meal.on, full: () => !!work.state.held }), morning = createMorning(ctx, { people, director, names }), wall = createStarWall(engine);
  const painter = createPainter({ people, wall, names: Object.keys(WHO), knows: names.knows, free: () => !morning.on && !meal.on && !names.talks });
  names.onLearned(name => painter.wants(name));
  root.add(wall.mesh);

  let s;
  const fresh = () => ({ taught: false, began: -1, hinted: new Set(), nextCall: 6, blew: false, step: 'way' });
  const once = (id, text, seconds = 6) => { if (s.hinted.has(id)) return; s.hinted.add(id); hud.hint(text, seconds); };
  work.done = what => {
    if (what === 'filled') later(.7, () => once('throw', phone ? 'Hold, swing up, and let go when the wind comes' : 'Hold E, look up quickly, and let go when the wind comes', 8));
    if (what === 'thrown' && work.state.throws === 2 && !work.state.good) hud.hint('Watch the field: the tall plants bend before the wind reaches you', 8);
    if (what === 'clean') once('pour', 'It is clean', 4);
  };
  function arrange() { s = fresh(); director.restart(); meal.hide(); touch.hide(); work.begin(); people.begin(); cart.begin(); morning.skip(); names.begin(); painter.begin(); player.burden = false; }
  // The old woman shows him how it is done, when he comes to the heap for the first time
  function teaches() {
    const { old_woman: she } = people;
    if (s.taught || !names.knows('village_child') || morning.on || names.talks || !director.quiet || Math.hypot(player.x - W.GRAIN[0], player.z - W.GRAIN[1]) > 3.0 || Math.hypot(player.x - she.at.x, player.z - she.at.z) > 6) return;
    s.taught = true;
    people.holds('old_woman', true);
    she.does('stand');
    she.face(player.x, player.z);
    const long = director.sayNow('3c04');
    she.talk(long);
    later(long + 2.5, () => { if (names.talks !== 'old_woman') people.holds('old_woman', false); });
  }
  const calls = { yaw: 0, pitch: 0, pull: 0 }, was = { x: 0, z: 0, way: 0 };
  function listen(dt) {
    const g = gust(player.x, player.z), d = Math.abs(player.x - W.riverX(player.z));
    // one hears it come nearer through the field, from its side
    let comes = g * .8, far = 0;
    for (const m of [4, 8, 12, 16]) { const there = gust(player.x - W.WIND.dir[0] * m, player.z - W.WIND.dir[1] * m) * (1 - m / 21); if (there > comes) { comes = there; far = m; } }
    sound.near('wind', .02 + .34 * comes, clamp((far / 8) * (-W.WIND.dir[0] * Math.cos(player.yaw) + W.WIND.dir[1] * Math.sin(player.yaw)), -.8, .8));
    sound.near('stream', .30 / (1 + (Math.max(0, d - 3) / 5) ** 1.6), clamp(.7 * Math.cos(player.yaw), -.7, .7));
    // the plants brush against him
    const went = Math.hypot(player.x - was.x, player.z - was.z);
    was.x = player.x; was.z = player.z;
    if (went < 1 && W.field(player.x, player.z) > .4) { was.way += went; if (was.way > .8) { was.way = 0; sound.play('rustle', .13 + .10 * Math.random(), .1 * Math.random(), .7, undefined, Math.random() * .8 - .4); } } else was.way = .5;
    if (g > .30 && !s.blew) { s.blew = true; sound.play('gust', .30, 0, undefined, undefined, .35 * Math.sin(player.yaw - .9)); sound.play('rustle', .18); }
    if (g < .05) s.blew = false;
    if (director.clock > s.nextCall) { s.nextCall = director.clock + 7 + Math.random() * 11; sound.play(['koel', 'bulbul', 'robin'][Math.random() * 3 | 0], .12 + .10 * Math.random(), 0, undefined, undefined, Math.random() * 1.2 - .6); }
  }
  arrange();
  meal.ended = () => ctx.wipe(() => { arrange(); s.began = 0; const [x, z] = W.WINNOWS; player.stand(x, z, W.floorAt(x, z), Math.atan2(x + 5, z - 11), 0); }); // until the evening is built around it
  const day = {
    work, director, touch, gust, millet, people, cart, meal, names, morning, wall, painter, get state() { return s; },
    get dusk() { return meal.on ? 1 : 0; },
    flicker: t => meal.flicker(t),
    begin(at) {
      arrange();
      s.began = 0;
      // test links into the middle of the day: the morning is over, and by the evening four of them have told him their names
      if (at) names.learn('village_child');
      if (at === 'meal') { for (const name of ['headman', 'village_woman', 'wrestler']) names.learn(name); meal.begin(); }
      if (!at && !names.knows('village_child')) morning.begin();
      painter.begin();
    },
    reset: arrange,
    command() { if (!meal.on && !morning.press() && !names.press()) player.bow(); },
    goal: () => meal.on || morning.on ? null : work.goal,
    guide() { return work.watches ? Object.assign(calls, { yaw: player.yaw, pitch: -.02, pull: 2.4 }) : null; },
    tale: null,
    where: () => '',
    light(height) { work.pixels.value = height; meal.light(height); },
    idle(dt) { work.update(dt); people.update(dt, eye); cart.update(dt, eye); meal.update(dt); },
    sift() { people.sift(); cart.sift(); },
    pretend(name) {
      arrange();
      if (name === 'meal') meal.begin();
      for (let i = 0; i < 20; i++) { people.update(.05, eye); cart.update(.05, eye); }
      for (let i = 0; i < 40; i++) meal.update(.05);
      millet.trail.forget();
      if (name === 'trail') for (let i = 0; i <= 60; i++) millet.trail.walks(2 + 8 * i / 60, 24.5 - i / 12 + 1.2 * Math.sin(i / 10), U.uLit.value.z); // somebody has just walked through the field
      if (/^throw/.test(name ?? '')) { player.x = eye.x; player.z = eye.z; player.yaw = camera.rotation.y; player.toPitch = camera.rotation.x; camera.updateMatrixWorld(); work.pose({ throw: .55, throw2: 1.1 }[name] ?? .5); for (let i = 0; i < 20; i++) touch.update(.05); } },
    update(dt) {
      if (s.began >= 0) s.began += dt;
      director.update(dt);
      player.burden = false;
      player.low = meal.low || work.kneels;
      player.still = meal.on || work.still || !!things.working?.kneel;
      camera.updateMatrixWorld();
      work.update(dt);
      people.update(dt, eye);
      cart.update(dt, eye);
      meal.update(dt);
      morning.update(dt);
      names.update(dt, !morning.on && !meal.on);
      if (morning.on) { const now = morning.part === 'greet'; hud.setVoice(now ? 'Greet' : 'Bow'); hud.openVoice(now); }
      painter.update(dt);
      teaches();
      touch.update(dt);
      if (!meal.on) listen(dt);
    },
    leave() { names.hide(); touch.leave(); people.leave(); cart.leave(); meal.leave(); },
  };
  return day;
}
