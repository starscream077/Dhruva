// Scene 6, "The war" (GAMEPLAY.md, section 4): he stands in the courtyard with a bow, and nobody knows who he is. Small demons in two
// waves, friends who come back if he was kind to them, the great demon whom no arrow reaches, and the water that comes when he asks.
// It cannot be won: it is only what will be, if nothing changes.
import * as THREE from 'three';
import * as W from './gate.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { voicesOf, hasDone } from '../story.js';
import { createDirector } from '../director.js';
import { createBow, BOW_SOUNDS } from '../bow.js';
import { createDemon, DEMON_SOUNDS } from '../demons.js';
import { createGiant, GIANT_SOUNDS } from '../giant.js';
import { createParrot, createMonkey, createElephant } from '../creatures.js';
import { loadShape, unloadModel } from '../models.js';
import { makeSurge, makeRing } from '../engine/smoke.js';

const LINES = ['s6b', 's6c', 's6d', 's6e', 's6f', 's6g', 's6h', 's6i', 's6j', 's6k'], BURSTS = [1, 2, 3, 4].map(n => 'war_burst_' + n);
export const WAR_SOUNDS = [...new Set([...BOW_SOUNDS, ...DEMON_SOUNDS, ...GIANT_SOUNDS, ...BURSTS, 'rustle', 'stick', 'wings', 'squawk', 'monkey', 'trumpet', 'wave', 'gate_falls', 'conch', 'inhale', 'bell', 'glow', 'pour', ...voicesOf(LINES)])];
// The friends. How each model has to be turned to stand on its feet and look along +z, as in river.morning.js.
const FRIENDS = {
  parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 }, parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 },
  monkey_sit: { bright: 1.5, metal: 0 }, monkey_run: { turn: -Math.PI / 2, bright: 1.5, metal: 0 }, elephant: { turn: .785, bright: .52, metal: 0 },
};
const ELEPHANT = {
  mid: -.035, fore: .21, hind: -.55, hip: .62, belly: .46, knee: .24, swing: .34, pace: .82, trunk: [.025, .66, .74, .64], ear: .20, neck: .40,
  mud: [[.235, .80, -.16], [-.03, 1.13, .60], [.13, .92, -.60], [-.03, 1.23, -.10], [-.30, .80, -.14]],
};
export const WAR_MODELS = ['demon_small', 'demon_big', 'bow_hand', 'draw_hand', ...Object.keys(FRIENDS)];

const MARCH = .80, BEHIND = .28;       // how loud the drums are, and how loud while a burst is heard
const MOST = 4, REST = 10;             // so many blows end the wave; after so many seconds without one he has rested
const BREATH = 2.5, NEARLY = .38;      // seconds until the ring closes, and how far beside it still counts
const EASIER = .12;                    // each time it goes wrong, a little more counts
const WASTED = 3, WAITS = 12;          // arrows that burn, or seconds, until the sage speaks
const ROAD = [13.5, -15, 2.9];         // the water: from this z to that one, in so many seconds
const HOLDS = 4.2;                     // seconds that the monkey can hold him
const LAST = 4;                        // seconds with an empty quiver before the gate falls
const EAST = [W.BREACH[1][0], -8.4], WEST = [W.BREACH[0][0], -8.4], SOUTH = [3.4, 10.6];

export async function createWar(ctx, { root, smoke, doors, painted, blocks }) {
  const { engine, player, things, sound, say, hud, input, phone, calm } = ctx, { camera, U } = engine;
  const director = createDirector({ say }), { later, speak } = director;
  const eye = camera.position, near = (x, z) => Math.hypot(x - player.x, z - player.z);

  // what an arrow meets
  const solid = (x, y, z) => {
    if (y < W.floorAt(x, z)) return 'stone';
    if (z < W.WALL.z + .45 && z > W.WALL.z - .5) {
      const a = Math.abs(x);
      if (a < W.GATE.half && y < W.archAt(x)) return s.fallen ? null : 'wood';
      if (y < (a < W.TOWER.x + W.TOWER.half ? W.TOWER.high : a < 8.4 ? W.WALL.high : a < 9.9 ? 2.2 : a > 13 ? 3 : 0)) return 'stone';
    }
    for (const [bx, bz, r, high] of STANDING) if (y < high && (x - bx) ** 2 + (z - bz) ** 2 < r * r) return high > 1.5 ? 'wood' : 'stone';
    return null;
  };
  const STANDING = [[...W.PYRE, .95, 1.0], ...W.POSTS.map(p => [...p, .30, W.BOWL]), [W.CHARIOT[0], W.CHARIOT[1], .95, 1.2]];
  const [bow, giant, ...shapes] = await Promise.all([createBow(ctx, { root, solid }), createGiant(engine, { sound }), ...Object.entries(FRIENDS).map(([name, how]) => loadShape(name, how))]);
  const [parrotSit, parrotFly, monkeySit, monkeyRun, elephantStands] = shapes;

  // ---------- the small demons: two at a time ----------
  const demons = [];
  for (let i = 0; i < 2; i++) {
    const steer = (x, z, out) => { // away from what stands around, and from the other one
      out[0] = out[1] = 0;
      const push = (bx, bz, r) => { const dx = x - bx, dz = z - bz, d = Math.hypot(dx, dz) || 1, k = smooth(r + 1.1, r + .25, d); if (k > 0) { out[0] += dx / d * k * 1.8 + dz / d * k * .9; out[1] += dz / d * k * 1.8 - dx / d * k * .9; } };
      for (const [bx, bz, r] of blocks) push(bx, bz, r);
      const other = demons[1 - i];
      if (other && other.state !== 'gone') push(other.at.x, other.at.z, .9);
    };
    const demon = await createDemon(engine, { sound, steer });
    demon.onStrike = hit => { if (hit) struck(1); };
    demon.onFall = () => burst();
    demon.onBreak = () => bow.drop(demon.target);
    demon.onGone = () => { s.left--; quiet(); };
    demons.push(demon);
    bow.targets.add(demon.target);
    root.add(demon.group);
  }
  bow.targets.add(giant.target);
  root.add(giant.group);

  // ---------- the friends ----------
  const parrot = createParrot(engine, { sit: parrotSit, fly: parrotFly, sound }), monkey = createMonkey(engine, { sit: monkeySit, run: monkeyRun, sound, floorAt: W.floorAt }), elephant = createElephant(engine, { stand: elephantStands, shape: ELEPHANT, sound });
  root.add(parrot.group, monkey.group, elephant.group);
  elephant.mud.fill(0); // he washed her; that is why she comes
  const PERCH = [W.BANNERS[2][0] - .62, 2.98, W.BANNERS[2][1] - .1];

  // ---------- water, breath, and two painted figures ----------
  const surge = makeSurge(engine, { wide: 34 }), ring = makeRing(engine);
  root.add(surge.mesh);
  ring.mesh.scale.setScalar(.30);
  root.add(ring.mesh);
  const card = (name, high, order, fragment, solid = false) => {
    const { width, height } = painted[name].image, map = { value: painted[name] }, uShow = { value: 0 };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(high * width / height, high).translate(0, high / 2, 0), new THREE.ShaderMaterial({
      name, transparent: true, depthWrite: solid, toneMapped: false, uniforms: { map, uShow, uNoise: U.uNoise, uLit: U.uLit, uSunC: U.uSunC, uSkyC: U.uSkyC },
      vertexShader: 'varying vec2 vU; varying vec3 vW; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vU; varying vec3 vW; uniform sampler2D map, uNoise; uniform float uShow; uniform vec4 uLit; uniform vec3 uSunC, uSkyC; void main() { vec4 c = texture2D(map, vU); if (c.a * uShow < .01) discard; vec3 al = pow(c.rgb, vec3(2.2)); float n = texture2D(uNoise, vU * vec2(1.1, 1.6) + vec2(uLit.z * .01, -uLit.z * .035)).r; ${fragment} }`,
    }));
    mesh.renderOrder = order;
    mesh.visible = false;
    root.add(mesh);
    return { mesh, map, show: uShow };
  };
  // He comes out of the smoke in patches, and what is there of him is solid: he hides the sky, the smoke and the fires behind him, which are drawn later.
  const king = card('king_mask', 1.95, 4.2, 'if (c.a < .4 || uShow < .999 && uShow * 1.25 < n * .8 + .35 * vU.y) discard; gl_FragColor = vec4(al * (vec3(1., .55, .24) * .14 + uSunC * .20 + uSkyC * .55), 1.);', true);
  const LORD = { z: -19, y: 2.2, high: 15.5 };
  // only a shape in the smoke at first, then the fire deep in the cracks, and last the eyes
  const lord = card('lord', LORD.high, 9.8, `float ember = smoothstep(.10, .45, c.r - max(c.g, c.b) * 1.5) * smoothstep(.45, .20, c.g), eye = smoothstep(.70, .90, c.r) * smoothstep(.50, .70, c.g) * smoothstep(.10, .04, abs(vU.y - .72));
    vec3 x = al * (vec3(.9, .35, .13) * .10 + uSunC * .06) + vec3(1., .26, .05) * ember * (.35 + .5 * n) * smoothstep(.45, 1., uShow) * 1.6 + vec3(1., .52, .16) * eye * smoothstep(.6, 1., uShow) * 5.; float rise = smoothstep(.10, .40, vU.y);
    gl_FragColor = vec4(x, c.a * smoothstep(n * .7, n * .7 + .3, uShow * 1.3) * mix(.35, 1., rise));`);
  const kingWears = mask => { king.map.value = painted[mask ? 'king_mask' : 'king']; };

  let s;
  const fresh = () => ({
    began: -1, step: 'wait', wave: 0,      // wait, first, second, great, water, wounded, king, lord, falls
    time: 0, stepTime: 0, left: 0, next: null, hurts: 0, rest: 0, stuck: 0, taught: new Set(), film: false, wipes: 0, burst: 0,
    helped: {}, riding: -1, rides: 0, charging: -1,
    sage: false, asked: false, holding: false, held: 0, wet: 0, tries: 0, pause: 0, slow: 1, met: 0,
    flood: -1, washed: 0, toWashed: 0, passed: false, soaked: false, water: 0,
    led: 0, ledTo: null, kingAt: 0, kingShow: 0, lordShow: 0, opening: 0, fallen: 0, white: 0, fire: 1, drops: 0, ended: false,
  });
  const quiet = () => { s.stuck = 0; };
  const go = step => { s.step = step; s.stepTime = 0; quiet(); };
  const lead = (x, y, z, seconds, pull = 1.3) => { s.led = seconds; s.ledTo = { x, y, z, pull }; };

  // drums for a great moment: the march steps back for them
  function burst(gain = .95) {
    sound.mood({ war_march: BEHIND }, .08);
    sound.play(BURSTS[s.fell = ((s.fell ?? -1) + 1) % BURSTS.length], gain, 0, undefined, sound.music);
    s.burst = 2.2;
  }
  const march = (level, seconds) => { s.march = level; s.burst = 0; sound.mood({ war_march: level }, seconds); };

  // ---------- being hurt ----------
  function struck(weight) {
    if (s.film || s.wiping) return;
    s.hurts += 1;
    s.rest = 0;
    player.shake = 1 + .5 * (weight - 1);
    hud.buzz(60);
    hud.hurt(Math.min(1, .55 + .15 * s.hurts));
    sound.play('demon_hurt', .5);
    if (s.hurts >= MOST) wipe();
  }
  // the storyteller has got it wrong; the wave begins again
  function wipe() {
    s.wiping = true;
    later(.35, () => {
      s.wipes++;
      director.forget();
      const step = s.step === 'first' || s.step === 'second' ? s.step : 'great';
      ctx.wipe(() => {
        const { x, z } = { x: W.START[0], z: W.START[1] };
        player.stand(x, z, W.floorAt(x, z), .02, .05);
        clearField();
        Object.assign(s, { hurts: 0, rest: 0, wiping: false, drops: .9, washed: 0, toWashed: 0, wet: 0, flood: -1, canAsk: false });
        surge.mesh.visible = false;
        smoke.calm();
        if (step === 'great') s.sage = true; // whoever has been beaten by him once need not find out again
        march(MARCH, 2);
        startWave(step, 3.6);
      });
      sound.play('splash', .8);
      hud.hurt(0);
      director.sayNow('s6k');
    });
  }
  function clearField() {
    bow.begin();
    demons.forEach(d => d.vanish());
    giant.vanish();
    monkey.vanish();
    elephant.vanish();
    Object.assign(s, { riding: -1, charging: -1, next: null, asked: false, holding: false, held: 0, slow: 1, pause: 0 });
    ring.mesh.visible = false;
    bow.take(true);
    hud.onlyAction(true);
  }

  // ---------- the waves ----------
  function send(i, [x, z], delay) {
    s.left++;
    later(delay, () => {
      demons[i].come(x, W.floorAt(x, z), z, Math.atan2(player.x - x, player.z - z));
      sound.play('demon_growl', .7, 0, undefined, undefined, side(x, z));
    });
  }
  const side = (x, z) => { const a = Math.atan2(-(x - player.x), -(z - player.z)) - player.yaw; return -Math.sin(a) * Math.min(.8, near(x, z) / 5); };
  function startWave(step, delay = 0) {
    go(step);
    s.left = 0;
    if (step === 'first') { send(0, EAST, delay + .2); send(1, WEST, delay + 5.5); }
    if (step === 'second') {
      send(0, EAST, delay + .2);
      send(1, SOUTH, delay + 5.0); // this one comes from behind
      if (hasDone('parrotFed')) later(delay + 5.3, () => { parrot.flyTo(clamp(player.x + 1.2, -9, 9), 2.4, clamp(player.z + 1.4, -6, 7.6), 0, () => { parrot.chatter(1); parrot.flyTo(...PERCH, 0); }); director.sayNow('s6c'); s.helped.parrot = true; });
    }
    if (step === 'great') {
      later(delay + .4, () => { giant.come([-13.6, -10.6], [-5.4, -4.6]); sound.play('conch', .5); lead(-11, 2.6, -8, 2.6); });
      s.wasted = 0;
      if (s.sage) later(delay + 6, openAsking); // he knows already what helps
    }
  }
  function waves(dt) {
    if (s.step === 'wait' && s.began >= 0 && s.stepTime > 4.6) startWave('first');
    if ((s.step === 'first' || s.step === 'second') && s.left <= 0 && s.stepTime > 2) {
      if (!s.next) { s.next = s.stepTime + (s.step === 'first' ? 2.6 : 3.4); return; }
      if (s.stepTime < s.next) return;
      s.next = null;
      startWave(s.step === 'first' ? 'second' : 'great');
    }
  }

  // ---------- friends who come back ----------
  function friends(dt) {
    // the monkey drops from the wall and pulls one of them by the horns
    if (hasDone('monkeyKind') && !s.helped.monkey && s.step === 'first' && demons[1].state === 'comes' && s.riding < 0) {
      const { x, z } = demons[1].at;
      if (z > -7 && near(x, z) < 8.5) {
        s.helped.monkey = true;
        s.riding = 1;
        s.rides = 0;
        monkey.appear(x < 0 ? -5.6 : 5.6, W.WALL.high, W.WALL.z + .1);
        demons[1].hold(HOLDS + 1.1);
        const h = demons[1].head;
        monkey.hop([[lerp(monkey.at.x, h.x, .5), 3.2, lerp(monkey.at.z, h.z, .5)], [h.x, h.y + .10, h.z]], () => { s.rides = .001; monkey.chatter(); }, 1.5);
      }
    }
    if (s.riding >= 0 && s.rides > 0) {
      const d = demons[s.riding], h = d.head;
      s.rides += dt;
      if (d.state === 'held' && s.rides < HOLDS) { monkey.at.set(h.x, h.y + .12, h.z); if (Math.random() < dt * .8) monkey.chatter(); }
      else { s.riding = -1; s.rides = 0; const out = h.x < 0 ? -1 : 1; monkey.go([[h.x + out * 1.6, W.FLOOR, h.z - .8], [out * 6.5, W.FLOOR, -7.4], [out * 7.4, 3.0, W.WALL.z + .3], [out * 7.4, W.WALL.high, W.WALL.z], [out * 7.4, .5, W.WALL.z - 2.4]], () => monkey.vanish(), 1.6); }
    }
    // the elephant runs right through one of them
    if (hasDone('elephantClean') && !s.helped.elephant && s.step === 'second' && demons[0].state === 'comes' && demons[0].at.z > -5.6 && s.charging < 0) {
      s.helped.elephant = true;
      s.charging = 0;
      elephant.appear(-15.4, W.floorAt(-15.4, demons[0].at.z), demons[0].at.z + .6, Math.PI / 2);
      elephant.rejoice(6);
      sound.play('trumpet', .9, 0, undefined, undefined, side(-13, demons[0].at.z));
      lead(-9, 1.2, demons[0].at.z, 1.2, .9);
    }
    if (s.charging >= 0) {
      const d = demons[s.charging], through = d.state === 'thrown' || d.state === 'breaks' || d.state === 'gone' || d.state === 'fall';
      if (!through) { elephant.runTo(d.at.x, d.at.z, 5.2); if (Math.hypot(d.at.x - elephant.at.x, d.at.z - elephant.at.z) < 1.5) { d.knock(d.at.x - elephant.at.x, d.at.z - elephant.at.z); sound.play('demon_slam', .8); player.shake = Math.max(player.shake, .4);  } }
      else if (Math.abs(elephant.at.x) > 15 || (elephant.at.x > 0 && Math.abs(elephant.at.z) > 11)) { elephant.vanish(); s.charging = -1; }
      else elephant.runTo(16.5, clamp(elephant.at.z, -5.5, 6), 5.2);
    }
  }

  // ---------- the great demon ----------
  giant.onStep = loud => { player.shake = Math.max(player.shake, .13 * loud); };
  giant.onStrike = hit => {
    smoke.burst(giant.at.x + Math.sin(giant.group.children[0].rotation.y) * 1.2, .2, giant.at.z + Math.cos(giant.group.children[0].rotation.y) * 1.2, 1.5, 1);
    player.shake = Math.max(player.shake, .5);
    if (hit) struck(1.6);
  };
  giant.onBurn = () => {
    s.wasted++;
    sound.play('arrow_burns', .85);
    if (s.wasted === 1 && !s.taught.has('s6d')) { s.taught.add('s6d'); speak('s6d', .8); }
  };
  giant.onHurt = () => { burst(.8); hud.buzz(40); };
  giant.onKneel = () => { march(0, 1.5); sound.play('giant_roar', .6); hud.buzz(80); };
  giant.onBreak = () => bow.drop(giant.target);
  giant.onGone = () => theKing();
  function great() {
    if (s.step !== 'great' || giant.state === 'gone' || giant.state === 'enters') return;
    if (!s.sage && (s.wasted >= WASTED || s.stepTime > WAITS + 5)) { s.sage = true; director.forget('s6d'); speak('s6e', .9); later(4.2, openAsking); }
  }
  function openAsking() {
    if (s.step !== 'great' || s.asked) return;
    s.askedAt = s.time;
    hud.onlyAction(false);
    hud.setVoice('Ask', true);
    hud.openVoice(true);
    s.canAsk = true;
  }
  function command() {
    if (s.began < 0 || s.film) return;
    if (s.step !== 'great' || !s.canAsk || s.asked) return;
    s.asked = true;
    s.pause = 1.1;
    hud.openVoice(false);
    hud.onlyAction(true);
    director.forget();
    director.sayNow('s6f');
    bow.take(false);
    later(1.0, () => { hud.hint(phone ? 'Hold still and breathe in' : 'Stand still and hold E', 7); });
  }

  // ---------- the breath ----------
  const breath = things.add({
    at: [0, 0, 0], size: 2, mark: [0, -60, 0], word: 'Breathe in', icon: 'wind', hold: 1e7,
    ready() { const d = things.looking; breath.at[0] = eye.x + d.x; breath.at[1] = eye.y + d.y; breath.at[2] = eye.z + d.z; return s.step === 'great' && s.asked && s.pause <= 0; },
    use() {},
  });
  const enough = () => NEARLY + EASIER * s.tries;
  function breathe(dt) {
    s.pause = Math.max(0, s.pause - dt);
    const asks = s.step === 'great' && s.asked, holds = asks && things.working === breath;
    s.slow += ((holds ? .30 : 1) - s.slow) * (1 - Math.exp(-dt * 6)); // everything waits for this breath
    if (holds) {
      if (!s.holding) { s.holding = true; s.held = 0; s.voice = sound.play('inhale', .7); hud.hideHint(); }
      s.held += dt;
      if (s.held > .7 && !s.taught.has('meet')) { s.taught.add('meet'); hud.hint('Let go when they meet', 3); }
      if (Math.hypot(player.vx, player.vz) > .45 && s.held > .35) misfire();
      else if (s.held > BREATH + enough() + .12) misfire();
    } else if (s.holding) {
      s.holding = false;
      s.voice?.volume.gain.setTargetAtTime(0, sound.context.currentTime, .1);
      if (Math.abs(s.held - BREATH) <= enough()) flood(); else if (s.held > .35) misfire(); else s.held = 0;
    }
    if (asks) breath.done = holds ? Math.min(.999, s.held / BREATH) : 0; // never 1, or `things` would let go for him
    const strength = asks && s.pause <= 0 ? holds ? 1 : .42 : 0, now = ring.strength.value += (strength - ring.strength.value) * (1 - Math.exp(-dt * 7));
    s.met = Math.max(0, s.met - dt * 1.4);
    ring.met.value = s.met;
    ring.mesh.visible = now > .01 || s.met > 0;
    ring.open.value = holds ? 1 - s.held / BREATH : 1;
    if (ring.mesh.visible) { ring.mesh.position.set(0, 0, -1).applyMatrix4(camera.matrixWorld); ring.mesh.quaternion.copy(camera.quaternion); }
  }
  // a pot's worth of water, and all of it on his own head
  function misfire() {
    s.holding = false;
    s.held = 0;
    s.tries++;
    s.pause = 2;
    s.drops = 1;
    things.working = null;
    s.voice?.volume.gain.setTargetAtTime(0, sound.context.currentTime, .1);
    sound.play('pour', .8);
    later(.12, () => sound.play('splash', 1));
    player.shake = Math.max(player.shake, .8);
    hud.buzz(50);
    if (!s.taught.has('s6g')) { s.taught.add('s6g'); speak('s6g', .9); } else if (s.tries > 1) later(1.4, () => hud.hint('Let go when the rings meet', 5));
  }
  function flood() {
    go('water');
    s.flood = 0;
    s.met = 1;
    s.passed = s.soaked = false;
    hud.hideHint();
    sound.play('wave', 1);
    sound.play('glow', .4);
    lead(giant.at.x, 2.4, giant.at.z, 3.2, 1.6);
  }
  function runWater(dt) {
    if (s.flood >= 0) {
      s.flood += dt;
      const k = s.flood / ROAD[2], z = lerp(ROAD[0], ROAD[1], k), power = smooth(0, .16, k) * (1 - smooth(.86, 1.12, k));
      surge.mesh.visible = k < 1.12;
      surge.at.value = z;
      surge.power.value = power;
      surge.time.value = s.flood;
      if (!s.passed && z < player.z + .4) { s.passed = true; s.drops = 1; s.water = 1; player.shake = calm ? 0 : .7; hud.buzz(80); }
      if (!s.soaked && z < giant.at.z + 1.2) {
        s.soaked = true;
        s.toWashed = 1;
        giant.soak();
        smoke.burst(giant.at.x, .8, giant.at.z, 3.4);
        sound.play('steam', 1);
        burst();
        march(MARCH * .8, 3);
        later(1.6, () => { bow.take(true); go('wounded'); });
      }
      if (k > 1.15) { s.flood = -1; surge.mesh.visible = false; }
    }
    s.washed += (s.toWashed - s.washed) * (1 - Math.exp(-dt * 1.6));
    s.wet += (Math.min(1, s.toWashed) - s.wet) * (1 - Math.exp(-dt * (s.toWashed ? 3 : 9)));
    s.drops = Math.max(0, s.drops - dt * .26);
    s.water = Math.max(0, s.water - dt * 1.3);
  }

  // ---------- the end, which cannot be won ----------
  function theKing() {
    go('king');
    bow.empties();
    sound.mood({ battle: .10, war_march: 0 }, 3);
    s.kingFrom = [-9.6, -4.4];
    s.kingTo = [clamp(player.x - 2.4, -5.5, 2.5), clamp(player.z - 4.2, -6.2, 1.5)];
    kingWears(true);
    later(1.6, () => { king.mesh.visible = true; s.kingAt = .001; lead(s.kingTo[0], 1.5, s.kingTo[1], 4.6, 1.0); });
    later(5.6, () => { kingWears(false); sound.play('stick', .5); });
    later(6.4, () => director.sayNow('s6h'));
    later(10.2, theLord);
  }
  function theLord() {
    go('lord');
    lord.mesh.visible = true;
    sound.play('giant_step', 1);
    lead(0, 11.2, LORD.z, 5.2, 1.5);
    later(1.1, () => sound.play('giant_step', 1));
    later(2.2, () => { burst(1); });
    later(4.6, () => director.sayNow('s6i'));
    later(7.0, () => { s.lastAt = s.time; });
  }
  function theFall() {
    s.film = true;
    go('falls');
    const from = { yaw: player.yaw, pitch: player.pitch }, { x, y, z } = eye, yaw = Math.atan2(x - 0, z - W.GATE.z), pitch = Math.atan2(2.6 - y, Math.hypot(x, z - W.GATE.z));
    sound.play('gate_falls', 1);
    burst(1);
    let spoken = false;
    ctx.film(t => {
      const k = smooth(0, .8, t), jolt = calm ? 0 : .025 * Math.exp(-Math.max(0, t - .55) * 3) * (t > .55 ? 1 : 0);
      camera.position.set(x, y, z);
      camera.rotation.set(lerp(from.pitch, pitch, k) + jolt * Math.sin(t * 61), from.yaw + Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw)) * k + jolt * Math.sin(t * 47), 0, 'YXZ');
      s.fallen = smooth(.15, .95, t) ** 1.7;
      s.white = smooth(.7, 3.2, t);
      if (t > .9 && !s.crashed) { s.crashed = true; player.shake = 1; smoke.burst(0, .3, -6.4, 3.2, 1); }
      if (t > 1.6 && !s.hushed) { s.hushed = true; sound.only({}, 2.6); }
      if (t > 3.4 && !spoken) { spoken = true; director.sayNow('s6j'); }
      return t > 8.2;
    });
  }
  const pivot = new THREE.Matrix4(), tilt = new THREE.Matrix4();
  function moveDoors() {
    if (s.doors === s.fallen) return;
    s.doors = s.fallen;
    doors.forEach((door, i) => { // they are thrown inwards and fall flat, one a little before the other
      const k = clamp(s.fallen * 1.25 - i * .18, 0, 1);
      pivot.makeTranslation(0, .12 * Math.sin(k * Math.PI), W.GATE.z + 2.0 * k).multiply(tilt.makeRotationX(k * 1.49)).multiply(tilt.makeTranslation(0, 0, -W.GATE.z));
      door.setMatrixAt(0, pivot);
      door.instanceMatrix.needsUpdate = true;
    });
  }
  function ending(dt) {
    if (s.kingAt > 0) {
      s.kingAt += dt;
      const k = smooth(0, 3.0, s.kingAt), walks = k < 1 ? 1 : 0, x = lerp(s.kingFrom[0], s.kingTo[0], k), z = lerp(s.kingFrom[1], s.kingTo[1], k), step = Math.sin(s.kingAt * 6.4);
      s.kingShow = Math.min(1, s.kingAt / 1.6);
      king.show.value = s.kingShow;
      king.mesh.position.set(x, W.FLOOR + walks * Math.abs(step) * .03, z);
      king.mesh.rotation.set(0, Math.atan2(player.x - x, player.z - z), walks * .035 * step + .006 * Math.sin(s.kingAt * 1.7));
    }
    const open = s.step === 'lord' || s.step === 'falls' ? 1 : 0;
    s.opening += (open - s.opening) * (1 - Math.exp(-dt * .9));
    s.lordShow += ((open && s.stepTime > .4 ? 1 : 0) - s.lordShow) * (1 - Math.exp(-dt * .55));
    lord.show.value = s.lordShow;
    if (lord.mesh.visible) { lord.mesh.position.set(0, LORD.y + .10 * Math.sin(s.time * .5) - 2.2 * (1 - smooth(0, .8, s.lordShow)), LORD.z); }
    if (s.lastAt !== undefined && s.step === 'lord' && (s.time > s.lastAt + LAST || bow.state.tries > 2)) theFall();
  }

  // ---------- help ----------
  function help(dt) {
    if (s.film) return;
    s.stuck += dt;
    if (s.canAsk && !s.asked && s.step === 'great' && s.time - s.askedAt > 7 && !s.taught.has('ask')) { s.taught.add('ask'); hud.hint(phone ? 'Press Ask' : 'Q to ask', 8); }
    s.rest += dt;
    if (s.rest > REST) s.hurts = 0;
  }

  function arrange() {
    s = fresh();
    director.restart();
    clearField();
    parrot.sitAt(...(hasDone('parrotFed') ? PERCH : [0, -60, 0]), .8);
    parrot.group.visible = hasDone('parrotFed');
    player.shoes = null;
    player.pace = player.ease = 1;
    input.turnsOnly = false;
    surge.mesh.visible = king.mesh.visible = lord.mesh.visible = ring.mesh.visible = false;
    ring.strength.value = 0;
    smoke.calm();
    hud.openVoice(false);
    hud.onlyAction(false);
    moveDoors();
    smoke.opening.value = 0;
  }

  const eyes = { yaw: 0, pitch: 0, pull: 1 }, look = { washed: 0, white: 0, fire: 1, exposure: 1, drops: 0 };
  const api = {
    bow, demons, giant, friends: { parrot, monkey, elephant },
    get look() { look.washed = s.washed; look.white = s.white; look.fire = s.fire; look.drops = s.drops; look.exposure = 1 - .25 * s.water; return look; },
    get wet() { return s.wet; },
    get state() { return s; },
    pixels(height) { for (const d of demons) d.pixels.value = height; giant.pixels = height; },
    begin() {
      arrange();
      s.began = 0;
      hud.onlyAction(true);
      sound.fadeOut('war_drums', 5);
      march(MARCH, 4);
      sound.mood({ battle: .30 }, 2);
      later(1.7, () => director.sayNow('s6b'));
    },
    command,
    lessons: () => [
      { text: phone ? 'Hold to draw' : 'Hold the mouse button to draw', done: () => bow.state.shots > 0 || bow.state.full },
      { text: phone ? 'Slide the same thumb to aim' : 'Move the mouse to aim', done: () => bow.state.shots > 0 },
      { text: 'Let go to shoot', done: () => bow.state.shots > 1 },
    ],
    guide() {
      if (s.led <= 0 || input.looking || Math.abs(input.turnYaw) > .002 || Math.abs(input.turnPitch) > .002 || bow.state.drawing) return null;
      const { x, y, z, pull } = s.ledTo, dx = x - eye.x, dz = z - eye.z;
      return Object.assign(eyes, { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - eye.y, Math.hypot(dx, dz)), pull });
    },
    update(dt) {
      camera.updateMatrixWorld();
      s.time += dt;
      s.stepTime += dt;
      s.led = Math.max(0, s.led - dt);
      if (s.burst > 0 && (s.burst -= dt) <= 0) sound.mood({ war_march: s.march }, 1.6);
      director.update(dt);
      waves(dt);
      friends(dt);
      great();
      breathe(dt);
      runWater(dt);
      const slowly = dt * s.slow;
      for (const d of demons) d.update(slowly, player, W.floorAt);
      giant.update(dt, player, s.slow);
      parrot.update(dt, eye);
      monkey.update(dt, eye);
      elephant.update(dt, eye, W.floorAt);
      ending(dt);
      moveDoors();
      smoke.opening.value = s.opening;
      smoke.update(dt);
      if (!s.film) bow.update(dt);
      help(dt);
    },
    idle(dt) { smoke.update(dt); parrot.update(dt, eye); },
    reset() { arrange(); },
    leave() {
      bow.leave();
      player.pace = player.ease = 1;
      ['demon_small', 'demon_big', ...Object.keys(FRIENDS)].forEach(unloadModel);
    },
    // for test pictures
    pretend(name) {
      arrange();
      bow.take(false);
      s.pretends = name;
      const show = (d, x, z, turn, clip, moment, flare) => { d.come(x, W.FLOOR, z, turn); d.pose(clip, moment, flare); };
      if (name === 'fight') { bow.take(true); show(demons[0], 1.7, .2, -.3, 'run', .2, 0); show(demons[1], -2.6, -2.8, .5, 'attack', .75, 1); }
      if (name === 'giant' || name === 'ring') { giant.come([-1.4, -2.6], [0, 9]); giant.stand(-1.4, -2.8, .3); giant.pose(name === 'ring' ? 'walk_heavy' : 'stomp', name === 'ring' ? .5 : .58); }
      if (name === 'ring') { ring.mesh.visible = true; ring.strength.value = 1; ring.open.value = .35; }
      if (name === 'wave') { giant.come([-1.4, -2.6], [0, 9]); giant.stand(-1.2, -4.2, .3); giant.pose('breathe', 1); surge.mesh.visible = true; surge.at.value = -1.8; surge.power.value = 1; surge.time.value = 1.3; }
      if (name === 'washed') { s.washed = s.toWashed = s.wet = 1; bow.take(true); giant.come([-1.4, -2.6], [0, 9], false); giant.stand(-1.2, -3.2, .3); giant.pose('hit', .2, 0); }
      if (name === 'king' || name === 'lord' || name === 'falls') {
        s.washed = s.toWashed = s.wet = 1;
        bow.take(true);
        bow.empties();
        king.mesh.visible = true;
        kingWears(false);
        s.kingAt = 9; s.kingFrom = [-9, -4]; s.kingTo = [-1.5, .2];
        player.x = .4; player.z = 5.4;
        if (name !== 'king') { lord.mesh.visible = true; s.step = 'lord'; s.stepTime = 9; s.lordShow = s.opening = 1; }
        if (name === 'falls') { s.fallen = .7; s.white = .35; }
        ending(0);
        king.show.value = 1;
        smoke.opening.value = s.opening;
        moveDoors();
      }
      camera.updateMatrixWorld();
    },
    pose() { bow.pose(0); if (ring.mesh.visible) { ring.mesh.position.set(0, 0, -1).applyMatrix4(camera.matrixWorld); ring.mesh.quaternion.copy(camera.quaternion); } },
  };
  arrange();
  return api;
}
