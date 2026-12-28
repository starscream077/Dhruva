// The camp beside the stream: the place of scene 1, the first evening, and of scene 3, the snare, one day later.
// This file builds it and gives it light. What happens there is in camp.evening.js and camp.snare.js; ctx.scene says which one it is built for.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './camp.world.js';
import { clamp } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto, makeDome, makeStars } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeFire, makeMotes } from '../engine/effects.js';
import { makeWater } from '../engine/water.js';
import { makeRain } from '../engine/rain.js';
import { createStorm } from '../engine/storm.js';
import { createEvening, EVENING_SOUNDS } from './camp.evening.js';
import { createPractice, PRACTICE_SOUNDS } from './camp.bow.js';
import { createSnare, SNARE_SOUNDS, SNARE_MODELS } from './camp.snare.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'steps', 'stream', 'night', 'fire'];
const soundsOf = scene => [...SOUNDS, ...{ snare: SNARE_SOUNDS, bow: PRACTICE_SOUNDS, demon: PRACTICE_SOUNDS }[scene] ?? EVENING_SOUNDS];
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
  { at: 1, sun: [.20, .27, .40], sky: [.060, .071, .108], tint: [.0045, .007, .013], top: [.003, .0055, .014], glow: [.006, .009, .015], mist: [.013, .019, .036], exposure: 2.05, stars: 7 },
];

// The second evening, from a grey dusk (0) through the first rain (.5) to a night of storm (1). No stars, and nothing that throws a shadow.
const GREY = [
  { at: 0, sun: [1.0, .74, .58], sky: [.56, .57, .64], tint: [.22, .22, .25], top: [.22, .24, .30], glow: [.22, .13, .10], mist: [.25, .26, .31], exposure: 1.55, stars: 0 },
  { at: .5, sun: [.18, .19, .24], sky: [.31, .34, .42], tint: [.095, .105, .14], top: [.085, .10, .145], glow: [.04, .035, .045], mist: [.11, .13, .18], exposure: 1.85, stars: 0 },
  { at: 1, sun: [.16, .21, .31], sky: [.175, .215, .305], tint: [.032, .041, .064], top: [.030, .040, .066], glow: [.014, .018, .030], mist: [.052, .068, .105], exposure: 2.2, stars: 0 },
];
// For trying the bow: a clear, plain afternoon. The targets stand against the sun, so golden light and mist would hide the arrows.
const CLEAR = [0, 1].map(at => ({ at, sun: [4.4, 3.9, 3.2], sky: [1.35, 1.36, 1.36], tint: [.36, .40, .36], top: [.34, .42, .52], glow: [.06, .05, .035], mist: [.34, .39, .40], exposure: 1.02, stars: 0 }));
// The morning after the first night: pale, with mist over the water. He wakes where he fell asleep.
const MORNING = [0, 1].map(at => ({ at, sun: [3.0, 2.7, 2.2], sky: [1.12, 1.16, 1.14], tint: [.42, .47, .42], top: [.34, .41, .48], glow: [.14, .12, .085], mist: [.37, .42, .43], exposure: 1.0, stars: 0 }));
const FLAME = [1, .52, .19], FIREFLIES = [.95, 1, .60]; // colours of light
const FLASH = { sun: [4.6, 5.6, 7.8], sky: [.34, .41, .58], dome: [.20, .24, .35], mist: [.10, .125, .19] }; // what one flash of lightning adds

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

export default {
  id: 'camp',
  sounds: soundsOf('camp'),
  files: scene => [...scene === 'snare' ? SNARE_MODELS.map(name => `models/${name}.glb`) : [], ...soundsOf(scene).map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`)],

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine, second = ctx.scene === 'snare', practice = ctx.scene === 'bow' || ctx.scene === 'demon', TIMES = practice ? CLEAR : second ? GREY : EVENING, SOUNDS = this.sounds = soundsOf(ctx.scene);
    this.bed = second ? { forest: .55, tanpura: .16 } : undefined;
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
    engine.setSun(W.SUN, new THREE.Color(...TIMES[0].sun));
    describe(U);
    if (practice) U.uClearing.value.set(.5, -1, 420, .93); // hardly any mist between him and the targets
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    root.add(makeDome(engine, tex.env));
    const stars = makeStars(2600);
    root.add(stars.dots);
    progress(.64, 'Growing the forest');
    await rest();

    const world = W.buildWorld(second);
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
    world.woods = plantForest(flocks, engine, tex, W.TREES, world);
    progress(.85, 'Letting the stream in');
    await rest();
    const water = makeWater(engine, W.buildStream(), tex.env, W.BREAKS);
    root.add(water.mesh);
    const fire = makeFire(engine, [W.FIRE[0], W.groundH(...W.FIRE), W.FIRE[1]]);
    root.add(fire.group);
    const motes = makeMotes(engine, engine.slow ? 260 : engine.phone ? 420 : 700, { x: 0, half: 10, height: 5, z: -11, length: 24 });
    root.add(motes.dots);

    let rain = null, storm = null;
    if (second) {
      storm = createStorm(ctx);
      rain = makeRain(engine, { roofs: [W.HUT_ROOF], ground(x, z, out) { const wet = W.across(x, z) < 1, stone = W.onWetStone(x, z); out[0] = wet && !stone ? W.waterY(x) : W.floorAt(x, z); out[1] = stone ? 1 : wet ? 2 : 0; } });
      root.add(rain.group);
    }
    here = { root, flocks, fire, rain, storm, TIMES, motes, stars, water, skyLight, dusk: 0, toDusk: 0, duskSpeed: 1, shown: 0, shared: tex, textures: [baked.stones, baked.ground, water.ripples] };
    this.blocks = [
      [W.ROCK[0], W.ROCK[1], W.ROCK[2] * .98], [5.05, -3.05, .55], [2.75, -3.05, .34], [-5.6, -3.4, .75], [-6.9, -4.3, .5], [8.3, 4.9, .8], [-7.2, 1.2, .7],
      [W.SEAT[0], W.SEAT[1], .55], [W.PERCH[0] - .75, W.PERCH[2] - .25, .34], [...W.FIRE, .62],
      ...[0, .17, .33, .5, .67, .83, 1].map(t => [...[0, 1].map(k => W.LOG[0][k] + (W.LOG[1][k] - W.LOG[0][k]) * t), .36]),
      ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2]),
    ];
    here.evening = await ({ snare: createSnare, bow: createPractice, demon: createPractice }[ctx.scene] ?? createEvening)(ctx, { rain, storm, world, root, tex, fire, blocks: this.blocks, dusk: () => here.dusk, setDusk(to, seconds) { here.toDusk = to; here.duskSpeed = 1 / seconds; } });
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
    if (here.storm) this.weather(ctx, dt);
  },
  weather({ engine, player }, dt) { here.storm.update(dt); here.rain.update(dt, engine.camera.position, player.yaw); },
  voice: () => here.evening.command(),
  lessons: () => here.evening.lessons(),
  goal: () => here.evening.goal(),
  // story mode: the next thing he does by himself (storymode.js). Only in the first evening so far, and the morning after it
  get tale() { return here.evening.tale; },

  // The light of this moment: sun, sky, backdrop, mist and fire.
  light(ctx, time) {
    const { U, sun } = ctx.engine, look = ctx.pipeline.look, { fire, stars, dusk } = here;
    const { rain, storm } = here, TIMES = here.evening.morning ? MORNING : here.TIMES;
    let i = 0;
    while (i < TIMES.length - 2 && TIMES[i + 1].at < dusk) i++;
    const a = TIMES[i], b = TIMES[i + 1], k = clamp((dusk - a.at) / (b.at - a.at));
    const mix = (color, name) => color.setRGB(a[name][0] + (b[name][0] - a[name][0]) * k, a[name][1] + (b[name][1] - a[name][1]) * k, a[name][2] + (b[name][2] - a[name][2]) * k);
    mix(U.uSunC.value, 'sun');
    mix(U.uSkyC.value, 'sky');
    mix(U.uDomeTint.value, 'tint');
    mix(U.uDomeTop.value, 'top');
    mix(U.uDomeSun.value, 'glow');
    mix(U.uAmb.value, 'mist');
    if (storm) {
      const f = storm.flash, add = (color, [r, g, b]) => { color.r += r * f; color.g += g * f; color.b += b * f; };
      add(U.uSunC.value, FLASH.sun);
      add(U.uSkyC.value, FLASH.sky);
      add(U.uDomeTint.value, FLASH.dome);
      add(U.uDomeTop.value, FLASH.dome);
      add(U.uAmb.value, FLASH.mist);
      U.uWet.value = here.evening.wet;
      U.uGale.value = 1 + 1.6 * rain.amount;
      rain.pixels.value = ctx.pipeline.size.height;
      if (here.posed) for (let n = 0; n < 12; n++) rain.update(.05, ctx.engine.camera.position, ctx.engine.camera.rotation.y); // a test picture has no time before it
    }
    sun.color.copy(U.uSunC.value);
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
    here.evening.posing?.();
    fire.wind.value = (storm ? .35 : 0) + .12 * Math.sin(time * .7) + .06 * Math.sin(time * 1.9);
    const flame = Math.max(fire.burn.value, here.evening.spark);
    U.uLit.value.set(FIRE_LIGHT * flame * flicker + 1.1 * fire.coals.value * (1 - flame), dusk > .7 && !rain ? (dusk - .7) * 1.5 : 0, time, 1);
    const { swarm } = here.evening, roams = rain && swarm.glow > .01 && swarm.dots.visible; // the fireflies are the only light once the fire is out
    if (rain) {
      here.evening.pixels(ctx.pipeline.size.height);
      U.uRoams.value = roams ? 1 : 0;
      U.uLampC.value.setRGB(...roams ? FIREFLIES : FLAME);
      if (roams) { U.uLampP.value.copy(swarm.middle); U.uLit.value.x = .5 * swarm.glow; } else U.uLampP.value.set(...W.LAMP);
    }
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
  pretend(name) { here.dusk = here.toDusk = here.evening.pretend(name); here.evening.idle(.03); here.posed = !!here.rain; },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    here.evening.leave();
    ctx.engine.clear(here.root);
    here.flocks.dispose();
    handOver(here.shared);
    here.textures.forEach(t => t.dispose());
    here.skyLight.dispose();
    here.shadow.dispose();
    scene.environment = null;
    U.uBakeS.value = U.uBakeG.value = U.uShadow.value = U.uGloss.value = null;
    U.uLit.value.set(0, 0, 0, 1);
    U.uLampC.value.setRGB(...FLAME);
    U.uRoams.value = U.uWet.value = 0;
    U.uGale.value = 1;
    here = null;
  },
};
