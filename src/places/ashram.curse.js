// The second day: the yard is clean, except under the banyan. Whoever he wakes there curses him: until the sun has left the sky he can
// only speak in rhyme. He needs flour, the cow gets out, he has to say sorry, and dinner is burning.
//   steps, in this order:  leaves  wakes  |  flour  brings  loose  comes  sorry  dinner  |  dusk
//   "?scene=ashram&at=second" begins there, "&at=flour" after the curse
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { doDeed } from '../story.js';
import { LINES } from '../lines.js';
import { dress } from '../engine/materials.js';
import { createProps } from '../props.js';
import { createPerson } from '../people.js';
import { unloadModel } from '../models.js';

export const CURSE_MODELS = ['sage_grumpy'];
export const CURSE_SOUNDS = ['glow', 'gust', 'croak', 'rhyme'];
export const CURSE_LINES = ['2c06', '2c07', '2c08', '2c09a', '2c09b', '2c09c', '2c10a', '2c10b', '2c10c', '2c11a', '2c11b', '2c11c', '2c12', '2c13', '2c27', '2c28', '2c29', '2c30'];
const GRUMPY = { name: 'sage_grumpy', tall: 1.6, feet: { walk: 1.0 }, bright: .80, moss: true, lids: { at: [[-.0325, 1.388, .128], [.0325, 1.388, .128]], wide: .0165, high: .0070 }, cloth: [{ low: .22, high: .80, from: -.26, to: .26 }] };
const [rx, rz] = W.ROOT, TO_YARD = Math.atan2(1.6 - rx, 1.4 - rz);
const KEEPS = 3.3;                  // metres around the foot of the banyan where the leaves still lie
const TOUCHES = 1.80, LONG = 1.1;   // how near the broom has to come, and for how many seconds
const FALLS = 9;                    // leaves that are always on their way down from the crown
const BOWL = [6.02, 1.42], NANDAN_AT = [8.55, -.15], STORE = [9.95, -1.95]; // the empty bowl by the fire; where Nandan stands; the door behind which the flour is
const HOME = [W.COW[0], W.COW[1]], OUT = [[-8.6, 6.6], [-4.4, 6.2], [.4, 6.6], [3.0, 8.4]], BACK = [[.6, 6.8], [-4.4, 6.4], [-8.0, 6.0], [-10.0, 3.0], HOME]; // the cow's way out to the mango tree, and home
// What he says, and its three endings; the first is the sensible one. order: how they are offered
const ASKS = {
  flour: { ask: 'I need some flour...', ids: ['2c09a', '2c09b', '2c09c'], order: [1, 0, 2] },
  loose: { ask: 'The cow is loose!', ids: ['2c10a', '2c10b', '2c10c'], order: [2, 1, 0] },
  sorry: { ask: 'I swept your toes.', ids: ['2c11a', '2c11b', '2c11c'], order: [0, 2, 1] },
};
const ending = (id, ask) => { const t = LINES[id].text.slice(ask.replace('...', '').length).replace(/^[,.\s]+/, ''); return t[0].toLowerCase() === 'i' ? t : t[0].toLowerCase() + t.slice(1); };

export async function createCurse(ctx, o) {
  const { engine, player, things, sound, hud, input, phone } = ctx, { root, tex, nandan, sage, parrot, work, friends, wood, sweeping, director, blocks, sky } = o, { later } = director, ground = W.groundH;
  const grumpy = await createPerson(engine, GRUMPY);
  root.add(grumpy.group);
  // a shallow wooden bowl, turned on a lathe
  const wooden = new THREE.Mesh(new THREE.LatheGeometry([[0, .012], [.10, .010], [.185, .055], [.222, .125], [.236, .128], [.232, .108], [.190, .032], [.10, -.004], [0, -.004]].map(([x, y]) => new THREE.Vector2(x, y + .006)), 36), new THREE.MeshStandardMaterial({ color: new THREE.Color(.20, .105, .050), roughness: .72, metalness: 0, side: THREE.DoubleSide }));
  const { body } = createProps({ engine, root }), bowl = body(wooden, .30), flour = work.liquid(.17, [.92, .86, .74], .85);

  // leaves that come down from the crown, one after the other
  const quad = new THREE.PlaneGeometry(1, 1, 1, 2), drops = new THREE.InstancedMesh(quad, new THREE.MeshStandardMaterial({ map: null, color: new THREE.Color(.42, .27, .09), roughness: .8, metalness: 0, side: THREE.DoubleSide }), FALLS);
  { const material = dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near: true, fallen: true, loose: true }); drops.material.dispose(); drops.material = material; const uv = quad.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .53 + .19 * uv.getX(i), .03 + .19 * uv.getY(i)); quad.setAttribute('uv2x', uv.clone()); quad.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(uv.count), 1)); }
  drops.frustumCulled = false; drops.visible = false; drops.renderOrder = 3;
  root.add(drops);
  const way = Array.from({ length: FALLS }, (_, i) => ({ t: i / FALLS, x: 0, z: 0, a: 0 })), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3();
  const anew = w => { const a = Math.random() * 6.28, r = .5 + 2.2 * Math.random(); w.t = 0; w.x = rx + .3 + Math.cos(a) * r; w.z = rz + .4 + Math.sin(a) * r; w.a = Math.random() * 6; };
  way.forEach(w => { const t = w.t; anew(w); w.t = t; });

  let c;
  const fresh = () => ({ tale: {}, step: '', touch: 0, sensible: 0, asking: false, moss: 1, full: 0, look: 0, at: null, smokes: 0 });
  const S = () => o.state();
  const lookAt = (x, y, z, seconds) => { c.at = [x, y, z]; c.look = seconds; };

  // ---------- the morning under the banyan ----------
  function leaves() {
    c.step = 'leaves';
    sweeping.tidy((x, z) => Math.hypot(x - rx - .4, z - rz - .4) < KEEPS);
    seat(1);
    drops.visible = true;
    o.stand(-.6, 2.4, rx, .5, rz);
    o.takesBroom();
  }
  function seat(moss) { // he sits there and does not seem to be anybody
    grumpy.appear(rx, ground(rx, rz), rz, TO_YARD);
    grumpy.face(1.6, 1.4);
    grumpy.does('sit');
    grumpy.sleeps = true;
    grumpy.watch(false);
    grumpy.moss = c.moss = moss;
    o.showsRoot(false);
  }
  function wakes() {
    c.step = 'wakes';
    sound.play('rustle', .8);
    hud.buzz(40);
    lookAt(rx, ground(rx, rz) + .92, rz, 13);
    later(.5, () => { grumpy.sleeps = false; grumpy.watch(true); c.wakes = true; });
    later(1.5, () => {
      const l = o.speaks(grumpy, '2c06', 'talk');
      later(l * .55, () => { grumpy.does('stand'); });
      later(l + .7, () => {
        const k = o.speaks(grumpy, '2c07', 'scold');
        c.look = Math.max(c.look, k + 2);
        later(k * .82, () => { sound.play('gust', .6); sound.play('glow', .5); engine.U.uPuff.value.set(player.x, player.z, 1, .10); c.puff = 1; hud.buzz(60); });
        later(k + 1.1, () => { const j = o.say('2c08'); later(1.6, () => { grumpy.does('sit'); }); later(3.4, () => { grumpy.watch(false); grumpy.sleeps = true; }); later(j + 1.4, () => ctx.wipe(() => kitchen())); });
      });
    });
  }

  // ---------- the flour ----------
  function kitchen() {
    c.step = 'flour';
    ctx.safe('flour');
    drops.visible = false;
    if (!grumpy.group.visible) seat(0);
    c.moss = grumpy.moss = 0;
    o.laysBroom();
    o.stand(5.35, 2.35, BOWL[0], .3, BOWL[1]);
    o.put(nandan, NANDAN_AT, [6.2, 1.6]);
    nandan.watch(true);
    bowl.put(BOWL[0], ground(...BOWL), BOWL[1], .6);
    c.full = 0;
    friends.arrange();
    later(3.5, () => { c.tune = sound.play('rhyme', .34); }); // the day that cannot stop rhyming has its own tune
  }
  function answered(kind, i) {
    const { ids, order } = ASKS[kind], id = ids[order[i]], good = order[i] === 0, l = o.say(id);
    c.asking = false;
    c.answered = kind; // each question comes only once, also while he is still speaking
    if (good) c.sensible++;
    later(l + .2, () => AFTER[kind](good));
  }
  // a place beside something, on the side where the player is not
  function free([x, z], r) {
    let best = null, most = -1;
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, d = Math.min(Math.hypot(px - player.x, pz - player.z), 2.5) + (Math.hypot(px - W.HEARTH[0], pz - W.HEARTH[1]) < .9 ? -5 : 0) - .12 * Math.hypot(px - nandan.at.x, pz - nandan.at.z); if (d > most || !best) { most = d; best = [px, pz]; } }
    return best;
  }
  // Nandan goes there; people wait when the player stands in their way, so after some seconds it goes on from wherever he is
  function arrives(points, fast, most, then) {
    let there = false;
    const go = () => { if (there) return; there = true; then(); };
    nandan.walk(points, go, { fast });
    later(most, () => { if (!there) { nandan.stops(); go(); } });
  }
  const AFTER = {
    flour(good) {
      c.step = 'brings';
      // whoever answers nonsense gets his flour too, only later
      if (!good) { nandan.does('listen'); later(2.2, () => sound.play('croak', .0)); }
      later(good ? .1 : 4.2, () => { nandan.does('stand'); nandan.nod(); later(1.2, () => nandan.walk([STORE], () => later(.9, () => { arrives([...(player.z < .9 ? [[8.6, 1.6]] : []), free(BOWL, .92)], 1.35, 6, () => { nandan.face(...BOWL); nandan.does('pick'); later(1.3, () => { c.fills = true; sound.play('lay', .5); }); later(3.0, () => { nandan.does('stand'); later(.6, gone); }); }); }), { fast: 1.35 })); });
    },
    loose(good) {
      c.step = 'comes';
      const { cow } = work;
      if (!good) nandan.does('listen');
      later(good ? .1 : 4.0, () => { nandan.does('stand'); arrives([free([cow.at.x, cow.at.z], 1.6)], 2.0, 11, () => {
        nandan.face(cow.at.x, cow.at.z);
        later(.9, () => { sound.play('moo', .5); nandan.walk(BACK.slice(0, 3).map(([x, z]) => [x, z - 1.0]).concat([[-8.4, 4.6]]), () => nandan.face(...HOME), { fast: .95 }); later(1.1, () => cow.walk(BACK, W.floorAt, () => cow.stand(HOME[0], ground(...HOME), HOME[1], 0), .85)); });
        later(4.5, () => { c.step = 'sorry'; });
      }); });
    },
    sorry(good) {
      c.step = 'forgives';
      grumpy.sleeps = false;
      grumpy.watch(true);
      lookAt(rx, ground(rx, rz) + .95, rz, 5);
      later(1.6, () => { if (good) grumpy.nod(); else { grumpy.does('stand'); later(1.5, () => grumpy.does('refuse')); } });
      later(good ? 3.6 : 7.0, () => { grumpy.does('sit'); later(1.8, () => { grumpy.sleeps = true; grumpy.watch(false); }); later(.8, dinner); });
    },
  };
  // the flour is there, and the cow is not
  function gone() {
    const { cow } = work;
    c.step = 'loose';
    sound.play('moo', .9);
    cow.walk(OUT, W.floorAt, () => cow.rests('idle'), 1.15);
    lookAt(cow.at.x, ground(...HOME) + .9, cow.at.z, 2.6);
    c.follows = true;
  }

  // ---------- dinner ----------
  function dinner() {
    c.step = 'dinner';
    c.smokes = 1;
    work.burns();
    sound.play('hiss', .9);
    parrot.flyTo(...o.RIM, 1.2, () => { parrot.chatter(2.7); o.say('2c12'); });
    lookAt(W.HEARTH[0], ground(...W.HEARTH) + .9, W.HEARTH[1], 2.4);
  }
  function saved() { // he has pulled it off the fire, and the sun goes down
    c.step = 'dusk';
    c.smokes = 0;
    hush(1.5);
    work.start('');
    later(1.8, () => ctx.wipe(() => {
      Object.assign(sky, { clear: 1, dusk: .82, cut: true });
      o.stand(1.6, 5.4, -9, 2.6, -2.4);
      later(2.0, () => { const l = o.say('2c13'); later(l * .32, () => sound.play('glow', .4)); later(l + 1.6, () => { if (c.sensible === 3) doDeed('spokeInRhyme'); ctx.wipe(() => { leave(); o.next(); }); }); });
    }));
  }
  function hush(seconds) { c?.tune?.volume?.gain.setTargetAtTime(0, sound.context.currentTime, seconds / 3); if (c) c.tune = null; }
  function leave() { hush(.3); drops.visible = false; bowl.hide(); flour.hide(); if (c) { c.step = ''; c.look = 0; } }

  // ---------- the button ----------
  const looksAt = (x, z, most) => o.looksAt(x, z, most);
  function word() {
    if (c.asking || c.answered === c.step) return null;
    if (c.step === 'flour' && looksAt(nandan.at.x, nandan.at.z, 4.6)) return 'Ask';
    if (c.step === 'loose' && looksAt(work.cow.at.x, work.cow.at.z, 5)) return 'Ask';
    if (c.step === 'sorry' && looksAt(rx, rz, 4)) return 'Bow';
    return null;
  }
  function command() { // true: this was for him
    const kind = { flour: 'flour', loose: 'loose', sorry: 'sorry' }[c.step];
    if (!kind || !word()) return false;
    c.asking = true;
    if (kind === 'sorry') player.bow();
    if (kind === 'loose') work.cow.watch(true);
    later(kind === 'sorry' ? 1.5 : .1, () => {
      const { ask, ids, order } = ASKS[kind];
      input.showMouse = true;
      input.freeMouse();
      input.release();
      hud.ask(ask, order.map(i => ending(ids[i], ask)), i => { input.showMouse = false; input.hideMouse(); hud.buzz(); answered(kind, i); });
    });
    return true;
  }

  const goal = { mark: [0, 0, 0], near: 0 }, at = (x, y, z, near) => { goal.mark[0] = x; goal.mark[1] = y; goal.mark[2] = z; goal.near = near; return goal; };
  const looks = { yaw: 0, pitch: 0, pull: 1.8 };
  const curse = {
    grumpy, get state() { return c; },
    MUTTERS: { leaves: '2c27', flour: '2c28', loose: '2c29', sorry: '2c30' },
    WHERE: { wakes: 'I swept leaves onto somebody\'s feet. He is not pleased.', brings: 'I asked for flour. I must speak in rhyme until sunset.', comes: 'Nandan is bringing the cow back.', forgives: 'I said sorry, as well as one can in rhyme.', dinner: 'Dinner is burning. I must get to the pot.', dusk: 'The sun is going down. I hardly dare to speak.' },
    arrange() { c = fresh(); grumpy.vanish(); o.showsRoot(true); leave(); },
    begin(where) { c = fresh(); if (where === 'flour') { seat(0); kitchen(); } else leaves(); },
    leave() { if (c) leave(); CURSE_MODELS.forEach(unloadModel); },
    get runs() { return !!c?.step; },
    get asking() { return !!c?.asking; },
    get busy() { return ['wakes', 'brings', 'comes', 'forgives', 'dusk'].includes(c.step) || c.asking; },
    word, command, saved,
    goal() {
      if (c.step === 'leaves') return at(rx + .5, ground(rx, rz) + 1.1, rz + .4, 3.0);
      if (c.step === 'flour') return at(nandan.at.x, nandan.at.y + 1.9, nandan.at.z, 4.2);
      if (c.step === 'loose') return at(work.cow.at.x, work.cow.at.y + 1.9, work.cow.at.z, 4.2);
      if (c.step === 'sorry') return at(rx + .5, ground(rx, rz) + 1.3, rz + .4, 3.6);
      if (c.step === 'dinner') return work.goal();
      return null;
    },
    guide() {
      if (!(c.look > 0) || input.looking || Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .003) return null;
      if (c.step === 'loose') { c.at[0] = work.cow.at.x; c.at[2] = work.cow.at.z; }
      const [x, y, z] = c.at;
      return Object.assign(looks, { yaw: Math.atan2(player.x - x, player.z - z), pitch: Math.atan2(y - engine.camera.position.y, Math.hypot(x - player.x, z - player.z)) });
    },
    update(dt, eye) {
      grumpy.update(dt, eye, W.floorAt);
      if (!c.step) return;
      c.look = Math.max(0, c.look - dt);
      if (c.wakes) grumpy.moss = c.moss = Math.max(0, c.moss - dt / 1.6);
      if (c.puff > 0) { c.puff = Math.max(0, c.puff - dt * .7); engine.U.uPuff.value.z = c.puff; }
      if (c.step === 'leaves' && o.sweeps() && Math.hypot(o.tip.x - rx, o.tip.z - rz) < TOUCHES) { c.touch += dt; if (c.touch > LONG) wakes(); }
      c.full = Math.min(1, c.full + (c.fills ? dt / 1.2 : 0));
      if (bowl.shown && c.full > .02) flour.put(BOWL[0], ground(...BOWL) + .035 + .065 * c.full, BOWL[1], .7 + .3 * c.full); else flour.hide();
      if (drops.visible) {
        way.forEach((w, i) => {
          if ((w.t += dt / 5.2) > 1) anew(w);
          const y = lerp(4.6, ground(w.x, w.z) + .03, Math.min(1, w.t * 1.06)), k = smooth(1.02, .92, w.t) * smooth(0, .05, w.t), sway = Math.sin(w.t * 19 + w.a);
          drops.setMatrixAt(i, m4.compose(p.set(w.x + .32 * sway, y, w.z + .24 * Math.cos(w.t * 14 + w.a)), q.setFromEuler(e.set(1.2 + .7 * sway, w.a + w.t * 7, .5 * Math.cos(w.t * 17))), one.setScalar(Math.max(.001, .11 * k))));
        });
        drops.instanceMatrix.needsUpdate = true;
      }
    },
  };
  c = fresh();
  grumpy.group.visible = false;
  return curse;
}
