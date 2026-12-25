// The ruined temple at dawn, with one great lamp to light.
//
// A place is an object with these parts (WORLD.md, section 1). main.js calls them; a place never imports another place.
//   build(ctx)        makes everything           leave(ctx)       frees everything it made
//   title(ctx, t)     camera behind the title    arrive(ctx, t)   the walk in; returns true when it is over
//   enter(ctx)        puts the player in         guide(ctx)       leads a player who does nothing, or null
//   update(ctx, dt)   one step of play           light(time)      sets lamps and leaves for this moment
//   floorAt, canStand, surfaceAt, blocks         where the player can walk
//   voice(ctx)        the Voice button was pressed       lessons(ctx)     controls to teach after walking and looking
//   goal(ctx)         { mark: [x, y, z] } where the marker firefly waits while nothing is near, or null
// The last three may be missing. `pretend(name)` sets the place up for a test picture.
import * as THREE from 'three';
import * as W from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight } from '../engine/assets.js';
import { lightFromPhoto, makeDome } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, brass, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeFlames, makeMotes } from '../engine/effects.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', carve: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'light', 'steps'];
const START_Z = 16.6;           // where the walk in ends and play begins
const LAMP_LIGHTING = 1.2;      // seconds to hold Action
const LEAD_AFTER = 10;          // seconds without touching anything before the forest leads him on
const SHADOWS = { middle: [0, 2, 4], left: -17, right: 17, bottom: -15, top: 15, near: 1, far: 90, distance: 45 };

let here = null; // everything that exists only while the player is in this place
const led = { vx: 0, vz: 0, yaw: 0, pitch: 0 };

// the numbers that shaders need to know about this place
function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, .4);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uAmb.value.set(.56, .72, .86);
  U.uHaze.value.set(0, 6, 16, 40);
  U.uClearing.value.set(0, 1, 26, .55);
  U.uRoom.value.set(3.4, -2.4, 2.9, 4);
  U.uIndoor.value.set(.16, .01, 1, .25);
  U.uCentre.value.set(0, 0);
  U.uLampEnd.value = -9;
  U.uLampLid.value.set(.46, .22, 1);
  U.uLampFar.value = 0;
  U.uWater.value.set(0, 0, 0, 0);
  U.uSkyC.value.set(1, 1, 1);
  U.uDomeTint.value.set(1, 1, 1);
  U.uDomeTop.value.set(.62, .74, .80);
  U.uDomeSun.value.set(1, .78, .50);
}

export default {
  id: 'temple',

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U } = engine;
    const total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total);
    const [tex, baked] = await Promise.all([
      loadTextures(TEXTURES, engine, tick),
      loadBakedLight('bake_static.png', 'bake_ground.webp', tick),
      sound.load(SOUNDS, tick),
    ]);

    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(1, .70, .40).multiplyScalar(15));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    root.add(makeDome(engine, tex.env));
    progress(.64, 'Raising the temple');
    await rest();

    const world = W.buildWorld();
    progress(.74, 'Growing the forest');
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
    solid(world.stone, dress(engine, 'stone', { baked: true, base: 0, a: tex.stone, n: tex.stone_n, c: tex.carve }));
    solid(world.roots, dress(engine, 'bark', { baked: true, base: stones, a: tex.bark1, n: tex.bark1_n, tile: [1, .55], tint: [1.15, 1.08, .98] }));
    solid(world.liana, dress(engine, 'bark', { baked: true, base: stones + roots, a: tex.bark0, n: tex.bark0_n, tile: [1, .8], tint: [.8, .75, .65] }));
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.litter, n: tex.litter_n, c: tex.moss, mn: tex.moss_n }), false, 5); // after the plants: what they hide need not be worked out
    progress(.76);
    await rest();
    const flocks = new Flocks(engine, root, tex.leaves);
    plantForest(flocks, engine, tex, W.TREES, world);
    progress(.85);
    await rest();
    solid(world.lamp, brass(engine), false);

    // five wicks on the great lamp, then six stone lamps along the path
    const flames = makeFlames([...W.WICKS.map(p => [p, .115]), ...W.POSTS.map(p => [W.postFlame(p), .15])]);
    root.add(flames.mesh);
    const motes = makeMotes(engine, engine.slow ? 260 : engine.phone ? 420 : 700, { x: 0, half: 9, height: 5, z: -2, length: 24 });
    root.add(motes.dots);
    progress(.92, 'Waiting for sunrise');
    await rest();

    const shadow = drawSunShadow(engine, SHADOWS);
    here = { root, flocks, flames, motes, shadow, skyLight, textures: [...Object.values(tex), baked.stones, baked.ground], lit: -1, clock: 0, settled: -1 };

    // round things that stop the feet: [x, z, radius]
    this.blocks = [
      [-2.55, 10.2, .75], [2.4, 7.3, .6], [3.4, 7.0, .6],                                                          // fallen stones
      [W.LAMP[0], W.LAMP[2], .62],
      ...[-2.9, -1.12, 1.12, 2.9].flatMap(x => [[x, 2.35, .42], [x, .15, .42]]), [-2.9, -2.05, .42], [2.9, -2.05, .42], // pillars
      ...W.POSTS.map(([x, z]) => [x, z, .42]),
      ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2]),
    ];

    ctx.things.add(here.lamp = {
      at: [W.LAMP[0], 2.3, W.LAMP[2]], size: .62, mark: [W.LAMP[0], 2.86, W.LAMP[2]],
      word: 'Light the lamp', icon: 'flame', hold: LAMP_LIGHTING,
      ready: () => here.lit < 0 && W.floorAt(ctx.player.x, ctx.player.z) > .9,
      // No words afterwards: the light says it (the author's wish).
      use: () => { here.lit = here.clock; ctx.sound.play('light', .95); ctx.sound.mood({ tanpura: .55 }, 6); ctx.hud.buzz(); },
    });
  },

  // main views to draw once behind the loading screen, so nothing is prepared for the first time during the walk
  rehearsal: [[1.4, 1.6, 17, 0], [0, 1.6, 9, 0], [.2, 2.7, 2.6, 0], [0, 2.7, 2, Math.PI]],

  blocks: [],
  floorAt: W.floorAt,
  surfaceAt: (x, z) => W.floorAt(x, z) > .1 && z < 5.5 ? 'stone' : 'leaves',
  canStand(x, z) {
    if (Math.abs(x) > 13 || z > 25.5 || z < -14) return false;
    const inTower = Math.abs(x) < 3.25 && z < -2.45 && z > -9.2, inDoorway = Math.abs(x) < .42 && z > -4;
    return !inTower || inDoorway;
  },

  title({ engine: { camera } }, t) {
    camera.position.set(W.pathX(21) + .3 * Math.sin(t * .05), .95, 21.2);
    const a = aimAt(camera.position, -.1, 4.2, 0);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
  },

  // from the low title view up to standing height, a few steps along the path
  arrive({ engine: { camera }, player, calm }, t) {
    const k = Math.min(1, t / (calm ? .1 : 5.5)), q = k * k * (3 - 2 * k), z = 21.2 - (21.2 - START_Z) * q, x = W.pathX(z);
    camera.position.set(x, .95 + (W.groundH(x, z) + 1.62 - .95) * q, z);
    const a = aimAt(camera.position, -.1 * (1 - q), 4.2 - 1.2 * q, 0);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    if (k < 1) return false;
    player.stand(x, z, W.groundH(x, z), a.yaw, a.pitch);
    return true;
  },

  enter({ player }) {
    const z = START_Z, x = W.pathX(z), floor = W.groundH(x, z), a = aimAt({ x, y: floor + 1.62, z }, 0, 3, 0);
    player.stand(x, z, floor, a.yaw, a.pitch);
  },

  // a player who does nothing is walked on slowly to the lamp, until they take over
  guide({ player }) {
    if (player.used || player.idle < LEAD_AFTER || player.z <= 2.2 || here.lit >= 0) return null;
    const z = Math.max(2, player.z - 1.4), x = z > 6.3 ? W.pathX(z) : 0, dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz) || 1;
    const speed = 1.55 * Math.min(1, (player.idle - LEAD_AFTER) * .6) * W.smooth(1.95, 2.9, player.z);
    const a = aimAt(player.camera.position, 0, 2.6 + W.smooth(5, 15, player.z) * 1.4, -.4);
    led.vx = dx / d * speed;
    led.vz = dz / d * speed;
    led.yaw = a.yaw;
    led.pitch = a.pitch;
    return led;
  },

  update(ctx, dt) {
    here.clock += dt;
  },

  // The lamp's brightness, and leaves in the wind, for the moment `time`.
  light(ctx, time) {
    const { U } = ctx.engine, { flames, clock, lit } = here, look = ctx.pipeline.look, t = lit < 0 ? -1 : clock - lit;
    const flicker = 1 + .07 * Math.sin(clock * 11.3) * Math.sin(clock * 4.1 + 1) + .05 * Math.sin(clock * 23.7) + .03 * Math.sin(clock * 37.1);
    let lamp = 0, posts = 0;
    for (let i = 0; i < flames.burning.length; i++) {
      const starts = i < 5 ? .35 + i * .28 : 2.6 + (i - 5) * .42; // one wick after another, then the stone lamps
      const k = t < 0 ? 0 : W.smooth(0, .7, t - starts) * (1 + .5 * Math.exp(-(((t - starts - .35) / .2) ** 2)));
      flames.burning[i] = k;
      if (i < 5) lamp += k / 5; else posts += k / 6;
    }
    const phase = t < 0 ? 0 : t < 8 ? 1 : 2;
    if (phase === 1 || phase !== here.settled) { flames.changed(); here.settled = phase; } // settled flames need no refresh
    U.uLit.value.set(17 * lamp * flicker, .95 * posts * (1 + (flicker - 1) * .8), time, 1);
    flames.time.value = time;
    look.warmth.value = t < 0 ? 0 : W.smooth(1, 9, t);
    look.exposure.value = 1 - .10 * W.smooth(.5, 2.5, t);
    here.motes.pixels.value = ctx.pipeline.size.height;
  },

  sift(all) { here.flocks.sift(all); },
  cameraJumped() { here?.flocks.forget(); },
  // a struggling phone gets simpler far plants and half the dust
  lean(yes) { if (!here) return; here.flocks.lean(yes); here.motes.thin(yes); },

  // back to how it was before the lamp was lit
  reset() { here.lit = -1; here.lamp.done = 0; },
  // for test pictures: the lamp as it looks 25 seconds after lighting, or cold when `lit` is empty
  pretend(lit) { here.clock = lit ? 40 : 0; here.lit = lit ? 15 : -1; },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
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
