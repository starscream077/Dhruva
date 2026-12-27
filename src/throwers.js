// Small demons who have been told to put out a fire, and who are afraid of it themselves. They come out of the trees, throw mud and wet
// leaves, and run. An arrow that hits one of them, or lands beside him, makes him drop what he holds and flee: nobody is killed here.
// How the small demon fights is in demons.js; these do not fight.
//
//   const throwers = await createThrowers(ctx, { root, bow, ears, fire: [x, y, z], floorAt, blocks, lands(kind) });    lands: 'mud' or 'leaves' has hit the fire
//   throwers.send([x, z], wait);     one of them comes from there, after so many seconds
//   throwers.shot(x, z);             an arrow has landed there
//   throwers.about, .fled            how many are there now, how many have fled for good
import * as THREE from 'three';
import { loadModel } from './models.js';
import { dressDemon } from './demons.js';
import { meetsBall } from './bow.js';
import { clamp, smooth } from './world.js';

export const THROWER_SOUNDS = ['demon_growl', 'demon_hurt', 'rustle', 'slap'];
const MOST = 4;                          // so many at a time
const RUN = 3.3, FLEES = 5.2, RUN_FEET = 2.97; // metres a second; and what the running clip is made for
const FROM = 6.6, WIDE = .5;             // metres from the fire where he throws; how far to one side of his way, in radians
const QUICK = 1.3, PICKS = 1.0 / QUICK, LETS_GO = 2.42 / QUICK, OVER = 3.3 / QUICK; // seconds in the throwing clip, which plays a little faster: he has it in his hand, it leaves his hand, he turns away
const AIR = .85, ARC = 1.5;              // seconds a lump flies, metres its arc is high
const SCARED = 1.5;                      // metres beside him where an arrow still frightens him
const GONE = 15.5;                       // metres from the fire: nobody sees him any more
const RESTS = [2.2, 4.6];                // seconds among the trees before he comes again

const turnTo = (from, to, most) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -most, most); };

export async function createThrowers({ engine, sound, player }, { root, bow, ears, fire, floorAt, blocks, lands }) {
  const list = [], v = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3(), [fx, fy, fz] = fire;
  let clock = 0, fled = 0, easy = 1, eyes = 1;

  // ---------- what they throw ----------
  const lump = new THREE.IcosahedronGeometry(.10, 1), p = lump.attributes.position;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .22 * Math.sin(v.x * 61 + v.y * 37) * Math.cos(v.z * 53); p.setXYZ(i, v.x * k, v.y * k * .8, v.z * k); }
  lump.computeVertexNormals();
  const lumps = new THREE.InstancedMesh(lump, new THREE.ShaderMaterial({ // it only has to be seen against a fire
    name: 'mud', toneMapped: false, uniforms: { uLampP: engine.U.uLampP, uLit: engine.U.uLit, uSkyC: engine.U.uSkyC },
    vertexShader: 'varying vec3 vN, vW, vC; void main() { vC = instanceColor; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 vN, vW, vC; uniform vec3 uLampP, uSkyC; uniform vec4 uLit; void main() { vec3 L = uLampP - vW; float d2 = dot(L, L); gl_FragColor = vec4(vC * (uSkyC * .9 + vec3(1., .48, .16) * uLit.x * (.25 + max(0., dot(normalize(vN), L / sqrt(d2)))) / (1. + d2)), 1.); }',
  }), MOST * 2);
  lumps.frustumCulled = false;
  root.add(lumps);
  const things = Array.from({ length: MOST * 2 }, (_, i) => { lumps.setColorAt(i, new THREE.Color(i % 2 ? .10 : .085, i % 2 ? .13 : .060, i % 2 ? .03 : .036)); return { kind: i % 2 ? 'leaves' : 'mud', holder: null, time: -1, falls: 0, from: new THREE.Vector3(), at: new THREE.Vector3(0, -50, 0) }; });
  function place(t, i) { m.compose(t.at, q.setFromEuler(e.set(clock * 5 + i, clock * 3, 0)), size.set(1.25, t.kind === 'mud' ? 1 : .6, 1.25)); lumps.setMatrixAt(i, m); lumps.instanceMatrix.needsUpdate = true; }

  // ---------- one of them ----------
  async function thrower(index) {
    const { object, mixer, clips } = await loadModel('demon_small'), body = dressDemon(engine, object), { group, seat, bones, u } = body, at = new THREE.Vector3(), way = new THREE.Vector3(), throwing = clips.throw ? 'throw' : 'attack';
    let state = 'gone', time = 0, turn = 0, speed = 0, playing = null, wait = 0, held = null, ripple = 0, spot = [0, 0], home = [0, 0], tries = 0;
    for (const name of [throwing, 'hit']) { const a = mixer.clipAction(clips[name]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    function play(name, fade = .18, rate = 1) {
      const a = mixer.clipAction(clips[name]);
      a.timeScale = rate;
      if (playing === a && a.loop === THREE.LoopRepeat) return;
      const old = playing;
      a.reset();
      a.timeScale = rate;
      a.play();
      if (old && old !== a) old.crossFadeTo(a, fade, false);
      playing = a;
    }
    const go = next => { state = next; time = 0; }, loud = () => clamp(1.1 - Math.hypot(at.x - player.x, at.z - player.z) / 18, .12, 1), side = () => .8 * ((at.x - player.x) * Math.cos(player.yaw) - (at.z - player.z) * Math.sin(player.yaw)) / (Math.hypot(at.x - player.x, at.z - player.z) || 1);
    function drops() { if (held) { held.falls = 1; held.holder = null; held.from.copy(held.at); held.time = 0; held = null; } }
    function flees(hit) {
      if (state === 'gone' || state === 'flees') return;
      drops();
      sound.play('demon_hurt', .55 * loud(), 0, undefined, undefined, side());
      if (hit) { u.uHurt.value = 1; play('hit', .08, 1.5); }
      go('flees');
      wait = hit ? .45 : .12;
      fled++;
      api.onFled?.(one);
    }
    const parts = [['Head', .24, .10], ['Spine', .32, 0], ['Hips', .30, 0], ['LeftLeg', .15, 0], ['RightLeg', .15, 0]], middle = new THREE.Vector3();
    const target = {
      at: middle, way, r: .34, sound: 'hit_wood', matrix: null, // an arrow does not stay in him: it glances off the bark he wears
      meets(a, b) {
        if (state === 'gone' || state === 'flees') return -1;
        let best = -1;
        for (const [name, r, up] of parts) { v.setFromMatrixPosition(bones[name].matrixWorld).y += up; const t = meetsBall(a, b, v, r * easy); if (t >= 0 && (best < 0 || t < best)) best = t; }
        return best;
      },
      hit() { flees(true); },
    };
    function walks(x, z, fast, dt) { // towards a point, around whatever stands there; gives back how far it still is
      const dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz) || 1;
      let hx = dx / d, hz = dz / d;
      const push = (bx, bz, r) => { const ox = at.x - bx, oz = at.z - bz, o = Math.hypot(ox, oz) || 1, k = smooth(r + 1.1, r + .25, o); if (k > 0) { const w = ox * dz - oz * dx > 0 ? 1 : -1; hx += (ox / o * 1.5 + oz / o * w) * k; hz += (oz / o * 1.5 - ox / o * w) * k; } };
      for (const [bx, bz, r] of blocks) push(bx, bz, r);
      for (const other of list) if (other !== one && other.state !== 'gone') push(other.at.x, other.at.z, .45);
      push(player.x, player.z, .7);
      turn = turnTo(turn, Math.atan2(hx, hz), dt * 7);
      speed += (fast - speed) * (1 - Math.exp(-dt * 6));
      at.x += Math.sin(turn) * speed * dt; at.z += Math.cos(turn) * speed * dt;
      play('run', .2, Math.max(.5, speed / RUN_FEET * 1.05));
      return d;
    }
    const one = {
      target, at, group, get state() { return state; }, get holds() { return held; }, get spot() { return spot; }, flees,
      comes([x, z], seconds) {
        home = [x, z];
        at.set(x, floorAt(x, z), z);
        turn = Math.atan2(fx - x, fz - z);
        speed = tries = 0; wait = seconds; held = null;
        u.uGlow.value = u.uHurt.value = u.uGone.value = 0;
        group.visible = object.visible = true;
        mixer.stopAllAction(); playing = null;
        play('stand', 0);
        go('waits');
      },
      vanish() { state = 'gone'; group.visible = false; held = null; },
      update(dt) {
        if (state === 'gone') return;
        time += dt;
        const x0 = at.x, z0 = at.z;
        if (state === 'waits') { // only his eyes are seen
          speed = 0;
          turn = turnTo(turn, Math.atan2(fx - at.x, fz - at.z), dt * 3);
          if (time > wait) {
            const a = Math.atan2(at.x - fx, at.z - fz) + WIDE * Math.sin(index * 2.1 + tries * 2.7 + clock), r = FROM + .8 * Math.sin(clock * 1.7 + index);
            spot = [fx + Math.sin(a) * r, fz + Math.cos(a) * r];
            tries++;
            sound.play('demon_growl', .30 * loud(), 0, undefined, undefined, side());
            go('comes');
          }
        } else if (state === 'comes') {
          if (walks(...spot, RUN, dt) < .45 || time > 7) { go('throws'); play(throwing, .15, QUICK); }
        } else if (state === 'throws') {
          speed *= Math.exp(-dt * 9);
          turn = turnTo(turn, Math.atan2(fx - at.x, fz - at.z), dt * 6);
          if (!held && time > PICKS && time < LETS_GO) { held = things.find(t => !t.holder && t.time < 0) ?? null; if (held) held.holder = one; sound.play('rustle', .35 * loud(), 0, undefined, undefined, side()); }
          if (held && time > LETS_GO) { held.holder = null; held.from.copy(held.at); held.time = 0; held.falls = 0; held = null; ears.hear(at.x, at.y + 1.0, at.z, 'cold', 1); }
          if (time > OVER) go('back');
        } else if (state === 'back') {
          if (walks(...home, RUN * 1.15, dt) < .6 || time > 8) { wait = RESTS[0] + (RESTS[1] - RESTS[0]) * (.5 + .5 * Math.sin(clock * 3.3 + index)); play('stand', .3); go('waits'); }
        } else if (state === 'flees') {
          if (time > wait) { const a = Math.atan2(at.x - fx, at.z - fz); walks(home[0] + Math.sin(a) * 4, home[1] + Math.cos(a) * 4, FLEES, dt); if (Math.hypot(at.x - fx, at.z - fz) > GONE || time > 7) { one.vanish(); return; } }
        }
        at.y = floorAt(at.x, at.z);
        way.set(at.x - x0, 0, at.z - z0).divideScalar(Math.max(dt, .001));
        // what one hears of him: his steps, and his breath while he waits
        if ((ripple -= dt) < 0) { ripple = state === 'waits' ? 1.1 : state === 'throws' ? .7 : .34; ears.hear(at.x + .1 * Math.sin(clock * 9), at.y + (state === 'waits' ? 1.0 : .1), at.z, 'cold', state === 'waits' ? .55 : .9); if (state !== 'waits' && state !== 'throws') sound.play('steps', .20 * loud(), .5 * (index % 4), .30, undefined, side()); }
        const flare = state === 'waits' ? .30 + .12 * Math.sin(clock * 2.3 + index) : state === 'flees' ? .05 : .22; // his eyes shine in the dark
        u.uGlow.value += (flare * eyes - u.uGlow.value) * (1 - Math.exp(-dt * 6));
        u.uHurt.value *= Math.exp(-dt * 6);
        mixer.update(dt);
        seat.place(at.x, at.y, at.z, turn);
        object.updateMatrixWorld(true);
        middle.setFromMatrixPosition(bones.Spine.matrixWorld);
        if (held) held.at.setFromMatrixPosition(bones.RightHand.matrixWorld).y -= .03;
      },
    };
    one.vanish();
    root.add(group);
    bow.targets.add(target);
    return one;
  }
  for (let i = 0; i < MOST; i++) list.push(await thrower(i));

  const api = {
    list, onFled: null,
    get about() { return list.filter(o => o.state !== 'gone').length; },
    get coming() { return list.filter(o => o.state !== 'gone' && o.state !== 'flees').length; },
    get fled() { return fled; },
    set easy(k) { easy = k; }, set eyes(k) { eyes = k; }, // how easily they are frightened, how much their eyes shine
    send(from, wait = 1.5) { const one = list.find(o => o.state === 'gone'); if (!one) return false; one.comes(from, wait); return true; },
    shot(x, z) { for (const o of list) if (Math.hypot(o.at.x - x, o.at.z - z) < SCARED * easy) o.flees(false); },
    clear() { fled = 0; easy = 1; for (const o of list) o.vanish(); things.forEach((t, i) => { t.holder = null; t.time = -1; t.at.set(0, -50, 0); place(t, i); }); },
    update(dt) {
      clock += dt;
      for (const o of list) o.update(dt);
      things.forEach((t, i) => {
        if (t.time >= 0) {
          t.time += dt;
          if (t.falls) { t.at.y = t.from.y - 4 * t.time * t.time; if (t.at.y < floorAt(t.at.x, t.at.z)) { t.time = -1; t.at.y = -50; } }
          else {
            const k = t.time / AIR;
            t.at.set(t.from.x + (fx - t.from.x) * k, t.from.y + (fy - t.from.y) * k + ARC * 4 * k * (1 - k), t.from.z + (fz - t.from.z) * k);
            if (k >= 1) { t.time = -1; t.at.y = -50; lands(t.kind); }
          }
          place(t, i);
        } else if (t.holder) place(t, i);
      });
    },
    leave() { for (const o of list) bow.targets.delete(o.target); lumps.geometry.dispose(); lumps.material.dispose(); },
  };
  api.clear();
  return api;
}
