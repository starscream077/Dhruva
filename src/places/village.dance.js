// The dance on the threshing floor: left, right, or both, with the drum. Whoever is off the beat makes the circle laugh, and it slows down for him. Nobody can lose.
//   const dance = await createDance(ctx, { root, people, director, touch });      dance.gathers()  everybody stands around the floor       dance.begin()       dance.ended = () => ...
//   dance.press(side)    1 left, -1 right; both within a moment are `both`        dance.turns(x, z, k)   they turn to look there       dance.afraid(yes)
import * as THREE from 'three';
import * as W from './village.world.js';
import { LOOKS } from './village.people.js';
import { createThrong } from '../throng.js';
import { createPerson } from '../people.js';
import { belong } from '../lit.js';
import { clamp, lerp, rng, smooth } from '../world.js';

export const DANCE_SOUNDS = ['dance', 'anklets', 'festival', 'laughs', 'cheer'];
export const BEAT = 60 / 159.72;                       // seconds; the first one is at the very beginning of the music (for-claude/sound/beats.py)
const CENTRE = [0, 6.55], RING = 2.95, PLACE = [0, 9.35]; // the circle of those he knows, and his own place in it
const AROUND = { village_child: .62, headman: 1.30, village_woman: 1.98, weaver: -.66, wrestler: -1.34, water_woman: -2.02 }; // radians from his own place
const DRUMMER = [1.25, 3.35], GRANDMA = [-4.9, 9.4];
// what comes, one after the other: left, right, both. The first ones are slow
const STEPS = 'LRLRLRLLRRLRBLRBLLRBRRLBLRLRBB', SLOW = 8, LONG = 4, SHORT = 2, LEAD = 1.15; // steps with LONG beats between them; beats; seconds before which a ring begins to close
const HITS = .24, TOGETHER = .16, ENOUGH = 18;         // seconds beside the beat that still count; both feet; so many good ones, and it is over
const CROWD = 40;

export async function createDance(ctx, { root, people, director, touch }) {
  const { engine, player, sound, hud, phone } = ctx, { camera } = engine, eye = camera.position, { later } = director, ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z), R = rng(41);

  // ---------- the crowd ----------
  const PERIOD = BEAT * 4, KINDS = [['headman', 10, { dye: [{ of: 'white', like: .47, to: [[1.545, 1.8, [.36, .22, .05]], [.60, 1.40, [.42, .30, .16]], [0, .60, [.36, .33, .28]]] }], bright: .78 }], ['village_woman', 11, { dye: [{ of: 'green', like: .070, to: [[0, 1.45, [.26, .085, .020]]] }], bright: .80 }], ['cartman', 8, {}], ['water_woman', 7, {}], ['village_child', 4, {}]], throngs = [];
  for (const [name, count, more] of KINDS) {
    const look = { ...LOOKS[name], ...more }, one = await createPerson(engine, { arms: true, ...look }), turnsOf = one.clips.steps?.duration ?? 1, sway = t => Math.sin(t / PERIOD * Math.PI * 2);
    const throng = createThrong(engine, one, { count, seconds: PERIOD, moments: engine.slow ? 12 : 20, tall: look.tall, coarse: engine.slow ? .075 : .058, does: [
      { rate: turnsOf / (PERIOD / 2), moves(t) { one.dances = { much: 1, sway: sway(t), up: .5 + .5 * Math.abs(sway(t)) }; one.stoop = .05 * Math.cos(t / PERIOD * Math.PI * 4); one.claps = 0; } },
      { rate: turnsOf / PERIOD, moves(t) { one.dances = { much: .8, sway: .35 * sway(t), up: 1 }; one.stoop = .34; one.claps = 0; } }, // arms over their heads
    ] });
    one.leave();
    throng.mesh.material.userData = {};
    root.add(throng.mesh);
    throng.one = one; throngs.push(throng);
  }
  // where they stand: around the floor, and in the lanes
  const spots = [];
  for (let i = 0; i < 34; i++) { const a = .36 + i / 33 * (Math.PI * 2 - .72), lane = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < .27, far = 6.15 + (i % 3) * .62 + .25 * R(), x = W.FLOOR[0] + Math.sin(a) * far, z = W.FLOOR[1] + Math.cos(a) * far; if (!lane && !W.SHEAVES.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < .75)) spots.push([x, z, null]); }
  for (const [x, z, to] of [[-2.7, -3.2, [0, 0]], [2.9, -4.1, [0, 2]], [-2.9, -12.4, [0, -6]], [3.0, -13.2, [0, -7]], [-6.4, -7.1, [0, -8]], [6.6, -6.9, [0, -6]], [4.7, 2.0, [0, 5]], [-4.9, 1.1, [0, 5]], [9.0, 4.0, [0, 6]], [-3.0, -17.5, [0, -12]]]) spots.push([x, z, to]);
  const who = []; { const left = KINDS.map(([, n]) => n); for (let i = 0; i < Math.min(CROWD, spots.length); i++) { let k = i * 2 % KINDS.length; while (!left[k]) k = (k + 1) % KINDS.length; who.push([k, --left[k]]); } }
  const turned = who.map(() => 0);
  function crowd(to = null, k = 0) { // to: where they look instead, and how far they have turned
    who.forEach(([kind, n], i) => { const [x, z, own] = spots[i], [cx, cz] = own ?? CENTRE, a = Math.atan2(cx - x, cz - z), b = to ? Math.atan2(to[0] - x, to[1] - z) : a; turned[i] = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * smooth(0, 1, clamp(k * 1.5 - .5 * (i * .37 % 1))); throngs[kind].put(n, x, ground(x, z), z, turned[i], { size: .93 + .12 * (i * .618 % 1), late: (i % 7) * .012, shade: .8 + .35 * (i * .41 % 1) }); });
  }

  // ---------- the drum ----------
  const drum = new THREE.Group(), body = new THREE.LatheGeometry([[.001, -.27], [.125, -.27], [.132, -.262], [.165, -.10], [.170, 0], [.165, .10], [.132, .262], [.125, .27], [.001, .27]].map(p => new THREE.Vector2(...p)), 22), skinOf = new THREE.MeshStandardMaterial({ color: new THREE.Color(.55, .44, .30), roughness: .8 }), wood = new THREE.MeshStandardMaterial({ color: new THREE.Color(.22, .065, .030), roughness: .55 });
  drum.add(new THREE.Mesh(body, wood));
  for (const s of [-1, 1]) drum.add(new THREE.Mesh(new THREE.CircleGeometry(.126, 22).rotateX(-s * Math.PI / 2).translate(0, s * .273, 0), skinOf));
  { const cords = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = (i + .5) / 12 * 6.283; for (const [p, q] of [[a, b], [b, a + .5236]]) { const from = new THREE.Vector3(Math.cos(p) * .138, p === a ? -.25 : .25, Math.sin(p) * .138), to = new THREE.Vector3(Math.cos(q) * .138, p === a ? .25 : -.25, Math.sin(q) * .138), mid = from.clone().add(to).multiplyScalar(.5).multiplyScalar(1); mid.x *= 1.26; mid.z *= 1.26; cords.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 6, .0042, 4)); } } for (const g of cords) drum.add(new THREE.Mesh(g, skinOf)); }
  const seat = belong(drum, engine.U, { radius: .01 }), held = new THREE.Group();
  held.add(drum); root.add(held);
  const f = new THREE.Vector3(), l = new THREE.Vector3(), v = new THREE.Vector3(), beats = { right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() }, left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } };
  function drums(dt) { // one hand for every beat
    const hari = people.cartman, e = hari.bones.hips.matrixWorld.elements, t = s.music / BEAT, on = s.plays ? 1 : 0;
    drum.visible = s.part !== '' && hari.group.visible;
    if (!drum.visible) return;
    f.set(Math.sin(hari.turn), 0, Math.cos(hari.turn)); l.set(f.z, 0, -f.x);
    const x = e[12] + f.x * .27, y = e[13] + .10, z = e[14] + f.z * .27;
    seat.place(x, y, z, hari.turn); drum.rotation.set(0, hari.turn, Math.PI / 2 + .10, 'YXZ');
    for (const [name, k, off] of [['right', -1, 0], ['left', 1, 1]]) { const hit = on * Math.max(0, Math.cos((t + off) * Math.PI)) ** 6, h = beats[name]; h.at.set(x, y + .05, z).addScaledVector(l, k * (.39 + .10 * (1 - hit) * on)).addScaledVector(f, -.05); h.along.copy(f).multiplyScalar(.9).addScaledVector(l, -k * .25); h.along.y = .15; h.palm.copy(l).multiplyScalar(-k); }
    hari.holding = beats;
    hari.stoop = .05 + .05 * on * Math.cos(t * Math.PI);
    void dt;
  }

  // ---------- the steps ----------
  let s;
  const fresh = () => ({ part: '', time: 0, music: 0, plays: false, steps: [], sent: 0, next: 0, good: 0, missed: 0, slow: 0, laughs: 0, sway: 0, up: .3, goal: 0, high: .3, last: { 1: -9, '-1': -9 }, hop: 0, told: false, lean: 0, turnTo: null, turnK: 0 });
  s = fresh();
  const own = { 1: 0, '-1': 0 };                        // how far his own hands are up
  function sends() { // the next step that will come
    const what = STEPS[s.sent % STEPS.length], beats_ = s.sent < SLOW || s.slow > 0 ? LONG : SHORT;
    if (s.slow > 0) s.slow--;
    s.next += beats_;
    s.steps.push({ what, at: s.next * BEAT, done: false, first: null });
    s.sent++;
  }
  const sideOf = what => what === 'L' ? 1 : what === 'R' ? -1 : 0;
  function right(step) { step.done = true; s.good++; s.hop = step.what === 'B' ? 1 : .35; sound.play('anklets', .42, 0, undefined, undefined, -.3 * sideOf(step.what)); hud.buzz(step.what === 'B' ? 22 : 12); }
  function wrong(step) { if (step) step.done = true; s.missed++; s.slow = Math.max(s.slow, 2); s.laughs = 1.5; s.lean = (Math.random() < .5 ? -1 : 1) * .13; sound.play('laughs', .5, 0, undefined, undefined, .4); player.shake = Math.max(player.shake, .22); }
  const dance = {
    PLACE, throngs, ended: null, people: AROUND,
    get state() { return s; }, get on() { return s.part === 'dances'; }, get shown() { return s.part !== ''; },
    get still() { return s.part === 'dances'; }, get roll() { return s.part === 'dances' && !ctx.tour?.on ? s.lean - .035 * s.sway : 0; }, get low() { return s.part === 'dances' ? Math.max(0, .05 * (1 - s.hop)) : 0; },
    guide: { yaw: 0, pitch: -.02, pull: 2.2, vx: 0, vz: 0 },
    get leads() { if (s.part !== 'dances') return null; const g = dance.guide, x = PLACE[0] - s.sway * .26, z = PLACE[1]; g.yaw = 0; g.vx = clamp((x - player.x) * 3.2, -1.2, 1.2); g.vz = clamp((z - player.z) * 3.2, -1.2, 1.2); return g; },
    gathers() {
      s = fresh();
      s.part = 'waits';
      for (const t of throngs) t.mesh.visible = true;
      crowd();
      for (const name in AROUND) { const a = AROUND[name], x = CENTRE[0] + Math.sin(a) * RING, z = CENTRE[1] + Math.cos(a) * RING; people.holds(name, true); people[name].appear(x, ground(x, z), z, Math.atan2(CENTRE[0] - x, CENTRE[1] - z)); people[name].does('stand'); }
      for (const [name, [x, z], to] of [['cartman', DRUMMER, CENTRE], ['old_woman', GRANDMA, CENTRE]]) { people.holds(name, true); people[name].appear(x, ground(x, z), z, Math.atan2(to[0] - x, to[1] - z)); people[name].does('stand'); }
      s.plays = true; s.music = 0;
      sound.play('dance', .34);
    },
    // he steps into the circle; the music goes on, and with its next bar the steps begin
    begin() { s.part = 'dances'; s.time = 0; s.next = Math.ceil(s.music / BEAT / 4) * 4 + 8; sends(); sends(); hud.onlyAction(true); sound.fadeOut('dance', .05); sound.play('dance', .62, s.music % 117); },
    press(side) {
      if (s.part !== 'dances') return false;
      const t = s.music, step = s.steps.find(q => !q.done && Math.abs(q.at - t) < HITS + .12);
      s.last[side] = t;
      if (!step) return true; // between the steps one may do what one likes
      if (step.what === 'B') { if (Math.abs(s.last[1] - s.last[-1]) < TOGETHER) right(step); return true; }
      if (sideOf(step.what) === side && Math.abs(step.at - t) < HITS) right(step); else if (sideOf(step.what) !== side) wrong(step);
      return true;
    },
    ends() { if (s.part !== 'dances') return; s.part = 'rests'; hud.onlyAction(false); hud.steps?.(-1, -1); },
    stops() { s.plays = false; sound.fadeOut('dance', 1.2); },
    turns(x, z) { s.turnTo = [x, z]; s.turnK = 0; for (const name of [...Object.keys(AROUND), 'cartman', 'old_woman']) people[name].face(x, z); },
    bare(k) { for (const t of throngs) t.one.bare = k; },
    afraid(yes) { for (const t of throngs) t.which.value = yes ? 1 : 0; },
    hide() { s = fresh(); for (const t of throngs) t.mesh.visible = false; drum.visible = false; hud.steps?.(-1, -1); people.cartman.holding = null; for (const name in AROUND) { people[name].dances = null; people[name].moves = null; people[name].laughs = 0; } },
    update(dt) {
      if (!s.part) return;
      s.time += dt;
      if (s.plays) s.music += dt;
      for (const t of throngs) t.time.value += dt * (s.plays ? 1 : .35);
      if (s.turnTo && s.turnK < 1) { s.turnK = Math.min(1, s.turnK + dt / 1.6); crowd(s.turnTo, s.turnK); }
      s.laughs = Math.max(0, s.laughs - dt); s.lean *= Math.exp(-dt * 3.2); s.hop *= Math.exp(-dt * 5);
      // which way everybody swings: towards the step that comes next
      const now = s.steps.find(q => q.at > s.music - .18) ?? null, free = s.part !== 'dances' ? Math.sin(s.music / (BEAT * 4) * Math.PI * 2) : 0;
      if (s.part === 'dances') { if (now && now.at - s.music < .42) { s.goal = sideOf(now.what) * .9; s.high = now.what === 'B' ? 1 : .45; } } else { s.goal = free; s.high = .5 + .3 * Math.abs(free); }
      const quick = 1 - Math.exp(-dt * 7.5); s.sway += (s.goal - s.sway) * quick; s.up += (s.high - s.up) * quick;
      if (s.part !== 'over') for (const name in AROUND) {
        const p = people[name];
        if (!s.plays) { p.dances = null; p.moves = null; p.laughs = 0; continue; }
        const laugh = s.laughs > 0 ? 1 : 0, c = Math.cos(p.turn), n = -Math.sin(p.turn), a = AROUND[name], hx = CENTRE[0] + Math.sin(a) * RING + c * s.sway * .24, hz = CENTRE[1] + Math.cos(a) * RING + n * s.sway * .24;
        p.dances = { much: laugh ? .15 : 1, sway: s.sway, up: s.up }; p.laughs += (laugh - p.laughs) * (1 - Math.exp(-dt * 4)); p.stoop = .05 * Math.cos(s.music / BEAT * Math.PI) + .14 * laugh;
        p.moves = { vx: (hx - p.at.x) * 4, vz: (hz - p.at.z) * 4, face: laugh ? [player.x, player.z] : CENTRE, clip: 'steps', rate: (p.clips.steps?.duration ?? 1) / (BEAT * 2), fade: .2 };
      }
      const she = people.old_woman; she.claps = s.plays ? .9 : 0;
      drums(dt);
      if (s.part !== 'dances') return;
      if (s.time > 2 && !s.told) { s.told = true; hud.hint(phone ? 'Tap left or right as the ring closes. Or both' : 'A and D as the ring closes. Or both', 7); }
      for (const q of s.steps) if (!q.done && s.music > q.at + HITS) wrong(q);
      while (s.steps.length && s.steps[0].at < s.music - .8) s.steps.shift();
      if (s.steps.filter(q => q.at > s.music).length < 2) sends();
      const show = side => { const q = s.steps.find(q => !q.done && (sideOf(q.what) === side || q.what === 'B')); return q && q.at - s.music < LEAD ? clamp(1 - (q.at - s.music) / LEAD, 0, 1) : -1; };
      hud.steps?.(show(1), show(-1));
      // his own hands
      for (const [hand, side] of [[touch.left, 1], [touch.right, -1]]) {
        const wants = s.up > .75 ? 1 : clamp(.5 + side * s.sway * .9); own[side] += (wants - own[side]) * quick;
        const a = player.yaw, c = Math.cos(a), n = Math.sin(a), x = -side * (.20 + .05 * s.up) - s.sway * .10, y = lerp(-.42, .02, own[side]), z = .48;
        v.set(eye.x + c * x - n * z, eye.y + y, eye.z - n * x - c * z);
        hand.reach(v.x, v.y, v.z, [n * .2 + c * side * .3, .1, c * .2 - n * side * .3], [-c * side * .15 - n * .2, 1, n * side * .15 - c * .2], .25, 1.2);
      }
      if (s.good >= ENOUGH || s.time > 55) { dance.ends(); sound.play('cheer', .5); dance.ended?.(); }
    },
    leave() { for (const t of throngs) t.leave(); },
  };
  dance.hide();
  return dance;
}
