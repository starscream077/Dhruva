// A cloud that is not a cloud: locusts, sent in step like soldiers. They eat the light of the lamps, row by row, and that is the only clock.
// He holds the winnowing basket, breathes in until the two rings meet, and throws it up: the wind he calls takes the chaff away and leaves the grain.
//   const swarm = await createSwarm(ctx, { root, tex, people, director, touch, lamps, dance, parrot });     swarm.begins()   the stars go out      swarm.begin()   with the basket in his hands      swarm.ended = () => ...
//   state.part: sky | listen | basket | throws | turned | lit
import * as THREE from 'three';
import * as W from './village.world.js';
import { LIB } from '../shaders.js';
import { dress } from '../engine/materials.js';
import { makeRing } from '../engine/smoke.js';
import { createProps } from '../props.js';
import { createGrip } from '../hands.js';
import { loadShape, unloadModel } from '../models.js';
import { belong } from '../lit.js';
import { farShape } from '../people.js';
import { clamp, lerp, rng, smooth } from '../world.js';

export const SWARM_MODELS = ['turban'];
export const SWARM_LINES = ['3e02', '3e03', '3e04', '3e05', '3e06', '3e07', '3e20'];
export const SWARM_SOUNDS = ['locusts', 'inhale', 'exhale', 'great_gust', 'gust', 'rustle', 'squawk', 'wings', 'light', 'cheer', 'glow', 'broom', ...SWARM_LINES.map(id => 'voice/' + id)];
const BREATH = 2.5, NEARLY = .42, EASIER = .13, FLICK = .9;     // seconds until the rings meet; how far beside that still counts, and how much more after every slip; radians a second upwards that are a throw
const COMES = .46, FIRST = -28, LAST = 23.5, TURNS = 3;          // metres a second; where they begin; behind the last lamp; so many good throws
const BACK = 7.5;                                                // metres that one good throw drives them back
const STANDS = [0, 8.6];                                         // where he throws: the whole lane lies before him
const HOLD = [-.345, .62, .22];                                  // the basket, as in src/winnowing.js

export async function createSwarm(ctx, { root, tex, people, director, touch, lamps, dance, parrot }) {
  const { engine, player, input, things, sound, hud, phone, calm } = ctx, { camera, U, slow } = engine, eye = camera.position, { later } = director, { headman, village_child: boy, old_woman: she } = people, look = ctx.pipeline.look;

  // ---------- the cloud ----------
  const MANY = slow ? 2400 : phone ? 5000 : 7000, R = rng(5), g = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(MANY * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = R();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0, -.42, 0, 0, .42, 1, 0, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); // a small leaf
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = MANY;
  const uFront = { value: FIRST }, uThick = { value: 0 }, uHeard = { value: 0 }, uBlown = { value: 0 }, uTime = { value: 0 }, uUp = { value: 0 };
  const cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'locusts', side: THREE.DoubleSide, toneMapped: false, uniforms: { ...U, uFront, uThick, uHeard, uBlown, uTime, uUp },
    defines: { LAMPMUCH: '.95' },
    vertexShader: `attribute vec4 seed; uniform float uFront, uThick, uHeard, uBlown, uTime, uUp; varying vec3 vC;
      #include <common>
      #include <packing>
      ${LIB}
      void main() {
        float t = uTime, a = seed.w * 6.283, deep = 13. * seed.z * seed.z, near = step(.75, fract(seed.x * 7.7));
        vec3 p = vec3((seed.x - .5) * 36., .20 + 7.5 * pow(seed.y, 1.9) + deep * .20, uFront - deep + 1.6 * sin(seed.x * 40. + t * .3));
        p.xz += vec2(sin(t * (1.1 + seed.w) + a), cos(t * (1.3 + seed.y) + a * 2.)) * (.55 + .5 * seed.z); p.y += .35 * sin(t * (2.1 + seed.x * 2.) + a) + uUp * (4. + 9. * seed.w);
        p.y += uHeard * .75 * sin((p.z * .9) - t * 9.42); // in step: the whole cloud rises and falls at once
        p.z -= uBlown * (3. + 16. * seed.w); p.x += uBlown * 5. * sin(a); p.y += uBlown * (1. + 5. * seed.y);
        float flaps = sin(t * (38. + 22. * seed.y) + a), size = (.070 + .060 * seed.w) * (.8 + .5 * smoothstep(8., 30., distance(p, cameraPosition))) * smoothstep(seed.x * .9, seed.x * .9 + .1, uThick * 1.05);
        vec3 f = normalize(vec3(sin(a + t * .7) * .6, .2 * sin(t * 2. + a), 1.)), s = normalize(cross(vec3(0., 1., 0.), f)), q = p + (f * position.x + (s * (.55 + .45 * abs(flaps)) + vec3(0., 1., 0.) * flaps * .7) * position.z) * size;
        vec3 low = vec3(p.x, min(p.y, 2.2), p.z); float lit = lampGlow(low - vec3(0., 0., 2.5)) + lampGlow(low + vec3(0., 0., 2.5)) + lampGlow(low + vec3(0., 0., 7.));
        float glows = LAMPMUCH * smoothstep(13., 0., abs(p.z - uFront)) * smoothstep(7., .5, p.y); vC = vec3(.24, .165, .065) * (uSkyC * 1.5 + LAMPC * (lit * 2.4 + glows)) * (.45 + .8 * abs(flaps)); vC = mix(vC, vec3(1., .52, .14) * (.16 + .75 * pow(max(0., sin((p.z * .9) - t * 9.42)), 4.)), uHeard * .85);
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
      }`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }',
  }));
  cloud.frustumCulled = false; cloud.renderOrder = 4.5;
  // far away it is only a stain in which the stars go out
  const uRise = { value: 0 }, stain = new THREE.Mesh(new THREE.SphereGeometry(68, 40, 20), new THREE.ShaderMaterial({
    name: 'a cloud', side: THREE.BackSide, transparent: true, depthWrite: false, toneMapped: false, uniforms: { uRise, uTime, uNoise: U.uNoise, uHeard },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform float uRise, uTime, uHeard;
      void main() { vec3 d = normalize(vD); float a = atan(d.x, -d.z), up = asin(d.y), n = texture2D(uNoise, vec2(a * .22 + uTime * .006, up * .6 - uTime * .010)).r * .6 + texture2D(uNoise, vec2(a * .7 - uTime * .011, up * 1.9 + uTime * .02)).g * .4;
        float edge = uRise * 1.25 * (1. - .30 * a * a) + (n - .5) * .55 * smoothstep(0., .3, uRise), k = smoothstep(edge, edge - .22, up) * smoothstep(2.2, 1.2, abs(a)) * step(.001, uRise);
        float march = uHeard * pow(max(0., sin(up * 46. + uTime * 9.42 + (n - .5) * 5.)), 5.) * smoothstep(.25, .6, n); gl_FragColor = vec4(mix(vec3(.0035, .0030, .0032) * (.6 + n), vec3(.95, .34, .035), march * .8), k * .97); }`,
  }));
  stain.frustumCulled = false; stain.renderOrder = 9.7;
  // the wind he calls: long bright threads that run away from him
  const N = slow ? 70 : 150, gg = new THREE.InstancedBufferGeometry(), dice = new Float32Array(N * 4), uAge = { value: 9 }, uStrong = { value: 1 }, uFrom = { value: new THREE.Vector3() };
  for (let i = 0; i < dice.length; i++) dice[i] = R();
  gg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3)); gg.setIndex([0, 1, 2, 1, 3, 2]); gg.setAttribute('dice', new THREE.InstancedBufferAttribute(dice, 4)); gg.instanceCount = N;
  const threads = new THREE.Mesh(gg, new THREE.ShaderMaterial({
    name: 'the wind', transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uAge, uStrong, uFrom },
    vertexShader: `attribute vec4 dice; uniform float uAge, uStrong; uniform vec3 uFrom; varying vec2 v; varying float a;
      void main() { float start = dice.w * .55, t = max(0., uAge - start), run = t * (17. + 9. * dice.z), tail = 1.6 + 4.2 * dice.z, x = (dice.x - .5) * (3. + run * .9), y = .5 + 5.2 * dice.y * smoothstep(0., 14., run) + .6 * sin(run * .35 + dice.x * 9.);
        vec3 h = uFrom + vec3(x + .5 * sin(run * .5 + dice.y * 20.), y, -run), b = h + vec3(.12 * sin(run + dice.x * 9.), -.05, tail); vec3 c = mix(b, h, position.x), e = cameraPosition - c, s = normalize(cross(h - b, e)); c += s * position.y * (.006 + .0016 * length(e));
        v = vec2(position.x, position.y); a = step(.001, t) * smoothstep(0., .15, t) * smoothstep(2.1, 1.0, t) * uStrong; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }`,
    fragmentShader: 'varying vec2 v; varying float a; void main() { gl_FragColor = vec4(vec3(1., .80, .48) * (1. - v.y * v.y) * v.x * sin(v.x * 3.1416) * a * .9, 1.); }',
  }));
  threads.frustumCulled = false; threads.renderOrder = 6.6;
  const ring = makeRing(engine);
  root.add(cloud, stain, threads, ring.mesh);

  // ---------- turbans ----------
  const cap = await loadShape('turban', { turn: -Math.PI / 2, bright: .9, metal: 0 }), holder = new THREE.Group(), CAPS = 12, plain = cap.children[0].geometry, round = plain.index ? plain : plain.clone().setIndex([...Array(plain.attributes.position.count).keys()]), caps = new THREE.InstancedMesh(farShape(round, .24, .022), cap.children[0].material, CAPS), flies = Array.from({ length: CAPS }, () => null), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), tone = new THREE.Color();
  holder.add(caps); belong(holder, U, { radius: .01 }); const hats = holder.children[0]; hats.frustumCulled = false; root.add(holder);
  for (let i = 0; i < CAPS; i++) { hats.setMatrixAt(i, M.makeScale(0, 0, 0)); hats.setColorAt(i, tone.setRGB(...[[1.5, 1.5, 1.5], [1.2, .5, .2], [1, .8, .35], [1.3, 1.25, 1.1]][i % 4])); }
  function loses(people_) { people_.forEach(([x, y, z], i) => { if (i < CAPS) flies[i] = { x, y, z, vx: (R() - .5) * 3, vy: 3.6 + 2.5 * R(), vz: -7 - 5 * R(), t: 0, a: R() * 6, s: 2 + 5 * R() }; }); }
  function capsFly(dt) { let any = false; flies.forEach((c, i) => { if (!c) return; any = true; c.t += dt; c.vy -= (c.t < 1.2 ? 1.2 : 6) * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.vz *= Math.exp(-dt * .35); const floor = W.groundH(c.x, c.z) + .05; if (c.y < floor) { c.y = floor; c.vx = c.vz = c.vy = 0; c.s *= Math.exp(-dt * 6); } hats.setMatrixAt(i, M.compose(P.set(c.x, c.y, c.z), Q.setFromEuler(E.set(c.a + c.t * c.s, c.t * c.s * .7, c.a)), S)); }); hats.visible = any; if (any) hats.instanceMatrix.needsUpdate = true; }

  // ---------- the basket ----------
  const { copies, ...props } = createProps({ engine, root }), [flat] = copies(W.makeBasket(), dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [2.4, 2.4], straw: true, dry: 1.3, tint: [1.7, 1.45, 1.05] }), 1, 2), grip = createGrip(flat), h = new THREE.Vector3();
  let s;
  const fresh = () => ({ part: '', time: 0, front: FIRST, pace: 0, push: 0, rise: 0, riseTo: 0, thick: 0, thickTo: 0, heard: 0, listens: 0, holding: false, held: 0, speed: 0, peak: 0, pitch: 0, slips: 0, good: 0, throws: 0, pause: 0, met: 0, back: 0, dip: 0, has: false, blown: 0, up: 0, said: new Set(), told: new Set(), idle: 0, looks: 0, lights: null, lean: 0, half: false, tale: {} });
  s = fresh();
  const go = part => { s.part = part; s.time = s.idle = 0; }, once = (id, text, seconds = 7) => { if (s.told.has(id)) return; s.told.add(id); hud.hint(text, seconds); }, says = (person, id) => { const long = director.sayNow(id); person?.talk(long); return long; };
  const breath = things.add({ at: [0, 0, 0], size: 2, mark: null, word: 'Breathe in', icon: 'wind', hold: 1e7, first: () => true, ready() { const l = things.looking; breath.at[0] = eye.x + l.x; breath.at[1] = eye.y + l.y; breath.at[2] = eye.z + l.z; return s.part === 'throws' && s.pause <= 0; }, use() {} });
  const take = things.add({ at: [0, 0, 0], size: .3, mark: null, word: 'Take the basket', icon: 'hand', first: () => true, ready() { take.at[0] = she.at.x; take.at[1] = she.at.y + 1.05; take.at[2] = she.at.z; return s.part === 'basket' && s.time > 1.2; }, use() { takes(); } });

  function begins() { // the first stars have gone
    go('sky');
    s.riseTo = .42; s.look = [0, 15, -40];
    dance.stops();
    sound.mood({ festival: 0, locusts: .10 }, 3);
    dance.turns(0, -40);
    later(2.6, () => { const k = says(boy, '3e02'); later(k + 1.3, () => { s.riseTo = .62; const l = says(headman, '3e03'); dance.afraid(true); sound.mood({ locusts: .26 }, 3); later(l + .9, () => { go('listen'); s.look = null; hud.setVoice('Listen'); hud.openVoice(true); s.thickTo = 1; }); }); });
  }
  function heard() { // he has listened long enough
    hud.openVoice(false);
    const long = says(null, '3e04');
    later(long + .6, () => { hud.setVoice('Bow'); brings(); });
  }
  function brings() {
    go('basket');
    she.holding = null;
    she.walk([[player.x - 1.5, player.z - 1.6], [player.x - .40, player.z - 1.20]], () => { she.face(player.x, player.z); later(.3, () => says(she, '3e05')); }, { fast: 1.1 });
  }
  function takes() {
    s.has = true;
    she.holding = null;
    sound.play('rustle', .5);
    ctx.safe('swarm');
    starts(s.half ? -7 : FIRST + 3);
    she.walk([[-2.6, 9.6]], () => she.face(0, -20), { fast: 1 });
  }
  function starts(front) {
    go('throws');
    s.has = true; s.front = front; s.pace = s.half ? .75 : 1; s.pause = .8; s.thick = Math.max(s.thick, .5); s.thickTo = 1; s.rise = Math.max(s.rise, .6); s.riseTo = .75;
    hud.onlyAction(true);
    once('breath', phone ? 'Hold: breathe in. Swing up and let go when the rings meet' : 'Hold E: breathe in. Look up and let go when the rings meet', 9);
  }
  function throws(right, power) {
    s.throws++; s.pause = 2.3; s.back = 1; s.looks = 2.4; s.held = 0; s.holding = false; things.working = null;
    const first = s.throws === 1 && !s.half;
    uFrom.value.set(player.x, W.floorAt(player.x, player.z), player.z);
    if (first) { // it takes everything that is loose
      blows(.75, 2.5);
      later(.35, () => { const heads = [headman, people.cartman].map(p => { const e = p.bones.head.matrixWorld.elements; p.bare = 1; return [e[12], e[13] + .18, e[14]]; }); for (let i = 0; i < 10; i++) heads.push([(R() - .5) * 11, 1.75, 3 - 5 * R()]); loses(heads); dance.bare(1); sound.play('cheer', .22); });
      later(.45, () => { sound.play('squawk', .6); sound.play('wings', .5); parrot.flyTo(3, 8.5, -24, Math.PI); const k = director.sayNow('3e06'); parrot.chatter(k); });
      s.pause = 4.2;
      once('again', 'Once more. Into the cloud this time', 6);
      return;
    }
    if (!right) { s.slips++; sound.play('gust', .45); blows(.20, .6); once('meet', 'Swing up and let go when the two rings meet', 6); return; }
    s.good++; s.met = 1;
    blows(1, BACK + power);
    if (s.good >= TURNS) turned();
  }
  function blows(strong, metres) {
    uAge.value = 0; uStrong.value = strong; s.push += metres; s.lean = strong;
    sound.play('great_gust', .25 + .75 * strong); if (strong > .5) { hud.buzz(40); player.shake = calm ? 0 : .35; }
  }
  function turned() {
    go('turned');
    hud.onlyAction(false); hud.hideHint();
    s.turning = true;
    sound.mood({ locusts: 0 }, 5);
    later(2.2, () => { dance.afraid(false); const l = director.sayNow('3e07'); later(l * .45, () => { s.lights = 16; }); later(l + .8, () => { sound.play('cheer', .6); }); later(l + 9.0, () => { go('lit'); api.ended?.(); }); });
  }
  function dark() { // the last lamp is out: once more, with half of them
    s.pause = 99;
    later(1.4, () => ctx.wipe(() => { s.half = true; api.again(); }));
  }
  function swings(dt) {
    const v = (player.toPitch - s.pitch) / Math.max(dt, .004), holds = s.part === 'throws' && things.working === breath, enough = NEARLY + EASIER * s.slips;
    s.pitch = player.toPitch;
    s.speed += (v - s.speed) * (1 - Math.exp(-dt * 24));
    s.peak = Math.max(s.peak * Math.exp(-dt * 4), s.speed);
    s.pause = Math.max(0, s.pause - dt);
    if (holds) {
      if (!s.holding) { s.holding = true; s.held = 0; s.peak = 0; s.voice = sound.play('inhale', .7); }
      s.held += dt; s.idle = 0;
      if (s.held > BREATH + enough + .5) { s.holding = false; things.working = null; s.pause = 1; sound.play('exhale', .4); s.held = 0; }
    } else if (s.holding) {
      s.holding = false;
      s.voice?.volume.gain.setTargetAtTime(0, sound.context.currentTime, .1);
      if (s.held > .5) throws(Math.abs(s.held - BREATH) <= enough && s.peak > (ctx.tour?.drives ? FLICK * .15 : FLICK), clamp(s.peak / 3)); else s.held = 0;
    }
    breath.done = holds ? Math.min(.999, s.held / BREATH) : 0;
    hud.cue(holds && s.held > BREATH - enough ? 'Up!' : '', true);
    ring.strength.value += ((s.part === 'throws' && s.pause <= 0 ? holds ? 1 : .40 : 0) - ring.strength.value) * (1 - Math.exp(-dt * 7));
    s.met = Math.max(0, s.met - dt * 1.4); ring.met.value = s.met; ring.open.value = holds ? 1 - s.held / BREATH : 1;
    ring.mesh.visible = ring.strength.value > .01 || s.met > 0;
    if (ring.mesh.visible) { ring.mesh.position.set(0, 0, -1).applyMatrix4(camera.matrixWorld); ring.mesh.quaternion.copy(camera.quaternion); }
  }
  function basket(dt) {
    const quick = k => 1 - Math.exp(-dt * k);
    s.dip += ((s.holding ? 1 : 0) - s.dip) * quick(6); s.back *= Math.exp(-dt * 5);
    if (s.has) {
      const sn = Math.sin(player.yaw), cs = Math.cos(player.yaw), ahead = HOLD[1] - .05 * s.dip, [x, y, z] = flat.at, k = quick(17);
      h.set(eye.x - sn * ahead, eye.y + HOLD[0] + HOLD[2] * player.pitch - .085 * s.dip + .24 * s.back, eye.z - cs * ahead);
      const far = Math.hypot(h.x - x, h.y - y, h.z - z) > 1.4; flat.put(far ? h.x : lerp(x, h.x, k), far ? h.y : lerp(y, h.y, k), far ? h.z : lerp(z, h.z, k), player.yaw, .10 + .22 * s.back - .12 * s.dip, 0, 1);
      grip.holds(touch.right, [.262, .012, .06], [1, -.45, 0], [-.25, .35, -1], 1.15); grip.holds(touch.left, [-.262, .012, .06], [-1, -.45, 0], [.25, .35, -1], 1.15);
      player.burden = true;
    } else if (s.part === 'basket') { // the old woman brings it
      const f = P.set(Math.sin(she.turn), 0, Math.cos(she.turn)), e = she.bones.hips.matrixWorld.elements, x = e[12] + f.x * .34, y = e[13] + .24, z = e[14] + f.z * .34;
      flat.put(x, y, z, she.turn + Math.PI, .05, 0, 1);
      s.grip ??= { right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() }, left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } };
      for (const [name, k] of [['left', 1], ['right', -1]]) { const q = s.grip[name]; q.at.set(x + f.z * k * .25 - f.x * .08, y - .01, z - f.x * k * .25 - f.z * .08); q.along.set(f.x, .15, f.z); q.palm.set(-f.z * k, .5, f.x * k); }
      she.holding = s.grip;
    } else flat.hide();
  }
  const api = {
    cloud, stain, ring, breath, take, ended: null, front: uFront,
    get state() { return s; }, get on() { return !!s.part; }, get talks() { return !!s.part && s.part !== 'lit'; },
    get heard() { return s.heard; }, get still() { return s.part === 'throws' || s.part === 'turned' || s.listens > 0; }, get carries() { return s.has; },
    get look() { return s.look ?? null; }, wants: null, STANDS, BREATH,
    mutter: () => s.part === 'throws' ? '3e20' : null,
    begins,
    // at its safe point, and after the last lamp has gone out
    again() {
      const half = s.half; s = fresh(); s.half = half; hud.cue('');
      dance.gathers(); dance.stops(); dance.turns(0, -40); dance.afraid(true);
      lamps.begin(half ? -7.5 : -99);
      player.stand(...STANDS, W.floorAt(...STANDS), 0, .05);
      she.appear(-2.6, W.floorAt(-2.6, 9.6) + W.rimAt(-2.6, 9.6), 9.6, Math.PI); she.does('stand');
      for (const p of [headman, people.cartman]) p.bare = half ? 1 : 0;
      dance.bare(half ? 1 : 0);
      sound.mood({ locusts: .3, festival: 0 }, 1);
      s.rise = .62; s.thick = 1;
      starts(half ? -8.5 : FIRST + 3);
      if (half) s.throws = 1;
    },
    hide() { s = fresh(); cloud.visible = stain.visible = threads.visible = ring.mesh.visible = false; flat.hide(); hud.cue(''); hud.onlyAction(false); look.listen.value = 0; uBlown.value = uUp.value = 0; for (let i = 0; i < CAPS; i++) { flies[i] = null; hats.setMatrixAt(i, M.makeScale(0, 0, 0)); } hats.visible = false; hats.instanceMatrix.needsUpdate = true; for (const p of [headman, people.cartman]) p.bare = 0; dance.bare(0); lamps.lean(0, 0); },
    listens(yes) { s.wants = yes && s.part === 'listen'; },
    update(dt) {
      if (!s.part) return;
      s.looks = Math.max(0, s.looks - dt);
      s.time += dt; uTime.value += dt; uAge.value += dt;
      props.update(dt);
      // listening: everything grows dark, only they do not
      const on = s.wants ? 1 : 0; s.heard += (on - s.heard) * (1 - Math.exp(-dt * 4)); look.listen.value = s.heard; uHeard.value = s.heard;
      if (s.part === 'listen') { if (on) { s.listens += dt; if (s.listens > 2.4 && !s.said.has('3e04')) { s.said.add('3e04'); s.wants = false; heard(); } } else { s.idle += dt; if (s.idle > 3) once('listen', phone ? 'Hold Listen' : 'Hold Q to listen', 7); } }
      const t = uTime.value; sound.near('locusts', s.turning ? Math.max(0, .5 - s.time * .09) : s.thick * (.20 + .28 * smooth(-28, 6, s.front)) * (s.heard > .3 ? .55 + .75 * Math.max(0, Math.sin(t * 9.42)) ** 2 : 1) * (s.part ? 1 : 0), 0);
      s.rise += (s.riseTo - s.rise) * (1 - Math.exp(-dt * .55)); s.thick += (s.thickTo - s.thick) * (1 - Math.exp(-dt * .6));
      if (s.part === 'throws') {
        const step = Math.min(s.push, dt * 9); s.push -= step; s.front += (s.pause > 50 ? 0 : COMES * s.pace * dt) - step;
        s.front = Math.max(FIRST - 4, s.front);
        lamps.reached(s.front);
        if (s.front > LAST && s.pause < 50) dark();
        s.idle += dt; if (s.idle > 30 && !s.said.has('3e20') && director.quiet) { s.said.add('3e20'); director.sayNow('3e20'); }
      }
      if (s.turning) { s.front -= dt * lerp(4, 15, smooth(0, 4, s.time)); uBlown.value = smooth(.2, 5.5, s.time); uUp.value = smooth(.5, 6, s.time); s.riseTo = 0; s.thickTo = s.time > 3 ? 0 : 1; }
      if (s.lights !== null) { s.lights -= dt * 5.2; lamps.lights(s.lights); if (Math.random() < dt * 5) sound.play('light', .06 + .06 * Math.random(), 0, undefined, undefined, Math.random() - .5); if (s.lights < -28) s.lights = null; }
      s.lean *= Math.exp(-dt * 1.5); lamps.lean(0, -.75 * s.lean); U.uPuff.value.set(0, 2, 2.2 * s.lean, .012); U.uPuffTo.value.set(0, -1);
      uFront.value = s.front; uThick.value = s.thick; uRise.value = s.rise;
      cloud.visible = s.thick > .02; stain.visible = s.rise > .01; threads.visible = uAge.value < 3.2;
      swings(dt); basket(dt); capsFly(dt);
      if (s.part === 'throws' || s.part === 'turned') { const wants = s.part === 'throws' ? 1 : 0; for (const name of ['headman', 'cartman', 'weaver', 'village_woman', 'water_woman', 'wrestler', 'village_child']) { const p = people[name]; p.stoop += ((wants ? .30 : 0) - p.stoop) * (1 - Math.exp(-dt * 3)); p.dances = wants ? { much: .7, sway: 0, up: .9 } : null; } }
    },
    leave() { U.uPuff.value.z = 0; look.listen.value = 0; SWARM_MODELS.forEach(unloadModel); },
  };
  api.hide();
  return api;
}
