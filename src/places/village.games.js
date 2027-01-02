// The day after the harvest: he wakes under a shawl that is not his, a boy sweeps the floor, somebody very thin carries something very heavy, and then they play kabaddi.
//   "?scene=village&at=games" begins where he wakes, "&at=match" on the floor
//   state.part: sleeps | free | sack | follows | plays | rests | lies
// Nobody says a word about the shawl, the broom or the sack.
import * as THREE from 'three';
import * as W from './village.world.js';
import { makeBrush, makeHandle } from './ashram.world.js';
import { createKabaddi, GAME_SOUNDS } from './village.kabaddi.js';
import { createShawl } from './village.shawl.js';
import { createProps } from '../props.js';
import { createGrip } from '../hands.js';
import { dress } from '../engine/materials.js';
import { belong } from '../lit.js';
import { clamp, noise, smooth } from '../world.js';

export const GAMES_SOUNDS = [...new Set([...GAME_SOUNDS, 'broom', 'rustle', 'lay', 'sigh', 'kabaddi_drum', 'hens'])];
const BED = [-9.75, 4.75], FEET = Math.atan2(9.75, .6), LOW = 1.27;   // where he sleeps, which way his feet point, how far down his eyes are
const COLD = [-6.9, 7.3], OPEN = [-14, 12];                            // where the headman stands, and where he looks
const SWEEPS = [[-3.3, 7.3], [-2.2, 3.9], [-.6, 7.6], [.7, 4.2], [2.2, 7.3], [1.6, 4.6]]; // the boy's way over the floor
const HARI = [[9.3, 5.0], [10.3, 4.35], [11.35, 3.75], [12.4, 3.5]], COMES = [[7.6, 3.1], [9.6, 3.55]], SETS = [12.45, 2.95]; // the cartman's way with the sack; where somebody comes to help; where the sack is put down
const SEEN = 7.4, TREE = [-10.0, 4.6];                                 // metres: from here on he can see what happens beside the cart
const BROOM = 1.88, STOOP = .46, BEHIND = .88;                          // how far the cartman is bent under it, in radians; where somebody stands who takes it off his back
const HOLDS = 'I have folded the shawl. Gopal is standing over there, and rubs his arms when he thinks nobody is looking.';
const FREE = { sleeps: 'Somebody has put a shawl over me. It is not mine.', free: 'It is morning, and everybody is up already. Something heavy is being carried over there by the granary.', sack: 'Bhima is carrying a sack. It looks heavier than he is.', follows: 'Bhima wants to show me something on the threshing floor.', plays: 'We are playing kabaddi. One breath, touch a man, and home.', rests: 'I have played enough, and I can play once more. The big tree has shade.' };

let weave = null;
function jute() { // coarse threads, a darker seam, and a stain or two
  if (weave) return weave;
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = canvas.height = 128;
  c.fillStyle = '#9c7a4c'; c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) { const k = ((x + y) / 4) % 2; c.fillStyle = `rgba(${k ? '60,38,16' : '235,205,150'},${.16 + .16 * Math.abs(Math.sin(x * 12.9 + y * 78.2))})`; c.fillRect(x, y, k ? 4 : 3, k ? 3 : 4); }
  c.fillStyle = 'rgba(50,28,10,.45)'; c.fillRect(60, 0, 3, 128);
  weave = new THREE.CanvasTexture(canvas);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(5, 4); weave.colorSpace = THREE.SRGBColorSpace;
  return weave;
}
function makeSack() { // a full sack of grain, standing on its foot, tied at the top with a cord
  const points = [[0, 0], [.19, .004], [.235, .035], [.250, .11], [.246, .20], [.238, .30], [.215, .39], [.165, .455], [.095, .495], [.046, .515], [.042, .530], [.062, .560], [.098, .605], [.108, .640], [.085, .630], [0, .585]].map(p => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(points, 30), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), high = smooth(.34, .50, y), frill = smooth(.53, .62, y), low = smooth(.30, .05, y);
    const k = 1 + .075 * Math.cos(a * 2 + .6) * (1 - high) + .035 * Math.sin(a * 5 + y * 9) * (1 - high) + .16 * high * (1 - frill) * Math.sin(a * 11) * smooth(.52, .40, y) + .22 * frill * Math.sin(a * 7 + 1) + .05 * noise(x * 9, y * 8, z * 9) + .05 * low * Math.cos(a * 4); // it leans on itself, and the cloth is gathered under the cord
    p.setXYZ(i, x * k + .030 * smooth(.1, .5, y), y - .016 * (1 - high) * Math.sin(a * 3 + 1) * smooth(.02, .2, y), z * k * .84);
  }
  g.computeVertexNormals();
  const group = new THREE.Group(), cord = new THREE.TorusGeometry(.050, .0085, 6, 20).rotateX(Math.PI / 2).scale(1.05, 1.4, .92).translate(.030, .522, 0);
  group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: jute(), color: new THREE.Color(.62, .56, .48), roughness: 1, metalness: 0 })), new THREE.Mesh(cord, new THREE.MeshStandardMaterial({ color: new THREE.Color(.13, .075, .035), roughness: 1, metalness: 0 })));
  return group;
}
export { makeSack };

export async function createGames(ctx, { root, tex, people, director, touch, names, work, painter, parrot }) {
  const { engine, player, things, sound, hud, phone } = ctx, { camera } = engine, eye = camera.position, { later } = director, { headman, village_child: boy, wrestler: bhima, cartman: hari } = people, ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z);
  const shawl = createShawl(engine, root, headman), game = await createKabaddi(ctx, { root, people, director, touch, parrot }), { copies, body, ...props } = createProps({ engine, root });
  const straw = dress(engine, 'leaf', { map: tex.grass, loose: true, straw: true }), pole = dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [1.6, 1.25, .9], dry: 1 }), [stick] = copies(makeHandle(), pole, 1, 2), [brush] = copies(makeBrush(), straw, 1, 3);
  const sack = body(makeSack(), .34), packet = createGrip(shawl.folded);
  let s;
  const fresh = () => ({ part: '', time: 0, up: 0, holds: false, gave: false, swept: 0, way: 0, sway: 0, carried: null, from: null, bears: -1, takes: 0, seen: false, laid: null, waits: 0, bows: 0, bowed: false, drum: 0, tale: {}, matches: 0, hinted: new Set() });
  s = fresh();
  const go = part => { s.part = part; s.time = 0; }, once = (id, text, seconds = 6) => { if (s.hinted.has(id)) return; s.hinted.add(id); hud.hint(text, seconds); };
  const near = ([x, z]) => Math.hypot(x - player.x, z - player.z), towards = (x, y, z) => { camera.getWorldDirection(v); return v.dot(w.set(x - eye.x, y - eye.y, z - eye.z).normalize()); };
  const ahead = (x, z) => { const d = near([x, z]) || 1; return ((player.x - x) * Math.sin(player.yaw) + (player.z - z) * Math.cos(player.yaw)) / d; }; // the same on the level: whether he looks that way, even if he looks at the ground
  const v = new THREE.Vector3(), w = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), f = new THREE.Vector3(), l = new THREE.Vector3();

  // ---------- the shawl ----------
  const bed = [BED[0] + Math.sin(FEET) * 1.3, BED[1] + Math.cos(FEET) * 1.3];
  const rise = things.add({ at: [0, 0, 0], size: 0, mark: null, word: 'Get up', icon: 'hand', first: () => true, ready() { const d = things.looking; rise.at[0] = eye.x + d.x; rise.at[1] = eye.y + d.y; rise.at[2] = eye.z + d.z; return s.part === 'sleeps' && s.time > 2.6; }, use() { wakes(); } });
  const take = things.add({ at: [bed[0], W.floorAt(...bed) + .15, bed[1]], size: .5, mark: null, low: true, word: 'Fold it', icon: 'hand', hold: 1.3, kneel: .6, ready: () => s.part !== 'sleeps' && s.up >= 1 && !s.holds && !s.laid && !s.gave && !game.on, use() { s.holds = true; later(1.2, () => s.holds && once('cold', 'Somebody over there is cold')); shawl.uncovers(); const p = props.beforeEyes(0, -.30, -.54); shawl.folded.put(p.x, p.y, p.z, player.yaw); sound.play('rustle', .4); } });
  const give = things.add({ at: [0, 0, 0], size: .35, mark: null, word: 'Give it back', icon: 'hand', first: () => s.holds, ready() { const { x, y, z } = headman.at; give.at[0] = x; give.at[1] = y + 1.2; give.at[2] = z; return s.holds && headman.up; }, use() { gives(); } });
  const again = things.add({ at: [0, 0, 0], size: .4, mark: null, low: true, word: 'Take the shawl', icon: 'hand', ready: () => !!s.laid && !s.gave && !game.on, use() { s.laid = null; s.holds = true; sound.play('rustle', .4); } });
  // It is not his, so he does not carry it about: when he goes off to somewhere else he lays it down on the clean rim of the floor, or where he stands
  function layDown() {
    if (!s.holds || game.on) return;
    const dx = player.x - W.FLOOR[0], dz = player.z - W.FLOOR[1], d = Math.hypot(dx, dz) || 1;
    if (d > W.ROUND - .5 && Math.min(near(bed), near([headman.at.x, headman.at.z])) < 5) return;
    const rim = Math.abs(d - W.ROUND) < 1.1, x = rim ? W.FLOOR[0] + dx / d * (W.ROUND + .02) : player.x + Math.cos(player.yaw) * .55, z = rim ? W.FLOOR[1] + dz / d * (W.ROUND + .02) : player.z - Math.sin(player.yaw) * .55;
    s.holds = false;
    s.laid = [x, ground(x, z) + .035, z, rim ? Math.atan2(dx, dz) + Math.PI / 2 : player.yaw];
    again.at = [x, s.laid[1], z];
    sound.play('rustle', .3);
  }
  function wakes() {
    go('free');
    sound.play('rustle', .45);
    shawl.lies && later(.2, () => sound.play('sigh', .25));
    if (!ctx.tour?.drives) player.toPitch = -.04;
  }
  function gives() { // he takes it, looks somewhere else, and nobody has seen anything
    s.holds = false; s.gave = true;
    shawl.worn(true);
    headman.rubs = 0;
    sound.play('rustle', .35);
    headman.nod();
    headman.watch(false);
    headman.face(...OPEN);
    later(3.5, () => { headman.watch(true); people.holds('headman', false); });
  }
  function gopal() {
    if (s.gave || game.on) return;
    const seen = !headman.busy && near([headman.at.x, headman.at.z]) < 5.5 && towards(headman.at.x, headman.at.y + 1.3, headman.at.z) > .93; // as soon as somebody looks he is not cold at all
    headman.rubs = seen && !s.holds ? 0 : 1;
    headman.stoop = headman.rubs ? .07 : 0;
  }

  // ---------- the boy and the broom ----------
  const grip = { right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() }, left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } };
  const from = (out, side, up, ahead) => out.set(boy.at.x + l.x * side + f.x * ahead, boy.at.y + up, boy.at.z + l.z * side + f.z * ahead);
  function sweeps(dt) {
    if (!s.broom) return;
    f.set(Math.sin(boy.turn), 0, Math.cos(boy.turn)); l.set(f.z, 0, -f.x);
    const d = near([boy.at.x, boy.at.z]), looked = d < 6 && towards(boy.at.x, boy.at.y + .8, boy.at.z) > .95, serious = looked ? 1.35 : 1, works = !boy.talks && s.bows <= 0;
    if (player.bowing > 0 && !s.bowed && d < 9) { s.bowed = true; later(.7, () => { s.bows = 2.4; }); } else if (player.bowing <= 0) s.bowed = false; // whatever he does, somebody does it too
    s.bows = Math.max(0, s.bows - dt);
    boy.stoop = s.bows > 0 ? .75 * Math.sin(Math.min(1, s.bows / 2.4) * Math.PI) : .16;
    if (works) s.sway += dt * 2.6 * serious;
    const [x, z] = SWEEPS[s.way], dx = x - boy.at.x, dz = z - boy.at.z, far = Math.hypot(dx, dz), walks = works ? .30 + .16 * Math.sin(s.sway * 2) : 0;
    if (far < .25) s.way = (s.way + 1) % SWEEPS.length;
    boy.moves = { vx: dx / (far || 1) * walks, vz: dz / (far || 1) * walks, face: [boy.at.x + dx / (far || 1) * 2, boy.at.z + dz / (far || 1) * 2], clip: walks > .1 ? 'walk' : 'stand', rate: .42, fade: .3 };
    const side = Math.sin(s.sway), tipX = .46 * side, lift = Math.max(0, Math.cos(s.sway)) * .05;
    from(a, tipX, 0, .78 - .10 * Math.abs(side)); a.y = W.floorAt(a.x, a.z) + .01 + lift;             // its tip on the ground
    from(b, -.17 + .05 * side, .80, .14);                                                          // his upper hand
    const long = b.distanceTo(a); w.subVectors(b, a).divideScalar(long);
    const turn = Math.atan2(w.x, w.z), lean = Math.acos(clamp(w.y, -1, 1));
    for (const part of [stick, brush]) part.put(a.x, a.y, a.z, turn, lean, 0);
    const holds = (hand, k, side) => { hand.at.copy(a).addScaledVector(w, long * k).addScaledVector(l, side * .012).addScaledVector(f, -.045); hand.along.copy(f).multiplyScalar(.75).addScaledVector(l, -side * .5); hand.along.y = .1; hand.palm.copy(l).multiplyScalar(-side * .7).addScaledVector(f, .35); };
    holds(grip.right, 1, -1); holds(grip.left, .66, 1);
    boy.holding = grip;
    sound.near('broom', works && d < 16 ? (.30 * serious + .25 * Math.abs(Math.cos(s.sway))) / (1 + (d / 4) ** 1.5) : 0, clamp(((boy.at.x - player.x) * Math.cos(player.yaw) - (boy.at.z - player.z) * Math.sin(player.yaw)) / (d || 1), -.8, .8));
  }
  function laysDown() { if (!s.broom) return; s.broom = false; boy.holding = boy.moves = null; boy.stoop = 0; for (const part of [stick, brush]) part.put(-4.95, W.floorAt(-4.95, 8.4) + .03, 8.4, .7, Math.PI / 2, 0); sound.near('broom', 0, 0); }

  // ---------- the sack ----------
  // Where it lies on a body is said in metres on the model at rest (for-claude/look/torso.mjs), and goes along with his chest: x is his left, y up, z ahead.
  // The cartman has it on his back and holds the rope that goes over both shoulders. The thin one has it on his right shoulder, and his left hand on his hip.
  const seatOn = (person, x, y, z, lean, turn, roll) => { const chest = person.bones.neck.parent; person.object.updateMatrixWorld(true); return { chest, rest: new THREE.Matrix4().copy(chest.matrixWorld).invert(), lies: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, turn, roll, 'YXZ')), new THREE.Vector3(1, 1, 1)) }; };
  const onBack = seatOn(hari, .012, .955, -.315, 0, 0, -.07), onShoulder = seatOn(bhima, -.275, 1.625, -.27, Math.PI / 2 - .13, 0, .05), LOAD = .92;
  const where = new THREE.Matrix4(), other = new THREE.Matrix4(), place0 = new THREE.Vector3(), place1 = new THREE.Vector3(), turn0 = new THREE.Quaternion(), turn1 = new THREE.Quaternion(), whole = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(), euler = new THREE.Euler();
  const lying = (seat, out) => out.copy(seat.chest.matrixWorld).multiply(seat.rest).multiply(seat.lies);
  const puts = matrix => { matrix.decompose(place0, turn0, none); euler.setFromQuaternion(turn0, 'YXZ'); sack.put(place0.x, place0.y, place0.z, euler.y, euler.x, euler.z, LOAD, false); };
  // the rope: two ends from the neck of the sack over his shoulders
  const ends = [1, -1].map(side => { const line = new THREE.CatmullRomCurve3([[.02, 1.445, -.335], [.055, 1.452, -.20], [.092, 1.452, -.07], [.102, 1.415, .060], [.104, 1.345, .112], [.104, 1.27, .140], [.106, 1.19, .172], [.108, 1.12, .188], [.106, 1.05, .192]].map(([x, y, z]) => new THREE.Vector3(x * side, y, z))); return new THREE.Mesh(new THREE.TubeGeometry(line, 40, .0095, 6), new THREE.MeshStandardMaterial({ color: new THREE.Color(.30, .19, .085), roughness: 1, metalness: 0 })); });
  const rope = new THREE.Group(); rope.add(...ends); belong(rope, engine.U, { radius: .01 }); for (const mesh of ends) mesh.frustumCulled = false; rope.matrixAutoUpdate = false; rope.visible = false; root.add(rope);
  const offBack = onBack.lies.clone().invert();
  const grips = () => ({ right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3(), pole: new THREE.Vector3() }, left: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3(), pole: new THREE.Vector3() } }), pulls = grips(), bears = grips(), SIDES = [['left', 1], ['right', -1]];
  const set = (v, matrix, x, y, z, way) => way ? v.set(x, y, z).transformDirection(matrix) : v.set(x, y, z).applyMatrix4(matrix);
  function holdsRope() { // both fists before his chest
    other.copy(onBack.chest.matrixWorld).multiply(onBack.rest);
    for (const [name, side] of SIDES) { const h = pulls[name]; set(h.at, other, side * .148, 1.135, .128); set(h.along, other, -side * .46, .52, .60, true); set(h.palm, other, -side * .62, .18, -.68, true); set(h.pole, other, side * .55, -.80, -.25, true); }
    hari.holding = pulls;
  }
  function shoulders(k) { // first both hands at its sides; then the right one holds it on his shoulder, and the left one goes to his hip
    const e = smooth(.50, .95, k);
    other.copy(onShoulder.chest.matrixWorld).multiply(onShoulder.rest);
    f.set(Math.sin(bhima.turn), 0, Math.cos(bhima.turn)); l.set(f.z, 0, -f.x);
    for (const [name, side] of SIDES) {
      const h = bears[name], right = side < 0;
      a.copy(place0).addScaledVector(l, side * .245).addScaledVector(f, -.10); a.y += .20 * (1 - e) + .1; h.at.copy(a);
      if (right) set(b, other, -.300, 1.520, .255); else set(b, other, .212, 1.005, .020);
      h.at.lerp(b, e);
      h.along.copy(f).multiplyScalar(.9); h.along.y = .35; if (right) set(b, other, .10, .95, -.12, true); else set(b, other, -.42, -.42, .80, true); h.along.lerp(b, e).normalize();
      h.palm.copy(l).multiplyScalar(-side); if (right) set(b, other, .15, .1, -1, true); else set(b, other, -1, 0, -.35, true); h.palm.lerp(b, e);
      h.pole.copy(l).multiplyScalar(side * .6); h.pole.y = -.8; if (right) set(b, other, -.55, -.75, .30, true); else set(b, other, .95, 0, -.45, true); h.pole.lerp(b, e);
      h.much = smooth(0, .18, k);
    }
    bhima.holding = bears;
  }
  function carries(dt) {
    rope.visible = s.carried === 'hari' || (s.carried === 'goes' && s.takes < .30);
    if (!s.carried || s.carried === 'lies') return;
    if (s.bears >= 0) s.bears += dt;
    if (s.carried === 'hari') { puts(lying(onBack, where)); holdsRope(); }
    if (s.carried === 'goes') { // off the one and onto the other
      const k = s.takes = Math.min(1, s.takes + dt / 1.5), e = smooth(.12, 1, k);
      lying(onBack, where).decompose(place0, turn0, none); if (k <= .12 || !s.from) s.from = { at: place0.clone(), turn: turn0.clone() }; // from then on it no longer goes along with the one who had it
      lying(onShoulder, other).decompose(place1, turn1, none);
      place0.copy(s.from.at).lerp(place1, e); place0.y += .16 * Math.sin(e * Math.PI); turn0.copy(s.from.turn).slerp(turn1, smooth(.2, .9, k));
      puts(where.compose(place0, turn0, whole)); shoulders(k);
    }
    if (rope.visible) { rope.matrix.copy(where).multiply(offBack); rope.matrixWorldNeedsUpdate = true; for (const { geometry } of ends) geometry.setDrawRange(0, Math.round(geometry.index.count * (s.carried === 'hari' ? 1 : smooth(.28, .05, s.takes)) / 3) * 3); } // it slips out of his hands
    if (s.carried === 'down') { // it comes down beside him, quickly
      s.down = Math.min(1, s.down + dt / .32);
      const q = s.down * s.down, [x, z] = s.at, r = 1 - s.down; sack.put(s.was[0] + (x - s.was[0]) * s.down, s.was[1] + (W.floorAt(x, z) - s.was[1]) * q, s.was[2] + (z - s.was[2]) * s.down, s.was[3] + (.6 - s.was[3]) * s.down * .5, s.was[4] * r, s.was[5] * r, LOAD, s.down === 1);
      if (s.down === 1) { s.carried = 'lies'; sound.play('lay', .9); sound.play('scuffle', .25); hud.buzz(8); }
    }
  }
  function begins() { // as soon as he can see it
    go('sack');
    people.holds('wrestler', true); people.holds('cartman', true);
    s.carried = 'hari'; s.takes = 0; s.from = null;
    hari.stoop = STOOP;
    hari.walk(HARI.slice(1), null, { fast: .46 });
    bhima.does('stand');
    bhima.walk([COMES[1]], () => { // he looks left and right: nobody is there
      bhima.face(...[3, 3]);
      later(.7, () => { hari.stops(); bhima.walk([[hari.at.x - Math.sin(hari.turn) * BEHIND, hari.at.z - Math.cos(hari.turn) * BEHIND]], helps, { fast: 1.2, round: true }); }); // from behind, where the sack is
    }, { fast: 1.5, round: true });
  }
  function helps() {
    bhima.face(hari.at.x, hari.at.z);
    hari.does('stand');
    later(.7, () => {
      s.carried = 'goes';
      sound.play('rustle', .4);
      later(.42, () => { hari.holding = null; hari.stoop = .12; });
      later(1.6, () => { bhima.stoop = .07; hari.stoop = 0; s.bears = 0; hari.face(bhima.at.x, bhima.at.z); bhima.walk([[11.3, 3.1], SETS], sets, { fast: .70, round: true }); });
    });
  }
  // he sees that somebody is looking
  function caught() {
    if (s.seen || s.carried !== 'goes' || s.bears < 1.7) return; // first one has to see what he does
    const { x, z } = bhima.at;
    if (s.bears < 5 && (near([x, z]) > SEEN + 2 || ahead(x, z) < .88)) return;
    sets();
  }
  function sets() {
    if (s.seen) return;
    s.seen = true;
    bhima.stops();
    bhima.face(player.x, player.z);
    later(.55, () => {
      const { x, z } = bhima.at, e = sack.at;
      f.set(Math.sin(bhima.turn), 0, Math.cos(bhima.turn));
      s.was = e.slice(0, 6); s.down = 0; s.carried = 'down';
      s.at = [x - f.z * .62 - f.x * .1, z + f.x * .62 - f.z * .1];
      bhima.holding = null; bhima.stoop = 0;
      later(.9, () => bhima.does('flex', () => { bhima.does('stand'); later(.5, () => bhima.does('flex', () => { bhima.does('stand'); hari.nod(); later(1.0, leads); })); }));
    });
  }
  function leads() { // over to the floor; he looks back whether somebody comes
    go('follows');
    later(2.5, () => { hari.walk([[10.75, 5.25]], () => { hari.face(...W.GRANARY); hari.does('work'); }, { fast: .8, round: true }); });
    bhima.walk([[8.6, 4.5], [4.6, 5.2], [1.0, 4.4]], () => { bhima.face(player.x, player.z); bhima.does('stand'); }, { fast: 1.35, round: true });
    later(1.0, () => once('follow', 'Bhima wants to show you something'));
    s.sackUp = 14; // and when nobody looks any more, the sack is on the cart after all
  }

  // ---------- the game, and afterwards ----------
  function plays(again = false) {
    go('plays');
    s.matches++;
    laysDown();
    if (!s.gave) { s.gave = true; s.holds = false; s.laid = null; shawl.worn(true); headman.rubs = headman.stoop = 0; }
    painter.begin(); names.hide();
    sack.put(14.25, W.floorAt(14.25, 2.35) + .98, 2.35, .8, 0, 0, .92, false);
    hari.stoop = 0; hari.holding = null;
    s.carried = null; s.drum = 0;
    if (!again) ctx.safe('match');
    game.begin(again);
  }
  game.ended = () => { go('rests'); s.drum = -1; sound.fadeOut('kabaddi_drum', 3); game.rests(); once('more', 'Play once more, or lie down in the shade', 8); };
  const more = things.add({ at: [0, 0, 0], size: .4, mark: null, word: 'Once more', icon: 'hand', ready() { const { x, y, z } = bhima.at; more.at[0] = x; more.at[1] = y + 1.25; more.at[2] = z; return s.part === 'rests' && director.quiet; }, use() { ctx.wipe(() => plays(true)); } });
  const shade = things.add({ at: [TREE[0], W.floorAt(...TREE) + .3, TREE[1]], size: .8, mark: [TREE[0], W.floorAt(...TREE) + 1.0, TREE[1]], low: true, word: 'Lie down', icon: 'hand', ready: () => s.part === 'rests', use() { lies(); } });
  function lies() {
    go('lies');
    game.end();
    const { x, z } = player, y = eye.y, yaw = player.yaw, pitch = player.pitch, turn = Math.atan2(Math.sin(FEET + Math.PI - yaw), Math.cos(FEET + Math.PI - yaw)), low = W.floorAt(...BED) + 1.62 - LOW; // on his back, and then his eyes close
    sound.fadeOut('kabaddi_drum', 1);
    ctx.film(t => { const k = smooth(0, 2.4, t); camera.position.set(x + (BED[0] - x) * k, y + (low - y) * smooth(.2, 2.4, t), z + (BED[1] - z) * k); camera.rotation.set(pitch + (.42 - pitch) * k, yaw + turn * k, .10 * k, 'YXZ'); ctx.pipeline.look.fade.value = 1 - smooth(3.4, 5.4, t); return t > 5.6; });
  }

  const games = {
    game, shawl, sack, rise, take, again, give, more, shade,
    get state() { return s; }, get on() { return !!s.part; },
    get hour() { return s.part === 'sleeps' || s.part === 'free' || s.part === 'sack' ? 'dawn' : s.part === 'rests' || s.part === 'lies' ? 'late' : 'day'; },
    get low() { return game.on ? game.low : s.part === 'sleeps' ? LOW : things.working === take ? take.kneel : 0; },
    get still() { return s.part === 'sleeps' || s.part === 'lies' || (game.on && game.still); },
    get roll() { return game.on ? game.roll : s.part === 'sleeps' && !ctx.tour?.drives ? -.16 : 0; },
    get carries() { return s.holds; },
    needs: name => (name === 'cartman' || name === 'wrestler') && (s.part === 'free' || s.part === 'sack'), // they have their hands full
    get talks() { return game.on || s.part === 'sack' || s.part === 'sleeps'; }, // nobody is greeted meanwhile
    get goal() { return s.part === 'free' && s.holds ? { mark: [headman.at.x, headman.at.y + 1.4, headman.at.z], near: 2.4 } : s.part === 'free' ? { mark: [9.6, W.floorAt(9.6, 4.4) + 1.3, 4.4], near: SEEN } : s.part === 'follows' ? { mark: [1.0, W.floorAt(1, 5) + 1.4, 5], near: 4 } : s.part === 'rests' ? shade : null; },
    where: () => s.holds ? HOLDS : FREE[s.part] ?? '',
    // he wakes; or, with 'match', he stands on the floor already
    begin(at) {
      s = fresh();
      game.show(false);
      work.away(true);
      sound.mood({ tanpura: .16 }, 2);
      if (at === 'match') { for (const name of people.names) people.holds(name, true); s.gave = true; shawl.worn(true); plays(); return; }
      go('sleeps');
      const turn = FEET, y = W.floorAt(...BED);
      shawl.hide(); shawl.covers(...BED, turn, 1);
      player.stand(...BED, y, turn + Math.PI + .10, -.12);
      player.sunk = LOW;
      people.holds('headman', true); headman.appear(...[COLD[0], ground(...COLD), COLD[1]], Math.atan2(OPEN[0] - COLD[0], OPEN[1] - COLD[1]) + .5); headman.does('stand'); headman.face(OPEN[0] + 8, OPEN[1]);
      people.holds('village_child', true); const [bx, bz] = SWEEPS[0]; boy.appear(bx, ground(bx, bz), bz, Math.PI); s.way = 1; s.broom = true;
      for (const [person, name, [x, z], look] of [[hari, 'cartman', HARI[0], HARI[1]], [bhima, 'wrestler', COMES[0], [6, 9]]]) { people.holds(name, true); person.appear(x, ground(x, z), z, Math.atan2(look[0] - x, look[1] - z)); person.does('stand'); }
      s.carried = 'hari'; hari.stoop = STOOP;
      later(1.2, () => sound.play('hens', .22, 0, undefined, undefined, -.5));
    },
    hide() { if (!s.part) return; laysDown(); stick.hide(); brush.hide(); sack.hide(); rope.visible = false; game.end(); game.show(false); shawl.hide(); work.away(false); s = fresh(); for (const person of [headman, boy, hari, bhima]) { person.rubs = person.stoop = 0; person.holding = person.moves = null; } },
    update(dt) {
      if (!s.part) return;
      s.time += dt;
      props.update(dt);
      if (s.part === 'sleeps') shawl.covers(...BED, FEET, 1);
      else if (s.up < 1) { s.up = Math.min(1, s.up + dt / 1.1); shawl.covers(...BED, FEET, 1 - smooth(0, 1, s.up)); }
      if (s.holds) { // on both his hands, before him
        const p = props.beforeEyes(0, -.235 + .05 * player.pitch, -.56), k = 1 - Math.exp(-dt * 16), [x, y, z] = shawl.folded.at;
        shawl.folded.put(x + (p.x - x) * k, y + (p.y - y) * k, z + (p.z - z) * k, player.yaw, .06);
        layDown();
        packet.holds(touch.right, [.135, -.036, .05], [.25, -1, 0], [-.35, .1, -1], .18); packet.holds(touch.left, [-.135, -.036, .05], [-.25, -1, 0], [.35, .1, -1], .18);
      }
      if (s.laid && shawl.folded.shown) { const [x, y, z, turn] = shawl.folded.at, [gx, gy, gz, gt] = s.laid, k = 1 - Math.exp(-dt * 9), d = Math.atan2(Math.sin(gt - turn), Math.cos(gt - turn)); shawl.folded.put(x + (gx - x) * k, y + (gy - y) * k, z + (gz - z) * k, turn + d * k, 0); }
      if (!game.on) { gopal(); sweeps(dt); }
      carries(dt);
      caught();
      if (s.part === 'free' && s.up >= 1 && near([9.8, 4.4]) < SEEN) { s.waits += dt; if (ahead(9.8, 4.4) > .80 || s.waits > 4) begins(); }
      if (s.part === 'follows') {
        if (s.carried && (s.sackUp -= dt) < 0 && towards(...sack.at) < .6) { s.carried = null; sack.put(14.25, W.floorAt(14.25, 2.35) + .98, 2.35, .8, 0, 0, .92, false); }
        if (!bhima.busy && near([1.0, 4.9]) < 5.2 && director.quiet) { go('calls'); bhima.face(player.x, player.z); later(.4, () => ctx.wipe(() => plays())); }
      }
      if (s.part === 'plays' && s.drum >= 0 && (s.drum -= dt) <= 0 && game.state.part !== 'talks') { s.drum = 57.6; sound.play('kabaddi_drum', .42); }
      game.update(dt);
      shawl.update();
    },
    sift(c) { game.sift(c); },
    leave() { shawl.leave(); game.leave(); },
  };
  games.hide();
  stick.hide(); brush.hide(); sack.hide(); shawl.hide();
  return games;
}
