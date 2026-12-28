// The river and the pond under the waterfall: the place of scene 2, on a bright morning.
// This file builds it and gives it light. What happens there is in river.morning.js.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './river.world.js';
import { clamp } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto, makeDome } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeMotes } from '../engine/effects.js';
import { makeWater } from '../engine/water.js';
import { makeWaterfall } from '../engine/waterfall.js';
import { createMorning, MORNING_SOUNDS, MORNING_MODELS } from './river.morning.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'steps', 'river', 'fall_far', 'fall', ...MORNING_SOUNDS];
const SUNLIGHT = [15.5, 12.8, 9.2], SHADOWS = { middle: [-1, 0, -3], left: -20, right: 20, bottom: -12, top: 25, near: 1, far: 112, distance: 62 };
const START = 1.8;              // metres along the way where he begins

let here = null; // everything that exists only while the player is in this place

// the numbers that shaders need to know about this place
function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, -15);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uAmb.value.set(.60, .74, .88);
  U.uHaze.value.set(-3, -4, 34, 70);
  U.uClearing.value.set(-3, -2, 1200, .80);
  U.uRoom.value.set(-1, 0, 0, 0);
  U.uIndoor.value.set(.12, .02, .7, .3);
  U.uCentre.value.set(0, 0);
  U.uLampEnd.value = -1e4;
  U.uLampLid.value.set(9, 8, .3);
  U.uLampFar.value = 0;
  U.uWater.value.set(W.WATER.level, 0, W.WATER.slope, 1);
  U.uFall.value.set(W.FALL.x, W.FALL.foot, 2.9, W.FALL.top);
  U.uSpray.value.set(W.FALL.x - .9, W.waterY(0, W.FALL.foot) + 1.1, W.FALL.foot + 1.2, 5.8);
  U.uSkyC.value.set(1.0, 1.04, 1.12);
  U.uDomeTint.value.set(1, 1, 1);
  U.uDomeTop.value.set(.98, 1.20, 1.44);
  U.uDomeSun.value.set(1, .84, .60);
}

export default {
  id: 'river',
  sounds: SOUNDS,
  files: [
    ...['river_static.png', 'river_ground.webp'].map(name => './tex/' + name), ...MORNING_MODELS.map(name => `models/${name}.glb`),
    ...SOUNDS.map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`),
  ],

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine;
    const total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total);
    const [tex, baked] = await Promise.all([
      loadTextures(TEXTURES, engine, tick),
      loadBakedLight('river_static.png', 'river_ground.webp', tick),
      sound.load(SOUNDS, tick),
    ]);

    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(...SUNLIGHT));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    root.add(makeDome(engine, tex.env));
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
    solid(world.stone, dress(engine, 'stone', { baked: true, base: 0, a: tex.stone, n: tex.stone_n }), true, 4.6); // the cliff is large and mostly behind trees: drawn after them
    solid(world.roots, dress(engine, 'bark', { baked: true, base: stones, a: tex.bark1, n: tex.bark1_n, tile: [2, .9], tint: [1.15, 1.08, .98] }));
    solid(world.liana, dress(engine, 'bark', { baked: true, base: stones + roots, a: tex.bark0, n: tex.bark0_n, tile: [1, .8], tint: [.8, .75, .65] }));
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.litter, n: tex.litter_n, c: tex.moss, mn: tex.moss_n }), false, 5); // after the plants: what they hide need not be worked out
    progress(.76);
    await rest();
    const flocks = new Flocks(engine, root, tex.leaves);
    plantForest(flocks, engine, tex, W.TREES, world);
    flocks.letSunIn(W.SUNNY.map(([x, z, r]) => [x, W.groundH(x, z), z, r]), W.SUN); // on the mangoes
    progress(.85, 'Letting the river in');
    await rest();
    const water = makeWater(engine, W.buildRiver(), tex.env, W.BREAKS, [.050, .082, .062]);
    const { FALL } = W, fall = makeWaterfall(engine, { lip: [FALL.x, FALL.top, FALL.z], half: FALL.half, foot: W.waterY(FALL.x, FALL.foot), reach: FALL.foot - FALL.z });
    const motes = makeMotes(engine, engine.slow ? 260 : engine.phone ? 420 : 700, { x: 0, half: 10, height: 5, z: -22, length: 42 });
    root.add(water.mesh, fall.group, motes.dots);

    here = { root, flocks, motes, water, fall, skyLight, shown: 0, shared: tex, textures: [baked.stones, baked.ground, water.ripples] };
    this.blocks = [...W.BLOCKS.map(b => [...b]), ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2])];
    here.morning = await createMorning(ctx, { root, tex, blocks: this.blocks });
    progress(.92, 'Waiting for the morning');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  // main views to draw once behind the loading screen, so nothing is prepared for the first time during the walk
  rehearsal: [[-17, 1.6, 5.3, -2.2], [-.2, 1.6, 12.8, 0], [0, 1.6, -8, 0], [-1.5, 1.6, -16, -.7]],

  blocks: [],
  floorAt: W.floorAt,
  canStand: W.canStand,
  surfaceAt: (x, z) => W.onWetStone(x, z) ? 'stone' : W.inWater(x, z) ? 'water' : 'leaves',

  title({ engine: { camera } }, t) {
    const z = -8.2, x = W.pathX(z) + .9;
    camera.position.set(x + .25 * Math.sin(t * .05), W.groundH(x, z) + 1.25, z);
    const a = aimAt(camera.position, 3.0, 3.1, -25);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    here.morning.idle(clamp(t - here.shown, 0, .05));
    here.shown = t;
  },

  enter({ player }) {
    const [x, z] = W.wayPoint(START), [ax, az] = W.wayPoint(START + 9), floor = W.groundH(x, z), a = aimAt({ x, y: floor + 1.62, z }, ax, floor + 1.35, az);
    player.stand(x, z, floor, a.yaw, a.pitch);
    here.morning.begin();
  },

  guide: () => here.morning.guide(),
  update(ctx, dt) { here.morning.update(dt); },
  voice: () => here.morning.command(),
  goal: () => here.morning.goal(),
  get tale() { return here.morning.tale; }, // story mode (storymode.js)

  // The light does not change. Only the time moves on, for leaves, water and mist.
  light(ctx, time) {
    const { U } = ctx.engine, { look, size } = ctx.pipeline;
    U.uLit.value.set(0, 0, time, 1);
    look.warmth.value = .15;
    look.exposure.value = .98;
    here.motes.pixels.value = here.fall.pixels.value = size.height;
    here.morning.pixels(size.height);
  },

  sift(all) { here.flocks.sift(all); },
  cameraJumped() { here?.flocks.forget(); },
  // a struggling phone gets simpler far plants and half the dust
  lean(yes) { if (!here) return; here.flocks.lean(yes); here.motes.thin(yes); },

  reset() { here.morning.reset(); },
  get morning() { return here?.morning; }, // for play tests
  // for test pictures: a moment of the morning by name (see `pretend` in river.morning.js)
  pretend(name) { here.morning.pretend(name); here.morning.idle(.03); },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    here.morning.leave();
    ctx.engine.clear(here.root);
    here.flocks.dispose();
    handOver(here.shared);
    here.textures.forEach(t => t.dispose());
    here.skyLight.dispose();
    here.shadow.dispose();
    scene.environment = null;
    U.uBakeS.value = U.uBakeG.value = U.uShadow.value = U.uGloss.value = null;
    U.uFall.value.set(0, 0, 0, 0);
    U.uSpray.value.set(0, 0, 0, 0);
    here = null;
  },
};
