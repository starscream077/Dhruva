// Scene 5, "The star" (GAMEPLAY.md, section 4): he climbs out of the wet forest, looks up for the first time in years,
// finds the one star that does not move, bows, sits down and breathes. Nothing here can go wrong, and nothing is in a hurry.
import * as THREE from 'three';
import * as W from './hill.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { aimAt } from '../player.js';
import { voicesOf, hasDone } from '../story.js';
import { LINES as SCRIPT } from '../lines.js';
import { makeSwarm } from '../engine/effects.js';
import { createDirector } from '../director.js';
import { createWind, FIREFLIES } from '../wind.js';
import { createHelp } from '../help.js';
import { createTale } from './star.tale.js';

const LINES = ['s5a', 's5b', 's5c', 's5d', 's5e', 's5f', 's5g'];
// What drifts past while he breathes: old lines, who said them, and from which side they come. The last one has no words.
const MEMORIES = [['s1d', 'Dhruva', .85], ['s1h', 'Dhruva', -.85], ['s0f', 'Dhruva', .8], ['s0h', 'King', -.8], [null, '', .7]];
export const STAR_SOUNDS = [
  'bell', 'glow', 'rustle', 'cry', 'owl', 'drips', 'sigh', 'inhale', 'exhale', 'flute_hill', ...voicesOf(LINES), ...MEMORIES.filter(([id]) => id).map(([id]) => `voice/${id}_far`),
];
const LEAD = 26;                        // seconds of looking for the star before his eyes are led to it
const ROUND = 16;                       // seconds in which the stars go around once
const PAUSE = .5;                       // seconds between the last movement of the stars and his words
const NEAR = 7.5, HOLD = 2;             // how close to the middle of the view the star must be, in degrees, and for how long
const IN = 4, OUT = 4;                  // seconds for breathing in and out
const ENOUGH = 2.5;                     // seconds of each that make a calm breath
const RING = [.040, .150];              // the ring around the star, from its smallest to its widest, in radians
const AWAY = 34;                        // degrees: looking further aside than this breaks the breath
const SHOWS = [[.6, 1.4], [3.5, 4.3]];  // between these angles of the turned sky the Milky Way stands beside the star, and not below the horizon
const deg = Math.PI / 180, POLE_PITCH = Math.asin(W.POLE[1]);

export function createStar(ctx, { root, sky, blocks }) {
  const { engine, player, things, sound, say, hud, input, phone, calm } = ctx, { camera } = engine;
  const eye = camera.position, near = (x, z) => Math.hypot(x - player.x, z - player.z);
  const swarm = makeSwarm(engine, hasDone('askedPond') ? 13 : 9);
  root.add(swarm.dots);
  const seatY = W.groundH(W.SEAT.x, W.SEAT.z) + W.SEAT.h, SIT = 1.62 - .80; // his eyes when he sits: so much lower

  const director = createDirector({ say });
  const { later, speak } = director;
  let s;
  const fresh = () => ({
    began: -1, step: 'climb',           // climb, top, found, bowed, breathe, silent, end
    along: 0, best: 0, taught: new Set(), film: false,
    lookedUp: false, told: false, led: 0, ledTo: null,
    still: 0, flow: 0, gaze: 0, search: 0,
    turn: .6, circle: -1, from: 0, rest: 0, trail: 0, shine: .85, milky: .34, star: .42, moon: 1, exposure: 1,
    word: false, bows: 0, gust: 0,
    lung: 0, phase: 'rest', inFor: 0, outFor: 0, rested: 0, breaths: 0, tries: 0, hurried: 0, ring: 0, ownWill: 0, away: false, voice: null,
    settled: 0, glow: 1, hush: 1, nextCall: 7, nextDrip: 1.5,
    tale: {},                           // what he has done by himself in story mode
  });
  // Help only for the way up. At the top there is nothing to do but look, and nobody hurries him.
  const flies = createWind(ctx, root, FIREFLIES, { floorAt: W.floorAt, solid: blocks }), help = createHelp(ctx, { wind: flies, mutter: () => { if (!s.taught.has('s5e')) { s.taught.add('s5e'); speak('s5e'); } } });
  const quiet = () => help.done();

  function arrange() {
    s = fresh();
    director.restart();
    help.reset();
    swarm.gone();
    player.shoes = 'bare';
    player.pace = player.ease = 1;
    input.turnsOnly = false;
    hud.openVoice(false);
    hud.onlyAction(false);
    for (const thing of things.list) thing.done = 0;
  }
  function begin() {
    arrange();
    s.began = 0;
    if (ctx.at === 'seat') { // the safe point: he has found the star and bowed, and stands in front of the seat
      player.stand(W.SEAT.x, W.SEAT.z + 1.5, W.floorAt(W.SEAT.x, W.SEAT.z + 1.5), 0, -.2); 
      Object.assign(s, { step: 'bowed', seated: true, told: true, lookedUp: true, word: true, wordAt: 0, bows: 1, circle: 1 });
      s.turn = s.rest = restingPlace();
      hud.setVoice('Bow', true);
      swarm.gather(W.SEAT.x, seatY + 1, W.SEAT.z);
      return;
    }
    const [x, z] = W.wayPoint(4.5);
    swarm.gather(x, W.floorAt(x, z) + 1.2, z);
  }

  // ---------- the climb ----------
  const looking = new THREE.Vector3(), pole = new THREE.Vector3(...W.POLE);
  const offStar = () => Math.acos(clamp(looking.dot(pole), -1, 1)) / deg;
  const lead = (yaw, pitch, seconds, pull = 1.3) => { s.led = seconds; s.ledTo = { yaw, pitch, pull }; };
  function climb(dt) {
    s.along = W.onWay(player.x, player.z).along;
    player.pace = s.step === 'climb' ? .80 : .85;
    if (s.step !== 'climb') return;
    s.best = Math.max(s.best, s.along);
    if (!s.lookedUp && s.along > 6 && (player.pitch > .34 || s.along > 21)) {
      s.lookedUp = true;
      if (player.pitch < .34) lead(player.yaw, .62, 2.6);
      speak('s5a', .7);
    }
    const [lx, lz] = W.LEDGES[0];
    if (!s.taught.has('jump') && near(lx, lz) < 2.6) { s.taught.add('jump'); hud.hint(phone ? 'Jump to climb' : 'Space to jump', 6); }
    if (s.along > W.LONG - 5.5 || player.z < W.TOP.z + 4.4) reachTop();
  }
  function reachTop() {
    s.step = 'top';
    quiet();
    lead(0, .16, 4.2, 1.0); // the peaks, and all that sky
    speak('s5b', 2.2);
    later(1.2, () => { s.flute = sound.play('flute_hill', .34); sound.mood({ tanpura: .20 }, 8); });
    later(3, () => { s.told = true; });
  }

  // ---------- the sky that turns ----------
  // The stars stand still, on the way up and at the top. Once he has found the one that never moves, all the others go
  // around it a single time, and come to rest where the Milky Way stands beside it.
  function turnSky(dt) {
    const walks = Math.hypot(player.vx, player.vz) > .25 || player.inAir;
    s.still = walks ? 0 : s.still + dt;
    if (s.circle >= 0 && s.circle < 1) {
      s.circle = Math.min(1, s.circle + dt / ROUND);
      s.turn = lerp(s.from, s.rest, smooth(0, 1, s.circle));
      s.flow = 4 * s.circle * (1 - s.circle); // as fast as the sky is just then
    } else {
      s.flow = 0;
      if (s.circle < 0) s.turn += dt * .003;
    }
    const long = 1.35 * s.flow * (calm ? .4 : 1);
    s.trail += (long - s.trail) * (1 - Math.exp(-dt * (long > s.trail ? 1.2 : 1.5)));
    if (s.step !== 'top' || !s.told) return;
    const off = offStar();
    s.search += dt;
    s.gaze = clamp(s.gaze + (off < NEAR ? dt : -dt * 1.5), 0, HOLD);
    s.star = .70 + .45 * smooth(26, 6, off) + 1.4 * smooth(0, 1, s.gaze / HOLD); // a little brighter than the others, so that he can find it
    if (s.gaze >= HOLD && !director.expecting && director.quiet) find();
  }
  // the nearest angle at which the Milky Way can be seen beside the star
  function restingPlace() {
    const round = 2 * Math.PI, now = ((s.turn % round) + round) % round;
    let best = 9;
    for (const [a, b] of SHOWS) for (const lap of [-round, 0, round]) { const off = clamp(now, a + lap, b + lap) - now; if (Math.abs(off) < Math.abs(best)) best = off; }
    return s.turn + best;
  }
  function dimMoon(dt) { // while he sits, the moon does not outshine the sky
    const sits = s.step === 'breathe' || s.step === 'silent' || s.step === 'end';
    s.moon += ((sits ? .70 : 1) - s.moon) * (1 - Math.exp(-dt * .6));
  }
  function find() {
    s.step = 'found';
    quiet();
    hud.buzz(30);
    sound.play('bell', .42);
    speak('s5c', 1.0);
    later(.8, () => { s.from = s.turn; s.rest = restingPlace() + (calm ? 0 : 2 * Math.PI); s.circle = 0; }); // with reduced motion they only move a little
    // When they stand still again he says it, once. Only then he may bow.
    later(.8 + ROUND + PAUSE, () => { const long = director.sayNow('s5f'); later(long + .6, () => { s.word = true; s.wordAt = director.clock; hud.setVoice('Bow'); }); });
  }

  // ---------- bowing ----------
  function command() {
    if (s.began < 0 || s.film || s.step === 'breathe' || s.step === 'silent' || s.step === 'end') return;
    if (!s.word) { // he may ask the night whatever he likes
      s.gust = Math.max(s.gust, .5);
      later(.4, () => sound.play(s.step === 'climb' && player.z > 0 ? 'owl' : 'sigh', .35));
      return;
    }
    if (!player.bow()) return;
    s.bows++;
    hud.openVoice(false);
    later(.75, () => { sound.play('sigh', .7); s.gust = 1; }); // wind through the grass, and one bell
    later(1.5, () => sound.play('bell', s.bows === 1 ? .30 : .16));
    if (s.step !== 'found') return;
    s.step = 'bowed';
    quiet();
    later(2.6, () => { sound.play('glow', .28); s.seated = true; ctx.safe('seat'); });
  }

  // ---------- sitting down ----------
  const sit = things.add({
    at: [W.SEAT.x, seatY + .1, W.SEAT.z], size: .8, mark: [W.SEAT.x, seatY + .75, W.SEAT.z], low: true, word: 'Sit down', icon: 'moon',
    ready: () => s.step === 'bowed' && !!s.seated,
    use: sitDown,
  });
  function sitDown() {
    s.film = true;
    quiet();
    const from = { x: eye.x, y: eye.y, z: eye.z, yaw: player.yaw, pitch: player.pitch }, to = { x: W.SEAT.x, y: seatY + SIT, z: W.SEAT.z + .08 };
    const yaw = from.yaw + Math.atan2(Math.sin(-from.yaw), Math.cos(-from.yaw));
    ctx.film(t => {
      const k = smooth(0, 2.6, t);
      camera.position.set(lerp(from.x, to.x, k), lerp(from.y, to.y, k) + .10 * Math.sin(k * Math.PI), lerp(from.z, to.z, k));
      camera.rotation.set(lerp(from.pitch, POLE_PITCH - .10, k), lerp(from.yaw, yaw, k), 0, 'YXZ');
      return t > 2.9;
    }, () => {
      s.film = false;
      s.step = 'breathe';
      player.stand(to.x, to.z, seatY, 0, POLE_PITCH - .10);
      player.used = true;
      player.low = player.sunk = 1.62 - SIT;
      hud.onlyAction(true);
      sound.mood({ tanpura: .12 }, 6);
      later(1.2, () => { if (!ctx.tour.drives) hud.hint(phone ? 'Hold to breathe in' : 'Hold E: breathe in', 9); });
    });
  }

  // ---------- breathing ----------
  // The ring is his breath: it grows while he holds and shrinks when he lets go. He sets the pace; a calm one takes eight seconds.
  const breath = things.add({
    at: [0, 0, 0], size: 2, mark: [0, -60, 0], word: 'Breathe in', icon: 'wind', hold: 1e7,
    ready() { breath.at[0] = eye.x + looking.x; breath.at[1] = eye.y + looking.y; breath.at[2] = eye.z + looking.z; return s.step === 'breathe' && !s.film; },
    use() {},
  });
  function breathe(dt) {
    if (s.step === 'silent') { s.ring *= Math.exp(-dt * 1.2); s.lung = Math.max(0, s.lung - dt / OUT); return; }
    if (s.step !== 'breathe' || s.film) return;
    const off = offStar();
    if (!s.away && off > AWAY) { s.away = true; s.voice?.volume.gain.setTargetAtTime(0, sound.context.currentTime, .5); if (s.phase === 'in') s.phase = 'out'; s.inFor = 0; } // he turned to look at it, and it is gone. Nothing is lost
    if (s.away && off < AWAY * .55) { s.away = false; s.phase = 'rest'; s.rested = 0; s.lung = 0; }
    s.ring += ((s.away ? 0 : 1) - s.ring) * (1 - Math.exp(-dt * (s.away ? 3 : 1.2)));
    s.rested += dt;
    // somebody who only watches still breathes: slowly, by himself
    if (things.working === breath) s.ownWill = 0; else s.ownWill += dt;
    const byItself = s.ownWill > (s.breaths ? 14 : 16), holds = s.away ? false : byItself ? s.phase === 'in' ? s.inFor < IN : s.phase === 'rest' && s.rested > .8 : things.working === breath;
    if (s.phase === 'rest' && holds) { s.phase = 'in'; s.inFor = s.outFor = 0; sound.play('inhale', .50 * (.5 + .5 * s.hush)); remember(); }
    if (s.phase === 'in') {
      s.lung = Math.min(1, s.lung + dt / IN);
      s.inFor += dt;
      if (s.inFor > IN - .2 && !s.taught.has('out')) { s.taught.add('out'); hud.hint('Let go', 4); }
      if (!holds) { s.phase = 'out'; s.outFor = 0; sound.play('exhale', .50 * (.5 + .5 * s.hush)); if (s.taught.has('out') && s.breaths === 0) hud.hideHint(); }
    } else if (s.phase === 'out') {
      s.lung = Math.max(0, s.lung - dt / OUT);
      s.outFor += dt;
      const again = holds && !byItself;
      if (s.lung > .02 && !again) return;
      if (s.away) return;
      const calmBreath = s.inFor > ENOUGH && (s.outFor > ENOUGH * .8 || !again);
      s.tries++;
      if (calmBreath || s.tries > 4) { s.breaths++; s.tries = 0; hud.buzz(); if (s.breaths >= MEMORIES.length) { becomeSilent(); return; } }
      else if (++s.hurried === 2 && !s.taught.has('s5g')) { s.taught.add('s5g'); speak('s5g'); }
      s.phase = 'rest';
      s.rested = 0;
      s.lung = Math.min(s.lung, .4);
    }
  }
  // an old line drifts past, from one side
  function remember() {
    if (s.tries) return; // the same breath again: he has heard it
    const n = s.breaths, [id, who, side] = MEMORIES[n];
    later(.9, () => {
      if (s.away || s.step !== 'breathe') return;
      if (!id) { s.voice = sound.play('cry', .16, 0, undefined, undefined, side); return; }
      s.voice = sound.play(`voice/${id}_far`, .85, 0, undefined, sound.voices, side);
      hud.subtitle(who, SCRIPT[id].text, (SCRIPT[id].voice ?? 2) + 1.6, true);
    });
  }
  function becomeSilent() {
    s.step = 'silent';
    hud.hideHint();
    sound.mood({ tanpura: 0 }, 4);
    speak('s5d', 3.4);
    later(9.5, end);
  }
  function end() {
    s.step = 'end';
    s.film = true;
    const from = { yaw: player.yaw, pitch: player.pitch }, x = eye.x, y = eye.y, z = eye.z, fade = ctx.pipeline.look.fade, star = s.star;
    ctx.film(t => {
      const k = smooth(0, 4, t);
      camera.position.set(x, y, z);
      camera.rotation.set(lerp(from.pitch, POLE_PITCH, k), lerp(from.yaw, 0, k), 0, 'YXZ');
      s.star = star + 7 * smooth(1, 7, t) ** 2; // the star grows, until there is nothing else
      s.exposure = 1 - .55 * smooth(3, 7, t);
      fade.value = 1 - smooth(6.2, 8.4, t);
      return t > 8.8;
    });
  }

  // ---------- the fireflies ----------
  const to = [0, 0];
  function fly(dt) {
    if (!swarm.dots.visible) return;
    const sits = s.step === 'breathe' || s.step === 'silent' || s.step === 'end';
    s.settled += ((sits ? 1 : 0) - s.settled) * (1 - Math.exp(-dt * .5));
    swarm.settle(s.settled);
    s.glow = 1 - .55 * s.settled;
    if (sits) { swarm.update(dt, W.SEAT.x, W.groundH(W.SEAT.x, W.SEAT.z - 1.5) + .30 + 1.05 * smooth(0, 1, s.lung), W.SEAT.z - 2.3); return; } // in the grass before him; they rise and sink with his breath
    if (s.step === 'climb') { W.wayPoint(clamp(s.along + 3.4, 0, W.LONG), to); swarm.update(dt, to[0], W.floorAt(...to) + 1.25, to[1]); return; }
    swarm.update(dt, W.SEAT.x + (s.seated ? 0 : 1.6), seatY + (s.seated ? 1.05 : .75), W.SEAT.z + (s.seated ? 0 : .5));
  }

  // ---------- help ----------
  const leads = { mark: [0, 0, 0], near: 1.6, leg: true };
  function helps(dt) {
    const none = s.film || s.step !== 'climb';
    if (!none) { // the way bends, so it is shown in pieces
      if (!(s.leg > s.along + 2.4 && s.leg < s.along + 12)) s.leg = Math.min(W.LONG, s.along + 8);
      leads.along = s.along;
      W.wayPoint(s.leg, to);
      leads.mark[0] = to[0]; leads.mark[1] = W.floorAt(...to) + 1.2; leads.mark[2] = to[1];
    }
    help.update(dt, none || ctx.tour.drives ? null : leads, { busy: !!things.working || player.inAir, quiet: director.quiet && !director.expecting });
    if (s.film || !director.quiet) return;
    if (s.step === 'found' && s.word) { hud.openVoice(director.clock - s.wordAt > 1.2); if (!ctx.tour.drives && director.clock - s.wordAt > 14 && !s.taught.has('bow')) { s.taught.add('bow'); hud.hint(phone ? 'Press Bow' : 'Q to bow', 5); } }
  }
  const beacon = { mark: [W.SEAT.x, seatY + .75, W.SEAT.z] };
  const goal = () => s.step === 'bowed' && s.seated && !s.film ? beacon : null;

  // ---------- sound of the place ----------
  let hear = 0;
  function listen(dt) {
    s.gust *= Math.exp(-dt * .55);
    const calmed = s.step === 'silent' || s.step === 'end' ? 0 : 1 - .16 * s.breaths;
    s.hush += (calmed - s.hush) * (1 - Math.exp(-dt * .8));
    // each calm breath opens the sky a little more
    const open = smooth(-6, 14, W.TOP.z - player.z + 14), breaths = s.step === 'silent' || s.step === 'end' ? 5 : s.breaths;
    s.milky += (.34 + .22 * open + (s.step === 'climb' || s.step === 'top' ? 0 : .30) + .13 * breaths - .30 * s.flow - s.milky) * (1 - Math.exp(-dt * .7));
    s.shine += (.85 + .10 * open + .055 * breaths - s.shine) * (1 - Math.exp(-dt * .7));
    if (s.step !== 'top' && s.step !== 'end') s.star += ((s.step === 'climb' ? .42 : 1.5 + .10 * breaths) - s.star) * (1 - Math.exp(-dt * .8));
    if ((hear -= dt) > 0) return;
    hear = .12;
    const side = (x, z) => { const a = Math.atan2(-(x - player.x), -(z - player.z)) - player.yaw, d = near(x, z); return -Math.sin(a) * Math.min(.7, d / 6); };
    const z = Math.max(player.z, W.SPRING), x = W.streamX(z), d = Math.max(0, near(x, z) - .6), high = smooth(14, -18, player.z);
    sound.near('brook', .60 / (1 + (d / 2.6) ** 1.5) * s.hush, side(x, z));
    sound.near('night', .50 * (1 - .62 * high) * s.hush, 0);
    sound.near('wind', (.06 + .40 * high) * (.25 + .75 * s.hush) * (1 + .7 * s.gust), 0);
    if (director.clock > s.nextDrip && player.z > 8) { s.nextDrip = director.clock + 3 + Math.random() * 5; sound.play('drips', .10 + .14 * Math.random(), Math.random() * 3, 1.6); }
    if (director.clock > s.nextCall && director.quiet && s.step === 'climb') { s.nextCall = director.clock + 14 + Math.random() * 14; sound.play('owl', .10 + .10 * Math.random()); }
  }

  const tale = createTale({ state: () => s, eye, lasts: IN, quiet: () => director.quiet && !director.expecting, use: { sit, breath } });
  const eyes = { yaw: 0, pitch: 0, pull: 1.1 };
  const api = {
    get sky() { const r = lerp(RING[0], RING[1], smooth(0, 1, s.lung)); s.look ??= {}; return Object.assign(s.look, { turn: s.turn, trail: s.trail, shine: s.shine, milky: Math.max(0, s.milky), moon: s.moon, star: s.star, exposure: s.exposure, ring: [r, s.ring * (.46 + .30 * smooth(.8, 1, s.lung)), RING[1], s.lung] }); },
    get gale() { return .75 + 1.9 * s.gust; },
    get glow() { return s.glow; }, swarm,
    begin, command, goal, tale,
    pixels(height) { swarm.pixels.value = height; },
    reset() { s.flute?.source.stop(); arrange(); },
    leave() { s.flute?.source.stop(); player.pace = player.ease = 1; input.turnsOnly = false; },
    // eyes that are led for a moment; he can always look elsewhere
    guide() {
      const free = !input.looking && Math.abs(input.turnYaw) < .002 && Math.abs(input.turnPitch) < .002, set = (yaw, pitch, pull) => Object.assign(eyes, { yaw, pitch, pull });
      if (s.step === 'breathe' || s.step === 'silent') return free ? set(0, POLE_PITCH - .10, .9) : null;
      if (s.led > 0 && free) return set(s.ledTo.yaw, s.ledTo.pitch, s.ledTo.pull);
      if (s.step === 'top' && s.search > LEAD && free && s.still > 1) return set(0, POLE_PITCH, .5);
      if (s.step === 'top' && s.gaze > .25 && free) return set(0, POLE_PITCH, .6);
      if (s.step === 'found' && free && Math.hypot(player.vx, player.vz) < .2 && player.bowing === 0) return set(0, POLE_PITCH - .06, .4);
      return null;
    },
    update(dt) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(looking);
      s.led = Math.max(0, s.led - dt);
      director.update(dt);
      const sits = s.step === 'breathe' || s.step === 'silent' || s.step === 'end';
      player.low = sits && !s.film ? 1.62 - SIT : 0;
      player.still = sits;
      player.ease = sits ? .6 : 1;
      input.turnsOnly = sits;
      climb(dt);
      turnSky(dt);
      dimMoon(dt);
      breathe(dt);
      if (s.step === 'breathe') breath.done = s.lung;
      fly(dt);
      helps(dt);
      listen(dt);
    },
    // for test pictures: forest, climb, top, turning, found, ring, wide, silent
    pretend(name) {
      arrange();
      s.pretends = name;
      if (name === 'turning') { s.trail = 1.1; s.flow = 1; s.turn = 1.4; s.milky = .25; s.star = .9; }
      if (name === 'top') { s.milky = .56; s.shine = .95; s.star = .5; }
      if (name === 'found') { s.star = 2.4; s.milky = .56; }
      if (name === 'ring' || name === 'wide') { s.ring = 1; s.lung = name === 'wide' ? 1 : .35; s.milky = .8; s.star = 1.8; s.step = 'breathe'; }
      if (name === 'silent') { s.milky = 1.3; s.shine = 1.2; s.star = 2; s.step = 'silent'; }
    },
    pose() {
      const { x, z } = eye, a = camera.rotation.y, far = s.step === 'climb' && s.pretends !== 'top' && s.pretends !== 'turning' && s.pretends !== 'found' ? 3 : 0;
      if (far) { const fx = x - Math.sin(a) * far, fz = z - Math.cos(a) * far; swarm.gather(fx, W.floorAt(fx, fz) + 1.2, fz); for (let i = 0; i < 90; i++) swarm.update(.05, fx, W.floorAt(fx, fz) + 1.2, fz); } else { swarm.settle(1); s.glow = .45; swarm.gather(W.SEAT.x, seatY, W.SEAT.z - 1.7); for (let i = 0; i < 120; i++) swarm.update(.05, W.SEAT.x, W.groundH(W.SEAT.x, W.SEAT.z - 1.5) + .34, W.SEAT.z - 1.7); }
    },
    get state() { return s; }, help, night: flies,
    idle(dt) { s.turn += dt * .004; },
  };
  arrange();
  return api;
}
