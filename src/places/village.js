// The village where the river bends, at harvest time: fields of millet, a threshing floor, seven houses.
// This file builds it and gives it light. What happens there is in village.day.js.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './village.world.js';
import { Mesh, clamp, smooth, lerp, noise, makeTuft, tube } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto, makeOpenSky } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeMotes } from '../engine/effects.js';
import { makeWater } from '../engine/water.js';
import { makeMillet, makeStraws } from '../engine/millet.js';
import { makePaintings, makeCloths } from './village.paint.js';
import { createDay, DAY_SOUNDS, DAY_MODELS } from './village.day.js';
import { BED } from './village.meal.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'steps', 'stream', ...DAY_SOUNDS];
const START_Z = 33;
const SHADOWS = { middle: [-1, 0, -4], left: -31, right: 31, bottom: -19, top: 24, near: 1, far: 125, distance: 66 };
const MAP = [-34, -38, 76], DOTS = 290;            // the picture that says where the ground is trodden, and where millet stands over it: a corner, metres, dots
const MUD = [[2.05, 1.32, .78], [1.95, 1.02, .66], [2.30, 1.80, 1.28]]; // ochre, red and pale clay
const DAY = { sun: [14.5, 10.4, 5.9], sky: [1.08, 1.08, 1.10], tint: [.50, .44, .33], top: [.40, .62, .95], glow: [.46, .27, .10], mist: [.42, .37, .29], low: [.60, .47, .31], high: [.15, .33, .68], warmth: .42, exposure: .86 }; // late morning light with much gold in it
const DUSK = { sun: [1.5, .72, .42], sky: [.34, .35, .50], tint: [.20, .17, .21], top: [.08, .11, .22], glow: [.34, .15, .07], mist: [.105, .095, .130], low: [.46, .22, .13], high: [.040, .065, .170], warmth: .30, exposure: 1.28 }; // the sun has just gone down; the fire gives the light

let here = null; // everything that exists only while the player is in this place

function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, 1e4);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uAmb.value.set(...DAY.mist);
  U.uHaze.value.set(-2, -2, 46, 100);
  U.uClearing.value.set(-2, -2, 4200, .965);
  U.uAir.value = .0034;
  U.uRoom.value.set(-1, 0, 0, 0);
  U.uIndoor.value.set(.12, .02, .7, .3);
  U.uCentre.value.set(...W.COURT);
  U.uLampEnd.value = -1e4;
  U.uLampLid.value.set(9, 8, .3);
  U.uLampFar.value = 0;
  U.uWater.value.set(W.WATER.level, 0, 0, 1);
  U.uSkyC.value.set(...DAY.sky);
  U.uDomeTint.value.set(...DAY.tint);
  U.uDomeTop.value.set(...DAY.top);
  U.uDomeSun.value.set(...DAY.glow);
  U.uLit.value.set(0, 0, 0, 1);
}

// Where people have trodden the earth bare, where straw lies on it, and how dark it is under the millet
function groundMap() {
  const data = new Uint8Array(DOTS * DOTS * 4), [x0, z0, size] = MAP, cell = size / DOTS;
  for (let j = 0; j < DOTS; j++) for (let i = 0; i < DOTS; i++) {
    const x = x0 + (i + .5) * cell, z = z0 + (j + .5) * cell, k = (j * DOTS + i) * 4, f = W.field(x, z), t = W.trodden(x, z), dry = smooth(1.2, 2.0, W.across(x, z)) * smooth(17.5, 21.5, x) * (x < W.riverX(z) ? 1 : .8), threshes = smooth(W.ROUND + .3, 2, Math.hypot(x - W.FLOOR[0], z - W.FLOOR[1]));
    data[k] = 255 * smooth(.25, .9, f) * .92;
    data[k + 2] = 255 * clamp(f * .62 + (1 - f) * (.10 * smooth(-.1, .7, noise(x * .7, z * .7, 6)) + .26 * threshes * smooth(-.2, .5, noise(x * 1.7, z * 1.7, 8))));
    data[k + 3] = 255 * Math.max(t, f, dry);
  }
  const map = new THREE.DataTexture(data, DOTS, DOTS);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
// blades of straw along every roof
function plantEdges(root, material) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3(), list = W.eaves(), mesh = new THREE.InstancedMesh(toGeometry(makeTuft(31)), material, list.length);
  list.forEach(([x, y, z, way, v], i) => { const size = 1.05 + .35 * noise(i * 1.7, v * 5, 3); mesh.setMatrixAt(i, m.compose(p.set(x, y + .10, z), q.setFromEuler(e.set(Math.PI - (v === 1 ? .35 : .95), way, 0)), s.set(size * 1.3, size, size))); });
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  root.add(mesh);
}

export default {
  id: 'village',
  sounds: SOUNDS,
  bed: BED,
  files: () => [...['village_static.png', 'village_ground.webp'].map(name => './tex/' + name), ...DAY_MODELS.map(name => `models/${name}.glb`), ...SOUNDS.map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`)],

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine, total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total);
    const [tex, baked] = await Promise.all([loadTextures(TEXTURES, engine, tick), loadBakedLight('village_static.png', 'village_ground.webp', tick), sound.load(SOUNDS, tick)]);
    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(...DAY.sun));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    const sky = makeOpenSky(engine, { low: DAY.low, high: DAY.high, cloud: .50 });
    root.add(sky);
    progress(.64, 'Ripening the millet');
    await rest();

    const world = W.buildWorld(), { parts } = world;
    progress(.70);
    await rest();
    const solid = (shape, material, cast = true, order = 0) => { const mesh = new THREE.Mesh(toGeometry(shape), material); mesh.castShadow = cast; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; root.add(mesh); };
    // The light is stored by corner number, one part after the other, so the order matters.
    let base = 0;
    const stored = (shape, kind, more) => { solid(shape, dress(engine, kind, { baked: true, base, ...more })); base += shape.count; };
    stored(parts.rock, 'stone', { a: tex.stone, n: tex.stone_n, dry: .6, tint: [1.12, 1.04, .92] });
    MUD.forEach((tint, i) => stored(parts['mud' + i], 'stone', { a: tex.stone, n: tex.stone_n, dry: 1, mud: true, tint }));
    stored(parts.wood, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, .9], tint: [1.15, .98, .80], dry: 1 });
    stored(parts.straw, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [3, 1.1], straw: true, dry: 1.25, tint: [2.0, 1.78, 1.42] });
    plantEdges(root, dress(engine, 'leaf', { map: tex.grass, straw: true, tint: [1.2, 1.1, 1] }));
    const map = groundMap();
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.litter, n: tex.litter_n, c: tex.moss, mn: tex.moss_n, yard: { map, at: MAP, shaded: true } }), false, 5);
    progress(.76);
    await rest();
    const flocks = new Flocks(engine, root, tex.leaves);
    plantForest(flocks, engine, tex, W.TREES, world);
    const { x0, z0, size } = W.GROUND, millet = makeMillet(engine, flocks, { inside: W.inside, groundH: W.groundH, wind: W.WIND, area: [x0 + 6, 21, z0 + 6, z0 + size - 6] });
    root.add(millet.far, makeStraws(engine, W.WIND, W.WINNOWS));
    progress(.84, 'Hanging out the washing');
    await rest();
    const paintings = makePaintings(engine), { cloth, rope, flags, poles } = makeCloths(engine, W.WIND), string = new Mesh();
    tube(string, rope, 5, 1);
    for (const pole of poles) tube(string, pole, 6, 1);
    solid(string, dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [1.3, 1.1, .9], dry: 1 }), false, 1);
    root.add(paintings.group, cloth, flags);
    const water = makeWater(engine, W.buildRiver(), tex.env, [], [.060, .070, .040]);
    root.add(water.mesh);
    const motes = makeMotes(engine, engine.slow ? 220 : engine.phone ? 380 : 620, { x: 0, half: 13, height: 4, z: -8, length: 34 });
    root.add(motes.dots);

    here = { root, flocks, millet, water, motes, skyLight, sky: sky.material.uniforms, shown: 0, shared: tex, textures: [baked.stones, baked.ground, water.ripples, map, millet.trail.map, ...paintings.pictures] };
    this.blocks = [[...W.WELL, 1.18], [...W.GRANARY, 1.75], [W.FLOOR[0] + .1, W.FLOOR[1] - 1.9, .22], ...W.LINE.map(p => [...p, .16]), ...W.STRIPS.map(([x, z]) => [x, z, .13]), ...W.SHEAVES.map(([x, z]) => [x, z, .26]), ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2])];
    here.day = await createDay(ctx, { root, tex, flocks, millet, blocks: this.blocks });
    progress(.93, 'Waiting for the wind');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  rehearsal: [[0, 1.6, 30, 0], [0, 1.6, 8, .8], [0, 1.6, 8, 2.6], [0, 1.6, -4, 0]],

  blocks: [],
  floorAt: W.floorAt,
  canStand: W.canStand,
  surfaceAt: (x, z) => W.field(x, z) > .4 ? 'leaves' : 'leaves',

  title({ engine: { camera } }, t) {
    camera.position.set(.6 + .3 * Math.sin(t * .05), 1.75, 14.5);
    const a = aimAt(camera.position, -1.5, 1.7, -6);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    here.day.idle(clamp(t - here.shown, 0, .05));
    here.shown = t;
  },
  arrive(ctx) { this.enter(ctx); return true; },
  enter({ player, at }) {
    const [x, z, ax, az] = at === 'floor' ? [W.WINNOWS[0], W.WINNOWS[1], -5, 11] : [W.pathX(START_Z), START_Z, W.pathX(START_Z - 5), START_Z - 5], floor = W.floorAt(x, z), a = aimAt({ x, y: floor + 1.62, z }, ax, floor + 1.35, az);
    player.stand(x, z, floor, a.yaw, a.pitch);
    here.millet.trail.forget();
    here.day.begin(at);
  },

  guide: () => here.day.guide(),
  update({ player, engine }, dt) {
    // the plants make way a little ahead of him, and stay bent for half a minute where he walked
    here.millet.parts[0].set(player.x - Math.sin(player.yaw) * .55, player.z - Math.cos(player.yaw) * .55, 1.45, 1);
    here.millet.trail.walks(player.x, player.z, engine.U.uLit.value.z);
    here.day.update(dt);
  },
  voice: () => here.day.command(),
  goal: () => here.day.goal(),
  get tale() { return here.day.tale; },
  where: () => here.day.where(),
  fireflies: () => false, // it is day: the wind shows the way

  light(ctx, time) {
    const { size, look } = ctx.pipeline, { U, sun } = ctx.engine, now = here.day.dusk ? DUSK : DAY;
    U.uLit.value.set((here.day.dusk * 7 + 1) * here.day.fire * here.day.flicker(time), 0, time, 1); // the cooking fire, and the clock for the wind and everything that moves in it
    for (const [color, name] of [[U.uSunC, 'sun'], [U.uSkyC, 'sky'], [U.uDomeTint, 'tint'], [U.uDomeTop, 'top'], [U.uDomeSun, 'glow'], [U.uAmb, 'mist'], [here.sky.uLow, 'low'], [here.sky.uHighC, 'high']]) color.value.setRGB ? color.value.setRGB(...now[name]) : color.value.set(...now[name]);
    sun.color.copy(U.uSunC.value);
    here.motes.pixels.value = size.height;
    here.day.light(size.height);
    look.warmth.value = now.warmth;
    look.exposure.value = now.exposure;
  },

  sift(all) { here.flocks.sift(all); here.day.sift(); },
  cameraJumped() { here?.flocks.forget(); },
  lean(yes) { if (!here) return; here.flocks.lean(yes); here.motes.thin(yes); },
  reset() { here.millet.trail.forget(); here.day.reset(); },
  get day() { return here?.day; }, // for play tests
  pretend(name) { here.day.pretend(name); },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    here.day.leave();
    ctx.engine.clear(here.root);
    here.flocks.dispose();
    handOver(here.shared);
    here.textures.forEach(t => t.dispose());
    here.skyLight.dispose();
    here.shadow.dispose();
    scene.environment = null;
    U.uBakeS.value = U.uBakeG.value = U.uShadow.value = U.uGloss.value = null;
    U.uLit.value.set(0, 0, 0, 1);
    U.uPuff.value.z = 0;
    U.uAir.value = .0095;
    here = null;
  },
};
