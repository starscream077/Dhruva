// The evening pot: the village sits around the fire and eats what he has cooked, and nobody says a word.
//   "?scene=village&at=meal"
// What counts here is the silence: no music, no birds, no wind. Only hens, the fire and the spoons, and nobody looks up.
import * as THREE from 'three';
import * as W from './village.world.js';
import { LOOKS } from './village.people.js';
import { loadShape, unloadModel } from '../models.js';
import { createParrot } from '../creatures.js';
import { createTable, createEater } from '../eating.js';

export const MEAL_SOUNDS = ['fire', 'hens', 'spoons', 'voice/3c08', 'voice/3c09', 'voice/3c10', 'voice/3c11'];
export const BED = { forest: .38, tanpura: .16, village: .5 };  // what is heard by day
export const MEAL_MODELS = ['parrot_sit', 'parrot_fly'];
export const PARROT = { parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 }, parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 } };

const [hx, hz] = W.COURT;
const AWAY = Math.atan2(.72, -.50);     // on which side of the fire he sits: he looks into what is left of the sunset
const SEAT = 1.52, LOW = .80;           // metres from the fire; how much lower his eyes are when he sits
// Around the fire, in radians from his own place, to his left; how far from the fire
const PLACES = { old_woman: [1.02, 1.30], village_child: [1.80, 1.30], headman: [2.62, 1.42], village_woman: [3.62, 1.32], wrestler: [4.52, 1.44] };
const BENDS = { wrestler: .34, village_woman: .10 }; // he carries his head high, even over his food
const EATS = ['village_child', 'headman', 'village_woman', 'wrestler'];   // the old woman does not: whoever cooks eats last
const around = (angle, far) => [hx + Math.sin(AWAY + angle) * far, hz + Math.cos(AWAY + angle) * far];

// The silence, in seconds from the first spoonful
export const SILENCE = { begins: 1.2, looks: 6.2, asks: 7.7 };

export async function createMeal(ctx, { root, people, director, pot, names }) {
  const { engine, player, sound, hud } = ctx, birds = await Promise.all(Object.entries(PARROT).map(([name, how]) => loadShape(name, how)));
  const ground = (x, z) => W.floorAt(x, z);

  const parrot = createParrot(engine, { sit: birds[0], fly: birds[1], sound });
  root.add(parrot.group);
  const table = createTable(engine, root, EATS.length), eaters = Object.fromEntries(EATS.map((name, i) => [name, createEater(people[name], LOOKS[name], table, i, { bends: BENDS[name] })])), tara = eaters.village_woman;

  let on = false, time = 0, s;
  const fresh = () => ({ part: 'eats', clock: 0 });
  const others = people.names.filter(name => !(name in PLACES)); // they are not there yet
  const everybody = run => { for (const name in PLACES) run(people[name], name); };
  function show(yes) {
    on = yes;
    table.show(yes);
    if (yes) { pot.show('burns'); pot.thick = 1; pot.boils = .3; pot.stir(2.2); }
  }
  // everybody sits down around the fire, and he among them
  function seats() {
    show(true);
    everybody((person, name) => {
      const [x, z] = around(...PLACES[name]);
      people.holds(name, true);
      person.appear(x, ground(x, z), z, Math.atan2(hx - x, hz - z));
      person.does('sit');
      person.watch(false);
      person.down = name === 'old_woman' ? .10 : 0;
    });
    for (const name of others) { people.holds(name, true); people[name].vanish(); }
    const [x, z] = around(0, SEAT), y = ground(x, z), [tx, tz] = around(3.62, .8);
    player.stand(x, z, y, Math.atan2(x - tx, z - tz), -.09);
    hud.onlyAction(true);
    const [px, pz] = around(-.62, 1.75);
    parrot.sitAt(px, ground(px, pz), pz, Math.atan2(hx - px, hz - pz));
  }
  // Whoever has not told him his name by now does it here, without being asked; then there is food
  function gathers(who, then) {
    s = { part: 'gathers', clock: 0 };
    seats();
    table.show(false);
    sound.mood({ forest: 0, village: 0, tanpura: .10, wind: 0, stream: 0, fire: .55, spoons: 0 }, .1);
    everybody(person => person.watch(true));
    const next = list => { const [name, ...rest] = list; if (!name) { director.later(1.4, then); return; } s.speaks = name; const [x, , z] = people[name].at.toArray(); player.toYaw = player.yaw + Math.atan2(Math.sin(Math.atan2(player.x - x, player.z - z) - player.yaw), Math.cos(Math.atan2(player.x - x, player.z - z) - player.yaw)); names.tells(name, () => director.later(.7, () => next(rest))); };
    director.later(1.6, () => next(who));
  }
  // and has just been given his food
  function begin() {
    s = fresh();
    seats();
    EATS.forEach((name, i) => eaters[name].begin([.1, .9, .35, 1.3][i]));
    sound.mood({ forest: 0, village: 0, tanpura: 0, wind: 0, stream: 0, stew: 0, fire: .55, spoons: 0 }, .1);
    director.later(.5, () => sound.mood({ spoons: .85 }, 1.2));
    director.later(.9, () => sound.play('hens', .42, 0, undefined, undefined, .5));
    director.later(SILENCE.looks - 1.4, () => { tara.eats = false; });
    director.later(SILENCE.looks, () => { s.part = 'looks'; people.village_woman.watch(true); tara.holdsOut(1, player.x, 0, player.z); });
    director.later(SILENCE.asks, asks);
  }
  const speaks = (person, id) => { const long = director.sayNow(id); person.talk(long); return long; };
  function asks() {
    s.part = 'asks';
    const long = speaks(people.village_woman, '3c08');
    director.later(long + 1.5, () => { const l = director.sayNow('3c09'); director.later(l + .25, () => { const k = director.sayNow('3c10'); parrot.chatter(k); director.later(k + 1.7, over); }); });
  }
  function over() { s.part = 'over'; const l = director.sayNow('3c11'); director.later(l + 1.2, () => api.ended?.()); }
  const api = {
    begin, gathers, ended: null, people: eaters, parrot,
    get on() { return on; }, get state() { return s; },
    hide() { if (on) { hud.onlyAction(false); everybody((person, name) => { person.down = 0; person.watch(true); people.holds(name, false); }); sound.mood({ fire: 0, spoons: 0, ...BED }, .6); } show(false); },
    get low() { return on ? LOW : 0; },
    update(dt) {
      if (!on) return;
      time += dt; s.clock += dt;
      if (s.part !== 'gathers') for (const name of EATS) eaters[name].update(dt);
    },
    leave() { MEAL_MODELS.forEach(unloadModel); },
  };
  show(false);
  return api;
}
