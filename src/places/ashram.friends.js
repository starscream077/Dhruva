// The animals of the forest have followed him: parrot, monkey and little elephant. Whoever he has helped before is his friend and comes
// running. Whoever he has not keeps away and watches, until he is kind now; that counts exactly like then (the deeds in story.js).
// Nothing on the screen ever explains it. ashram.day.js says what time of day it is, and asks here where the parrot sits.
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { doDeed, hasDone } from '../story.js';
import { dress } from '../engine/materials.js';
import { makeJet } from '../engine/effects.js';
import { createMonkey, createElephant } from '../creatures.js';
import { createProps } from '../props.js';
import { loadShape, unloadModel } from '../models.js';

const MODELS = { monkey_sit: { bright: 1.9, metal: 0 }, monkey_run: { turn: -Math.PI / 2, bright: 1.9, metal: 0 }, elephant: { turn: .785, bright: .50, metal: 0 }, mango: { bright: 1.8, metal: 0 }, turban: { turn: -Math.PI / 2, bright: .9, metal: 0 } };
export const FRIEND_MODELS = Object.keys(MODELS);
export const FRIEND_SOUNDS = ['monkey', 'bite', 'trumpet', 'spray', 'purr', 'squawk', 'wings', 'splash', 'empty', 'stick', 'rustle', 'tear'];
const ELEPHANT = { // joints in metres, for createElephant
  mid: -.035, fore: .21, hind: -.55, hip: .62, belly: .46, knee: .24, swing: .34, pace: .82, trunk: [.025, .66, .74, .64], ear: .20, neck: .40,
  mud: [[.235, .80, -.16], [-.03, 1.13, .60], [.13, .92, -.60], [-.03, 1.23, -.10], [-.30, .80, -.14]],
};
const BRANCH = [W.SEAT[0], W.SEAT[1] - .015, W.SEAT[2]], DOWN = [3.2, 7.9]; // the monkey's place in the mango tree by the way in, and where he lands when he drops from it
const FILLS = .15, CLOSEST = 17, HOLDS = { elbow: [1, -.6, 0], lean: .22, honest: true }; // whoever he is shown fills at least this share of the picture's height, his view closes in until then, but never below so many degrees; his arm with the food
const HUT = W.HUTS[1], ledge = (a, r = 2.26) => [HUT[0] + Math.cos(a) * r, W.groundH(HUT[0], HUT[1]) + .137, HUT[1] - Math.sin(a) * r]; // on the low ledge of mud around the hut by the kitchen
const MANGOES = [ledge(-2.60), ledge(-2.545, 2.31)], LEAVES = ledge(-2.36); // where the mangoes lie, and where food can be left
const ROOFS = { greet: [W.HUTS[0], -2.05, 1.7], cow: [W.HUTS[3], -.9, 1.7], cook: [HUT, -2.36, 2.66] }; // where the parrot sits as long as he keeps away: hut, side, metres from its middle
const EDGE = [-4.0, 9.7];             // on the first day, and in the evening, she stands at the edge of the forest and watches
const SHALLOWS = [1.3, -18.35], PLAYS = [-9.6, -19.4], GREETS = [-3.95, -18.75]; // the elephant: where she stands and watches, where she plays, and where she runs to
const BEGINS = 9, WITH = 2.75;        // seconds of sweeping until the monkey shows himself; how far from Dhruva he sweeps
const STEPS_BACK = 3.0, TOO_CLOSE = 2.0, BIRD_WAITS = 3.6; // metres
const WANTS_SILK = 14;                // seconds that he has swept with Dhruva before he takes the silk
const NIGHT = 48;                     // seconds after the meal until the day ends, if he does nothing

// day: { part, sweeps (seconds), swings (-1 to 1), broom (is he sweeping now), ends() }
export async function createFriends(ctx, { root, tex, touch, parrot, director, blocks, work, day }) {
  const { engine, player, things, sound, hud, input, calm } = ctx, { camera } = engine, eye = camera.position, drops = ctx.pipeline.look.drops, ground = W.groundH, { later, speak } = director;
  const [sits, runs, stands, fruit, silk] = await Promise.all(Object.entries(MODELS).map(([name, how]) => loadShape(name, how)));
  const monkey = createMonkey(engine, { sit: sits, run: runs, hat: silk, sound, floorAt: ground }), elephant = createElephant(engine, { stand: stands, shape: ELEPHANT, sound }), jet = makeJet(engine);
  root.add(monkey.group, elephant.group, jet.dots);
  const { body, copies, pickUp, glide, beforeEyes, ...props } = createProps({ engine, root });
  const mangoes = [body(fruit, .06), body(fruit.clone(), .06)];
  const bark = dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [1.9, 1.45, 1.0], dry: 1 }), straw = dress(engine, 'leaf', { map: tex.grass, loose: true, straw: true });
  const [stick] = copies(W.makeHandle(), bark, 1, 2), [brush] = copies(W.makeBrush(), straw, 1, 3), smoothly = (tint, tile) => dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile, tint, dry: 1 }), [plate] = copies(W.makePlate(), smoothly([.80, 1.35, .34], [.4, .4]), 1, 2), [food] = copies(W.makeFood(), smoothly([4.6, 2.7, 1.1], [.5, .5]), 1, 2), tree = W.makeMangoBough(), [bough] = copies(tree.wood, smoothly([1.05, .98, .84], [1, 1]), 1, 2), [crown] = copies(tree.leaf, dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, tree: true, tall: .3, wind: .05, tint: [.92, .96, .72] }), 1, 3);
  for (const p of [bough, crown]) p.put(W.SEAT[0], 0, W.SEAT[2]);
  for (const [x, y, z, a] of tree.hangs) body(fruit.clone(), .01).put(x, y, z, a, .2, .1);
  const block = [0, -60, .95], near = (x, z) => Math.hypot(x - player.x, z - player.z), v = new THREE.Vector3(), tip = new THREE.Vector3(), up = new THREE.Vector3(), quat = new THREE.Quaternion(), turned = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0);
  blocks.push(block);
  const friend = { get monkey() { return hasDone('monkeyKind'); }, get parrot() { return hasDone('parrotFed'); }, get elephant() { return hasDone('elephantClean'); } };

  let s;
  const fresh = () => ({ met: false, won: false, known: false, monkey: 'away', bowed: false, copies: 0, still: 0, swing: 0, mango: -1, laid: null, eats: 0, food: 'pot', plate: null, bird: 'sits', night: 0, elephant: 'away', washed: 0, with: 0, silk: false, runs: 0, flaps: 4, wet: 0, jet: null, sprayed: false, leads: 0, busy: 0, look: [0, 0, 0], zoom: 0 });

  // ---------- what is said, each line only once ----------
  function meets(kind) { if (s.met) return; s.met = true; speak(kind === 'friend' ? '2c14' : '2c15', .7); }
  function wins(deed) { doDeed(deed); hud.buzz(); if (!s.won) { s.won = true; speak('2c17', 1.0); } }
  function comesUp(d, at) { // he walks up to one that keeps away, and looks at it
    if (s.known || !s.met || d > 3.7 || s.leads > 0 || !director.quiet || director.expecting) return;
    const off = Math.atan2(player.x - at.x, player.z - at.z) - player.yaw;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > .6 || player.pitch < -.45) return;
    s.known = true;
    speak('2c16', .2);
  }
  const show = (x, y, z, seconds, tall) => { s.look = [x, y, z]; s.leads = seconds; s.busy = 12; s.tall = tall; }; // his eyes are led there for a moment

  // ---------- the monkey ----------
  const sweepsNow = () => ['sweep', 'broom', 'free'].includes(day.part);
  const besideHim = () => { // in front of him to the left, where he can see him, but not in the way of his broom
    const a = player.yaw + .50; let x = player.x - Math.sin(a) * WITH, z = player.z - Math.cos(a) * WITH;
    for (let k = 0; k < 6 && W.yard(x, z) < .3; k++) { x += (.4 - x) * .22; z += (-1.2 - z) * .22; }
    return [x, ground(x, z), z];
  };
  function bowsBadly(then) { // so low that he nearly falls over
    s.bowed = true;
    monkey.stretch(1);
    later(.6, () => { monkey.stretch(0); monkey.bow(1.25); monkey.chatter(); });
    later(1.5, () => monkey.bow(-.35));
    later(2.0, () => monkey.bow(.12));
    later(2.5, () => { monkey.bow(0); then?.(); });
  }
  function monkeys(dt) {
    if (day.part === 'cook' || day.part === 'meal') return;
    const [bx, by, bz] = BRANCH, there = near(bx, bz), friendly = friend.monkey;
    if (s.monkey === 'away' && !day.second && sweepsNow() && day.sweeps > BEGINS && director.quiet && !director.expecting) {
      if (friendly) { s.monkey = 'comes'; meets('friend'); monkey.chatter(); monkey.hop([[DOWN[0], ground(...DOWN), DOWN[1]]], () => monkey.go([besideHim()], () => { monkey.face(player.x, player.z); bowsBadly(() => { s.monkey = 'copies'; monkey.watch(); }); }, 1.5), 1.1); }
      else { s.monkey = 'watches'; monkey.chatter(); show(bx, by + .22, bz, 5.2, .48); meets('stranger'); }
    }
    if (s.monkey === 'copies') {
      const d = near(monkey.at.x, monkey.at.z), sweeps = day.broom;
      s.still = sweeps ? 0 : s.still + dt;
      const aside = Math.atan2(player.x - monkey.at.x, player.z - monkey.at.z) - player.yaw, unseen = Math.abs(Math.atan2(Math.sin(aside), Math.cos(aside)) - .3) > .62;
      if (!monkey.busy && (d > 4.6 || d < 1.4 || (sweeps && unseen)) && s.still < 5) monkey.go([besideHim()], null, d > 7 ? 1.5 : 1);
      s.copies += ((sweeps && !monkey.busy ? 1 : 0) - s.copies) * (1 - Math.exp(-dt * 5));
      s.with += dt;
      if (!s.silk && s.with > WANTS_SILK && !sweeps && !monkey.busy && !day.held && director.quiet && !director.expecting) takesSilk();
      s.swing += (day.swings - s.swing) * (1 - Math.exp(-dt * 4.5)); // always a little late
      if (s.still > 26 && !monkey.busy && d > 2) { s.monkey = 'rests'; monkey.go([[DOWN[0], ground(...DOWN), DOWN[1]], BRANCH], () => monkey.watch(), 1); }
    } else if (s.monkey === 'rests' && day.broom && !monkey.busy) { s.monkey = 'copies'; s.still = 0; monkey.go([[DOWN[0], ground(...DOWN), DOWN[1]], besideHim()], null, 1.4); }
    if (s.monkey !== 'copies') s.copies *= Math.exp(-dt * 6);
    // he waits on his branch until the mango lies there and nobody is close to it
    if (s.monkey === 'watches') {
      monkey.stretch(s.mango >= 0 && there < 7 ? 1 : 0);
      comesUp(there, monkey.at);
      if (s.laid && near(s.laid[0], s.laid[2]) > STEPS_BACK) {
        s.monkey = 'fetches';
        monkey.stretch(0);
        const [x, y, z] = s.laid, l = Math.hypot(bx - x, bz - z) || 1;
        monkey.hop([[DOWN[0], ground(...DOWN), DOWN[1]]], () => monkey.go([[x + (bx - x) / l * .26, y, z + (bz - z) / l * .26]], () => { monkey.face(x, z); s.monkey = 'eats'; s.eats = 0; }, 1), 1);
      }
    } else if (s.monkey === 'fetches' && near(s.laid[0], s.laid[2]) < TOO_CLOSE) { s.monkey = 'watches'; monkey.chatter(); monkey.go([[DOWN[0], ground(...DOWN), DOWN[1]], BRANCH], () => monkey.watch(), 1.6); }
    if (s.monkey === 'eats') {
      const was = s.eats;
      s.eats += dt;
      const at = t => was < t && s.eats >= t;
      if (at(.3)) monkey.bow(.42);
      if (at(.7) || at(1.5)) sound.play('bite', .7);
      if (at(1.9)) { mangoes[s.laid[3]].hide(); monkey.bow(0); }
      if (at(2.4)) { monkey.watch(); wins('monkeyKind'); }
      if (at(4.2)) bowsBadly(() => { s.laid = null; s.monkey = 'copies'; s.still = 0; });
    }
  }
  // What is left of the silk turban: he has it before Dhruva knows. He runs after him, two steps, and thinks better of it.
  function takesSilk() {
    s.silk = true;
    s.monkey = 'steals';
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), x = player.x - sin * 1.0 + cos * .35, z = player.z - cos * 1.0 - sin * .35, l = Math.hypot(DOWN[0] - x, DOWN[1] - z) || 1, away = Math.min(5, l), ex = x + (DOWN[0] - x) / l * away, ez = z + (DOWN[1] - z) / l * away;
    monkey.go([[x, ground(x, z), z]], () => {
      monkey.face(player.x, player.z);
      monkey.stretch(1);
      later(.45, () => {
        sound.play('tear', .25); sound.play('rustle', .6);
        monkey.stretch(0); monkey.hat(true); monkey.chatter(); hud.buzz();
        monkey.go([[ex, ground(ex, ez), ez]], () => { monkey.watch(); monkey.chatter(); later(2.6, () => bowsBadly(() => { s.monkey = 'copies'; s.still = 0; })); }, 1.5);
        s.runs = 2.6;
        speak('2c19', .35);
      });
    }, 1.5);
  }
  // his own little broom: he holds it like Dhruva, only the wrong way round
  function littleBroom() {
    if (s.copies < .04) { if (stick.shown) { stick.hide(); brush.hide(); } return; }
    const SIZE = .40, a = Math.atan2(player.x - monkey.at.x, player.z - monkey.at.z), sin = Math.sin(a), cos = Math.cos(a), side = .30 * s.swing;
    tip.set(monkey.at.x + sin * .40 + cos * side, monkey.at.y + .02 + (1 - s.copies) * .10, monkey.at.z + cos * .40 - sin * side);
    up.set(monkey.at.x + sin * .10 + cos * .10, monkey.at.y + .46, monkey.at.z + cos * .10 - sin * .10).sub(tip).normalize();
    turned.setFromQuaternion(quat.setFromUnitVectors(UP, up), 'YXZ');
    for (const p of [stick, brush]) p.put(tip.x, tip.y, tip.z, turned.y, turned.x, turned.z, SIZE * smooth(0, .5, s.copies));
    monkey.bow(.10 + .10 * Math.abs(s.swing));
  }
  const takes = mangoes.map((item, i) => {
    const take = things.add({
      at: item.at, mark: [0, 0, 0], low: true, word: 'Take the mango', icon: 'fruit',
      ready() { take.mark[0] = item.at[0]; take.mark[1] = item.at[1] + .35; take.mark[2] = item.at[2]; return item.shown && s.mango < 0 && !s.laid && !player.burden && s.food !== 'hand' && day.part !== 'meal' && day.part !== 'cook'; },
      use() { s.mango = i; sound.play('stick', .4); hud.buzz(); pickUp(item); },
    });
    return take;
  });
  const lay = things.add({
    at: [0, 0, 0], size: 0, mark: [0, 0, 0], low: true, word: 'Put the mango down', icon: 'fruit',
    ready() {
      if (s.mango < 0 || s.monkey !== 'watches' || near(BRANCH[0], BRANCH[2]) > 6.2) return false;
      const x = player.x - Math.sin(player.yaw) * 1.05, z = player.z - Math.cos(player.yaw) * 1.05;
      lay.at[0] = lay.mark[0] = x; lay.at[1] = ground(x, z) + .3; lay.mark[1] = lay.at[1] + .1; lay.at[2] = lay.mark[2] = z;
      return W.outside(x, z) < -.3 && Math.hypot(x - W.MANGO[0], z - W.MANGO[1]) > 1.9;
    },
    use() {
      const item = mangoes[s.mango], [x, , z] = lay.at, y = ground(x, z), hand = beforeEyes(.25, -.28, -.6);
      item.put(hand.x, hand.y, hand.z);
      glide(item, [x, y - .012, z, 1.2, .9, .4], .5, () => sound.play('stick', .3), .02);
      s.laid = [x, y, z, s.mango];
      s.mango = -1;
    },
  });

  // ---------- the parrot ----------
  const roof = ([hut, a, r]) => [hut[0] + Math.cos(a) * r, W.roofY(hut, r) + .10, hut[1] - Math.sin(a) * r];
  const takeFood = things.add({
    at: [W.HEARTH[0], ground(...W.HEARTH) + .5, W.HEARTH[1]], size: .35, mark: [W.HEARTH[0], ground(...W.HEARTH) + .95, W.HEARTH[1]], low: true, word: 'Take some food', icon: 'pot',
    ready: () => !friend.parrot && !day.second && s.food === 'pot' && (day.part === 'left' || day.part === 'free') && s.mango < 0 && !player.burden,
    use() { s.food = 'hand'; sound.play('stick', .4); hud.buzz(); },
  });
  const leave = things.add({
    at: [LEAVES[0], LEAVES[1] + .1, LEAVES[2]], size: .4, mark: [LEAVES[0], LEAVES[1] + .45, LEAVES[2]], low: true, word: 'Leave it here', icon: 'hand',
    ready: () => s.food === 'hand',
    use() { s.food = 'laid'; glideFood(); sound.play('rustle', .5); hud.buzz(); },
  });
  function glideFood() { for (const [p, h] of [[plate, 0], [food, .012]]) { p.at[4] = 0; glide(p, [LEAVES[0], LEAVES[1] + h, LEAVES[2], 2.2, 0, 0, 1], .5, null, .03); } }
  function birds(dt) {
    if (s.food === 'hand') { // on a leaf in his hand
      const p = beforeEyes(.17, -.215, -.60), b = .006 * Math.sin(player.stride * Math.PI), sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      touch.right.reach(p.x, p.y + b - .012, p.z, [0, -1, 0], [-sin - cos * .5, 0, -cos + sin * .5], .35, undefined, HOLDS);
      plate.put(p.x, p.y + b, p.z, player.yaw, 0, 0, .8);
      food.put(p.x, p.y + b + .010, p.z, player.yaw, 0, 0, .8);
    }
    if (friend.parrot && s.bird !== 'eats') return;
    if (day.part === 'left') {
      if (s.bird === 'sits' && !(ctx.tour.drives && s.night < NIGHT) && (s.night += dt * (s.food === 'hand' || s.food === 'laid' ? .5 : 1)) > NIGHT) { s.night = 0; day.ends(); return; } // night comes in any case, only later while he is busy with it
      comesUp(near(parrot.at.x, parrot.at.z), parrot.at);
    }
    if (s.food === 'laid' && s.bird === 'sits' && !parrot.flying && near(LEAVES[0], LEAVES[2]) > BIRD_WAITS) {
      s.bird = 'eats';
      const [x, y, z] = LEAVES;
      parrot.flyTo(x + .16, y + .01, z + .10, Math.atan2(-.16, -.10), () => { // he looks once at Dhruva, and then he eats
        later(.7, () => { parrot.chatter(.9); sound.play('bite', .6); });
        later(1.9, () => { parrot.chatter(.8); sound.play('bite', .6); food.hide(); });
        later(3.0, () => { wins('parrotFed'); sound.play('squawk', .5); });
        later(5.6, () => { s.bird = 'friend'; s.food = 'gone'; plate.hide(); parrot.flyTo(W.JAR[0], ground(...W.JAR) + .60, W.JAR[1] + .30, 1.2, () => parrot.chatter(.6)); if (day.part === 'left') later(4.2, () => day.ends()); });
      });
    }
  }
  // the first meal is ready, and he does not wait to be asked
  function steals() {
    const [hx, hz] = W.HEARTH, y = ground(hx, hz);
    meets('friend');
    parrot.flyTo(hx + .17, y + .425, hz + .10, -2.2, () => { parrot.chatter(.5); later(.9, () => { sound.play('bite', .5); sound.play('squawk', .45); parrot.flyTo(W.JAR[0], ground(...W.JAR) + .60, W.JAR[1] + .30, 1.2); }); });
  }

  // ---------- the elephant ----------
  function sprays() {
    elephant.spray(() => {
      jet.start({ seconds: .55, air: .34, arc: .35, spread: .22, size: 1.5 });
      s.jet = 'trunk';
      later(.30, () => { s.wet = 1; player.shake = calm ? 0 : .7; hud.buzz(30); });
      later(1.4, () => { elephant.rejoice(3); sound.play('trumpet', .6); });
    });
  }
  const wash = things.add({
    at: [0, 0, 0], size: 1.0, mark: [0, 0, 0], word: 'Pour the water', icon: 'water', hold: 2.6,
    ready() { const { x, y, z } = elephant.at; wash.at[0] = wash.mark[0] = x; wash.at[1] = y + .9; wash.mark[1] = y + 1.6; wash.at[2] = wash.mark[2] = z; return s.elephant === 'watches' && work.state.yoked && (work.state.level > .55 || things.working === wash); },
    use() {
      wash.done = 0;
      work.state.level = work.state.tilt = 0;
      s.elephant = 'clean';
      for (let i = 0; i < 5; i++) elephant.mud[i] = 0;
      sound.play('purr', .7);
      wins('elephantClean');
      elephant.flap();
      later(1.4, () => { elephant.rejoice(3); sound.play('trumpet', .8); });
      later(5.2, () => sprays());
      later(9.5, () => elephant.walk([PLAYS]));
    },
  });
  function elephants(dt) {
    const river = ['cow', 'carry', 'yoke', 'free'].includes(day.part);
    if (!river && friend.elephant) { if (elephant.group.visible) elephant.vanish(); block[1] = -60; s.elephant = 'away'; return; }
    if (!river && s.elephant === 'away') { // she has followed him as well, and does not come nearer
      s.elephant = 'edge';
      elephant.appear(EDGE[0], ground(...EDGE), EDGE[1], Math.atan2(.5 - EDGE[0], 3 - EDGE[1]));
      elephant.mud.fill(1);
    }
    if (s.elephant === 'away') {
      const [x, z] = friend.elephant ? PLAYS : SHALLOWS;
      s.elephant = friend.elephant ? 'plays' : 'watches';
      elephant.appear(x, ground(x, z), z, friend.elephant ? 1.2 : Math.atan2(W.LANDING[0] - x, W.LANDING[1] + 5 - z));
      elephant.mud.fill(friend.elephant ? 0 : 1);
    }
    const d = near(elephant.at.x, elephant.at.z), byRiver = near(...W.LANDING);
    block[0] = elephant.at.x; block[1] = elephant.at.z;
    if (s.elephant === 'edge') {
      if ((s.flaps -= dt) < 0) { s.flaps = 6 + 5 * Math.random(); elephant.flap(); }
      if (d < 8 && ['sweep', 'left'].includes(day.part)) meets('stranger');
      comesUp(d - .9, elephant.at);
    }
    if (s.elephant === 'plays' && !s.sprayed && byRiver < 5.5) {
      s.sprayed = true;
      meets('friend');
      sound.play('trumpet', .7);
      elephant.walk([GREETS], () => { later(.5, sprays); later(6.5, () => elephant.walk([PLAYS])); }, 2.1);
    }
    if (s.elephant === 'watches') {
      if (!s.greeted && byRiver < 7) { s.greeted = true; elephant.flap(); show(elephant.at.x, elephant.at.y + .7, elephant.at.z, 2.6, 1.3); meets('stranger'); }
      comesUp(d - .9, elephant.at);
      const pours = things.working === wash;
      work.state.tilt = pours ? smooth(0, .2, wash.done) : Math.max(0, (work.state.tilt ?? 0) - dt * 3);
      if (pours) {
        if (!s.pouring) { s.pouring = true; jet.start({ seconds: 2.3, air: .30, arc: .10, spread: .10, size: 1.4 }); s.jet = 'pot'; }
        for (let i = 0; i < 5; i++) elephant.mud[i] = 1 - smooth(.15 + i * .08, .62 + i * .08, wash.done);
      } else { s.pouring = false; if (s.jet === 'pot') { jet.stop(); s.jet = null; } }
    }
    work.state.washes = things.working === wash;
    elephant.wet.value += ((things.working === wash || s.elephant === 'clean' ? .8 : .15) - elephant.wet.value) * (1 - Math.exp(-dt * .9));
    if ((s.elephant === 'plays' || s.elephant === 'clean') && d < 16 && !elephant.spraying && Math.random() < dt * .10) { elephant.rejoice(1.6); if (Math.random() < .5) sound.play('splash', .35); }
    if (s.jet === 'trunk') { elephant.trunkTip(jet.from); jet.to.copy(eye); jet.to.y += .05; } else if (s.jet === 'pot') { jet.from.copy(beforeEyes(.14, -.30, -.95)); jet.to.set(elephant.at.x, elephant.at.y + 1.1, elephant.at.z); }
  }

  const looks = { yaw: 0, pitch: 0, pull: 1.5 }, chase = { vx: 0, vz: 0, yaw: 0, pitch: 0, pull: 3 };
  const api = {
    monkey, elephant,
    get state() { return s; },
    // for story mode
    use: { takes, lay, takeFood, leave, wash },
    get tameMonkey() { return friend.monkey; },
    bird: () => [parrot.at.x, parrot.at.y + .1, parrot.at.z],
    tonight() { s.night = NIGHT; }, // he does not wait for the night
    // everybody where they belong at this time of day. part: like in ashram.day.js; fresh: a new visit
    arrange(first) {
      if (first) { s = fresh(); mangoes.forEach((m, i) => { const [x, y, z] = MANGOES[i]; m.put(x, y + .012, z, i * 2.1, .9, .4); }); }
      props.stop?.();
      jet.stop();
      s.jet = null; s.leads = 0; s.wet = 0; s.copies = 0; s.elephant = 'away'; s.greeted = s.sprayed = false; s.night = 0;
      s.bird = friend.parrot ? 'friend' : 'sits';
      s.food = friend.parrot ? 'gone' : 'pot';
      plate.hide(); food.hide(); stick.hide(); brush.hide();
      if (s.laid) { mangoes[s.laid[3]].hide(); s.laid = null; }
      if (s.mango >= 0) { const i = s.mango, [x, y, z] = MANGOES[i]; mangoes[i].put(x, y + .012, z, i * 2.1, .9, .4); s.mango = -1; }
      elephant.vanish();
      monkey.vanish();
      monkey.bow(0); monkey.stretch(0);
      s.runs = 0;
      s.monkey = s.monkey === 'away' ? 'away' : friend.monkey ? 'rests' : 'watches';
      if (day.part !== 'cook') { monkey.appear(...BRANCH); monkey.watch(); monkey.hat(s.silk); }
    },
    // where the parrot sits at this moment of the day, if he keeps away: x, y, z; else nothing
    roof: when => friend.parrot ? null : roof(ROOFS[when]),
    steals() { if (friend.parrot) steals(); },
    get leftover() { return !friend.parrot; },
    // she makes herself noticed: a trunk full of water over her own back, if she stands in it
    plays() {
      elephant.flap(); elephant.rejoice(1.6);
      if (s.elephant === 'edge') return;
      later(.3, () => { if (elephant.spraying || s.jet) return; const { x, y, z } = elephant.at; elephant.trunkTip(jet.from); jet.to.set(x - .9 * Math.sin(elephant.turn), y + .9, z - .9 * Math.cos(elephant.turn)); jet.start({ seconds: .7, air: .7, arc: 1.1, spread: .5, size: 1.6 }); });
      later(.7, () => sound.play('splash', .5));
    },
    get shows() { return s.leads > 0; }, // his eyes are being led to one of them
    get tame() { return friend.parrot; },
    get muddy() { return !friend.elephant; },
    startsNight() { s.night = 0; meets('stranger'); parrot.chatter(1); sound.play('squawk', .5); show(parrot.at.x, parrot.at.y + .12, parrot.at.z, 4.2, .27); },
    // his eyes are led for a moment; he can always look elsewhere
    guide() {
      if (s.runs > 0) { // after the monkey: two steps, then he stops
        const { x, z } = monkey.at, dx = x - player.x, dz = z - player.z, l = Math.hypot(dx, dz) || 1, v = s.runs > 1.9 && l > 1.6 ? 2.3 : 0;
        return Object.assign(chase, { vx: dx / l * v, vz: dz / l * v, yaw: Math.atan2(-dx, -dz), pitch: -.22 });
      }
      if (!(s.leads > 0) || input.looking || Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .003) return null;
      const [x, y, z] = s.look;
      return Object.assign(looks, { yaw: Math.atan2(player.x - x, player.z - z), pitch: Math.atan2(y - eye.y, near(x, z)) });
    },
    update(dt) {
      if (day.broom && (s.busy -= dt) > 0) { /* his eyes are on the broom: whoever he is shown waits until he stops, but not for ever */ } else s.leads = Math.max(0, s.leads - dt);
      s.runs = Math.max(0, s.runs - dt);
      props.update?.(dt);
      monkeys(dt);
      littleBroom();
      birds(dt);
      elephants(dt);
      monkey.update(dt, eye);
      elephant.update(dt, eye, (x, z) => ground(x, z));
      jet.update(dt);
      s.zoom += ((s.leads > .9 && !input.looking && !day.broom ? 1 : 0) - s.zoom) * (1 - Math.exp(-dt * 2.2));
      const wide = camera.aspect < 1 ? 66 : 50, [lx, ly, lz] = s.look, fits = 2 * Math.atan((s.tall ?? 1) / FILLS / 2 / Math.max(.5, Math.hypot(lx - eye.x, ly - eye.y, lz - eye.z))) * 180 / Math.PI;
      const fov = lerp(wide, clamp(fits, CLOSEST, wide), s.zoom < .004 ? 0 : s.zoom);
      if (Math.abs(camera.fov - fov) > .005) { camera.fov = fov; camera.updateProjectionMatrix(); }
      s.wet = Math.max(0, s.wet - dt / 3);
      drops.value = s.wet;
    },
    light(pixels) { jet.pixels.value = pixels; },
    leave() { drops.value = 0; camera.fov = camera.aspect < 1 ? 66 : 50; camera.updateProjectionMatrix(); FRIEND_MODELS.forEach(unloadModel); },
  };
  return api;
}
