// The ashram on the rise above the river: huts, a banyan, a fire altar, and a yard full of leaves.
// This file builds it and gives it light. What happens there is in ashram.day.js.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp, noise, makeTuft } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto, makeDome } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeMotes } from '../engine/effects.js';
import { makeWater } from '../engine/water.js';
import { makeRain } from '../engine/rain.js';
import { createSweeping } from '../sweeping.js';
import { createSolid } from '../solid.js';
import { createDay, DAY_SOUNDS, DAY_MODELS } from './ashram.day.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'steps', 'stream', 'rain', 'rain_roof', ...DAY_SOUNDS];
const START_Z = 11.5;
const SHADOWS = { middle: [0, 2, -2], left: -19, right: 19, bottom: -13, top: 15, near: 1, far: 95, distance: 50 };
const YARD = [-14.2, -14.6, 28.4]; // the square whose ground remembers the broom

// From a rainy afternoon (0) to the sun after the rain (1).
const RAINY = { sun: [1.5, 1.25, .95], sky: [.98, 1.0, .94], tint: [.36, .41, .38], top: [.36, .42, .46], glow: [.10, .09, .07], mist: [.34, .39, .38], exposure: 1.16, wet: .62 };
const EVENING = { sun: [3.4, 1.75, .85], sky: [.50, .52, .62], tint: [.33, .27, .27], top: [.14, .18, .30], glow: [.60, .33, .15], mist: [.150, .145, .170], exposure: 1.22, wet: .32 }; // and the end of the day
// Three nights: a little moon, and the fire on the altar is the strongest light. DAWN: the morning after them.
const NIGHT = { sun: [.95, 1.28, 1.85], sky: [.215, .285, .440], tint: [.075, .105, .175], top: [.018, .032, .070], glow: [.03, .05, .08], mist: [.034, .048, .078], exposure: 1.5, wet: .60 };
const DAWN = { sun: [7.6, 4.6, 2.5], sky: [.86, .80, .78], tint: [.60, .46, .38], top: [.34, .42, .56], glow: [.85, .46, .22], mist: [.36, .32, .30], exposure: 1.0, wet: .66 };
const SUNNY = { sun: [10.5, 7.4, 4.2], sky: [1.18, 1.14, 1.02], tint: [.62, .58, .42], top: [.40, .48, .54], glow: [.62, .42, .20], mist: [.36, .34, .28], exposure: .95, wet: .50 };

let here = null; // everything that exists only while the player is in this place

function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, 1e4);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uHaze.value.set(0, -2, 17, 44);
  U.uClearing.value.set(0, -1, 170, .72);
  U.uRoom.value.set(-1, 0, 0, 0);
  U.uIndoor.value.set(.12, .02, .7, .3);
  U.uCentre.value.set(...W.ALTAR);
  U.uLampEnd.value = -1e4;
  U.uLampLid.value.set(9, 8, .3);
  U.uLampFar.value = 0;
  U.uWater.value.set(W.WATER.level, W.WATER.slope, 0, 1);
  U.uLit.value.set(0, 0, 0, 1);
}

// straw that hangs over the edge of every roof, in two rows
function plantEdges(root, material) {
  const list = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const hut of W.HUTS) for (const [row, n] of [[1, 46], [.70, 34], [.41, 20]]) for (let i = 0; i < n; i++) {
    const a = (i + .5 * row) / n * Math.PI * 2 + .05 * noise(i, row * 9), r = W.EAVES * hut[2] * row, size = 1.05 + .35 * noise(i * 1.7, row * 5, 3);
    p.set(hut[0] + Math.cos(a) * r, W.roofY(hut, r) + .13, hut[1] - Math.sin(a) * r);
    list.push(m.compose(p, q.setFromEuler(e.set(Math.PI - (row === 1 ? .35 : .95), a + Math.PI / 2, 0)), s.set(size * 1.25, size, size)).clone());
  }
  const mesh = new THREE.InstancedMesh(toGeometry(makeTuft(31)), material, list.length);
  list.forEach((x, i) => mesh.setMatrixAt(i, x));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  root.add(mesh);
}

export default {
  id: 'ashram',
  sounds: SOUNDS,
  bed: { forest: .06, tanpura: .03, rain: .85 }, // while it rains the birds keep quiet; ashram.day.js brings them back with the sun
  files: () => [...['ashram_static.png', 'ashram_ground.webp'].map(name => './tex/' + name), ...DAY_MODELS.map(name => `models/${name}.glb`), ...SOUNDS.map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`)],

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine, total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total);
    const [tex, baked] = await Promise.all([loadTextures(TEXTURES, engine, tick), loadBakedLight('ashram_static.png', 'ashram_ground.webp', tick), sound.load(SOUNDS, tick)]);

    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(...RAINY.sun));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    root.add(makeDome(engine, tex.env));
    progress(.64, 'Letting it rain');
    await rest();

    const world = W.buildWorld(), { parts } = world;
    progress(.72);
    await rest();
    const solid = (shape, material, cast = true, order = 0) => {
      const mesh = new THREE.Mesh(toGeometry(shape), material);
      mesh.castShadow = cast;
      mesh.renderOrder = order;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    };
    // The light is stored by corner number, one part after the other, so the order matters.
    let base = 0;
    const stored = (shape, kind, more) => { solid(shape, dress(engine, kind, { baked: true, base, ...more })); base += shape.count; };
    stored(parts.rock, 'stone', { a: tex.stone, n: tex.stone_n });
    stored(parts.mud, 'stone', { a: tex.stone, n: tex.stone_n, dry: 1, tint: [1.62, 1.16, .80] });
    stored(parts.brick, 'stone', { a: tex.stone, n: tex.stone_n, dry: 1, tint: [1.75, .80, .52] });
    stored(parts.wood, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, .9], tint: [1.10, 1.02, .92] });
    stored(parts.straw, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [3, 1.1], straw: true, dry: 1.25 });
    plantEdges(root, dress(engine, 'leaf', { map: tex.grass, straw: true }));

    const sweeping = createSweeping(engine, {
      at: YARD, yard: W.yard, groundH: W.groundH,
      cover: (x, z) => clamp(.86 + .40 * noise(x * .45, z * .45, 4) + .30 * noise(x * 1.7, z * 1.7, 8) + .35 * smooth(7, 3, Math.hypot(x - W.BANYAN[0], z - W.BANYAN[1]))),
      walls: [...W.HUTS.map(([x, z, s]) => [x, z, W.WALL * s + .48]), [...W.ALTAR, 1.12], [...W.BANYAN, 1.25], [...W.HEARTH, .4], [W.WOODPILE[0], W.WOODPILE[1], .75], [...W.ROOT, .62]],
      material: dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, fallen: true, loose: true }),
    });
    root.add(sweeping.mesh);
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.litter, n: tex.litter_n, c: tex.moss, mn: tex.moss_n, yard: sweeping }), false, 5);
    progress(.76);
    await rest();
    const flocks = new Flocks(engine, root, tex.leaves);
    const woods = plantForest(flocks, engine, tex, W.TREES, world), stands = createSolid({ reach: 25, z: -1 }); // what an arrow meets
    for (const name of ['mud', 'brick', 'straw', 'wood']) stands.add(parts[name], 'wood', { skip: parts[name].strands });
    stands.add(parts.rock, 'stone');
    for (const { shape, copies } of woods) stands.add(shape, 'wood', { copies });
    stands.ready();
    progress(.86, 'Filling the river');
    await rest();
    const water = makeWater(engine, W.buildStream(), tex.env, W.BREAKS);
    root.add(water.mesh);
    const motes = makeMotes(engine, engine.slow ? 220 : engine.phone ? 360 : 600, { x: 0, half: 12, height: 5, z: -10, length: 24 });
    root.add(motes.dots);
    const rain = makeRain(engine, {
      roofs: W.HUTS.map(h => { const r = W.EAVES * h[2] * .80; return [h[0] - r, h[1] - r, h[0] + r, h[1] + r, W.groundH(h[0], h[1]) + 1.7]; }),
      eaves: W.HUTS.flatMap((h, k) => Array.from({ length: 20 }, (_, i) => { const a = (i + .3 * noise(i, k)) / 20 * Math.PI * 2, r = W.EAVES * h[2] * 1.01, x = h[0] + Math.cos(a) * r, z = h[1] - Math.sin(a) * r; return [x, W.roofY(h, r) - .12, z, W.groundH(x, z), i % 5 === 0 ? .8 : .1]; })),
      ground(x, z, out) { const wet = W.across(x, z) < 1; out[0] = wet ? W.waterY(x) : W.floorAt(x, z); out[1] = wet ? 2 : 0; },
    });
    root.add(rain.group);

    here = { root, flocks, water, motes, rain, sweeping, skyLight, clear: 0, dusk: 0, night: 0, dawn: 0, shown: 0, shared: tex, textures: [baked.stones, baked.ground, water.ripples] };
    this.blocks = [
      ...W.HUTS.map(([x, z, s]) => [x, z, W.WALL * s + .42]), [...W.BANYAN, 1.75], [...W.ALTAR, 1.30], [...W.HEARTH, .62], [W.WOODPILE[0], W.WOODPILE[1], .85],
      ...world.trunks.slice(1).map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2]),
    ];
    here.day = await createDay(ctx, { root, tex, sweeping, rain, stands, blocks: this.blocks });
    progress(.93, 'Waiting for someone to sweep');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  rehearsal: [[0, 1.6, 11, 0], [0, 1.6, 2, 0], [0, 1.6, -3, Math.PI * .5], [0, 1.6, -6, Math.PI]],

  blocks: [],
  floorAt: W.floorAt,
  canStand: W.canStand,
  surfaceAt: () => 'leaves',

  title({ engine: { camera } }, t) {
    camera.position.set(1.5 + .3 * Math.sin(t * .05), 1.5, 12.5);
    const a = aimAt(camera.position, .4, 1.7, -4);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    here.day.idle(clamp(t - here.shown, 0, .05));
    here.shown = t;
  },
  arrive(ctx) { this.enter(ctx); return true; },
  enter({ player }) {
    const z = START_Z, x = W.pathX(z), floor = W.floorAt(x, z), a = aimAt({ x, y: floor + 1.62, z }, .5, 1.3, -4);
    player.stand(x, z, floor, a.yaw, a.pitch);
    here.day.begin();
  },

  guide: () => here.day.guide(),
  update({ engine, player }, dt) {
    here.day.update(dt);
    const { sky } = here.day, slow = sky.cut ? 1 : 1 - Math.exp(-dt * .25); // the weather takes its time, except when it is suddenly another day
    sky.cut = false;
    here.clear += (here.day.clears - here.clear) * slow;
    here.dusk += (sky.dusk - here.dusk) * slow;
    here.night += (sky.night - here.night) * slow;
    here.dawn += (sky.dawn - here.dawn) * slow;
    here.rain.amount = sky.rain ?? .38 * smooth(.75, .15, here.clear);
    here.rain.update(dt, engine.camera.position, player.yaw);
  },
  voice: () => here.day.command(),
  goal: () => here.day.goal(),
  get tale() { return here.day.tale; },
  where: () => here.day.where(),
  fireflies: () => here.dusk > .5 || here.night > .5, // by day the wind shows the way (src/wind.js)

  light(ctx, time) {
    const { U, sun, camera } = ctx.engine, { look, size } = ctx.pipeline, k = smooth(0, 1, here.clear), d = here.dusk, dark = here.night, blend = (a, b, c, n, m) => lerp(lerp(lerp(lerp(a, b, k), c, d), m, here.dawn), n, dark), both = name => blend(RAINY[name], SUNNY[name], EVENING[name], NIGHT[name], DAWN[name]), mix = (color, name) => color.setRGB(...[0, 1, 2].map(i => blend(RAINY[name][i], SUNNY[name][i], EVENING[name][i], NIGHT[name][i], DAWN[name][i])));
    mix(U.uSunC.value, 'sun');
    mix(U.uSkyC.value, 'sky');
    mix(U.uDomeTint.value, 'tint');
    mix(U.uDomeTop.value, 'top');
    mix(U.uDomeSun.value, 'glow');
    mix(U.uAmb.value, 'mist');
    const storm = dark * here.rain.amount; // in the third night nobody can see further than the fire shines
    if (storm > .01) { U.uSunC.value.multiplyScalar(1 - .86 * storm); U.uSkyC.value.multiplyScalar(1 - .62 * storm); U.uDomeTint.value.multiplyScalar(1 - .5 * storm); U.uAmb.value.multiplyScalar(1 - .25 * storm); }
    sun.color.copy(U.uSunC.value);
    U.uWet.value = Math.max(both('wet'), .85 * here.rain.amount * dark, .95 * here.day.dawn.wet);
    U.uGale.value = 1.15 - .3 * k;
    // in the evening the kitchen fire gives light. (The stored light knows only the altar's fire, but that is close by.)
    const flicker = .86 + .10 * Math.sin(time * 8.3) * Math.sin(time * 3.1) + .06 * Math.sin(time * 17);
    const { nights } = here.day;
    if (d > .5) U.uLampP.value.set(W.HEARTH[0], W.groundH(...W.HEARTH) + 1.2, W.HEARTH[1]); else U.uLampP.value.set(...W.LAMP);
    U.uLit.value.set((d * 8 * here.day.work.flame + (dark * 11 + here.dawn * 1.5) * nights.size) * flicker, 0, time, 1);
    nights.pixels(size.height);
    if (here.posed) { for (let n = 0; n < 12; n++) here.rain.update(.05, camera.position, camera.rotation.y); here.day.pose(); }
    here.rain.pixels.value = here.motes.pixels.value = size.height;
    look.warmth.value = .15 + .25 * k;
    look.exposure.value = both('exposure') * here.day.ears.light;
    look.listen.value = here.day.ears.amount;
    here.day.work.light(size.height);
    here.day.friends.light(size.height);
  },

  sift(all) { here.flocks.sift(all); },
  cameraJumped() { here?.flocks.forget(); },
  lean(yes) { if (!here) return; here.flocks.lean(yes); here.motes.thin(yes); },
  reset() { here.clear = here.dusk = here.night = here.dawn = 0; here.day.reset(); },
  get day() { return here?.day; }, // for play tests
  // for test pictures: rain, sun, swept
  pretend(name) { here.night = here.dawn = 0; here.clear = name === 'rain' ? 0 : 1; here.dusk = name === 'evening' ? 1 : 0; here.rain.amount = here.clear ? 0 : .38; const night = /^night[123]$|^tiny$/.test(name); if (night) { here.night = 1; here.rain.amount = { night2: .16, night3: 1, tiny: .3 }[name] ?? 0; } if (name === 'last') here.dawn = 1; here.day.pretend(name); for (let i = 0; i < 40; i++) here.day.idle(.05); here.posed = true; },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    here.day.leave();
    here.sweeping.dispose();
    ctx.engine.clear(here.root);
    here.flocks.dispose();
    handOver(here.shared);
    here.textures.forEach(t => t.dispose());
    here.skyLight.dispose();
    here.shadow.dispose();
    scene.environment = null;
    U.uBakeS.value = U.uBakeG.value = U.uShadow.value = U.uGloss.value = null;
    U.uLit.value.set(0, 0, 0, 1);
    U.uWet.value = 0;
    U.uGale.value = 1;
    U.uPuff.value.z = 0;
    ctx.pipeline.look.listen.value = 0;
    here = null;
  },
};
