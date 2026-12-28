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
export const HEARING_LINES = ['2d01', '2d02', '2d03', '2d04', '2d05', '2d06', '0a08', '0a12', '2c31', '2c32', '2c33'];
const SAGE_AT = [1.5, 1.5], STARTS = [.4, 6.2];        // where the old sage waits, and where Dhruva stands in the morning
const HOLDS = 2.2;                                      // seconds that he has to have listened before anything falls
const RUSTLES = 2.5, FALL = 2.4, TOP = 3.7;            // seconds in the leaves, seconds until it is down, metres it falls
const HITS = 2, WIDE = .8, WIDER = 1.0;                 // mangoes he has to hit; how far beside one an arrow still counts, in metres, and after he has missed one
const NEARLY = 1.1;                                     // so much further beside it, and he says that it was close
const AHEAD = 4.0;                                      // metres: the first one that counts comes down straight in front of him
const HELPED = 2, WAITS = 3, ROUGHLY = .40;             // after so many misses Nandan helps, and after so many it falls only when he has drawn and looks roughly there, in radians
const OWN = .8;                                         // seconds after he has turned his head himself, before it follows a sound again
const PLACES = [[3.5, 9.2], [5.3, 8.7], [2.7, 8.3], [4.4, 7.9]]; // where they come down, around the bough of the mango tree

export async function createHearing(ctx, o) {
  const { engine, player, things, sound, hud, input, phone } = ctx, { root, nandan, sage, friends, ears, director, solid, stands } = o, { later } = director, ground = W.groundH;
  const [bow, fruit] = await Promise.all([createBow(ctx, { root, solid, things: stands }), loadShape('mango', { bright: 1.8, metal: 0 })]);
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
  const fresh = () => ({ tale: {}, step: '', time: 0, idle: 0, gives: 0, held: 0, fall: null, hits: 0, misses: 0, next: 0, muttered: new Set(), swings: 0, dust: 1, own: 0 });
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
  const angle = (x, z) => { const a = Math.atan2(player.x - x, player.z - z) - player.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); }; // how far beside the middle of his view
  function drops() {
    const n = c.hits + c.misses, first = c.step === 'mangoes' && n === 0, i = (n + (c.step === 'first' ? 0 : 1)) % PLACES.length;
    let [x, z] = PLACES[i];
    if (first) { const ax = player.x - Math.sin(player.yaw) * AHEAD, az = player.z - Math.cos(player.yaw) * AHEAD; if (W.canStand(ax, az) && W.HUTS.every(h => Math.hypot(ax - h[0], az - h[1]) > W.WALL * h[2] + .4)) [x, z] = [ax, az]; }
    c.fall = { i, x, z, t: 0, tick: 0, rustle: 0, falls: false, near: 9, called: false, waited: false, now: false };
    mangoes[i].put(x, ground(x, z) + TOP, z, 0, .3, .2);
    target.way.set(0, 0, 0);
    sound.play('monkey', .4);
    friends.monkey.chatter();
  }
  const target = {
    at: new THREE.Vector3(0, -50, 0), get r() { return c.misses ? WIDER : WIDE; }, way: new THREE.Vector3(), sound: 'hit_wood',
    meets(a, b) {
      if (!c.fall || c.step !== 'mangoes') return -1;
      c.fall.near = Math.min(c.fall.near, passes(a, b, target.at));
      return meetsBall(a, b, target.at, target.r);
    },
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
  // how near an arrow comes to a point on its way from a to b
  const line = new THREE.Line3(), closest = new THREE.Vector3(), passes = (a, b, at) => line.set(a, b).closestPointToPoint(at, true, closest).distanceTo(at);
  bow.targets.add(target);
  const drawn = () => bow.state.drawing && bow.state.draw > .9, aimsThere = () => { const { looking } = things, dx = target.at.x - player.x, dy = target.at.y - player.y, dz = target.at.z - player.z, l = Math.hypot(dx, dy, dz) || 1; return Math.acos(Math.min(1, (dx * looking.x + dy * looking.y + dz * looking.z) / l)) < ROUGHLY; };
  function falls(dt) {
    const f = c.fall;
    bow.word = null;
    if (!f) { if ((c.next -= dt) < 0 && c.hits < HITS && !things.working) drops(); return; }
    const counts = c.step === 'mangoes';
    f.t += dt;
    f.tick -= dt;
    // The leaves rustle, and it falls. Whoever has missed three times gets all the time he needs: it waits until he has drawn and looks that way.
    if (!f.falls && counts && c.misses >= WAITS && f.t >= RUSTLES && !(drawn() && aimsThere())) f.t = RUSTLES;
    else if (!f.falls && f.t > RUSTLES) { f.t = RUSTLES + dt; f.falls = true; ears.hear(f.x, target.at.y, f.z, 'gold', 1); if (counts) hud.buzz(40); }
    const y0 = ground(f.x, f.z) + .05, top = ground(f.x, f.z) + TOP, k = Math.min(1, Math.max(0, f.t - RUSTLES) / FALL), y = lerp(top, y0, k ** 1.5), sway = f.falls ? 0 : .10 * Math.sin(c.time * 19);
    target.at.set(f.x + sway, y, f.z);
    target.way.set(0, f.falls ? -(top - y0) * 1.5 * Math.sqrt(k) / FALL : 0, 0);
    mangoes[f.i].put(f.x + sway, y, f.z, c.time * 3, c.time * 5, 0);
    if (f.tick < 0) { f.tick = f.falls ? .12 : .17; ears.hear(f.x + (Math.random() - .5) * (f.falls ? .08 : .22), y, f.z + (Math.random() - .5) * (f.falls ? .08 : .22), f.falls ? 'gold' : 'leaf', f.falls ? .45 + .4 * k : 1); }
    if (!f.falls && (f.rustle -= dt) < 0) { f.rustle = .62; sound.play('rustle', .75, 0, undefined, undefined, side(f.x, f.z)); }
    if (counts) {
      if (!ctx.tour.drives) bow.word = f.falls && drawn() ? 'Let go!' : 'Hold';
      // outside the picture he says so himself; and after two misses Nandan helps
      if (!f.called && f.t > .25) { f.called = true; if (Math.abs(angle(f.x, f.z)) > Math.atan(Math.tan(engine.camera.fov * Math.PI / 360) * engine.camera.aspect) && director.quiet) { o.say('0a08'); f.waited = 1.5; } }
      if (c.misses >= HELPED && f.waited !== true && f.t > (f.waited || .7) && f.t < RUSTLES - .3) { f.waited = true; o.speaks(nandan, '2d05'); }
      if (c.misses >= HELPED && f.falls && !f.now && f.t > RUSTLES + .3) { f.now = true; o.speaks(nandan, '2d06'); }
    }
    if (k < 1) return;
    ears.hear(f.x, y0 + .01, f.z, 'thud', 1);
    sound.play('lay', .8, 0, undefined, undefined, side(f.x, f.z));
    mangoes[f.i].put(f.x, y0, f.z, 1, .4, .2);
    c.fall = null;
    c.next = 2.0;
    if (!counts) { c.step = 'mangoes'; c.next = 1.6; c.idle = 0; return; }
    if (f.near < target.r + NEARLY) later(.35, () => { if (director.quiet) o.say('0a12'); });
    c.misses++;
  }
  const side = (x, z) => .8 * ((x - player.x) * Math.cos(player.yaw) - (z - player.z) * Math.sin(player.yaw)) / (Math.hypot(x - player.x, z - player.z) || 1);
  function proud() { // he takes off the cloth, and is pleased with himself
    c.step = 'proud';
    bow.word = null;
    bow.clear(); // his eyes open on no arrow
    const stands = (far, right) => [player.x - Math.sin(player.yaw) * far + Math.cos(player.yaw) * right, player.z - Math.cos(player.yaw) * far - Math.sin(player.yaw) * right], here = [player.x, player.z];
    o.put(sage, stands(2.3, .35), here); o.put(nandan, stands(3.1, -1.5), here); // while it is dark they have come closer; nobody stands in front of the other
    hud.blindfold(false);
    ears.blind(false);
    bow.take(false);
    later(2.4, () => { const l = o.speaks(sage, '2d02', 'talk'); later(l + 1.1, () => { const k = o.speaks(sage, '2d03', 'talk'); later(k + 2.2, () => ctx.wipe(() => { stop(); o.next(); })); }); });
  }
  function stop() { c.step = ''; old.visible = false; bow.take(false); bow.clear(); hud.blindfold(false); ears.blind(false); mangoes.forEach(m => m.hide()); c.fall = null; bow.word = null; take.at[1] = -50; }

  // In the dark no wind and no parrot help him: the words come back after 15 seconds, and after 30 he mutters.
  function helps(dt) {
    if (!['listen', 'mangoes'].includes(c.step) || things.working || ears.on || !director.quiet || ctx.tour.drives) return;
    c.idle += dt;
    if (c.idle < 15) return;
    if (!c.muttered.has(c.step + 'hint')) { c.muttered.add(c.step + 'hint'); if (c.step === 'listen') hint(); }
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
    get falling() { return !!c.fall?.falls; }, after: RUSTLES,
    get blind() { return ['listen', 'first', 'mangoes'].includes(c?.step); },
    get busy() { return !!c.step && c.step !== 'bow' && c.step !== 'takes'; },
    word: () => c.step === 'bow' && o.looksAt(...SAGE_AT, 5.6) ? 'Bow' : null,
    command() { if (c.step !== 'bow' || !hearing.word()) return false; player.bow(); later(1.3, shows); return true; },
    goal() { if (c.step !== 'bow') return c.step === 'takes' ? take : null; goal.mark[0] = sage.at.x; goal.mark[1] = sage.at.y + 2.1; goal.mark[2] = sage.at.z; return goal; },
    guide() {
      if (hearing.blind) { // he cannot walk with a cloth over his eyes, only turn; his head turns gently towards every mango, as long as he does not turn it himself
        const f = c.own > 0 ? null : c.fall, dx = f && f.x - player.x, dz = f && f.z - player.z, draws = bow.state.drawing;
        still.yaw = f ? Math.atan2(-dx, -dz) : player.yaw; still.pitch = f ? Math.atan2(target.at.y - player.y, Math.hypot(dx, dz)) * (draws ? 1 : .7) : player.pitch; still.pull = f ? c.step === 'first' ? 2.4 : 1.8 : 0;
        return still;
      }
      if (c.step === 'blind' || (c.step === 'proud' && !input.looking)) return Object.assign(looks, { yaw: Math.atan2(player.x - (c.step === 'blind' ? nandan : sage).at.x, player.z - (c.step === 'blind' ? nandan : sage).at.z), pitch: -.03 });
      return null;
    },
    update(dt) {
      if (!c.step) return;
      c.time += dt;
      c.own = Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .0008 ? Math.max(c.own, OWN) : Math.max(0, c.own - dt); // a thumb that only lies there does not count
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
