// The evening pot: the village sits around the fire and eats what he has cooked, and nobody says a word.
//   "?scene=village&at=meal"
// What counts here is the silence: no music, no birds, no wind. Only hens, the fire and the spoons, and nobody looks up.
import * as THREE from 'three';
import * as W from './village.world.js';
import { makeLadle } from './ashram.world.js';
import { LOOKS } from './village.people.js';
import { loadShape, unloadModel } from '../models.js';
import { createParrot } from '../creatures.js';
import { createProps } from '../props.js';
import { createTable, createEater } from '../eating.js';
import { dress } from '../engine/materials.js';
import { makeBlaze, makeFire } from '../engine/effects.js';

export const MEAL_SOUNDS = ['fire', 'hens', 'spoons', 'voice/3c08', 'voice/3c09', 'voice/3c10', 'voice/3c11'];
export const BED = { forest: .45, tanpura: .16 };  // what is heard by day
export const MEAL_MODELS = ['cauldron', 'parrot_sit', 'parrot_fly'];
const PARROT = { parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 }, parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 } };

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

export async function createMeal(ctx, { root, tex, people, director }) {
  const { engine, player, sound, hud } = ctx, [iron, ...birds] = await Promise.all([loadShape('cauldron', { bright: .70, metal: .5 }), ...Object.entries(PARROT).map(([name, how]) => loadShape(name, how))]);
  const { body, copies } = createProps({ engine, root }), ground = (x, z) => W.floorAt(x, z), hy = ground(hx, hz);

  // the pot over its fire. The ladle of the model is pressed down out of sight, and one made in code takes its place (ashram.work.js)
  for (const { geometry: g } of iron.children) {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const r = Math.hypot(a.getX(i), a.getZ(i)); if (a.getY(i) > .392) a.setY(i, .386); else if (r < .165 && a.getY(i) > .29) a.setY(i, .29); }
    a.needsUpdate = true;
  }
  const pot = body(iron, .42), soup = body(new THREE.Mesh(new THREE.CircleGeometry(.178, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(.040, .020, .007), roughness: .75, metalness: 0 })), .01);
  const [ladle] = copies(makeLadle(), dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1], tint: [.62, .44, .28], dry: 1 }), 1), fire = makeFire(engine, [hx, hy + .02, hz], .92);
  const spots = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 6.283 + .3; return [[hx + Math.cos(a) * .20, hy + .02, hz + Math.sin(a) * .20], .13, .34]; }), licks = makeBlaze(engine, spots, 2);
  root.add(fire.group, licks.mesh);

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
    fire.group.visible = licks.mesh.visible = parrot.group.visible = yes;
    if (yes) { pot.put(hx, hy - .02, hz); soup.put(hx, hy + .315, hz, 0, 0, 0, 1, false); ladle.put(hx, hy + .02, hz, 2.2); } else { pot.hide(); soup.hide(); ladle.hide(); }
  }
  // everybody is at his place, and has just been given his food
  function begin() {
    s = fresh();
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
    EATS.forEach((name, i) => eaters[name].begin([.1, .9, .35, 1.3][i]));
    const [x, z] = around(0, SEAT), y = ground(x, z), [tx, tz] = around(3.62, .8);
    player.stand(x, z, y, Math.atan2(x - tx, z - tz), -.09);
    hud.onlyAction(true);
    const [px, pz] = around(-.62, 1.75);
    parrot.sitAt(px, ground(px, pz), pz, Math.atan2(hx - px, hz - pz));
    sound.mood({ forest: 0, tanpura: 0, wind: 0, stream: 0, fire: .55, spoons: 0 }, .1);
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
  const eye = engine.camera.position, api = {
    begin, ended: null, people: eaters, parrot,
    get on() { return on; }, get state() { return s; },
    hide() { if (on) { hud.onlyAction(false); everybody((person, name) => { person.down = 0; person.watch(true); people.holds(name, false); }); sound.mood({ fire: 0, spoons: 0, ...BED }, .6); } show(false); },
    get low() { return on ? LOW : 0; },
    update(dt) {
      if (!on) return;
      time += dt; s.clock += dt;
      for (const name of EATS) eaters[name].update(dt);
      parrot.update(dt, eye);
      licks.time.value = time;
      spots.forEach(([at], i) => { licks.burning[i] = .62; licks.move(i, ...at); });
      licks.changed();
      fire.coals.value = .9;
      fire.smoke.value = .22;
      fire.show();
    },
    light(height) { fire.pixels && (fire.pixels.value = height); },
    flicker: t => .86 + .10 * Math.sin(t * 8.3) * Math.sin(t * 3.1) + .06 * Math.sin(t * 17),
    leave() { MEAL_MODELS.forEach(unloadModel); },
  };
  show(false);
  return api;
}
