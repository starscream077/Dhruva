// Kabaddi on the threshing floor. One breath of nine seconds: over the line, touch a man, and home before it runs out. First to five; only pebbles count.
// He breathes in with Action held. In their half three men wait for him. Whoever wants to catch him takes one clear step first, and whoever misses stumbles.
//
//   const game = await createKabaddi(ctx, { root, people, director, touch });   game.begin(again);   game.update(dt);   game.ended = won => ...   game.rests()   the others go back to work
import * as THREE from 'three';
import * as W from './village.world.js';
import { LOOKS } from './village.people.js';
import { createPerson } from '../people.js';
import { belong } from '../lit.js';
import { clamp, lerp, noise, smooth } from '../world.js';

export const GAME_SOUNDS = ['slap', 'cheer', 'lay', 'hit_straw', 'voice/3c12', 'voice/3c13', 'voice/3c14', 'voice/3c15', 'voice/0c04', 'voice/0c05'];
export const LINE = 6.1;                           // z of the line across the floor; he is at home south of it
const [cx, cz] = W.FLOOR, HOME = [0, 9.9], IN = 4.75; // where he begins; how far from the middle the men stay
const BREATH = 9, FULL = .9;                       // seconds of one breath; how long he breathes in
const STEP = .58, QUICKER = .44, DASH = .42, RUNS = 4.3, MISSED = 1.35; // seconds of the warning step and of the lunge, metres a second, seconds on the ground afterwards
const WAITS = 2.5, BEHIND = 1.3;                   // z where they wait for him; so far behind the line he takes his breath
const HURRIES = .92;                               // share of his usual pace with his breath held
const CATCHES = .74, TOUCHES = 1.45, BUMPS = .66;  // metres: a lunge has him; he can reach somebody; so close counts as touched
const WINS = 5, SHORT = 3, FALLS = 1.9;            // story mode: first to three
// The other two men are Bhima's size, and nobody's brothers
const CLOTH = { one: [.030, .060, .155], two: [.26, .145, .030] }, RED = .060;
const MEN = { one: { ...LOOKS.wrestler, bright: .70, dye: [{ of: 'red', like: RED, to: [[.3, 1.2, CLOTH.one]] }] }, two: { ...LOOKS.wrestler, bright: .88, dye: [{ of: 'red', like: RED, to: [[.3, 1.2, CLOTH.two]] }] } };
// Who watches, in radians around the floor (0 is south), and how far out
const WATCH = { headman: [1.22, 6.35], weaver: [1.66, 6.45], water_woman: [1.98, 6.55], village_woman: [-1.12, 6.4], old_woman: [-1.52, 6.3], cartman: [-1.98, 6.5] }, BOY = [Math.PI / 2 - .10, 5.85];
const PERCH = [3.55, W.groundH(3.6, 3.2) + 1.24, 3.25];   // the parrot watches from a sheaf
const PEBBLES = 5.15;                              // x of the two rows, beside the line

export async function createKabaddi(ctx, { root, people, director, touch, parrot }) {
  const { engine, player, things, sound, hud, say, phone } = ctx, { later } = director, eye = engine.camera.position, ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z);
  const [one, two] = await Promise.all(['one', 'two'].map(k => createPerson(engine, { arms: true, ...MEN[k] }))), bhima = people.wrestler, boy = people.village_child;
  for (const person of [one, two]) root.add(person.group);

  // the crouch and the quick side steps are cut out of a movement that carries him away: here he stays on the spot
  const cut = (clip, name, from, to) => {
    const c = THREE.AnimationUtils.subclip(clip, name, Math.round(from * 30), Math.round(to * 30), 30);
    for (const t of c.tracks) if (/hips\.position$/i.test(t.name)) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
    return c;
  };
  const men = [bhima, one, two].map((person, k) => {
    person.clips.crouch ??= cut(person.clips.guard, 'crouch', .82, 1.02);
    person.clips.shuffle ??= cut(person.clips.guard, 'shuffle', 1.05, 2.55);
    return { person, k, part: 'guards', time: 0, vx: 0, vz: 0, dx: 0, dz: 0, side: [0, -1.5, 1.5][k], far: [2.5, 1.9, 1.9][k], sway: k * 2.1 };
  });

  // the line of rice powder, and the pebbles
  const p = [], index = [], N = 70;
  for (let i = 0; i <= N; i++) { const x = lerp(-5.05, 5.05, i / N), wide = .035 + .014 * noise(x * 3, 2) + .010 * noise(x * 11, 5); for (const s of [-1, 1]) p.push(x, W.floorAt(x, LINE) + .012, LINE + s * wide + .02 * noise(x * .9, 8)); if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
  const g = new THREE.BufferGeometry(), holder = new THREE.Group(), stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.055, 1).scale(1.15, .62, .92), new THREE.MeshStandardMaterial({ color: new THREE.Color(.62, .58, .50), roughness: .9, metalness: 0 }), WINS * 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
  holder.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(.80, .76, .68), roughness: 1, metalness: 0, side: THREE.DoubleSide })), stones);
  belong(holder, engine.U, { radius: .01 });
  stones.frustumCulled = false;
  root.add(holder);
  function pebbles() {
    for (let i = 0; i < WINS * 2; i++) { const mine = i < WINS, n = i % WINS, there = n < (mine ? s.mine : s.theirs), x = PEBBLES + .06 * noise(i * 3.1, 4), z = LINE + (mine ? 1 : -1) * (.34 + n * .22); stones.setMatrixAt(i, m.compose(v.set(x, there ? W.floorAt(x, z) + .028 : -50, z), q.setFromAxisAngle(up, i * 2.3), size.setScalar(.85 + .3 * (i * .37 % 1)))); }
    stones.instanceMatrix.needsUpdate = true;
  }

  let s, on = false;
  const fresh = () => ({ part: 'waits', time: 0, mine: 0, theirs: 0, raids: 0, left: BREATH, touched: null, next: 1.2, falls: 0, told: false, reach: 0, whom: null, cheers: 0, hinted: new Set(), won: null, wins: WINS });
  s = fresh();
  pebbles();
  const once = (id, text, seconds = 7) => { if (s.hinted.has(id)) return; s.hinted.add(id); hud.hint(text, seconds); };
  const away = man => Math.hypot(man.person.at.x - player.x, man.person.at.z - player.z), over = () => player.z < LINE - .05;
  const everybody = run => { for (const name in WATCH) run(people[name], name); };

  // ---------- what he does ----------
  const breathe = things.add({
    at: [0, 0, 0], size: 0, mark: null, word: 'Breathe in', icon: 'wind', hold: FULL, first: () => true,
    ready() { const d = things.looking; breathe.at[0] = eye.x + d.x; breathe.at[1] = eye.y + d.y; breathe.at[2] = eye.z + d.z; return on && s.part === 'ready' && player.z > LINE + BEHIND; },
    use() { raid(); },
  });
  const tag = things.add({
    at: [0, 0, 0], size: .2, mark: null, word: 'Touch', icon: 'hand', within: TOUCHES, first: () => true,
    ready() { if (!on || s.part !== 'raid' || s.touched) return false; const man = nearest(); if (!man || away(man) > TOUCHES + .2) return false; const { x, y, z } = man.person.at; tag.at[0] = x; tag.at[1] = y + 1.25; tag.at[2] = z; return true; },
    use() { touches(nearest()); },
  });
  const nearest = () => men.reduce((a, b) => a && away(a) < away(b) ? a : b, null);
  function touches(man) {
    if (!man || s.touched) return;
    s.touched = man;
    s.reach = .55;
    s.whom = man;
    sound.play('slap', .55);
    hud.buzz(16);
    s.next = Math.min(s.next, .45); // now they all want to hold him
    once('home', 'Home, over the line!', 4);
  }
  function raid() {
    s.part = 'raid'; s.time = 0; s.left = BREATH; s.touched = null; s.next = .55; s.raids++;
    breathe.done = 0;
    say(s.raids > 3 && s.raids % 2 === 0 ? '3c15' : '3c14');
    once('touch', phone ? 'Over the line. Touch one, and get home' : 'Over the line. E to touch one, and get home', 7);
  }
  function quiet() { sound.hush?.(); hud.hideSubtitle(); hud.aim(-1); }
  function point(mine) {
    quiet();
    if (mine) s.mine++; else s.theirs++;
    pebbles();
    sound.play('lay', .5, 0, undefined, undefined, .4);
    sound.play('cheer', mine ? .5 : .34);
    s.cheers = mine ? 2.8 : 1.5;
    boy.nod();
    if (mine) boy.does('jump', () => boy.does('stand'));
    s.part = s.mine >= s.wins || s.theirs >= s.wins ? 'over' : 'rests';
    s.time = 0;
  }
  function caught(man) {
    s.part = 'falls'; s.time = 0; s.falls++;
    quiet();
    player.shake = 1;
    sound.play('hit_straw', .7);
    say1('0c05');
    if (man) { // he goes down backwards, and sees from below who has done it
      man.part = 'holds'; man.time = 0;
      const { x, z } = man.person.at, d = Math.hypot(player.x - x, player.z - z) || 1;
      s.thrown = [(player.x - x) / d, (player.z - z) / d];
      s.looks = [player.yaw + Math.atan2(Math.sin(Math.atan2(player.x - x, player.z - z) - player.yaw), Math.cos(Math.atan2(player.x - x, player.z - z) - player.yaw)), .44];
    } else s.thrown = s.looks = null;
  }
  const say1 = id => sound.speak(id);

  // ---------- what they do ----------
  const mood = () => clamp(.5 + .11 * (s.mine - s.theirs)); // whoever falls a lot has an easier time of it
  function goes(man, dt) {
    const { person } = man, { x, z } = person.at, dx = player.x - x, dz = player.z - z, d = Math.hypot(dx, dz) || 1, raids = s.part === 'raid', here = raids && over();
    man.time += dt;
    let wx = 0, wz = 0, clip = 'crouch', rate = 1, fade = .18;
    if (man.part === 'guards') {
      // an arc around him, in their own half; each keeps his side, and they give way when he comes
      const angle = Math.atan2(player.x, 9) + man.side * .42 + .10 * Math.sin(man.sway += dt * .8), far = s.touched ? 1.0 : man.far;
      let tx = here ? player.x + Math.sin(angle) * far * 1.15 : cx + .3 * player.x + man.side * 1.25 + .2 * Math.sin(man.sway), tz = here ? player.z - Math.cos(angle) * far : WAITS + .35 * Math.abs(man.side);
      const r = Math.hypot(tx - cx, tz - cz), most = s.touched ? LINE - .3 : LINE - 1.5; if (r > IN) { tx = cx + (tx - cx) / r * IN; tz = cz + (tz - cz) / r * IN; } tz = Math.min(tz, most);
      if (Math.hypot(tx - cx - .1, tz - 3.7) < .5) tx += tx > cx ? .5 : -.5;  // the post
      const ox = tx - x, oz = tz - z, o = Math.hypot(ox, oz), fast = Math.min(here ? s.touched ? 2.9 : 1.5 : 1.3, o * 2.4); if (o > .08) { wx = ox / o * fast; wz = oz / o * fast; }
      for (const other of men) if (other !== man) { const ax = x - other.person.at.x, az = z - other.person.at.z, a = Math.hypot(ax, az) || 1; if (a < 1.05) { wx += ax / a * (1.05 - a) * 4; wz += az / a * (1.05 - a) * 4; } }
      clip = Math.hypot(wx, wz) > .30 ? 'shuffle' : 'crouch'; rate = clamp(Math.hypot(wx, wz) / 1.1, .7, 1.9);
    } else if (man.part === 'steps') {               // the warning: one step, arms wide
      const k = man.time / (s.touched ? QUICKER : STEP); if (k < .5) { wx = dx / d * .9; wz = dz / d * .9; } clip = k < .45 ? 'shuffle' : 'crouch';
      person.opens = smooth(0, .5, k);
      if (k >= 1) { man.part = 'lunges'; man.time = 0; const ahead = .16, lx = player.x + player.vx * ahead - x, lz = player.z + player.vz * ahead - z, l = Math.hypot(lx, lz) || 1; man.dx = lx / l; man.dz = lz / l; sound.play('rustle', .35); }
    } else if (man.part === 'lunges') {
      wx = man.dx * RUNS * lerp(.86, 1.06, mood()); wz = man.dz * RUNS * lerp(.86, 1.06, mood()); clip = 'run'; rate = .9; fade = .10; person.opens = 1 + smooth(.10, .34, man.time);
      if (!s.touched && z + wz * dt > LINE - .2) { wz = Math.min(0, wz); } // nobody follows him home before he has touched somebody
      if (raids && d < CATCHES) { caught(man); return; }
      if (man.time > DASH) { man.part = 'missed'; man.time = 0; person.opens = 0; sound.play('lay', .4); }
    } else if (man.part === 'missed') { clip = man.time < .75 ? 'sinks' : 'rises'; rate = 1.1; wx = man.dx * Math.max(0, .5 - man.time) * 2.4; wz = man.dz * Math.max(0, .5 - man.time) * 2.4; if (man.time > MISSED) { man.part = 'guards'; man.time = 0; } }
    else if (man.part === 'holds') { clip = man.time < .5 ? 'shuffle' : 'stand'; person.opens = 2 * smooth(.5, .2, man.time); person.stoop = .34 * smooth(.5, 1, man.time); person.down = .25 * smooth(.5, 1, man.time); if (d < 1.35) { wx = -dx / d * 1.9; wz = -dz / d * 1.9; } if (s.part !== 'falls') { man.part = 'guards'; person.opens = person.stoop = person.down = 0; } }
    man.vx += (wx - man.vx) * (1 - Math.exp(-dt * (man.part === 'lunges' ? 16 : 7)));
    man.vz += (wz - man.vz) * (1 - Math.exp(-dt * (man.part === 'lunges' ? 16 : 7)));
    const face = man.part === 'lunges' || man.part === 'missed' ? [x + man.dx * 3, z + man.dz * 3] : [player.x, player.z];
    person.moves = { vx: man.vx, vz: man.vz, face, clip, rate, fade };
  }
  function attack(dt) {
    if (s.part !== 'raid' || !over()) return;
    if ((s.next -= dt) > 0 || men.some(man => man.part === 'steps' || man.part === 'lunges')) return;
    const free = men.filter(man => man.part === 'guards' && away(man) < 2.9);
    if (!free.length) return;
    const man = free[Math.random() * free.length | 0];
    man.part = 'steps'; man.time = 0;
    s.next = lerp(1.9, .95, mood()) * (s.touched ? .5 : 1);
  }

  const game = {
    men, tag, breathe, ended: null,
    get on() { return on; }, get state() { return s; }, LINE,
    get drum() { return on && s.part !== 'talks'; },
    // what the player's body does: he lies on the ground for a moment
    get low() { return on && s.part === 'falls' ? 1.12 * smooth(0, .22, s.time) * smooth(FALLS, FALLS - .8, s.time) : 0; },
    get still() { return on && (s.part === 'falls' || s.part === 'talks'); },
    // where his eyes go while he falls
    guide: { yaw: 0, pitch: 0, pull: 4.5, vx: 0, vz: 0 },
    get leads() { if (!on || s.part !== 'falls' || !s.looks) return null; const g = game.guide, k = smooth(.45, 0, s.time) * 3.1; g.yaw = s.looks[0]; g.pitch = s.looks[1] * smooth(FALLS, FALLS - .6, s.time); g.vx = s.thrown[0] * k; g.vz = s.thrown[1] * k; return g; },
    get roll() { return on && s.part === 'falls' ? .34 * smooth(0, .25, s.time) * smooth(FALLS, FALLS - .9, s.time) : 0; },
    show(yes) { holder.visible = yes; if (!yes) { for (const person of [one, two]) person.vanish(); } },
    places() { // everybody comes to the floor
      on = true;
      s = fresh();
      pebbles();
      game.show(true);
      everybody((person, name) => { const [a, far] = WATCH[name], x = cx + Math.sin(a) * far, z = cz + Math.cos(a) * far; people.holds(name, true); person.appear(x, ground(x, z), z, Math.atan2(cx - x, cz - z)); person.does(name === 'old_woman' ? 'sit' : 'stand'); });
      { const [a, far] = BOY, x = cx + Math.sin(a) * far, z = cz + Math.cos(a) * far; people.holds('village_child', true); boy.appear(x, ground(x, z), z, -Math.PI / 2); boy.does('stand'); }
      parrot.sitAt(...PERCH, -.9);
      people.holds('wrestler', true);
      men.forEach((man, k) => { const x = [0, -2.1, 2.1][k], z = [3.1, 3.3, 3.3][k]; Object.assign(man, { part: 'guards', time: 0, vx: 0, vz: 0 }); man.person.appear(x, ground(x, z), z, 0); man.person.does('stand'); man.person.moves = null; man.person.opens = 0; });
      player.stand(...HOME, W.floorAt(...HOME), 0, -.13);
    },
    begin(again = false) {
      game.places();
      s.wins = ctx.tour?.on ? SHORT : WINS;
      if (again) { s.part = 'ready'; return; }
      s.part = 'talks';
      bhima.face(player.x, player.z);
      later(1.2, () => { const long = director.sayNow('3c12'); bhima.talk(long); later(long + .4, () => { s.part = 'ready'; once('breath', phone ? 'Hold: one deep breath' : 'Hold E: one deep breath', 7); }); });
    },
    end() { if (!on) return; on = false; quiet(); breathe.done = 0; for (const man of men) { man.person.moves = null; man.person.opens = 0; } everybody(person => { person.claps = 0; }); boy.claps = 0; },
    rests() { game.end(); everybody((person, name) => people.holds(name, false)); people.holds('village_child', false); bhima.does('stand'); },
    update(dt) {
      player.pace = on && s.part === 'raid' ? HURRIES : 1;
      for (const person of [one, two]) person.update(dt, eye, ground);
      if (!on) return;
      s.time += dt;
      s.reach = Math.max(0, s.reach - dt);
      s.cheers = Math.max(0, s.cheers - dt);
      everybody(person => { if (person.doing !== 'walk') person.face(lerp(player.x, cx, .4), lerp(player.z, cz, .4)); person.claps = s.cheers > 0 ? 1 : 0; });
      if (s.part === 'raid') {
        s.left -= dt;
        hud.aim(clamp(1 - s.left / BREATH, 0, .995));
        const man = nearest();
        if (!s.touched && man && away(man) < BUMPS && man.part !== 'lunges') touches(man);
        if (s.touched && player.z > LINE + .05) point(true);
        else if (!over() && !s.touched && s.time > 2.5 && s.left < BREATH - 2.5) { quiet(); s.part = 'rests'; s.time = .6; } // he has changed his mind: nobody minds
        else if (s.left <= 0) { if (over()) { say1('0c04'); caught(null); } else { quiet(); s.part = 'rests'; s.time = 0; } }
      } else if (s.part === 'falls' && s.time > FALLS) point(false);
      else if (s.part === 'rests' && s.time > 1.4) { s.part = 'ready'; if (player.z < LINE + BEHIND) once('back', 'Back to your own side first', 5); }
      else if (s.part === 'over' && s.won === null && s.time > 1.3) {
        s.won = s.mine >= s.wins;
        for (const man of men) { man.person.moves = null; man.person.opens = 0; man.part = 'done'; man.person.does('stand'); man.person.face(player.x, player.z); }
        s.cheers = 4;
        if (s.won) { bhima.greets(2.4); later(3.2, () => game.ended?.(true)); }
        else later(.8, () => { boy.face(player.x, player.z); const long = director.sayNow('3c13'); boy.talk(long); later(long + .6, () => { bhima.does('flex', () => bhima.does('stand')); later(2.6, () => game.ended?.(false)); }); });
      }
      if (s.part !== 'over' && s.part !== 'talks') { attack(dt); for (const man of men) if (man.part !== 'done') goes(man, dt); } else if (s.part === 'talks') for (const man of men) man.person.face(player.x, player.z);
      if (s.reach > 0 && s.whom) { // his hand on a shoulder
        const { x, y, z } = s.whom.person.at, dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz) || 1;
        touch.right.reach(x - dx / d * .16, y + 1.30, z - dz / d * .16, [-dx / d, .1, -dz / d], [dx / d * .5, .8, dz / d * .5], .2);
      }
    },
    sift(camera) { for (const person of [one, two]) if (person.group.visible) person.simple(Math.hypot(person.at.x - camera.position.x, person.at.z - camera.position.z) > 14); },
    leave() { one.leave(); two.leave(); },
  };
  game.show(false);
  return game;
}
