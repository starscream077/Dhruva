// The three nights at the ashram, scene E of chapter 2: a fire must not go out.
//   first night: three boars, one at a time      second: eight small demons who throw mud and leaves      third: hard rain, twelve of them,
//   to be found only by listening; and then one sound that is different
// "?scene=ashram&at=night1" begins there, also night2, night3 and teeth.
//   steps: lit (it is lit, they talk) | watch (something comes) | calm (it is over for tonight) | teeth, found, coal, sits (the smallest demon) | over
// The fire has a size, never a number: it is seen, and the whole place grows dark with it.
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { dress, toGeometry } from '../engine/materials.js';
import { makeFire } from '../engine/effects.js';
import { belong } from '../lit.js';
import { loadModel, loadShape, unloadModel } from '../models.js';
import { createProps } from '../props.js';
import { createBoar, BOAR_SOUNDS } from '../boar.js';
import { createThrowers, THROWER_SOUNDS } from '../throwers.js';
import { doDeed, voicesOf } from '../story.js';

const MUTTERS = { boars: '2e09', wood: '2e10', throwers: '2e11', rain: '2e12', teeth: '2e13', coal: '2e14' };
export const NIGHT_LINES = ['2e01', '2e02', '2e03', '2e04', '2e05', '2e06', '2e07', '2e08', ...Object.values(MUTTERS)];
export const NIGHT_SOUNDS = [...BOAR_SOUNDS, ...THROWER_SOUNDS, 'night', 'fire', 'night_drone', 'sages_hum', 'whispers', 'ghee', 'teeth', 'small_feet', 'catch', 'puff', 'owl', 'thunder_far', ...voicesOf(NIGHT_LINES)];
export const NIGHT_MODELS = ['boar', 'demon_small', 'demon_tiny', 'kamandalu'];

const [ax, az] = W.ALTAR, ay = W.groundH(ax, az), TOP = .50;       // the altar, and how high the fire lies on it
const STANDS = [.7, -.2];                                          // where Dhruva stands when a night begins
const ROUND = { sage: [-1.05, -5.15], grumpy: [3.05, -5.35], nandan: [3.25, -3.15] }; // where the others sit around the fire
const LOSES = { mud: .11, leaves: .07, boar: .26, night: .0030, rain: .0055 }, WOOD = .32, GHEE = .18; // shares of a full fire; night and rain in every second
const KINDER = { fire: .5, misses: 3, eyes: 2, aim: 1.45 };          // in the rain: a fire below this, or so many arrows that hit nothing, and their eyes shine so much brighter, and an arrow need not be so exact
const DIM = .30;                                                    // their eyes in the rain: seen only from close by
const LOW = .34, EMBER = .035;                                      // so small, and a sage pours ghee; so small, and it is nearly out
const EDGE = { west: [-13.4, .9], south: [1.4, 13.2], east: [14.2, 1.3], north: [1.0, -14.4], southwest: [-8.6, 7.6], southeast: [6.9, 9.0], northwest: [-8.6, -10.6] };
const BOARS = [['west', 2.7], ['south', 3.2], ['southeast', 3.6]];       // from where, and how fast
const GROUPS = { 2: [['west', 'southwest'], ['east', 'southeast', 'south'], ['northwest', 'west', 'south']], 3: [['west', 'southwest', 'east'], ['south', 'northwest', 'east'], ['southeast', 'west', 'north'], ['southwest', 'east', 'northwest']] };
const STAYS = .12;                                                  // in story mode the fire never gets smaller than this
const RAIN = [0, 0, .16, 1];                                        // how hard it rains in each night
const PILE = [W.WOODPILE[0], W.groundH(W.WOODPILE[0], W.WOODPILE[1]) + .55, W.WOODPILE[1]];
const HIDES = [9.95, -9.05], RUNS = [12.6, -11.2];                  // behind the woodpile, seen from the fire; and where he runs to when he is frightened
const WAVE = .8, PAUSE = [1.5, 2.5];                                // the smallest demon shivers for so many seconds, and then not for so many
const WARMS = 8;                                                    // seconds beside its coal until it has stopped
const TREMBLES = 1.6 * Math.PI / 180, HEAD = 3.2 * Math.PI / 180;    // how far its back trembles then, and its head, which follows a little later
// It asks for nothing, and he decides. But first he has a fair chance to understand: the help that grows shows him the fire. Only when its stream has flowed for
// so many seconds, or after so many in all, it has warmed its hands and goes. In story mode the player has been asked, and it goes sooner.
const GOES = { shown: 30, most: 150, asked: 20 };
const NOTES = { lit: 'The old sage has lit the fire. It must not go out for three nights.', calm: 'It is quiet. The fire is still burning.', watch: 'The fire must not go out. I have wood, and I have arrows.', sits: 'It has its own fire now. A very small one.' };

export async function createNights(ctx, o) {
  const { engine, player, things, sound, hud, input, phone, calm } = ctx, { camera } = engine, eye = camera.position, { root, tex, nandan, sage, grumpy, bow, ears, director, blocks, sky } = o, { later } = director;
  const { copies, body, beforeEyes, glide, ...props } = createProps({ engine, root });
  const fire = makeFire(engine, [ax, ay + TOP, az], 1.25);
  root.add(fire.group);
  fire.group.visible = false;
  const bark = dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, .9], tint: [1.05, .90, .72], dry: 1 }), [bundle, ...onFire] = copies(W.makeLogs(), bark, 4, 2);
  const [vesselModel, tinyModel] = await Promise.all([loadShape('kamandalu', { bright: .9, metal: .75 }), loadModel('demon_tiny')]), vessel = body(vesselModel, .1);
  const butts = () => loses(LOSES.boar, 'boar'), lands = kind => loses(LOSES[kind], kind);
  const boar = await createBoar(ctx, { root, bow, ears, fire: [ax, az], floorAt: W.floorAt, blocks, butts });
  const throwers = await createThrowers(ctx, { root, bow, ears, fire: [ax, ay + TOP + .25, az], floorAt: W.floorAt, blocks, lands });

  // ---------- eyes among the trees ----------
  const EYES = 14, eyes = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, .60), toneMapped: false, transparent: true, depthWrite: false }), EYES * 2 + 2), m = new THREE.Matrix4(), size = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), qq = new THREE.Quaternion();
  eyes.frustumCulled = false;
  eyes.renderOrder = 6;
  eyes.visible = false;
  root.add(eyes);
  const pairs = Array.from({ length: EYES }, (_, i) => { const a = i / EYES * Math.PI * 2 + .3 * Math.sin(i * 5), r = 15.2 + 2.6 * Math.abs(Math.sin(i * 3.7)), x = ax * .4 + Math.cos(a) * r, z = az * .4 + Math.sin(a) * r; return { x, y: W.groundH(x, z) + .45 + .35 * Math.abs(Math.sin(i * 2.1)), z, wide: .035 + .02 * Math.abs(Math.sin(i)), seed: i * 1.7 }; }).filter(p => p.z > W.streamZ(p.x) + 2);
  function gleam(dt) {
    n.eyes += ((n.eyesOn ? 1 : 0) - n.eyes) * (1 - Math.exp(-dt * 1.1));
    const seen = boar.state !== 'gone' && boar.state !== 'butts';
    eyes.visible = n.eyes > .01 || seen;
    if (!eyes.visible) return;
    pairs.forEach((p, i) => {
      const d = Math.hypot(p.x - eye.x, p.z - eye.z) || 1, rx = (p.z - eye.z) / d, rz = -(p.x - eye.x) / d, blink = Math.sin(n.clock * .7 + p.seed) > .93 || Math.sin(n.clock * .23 + p.seed * 3) < -.75 ? .04 : 1, s = Math.max(.011, d * .0011) * n.eyes;
      for (const k of [-1, 1]) eyes.setMatrixAt(i * 2 + (k + 1) / 2, m.compose(v.set(p.x + rx * p.wide * k, p.y, p.z + rz * p.wide * k), camera.quaternion, size.set(s, s * blink, s)));
    });
    for (let i = pairs.length * 2; i < EYES * 2 + 2; i++) eyes.setMatrixAt(i, m.makeScale(0, 0, 0));
    if (seen) { // and the boar's own, as long as he looks this way
      const { at, turn } = boar, sin = Math.sin(turn), cos = Math.cos(turn), d = Math.hypot(at.x - eye.x, at.z - eye.z) || 1, this_way = (sin * (eye.x - at.x) + cos * (eye.z - at.z)) / d, s = Math.max(.016, d * .0017) * smooth(-.1, .4, this_way);
      for (const k of [-1, 1]) eyes.setMatrixAt(EYES * 2 + (k + 1) / 2, m.compose(v.set(at.x + sin * .60 + cos * .085 * k, at.y + .60, at.z + cos * .60 - sin * .085 * k), camera.quaternion, size.set(s, s, s)));
    }
    eyes.instanceMatrix.needsUpdate = true;
  }

  // ---------- the smallest demon ----------
  const tiny = createTiny();
  function createTiny() {
    const { object, mixer, clips } = tinyModel, group = new THREE.Group(), seat = belong(object, engine.U, { radius: .2 }), bones = {}, at = new THREE.Vector3(), warm = { value: 0 };
    object.traverse(x => { if (x.isBone) bones[x.name] = x; if (x.isMesh) { x.frustumCulled = false; const mat = x.material; mat.roughness = .85; mat.metalness = 0; mat.emissiveMap = mat.map; mat.emissive = new THREE.Color(1, .46, .16); mat.emissiveIntensity = 0; warm.material = mat; } });
    group.add(object, seat.shade);
    root.add(group);
    let playing = null, turn = 0, speed = 0, path = [], done = null, pace = 1, doing = 'crouch', reach = 0, look = 0, cold = 1, time = 0, wave = 9, rest = 1, shakes = 0, late = 0, rubs = 0;
    // Bones that code turns, and how the movement last set them. The crouching movement stands still, and then three.js never sets them again: whatever is
    // added to them would add up from frame to frame, until his head turns all the way round. So they are put back first, in every frame.
    const turned = ['Head', 'Spine', 'Spine01', 'Spine02', ...['Left', 'Right'].flatMap(s => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map(b => s + b))].filter(name => bones[name]).map(name => ({ bone: bones[name], was: bones[name].quaternion.clone() }));
    function play(name, fade = .25, rate = 1, from) { const a = mixer.clipAction(clips[name]); a.timeScale = rate; if (playing === a) return; const old = playing; a.reset(); if (from !== undefined) a.time = from; a.timeScale = rate; a.play(); if (old) old.crossFadeTo(a, fade, false); playing = a; }
    // one bone is turned so that the next one lies in this direction
    function aim(bone, next, x, y, z, k) {
      if (!bone || !next || k < .01) return;
      bone.updateMatrixWorld(true);
      v.setFromMatrixPosition(next.matrixWorld).sub(w.setFromMatrixPosition(bone.matrixWorld)).normalize();
      q.setFromUnitVectors(v, w.set(x, y, z).normalize());
      q.slerp(qq.identity(), 1 - k);
      bone.parent.getWorldQuaternion(qq);
      bone.quaternion.premultiply(q.premultiply(qq.clone().invert()).multiply(qq));
      bone.updateMatrixWorld(true);
    }
    const him = {
      looksUp: 0, // radians: up to whoever kneels in front of it
      group, at, warm, get busy() { return path.length > 0; }, get turn() { return turn; },
      head: () => v.setFromMatrixPosition(bones.Head.matrixWorld),
      appear([x, z], [fx, fz], what = 'crouch') { at.set(x, W.floorAt(x, z), z); turn = Math.atan2(fx - x, fz - z); group.visible = true; path = []; speed = 0; doing = what; cold = 1; wave = 9; rest = .6; reach = look = shakes = late = rubs = 0; mixer.stopAllAction(); playing = null; warm.value = 0; },
      vanish() { group.visible = false; path = []; done = null; },
      goes(points, then, fast = .6) { path = points.map(p => [...p]); done = then ?? null; pace = fast; doing = 'stand'; },
      does(what) { doing = what; },                    // crouch: his hands to the warmth; stand
      calms(k) { cold = k; },                          // 1: it is very cold; the smaller, the longer the pauses, and at 0 it has stopped
      get cold() { return { shakes, late, rubs, wave, rest, turned }; }, // for tests
      face(x, z) { him.to = [x, z]; }, to: null,
      update(dt) {
        if (!group.visible) return;
        time += dt;
        const goal = path[0];
        if (goal) {
          const gx = goal[0] - at.x, gz = goal[1] - at.z, d = Math.hypot(gx, gz), to = Math.atan2(gx, gz);
          turn += clamp(Math.atan2(Math.sin(to - turn), Math.cos(to - turn)), -dt * 7, dt * 7);
          speed += (pace - speed) * (1 - Math.exp(-dt * 7));
          at.x += Math.sin(turn) * speed * dt; at.z += Math.cos(turn) * speed * dt;
          play(pace > 1.2 ? 'run' : 'sneak', .2, pace > 1.2 ? 1.5 : 1.1);
          if (d < .12 + speed * dt) { path.shift(); if (!path.length) { const then = done; done = null; then?.(); } }
        } else {
          speed = 0;
          if (him.to) { const to = Math.atan2(him.to[0] - at.x, him.to[1] - at.z); turn += clamp(Math.atan2(Math.sin(to - turn), Math.cos(to - turn)), -dt * 2.2, dt * 2.2); }
          if (doing === 'crouch') play('back_off', .35, 0, .02); else play('stand', .3);
        }
        at.y = W.floorAt(at.x, at.z);
        for (const b of turned) b.bone.quaternion.copy(b.was);
        mixer.update(dt);
        for (const b of turned) b.was.copy(b.bone.quaternion);
        seat.place(at.x, at.y, at.z, turn);
        object.updateMatrixWorld(true);
        // both hands held out to the warmth
        const sits = !goal && doing === 'crouch', soon = k => 1 - Math.exp(-dt * k);
        reach += ((sits ? 1 : 0) - reach) * soon(4);
        // It shivers in waves, as one does, with pauses in between; the warmer it gets, the longer they are.
        wave += dt;
        if (wave > WAVE + rest) { wave = cold > .04 ? 0 : 9; rest = (PAUSE[0] + (PAUSE[1] - PAUSE[0]) * (.5 + .5 * Math.sin(time * 7.3))) / Math.max(.18, cold); }
        const swell = wave < WAVE ? Math.sin(Math.PI * wave / WAVE) ** .7 : 0, less = calm ? .3 : 1;
        shakes += (swell * Math.min(1, .35 + cold) * reach - shakes) * soon(16);
        late += (shakes - late) * soon(7);             // his head comes a little later
        rubs += ((wave > WAVE + .15 && wave < WAVE + rest - .2 && cold > .04 && sits ? 1 : 0) - rubs) * soon(5);
        const sin = Math.sin(turn), cos = Math.cos(turn), tense = Math.max(shakes, .25 * cold * reach), rub = Math.sin(time * 9.5);
        const lean = (bone, forward, aside) => { if (bone) { bone.rotateX(forward); bone.rotateZ(aside); } };
        for (const [name, share] of [['Spine02', .4], ['Spine01', .35], ['Spine', .25]]) lean(bones[name], share * (.10 * tense), share * TREMBLES * shakes * less * Math.sin(time * 58));
        object.updateMatrixWorld(true);
        for (const [side, s] of [['Left', 1], ['Right', -1]]) { // his left is at +x of the model
          aim(bones[side + 'Shoulder'], bones[side + 'Arm'], cos * s, .12 + .62 * tense, -sin * s, .85 * reach); // drawn up to his ears
          const out = s * lerp(.16, -.02, Math.max(tense, rubs)), up = lerp(.16, .30, rubs), stroke = .13 * rubs * rub * s; // close to his body while it shakes him; and then he rubs his hands
          aim(bones[side + 'Arm'], bones[side + 'ForeArm'], sin * .75 + cos * out * 1.3, -.62 - .25 * tense, cos * .75 - sin * out * 1.3, reach);
          const inward = lerp(-out * .45, -s * .52, Math.max(rubs, .5 * tense));
          aim(bones[side + 'ForeArm'], bones[side + 'Hand'], sin + cos * inward + sin * stroke, up + stroke * .5, cos - sin * inward + cos * stroke, reach);
        }
        if (bones.Head) lean(bones.Head, (him.looksUp - .06) * reach + HEAD * .55 * late * less * Math.sin(time * 41 - 1.1), HEAD * .8 * late * less * Math.sin(time * 47 - 1.4));
        warm.material.emissiveIntensity = warm.value;
      },
    };
    him.vanish();
    return him;
  }
  // a coal in a clay bowl
  const clay = new THREE.Group(), coal = new THREE.Group(), embers = [[0, 0, .024], [.022, .012, .015], [-.018, .016, .014], [.004, -.022, .015]].map(([x, z, r], i) => { const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(), toneMapped: false })); lump.position.set(x, r * .3, z); lump.rotation.set(i, i * 2, 0); coal.add(lump); return lump.material.color; });
  clay.add(new THREE.Mesh(new THREE.LatheGeometry([[.001, .008], [.040, .006], [.066, .030], [.078, .052], [.070, .052], [.058, .032], [.001, .018]].map(p => new THREE.Vector2(...p)), 20), new THREE.MeshStandardMaterial({ color: 0x9a5632, roughness: .85, metalness: 0, side: THREE.DoubleSide })));
  const bowl = body(clay, .09);
  root.add(coal);

  // ---------- the state ----------
  let n;
  const fresh = () => ({ tale: {}, night: 0, step: '', time: 0, clock: 0, idle: 0, fire: .8, shown: 0, flare: 0, dark: 0, carries: false, ghee: 0, pours: -1, sent: 0, through: 0, group: 0, fails: 0, half: false, wiping: false, eyes: 0, eyesOn: false, said: new Set(), led: 0, ledTo: null, seen: 0, hasCoal: false, waits: 0, stream: 0, given: false, warms: 0, missed: 0, kinder: false, crackles: 0, whisper: 0, heard: 0, wood: 0, low: false });
  const go = step => { n.step = step; n.time = n.idle = 0; }, lead = (x, y, z, seconds, pull = 1.5) => { n.led = seconds; n.ledTo = [x, y, z, pull]; }, near = (x, z) => Math.hypot(x - player.x, z - player.z);
  function mutter(what) { const id = MUTTERS[what]; if (n.said.has(id) || !director.quiet || director.expecting) return false; n.said.add(id); o.say(id); return true; }

  // ---------- the fire ----------
  function loses(k, what) {
    if (!n.night || n.wiping || n.step !== 'watch') return;
    n.fire = Math.max(ctx.tour.drives ? STAYS : 0, n.fire - k * (n.fails ? .72 : 1));
    n.through++;
    n.dark = 1;
    sound.play(what === 'boar' ? 'slide' : 'slap', .9);
    sound.play('hiss', what === 'leaves' ? .4 : .7);
    if (what === 'boar') { n.flare = .8; player.shake = Math.max(player.shake, calm ? 0 : .5); hud.buzz(60); } else hud.buzz(20);
    if (n.through === (n.night === 1 ? 1 : 3)) later(1.4, () => mutter(n.night === 1 ? 'boars' : 'throwers'));
  }
  function burns(dt) {
    const wet = RAIN[n.night];
    if (n.step === 'watch' && !n.wiping) n.fire = Math.max(ctx.tour.drives ? STAYS : 0, n.fire - dt * (LOSES.night + LOSES.rain * wet) * (n.fails ? .7 : 1));
    if (n.step === 'teeth' || n.step === 'found' || n.step === 'coal' || n.step === 'sits') n.fire = Math.max(.42, n.fire - dt * LOSES.night);
    // one of the sages pours ghee when it gets low, now and then
    n.ghee -= dt;
    if (n.fire < LOW && n.ghee < 0 && n.step === 'watch') { n.ghee = n.fails ? 13 : 21; pours(GHEE); }
    if (n.fire < LOW && !n.low && n.step === 'watch') { n.low = true; later(1.2, () => mutter('wood')); }
    if (n.fire > .5) n.low = false;
    if (n.fire <= EMBER && n.step === 'watch' && !n.wiping) shields();
    n.shown += (n.fire - n.shown) * (1 - Math.exp(-dt * 2.4));
    n.flare *= Math.exp(-dt * 1.6);
    n.dark *= Math.exp(-dt * 2.2);
    const size = n.shown;
    fire.burn.value = clamp(.10 + 1.0 * size ** .8 + .45 * n.flare - .35 * n.dark);
    fire.coals.value = .45 + .55 * size;
    fire.smoke.value = .22 + .5 * n.dark + .25 * (1 - size);
    onFire.forEach((log, i) => log.put(ax + .13 * Math.cos(i * 2.1), ay + TOP + .01 + .05 * i, az + .13 * Math.sin(i * 2.1), i * 1.9, .12 * Math.sin(i * 3), 0, .82));
    sound.near('fire', .30 + .85 * size, clamp(((ax - player.x) * Math.cos(player.yaw) - (az - player.z) * Math.sin(player.yaw)) / 6, -.7, .7));
    if ((n.crackles -= dt) < 0) { n.crackles = .3 + .3 * Math.random(); ears.hear(ax + .3 * (Math.random() - .5), ay + TOP + .2, az + .3 * (Math.random() - .5), 'fire', .8); }
  }
  // The old sage gets up with his brass vessel. He does it by himself, and nobody has to ask.
  function pours(k) {
    if (n.pours >= 0) return;
    n.pours = 0;
    sage.does('stand');
    later(.9, () => { sound.play('pour', .35); });
    later(1.5, () => { sound.play('ghee', .8); n.fire = Math.min(1, n.fire + k); n.flare = Math.max(n.flare, .7); });
    later(3.2, () => { n.pours = -1; vessel.hide(); if (n.step !== 'lit') { sage.does('sit'); } });
  }
  function holdsVessel(dt) {
    if (n.pours < 0) return;
    n.pours += dt;
    const a = sage.turn, sin = Math.sin(a), cos = Math.cos(a), k = smooth(.2, .9, n.pours) * smooth(3.2, 2.5, n.pours), tip = smooth(.9, 1.3, n.pours) * smooth(2.6, 2.2, n.pours);
    sage.hand.hold(sage.at.x + sin * lerp(.25, .62, k) - cos * .16, sage.at.y + lerp(.9, 1.22, k), sage.at.z + cos * lerp(.25, .62, k) + sin * .16);
    sage.hand.grasp(v);
    vessel.put(v.x + sin * .04, v.y - .25, v.z + cos * .04, a + Math.PI / 2, 0, -1.05 * tip, 1, false);
    if (n.pours > 3.1) sage.hand.rest();
  }
  // It is nearly out. He stands over it with his own body, and that night begins again from its middle.
  function shields() {
    n.wiping = true;
    n.fails++;
    boar.easy = 1 + .35 * n.fails;
    throwers.easy = 1 + .3 * n.fails;
    sage.does('stand');
    sage.walk([[ax - 1.0, az - .55]], () => sage.face(ax, az), { fast: 2.2 });
    grumpy.does('stand');
    sound.play('puff', .8);
    lead(ax, ay + .9, az, 2.2, 2.4);
    later(2.4, () => { const { night, fails } = n; ctx.wipe(() => begins(night, true, fails)); });
  }

  // ---------- wood ----------
  const stack = things.add({
    at: PILE, size: .7, mark: [PILE[0], PILE[1] + .55, PILE[2]], low: true, word: 'Take the wood', icon: 'wood',
    ready: () => n?.step === 'watch' && !n.carries && !n.wiping && n.fire < .93,
    use() { n.carries = true; bow.take(false); sound.play('lay', .6); hud.buzz(); n.wood = 0; bundle.put(PILE[0], PILE[1] - .1, PILE[2], player.yaw); },
  });
  const feeds = things.add({
    at: [ax, ay + .75, az], size: 1.0, mark: [ax, ay + 1.6, az], word: 'Feed the fire', icon: 'flame',
    ready: () => n?.carries && n.wood > .3,
    use() {
      n.carries = false;
      player.burden = false;
      glide(bundle, [ax, ay + TOP + .16, az, player.yaw + 1.2, .1, 0, .9], .55, () => { bundle.hide(); n.fire = Math.min(1, n.fire + WOOD); n.flare = .9; sound.play('catch', .8); sound.play('lay', .6); hud.buzz(30); }, .35);
      later(.35, () => bow.take(true));
    },
  });
  function carriesWood(dt) {
    if (!n.carries) return;
    n.wood += dt;
    player.burden = true;
    const h = beforeEyes(.02, -.44 + .012 * Math.sin(player.stride * Math.PI), -.70), k = 1 - Math.exp(-dt * 13), [x, y, z] = bundle.at;
    bundle.put(lerp(x, h.x, k), lerp(y, h.y, k), lerp(z, h.z, k), player.yaw + Math.PI / 2, 0, 0, .95);
  }

  // ---------- a night ----------
  function begins(night, middle = false, fails = 0) {
    const said = n?.night === night ? n.said : new Set();
    n = Object.assign(fresh(), { night, half: middle, fails, said, fire: middle ? .62 : night === 1 ? .18 : .82 });
    n.shown = n.fire;
    director.forget();
    o.hides();
    Object.assign(sky, { clear: 1, dusk: 0, night: 1, rain: RAIN[night], cut: true });
    fire.group.visible = true;
    boar.vanish();
    throwers.clear();
    throwers.eyes = night === 3 ? DIM : 1;
    if (fails) { boar.easy = 1 + .35 * fails; throwers.easy = 1 + .3 * fails; }
    tiny.vanish();
    bowl.hide(); bundle.hide(); vessel.hide();
    coal.visible = false;
    for (const [who, key] of [[sage, 'sage'], [grumpy, 'grumpy'], [nandan, 'nandan']]) { o.put(who, ROUND[key], W.ALTAR, night === 1 && !middle && key === 'sage' ? 'stand' : 'sit'); who.watch(true); who.face(ax, az); }
    grumpy.sleeps = false;
    o.stand(...STANDS, ax, ay + .9, az);
    player.burden = false;
    player.pace = player.ease = 1;
    bow.begin();
    bow.take(true);
    bow.onLand = (target, what, tip) => arrow(target, tip, what);
    hud.setVoice('Listen');
    sound.mood({ night_drone: .50, sages_hum: .34 }, 5);
    n.ghee = 12;
    if (night === 1 && !middle) lit(); else { go('watch'); n.sent = 0; n.group = middle && night > 1 ? Math.ceil(GROUPS[night].length / 2) - 1 : 0; if (middle && night === 1) n.sent = 1; n.next = 2.6; n.eyesOn = true; if (!middle) lead(EDGE.west[0], .6, EDGE.west[1], 0); }
  }
  function lit() { // the only night on which they speak: the fire is lit, and then there are the eyes
    go('lit');
    bow.take(false);
    later(.8, () => pours(.62));
    later(2.6, () => { sound.play('catch', .9); });
    later(4.4, () => { const l = o.speaks(sage, '2e01'); later(l + .5, () => {
      n.eyesOn = true;
      sound.play('owl', .4);
      lead(EDGE.west[0], .5, EDGE.west[1], 3.4, 1.3);
      later(1.7, () => { const k = o.say('2e02'); later(k + .5, () => { const j = o.speaks(sage, '2e03'); later(j + .7, () => { sage.does('sit'); go('watch'); n.next = .4; bow.take(true); }); }); });
    }); });
  }
  function watches(dt) {
    if (n.wiping) return;
    n.next -= dt;
    if (ctx.tour.drives && (n.carries || n.tale.wood)) n.next = Math.max(n.next, 1); // in story mode the next ones wait until he is back with the wood
    if (n.night === 1) {
      if (boar.state !== 'gone' || n.next > 0) return;
      if (n.sent >= BOARS.length) { calms(); return; }
      const [from, pace] = BOARS[n.sent++];
      boar.comes(EDGE[from], pace * (n.fails ? .82 : 1));
      n.next = 1.8;
      lead(EDGE[from][0], .6, EDGE[from][1], n.sent === 1 ? 2.6 : 1.7, 1.8); // he turns his head to where it grunts
      if (n.sent === 1) { later(1.4, () => hud.hint('An arrow before his feet', 6)); }
      return;
    }
    const groups = GROUPS[n.night];
    if (throwers.about === 0 && n.next <= 0) {
      if (n.group >= groups.length) { calms(); return; }
      const group = groups[n.group++];
      group.forEach((from, i) => { const [x, z] = EDGE[from]; throwers.send([x + .6 * Math.sin(i * 3 + n.group), z + .6 * Math.cos(i * 2)], 2.2 + 1.6 * i); });
      sound.play('whispers', .55, 0, undefined, undefined, .7 * Math.sign(EDGE[group[0]][0] - player.x || 1));
      n.next = 3.2;
      n.idle = 0;
      if (n.group === 1 && n.night === 2) { lead(EDGE[group[0]][0], .7, EDGE[group[0]][1], 2.2, 1.6); }
      if (n.group === 1 && n.night === 3) later(1.5, () => hud.hint(phone ? 'Hold Listen' : 'Hold Q to listen', 7));
    }
    if (n.night === 3) { // who has not found them after a while remembers that he can hear them
      n.idle = ears.on ? 0 : n.idle + dt;
      if (n.idle > 14 && throwers.coming) { n.idle = -20; if (!mutter('rain')) hud.hint(phone ? 'Hold Listen' : 'Hold Q to listen', 6); }
    }
  }
  function calms() {
    go('calm');
    bow.fades(); // nothing hangs about in the quiet, or beside the smallest demon
    n.eyesOn = false;
    n.fire = Math.max(n.fire, .5);
    if (n.night === 3) { later(2.4, teeth); return; }
    later(3.6, () => { if (!n.carries) sound.play('owl', .35); });
    later(4.4, () => ctx.wipe(() => o.night(n.night + 1)));
  }
  // On the third night nobody has to fail first: it gets easier as soon as it is hard for him. It stays so until the morning.
  function kinder() {
    if (n.kinder || n.night !== 3 || n.step !== 'watch' || !(n.fire < KINDER.fire || n.missed >= KINDER.misses)) return;
    n.kinder = true;
    throwers.eyes = DIM * KINDER.eyes;
    throwers.easy = Math.max(KINDER.aim, 1 + .3 * n.fails);
  }
  function arrow(target, tip, what) {
    if (!n?.night || !tip) return;
    const before = throwers.fled;
    if (what !== 'nothing') { boar.shot(tip.x, tip.z); throwers.shot(tip.x, tip.z); }
    if (!target && throwers.fled === before) n.missed++;
    if (n.step === 'teeth' && Math.hypot(tip.x - HIDES[0], tip.z - HIDES[1]) < 2.9) frightens();
  }

  // ---------- one sound that is different ----------
  function teeth(back = false) {
    go('teeth');
    sky.rain = .30;
    n.fire = Math.max(n.fire, .6);
    tiny.appear(back ? RUNS : HIDES, W.ALTAR);
    tiny.face(ax, az);
  }
  function frightens() { // an arrow in the wood: he is gone, and after a while he creeps back, because it is so cold
    if (tiny.busy || n.scared > 0) return;
    n.scared = 1;
    sound.play('small_feet', .9);
    sound.play('demon_hurt', .25);
    tiny.goes([RUNS], () => later(3.5, () => tiny.goes([HIDES], () => { tiny.does('crouch'); tiny.face(ax, az); n.scared = 0; }, .55)), 2.6);
  }
  const alone = () => near(tiny.at.x, tiny.at.z), beside = () => ['found', 'coal', 'sits'].includes(n.step) && !(n.step === 'coal' && (alone() > 2.6 || Math.hypot(player.vx, player.vz) > .5)); // he kneels down to it
  function finds() {
    go('found');
    bow.take(false);
    sound.near('teeth', .25, 0);
    lead(tiny.at.x, tiny.at.y + .42, tiny.at.z, 3.0, 2.2);
    later(.9, () => { tiny.face(player.x, player.z); const a = o.say('2e04'); later(a + .7, () => { const b = o.say('2e05'); later(b + .5, () => { tiny.face(ax, az); const c = o.say('2e06'); later(c + .4, () => { go('coal'); }); }); }); });
  }
  const takeCoal = things.add({
    at: [ax, ay + .72, az], size: 1.0, mark: [ax, ay + 1.55, az], word: 'Take one coal', icon: 'flame', hold: 1.2,
    ready: () => n?.step === 'coal' && !n.hasCoal,
    use() { n.hasCoal = true; n.waits = n.stream = 0; sound.play('stick', .5); sound.play('sparks', .4); hud.buzz(); n.flare = .4; bowl.put(ax, ay + TOP + .15, az, 0, 0, 0, 1, false); },
  });
  const gives = things.add({
    at: [0, -50, 0], size: .8, mark: [0, -50, 0], low: true, word: 'Give it the coal', icon: 'hand', kneel: .7,
    ready() { const { x, y, z } = tiny.at; gives.at[0] = gives.mark[0] = x; gives.at[1] = y + .25; gives.mark[1] = y + .95; gives.at[2] = gives.mark[2] = z; return n?.step === 'coal' && n.hasCoal && !n.given; },
    use() {
      n.given = true;
      hud.buzz();
      const l = o.say('2e07'), dx = player.x - tiny.at.x, dz = player.z - tiny.at.z, d = Math.hypot(dx, dz) || 1, x = tiny.at.x + dx / d * .30, z = tiny.at.z + dz / d * .30;
      tiny.face(player.x, player.z);
      glide(bowl, [x + dx / d * .32, W.floorAt(x, z) + .005, z + dz / d * .32, 0, 0, 0, 1], .7, () => glide(bowl, [x, W.floorAt(x, z) + .005, z, 0, 0, 0, 1], .8, null, 0), .02); // set down, and then pushed over
      doDeed('coalGiven');
      later(1.1, () => lead(tiny.at.x, tiny.at.y + .40, tiny.at.z, 9, 1.6)); // and then he looks into its face
      later(l + .6, () => { go('sits'); sound.play('small_feet', .12, 0, .3); later(2.2, () => { const k = o.say('2e08'); later(k + 2.6, over); }); });
    },
  });
  function smallest(dt) {
    if (!tiny.group.visible) return;
    const { x, y, z } = tiny.at, d = alone();
    if (n.step === 'teeth') {
      if ((n.heard -= dt) < 0) { n.heard = .26; if (!(n.scared > 0)) ears.hear(x + .04 * Math.random(), y + .42, z, 'teeth', 1); }
      sound.near('teeth', n.scared > 0 ? 0 : .95 * smooth(15, 1.5, d) + .10, .8 * ((x - player.x) * Math.cos(player.yaw) - (z - player.z) * Math.sin(player.yaw)) / (d || 1));
      const off = Math.atan2(player.x - x, player.z - z) - player.yaw;
      if (!(n.scared > 0) && !tiny.busy && d < 3.4 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < .8 && director.quiet) finds();
    } else if (n.step === 'found' || n.step === 'coal') {
      sound.near('teeth', .28, 0);
      if (n.step === 'coal' && !things.working && !(ctx.tour.drives && n.tale.gives !== false)) { // he does not give it anything: after a while it has warmed its hands and goes
        n.waits += dt;
        if (o.shown()) n.stream += dt;
        if ((n.stream > GOES.shown || n.waits > (ctx.tour.drives ? GOES.asked : GOES.most)) && director.quiet) { go('sits'); sound.near('teeth', 0, 0); tiny.calms(.3); tiny.goes([RUNS], () => { tiny.vanish(); later(1.2, over); }, .7); }
      }
    } else sound.near('teeth', 0, 0);
    tiny.looksUp += ((beside() && (n.step !== 'coal' || n.given) ? .30 : .04) - tiny.looksUp) * (1 - Math.exp(-dt * 2.5));
    if (n.given) { n.warms += dt; tiny.calms(Math.max(0, 1 - n.warms / WARMS)); tiny.warm.value += (.55 - tiny.warm.value) * (1 - Math.exp(-dt * .9)); }
    tiny.update(dt);
  }
  function holdsCoal(dt) {
    if (n.hasCoal && !n.given) { const h = beforeEyes(.05, -.26 + .008 * Math.sin(player.stride * Math.PI), -.55), k = 1 - Math.exp(-dt * 12), [x, y, z] = bowl.at; bowl.put(lerp(x, h.x, k), lerp(y, h.y, k), lerp(z, h.z, k), player.yaw, 0, 0, 1, false); player.burden = true; }
    coal.visible = n.hasCoal;
    if (coal.visible) { coal.position.set(bowl.at[0], bowl.at[1] + .040, bowl.at[2]); embers.forEach((c, i) => { const k = .75 + .25 * Math.sin(n.clock * (2.1 + i * .7) + i * 2); c.setRGB(2.6 * k, .52 * k * k, .06 * k); }); }
    if (n.given) player.burden = false;
  }
  function over() { go('over'); leaves(); ctx.wipe(() => { stop(); o.next(); }); }
  function leaves() { sound.near('teeth', 0, 0); sound.near('hooves', 0, 0); }
  function stop() {
    if (!n) return;
    leaves();
    n.step = ''; n.night = 0; n.eyesOn = false; n.eyes = 0;
    eyes.visible = false;
    boar.vanish(); throwers.clear(); tiny.vanish(); bowl.hide(); bundle.hide(); vessel.hide(); coal.visible = false;
    player.burden = false;
    bow.onLand = null;
    bow.take(false);
    bow.clear();
    sound.mood({ night_drone: 0, sages_hum: 0, night: 0 }, 3);
  }

  const goal = { mark: [0, 0, 0], near: 0 }, looks = { yaw: 0, pitch: 0, pull: 1.4 }, mark = (x, y, z, d = 0) => { goal.mark[0] = x; goal.mark[1] = y; goal.mark[2] = z; goal.near = d; return goal; };
  const nights = {
    use: { stack, feeds, takeCoal, gives }, fire, boar, throwers, tiny, get state() { return n; }, MUTTERS: { teeth: MUTTERS.teeth, coal: MUTTERS.coal }, // when he mutters is said in src/help.js
    get WHERE() { return NOTES; },
    get size() { return n?.night ? n.shown + .25 * n.flare - .18 * n.dark : fire.group.visible ? .55 : 0; },
    arrange() { stop(); fire.group.visible = false; onFire.forEach(l => l.hide()); n = fresh(); },
    begin(night) { begins(night); }, // teeth: straight to the end of the third night, for trying
    toTeeth() { begins(3); director.restart(); n.eyesOn = false; teeth(); },
    // the fire goes on burning into the morning
    embers(k) { fire.group.visible = true; n.shown = n.fire = k; fire.burn.value = .10 + k ** .8; fire.coals.value = .45 + .55 * k; fire.smoke.value = .35; onFire.forEach((log, i) => log.put(ax + .13 * Math.cos(i * 2.1), ay + TOP + .01 + .05 * i, az + .13 * Math.sin(i * 2.1), i * 1.9, 0, 0, .8)); },
    // for test pictures: the fire burns, nobody comes; or the smallest demon with its own coal
    still(small) { go('watch'); n.wiping = true; n.fire = n.shown = .8; n.eyes = 1; n.eyesOn = true; bow.take(false); if (small) { go('sits'); n.given = n.hasCoal = true; tiny.appear(HIDES, [7.6, -7.4]); tiny.face(9.0, -10.6); bowl.put(9.62, W.floorAt(9.62, -9.6), -9.6); } },
    get runs() { return !!n?.step && n.night > 0; },
    get busy() { return !['watch', 'teeth', 'coal'].includes(n.step); },
    get low() { return nights.runs && tiny.group.visible && beside() ? .80 : 0; },
    word: () => null, command: () => false,
    // Where the help that grows leads him: to the smallest demon, though not while it has run away and creeps back; then to the coals; and back with one of them.
    leads: () => n.step === 'teeth' ? n.scared > 0 ? null : mark(HIDES[0], .95, HIDES[1], 2) : n.hasCoal ? mark(tiny.at.x, tiny.at.y + .95, tiny.at.z, 1.5) : mark(ax, ay + 1.55, az, 2.2),
    // he should find it out by himself: no light shows him the place at once
    get byHimself() { return nights.runs && (n.step === 'teeth' || n.step === 'coal' && !n.hasCoal); },
    // at night the firefly shows where the story goes on
    goal() {
      if (n.carries) return mark(ax, ay + 1.6, az);
      if (n.step === 'watch' && n.fire < LOW + .06) return mark(PILE[0], PILE[1] + .55, PILE[2]);
      if (n.step === 'coal' && n.hasCoal) return nights.leads();
      return null;
    },
    guide() {
      if (!(n.led > 0) || input.looking || Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .003 || bow.state.drawing) return null;
      const [x, y, z, pull] = n.ledTo;
      return Object.assign(looks, { yaw: Math.atan2(player.x - x, player.z - z), pitch: Math.atan2(y - eye.y, near(x, z)), pull });
    },
    update(dt) {
      if (!nights.runs) { fire.group.visible && props.update(dt); return; }
      n.clock += dt;
      n.time += dt;
      n.led = Math.max(0, n.led - dt);
      if (n.step === 'watch') { watches(dt); kinder(); }
      burns(dt);
      holdsVessel(dt);
      carriesWood(dt);
      holdsCoal(dt);
      props.update(dt);
      boar.update(dt);
      throwers.update(dt);
      smallest(dt);
      gleam(dt);
      sound.near('night', .42 * (1 - .7 * (sky.rain ?? 0)), 0);
      bow.update(dt); // also while the sage shields the fire, or arrows would stand still in the air
    },
    pixels(height) { fire.pixels.value = height; },
    leave() { boar.leave(); throwers.leave(); bow.onLand = null; eyes.geometry.dispose(); NIGHT_MODELS.forEach(unloadModel); },
  };
  n = fresh();
  return nights;
}
