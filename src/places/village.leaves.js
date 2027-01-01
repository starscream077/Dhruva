// The last morning: a house is offered to him, a name is told, and he goes on up the river.
//   state.part: talk | free | ties | gives | goes | looks | lamp | vision
// Somebody has mended his sash, and somebody has painted one more star. Nobody mentions it, and nothing points there.
import * as THREE from 'three';
import * as W from './village.world.js';
import { createProps } from '../props.js';
import { doDeed } from '../story.js';
import { clamp, lerp, smooth } from '../world.js';

export const LEAVE_LINES = ['3f01', '3f02', '3f03', '3f04', '3f05', '3f06', '3f07', '3f08'];
export const LEAVE_SOUNDS = ['rustle', 'lay', 'fire', 'hens', 'koel', 'bulbul', 'robin', 'harvest', 'glow', 'inhale', ...LEAVE_LINES.map(id => 'voice/' + id)];
const [hx, hz] = W.COURT, STANDS = [-11.3, -8.3], SHE = [-12.35, -11.45], MEN = { headman: [-9.15, -7.5], wrestler: [-9.0, -9.05] };
const FAREWELL = { headman: [10.2, -9.9], wrestler: [10.0, -6.9], village_woman: [12.4, -6.5], cartman: [13.6, -10.0], weaver: [15.4, -6.3], water_woman: [16.2, -9.6], village_child: [13.5, -7.2] }, RUNS = [[17.4, -6.6], [21.2, -6.3]]; // where they wait for him; how far the boy goes with him
const WAY = [[-7, -8.6], [0, -8.4], [8, -8.3], [16, -8.0], [21.4, -7.2], [23.6, -11.5]], BEND = [24.4, -16.4], LAMP = [26.95, -18.0];
const NOTES = { talk: 'The village is waking up. Gopal wants to tell me something.', free: 'I am leaving. There is somebody whose name I still do not know.', ties: 'She is tying something into a cloth.', gives: 'Anna.', goes: 'Up the river. Somebody is coming, and I need a great many people.', looks: 'I have looked back once.', lamp: 'One lamp is still burning on the river.', vision: 'There is something in the flame.' };

function makeBundle() { // food in a knotted cloth
  const g = new THREE.SphereGeometry(.105, 20, 14), p = g.attributes.position, cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(.50, .20, .055), roughness: .95, metalness: 0, side: THREE.DoubleSide }), group = new THREE.Group();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), up = smooth(.02, .105, y), k = (1 + .05 * Math.sin(a * 7) * up) * lerp(1, .45, up); p.setXYZ(i, x * k, y * .82 + .03 * up, z * k); }
  g.computeVertexNormals();
  group.add(new THREE.Mesh(g, cloth), new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8).translate(0, .112, 0), cloth));
  for (const s of [-1, 1]) { const ear = new THREE.PlaneGeometry(.066, .042, 6, 3), q = ear.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) + .033; q.setXYZ(i, s * (x + .012), .118 + q.getY(i) * (.35 + x * 8) + .30 * x - 2.2 * x * x, .012 * Math.sin(x * 60) + .01 * s); } ear.computeVertexNormals(); group.add(new THREE.Mesh(ear, cloth)); }
  return group;
}

export function createLeaves(ctx, { root, people, director, touch, lamps, pot, wall, sash, names }) {
  const { engine, player, things, sound, hud } = ctx, { camera } = engine, eye = camera.position, { later } = director, { old_woman: she, headman, wrestler: bhima, village_child: boy } = people, { body, ...props } = createProps({ engine, root }), bundle = body(makeBundle(), .15), ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z);
  const v = new THREE.Vector3(), f = new THREE.Vector3(), l = new THREE.Vector3(), grip = { right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() }, left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } };
  let s;
  const fresh = () => ({ part: '', time: 0, holds: false, has: 0, met: new Set(), ran: false, tuneAt: 6, bird: 3, flare: 0, dims: 1, tale: {}, star: false });
  s = fresh();
  const go = part => { s.part = part; s.time = 0; }, near = (x, z) => Math.hypot(x - player.x, z - player.z), says = (person, id) => { const long = director.sayNow(id); person?.talk(long); return long; };
  function speaks(list, then) { const [now, ...rest] = list; if (!now) { then?.(); return; } const long = says(now[0], now[1]); later(long + now[2], () => speaks(rest, then)); }

  const bye = things.add({ at: [0, 0, 0], size: .35, mark: [0, 0, 0], word: 'Say goodbye', icon: 'hand', ready() { const { x, y, z } = she.at; bye.at[0] = bye.mark[0] = x; bye.at[1] = y + 1.1; bye.mark[1] = y + 1.9; bye.at[2] = bye.mark[2] = z; return s.part === 'free' && director.quiet; }, use() { ties(); } });
  const take = things.add({ at: [0, 0, 0], size: .3, mark: null, word: 'Take it', icon: 'hand', first: () => true, ready() { take.at[0] = she.at.x; take.at[1] = she.at.y + 1.0; take.at[2] = she.at.z; return s.part === 'gives' && s.holds; }, use() { s.holds = false; s.has = 3.2; she.holding = null; sound.play('rustle', .4); hud.buzz(); go('goes'); she.nod(); later(1.2, () => { she.does('work'); she.face(hx, hz); }); } });
  const flame = things.add({ at: [LAMP[0], W.WATER.level + .1, LAMP[1]], size: .7, mark: [LAMP[0], W.WATER.level + .7, LAMP[1]], low: true, word: 'Look into the flame', icon: 'hand', ready: () => s.part === 'lamp' && director.quiet, use() { sees(); } });

  function ties() { // she turns her back to him for a moment
    go('ties');
    she.does('work'); she.face(hx, hz);
    sound.play('rustle', .3);
    later(2.6, () => {
      she.does('stand'); she.face(player.x, player.z);
      const stands = () => { if (!she.up) { later(.2, stands); return; } s.holds = true; she.face(player.x, player.z); later(.9, () => { const a = says(null, '3f04'); later(a + 1.5, () => { const b = says(she, '3f05'); later(b * .8, () => { doDeed('metAnna'); }); later(b + 1.6, () => { says(she, '3f06'); go('gives'); }); }); }); };
      stands();
    });
  }
  function holdsOut() {
    if (!s.holds) return;
    f.set(Math.sin(she.turn), 0, Math.cos(she.turn)); l.set(f.z, 0, -f.x);
    const e = she.bones.leftarm.matrixWorld.elements, r = she.bones.rightarm.matrixWorld.elements, x = (e[12] + r[12]) / 2 + f.x * .36, y = e[13] - .24, z = (e[14] + r[14]) / 2 + f.z * .36;
    bundle.put(x, y, z, she.turn, 0, 0, 1, false);
    for (const [name, k] of [['left', 1], ['right', -1]]) { const h = grip[name]; h.at.set(x, y - .085, z).addScaledVector(l, k * .075).addScaledVector(f, -.075); h.along.copy(f).addScaledVector(l, -k * .35); h.along.y = .05; h.palm.set(0, 1, 0).addScaledVector(l, -k * .3); }
    she.holding = grip;
  }
  // From the bend he looks back: the courtyard, the fire, the pot, and nobody beside it
  function looksBack() {
    go('looks');
    const yaw = player.yaw, to = Math.atan2(eye.x - hx, eye.z - hz), turn = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)), pitch = player.pitch, [x, y, z] = [eye.x, eye.y, eye.z];
    ctx.film(t => { const k = smooth(0, 2.2, t); camera.position.set(x, y, z); camera.rotation.set(lerp(pitch, .02, k), yaw + turn * k, 0, 'YXZ'); return t > 3.0; }, () => ctx.wipe(() => {
      she.vanish(); bundle.hide(); api.alone?.();
      const long = { value: 0 }; let told = false;
      ctx.film(t => {
        if (!told && t > 1.4) { told = true; long.value = ctx.say('3f07'); }
        const k = smooth(0, 11, t), cx = lerp(-9.6, -11.5, k), cz = lerp(-6.4, -8.2, k), cy = W.floorAt(cx, cz) + lerp(1.62, 1.15, k); camera.position.set(cx, cy, cz); camera.rotation.set(Math.atan2(.45 + W.floorAt(hx, hz) - cy, Math.hypot(hx - cx, hz - cz)), Math.atan2(cx - hx, cz - hz), 0, 'YXZ');
        return told && t > 1.4 + long.value + 2.4;
      }, () => ctx.wipe(() => { player.stand(24.9, -17.0, W.floorAt(24.9, -17.0), Math.atan2(24.9 - LAMP[0], -17.0 - LAMP[1]), -.32); go('lamp'); }));
    }));
  }
  function sees() { // the flame grows, and everything else grows dark
    go('vision');
    hud.onlyAction(true);
    sound.play('glow', .6); sound.fadeOut('harvest', 2); sound.mood({ stream: .05, forest: .05, village: 0, tanpura: .22 }, 3);
    later(3.4, () => { const long = says(null, '3f08'); later(long + 1.9, () => { hud.onlyAction(false); ctx.finish(); }); });
  }
  const look = { yaw: 0, pitch: 0, pull: 2.4 };
  const api = {
    bye, take, flame, BEND, FAREWELL,
    get state() { return s; }, get on() { return !!s.part; }, get talks() { return s.part !== 'free' && s.part !== 'goes'; },
    get low() { return s.part === 'vision' ? .80 : 0; }, get still() { return s.part === 'talk' || s.part === 'vision' || s.part === 'looks' || s.part === 'ties' || s.part === 'gives'; }, get dims() { return s.dims; },
    get goal() { if (s.part === 'free') return bye; if (s.part === 'lamp') return flame; if (s.part !== 'goes') return null; const i = WAY.findIndex(([x]) => x > player.x + 1.5), [x, z] = i < 0 ? BEND : WAY[i]; return { mark: [x, W.floorAt(x, z) + 1.1, z], near: 2 }; },
    guide() { if (s.part === 'vision') { look.yaw = Math.atan2(eye.x - LAMP[0], eye.z - LAMP[1]); look.pitch = Math.atan2(W.WATER.level + .16 - eye.y, Math.hypot(LAMP[0] - eye.x, LAMP[1] - eye.z)); return look; } return null; },
    where: () => NOTES[s.part] ?? '',
    begin() {
      s = fresh();
      go('talk');
      lamps.begin(99); lamps.moor(0, ...LAMP);
      pot.show('burns'); pot.thick = .8; pot.boils = .25;
      wall.set(7, 1);
      for (const name of people.names) { people.holds(name, true); people[name].vanish(); }
      for (const [name, [x, z]] of Object.entries(FAREWELL)) if (!(name in MEN)) { people[name].appear(x, ground(x, z), z, Math.atan2(8 - x, -8.3 - z)); people[name].does('stand'); }
      for (const [name, [x, z]] of Object.entries(MEN)) { people[name].appear(x, ground(x, z), z, Math.atan2(STANDS[0] - x, STANDS[1] - z)); people[name].does('stand'); people[name].face(...STANDS); }
      she.appear(SHE[0], ground(...SHE), SHE[1], Math.atan2(hx - SHE[0], hz - SHE[1])); she.does('work'); she.face(hx, hz);
      player.stand(...STANDS, W.floorAt(...STANDS), Math.atan2(STANDS[0] + 9.0, STANDS[1] + 8.2), -.02);
      sash.begin();
      sound.mood({ forest: .34, village: .34, tanpura: .16, fire: .22, festival: 0, locusts: 0, night: 0 }, 2);
      later(1.8, () => speaks([[headman, '3f01', .7], [null, '3f02', .8], [bhima, '3f03', .6]], () => { bhima.greets(2.2); go('free'); ctx.safe('leaves'); later(2.6, () => { for (const [name, by] of [['headman', [[-5, -8.9], [3, -8.9]]], ['wrestler', [[-5, -7.8], [3, -7.4]]]]) people[name].walk([...by, FAREWELL[name]], () => people[name].face(player.x, player.z), { fast: 1.5 }); }); }));
    },
    hide() { s = fresh(); bundle.hide(); she.holding = null; },
    update(dt) {
      if (!s.part) return;
      s.time += dt;
      props.update(dt);
      holdsOut();
      if (s.has > 0) { s.has -= dt; const p = props.beforeEyes(0, -.30 - .5 * smooth(.8, 0, s.has), -.48), k = 1 - Math.exp(-dt * 12), [x, y, z] = bundle.at; bundle.put(lerp(x, p.x, k), lerp(y, p.y, k), lerp(z, p.z, k), player.yaw, 0, 0, 1, false); const c = Math.cos(player.yaw), n = Math.sin(player.yaw), b = bundle.at; for (const [hand, q] of [[touch.right, 1], [touch.left, -1]]) hand.reach(b[0] + c * q * .07, b[1] - .07, b[2] - n * q * .07, [c * q * .3, -1, -n * q * .3], [-n - c * q * .4, .1, -c + n * q * .4], .3); if (s.has <= 0) bundle.hide(); }
      if (s.part === 'goes' || s.part === 'free') {
        for (const name in FAREWELL) { const p = people[name], d = near(p.at.x, p.at.z); if (!p.busy && d < 9) p.face(player.x, player.z); if (player.x > 5 && d < 3.6 && !s.met.has(name) && !p.busy) { s.met.add(name); p.greets(3.0); } }
        if (player.x > 11.5 && !s.ran) { s.ran = true; later(1.6, () => boy.walk(RUNS, () => { boy.face(player.x, player.z); s.waves = true; }, { fast: 2.2, how: 'run' })); }
        if (s.part === 'goes' && near(...BEND) < 3.4) looksBack();
      }
      if (s.waves) { boy.dances = { much: 1, sway: .8 * Math.sin(s.time * 5), up: 1 }; if (!boy.busy) boy.face(player.x, player.z); }
      s.flare += ((s.part === 'vision' ? 1 : 0) - s.flare) * (1 - Math.exp(-dt * .8)); s.dims += ((s.part === 'vision' ? .16 : 1) - s.dims) * (1 - Math.exp(-dt * .9));
      lamps.flares(0, s.flare);
      if (s.part !== 'vision' && (s.tuneAt -= dt) < 0) { s.tuneAt = 150; sound.play('harvest', .17); } // the tune of the harvest once more, very quietly
      if ((s.bird -= dt) < 0) { s.bird = 5 + 9 * Math.random(); sound.play(['koel', 'bulbul', 'robin', 'hens'][Math.random() * 4 | 0], .12 + .08 * Math.random(), 0, undefined, undefined, Math.random() * 1.4 - .7); }
    },
  };
  void clamp; void v; void names;
  api.hide();
  return api;
}
