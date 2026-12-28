// Scene 4, "The temple in the storm" (GAMEPLAY.md, section 4): he carries the deer up the path, asks a tree and a plant for help,
// keeps a small flame alive in the wind until the great lamp burns, and tends her.
// There is no way to fail. The fireflies the Yaksha gave him go to the next thing, and lightning shows the rest.
import * as THREE from 'three';
import * as W from '../world.js';
import * as T from './temple.world.js';
import { aimAt } from '../player.js';
import { voicesOf, doDeed, hasDone } from '../story.js';
import { dress, toGeometry } from '../engine/materials.js';
import { makeFlames, makeSwarm } from '../engine/effects.js';
import { createProps } from '../props.js';
import { createDirector } from '../director.js';
import { createWind, FIREFLIES } from '../wind.js';
import { createHelp } from '../help.js';
import { createTale } from './storm.tale.js';
import { createLyingDeer } from '../creatures.js';
import { loadShape, unloadModel } from '../models.js';
import { atHand, createTouch, createGrip, stepUp, WORKING_HAND } from '../hands.js';

const { clamp, smooth, lerp } = W;
const LINES = ['s4a', 's4b', 's4c', 's4d', 's4e', 's4f', 's4g', 's4h', 's4i', 's4j', 's4k', 's4l', 's4m'];
export const STORM_SOUNDS = [
  'bell', 'rustle', 'stick', 'lay', 'glow', 'flute', 'sparks', 'puff', 'breath', 'rain', 'rain_roof', 'thunder_near', 'thunder', 'thunder_far', 'gust', 'dig', 'spout', 'dab', 'grind', 'tear', ...voicesOf(LINES),
];
const MODELS = { deer_rest: { turn: .94, bright: 1.1, metal: 0 }, pot: { bright: .8, metal: 0 } };
export const STORM_MODELS = [...Object.keys(MODELS), WORKING_HAND];
const SILK = 0xb5a27c;
const FLAME = 12;                              // seconds until the small flame is strong enough
// The three gusts: when they come, in seconds of a burning flame, and from where, x and z
const GUSTS = [{ at: 3.2, from: [1, .1] }, { at: 6.6, from: [.15, 1] }, { at: 9.8, from: [-1, .3] }];
const WARNING = .8, BLOWS = 1.5;               // seconds: leaves and sound come first, then the wind
const SHELTER = .40, HOLDS_OUT = .55;          // how squarely his back must be to the wind (1 is exactly); seconds a bare flame lives
const HAND = -.105;                            // how far below his eyes he holds it; lower, and the button on a PC hides it
const WATCH = 15;                              // seconds awake beside her
const deg = Math.PI / 180;

// lamp: { strike(), out(), since() } the great lamp of the place
export async function createStormNight(ctx, { root, tex, rain, storm, blocks, lamp }) {
  const { engine, player, things, sound, say, hud, input, settings, phone, calm } = ctx, { camera } = engine;
  const eye = camera.position, floorAt = W.floorAt, near = (x, z) => Math.hypot(x - player.x, z - player.z);

  // ---------- things ----------
  const { copies, body, beforeEyes, glide, pickUp, ...props } = createProps({ engine, root });
  const leaves = o => dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, loose: true, ...o });
  const bark = tint => dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1.2], tint });
  const silk = new THREE.MeshStandardMaterial({ color: SILK, roughness: .8, metalness: 0, side: THREE.DoubleSide });
  const bough = T.makeBough(), [limb] = copies(bough.wood, bark([.9, .85, .75]), 1, 2), [crown] = copies(bough.leaf, leaves({ wind: .035, tint: [1.25, 1.3, .9] }), 1);
  const [sprig] = copies(T.makeSprig(), leaves({ tint: [1.25, 1.3, .9] }), 1), [plant] = copies(T.makeTurmeric(), leaves({ soft: true, wind: .02, tint: [1.05, 1.0, .72] }), 1);
  const blown = copies(W.makeLeaflet(), leaves({ fallen: true }), 26);
  const yellow = new THREE.Group();
  yellow.add(new THREE.Mesh(toGeometry(T.makeRhizome()), new THREE.MeshStandardMaterial({ color: 0xc8781c, roughness: .6, metalness: 0 })));
  const root1 = body(yellow, .08);
  const stick = new THREE.Group();
  stick.add(new THREE.Mesh(toGeometry(T.makeSplint()), new THREE.MeshStandardMaterial({ color: 0x8f6c45, roughness: .9, metalness: 0 })));
  const splint = body(stick, .05);
  splint.indoors(true);
  const touch = await createTouch(engine, root, { indoors: true }); // his hands while he tends her
  const [restModel, potModel] = await Promise.all(Object.entries(MODELS).map(([name, how]) => loadShape(name, how)));
  const pot = body(potModel, .24), lying = createLyingDeer(engine, { rest: restModel, cloth: new THREE.Mesh(toGeometry(T.makeBandage()), silk), shape: T.LYING });
  const swarm = makeSwarm(engine, hasDone('askedPond') ? 13 : 9), hand = makeFlames([[[0, -50, 0], .1]]);
  root.add(lying.group, swarm.dots, hand.mesh);
  const herBlock = [0, -99, .52], potBlock = [...T.POT, .22];
  blocks.push(herBlock, potBlock, [T.NEEM.trunk[0], T.NEEM.trunk[1], .5]);
  const TIP = T.boughTip(T.NEEM.down), [TX, TZ] = T.TURMERIC, turmericY = W.groundH(TX, TZ), [RX, RZ] = T.REST;

  // ---------- time and voices ----------
  const director = createDirector({ say });
  const { later, speak, sayNow } = director;
  let s;
  const fresh = () => ({
    began: -1, step: 'carry',         // carry, gather, flame, light, tend, watch, end
    taught: new Set(), film: false, best: 99,
    rain: 1, lull: 0,
    neem: 0, bough: 0, leaves: false, thanked: false,
    turmeric: 0, root: false, water: false,
    flame: 0, relight: 0, bare: 0, gust: -1, blow: 0, fails: [0, 0, 0], burns: false,
    washed: false, pasted: false, bound: false, heavy: 0,
    flutes: 0, tale: {},              // tale: what he has done by himself in story mode
  });
  // The small swarm always goes ahead of him. If he does not follow, more and more of them come out of the night (src/help.js).
  const flies = createWind(ctx, root, FIREFLIES, { floorAt, solid: blocks }), help = createHelp(ctx, { wind: flies, mutter });
  const quiet = () => help.done();
  const gathered = () => s.leaves && s.root && s.water;
  const facingYaw = (x, z) => Math.atan2(-x, -z); // the way he must look to look along x, z

  function arrange() {
    s = fresh();
    director.restart();
    help.reset();
    props.stop();
    storm.reset();
    rain.amount = 1;
    rain.wind.set(1.1, .7);
    lamp.out();
    lying.reset();
    lying.tired(.7);
    lying.breathe(1.7);
    pot.put(T.POT[0], W.PLATFORM, T.POT[1], 1.1);
    pot.indoors(true);
    root1.indoors(false);
    plant.put(TX, turmericY, TZ, .4);
    root1.put(TX - .12, turmericY + .008, TZ + .16, .7, 0, 0, 1);
    sprig.hide();
    splint.hide();
    blown.forEach(l => l.hide());
    herBlock[1] = -99;
    swarm.gone();
    hand.burning[0] = 0;
    hand.changed();
    setBough(0);
    player.shoes = 'bare';
    player.pace = player.ease = 1;
    player.burden = input.turnsOnly = false;
    hud.openVoice(false);
    for (const thing of things.list) thing.done = 0;
  }
  function begin() {
    arrange();
    s.began = 0;
    if (ctx.at) { goesOn(ctx.at === 'tend'); return; }
    player.pace = .5;
    player.burden = true;
    swarm.gather(player.x, player.y - .4, player.z - 1.6);
    storm.wait(2.2);
    speak('s4a', 5);
  }

  // The two safe points: he has leaves, root and water ('flame'), and the lamp burns ('tend').
  function goesOn(lit) {
    const x = .9, z = -.9, look = lit ? aimAt({ x, y: W.PLATFORM + 1.62, z }, RX, W.PLATFORM + .4, RZ) : aimAt({ x, y: W.PLATFORM + 1.62, z }, W.LAMP[0], W.LAMP[1], W.LAMP[2]);
    Object.assign(s, { step: 'gather', laying: -1, neem: 3, turmeric: 2, leaves: true, root: true, water: true });
    s.taught.add('ask');
    lying.place(RX, W.PLATFORM, RZ, T.REST[2]);
    lying.indoors(true);
    herBlock[0] = RX;
    herBlock[1] = RZ;
    potBlock[1] = -99;
    pot.hide();
    root1.hide();
    player.stand(x, z, W.PLATFORM, look.yaw, look.pitch);
    player.used = true;
    storm.wait(3);
    if (!lit) { s.saved = true; swarm.gather(x, W.PLATFORM + 1.3, z - 1.2); return; }
    s.step = 'tend';
    s.flutes = 1;
    lamp.strike();
    lying.tired(.1);
    lying.breathe(1.25);
    storm.every = [16, 24];
    storm.distance = 1;
    sound.mood({ tanpura: .20 }, 3);
  }

  // ---------- in his arms ----------
  const was = { x: 0, y: 0, z: 0, turn: 0 };
  function carry(dt) {
    if (s.step === 'carry') { lying.carry(camera, player.yaw, player.pitch, Math.sin(player.stride * Math.PI)); return; }
    if (s.laying >= 0) {
      s.laying = Math.min(1, s.laying + dt / 1.1);
      const k = 1 - smooth(0, 1, s.laying);
      lying.carry(camera, player.yaw, player.pitch, 0, k, was);
      if (s.laying < 1) return;
      s.laying = -1;
      lying.place(was.x, was.y, was.z, was.turn);
      sound.play('lay', .22);
      herBlock[0] = RX;
      herBlock[1] = RZ;
    }
  }
  const layDown = things.add({
    at: [RX, W.PLATFORM + .1, RZ], size: .5, mark: [RX, W.PLATFORM + .6, RZ], low: true, word: 'Lay her down', icon: 'hand', hold: 1.2, kneel: .75,
    ready: () => s.step === 'carry' && floorAt(player.x, player.z) > .9,
    use() {
      s.step = 'gather';
      s.laying = 0;
      Object.assign(was, { x: RX, y: W.PLATFORM, z: RZ, turn: T.REST[2] });
      player.pace = 1;
      player.burden = false;
      quiet();
      hud.buzz();
      storm.wait(2.6); // and it shows him the tree
      s.shows = 'neem';
      s.showsUntil = director.clock + 9;
    },
  });

  // ---------- asking ----------
  const looking = new THREE.Vector3();
  function angleTo(x, y, z) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, l = Math.hypot(dx, dy, dz) || 1;
    return Math.acos(clamp((dx * looking.x + dy * looking.y + dz * looking.z) / l, -1, 1)) / deg;
  }
  const atNeem = () => near(TIP[0], TIP[2]) < 3.4 && angleTo(TIP[0], TIP[1] + .5, TIP[2]) < 48;
  const atTurmeric = () => near(TX, TZ) < 2.9 && angleTo(TX, turmericY + .4, TZ) < 40;
  function listener() { // who would hear him now
    if (s.step !== 'gather' || s.laying >= 0) return null;
    if (!s.neem && atNeem()) return 'neem';
    if (!s.turmeric && atTurmeric()) return 'turmeric';
    return null;
  }
  function command() {
    if (s.began < 0 || s.film || s.step === 'watch' || s.step === 'end') return;
    const who = listener();
    if (who === 'neem') {
      s.neem = 1;
      quiet();
      const seconds = sayNow('s4b');
      later(seconds + .2, () => { sound.play('gust', .45, .5); s.sways = 1; });
      later(seconds + .7, () => { s.neem = 2; sound.play('rustle', .7); });
      return;
    }
    if (who === 'turmeric') {
      s.turmeric = 1;
      quiet();
      const seconds = sayNow('s4c');
      later(seconds + .1, () => { storm.strike(1, 1.6); });
      later(seconds + .5, () => { s.turmeric = 2; });
      return;
    }
    if (s.leaves && atNeem() && !s.thanked) { // he comes back to say thank you. Nobody told him to
      s.thanked = true;
      doDeed('thankedTree');
      s.neem = 2;
      sound.play('bell', .3);
      later(.4, () => { sound.play('rustle', .6); s.shed = 0; });
      later(2.6, () => { s.neem = 3; });
      return;
    }
    if (s.step === 'carry' || near(RX, RZ) < 2.6) { lying.stir(); sound.play('breath', .5, .5, 1.6); return; } // she hears him
    s.lull = 1; // he asks the night in general, and for a moment the rain is softer
    sound.play('rustle', .25);
  }

  // ---------- neem, turmeric, water ----------
  function setBough(k) {
    s.bough = k;
    const roll = lerp(T.NEEM.up, T.NEEM.down, k) + .02 * Math.sin(director.clock * 1.7) + .05 * (s.sways ?? 0) * Math.sin(director.clock * 6);
    for (const part of [limb, crown]) part.put(...T.NEEM.from, T.NEEM.turn, 0, roll);
  }
  const pick = things.add({
    at: TIP, size: .7, mark: [TIP[0], TIP[1] + .35, TIP[2]], word: 'Take a few leaves', icon: 'leaf',
    ready: () => s.neem === 2 && !s.leaves && s.bough > .85,
    use() {
      s.leaves = true;
      quiet();
      hud.buzz();
      sound.play('rustle', .7);
      s.sways = .7;
      sprig.put(TIP[0], TIP[1], TIP[2], 1, 0, 0, 1);
      pickUp(sprig);
      later(1.6, () => { if (!s.thanked) s.neem = 3; }); // it goes back up
      s.shows = s.root ? null : 'turmeric';
      s.showsUntil = director.clock + 9;
      if (!s.root) storm.wait(3);
    },
  });
  const dig = things.add({
    at: [TX, turmericY + .1, TZ], size: .35, within: 1.8, mark: [TX, turmericY + .95, TZ], low: true, word: 'Dig up one root', icon: 'hand', hold: 1.6, kneel: .9, pace: () => atHand(player, TX, TZ),
    ready: () => s.turmeric === 2 && !s.root,
    use() { s.root = true; quiet(); hud.buzz(); root1.put(TX - .05, turmericY + .12, TZ + .12, .7); pickUp(root1); },
  });
  const [SX, SY, SZ] = T.SPOUT;
  const fill = things.add({
    at: [SX - .2, W.PLATFORM + .3, SZ - .35], size: .45, mark: [T.POT[0], W.PLATFORM + .62, T.POT[1]], low: true, word: 'Hold the pot in the rain', icon: 'pot', hold: 2.8, kneel: .45, pace: () => atHand(player, SX, SZ),
    ready() { const k = fill.done > 0 ? 1 : .5; fill.at[0] = lerp(T.POT[0], SX, k); fill.at[2] = lerp(T.POT[1], SZ, k); return s.step === 'gather' && !(s.laying >= 0) && !s.water; }, // he looks at the pot first, and then at the running water
    use() { s.water = true; quiet(); hud.buzz(); potBlock[1] = -99; pickUp(pot); },
  });
  const grip = createGrip(pot);
  function digsWith() { // one hand has the root, the other scrapes the earth away beside it
    const [x, y, z] = root1.at, a = director.clock * 9, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), ahead = [-sin, -.75, -cos];
    touch.right.reach(x + .03 * cos, y + .045 + .012 * Math.sin(a), z - .03 * sin, [0, 1, 0], ahead, 1.1);
    touch.left.reach(x - (.13 + .03 * Math.sin(a)) * cos - .04 * Math.cos(a) * sin, y + .035 + .02 * Math.max(0, Math.cos(a)), z + (.13 + .03 * Math.sin(a)) * sin - .04 * Math.cos(a) * cos, [0, 1, 0], ahead, .7);
  }
  function gather(dt) {
    s.sways = (s.sways ?? 0) * Math.exp(-dt * .8);
    const wanted = s.neem === 2 ? 1 : 0;
    s.bough += (wanted - s.bough) * (1 - Math.exp(-dt * 1.7));
    setBough(s.bough);
    sound.during('dig', .9, things.working === dig);
    if (things.working === dig) { root1.put(TX - .12 + .03 * dig.done, turmericY + .008 + .05 * dig.done, TZ + .16, .7 + .5 * dig.done, 0, .2 * Math.sin(director.clock * 9) * dig.done); digsWith(); }
    sound.during('spout', .8, things.working === fill); // the water in the pot is heard only as long as he holds it there
    if (things.working === fill) {
      s.fills = true;
      const k = smooth(0, .18, fill.done);
      pot.put(lerp(T.POT[0], SX, k), W.PLATFORM + .42 * k, lerp(T.POT[1], SZ, k), player.yaw, .16 * k, 0, 1, k < .1);
      grip.pot(touch);
    } else if (s.fills) { s.fills = false; if (!s.water) pot.put(T.POT[0], W.PLATFORM, T.POT[1], 1.1); }
    if (s.step === 'gather' && gathered() && !(s.laying >= 0)) { s.step = 'flame'; quiet(); if (!s.saved) { s.saved = true; ctx.safe('flame'); } }
    if (s.shed >= 0) shed(dt);
  }
  function shed(dt) { // a few leaves come down on him
    s.shed += dt;
    for (let i = 0; i < 5; i++) {
      const t = s.shed - i * .22, l = blown[i];
      if (t < 0 || t > 3.2) { if (l.shown) l.hide(); continue; }
      l.put(TIP[0] + .5 * Math.sin(i * 2.3) + .18 * Math.sin(t * 3 + i), TIP[1] + .5 - t * .72, TIP[2] + .5 * Math.cos(i * 2.3), t * 1.5 + i, .5 * Math.sin(t * 4 + i), .4, .075);
    }
    if (s.shed > 5) { s.shed = -1; }
  }

  // ---------- the small flame ----------
  const [LX, LY, LZ] = W.LAMP, wind = [0, 0];
  const shelter = things.add({
    at: [LX, LY - .3, LZ], size: .62, mark: [LX, LY + .30, LZ], word: 'Keep the flame alive', icon: 'flame', hold: FLAME,
    ready: () => s.step === 'flame' && floorAt(player.x, player.z) > .9,
    pace: () => s.relight > 0 ? 0 : 1,
    use: lightLamp,
  });
  const before = k => Math.max(0, (GUSTS[k].at - 1.9) / FLAME); // where he begins again when gust k has blown out the flame
  function strikeSparks(seconds) { s.relight = seconds; s.sparked = false; }
  function goesOut(k) {
    s.fails[k]++;
    s.flame = s.bare = 0;
    sound.play('puff', .9);
    hud.buzz(30);
    shelter.done = before(k);
    s.gust = -1;
    s.blow = 0;
    strikeSparks(1.7);
    if (!s.taught.has('s4m')) { s.taught.add('s4m'); speak('s4m', .35); s.relight = 3.4; if (phone) later(2.2, () => hud.hint(`${settings.leftHanded ? 'Right' : 'Left'} thumb turns you`, 6)); }
  }
  function keepFlame(dt) {
    const working = things.working === shelter;
    if (s.step === 'flame') {
      if (working && !s.burns) { s.burns = true; strikeSparks(1.1); quiet(); }
      if (!working && s.burns) { // he let go
        s.burns = false;
        if (s.flame > .1) sound.play('puff', .5);
        s.gust = -1;
        s.blow = 0;
        for (let k = GUSTS.length; k--;) if (shelter.done * FLAME > GUSTS[k].at - WARNING && shelter.done * FLAME < GUSTS[k].at + BLOWS) shelter.done = before(k);
      }
      if (working) {
        if (s.relight > 0) {
          s.relight -= dt;
          if (!s.sparked && s.relight < .95) { s.sparked = true; sound.play('sparks', .6); }
        }
        const t = shelter.done * FLAME, k = GUSTS.findIndex(g => t > g.at - WARNING && t < g.at + BLOWS);
        if (k !== s.gust) {
          s.gust = k;
          s.bare = 0;
          if (k >= 0) { sound.play('gust', .95, .25); if (!s.taught.has('wind')) { s.taught.add('wind'); hud.hint('Turn from the wind', 5); } }
        }
        s.blow = k < 0 ? s.blow * Math.exp(-dt * 3) : .30 * smooth(-WARNING, -.2, t - GUSTS[k].at) + .70 * smooth(-.15, .15, t - GUSTS[k].at) * smooth(BLOWS, BLOWS - .5, t - GUSTS[k].at);
        if (k >= 0) {
          const [fx, fz] = GUSTS[k].from, l = Math.hypot(fx, fz);
          wind[0] = -fx / l;
          wind[1] = -fz / l;
          const back = -Math.sin(player.yaw) * wind[0] - Math.cos(player.yaw) * wind[1]; // 1: the wind comes from straight behind him
          s.safe = back > SHELTER || ctx.tour.looked; // in story mode the player may look around meanwhile
          if (t > GUSTS[k].at) s.bare = Math.max(0, s.bare + (s.safe ? -1.5 : 1) * dt);
          if (s.bare > HOLDS_OUT) goesOut(k);
        } else s.safe = true;
        const grown = s.relight > 0 ? 0 : .40 + .60 * shelter.done;
        s.flame += (grown * (1 - .75 * Math.min(1, s.bare / HOLDS_OUT)) - s.flame) * (1 - Math.exp(-dt * (grown ? 6 : 20)));
      } else { s.flame *= Math.exp(-dt * 9); s.blow *= Math.exp(-dt * 3); }
    }
    // the splint in his hands, and the flame on it
    const lit = s.step === 'light';
    if (working || lit && s.carried) {
      if (!lit) { const p = beforeEyes(.02 + .02 * Math.sin(director.clock * 1.3), HAND, -.56); at3.copy(p); }
      const turn = player.yaw + Math.PI / 2 + .3;
      splint.put(at3.x - .13 * Math.cos(turn), at3.y - .012, at3.z + .13 * Math.sin(turn), turn, 0, .08, 1, false);
    } else if (splint.shown) splint.hide();
    const flutter = 1 + .10 * Math.sin(director.clock * 13) + .07 * Math.sin(director.clock * 29), lean = s.blow * (s.safe ? .5 : 1.9);
    hand.lean.set(wind[0] * lean, wind[1] * lean);
    hand.move(0, at3.x, at3.y, at3.z, .085 * (.45 + .75 * s.flame));
    if (hand.burning[0] !== s.flame) { hand.burning[0] = s.flame > .02 ? .35 + .65 * s.flame : 0; hand.changed(); }
    hand.mesh.visible = s.flame > .02;
    api.light = s.flame > .02 ? 4.2 * s.flame * flutter * (1 - .3 * s.blow) : 0;
    blowLeaves(dt);
  }
  const at3 = new THREE.Vector3(0, -50, 0);
  function blowLeaves(dt) { // what the wind carries through the hall: he sees where it comes from
    if (s.shed >= 0) return;
    if (s.blow < .04) { if (s.streams) { s.streams = false; blown.forEach(l => l.hide()); } return; }
    s.streams = true;
    s.streamed = (s.streamed ?? 0) + dt * (3 + 5 * s.blow);
    blown.forEach((l, i) => {
      const run = (s.streamed + i * .731 * 1.7) % 8 - 4, side = ((i * .618) % 1 - .5) * 5, up = .35 + 2.1 * ((i * .381) % 1);
      l.put(LX + wind[0] * run - wind[1] * side, W.PLATFORM + up + .25 * Math.sin(run * 2 + i), LZ + wind[1] * run + wind[0] * side, i + run * 2, run * 3 + i, i * 2, .062);
    });
  }

  // ---------- the lamp ----------
  function lightLamp() {
    s.step = 'light';
    s.film = true;
    s.carried = true;
    s.blow = 0;
    s.flame = 1;
    quiet();
    hud.buzz(30);
    storm.every = null;
    const from = { x: eye.x, y: eye.y, z: eye.z, yaw: player.yaw, pitch: player.pitch }, start = at3.clone(), wick = W.WICKS[0];
    const toLamp = { ...aimAt(eye, LX, LY + .02, LZ) }, out = { ...aimAt(eye, .15, 1.45, 4.2) }, near3 = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
    toLamp.yaw = near3(from.yaw, toLamp.yaw);
    out.yaw = near3(toLamp.yaw, out.yaw);
    const slow = calm ? 1.4 : 1;
    let struck = false, bell = false;
    ctx.film(t => {
      const a = smooth(0, 1.3 * slow, t), b = smooth(6.2, 9.6 * slow, t);
      camera.position.set(from.x, from.y, from.z);
      camera.rotation.set(from.pitch + (toLamp.pitch - from.pitch) * a + (out.pitch - toLamp.pitch) * b, from.yaw + (toLamp.yaw - from.yaw) * a + (out.yaw - toLamp.yaw) * b, 0, 'YXZ');
      const reach = smooth(.6, 1.7, t);
      at3.set(lerp(start.x, wick[0], reach), lerp(start.y, wick[1] + .015, reach) + .12 * Math.sin(reach * Math.PI), lerp(start.z, wick[2], reach));
      if (!struck && t > 1.7) { // it catches; then nothing moves for a while but the light
        struck = true;
        lamp.strike();
        sound.play('light', .95);
        sound.mood({ tanpura: .55 }, 6); // only for this moment; then the rain is louder again
        hud.buzz(30);
        lying.tired(.1);
        lying.breathe(1.25);
        swarm.leave();
      }
      if (struck && s.flame > 0) { s.flame = Math.max(0, 1 - smooth(1.9, 2.6, t)); if (!s.flame) s.carried = false; }
      if (!bell && t > 4.0) { bell = true; sound.play('bell', .30); lying.stir(); speak('s4d', .5); }
      return t > 11 * slow;
    }, () => {
      s.film = false;
      s.step = 'tend';
      ctx.safe('tend');
      sound.mood({ tanpura: .20 }, 9);
      s.carried = false;
      s.flame = 0;
      player.yaw = player.toYaw = camera.rotation.y;
      player.pitch = player.toPitch = camera.rotation.x;
      storm.every = [16, 24];
      storm.distance = 1;
      quiet();
    });
  }

  // ---------- tending her ----------
  const wound = [0, 0, 0], woundMark = [0, 0, 0];
  const tends = (word, icon, hold, ready, use) => things.add({
    at: wound, size: .35, within: 1.6, pace: () => atHand(player, wound[0], wound[2]), mark: woundMark, low: true, word, icon, hold, kneel: .95, tends: true,
    ready: () => { if (s.step !== 'tend' || s.film) return false; const { x, y, z } = lying.wound; wound[0] = woundMark[0] = x; wound[1] = y; wound[2] = woundMark[2] = z; woundMark[1] = y + .42; return ready(); }, use,
  });
  const wash = tends('Wash the wound', 'water', 2.6, () => !s.washed, () => { s.washed = true; quiet(); hud.buzz(); });
  const paste = tends('Lay on the paste', 'leaf', 2.6, () => s.washed && !s.pasted, () => { s.pasted = true; quiet(); hud.buzz(); });
  const bind = tends('Bind it with silk', 'turban', 3.2, () => s.pasted && !s.bound, () => { s.bound = true; quiet(); hud.buzz(); speak('s4e', .4); later(1.4, () => sound.play('bell', .2)); });
  function tend() {
    if (s.step !== 'tend' && s.step !== 'watch') return;
    const working = things.working;
    lying.muddy.value = s.washed ? 0 : 1 - smooth(.1, .95, wash.done);
    lying.paste.value = s.pasted ? 1 : smooth(.45, 1, paste.done);
    lying.bandage(s.bound ? 1 : smooth(.30, 1, bind.done));
    sound.during('dab', .8, working === wash); sound.during('grind', .8, working === paste);
    if (sound.during('tear', .8, working === bind)) later(1.5, () => { if (things.working === bind) sound.play('rustle', .3); });
    // the pot stands beside her while he washes; the leaves and the root lie there until they are paste
    const { x, z } = lying.wound;
    if (working === wash && !pot.shown) pot.put(x + .34, W.PLATFORM, z - .20, 1.1);
    if (working === paste && paste.done < .5) { root1.indoors(true); sprig.put(x + .16, W.PLATFORM + .02, z - .30, 1 + director.clock * 2, 0, 0, .8 * (1 - paste.done)); root1.put(x + .20, W.PLATFORM + .01, z - .34, .7, 0, 0, 1 - paste.done); } else if (s.step === 'tend' && (sprig.shown || root1.shown) && s.leaves && !things.working?.hold) { sprig.hide(); root1.hide(); } else if (paste.done >= .5 && sprig.shown) { sprig.hide(); root1.hide(); }
  }
  // His hands: one washes and lays on the paste, both wind the silk.
  function handle() {
    const working = things.working;
    if (!working?.tends || s.step !== 'tend') return;
    const { x, y, z } = lying.wound, l = Math.hypot(eye.x - x, eye.z - z) || 1, nx = (eye.x - x) / l, nz = (eye.z - z) / l, t = director.clock; // n: from her to him; (nz, -nx) is to his right
    const right = (r, up, near, out, along, curl) => touch.right.reach(x + nz * r + nx * near, y + up, z - nx * r + nz * near, out, along, curl);
    const left = (r, up, near, out, along, curl) => touch.left.reach(x + nz * r + nx * near, y + up, z - nx * r + nz * near, out, along, curl);
    if (working === bind) { // round and round: over the leg, down on the far side, and back to the other hand
      const a = t * 4.2, over = Math.sin(a), far = Math.cos(a), along = 3.4 * (bind.done - .5) * .03;
      right(.055 + along + .03 * far, .075 + .05 * over, .035 * far, [.25 * nx + .25 * nz, 1, .25 * nz - .25 * nx], [-nx * .8 - nz * .55, -.35, -nz * .8 + nx * .55], .95);
      left(-.095 + along, .055, .02, [.25 * nx - .3 * nz, 1, .25 * nz + .3 * nx], [-nx * .8 + nz * .6, -.35, -nz * .8 - nx * .6], .85);
    } else {
      const a = t * (working === wash ? 5.2 : 3.6), r = .030;
      right(.015 + r * Math.cos(a), .058 + .008 * Math.sin(a * 2), r * Math.sin(a), [.2 * nx, 1, .2 * nz], [-nx - .30 * nz, -.22, -nz + .30 * nx], working === wash ? .45 : .60);
      left(-.035, .052, .175, [.15 * nx - .45 * nz, 1, .15 * nz + .45 * nx], [-nx * .55 + nz * .8, -.15, -nz * .55 - nx * .8], .75); // the other holds her leg
    }
  }
  const sit = things.add({
    at: [RX, W.PLATFORM + .3, RZ], size: .6, mark: [RX, W.PLATFORM + .95, RZ], low: true, word: 'Sit with her', icon: 'moon',
    ready: () => s.step === 'tend' && s.bound && director.quiet && !director.expecting,
    use: sitDown,
  });
  function sitDown() {
    s.film = true;
    s.step = 'watch';
    const fade = ctx.pipeline.look.fade, { SEAT } = T, y = W.PLATFORM + .92;
    let sat = false;
    ctx.film(t => {
      fade.value = t < .8 ? 1 - smooth(0, .8, t) : smooth(1.1, 2.6, t);
      if (t > .85 && !sat) { sat = true; pot.put(.62, W.PLATFORM, -1.35, .4); const a = aimAt({ x: SEAT.x, y, z: SEAT.z }, ...SEAT.at); player.stand(SEAT.x, SEAT.z, W.PLATFORM, a.yaw, a.pitch); player.used = true; camera.position.set(SEAT.x, y, SEAT.z); camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ'); player.low = player.sunk = 1.62 - .92; }
      return t > 2.6;
    }, () => {
      s.film = false;
      fade.value = 1;
      player.low = player.sunk = 1.62 - .92;
      watch.done = 0;
      s.watching = 0;
      speak('s4f', .9);
      if (!s.taught.has('awake')) { s.taught.add('awake'); hud.hint(phone ? 'Hold to stay awake' : 'Hold E: stay awake', 6); }
    });
  }
  // The rain thins, her head sinks, and he keeps his eyes open.
  const watch = things.add({
    at: [T.SEAT.x + .5, W.PLATFORM + .9, T.SEAT.z + 1], size: 1.4, mark: [0, -20, 0], word: 'Stay awake', icon: 'moon', hold: WATCH,
    ready() { const a = player.yaw; watch.at[0] = player.x - Math.sin(a); watch.at[2] = player.z - Math.cos(a); watch.at[1] = eye.y + Math.sin(player.pitch); return s.step === 'watch' && !s.film; },
    use: morningComes,
  });
  function stayAwake(dt) {
    if (s.step !== 'watch' || s.film) return;
    const awake = things.working === watch, k = watch.done;
    s.watching += dt;
    if (!awake && s.watching > 4) watch.done = Math.min(1, k + dt / WATCH * .3); // even with his eyes shut the night goes on
    s.heavy += ((awake || s.watching < 3 ? 0 : 1) - s.heavy) * (1 - Math.exp(-dt * (awake ? 2.4 : .45)));
    ctx.pipeline.look.fade.value = 1 - .72 * s.heavy * (.85 + .15 * Math.sin(director.clock * 1.4));
    lying.sleep(smooth(.12, .5, k));
    lying.breathe(1.25 - .25 * smooth(0, .4, k));
    s.rain = lerp(1, .12, smooth(.05, .95, k));
    if (k > .3) storm.every = null;
    if (k >= 1 && !awake) morningComes();
  }
  function morningComes() { // the picture holds: lamp, deer, rain beyond
    if (s.step === 'end') return;
    s.step = 'end';
    s.film = true;
    const fade = ctx.pipeline.look.fade, from = { yaw: player.yaw, pitch: player.pitch, f: fade.value }, a = { ...aimAt(eye, ...T.SEAT.at) }, x = eye.x, y = eye.y, z = eye.z;
    a.yaw = from.yaw + Math.atan2(Math.sin(a.yaw - from.yaw), Math.cos(a.yaw - from.yaw));
    let said = false;
    ctx.film(t => {
      const k = smooth(0, 2.6, t);
      camera.position.set(x, y, z);
      camera.rotation.set(from.pitch + (a.pitch - from.pitch) * k, from.yaw + (a.yaw - from.yaw) * k, 0, 'YXZ');
      fade.value = lerp(from.f, 1, smooth(0, 1, t)) * (1 - smooth(9.2, 12, t));
      if (!said && t > 2.6) { said = true; speak('s4g'); }
      s.rain = .12 * (1 - smooth(3, 10, t));
      return t > 12.4;
    });
  }

  // ---------- the fireflies ----------
  const to = [0, 0, 0];
  function wanted() { // where they wait for him
    if (s.step === 'carry') {
      const z = player.z > 7.6 ? player.z - 3.3 : 0;
      if (z) return [W.pathX(z), W.groundH(W.pathX(z), z) + 1.35, z];
      return [RX, W.PLATFORM + 1.35, RZ + .3];
    }
    if (s.step === 'gather') {
      const list = [];
      if (!s.leaves) list.push([TIP[0] + .3, TIP[1] + .25 + .7 * (1 - s.bough), TIP[2] + .3]);
      if (!s.root) list.push([TX + .1, turmericY + 1.05, TZ + .2]);
      if (!s.water) list.push([SX - .15, W.PLATFORM + .85, SZ - .5]);
      const same = p => s.next && Math.hypot(p[0] - s.next[0], p[2] - s.next[2]) < 1, now = list.find(same), closest = [...list].sort((a, b) => near(a[0], a[2]) - near(b[0], b[2]))[0];
      // the tree first; after that whatever is closest, and they change their minds when he does
      s.next = !now ? list.length === 3 ? list[0] : closest : closest && (list.length < 3 || closest[0] > 4) && near(closest[0], closest[2]) < 4.5 && near(now[0], now[2]) > near(closest[0], closest[2]) + 2.5 ? closest : now;
      return s.next ?? [RX, W.PLATFORM + 1.2, RZ];
    }
    if (s.step === 'flame') return [LX, LY + .55, LZ];
    return [LX * .5, LY + 1.0, 3.4]; // out into the rain, to wake the small lamps along the path
  }
  function fly(dt) {
    if (!swarm.dots.visible) return;
    const [x, y, z] = wanted(), far = Math.hypot(x - swarm.middle.x, z - swarm.middle.z), step = Math.min(1, dt * 3.4 / Math.max(.01, far)); // not faster than somebody who runs
    to[0] = swarm.middle.x + (x - swarm.middle.x) * Math.max(step, .02);
    to[1] = y + (far > 2.5 ? .5 : 0);
    to[2] = swarm.middle.z + (z - swarm.middle.z) * Math.max(step, .02);
    const lead = Math.min(far, 2.6) / (far || 1);
    swarm.update(dt, swarm.middle.x + (x - swarm.middle.x) * lead, to[1], swarm.middle.z + (z - swarm.middle.z) * lead);
  }

  // ---------- help ----------
  const HELP = { path: 's4h', neem: 's4i', turmeric: 's4j', water: 's4k', lamp: 's4l' };
  const leads = { mark: [0, 0, 0], near: 1.6, leg: false };
  function helps(dt) {
    const none = s.film || !['carry', 'gather', 'flame'].includes(s.step);
    if (!none) {
      let [x, y, z] = wanted();
      leads.leg = s.step === 'carry' && player.z > 7.6;
      if (leads.leg) { // the path is shown in pieces
        if (!(s.leg < player.z - 2.4 && s.leg > player.z - 12)) s.leg = Math.max(4, player.z - 8);
        leads.along = -player.z;
        z = s.leg; x = W.pathX(z); y = W.groundH(x, z) + 1.2;
      }
      leads.mark[0] = x; leads.mark[1] = y; leads.mark[2] = z;
    }
    help.update(dt, none || ctx.tour.drives ? null : leads, { busy: !!things.working || s.laying >= 0, quiet: director.quiet && !director.expecting });
  }
  function mutter() {
    const near2 = (x, z) => s.next && Math.hypot(s.next[0] - x, s.next[2] - z) < 1.5;
    const what = s.step === 'carry' ? 'path' : s.step === 'flame' ? 'lamp' : !s.leaves && near2(TIP[0], TIP[2]) ? 'neem' : !s.root && near2(TX, TZ) ? 'turmeric' : !s.water ? 'water' : !s.leaves ? 'neem' : 'turmeric', id = HELP[what];
    if (!s.taught.has(id)) { s.taught.add(id); speak(id); }
  }
  function teach(dt) {
    const who = listener();
    hud.openVoice(!!who && !s.film);
    s.asks = who ? (s.asks ?? 0) + dt : 0;
    if (s.asks > 7 && !s.taught.has('ask')) { s.taught.add('ask'); hud.hint(phone ? 'Press Ask' : 'Q to ask', 5); }
  }
  const beacon = { mark: woundMark };
  function goal() { return !s.film && s.step === 'tend' && !s.bound ? beacon : null; }

  // ---------- rain, wind and sound ----------
  let hear = 0;
  function weather(dt) {
    s.lull = Math.max(0, s.lull - dt / 3.5);
    rain.amount = s.rain * (1 - .55 * Math.sin(Math.min(1, s.lull) * Math.PI));
    rain.wind.x += (1.1 * s.rain + wind[0] * 7 * s.blow - rain.wind.x) * (1 - Math.exp(-dt * 4));
    rain.wind.y += (.7 * s.rain + wind[1] * 7 * s.blow - rain.wind.y) * (1 - Math.exp(-dt * 4));
  }
  function listen(dt) {
    if ((hear -= dt) > 0) return;
    hear = .12;
    const side = (x, z) => { const a = Math.atan2(-(x - player.x), -(z - player.z)) - player.yaw, d = near(x, z); return -Math.sin(a) * Math.min(.7, d / 6); };
    const dry = rain.under(eye.x, eye.z, eye.y) ? 1 : 0, loud = Math.sqrt(rain.amount);
    s.dry = (s.dry ?? 0) + (dry - (s.dry ?? 0)) * .22;
    sound.near('rain', .85 * loud * (1 - .72 * s.dry), 0);
    sound.near('rain_roof', .60 * loud * s.dry, 0);
    sound.near('breath', s.step === 'carry' ? .42 : .40 * smooth(3, .8, near(RX, RZ)) * (s.step === 'watch' ? 1.2 : 1), s.step === 'carry' ? -.2 : side(RX, RZ));
    const lit = lamp.since();
    if (s.flutes === 0 && lit > 9.5 && director.quiet) { s.flutes = 1; s.flute = sound.play('flute', .15); }
  }

  const tale = createTale({ state: () => s, eye, quiet: () => director.quiet && !director.expecting, gusts: Object.assign([...GUSTS], { lasts: FLAME, blows: BLOWS }), use: { layDown, pick, dig, fill, shelter, wash, paste, bind, sit, watch } });
  const eyes = { yaw: 0, pitch: 0, pull: 1.1 };
  const lookAt = (x, y, z, pull) => { const a = aimAt(eye, x, y, z); eyes.yaw = a.yaw; eyes.pitch = a.pitch; eyes.pull = pull; return eyes; };
  const api = {
    light: 0,                                  // how strongly the flame in his hands shines
    get flameAt() { return at3; }, get swarm() { return swarm; },
    begin, command, goal, tale,
    reset() { s.flute?.source.stop(); arrange(); },
    leave() { s.flute?.source.stop(); input.turnsOnly = false; player.pace = player.ease = 1; player.burden = false; STORM_MODELS.forEach(unloadModel); },
    pixels(height) { swarm.pixels.value = height; rain.pixels.value = height; hand.time.value = director.clock; },
    guide() {
      const free = !input.looking && Math.abs(input.turnYaw) < .002 && Math.abs(input.turnPitch) < .002, working = things.working;
      if (working === shelter && s.gust >= 0 && s.fails[s.gust] >= 2) { eyes.yaw = facingYaw(...wind); eyes.pitch = -.1; eyes.pull = 3.2; return eyes; } // after two tries the storm is kinder
      if (working?.tends) return stepUp(player, lookAt(wound[0], wound[1] + .06, wound[2], 1.6), wound[0], wound[2], .50);
      if (working === dig) return stepUp(player, lookAt(TX, turmericY + .1, TZ, 1.8), TX - .1, TZ + .14, .50);
      if (working === fill) return stepUp(player, lookAt(SX, W.PLATFORM + .62, SZ, 1.6), SX, SZ, .52);
      if (working === layDown) return lookAt(RX, W.PLATFORM + .25, RZ, 1.4);
      if (s.shows && (director.clock > s.showsUntil || listener())) s.shows = null;
      if (s.shows && storm.flash > .3) { s.led = 1.1; s.leads = s.shows; s.shows = null; } // the lightning shows him where to go
      if (s.led > 0 && free) return s.leads === 'neem' ? lookAt(TIP[0], TIP[1] + .7, TIP[2], 2.2) : lookAt(TX, turmericY + .6, TZ, 2.0);
      return null;
    },
    update(dt) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(looking);
      s.led = Math.max(0, (s.led ?? 0) - dt);
      director.update(dt);
      const working = things.working;
      player.low = s.film ? 0 : s.step === 'watch' ? 1.62 - .92 : working?.kneel ?? 0;
      player.still = !!working?.kneel || working === shelter || s.step === 'watch' || s.laying >= 0;
      player.ease = s.step === 'watch' ? .5 : working === shelter ? 1.4 : 1;
      input.turnsOnly = working === shelter;
      carry(dt);
      gather(dt);
      keepFlame(dt);
      tend();
      handle();
      touch.update(dt);
      stayAwake(dt);
      weather(dt);
      fly(dt);
      props.update(dt);
      lying.indoors(rain.under(lying.at.x, lying.at.z, lying.at.y) && lying.at.y > W.PLATFORM - .1);
      lying.update(dt, eye);
      helps(dt);
      if (!s.film) teach(dt);
      listen(dt);
    },
    // for test pictures: path, flash, hall, neem, turmeric, flame, lamp, tend, watch
    pretend(name) {
      arrange();
      const laid = () => { s.step = 'gather'; s.laying = -1; lying.place(RX, W.PLATFORM, RZ, T.REST[2]); lying.indoors(true); };
      const settle = () => { for (let i = 0; i < 80; i++) lying.update(.05, eye); };
      s.pretends = name;
      if (name === 'path' || name === 'flash') { swarm.gather(W.pathX(player.z - 3), 1.4, 15.6); for (let i = 0; i < 90; i++) swarm.update(.05, W.pathX(15.4), 1.4, 15.4); }
      else { laid(); settle(); }
      if (name === 'neem') { s.neem = 2; setBough(1); swarm.gather(TIP[0], TIP[1] + .3, TIP[2]); for (let i = 0; i < 90; i++) swarm.update(.05, TIP[0] + .3, TIP[1] + .25, TIP[2] + .3); }
      if (name === 'turmeric') { swarm.gather(TX, 1.1, TZ); for (let i = 0; i < 90; i++) swarm.update(.05, TX, turmericY + 1.05, TZ); }
      if (name === 'flash' || name === 'hallflash') storm.flash = 1;
      if (name === 'flame') { s.step = 'flame'; s.flame = .8; api.light = 3.6; }
      if (name === 'lamp' || name === 'tend' || name === 'watch') { lying.tired(.1); settle(); s.step = 'tend'; if (name !== 'lamp') { lying.muddy.value = 0; lying.paste.value = 1; lying.bandage(1); } if (name === 'watch') { lying.sleep(1); settle(); s.rain = rain.amount = .3; } }
    },
    // the arms and the flame follow the camera of a test picture
    pose() {
      if (s.pretends === 'path' || s.pretends === 'flash') lying.carry(camera, camera.rotation.y, camera.rotation.x, 0);
      if (s.pretends === 'flame') { camera.updateMatrixWorld(); at3.copy(beforeEyes(.02, HAND, -.56)); hand.move(0, at3.x, at3.y, at3.z, .085); hand.burning[0] = .9; hand.changed(); hand.mesh.visible = true; const turn = camera.rotation.y + Math.PI / 2 + .3; splint.put(at3.x - .13 * Math.cos(turn), at3.y - .012, at3.z + .13 * Math.sin(turn), turn, 0, .08, 1, false); }
    },
    get state() { return s; }, touch, help, night: flies,
    lying, things: { shelter, watch, wash, paste, bind, fill, dig, pick },
    idle(dt) { director.clock += dt; lying.update(dt, eye); },
  };
  arrange();
  return api;
}
