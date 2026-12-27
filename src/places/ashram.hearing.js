// The third day: the old sage has kept his bow for him. Nandan ties a cloth over his eyes, and he learns to listen: first only to
// listen, then to hit a mango that falls through the leaves.
//   steps, in this order:  bow  takes  blind  listen  first  mangoes  proud
//   "?scene=ashram&at=third" begins there, "&at=blind" with the cloth over his eyes
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { smooth, lerp } from '../world.js';
import { belong } from '../lit.js';
import { createBow, bowShape, meetsBall, BOW_SOUNDS } from '../bow.js';
import { createProps } from '../props.js';
import { loadShape } from '../models.js';

export const HEARING_SOUNDS = [...BOW_SOUNDS, 'hit_wood', 'monkey'];
export const HEARING_LINES = ['2d01', '2d02', '2d03', '2d04', '2c31', '2c32', '2c33'];
const SAGE_AT = [1.5, 1.5], STARTS = [.4, 6.2];        // where the old sage waits, and where Dhruva stands in the morning
const HOLDS = 2.2;                                      // seconds that he has to have listened before anything falls
const RUSTLES = 1.25, FALL = 1.55, TOP = 3.7;           // seconds in the leaves, seconds until it is down, metres it falls
const HITS = 2, WIDE = .44;                             // mangoes he has to hit; how far beside one an arrow still counts, in metres
const PLACES = [[3.5, 9.2], [5.3, 8.7], [2.7, 8.3], [4.4, 7.9]]; // where they come down, around the bough of the mango tree

export async function createHearing(ctx, o) {
  const { engine, player, things, sound, hud, input, phone } = ctx, { root, nandan, sage, friends, ears, director, solid } = o, { later } = director, ground = W.groundH;
  const [bow, fruit] = await Promise.all([createBow(ctx, { root, solid }), loadShape('mango', { bright: 1.8, metal: 0 })]);
  bow.take(false);
  // the same bow, as long as somebody else holds it, and what eleven chapters of dust have left on it
  const old = new THREE.Group(), wood = new THREE.Mesh(bowShape(), new THREE.MeshStandardMaterial({ roughness: .75, metalness: 0, vertexColors: true, color: new THREE.Color(1.25, 1.15, 1.0) })), seat = belong(wood, engine.U, { radius: .01 });
  const web = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(.75, .76, .72), transparent: true, opacity: .42, toneMapped: false }));
  { // a cobweb between the grip and the upper end: threads from its middle, and a spiral over them
    const p = [], heart = [0, .30, -.055], spoke = i => { const a = i / 9 * 6.283; return [0, heart[1] + Math.cos(a) * .19, heart[2] + Math.sin(a) * .070]; };
    for (let i = 0; i < 9; i++) p.push(...heart, ...spoke(i));
    for (let k = 1; k < 7; k++) for (let i = 0; i < 9; i++) for (const n of [i, i + 1]) { const s = spoke(n), t = k / 7.4; p.push(0, lerp(heart[1], s[1], t), lerp(heart[2], s[2], t) + .004 * Math.sin(n * 5 + k)); }
    web.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }
  old.add(wood, web);
  old.visible = false;
  root.add(old);
  const { body } = createProps({ engine, root }), mangoes = PLACES.map((_, i) => body(i ? fruit.clone() : fruit, .06));

  let c;
  const fresh = () => ({ tale: {}, step: '', time: 0, idle: 0, gives: 0, held: 0, fall: null, hits: 0, misses: 0, next: 0, muttered: new Set(), swings: 0, dust: 1 });
  const grip = new THREE.Vector3();

  // ---------- the bow ----------
  function begin() {
    c.step = 'bow';
    o.stand(...STARTS, SAGE_AT[0], 1.35, SAGE_AT[1]);
    o.wood.stop();
    o.put(sage, SAGE_AT, STARTS);
    o.put(nandan, [4.6, 3.1], STARTS);
    sage.watch(true); nandan.watch(true);
    old.visible = true;
    web.visible = true;
  }
  function shows() { // he takes it from behind his back
    if (c.step !== 'bow') return; // somebody has bowed twice
    c.step = 'takes';
    c.idle = 0;
    later(.7, () => o.speaks(sage, '2d04', 'open'));
  }
  const take = things.add({
    at: [0, -50, 0], size: .5, mark: [0, -50, 0], word: 'Take the bow', icon: 'hand', ready: () => c.step === 'takes' && c.gives > .9,
    use() {
      c.step = 'has';
      old.visible = false;
      sage.hand.rest();
      bow.begin(); bow.take(true);
      sound.play('rustle', .6); sound.play('stick', .5); hud.buzz(30);
      later(1.2, ties);
    },
  });

  // ---------- the cloth ----------
  function ties() {
    const a = player.yaw, at = [player.x + Math.sin(a) * .1 + Math.cos(a) * 1.25, player.z + Math.cos(a) * .1 - Math.sin(a) * 1.25]; // he comes to his side
    let there = false;
    const go = () => { if (there) return; there = true; nandan.face(player.x, player.z); const l = o.speaks(nandan, '2d01'); later(l * .55, () => blinds()); };
    c.step = 'blind';
    ctx.safe('blind');
    nandan.walk([at], go, { fast: 1.4 });
    later(6, () => { if (!there) { nandan.stops(); go(); } });
  }
  function blinds() {
    sound.play('rustle', .8);
    hud.blindfold(true);
    ears.blind(true);
    c.held = 0;
    later(1.6, () => { c.step = 'listen'; c.idle = 0; o.learns(); hint(); });
  }
  const hint = () => ctx.tour.drives || hud.hint(phone ? 'Hold Listen' : 'Hold Q to listen', 7);

  // ---------- the mangoes ----------
  function drops() {
    const i = (c.hits + c.misses + (c.step === 'first' ? 0 : 1)) % PLACES.length, [x, z] = PLACES[i];
    c.fall = { i, x, z, t: 0, tick: 0, down: false };
    mangoes[i].put(x, TOP, z, 0, .3, .2);
    sound.play('monkey', .4);
    friends.monkey.chatter();
  }
  const target = {
    at: new THREE.Vector3(0, -50, 0), r: WIDE, way: new THREE.Vector3(0, -TOP / FALL, 0), sound: 'hit_wood',
    meets: (a, b) => c.fall && !c.fall.down && c.step === 'mangoes' ? meetsBall(a, b, target.at, c.misses > 2 ? WIDE * 1.8 : WIDE) : -1,
    hit(point) {
      c.hits++; c.idle = 0;
      ears.hear(point.x, point.y, point.z, 'thud', 1);
      ears.hear(point.x, point.y, point.z, 'bird', 1);
      hud.buzz(50);
      mangoes[c.fall.i].put(c.fall.x, ground(c.fall.x, c.fall.z) + .05, c.fall.z, 1, .4, .8);
      c.fall = null;
      c.next = 1.7;
      if (c.hits >= HITS) later(1.1, proud);
    },
  };
  bow.targets.add(target);
  function falls(dt) {
    const f = c.fall, slow = c.misses > 2 ? 1.5 : 1;
    if (!f) { if ((c.next -= dt) < 0 && c.hits < HITS && !things.working) drops(); return; }
    f.t += dt;
    f.tick -= dt;
    const y0 = ground(f.x, f.z), k = Math.min(1, Math.max(0, f.t - RUSTLES) / (FALL * slow)), y = lerp(TOP, y0 + .05, k ** 1.5), sway = f.t < RUSTLES ? .10 * Math.sin(f.t * 19) : 0;
    target.at.set(f.x + sway, y, f.z);
    mangoes[f.i].put(f.x + sway, y, f.z, f.t * 3, f.t * 5, 0);
    if (f.tick < 0) { f.tick = f.t < RUSTLES ? .17 : .10; ears.hear(f.x + (Math.random() - .5) * .22, y, f.z + (Math.random() - .5) * .22, 'leaf', 1); }
    if (f.t - dt < .05 || (f.t > .6 && f.t - dt <= .6)) sound.play('rustle', .75, 0, undefined, undefined, side(f.x, f.z));
    if (k < 1) return;
    f.down = true;
    ears.hear(f.x, y0 + .06, f.z, 'thud', 1);
    sound.play('lay', .8, 0, undefined, undefined, side(f.x, f.z));
    mangoes[f.i].put(f.x, y0 + .05, f.z, 1, .4, .2);
    c.fall = null;
    c.next = 2.0;
    if (c.step === 'first') { c.step = 'mangoes'; c.next = 1.6; c.idle = 0; hud.hint(phone ? 'Hold, and let go when it falls' : 'Hold the mouse, and let go when it falls', 7); } else if (++c.misses % 2 === 0) hud.hint(phone ? 'Hold, and let go when it falls' : 'Hold the mouse, and let go when it falls', 6);
  }
  const side = (x, z) => .8 * ((x - player.x) * Math.cos(player.yaw) - (z - player.z) * Math.sin(player.yaw)) / (Math.hypot(x - player.x, z - player.z) || 1);
  function proud() { // he takes off the cloth, and is pleased with himself
    c.step = 'proud';
    const stands = (far, right) => [player.x - Math.sin(player.yaw) * far + Math.cos(player.yaw) * right, player.z - Math.cos(player.yaw) * far - Math.sin(player.yaw) * right], here = [player.x, player.z];
    o.put(sage, stands(2.3, .35), here); o.put(nandan, stands(3.1, -1.5), here); // while it is dark they have come closer; nobody stands in front of the other
    hud.blindfold(false);
    ears.blind(false);
    bow.take(false);
    later(2.4, () => { const l = o.speaks(sage, '2d02', 'talk'); later(l + 1.1, () => { const k = o.speaks(sage, '2d03', 'talk'); later(k + 2.2, () => ctx.wipe(() => { stop(); o.next(); })); }); });
  }
  function stop() { c.step = ''; old.visible = false; bow.take(false); hud.blindfold(false); ears.blind(false); mangoes.forEach(m => m.hide()); c.fall = null; take.at[1] = -50; }

  // In the dark no wind and no parrot help him: the words come back after 15 seconds, and after 30 he mutters.
  function helps(dt) {
    if (!['listen', 'mangoes'].includes(c.step) || things.working || ears.on || !director.quiet || ctx.tour.drives) return;
    c.idle += dt;
    if (c.idle < 15) return;
    if (!c.muttered.has(c.step + 'hint')) { c.muttered.add(c.step + 'hint'); if (c.step === 'listen') hint(); else hud.hint(phone ? 'Hold, and let go when it falls' : 'Hold the mouse, and let go when it falls', 7); }
    if (c.idle > 30 && !c.muttered.has(c.step)) { c.muttered.add(c.step); c.idle = 0; o.say(c.step === 'listen' ? '2c32' : '2c33'); }
  }

  const goal = { mark: [0, 0, 0], near: 3.4 }, looks = { yaw: 0, pitch: 0, pull: 1.4 }, still = { vx: 0, vz: 0, yaw: 0, pitch: 0, pull: 0 };
  const hearing = {
    bow, use: { take }, target: () => target, get state() { return c; },
    MUTTERS: { bow: '2c31', listen: '2c32', first: '2c32', mangoes: '2c33' },
    WHERE: { takes: 'The old sage has kept my bow. It has a cobweb on it.', has: 'I have my bow back.', blind: 'Nandan has a cloth in his hands. I think it is for my eyes.', proud: 'I hit a falling mango with my eyes shut. Nobody seems to be impressed.' },
    arrange() { c = fresh(); stop(); },
    begin(at) { c = fresh(); begin(); if (at === 'blind') { old.visible = false; bow.begin(); bow.take(true); c.step = 'blind'; o.put(nandan, [STARTS[0] + 1.3, STARTS[1]], STARTS); blinds(); } },
    leave() { hud.blindfold(false); bow.leave(); },
    get runs() { return !!c?.step; },
    get blind() { return ['listen', 'first', 'mangoes'].includes(c?.step); },
    get busy() { return !!c.step && c.step !== 'bow' && c.step !== 'takes'; },
    word: () => c.step === 'bow' && o.looksAt(...SAGE_AT, 5.6) ? 'Bow' : null,
    command() { if (c.step !== 'bow' || !hearing.word()) return false; player.bow(); later(1.3, shows); return true; },
    goal() { if (c.step !== 'bow') return c.step === 'takes' ? take : null; goal.mark[0] = sage.at.x; goal.mark[1] = sage.at.y + 2.1; goal.mark[2] = sage.at.z; return goal; },
    guide() {
      if (hearing.blind) { // he cannot walk with a cloth over his eyes, only turn; for the very first mango his head turns by itself
        const f = c.step === 'first' && !input.looking ? c.fall : null, dx = f && f.x - player.x, dz = f && f.z - player.z;
        still.yaw = f ? Math.atan2(-dx, -dz) : player.yaw; still.pitch = f ? Math.atan2(target.at.y - player.y, Math.hypot(dx, dz)) * .7 : player.pitch; still.pull = f ? 2.4 : 0;
        return still;
      }
      if (c.step === 'blind' || (c.step === 'proud' && !input.looking)) return Object.assign(looks, { yaw: Math.atan2(player.x - (c.step === 'blind' ? nandan : sage).at.x, player.z - (c.step === 'blind' ? nandan : sage).at.z), pitch: -.03 });
      return null;
    },
    update(dt) {
      if (!c.step) return;
      c.time += dt;
      if (c.step === 'bow' && c.time > 1.2 && Math.hypot(player.x - sage.at.x, player.z - sage.at.z) < 2.5 && !ctx.tour.drives) shows(); // whoever forgets to bow gets it too
      if (old.visible) { // behind his back, or held out
        c.gives += ((c.step === 'takes' ? 1 : 0) - c.gives) * (1 - Math.exp(-dt * 3));
        const a = sage.turn, sin = Math.sin(a), cos = Math.cos(a), k = smooth(.1, .9, c.gives), f = lerp(-.20, .50, k), r = lerp(.02, .12, k);
        if (k > .02) { sage.hand.hold(sage.at.x + sin * f - cos * r, sage.at.y + lerp(.95, 1.14, k), sage.at.z + cos * f + sin * r); sage.hand.grasp(grip); }
        const h = k > .5 ? grip : grip.set(sage.at.x + sin * f - cos * r, sage.at.y + lerp(1.02, 1.14, k), sage.at.z + cos * f + sin * r);
        old.position.copy(h);
        old.rotation.set(0, a + Math.PI * lerp(.5, 1, k), lerp(.55, .06, k), 'YXZ');
        seat.place(0, 0, 0, 0); wood.position.set(0, 0, 0);
        take.at[0] = take.mark[0] = h.x; take.at[1] = h.y; take.mark[1] = h.y + .8; take.at[2] = take.mark[2] = h.z;
      }
      if (c.step === 'listen') { if (ears.on) { c.held += dt; c.idle = 0; } if (c.held > HOLDS) { c.step = 'first'; c.next = .4; hud.hideHint(); } }
      if (c.step === 'first' || c.step === 'mangoes') falls(dt);
      helps(dt);
      bow.update(dt);
    },
  };
  c = fresh();
  return hearing;
}
