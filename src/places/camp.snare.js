// Scene 3, "The snare": the second evening at the camp (GAMEPLAY.md, section 4).
// He is hungry and sets a snare with silk from his turban. Then rain, a cry close by, and the deer who showed him the water.
// The first half is still a joke. From the rain on there is no music, no joke and no help: he is alone with what he has done.
import * as THREE from 'three';
import * as W from './camp.world.js';
import { clamp, smooth, makeBroad, Mesh, tube, noise } from '../world.js';
import { aimAt } from '../player.js';
import { voicesOf, hasDone } from '../story.js';
import { dress, toGeometry } from '../engine/materials.js';
import { belong } from '../lit.js';
import { makeSwarm } from '../engine/effects.js';
import { createProps } from '../props.js';
import { createDirector } from '../director.js';
import { createDeer, createLyingDeer } from '../creatures.js';
import { loadShape, unloadModel } from '../models.js';
import { atHand, createTouch, stepUp, WORKING_HAND } from '../hands.js';
import { makeBandage, LYING } from './temple.world.js';
import { createWind, LEAVES } from '../wind.js';
import { createHelp } from '../help.js';
import { createTale } from './snare.tale.js';

const LINES = ['s1c', 's1d', 's1e', 's3a', 's3b', 's3c', 's3d', 's3e'];
export const SNARE_SOUNDS = [
  'bell', 'glow', 'rustle', 'stick', 'lay', 'hiss', 'frog', 'koel', 'bend', 'tear', 'cry', 'breath', 'rain', 'rain_roof', 'thunder_near', 'thunder', 'thunder_far', 'gust', ...voicesOf(LINES),
];
const MODELS = {
  deer: { foot: [-.05, 0, -.10], bright: 1.6, metal: 0 },
  deer_rest: { turn: .94, bright: 1.6, metal: 0 },
  pot: { bright: .8, metal: 0 }, basket: { bright: .85, metal: 0 },
};
export const SNARE_MODELS = [...Object.keys(MODELS), WORKING_HAND];
// Joints in metres, for createDeer.
const DEER = { mid: 0, fore: .27, hind: -.26, hip: .50, belly: .36, knee: .23, tail: -.40, swing: .46, pace: .80 };
export const SILK = 0xe8d8b4;                 // the cloth of his turban
const REPEAT = 60;                            // seconds before he may give the same order again
const SILENCE = 4;                            // seconds in which the blank button does nothing
const PATIENCE = 40;                          // seconds after which the cry comes, wherever he is
const TIE_AT = .13;                           // height of the noose

const deg = Math.PI / 180;

export async function createSnare(ctx, { root, tex, fire, rain, storm, blocks, setDusk }) {
  const { engine, player, things, sound, say, hud, input, phone } = ctx, { camera } = engine;
  const eye = camera.position, ground = (x, z) => W.groundH(x, z);
  const near = (x, z) => Math.hypot(x - player.x, z - player.z);
  const fireY = ground(...W.FIRE), hutY = ground(W.HUT.x, W.HUT.z);
  const noose = [W.SNARE[0], ground(...W.SNARE) + TIE_AT, W.SNARE[1]];

  // ---------- things ----------
  const { copies, body, beforeEyes, pickUp, glide, ...props } = createProps({ engine, root });
  const bark = (tint, dry = 0) => dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1.2], tint, dry });
  const leaves = o => dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, loose: true, ...o });
  // what is left of yesterday: burnt wood, the crooked hut
  const wood = copies(W.makeStick(3), bark([.5, .45, .4], 1), 3), [frame] = copies(W.makeFrame(), bark([1.2, 1.1, .95]), 1, 2);
  const thatch = W.POLES.map((z, i) => copies(W.makeThatch(11 + i, z), leaves({ thatch: true, tint: [1.3, 1.05, .85] }), 1)[0]);
  const [tuft] = copies(W.makeBundle(9), leaves({ thatch: true, tint: [1.25, 1.3, .95] }), 1); // the leaves at the tip of the young tree
  const yamLeaves = copies(makeBroad(5), leaves({ soft: true, tint: [1.25, 1.12, 1] }), W.YAMS.length);
  const yamShape = new Mesh();
  tube(yamShape, Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [.05 * noise(t * 2, 4), -.10 + .20 * t, .04 * noise(t * 2, 9), .012 + .038 * Math.sin(Math.PI * clamp(t * .9 + .05)) ** .7]; }), 9, 1);
  const yams = copies(yamShape, bark([1.35, .95, .62], 1), W.YAMS.length * 2);
  const touch = await createTouch(engine, root); // his hands on the silk
  const [deerModel, restModel, potModel, basketModel] = await Promise.all(Object.entries(MODELS).map(([name, how]) => loadShape(name, how)));
  const pot = body(potModel, .24), basket = body(basketModel, .30);
  blocks.push([...W.BASKET, .26], [...W.POT, .2], [...W.SAPLING, .16]);

  // Shapes that bend while he watches: worked out again for every step, always with the same number of corners.
  const silk = () => new THREE.MeshStandardMaterial({ color: SILK, roughness: .55, metalness: 0, side: THREE.DoubleSide });
  function flexible(shape, material, own) {
    const g = own ? new THREE.BufferGeometry() : toGeometry(shape), mesh = new THREE.Mesh(g, material);
    if (own) { g.setAttribute('position', new THREE.Float32BufferAttribute(shape.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(shape.n, 3)); g.setIndex(shape.i); }
    mesh.renderOrder = 3;
    if (own) belong(mesh, engine.U, { radius: .1 });
    mesh.frustumCulled = false;
    root.add(mesh);
    return { mesh, set({ p, n }) { for (const [name, list] of [['position', p], ['normal', n]]) { g.attributes[name].array.set(list); g.attributes[name].needsUpdate = true; } } };
  }
  const sapling = flexible(W.makeSapling(0), bark([1.0, 1.05, .8], .6)), cloth = flexible(W.makeNoose(W.saplingTip(1), noose, .16), silk(), true);
  const deer = createDeer(engine, { stand: deerModel, shape: DEER });
  const bandage = new THREE.Mesh(toGeometry(makeBandage()), silk());
  const lying = createLyingDeer(engine, { rest: restModel, cloth: bandage, shape: LYING });
  const swarm = makeSwarm(engine, hasDone('askedPond') ? 13 : 9); // the lights the Yaksha gave him come when he asks
  root.add(deer.group, lying.group, swarm.dots);

  function bendTree(k, tremble = 0) {
    const bent = k + tremble;
    sapling.set(W.makeSapling(bent));
    const [x, y, z] = W.saplingTip(bent);
    tuft.put(x, y - .02, z, .9, 0, -.4 - 1.3 * k, .24);
  }

  // ---------- time and voices ----------
  const director = createDirector({ say });
  const { later, speak, sayNow } = director;
  let s;
  const fresh = () => ({
    began: -1, taught: new Set(), film: false, said: new Map(), silent: 0,
    scorned: false,          // he has seen the roots
    bent: 0, tied: false, tiedAt: 0,
    rain: 0, wet: 0, out: false, waited: false,
    cried: false, nextCry: 0,
    met: -1, silence: 0, words: false, asks: false, asked: -1, free: false, sunk: 0, lifted: false,
    nextCall: 8, tale: {},   // tale: what he has done by himself in story mode
  });
  const over = () => s.rain > 0; // the joke is over
  // Leaves show the way as long as it is still a joke; from the rain on nobody helps him.
  const wind = createWind(ctx, root, LEAVES, { floorAt: W.floorAt, solid: [...blocks], over: (x, z) => Math.hypot(x - W.HUT.x, z - W.HUT.z) < 2 ? hutY + 2.6 : -99 }), help = createHelp(ctx, { wind }), leads = { mark: [0, 0, 0], near: 1.5 };
  function helps(dt) {
    const none = s.film || over() || s.tied, [x, z] = W.YAMS[0], [mx, my, mz] = !s.scorned ? [x, ground(x, z) + 1, z] : s.bent === 1 ? tie.mark : bend.mark;
    leads.mark[0] = mx; leads.mark[1] = my; leads.mark[2] = mz;
    help.update(dt, none || ctx.tour.drives ? null : leads, { busy: !!things.working || player.inAir, quiet: director.quiet && !director.expecting });
  }
  function hut() {
    const standing = new THREE.Matrix4().makeTranslation(W.HUT.x, hutY, W.HUT.z), tilt = new THREE.Matrix4().set(1, 0, 0, 0, 0, Math.cos(.11), 0, 0, 0, Math.sin(.11), 1, 0, 0, 0, 0, 1).premultiply(standing);
    for (const part of [frame, ...thatch]) { part.base = tilt; part.put(0, 0, 0); }
  }
  function arrange() {
    s = fresh();
    director.restart();
    help.reset();
    props.stop();
    storm.reset();
    storm.every = null;
    storm.distance = 1;
    rain.amount = 0;
    rain.wind.set(.5, .3);
    hut();
    wood.forEach((w, i) => { const a = i * 2.2 + .5; w.put(W.FIRE[0] + Math.cos(a) * .15, fireY + .13, W.FIRE[1] - Math.sin(a) * .15, a, 0, -.5, .5); });
    W.YAMS.forEach(([x, z, turn, size], i) => {
      yamLeaves[i].put(x, ground(x, z) - .02, z, turn, 0, 0, .62 * size);
      for (const k of [0, 1]) yams[i * 2 + k].put(x + (k ? .11 : -.05) * size, ground(x, z) + .045, z + (k ? .05 : -.10) * size, turn + k * 2, .55 - k * 1.0, .35, size * (1.7 - k * .4));
    });
    pot.put(W.POT[0], ground(...W.POT) - .01, W.POT[1], 2.2);
    basket.put(W.BASKET[0] + .1, ground(...W.BASKET) + .23, W.BASKET[1], -.6, Math.PI - .12); // upside down: there is nothing left in it
    bendTree(0);
    cloth.mesh.visible = false;
    deer.vanish();
    lying.reset();
    swarm.gone();
    fire.burn.value = .16;
    fire.coals.value = .9;
    fire.smoke.value = .5;
    player.shoes = 'bare';
    player.pace = 1;
    player.burden = false;
    hud.openVoice(false);
    for (const thing of things.list) thing.done = 0;
    setDusk(0, 1);
  }
  function begin() {
    arrange();
    s.began = 0;
    setDusk(.30, 200);
    speak('s3a', 1.2);
    later(6.4, () => storm.rumble()); // far beyond the hills. Lightning only comes together with the rain
  }

  // ---------- orders, for the last time ----------
  const looking = new THREE.Vector3();
  function angleTo(x, y, z) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, l = Math.hypot(dx, dy, dz) || 1;
    return Math.acos(clamp((dx * looking.x + dy * looking.y + dz * looking.z) / l, -1, 1)) / deg;
  }
  function command() {
    if (s.began < 0 || s.film) return;
    if (s.asks && s.asked < 0) { ask(); return; }
    if (over()) { s.silence += .001; return; } // nothing answers any more
    const down = looking.y < -.02 ? (W.waterY(eye.x) - eye.y) / looking.y : 99, stream = down < 24 && W.across(eye.x + looking.x * down, eye.z + looking.z * down) < 1.25;
    const rock = [W.ROCK, W.SEAT, [-5.6, -3.4]].some(([x, z]) => angleTo(x, ground(x, z) + .5, z) < 20), id = stream ? 's1d' : rock ? 's1e' : 's1c';
    if (director.clock - (s.said.get(id) ?? -99) < REPEAT) { later(.5, () => sound.play(s.silent++ % 2 ? 'koel' : 'frog', .5)); return; }
    s.said.set(id, director.clock);
    later(sayNow(id) + .5, () => { if (!over()) storm.rumble(); }); // this time something answers, from far away
  }

  // ---------- the snare ----------
  const knot = [noose[0], ground(...W.SNARE) + .55, noose[2]], mark = [W.SAPLING[0] + .45, ground(...W.SAPLING) + 1.75, W.SAPLING[1] + .3];
  const bend = things.add({
    at: [W.SAPLING[0], ground(...W.SAPLING) + 1.3, W.SAPLING[1]], size: .55, mark, word: 'Bend the branch', icon: 'wood', hold: 2.2,
    ready: () => s.bent < 1 && !over() && director.clock > 5,
    use() { s.bent = 1; help.done(); hud.buzz(); },
  });
  const tie = things.add({
    at: knot, size: .5, within: 1.7, pace: () => atHand(player, noose[0], noose[2]), mark: [knot[0], knot[1] + .55, knot[2]], low: true, word: 'Tie the silk', icon: 'turban', hold: 2.9, kneel: .8,
    ready: () => s.bent === 1 && !s.tied,
    use() {
      s.tied = true;
      s.tiedAt = director.clock;
      hud.buzz();
      setNoose(1);
      later(1.6, breakLoose);
    },
  });
  const setNoose = k => { cloth.mesh.visible = k > .02; if (k > .02) cloth.set(W.makeNoose(W.saplingTip(1), noose, .16, .05, Math.min(1, k))); };
  function trap() {
    sound.during('bend', .9, things.working === bend);
    sound.during('tear', .7, things.working === tie);
    if (things.working === bend) {
      s.creaks = true;
      bendTree(smooth(0, 1, bend.done) * .94 + .06 * bend.done, .02 * Math.sin(director.clock * 21) * bend.done);
      s.held = bend.done;
    } else if (s.creaks && s.bent < 1) { // it springs back when he lets go
      s.creaks = false;
      bend.done = 0;
      s.springs = s.held;
      sound.play('rustle', .5);
    }
    if (s.springs > .01 && s.bent < 1 && things.working !== bend) { s.springs *= .9; bendTree(s.springs * Math.cos(director.clock * 17)); }
    if (things.working === tie) {
      if (!s.tears) { s.tears = true; later(1.1, () => sound.play('rustle', .35)); speak('s3c', .8); }
      setNoose(tie.done);
    }
  }
  // both hands at the knot, while he ties it and when he undoes it
  function handle() {
    if (things.working !== tie && things.working !== untie) return;
    const [x, y, z] = noose, l = near(x, z) || 1, nx = (eye.x - x) / l, nz = (eye.z - z) / l, t = director.clock, pull = .5 + .5 * Math.sin(t * 3.4), high = things.working === tie ? .13 : .05;
    for (const [hand, side] of [[touch.right, 1], [touch.left, -1]]) {
      const r = side * (.045 + .035 * pull);
      hand.reach(x + nz * r + nx * .02, y + high + .03 * Math.sin(t * 3.4 + side), z - nx * r + nz * .02, [.4 * nx + .45 * side * nz, 1, .4 * nz - .45 * side * nx], [-nx * .95 - side * nz * .38, -.30, -nz * .95 + side * nx * .38], 1.05);
    }
  }
  // the roots that are there to be eaten
  function scorn() {
    if (s.scorned || director.clock < 7 || !director.quiet) return;
    const [x, z] = W.YAMS[0], sees = near(x, z) < 3.2 && angleTo(x, ground(x, z), z) < 26;
    if (sees || director.clock > 24 || s.bent === 1 || things.working === bend) { s.scorned = true; speak('s3b'); }
  }

  // ---------- the storm ----------
  function breakLoose() {
    s.rain = .001;
    setDusk(1, 26);
    storm.every = [9, 13];
    storm.distance = .55;
    storm.strike(1, .7); // lightning, then thunder, then the first drops
    later(.9, () => sound.play('gust', .55));
    sound.mood({ tanpura: 0, forest: .12 }, 2.5);
    s.nextCry = PATIENCE;
  }
  function weather(dt) {
    if (!over()) return;
    s.rain += dt;
    rain.amount = smooth(1.4, 9, s.rain);
    s.wet = Math.min(1, s.wet + dt / 20 * rain.amount);
    if (!s.out && s.rain > 5.5) { s.out = true; sound.play('hiss', .8); s.steam = 1; }
    if (s.out) { fire.burn.value *= Math.exp(-dt * 2.5); fire.coals.value *= Math.exp(-dt * .5); s.steam *= Math.exp(-dt * .35); fire.smoke.value = s.steam; }
    else { fire.burn.value = .16 + .03 * Math.sin(director.clock * 5); }
  }
  // He crawls into his hut and waits. Nothing tells him to.
  const hide = things.add({
    at: [W.HUT.x - .2, hutY + .4, W.HUT.z], size: 1.0, mark: [W.HUT.x - .2, hutY + .75, W.HUT.z], low: true, word: 'Wait for the rain to pass', icon: 'moon', kneel: 0,
    ready: () => over() && s.rain > 3 && !s.cried,
    use: waitOut,
  });
  function waitOut() {
    s.film = true;
    const from = { x: eye.x, y: eye.y, z: eye.z, yaw: player.yaw, pitch: player.pitch }, seat = { x: W.HUT.x - .40, y: hutY + .92, z: W.HUT.z };
    const a = aimAt(seat, W.FIRE[0], fireY + .5, W.FIRE[1] - .25), out = { yaw: from.yaw + Math.atan2(Math.sin(a.yaw - from.yaw), Math.cos(a.yaw - from.yaw)), pitch: a.pitch };
    const b = aimAt(seat, W.SNARE[0], ground(...W.SNARE) + .75, W.SNARE[1]), cry = { yaw: out.yaw + Math.atan2(Math.sin(b.yaw - out.yaw), Math.cos(b.yaw - out.yaw)), pitch: b.pitch }, fade = ctx.pipeline.look.fade;
    let called = false;
    ctx.film(t => {
      const k = smooth(0, 1.8, t), up = smooth(9.3, 10.1, t); // and then he sits up
      camera.position.set(from.x + (seat.x - from.x) * k, from.y + (seat.y - from.y) * k + .10 * up, from.z + (seat.z - from.z) * k);
      camera.rotation.set(from.pitch + (out.pitch - from.pitch) * k + (cry.pitch - out.pitch) * up + .012 * Math.sin(t * .8) * k * (1 - up), from.yaw + (out.yaw - from.yaw) * k + (cry.yaw - out.yaw) * up, .05 * k * (1 - up), 'YXZ');
      fade.value = 1 - .93 * smooth(5.0, 6.6, t) * (1 - smooth(7.4, 8.8, t)); // his eyes fall shut for a moment
      if (!called && t > 9.0) { called = true; cryOut(); }
      return t > 12.4;
    }, () => {
      s.film = false;
      fade.value = 1;
      player.stand(W.HUT.x - 1.35, W.HUT.z + .1, W.floorAt(W.HUT.x - 1.35, W.HUT.z + .1), camera.rotation.y, camera.rotation.x);
      player.used = true;
      player.low = player.sunk = .55;
    });
  }
  function cryOut() {
    if (s.cried) { sound.play('cry', .32); return; }
    s.cried = true;
    s.nextCry = s.rain + 8;
    storm.every = [10, 14];
    storm.distance = .8;
    const [x, z] = W.SNARE;
    // her left front leg is in the noose
    deer.appear(x + .055 * Math.cos(CAUGHT) - .26 * Math.sin(CAUGHT), ground(x, z), z - .055 * Math.sin(CAUGHT) - .26 * Math.cos(CAUGHT), CAUGHT);
    deer.struggle(1);
    deer.stays(true); // the silk holds her leg
    deer.watchPlayer(true);
    sound.play('cry', .8);
    storm.wait(99);
    later(1.5, () => { storm.strike(1, 1.4); });  // and the lightning shows who it is
  }
  const CAUGHT = 1.25; // the way she stands: towards the camp

  // ---------- the deer ----------
  function snared(dt) {
    if (!over() || s.film && !s.cried) return;
    const d = near(...W.SNARE);
    if (!s.cried) {
      if (s.rain > s.nextCry && (d > 4.5 || s.rain > PATIENCE + 25)) cryOut();
      return;
    }
    if (s.free) return;
    // the silk is tight around her leg now, and the young tree gives with every pull
    const pulls = s.met < 0 ? 1 : 0;
    s.jerk = (s.jerk ?? 1) + (pulls - (s.jerk ?? 1)) * (1 - Math.exp(-dt * 3));
    const shake = s.jerk * (.05 * Math.sin(director.clock * 11) + .04 * Math.sin(director.clock * 7.3)), loose = untie.done, foot = [noose[0] + .035 * s.jerk * Math.sin(director.clock * 5.3), noose[1], noose[2]];
    bendTree(1, shake);
    cloth.mesh.visible = true;
    cloth.set(W.makeNoose(W.saplingTip(1 + shake), [foot[0], foot[1] + .02 - .10 * loose, foot[2] - .022 - .10 * loose], .026 + .10 * loose, .03 + .22 * loose, 1));
    if (s.met < 0 && s.rain > s.nextCry && !s.film) { s.nextCry = s.rain + 7 + 3 * Math.random(); cryOut(); }
    if (s.met < 0 && !s.film && d < 5.2 && angleTo(deer.at.x, deer.at.y + .6, deer.at.z) < 40) { // she sees him, and stands still
      s.met = director.clock;
      deer.struggle(0);
      hud.setVoice('');
      sound.play('bell', .22);
      storm.every = null;
    }
    if (s.met < 0) return;
    player.pace = d < 3.4 ? .5 : .75;
    const since = director.clock - s.met;
    if (!s.words && since > SILENCE && d < 3.6) { s.words = true; speak('s3d'); later(2.6, () => { s.asks = true; s.asksAt = director.clock; hud.setVoice('Ask'); }); }
    if (s.asks && s.asked < 0) hud.openVoice(d < 3.6 && director.clock - s.asksAt > 1.4);
    if (s.asks && s.asked < 0 && !s.taught.has('ask') && director.clock - s.asksAt > 20) { s.taught.add('ask'); hud.hint(phone ? 'Ask her' : 'Q to ask', 5); }
  }
  function ask() {
    if (near(...W.SNARE) > 3.8) return;
    s.asked = director.clock;
    hud.openVoice(false);
    const seconds = sayNow('s3e');
    later(seconds + .5, () => { deer.lower(1); sound.play('bell', .16); });
    later(seconds + 1.6, () => { swarm.gather(deer.at.x - .4, deer.at.y + 1.5, deer.at.z - .5); sound.play('glow', .30); });
  }
  const untie = things.add({
    at: noose, size: .35, within: 1.9, pace: () => atHand(player, noose[0], noose[2]), mark: [noose[0], noose[1] + .45, noose[2]], low: true, word: 'Untie the silk', icon: 'hand', hold: 3, kneel: .85,
    ready: () => s.asked >= 0 && !s.free && director.clock > s.asked + 2.4,
    use() {
      s.free = true;
      hud.buzz();
      sound.play('rustle', .5);
      cloth.mesh.visible = false;
      s.springs = 1;
      later(.5, () => { s.sinks = 0; sound.play('lay', .30); });
    },
  });
  function goDown(dt) { // the leg does not carry her
    if (s.free && s.springs > .01) { s.springs *= Math.exp(-dt * 1.6); bendTree(s.springs * (.5 + .5 * Math.cos(director.clock * 13))); }
    if (s.sinks === undefined || s.sunk >= 1) return;
    s.sinks += dt;
    s.sunk = Math.min(1, s.sinks / 1.5);
    deer.sink(smooth(0, 1, s.sunk));
    if (s.sunk < 1) return;
    const { x, y, z } = deer.at;
    deer.vanish();
    lying.place(x, y, z, CAUGHT);
    lying.tired(.75);
    lying.breathe(1.7);
  }
  const lift = things.add({
    at: [0, 0, 0], size: .5, mark: [0, 0, 0], low: true, word: 'Lift her up', icon: 'hand', hold: 1.8, kneel: .85,
    ready() { const { x, y, z } = lying.at; lift.at[0] = lift.mark[0] = x; lift.at[1] = y + .25; lift.mark[1] = y + .85; lift.at[2] = lift.mark[2] = z; return s.sunk >= 1 && !s.lifted; },
    use() { s.lifted = true; carryAway(); },
  });
  const ahead = [0, 0]; // where the lights fly while he carries her
  function carryAway() {
    s.film = true;
    player.pace = 1;
    storm.strike(.9, 1.6);
    const from = { x: eye.x, y: eye.y, z: eye.z, yaw: player.yaw, pitch: player.pitch }, floor = W.floorAt(player.x, player.z) + 1.62, was = { ...lying.at, turn: CAUGHT }, fade = ctx.pipeline.look.fade;
    ctx.film(t => {
      const k = smooth(0, 1.9, t), go = Math.max(0, t - 1.8) * .55;
      camera.position.set(from.x - Math.sin(from.yaw) * go, from.y + (floor - from.y) * k + .02 * Math.sin(t * 5) * smooth(1.8, 2.6, t), from.z - Math.cos(from.yaw) * go);
      camera.rotation.set(from.pitch + (-.06 - from.pitch) * k, from.yaw, 0, 'YXZ');
      camera.updateMatrixWorld();
      lying.carry(camera, from.yaw, camera.rotation.x, Math.sin(t * 5), k, was);
      ahead[0] = eye.x - Math.sin(from.yaw) * 2.6 * k - Math.cos(from.yaw) * .9;
      ahead[1] = eye.z - Math.cos(from.yaw) * 2.6 * k + Math.sin(from.yaw) * .9;
      fade.value = 1 - smooth(3.2, 5, t);
      return t > 5.4;
    });
  }

  // ---------- what he sees and hears ----------
  const beacon = { mark: [0, 0, 0] };
  function goal() { // a firefly at the next thing, but only until the rain
    if (s.film || over()) { // she must not wait for ever: after a long while the light helps after all
      if (!s.film && !s.cried && s.rain > PATIENCE + 12) { beacon.mark.splice(0, 3, W.HUT.x - .5, hutY + 1, W.HUT.z); return beacon; }
      if (!s.film && s.cried && s.met < 0 && s.rain > s.firstCry + 40) { beacon.mark.splice(0, 3, W.SNARE[0], ground(...W.SNARE) + 1.2, W.SNARE[1]); return beacon; }
      return null;
    }
    if (!s.scorned || !director.quiet) return null;
    const [x, y, z] = s.bent === 1 ? tie.mark : bend.mark;
    beacon.mark.splice(0, 3, x, y, z);
    return beacon;
  }
  let hear = 0;
  function listen(dt) {
    if ((hear -= dt) > 0) return;
    hear = .12;
    const side = (x, z) => { const a = Math.atan2(-(x - player.x), -(z - player.z)) - player.yaw, d = near(x, z); return -Math.sin(a) * Math.min(.7, d / 6); };
    const x = clamp(player.x, -9, 9), z = W.streamZ(x), d = Math.hypot(x - player.x, z - player.z) - 1.6, dry = rain.under(eye.x, eye.z, eye.y) ? 1 : 0;
    s.dry = (s.dry ?? 0) + (dry - (s.dry ?? 0)) * .3;
    sound.near('stream', .65 / (1 + (Math.max(0, d) / 3.2) ** 1.5) * (1 - .4 * rain.amount), side(x, z));
    sound.near('fire', (fire.burn.value * 1.6 + fire.coals.value * .12) / (1 + (near(...W.FIRE) / 2.2) ** 1.6), side(...W.FIRE));
    sound.near('rain', .85 * rain.amount * (1 - .45 * s.dry), 0);
    sound.near('rain_roof', .55 * rain.amount * s.dry, 0);
    sound.near('forest', .5 * (1 - rain.amount), 0);
    const close = near(...W.SNARE);
    sound.near('breath', s.cried ? .55 * smooth(4.2, 1.2, close) : 0, side(...W.SNARE));
    if (!over() && director.clock > s.nextCall && director.quiet) { s.nextCall = director.clock + 12 + Math.random() * 10; sound.play('koel', .12 + .10 * Math.random()); }
  }

  const tale = createTale({ state: () => s, deer, ground, quiet: () => director.quiet && !director.expecting, use: { bend, tie, hide, untie, lift } });
  const eyes = { yaw: 0, pitch: 0, pull: 1.1 };
  const lookAt = (x, y, z, pull) => { const a = aimAt(eye, x, y, z); eyes.yaw = a.yaw; eyes.pitch = a.pitch; eyes.pull = pull; return eyes; };
  const api = {
    spark: 0, night: 0,
    get wet() { return s.wet; },
    pixels(height) { swarm.pixels.value = height; },
    begin, command, goal, tale,
    reset() { arrange(); },
    leave() { player.pace = 1; player.burden = false; SNARE_MODELS.forEach(unloadModel); },
    lessons: () => [],
    guide() {
      const free = !input.looking && Math.abs(input.turnYaw) < .002 && Math.abs(input.turnPitch) < .002;
      if (things.working === tie) return stepUp(player, lookAt(noose[0], noose[1] + .15, noose[2], 1.6), noose[0], noose[2], .52); // he goes so close that his hands reach it
      if (things.working === untie) return stepUp(player, lookAt(noose[0], noose[1] + .25, noose[2], 1.6), noose[0], noose[2], .56);
      if (s.met >= 0 && s.asked < 0 && free && near(...W.SNARE) < 4.5) return lookAt(deer.at.x, deer.at.y + .72, deer.at.z, 1.3); // he cannot look away
      if (s.sinks > 0 && !s.lifted && free) return lookAt(lying.at.x || deer.at.x, ground(...W.SNARE) + .35, lying.at.z || deer.at.z, 1.1);
      return null;
    },
    update(dt) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(looking);
      director.update(dt);
      const working = things.working;
      player.low = s.film ? 0 : working?.kneel ?? 0;
      player.still = !!working?.kneel || working === bend;
      if (s.cried && s.firstCry === undefined) s.firstCry = s.rain;
      scorn();
      trap();
      handle();
      touch.update(dt);
      weather(dt);
      snared(dt);
      goDown(dt);
      props.update(dt);
      deer.update(dt, eye, ground);
      lying.update(dt, eye);
      helps(dt);
      if (swarm.dots.visible) { const { x, y, z } = s.sunk >= 1 ? lying.at : deer.at; if (s.lifted) swarm.update(dt, ahead[0], eye.y - .1, ahead[1]); else swarm.update(dt, x + .15, y + 1.15 - .25 * s.sunk, z + .1); }
      if (!s.film && things.current?.hold && !s.taught.has('hold')) { s.taught.add('hold'); if (!over()) hud.hint(phone ? 'Hold the button' : 'Hold E', 5); }
      listen(dt);
    },
    // for test pictures: grey, tied, rain, flash, caught, asked, down
    pretend(name) {
      arrange();
      if (!name || name === 'grey') return 0;
      s.bent = 1;
      bendTree(1);
      s.tied = true;
      setNoose(1);
      if (name === 'tied') return .3;
      s.rain = 40;
      s.wet = 1;
      rain.amount = 1;
      s.out = true;
      s.steam = 0;
      fire.burn.value = fire.smoke.value = 0;
      fire.coals.value = .05;
      if (name === 'flash') storm.flash = 1;
      if (name === 'rain' || name === 'flash') return 1;
      cryOut();
      director.restart();
      deer.struggle(0);
      cloth.set(W.makeNoose(W.saplingTip(1), [noose[0], noose[1] + .02, noose[2] - .022], .026, .03, 1));
      if (name === 'asked') { deer.lower(1); for (let i = 0; i < 60; i++) deer.update(.05, eye, ground); }
      if (name === 'down') { deer.vanish(); lying.place(...W.SNARE.slice(0, 1), ground(...W.SNARE), W.SNARE[1], CAUGHT); lying.tired(.75); cloth.mesh.visible = false; bendTree(.1); for (let i = 0; i < 60; i++) lying.update(.05, eye); }
      if (name === 'caughtflash') storm.flash = 1;
      return 1;
    },
    get state() { return s; }, touch,
    animals: { deer, lying }, swarm, wind, help,
    idle(dt) { deer.update(dt, eye, ground); lying.update(dt, eye); if (fire.smoke.value && !over()) fire.burn.value = .16; },
  };
  arrange();
  return api;
}
