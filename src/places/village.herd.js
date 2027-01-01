// The night the elephants come: five of them in the millet, a small one in front, and men with torches. They do not want the grain. He asks them to come with him,
// and if he walks slowly they do, along the edge of the field and down to the one deep pool that the river still has.
//   "?scene=visitors" begins in the night
//   state.part: wakes | torch | field | meets | asks | leads | drinks | over
import * as THREE from 'three';
import * as W from './village.world.js';
import { createElephant } from '../creatures.js';
import { createCallers } from '../callers.js';
import { loadShape, unloadModel } from '../models.js';
import { makeJet } from '../engine/effects.js';
import { doDeed, hasDone, voicesOf } from '../story.js';
import { clamp, lerp, smooth } from '../world.js';

// shape: where its joints are, in metres on the model at the size of the small one; see createElephant
const SMALL = { name: 'elephant', how: { turn: .785, bright: .52, metal: 0 }, shape: { mid: -.035, fore: .21, hind: -.55, hip: .62, belly: .46, knee: .24, swing: .34, pace: .82, trunk: [.025, .66, .74, .64], ear: .20, neck: .40, mud: [[.235, .80, -.16], [-.03, 1.13, .60], [.13, .92, -.60], [-.03, 1.23, -.10], [-.30, .80, -.14]] } };
const GROWN = { name: 'elephant_adult', how: { bright: .33, metal: 0 }, shape: { mid: 0, fore: .385, hind: -.41, hip: .62, belly: .43, knee: .22, swing: .36, pace: .70, trunk: [0, .74, .95, .70], chin: [.77, .84], ear: .18, ears: [.58, .64, .72, .78, .76, .86], neck: .50, split: 0, rump: -.68, tail: [-.64, -.74], round: 1.0, mud: [[.28, .80, -.10], [0, 1.05, .90], [.30, .95, -.35], [0, 1.20, .10], [-.30, .85, -.14]] } };
export const HERD_MODELS = [...new Set([SMALL.name, GROWN.name])];
export const HERD_LINES = ['3d01', '3d02', '3d03', '3d22', '3d20'];
export const HERD_SOUNDS = ['millet_cracks', 'rumble', 'trumpet', 'trumpet_deep', 'spray', 'splash', 'herd_drinks', 'giant_step', 'rustle', 'fire', 'light', ...voicesOf(HERD_LINES)];

const HERD = [ // the small one first, then her mother; x, z, where it looks, size, and how far behind him it walks
  { at: [4.5, 15.6], turn: 2.6, size: 1.14, gap: 3.1, loud: .6 }, { at: [5.9, 18.9], turn: 2.2, size: 2.0, gap: 7.4, loud: 1 },
  { at: [10.2, 16.2], turn: -2.4, size: 1.86, gap: 12.2, loud: .9 }, { at: [10.8, 20.8], turn: 1.2, size: 2.14, gap: 17.2, loud: 1.1 }, { at: [14.6, 18.0], turn: -.9, size: 1.76, gap: 21.8, loud: .85 },
];
const EDGE = [2.7, 11.9];                       // where the millet begins and the men stand
const MEN = { headman: [1.1, 10.9], wrestler: [5.6, 10.7], cartman: [8.6, 10.4], village_woman: [-1.4, 11.0] };
const ROUTE = [[6.0, 10.4], [12.6, 10.3], [17.2, 9.0], [19.6, 5.6], [22.4, 1.5], [23.4, -5.5], [23.7, -11.5], [23.8, -17.2]]; // the way that the help shows him: along the field, past the granary, down to the river
const POOL = [23.8, -17.2], DRINKS = [[-15.6, 1.50], [-18.9, 1.62], [-12.3, 1.58], [-8.9, 1.70], [-5.6, 1.55]]; // for each: z, and how far from the middle of the water, in halves of its width
const SCARES = 2.75, WAITS = 13, BACK = 6.5, CALM = 4.0; // metres a second that are too fast; they do not follow if he is so far away; metres they go back; seconds until they trust him again
const WHERE = { wakes: 'It is the middle of the night. Something very large is breaking through the millet.', torch: 'Gopal is holding out a torch.', field: 'There are elephants in the millet. Everybody is standing at the edge of the field.', meets: 'I know that small one.', asks: 'They are thirsty. I could ask them to come with me.', leads: 'They are following me to the deep pool, past the bend of the river. Slowly.', drinks: 'They are drinking.' };

export async function createHerd(ctx, { root, people, director, touch, names, millet, torches, blocks }) {
  const { engine, player, things, sound, hud, phone } = ctx, { camera } = engine, eye = camera.position, { later } = director, drops = ctx.pipeline.look.drops, ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z);
  const shapes = await Promise.all(HERD.map((_, i) => loadShape((i ? GROWN : SMALL).name, (i ? GROWN : SMALL).how)));
  const herd = HERD.map((h, i) => ({ ...h, i, beast: createElephant(engine, { stand: shapes[i], shape: (i ? GROWN : SMALL).shape, sound, size: h.size }), block: [0, -99, 0], brow: [0, -99, 0], goes: 0, feet: 0 })), [calf, mother] = herd, jet = makeJet(engine);
  for (const h of herd) { root.add(h.beast.group); blocks.push(h.block); if (h.i) blocks.push(h.brow); } // a grown one is long: nobody walks through her head either
  root.add(jet.dots);
  const { headman } = people;
  let s;
  const fresh = () => ({ part: '', time: 0, has: false, still: 0, scares: 0, scared: 0, crumbs: [], length: 0, lowered: 0, looked: false, asked: false, wet: 0, breaks: 2, rumbles: 7, told: new Set(), tale: {}, waits: 0, clean: false });
  s = fresh();
  const go = part => { s.part = part; s.time = 0; }, once = (id, text, seconds = 7) => { if (s.told.has(id)) return; s.told.add(id); hud.hint(text, seconds); }, near = ([x, z]) => Math.hypot(x - player.x, z - player.z), side = (x, z) => clamp(.9 * ((x - player.x) * Math.cos(player.yaw) - (z - player.z) * Math.sin(player.yaw)) / (near([x, z]) || 1), -.85, .85);
  const callers = createCallers(ctx, root, { floorAt: W.floorAt, quiet: () => director.quiet && !director.expecting && !things.working });
  const small = callers.add({ sound: 'trumpet', loud: 1.25, at: () => calf.beast.at, up: .8, tall: 1.3, leaves: false, here: () => s.part === 'field' && !s.looked, keeps: () => false, left: () => false, shows() { calf.beast.flap(); calf.beast.rejoice(1.2); } });

  // ---------- the torch ----------
  const take = things.add({ at: [0, 0, 0], size: .3, mark: null, word: 'Take the torch', icon: 'hand', first: () => true, ready() { const p = torches.list[1].tip; take.at[0] = headman.at.x; take.at[1] = headman.at.y + 1.2; take.at[2] = headman.at.z; return s.part === 'torch' && p.y > -9; }, use() { s.has = true; torches.hide(1); headman.holding = null; sound.play('light', .35); hud.buzz(); go('field'); headman.walk([MEN.headman], () => headman.face(...calf.at), { fast: 2.2 }); } });
  const way = new THREE.Vector3(), held = new THREE.Vector3();
  function carries(dt) { // in his right hand, before him; while they follow he holds it low
    if (!s.has) return;
    s.lowered += ((s.part === 'leads' || s.part === 'drinks' ? 1 : 0) - s.lowered) * (1 - Math.exp(-dt * 2));
    const c = Math.cos(player.yaw), n = Math.sin(player.yaw), low = s.lowered, bob = .010 * Math.sin(player.stride * Math.PI), x = .34 - .02 * low, up = -.40 - .06 * low, ahead = .56;
    held.set(eye.x + c * x - n * ahead, eye.y + up + bob + .05 * player.pitch, eye.z - n * x - c * ahead);
    way.set(c * .10 - n * lerp(.30, .85, low), lerp(1, .55, low), -n * .10 - c * lerp(.30, .85, low));
    torches.put(0, held, way, .78);
    way.normalize();
    touch.right.reach(held.x + c * .022, held.y, held.z - n * .022, [c, 0, -n], [-n * .55 - c * .35 + way.x * .1, .30, -c * .55 + n * .35 + way.z * .1], 1.5, 1.2);
  }

  // ---------- how they follow ----------
  // He leaves crumbs behind him, and every elephant walks along them at its own distance
  function crumbles() {
    const last = s.crumbs.at(-1), d = last ? Math.hypot(player.x - last[0], player.z - last[1]) : 9;
    if (d > .45) { s.length += last ? d : 0; s.crumbs.push([player.x, player.z, s.length]); }
  }
  function spot(along, out) { // the point of his way that lies so many metres from its beginning
    const c = s.crumbs;
    let i = c.length - 1;
    while (i > 0 && c[i - 1][2] > along) i--;
    const b = c[i], a = c[Math.max(0, i - 1)], k = b[2] > a[2] ? clamp((along - a[2]) / (b[2] - a[2])) : 1;
    out[0] = lerp(a[0], b[0], k); out[1] = lerp(a[1], b[1], k);
    return out;
  }
  const to = [0, 0];
  function follows(dt) {
    crumbles();
    const speed = Math.hypot(player.vx, player.vz);
    if (s.part === 'leads' && s.scared <= 0 && (speed > SCARES || player.inAir) && near([mother.beast.at.x, mother.beast.at.z]) < 15 && s.time > 2) scares();
    s.scared = Math.max(0, s.scared - dt * (speed > SCARES ? 0 : 1));
    for (const h of herd) {
      const { beast } = h, wants = s.length - h.gap - (s.scared > 0 ? BACK : 0), lead = h.i ? herd[h.i - 1].goes - (HERD[h.i].gap - HERD[h.i - 1].gap) * .82 : 1e9; // nobody overtakes
      const goal = Math.min(wants, lead), off = goal - h.goes, pace = clamp(Math.abs(off) * .7, 0, s.scared > 0 ? 1.7 : 1.55);
      if (near([beast.at.x, beast.at.z]) > WAITS + h.gap && s.scared <= 0) { beast.halts(); continue; }
      if (Math.abs(off) < .35) { if (h.goes < s.length - h.gap - .6 || speed < .3) beast.halts(); continue; }
      h.goes += clamp(off, -pace * dt, pace * dt);
      spot(h.goes + Math.sign(off) * .7, to);
      beast.runTo(to[0], to[1], Math.max(.35, pace * clamp(Math.hypot(to[0] - beast.at.x, to[1] - beast.at.z) / .7, .5, 1.25)));
    }
  }
  function scares() {
    s.scared = CALM; s.scares++;
    sound.play('trumpet_deep', .55, 0, undefined, undefined, side(mother.beast.at.x, mother.beast.at.z));
    for (const h of herd) { h.beast.flap(); h.beast.fears = 1; }
    later(CALM + .5, () => { for (const h of herd) h.beast.fears = 0; });
    if (s.scares < 3) once('slow' + s.scares, s.scares === 1 ? 'They are afraid of anybody who runs' : 'Slowly. They will come', 6);
  }
  // heavy feet, and plants that break
  function steps(dt) {
    herd.forEach(h => {
      const { beast } = h, p = beast.at, on = beast.group.visible;
      const back = h.i ? -.22 * h.size : 0;
      h.block[0] = p.x + Math.sin(beast.turn) * back; h.block[1] = p.z + Math.cos(beast.turn) * back; h.block[2] = on ? .52 * h.size : 0;
      h.brow[0] = p.x + Math.sin(beast.turn) * .60 * h.size; h.brow[1] = p.z + Math.cos(beast.turn) * .60 * h.size; h.brow[2] = on && h.i ? .40 * h.size : 0;
      if (!on) return;
      millet.trail.walks(p.x, p.z, engine.U.uLit.value.z, 'elephant ' + h.i, .55 + .38 * h.size);
      if (beast.speed > .25 && (h.feet += dt * beast.speed / (.42 * h.size)) > 1) { h.feet = 0; const d = near([p.x, p.z]); if (d < 15 && h.i) sound.play('giant_step', .16 * h.loud / (1 + (d / 6) ** 1.5), 0, undefined, undefined, side(p.x, p.z)); }
    });
    const close = herd.filter(h => h.beast.group.visible).sort((a, b) => near([a.beast.at.x, a.beast.at.z]) - near([b.beast.at.x, b.beast.at.z]));
    for (let i = 0; i < 3; i++) { const h = close[i]; if (h) millet.parts[i + 1].set(h.beast.at.x, h.beast.at.z, 1.0 + .75 * h.size, 1); else millet.parts[i + 1].set(0, 0, .6, 0); }
  }
  function noises(dt) {
    if (s.part === 'wakes' || s.part === 'torch' || s.part === 'field') { if ((s.breaks -= dt) < 0) { s.breaks = 4.5 + 4 * Math.random(); sound.play('millet_cracks', clamp(.75 - near(EDGE) * .018, .2, .75), 0, undefined, undefined, side(8, 18)); } }
    if ((s.rumbles -= dt) < 0) { s.rumbles = 9 + 7 * Math.random(); const h = herd[1 + (Math.random() * 4 | 0)], d = near([h.beast.at.x, h.beast.at.z]); if (d < 24 && director.quiet) sound.play('rumble', .5 / (1 + d / 14), 0, undefined, undefined, side(h.beast.at.x, h.beast.at.z)); }
  }

  // ---------- what happens ----------
  function says(person, id) { const long = director.sayNow(id); person?.talk(long); return long; }
  function runs() { // everybody is up at once
    headman.speech = 'talk';
    headman.walk([[-6.6, 5.0], [-8.0, 4.75]], () => { headman.face(player.x, player.z); go('torch'); }, { fast: 2.6 });
    later(.6, () => says(headman, '3d01'));
  }
  function meets() {
    go('meets');
    s.looked = true;
    small.met();
    people.holds('headman', true);
    calf.beast.walk([[3.6, 13.9]], () => {}, 1.15);
    const clean = s.clean;
    later(clean ? 2.0 : 2.3, () => {
      if (clean) calf.beast.spray(() => {
        calf.beast.trunkTip(jet.from); jet.to.set(eye.x, eye.y - .05, eye.z);
        jet.start({ seconds: .8, air: .42, arc: .35, spread: .2, size: 1.3 });
        later(.38, () => { s.wet = 1; sound.play('splash', .5); hud.buzz(20); player.shake = Math.max(player.shake, .5); });
      }); else { calf.beast.flap(); calf.beast.walk([[5.0, 16.4], [7.6, 20.4]], null, 1.2); } // behind her mother
    });
    later(clean ? 3.9 : 4.4, () => { const long = says(null, '3d02'); later(long + .9, () => { const l = says(null, '3d03'); headman.face(player.x, player.z); later(l + .6, () => { headman.nod(); for (const i of [2, 3, 4]) s['low' + i] = true; go('asks'); hud.setVoice('Ask'); }); }); });
  }
  function asks() {
    s.asked = true;
    hud.openVoice(false);
    const long = says(null, '3d22');
    later(long + .5, () => {
      sound.play('rumble', .5, 0, undefined, undefined, side(mother.beast.at.x, mother.beast.at.z));
      s.crumbs = [[13.0, 20.6, 0], [9.2, 18.4, 0], [6.0, 16.2, 0], [4.2, 13.6, 0]]; s.length = 0;
      for (let i = 1; i < s.crumbs.length; i++) s.length = s.crumbs[i][2] = s.length + Math.hypot(s.crumbs[i][0] - s.crumbs[i - 1][0], s.crumbs[i][1] - s.crumbs[i - 1][1]);
      herd.forEach((h, i) => { h.goes = [s.length - 1.5, s.length - 5, s.length - 8, s.length - 10.5, s.length - 12.2][i]; h.beast.mood = ''; });
      hud.setVoice('Bow');
      for (const [name, back] of [['wrestler', [5.4, 8.0]], ['cartman', [7.6, 9.0]], ['headman', [.4, 9.6]]]) people[name].walk([back], () => people[name].face(9, 14), { fast: 1.1 }); // they make room
      go('leads');
      once('lead', 'Walk slowly. They come after you', 8);
    });
  }
  function arrives() {
    go('drinks');
    doDeed('elephantClean');
    if (!s.scares) doDeed('herdLed');
    herd.forEach((h, i) => {
      const [z, far] = DRINKS[i], x = W.riverX(z) - W.riverHalf(z) * far - .15 * h.size, { at } = h.beast;
      later(.4 + i * 1.3, () => h.beast.walk([...at.z > z + 4 ? [[26.1, lerp(at.z, z, .35)]] : [], [x - .9, lerp(at.z, z, .82)], [x - .3, z], [x, z + .03]], () => { h.beast.mood = 'drinks'; h.there = true; sound.play('splash', .35, 0, undefined, undefined, side(x, z)); }, 1.55));
    });
    later(15, () => { if (calf.there) { calf.beast.mood = ''; calf.beast.walk([[player.x + (calf.beast.at.x - player.x) * .35, player.z + (calf.beast.at.z - player.z) * .35]], () => calf.beast.rejoice(3), .8); } }); // she comes back to him once more
    later(24, over);
  }
  function over() { go('over'); api.ended?.(); }

  const api = {
    herd, jet, take, callers, ended: null,
    get state() { return s; }, get on() { return !!s.part; },
    get has() { return s.has; },
    get talks() { return s.part === 'meets' || s.part === 'asks' || s.part === 'torch' || s.part === 'wakes' || s.part === 'leads' || s.part === 'drinks'; },
    get pool() { return POOL; },
    get goal() {
      if (s.part === 'field') return { mark: [EDGE[0], ground(...EDGE) + 1.2, EDGE[1]], near: 3.5 };
      if (s.part !== 'leads') return null;
      let i = ROUTE.length - 1;
      for (let k = 0, best = 1e9; k < ROUTE.length; k++) { const d = near(ROUTE[k]); if (d < best) { best = d; i = k; } }
      if (near(ROUTE[i]) < 4.5) i = Math.min(ROUTE.length - 1, i + 1);
      const [x, z] = ROUTE[i]; return { mark: [x, W.floorAt(x, z) + 1.1, z], near: 2 };
    },
    route: ROUTE,
    where: () => WHERE[s.part] ?? '', mutter: () => s.part === 'leads' ? '3d20' : null,
    begin() {
      s = fresh();
      s.clean = hasDone('elephantClean');
      go('wakes');
      herd.forEach(h => { const { beast } = h; beast.appear(h.at[0], ground(...h.at), h.at[1], h.turn); beast.mood = 'eats'; beast.fears = 0; h.there = false; h.goes = 0; });
      if (s.clean) calf.beast.mud.fill(0); else calf.beast.mud.fill(1);
      for (const h of herd.slice(1)) h.beast.mud.fill(0);
      for (const name in MEN) { const [x, z] = MEN[name]; people.holds(name, true); if (name !== 'headman') { people[name].appear(x, ground(x, z), z, Math.atan2(calf.at[0] - x, calf.at[1] - z)); people[name].does('stand'); people[name].face(...calf.at); } }
      headman.appear(-3.2, ground(-3.2, 5.0), 5.0, -1.5);
      callers.begin?.();
      later(1.0, () => sound.play('trumpet_deep', .5, 0, undefined, undefined, .5));
      later(2.2, () => runs());
    },
    hide() { if (!s.part) return; s = fresh(); torches.clear(); drops.value = 0; jet.stop(); for (const h of herd) { h.beast.vanish(); h.block[2] = h.brow[2] = 0; } for (let i = 1; i < 4; i++) millet.parts[i].set(0, 0, .6, 0); for (const name in MEN) people[name].holding = null; },
    press() {
      if (s.part !== 'asks' || s.asked) return s.part === 'asks' || s.part === 'meets';
      asks();
      return true;
    },
    update(dt) {
      if (!s.part) return;
      s.time += dt;
      carries(dt);
      // the men's torches
      ['headman', 'wrestler', 'cartman', 'village_woman'].forEach((name, k) => { const i = k + 1; if (i === 1 && s.has) { torches.hide(1); return; } torches.inHand(i, people[name], 1, { high: s['low' + i] ? -.22 : .06 }); });
      if (s.part === 'field' && near(EDGE) < 4.2) meets();
      if (s.part === 'asks' && !s.asked) { hud.openVoice(true); if (s.time > 3.5) once('ask', phone ? 'Tap Ask' : 'Q to ask', 7); }
      if (s.part === 'leads') { follows(dt); if (near(POOL) < 4.6 && near([calf.beast.at.x, calf.beast.at.z]) < 9) arrives(); }
      if (s.part === 'drinks') { const there = herd.filter(h => h.there).length; sound.near('herd_drinks', .42 * there / 5, .5 * Math.cos(player.yaw)); } else sound.near('herd_drinks', 0, 0);
      for (const h of herd) h.beast.update(dt, eye, ground);
      steps(dt);
      noises(dt);
      jet.update(dt);
      callers.update(dt, { going: false });
      s.wet = Math.max(0, s.wet - dt / 5);
      drops.value = s.wet;
    },
    idle(dt) { for (const h of herd) h.beast.update(dt, eye, ground); },
    light(height) { jet.pixels.value = height; },
    leave() { drops.value = 0; for (const name of HERD_MODELS) unloadModel(name); },
  };
  return api;
}
