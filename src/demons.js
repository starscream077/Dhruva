// The small demon: how he comes, warns, strikes, staggers, falls and breaks into embers. He knows nothing about the story;
// a place puts him somewhere, updates him every frame, and says what happens when he strikes.
//
//   const demon = await createDemon(engine, { sound, steer });   steer(x, z, out) pushes him away from things that stand around: out[0], out[1]
//   root.add(demon.group);   bow.targets.add(demon.target);
//   demon.come(x, y, z);     demon.update(dt, player, floorAt);   demon.onStrike = () => ...   demon.onGone = () => ...
import * as THREE from 'three';
import { loadModel } from './models.js';
import { belong } from './lit.js';
import { meetsBall } from './bow.js';
import { makeEmbers } from './embers.js';
import { clamp, smooth } from './world.js';

export const DEMON_SOUNDS = ['demon_growl', 'demon_hurt', 'demon_break', 'demon_slam'];

const RUN = 2.2, RUN_FEET = 2.97;       // metres a second he comes; and what the running clip is made for, or his feet would slide
const WALK_FEET = .96;                  // the same for the walking clip; he uses it backwards
const ZIGZAG = .75, TURNS = 2.1;        // radians to each side, and how fast he changes sides
const REACH = 2.3;                      // metres from the player where he begins to strike
const WARNS = .9, DOWN = 1.12;          // seconds of flaring eyes, and when his fists come down (measured in the clip)
const LEAPS = 1.5;                      // metres he comes nearer with the blow
const HITS = 1.35;                      // metres in front of him that the blow reaches
const AIMS = .55;                       // seconds of the warning in which he still turns with the player
const BACKS = 1.7, SPACE = 3.6;         // after a blow he backs off: metres a second, and how far. Then there is time to draw
const BODY = .95;                       // nobody can stand closer to him
const EMBERS = 80, BREAKS = 1.6;        // seconds until nothing is left of him
const TOUGH = 2;                        // arrows; one at full draw in the chest is enough too

const turnTo = (from, to, most) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -most, most); };

// What he looks like: cracks and eyes that glow, and how he burns away. Also for those who only throw things (src/throwers.js).
export function dressDemon({ U }, object) {
  const group = new THREE.Group(), seat = belong(object, U, { radius: .55 });
  const u = { uGlow: { value: 0 }, uGone: { value: 0 }, uHurt: { value: 0 }, uLow: { value: new THREE.Vector3() }, uWide: { value: new THREE.Vector3(1, 1, 1) } };
  const bones = {};
  object.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const { min, max } = o.geometry.boundingBox;
    u.uLow.value.copy(min);
    u.uWide.value.subVectors(max, min);
    const m = o.material, before = m.onBeforeCompile;
    m.metalness = .15;
    m.color.multiplyScalar(.8);
    m.customProgramCacheKey = () => 'belong-demon';
    m.onBeforeCompile = s => {
      before(s);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform vec3 uLow, uWide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (position - uLow) / uWide;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uGlow, uGone, uHurt; vec3 burning;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float crack = smoothstep(1.55, 2.4, c.r / max(c.g, .004)) * smoothstep(.02, .10, c.r);
            vec2 e = vec2(abs(vP.x - .5) - .0335, vP.y - .872) * vec2(1.23, 1.4); float eye = smoothstep(.019, .009, length(e)) * step(.62, vP.z);
            vec4 q = texture2D(uNoise, vP.xy * vec2(1.1, 1.3) + vP.z * .37), q2 = texture2D(uNoise, vP.xy * 4.7 + vP.z); float left = q.r * .65 + q2.g * .35 - mix(-.05, 1.05, uGone);
            if (uGone > 0. && left < 0.) discard;
            burning = vec3(1., .30, .05) * (crack * (.9 + 9. * uGlow) + (uGone > 0. ? smoothstep(.13, 0., left) * 9. + uGone * .8 : 0.) + uHurt * .55) + vec3(1., .45, .10) * eye * (.5 + 16. * uGlow);
            diffuseColor.rgb *= 1. - .85 * uGone; }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += burning;');
    };
  });
  group.add(object, seat.shade);
  group.visible = false;
  return { group, seat, bones, u };
}

export async function createDemon(engine, { sound, steer }) {
  const model = await loadModel('demon_small'), { object, mixer, clips } = model, { group, seat, bones, u } = dressDemon(engine, object);

  const embers = makeEmbers({ count: EMBERS, lasts: BREAKS * .75 }), { chance } = embers, v = new THREE.Vector3();
  group.add(embers.dots);
  const burns = ['Hips', 'Spine01', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg'].map(n => bones[n]);

  // ---------- his body ----------
  const at = new THREE.Vector3(), way = new THREE.Vector3(), push = [0, 0];
  let turn = 0, state = 'gone', time = 0, clock = 0, side = 1, speed = 0, health = TOUGH, struck = false, playing = null, held = 0, flung = [0, 0];
  for (const name of ['attack', 'hit', 'fall']) { const a = mixer.clipAction(clips[name]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
  function play(name, fade = .18, rate = 1) {
    const a = mixer.clipAction(clips[name]);
    if (playing === a && a.loop === THREE.LoopRepeat) { a.timeScale = rate; return; }
    const old = playing;
    a.reset();
    a.timeScale = rate;
    a.play();
    if (old && old !== a) old.crossFadeTo(a, fade, false);
    playing = a;
  }
  const go = next => { state = next; time = 0; };
  const loud = player => clamp(1.2 - Math.hypot(at.x - player.x, at.z - player.z) / 16, .15, 1);
  let hears = 1;

  const parts = [['Head', .20, .10], ['Spine', .27, 0], ['Spine01', .27, 0], ['Hips', .25, 0], ['LeftLeg', .13, 0], ['RightLeg', .13, 0], ['LeftForeArm', .12, 0], ['RightForeArm', .12, 0]];
  const middle = new THREE.Vector3();
  let struckPart = '';
  const target = {
    at: middle, way, r: .30, sound: 'demon_hurt', matrix: null,
    meets(a, b) {
      if (state === 'gone' || state === 'fall' || state === 'breaks' || state === 'thrown') return -1;
      let best = -1;
      for (const [name, r, up] of parts) {
        v.setFromMatrixPosition(bones[name].matrixWorld).y += up;
        const t = meetsBall(a, b, v, r);
        if (t >= 0 && (best < 0 || t < best)) { best = t; struckPart = name; }
      }
      return best;
    },
    hit(point, direction, power) {
      const chest = struckPart === 'Spine' || struckPart === 'Spine01' || struckPart === 'Head';
      health -= chest && power > .97 ? TOUGH : 1;
      u.uHurt.value = 1;
      demon.wounds++;
      if (health > 0) { play('hit', .08, 1.25); go('hurt'); return; }
      play('fall', .10, 1.15);
      go('fall');
      demon.falls++;
      demon.onFall?.();
    },
  };

  function breakUp() {
    go('breaks');
    demon.onBreak?.();
    sound.play('demon_break', .95 * hears);
    embers.burst(burns);
  }

  const demon = {
    group, target, at, wounds: 0, falls: 0, strikes: 0, onStrike: null, onGone: null, onWarn: null, onFall: null, onBreak: null,
    get state() { return state; },
    get pixels() { return embers.pixels; },
    come(x, y, z, facing = 0) {
      at.set(x, y, z);
      turn = facing;
      health = TOUGH;
      speed = u.uGone.value = u.uGlow.value = u.uHurt.value = 0;
      side = chance() < .5 ? -1 : 1;
      group.visible = object.visible = true;
      embers.stop();
      mixer.stopAllAction();
      playing = null;
      play('stand');
      target.matrix = bones.Spine.matrixWorld;
      go('looks');
      settle();
    },
    // a friend holds him by the horns: for so many seconds he can do nothing
    hold(seconds) { if (state === 'gone' || state === 'fall' || state === 'breaks' || state === 'thrown') return false; play('hit', .15, .55); go('held'); held = seconds; return true; },
    // something very large runs into him: he flies that way, and breaks
    knock(x, z) {
      if (state === 'gone' || state === 'fall' || state === 'breaks' || state === 'thrown') return false;
      const l = Math.hypot(x, z) || 1;
      flung = [x / l * 6.5, z / l * 6.5];
      turn = Math.atan2(-x, -z);
      play('fall', .06, 1.6);
      go('thrown');
      demon.falls++;
      demon.onFall?.();
      return true;
    },
    get head() { return v.setFromMatrixPosition(bones.Head.matrixWorld); },
    vanish() { state = 'gone'; group.visible = false; target.matrix = null; },
    // for a test picture: this clip at this moment
    pose(name, moment, flare = 0, gone = 0) { play(name, 0); mixer.stopAllAction(); const a = mixer.clipAction(clips[name]); a.reset().play(); a.time = moment; mixer.update(0); u.uGlow.value = flare; u.uGone.value = gone; settle(); },
    update(dt, player, floorAt) {
      clock += dt;
      embers.update(dt);
      if (state === 'gone') return;
      time += dt;
      hears = loud(player);
      const dx = player.x - at.x, dz = player.z - at.z, far = Math.hypot(dx, dz), towards = Math.atan2(dx, dz), before = v.copy(at).clone();
      let wanted = 0, flare = 0, heading = towards;
      if (state === 'looks') { // he has seen the player
        if (time > .9) go('comes');
      } else if (state === 'comes') {
        side = Math.sin(clock * TURNS) > 0 ? 1 : -1;
        const near = smooth(2.5, 6, far);
        heading = towards + ZIGZAG * near * Math.sin(clock * TURNS);
        steer(at.x, at.z, push);
        heading = Math.atan2(Math.sin(heading) + push[0], Math.cos(heading) + push[1]);
        wanted = RUN;
        play('run', .2, Math.max(.5, speed / RUN_FEET * 1.05));
        if (far < REACH) { play('attack', .15); go('strikes'); struck = false; sound.play('demon_growl', .95); demon.onWarn?.(); }
      } else if (state === 'strikes') {
        flare = smooth(0, .25, time) * smooth(DOWN + .5, DOWN, time);
        if (time < AIMS) turn = turnTo(turn, towards, dt * 2.2); else heading = turn; // once the blow is on its way he cannot turn any more: a step aside is enough
        if (time >= WARNS && time < DOWN) wanted = -1;
        if (!struck && time >= DOWN) {
          struck = true;
          demon.strikes++;
          sound.play('demon_slam', .9 * hears);
          const ahead = dx * Math.sin(turn) + dz * Math.cos(turn), beside = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
          demon.onStrike?.(ahead > -.2 && ahead < HITS && beside < .62);
        }
        if (time > 1.9) go('backs');
      } else if (state === 'backs') {
        steer(at.x, at.z, push);
        play('walk', .25, -BACKS / WALK_FEET);
        wanted = far < SPACE ? -BACKS : 0;
        if (time > 2.4 || (far >= SPACE && time > .8)) go('comes');
      } else if (state === 'held') {
        if (playing.time > 1.1) { playing.time = .35; } // he tears at what he cannot reach
        heading = towards + 1.1 * Math.sin(time * 5.3);
        turn = turnTo(turn, heading, dt * 3);
        if (time > held) go('comes');
      } else if (state === 'thrown') {
        at.x += flung[0] * dt; at.z += flung[1] * dt;
        flung[0] *= Math.exp(-dt * 2.6); flung[1] *= Math.exp(-dt * 2.6);
        if (time > .95) breakUp();
      } else if (state === 'hurt') {
        if (time > .75) go('comes');
      } else if (state === 'fall') {
        if (time > 1.25) breakUp();
      } else if (state === 'breaks') {
        u.uGone.value = Math.min(1, time / BREAKS);
        flare = .4;
        if (time > BREAKS) { object.visible = seat.shade.visible = false; }
        if (time > BREAKS + 1.6) { demon.vanish(); demon.onGone?.(); return; }
      }
      if (state !== 'breaks') seat.shade.visible = true;

      if (state === 'comes' || state === 'looks' || state === 'backs') turn = turnTo(turn, heading, dt * 4.5);
      if (state === 'strikes' && wanted) { const step = LEAPS * dt / (DOWN - WARNS); at.x += Math.sin(turn) * step * smooth(.9, 1.5, far); at.z += Math.cos(turn) * step * smooth(.9, 1.5, far); speed = 0; }
      else {
        speed += (wanted - speed) * (1 - Math.exp(-dt * 6));
        at.x += Math.sin(turn) * speed * dt;
        at.z += Math.cos(turn) * speed * dt;
      }
      const nx = at.x - player.x, nz = at.z - player.z, close = Math.hypot(nx, nz);
      if (close < BODY && close > .01 && state !== 'fall' && state !== 'breaks' && state !== 'thrown') { at.x += nx / close * (BODY - close); at.z += nz / close * (BODY - close); }
      if (state === 'backs') { at.x += push[0] * dt * .8; at.z += push[1] * dt * .8; }
      at.y = floorAt(at.x, at.z);
      way.subVectors(at, before).divideScalar(Math.max(dt, .001)).setY(0);
      u.uGlow.value += (flare - u.uGlow.value) * (1 - Math.exp(-dt * 14));
      u.uHurt.value *= Math.exp(-dt * 6);
      mixer.update(dt);
      settle();
    },
  };
  function settle() {
    seat.place(at.x, at.y, at.z, turn);
    object.updateMatrixWorld(true);
    middle.setFromMatrixPosition(bones.Spine.matrixWorld);
  }
  return demon;
}
