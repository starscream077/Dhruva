// The great demon: 4.5 m tall, slow, wrapped in fire. No arrow reaches him while he burns. Water puts him out, and then he can be hurt.
// Like the small one (demons.js) he knows nothing about the story; the place says where he comes from and what his blows do.
//
//   const giant = await createGiant(engine, { sound });   root.add(giant.group);   bow.targets.add(giant.target);
//   giant.come([x, z], [x, z]);        from there he walks out of the smoke to here, and then towards the player
//   giant.update(dt, player, pace);    pace below 1: time runs slowly for him
//   giant.soak();                      the fire is out
import * as THREE from 'three';
import { loadModel } from './models.js';
import { belong } from './lit.js';
import { meetsBall } from './bow.js';
import { makeBlaze } from './engine/effects.js';
import { makeEmbers } from './embers.js';
import { clamp, smooth, lerp } from './world.js';

export const GIANT_SOUNDS = ['giant_step', 'giant_roar', 'arrow_burns', 'steam', 'demon_slam', 'demon_break'];

const WALK = 1.25, FEET = 1.58;            // metres a second; and what the walking clip is made for, or his feet would slide
const TURN = .75;                          // radians a second: one can walk around him
const NEAR = 3.5;                          // metres from the player where he stops and strikes
const BODY = 2.0;                          // nobody can stand closer to him
const RESTS = 2.6;                         // seconds between two blows
// The two blows: how fast the clip runs, when it lands (both measured in the clip), how far ahead and to the side it reaches
const BLOWS = { swing: { rate: .80, lands: 1.56, ahead: 4.0, beside: 1.35 }, stomp: { rate: .62, lands: .76, ahead: 3.9, beside: 3.9 } };
const NEEDS = 3;                           // arrows at full draw, once the fire is out
const BREAKS = 3.2;                        // seconds until nothing is left of him
const turnTo = (from, to, most) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -most, most); };
// where flames sit: bone, width, height, how far above it
const FIRES = [['Head', .62, 1.5, .05], ['LeftArm', .72, 1.9, 0], ['RightArm', .72, 1.9, 0], ['LeftForeArm', .50, 1.2, -.15], ['RightForeArm', .50, 1.2, -.15], ['Spine', .95, 2.0, -.2], ['Hips', .85, 1.5, -.35], ['LeftLeg', .50, 1.1, -.3], ['RightLeg', .50, 1.1, -.3], ['LeftFoot', .45, .8, -.3], ['RightFoot', .45, .8, -.3]];
const PARTS = [['Head', .55, .25], ['Spine', .85, 0], ['Spine01', .85, 0], ['Hips', .80, 0], ['LeftArm', .45, 0], ['RightArm', .45, 0], ['LeftForeArm', .38, 0], ['RightForeArm', .38, 0], ['LeftLeg', .42, 0], ['RightLeg', .42, 0]];

export async function createGiant(engine, { sound }) {
  const { U } = engine, model = await loadModel('demon_big'), { object, mixer, clips } = model, group = new THREE.Group(), seat = belong(object, U, { radius: 1.6 });
  const u = { uFire: { value: 1 }, uGone: { value: 0 }, uHurt: { value: 0 }, uSoaked: { value: 0 }, uFlare: { value: 0 }, uLow: { value: new THREE.Vector3() }, uWide: { value: new THREE.Vector3(1, 1, 1) } }, bones = {};
  object.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox, m = o.material, before = m.onBeforeCompile;
    u.uLow.value.copy(min);
    u.uWide.value.subVectors(max, min);
    m.metalness = .25;
    m.color.multiplyScalar(.85);
    m.customProgramCacheKey = () => 'belong-giant';
    m.onBeforeCompile = s => {
      before(s);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform vec3 uLow, uWide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (position - uLow) / uWide;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uFire, uGone, uHurt, uSoaked, uFlare; vec3 burning;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float t = uLit.z, crack = smoothstep(1.5, 2.4, c.r / max(c.g, .004)) * smoothstep(.02, .10, c.r);
            vec4 q = texture2D(uNoise, vP.xy * vec2(1.7, 1.2) + vec2(vP.z * .37, -t * .16)), q2 = texture2D(uNoise, vP.xy * vec2(8.3, 4.6) + vec2(vP.z * 2., -t * .47)); float tongue = smoothstep(.38, .95, q.r * .45 + q2.g * .60), rim = pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 2.2), left = q.b * .65 + q2.a * .35 - mix(-.05, 1.05, uGone);
            if (uGone > 0. && left < 0.) discard;
            burning = vec3(1., .27, .045) * (crack * (1.2 + 3. * uFire + 5. * uFlare) + uFire * (tongue * tongue * .55 + rim * (.55 + .9 * q2.g) + .030) * (1. + 2.2 * uFlare) + (uGone > 0. ? smoothstep(.13, 0., left) * 9. + uGone * .8 : 0.) + uHurt * (.05 + .35 * rim));
            diffuseColor.rgb *= (1. + .35 * uSoaked) * (1. - .85 * uGone); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .30, uSoaked * .8);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += burning;');
    };
  });
  group.add(object, seat.shade);
  group.visible = false;
  const flames = makeBlaze(engine, FIRES.map(([, w, h]) => [[0, -50, 0], w, h]), engine.slow ? 2 : 3), embers = makeEmbers({ count: 150, size: 2.6, lasts: BREAKS * .75, seed: 57 }), v = new THREE.Vector3();
  group.add(flames.mesh, embers.dots);

  const at = new THREE.Vector3(), way = new THREE.Vector3(), middle = new THREE.Vector3();
  let state = 'gone', time = 0, clock = 0, turn = 0, speed = 0, playing = null, goal = null, blow = null, landed = false, wounds = 0, rests = 0, stride = 0, fire = 1, wantedFire = 1, next = 'stomp', struckPart = '';
  for (const name of ['swing', 'stomp', 'hit']) { const a = mixer.clipAction(clips[name]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
  function play(name, fade = .35, rate = 1, from = 0) {
    const a = mixer.clipAction(clips[name]);
    if (playing === a && a.loop === THREE.LoopRepeat) { a.timeScale = rate; return a; }
    const old = playing;
    a.reset();
    a.time = from;
    a.timeScale = rate;
    a.play();
    if (old && old !== a) old.crossFadeTo(a, fade, false);
    return (playing = a);
  }
  const go = name => { state = name; time = 0; };
  let hears = 1;

  const target = {
    at: middle, way, r: .9, sound: 'demon_hurt', matrix: null,
    meets(a, b) {
      if (state === 'gone' || state === 'kneels' || state === 'breaks') return -1;
      let best = -1;
      for (const [name, r, up] of PARTS) {
        const t = meetsBall(a, b, v.setFromMatrixPosition(bones[name].matrixWorld).setY(v.y + up), r + (fire > .5 ? .25 : 0)); // the fire around him is hit first
        if (t >= 0 && (best < 0 || t < best)) { best = t; struckPart = name; }
      }
      return best;
    },
    hit(point, direction, power) {
      if (fire > .3) { u.uFlare.value = 1; giant.burnt++; giant.onBurn?.(point, power); return; }
      const worth = power > .9 ? 1 : power > .5 ? .5 : .25;
      wounds += worth;
      u.uHurt.value = 1;
      giant.onHurt?.(wounds, struckPart);
      if (wounds < NEEDS - .01) { if (state !== 'strikes' || time < .3) { play('hit', .12, .9); go('hurt'); } return; }
      play('swing', .5, .34, 1.12);
      go('kneels');
      giant.onKneel?.();
    },
  };

  const giant = {
    group, target, at, burnt: 0, onBurn: null, onHurt: null, onKneel: null, onStrike: null, onStep: null, onBreak: null, onGone: null, onWarn: null,
    get state() { return state; },
    get wounds() { return wounds; },
    get burning() { return fire; },
    get chest() { return middle; },
    set pixels(height) { embers.pixels.value = height; },
    come([x, z], to, burns = true) {
      at.set(x, 0, z);
      goal = [...to];
      turn = Math.atan2(to[0] - x, to[1] - z);
      wounds = rests = speed = stride = 0;
      fire = wantedFire = burns ? 1 : 0;
      next = 'stomp';
      u.uGone.value = u.uHurt.value = u.uFlare.value = 0;
      u.uSoaked.value = burns ? 0 : 1;
      giant.burnt = 0;
      group.visible = object.visible = flames.mesh.visible = true;
      embers.stop();
      mixer.stopAllAction();
      playing = null;
      play('walk_heavy', 0, WALK / FEET);
      target.matrix = null;
      go('enters');
      settle(0);
    },
    // the water has gone over him
    soak() { wantedFire = 0; u.uSoaked.value = 1; target.matrix = bones.Spine.matrixWorld; target.sound = 'demon_hurt'; play('breathe', .4, .8); go('soaked'); },
    roar(gain = .9) { sound.play('giant_roar', gain * hears); u.uFlare.value = Math.max(u.uFlare.value, .8); },
    vanish() { state = 'gone'; group.visible = false; embers.stop(); },
    // for a test picture: this clip at this moment, so much on fire, so much gone
    pose(name, moment, burns = 1, gone = 0) { mixer.stopAllAction(); const a = mixer.clipAction(clips[name]); a.reset().play(); a.time = moment; mixer.update(0); fire = wantedFire = burns; u.uSoaked.value = burns ? 0 : 1; u.uGone.value = gone; group.visible = object.visible = true; settle(0); },
    stand(x, z, facing) { at.set(x, 0, z); turn = facing; },
    update(dt, player, pace = 1) {
      dt *= pace;
      clock += dt;
      embers.update(dt);
      if (state === 'gone') return;
      time += dt;
      const dx = player.x - at.x, dz = player.z - at.z, far = Math.hypot(dx, dz), towards = Math.atan2(dx, dz);
      hears = clamp(1.25 - far / 26, .3, 1);
      let wanted = 0, heading = towards;
      if (state === 'enters') {
        heading = Math.atan2(goal[0] - at.x, goal[1] - at.z);
        wanted = WALK;
        if (Math.hypot(goal[0] - at.x, goal[1] - at.z) < .5) { play('breathe', .5); go('looks'); giant.roar(1); }
      } else if (state === 'looks') { if (time > 1.8) go('comes'); }
      else if (state === 'comes') {
        rests = Math.max(0, rests - dt);
        const off = Math.abs(Math.atan2(Math.sin(towards - turn), Math.cos(towards - turn)));
        wanted = far > NEAR ? WALK * (off > .9 ? .4 : 1) : 0;
        if (wanted || off > .25) play('walk_heavy', .4, Math.max(.45, speed / FEET)); else play('breathe', .5);
        if (far < NEAR + .35 && !rests && off < .5) {
          blow = BLOWS[next];
          play(next, .3, blow.rate);
          next = next === 'stomp' ? 'swing' : 'stomp';
          landed = false;
          go('strikes');
          giant.roar(.55);
          giant.onWarn?.();
        }
      } else if (state === 'strikes') {
        const moment = blow.lands / blow.rate;
        if (time > moment * .45) heading = turn; // the blow is on its way; he cannot turn any more
        if (!landed && time >= moment) {
          landed = true;
          sound.play('demon_slam', 1 * hears);
          sound.play('giant_step', .9 * hears);
          const ahead = dx * Math.sin(turn) + dz * Math.cos(turn), beside = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
          giant.onStrike?.(blow === BLOWS.stomp ? far < blow.ahead && !player.inAir : ahead > -1 && ahead < blow.ahead && beside < blow.beside);
        }
        if (time > moment + .75) { rests = RESTS; play('breathe', .6); go('comes'); }
      } else if (state === 'soaked') {
        if (time > 2.6) go('comes');
      } else if (state === 'hurt') {
        if (time > .55) { play('breathe', .5); go('comes'); rests = Math.max(rests, .8); }
      } else if (state === 'kneels') {
        heading = turn;
        if (time > 3.1) { go('breaks'); sound.play('demon_break', 1); embers.burst(PARTS.map(([n]) => bones[n])); giant.onBreak?.(); }
      } else if (state === 'breaks') {
        heading = turn;
        u.uGone.value = Math.min(1, time / BREAKS);
        if (time > BREAKS) object.visible = false;
        if (time > BREAKS + 2.2) { giant.vanish(); giant.onGone?.(); return; }
      }
      seat.shade.visible = state !== 'breaks';

      turn = turnTo(turn, heading, dt * TURN * (state === 'enters' ? 2 : 1));
      speed += (wanted - speed) * (1 - Math.exp(-dt * 2.2));
      const oldX = at.x, oldZ = at.z;
      at.x += Math.sin(turn) * speed * dt;
      at.z += Math.cos(turn) * speed * dt;
      if (state !== 'enters') { at.x = lerp(at.x, clamp(at.x, -6.2, 6.6), .2); at.z = lerp(at.z, clamp(at.z, -6.2, 4.5), .2); }
      const nx = at.x - player.x, nz = at.z - player.z, close = Math.hypot(nx, nz);
      if (close < BODY && close > .01 && state !== 'breaks') { at.x += nx / close * (BODY - close); at.z += nz / close * (BODY - close); }
      if (dt > 0) way.set((at.x - oldX) / dt, 0, (at.z - oldZ) / dt);
      if (playing === mixer.clipAction(clips.walk_heavy) && speed > .3) { // one step every .69 s of the clip
        const step = Math.floor((playing.time + .05) / .69);
        if (step !== stride) { stride = step; sound.play('giant_step', .75 * hears); giant.onStep?.(hears); }
      }
      u.uHurt.value *= Math.exp(-dt * 4);
      u.uFlare.value *= Math.exp(-dt * 2.2);
      mixer.update(dt);
      settle(dt);
    },
  };
  function settle(dt) {
    fire += (wantedFire - fire) * (1 - Math.exp(-dt * 7));
    u.uFire.value = fire;
    seat.place(at.x, 0, at.z, turn);
    object.updateMatrixWorld(true);
    middle.setFromMatrixPosition(bones.Spine.matrixWorld);
    flames.mesh.visible = fire > .02 && state !== 'breaks';
    flames.time.value = clock;
    flames.wind.set(-way.x * .25, -way.z * .25);
    FIRES.forEach(([name, , , up], i) => {
      v.setFromMatrixPosition(bones[name].matrixWorld);
      flames.burning[i] = fire * (.62 + .10 * Math.sin(clock * 3 + i * 2) + .38 * u.uFlare.value);
      flames.move(i, v.x, v.y + up, v.z, 1 + .25 * u.uFlare.value);
    });
    flames.changed();
  }
  return giant;
}
