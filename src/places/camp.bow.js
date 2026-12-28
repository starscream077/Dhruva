// A place to try the bow: straw targets in the clearing of the camp. Not a scene of the story; "?scene=bow" opens it.
// Four stand still, one swings, and a man of straw slides along a rope as fast as somebody who runs at you.
import * as THREE from 'three';
import * as W from './camp.world.js';
import { Mesh, tube, noise, rng, clamp, smooth } from '../world.js';
import { createProps } from '../props.js';
import { belong } from '../lit.js';
import { dress } from '../engine/materials.js';
import { createDemon, DEMON_SOUNDS } from '../demons.js';
import { unloadModel } from '../models.js';
import { createBow, meetsBall, meetsDisc, BOW_SOUNDS } from '../bow.js';
import { createSolid } from '../solid.js';

const BURSTS = [1, 2, 3, 4].map(n => 'war_burst_' + n);  // drums for the great moments
export const PRACTICE_SOUNDS = [...BOW_SOUNDS, ...DEMON_SOUNDS, 'bell', 'rustle', 'war_march', ...BURSTS];
const MARCH = .85, BEHIND = .28;               // how loud the march is, and how loud while a burst is heard
const START = [.5, 8.6];                       // where he stands
const R = .46, FACE = .055;                    // a target's radius, and how far its face is from its middle
const STANDS = [[-1.15, .5, 1.15], [4.1, .8, 1.15], [-.5, -3.1, 1.10], [1.7, -9.2, 1.25]]; // x, z, height of the middle: 8, 9, 12 and 18 m away
const SWING = { x: -4.4, z: -1.9, top: 2.75, long: 1.45, wide: .52, time: 3.0 };
const ROPE = { from: -1.9, to: 5.0, z: -1.05, y: 2.42, speed: 2.2 };

// a mat of straw rope, wound into a disc and thicker in the middle
function makeCoil() {
  const m = new Mesh(), turns = 6, n = 210;
  tube(m, Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = t * turns * Math.PI * 2, r = .015 + (R - .045) * t; return [Math.cos(a) * r, Math.sin(a) * r, .012 * noise(a * 2, 3), .047 + .006 * noise(a * 3.1, 8)]; }), 7, 1, [1, 2.4]);
  return m;
}
function makeStand(high) { // three bamboo poles, tied together above the target
  const m = new Mesh(), top = [0, high + .62, -.16];
  for (const [x, z] of [[-.52, .06], [.52, .06], [0, -1.0]]) tube(m, [[x, -.12, z, .028], [x * .55, high * .5, z * .55 - .06, .026], [top[0] + x * -.10, top[1], top[2], .021]], 7, 1, [1, .8]);
  tube(m, [[-.40, high - .38, .0, .02], [.40, high - .38, .0, .02]], 6, 1, [1, .8]);
  return m;
}
function makeGallows() {
  const m = new Mesh(), { top } = SWING;
  for (const x of [-1.25, 1.25]) for (const z of [-.5, .5]) tube(m, [[x * 1.12, -.15, z, .036], [x, top + .12, z * .06, .030]], 7, 1, [1, .8]);
  tube(m, [[-1.4, top, 0, .034], [0, top - .03, 0, .032], [1.4, top, 0, .034]], 7, 1, [1, .8]);
  return m;
}
function makeRope() {
  const m = new Mesh(), long = ROPE.to - ROPE.from;
  tube(m, Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [ROPE.from - .3 + (long + .6) * t, ROPE.y - .10 * 4 * t * (1 - t), ROPE.z, .010]; }), 5, 1, [1, 8]);
  for (const x of [ROPE.from - .3, ROPE.to + .3]) tube(m, [[x * 1.03, W.groundH(x, ROPE.z) - .2, ROPE.z, .05], [x, ROPE.y + .1, ROPE.z, .038]], 7, 1, [1, .8]);
  return m;
}
// a man of straw, hanging from the rope; his feet are at 0
function makeMan() {
  const m = new Mesh(), sheaf = (points, sides = 9) => tube(m, points, sides, 1, [1, 2]);
  sheaf([[0, .48, 0, .02], [0, .52, 0, .12], [0, .78, 0, .15], [0, 1.02, 0, .19], [0, 1.24, 0, .17], [0, 1.31, 0, .07], [0, 1.36, 0, .06]]);
  sheaf([[0, 1.34, 0, .03], [0, 1.40, 0, .10], [0, 1.50, 0, .125], [0, 1.60, 0, .09], [0, 1.66, 0, .02]]);
  for (const x of [-1, 1]) {
    sheaf([[x * .09, .54, 0, .08], [x * .13, .30, .02, .065], [x * .14, .10, 0, .05], [x * .14, .0, .02, .075]], 7);
    sheaf([[x * .14, 1.21, 0, .07], [x * .38, 1.15, .02, .05], [x * .60, 1.17, 0, .042], [x * .68, 1.18, 0, .06]], 7);
  }
  tube(m, [[0, 1.60, 0, .008], [0, 2.4, 0, .008]], 5, 1, [1, 8]);
  return m;
}
function ringsOf(list) { // painted cloth: [radius, colour] from the outside in
  const parts = [], c = new THREE.Color(), p = [], n = [], k = [], index = [];
  list.forEach(([r, rgb], j) => {
    const b = p.length / 3, inner = list[j + 1]?.[0] ?? 0;
    c.setRGB(...rgb);
    for (let i = 0; i <= 40; i++) for (const rr of [r, inner]) { const a = i / 40 * Math.PI * 2; p.push(Math.cos(a) * rr, Math.sin(a) * rr, .010 * (1 - rr / R)); n.push(0, 0, 1); k.push(c.r, c.g, c.b); }
    for (let i = 0; i < 40; i++) { const q = b + i * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
  g.setIndex(index);
  return g;
}

export async function createPractice(ctx, { root, tex, blocks, world }) {
  const fight = ctx.scene === 'demon', AWAY = fight ? -60 : 0; // with the demon there are no targets in the way, only the one across the water
  const { engine, player, sound, hud, phone } = ctx, { camera } = engine;
  const props = createProps({ engine, root }), { copies } = props;
  const straw = dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1.4], tint: [1.45, 1.10, .55], dry: 1 }), bamboo = dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1.2], tint: [1.35, 1.15, .7], dry: 1 });
  // What an arrow meets: the ground and the stream here, everything else in `stands`, as exactly as one sees it.
  const stands = createSolid({ reach: 26 });
  stands.add(world.stone, 'stone');
  for (const name of ['roots', 'liana']) stands.add(world[name], 'wood');
  for (const { shape, copies } of world.woods) stands.add(shape, 'wood', { copies });
  stands.ready();
  const solid = (x, y, z) => {
    if (W.across(x, z) < 1 && y < W.waterY(x)) return 'water'; // the stones in it are met before the water
    if (y < W.groundH(x, z)) return 'ground';
    return null;
  };
  const bow = await createBow(ctx, { root, solid, things: stands });

  // ---------- the targets ----------
  const COUNT = STANDS.length + 1, mats = copies(makeCoil(), straw, COUNT);
  const cloth = new THREE.InstancedMesh(ringsOf([[.335, [.62, .56, .44]], [.225, [.42, .035, .025]], [.095, [.72, .43, .08]]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 }), COUNT);
  belong(cloth, engine.U);
  cloth.frustumCulled = false;
  root.add(cloth);
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), euler = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion(), v = new THREE.Vector3(), forward = new THREE.Matrix4().makeTranslation(0, 0, FACE + .004);

  // bits of straw that fly up from a hit
  const BITS = 48, bits = new THREE.InstancedMesh(new THREE.BoxGeometry(.004, .004, .075), new THREE.MeshStandardMaterial({ color: 0xb98f45, roughness: .9 }), BITS), bit = Array.from({ length: BITS }, () => ({ at: new THREE.Vector3(0, -50, 0), way: new THREE.Vector3(), turn: 0, spin: 0, life: 0 })), chance = rng(77);
  belong(bits, engine.U);
  bits.frustumCulled = false;
  root.add(bits);
  let nextBit = 0;
  function puff(at, way, power) {
    for (let i = 0; i < 6 + 8 * power; i++) {
      const b = bit[nextBit = (nextBit + 1) % BITS];
      b.at.copy(at).addScaledVector(way, -.2);
      b.way.copy(way).multiplyScalar(-(.4 + 1.6 * chance()) * (.5 + power)).add(v.set(chance() - .5, chance() * .9, chance() - .5).multiplyScalar(1.9));
      b.spin = (chance() - .5) * 30;
      b.turn = chance() * 6;
      b.life = 1.4;
    }
  }

  // Every disc: where it stands, how it turns, and a spring that shakes it after a hit
  const discs = [...STANDS.map(([x, z, high], i) => {
    const y = W.groundH(x, z) + (i < 3 ? AWAY : 0), turn = Math.atan2(START[0] - x, START[1] - z), [stand] = copies(makeStand(high), bamboo, 1);
    stand.put(x, y, z, turn);
    if (!fight) blocks.push([x, z, .5]);
    return { x, y: y + high, z, turn, lean: -.10 };
  }), { swings: true, x: SWING.x, y: W.groundH(SWING.x, SWING.z) + SWING.top + AWAY, z: SWING.z, turn: Math.atan2(START[0] - SWING.x, START[1] - SWING.z), lean: 0 }];
  const [gallows] = copies(makeGallows(), bamboo, 1), [rope] = copies(makeRope(), bamboo, 1), [man] = copies(makeMan(), straw, 1);
  gallows.put(SWING.x, W.groundH(SWING.x, SWING.z) + AWAY, SWING.z, discs.at(-1).turn);
  rope.put(0, AWAY, 0);
  const lines = new Mesh();
  for (const x of [-.24, .24]) tube(lines, [[x, R - .08, 0, .008], [x, SWING.long, 0, .008]], 5, 1, [1, 8]);
  const [hangs] = copies(lines, bamboo, 1);

  discs.forEach((disc, i) => {
    Object.assign(disc, { at: new THREE.Vector3(), way: new THREE.Vector3(), r: R, matrix: new THREE.Matrix4(), rock: 0, push: 0, meets: (a, b) => meetsDisc(a, b, disc.matrix, R, FACE) });
    disc.hit = (point, way, power) => {
      disc.push -= 2.6 * (.35 + power);
      puff(point, way, power);
      s.hits++;
      const off = v.copy(point).applyMatrix4(m4.copy(disc.matrix).invert()), miss = Math.hypot(off.x, off.y);
      s.last = { target: i, miss, power };
      if (miss < .10) { s.golds++; sound.play('bell', .30); } // the golden middle
    };
    bow.targets.add(disc);
    mats[i].base = disc.matrix;
  });
  const straws = { at: new THREE.Vector3(), way: new THREE.Vector3(), r: .27, matrix: new THREE.Matrix4(), rock: 0, push: 0, x: 0, to: 1, rests: 0, v: 0,
    meets(a, b) {
      let t = -1;
      for (const [high, r] of [[1.52, .15], [1.16, .22], [.90, .21], [.66, .17]]) { const k = meetsBall(a, b, v.set(0, high, 0).applyMatrix4(straws.matrix), r); if (k >= 0 && (t < 0 || k < t)) t = k; }
      return t;
    },
    hit(point, way, power) { straws.push -= 2.2 * (.4 + power); puff(point, way, power); s.hits++; s.last = { target: 'man', miss: 0, power }; },
  };
  bow.targets.add(straws);
  man.base = straws.matrix;

  // ---------- the small demon ----------
  const COMES = [[-3.4, -2.4], [2.0, -2.7], [-.6, -2.9], [3.9, .4]]; // where he steps out, one after the other
  const steer = (x, z, out) => { // away from trees and rocks, and from the water
    out[0] = out[1] = 0;
    for (const [bx, bz, r] of blocks) { const dx = x - bx, dz = z - bz, d = Math.hypot(dx, dz), near = smooth(r + 1.1, r + .25, d); if (near > 0) { out[0] += dx / d * near * 1.8 + dz / d * near * .9; out[1] += dz / d * near * 1.8 - dx / d * near * .9; } }
  };
  const demon = fight ? await createDemon(engine, { sound, steer }) : null;
  if (demon) {
    root.add(demon.group);
    bow.targets.add(demon.target);
    demon.onStrike = hit => {
      if (!hit) return;
      s.struck++;
      player.shake = 1;
      hud.buzz(60);
      hud.hurt(1);
      sound.play('demon_hurt', .5);
    };
    demon.onFall = () => {
      sound.mood({ war_march: BEHIND }, .08);
      sound.play(BURSTS[s.fell++ % BURSTS.length], .95, 0, undefined, sound.music);
      s.burst = 2.2;
    };
    demon.onBreak = () => bow.drop(demon.target);
    demon.onGone = () => { s.next = 2.5; };
  }
  function fightOn(dt) {
    if (!demon) return;
    demon.pixels.value = ctx.pipeline.size.height;
    if (s.burst > 0 && (s.burst -= dt) <= 0) sound.mood({ war_march: MARCH }, 1.6);
    if (s.next > 0 && (s.next -= dt) <= 0) { const [x, z] = COMES[s.met++ % COMES.length]; demon.come(x, W.floorAt(x, z), z, Math.atan2(player.x - x, player.z - z)); sound.play('demon_growl', .45); }
    demon.update(dt, player, W.floorAt);
  }

  let s;
  const fresh = () => ({ began: -1, time: 0, hits: 0, golds: 0, last: null, met: 0, next: 3, struck: 0, fell: 0, burst: 0 });
  function arrange() {
    s = fresh();
    bow.begin();
    for (const d of [...discs, straws]) d.rock = d.push = 0;
    Object.assign(straws, { x: ROPE.from + 1, to: 1, rests: 0, v: 0 });
    bit.forEach(b => { b.life = 0; });
    demon?.vanish();
    move(0);
    blowBits(0);
  }
  function move(dt) {
    s.time += dt;
    discs.forEach((d, i) => {
      d.push += (-d.rock * 95 - d.push * 5.5) * dt;
      d.rock += d.push * dt;
      const angle = d.swings ? SWING.wide * Math.sin(s.time * 2 * Math.PI / SWING.time) : 0;
      d.matrix.compose(v.set(d.x, d.y, d.z), quat.setFromEuler(euler.set(d.lean + d.rock * .5, d.turn, angle)), one);
      if (d.swings) d.matrix.multiply(m4.makeTranslation(0, -SWING.long, 0));
      v.set(0, 0, FACE).applyMatrix4(d.matrix);
      if (dt > 0) d.way.subVectors(v, d.at).divideScalar(dt);
      d.at.copy(v);
      mats[i].put(0, 0, 0);
      cloth.setMatrixAt(i, m4.multiplyMatrices(d.matrix, forward));
      if (d.swings) { hangs.base = d.matrix; hangs.put(0, 0, 0); }
    });
    cloth.instanceMatrix.needsUpdate = true;

    const m = straws;
    if (m.rests > 0) m.rests -= dt;
    else if ((m.to > 0 && m.x > ROPE.to - .5) || (m.to < 0 && m.x < ROPE.from + .5)) { m.to = -m.to; m.rests = .9; }
    m.v += ((m.rests > 0 ? 0 : m.to * ROPE.speed) - m.v) * (1 - Math.exp(-dt * 6));
    m.x += m.v * dt;
    m.push += (-m.rock * 40 - m.push * 3) * dt;
    m.rock += m.push * dt;
    const t = clamp((m.x - ROPE.from) / (ROPE.to - ROPE.from)), hang = ROPE.y - .10 * 4 * t * (1 - t) + AWAY;
    m.matrix.compose(v.set(m.x, hang, ROPE.z), quat.setFromEuler(euler.set(m.rock * .4, .05 * Math.sin(s.time * 1.7), -.07 * m.v + .03 * Math.sin(s.time * 5) * Math.abs(m.v))), one).multiply(m4.makeTranslation(0, -2.4, 0));
    m.at.set(0, 1.12, 0).applyMatrix4(m.matrix);
    m.way.set(m.v, 0, 0);
    man.put(0, 0, 0);
  }
  function blowBits(dt) {
    bit.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.way.y -= 6 * dt;
        b.way.multiplyScalar(Math.exp(-dt * 1.6));
        b.at.addScaledVector(b.way, dt);
        b.turn += b.spin * dt;
        const floor = W.groundH(b.at.x, b.at.z) + .01;
        if (b.at.y < floor) { b.at.y = floor; b.way.set(0, 0, 0); b.spin = 0; }
      }
      const size = smooth(0, .3, b.life);
      bits.setMatrixAt(i, m4.compose(b.at, quat.setFromEuler(euler.set(b.turn * .7, b.turn, 0)), one.setScalar(Math.max(.001, size))));
      one.setScalar(1);
    });
    bits.instanceMatrix.needsUpdate = true;
  }
  arrange();

  return {
    bow, night: 0, spark: 0, wet: 0,
    get state() { return s; },
    idle(dt) { move(dt); },
    begin() {
      arrange();
      s.began = 0;
      const [x, z] = START, floor = W.floorAt(x, z);
      player.stand(x, z, floor, 0, -.04);
      player.shoes = 'bare';
      hud.onlyAction(true);
      if (fight) sound.mood({ war_march: MARCH, tanpura: 0, forest: .05 }, 5); // the birds have fled
    },
    guide: () => null,
    demon,
    update(dt) { move(dt); fightOn(dt); bow.update(dt); blowBits(dt); },
    command() {},
    lessons: () => [
      { text: phone ? 'Hold to draw' : 'Hold the mouse button to draw', done: () => bow.state.shots > 0 || bow.state.full },
      { text: phone ? 'Slide the same thumb to aim' : 'Move the mouse to aim', done: () => bow.state.shots > 0 },
      { text: 'Let go to shoot', done: () => bow.state.shots > 1 },
    ],
    goal: () => null,
    reset() { arrange(); },
    // test pictures: 'bow' at rest, 'drawn', or 'hit', after some shots
    pretend(name) {
      arrange();
      s.began = 0;
      if (demon) { bow.take(false); bow.pose(0); posed = null; demon.come(.4, W.floorAt(.4, 0), 0, 0); demon.pose(...{ warns: ['attack', .75, 1], strikes: ['attack', 1.2, .6], runs: ['run', .2], hurt: ['hit', .45], falls: ['fall', 1.2], breaks: ['fall', 2.1, .4, .45] }[name] ?? ['stand', .5]); return .12; } if (!name) { bow.take(false); bow.pose(0); return .12; } posed = name; return .12; },
    posing() { if (posed) bow.pose(posed === 'bow' ? 0 : 1); },
    leave() { bow.leave(); if (demon) unloadModel('demon_small'); },
  };
}
let posed = null;
