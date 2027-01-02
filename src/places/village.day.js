// What happens in the village by day. Until now: he comes through the millet, on the threshing floor there is a heap of grain and a basket, and five people do their work (village.people.js). Before the granary stand a cart and its bullock (village.cart.js).
//   "?scene=village&at=floor" begins on the threshing floor, "&at=cook" in the evening beside the old woman (village.cook.js), "&at=meal" when everybody eats (village.meal.js), "&at=games" the morning after, "&at=match" the game (village.games.js)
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
import { createWind, LEAVES } from '../wind.js';
import { createHelp } from '../help.js';
import { LINES } from '../lines.js';
import { createTale } from './village.tale.js';
import { createPot } from './village.pot.js';
import { createCooking, COOK_SOUNDS } from './village.cook.js';
import { createNames, NAME_SOUNDS, WHO } from './village.names.js';
import { createMorning, MORNING_SOUNDS } from './village.morning.js';
import { createPainter, createStarWall } from './village.wall.js';
import { createGames, GAMES_SOUNDS } from './village.games.js';
import { unloadModel } from '../models.js';

export const DAY_SOUNDS = ['rustle', 'lay', 'broom', 'stick', 'gust', 'wind', 'koel', 'bulbul', 'robin', 'harvest', 'squawk', 'wings', 'voice/3c04', 'voice/3c20', 'voice/3c21', 'voice/3c23', ...MORNING_SOUNDS, ...NAME_SOUNDS, ...COOK_SOUNDS, ...MEAL_SOUNDS, ...GAMES_SOUNDS];
export const DAY_MODELS = [WORKING_HAND, ...PEOPLE_MODELS, ...CART_MODELS, 'cauldron', ...MEAL_MODELS];

// What he mutters when he does not know how to go on, and what the pause screen says he was doing: a line he mutters, or a sentence of its own
const MUTTERS = { field: '3c20', throws: '3c21', names: '3c23' };
const WHERE = { way: 'There is a village behind the millet. I am walking there.', talks: 'They are looking at my hands.', greet: 'A boy has asked me my name. I have never asked anybody for theirs.', pours: 'The basket is clean. I am pouring it out.', harvest: 'I am winnowing. Most of it is waiting for the wind.', fire: 'The harvest is in. The old woman has lit a fire in the courtyard.', cook: 'I am cooking beside the old woman. I watch the pot, and her eyebrow.', meal: 'They are eating what I cooked. Nobody has said anything yet.' };
const TUNE = { first: 5, pause: 80, gain: .34 };       // the harvest tune: seconds after the morning, seconds of quiet between, how loud
const POST = [W.FLOOR[0] + .10, W.groundH(W.FLOOR[0], W.FLOOR[1]) + 1.46, W.FLOOR[1] - 1.9]; // where the parrot sits by day

export async function createDay(ctx, { root, tex, flocks, millet, blocks }) {
  const { engine, player, things, sound, hud, say, phone } = ctx, { camera, U } = engine, eye = camera.position;
  const director = createDirector({ say }), { later } = director, gust = (x, z) => gustAt(W.WIND, x, z, U.uLit.value.z);
  const touch = await createTouch(engine, root);

  // sheaves that lean against one another
  const sheaf = lite => [{ geometry: toGeometry(makeSheaf(lite)), material: millet.still, cast: true, order: 1 }];
  flocks.add(W.SHEAVES, ([x, z, a, lean, size], position, turn, scale) => { position.set(x, W.groundH(x, z) - .02, z); turn.set(-lean, Math.PI / 2 - a, 0, 'YXZ'); scale.setScalar(size); }, sheaf(false), sheaf(true), { simplify: 5 });

  const work = await createWinnowing(ctx, { root, tex, touch, heap: W.GRAIN, clean: W.CLEAN, stands: W.WINNOWS, yard: [...W.FLOOR, W.ROUND - .45], basket: W.makeBasket(), groundH: W.groundH, gust, wind: W.WIND });
  const heaps = [[...W.GRAIN, .55], [...W.CLEAN, .50]];
  blocks.push(...heaps);
  const people = await createPeople(ctx, { root, blocks }), cart = await createCart(ctx, { root, blocks }), pot = await createPot(ctx, { root, tex });
  let meal = null, cook = null, games = null;

  const names = createNames(ctx, { people, director, touch, free: () => !morning.on && !meal.on && !cook.on && !games.talks, full: () => !!work.state.held || games.carries, busy: name => !!games?.needs(name) }), morning = createMorning(ctx, { people, director, names }), wall = createStarWall(engine);
  const painter = createPainter({ people, wall, names: Object.keys(WHO), knows: names.knows, free: () => !morning.on && !meal.on && !cook.on && !names.talks && !games.on });
  meal = await createMeal(ctx, { root, people, director, pot, names });
  cook = createCooking(ctx, { root, people, director, touch, pot, then: () => ctx.wipe(() => { cook.hide(); eats(); }) });
  games = await createGames(ctx, { root, tex, people, director, touch, names, work, painter, parrot: meal.parrot });
  names.onLearned(name => painter.wants(name));
  root.add(wall.mesh);

  // ---------- help that grows (src/help.js): the wind, a word, and the parrot who flies ahead ----------
  const { parrot } = meal, EAVES = W.eaves().filter(([, , , , v]) => v === 1), solid = [...W.HOUSES.map(([x, z]) => [x, z, 3.2]), [...W.GRANARY, 2.0], [...W.WELL, 1.2]], wind = createWind(ctx, root, LEAVES, { floorAt: W.floorAt, solid });
  const help = createHelp(ctx, { wind, mutter: () => mutters(), ahead: () => parrotHelps() });
  const place = () => games.on ? 'games' : meal.on ? 'meal' : cook.on ? 'cook' : morning.on ? { way: 'way', greet: 'greet' }[morning.part] ?? 'talks' : s.harvested ? names.count < 7 ? 'names' : 'fire' : work.state.load > 0 ? work.state.chaff > .10 ? 'throws' : 'pours' : work.state.left === 4 ? 'field' : 'harvest';
  function mutters() {
    const id = MUTTERS[place()];
    if (!id || s.said.has(id) || !director.quiet || director.expecting) return;
    s.said.add(id);
    director.sayNow(id);
  }
  function parrotHelps() { // he sits down on the edge of a roof, or on the post, whichever is nearest, and calls
    if (parrot.flying) return;
    const [x, , z] = help.mark, far = ([px, , pz]) => Math.hypot(px - x, pz - z), [px, py, pz] = [POST, ...EAVES.map(([a, b, c]) => [a, b + .06, c])].reduce((a, b) => far(b) < far(a) ? b : a), cry = () => { const side = .8 * ((px - player.x) * Math.cos(player.yaw) - (pz - player.z) * Math.sin(player.yaw)) / (Math.hypot(px - player.x, pz - player.z) || 1); for (const t of [0, 1]) later(t, () => { parrot.chatter(.5); sound.play('squawk', .5, 0, undefined, undefined, side); }); };
    if (Math.hypot(parrot.at.x - px, parrot.at.z - pz) < .3) cry(); else { sound.play('wings', .4); parrot.flyTo(px, py, pz, Math.atan2(player.x - px, player.z - pz), cry); }
  }

  let s;
  const fresh = () => ({ tuneAt: TUNE.first, said: new Set(), stands: 0, throws: 0, taught: false, harvested: false, tale: {}, began: -1, hinted: new Set(), nextCall: 6, blew: false, step: 'way' });
  const once = (id, text, seconds = 6) => { if (s.hinted.has(id)) return; s.hinted.add(id); hud.hint(text, seconds); };
  work.done = what => {
    if (what === 'filled') later(.7, () => once('throw', phone ? 'Hold, swing up, and let go when the wind comes' : 'Hold E, look up quickly, and let go when the wind comes', 8));
    if (what === 'thrown' && work.state.throws === 2 && !work.state.good) hud.hint('Watch the field: the tall plants bend before the wind reaches you', 8);
    if (what === 'clean') once('pour', 'It is clean', 4);
  };
  // ---------- from the harvest to the evening ----------
  const TO_THE_FIRE = [[1.6, 1.6], [0, -3.4], [-3.4, -7.9]], [hx, hy, hz] = pot.at;
  const begins = things.add({ at: [hx, hy + .45, hz], size: .5, mark: [hx, hy + 1.0, hz], low: true, word: 'Cook', icon: 'pot', ready: () => s.harvested && !names.talks && !meal.on && !cook.on && !games.on, use() { ctx.wipe(() => evening()); } });
  blocks.push([hx, hz, .42]);
  function evening() { ctx.safe('cook'); work.rests(); sound.fadeOut('harvest', 1.5); painter.begin(); names.hide(); director.restart(); cook.begin(); }
  function eats() {
    sound.fadeOut('harvest', .5);
    ctx.safe('meal');
    director.restart();
    const unknown = ['headman', 'village_woman', 'wrestler'].filter(name => !names.knows(name));
    if (unknown.length) meal.gathers(unknown, () => ctx.wipe(() => { director.restart(); meal.begin(); })); else meal.begin();
  }
  // The last grain is clean: the old woman goes ahead and lights the fire. He may take his time
  function harvested() {
    if (s.harvested || work.state.left > 0 || work.state.load > 0 || names.talks || !director.quiet || work.still) return;
    s.harvested = true;
    people.holds('old_woman', true);
    people.old_woman.does('stand');
    later(1.5, () => { people.old_woman.walk([...TO_THE_FIRE, [hx + 1.5, hz + .9]], () => { people.old_woman.face(hx, hz); people.old_woman.does('sit'); }, { fast: .84 }); pot.show('burns'); pot.thick = 0; pot.boils = .1; });
  }
  function arrange() { s = fresh(); director.restart(); games.hide(); heaps.forEach((h, i) => { h[2] = [.55, .50][i]; }); meal.hide(); cook.hide(); pot.show('cold'); pot.thick = 0; pot.boils = 0; touch.hide(); work.begin(); people.begin(); cart.begin(); morning.skip(); help.reset(); parrot.sitAt(...POST, .3); names.begin(); painter.begin(); player.burden = false; }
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
  // the next morning: the harvest is in, and the floor is empty
  function wakes(at) { arrange(); s.began = 0; s.harvested = true; for (const h of heaps) h[2] = 0; ctx.safe(at); games.begin(at); }
  meal.ended = () => ctx.wipe(() => wakes('games'));
  const day = {
    work, director, touch, gust, millet, people, cart, meal, cook, pot, names, morning, wall, painter, games, get state() { return s; },
    get dusk() { return meal.on || cook.on ? 1 : 0; },
    get hour() { return meal.on || cook.on ? 'dusk' : games.on ? games.hour : 'day'; },
    get fire() { return pot.on ? 1 : 0; },
    flicker: t => pot.flicker(t),
    begin(at) {
      arrange();
      s.began = 0;
      // test links into the middle of the day: the morning is over, and by the evening four of them have told him their names
      if (at === 'way') at = null; // a test link: the morning without the scroll before it
      if (at) names.learn('village_child');
      if (at === 'games' || at === 'match') { for (const name of ['headman', 'village_woman', 'wrestler']) names.learn(name); wakes(at); return; }
      if (at === 'cook') evening();
      if (at === 'meal') { for (const name of ['headman', 'village_woman', 'wrestler']) names.learn(name); meal.begin(); }
      if (!at && !names.knows('village_child')) morning.begin();
      painter.begin();
    },
    reset: arrange,
    command() { if (!meal.on && !cook.on && !morning.press() && !names.press()) player.bow(); },
    help, wind, parrot,
    goal: () => games.on ? games.goal : meal.on || cook.on ? null : morning.on ? morning.part === 'way' ? morning.way : null : work.goal ?? (s.harvested ? begins : null),
    guide() { return games.on && games.game.leads ? games.game.leads : work.watches ? Object.assign(calls, { yaw: player.yaw, pitch: -.02, pull: 2.4 }) : null; },
    tale: createTale({ state: () => s, player, people, morning, names, work, cook, meal, wall, games, begins, quiet: () => director.quiet && !director.expecting }),
    where() { if (games.on) return games.where(); const id = MUTTERS[place()]; return id ? LINES[id].text : WHERE[place()] ?? ''; },
    light(height) { work.pixels.value = height; pot.pixels.value = height; cook.light(height); },
    idle(dt) { work.update(dt); people.update(dt, eye); games.shawl.update(); cart.update(dt, eye); pot.update(dt); meal.update(dt); parrot.update(dt, eye); },
    sift() { people.sift(); cart.sift(); games.sift(camera); },
    pretend(name) {
      arrange();
      if (name === 'meal') meal.begin();
      if (name === 'cook') cook.begin();
      if (/^games|^match/.test(name ?? '')) { const p = [player.x, player.z, player.yaw, player.pitch]; wakes(name.startsWith('games') ? 'games' : 'match'); for (let i = 0; i < 60; i++) games.update(.05); }
      for (let i = 0; i < 20; i++) { people.update(.05, eye); cart.update(.05, eye); }
      for (let i = 0; i < 40; i++) { pot.update(.05); meal.update(.05); }
      millet.trail.forget();
      if (name === 'trail') for (let i = 0; i <= 60; i++) millet.trail.walks(2 + 8 * i / 60, 24.5 - i / 12 + 1.2 * Math.sin(i / 10), U.uLit.value.z); // somebody has just walked through the field
      if (/^throw/.test(name ?? '')) { player.x = eye.x; player.z = eye.z; player.yaw = camera.rotation.y; player.toPitch = camera.rotation.x; camera.updateMatrixWorld(); work.pose({ throw: .55, throw2: 1.1 }[name] ?? .5); for (let i = 0; i < 20; i++) touch.update(.05); } },
    update(dt) {
      if (s.began >= 0) s.began += dt;
      director.update(dt);
      player.burden = false;
      player.low = meal.low || (cook.on ? cook.low : games.on ? games.low : work.kneels);
      player.roll = games.roll;
      player.still = meal.on || cook.on || work.still || games.still || !!things.working?.kneel;
      camera.updateMatrixWorld();
      work.update(dt);
      if (games.carries) player.burden = true;
      people.update(dt, eye, !!ctx.tour?.drives);
      cart.update(dt, eye);
      pot.update(dt);
      cook.update(dt);
      meal.update(dt);
      morning.update(dt);
      names.update(dt, !morning.on && !meal.on && !cook.on);
      if (morning.on) { const now = morning.part === 'greet'; hud.setVoice(now ? 'Greet' : 'Bow'); hud.openVoice(now); }
      painter.update(dt);
      parrot.update(dt, eye);
      games.update(dt);
      if (!morning.on && !cook.on && !meal.on && !games.on && (s.tuneAt -= dt) < 0 && director.quiet) { s.tuneAt = 58 + TUNE.pause; sound.play('harvest', TUNE.gain); }
      if (!games.on) teaches();
      const busy = !!things.working || !!names.talks || player.still || player.inAir || work.state.swings;
      help.update(dt, ctx.tour.drives ? null : day.goal(), { busy, quiet: director.quiet && !director.expecting });
      if (place() === 'throws' && !ctx.tour.drives) { if (work.state.throws !== s.throws || work.state.swings) { s.throws = work.state.throws; s.stands = 0; } else if ((s.stands += dt) > 30) { s.stands = 0; mutters(); } } else s.stands = 0; // the basket is full, and he does nothing
      if (!morning.on && !cook.on && !meal.on && !games.on) harvested();
      touch.update(dt);
      if (!meal.on && !cook.on) listen(dt);
    },
    leave() { sound.fadeOut('harvest', .5); names.hide(); touch.leave(); unloadModel('cauldron'); people.leave(); cart.leave(); meal.leave(); games.leave(); },
  };
  return day;
}
