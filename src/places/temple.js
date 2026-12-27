// The ruined temple with its great lamp: the place of scene 4, at night and in a storm.
// This file builds it and gives it light. What happens there is in temple.storm.js. The morning light it was first made for is still here, for test pictures.
//
// A place is an object with these parts (WORLD.md, section 1). main.js calls them; a place never imports another place.
//   build(ctx)        makes everything           leave(ctx)       frees everything it made
//   title(ctx, t)     camera behind the title    arrive(ctx, t)   the walk in; returns true when it is over
//   enter(ctx)        puts the player in         guide(ctx)       leads a player who does nothing, or null
//   update(ctx, dt)   one step of play           light(time)      sets lamps and leaves for this moment
//   floorAt, canStand, surfaceAt, blocks         where the player can walk
//   voice(ctx)        the Voice button was pressed       lessons(ctx)     controls to teach after walking and looking
//   goal(ctx)         { mark: [x, y, z] } where the marker firefly waits while nothing is near, or null
//   fireflies()       false by day, in places where the wind shows the way instead (src/wind.js); may be missing
//   sounds            names of its clips; what the next place does not need is forgotten
//   bed               the loops one hears when a scene begins, for example { rain: .8 }
//   files             addresses of everything it loads, to be fetched while the place before it is played; or a function that gets the name of the scene
// The last five may be missing, and so may `arrive` in a place that nobody walks into from the scroll. `pretend(name)` sets the place up for a test picture.
import * as THREE from 'three';
import * as W from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto, makeDome } from '../engine/sky.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, brass, toGeometry } from '../engine/materials.js';
import { Flocks } from '../engine/flocks.js';
import { plantForest } from '../engine/forest.js';
import { makeFlames, makeMotes } from '../engine/effects.js';
import { makeRain } from '../engine/rain.js';
import { createStorm } from '../engine/storm.js';
import * as T from './temple.world.js';
import { createStormNight, STORM_SOUNDS, STORM_MODELS } from './temple.storm.js';

const TEXTURES = {
  stone: 'color', stone_n: 'data', carve: 'data', litter: 'color', litter_n: 'data', moss: 'color', moss_n: 'data',
  bark0: 'color', bark0_n: 'data', bark1: 'color', bark1_n: 'data', leaves: 'color', leaves_n: 'data', grass: 'color', env: 'data',
};
const SOUNDS = ['forest', 'tanpura', 'light', 'steps', ...STORM_SOUNDS];
const SHADOWS = { middle: [0, 2, 4], left: -17, right: 17, bottom: -15, top: 15, near: 1, far: 90, distance: 45 };

// The night of the storm. Lightning adds FLASH for a moment; once the great lamp burns, the eye gets used to its light (`adapted`).
const NIGHT = { sun: [.15, .20, .30], sky: [.155, .19, .275], tint: [.030, .039, .062], top: [.028, .038, .064], glow: [.013, .017, .028], mist: [.050, .066, .102], exposure: 2.25, adapted: 1.32 };
const FLASH = { sun: [3.7, 4.5, 6.2], sky: [.36, .43, .60], dome: [.16, .19, .28], mist: [.035, .045, .07] };
const DAWN = { sun: [15, 10.5, 6], sky: [1, 1, 1], tint: [1, 1, 1], top: [.62, .74, .80], glow: [1, .78, .50], mist: [.56, .72, .86], exposure: 1, adapted: .90 };
const FLAME = [1, .52, .19], FIREFLIES = [.95, 1, .60]; // the colours of the two kinds of light he has

let here = null; // everything that exists only while the player is in this place

// the numbers that shaders need to know about this place
function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(W.PATH.swing, W.PATH.start, W.PATH.bend, .4);
  U.uPathIn.value.set(...W.PATH.grow);
  U.uHaze.value.set(0, 6, 16, 40);
  U.uClearing.value.set(0, 1, 26, .55);
  U.uRoom.value.set(3.4, -2.4, 2.9, 4);
  U.uIndoor.value.set(.16, .01, 1, .25);
  U.uCentre.value.set(0, 0);
  U.uLampEnd.value = -9;
  U.uLampLid.value.set(.46, .22, 1);
  U.uLampFar.value = 0;
  U.uWater.value.set(0, 0, 0, 0);
}

export default {
  id: 'temple',
  sounds: SOUNDS,
  bed: { rain: .7, forest: 0, tanpura: 0 },
  files: [
    ...['bake_static.png', 'bake_ground.webp', 'carve.webp'].map(name => './tex/' + name), ...STORM_MODELS.map(name => `models/${name}.glb`),
    ...SOUNDS.map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`),
  ],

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
    engine.setSun(W.SUN, new THREE.Color(...DAWN.sun));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    root.add(makeDome(engine, tex.env));
    progress(.64, 'Raising the temple');
    await rest();

    const world = W.buildWorld();
    // where he kneels to dig up the root nothing big may stand before his eyes. It sinks into the ground: taken out of the list, all the others would change their looks
    for (const plant of [...world.inst.fern, ...world.inst.broad]) if (Math.hypot(plant[0] - T.TURMERIC[0] + .1, plant[2] - T.TURMERIC[1] - .75) < 1.0) plant[1] -= 5;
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
    const storm = createStorm(ctx), rain = makeRain(engine, {
      roofs: T.ROOFS, eaves: T.EAVES,
      ground(x, z, out) { out[0] = W.floorAt(x, z); out[1] = out[0] > .1 && z < 5.5 ? 1 : 0; },
    });
    root.add(rain.group);
    here = { root, flocks, flames, motes, storm, rain, skyLight, shared: tex, textures: [baked.stones, baked.ground], lit: -1, clock: 0, settled: -1, shown: 0, dawn: false };

    // round things that stop the feet: [x, z, radius]
    this.blocks = [
      [-2.55, 10.2, .75], [2.4, 7.3, .6], [3.4, 7.0, .6],                                                          // fallen stones
      [W.LAMP[0], W.LAMP[2], .62],
      ...[-2.9, -1.12, 1.12, 2.9].flatMap(x => [[x, 2.35, .42], [x, .15, .42]]), [-2.9, -2.05, .42], [2.9, -2.05, .42], // pillars
      ...W.POSTS.map(([x, z]) => [x, z, .42]),
      ...world.trunks.map(([x, z, r]) => [x, z, r > 1 ? .95 : r > .4 ? .55 : .2]),
    ];

    here.story = await createStormNight(ctx, {
      root, tex, rain, storm, blocks: this.blocks,
      lamp: { strike() { here.lit = here.clock; }, out() { here.lit = -1; }, since: () => here.lit < 0 ? -1 : here.clock - here.lit },
    });
    progress(.92, 'Listening to the thunder');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  // main views to draw once behind the loading screen, so nothing is prepared for the first time during the walk
  rehearsal: [[1.4, 1.6, 17, 0], [0, 1.6, 9, 0], [.2, 2.7, 2.6, 0], [0, 2.7, 2, Math.PI], [-1, 2.1, -1.6, 3.5]],

  blocks: [],
  floorAt: W.floorAt,
  surfaceAt: (x, z) => W.floorAt(x, z) > .1 && z < 5.5 ? 'stone' : 'leaves',
  canStand(x, z) {
    if (Math.abs(x) > 13 || z > 25.5 || z < -14) return false;
    const inTower = Math.abs(x) < 3.25 && z < -2.45 && z > -9.2, inDoorway = Math.abs(x) < .42 && z > -4;
    return !inTower || inDoorway;
  },

  title(ctx, t) {
    const { camera } = ctx.engine;
    camera.position.set(W.pathX(21) + .3 * Math.sin(t * .05), .95, 21.2);
    const a = aimAt(camera.position, -.1, 4.2, 0);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    const dt = W.clamp(t - here.shown, 0, .05);
    here.shown = t;
    here.story.idle(dt);
    here.storm.update(dt);
    here.rain.update(dt, camera.position, a.yaw);
  },

  enter({ player }) {
    const z = T.START, x = W.pathX(z), floor = W.groundH(x, z), a = aimAt({ x, y: floor + 1.62, z }, W.pathX(z - 6), floor + 1.5, z - 6);
    player.stand(x, z, floor, a.yaw, a.pitch);
    here.story.begin();
  },

  guide: () => here.story.guide(),
  get tale() { return here.dawn ? null : here.story.tale; },
  update({ engine, player }, dt) {
    here.clock += dt;
    here.story.update(dt);
    here.storm.update(dt);
    here.rain.update(dt, engine.camera.position, player.yaw);
  },
  voice: () => here.story.command(),
  goal: () => here.story.goal(),

  // The night, the lightning, the lamp's brightness, and leaves in the wind, for the moment `time`.
  light(ctx, time) {
    const { U, sun, camera } = ctx.engine, { flames, clock, lit, story, storm, rain, dawn } = here, look = ctx.pipeline.look, t = lit < 0 ? -1 : clock - lit;
    if (here.posed) { here.posed = false; story.pose(); if (!dawn) for (let n = 0; n < 14; n++) rain.update(.05, camera.position, camera.rotation.y); } // a test picture has no time before it
    const flicker = 1 + .07 * Math.sin(clock * 11.3) * Math.sin(clock * 4.1 + 1) + .05 * Math.sin(clock * 23.7) + .03 * Math.sin(clock * 37.1);
    let lamp = 0, posts = 0;
    for (let i = 0; i < flames.burning.length; i++) {
      const starts = i < 5 ? .35 + i * .28 : 2.6 + (i - 5) * .42 + (dawn ? 0 : 2.6); // one wick after another, then the stone lamps
      const k = t < 0 ? 0 : W.smooth(0, .7, t - starts) * (1 + .5 * Math.exp(-(((t - starts - .35) / .2) ** 2)));
      flames.burning[i] = k;
      if (i < 5) lamp += k / 5; else posts += k / 6;
    }
    const phase = t < 0 ? 0 : t < 11 ? 1 : 2;
    if (phase === 1 || phase !== here.settled) { flames.changed(); here.settled = phase; } // settled flames need no refresh

    const base = dawn ? DAWN : NIGHT, f = dawn ? 0 : storm.flash, lay = (color, name, extra) => color.setRGB(base[name][0] + extra[0] * f, base[name][1] + extra[1] * f, base[name][2] + extra[2] * f);
    lay(U.uSunC.value, 'sun', FLASH.sun);
    sun.color.copy(U.uSunC.value);
    lay(U.uSkyC.value, 'sky', FLASH.sky);
    if (t > 0 && !dawn) U.uSkyC.value.multiplyScalar(1 + .45 * W.smooth(.4, 5, t)); // the night outside must not turn black when the eye gets used to the lamp
    lay(U.uDomeTint.value, 'tint', FLASH.dome);
    lay(U.uDomeTop.value, 'top', FLASH.dome);
    lay(U.uAmb.value, 'mist', FLASH.mist);
    U.uDomeSun.value.setRGB(...base.glow);
    U.uWet.value = dawn ? 0 : 1;
    U.uGale.value = dawn ? 1 : 1 + 1.6 * rain.amount;
    rain.group.visible = !dawn && rain.amount > .01;
    here.motes.dots.visible = dawn || rain.amount < .5; // no dust in the air while it pours

    // One light at a time: the great lamp, or else the flame in his hands, or else the fireflies.
    const strong = 17 * lamp * flicker, { swarm } = story, glow = swarm.dots.visible ? swarm.glow : 0, roams = !dawn && strong < 2 && (story.light > 0 || glow > .01);
    if (!roams) { U.uLampP.value.set(...W.LAMP); U.uLampC.value.setRGB(...FLAME); }
    else if (story.light > 0) { U.uLampP.value.copy(story.flameAt); U.uLampC.value.setRGB(...FLAME); }
    else { U.uLampP.value.copy(swarm.middle); U.uLampC.value.setRGB(...FIREFLIES); }
    U.uRoams.value = roams ? 1 : 0;
    U.uLampLid.value.z = roams ? .30 : 1; // the mist around the fireflies hardly shines
    U.uLit.value.set(roams ? story.light > 0 ? story.light : .55 * glow : strong, .95 * posts * (1 + (flicker - 1) * .8), time, 1);
    flames.time.value = time;
    look.warmth.value = t < 0 ? 0 : W.smooth(1, 9, t);
    look.exposure.value = base.exposure + (base.adapted - base.exposure) * W.smooth(.4, dawn ? 2.5 : 4.5, t);
    here.motes.pixels.value = ctx.pipeline.size.height;
    story.pixels(ctx.pipeline.size.height);
  },

  sift(all) { here.flocks.sift(all); },
  cameraJumped() { here?.flocks.forget(); },
  // a struggling phone gets simpler far plants and half the dust
  lean(yes) { if (!here) return; here.flocks.lean(yes); here.motes.thin(yes); },

  reset() { here.lit = -1; here.story.reset(); },
  get story() { return here?.story; }, // for play tests
  get storm() { return here?.storm; },
  // for test pictures: a moment of the storm by name (see `pretend` in temple.storm.js), or 'dawn' and 'dawnlit', the first morning light without and with the lamp
  pretend(name) {
    here.dawn = name === 'dawn' || name === 'dawnlit';
    here.story.pretend(name);
    const burns = ['lamp', 'tend', 'watch', 'dawnlit'].includes(name);
    here.clock = burns ? 40 : 0;
    here.lit = burns ? 15 : -1;
    here.posed = true;
  },

  leave(ctx) {
    const { scene, U } = ctx.engine;
    ctx.things.clear();
    here.story.leave();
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
