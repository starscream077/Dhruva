// Scene 1, "Nobody comes": everything that happens at the camp between sunset and sleep (GAMEPLAY.md, section 4).
// He gives orders, drinks, slips, takes off his sandals, makes a fire, burns his supper, builds a hut and lies down.
// Nothing here says "do this next". The order comes from what is needed for what, and a player who is stuck gets help that grows (src/help.js).
import * as THREE from 'three';
import * as W from './camp.world.js';
import { clamp, smooth, makeLeaflet } from '../world.js';
import { aimAt } from '../player.js';
import { voicesOf, doDeed, reach } from '../story.js';
import { dress } from '../engine/materials.js';
import { createProps } from '../props.js';
import { createDirector } from '../director.js';
import { createParrot, createMonkey, createDeer } from '../creatures.js';
import { loadShape, unloadModel } from '../models.js';
import { createWind, LEAVES, FIREFLIES } from '../wind.js';
import { createHelp } from '../help.js';
import { createCallers } from '../callers.js';
import { createFeet } from '../feet.js';
import { createTale } from './camp.tale.js';

const LINES = ['s1a', 's1b', 's1c', 's1d', 's1e', 's1f', 's1g', 's1h', 's1i', 's1j', 's1k', 's1l', 's1m', 's1n', 's1o', 's1p', 's1q', 's1r', 's1s', 's1t', 's1u', 's1v'];
export const EVENING_SOUNDS = [
  'flute', 'bell', 'drink', 'sparks', 'catch', 'blow', 'hiss', 'rustle', 'lay', 'slide', 'stick', 'slip', 'clack', 'wings', 'squawk',
  'monkey', 'sniff', 'roast', 'koel', 'peacock', 'frog', 'gust', 'glow', ...voicesOf(LINES),
];
// How each model has to be turned and moved to stand on its feet and look along +z. Read off the models themselves.
const MODELS = {
  parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 },
  parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 },
  monkey_sit: { bright: 1.5, metal: 0 }, monkey_run: { turn: -Math.PI / 2, bright: 1.5, metal: 0 },
  deer: { foot: [-.05, 0, -.10], bright: 1.6, metal: 0 },
  pot: { bright: .8, metal: 0 }, sandals: { turn: -Math.PI / 2, bright: 1.7, metal: .4 }, basket: { bright: .85, metal: 0 },
};
// The deer's joints in metres, for createDeer.
const DEER = { mid: 0, fore: .27, hind: -.26, hip: .50, belly: .36, knee: .23, tail: -.40, swing: .46, pace: .80 };
const REPEAT = 60;                       // seconds before he may say the same order again
const LEAD_AFTER = 12;                   // seconds without touching anything before he walks on by himself, at the very start
const PUFFS = 5, TOO_FAST = .55;         // blowing on the fire: how many good breaths, and the least seconds between them
const REMINDS = 10, DOWN = -1.19, CLOSER = .36;         // seconds that the button for the sandals stays everywhere after his second slip; radians: how far down he looks at them; and by which share his eyes close in
const LEAF_FALLS = 1.9;                  // seconds that the leaf needs to fall past his face
const WOOD = 3;                          // dry branches for a fire

const deg = Math.PI / 180;

// dusk() says how late it is, 0 sunset to 1 night; setDusk(to, seconds) lets it get later, `seconds` for the whole way from 0 to 1
export async function createEvening(ctx, { root, tex, fire, blocks, dusk, setDusk }) {
  const { engine, player, things, sound, say, hud, input, phone } = ctx, { U, camera } = engine;
  const eye = camera.position;
  const ground = (x, z) => W.groundH(x, z);
  const near = (x, z) => Math.hypot(x - player.x, z - player.z);
  const fireY = ground(...W.FIRE), hutY = ground(W.HUT.x, W.HUT.z);

  // ---------- things ----------
  const { copies, body, beforeEyes, glide, pickUp, ...props } = createProps({ engine, root });
  const bark = (tint, dry = 0) => dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1.2], tint, dry });
  const leaves = o => dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, loose: true, ...o });
  const dry = copies(W.makeStick(3), bark([3.0, 2.7, 2.25], 1), W.DRY.length);
  const soaked = copies(W.makeStick(8), bark([.55, .47, .38], 1), W.SOAKED.length);
  const bundles = copies(W.makeBundle(5), leaves({ thatch: true, tint: [1.5, 1.25, 1.0] }), W.LEAVES.length);
  const [frame] = copies(W.makeFrame(), bark([1.2, 1.1, .95]), 1, 2);
  const thatch = W.POLES.map((z, i) => copies(W.makeThatch(11 + i, z), leaves({ thatch: true, tint: [1.3, 1.05, .85] }), 1)[0]);
  const [faceLeaf] = copies(makeLeaflet(), leaves({ fallen: true }), 1, 4);

  const plain = (color, rough = .8) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
  function rootsShape() { // three wild yams on a green stick
    const g = new THREE.Group(), skin = plain(0xffffff);
    [[-.045, .02, .1], [.03, -.01, -.12], [0, .035, .28]].forEach(([x, y, a], i) => {
      const long = .20 + .03 * i, shape = new THREE.CapsuleGeometry(.021 - .003 * i, long, 5, 10, 8);
      const p = shape.attributes.position;
      for (let k = 0; k < p.count; k++) { const t = p.getY(k) / long; p.setX(k, p.getX(k) * (1 - .35 * t) + .018 * Math.sin(t * 5 + i)); p.setZ(k, p.getZ(k) * (1 - .35 * t) + .010 * Math.sin(t * 8 + i * 2)); }
      shape.rotateZ(Math.PI / 2 + a).translate(x, y, 0);
      shape.computeVertexNormals();
      g.add(new THREE.Mesh(shape, skin));
    });
    return g;
  }
  const yams = body(rootsShape(), .14), yamSkins = [];
  yams.object.traverse(o => o.isMesh && yamSkins.push(o.material));
  const fruitShape = new THREE.Group();
  fruitShape.add(new THREE.Mesh(new THREE.SphereGeometry(.036, 14, 10), plain(0xc8791c, .55)));
  const fruit = body(fruitShape, .05);

  // ---------- models ----------
  const [parrotSit, parrotFly, monkeySit, monkeyRun, deerStand, potModel, sandalModel, basketModel] = await Promise.all(Object.entries(MODELS).map(([name, how]) => loadShape(name, how)));
  const parrot = createParrot(engine, { sit: parrotSit, fly: parrotFly, sound });
  const monkey = createMonkey(engine, { sit: monkeySit, run: monkeyRun, sound, floorAt: ground });
  const deer = createDeer(engine, { stand: deerStand, shape: DEER });
  root.add(parrot.group, monkey.group, deer.group);
  const pot = body(potModel, .24), sandals = body(sandalModel, .20), basket = body(basketModel, .30);
  blocks.push([...W.BASKET, .26], [...W.POT, .2]);
  const feet = createFeet(engine, await loadShape('sandals', { bright: MODELS.sandals.bright, metal: MODELS.sandals.metal }));
  root.add(feet.group);

  // ---------- time and voices ----------
  const director = createDirector({ say(id) {
    const seconds = say(id);
    if (id === 's1g' || id === 's1l' || id === 's1o') parrot.chatter(seconds);
    return seconds;
  } });
  const { later, speak, sayNow } = director;

  // ---------- help, and animals that want to be seen ----------
  const winds = { floorAt: W.floorAt, solid: [...blocks], over: (x, z) => Math.hypot(x - W.HUT.x, z - W.HUT.z) < 2 ? hutY + 2.6 : -99 };
  const wind = createWind(ctx, root, LEAVES, winds), night = createWind(ctx, root, FIREFLIES, winds);
  const help = createHelp(ctx, { wind, night, dark: () => dusk() > .5, mutter, ahead: parrotHelps });
  const callers = createCallers(ctx, root, { floorAt: W.floorAt, solid: blocks, quiet: () => director.quiet && !director.expecting && !things.working && !hud.asking && !meeting() && !parrot.flying && !monkey.busy && s.sliding < 0 });
  callers.add({ sound: 'squawk', at: () => parrot.at, up: .15, tall: .32, left: () => s.off, here: () => !parrot.flying, shows: () => parrot.chatter(1.2) });
  callers.add({ sound: 'monkey', at: () => monkey.at, up: .25, tall: .55, leaves: false, left: () => false, here: () => s.monkeyHere && s.roots === 'burnt' && !monkey.busy, shows: () => monkey.jigs(1) });

  // ---------- the state of the evening ----------
  let s;
  const fresh = () => ({
    began: -1, guided: null,
    commands: 0, said: new Map(), silent: 0,
    drunk: false, narrated: false, lastDrink: -99, sawDeer: false, deerTime: -1,
    slick: 0, slips: 0, sandals: true, urge: 0, dip: null, close: 0, // seconds that he is still reminded of them; his eyes go down to his feet
    wood: [], dryInHand: 0, laid: 0, sparking: 0, smoking: false, puffs: 0, lastPuff: -9, lit: false, litAt: 0,
    roots: 'basket',              // basket, held, burnt, given, gone
    fruit: false, monkeyHere: false,
    morning: -1, led: false, off: false, // seconds since he woke up; the deer goes ahead; he follows her
    bundle: -1, roof: 0, sliding: -1, slid: false, tilt: 0, hut: false,
    tale: {}, // what story mode has done and asked so far
    leafFall: -1, flutes: 0, nextCall: 9, taught: new Set(), film: null, saved: 0,
  });
  const quiet = () => help.done(); // the player got somewhere
  const above = (mark, at, up) => { mark[0] = at[0]; mark[1] = at[1] + up; mark[2] = at[2]; };
  const meeting = () => s.deerTime >= 0 && !s.sawDeer; // she is looking at him: nothing else matters now
  const holding = () => s.bundle >= 0 || s.roots === 'held';

  function arrange() { // everything where it is at sunset
    s = fresh();
    api.morning = false;
    help.reset();
    callers.reset();
    director.restart();
    props.stop();
    W.DRY.forEach(([x, z, turn], i) => dry[i].put(x, W.floorAt(x, z) + .02, z, turn));
    W.SOAKED.forEach(([x, z, turn], i) => soaked[i].put(x, W.floorAt(x, z) + .02, z, turn));
    W.LEAVES.forEach(([x, z, turn], i) => bundles[i].put(x, ground(x, z), z, turn));
    leanHut(0);
    thatch.forEach(t => t.hide());
    faceLeaf.hide();
    yams.hide();
    fruit.hide();
    sandals.hide();
    feet.hide();
    if (s.close || camera.fov !== wide()) closeIn(0);
    tan(0);
    pot.put(W.POT[0], ground(...W.POT) - .01, W.POT[1], 2.2);
    basket.put(W.BASKET[0], ground(...W.BASKET) - .01, W.BASKET[1], -.6);
    parrot.sitAt(...W.PERCH, .5);
    monkey.vanish();
    deer.vanish();
    fire.burn.value = fire.smoke.value = fire.coals.value = 0;
    player.shoes = 'wood';
    for (const item of [...dry, ...soaked, ...bundles]) item.used = item.moving = false;
    for (const t of thatch) t.up = false;
    for (const thing of things.list) thing.done = 0;
    setDusk(0, 1);
  }
  function begin() {
    arrange();
    s.began = 0;
    if (ctx.at) { goesOn(ctx.at === 'hut'); return; }
    setDusk(.22, 260); // the sun goes down a little by itself; the rest follows what he does
    speak('s1a', .8);
    speak('s1b', 6.8);
  }
  // The two safe points: the fire burns ('fire'), and supper is over ('hut'). They only have to know whether he is barefoot.
  const saves = at => ctx.safe(at, s.sandals ? 0 : 1);
  function goesOn(fed) {
    const late = fed ? .80 : .64, [x, z] = [W.FIRE[0] + .55, W.FIRE[1] + 1.75], floor = ground(x, z), look = aimAt({ x, y: floor + 1.62, z }, W.FIRE[0], fireY + .5, W.FIRE[1]);
    Object.assign(s, { commands: 3, complained: true, drunk: true, narrated: true, laid: WOOD, smoking: true, puffs: PUFFS, lit: true, litAt: -20, flutes: 1, monkeyHere: fed, roots: fed ? 'gone' : 'basket', saved: fed ? 2 : 1 });
    s.taught.add('hold').add('slow');
    dry.slice(0, WOOD).forEach((item, i) => { item.used = true; item.put(...place(i)); });
    fire.burn.value = fire.coals.value = 1;
    fire.smoke.value = .28;
    if (ctx.bits & 1) { s.sandals = false; s.slips = 1; player.shoes = 'bare'; sandals.put(1.0, W.floorAt(1, -3.35), -3.35, 2.6); }
    setDusk(late, .001);
    player.stand(x, z, floor, look.yaw, look.pitch);
    player.used = true;
  }

  // ---------- giving orders ----------
  const looking = new THREE.Vector3();
  function angleTo(x, y, z) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, l = Math.hypot(dx, dy, dz) || 1;
    return Math.acos(clamp((dx * looking.x + dy * looking.y + dz * looking.z) / l, -1, 1)) / deg;
  }
  function whatHeLooksAt() { // the most direct first: [angle in degrees, line, what the world does]
    camera.getWorldDirection(looking);
    const seen = [];
    if (!parrot.flying) seen.push([angleTo(parrot.at.x, parrot.at.y + .15, parrot.at.z) * .8, 's1f', 'parrot']);
    const down = looking.y < -.02 ? (W.waterY(eye.x) - eye.y) / looking.y : 99, wx = eye.x + looking.x * down, wz = eye.z + looking.z * down;
    seen.push([down < 24 && W.across(wx, wz) < 1.25 ? 1 : angleTo(eye.x, W.waterY(eye.x), W.streamZ(eye.x)) + 4, 's1d', 'stream']);
    for (const [x, z] of [W.ROCK, W.SEAT, [-5.6, -3.4]]) seen.push([angleTo(x, ground(x, z) + .5, z), 's1e', 'rock']);
    seen.push([looking.y > -.2 ? 9 : 24, 's1c', 'tree']); // in a forest there is always a tree
    return seen.filter(([angle]) => angle < 26).sort((a, b) => a[0] - b[0]);
  }
  function command() {
    if (s.began < 0 || s.film) return;
    s.commands++;
    quiet();
    const found = whatHeLooksAt().find(([, id]) => director.clock - (s.said.get(id) ?? -99) > REPEAT);
    director.forget('s1a', 's1b');
    if (!found) { // nothing new to say about it: only the forest answers
      const answers = [() => sound.play('frog', .5), dropLeaf, () => sound.play(s.lit ? 'frog' : 'koel', .5), () => { parrot.chatter(.6); sound.play('squawk', .3); }];
      later(.5, answers[s.silent++ % answers.length]);
      return;
    }
    const [, id, what] = found, seconds = sayNow(id);
    s.said.set(id, director.clock);
    if (what === 'tree') later(seconds + .5, dropLeaf);
    if (what === 'stream') later(seconds + .9, () => sound.play('frog', .55)); // it carries on
    if (what === 'parrot') speak('s1g', .2);
    if (s.commands >= 3 && !s.complained) { s.complained = true; speak('s1h', seconds + (what === 'parrot' ? 1.6 : 1.9)); }
  }
  const dropLeaf = () => { if (s.leafFall < 0) s.leafFall = 0; };
  // one dry leaf rocks down past his face, close enough to touch, and is gone
  function moveLeaf(dt) {
    if (s.leafFall < 0) return;
    const t = s.leafFall += dt;
    if (t > LEAF_FALLS) { s.leafFall = -1; faceLeaf.hide(); return; }
    const k = t / LEAF_FALLS, rock = Math.sin(t * 6.2);
    const hand = beforeEyes(.03 + .055 * rock, .27 - .56 * k - .018 * Math.abs(rock), -.36);
    faceLeaf.put(hand.x, hand.y, hand.z, player.yaw + .5 + 1.1 * k, player.pitch + .95 + .25 * Math.cos(t * 6.2), .55 * rock, .085);
  }

  // ---------- drinking, and the deer across the water ----------
  const spot = { x: 0, z: 0 };
  const drink = things.add({
    at: [0, 0, 0], size: 0, mark: [0, 0, 0], low: true, word: 'Drink', icon: 'water', hold: 2.4, kneel: .92,
    ready() {
      if (things.working === drink) return true; // the spot stays where it is while he drinks
      spot.x = clamp(player.x - Math.sin(player.yaw) * 1.3, -4.4, 4.4); // the water he looks at
      spot.z = W.streamZ(spot.x) + W.streamHalf(spot.x) * .62;
      drink.at[0] = drink.mark[0] = spot.x;
      drink.at[1] = W.waterY(spot.x) + .45; // a little above the water, so that he need not look down when he stands at its edge
      drink.at[2] = drink.mark[2] = spot.z;
      drink.mark[1] = W.waterY(spot.x) + .28;
      return s.bundle < 0 && director.clock - s.lastDrink > 14 && !meeting();
    },
    use() {
      drink.done = 0;
      s.lastDrink = director.clock;
      hud.buzz();
      if (s.drunk) return;
      s.drunk = true;
      quiet();
      setDusk(.40, 150);
      s.deerTime = 0;
    },
  });
  // She stands on the other side as he lifts his head: one small bell, one long look, and she goes. She comes only once.
  function meetDeer(dt) {
    if (s.deerTime < 0) return;
    const was = s.deerTime, t = s.deerTime += dt, at = time => was < time && t >= time;
    const [x, z] = W.DEER;
    if (at(dt)) { deer.appear(x, ground(x, z), z, -1.9); deer.watchPlayer(true); }
    if (at(.5)) sound.play('bell', .5);
    const moved = near(spot.x, spot.z) > 3.4;
    if (!s.sawDeer && (t > 8.5 || (t > 3 && moved))) {
      s.sawDeer = true;
      sound.play('bell', .28);
      deer.walk([[3.4, -9.4], [5.4, -11.2], [8.6, -14.6], [11, -17]], () => deer.vanish());
      if (!s.narrated) s.narrated = 'soon';
    }
    if (s.sawDeer && !deer.group.visible) s.deerTime = -1;
  }

  // ---------- the golden sandals ----------
  const atBed = () => s.hut && near(W.HUT.x, W.HUT.z) < 3.8;
  const shed = things.add({
    at: [0, 0, 0], size: 0, mark: [0, 0, 0], low: true, word: 'Take off the sandals', icon: 'sandal', hold: .9, kneel: .7,
    first: atBed, pulses: () => s.urge > 0 || atBed(), // nobody sleeps with his sandals on: beside the finished hut this comes before everything else
    ready() { // offered where nothing else is near, once he has slipped; for a while everywhere, once he has slipped twice; and when he wants to go to bed
      if (!s.sandals || holding() || meeting()) return false;
      const bed = atBed(), x = -Math.sin(player.yaw), z = -Math.cos(player.yaw), far = bed ? .3 : s.urge > 0 ? .9 : 2.1; // the nearer, the more it counts
      const anywhere = bed || s.urge > 0, { looking } = things; // then he need not look down at his feet for it
      shed.at[0] = anywhere ? eye.x + looking.x * far : player.x + x * far;
      shed.at[2] = anywhere ? eye.z + looking.z * far : player.z + z * far;
      shed.at[1] = anywhere ? eye.y + looking.y * far : W.floorAt(player.x, player.z);
      shed.mark[0] = player.x + x * .9;
      shed.mark[1] = W.floorAt(player.x, player.z) + .35;
      shed.mark[2] = player.z + z * .9;
      return bed || (s.slips > 0 && player.slipping === 0 && (s.urge > 0 || W.across(player.x, player.z) < 3.2));
    },
    use() {
      s.sandals = false;
      s.urge = 0;
      feet.hide();
      player.shoes = 'bare';
      const turn = player.yaw, x = player.x - Math.sin(turn) * .62 + Math.cos(turn) * .34, z = player.z - Math.cos(turn) * .62 - Math.sin(turn) * .34, y = W.floorAt(x, z);
      const [px, pz] = y > W.waterY(x) + .02 ? [x, z] : [player.x + Math.cos(turn) * .4, player.z - Math.sin(turn) * .4];
      sandals.put(px, W.floorAt(px, pz) + .25, pz, turn + 2.7);
      glide(sandals, [px, W.floorAt(px, pz), pz, turn + 2.9, 0, 0, 1], .3, () => sound.play('clack', .7), .02);
      speak('s1j', .5);
      quiet();
    },
  });
  function walkOnStones(dt) {
    if (!s.sandals || player.inAir || !W.onWetStone(player.x, player.z)) return;
    s.slick += Math.hypot(player.vx, player.vz) * dt;
    if (s.slick < .95 || player.slipping > 0) return;
    s.slick = -.3;
    s.slips++;
    player.slip();
    sound.play('slip', .8);
    hud.buzz(20);
    if (s.slips === 1) s.dip = { time: 0, there: 0, back: 0, from: Math.max(-.2, player.pitch), turn: player.yaw, side: player.side };
    if (s.slips === 2) { speak('s1u', .9); s.urge = REMINDS + .9; }
  }
  // The first time his view goes down to his feet for a moment, and there are the golden sandals. Then it comes back up.
  const down = { yaw: 0, pitch: 0, pull: 0 }, wide = () => camera.aspect < 1 ? 66 : 50;
  function closeIn(k) { camera.fov = wide() * (1 - CLOSER * k); camera.updateProjectionMatrix(); }
  function lookDown(dt) {
    s.urge = Math.max(0, s.urge - dt);
    const d = s.dip;
    if (s.close > 0 || d) { // his eyes close in on them, and open again on the way up
      s.close = clamp(s.close + (d && !d.back && player.pitch < -.6 ? dt : -dt) / .55);
      closeIn(ctx.calm ? 0 : smooth(0, 1, s.close));
    }
    if (!d) { if (feet.shown && player.pitch > -.55) feet.hide(); return; }
    d.time += dt;
    if (player.pitch < DOWN + .18 || d.time > 3) d.there += dt; // in story mode he turns his head more slowly
    if (d.there > .9) d.back += dt;
    if (d.back > 1.6 || (d.back > .1 && player.pitch > d.from - .06) || (d.there > .5 && input.looking)) s.dip = null;
    d.turn += Math.atan2(Math.sin(player.yaw - d.turn), Math.cos(player.yaw - d.turn)) * (1 - Math.exp(-dt * 6));
    feet.slide(smooth(0, .18, d.time) * (1 - .8 * smooth(.6, 1.2, d.time)), d.side);
    feet.show(player.x, W.floorAt, player.z, d.turn);
  }

  // ---------- wood and fire ----------
  const woodThing = (item, isDry) => things.add({
    at: item.at, mark: [0, 0, 0], low: true, word: 'Take the branch', icon: 'wood',
    ready() { above(this.mark, item.at, .30); return item.shown && !item.used && !s.lit && s.wood.length < WOOD && !holding() && s.laid < WOOD; },
    use() {
      item.used = true;
      s.wood.push({ item, isDry });
      if (isDry) s.dryInHand++;
      sound.play('stick', .7);
      hud.buzz();
      quiet();
      pickUp(item);
    },
  });
  const dryThings = dry.map(item => woodThing(item, true)), soakedThings = soaked.map(item => woodThing(item, false));

  const hearth = [W.FIRE[0], fireY + .15, W.FIRE[1]], over = [W.FIRE[0], fireY + .75, W.FIRE[1]];
  const place = i => { const a = i * 2.2 + .5; return [W.FIRE[0] + Math.cos(a) * .15, fireY + .16, W.FIRE[1] - Math.sin(a) * .15, a, 0, -.55, .62]; }; // the branches lean on each other
  const layWood = things.add({
    at: hearth, size: .45, mark: over, low: true, word: 'Lay the wood', icon: 'wood',
    ready: () => s.wood.length > 0 && !s.lit,
    use() {
      const load = s.wood;
      s.wood = [];
      quiet();
      const missing = WOOD - s.laid - s.dryInHand;
      s.dryInHand = 0;
      if (missing > 0) later(load.length * .3 + 1, () => hud.hint(missing === 1 ? 'One more dry branch' : 'Two more dry ones', 4));
      load.forEach(({ item, isDry }, i) => later(i * .28, () => {
        const hand = beforeEyes(.25, -.3, -.6);
        item.put(hand.x, hand.y, hand.z, player.yaw, 0, 0, .8);
        if (isDry) { glide(item, place(s.laid++), .4, () => sound.play('stick', .8)); return; }
        glide(item, [...hearth, 1, 0, 0, .9], .35, () => { // too wet: it hisses and comes flying back
          sound.play('hiss', .6);
          s.steam = 1;
          const a = player.yaw + 2.4 + i, x = W.FIRE[0] + Math.cos(a) * 1.05, z = W.FIRE[1] + Math.sin(a) * 1.05;
          glide(item, [x, ground(x, z) + .03, z, a, 0, 0, 1], .55, () => sound.play('stick', .5), .5);
        });
      }));
    },
  });
  const strike = things.add({
    at: hearth, size: .45, mark: over, low: true, word: 'Strike sparks', icon: 'flame', hold: 2.6, kneel: .85,
    ready: () => s.laid >= WOOD && !s.smoking && !s.lit,
    use() { s.smoking = true; s.lastPuff = director.clock; quiet(); hud.buzz(); hud.hint(phone ? 'Tap gently to blow' : 'Tap E gently', 6); },
  });
  const blow = things.add({
    at: hearth, size: .45, mark: over, low: true, word: 'Blow', icon: 'wind', ring: true, kneel: .85,
    ready: () => s.smoking && !s.lit,
    use() {
      const gap = director.clock - s.lastPuff;
      s.lastPuff = director.clock;
      sound.play('blow', gap < TOO_FAST ? .8 : .5);
      s.gust = 1;
      if (gap < TOO_FAST) { s.puffs = Math.max(0, s.puffs - 1); s.scatter = 1; if (!s.taught.has('slow')) { s.taught.add('slow'); hud.hint('Slower', 3); } } // sparks scatter
      else { s.puffs++; hud.buzz(); quiet(); }
      blow.done = s.puffs / PUFFS;
      if (s.puffs >= PUFFS) light();
    },
  });
  function light() {
    s.lit = true;
    s.litAt = director.clock;
    hud.hideHint();
    sound.play('catch', 1);
    hud.buzz(30);
    setDusk(.64, 110);
    s.saved = 1;
    saves('fire');
  }
  const toward = (value, to, rate, dt) => { value.value += (to - value.value) * (1 - Math.exp(-dt * rate)); };
  function tendFire(dt) {
    const working = things.working === strike;
    s.sparking -= dt;
    if (working && s.sparking <= 0) { s.sparking = .74; sound.play('sparks', .55, .30, .34); s.flash = 1; }
    s.flash = (s.flash ?? 0) * Math.exp(-dt * 16);
    api.spark = .10 * s.flash + (s.smoking && !s.lit ? .02 + .05 * (s.gust ?? 0) : 0);
    s.gust = (s.gust ?? 0) * Math.exp(-dt * 3.2);
    s.steam = Math.max(0, (s.steam ?? 0) - dt * .45);
    s.scatter = (s.scatter ?? 0) * Math.exp(-dt * 3);
    if (s.smoking && !s.lit && s.puffs > 0 && director.clock - s.lastPuff > 6) { s.puffs--; s.lastPuff = director.clock - 2; blow.done = s.puffs / PUFFS; } // it dims, but never dies
    const age = director.clock - s.litAt, burning = s.lit ? .78 + .22 * smooth(2, 6, age) + .5 * Math.exp(-(((age - .8) / .5) ** 2)) : .18 * s.scatter + .10 * s.gust * (s.puffs / PUFFS) * 4;
    toward(fire.burn, burning + (s.flare ?? 0) * .7, s.lit ? 3 : 14, dt);
    s.flare = (s.flare ?? 0) * Math.exp(-dt * 1.8);
    toward(fire.coals, s.lit ? 1 : s.smoking ? .25 + .12 * s.puffs + .3 * s.gust : 0, 4, dt);
    toward(fire.smoke, s.lit ? .28 + (s.flare ?? 0) : Math.max(s.smoking ? .75 + .4 * s.gust : 0, s.steam * 1.3), 3, dt);
  }

  // ---------- supper ----------
  const RAW = new THREE.Color(.36, .25, .15), GOLD = new THREE.Color(.42, .20, .055), BLACK = new THREE.Color(.010, .009, .008), shade = new THREE.Color();
  function tan(k) { // 0 raw, .55 golden and just right, 1 black
    if (k < .55) shade.lerpColors(RAW, GOLD, k / .55); else shade.lerpColors(GOLD, BLACK, smooth(.55, .92, k));
    if (s?.roots === 'held') shade.multiplyScalar(.30); // so close to the flames everything would look white
    for (const m of yamSkins) { m.color.copy(shade); m.roughness = .85 - .3 * smooth(.2, .5, k) + .4 * smooth(.6, .9, k); }
  }
  const takeRoots = things.add({
    at: [W.BASKET[0], ground(...W.BASKET) + .2, W.BASKET[1]], size: .25, mark: [W.BASKET[0], ground(...W.BASKET) + .62, W.BASKET[1]], low: true, word: 'Take the roots', icon: 'hand',
    ready: () => s.lit && s.roots === 'basket' && !holding(),
    use() {
      s.roots = 'held';
      sound.play('rustle', .35);
      hud.buzz();
      quiet();
      yams.put(W.BASKET[0], ground(...W.BASKET) + .22, W.BASKET[1], .4);
      pickUp(yams);
    },
  });
  const roast = things.add({
    at: hearth, size: .45, mark: over, low: true, word: 'Turn the roots', icon: 'flame', hold: 5.2, kneel: .62,
    ready: () => s.lit && s.roots === 'held',
    use() { burnt(); },
  });
  function burnt() { // whatever he does
    s.roots = 'burnt';
    s.flare = Math.max(s.flare ?? 0, .5);
    tan(1);
    quiet();
    setDusk(.80, 110);
    speak('s1k', 1.0);
    hud.buzz();
  }
  function cook(dt) {
    if (s.roots !== 'held') return;
    const working = things.working === roast;
    if (working || roast.done > 0) {
      const k = roast.done, turn = director.clock * (working ? 2.6 : .3);
      const dx = player.x - W.FIRE[0], dz = player.z - W.FIRE[1], l = Math.hypot(dx, dz) || 1; // at the near edge of the flames
      yams.put(W.FIRE[0] + dx / l * .30, fireY + .40 + .015 * Math.sin(director.clock * 2), W.FIRE[1] + dz / l * .30, player.yaw, 0, 0, 1.15, false);
      yams.object.rotation.set(0, player.yaw, 0);
      yams.object.rotateX(turn);
      tan(k * .98);
      if (working && !s.roasting) { s.roasting = true; sound.play('roast', .8); inviteMonkey(); }
      // Let go when they look just right? The fire has its own plans.
      if (!working && k > .42) { s.flare = 1; sound.play('catch', .6); roast.done = 0; burnt(); }
    }
  }
  function inviteMonkey() {
    if (s.monkeyHere) return;
    s.monkeyHere = true;
    monkey.appear(6.9, ground(6.9, 6.3), 6.3);
    const top = [W.SEAT[0], ground(W.SEAT[0], W.SEAT[1]) + W.SEAT[2], W.SEAT[1]], hop = (x, z) => [x, ground(x, z), z];
    later(.8, () => monkey.go([hop(5.3, 5.6), hop(3.7, 4.8), top], () => monkey.chatter()));
  }
  const offer = things.add({
    at: [0, 0, 0], size: .2, mark: [0, 0, 0], word: 'Offer the roots', icon: 'hand',
    ready() { monkey.at.toArray(offer.at); above(offer.mark, offer.at, .72); offer.at[1] += .3; return s.roots === 'burnt' && s.monkeyHere && !monkey.busy; },
    use() {
      s.roots = 'given';
      quiet();
      const dx = player.x - monkey.at.x, dz = player.z - monkey.at.z, l = Math.hypot(dx, dz) || 1, a = player.yaw;
      const held = [monkey.at.x + dx / l * .25, monkey.at.y + .27, monkey.at.z + dz / l * .25, a + .4, 0, 0, 1];
      const hand = beforeEyes(.25, -.25, -.6);
      yams.put(hand.x, hand.y, hand.z, a);
      monkey.face(player.x, player.z);
      glide(yams, held, .7, () => {
        monkey.bow(.38);
        sound.play('sniff', .9);
        later(1.9, () => {
          monkey.bow(-.10);
          pickUp(yams, () => { s.roots = 'gone'; if (s.saved < 2) { s.saved = 2; saves('hut'); } });
          speak('s1l', .5); // the parrot has been listening
          later(3.4, () => { monkey.chatter(); monkey.bow(0); });
          later(4.6, () => monkey.go([[3.7, ground(3.7, 4.8), 4.8], [5.3, ground(5.3, 5.6), 5.6], [6.9, ground(6.9, 6.3), 6.3]], () => monkey.vanish()));
        });
      });
    },
  });
  // Fruit is there for him at any time. Sharing it with the parrot is one of the hidden deeds.
  const takeFruit = things.add({
    at: [W.BASKET[0], ground(...W.BASKET) + .2, W.BASKET[1]], size: .25, mark: [W.BASKET[0], ground(...W.BASKET) + .62, W.BASKET[1]], low: true, word: 'Take a fruit', icon: 'fruit',
    ready: () => !s.fruit && !holding() && !s.wood.length && !(s.lit && s.roots === 'basket') && !s.ate,
    use() {
      s.fruit = true;
      sound.play('stick', .3);
      hud.buzz();
      fruit.put(W.BASKET[0], ground(...W.BASKET) + .24, W.BASKET[1]);
      pickUp(fruit);
    },
  });
  const share = things.add({
    at: [0, 0, 0], size: .2, mark: [0, 0, 0], word: 'Share the fruit', icon: 'fruit',
    ready() { parrot.at.toArray(share.at); above(share.mark, share.at, .42); return s.fruit && !parrot.flying; },
    use() {
      s.fruit = false;
      s.ate = true;
      doDeed('parrotFed');
      const hand = beforeEyes(.25, -.25, -.6);
      fruit.put(hand.x, hand.y, hand.z);
      glide(fruit, [parrot.at.x + Math.sin(player.yaw) * .10, parrot.at.y + .08, parrot.at.z + Math.cos(player.yaw) * .10, 0, 0, 0, 1], .6, () => {
        parrot.chatter(1.6);
        sound.play('squawk', .35);
        glide(fruit, [parrot.at.x, parrot.at.y + .10, parrot.at.z, 0, 0, 0, .1], 1.6, () => fruit.hide(), 0);
      });
    },
  });

  // ---------- the sloping hut ----------
  const hutTurn = new THREE.Matrix4(), standing = new THREE.Matrix4();
  function leanHut(tilt) { // the hut leans to its side, more at the top than at the foot
    s.tilt = tilt;
    standing.makeTranslation(W.HUT.x, hutY, W.HUT.z);
    hutTurn.set(1, 0, 0, 0, 0, Math.cos(tilt), 0, 0, 0, Math.sin(tilt), 1, 0, 0, 0, 0, 1).premultiply(standing);
    for (const part of [frame, ...thatch]) { part.base = hutTurn; if (part === frame || part.up) part.put(0, 0, 0); }
  }
  const bundleThings = bundles.map((item, i) => things.add({
    at: item.at, mark: [0, 0, 0], size: .35, low: true, word: 'Take the leaves', icon: 'leaf',
    ready() { above(this.mark, item.at, .75); return item.shown && s.lit && s.bundle < 0 && !item.moving && s.roots !== 'held' && s.sliding < 0; },
    use() {
      s.bundle = i;
      item.moving = true;
      sound.play('rustle', .8);
      hud.buzz();
      quiet();
    },
  }));
  const pole = [W.HUT.x + W.RIDGE.x, hutY + 1.2, W.HUT.z];
  const layLeaves = things.add({
    at: pole, size: .9, mark: [W.HUT.x - .9, hutY + 2.05, 0], word: 'Lay the leaves', icon: 'leaf',
    ready() { this.mark[2] = W.HUT.z + W.POLES[Math.min(2, s.roof)]; return s.bundle >= 0 && s.sliding < 0; },
    use() {
      const item = bundles[s.bundle], third = s.roof;
      s.bundle = -1;
      s.roof++;
      quiet();
      hud.buzz();
      const x = W.HUT.x + .2, y = hutY + 1.25, z = W.HUT.z + W.POLES[third];
      glide(item, [x, y, z, 1.57, .6, 0, 1.1], .55, () => {
        item.hide();
        item.moving = false;
        thatch[third].up = true;
        thatch[third].put(0, 0, 0);
        sound.play('lay', .9);
        s.shake = 1;
        if (s.roof === 1) { setDusk(.92, 100); if (s.saved < 2) { s.saved = 2; saves('hut'); } } // also if he has kept his supper to himself
        if (s.roof < 3) return;
        if (!s.slid) later(.9, () => { s.slid = true; s.sliding = 0; sound.play('slide', 1); });
        else { s.hut = true; if (s.sandals) speak('s1v', 1.5); setDusk(1, 90); later(.6, () => parrot.flyTo(W.HUT.x - .8, hutY + 1.89, W.HUT.z + .75, -1.9)); }
      }, .35);
    },
  });
  function moveHut(dt) {
    s.shake = (s.shake ?? 0) * Math.exp(-dt * 5);
    const crooked = s.hut || s.slid ? .11 : 0;
    if (s.sliding >= 0) { // once: the whole hut leans over, and the last bundle slides off and lies on the ground
      const t = s.sliding += dt, k = smooth(0, 1.5, t);
      leanHut(.42 * k - .10 * Math.sin(clamp(t - 1.5, 0, 1) * Math.PI) - .31 * smooth(2.1, 3.2, t));
      if (t > .9 && thatch[2].up) {
        thatch[2].up = false;
        thatch[2].hide();
        s.roof = 2;
        const item = bundles.find(b => !b.shown), x = W.HUT.x + .1, z = W.HUT.z + 1.75;
        item.moving = true;
        item.put(W.HUT.x + .1, hutY + 1.1, W.HUT.z + 1.2, 1.57, .5, 0, 1.1);
        glide(item, [x, ground(x, z), z, 1.2, 0, 0, 1], .6, () => { item.moving = false; }, .12);
        speak('s1m', 1.3);
      }
      if (t > 3.3) { s.sliding = -1; quiet(); }
    } else if (s.shake > .01) leanHut(crooked + .02 * s.shake * Math.sin(director.clock * 24));
    else if (s.tilt !== crooked) leanHut(crooked);
  }
  function carryBundle() { // a big armful of leaves, at the bottom of the view
    if (s.bundle < 0) return;
    const item = bundles[s.bundle];
    const hand = beforeEyes(.06 + .012 * Math.sin(player.stride * Math.PI), -.52 + .015 * Math.sin(player.stride * 2 * Math.PI), -.80);
    const [x, y, z, turn, lean] = item.at, k = 1 - Math.exp(-lastStep * 14), far = Math.hypot(hand.x - x, hand.z - z) > 2.5;
    const d = Math.atan2(Math.sin(player.yaw - turn), Math.cos(player.yaw - turn));
    if (far) item.put(hand.x, hand.y, hand.z, player.yaw, player.pitch * .5, 0, .9);
    else item.put(x + (hand.x - x) * k, y + (hand.y - y) * k, z + (hand.z - z) * k, turn + d * k, lean + (player.pitch * .5 - lean) * k, 0, .9);
  }

  // ---------- sleep ----------
  const bed = things.add({
    at: [W.HUT.x - .2, hutY + .4, W.HUT.z], size: 1.0, mark: [W.HUT.x - .2, hutY + .75, W.HUT.z], low: true, word: 'Lie down', icon: 'moon', hold: 1.1, kneel: .8,
    ready: () => s.hut && !s.sandals && !holding() && s.morning < 0,
    use: sleep,
  });
  function sleep() {
    const from = { x: eye.x, y: eye.y, z: eye.z, yaw: player.yaw, pitch: player.pitch };
    const bed = { x: W.HUT.x + .55, y: hutY + .34, z: W.HUT.z - .1 }, look = aimAt(bed, W.HUT.x - 4.2, hutY + 2.6, W.HUT.z - .9), yaw = from.yaw + Math.atan2(Math.sin(look.yaw - from.yaw), Math.cos(look.yaw - from.yaw)), up = look.pitch;
    s.film = true;
    director.forget();
    setDusk(1, 40);
    speak('s1n', 3.2);
    const fade = ctx.pipeline.look.fade;
    let spoken = false, sky = false;
    ctx.film(t => {
      const k = smooth(0, 2.8, t);
      if (t < 11.2) {
        camera.position.set(from.x + (bed.x - from.x) * k, from.y + (bed.y - from.y) * k, from.z + (bed.z - from.z) * k);
        camera.rotation.set(from.pitch + (up - from.pitch) * k + .02 * Math.sin(t * .9) * k, from.yaw + (yaw - from.yaw) * k, .10 * k, 'YXZ');
        fade.value = 1 - smooth(6.6, 9.2, t);
        if (!spoken && t > 9.4) { spoken = true; sayNow('s1o'); } // out of the dark
        return false;
      }
      if (!sky) { sky = true; sound.mood({ night: .35, fire: 0, stream: 0, tanpura: .3 }, 5); root.children.forEach(o => { o.wasVisible = o.visible; o.visible = o.renderOrder >= 9 && o.renderOrder < 10; }); }
      // the night passes: nothing but stars, turning
      const n = t - 11.2;
      camera.position.set(0, 30, 0);
      camera.rotation.set(.98 - .06 * smooth(0, 8, n), Math.PI - .15, .12, 'YXZ'); // along the Milky Way
      api.night = n < 9 ? n : 0;
      fade.value = smooth(0, 2.2, n) * (1 - smooth(6.4, 8.6, n));
      if (n < 9) return false;
      // he opens his eyes in the same hut, sees the cold fire and the stream, and gets up
      const w = n - 9, rise = smooth(3.4, 6.0, w);
      if (s.morning < 0) dayBreaks();
      camera.position.set(bed.x + (OUT[0] - bed.x) * rise, bed.y + (outY + 1.62 - bed.y) * rise, bed.z + (OUT[1] - bed.z) * rise);
      const there = aimAt(camera.position, W.DEER[0], ground(...W.DEER) + .7, W.DEER[1]), low = -.12 + .10 * smooth(1, 3.4, w), wake = look0 + Math.atan2(Math.sin(there.yaw - look0), Math.cos(there.yaw - look0)) * rise;
      camera.rotation.set(low + (there.pitch - low) * rise, wake, .10 * (1 - rise), 'YXZ');
      fade.value = smooth(.3, 2.8, w);
      s.woke = { yaw: wake, pitch: there.pitch };
      return w > 6.2;
    }, () => {
      s.film = null;
      player.stand(OUT[0], OUT[1], outY, s.woke.yaw, s.woke.pitch);
      player.used = true;
    });
  }

  // ---------- the next morning, in the same camp ----------
  const OUT = [W.HUT.x - 1.75, W.HUT.z - .5], outY = ground(...OUT), look0 = aimAt({ x: W.HUT.x + .55, y: 0, z: W.HUT.z - .1 }, W.FIRE[0], 0, W.FIRE[1] - .8).yaw;
  const STONES = W.STEPS[1], WAITS = [-5.6, -9.4], AWAY = [[-7.2, -12], [-9.5, -16]]; // where he crosses, where she looks back, and where she goes
  function dayBreaks() {
    wakeWorld();
    reach('river'); // whoever stops here goes on at the river
    s.morning = 0;
    api.morning = true;
    s.flutes = 9;
    setDusk(0, .001);
    fire.burn.value = 0;
    fire.coals.value = .10;
    fire.smoke.value = .22;
    monkey.vanish();
    deer.appear(W.DEER[0], ground(...W.DEER), W.DEER[1], -1.9);
    sound.mood({ night: 0, tanpura: .16, forest: .85 }, 3);
    later(2.4, () => sound.play('koel', .22));
    later(6.5, () => sound.play('bell', .20));
  }
  function followHer(dt) {
    if (s.morning < 0) return;
    s.morning += dt;
    if (s.film) return;
    // she waits until he comes closer, or grows tired of waiting, and shows him where one can cross
    if (!s.led && (near(...W.DEER) < 8.2 || s.morning > 15)) { s.led = true; sound.play('bell', .24); deer.walk([[.2, -9.3], [-2.8, -9.6], WAITS], () => deer.watchPlayer(true)); }
    if (s.led && !s.off && (near(...STONES) < .75 || W.onWetStone(player.x, player.z) && player.x < -3.4)) {
      s.off = true;
      sound.play('bell', .20);
      deer.walk(AWAY);
      ctx.goTo('river');
    }
  }
  function wakeWorld() { root.children.forEach(o => { if ('wasVisible' in o) { o.visible = o.wasVisible; delete o.wasVisible; } }); api.night = 0; }

  // ---------- help for a player who is stuck ----------
  const toTheFire = () => s.wood.length === WOOD || s.wood.length > 0 && s.laid + s.dryInHand >= WOOD; // enough in his hands
  const nearest = items => items.map(i => i.at).sort((a, b) => near(a[0], a[2]) - near(b[0], b[2]))[0] ?? [W.HUT.x, hutY, W.HUT.z];
  function next() { // what would bring the evening on: [line he mutters, where it is, where the parrot can sit]
    if (!s.drunk) return ['s1p', [.6, -4.2], [1.9, ground(1.9, -3.1) + .02, -3.1]];
    if (!s.lit) {
      if (toTheFire()) return ['s1q', W.FIRE, [W.FIRE[0] + .75, ground(W.FIRE[0] + .75, W.FIRE[1] + .6), W.FIRE[1] + .6]];
      const [x, , z] = nearest(dry.slice(0, 4).filter(d => !d.used)); // not the one on the boulder
      return ['s1q', [x, z], [x + .3, ground(x + .3, z), z]];
    }
    if (s.roots === 'basket') return ['s1r', W.BASKET, [W.BASKET[0] + .18, ground(...W.BASKET) + .24, W.BASKET[1]]];
    if (s.roots === 'held') return ['s1r', W.FIRE, [W.FIRE[0] + .75, ground(W.FIRE[0] + .75, W.FIRE[1] + .6), W.FIRE[1] + .6]];
    if (s.roots === 'burnt') return [null, W.SEAT, [W.SEAT[0] + .7, ground(W.SEAT[0] + .7, W.SEAT[1]), W.SEAT[1]]];
    if (!s.hut) {
      if (s.bundle >= 0) return ['s1s', [W.HUT.x - 1, W.HUT.z], [W.HUT.x - .8, hutY + 1.89, W.HUT.z + .75]];
      const [x, y, z] = nearest(bundles.filter(b => b.shown && !b.moving));
      return ['s1s', [x, z], [x, y + .28, z]];
    }
    return [s.sandals ? null : 's1t', [W.HUT.x, W.HUT.z], [W.HUT.x - .8, hutY + 1.89, W.HUT.z + .75]];
  }
  let plan = null, plannedAt = -1;
  function ahead() { // the same, but worked out only four times a second
    if (!plan || Math.abs(director.clock - plannedAt) > .25) { plan = next(); plannedAt = director.clock; }
    return plan;
  }
  const leads = { mark: [0, 0, 0], near: 1.7 };
  function helps(dt) { // when and how much is decided in src/help.js
    const morning = s.morning >= 0, none = s.film || meeting() || s.sliding >= 0 || (morning && (!s.led || s.off));
    if (!none) { const [x, z] = morning ? STONES : ahead()[1]; leads.mark[0] = x; leads.mark[1] = Math.max(ground(x, z), W.waterY(x)) + (s.bundle >= 0 ? 1.6 : .9); leads.mark[2] = z; }
    help.update(dt, none || ctx.tour.drives ? null : leads, { busy: !!things.working || callers.beside || player.inAir || player.slipping > 0, quiet: director.quiet && !director.expecting && !callers.talks });
    if (!none && !morning && s.guided && help.waited < 1 && !parrot.flying && s.guided !== String(ahead()[1])) { // thank you, back to the branch
      s.guided = null;
      if (!s.hut) parrot.flyTo(...W.PERCH, .5);
    }
  }
  function mutter() {
    if (s.morning >= 0) return;
    const [id] = ahead();
    if (id && !s.taught.has(id)) { s.taught.add(id); speak(id); }
  }
  function parrotHelps(first) { // flies to the next thing and calls, and calls again
    const cry = () => { parrot.chatter(1.2); sound.play('squawk', .5); };
    if (parrot.flying) return;
    const at = s.morning >= 0 ? [STONES[0] + .1, W.floorAt(...STONES) + .02, STONES[1] + .15] : ahead()[2], where = String(s.morning >= 0 ? STONES : ahead()[1]);
    if (!first && s.guided === where) { cry(); return; }
    s.guided = where;
    parrot.flyTo(...at, 0, cry);
  }
  // Where the firefly waits while no thing is near: at the place where the thing in his hands belongs; or, at night, if he is stuck, at the next thing.
  const beacon = { mark: [0, 0, 0] }, ford = { mark: [W.STEPS[1][0], W.waterY(W.STEPS[1][0]) + 1, W.STEPS[1][1]] };
  function goal() {
    if (s.film || meeting()) return null;
    if (s.morning >= 0) { if (!s.led || s.off || s.morning < 9) return null; return ford; }
    const carried = toTheFire() || s.roots === 'held' || s.roots === 'burnt' && s.monkeyHere || s.bundle >= 0;
    if (!carried && (dusk() < .5 || help.waited < (s.roots === 'gone' ? 8 : 30))) return null; // in the dark he needs it sooner
    const [x, z] = ahead()[1];
    beacon.mark[0] = x;
    beacon.mark[1] = Math.max(ground(x, z), W.waterY(x)) + (s.bundle >= 0 ? 1.7 : 1);
    beacon.mark[2] = z;
    return beacon;
  }
  // ---------- story mode: what he does next by himself ----------
  const tale = createTale({
    state: () => s, player, parrot, monkey, deer, dry, soaked, bundles,
    quiet: () => director.quiet && !director.expecting, waits: () => meeting() || s.sliding >= 0 || player.slipping > 0 || !!s.dip,
    use: { drink, shed, dry: dryThings, soaked: soakedThings, layWood, strike, blow, takeRoots, roast, offer, takeFruit, share, bundles: bundleThings, layLeaves, bed },
  });

  // each control is taught once, where it is first needed
  function teach() {
    const thing = things.current;
    if (thing?.hold && !s.taught.has('hold')) { s.taught.add('hold'); hud.hint(phone ? 'Hold the button' : 'Hold E', 5); }
    const [x, z, r] = W.STEPS[3];
    if (!s.taught.has('jump') && near(x, z) < r + .9 && player.shoes === 'bare') { s.taught.add('jump'); hud.hint(phone ? 'Jump to climb' : 'Space to jump', 6); }
  }

  // ---------- sound of the place ----------
  let hear = 0;
  function listen(dt) {
    if ((hear -= dt) > 0) return;
    hear = .12;
    const side = (x, z) => { const a = Math.atan2(-(x - player.x), -(z - player.z)) - player.yaw, d = near(x, z); return -Math.sin(a) * Math.min(.7, d / 6); };
    const x = clamp(player.x, -9, 9), z = W.streamZ(x), d = Math.hypot(x - player.x, z - player.z) - 1.6;
    sound.near('stream', .75 / (1 + (Math.max(0, d) / 3.2) ** 1.5), side(x, z));
    sound.near('fire', fire.burn.value * .95 / (1 + (near(...W.FIRE) / 2.2) ** 1.6), side(...W.FIRE));
    sound.near('night', .62 * smooth(.45, .85, dusk()), 0);
    sound.near('forest', .85 * (1 - .85 * smooth(.40, .80, dusk())), 0);
    if (director.clock > s.nextCall && director.quiet) {
      s.nextCall = director.clock + 9 + Math.random() * 14;
      if (dusk() < .6) sound.play(Math.random() < .6 ? 'koel' : 'peacock', .16 + .14 * Math.random()); else sound.play('frog', .10 + .12 * Math.random());
    }
    if (s.flutes === 0 && director.clock > 13 && director.quiet) { s.flutes = 1; s.flute = sound.play('flute', .42); }
    if (s.flutes === 1 && s.roots === 'gone' && director.clock > director.busy + 6) { s.flutes = 2; s.flute = sound.play('flute', .30); }
  }

  let lastStep = .016;
  const led = { vx: 0, vz: 0, yaw: 0, pitch: 0 };
  const api = {
    spark: 0, night: 0, morning: false, // for the light: sparks on the wood, and seconds since the stars began to turn
    begin, command, goal, tale,
    reset() { wakeWorld(); s.flute?.source.stop(); arrange(); },
    leave() { s.flute?.source.stop(); closeIn(0); Object.keys(MODELS).forEach(unloadModel); },
    lessons: () => ctx.at ? [] : [{ text: phone ? 'Give an order' : 'Q to command', done: () => s.commands > 0 }],

    // eyes that are led for a moment: to the water while he drinks, then up to the deer; and a player who does nothing at all
    guide() {
      if (s.dip) return Object.assign(down, { yaw: player.yaw, pitch: s.dip.back ? s.dip.from : DOWN, pull: ctx.calm ? 3 : s.dip.back ? 5 : 8 });
      if (things.working === drink) {
        const k = drink.done, a = aimAt(eye, spot.x + .1, W.waterY(spot.x) + (k > .55 && k < .85 ? .75 : 0), spot.z);
        return Object.assign(led, { vx: 0, vz: 0, yaw: a.yaw, pitch: a.pitch });
      }
      if ((things.working === roast || things.working === strike) && !input.looking) {
        const a = aimAt(eye, W.FIRE[0], fireY + .38, W.FIRE[1]);
        return Object.assign(led, { vx: 0, vz: 0, yaw: a.yaw, pitch: a.pitch });
      }
      if (s.deerTime >= 0 && s.deerTime < 3.2 && !input.looking && Math.abs(input.turnYaw) < .002 && Math.hypot(input.forward, input.side) < .1) {
        const a = aimAt(eye, W.DEER[0], ground(...W.DEER) + .75, W.DEER[1]);
        return Object.assign(led, { vx: 0, vz: 0, yaw: a.yaw, pitch: a.pitch });
      }
      if (player.used || player.idle < LEAD_AFTER || player.z < 5.5) return null;
      const z = player.z - 1.4, x = W.pathX(z), dx = x - player.x, dz = z - player.z, l = Math.hypot(dx, dz) || 1, speed = 1.3 * Math.min(1, (player.idle - LEAD_AFTER) * .5) * smooth(5.4, 7, player.z);
      const a = aimAt(eye, .2, 1.2, -3);
      return Object.assign(led, { vx: dx / l * speed, vz: dz / l * speed, yaw: a.yaw, pitch: a.pitch });
    },

    update(dt) {
      lastStep = dt;
      camera.updateMatrixWorld();
      director.update(dt);
      if (s.drunk && s.narrated === 'soon' && (s.commands >= 3 || director.clock > 40)) { s.narrated = true; speak('s1i', 1.2); }
      const thing = things.working ?? (things.current === blow ? blow : null), walking = Math.hypot(input.forward, input.side) > .35;
      // he kneels while his hands are busy near the ground, and for a moment after he drank
      const kneel = s.film ? 0 : s.deerTime >= 0 && s.deerTime < 5 && !walking && near(spot.x, spot.z) < 3 ? .75 : thing && !(thing === blow && walking) ? thing.kneel ?? 0 : 0;
      player.low = kneel;
      player.still = !!things.working?.kneel;
      sound.during('drink', .8, things.working === drink && drink.done > .12);
      walkOnStones(dt);
      lookDown(dt);
      meetDeer(dt);
      followHer(dt);
      if (s.morning < 0) tendFire(dt);
      cook(dt);
      moveHut(dt);
      props.update(dt);
      carryBundle();
      moveLeaf(dt);
      parrot.update(dt, eye);
      monkey.update(dt, eye);
      deer.update(dt, eye, ground);
      callers.update(dt);
      helps(dt);
      if (s.film) return;
      teach();
      listen(dt);
    },

    // for test pictures
    pretend(name) {
      arrange();
      if (name === 'deer') { deer.appear(W.DEER[0], ground(...W.DEER), W.DEER[1], -1.9); return .38; }
      if (!name || name === 'sunset') return 0;
      if (name === 'feet') { feet.slide(.8, 1); feet.show(-1.0, W.floorAt, -4.2, -.52); return .25; }
      if (name === 'morning') { thatch.forEach(t => { t.up = true; }); bundles.forEach(b => b.hide()); leanHut(.11); dry.slice(0, 3).forEach(d => d.hide()); fire.smoke.value = .22; sandals.put(1.0, W.floorAt(1, -3.35), -3.35, 2.6); parrot.sitAt(W.HUT.x - .8, hutY + 1.89, W.HUT.z + .75, -1.9); deer.appear(W.DEER[0], ground(...W.DEER), W.DEER[1], -1.9); api.morning = true; return 0; }
      dry.slice(0, 3).forEach((d, i) => d.put(...place(i)));
      fire.burn.value = 1;
      fire.coals.value = 1;
      fire.smoke.value = .3;
      sandals.put(1.0, W.floorAt(1, -3.35), -3.35, 2.6);
      if (name === 'dusk') { monkey.appear(W.SEAT[0], ground(W.SEAT[0], W.SEAT[1]) + W.SEAT[2], W.SEAT[1]); return .64; }
      bundles.forEach(b => b.hide());
      thatch.forEach(t => { t.up = true; });
      leanHut(.11);
      parrot.sitAt(W.HUT.x - .8, hutY + 1.89, W.HUT.z + .75, -1.9);
      return 1;
    },
    // where everybody is, for play tests
    get state() { return s; },
    animals: { parrot, monkey, deer }, wind, night, help, callers, director,
    // behind the title and during the walk in, only the animals move
    idle(dt) { for (const animal of [parrot, monkey, deer]) animal.update(dt, eye, ground); },
  };
  arrange();
  return api;
}
