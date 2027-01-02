// Two nights after the elephants: twelve riders with covered faces, who want grain and water. He has his bow, and no arrow of his ever meets a man.
// It cuts ropes, pins sleeves to posts and knocks torches into troughs. Whoever gets up close takes hold of him; then he pushes in time with the other's step.
//   "?scene=visitors&at=riders", and "&at=field" when it is quiet again
//   state.part: comes | fight | speaks | quiet | lies        a man: waits | sneaks | hides | comes | holds | net | sheaf | pinned | dark | takes | carries | flees
import * as THREE from 'three';
import * as W from './village.world.js';
import { createTraps, TROUGHS } from './village.traps.js';
import { makeSack } from './village.games.js';
import { createBow, meetsBall, BOW_SOUNDS } from '../bow.js';
import { createPerson } from '../people.js';
import { createProps } from '../props.js';
import { createGrip } from '../hands.js';
import { createArcher } from '../archer.js';
import { unloadModel } from '../models.js';
import { doDeed, voicesOf } from '../story.js';
import { clamp, lerp, smooth } from '../world.js';

// What they look like
const RIDER = { name: 'dacoit', raise: { stand: .034, walk: -.016, work: -.078, sit: .071 }, tall: 1.75, feet: { walk: 1.27, run: 4.99, sneak_bold: .48 }, bright: .80, lids: { at: [[-.0345, 1.5645, .095], [.0305, 1.5645, .095]], wide: .0150, high: .0062, skin: [.200, .098, .060] }, cloth: [{ low: .66, high: 1.02, from: -.26, to: .26 }] };
const LEADER = { name: 'bijli', raise: { stand: .033, walk: -.008, work: -.065, sit: .062 }, tall: 1.7, feet: { walk: 1.42 }, bright: .84, lids: { at: [[-.0310, 1.5415, .090], [.0375, 1.5405, .090]], wide: .0145, high: .0062, skin: [.235, .125, .078] }, cloth: [{ low: .46, high: .86, from: -.24, to: .24 }] };
export const RIDER_MODELS = [...new Set(['bow_hand', 'draw_hand', RIDER.name, LEADER.name])];
export const RIDER_LINES = ['3d04', '3d05', '3d06', '3d07', '3d08', '3d09', '3d21'];
export const RIDER_SOUNDS = [...new Set([...BOW_SOUNDS, 'rope_snaps', 'net_drops', 'scuffle', 'hiss', 'splash', 'slap', 'lay', 'rustle', 'slosh', 'tear', 'fill', 'sigh', 'running', 'wind', ...voicesOf(RIDER_LINES)])];

const MANY = 5, WAVES = [3, 4, 5], BETWEEN = [3.0, 4.2];       // so many at a time; men in each wave; seconds from one to the next
const SNEAKS = 1.45, CHARGES = 2.7, FLEES = 3.7, LADEN = 1.75, CREEPS = 1.0; // metres a second; the last one just before a post
const HIDES = [1.5, 2.6], STRUGGLES = 6.0;                     // seconds behind a post; until somebody has freed himself
const SEES = 4.3, GIVES_UP = 7.5, REACHES = 1.05;              // metres: he runs at Dhruva, lets him go again, has hold of him
const BEAT = 1.05, GOOD = .20, PUSHES = 3;                     // seconds from step to step; how far beside it still counts; so many good ones, or so many bad ones
const CALM = 4.5, LIGHTS = [[-2.55, .3, 0], [2.55, -7.4, 6], [-2.5, -11.6, 7], [4.0, 2.2, 8]]; // seconds without an attack after every hold; torches that stand in the ground: x, z, which one
const STANDS = [-.5, 1.6], GRAIN = [10.15, 5.1];                // where he waits for them; where the sacks stand
const SACKS = [[10.5, 4.45], [10.75, 5.0], [10.55, 5.55], [10.95, 4.1], [11.0, 6.1], [10.1, 4.0]];
const FIELD = [.45, 12.2], TREE = [-10.0, 4.6], BED = [-9.75, 4.75], FEET = Math.atan2(9.75, .6), LOW = 1.27;
const WATCHES = [-1.2, -17.2];                                 // where their leader stands meanwhile
// Ways into the village: [x, z] and, for a post where he waits, 'post'
const LAST = [[1.2, -.9], [3.3, 3.2], [5.1, 4.5], GRAIN], WAYS = {
  middle: { from: [.3, -21], by: [[1.5, -14.9, 'post'], [.4, -10.2], [1.55, -5.1, 'post'], ...LAST] },
  left: { from: [-.6, -21], by: [[-1.5, -14.9, 'post'], [-.9, -9.6], [-1.5, -5.1, 'post'], ...LAST] },
  west: { from: [-18.8, -9.2], by: [[-10, -8.8], [-7.15, -7.2, 'post'], [-5.2, -8.6], [-1.5, -5.1, 'post'], ...LAST] },
  east: { from: [17, -8], by: [[9.5, -8.2], [6.35, -8.75, 'post'], [3.0, -6.9], [1.55, -5.1, 'post'], ...LAST] },
};
const PLAN = [['middle', 'left', 'middle'], ['left', 'west', 'middle', 'west'], ['east', 'middle', 'west', 'left', 'east']], TORCHES = [[1], [0, 2], [1, 3]]; // who comes from where, and who carries a torch
const OUT = [[0, -21.5], [-19, -9.2], [17.4, -8]];
const WHERE = { comes: 'Somebody has come out of the dark, with covered faces.', fight: 'They want the grain. Ropes, nets, sleeves: there is always something better to hit than a man.', speaks: 'They are leaving.', quiet: 'They are gone. It is quiet, and the grain is still there.', lies: 'I am going to sleep.' };

function makeSkin() { // a water skin: an empty bag of leather with a stopper and a strap
  const g = new THREE.SphereGeometry(.15, 18, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = smooth(.02, .15, y); p.setXYZ(i, x * lerp(1, .30, up) + .012 * Math.sin(y * 40 + z * 20), y * 1.35, z * .36 * lerp(1, .6, up) + .014 * Math.sin(x * 38 + y * 23)); }
  g.computeVertexNormals();
  const leather = new THREE.MeshStandardMaterial({ color: new THREE.Color(.155, .082, .042), roughness: .85, metalness: 0 }), group = new THREE.Group();
  group.add(new THREE.Mesh(g, leather), new THREE.Mesh(new THREE.CylinderGeometry(.016, .022, .07, 10).translate(0, .235, 0), new THREE.MeshStandardMaterial({ color: new THREE.Color(.30, .21, .12), roughness: .8 })), new THREE.Mesh(new THREE.TorusGeometry(.125, .0055, 6, 22, 3.9).rotateZ(-.38).scale(1, 1.25, 1).translate(0, .12, 0), leather));
  return group;
}

export async function createRiders(ctx, { root, tex, people, director, touch, torches, millet, blocks, stands }) {
  const { engine, player, things, sound, hud, phone } = ctx, { camera } = engine, eye = camera.position, { later } = director, drops = ctx.pipeline.look.drops, ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z), boy = people.village_child;
  const solid = (x, y, z) => y < W.groundH(x, z) ? 'ground' : null, bow = await createBow(ctx, { root, solid, things: stands }), traps = createTraps(ctx, { root, tex, millet, bow, blocks });
  traps.solid(stands); stands.ready();
  const [leader, ...persons] = await Promise.all([createPerson(engine, { arms: true, ...LEADER }), ...Array.from({ length: MANY }, (_, i) => createPerson(engine, { arms: true, ...RIDER, bright: RIDER.bright * (.86 + .09 * i) }))]), { body, ...props } = createProps({ engine, root });
  for (const p of [leader, ...persons]) { root.add(p.group); p.vanish(); }
  const sacks = SACKS.map(() => body(makeSack(), .34)), skin = body(makeSkin(), .20), skinGrip = createGrip(skin), load = body(makeSack(), .01), loadGrip = createGrip(load), v = new THREE.Vector3(), f = new THREE.Vector3(), l = new THREE.Vector3(), identity = new THREE.Matrix4();
  const clip = (person, name, or) => person.clips[name] ? name : or;
  let s;
  const fresh = () => ({ part: '', time: 0, wave: -1, sent: 0, gone: 0, next: 0, pause: 0, calm: 0, lost: 0, caught: 0, hold: null, trough: 0, wet: 0, tricks: { net: 0, sheaf: 0, sleeve: 0, torch: 0, rope: 0, push: 0 }, told: new Set(), muttered: false, missed: 0, skin: 'none', full: false, sack: '', gave: false, tale: {}, flying: [] });
  s = fresh();
  const go = part => { s.part = part; s.time = 0; }, once = (id, text, seconds = 7) => { if (s.told.has(id)) return; s.told.add(id); hud.hint(text, seconds); }, near = (x, z) => Math.hypot(x - player.x, z - player.z), side = (x, z) => clamp(.9 * ((x - player.x) * Math.cos(player.yaw) - (z - player.z) * Math.sin(player.yaw)) / (near(x, z) || 1), -.85, .85), at = (name, gain, x, z) => sound.play(name, gain / (1 + (near(x, z) / 16) ** 1.5), 0, undefined, undefined, side(x, z));
  const SPEAKS = { '3d04': leader, '3d06': leader, '3d07': leader }, says = id => { const long = director.sayNow(id); SPEAKS[id]?.talk(long); return long; };

  // ---------- the men ----------
  const men = persons.map((person, i) => {
    const m = { person, i, state: 'waits', time: 0, by: [], stays: 0, torch: false, sack: null, flinch: 0, vx: 0, vz: 0, post: null };
    const ball = (r, active, hit, sound_) => { const t = { at: new THREE.Vector3(0, -60, 0), r, sound: sound_, matrix: identity, way: new THREE.Vector3(), meets: (a, b) => active() ? meetsBall(a, b, t.at, r) : -1, hit: () => { if (active()) hit(t); } }; return t; };
    m.sleeve = ball(.19, () => m.state === 'hides' && m.time > .45, () => pinned(m), 'tear');
    m.flame = ball(.21, () => m.torch && ['sneaks', 'hides', 'comes'].includes(m.state), () => darkens(m), 'hit_wood'); m.flame.matrix = null;
    m.rope = ball(.25, () => m.state === 'carries', () => drops_(m), 'rope_snaps'); m.rope.matrix = null;
    m.spare = { at: person.at, r: .27, tall: 1.72, missed(seconds) { later(seconds, () => { if (['sneaks', 'hides', 'comes', 'takes', 'carries'].includes(m.state)) m.flinch = .9; }); misses(); } };
    return m;
  });
  const leaderSpare = { at: leader.at, r: .27, tall: 1.7, missed: () => misses() };
  function misses() { s.missed++; if (!s.muttered && director.quiet) { s.muttered = true; later(.8, () => says('3d21')); } once('man', 'Never at a man. Look for what gleams', 6); }
  function sends(way, torch, from) {
    const m = men.find(o => o.state === 'waits'), { from: [fx, fz], by } = WAYS[way];
    if (!m) return false;
    const [x, z] = from ?? [fx, fz];
    Object.assign(m, { state: 'sneaks', time: 0, by: (from ? by.slice(2) : by).map(p => [...p]), torch, sack: null, flinch: 0, post: null });
    if (!from || !m.person.group.visible) m.person.appear(x, ground(x, z), z, Math.atan2(by[0][0] - x, by[0][1] - z));
    m.person.does('stand'); m.person.watch(false);
    for (const t of [m.sleeve, m.flame, m.rope]) bow.targets.add(t);
    bow.spares.add(m.spare);
    return true;
  }
  const state = (m, to) => { m.state = to; m.time = 0; };
  function free(m) { m.person.opens = m.person.stoop = 0; m.person.holding = null; m.post = null; }
  function pinned(m) { s.tricks.sleeve++; const { at: p } = m.sleeve; m.pin = p.clone(); state(m, 'pinned'); at('scuffle', .5, p.x, p.z); }
  function darkens(m) { // it flies into the nearest trough
    s.tricks.torch++;
    const t = torches.list[m.i + 1].tip, from = t.clone(), to = [...TROUGHS].sort((a, b) => Math.hypot(a[0] - from.x, a[1] - from.z) - Math.hypot(b[0] - from.x, b[1] - from.z))[0], close = Math.hypot(to[0] - from.x, to[1] - from.z) < 7.5;
    s.flying.push({ i: m.i + 1, from, to: close ? new THREE.Vector3(to[0], W.groundH(to[0], to[1]) + .36, to[1]) : new THREE.Vector3(from.x + 1, W.groundH(from.x + 1, from.z) + .04, from.z + .6), time: 0, wet: close });
    m.torch = false; m.person.holding = null;
    state(m, 'dark');
  }
  function drops_(m) { s.tricks.rope++; const [x, , z] = m.sack.at; m.sack.put(x, W.floorAt(x, z), z, m.i, 0, 0, .9); m.sack.lies = true; m.sack = null; at('lay', .7, x, z); m.person.holding = null; m.person.opens = 1; state(m, 'dark'); }
  function leaves(m) { free(m); state(m, 'flees'); const { x, z } = m.person.at, [ox, oz] = [...OUT].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0]; m.by = [...x > 2.6 && z > .5 ? [[4.2, 3.6], [.6, .2]] : z > -3 ? [[.1 * m.i, -3]] : [], ...Math.abs(x) < 3 && Math.abs(ox) > 5 ? [[Math.sign(ox) * 3.4, -8.4]] : [], [ox, oz]]; }
  function away(m) { m.state = 'waits'; if (m.sack) { m.sack.hide(); m.sack = null; s.lost++; } m.person.vanish(); free(m); m.person.moves = null; if (m.torch) { torches.hide(m.i + 1); m.torch = false; } for (const t of [m.sleeve, m.flame, m.rope]) bow.targets.delete(t); bow.spares.delete(m.spare); s.gone++; }
  traps.onFall = trap => {
    let many = 0;
    trap.men = [];
    for (const m of men) if (['sneaks', 'hides', 'comes', 'carries', 'takes', 'dark'].includes(m.state) && trap.over(m.person.at.x, m.person.at.z)) {
      many++;
      s.tricks[trap.kind]++;
      if (m.sack) { const [x, , z] = m.sack.at; m.sack.put(x, W.floorAt(x, z), z, m.i, 0, 0, .9); m.sack.lies = true; m.sack = null; }
      if (m.torch) { torches.hide(m.i + 1); m.torch = false; at('hiss', .3, m.person.at.x, m.person.at.z); }
      free(m); m.trap = trap; m.person.moves = null; state(m, trap.kind);
      trap.men.push(m.person.at);
      m.person.does('work');
    }
    if (many) { at('scuffle', .7, trap.at.x, trap.at.z); hud.buzz(24); }
  };
  function goes(m, dt) {
    const { person } = m, { x, z } = person.at, d = near(x, z);
    m.time += dt; m.flinch = Math.max(0, m.flinch - dt);
    let wx = 0, wz = 0, pace = 0, name = 'stand', face = [player.x, player.z];
    const towards = (tx, tz, speed) => { const ox = tx - x, oz = tz - z, o = Math.hypot(ox, oz) || 1; wx = ox / o * speed; wz = oz / o * speed; pace = speed; face = [x + ox / o * 3, z + oz / o * 3]; return o; };
    if (m.state === 'sneaks' || m.state === 'carries' || m.state === 'flees') {
      const next = m.by[0], speed = m.state === 'flees' ? FLEES : m.state === 'carries' ? LADEN : SNEAKS;
      m.creeps = false;
      if (next && m.flinch <= 0) {
        if (next[2] && Math.hypot(next[0] - x, next[1] - z) < 2.0) m.creeps = true;
        const o = towards(next[0], next[1], m.creeps ? CREEPS : speed);
        if (o < (next[2] ? .22 : .5)) { m.by.shift(); if (next[2]) { m.post = nearestPost(x, z); m.stays = lerp(...HIDES, Math.random()) + (s.wave ? 0 : 1.5); state(m, 'hides'); } else if (!m.by.length) { if (m.state === 'sneaks') state(m, 'takes'); else { away(m); return; } } }
      }
      if (m.state !== 'sneaks' && near(x, z) > 15 && z < -9) { away(m); return; }
      if (m.state === 'sneaks' && m.time > .6 && s.calm <= 0 && d < SEES && !s.hold && s.trough <= 0 && !men.some(o => o.state === 'comes')) state(m, 'comes');
      if (m.state === 'flees') m.person.opens = .0;
    } else if (m.state === 'hides') { // one hand on the post, and he looks round it
      const [px, pz] = m.post, a = Math.atan2(px - x, pz - z), high = ground(x, z) + 1.56;
      face = [x + Math.sin(a) * 2 + (player.x - x) * .25, z + Math.cos(a) * 2 + (player.z - z) * .25];
      f.set(Math.sin(a), 0, Math.cos(a));
      if (!m.grip) m.grip = { left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } };
      m.grip.left.at.set(px - f.x * .13, high, pz - f.z * .13); m.grip.left.along.set(f.x * .35, .95, f.z * .35); m.grip.left.palm.copy(f);
      person.holding = m.torch ? { ...torches.list[m.i + 1].grip, left: m.grip.left } : m.grip;
      if (m.time > m.stays) { person.holding = null; state(m, 'sneaks'); m.time = -1.2; }
    } else if (m.state === 'comes') {
      towards(player.x, player.z, CHARGES); person.opens = smooth(3.2, 1.6, d) * 1.2;
      if (m.flinch > 0) { wx = wz = 0; pace = 0; }
      if (d > GIVES_UP || s.hold) { free(m); state(m, 'sneaks'); m.by = m.by.length ? m.by : [GRAIN]; }
      else if (d < REACHES && s.part === 'fight' && !s.hold && s.trough <= 0) grabs(m);
    } else if (m.state === 'holds') { const wants = .86, k = d - wants; towards(player.x, player.z, clamp(k * 4, -1.6, 1.6)); person.opens = 2; const beat = Math.sin(s.hold ? s.hold.time / BEAT * Math.PI : 0), c = Math.cos(person.turn), n = -Math.sin(person.turn); wx += c * beat * .30; wz += n * beat * .30; name = 'walk'; face = [player.x, player.z]; }
    else if (m.state === 'net' || m.state === 'sheaf') { person.moves = null; if (m.time > STRUGGLES) { person.does('stand'); if (person.up) { at('rustle', .4, x, z); m.trap.men = m.trap.men.filter(p => p !== person.at); if (m.trap.kind === 'net') traps.drapes(m.trap, m.trap.men); leaves(m); } } return; }
    else if (m.state === 'pinned') { // he pulls and pulls
      if (!m.grip) m.grip = { left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } };
      f.set(Math.sin(person.turn), 0, Math.cos(person.turn));
      m.grip.left.at.copy(m.pin); m.grip.left.at.y += .05; m.grip.left.along.set(f.x * .2, 1, f.z * .2); m.grip.left.palm.copy(f); person.holding = m.grip;
      const pull = Math.max(0, Math.sin(m.time * 4.6)), px = x - m.pin.x, pz = z - m.pin.z, p = Math.hypot(px, pz) || 1, wants = .34 + .16 * pull;
      wx = px / p * (wants - p) * 6; wz = pz / p * (wants - p) * 6; person.stoop = .30 * pull; face = [m.pin.x - px, m.pin.z - pz];
      if (pull > .96 && Math.random() < dt * 3) at('scuffle', .25, x, z);
      if (m.time > STRUGGLES) { at('tear', .6, x, z); leaves(m); }
    } else if (m.state === 'dark') { face = [x + Math.sin(person.turn), z + Math.cos(person.turn)]; person.opens = smooth(.2, .4, m.time) * smooth(1.1, .9, m.time); if (m.time > 1.15) leaves(m); }
    else if (m.state === 'takes') {
      face = GRAIN; name = m.time < 1.4 ? 'work' : 'stand';
      if (d < SEES * .8 && s.calm <= 0 && !s.hold && s.trough <= 0 && m.time < 1.2) state(m, 'comes');
      if (m.time > 2.1) { const k = sacks.findIndex(q => q.shown && !q.taken); if (k < 0) leaves(m); else { m.sack = sacks[k]; m.sack.taken = true; if (m.torch) { torches.hide(m.i + 1); m.torch = false; } state(m, 'carries'); m.by = [[5.1, 4.5], [3.0, 2.9], [.3, -.8], [0, -21.5]]; once('sack', 'There is a rope around the sack, too', 6); } }
    }
    if (m.flinch > 0) { person.opens = Math.max(person.opens, .8 * smooth(0, .2, m.flinch)); person.stoop = .35 * smooth(0, .3, m.flinch); } else if (m.state === 'sneaks') { person.opens = 0; person.stoop = m.creeps && person.clips.sneak_bold ? 0 : .16; } else if (m.state === 'flees' || m.state === 'hides') person.stoop = m.state === 'hides' ? .10 : .05;
    for (const o of men) if (o !== m && o.state !== 'waits') { const ax = x - o.person.at.x, az = z - o.person.at.z, a = Math.hypot(ax, az) || 1; if (a < .8 && m.state !== 'pinned' && m.state !== 'holds') { wx += ax / a * (.8 - a) * 3; wz += az / a * (.8 - a) * 3; } }
    const k = 1 - Math.exp(-dt * 6); m.vx += (wx - m.vx) * k; m.vz += (wz - m.vz) * k;
    const speed = Math.hypot(m.vx, m.vz);
    if (speed > .25 && name === 'stand') name = pace > 2.2 ? clip(person, 'run', 'walk') : m.creeps && m.state === 'sneaks' ? clip(person, 'sneak_bold', 'walk') : 'walk';
    person.moves = name === 'work' ? null : { vx: m.vx, vz: m.vz, face, clip: name, rate: speed > .25 ? speed / ({ run: 5.0, sneak_bold: RIDER.feet.sneak_bold }[name] ?? 1.26) : name === 'walk' ? .6 : .8, fade: .25 };
    if (name === 'work') person.does('work'); else if (person.doing === 'work') person.does('stand');
    if (m.sack && m.state === 'carries') { const e = person.bones.neck.matrixWorld.elements; f.set(Math.sin(person.turn), 0, Math.cos(person.turn)); m.sack.put(e[12] - f.x * .16, e[13] + .06, e[14] - f.z * .16, person.turn, .35, 1.45, .88, false); person.stoop = .42; l.set(f.z, 0, -f.x); person.holding = bears(m, e); m.rope.at.set(e[12] - f.x * .16 - l.x * .32, e[13] + .22, e[14] - f.z * .16 - l.z * .32); }
  }
  function bears(m, e) { m.bears ??= { right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() }, left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } }; for (const [name, k] of [['left', 1], ['right', -1]]) { const h = m.bears[name]; h.at.set(e[12] - f.x * .06 + l.x * k * .24, e[13] + .05, e[14] - f.z * .06 + l.z * k * .24); h.along.copy(f).multiplyScalar(-.55); h.along.y = .85; h.palm.copy(l).multiplyScalar(-k); } return m.bears; }
  const nearestPost = (x, z) => traps.posts.reduce((a, b) => Math.hypot(a[0] - x, a[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? a : b);

  // ---------- hand to hand ----------
  const push = things.add({ at: [0, 0, 0], size: 0, mark: null, word: 'Push', icon: 'hand', ring: true, first: () => true, ready() { const d = things.looking; push.at[0] = eye.x + d.x; push.at[1] = eye.y + d.y; push.at[2] = eye.z + d.z; return !!s.hold; }, use() { taps(); } });
  function grabs(m) {
    state(m, 'holds');
    if (m.torch) { torches.hide(m.i + 1); m.torch = false; }
    s.hold = { m, time: 0, good: 0, bad: 0, beat: 0, tapped: -1 };
    bow.take(false);
    sound.play('scuffle', .6); player.shake = .6; hud.buzz(30);
    once('push', phone ? 'Tap when the ring closes: push with his step' : 'E when the ring closes: push with his step', 8);
  }
  function taps() {
    const h = s.hold, n = Math.round(h.time / BEAT), off = Math.abs(h.time - n * BEAT);
    if (n < 1 || h.tapped === n) return;
    h.tapped = n;
    if (off < GOOD) { h.good++; sound.play('slap', .45); hud.buzz(18); player.shake = .25; h.m.person.stoop = -.28; if (h.good >= PUSHES) wins(); } else miss();
  }
  function miss() { const h = s.hold; h.bad++; sound.play('scuffle', .5); player.shake = .7; if (h.bad >= PUSHES) loses(); }
  function wins() {
    const { m } = s.hold;
    s.hold = null; s.calm = CALM; s.tricks.push++;
    free(m); m.person.moves = null; m.trap = { men: [], state: '' }; state(m, 'sheaf'); m.time = STRUGGLES - 3.2; // he sits on the ground, and is surprised
    m.person.does('sit');
    sound.play('hit_straw', .6); sound.play('lay', .6);
    later(.7, () => { if (s.part === 'fight' && s.trough <= 0) bow.take(true); });
    hud.aim(-1);
  }
  function loses() { // into the trough with him
    const { m } = s.hold;
    s.hold = null; s.caught++;
    free(m); state(m, 'sneaks'); m.time = -4;
    hud.aim(-1);
    const [x, z] = [...TROUGHS].sort((a, b) => near(a[0], a[1]) - near(b[0], b[1]))[0];
    s.trough = 1; s.in = [x, z]; s.time0 = 0;
    ctx.wipe(() => { player.stand(x, z, W.groundH(x, z) + .10, Math.atan2(x - 0, z - (z - 6)) * .4, .05); player.low = player.sunk = .95; s.wet = 1; sound.play('splash', .9); sound.play('slosh', .6); });
    later(2.4, () => { people.holds('village_child', true); const from = [x - Math.sign(x) * 6.2, z + 1.6]; boy.appear(from[0], ground(...from), from[1], 0); boy.does('stand'); boy.walk([[x - Math.sign(x) * .60, z - 1.35]], () => { boy.face(player.x, player.z); s.trough = 2; }, { fast: 2.3, how: boy.clips.run ? 'run' : 'walk' }); });
  }
  const out = things.add({ at: [0, 0, 0], size: .3, mark: null, word: 'Take his hand', icon: 'hand', first: () => true, ready() { out.at[0] = boy.at.x; out.at[1] = boy.at.y + .8; out.at[2] = boy.at.z; return s.trough === 2; }, use() { climbs(); } });
  function climbs() { s.trough = 0; s.calm = CALM; sound.play('slosh', .7); boy.nod(); const [x, z] = s.in, tx = x - Math.sign(x) * 1.05; player.stand(tx, z, W.floorAt(tx, z), player.yaw, player.pitch); player.sunk = .7; bow.take(true); later(2.2, () => { boy.walk([[-3.5, 1.8], [-6.4, .6]], () => { boy.vanish(); }, { fast: 2, how: boy.clips.run ? 'run' : 'walk' }); }); }

  // ---------- the evening's order ----------
  function speaks(list, then) { const [id, ...rest] = list; if (!id) { then(); return; } const long = says(id); later(long + .55, () => speaks(rest, then)); }
  function comes() {
    go('comes');
    leader.appear(0, ground(0, -15), -15, 0); leader.does('stand');
    bow.spares.add(leaderSpare);
    leader.walk([[.1, -7.4]], () => leader.face(player.x, player.z), { fast: 1.25 });
    [[1.5, -16.4], [-1.4, -16.0], [.5, -18]].forEach(([x, z], i) => { const m = men[i]; m.person.appear(x, ground(x, z), z, 0); m.person.does('stand'); m.torch = i === 1; m.state = 'stands'; bow.spares.add(m.spare); m.person.walk([[[1.5, -8.9], [-1.5, -8.6], [.6, -10.2]][i]], () => m.person.face(player.x, player.z), { fast: 1.25 }); });
    later(5.2, () => speaks(['3d04', '3d05', '3d06'], () => { leader.point?.(5, 1.2, 5, .1); later(.6, () => { leader.walk([WATCHES], () => { leader.face(0, 0); }, { fast: 1.2 }); begins(0); }); }));
  }
  function begins(wave) {
    if (s.part !== 'fight') go('fight');
    Object.assign(s, { wave, sent: 0, next: wave ? .5 : .1, pause: 0 });
    s.before = s.gone;
    traps.arm();
    bow.take(true);
    if (!wave) { once('gleam', 'Look for what gleams', 6); }
  }
  function fights(dt) {
    const many = WAVES[s.wave];
    if (s.sent < many && (s.next -= dt) <= 0) {
      const k = s.sent, stood = s.wave === 0 ? men[k] : null, from = stood ? [stood.person.at.x, stood.person.at.z] : null;
      if (stood) { stood.state = 'waits'; stood.person.stops(); }
      const waiting = men.findIndex(m => m.state === 'waits');
      if (waiting >= 0) { if (stood) { const keep = men.map(m => m.state); men.forEach(m => { if (m !== stood && m.state === 'waits') m.state = 'kept'; }); sends(PLAN[0][k], TORCHES[0].includes(k), from); men.forEach((m, i) => { if (m.state === 'kept') m.state = keep[i]; }); } else sends(PLAN[s.wave][k], TORCHES[s.wave].includes(k)); s.sent++; s.next = lerp(...BETWEEN, Math.random()); }
    }
    if (s.sent === many && s.gone - s.before >= many) { s.pause += dt; if (s.pause > 2.6 && s.trough <= 0) { if (s.wave + 1 < WAVES.length) begins(s.wave + 1); else ends(); } }
  }
  function ends() {
    go('speaks');
    bow.take(false); bow.fades(); traps.rest();
    leader.walk([[0, -8], [.1, -3.9]], () => {
      leader.face(player.x, player.z);
      later(.8, () => speaks(['3d07', '3d08'], () => { leader.nod(); later(1.6, () => {
        const [x, z] = [leader.at.x + .55, leader.at.z + .25];
        skin.put(x, W.groundH(x, z) + .07, z, .7, Math.PI / 2 - .1, .2); s.skin = 'lies'; at('lay', .35, x, z);
        leader.walk([[0, -9], [0, -21]], () => leader.vanish(), { fast: 1.5 });
        later(2.5, () => { go('quiet'); ctx.safe('field'); });
      }); }));
    }, { fast: 1.35 });
  }
  const pick = things.add({ at: [0, 0, 0], size: .25, mark: [0, 0, 0], low: true, word: 'Pick it up', icon: 'hand', ready() { const [x, y, z] = skin.at; pick.at[0] = pick.mark[0] = x; pick.at[1] = y; pick.mark[1] = y + .8; pick.at[2] = pick.mark[2] = z; return s.part === 'quiet' && s.skin === 'lies'; }, use() { s.skin = 'looks'; sound.play('rustle', .35); later(.9, () => { const long = says('3d09'); later(long + 1.2, () => { s.skin = 'has'; once('sleep', 'It is late. The big tree has room', 6); }); }); } });

  // ---------- what nobody asks him to do ----------
  const sackAt = [10.55, 4.95], grain = things.add({ at: [sackAt[0], ground(...sackAt) + .45, sackAt[1]], size: .7, mark: null, low: true, word: 'Take a sack', icon: 'hand', hold: .9, kneel: .4, ready: () => s.part === 'quiet' && s.skin !== 'lies' && s.skin !== 'looks' && !s.sack, use() { const k = sacks.findLastIndex(q => q.shown && !q.taken); if (k >= 0) { sacks[k].hide(); sacks[k].taken = true; } s.sack = 'has'; sound.play('lay', .5); } });
  const fills = TROUGHS.map(([x, z]) => things.add({ at: [x, W.groundH(x, z) + .4, z], size: .5, mark: null, low: true, word: 'Fill it', icon: 'pour', hold: 1.8, kneel: .5, ready: () => s.part === 'quiet' && s.skin === 'has' && !s.full && s.sack !== 'has', use() { s.full = true; sound.play('slosh', .5); } }));
  const down = things.add({ at: [FIELD[0], W.groundH(...FIELD) + .1, FIELD[1]], size: 1.3, mark: null, low: true, word: 'Put it down', icon: 'hand', ready: () => s.part === 'quiet' && (s.sack === 'has' || (s.skin === 'has' && s.full)), use() { lays(); } });
  function lays() {
    const [x, z] = FIELD;
    if (s.sack === 'has') { s.sack = 'lies'; load.put(x, W.groundH(x, z), z, .5, 0, 0, .92); sound.play('lay', .7); doDeed('grainGiven'); s.gave = true; if (s.skin !== 'has' || !s.full) return; }
    if (s.skin === 'has' && s.full) { s.skin = 'gives'; skin.put(x - .36, W.groundH(x - .36, z + .12) + .15, z + .12, .4, .32, 0); sound.play('lay', .35); }
  }
  const shade = things.add({ at: [TREE[0], W.floorAt(...TREE) + .3, TREE[1]], size: .8, mark: [TREE[0], W.floorAt(...TREE) + 1.0, TREE[1]], low: true, word: 'Lie down', icon: 'hand', ready: () => s.part === 'quiet' && s.skin !== 'lies' && s.skin !== 'looks', use() { sleeps(); } });
  const back = things.add({ at: [...grain.at], size: .7, mark: null, low: true, word: 'Put it back', icon: 'hand', ready: () => s.part === 'quiet' && s.sack === 'has' && near(sackAt[0], sackAt[1]) < 3, use() { s.sack = null; load.hide(); const q = sacks.find(q => q.taken); if (q) { q.taken = false; const i = sacks.indexOf(q), [x, z] = SACKS[i]; q.put(x, ground(x, z), z, i * 1.7, 0, 0, .9 + .05 * (i % 3)); } sound.play('lay', .5); } });
  function sleeps() {
    if (s.sack === 'has') { s.sack = 'rests'; const bx = player.x + Math.cos(player.yaw) * .7, bz = player.z - Math.sin(player.yaw) * .7; load.put(bx, W.floorAt(bx, bz), bz, player.yaw, 0, 0, .92); sound.play('lay', .5); } // he lays it down beside him
    go('lies');
    const { x, z } = player, y = eye.y, yaw = player.yaw, pitch = player.pitch, turn = Math.atan2(Math.sin(FEET + Math.PI - yaw), Math.cos(FEET + Math.PI - yaw)), low = W.floorAt(...BED) + 1.62 - LOW;
    ctx.film(t => { const k = smooth(0, 2.4, t); camera.position.set(x + (BED[0] - x) * k, y + (low - y) * smooth(.2, 2.4, t), z + (BED[1] - z) * k); camera.rotation.set(pitch + (.42 - pitch) * k, yaw + turn * k, .10 * k, 'YXZ'); ctx.pipeline.look.fade.value = 1 - smooth(3.2, 5.0, t); return t > 5.2; });
  }
  function holdsThings(dt) { // the sack in both arms, or the empty skin before his eyes
    const k = 1 - Math.exp(-dt * 14), glide = (prop, p, turn, lean, roll, size) => { const [x, y, z] = prop.at, far = Math.hypot(p.x - x, p.y - y, p.z - z) > 2; prop.put(far ? p.x : lerp(x, p.x, k), far ? p.y : lerp(y, p.y, k), far ? p.z : lerp(z, p.z, k), turn, lean, roll, size, false); };
    if (s.sack === 'has') { player.burden = true; glide(load, v.set(eye.x - Math.sin(player.yaw) * .58, eye.y - .79, eye.z - Math.cos(player.yaw) * .58), player.yaw, -.14, 0, .92); loadGrip.holds(touch.right, [.235, .25, .02], [1, 0, .1], [-.1, .2, -1], .45); loadGrip.holds(touch.left, [-.235, .25, .02], [-1, 0, .1], [.1, .2, -1], .45); }
    else if (s.skin === 'looks' || (s.skin === 'has' && things.working && fills.includes(things.working))) { const low = s.skin === 'has'; glide(skin, props.beforeEyes(0, low ? -.28 : -.20, low ? -.66 : -.64), player.yaw, .1, .12 * Math.sin(s.time), 1); skinGrip.holds(touch.right, [.125, .02, .01], [1, 0, .2], [-.1, .7, -1], .8); skinGrip.holds(touch.left, [-.125, .02, .01], [-1, 0, .2], [.1, .7, -1], .8); }
    else if (s.skin === 'has') skin.hide();
    sound.during('fill', .6, !!things.working && fills.includes(things.working));
  }

  // ---------- by himself, in story mode ----------
  const archer = createArcher({ eye, looking: things.looking, bow });
  const ahead = (m, seconds) => [m.person.at.x + m.vx * seconds, m.person.at.z + m.vz * seconds];
  function aims() { // what to shoot at, and whether now is the moment
    let best = null, most = 0;
    const offer = (target, value, now) => { if (value > most) { most = value; best = { target, now }; } };
    for (const m of men) {
      if (m.state === 'waits' || m.state === 'stands') continue;
      const d = near(m.person.at.x, m.person.at.z);
      if (m.state === 'hides' && m.time > .2 && d < 20) offer(m.sleeve, 6, m.time > .5);
      if (m.torch && ['sneaks', 'hides'].includes(m.state) && d < 15) offer(m.flame, 5, true);
      if (m.state === 'carries' && d < 16) offer(m.rope, 7, true);
      if (m.state === 'sneaks') traps.list.forEach(t => { if (t.state !== 'up' || near(t.knot.x, t.knot.z) > 18) return; const [x, z] = ahead(m, .55), far = Math.hypot(t.at.x - m.person.at.x, t.at.z - m.person.at.z); if (far < 4.5) offer({ at: t.knot, r: .19 }, 3 + 1 / (1 + far), t.over(x, z)); });
    }
    return best;
  }
  const api = {
    bow, traps, men, leader, push, out, pick, grain, fills, down, shade, sacks, skin, ended: null, WAVES,
    get state() { return s; }, get on() { return !!s.part; },
    get talks() { return s.part !== 'quiet' && !!s.part; }, get words() { return !!s.part; },
    get low() { return s.trough ? .95 : s.hold ? .02 : things.working?.kneel ?? 0; }, get still() { return !!s.hold || s.trough > 0 || s.part === 'lies' || !!things.working?.kneel; }, get roll() { return s.hold ? .05 * Math.sin(s.hold.time / BEAT * Math.PI) : 0; },
    guide() { if (!s.hold) return null; const p = s.hold.m.person, e = p.bones.head.matrixWorld.elements; look.yaw = Math.atan2(eye.x - e[12], eye.z - e[14]); look.pitch = Math.atan2(e[13] - .10 - eye.y, Math.hypot(e[12] - eye.x, e[14] - eye.z)); look.pull = 5; return look; },
    get goal() { return s.part === 'quiet' ? s.skin === 'lies' ? pick : s.skin === 'looks' ? null : shade : null; },
    where: () => WHERE[s.part] ?? '', mutter: () => null,
    begin(where) {
      s = fresh();
      traps.show(true); traps.arm(); traps.rest(); bow.begin(); bow.take(false);
      SACKS.forEach(([x, z], i) => { sacks[i].put(x, ground(x, z), z, i * 1.7, 0, 0, .9 + .05 * (i % 3)); sacks[i].taken = sacks[i].lies = false; });
      for (const m of men) { m.state = 'waits'; m.person.vanish(); }
      player.stand(...STANDS, ground(...STANDS), 0, .02);
      if (where === 'field') { go('quiet'); s.wave = 2; const [x, z] = [.6, -3.6]; skin.put(x, W.groundH(x, z) + .07, z, .7, Math.PI / 2 - .1, .2); s.skin = 'lies'; leader.vanish(); traps.list.forEach((t, i) => { if (i % 2 === 0) { t.state = 'down'; t.time = 9; } }); return; }
      bow.take(true);
      comes();
    },
    hide() { if (!s.part) { traps.show(false); bow.take(false); for (const q of sacks) q.hide(); skin.hide(); load.hide(); return; } for (const m of men) { if (m.state !== 'waits') away(m); } s = fresh(); leader.vanish(); bow.spares.clear(); bow.take(false); bow.clear(); traps.rest(); traps.show(false); for (const q of sacks) q.hide(); skin.hide(); load.hide(); drops.value = 0; hud.aim(-1); },
    press: () => s.part !== 'quiet',
    tale() {
      const head = p => { const e = p.bones.head.matrixWorld.elements; return [e[12], e[13], e[14]]; };
      if (s.part === 'comes' || s.part === 'speaks') return { id: 'listens to her', here: true, face: leader.group.visible ? head(leader) : [0, 1.4, -9], stay: 99 };
      if (s.part === 'fight') {
        if (s.trough) return s.trough === 2 ? { id: 'gets out', here: true, thing: out } : { id: 'sits in the trough', here: true, face: [0, 1.3, -6], stay: 99 };
        if (s.hold) return { id: 'wrestles', here: true, thing: push, does(dt, hands) { const h = s.hold; if (!h) return; const n = Math.round(h.time / BEAT); if (n >= 1 && h.tapped !== n && h.time > n * BEAT - .04) hands.tap(); else hands.hold(false); } };
        return { id: 'defends the grain', at: [.1, .6], near: .9, face: [0, 1.3, -8], does(dt, hands) { hands.quick = 2.6; const a = aims(); if (a) archer(a.target, hands, { reach: 20, now: a.now }); else { hands.hold(false); hands.look(0, 1.5, -8); } } };
      }
      if (s.part === 'quiet') {
        const t = s.tale;
        if (s.skin === 'lies') return { id: 'picks it up', thing: pick };
        if (s.skin === 'looks') return { id: 'looks at it', here: true, face: skin.at.slice(0, 3), stay: 99 };
        if (t.gives === undefined) return { id: 'the grain?', here: true, face: [10.6, 1, 5], choice: ['Leave grain and water for them', 'Go to sleep'], chosen(i) { t.gives = i === 0; } };
        if (t.gives && !s.full) return { id: 'fills the skin', thing: fills[0] };
        if (t.gives && !s.sack) return { id: 'takes a sack', thing: grain };
        if (t.gives && s.sack === 'has') return { id: 'leaves it at the field', thing: down };
        return { id: 'lies down', thing: shade };
      }
      return null;
    },
    update(dt) {
      if (!s.part) { return; }
      s.time += dt;
      props.update(dt);
      if (s.part === 'fight') fights(dt);
      for (const m of men) if (m.state !== 'waits' && m.state !== 'stands') goes(m, dt); // before they are drawn
      for (const m of men) {
        const { person } = m;
        if (m.torch && person.group.visible) { const keep = person.holding?.left; torches.inHand(m.i + 1, person, .9, { high: .0 }); if (keep) person.holding = { right: torches.list[m.i + 1].grip.right, left: keep }; }
        person.update(dt, eye, ground);
        // where his sleeve, his torch are now
        if (m.state === 'hides') { v.setFromMatrixPosition(person.bones.lefthand.matrixWorld); f.setFromMatrixPosition(person.bones.leftforearm.matrixWorld); m.sleeve.at.copy(v).lerp(f, .42); } else m.sleeve.at.y = -60;
        if (m.torch) m.flame.at.copy(torches.list[m.i + 1].tip); else m.flame.at.y = -60;
        m.flame.way.set(m.vx, 0, m.vz); m.rope.way.set(m.vx, 0, m.vz);
        const k = traps.GLEAMS[0] + m.i * 3, on = s.part === 'fight' ? 1 : 0;
        traps.gleam(k, m.sleeve.at.x, m.sleeve.at.y, m.sleeve.at.z, m.state === 'hides' ? on * smooth(.3, .6, m.time) : 0);
        traps.gleam(k + 1, m.flame.at.x, m.flame.at.y + .05, m.flame.at.z, m.torch ? on * .6 : 0);
        if (m.state !== 'carries') m.rope.at.y = -60;
        traps.gleam(k + 2, m.rope.at.x, m.rope.at.y, m.rope.at.z, m.state === 'carries' ? on : 0);
      }
      leader.update(dt, eye, ground);
      for (const [x, z, i] of LIGHTS) torches.put(i, v.set(x, W.groundH(x, z) + .95, z), f.set(.06, 1, .04), .9);
      s.calm = Math.max(0, s.calm - dt);
      for (const t of traps.list) if (t.kind === 'net' && t.state === 'down' && t.men?.length) traps.drapes(t, t.men);
      traps.update(dt, s.part === 'fight' || s.part === 'comes');
      // torches that have been shot out of somebody's hand
      for (let i = s.flying.length; i--;) { const q = s.flying[i], k = Math.min(1, (q.time += dt) / .85); v.lerpVectors(q.from, q.to, k); v.y += 1.3 * 4 * k * (1 - k) * .6; f.set(Math.sin(q.time * 9), Math.cos(q.time * 9), .3); torches.put(q.i, v, f, .8 * (1 - .3 * k)); if (k === 1) { s.flying.splice(i, 1); torches.hide(q.i); if (q.wet) { at('splash', .7, q.to.x, q.to.z); at('hiss', .8, q.to.x, q.to.z); } else at('hiss', .4, q.to.x, q.to.z); } }
      if (s.hold) { // the two of them, hand against hand
        const h = s.hold, n = Math.floor(h.time / BEAT);
        h.time += dt;
        const now = Math.floor(h.time / BEAT), past = h.time - now * BEAT;
        hud.aim(clamp(past / BEAT, 0, .999)); push.done = past / BEAT;
        if (now !== n) sound.play('steps', .5, .03, .4);
        if (now >= 1 && past > GOOD && past - dt <= GOOD && h.tapped !== now) { h.tapped = now; miss(); }
        if (s.hold) { const p = h.m.person; for (const [touchHand, name] of [[touch.right, 'leftarm'], [touch.left, 'rightarm']]) { v.setFromMatrixPosition(p.bones[name].matrixWorld); const dx = eye.x - v.x, dz = eye.z - v.z, d = Math.hypot(dx, dz) || 1; touchHand.reach(v.x + dx / d * .10, v.y - .04, v.z + dz / d * .10, [dx / d, .2, dz / d], [-dx / d * .4, .85, -dz / d * .4], .5); } p.stoop += (.16 - p.stoop) * (1 - Math.exp(-dt * 3)); }
      }
      holdsThings(dt);
      bow.update(dt);
      s.wet = Math.max(0, s.wet - dt / 7); drops.value = s.wet;
      const running = men.filter(m => m.state === 'flees' || m.state === 'comes').length, close = men.reduce((a, m) => m.state === 'flees' || m.state === 'comes' ? Math.min(a, near(m.person.at.x, m.person.at.z)) : a, 30);
      sound.near('running', running ? .34 / (1 + (close / 7) ** 1.6) : 0, 0);
    },
    sift() { for (const p of [leader, ...persons]) if (p.group.visible) { const far = near(p.at.x, p.at.z); p.simple(far > 19 ? 2 : far > 12 ? 1 : 0); } },
    light(height) { traps.pixels.value = height; },
    leave() { drops.value = 0; traps.leave(); bow.leave(); for (const p of [leader, ...persons]) p.leave(); RIDER_MODELS.forEach(unloadModel); },
  };
  const look = { yaw: 0, pitch: 0, pull: 5 };
  api.hide();
  return api;
}
