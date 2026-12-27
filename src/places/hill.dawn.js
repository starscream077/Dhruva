// Scene 7, "Dawn" (STORY.md): he wakes on the hill, and it has not happened yet. The deer, the voice he knows, smoke in the valley,
// and a way down. Nothing can go wrong here. When he has gone a little way, the picture becomes the last panel of the scroll.
import * as THREE from 'three';
import * as W from './hill.world.js';
import { clamp, smooth, lerp, rng } from '../world.js';
import { voicesOf, hasDone } from '../story.js';
import { createDirector } from '../director.js';
import { createWind, LEAVES } from '../wind.js';
import { createHelp } from '../help.js';
import { createCallers } from '../callers.js';
import { createProps } from '../props.js';
import { createDeer, createParrot } from '../creatures.js';
import { loadShape, unloadModel } from '../models.js';
import { createTale } from './dawn.tale.js';

const LINES = ['s7a', 's7b', 's7c', 's7d'];
export const DAWN_SOUNDS = ['bell', 'rustle', 'wings', 'squawk', 'sigh', 'inhale', 'koel', 'robin', 'bulbul', 'chant', 'flute_dawn', 'gust', ...voicesOf(LINES)];
// How each model has to be turned to stand on its feet and look along +z, as in camp.evening.js.
const MODELS = {
  deer: { foot: [-.05, 0, -.10], bright: 1.25, metal: 0 },
  parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 }, parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 },
};
const DEER = { mid: 0, fore: .27, hind: -.26, hip: .50, belly: .36, knee: .23, tail: -.40, swing: .46, pace: .80 };
export const DAWN_MODELS = Object.keys(MODELS);
const ROCK = [-6.3, -24.9];                    // the tall one at the edge of the top
// The parrot. If he was never fed he sits down out of reach: on a branch of the dead pine, with the bright clouds behind him. Else on the edge of the stone, beside Dhruva.
const BRANCH = [-7.12, 24.225, -27.34], NEARER = 25; // x, y, z; how far his eyes close in on him there, in degrees
const COMES = [-14, 26.8, -37.5];              // from the side of the smoke, so that one sees him come
const PERCHES = [[1.70, 20.07, -14.68], [-4.19, 19.13, -12.80]]; // the tops of rocks beside the way down, the first one in the sun
const STANDS = [-3.0, -28.7];                  // where the deer waits for him to wake
const GOES = [[-3.9, -27.3], [-5.2, -26.6], [-7.2, -26.5], [-8.05, -25.0], [-8.0, -24.2]]; // behind the rock, and no further
const SMOKE = [-52, -46];                      // the holy fire in the valley, far away
const DOWN = 8.5;                              // metres down the path until the scroll takes him
const deg = Math.PI / 180;

export async function createDawn(ctx, { root, blocks }) {
  const { engine, player, sound, say, hud, input, phone, calm } = ctx, { camera, U } = engine;
  const eye = camera.position, director = createDirector({ say }), { later, speak } = director;
  const seatY = W.groundH(W.SEAT.x, W.SEAT.z) + W.SEAT.h, SIT = 1.62 - .80;
  const [deerStands, parrotSit, parrotFly] = await Promise.all(Object.entries(MODELS).map(([name, how]) => loadShape(name, how)));
  const deer = createDeer(engine, { stand: deerStands, shape: DEER }), parrot = createParrot(engine, { sit: parrotSit, fly: parrotFly, sound });
  root.add(deer.group, parrot.group);

  // the silk that was wound around her leg, washed and folded
  // One long band laid to and fro in five layers; cream, with the crimson stripes of his turban.
  const props = createProps({ engine, root }), LAYERS = 5, line = [], across = 10;
  for (let k = 0; k < LAYERS; k++) {
    const y = .006 + k * .013, half = .105 - .004 * k, way = k % 2 ? -1 : 1;
    for (let i = 0; i <= 8; i++) line.push([way * lerp(-half, half, i / 8), y + .003 * Math.sin(i * 1.1 + k * 2)]);
    if (k < LAYERS - 1) for (let i = 1; i < 5; i++) { const a = i / 5 * Math.PI; line.push([way * (half + .011 * Math.sin(a)), y + .0065 * (1 - Math.cos(a))]); }
  }
  const g = new THREE.BufferGeometry(), at = [], paint = [], index = [], cream = new THREE.Color(0xf2e2c4), red = new THREE.Color(0xb4201f);
  line.forEach(([x, y], i) => { for (let k = 0; k <= across; k++) { const w = k / across; at.push(x + .006 * Math.sin(w * 7 + i * .4), y + .0022 * Math.sin(w * 19 + x * 40), (w - .5) * .15 + .004 * Math.sin(i * .5)); (k % 5 === 1 || k % 5 === 2 ? red : cream).toArray(paint, paint.length); } });
  for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k, b = a + across + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: 0, side: THREE.DoubleSide }));
  const silk = props.body(cloth, .16);

  // ---------- smoke of the holy fire: one thin column, far away ----------
  const uSmoke = { value: 0 }, column = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 24).translate(0, .5, 0), new THREE.ShaderMaterial({
    name: 'smoke in the valley', transparent: true, depthWrite: false, toneMapped: false, uniforms: { uNoise: U.uNoise, uLit: U.uLit, uSmoke },
    vertexShader: `varying vec2 v; uniform vec4 uLit; uniform sampler2D uNoise; void main() { v = uv; vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); float y = uv.y, bend = 3.4 * y * y + .8 * sin(y * 5. - uLit.z * .10) * y; vec3 at = vec3(${SMOKE[0].toFixed(1)}, ${(W.TOP.y - 9).toFixed(1)}, ${SMOKE[1].toFixed(1)}) + r * (position.x * mix(2.2, 10., y) + bend) + vec3(0., y * 27., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`,
    fragmentShader: `varying vec2 v; uniform sampler2D uNoise; uniform vec4 uLit; uniform float uSmoke; void main() { float x = (v.x - .5) * 2., a = texture2D(uNoise, vec2(v.x * .23, v.y * .9 - uLit.z * .012)).r, b = texture2D(uNoise, vec2(v.x * .6 + .3, v.y * 2.3 - uLit.z * .026)).g, n = a * .6 + b * .4; float body = smoothstep(1., .25, abs(x) + (n - .5) * .9) * smoothstep(0., .22, v.y) * pow(1. - v.y, .9) * smoothstep(.12, .50, n + .25 * (1. - v.y)); gl_FragColor = vec4(mix(vec3(.30, .27, .36), vec3(1.35, 1.02, .70), smoothstep(-.7, .9, x + (n - .5))), body * uSmoke * .85); }`,
  }));
  column.frustumCulled = false;
  column.renderOrder = 10;
  root.add(column);

  // ---------- leaves that drift over the hill, if he thanked the tree ----------
  const COUNT = 46, chance = rng(207), leafs = new THREE.InstancedMesh(new THREE.CircleGeometry(.030, 8).scale(1, .40, 1), new THREE.MeshStandardMaterial({ color: 0x3f5a1c, roughness: .7, metalness: 0, side: THREE.DoubleSide }), COUNT), dice = Array.from({ length: COUNT }, () => [chance(), chance(), chance(), chance()]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  leafs.frustumCulled = false;
  leafs.visible = false;
  root.add(leafs);
  function drift() {
    if (!leafs.visible) return;
    dice.forEach(([a, b, c, d], i) => {
      const t = s.time * (.055 + .03 * d) + a, k = t % 1, x = lerp(9, -11, k) + 1.2 * Math.sin(s.time * .9 + i), z = -26 + 14 * (b - .5) + 1.5 * Math.sin(k * 9 + i), y = W.TOP.y + .5 + 2.6 * c + .5 * Math.sin(s.time * 1.3 + i * 2);
      leafs.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromEuler(e.set(s.time * (1.2 + a), s.time * (.7 + b), i)), one));
    });
    leafs.instanceMatrix.needsUpdate = true;
  }

  let s;
  const fresh = () => ({ tale: {}, began: -1, time: 0, step: 'wakes', film: false, white: 1, stars: 1, smoke: 0, led: 0, ledTo: null, taught: new Set(), gust: 0, start: 0, nextCall: 3, gone: false, meets: false, follows: 0, near: 0, was: 0, comes: 0, perch: undefined });
  // wakes, sees, goes (the deer), smoke, bowed, down, over
  const lead = (x, y, z, seconds, pull = 1.1) => { s.led = seconds; s.ledTo = { x, y, z, pull }; };

  const plainEyes = () => { const wide = camera.aspect < 1 ? 66 : 50; if (camera.fov !== wide) { camera.fov = wide; camera.updateProjectionMatrix(); } };
  function arrange() {
    s = fresh();
    plainEyes();
    director.restart();
    grows.reset();
    callers.reset();
    deer.vanish();
    deer.appear(STANDS[0], W.floorAt(...STANDS), STANDS[1], Math.atan2(W.SEAT.x - STANDS[0], W.SEAT.z - STANDS[1]) + .5);
    parrot.sitAt(0, -60, 0, 0);
    parrot.group.visible = false;
    silk.put(W.SEAT.x + .56, seatY + .015, W.SEAT.z - .10, .7);
    leafs.visible = hasDone('thankedTree');
    uSmoke.value = 0;
    player.shoes = 'bare';
    player.pace = player.ease = 1;
    input.turnsOnly = false;
    hud.openVoice(false);
    hud.onlyAction(false);
    sound.fadeOut('flute_dawn', .4);
  }
  function begin() {
    arrange();
    api.thick = true; // white mist, to be taken away again when he is awake
    s.began = 0;
    s.film = true;
    sound.mood({ wind: .16, brook: .10, chant: 0 }, 1);
    sound.play('inhale', .9);
    later(.9, () => director.sayNow('s7a'));
    const x = W.SEAT.x, y = seatY + SIT, z = W.SEAT.z + .08, pitch = 26 * deg;
    player.stand(x, z, seatY, 0, pitch);
    player.low = player.sunk = 1.62 - SIT;
    later(0, () => ctx.film(t => { // upright with a start, then he looks around him. One frame later, because the game only now hands over to him
      const up = calm ? 0 : Math.exp(-t * 1.6), k = smooth(1.2, 4.0, t);
      s.white = 1 - smooth(0, 2.6, t);
      camera.position.set(x, y - .10 * up, z + .06 * up);
      camera.rotation.set(lerp(pitch, .02, k) + .10 * up * Math.sin(t * 9), .22 * k, 0, 'YXZ');
      return t > 4.2;
    }, () => {
      s.film = false;
      s.white = 0;
      player.stand(x, z, seatY, .22, .02);
      player.low = player.sunk = 1.62 - SIT;
      player.used = true;
      sees();
    }));
  }
  function sees() {
    s.step = 'sees';
    later(.5, () => { sound.play('bell', .42); lead(STANDS[0], seatY + .9, STANDS[1], 3.2); s.flute = true; });
    later(1.6, () => sound.play('flute_dawn', .40));
    later(4.6, () => lead(W.SEAT.x + .56, seatY - .1, W.SEAT.z - .10, 2.2, 1.4)); // the silk, folded on the stone
    later(7.4, () => lead(STANDS[0], seatY + .9, STANDS[1], 2.4));
    speak('s7b', 8.2);
    later(13.8, goes);
  }
  function goes() {
    s.step = 'goes';
    deer.walk(GOES.slice(0, -1).map(p => [...p]), () => { deer.walk([GOES.at(-1)], () => {}, .8); }, .95);
    lead(ROCK[0] + .4, seatY + .7, ROCK[1] - .8, 7, .8);
  }
  function deerIsGone() {
    s.gone = true;
    deer.vanish();
    later(2.2, () => sound.play('bell', .15));
    later(4.6, () => {
      s.step = 'smoke';
      sound.mood({ chant: .34 }, 6);
      lead(SMOKE[0], W.TOP.y + 5, SMOKE[1], 4.4, .9);
      s.smokeAt = s.time;
    });
    later(8.4, () => { s.word = true; hud.openVoice(true); });
  }
  const shy = () => !hasDone('parrotFed');
  // His eyes go with the parrot while he comes, and close in on him if he sits far away. Whoever looks around by himself is left alone.
  function meets(dt) {
    if (s.follows > 0) { s.follows -= dt; lead(parrot.at.x, parrot.at.y + .12, parrot.at.z, .3, 1.9); }
    s.near = clamp(s.near + (s.meets && shy() ? dt : -dt) / 1.6);
    if (s.near === s.was) return;
    s.was = s.near;
    const wide = camera.aspect < 1 ? 66 : 50;
    camera.fov = wide - NEARER * wide / 50 * smooth(0, 1, s.near);
    camera.updateProjectionMatrix();
    player.ease = 1 - .4 * s.near;
  }
  function command() {
    if (s.began < 0 || s.film || s.step === 'over' || !player.bow()) return;
    hud.openVoice(false);
    later(.75, () => { sound.play('sigh', .6); s.gust = 1; });
    if (s.step !== 'smoke' || !s.word) return;
    s.step = 'bowed';
    later(1.6, () => sound.play('bell', .24));
    later(2.4, () => { // the parrot has found him again
      parrot.group.visible = true;
      const [x, y, z] = shy() ? BRANCH : [W.SEAT.x - .36, seatY + .02, W.SEAT.z - .46];
      parrot.sitAt(...COMES, 0);
      parrot.flyTo(x, y, z, Math.atan2(player.x - x, player.z - z), () => { parrot.chatter(.4); s.meets = true; });
      s.comes = s.time;
      later(.5, () => { s.follows = 7.4; });
      sound.play('squawk', .3);
    });
    speak('s7c', 5.0);
    speak('s7d', 5.4);
    later(9.0, () => { parrot.chatter(1.2); });
    later(10.4, () => { s.meets = false; s.follows = 0; s.step = 'down'; s.start = W.onWay(player.x, player.z).along; const [px, pz] = W.wayPoint(W.LONG - 4.5); onwards(); lead(px, W.floorAt(px, pz) + 1.2, pz, 2.6, 1.2); });
  }
  // ahead of him down the path, from rock to rock
  const onwards = () => { s.perch = Math.min(PERCHES.length - 1, s.perch === undefined ? 0 : s.perch + 1); parrot.flyTo(...PERCHES[s.perch], Math.PI, () => { // he calls, and whoever looks that way anyhow finds him
      const { x, y, z } = parrot.at, side = Math.atan2(eye.x - x, eye.z - z) - player.yaw;
      sound.play('squawk', .3); parrot.chatter(.6);
      if (Math.abs(Math.atan2(Math.sin(side), Math.cos(side))) < .45) lead(x, y + .1, z, 1.4, .9);
    }); };
  function down() {
    if (s.step !== 'down') return;
    const { along } = W.onWay(player.x, player.z);
    if (along < W.LONG - DOWN) { s.step = 'over'; ctx.finish(); }
    // the parrot goes ahead of him
    if (!parrot.flying && s.perch < PERCHES.length - 1 && Math.hypot(parrot.at.x - player.x, parrot.at.z - player.z) < (shy() ? 4.6 : 2.6)) onwards();
  }
  // down the path: the parrot is ahead of him; whoever does not follow gets help that grows (src/help.js)
  const goal = () => null, leads = { mark: [0, 0, 0], near: 1.2 };
  const wind = createWind(ctx, root, LEAVES, { floorAt: W.floorAt, solid: blocks }), grows = createHelp(ctx, { wind, ahead: () => { if (!parrot.flying) { sound.play('squawk', .5); parrot.chatter(1.1); } } });
  const callers = createCallers(ctx, root, { floorAt: W.floorAt, solid: blocks, quiet: () => director.quiet && !director.expecting && !parrot.flying && s.led <= 0 });
  callers.add({ sound: 'squawk', at: () => parrot.at, up: .15, tall: .32, left: () => false, here: () => s.step === 'down' && !parrot.flying, shows: () => parrot.chatter(1.2) });
  function helps(dt) {
    const none = s.step !== 'down' || s.film;
    if (!none) { const [x, z] = W.wayPoint(W.LONG - DOWN + 1); leads.mark[0] = x; leads.mark[1] = W.floorAt(x, z) + 1.1; leads.mark[2] = z; }
    grows.update(dt, none || ctx.tour.drives ? null : leads, { busy: player.inAir, quiet: director.quiet && !director.expecting && !callers.talks });
  }

  let hear = 0;
  function listen(dt) {
    s.gust *= Math.exp(-dt * .55);
    if (director.clock > s.nextCall && director.quiet) { s.nextCall = director.clock + 2.6 + Math.random() * 5; const birds = ['robin', 'bulbul', 'robin', 'koel']; sound.play(birds[Math.random() * birds.length | 0], .10 + .14 * Math.random(), 0, undefined, undefined, Math.random() * 1.6 - .8); }
    if ((hear -= dt) > 0) return;
    hear = .15;
    sound.near('wind', .16 * (1 + s.gust), 0);
  }
  function help(dt) {
    if (s.film) return;
    if (s.step === 'smoke' && s.word) { hud.openVoice(true); if (!ctx.tour.drives && s.time - s.smokeAt > 12 && !s.taught.has('bow')) { s.taught.add('bow'); hud.hint(phone ? 'Press Bow' : 'Q to bow', 6); } }
  }

  const tale = createTale({ state: () => s, down: DOWN });
  const eyes = { yaw: 0, pitch: 0, pull: 1 }, look = { white: 0, stars: 0, star: 0 };
  const api = {
    thick: true, deer, parrot,
    get sky() { look.white = s.white; look.stars = s.stars; look.star = .35 * s.stars; return look; },
    get gale() { return .8 + 1.4 * s.gust; },
    pixels() {},
    begin, command, goal, tale, wind, callers, help: grows,
    get state() { return s; },
    guide() {
      if (s.led <= 0 || input.looking || Math.abs(input.turnYaw) > .002 || Math.abs(input.turnPitch) > .002) return null;
      const { x, y, z, pull } = s.ledTo, dx = x - eye.x, dz = z - eye.z;
      return Object.assign(eyes, { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - eye.y, Math.hypot(dx, dz)), pull });
    },
    update(dt) {
      camera.updateMatrixWorld();
      s.time += dt;
      s.led = Math.max(0, s.led - dt);
      director.update(dt);
      const sits = s.step === 'sees';
      player.low = s.film ? 1.62 - SIT : sits && Math.hypot(input.forward, input.side) < .1 && !s.stood ? 1.62 - SIT : s.follows > 0 && !shy() && s.time > s.comes + 1.6 && Math.hypot(player.x - W.SEAT.x, player.z - W.SEAT.z) < 1.3 ? .84 : 0; // he kneels down to a parrot that comes to him
      if (sits && Math.hypot(input.forward, input.side) > .1) s.stood = true;
      if (s.step === 'goes' && !s.gone && Math.hypot(deer.at.x - GOES.at(-1)[0], deer.at.z - GOES.at(-1)[1]) < .7) deerIsGone();
      s.stars = Math.max(0, 1 - s.time / 26);
      uSmoke.value += ((s.step === 'wakes' || s.step === 'sees' || s.step === 'goes' ? .25 : 1) - uSmoke.value) * (1 - Math.exp(-dt * .4));
      deer.update(dt, eye, W.floorAt);
      parrot.update(dt, eye);
      meets(dt);
      down();
      drift();
      callers.update(dt);
      helps(dt);
      help(dt);
      listen(dt);
    },
    idle(dt) { s.time += dt; deer.update(dt, eye, W.floorAt); s.white = 0; uSmoke.value = .8; drift(); },
    reset() { arrange(); },
    leave() { plainEyes(); sound.fadeOut('flute_dawn', .4); player.pace = player.ease = 1; player.low = 0; DAWN_MODELS.forEach(unloadModel); },
    // for test pictures: woke, deer, smoke, down
    pretend(name) { arrange(); s.white = 0; s.stars = name === 'woke' ? 1 : .2; uSmoke.value = 1; leafs.visible = true; s.time = 40; drift(); if (name === 'down') { parrot.group.visible = true; const [px, pz] = W.wayPoint(W.LONG - 4.5); parrot.sitAt(px + .9, W.floorAt(px, pz) + 1.0, pz, 0); } if (name === 'smoke' || name === 'down') deer.vanish(); else deer.update(.01, eye, W.floorAt); },
    pose() {},
  };
  arrange();
  return api;
}
