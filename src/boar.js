// A wild boar who is afraid of a fire and therefore charges it. He comes out of the trees, paws the ground, and runs. An arrow that lands in
// the ground in front of him stops him: he squeals, turns and is gone. An arrow that hits him glances off his bristles: he is only crosser.
//
//   const boar = await createBoar(ctx, { root, bow, ears, fire: [x, z], floorAt, blocks, butts() });    butts: he has run into the fire
//   boar.comes([x, z], pace);      from there, so many metres a second
//   boar.shot(x, z);               an arrow has landed there; true: he has seen it
//   boar.state                     gone, paws, comes, stops, flees, butts, off
import * as THREE from 'three';
import { loadModel } from './models.js';
import { belong } from './lit.js';
import { meetsBall } from './bow.js';
import { clamp, smooth } from './world.js';

export const BOAR_SOUNDS = ['boar_grunt', 'boar_flees', 'hooves', 'hit_wood'];
const FEET = { walk: .75, trot: 1.75, run: 3.9 };      // metres a second that these movements are made for
const PAWS = 2.5, FLEES = 5.0;                         // seconds at the edge of the trees; metres a second when he runs away
const SEES = { ahead: 5.8, beside: 1.5, near: 1.7 };  // where an arrow in the ground stops him: so far in front, so far to the side, or this close anywhere
const HITS = 1.75;                                     // metres from the middle of the fire where he runs into it
const FAR = 16.5;                                      // metres from the fire: he is gone

const turnTo = (from, to, most) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -most, most); };

export async function createBoar({ engine, sound, player }, { root, bow, ears, fire: [fx, fz], floorAt, blocks, butts }) {
  const { object, mixer, clips } = await loadModel('boar'), group = new THREE.Group(), seat = belong(object, engine.U, { radius: .62 }), bones = [];
  object.traverse(o => { if (o.isBone) bones.push(o); if (o.isMesh) { o.frustumCulled = false; o.material.roughness = .80; o.material.metalness = 0; o.material.color.multiplyScalar(2.3); o.material.emissiveMap = o.material.map; o.material.emissive.setRGB(.10, .14, .24); } }); // a little lighter than he is, or nobody would see him in the dark
  group.add(object, seat.shade);
  root.add(group);
  for (const name of ['stop', 'butt', 'toss', 'paw']) { const a = mixer.clipAction(clips[name]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }

  const at = new THREE.Vector3(), way = new THREE.Vector3(), middle = new THREE.Vector3(), v = new THREE.Vector3();
  let state = 'gone', time = 0, clock = 0, turn = 0, speed = 0, pace = 3.4, playing = null, home = [0, 0], ripple = 0, cross = 0, easy = 1, aside = 0;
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
  const go = next => { state = next; time = 0; };
  const side = () => .8 * ((at.x - player.x) * Math.cos(player.yaw) - (at.z - player.z) * Math.sin(player.yaw)) / (Math.hypot(at.x - player.x, at.z - player.z) || 1), loud = () => clamp(1.15 - Math.hypot(at.x - player.x, at.z - player.z) / 22, .2, 1);
  const gallops = () => play(speed > 2.6 ? 'run' : speed > 1.1 ? 'trot' : 'walk', .2, clamp(speed / (speed > 2.6 ? FEET.run : speed > 1.1 ? FEET.trot : FEET.walk), .6, 1.7));

  // three balls along his body, measured from where he stands
  const target = {
    at: middle, way, r: .42, sound: 'hit_wood', matrix: null, // no arrow ever stays in him
    meets(a, b) {
      if (state === 'gone' || state === 'flees' || state === 'off') return -1;
      let best = -1;
      for (const [ahead, up, r] of [[.38, .55, .24], [0, .52, .30], [-.36, .52, .28]]) { v.set(at.x + Math.sin(turn) * ahead, at.y + up, at.z + Math.cos(turn) * ahead); const t = meetsBall(a, b, v, r); if (t >= 0 && (best < 0 || t < best)) best = t; }
      return best;
    },
    hit() { cross = Math.min(1, cross + .5); boar.glanced++; sound.play('boar_grunt', .8 * loud(), 0, undefined, undefined, side()); },
  };
  bow.targets.add(target);

  // runs towards a point and around whatever stands in between; gives back how far it still is
  function runs(x, z, fast, dt, bend = 4) {
    const dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz) || 1;
    let hx = dx / d, hz = dz / d;
    const push = (bx, bz, r) => { const ox = at.x - bx, oz = at.z - bz, o = Math.hypot(ox, oz) || 1, k = smooth(r + 1.5, r + .4, o); if (k > 0) { const w = ox * dz - oz * dx > 0 ? 1 : -1; hx += (ox / o * 1.2 + oz / o * w) * k; hz += (oz / o * 1.2 - ox / o * w) * k; } };
    for (const [bx, bz, r] of blocks) if (Math.hypot(bx - fx, bz - fz) > 1) push(bx, bz, r);
    { // whoever stands in his way: he makes up his mind for one side and rushes past
      const ox = at.x - player.x, oz = at.z - player.z, o = Math.hypot(ox, oz) || 1, k = smooth(2.6, 1.0, o) * (-(ox * dx + oz * dz) / (o * d) > -.2 ? 1 : 0);
      if (o > 3) aside = 0; else if (!aside) aside = ox * dz - oz * dx > 0 ? 1 : -1;
      hx += (ox / o * .5 + oz / o * aside * 1.7) * k; hz += (oz / o * .5 - ox / o * aside * 1.7) * k;
    }
    turn = turnTo(turn, Math.atan2(hx, hz), dt * bend);
    speed += (fast - speed) * (1 - Math.exp(-dt * 3.2));
    at.x += Math.sin(turn) * speed * dt;
    at.z += Math.cos(turn) * speed * dt;
    gallops();
    return d;
  }

  const boar = {
    group, target, at, glanced: 0,
    get state() { return state; }, get coming() { return state === 'paws' || state === 'comes'; }, get turn() { return turn; },
    set easy(k) { easy = k; }, // after some failures an arrow need not land so exactly
    comes([x, z], fast = 3.4) {
      home = [x, z];
      at.set(x, floorAt(x, z), z);
      turn = Math.atan2(fx - x, fz - z);
      pace = fast;
      speed = cross = 0;
      group.visible = true;
      mixer.stopAllAction();
      playing = null;
      play('paw', 0, 1.25);
      sound.play('boar_grunt', .75 * loud(), 0, undefined, undefined, side());
      go('paws');
    },
    shot(x, z) {
      if (state !== 'comes' && state !== 'paws') return false;
      const dx = x - at.x, dz = z - at.z, ahead = dx * Math.sin(turn) + dz * Math.cos(turn), beside = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
      if (!(ahead > -.2 && ahead < SEES.ahead * easy && beside < SEES.beside * easy) && Math.hypot(dx, dz) > SEES.near * easy) return false;
      play('stop', .10, 1.9);
      sound.play('boar_flees', .95 * loud(), 0, undefined, undefined, side());
      go('stops');
      return true;
    },
    vanish() { state = 'gone'; group.visible = false; },
    update(dt) {
      clock += dt;
      if (state === 'gone') { sound.near('hooves', 0, 0); return; }
      time += dt;
      const x0 = at.x, z0 = at.z;
      if (state === 'paws') {
        speed = 0;
        turn = turnTo(turn, Math.atan2(fx - at.x, fz - at.z), dt * 2);
        if (time > PAWS) { sound.play('boar_grunt', .9 * loud(), .3, undefined, undefined, side()); go('comes'); }
      } else if (state === 'comes') {
        if (runs(fx, fz, pace * (1 + .25 * cross), dt) < HITS) { play('butt', .08, 1.4); go('butts'); butts(); }
        else if (time > 14) go('off');
      } else if (state === 'butts') {
        speed *= Math.exp(-dt * 7);
        if (time > .75) { sound.play('boar_flees', .6 * loud(), 1.0, undefined, undefined, side()); go('off'); }
      } else if (state === 'stops') { // all four hooves in the ground, and then as fast as he can to where he came from
        speed *= Math.exp(-dt * 5.5);
        at.x += Math.sin(turn) * speed * dt; at.z += Math.cos(turn) * speed * dt;
        if (time > .55) go('flees');
      } else { // flees, off
        runs(fx + (home[0] - fx) * 1.6, fz + (home[1] - fz) * 1.6, FLEES, dt, 5.5);
        if (Math.hypot(at.x - fx, at.z - fz) > FAR || time > 9) { boar.vanish(); return; }
      }
      at.y = floorAt(at.x, at.z);
      way.set(at.x - x0, 0, at.z - z0).divideScalar(Math.max(dt, .001));
      sound.near('hooves', clamp(speed / 4) * .8 * loud(), side());
      if ((ripple -= dt) < 0) { ripple = state === 'paws' ? .8 : .30; ears.hear(at.x, at.y + .3, at.z, 'beast', state === 'paws' ? .55 : .8); }
      mixer.update(dt);
      seat.place(at.x, at.y, at.z, turn);
      object.updateMatrixWorld(true);
      middle.set(at.x, at.y + .5, at.z);
    },
    leave() { bow.targets.delete(target); sound.near('hooves', 0, 0); },
  };
  boar.vanish();
  return boar;
}
