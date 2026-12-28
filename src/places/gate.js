// The courtyard behind the palace gate: the place of scene 6, the war, which is a vision. It is half painted on purpose.
// This file builds it and gives it light. What happens there is in gate.war.js.
// The parts that every place has are listed at the top of temple.js.
import * as THREE from 'three';
import * as W from './gate.world.js';
import { clamp, rng } from '../world.js';
import { aimAt } from '../player.js';
import { loadTextures, loadBakedLight, handOver } from '../engine/assets.js';
import { lightFromPhoto } from '../engine/sky.js';
import { makeSmoke } from '../engine/smoke.js';
import { drawSunShadow } from '../engine/shadow.js';
import { dress, toGeometry } from '../engine/materials.js';
import { makeFire, makeBlaze, makeMotes } from '../engine/effects.js';
import { loadShape, unloadModel } from '../models.js';
import { belong } from '../lit.js';
import { heap } from './gate.things.js';
import { createSolid } from '../solid.js';
import { createWar, WAR_SOUNDS, WAR_MODELS } from './gate.war.js';

const TEXTURES = { stone: 'color', stone_n: 'data', carve: 'data', bark0: 'color', bark0_n: 'data', env: 'data' };
const PAINTED = ['crowd', 'king', 'king_mask', 'lord'];
const SOUNDS = ['steps', 'splash', 'fire', 'battle', 'war_march', ...WAR_SOUNDS];
const THINGS = { chariot: { bright: .62, metal: .3 }, banner: { bright: .8, metal: .2 } };
const SHADOWS = { middle: [0, 2, -1], left: -20, right: 20, bottom: -15, top: 15, near: 1, far: 80, distance: 38 };
// Firelight from one side, a little moon from behind him, and a red sky. After the water most fires are out, and the moon finds its way in.
const NIGHT = { sun: [.42, .50, .72], sky: [.300, .215, .190], mist: [.120, .050, .026], fire: 58, exposure: 1.38 };
const WASHED = { sun: [1.30, 1.55, 2.05], sky: [.250, .290, .385], mist: [.060, .070, .095], fire: 24, exposure: 1.42 };
const FLAME = [1, .52, .19], WHITE = new THREE.Color(1.6, 1.55, 1.45);

let here = null; // everything that exists only while the player is in this place

// the numbers that shaders need to know about this place
function describe(U) {
  U.uLampP.value.set(...W.LAMP);
  U.uG.value.set(W.GROUND.x0, W.GROUND.z0, W.GROUND.size);
  U.uPath.value.set(0, 0, 0, 1e4);
  U.uPathIn.value.set(0, 1);
  U.uHaze.value.set(0, 0, 11, 30);
  U.uClearing.value.set(0, 0, 150, .92); // no mist where he fights
  U.uRoom.value.set(-1, 0, 0, 0);
  U.uIndoor.value.set(.12, .02, .7, .3);
  U.uCentre.value.set(...W.PYRE);
  U.uLampEnd.value = -1e4;
  U.uLampLid.value.set(9, 8, .25);
  U.uLampFar.value = 9;
  U.uWater.value.set(0, 0, 0, 0);
  U.uAir.value = .004;
}

// The two armies, in pairs that fight each other, all around except in the north where the wall stands.
function fighters(slow) {
  const R = rng(905), list = [], ours = ['soldier', 'soldier', 'archer', 'soldier'], theirs = ['club', 'runner', 'torch', 'club', 'horn'], n = slow ? 26 : 40;
  for (let i = 0; i < n; i++) {
    const a = -2.35 + 4.7 * (i + .3 + .4 * R()) / n, row = i % 3, k = 15.9 + 1.25 * row + .5 * R(), x = Math.sin(a) * k, z = Math.cos(a) * k * .74, yaw = a + Math.PI, wide = .85 + .3 * R(), shade = [.10, .45, .75][row], y = W.groundH(x, z) - .05;
    const put = (who, side, more = {}) => list.push({ who, x: x + Math.cos(yaw) * side, y, z: z - Math.sin(yaw) * side, yaw, faces: side < 0 ? 1 : -1, rock: .10 + .07 * R(), phase: R(), shade, ...more });
    if (i % 13 === 6) { put('elephant', -1.4, { rock: .035 }); put('horn', 1.9); continue; }
    if (i % 17 === 11) { put('chariot', -1.6, { rock: .05 }); put('club', 1.5); continue; }
    put(ours[(R() * ours.length) | 0], -wide);
    put(theirs[(R() * theirs.length) | 0], wide);
  }
  return list;
}

export default {
  id: 'gate',
  sounds: SOUNDS,
  bed: { battle: .30, fire: .3, war_march: 0 },
  files: [
    ...['gate_static.png', 'gate_ground.webp', 'carve.webp'].map(name => './tex/' + name), ...['w1', 'w2', 'w5', 's0h', 'border', ...PAINTED].map(name => `./scroll/${name}.webp`), ...[...WAR_MODELS, ...Object.keys(THINGS)].map(name => `models/${name}.glb`),
    ...SOUNDS.map(name => name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`),
  ],

  async build(ctx) {
    const { engine, sound, progress, rest } = ctx, { scene, U, renderer, slow } = engine;
    const total = Object.keys(TEXTURES).length + 2 + SOUNDS.length;
    let loaded = 0;
    const tick = () => progress(.6 * ++loaded / total), loader = new THREE.TextureLoader();
    const paint = async name => { const t = await loader.loadAsync(`./scroll/${name}.webp`); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; renderer.initTexture(t); return t; }; // read as it was painted; the shaders turn it into light
    const [tex, baked, , ...pictures] = await Promise.all([loadTextures(TEXTURES, engine, tick), loadBakedLight('gate_static.png', 'gate_ground.webp', tick), sound.load(SOUNDS, tick), ...PAINTED.map(paint)]);
    const painted = Object.fromEntries(PAINTED.map((name, i) => [name, pictures[i]]));

    const root = new THREE.Group();
    scene.add(root);
    U.uBakeS.value = baked.stones;
    U.uBakeG.value = baked.ground;
    engine.setSun(W.SUN, new THREE.Color(...NIGHT.sun));
    describe(U);
    const skyLight = lightFromPhoto(engine, tex.env, 2.7);
    progress(.66, 'Raising the walls');
    await rest();

    const world = W.buildWorld(), stones = world.stone.count, floors = world.roots.count;
    const solid = (shape, material, cast = true, order = 0) => {
      const mesh = new THREE.Mesh(toGeometry(shape), material);
      mesh.castShadow = cast;
      mesh.renderOrder = order;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      return mesh;
    };
    // light for these is stored by corner number, one after the other, so the order matters
    const stone = more => dress(engine, 'stone', { baked: true, a: tex.stone, n: tex.stone_n, c: tex.carve, dry: 1, ...more });
    solid(world.stone, stone({ base: 0, tint: [1.42, .62, .42] }));
    solid(world.roots, stone({ base: stones, paved: true, tint: [.98, .82, .70] }));
    solid(W.buildGround(), dress(engine, 'ground', { a: tex.stone, n: tex.stone_n, c: tex.stone, mn: tex.stone_n }), false, 5);
    progress(.74);
    await rest();
    // The doors keep their own light, and can still move: one copy each.
    let base = stones + floors;
    const doors = world.doors.map((shape, i) => {
      const mesh = new THREE.InstancedMesh(toGeometry(shape), dress(engine, 'bark', { baked: true, base, a: tex.bark0, n: tex.bark0_n, tile: [.5, .8], tint: [.62, .44, .34], dry: 1 }), 1);
      base += shape.count;
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      root.add(mesh);
      return mesh;
    });

    const pyre = makeFire(engine, [W.PYRE[0], .05, W.PYRE[1]], 2.7);
    root.add(pyre.group);
    // charred beams: black, with fire in their cracks. They get no light from the fire they lie in, or they would be white
    const pile = heap(), stands = createSolid({ reach: 20 }); // what an arrow meets
    stands.add(world.stone, 'stone');
    stands.add(pile, 'wood');
    solid(pile, new THREE.ShaderMaterial({ name: 'charred', toneMapped: false, uniforms: { uNoise: U.uNoise, uLit: U.uLit, uLampP: U.uLampP },
      vertexShader: 'varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vW, vN; uniform sampler2D uNoise; uniform vec4 uLit; uniform vec3 uLampP; void main() { float a = texture2D(uNoise, vW.xz * .9 + vW.y * .7).r, b = texture2D(uNoise, vW.xy * 2.3 + vW.z).g, near = exp(-distance(vW.xz, uLampP.xz) * 1.1), hot = smoothstep(.58, .74, a * .6 + b * .45 + .16 * near) * near * (.8 + .3 * sin(uLit.z * 3. + a * 30.));
        gl_FragColor = vec4(vec3(.016, .012, .010) * (.5 + b) + vec3(.10, .035, .010) * max(vN.y * -.5 + .5, 0.) * near + vec3(1., .24, .035) * hot * min(1., uLit.x * .03) * 4.5, 1.); }` }), false);
    const flames = makeBlaze(engine, W.POSTS.map(p => [[p[0], W.BOWL - .04, p[1]], .36, 1.05]), 4);
    root.add(flames.mesh);
    const motes = makeMotes(engine, slow ? 160 : 420, { x: 0, half: 13, height: 6, z: -9, length: 19 });
    root.add(motes.dots);
    const smoke = makeSmoke(engine, { inner: 15.2, outer: 21, squash: .74, fighters: fighters(slow), picture: painted.crowd, star: [.10, .52, -.85] });
    root.add(smoke.group);
    progress(.82, 'Lighting the fires');
    await rest();

    const [chariot, banner] = await Promise.all(Object.entries(THINGS).map(([name, how]) => loadShape(name, how)));
    const stand = (object, x, z, turn, lean = 0) => { const seat = belong(object, U, { radius: .1 }); object.rotation.order = 'YXZ'; seat.place(x, W.FLOOR, z, turn); object.rotation.z = lean; root.add(object); };
    stand(chariot, ...W.CHARIOT);
    stands.add(chariot, 'wood');
    stands.ready();
    W.BANNERS.forEach(([x, z, turn, lean], i) => stand(i ? banner.clone() : banner, x, z, turn, lean));

    here = { root, smoke, pyre, flames, motes, doors, skyLight, shown: 0, shared: tex, painted, textures: [baked.stones, baked.ground, ...pictures] };
    this.blocks = W.BLOCKS.map(b => [...b]);
    here.war = await createWar(ctx, { root, smoke, doors, painted, stands, blocks: this.blocks });
    progress(.92, 'The drums come nearer');
    await rest();
    here.shadow = drawSunShadow(engine, SHADOWS);
  },

  // main views to draw once behind the loading screen, so nothing is prepared for the first time during the fight
  rehearsal: [[0, 1.6, 6, 0], [0, 1.6, 0, Math.PI / 2], [0, 1.6, 0, Math.PI], [0, 1.6, 0, -Math.PI / 2]],

  blocks: [],
  floorAt: W.floorAt,
  canStand: W.canStand,
  surfaceAt: () => here?.war.wet > .3 ? 'water' : 'stone',

  title(ctx, t) {
    const { camera } = ctx.engine;
    camera.position.set(-1.2 + .4 * Math.sin(t * .05), 1.25, 7.4);
    const a = aimAt(camera.position, .2, 3.3, -9);
    camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    here.war.idle(clamp(t - here.shown, 0, .05));
    here.shown = t;
  },

  enter({ player }) {
    const [x, z] = W.START;
    player.stand(x, z, W.floorAt(x, z), .02, .05);
    here.war.begin();
  },

  guide: () => here.war.guide(),
  update(ctx, dt) { here.war.update(dt); },
  voice: () => here.war.command(),
  lessons: () => here.war.lessons(),
  goal: () => null,
  get tale() { return here.war.tale; },

  // Firelight, smoke and moon for the moment `time`.
  light(ctx, time) {
    const { U, sun } = ctx.engine, { look, size } = ctx.pipeline, { smoke, pyre, flames, motes, war } = here, s = war.look, k = s.washed;
    if (here.posed) { here.posed = false; war.pose(); }
    const mix = (color, name, by = 1) => color.setRGB(...[0, 1, 2].map(i => (NIGHT[name][i] + (WASHED[name][i] - NIGHT[name][i]) * k) * by));
    const flicker = 1 + .10 * Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1) + .07 * Math.sin(time * 13.7) + .04 * Math.sin(time * 23.1), fire = NIGHT.fire + (WASHED.fire - NIGHT.fire) * k;
    mix(U.uSunC.value, 'sun');
    sun.color.copy(U.uSunC.value);
    mix(U.uSkyC.value, 'sky', 1 + s.white * (s.thick >= 0 ? 9 : 20));
    mix(U.uAmb.value, 'mist');
    if (s.white > 0) { U.uAmb.value.lerp(WHITE, Math.min(1, s.white)); U.uThick.value = s.thick >= 0 ? s.thick : Math.max(U.uThick.value, .9 * s.white ** 2); }
    U.uWet.value = war.wet;
    U.uGale.value = 1;
    U.uRoams.value = 0;
    U.uLampC.value.setRGB(...FLAME);
    U.uLit.value.set(fire * flicker * s.fire, .85 * (1 - k) * s.fire * (1 + (flicker - 1) * .7), time, 1);
    pyre.burn.value = (1 - .62 * k) * s.fire;
    pyre.coals.value = 1;
    pyre.smoke.value = .5 + .5 * k;
    pyre.wind.value = .25 + .12 * Math.sin(time * .7);
    pyre.pixels.value = size.height;
    pyre.show(false);
    flames.time.value = time;
    flames.wind.set(.20 + .10 * Math.sin(time * 1.3), .04);
    W.POSTS.forEach(([x, z], i) => { flames.burning[i] = (1 - k) * s.fire; flames.move(i, x, W.BOWL - .04, z); });
    flames.changed();
    motes.pixels.value = size.height;
    smoke.time.value = time;
    smoke.beat.value = time;
    smoke.pixels.value = size.height;
    smoke.fire.value = (1 - .60 * k) * (.85 + .15 * flicker) * s.fire;
    war.pixels(size.height);
    look.warmth.value = .55 * (1 - k);
    look.colour.value = 1.0 - .16 * k;
    look.exposure.value = (NIGHT.exposure + (WASHED.exposure - NIGHT.exposure) * k) * s.exposure * (1 + 30 * s.white ** 3);
    look.drops.value = s.drops;
  },

  sift() {},
  cameraJumped() {},
  lean(yes) { here?.motes.thin(yes); },

  reset() { here.war.reset(); },
  get war() { return here?.war; }, // for play tests
  // for test pictures: a moment by name (see `pretend` in gate.war.js)
  pretend(name) { here.war.pretend(name); here.posed = true; },

  leave(ctx) {
    const { scene, U } = ctx.engine, { look } = ctx.pipeline;
    ctx.things.clear();
    here.war.leave();
    ctx.engine.clear(here.root);
    handOver(here.shared);
    here.textures.forEach(t => t.dispose());
    here.skyLight.dispose();
    here.shadow.dispose();
    Object.keys(THINGS).forEach(unloadModel);
    scene.environment = null;
    U.uBakeS.value = U.uBakeG.value = U.uShadow.value = U.uGloss.value = null;
    U.uLit.value.set(0, 0, 0, 1);
    U.uWet.value = U.uLampFar.value = 0;
    U.uAir.value = .0095;
    look.colour.value = 1.10;
    look.warmth.value = look.drops.value = 0;
    here = null;
  },
};
