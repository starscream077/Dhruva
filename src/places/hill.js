// The hill above the forest: the place of scene 5, the star, at midnight, and of scene 7, the dawn after it.
// This file builds it and gives it light. What happens there is in hill.star.js and hill.dawn.js.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './hill.world.js';
import { clamp, smooth } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto } from '../engine/sky.js';
import { makeNightSky } from '../engine/nightsky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeWater } from '../engine/water.js';
import { createStar, STAR_SOUNDS } from './hill.star.js';
import { createDawn, DAWN_SOUNDS, DAWN_MODELS } from './hill.dawn.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const soundsOf = scene => ['tanpura', 'steps', 'splash', 'night', 'wind', 'brook', ...scene === 'dawn' ? DAWN_SOUNDS : STAR_SOUNDS];
const SHADOWS = { middle: [0, 10, 0], left: -36, right: 36, bottom: -26, top: 26, near: 1, far: 130, distance: 62 };
// Moonlight. It is brighter up on the bare hill than below under the trees.
const NIGHT = { sun: [.86, 1.06, 1.42], sky: [.108, .136, .202], zenith: [.0034, .0060, .0155], horizon: [.018, .027, .049], cloud: [.105, .130, .185], mist: [.060, .078, .118], exposure: 2.0 };
// The sun has just come up where the moon stood, so the same shadows and the same stored light are right for it.
const MORNING = { sun: [9.6, 5.5, 2.3], sky: [.46, .58, .92], zenith: [.060, .180, .460], horizon: [1.45, .74, .30], cloud: [1.10, .70, .50], mist: [.90, .56, .34], exposure: .84 };
const FLAME = [1, .52, .19], FIREFLIES = [.95, 1, .50]; // colours of light

let here = null; // everything that exists only while the player is in this place

// the numbers that shaders need to know about this place
function describe(U, day) {
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, -1e4);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uHaze.value.set(0, 0, 1e4, 2e4);
  U.uClearing.value.set(0, 0, 1, 0);
  U.uAir.value = .0016;
  U.uHigh.value.set(4, 15);
  U.uWaterFrom.value.set(W.SPRING - .3, 3.4);
  U.uRoom.value.set(-1, 0, 0, 0);
  U.uIndoor.value.set(.12, .02, .7, .3);
  U.uCentre.value.set(0, 0);
  U.uLampEnd.value = -1e4;
  U.uLampLid.value.set(9, 8, .3);
  U.uLampFar.value = 0;
  U.uWater.value.set(W.WATER.level, 0, W.WATER.slope, 1);
  // the stream mirrors a dark sky with a moon in it
  U.uDomeTint.value.setRGB(.010, .014, .024);
  U.uDomeTop.value.setRGB(.030, .044, .078);
  U.uDomeSun.value.setRGB(.05, .062, .085);
  if (day) { U.uDomeTint.value.setRGB(.5, .5, .5); U.uDomeTop.value.setRGB(.42, .52, .70); U.uDomeSun.value.setRGB(1, .70, .42); }
}

export default {
  id: 'hill',
  sounds: soundsOf('star'),
  bed: { night: .45, brook: .1, wind: .05, tanpura: 0 },
  files: scene => [...scene === 'dawn' ? DAWN_MODELS.map(name => `models/${name}.glb`) : [], ...['hill_static.png', 'hill_ground.webp'].map(name => './tex/' + name), ...soundsOf(scene).map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`)],

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine, day = ctx.scene === 'dawn', SOUNDS = this.sounds = soundsOf(ctx.scene), LIGHT = day ? MORNING : NIGHT;
    this.bed = day ? { wind: .16, brook: .12 } : { night: .45, brook: .1, wind: .05, tanpura: 0 };
    const total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total);
    const [tex, baked] = await Promise.all([
      loadTextures(TEXTURES, engine, tick),
      loadBakedLight('hill_static.png', 'hill_ground.webp', tick),
      sound.load(SOUNDS, tick),
    ]);

    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(...LIGHT.sun));
    describe(U, day);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    progress(.64, 'Growing the pines');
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
    // light for these two is stored by corner number, one after the other, so the order matters
    solid(world.stone, dress(engine, 'stone', { baked: true, base: 0, a: tex.stone, n: tex.stone_n, dry: day ? .22 : 0 }));
    solid(world.roots, dress(engine, 'bark', { baked: true, base: world.stone.count, a: tex.bark1, n: tex.bark1_n, tile: [2, .9], tint: [1.0, .97, .92] }));
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.litter, n: tex.litter_n, c: tex.moss, mn: tex.moss_n }), false, 5); // after the plants: what they hide need not be worked out
    progress(.76);
    await rest();
    const flocks = new Flocks(engine, root, tex.leaves);
    plantForest(flocks, engine, tex, W.TREES, world);
    progress(.85, 'Lighting the stars');
    await rest();
    const water = makeWater(engine, W.buildStream(), tex.env, W.BREAKS, [.030, .042, .050]), sky = makeNightSky(engine, { peaks: W.buildPeaks() });
    sky.zenith.setRGB(...LIGHT.zenith);
    sky.horizon.setRGB(...LIGHT.horizon);
    sky.cloud.setRGB(...LIGHT.cloud);
    root.add(water.mesh, sky.group);

    here = { root, flocks, water, sky, skyLight, day, shown: 0, shared: tex, textures: [baked.stones, baked.ground, water.ripples] };
    this.blocks = [...W.BLOCKS.map(b => [...b]), ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2])];
    here.star = day ? await createDawn(ctx, { root, blocks: this.blocks }) : createStar(ctx, { root, sky, blocks: this.blocks });
    progress(.92, 'Waiting for midnight');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  // main views to draw once behind the loading screen, so nothing is prepared for the first time during the walk
  rehearsal: [[6, 2, 30, 0], [-5, 7, 20, .4], [0, 17, -5, .3], [0, 24.2, -24, 0], [0, 24.2, -24, Math.PI]],

  blocks: [],
  floorAt: W.floorAt,
  canStand: W.canStand,
  surfaceAt: (x, z) => W.onRock(x, z) ? 'stone' : W.inWater(x, z) ? 'water' : 'leaves',

  title(ctx, t) {
    const { camera } = ctx.engine;
    camera.position.set(1.6 + .25 * Math.sin(t * .05), W.groundH(1.6, -21.4) + 1.15, -21.4);
    const a = aimAt(camera.position, 0, camera.position.y + 2.7, -31);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    here.star.idle(clamp(t - here.shown, 0, .05));
    here.shown = t;
  },

  enter({ player }) {
    if (here.day) { here.star.begin(); return; }
    const [x, z] = W.wayPoint(1.4), [ax, az] = W.wayPoint(9), floor = W.floorAt(x, z), a = aimAt({ x, y: floor + 1.62, z }, ax, W.floorAt(ax, az) + 1.5, az);
    player.stand(x, z, floor, a.yaw, a.pitch);
    here.star.begin();
  },

  guide: () => here.star.guide(),
  update(ctx, dt) { here.star.update(dt); },
  voice: () => here.star.command(),
  goal: () => here.star.goal(),
  get tale() { return here.star.tale; },

  // Moonlight, stars and fireflies for the moment `time`.
  light(ctx, time) {
    if (here.day) { this.daylight(ctx, time); return; }
    const { U, sun, camera } = ctx.engine, { look, size } = ctx.pipeline, { sky, star } = here, { swarm } = star, s = star.sky;
    if (here.posed) { here.posed = false; star.pose(); }
    const high = smooth(1, 17, camera.position.y), roams = swarm.glow > .01 && swarm.dots.visible;
    U.uSunC.value.setRGB(...NIGHT.sun).multiplyScalar(s.moon);
    sun.color.copy(U.uSunC.value);
    U.uSkyC.value.setRGB(...NIGHT.sky).multiplyScalar((1 + .75 * (1 - high)) * (.6 + .4 * s.moon));
    U.uAmb.value.setRGB(...NIGHT.mist).multiplyScalar(.6 + .4 * s.moon);
    U.uWet.value = .85 - .55 * high;
    U.uGale.value = star.gale;
    U.uRoams.value = 1;
    U.uLampC.value.setRGB(...FIREFLIES);
    U.uLampP.value.copy(swarm.middle);
    U.uLit.value.set(roams ? .42 * swarm.glow * star.glow : 0, 0, time, 1);
    sky.time.value = time;
    sky.pixels.value = size.height;
    sky.turn.value = s.turn;
    sky.trail.value = s.trail;
    sky.shine.value = 7.8 * s.shine;
    sky.milky.value = s.milky;
    sky.moon.value = s.moon;
    sky.cloud.setRGB(...NIGHT.cloud).multiplyScalar(.35 + .65 * s.moon);
    sky.star.value = s.star;
    sky.ring.set(...s.ring);
    star.pixels(size.height);
    look.warmth.value = .1;
    look.colour.value = .66;
    U.uAir.value = .0045 - .0042 * high;
    look.exposure.value = NIGHT.exposure * s.exposure;
  },

  // The first sun over the clouds. `white` is what is left of the vision.
  daylight(ctx, time) {
    const { U, sun, camera } = ctx.engine, { look, size } = ctx.pipeline, { sky, star } = here, s = star.sky;
    if (here.posed) { here.posed = false; star.pose(); }
    const high = smooth(1, 17, camera.position.y);
    U.uSunC.value.setRGB(...MORNING.sun);
    sun.color.copy(U.uSunC.value);
    U.uSkyC.value.setRGB(...MORNING.sky).multiplyScalar(1 + .3 * (1 - high));
    U.uAmb.value.setRGB(...MORNING.mist);
    U.uWet.value = .30;
    U.uGale.value = star.gale;
    U.uRoams.value = 1;
    U.uLit.value.set(0, 0, time, 1);
    sky.time.value = time;
    sky.pixels.value = size.height;
    sky.turn.value = .6;
    sky.trail.value = sky.milky.value = 0;
    sky.shine.value = 1.2 * s.stars;
    sky.star.value = s.star;
    sky.moon.value = 1.3;
    sky.ring.set(0, 0, 1, 0);
    star.pixels(size.height);
    look.warmth.value = .8;
    look.colour.value = 1.16;
    U.uAir.value = .0030 - .0024 * high;
    look.exposure.value = MORNING.exposure * (1 + 40 * s.white ** 3);
    if (s.white > 0) U.uThick.value = Math.max(U.uThick.value, .5 * s.white ** 2);
    else if (star.thick) { U.uThick.value = 0; star.thick = false; }
  },

  sift(all) { here.flocks.sift(all); },
  cameraJumped() { here?.flocks.forget(); },
  lean(yes) { here?.flocks.lean(yes); },

  reset() { here.star.reset(); },
  get star() { return here?.star; }, // for play tests
  // for test pictures: a moment of the night by name (see `pretend` in hill.star.js)
  pretend(name) { here.star.pretend(name); here.posed = true; },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    here.star.leave();
    U.uThick.value = 0;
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
    ctx.pipeline.look.colour.value = 1.10;
    ctx.pipeline.look.warmth.value = 0;
    U.uAir.value = .0095;
    U.uHigh.value.set(1e4, 2e4);
    U.uWaterFrom.value.set(-1e4, 1e4);
    here = null;
  },
};
