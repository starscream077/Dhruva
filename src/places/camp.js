// The camp beside the stream: the place of scene 1 (and of scene 3, the snare, from Stage 5 on).
// This file builds it and gives it light, from sunset to night. What happens there in scene 1 is in camp.evening.js.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './camp.world.js';
import { noise, clamp } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight } from '../engine/assets.js';
import { lightFromPhoto, makeDome, makeStars } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeFire, makeMotes } from '../engine/effects.js';
import { makeWater } from '../engine/water.js';
import { createEvening, EVENING_SOUNDS } from './camp.evening.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'steps', 'stream', 'night', 'fire', ...EVENING_SOUNDS];
const START_Z = 13.2;           // where the walk in ends and play begins
const FIRE_LIGHT = 20;          // how strongly the fire shines when it burns well
const SHADOWS = { middle: [0, 2, -1], left: -19, right: 19, bottom: -9, top: 17, near: 1, far: 95, distance: 50 };

// The light of the evening. `at` runs from 0, golden sunset, to 1, night with a moon.
//   sun: the sun or the moon         sky: light from all around     tint, top, glow: the backdrop (see engine.js)
//   mist: colour of the mist         exposure: how far the eye has got used to the dark
const EVENING = [
  { at: 0, sun: [11.5, 5.0, 1.6], sky: [1.35, 1.0, .74], tint: [.78, .45, .23], top: [.42, .27, .24], glow: [.80, .34, .10], mist: [.56, .38, .28], exposure: .98, stars: 0 },
  { at: .4, sun: [7.5, 2.3, .5], sky: [.82, .60, .55], tint: [.48, .25, .17], top: [.26, .16, .22], glow: [.80, .22, .06], mist: [.40, .25, .26], exposure: 1.1, stars: 0 },
  { at: .65, sun: [0, 0, 0], sky: [.21, .21, .29], tint: [.09, .10, .15], top: [.06, .08, .17], glow: [.12, .06, .07], mist: [.095, .115, .20], exposure: 1.65, stars: .15 },
  { at: 1, sun: [.75, 1.0, 1.45], sky: [.060, .070, .105], tint: [.010, .015, .028], top: [.007, .012, .030], glow: [.05, .07, .11], mist: [.030, .045, .085], exposure: 2.0, stars: 1 },
];

let here = null; // everything that exists only while the player is in this place

// the numbers that shaders need to know about this place
function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, 1e4);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uHaze.value.set(0, -2, 15, 42);
  U.uClearing.value.set(.2, -2, 70, .62);
  U.uRoom.value.set(-1, 0, 0, 0);
  U.uIndoor.value.set(.12, .02, .7, .3);
  U.uCentre.value.set(...W.FIRE);
  U.uLampEnd.value = -1e4;
  U.uLampLid.value.set(9, 8, .3);
  U.uLampFar.value = 6;
  U.uWater.value.set(W.WATER.level, W.WATER.slope, 0, 1);
}

// a pebble: a squashed ball with few corners, uneven through the way it is turned
function pebble(rows, sides) {
  const m = { p: [], n: [], uv: [], k: [], i: [] };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
    const a = j / rows * Math.PI, b = i / sides * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b), r = 1 + .16 * noise(x * 1.7, y * 1.7, z * 1.7);
    m.p.push(x * r, y * r * .62, z * r * .8);
    m.n.push(x, y, z);
    m.uv.push(0, 0);
    m.k.push(0);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const q = j * (sides + 1) + i, r = q + sides + 1; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return m;
}

export default {
  id: 'camp',

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine;
    const total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total);
    const [tex, baked] = await Promise.all([
      loadTextures(TEXTURES, engine, tick),
      loadBakedLight('camp_static.png', 'camp_ground.webp', tick),
      sound.load(SOUNDS, tick),
    ]);

    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(...EVENING[0].sun));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    root.add(makeDome(engine, tex.env));
    const stars = makeStars(2600);
    root.add(stars.dots);
    progress(.64, 'Growing the forest');
    await rest();

    const world = W.buildWorld();
    progress(.72);
    await rest();
    const solid = (shape, material, cast = true, order = 0) => {
      const mesh = new THREE.Mesh(toGeometry(shape), material);
      mesh.castShadow = cast;
      mesh.renderOrder = order;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    };
    // light for these three is stored by corner number, one after the other, so the order matters
    const stones = world.stone.count, roots = world.roots.count;
    solid(world.stone, dress(engine, 'stone', { baked: true, base: 0, a: tex.stone, n: tex.stone_n }));
    solid(world.roots, dress(engine, 'bark', { baked: true, base: stones, a: tex.bark1, n: tex.bark1_n, tile: [2, .9], tint: [1.15, 1.08, .98] }));
    solid(world.liana, dress(engine, 'bark', { baked: true, base: stones + roots, a: tex.bark0, n: tex.bark0_n, tile: [1, .8], tint: [.8, .75, .65] }));
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.litter, n: tex.litter_n, c: tex.moss, mn: tex.moss_n }), false, 5); // after the plants: what they hide need not be worked out
    progress(.76);
    await rest();
    const flocks = new Flocks(engine, root, tex.leaves);
    plantForest(flocks, engine, tex, W.TREES, world);
    flocks.add(world.inst.pebble, ([x, y, z, scale, angle, chance], position, turn, size) => {
      position.set(x, y, z);
      turn.set((chance - .5) * .7, angle, (chance * 7 % 1 - .5) * .7);
      size.set(scale * (.9 + .5 * (chance * 13 % 1)), scale, scale);
    }, [{ geometry: toGeometry(pebble(6, 9)), material: dress(engine, 'stone', { a: tex.stone, n: tex.stone_n, dry: .5 }), cast: false, order: 2 }],
    [{ geometry: toGeometry(pebble(3, 6)), material: dress(engine, 'stone', { a: tex.stone, n: tex.stone_n, dry: .5 }), cast: false, order: 2 }], { simplify: 4, vanish: 16 });
    progress(.85, 'Letting the stream in');
    await rest();
    const water = makeWater(engine, W.buildStream(), tex.env, W.BREAKS);
    root.add(water.mesh);
    const fire = makeFire(engine, [W.FIRE[0], W.groundH(...W.FIRE), W.FIRE[1]]);
    root.add(fire.group);
    const motes = makeMotes(engine, engine.slow ? 260 : engine.phone ? 420 : 700, { x: 0, half: 10, height: 5, z: -11, length: 24 });
    root.add(motes.dots);

    here = { root, flocks, fire, motes, stars, water, skyLight, dusk: 0, toDusk: 0, duskSpeed: 1, shown: 0, textures: [...Object.values(tex), baked.stones, baked.ground, water.ripples] };
    this.blocks = [
      [W.ROCK[0], W.ROCK[1], W.ROCK[2] * .98], [5.05, -3.05, .55], [2.75, -3.05, .34], [-5.6, -3.4, .75], [-6.9, -4.3, .5], [8.3, 4.9, .8], [-7.2, 1.2, .7],
      [W.SEAT[0], W.SEAT[1], .55], [W.PERCH[0] - .75, W.PERCH[2] - .25, .34], [...W.FIRE, .62],
      ...[0, .17, .33, .5, .67, .83, 1].map(t => [...[0, 1].map(k => W.LOG[0][k] + (W.LOG[1][k] - W.LOG[0][k]) * t), .36]),
      ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2]),
    ];
    here.evening = await createEvening(ctx, { root, tex, fire, blocks: this.blocks, dusk: () => here.dusk, setDusk(to, seconds) { here.toDusk = to; here.duskSpeed = 1 / seconds; } });
    progress(.92, 'Waiting for sunset');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  // main views to draw once behind the loading screen, so nothing is prepared for the first time during the walk
  rehearsal: [[1, 1.6, 14, 0], [.5, 1.6, 5, 0], [.7, 1.2, -2.5, 0], [0, 1.6, 0, Math.PI]],

  blocks: [],
  floorAt: W.floorAt,
  canStand: W.canStand,
  surfaceAt: (x, z) => W.onWetStone(x, z) ? 'stone' : 'leaves',

  title({ engine: { camera } }, t) {
    camera.position.set(W.pathX(17) + .3 * Math.sin(t * .05), 1.0, 17.0);
    const a = aimAt(camera.position, -1.4, 2.9, -4);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    this.live(t);
  },
  live(t) { here.evening.idle(clamp(t - here.shown, 0, .05)); here.shown = t; },

  // from the low title view up to standing height, a few steps along the path
  arrive({ engine: { camera }, player, calm }, t) {
    const k = Math.min(1, t / (calm ? .1 : 5.5)), q = k * k * (3 - 2 * k), z = 17 - (17 - START_Z) * q, x = W.pathX(z);
    camera.position.set(x, 1 + (W.groundH(x, z) + 1.62 - 1) * q, z);
    const a = aimAt(camera.position, -1.4 + 1.2 * q, 2.9 - 1.5 * q, -4);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    this.live(t);
    if (k < 1) return false;
    player.stand(x, z, W.groundH(x, z), a.yaw, a.pitch);
    here.evening.begin();
    return true;
  },

  enter({ player }) {
    const z = START_Z, x = W.pathX(z), floor = W.groundH(x, z), a = aimAt({ x, y: floor + 1.62, z }, -.2, 1.4, -4);
    player.stand(x, z, floor, a.yaw, a.pitch);
    here.evening.begin();
  },

  guide: () => here.evening.guide(),
  update(ctx, dt) {
    here.dusk += clamp(here.toDusk - here.dusk, -dt * here.duskSpeed, dt * here.duskSpeed);
    here.evening.update(dt);
  },
  voice: () => here.evening.command(),
  lessons: () => here.evening.lessons(),
  goal: () => here.evening.goal(),

  // The light of this moment: sun, sky, backdrop, mist and fire.
  light(ctx, time) {
    const { U, sun } = ctx.engine, look = ctx.pipeline.look, { fire, stars, dusk } = here;
    let i = 0;
    while (i < EVENING.length - 2 && EVENING[i + 1].at < dusk) i++;
    const a = EVENING[i], b = EVENING[i + 1], k = clamp((dusk - a.at) / (b.at - a.at));
    const mix = (color, name) => color.setRGB(a[name][0] + (b[name][0] - a[name][0]) * k, a[name][1] + (b[name][1] - a[name][1]) * k, a[name][2] + (b[name][2] - a[name][2]) * k);
    mix(U.uSunC.value, 'sun');
    sun.color.copy(U.uSunC.value);
    mix(U.uSkyC.value, 'sky');
    mix(U.uDomeTint.value, 'tint');
    mix(U.uDomeTop.value, 'top');
    mix(U.uDomeSun.value, 'glow');
    mix(U.uAmb.value, 'mist');
    stars.shine.value = 5 * (a.stars + (b.stars - a.stars) * k);
    if (here.evening.night > 0) { // above the trees, between two days: only the sky
      U.uSunC.value.setScalar(0);
      U.uDomeSun.value.setScalar(0);
      U.uDomeTint.value.setScalar(0);
      U.uAmb.value.multiplyScalar(.3);
      stars.shine.value = 70;
    }
    stars.time.value = time;
    stars.turn.value = here.evening.night * .045;
    stars.pixels.value = fire.pixels.value = here.motes.pixels.value = ctx.pipeline.size.height;
    const flicker = 1 + .09 * Math.sin(time * 9.3) * Math.sin(time * 3.7 + 1) + .07 * Math.sin(time * 19.1) + .04 * Math.sin(time * 31.7);
    fire.show(here.evening.state.began < 0);
    fire.wind.value = .12 * Math.sin(time * .7) + .06 * Math.sin(time * 1.9);
    const flame = Math.max(fire.burn.value, here.evening.spark);
    U.uLit.value.set(FIRE_LIGHT * flame * flicker + 1.1 * fire.coals.value * (1 - flame), dusk > .7 ? (dusk - .7) * 1.5 : 0, time, 1);
    look.warmth.value = .25 + .75 * flame * dusk;
    look.exposure.value = (a.exposure + (b.exposure - a.exposure) * k) * (1 - .15 * flame * dusk);
  },

  sift(all) { here.flocks.sift(all); },
  cameraJumped() { here?.flocks.forget(); },
  // a struggling phone gets simpler far plants and half the dust
  lean(yes) { if (!here) return; here.flocks.lean(yes); here.motes.thin(yes); },

  // back to the first moment of the evening
  reset() { here.dusk = here.toDusk = 0; here.duskSpeed = 1; here.evening.reset(); },
  get evening() { return here?.evening; }, // for play tests
  // for test pictures: how the camp looks at this point of the evening, by name (see `pictures` in camp.evening.js)
  pretend(name) { here.dusk = here.toDusk = here.evening.pretend(name); here.evening.idle(.03); },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    ctx.sound.forget(SOUNDS.filter(name => name.startsWith('voice/')));
    here.evening.leave();
    scene.remove(here.root);
    here.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.(); });
    here.flocks.dispose();
    here.textures.forEach(t => t.dispose());
    here.skyLight.dispose();
    here.shadow.dispose();
    scene.environment = null;
    U.uBakeS.value = U.uBakeG.value = U.uShadow.value = U.uGloss.value = null;
    U.uLit.value.set(0, 0, 0, 1);
    here = null;
  },
};
