// Scene 2, "The river": everything that happens between the first step of the morning and the way back (GAMEPLAY.md, section 4).
// The deer shows him the way. A baby elephant wants a bath, a monkey wants his turban, and somebody behind the waterfall has three questions.
// Only the pond has to happen. The rest is there for whoever stops for it, and is quietly remembered.
import * as THREE from 'three';
import * as W from './river.world.js';
import { clamp, smooth, makeTuft } from '../world.js';
import { aimAt } from '../player.js';
import { voicesOf, doDeed, hasDone } from '../story.js';
import { LINES as SCRIPT } from '../lines.js';
import { dress } from '../engine/materials.js';
import { makeJet, makeSwarm } from '../engine/effects.js';
import { belong } from '../lit.js';
import { createProps } from '../props.js';
import { createDirector } from '../director.js';
import { createParrot, createMonkey, createDeer, createElephant } from '../creatures.js';
import { loadShape, unloadModel } from '../models.js';
import { createTouch, createGrip, stepUp, WORKING_HAND } from '../hands.js';
import { createWind, LEAVES } from '../wind.js';
import { createHelp } from '../help.js';
import { createCallers } from '../callers.js';
import { createTale } from './river.tale.js';

const LINES = ['s1c', 's1d', 's1e', 's1f', 's1g', ...Object.keys(SCRIPT).filter(id => id.startsWith('s2'))];
const FROG = ['s1c', 's1d', 's1e', 's1f', 's2r', 's2s', 's2t', 's2u', 's2y']; // what he can also say as a frog, see tools/voices.mjs
export const MORNING_SOUNDS = [
  'flute_river', 'bell', 'drink', 'rustle', 'wings', 'squawk', 'monkey', 'stick', 'koel', 'peacock', 'frog', 'robin', 'bulbul',
  'trumpet', 'purr', 'spray', 'fill', 'pour', 'scrub', 'snatch', 'glow', 'splash', 'bite', 'croak', 'gust', ...voicesOf(LINES), ...voicesOf(FROG).map(name => name + '_frog'),
];
// How each model has to be turned and moved to stand on its feet and look along +z. Read off the models themselves.
const MODELS = {
  parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 },
  parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 },
  monkey_sit: { bright: 1.5, metal: 0 },
  monkey_run: { turn: -Math.PI / 2, bright: 1.5, metal: 0 },
  deer: { foot: [-.05, 0, -.10], bright: 1.6, metal: 0 },
  elephant: { turn: .785, bright: .52, metal: 0 },
  pot: { bright: .8, metal: 0 }, turban: { turn: -Math.PI / 2, bright: .9, metal: 0 }, mango: { bright: 1.0, metal: 0 }, yaksha_stone: { turn: -Math.PI / 2, bright: .55, metal: 0, dull: true },
};
export const MORNING_MODELS = [...Object.keys(MODELS), WORKING_HAND];
// Joints in metres, for createDeer and createElephant.
const DEER = { mid: 0, fore: .27, hind: -.26, hip: .50, belly: .36, knee: .23, tail: -.40, swing: .46, pace: .80 };
const ELEPHANT = {
  mid: -.035, fore: .21, hind: -.55, hip: .62, belly: .46, knee: .24, swing: .34, pace: .82, trunk: [.025, .66, .74, .64], ear: .20, neck: .40,
  mud: [[.235, .80, -.16], [-.03, 1.13, .60], [.13, .92, -.60], [-.03, 1.23, -.10], [-.30, .80, -.14]], // side, forehead, rump, back, far side
};
const REPEAT = 60;                       // seconds before he may say the same order again
const NEAR = 8, FAR = 12;                     // the deer walks on when he is closer than this, in metres along the way, and stops when he is further
const LOOKS_AWAY = 50, SPRAYS = 3;            // degrees; and how often the elephant plays her joke
const POT = 2;                                // patches of mud that one pot of water softens
const BY_HER = .50, BY_RIVER = .42, OVER_HER = .92; // how near he steps, in metres: to the mud that he rubs, to the water, and to the middle of her back
const PATIENCE = 8;                           // seconds beside the pond without drinking that count as manners
const CROAKS = 120;                           // seconds that he speaks like a frog

// The three questions: the line that asks, and the answers with their lines. `also` is what the Yaksha adds.
const QUESTIONS = [
  { ask: 's2k', answers: [{ id: 's2ka', right: true }, { id: 's2kb' }, { id: 's2kc', right: true, also: 's2n' }] },
  { ask: 's2l', answers: [{ id: 's2lb' }, { id: 's2la', right: true }, { id: 's2lc' }] },
  { ask: 's2m', answers: [{ id: 's2mb' }, { id: 's2mc' }, { id: 's2ma', right: true, also: 's2o' }] },
];
const said = id => SCRIPT[id].text.replace(/\.$/, '');
const deg = Math.PI / 180;

export async function createMorning(ctx, { root, tex, blocks }) {
  const { engine, player, things, sound, say, hud, input, phone, calm } = ctx, { U, camera } = engine;
  const eye = camera.position, drops = ctx.pipeline.look.drops;
  const ground = (x, z) => W.groundH(x, z);
  const near = (x, z) => Math.hypot(x - player.x, z - player.z);

  // ---------- things and animals ----------
  const { copies, body, beforeEyes, glide, pickUp, ...props } = createProps({ engine, root });
  const [grass] = copies(makeTuft(31), dress(engine, 'leaf', { map: tex.grass, soft: true, loose: true, tint: [1.5, 1.35, .9] }), 1, 4); // what he scrubs with
  const shapes = Object.fromEntries(await Promise.all(Object.entries(MODELS).map(async ([name, how]) => [name, await loadShape(name, how)])));
  const touch = await createTouch(engine, root); // his hands on the elephant
  const parrot = createParrot(engine, { sit: shapes.parrot_sit, fly: shapes.parrot_fly, sound });
  const monkey = createMonkey(engine, { sit: shapes.monkey_sit, run: shapes.monkey_run, hat: shapes.turban.clone(), sound, floorAt: ground });
  const deer = createDeer(engine, { stand: shapes.deer, shape: DEER });
  const elephant = createElephant(engine, { stand: shapes.elephant, shape: ELEPHANT, sound });
  root.add(parrot.group, monkey.group, deer.group, elephant.group);
  const pot = body(shapes.pot, .24), turban = body(shapes.turban, .16), mangoes = [body(shapes.mango, .06), body(shapes.mango.clone(), .06)], stone = body(shapes.yaksha_stone, .8);
  // The heaps of golden mangoes, and the low branch they have fallen from. `mangoes` are the two on top: he can take them; all the others stay.
  const RIPE = [2.1, 1.42, .50];
  for (const { object } of mangoes) object.traverse(o => o.isMesh && o.material.color.multiply(new THREE.Color(...RIPE)));
  const lies = (() => { const e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), v = new THREE.Vector3(); return (k, i, out) => { const [x, z] = W.MANGOES[k], [ax, az, up, turn, lean, roll] = W.HEAPS[k][i], size = 1.12; q.setFromEuler(e.set(lean, turn, roll)); v.set(0, .065 * size, 0).applyQuaternion(q); return out(x + ax - v.x, ground(x + ax, z + az) + .040 + up - v.y, z + az - v.z, turn, lean, roll, size, q); }; })(); // k: which heap, i: which of its fruit
  const onTop = (item, k) => lies(k, W.HEAPS[k].length - 1, (x, y, z, turn, lean, roll, size) => item.put(x, y, z, turn, lean, roll, size, false));
  {
    const bough = W.makeMangoBranch(), [hx, hz] = W.MANGOES[1], [wood] = copies(bough.wood, dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1], tint: [1.05, .98, .84], dry: 1 }), 1, 2), [leaf] = copies(bough.leaf, dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, tree: true, tall: .3, wind: .05, tint: [.92, .96, .72] }), 1, 3);
    for (const p of [wood, leaf]) p.put(hx, 0, hz);
    const places = [], m = new THREE.Matrix4(), one = new THREE.Vector3();
    W.HEAPS.forEach((heap, k) => heap.slice(0, -1).forEach((_, i) => lies(k, i, (x, y, z, turn, lean, roll, size, q) => places.push(m.compose(new THREE.Vector3(x, y, z), q, one.setScalar(size)).clone()))));
    for (const [x, y, z, a] of bough.hangs) places.push(new THREE.Matrix4().makeRotationY(a).setPosition(hx + x, y, hz + z));
    const all = new THREE.Group();
    mangoes[0].object.traverse(o => { if (!o.isMesh) return; const mesh = new THREE.InstancedMesh(o.geometry, o.material, places.length); places.forEach((p, i) => mesh.setMatrixAt(i, p)); all.add(mesh); });
    root.add(all);
    belong(all, U, { radius: .01 });
    all.traverse(o => { o.frustumCulled = false; }); // its one box would stand around the origin
  }
  const [twig] = copies(W.makeTwig(), dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, loose: true, tint: [1.1, 1.15, .8] }), 1, 3); // the leaves on the monkey's branch
  const jet = makeJet(engine), swarm = makeSwarm(engine), wallow = makeWallow();
  root.add(jet.dots, swarm.dots, wallow);
  const bulk = [[0, 0, .46], [0, 0, .46]]; // she is long: two round things to walk around
  blocks.push(...bulk);

  // the mud she has been rolling in
  function makeWallow() {
    const disc = new THREE.CircleGeometry(1.75, 40, 0, Math.PI * 2), p = disc.attributes.position, [cx, cz] = W.ELEPHANT;
    for (let i = 0; i < p.count; i++) { const x = cx - .1 + p.getX(i), z = cz + p.getY(i) * .85; p.setXYZ(i, x, ground(x, z) + .022, z); }
    const mesh = new THREE.Mesh(disc, new THREE.ShaderMaterial({
      name: 'mud', transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { ...U, uMiddle: { value: new THREE.Vector2(cx - .1, cz) } },
      vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vW; uniform vec2 uMiddle; uniform sampler2D uNoise; uniform vec3 uSunC, uSkyC, uSunD; uniform highp sampler2DShadow uShadow; uniform mat4 uShadowM;
        void main() {
          vec2 q = (vW.xz - uMiddle) / vec2(1.7, 1.45); float a = texture2D(uNoise, vW.xz * .13).r, b = texture2D(uNoise, vW.xz * .57).g, c = texture2D(uNoise, vW.xz * 1.9).b;
          float wet = smoothstep(1., .55, length(q) + (a - .5) * .7 + (b - .5) * .25); if (wet < .01) discard;
          vec2 slope = vec2(dFdx(b * .5 + c * .3), dFdy(b * .5 + c * .3)); vec3 V = normalize(cameraPosition - vW), N = normalize(vec3((b - .5) * .5, 1., (c - .5) * .5)); vec3 s = (uShadowM * vec4(vW, 1.)).xyz; float sun = texture(uShadow, vec3(s.xy, s.z - .001));
          float shine = pow(max(dot(N, normalize(V + uSunD)), 0.), 60.) * .5 * smoothstep(.45, .7, a + (b - .5) * .4);
          vec3 mud = mix(vec3(.026, .017, .010), vec3(.060, .041, .025), b * .5 + c * .5);
          gl_FragColor = vec4(mud * (uSkyC * .30 + uSunC * sun * .24) + uSunC * sun * shine * .10 + uSkyC * .035 * pow(1. - max(dot(N, V), 0.), 3.), wet * .92);
        }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 5.2; // after the ground
    return mesh;
  }

  // ---------- time and voices ----------
  let s;
  const wind = createWind(ctx, root, LEAVES, { floorAt: W.floorAt, solid: blocks.filter(b => !bulk.includes(b)) });
  const help = createHelp(ctx, { wind, mutter, ahead: parrotHelps });
  // Who calls until he has been seen. The monkey does it as well, but what he is up to stays his secret.
  const callers = createCallers(ctx, root, { floorAt: W.floorAt, solid: blocks.filter(b => !bulk.includes(b)), quiet: () => director.quiet && !director.expecting && !things.working && !hud.asking && !talking() && !elephant.spraying && !parrot.flying && !monkey.busy && !(bathing() && (s.fills || s.sprays)) });
  callers.add({ sound: 'squawk', at: () => parrot.at, up: .15, tall: .32, left: () => false, here: () => !parrot.flying && !talking(), shows: () => parrot.chatter(1.2) });
  const thief = callers.add({ sound: 'monkey', loud: 1.15, at: () => monkey.at, up: .25, tall: .55, here: () => s.turban === 'head' && !talking(), left: () => false, shows: () => monkey.jigs(1.4), moves: k => sprouts(k) });
  const calf = callers.add({ sound: 'trumpet', loud: 1.35, at: () => elephant.at, up: .7, tall: 1.2, leaves: false, here: () => !s.met && !talking(), left: () => s.along > W.AT.elephant + 4.5, keeps: () => !s.washed && !s.fills && !s.sprays, shows() { // a trunk full of muddy water, thrown over her own back
    elephant.flap();
    elephant.rejoice(1.6);
    later(.3, () => { if (elephant.spraying || s.jet === 'pot') return; elephant.trunkTip(jet.from); jet.to.set(elephant.at.x - .9 * Math.sin(elephant.turn), elephant.at.y + .9, elephant.at.z - .9 * Math.cos(elephant.turn)); s.jet = 'joy'; jet.start({ seconds: .7, air: .7, arc: 1.1, spread: .5, size: 1.6 }); });
    later(.7, () => sound.play('splash', .5));
  } });
  const sprouts = k => { const [x, y, z] = W.BRANCH, t = director.clock; twig.put(x, y - .06, z, .12 * k * Math.sin(t * 19), .16 * k * Math.sin(t * 23), .20 * k * Math.sin(t * 17), 1); };
  const director = createDirector({ say(id) {
    const seconds = say(id, s.frog > 0 ? id + '_frog' : id);
    if (id === 's1g' || id === 's2f') parrot.chatter(seconds);
    return seconds;
  } });
  const { later, speak, sayNow } = director;
  const fresh = () => ({
    began: -1, guided: null, best: 0, along: 0, taught: new Set(), film: false,
    said: new Map(), silent: 0, loud: 0,
    lead: 0, told: false, belled: false, deerGone: false,
    met: false, water: 0, soft: 0, fills: 0, sprays: 0, away: 0, lastSpray: -99, washed: false, stirred: 0, sway: 0, wet: 0,
    turban: 'head',                 // head, monkey (he wears it), laid (it lies there), back
    perch: -1, waits: 0, longs: 0, longing: 0, mango: -1, fed: false, copying: false, bowed: false, lastBow: -9,
    pond: 'far',                    // far, waiting, talking, answered, free
    waited: 0, drinks: 0, question: -1, right: 0, frog: 0, lights: false, farewell: false,
    flutes: 0, nextCall: 6, dripped: 0, roost: 0, saved: '', tale: {}, // tale: what story mode has done and asked so far
  });
  const quiet = () => help.done(); // the player got somewhere
  const above = (mark, at, up) => { mark[0] = at[0]; mark[1] = at[1] + up; mark[2] = at[2]; };
  const mudLeft = () => { let n = 0; for (const m of elephant.mud) if (m > .02) n++; return n; };
  const bathing = () => s.met && !s.washed && near(elephant.at.x, elephant.at.z) < 8.5;
  const talking = () => s.pond === 'talking' || s.pond === 'answered';
  const perchAt = i => { const [x, h, z] = W.PERCHES[i]; return [x, ground(x, z) + h, z]; };

  function arrange() { // everything where it is in the morning
    s = fresh();
    director.restart();
    props.stop();
    hud.endAsking();
    input.showMouse = false;
    help.reset();
    callers.reset();
    sprouts(0);
    grass.hide();
    pot.hide();
    turban.hide();
    mangoes.forEach(onTop);
    stone.put(W.STONE.x, ground(W.STONE.x, W.STONE.z) - .10, W.STONE.z, W.STONE.turn);
    parrot.sitAt(W.PARROT[0][0], ground(W.PARROT[0][0], W.PARROT[0][2]) + W.PARROT[0][1], W.PARROT[0][2], 1);
    monkey.vanish();
    monkey.appear(...W.BRANCH);
    monkey.watch();
    monkey.bow(0);
    monkey.stretch(0);
    const [dx, dz] = W.wayPoint(START_LEAD);
    deer.vanish();
    deer.appear(dx, ground(dx, dz), dz, .6);
    s.lead = START_LEAD;
    elephant.vanish();
    elephant.appear(W.ELEPHANT[0], ground(...W.ELEPHANT), W.ELEPHANT[1], .75);
    elephant.mud.fill(1);
    elephant.wet.value = 0;
    swarm.gone();
    jet.stop();
    drops.value = 0;
    player.shoes = 'bare';
    player.ease = 1;
    for (const thing of things.list) thing.done = 0;
  }
  const START_LEAD = 11.5;
  function begin() { arrange(); s.began = 0; if (ctx.at) goesOn(ctx.at === 'pond'); }
  // The two safe points: he goes on from the elephant ('tree'), and he comes to the pond ('pond'). They know whether she is clean (1) and whether
  // he has his turban back (2). As long as the monkey wears it, nothing is saved.
  function saves() {
    if (s.film || s.turban === 'monkey' || s.turban === 'laid') return;
    const at = s.pond !== 'far' ? 'pond' : (s.washed ? director.clock > s.washedAt + 6 : s.along > W.AT.elephant + 6.5) ? 'tree' : null;
    const bits = (s.washed ? 1 : 0) | (s.turban === 'back' ? 2 : 0);
    if (!at || at + bits === s.saved || (at === 'tree' && s.saved.startsWith('pond'))) return;
    s.saved = at + bits;
    ctx.safe(at, bits);
  }
  function goesOn(pond) {
    const clean = ctx.bits & 1, back = ctx.bits & 2, along = pond ? W.AT.pond - 2.2 : W.AT.elephant + (clean ? 1.2 : 6.5), [x, z] = W.wayPoint(along), [ax, az] = W.wayPoint(along + 6), floor = W.floorAt?.(x, z) ?? ground(x, z), look = aimAt({ x, y: floor + 1.62, z }, ax, floor + 1.3, az);
    player.stand(x, z, floor, look.yaw, look.pitch);
    player.used = true;
    Object.assign(s, { along, best: along, told: true, belled: true, flutes: 1, saved: ctx.at + ctx.bits });
    s.taught.add('hold').add('stones');
    if (clean) {
      const [ex, ez] = [4.4, 5.8]; // in the river, where she goes on playing
      Object.assign(s, { met: true, washed: true, washedAt: -99, sprays: SPRAYS, fills: 3 });
      elephant.vanish();
      elephant.appear(ex, ground(ex, ez), ez, -.6);
      elephant.mud.fill(0);
      elephant.wet.value = .55;
    }
    if (back) {
      Object.assign(s, { turban: 'back', gotIt: -99, perch: 1, bowed: true, copying: true, fed: hasDone('monkeyKind') });
      monkey.vanish();
      monkey.appear(...perchAt(1));
      monkey.watch();
    }
    deer.vanish();
    if (pond) { s.deerGone = true; return; }
    const lead = along + FAR, [dx, dz] = W.wayPoint(lead);
    deer.appear(dx, ground(dx, dz), dz, .6);
    s.lead = lead;
  }

  // ---------- giving orders ----------
  const looking = new THREE.Vector3(), spot = new THREE.Vector3();
  function angleTo(x, y, z) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, l = Math.hypot(dx, dy, dz) || 1;
    return Math.acos(clamp((dx * looking.x + dy * looking.y + dz * looking.z) / l, -1, 1)) / deg;
  }
  function whatHeLooksAt() { // the most direct first: [angle in degrees, line, what it is]
    const seen = [], add = (angle, id, what) => seen.push([angle, id, what]);
    if (deer.group.visible && near(deer.at.x, deer.at.z) < 22) add(angleTo(deer.at.x, deer.at.y + .6, deer.at.z) * .7, 's2r', 'deer');
    if (near(elephant.at.x, elephant.at.z) < 14) add(angleTo(elephant.at.x, elephant.at.y + .7, elephant.at.z) * .7, 's2s', 'elephant');
    if (near(monkey.at.x, monkey.at.z) < 12) add(angleTo(monkey.at.x, monkey.at.y + .25, monkey.at.z) * .7, 's2t', 'monkey');
    if (!parrot.flying && near(parrot.at.x, parrot.at.z) < 12) add(angleTo(parrot.at.x, parrot.at.y + .15, parrot.at.z) * .8, 's1f', 'parrot');
    const { FALL } = W, away = near(FALL.x, FALL.foot);
    if (away < 34) add(Math.min(angleTo(FALL.x, 1, FALL.foot), angleTo(FALL.x, 4.5, FALL.foot), angleTo(FALL.x, 7.5, FALL.z)), 's2u', 'fall');
    const down = looking.y < -.02 ? (W.waterY(eye.x, eye.z) - eye.y) / looking.y : 99, wx = eye.x + looking.x * down, wz = eye.z + looking.z * down;
    if (down < 24 && W.shore(wx, wz) < .3) add(3, 's1d', 'river');
    for (const [x, , z] of [W.PERCHES[0], W.PERCHES[2], W.PERCHES[4], [W.STONE.x, 0, W.STONE.z]]) if (near(x, z) < 9) add(angleTo(x, ground(x, z) + .5, z), 's1e', 'rock');
    add(looking.y > -.2 ? 13 : 25, 's1c', 'tree'); // in a forest there is always a tree
    return seen.filter(([angle]) => angle < 26).sort((a, b) => a[0] - b[0]);
  }
  function command() {
    if (s.began < 0 || s.film || talking()) return;
    const found = whatHeLooksAt().find(([, id]) => director.clock - (s.said.get(id) ?? -99) > REPEAT);
    if (s.copying && near(monkey.at.x, monkey.at.z) < 8) later(.7, () => { monkey.stretch(1); monkey.chatter(); later(1.1, () => monkey.stretch(0)); }); // he orders people about too
    if (!found) { // nothing new to say about it: only the forest answers
      const answers = [() => sound.play('frog', .5), () => sound.play('koel', .5), () => { parrot.chatter(.6); sound.play('squawk', .3); }, () => sound.play('peacock', .4)];
      later(.5, answers[s.silent++ % answers.length]);
      return;
    }
    const [, id, what] = found, seconds = sayNow(id);
    s.said.set(id, director.clock);
    if (what === 'parrot') speak('s1g', .2);
    if (what === 'elephant') later(seconds * .45, () => { elephant.flap(); sound.play('purr', .7); });
    if (what === 'monkey') later(seconds * .4, () => monkey.chatter());
    if (what === 'fall') s.loud = 1; // it does the opposite
    if (what === 'river') later(seconds + .9, () => sound.play('frog', .55));
    if (what === 'tree') later(seconds + .4, () => sound.play('rustle', .4));
  }

  // ---------- following the deer ----------
  // She keeps some metres ahead on the way, waits when he falls behind, and hurries if he runs. At the pond she steps behind a rock.
  const ahead = [0, 0];
  function leadOn() {
    if (s.deerGone || !deer.group.visible) return;
    const his = s.along, hers = W.onWay(deer.at.x, deer.at.z).along, gap = hers - his, runs = Math.hypot(player.vx, player.vz) > 2.8;
    const end = W.AT.pond - .6;
    if (hers >= end - .3) {
      if (his > W.AT.pond - 13 && gap < 13) {
        s.deerGone = true;
        deer.walk(W.HIDE, () => { deer.vanish(); sound.play('bell', .42); }, 1.15);
      }
      return;
    }
    if (gap < (runs ? NEAR + 3 : NEAR)) s.lead = Math.max(s.lead, Math.min(end, his + FAR));
    if (hers < s.lead - .4) {
      const speed = Math.hypot(player.vx, player.vz);
      W.wayPoint(Math.min(end, hers + 1.3), ahead);
      deer.go(ahead[0], ahead[1], clamp(speed * 1.12 + (NEAR + 1.5 - gap) * .45, .92, 4.2));
    } else deer.stop();
    if (!s.belled && near(deer.at.x, deer.at.z) < 11) { s.belled = true; sound.play('bell', .34); }
    if (!s.told && his > 9.5) { s.told = true; speak('s2a'); }
  }

  // ---------- the elephant's bath ----------
  const fillSpot = { x: 0, z: 0 };
  const fill = things.add({
    at: [0, 0, 0], size: 0, mark: [0, 0, 0], low: true, within: 1.15, word: 'Fill the pot', icon: 'pot', hold: 1.9, kneel: .92,
    ready() {
      if (things.working === fill) return !s.washed;
      fillSpot.z = clamp(player.z - Math.cos(player.yaw) * .6, 3.4, 8.2);
      fillSpot.x = W.riverX(fillSpot.z) - W.riverHalf(fillSpot.z) + .30;
      fill.at[0] = fill.mark[0] = fillSpot.x;
      fill.at[1] = W.waterY(fillSpot.x, fillSpot.z);
      fill.at[2] = fill.mark[2] = fillSpot.z;
      fill.mark[1] = fill.at[1] + .4;
      return bathing() && !s.water && !s.soft && mudLeft() > 0 && s.mango < 0;
    },
    use() { fill.done = 0; s.water = 1; s.fills++; quiet(); hud.buzz(); s.floating = true; pickUp(pot, () => { s.floating = false; }); },
  });
  const side = new THREE.Vector3();
  const pour = things.add({
    at: [0, 0, 0], size: .7, within: .75, mark: [0, 0, 0], word: 'Pour the water', icon: 'water', hold: 1.8, kneel: 0,
    ready() { const { x, y, z } = elephant.at; pour.at[0] = pour.mark[0] = x; pour.at[1] = y + .9; pour.mark[1] = y + 1.65; pour.at[2] = pour.mark[2] = z; return s.water > 0 && !s.washed && !elephant.spraying; },
    use() { pour.done = 0; s.water = 0; s.soft = POT; quiet(); hud.buzz(); pot.hide(); if (!s.taught.has('rub')) { s.taught.add('rub'); hud.hint(phone ? 'Hold and rub' : 'Hold E and rub', 6); } },
  });
  const patches = ELEPHANT.mud.map((_, i) => {
    const patch = things.add({
      at: [0, 0, 0], size: .32, within: .80, patch: i, mark: [0, 0, 0], word: 'Rub', icon: 'hand', hold: 2.4, scrubs: true,
      ready() { elephant.patch(i, side); side.toArray(patch.at); above(patch.mark, patch.at, .22); return s.soft > 0 && !s.washed && elephant.mud[i] > .02 && !elephant.spraying && reaches(i); },
      pace: () => (.30 + 1.15 * Math.min(1, s.stirred / .9)) * (touch.right.there > .6 && touch.right.short < .05 ? 1 : .15), // gentle circles do it; holding still nearly nothing, and as good as nothing before his hand is there
      use() {
        elephant.mud[i] = 0;
        patch.done = 0;
        s.soft--;
        quiet();
        hud.buzz();
        sound.play('purr', .7);
        elephant.flap();
        if (!mudLeft()) { s.soft = 0; later(.5, () => { if (!s.washed) splash(); }); } // clean, and she thanks him in her own way
      },
    });
    return patch;
  });
  // he can only rub what is on his side of her
  function reaches(i) {
    const [mx, , mz] = ELEPHANT.mud[i], sin = Math.sin(elephant.turn), cos = Math.cos(elephant.turn), x = (mx - ELEPHANT.mid) * 1.4, z = i === 1 ? mz : i === 2 ? mz * 1.1 : 0;
    const nx = x * cos + z * sin, nz = z * cos - x * sin, dx = eye.x - elephant.at.x, dz = eye.z - elephant.at.z;
    return i === 3 || nx * dx + nz * dz > 0;
  }
  const palm = new THREE.Vector3(), away = new THREE.Vector3(), fingers = new THREE.Vector3(), grip = createGrip(pot);
  function splash() { // her joke: a trunk full of water when he is not looking, or when it is time to celebrate
    if (elephant.spraying || s.washed) return;
    s.lastSpray = director.clock;
    s.away = 0;
    elephant.spray(() => {
      jet.start({ seconds: .55, air: .34, arc: .35, spread: .22, size: 1.5 });
      s.jet = 'trunk';
      later(.30, () => {
        s.wet = 1;
        s.sprays++;
        player.shake = 1;
        hud.buzz(30);
        if (s.sprays === 1) speak('s2c', .5);
        if (s.sprays < SPRAYS && mudLeft()) return;
        // the third time he laughs, and what mud is left washes itself off
        director.forget('s2c', 's2w');
        s.washed = true;
        s.washedAt = director.clock;
        s.soft = s.water = 0;
        pot.hide();
        quiet();
        doDeed('elephantClean');
        speak('s2d', .7);
        elephant.wet.value = 1;
        later(1.6, () => { elephant.rejoice(3.5); sound.play('trumpet', .8); });
        later(6.2, () => elephant.walk([[-1.0, 4.4], [2.0, 4.9], [4.4, 5.8]])); // into the river, to go on playing
      });
    });
  }
  function bath(dt) {
    const { x, z } = elephant.at, d = near(x, z);
    if (!s.met && d < 6.2 && s.along > W.AT.elephant - 7.5 && angleTo(x, elephant.at.y + .7, z) < 34) {
      s.met = true;
      calf.met();
      quiet();
      sound.play('trumpet', .55);
      elephant.flap();
      speak('s2b', 1.1);
    }
    // the mud goes as he rubs, and comes off by itself at the end
    for (let i = 0; i < patches.length; i++) elephant.mud[i] = s.washed ? Math.max(0, elephant.mud[i] - dt * .5) : elephant.mud[i] > 0 ? Math.max(.03, 1 - patches[i].done) : 0;
    elephant.wet.value += ((s.washed ? .55 : s.soft || pour.done > .3 ? .8 : .25 * Math.min(1, s.fills)) - elephant.wet.value) * (1 - Math.exp(-dt * .9));
    const rubbing = things.working?.scrubs ? things.working : null;
    s.stirred += ((ctx.tour.drives ? .85 : (Math.abs(input.turnYaw) + Math.abs(input.turnPitch)) / Math.max(dt, .004)) - s.stirred) * (1 - Math.exp(-dt * 7));
    player.ease = rubbing ? .28 : 1; // his hands follow the thumb, his eyes only a little
    if (rubbing) {
      // the palm lies on her skin, with the grass under it, and goes round in circles
      s.sway += dt * (3 + 5 * Math.min(1, s.stirred));
      const a = s.sway, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      elephant.skin(rubbing.patch, .075 * Math.cos(a), .060 * Math.sin(a) + (ELEPHANT.mud[rubbing.patch][1] < .85 ? .10 : 0), palm, away);
      const flat = Math.abs(away.y), rise = clamp((palm.y - eye.y + .45) * 2.5 + .3, .1, 1), side = -1.1 + .7 * rise + .15 * Math.cos(a); // low down they point to the left, higher up they point upwards
      fingers.set(-sin * flat + cos * side, (1.05 - flat) * rise, -cos * flat - sin * side);
      fingers.addScaledVector(away, -fingers.dot(away)).normalize();
      grass.put(palm.x + away.x * .012, palm.y + away.y * .012 - .05, palm.z + away.z * .012, player.yaw + .3 * Math.sin(a), -1.1, .3 * Math.cos(a), .46);
      touch.right.reach(palm.x + away.x * .016, palm.y + away.y * .016, palm.z + away.z * .016, away.toArray(), fingers.toArray(), .16);
    } else if (grass.shown) grass.hide();
    sound.near('scrub', rubbing ? .25 + .5 * Math.min(1, s.stirred) : 0, 0);
    // the pot: dipped into the river, tipped over her back
    sound.during('fill', .8, things.working === fill);
    if (things.working === fill) {
      // both hands at its belly: down to the water, mouth first, and up again
      const p = beforeEyes(0, -.42, -.44), d = smooth(.08, .38, fill.done) * (1 - smooth(.74, 1, fill.done));
      pot.put(p.x + (fillSpot.x - .12 - p.x) * d, p.y + (fill.at[1] - .02 - p.y) * d, p.z + (fillSpot.z - p.z) * d, player.yaw, -1.0 * d, 0, .8, false);
      grip.pot(touch);
    } else if (things.working === pour) {
      if (!s.pouring) { s.pouring = true; jet.start({ seconds: 1.35, air: .30, arc: .06, spread: .09, size: 1.3 }); s.jet = 'pot'; }
      const k = smooth(0, .25, pour.done), p = beforeEyes(.02 + .22 * k, -.40 + .30 * k, -.52);
      pot.put(p.x, p.y, p.z, player.yaw + .25, 0, 1.75 * k, .8, false); // tipped to the left, over her back: one hand under its foot, the other at its neck
      grip.holds(touch.right, [.055, .002, .02], [.35, -1, .1], [-.2, 0, -1], .35);
      grip.holds(touch.left, [-.098, .235, .02], [-1, -.35, .1], [.1, .1, -1], .7);
    } else { if (pot.shown && !s.floating) { pot.hide(); } if (s.pouring && s.jet === 'pot' && s.water) jet.stop(); s.pouring = false; } // he has let go too soon: no more water comes out
    sound.during('pour', .9, things.working === pour);
    if (s.jet === 'trunk') { elephant.trunkTip(jet.from); jet.to.copy(eye); jet.to.y += .05; } else if (s.jet === 'pot') { grip.point(jet.from, 0, .30, 0); jet.to.set(x, elephant.at.y + 1.12, z); }
    // now and then she looks for trouble
    if (bathing() && !elephant.spraying && s.sprays < (s.fills ? SPRAYS : 1) && d < 7.5) {
      const away = angleTo(x, elephant.at.y + .8, z) > LOOKS_AWAY;
      s.away = away ? s.away + dt : 0;
      if (s.away > 1 && director.clock - s.lastSpray > 8 && !(s.sprays === 2 && mudLeft() > 1)) splash();
    } else s.away = 0;
    if (s.washed && elephant.at.x > 4 && Math.random() < dt * .12 && d < 16 && !elephant.spraying) { elephant.rejoice(1.6); sound.play(Math.random() < .5 ? 'splash' : 'purr', .4); }
    const reach = .42, sin = Math.sin(elephant.turn), cos = Math.cos(elephant.turn);
    bulk[0][0] = x + sin * reach; bulk[0][1] = z + cos * reach;
    bulk[1][0] = x - sin * reach; bulk[1][1] = z - cos * reach;
  }

  // ---------- the monkey and the turban ----------
  function steal() {
    s.turban = 'monkey';
    thief.met();
    quiet();
    const p = beforeEyes(-.08, -.02, -.42), first = perchAt(0);
    monkey.watch();
    monkey.hop([[p.x, p.y, p.z]], () => {
      monkey.hat(true);
      sound.play('snatch', .9);
      player.shake = .8;
      hud.buzz(30);
      later(.15, () => monkey.chatter());
      monkey.go([first], null, 1.6);
      speak('s2e', .35);
      speak('s2f', .4);
      s.perch = 0;
    }, 1.8);
  }
  const giveUp = () => { // he has had enough: takes it off and lays it down in front of him
    s.turban = 'laid';
    quiet();
    const { x, y, z } = monkey.at, dx = player.x - x, dz = player.z - z, l = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz);
    monkey.hat(false);
    monkey.bow(.45);
    monkey.chatter();
    turban.put(x + dx / l * .05, y + .43, z + dz / l * .05, a, 0, 0, .78);
    const tx = x + dx / l * .72, tz = z + dz / l * .72;
    glide(turban, [tx, W.floorAt(tx, tz) - .01, tz, a + .3, 0, 0, .9], .6, () => { sound.play('rustle', .5); monkey.bow(0); }, .12);
  };
  // He cannot keep his eyes off the mangoes: a long look at the nearest heap, a short one at Dhruva, and again.
  function longs(dt) {
    const waits = s.turban === 'head' ? !callers.beside && !callers.talks : s.turban === 'monkey' && s.perch >= 0 && s.mango < 0;
    if (!waits || s.fed || monkey.busy) { if (s.longing) { s.longing = 0; monkey.watch(); } return; }
    s.longs += dt;
    const looks = s.longs % 3.6 < 2.4;
    if (looks === !!s.longing) return;
    s.longing = looks ? 1 : 0;
    if (!looks) { monkey.watch(); return; }
    const [x, z] = W.MANGOES.reduce((a, b) => Math.hypot(b[0] - monkey.at.x, b[1] - monkey.at.z) < Math.hypot(a[0] - monkey.at.x, a[1] - monkey.at.z) ? b : a);
    monkey.face(x, z);
  }
  function chase(dt) {
    longs(dt);
    if (s.turban === 'head') {
      const d = near(W.BRANCH[0] + .35, W.BRANCH[2]);
      if ((d < 1.75 || (d < 4.5 && s.along > W.AT.tree + 1.5)) && !monkey.busy && !talking()) steal(); // also if he passes at the side
      return;
    }
    const d = near(monkey.at.x, monkey.at.z);
    if (s.turban === 'monkey' && s.perch >= 0 && !monkey.busy) {
      const last = W.PERCHES.length - 1, tempted = s.mango >= 0;
      monkey.stretch(tempted && d < 5 ? 1 : s.longing ? .45 : 0); // he has seen the mango
      const hisAlong = s.along, there = W.onWay(monkey.at.x, monkey.at.z).along;
      s.waits += dt;
      if (s.perch < last && ((d < 2.7 && !tempted) || hisAlong > there + 3.5) && s.waits > .8) {
        s.perch++;
        s.waits = 0;
        quiet();
        monkey.chatter();
        monkey.go([perchAt(s.perch)], null, 1.5);
        if (s.perch === 1 && !s.taught.has('s2x')) { s.taught.add('s2x'); speak('s2x', 1.1); } // the second time that he gets away
      } else if (s.perch === last && d < 2.9 && !tempted && s.waits > .8) giveUp();
      // he has wandered off without it: the monkey waits for him on the way home
      else if (s.perch === last && s.lights && hisAlong > there + 5) { const [x, z] = W.wayPoint(W.EXIT - 2.2); s.waits = 0; monkey.go([[x + .9, ground(x + .9, z + .5), z + .5]], () => { if (s.turban === 'monkey') giveUp(); }, 1.6); }
    }
    if (s.turban === 'back' && !s.bowed && !monkey.busy && !talking() && director.quiet && director.clock > s.gotIt + 1.2 && d < 7) { // and now he shows what he has learnt
      s.bowed = true;
      monkey.stretch(1);
      later(.8, () => monkey.chatter());
      later(1.5, () => { monkey.stretch(0); monkey.bow(1.0); speak('s2g', .8); });
      later(3.6, () => { monkey.bow(-.25); s.copying = true; });
      later(4.3, () => monkey.bow(0));
    }
    if (s.copying && d < 8 && !monkey.busy) { // whatever he does, the monkey does too
      if (player.inAir && !s.jumped) { const { x, y, z } = monkey.at; later(.22, () => monkey.hop([[x, y, z]])); }
      const bows = player.pitch < -.62;
      if (bows && director.clock - s.lastBow > 2.2) { s.lastBow = director.clock; later(.3, () => monkey.bow(.85)); later(1.5, () => monkey.bow(0)); }
    }
    s.jumped = player.inAir;
  }
  const wearIt = () => { s.turban = 'back'; s.gotIt = director.clock; quiet(); hud.buzz(); };
  const pickTurban = things.add({
    at: turban.at, size: .15, mark: [0, 0, 0], low: true, word: 'Take the turban', icon: 'turban',
    ready() { above(pickTurban.mark, turban.at, .48); return s.turban === 'laid'; },
    use() {
      sound.play('rustle', .6);
      wearIt();
      const p = beforeEyes(0, .02, -.55);
      glide(turban, [p.x, p.y, p.z, player.yaw, 0, 0, 1], .45, () => { const q = beforeEyes(0, .62, -.05); glide(turban, [q.x, q.y, q.z, player.yaw, 0, 0, 1], .40, () => turban.hide(), 0); }, .02);
    },
  });
  const mangoThings = mangoes.map((item, i) => {
    const mango = things.add({
      at: item.at, mark: [0, 0, 0], low: true, word: 'Take the mango', icon: 'fruit',
      ready() { above(mango.mark, item.at, .3); return item.shown && s.mango < 0 && !s.water && !s.fed && s.turban !== 'head'; },
      use() { s.mango = i; sound.play('stick', .4); hud.buzz(); quiet(); pickUp(item); },
    });
    return mango;
  });
  const offer = things.add({
    at: [0, 0, 0], size: .3, mark: [0, 0, 0], word: 'Offer the mango', icon: 'fruit',
    ready() { monkey.at.toArray(offer.at); above(offer.mark, offer.at, .85); offer.at[1] += .3; return s.mango >= 0 && !monkey.busy && s.turban !== 'head'; },
    use() {
      const item = mangoes[s.mango], { x, y, z } = monkey.at, dx = player.x - x, dz = player.z - z, l = Math.hypot(dx, dz) || 1, had = s.turban === 'monkey';
      s.mango = -1;
      s.fed = true;
      quiet();
      hud.buzz();
      doDeed('monkeyKind');
      const hand = beforeEyes(.25, -.25, -.6);
      item.put(hand.x, hand.y, hand.z);
      monkey.face(player.x, player.z);
      monkey.stretch(0);
      if (had) wearIt(); // his from this moment, even if he turns away
      glide(item, [x + dx / l * .20, y + .24, z + dz / l * .20, 0, .3, 0, 1], .6, () => {
        sound.play('bite', .8);
        monkey.bow(.28);
        if (had) { // a fair trade
          monkey.hat(false);
          turban.put(x, y + .43, z, player.yaw, 0, 0, .78);
          const p = beforeEyes(0, -.02, -.55);
          glide(turban, [p.x, p.y, p.z, player.yaw, 0, 0, 1], .8, () => { const q = beforeEyes(0, .62, -.05); glide(turban, [q.x, q.y, q.z, player.yaw, 0, 0, 1], .40, () => turban.hide(), 0); }, .35);
        }
        later(2.2, () => { item.hide(); monkey.bow(0); monkey.chatter(); monkey.watch(); });
      });
    },
  });

  // ---------- the pond and its three questions ----------
  const LIGHTS = [W.STONE.x + .7, ground(W.STONE.x, W.STONE.z) + 1.5, W.STONE.z + 1.1]; // where the fireflies come from: the old stone figure
  const drinkSpot = { x: 0, z: 0 }, SHORE = (([x, z]) => { const dx = x - W.POND.x, dz = z - W.POND.z, l = Math.hypot(dx, dz), r = W.POND.r - .55; return [W.POND.x + dx / l * r, W.POND.z + dz / l * r]; })(W.wayPoint(W.AT.pond)); // the water he comes to first
  const drink = things.add({
    at: [0, 0, 0], size: 0, mark: [0, 0, 0], low: true, word: 'Drink', icon: 'water', hold: 2.6, kneel: .92,
    ready() {
      if (things.working === drink) return s.pond === 'waiting' || s.pond === 'free';
      const { POND } = W, dx = player.x - Math.sin(player.yaw) * 1.4 - POND.x, dz = player.z - Math.cos(player.yaw) * 1.4 - POND.z, l = Math.hypot(dx, dz) || 1; // the water he looks at
      drinkSpot.x = drink.at[0] = drink.mark[0] = POND.x + dx / l * (POND.r - .55);
      drinkSpot.z = drink.at[2] = drink.mark[2] = POND.z + dz / l * (POND.r - .55);
      drink.at[1] = W.waterY(drinkSpot.x, drinkSpot.z);
      drink.mark[1] = drink.at[1] + .3;
      return (s.pond === 'waiting' || (s.pond === 'free' && director.clock - s.drinks > 14)) && s.mango < 0;
    },
    use() { drink.done = 0; s.drinks = director.clock; hud.buzz(); },
  });
  // The old figure of stone is worth a greeting. Nobody says so.
  const greet = things.add({
    at: [W.STONE.x, ground(W.STONE.x, W.STONE.z) + 1.0, W.STONE.z], size: .6, mark: [W.STONE.x, ground(W.STONE.x, W.STONE.z) + 1.95, W.STONE.z], word: 'Greet him', icon: 'bow',
    ready: () => s.pond === 'waiting',
    use() { hud.buzz(); player.shake = 0; s.nods = 1.2; politely(); },
  });
  function politely() { doDeed('askedPond'); s.polite = true; converse('s2i'); }
  function converse(first) {
    s.pond = 'talking';
    quiet();
    director.forget();
    sound.play('bell', .5);
    speak(first, .9);
    speak('s2j', first === 's2h' ? 1.6 : 1.2);
    s.asks = 0;
    s.next = 'question';
  }
  function putQuestion() {
    const { ask, answers } = QUESTIONS[s.asks], seconds = sayNow(ask);
    s.next = null;
    later(seconds + .15, () => {
      input.showMouse = true;
      input.freeMouse();
      input.release();
      hud.ask(SCRIPT[ask].text, answers.map(a => said(a.id)), i => { // straight from the tap
        input.showMouse = false;
        input.hideMouse();
        hud.buzz();
        answered(answers[i]);
      });
    });
  }
  function answered({ id, right, also }) {
    const seconds = sayNow(id);
    s.asks++;
    if (right) s.right++;
    later(seconds + .45, () => {
      sound.play(right ? 'bell' : 'croak', right ? .30 : .55);
      if (right) { if (!swarm.dots.visible) swarm.gather(...LIGHTS); } // the first lights show themselves
      else player.shake = .12;
    });
    if (also) speak(also, seconds + 1.1);
    later(seconds + (also ? 1.5 : 1.3), () => { s.next = s.asks < QUESTIONS.length ? 'question' : 'verdict'; });
  }
  function verdict() {
    s.next = null;
    s.pond = 'answered';
    if (s.right >= 2) { later(.4, giveLights); return; }
    swarm.leave();
    s.frog = CROAKS;
    later(.3, () => sound.play('croak', .9));
    speak('s2z', 1.3);
    later(2, () => { s.pond = 'free'; });
  }
  function giveLights() {
    if (s.lights) return;
    s.lights = true;
    s.frog = 0;
    s.pond = 'free';
    quiet();
    sound.play('glow', .9);
    if (!swarm.dots.visible) swarm.gather(...LIGHTS);
    s.shown = 3.2;
    later(1.2, () => sound.play('bell', .25));
  }
  function pondSide(dt) {
    const shore = W.shore(player.x, player.z), here = s.along > W.AT.pond - 3 && shore < 4.2;
    if (s.pond === 'far' && here) { s.pond = 'waiting'; s.waited = 0; quiet(); }
    if (s.pond === 'waiting') {
      const busy = s.turban === 'monkey' && s.perch >= 0 && s.waited < 25 || s.turban === 'laid' || !director.quiet;
      if (here && !busy && things.working !== drink && !ctx.tour.drives) s.waited += dt; // in story mode the player says whether he waits
      if (s.waited > PATIENCE && drink.done < .05) politely();
      if (things.working === drink) {
        if (drink.done > .62) { drink.done = 0; converse('s2h'); } // somebody has been watching
      }
    }
    sound.during('drink', .8, things.working === drink && ['waiting', 'free'].includes(s.pond));
    if (s.next && director.quiet && !director.expecting) { if (s.next === 'question') putQuestion(); else verdict(); }
    if (s.frog > 0) {
      s.frog -= dt;
      if (s.frog <= 0 || s.along > W.AT.pond + 6) { s.frog = 0; speak('s2p', .3); later(3.4, giveLights); }
    }
    // the lights go ahead of him on the way home, and wait like the deer did
    if (swarm.dots.visible) {
      if (s.lights) { W.wayPoint(clamp(Math.max(s.along, W.AT.pond) + 3.2, 0, W.EXIT + 4), ahead); swarm.update(dt, ahead[0], ground(ahead[0], ahead[1]) + 1.25, ahead[1]); }
      else swarm.update(dt, ...LIGHTS);
    }
    if (s.lights && !s.farewell && s.along > W.AT.pond + 4.2) { s.farewell = true; sound.play('bell', .22); speak('s2q', .4); }
    if (s.lights && s.farewell && s.turban === 'back' && s.along > W.EXIT - 1 && director.quiet && !monkey.busy) leaveForest();
    if (s.lights && s.turban === 'head' && s.along > W.EXIT - 1.5) s.turban = 'back'; // the monkey never saw him
  }

  // ---------- the way home ----------
  function leaveForest() {
    s.film = true;
    drops.value = 0;
    director.forget();
    const from = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch }, start = s.along, fade = ctx.pipeline.look.fade, at = [0, 0];
    sound.mood({ river: 0, fall: 0, fall_far: .1, forest: .4, tanpura: .3 }, 4);
    ctx.film(t => {
      const k = smooth(0, 1.6, t);
      W.wayPoint(start + 1.15 * t, at);
      const x = from.x + (at[0] - from.x) * k, z = from.z + (at[1] - from.z) * k, floor = ground(x, z) + 1.62;
      W.wayPoint(start + 1.15 * t + 3, at);
      const a = aimAt({ x, y: floor, z }, at[0], floor - .1, at[1]), turn = Math.atan2(Math.sin(a.yaw - from.yaw), Math.cos(a.yaw - from.yaw));
      camera.position.set(x, camera.position.y + (floor + .015 * Math.sin(t * 7) - camera.position.y) * .1, z);
      camera.rotation.set(from.pitch + (a.pitch - from.pitch) * k, from.yaw + turn * k, 0, 'YXZ');
      W.wayPoint(start + 1.15 * t + 3.2, ahead);
      swarm.update(lastStep, ahead[0], ground(ahead[0], ahead[1]) + 1.25, ahead[1]);
      fade.value = 1 - smooth(2.2, 4.6, t);
      return t > 5;
    });
  }

  // ---------- help for a player who is stuck ----------
  const nearest = items => items.filter(i => i.shown).map(i => i.at).sort((a, b) => near(a[0], a[2]) - near(b[0], b[2]))[0];
  function next() { // what would bring the morning on: [line he mutters, where it is, how high the parrot can sit there]
    if (s.lights) return [null, ...onTheWay(W.EXIT)];
    if (s.pond === 'waiting') return ['s2y', SHORE, [-.9, -17.0]];
    if (bathing() && (s.fills || s.sprays) && s.along < W.AT.elephant + 5) return ['s2w', s.water || s.soft ? [elephant.at.x, elephant.at.z] : [fillSpot.x, fillSpot.z], [2.3, 6.4]];
    if (s.turban === 'laid') return [null, [turban.at[0], turban.at[2]], null];
    if (s.turban === 'monkey' && s.perch >= 0) { if (s.mango >= 0) return [null, [monkey.at.x, monkey.at.z]]; const m = nearest(mangoes); return ['s2x', m ? [m[0], m[2]] : [monkey.at.x, monkey.at.z], m && [m[0] + .4, m[2]]]; }
    if (s.pond === 'free') return [null, [W.POND.x - 5, W.POND.z + 3]];
    return [s.along < 9 ? 's2v' : null, ...onTheWay(W.AT.pond)];
  }
  // The way bends, so it is shown in pieces: where, where the parrot sits, and whether it goes on from there. The next piece comes only when he is nearly there.
  function onTheWay(end) {
    if (!(s.leg > s.along + 2.6 && s.leg < s.along + 12 && s.leg <= end)) s.leg = Math.min(end, s.along + 8);
    const [x, z] = W.wayPoint(s.leg);
    return [[x, z], [x + .6, z], s.leg < end];
  }
  let plan = null, plannedAt = -1;
  function soon() { // the same, but worked out only four times a second
    if (!plan || Math.abs(director.clock - plannedAt) > .25) { plan = next(); plannedAt = director.clock; }
    return plan;
  }
  const place = { mark: [0, 0, 0], near: 2.2, leg: false };
  function helps(dt) { // when and how much is decided in src/help.js
    const [, [x, z], , leg] = soon(), none = s.film || talking() || hud.asking;
    place.mark[0] = x;
    place.mark[1] = Math.max(ground(x, z), W.waterY(x, z)) + 1.1;
    place.mark[2] = z;
    place.leg = !!leg;
    place.along = s.along;
    help.update(dt, none || ctx.tour.drives ? null : place, { busy: !!things.working || callers.beside || player.inAir, quiet: director.quiet && !director.expecting && !callers.talks });
  }
  function mutter() {
    const [id] = soon();
    if (id && !s.taught.has(id)) { s.taught.add(id); speak(id); }
  }
  function parrotHelps(first) { // the parrot flies there and calls, and calls again
    const [, , at] = soon(), cry = () => { parrot.chatter(1.2); sound.play('squawk', .5); };
    if (parrot.flying) return;
    if (!at || (!first && s.guided === String(at))) { cry(); return; }
    s.guided = String(at);
    parrot.flyTo(at[0], ground(...at), at[1], 0, cry);
  }
  // The parrot comes along, from branch to branch. He is a little ahead, so that he crosses the picture and sits where one looks anyhow.
  function parrotFollows() {
    const now = s.along > W.AT.pond - 7 ? 3 : s.along > W.AT.elephant - 6 ? 2 : s.along > 12 ? 1 : 0, helped = s.guided && help.waited < 1;
    if (parrot.flying || (now === s.roost && !helped)) return;
    s.roost = now;
    s.guided = null;
    const [x, up, z] = W.PARROT[now];
    parrot.flyTo(x, ground(x, z) + up, z, 0);
  }
  // Where the firefly waits while no thing is near: where the thing in his hands belongs. If he is stuck the wind shows the way.
  const beacon = { mark: [0, 0, 0] };
  function goal() {
    if (s.film || talking()) return null;
    const carries = s.water > 0 || s.soft > 0 && bathing() || s.mango >= 0 || s.turban === 'laid';
    if (!carries) return null;
    const [x, z] = s.water || s.soft ? [elephant.at.x, elephant.at.z] : s.mango >= 0 ? [monkey.at.x, monkey.at.z] : soon()[1];
    beacon.mark[0] = x;
    beacon.mark[1] = Math.max(ground(x, z), W.waterY(x, z)) + (s.water || s.soft ? 1.75 : 1);
    beacon.mark[2] = z;
    return beacon;
  }
  // ---------- story mode: what he does next by himself ----------
  const tale = createTale({
    state: () => s, player, elephant, monkey, turban, mudLeft, talking,
    quiet: () => director.quiet && !director.expecting,
    use: { fill, pour, patches, pickTurban, mangoes: mangoThings, offer, greet, drink },
  });
  function teach() { // each control is explained once, where it is first needed
    const thing = things.current;
    if (thing?.hold && !thing.scrubs && !s.taught.has('hold')) { s.taught.add('hold'); if (!s.fills) hud.hint(phone ? 'Hold the button' : 'Hold E', 5); }
    const [x, z] = W.STEPS[0];
    if (!s.taught.has('stones') && near(x, z) < 1.5) { s.taught.add('stones'); hud.hint(phone ? 'Jump across the stones' : 'Space to jump', 5); }
  }

  // ---------- sound of the place, and water on his face ----------
  let hear = 0;
  function listen(dt) {
    s.loud = Math.max(0, s.loud - dt * .3);
    s.wet = Math.max(0, s.wet - dt / 3);
    const { FALL } = W, close = near(FALL.x, FALL.foot);
    if (close < 4.6 && !calm && (s.dripped -= dt) < 0) { s.dripped = 1.6 + Math.random() * 1.4; s.wet = Math.max(s.wet, .42); } // the spray reaches him
    drops.value = s.wet;
    if ((hear -= dt) > 0) return;
    hear = .12;
    const side = (x, z) => { const a = Math.atan2(-(x - player.x), -(z - player.z)) - player.yaw, d = near(x, z); return -Math.sin(a) * Math.min(.7, d / 6); };
    const z = clamp(player.z, -14, 26), x = W.riverX(z), d = Math.max(0, near(x, z) - 2.2), up = 1 + .8 * s.loud;
    sound.near('river', .62 / (1 + (d / 4) ** 1.5) * (1 - .55 * smooth(12, 4, close)), side(x, z));
    sound.near('fall_far', up * (.26 + .56 / (1 + (close / 11) ** 2)), side(FALL.x, FALL.foot) * .7); // the deep part: everywhere, long before it is seen
    sound.near('fall', up * .95 * smooth(17, 4, close) ** 1.4, side(FALL.x, FALL.foot) * .8);          // hiss and splash: only near
    sound.near('forest', .72 * (1 - .5 * smooth(16, 5, close)), 0);
    if (director.clock > s.nextCall && director.quiet && !hud.asking) {
      s.nextCall = director.clock + 7 + Math.random() * 12;
      const birds = ['robin', 'bulbul', 'robin', 'koel', 'bulbul', 'peacock'];
      sound.play(birds[Math.random() * birds.length | 0], .14 + .16 * Math.random());
    }
    if (s.flutes === 0 && s.along > 17 && director.quiet) { s.flutes = 1; s.flute = sound.play('flute_river', .34); } // as the river comes into view
  }

  let lastStep = .016;
  const eyes = { yaw: 0, pitch: 0, pull: 1.1 };
  const lookAt = (x, y, z, pull = 1.1) => { const a = aimAt(eye, x, y, z); eyes.yaw = a.yaw; eyes.pitch = a.pitch; eyes.pull = pull; return eyes; };
  const animals = [parrot, monkey, deer, elephant];
  const api = {
    begin, command, goal, tale,
    reset() { s.flute?.source.stop(); arrange(); },
    leave() { s.flute?.source.stop(); drops.value = 0; player.ease = 1; input.showMouse = false; MORNING_MODELS.forEach(unloadModel); },
    pixels(height) { jet.pixels.value = swarm.pixels.value = height; },

    // eyes that are led for a moment; he can always look elsewhere
    guide() {
      const free = !input.looking && Math.abs(input.turnYaw) < .002 && Math.abs(input.turnPitch) < .002;
      if (s.nods > 0) return lookAt(W.STONE.x, ground(W.STONE.x, W.STONE.z) + (s.nods > .55 ? -1.2 : 1.1), W.STONE.z, 3);
      if (things.working === drink) return lookAt(drinkSpot.x, W.waterY(0, drinkSpot.z), drinkSpot.z);
      if (things.working === fill) return stepUp(player, lookAt(fillSpot.x - .05, W.waterY(0, fillSpot.z) + .10, fillSpot.z, 1.8), fillSpot.x, fillSpot.z, BY_RIVER);
      if (things.working === pour) return stepUp(player, lookAt(pour.at[0], pour.at[1] + .38, pour.at[2], 1.4), pour.at[0], pour.at[2], OVER_HER);
      if (things.working?.scrubs) { // beside the mud, not across her; at her brow a little aside, because of the trunk
        const [x, y, z] = things.working.at, i = things.working.patch, nx = player.x - elephant.at.x, nz = player.z - elephant.at.z, look = lookAt(x, y + (y - elephant.at.y < .85 ? .06 : -.04), z, 3);
        elephant.skin(i, 0, 0, palm, away);
        if (i === 3) { // her back: from the side on which he stands, and round her shoulder or her rump if he has to
          const cos = Math.cos(elephant.turn), sin = Math.sin(elephant.turn), aside = nx * cos - nz * sin, ahead = nx * sin + nz * cos, hers = Math.sign(aside) || 1, round = Math.abs(ahead + .1) > .3 && Math.abs(aside) < .72;
          return round ? stepUp(player, look, elephant.at.x + ahead * sin, elephant.at.z + ahead * cos, .85, hers * cos, -hers * sin) : stepUp(player, look, x, z, BY_HER + .06, hers * cos, -hers * sin);
        }
        return stepUp(player, look, x, z, BY_HER, away.x + nx * (i === 1 ? .5 : .25), away.z + nz * (i === 1 ? .5 : .25));
      }
      if (s.shown > 0 && free) return lookAt(swarm.middle.x, swarm.middle.y, swarm.middle.z, 1.8);
      if (talking() && s.asks === 0 && free && !hud.asking) return lookAt(W.FALL.x - .4, 1.4, W.FALL.foot, 1.4); // where the voice comes from
      return null;
    },

    update(dt) {
      lastStep = dt;
      camera.updateMatrixWorld();
      camera.getWorldDirection(looking);
      s.along = W.onWay(player.x, player.z).along;
      s.nods = Math.max(0, (s.nods ?? 0) - dt);
      s.shown = Math.max(0, (s.shown ?? 0) - dt);
      director.update(dt);
      const working = things.working;
      player.low = s.film ? 0 : working ? working.kneel ?? (working.scrubs ? clamp(eye.y + player.sunk - working.at[1] - .55, 0, .5) : 0) : 0;
      player.still = !!working && (!!working.kneel || !!working.scrubs || working === pour) || hud.asking;
      leadOn();
      bath(dt);
      chase(dt);
      if (!s.film) pondSide(dt);
      saves();
      props.update(dt);
      jet.update(dt);
      touch.update(dt);
      parrotFollows();
      for (const animal of animals) animal.update(dt, eye, ground);
      callers.update(dt, { going: s.farewell || s.film });
      helps(dt);
      if (s.film) return;
      teach();
      listen(dt);
    },

    // for test pictures
    pretend(name) {
      arrange();
      if (name === 'bath' || name === 'half') { deer.vanish(); if (name === 'half') { elephant.mud[0] = .45; elephant.mud[1] = 0; elephant.wet.value = .8; } }
      if (name === 'thief') { monkey.vanish(); monkey.appear(...perchAt(0)); monkey.hat(true); }
      if (name === 'lights') { deer.vanish(); swarm.gather(-7.2, .9, -20); }
      if (name === 'wet') drops.value = .8;
    },
    // where everybody is, for play tests
    get state() { return s; }, touch,
    animals: { parrot, monkey, deer, elephant }, swarm, jet, wind, help, callers, director,
    // behind the title only the animals move
    idle(dt) { for (const animal of animals) animal.update(dt, eye, ground); },
  };
  arrange();
  return api;
}
