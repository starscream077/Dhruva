// The work at the ashram: milking the cow, carrying water, cooking. Each job is a station; ashram.day.js says when it is its turn
// (`now`) and hears through `done(name)` that it is finished. Nothing here speaks.
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { dress } from '../engine/materials.js';
import { makeFire, makeBlaze } from '../engine/effects.js';
import { belong } from '../lit.js';
import { createProps } from '../props.js';
import { createCow, bend } from '../creatures.js';
import { loadModel, loadShape, unloadModel } from '../models.js';

export const WORK_MODELS = ['cow', 'pot', 'yoke_pots', 'cauldron'];
export const WORK_SOUNDS = ['moo', 'snort', 'milk', 'bell', 'fill', 'empty', 'slosh', 'splash', 'stew', 'fire', 'hiss', 'sparks', 'lay'];

// milking
const TEATS = [W.COW[0] + .07, .60, W.COW[1] - .55];   // x, height above the ground, z
const SQUIRTS = 14;                                    // even ones, until the pot is full
const QUICK = .30, SLOW = 1.5, EVEN = .36;             // seconds between two taps; how far a tap may be off the beat, as a share of it
// the yoke, in metres of the model
const POLE = .585, HANGS = .52, PIVOT = .535, NECK = [.206, .238]; // heights in the neck of a pot between which one sees the water
const SIZE = 1.25;                                     // how much bigger it is in the game
const SPILLS = .30;                                    // radians: a pot that swings further loses water
const ENOUGH = .50;                                    // so much of a full yoke has to arrive in the jar
// cooking
const ROUNDS = 4, HOT = 2.6;                           // how often it has to be stirred; seconds from the first hiss until it burns
const PUT = [W.HEARTH[0] - 1.15, W.HEARTH[1] + .85];   // where the milk is put down
const BY_FIRE = 2.4;                    // metres from the kitchen fire where he may put it down
const BY_POT = .74, LOW = .60;                         // where he kneels to stir: metres from the middle of the pot, and how far he goes down
// his arms at work. No arm grows: what is too far away he only reaches for
const ARM = { elbow: [1, -.45, 0], lean: .30, honest: true }, STIRS = { elbow: [1, -.45, 0], lean: .27, honest: true }, CARRIES = { elbow: [1, -.6, 0], lean: .34, honest: true };
const LADLE = 3.75;                                   // where the ladle leans when nobody stirs
const RIVER = [W.LANDING[0], W.LANDING[1] - 1.0];

export async function createWork(ctx, { root, tex, touch, blocks, done }) {
  const { engine, player, things, sound, hud, phone } = ctx, { camera, U } = engine, eye = camera.position, ground = W.groundH;
  const [cowModel, potShape, yokeShape, ironShape] = await Promise.all([loadModel('cow'), loadShape('pot', { bright: .8, metal: 0 }), loadShape('yoke_pots', { bright: .85, metal: 0 }), loadShape('cauldron', { bright: .70, metal: .5 })]);
  const { copies, body, pickUp, glide, beforeEyes, ...props } = createProps({ engine, root });
  let now = '', time = 0, s;

  // ---------- hands ----------
  const up = new THREE.Vector3(), along = new THREE.Vector3(), out = new THREE.Vector3(), p = new THREE.Vector3(), right = new THREE.Vector3(), ahead = new THREE.Vector3();
  // a hand closes around something that runs along `up`, at the point p. way: 1 the right hand, -1 the left one
  function grab(hand, way, curl = 2.3, arm = ARM) {
    along.addScaledVector(up, -along.dot(up)).normalize();
    out.crossVectors(along, up).multiplyScalar(way);
    hand.reach(p.x + out.x * .014, p.y + out.y * .014, p.z + out.z * .014, out.toArray(), along.toArray(), curl, .95, arm);
  }
  // water, milk or soup in a pot, seen from above
  function liquid(radius, color, rough) {
    const g = new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(...color), roughness: rough, metalness: 0 })), holder = new THREE.Group();
    holder.add(mesh);
    const seat = belong(holder, U, { radius: .01 });
    root.add(holder);
    holder.visible = false;
    return { mesh, holder, put(x, y, z, size = 1) { holder.visible = true; mesh.scale.set(size, 1, size); seat.place(x, y, z); holder.position.set(x, y, z); }, hide() { holder.visible = false; } };
  }

  // ---------- the cow ----------
  const cow = createCow(engine, cowModel), pot = body(potShape, .24), milk = liquid(.125, [.92, .74, .52], 1), teats = new THREE.Vector3(TEATS[0], ground(...W.COW) + TEATS[1], TEATS[2]);
  root.add(cow.group);
  // the model has almost no udder: this one hangs on the skin of her belly and goes wherever that goes
  const bag = new THREE.Group(), bagAt = new THREE.Vector3(W.COW[0], ground(...W.COW) + .715, W.COW[1] - .55), hang = cow.follow(0, .78, -.55, .16);
  {
    const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color(.50, .33, .27), roughness: .8, metalness: 0 }), round = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(.115, .095, .150), skin);
    bag.add(round);
    for (const x of [-.055, .06]) for (const z of [-.055, .055]) bag.add(new THREE.Mesh(new THREE.CylinderGeometry(.013, .010, .065, 8).translate(x, -.098, z), skin));
    const seat = belong(bag, U, { radius: .01 });
    seat.place(W.COW[0], ground(...W.COW), W.COW[1]);
    bag.position.copy(bagAt);
    root.add(bag);
  }
  const herself = [[W.COW[0], W.COW[1] - .5, .50], [W.COW[0], W.COW[1] + .35, .58]]; // nobody walks through her
  blocks.push(...herself, [...W.JAR, .55]);
  const jets = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0045, .0030, 1, 5).translate(0, -.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.85, .83, .76), toneMapped: false }), 2), m = new THREE.Matrix4();
  jets.frustumCulled = false;
  root.add(jets);
  const milking = things.add({
    at: [teats.x + .25, teats.y, teats.z], size: .35, mark: [teats.x + .42, teats.y + .55, teats.z], word: 'Milk her', icon: 'hand', ring: true,
    ready: () => now === 'cow' && !s.full && !(s.demo > 0),
    use() {
      if (!s.asked) { refuse(); return; } // nobody has asked her
      const beat = time - s.last;
      s.last = time;
      s.kneels = true;
      s.side = 1 - s.side;
      s.pull[s.side] = 1;
      let good = true;
      if (s.squirts && beat < SLOW) { // a longer rest does no harm
        good = beat > QUICK * (s.fails.milk > 2 ? .6 : 1) && (!s.beat || Math.abs(beat - s.beat) < EVEN * (s.fails.milk > 2 ? 1.8 : 1) * s.beat);
        if (!s.fails.milk && s.tries < 5) good = true; // the first few can never be wrong
        s.tries++;
        s.beat = s.beat ? lerp(s.beat, clamp(beat, QUICK, SLOW), .35) : beat;
      } else s.beat = 0;
      if (!good && ++s.uneven > 1) { refuse(); return; }
      if (good) s.uneven = 0;
      s.squirts++;
      milking.done = Math.min(1, milking.done + (good ? 1 : .4) / SQUIRTS);
      sound.play('milk', .55 + .1 * Math.random());
      if (milking.done >= .999) { s.full = true; s.kneels = false; hud.buzz(); cow.rests('idle'); done('milked'); }
    },
  });
  function refuse() {
    cow.does('stamp');
    sound.play('snort', .8);
    s.uneven = 0; s.beat = 0; s.squirts = 0;
    milking.done = Math.max(0, milking.done - .10);
    if (!s.asked) { done('refused'); return; }
    if (++s.fails.milk % 2 === 0) hud.hint(phone ? 'Tap evenly, left and right' : 'Tap E evenly, left and right', 6); // the words come back after every second time
  }
  const lift = things.add({
    at: [teats.x, ground(...W.COW) + .2, teats.z], size: .4, mark: [teats.x + .45, teats.y + .4, teats.z], low: true, word: 'Take the milk', icon: 'pot',
    ready: () => now === 'carry' && !s.carries,
    use() { s.carries = true; s.lifted = 0; sound.play('lay', .4); hud.buzz(); },
  });
  const putDown = things.add({
    at: [PUT[0], ground(...PUT) + .2, PUT[1]], size: .4, mark: [PUT[0], ground(...PUT) + .8, PUT[1]], low: true, word: 'Put it down', icon: 'pot',
    ready() { // anywhere at the kitchen fire, wherever he looks: nobody can know the exact place
      const near = Math.min(Math.hypot(PUT[0] - player.x, PUT[1] - player.z), Math.hypot(W.HEARTH[0] - player.x, W.HEARTH[1] - player.z)) < BY_FIRE;
      putDown.at[0] = player.x - Math.sin(player.yaw); putDown.at[2] = player.z - Math.cos(player.yaw); putDown.at[1] = eye.y + 2.5 * Math.tan(player.pitch);
      return now === 'carry' && s.carries && s.lifted >= 1 && near;
    },
    use() { const h = beforeEyes(0, -.415, -.66); s.setFrom = [h.x, h.y - .02, h.z]; s.sets = 0; s.carries = false; player.burden = false; s.potAt = [PUT[0], ground(...PUT), PUT[1]]; sound.play('lay', .7); done('carried'); },
  });
  function milkIt(dt) {
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), [x, z] = [W.COW[0], W.COW[1]], floor = ground(x, z);
    for (let i = 0; i < 2; i++) s.pull[i] = Math.max(0, s.pull[i] - dt * 3.4);
    if (now === 'cow' && s.kneels && time - s.last > 4) s.kneels = false; // he has stopped: he may go
    const way = cow.turn, cw = Math.cos(way), sw = Math.sin(way), bx = hang.x, bz = -.55 + hang.z; // seen from herself
    bag.position.set(cow.at.x + cw * bx + sw * bz, cow.at.y + .715 + hang.y, cow.at.z - sw * bx + cw * bz);
    bag.rotation.set(hang.tip, way, 0, 'YXZ');
    herself.forEach((b, i) => { const o = i ? .35 : -.5; b[0] = cow.at.x + sw * o; b[1] = cow.at.z + cw * o; });
    if (s.kneels) {
      const k = 1 - Math.exp(-dt * 3); // he moves up to her
      player.x += (teats.x + .58 - player.x) * k; player.z += (teats.z + .04 - player.z) * k;
      ahead.set(-1, 0, 0);
      if (!cow.busy) for (const [hand, way, i] of [[touch.right, 1, 0], [touch.left, -1, 1]]) {
        const k = Math.sin(Math.min(1, s.pull[i] * 1.2) * Math.PI);
        up.set(0, 1, 0);
        along.copy(ahead);
        p.set(teats.x + .01 + hang.x, teats.y - .035 - .05 * k + hang.y, teats.z - .055 * way + hang.z);
        grab(hand, way, 2.1 + .5 * k);
      }
    }
    for (let i = 0; i < 2; i++) {
      const on = s.pull[i] > .35 && !cow.busy, long = teats.y + hang.y - .10 - (floor + .06 + .18 * milking.done);
      m.makeScale(1, on ? long : 0, 1).setPosition(teats.x + .01 + hang.x, teats.y + hang.y - .10, teats.z + hang.z - (i ? -.05 : .05));
      jets.setMatrixAt(i, m);
    }
    jets.instanceMatrix.needsUpdate = true;
    s.demo = Math.max(0, s.demo - dt);
    jets.visible = s.kneels || s.demo > 0;
    // the pot: under her, in his arms, or in the kitchen
    if (s.carries) {
      s.lifted = Math.min(1, s.lifted + dt / .7);
      player.burden = true;
      const k = smooth(0, 1, s.lifted), h = beforeEyes(0, -.415, -.66), a = s.potAt, px = lerp(a[0], h.x, k), py = lerp(a[1], h.y - .02, k), pz = lerp(a[2], h.z, k), bob = .008 * Math.sin(player.stride * Math.PI);
      pot.put(px, py + bob, pz, player.yaw, 0, 0, .92, false);
      milk.put(px, py + bob + .21, pz, .92);
      if (k > .4) { // one hand on each side of it
        right.set(cos, 0, -sin);
        ahead.set(-sin, 0, -cos);
        for (const [hand, way] of [[touch.right, 1], [touch.left, -1]]) { const o = right.clone().multiplyScalar(way); touchSide(hand, px + o.x * .155, py + bob + .13, pz + o.z * .155, o); }
      }
    } else {
      let [ax, ay, az] = s.potAt;
      if (s.sets < 1) { s.sets = Math.min(1, s.sets + dt / .6); const k = smooth(0, 1, s.sets), [fx, fy, fz] = s.setFrom; ax = lerp(fx, ax, k); ay = lerp(fy, ay, k * k) + .06 * Math.sin(k * Math.PI); az = lerp(fz, az, k); }
      pot.put(ax, ay, az, .4, 0, 0, 1);
      if (milking.done > .02) milk.put(ax, ay + .05 + .19 * milking.done, az, .75 + .25 * Math.sin(Math.min(1, milking.done) * 2)); else milk.hide();
    }
  }
  const touchSide = (hand, x, y, z, o) => hand.reach(x, y, z, [o.x, .25, o.z], [ahead.x - o.x * .35, -.15, ahead.z - o.z * .35], .5, undefined, CARRIES);

  // ---------- the yoke ----------
  const swing = { uFront: { value: new THREE.Vector3() }, uBack: { value: new THREE.Vector3() } }; // x: to the side, y: forwards
  const yoke = body(yokeShape, .5);
  bend(yokeShape, 'yoke', swing, `{ vec3 a = transformed.z > 0. ? uFront : uBack; float w = smoothstep(.55, .44, transformed.y) * smoothstep(.30, .36, abs(transformed.z)); vec3 q = transformed - vec3(0., ${PIVOT}, ${HANGS} * sign(transformed.z)); float x = a.x * w, y = a.y * w;
    q = vec3(q.x * cos(x) - q.y * sin(x), q.x * sin(x) + q.y * cos(x), q.z); q = vec3(q.x, q.y * cos(y) + q.z * sin(y), q.z * cos(y) - q.y * sin(y)); if (w > 0.) transformed = q + vec3(0., ${PIVOT}, ${HANGS} * sign(transformed.z)); }`);
  const waters = [liquid(.066, [.050, .085, .085], .05), liquid(.066, [.050, .085, .085], .05)];
  const pots = [{ side: 0, vs: 0, fore: 0, vf: 0 }, { side: 0, vs: 0, fore: 0, vf: 0 }], hung = new THREE.Vector3(), yokeTurn = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const [yx, yz, yt] = W.YOKE;
  const lies = () => s.jar >= ENOUGH ? [W.JAR[0] - .9, W.JAR[1] - .5] : [yx, yz]; // where the yoke lies: by the hut, or where he has put it down
  const carries = () => now === 'yoke' || (now === '' && s.spare); // spare: he may take it although no water is needed
  const putAway = things.add({
    at: [W.JAR[0] - .9, ground(...W.JAR) + .4, W.JAR[1] - .5], size: .6, mark: [W.JAR[0] - .9, ground(...W.JAR) + .9, W.JAR[1] - .5], low: true, word: 'Put it down', icon: 'hand',
    ready: () => now === '' && s.yoked && s.shoulder >= 1 && s.level <= .03,
    use() { s.yoked = false; s.jar = Math.max(s.jar, ENOUGH); sound.play('lay', .6); hud.buzz(); },
  });
  const takeYoke = things.add({
    at: [yx, ground(yx, yz) + .4, yz], size: .6, mark: [yx, ground(yx, yz) + 1.0, yz], low: true, word: 'Take the yoke', icon: 'hand',
    ready() { const [x, z] = lies(); takeYoke.at[0] = takeYoke.mark[0] = x; takeYoke.at[2] = takeYoke.mark[2] = z; return carries() && !s.yoked; },
    use() { [s.fromX, s.fromZ] = lies(); s.yoked = true; s.shoulder = 0; sound.play('lay', .6); hud.buzz(); done('yoked'); },
  });
  const fill = things.add({
    at: [RIVER[0], W.waterY(RIVER[0]) + .1, RIVER[1]], size: .8, mark: [RIVER[0], W.waterY(RIVER[0]) + .7, RIVER[1]], low: true, word: 'Fill the pots', icon: 'water', hold: 2.4, kneel: .62,
    ready: () => (now === 'yoke' || now === '') && s.yoked && s.shoulder >= 1 && (s.level < .75 || things.working === fill),
    use() { fill.done = 0; s.level = 1; hud.buzz(); done('filled'); },
  });
  const pour = things.add({
    at: [W.JAR[0], ground(...W.JAR) + .6, W.JAR[1]], size: .5, mark: [W.JAR[0], ground(...W.JAR) + 1.15, W.JAR[1]], low: true, word: 'Pour the water', icon: 'water', hold: 1.7,
    ready: () => (now === 'yoke' || now === '') && s.yoked && s.level > .03,
    use() {
      pour.done = 0;
      s.jar = Math.min(1, s.jar + s.level * .95);
      s.level = 0;
      hud.buzz();
      if (s.jar >= ENOUGH) { s.yoked = false; done('poured'); } else done('again');
    },
  });
  const jar = body(potShape.clone(), .5), jarWater = liquid(.225, [.030, .050, .045], .06);
  function carryIt(dt) {
    const filling = things.working === fill, pouring = things.working === pour;
    jar.put(W.JAR[0], ground(...W.JAR) - .02, W.JAR[1], 1.1, 0, 0, 2);
    if (s.jar > .02) jarWater.put(W.JAR[0], ground(...W.JAR) + .16 + .30 * s.jar, W.JAR[1], .82 + .2 * Math.sin(s.jar * 2.4)); else jarWater.hide();
    if (!s.yoked) {
      const [x, z] = lies();
      for (const q of [swing.uFront.value, swing.uBack.value]) q.set(0, 0, 0);
      yoke.put(x, ground(x, z) - .01, z, yt, 0, 0, SIZE);
      waters.forEach(w => w.hide());
      return;
    }
    s.shoulder = Math.min(1, s.shoulder + dt / .8);
    player.burden = true;
    player.pace = s.level > .1 ? .84 : 1;
    if (filling) { s.level = Math.max(s.level, fill.done); if (!s.gurgles) { s.gurgles = true; sound.play('fill', .8); } } else s.gurgles = false;
    if (pouring) { if (!s.pours) { s.pours = true; sound.play('empty', .9); } } else s.pours = false;

    // How the pots swing: whatever he does with his body pulls on them. The one in front feels a turn the other way than the one behind.
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), vf = -sin * player.vx - cos * player.vz, vs = cos * player.vx - sin * player.vz, spin = Math.atan2(Math.sin(player.yaw - s.yaw), Math.cos(player.yaw - s.yaw)) / dt;
    s.spin += (spin - s.spin) * (1 - Math.exp(-dt * 14));
    const twist = clamp((s.spin - s.wasSpin) / dt, -14, 14), pull = clamp((vf - s.vf) / dt, -9, 9), push = clamp((vs - s.vs) / dt, -9, 9), step = Math.cos(player.stride * Math.PI) * Math.min(1, Math.hypot(vf, vs) / 2) * .55;
    s.yaw = player.yaw; s.wasSpin = s.spin; s.vf = vf; s.vs = vs;
    let far = 0;
    pots.forEach((q, i) => {
      const end = i ? -1 : 1, arm = i ? .45 : .95;
      q.vs += (-19 * q.side - 2.5 * q.vs + (-push + end * twist * arm + s.spin * vf * .8) * 1.5 + step * 1.4) * dt;
      q.vf += (-19 * q.fore - 2.5 * q.vf - pull * 1.5 + step * end * .5) * dt;
      q.side = clamp(q.side + q.vs * dt, -.9, .9);
      q.fore = clamp(q.fore + q.vf * dt, -.9, .9);
      far = Math.max(far, Math.hypot(q.side, q.fore));
    });
    s.far = far;
    const tips = pouring ? smooth(0, .3, pour.done) * (1 - smooth(.85, 1, pour.done)) : 0, both = s.tilt ?? 0; // both: he empties the two of them at once, over somebody
    swing.uFront.value.set(pots[0].side, pots[0].fore + 1.25 * Math.max(tips, both), 0);
    swing.uBack.value.set(pots[1].side, pots[1].fore + 1.25 * both, 0);
    if (s.level > 0 && far > SPILLS && !filling && !pouring && !both) {
      const was = s.level;
      s.level = Math.max(0, s.level - (far - SPILLS) * dt * (s.fails.spill > 2 ? .45 : 1.05));
      if (was > .1 && s.level <= .1) s.fails.spill++;
      if ((s.drip -= dt) < 0) { s.drip = .35; sound.play('splash', .25 + .5 * Math.min(1, far - SPILLS)); }
    }

    // It lies on his right shoulder, one pot in front of him, one behind.
    const k = smooth(0, 1, s.shoulder), low = s.level * 0, x = eye.x + cos * .30 - sin * .34, z = eye.z - sin * .30 - cos * .34, y = eye.y - .25 - POLE * SIZE - low + .006 * Math.sin(player.stride * Math.PI * 2), lean = .10;
    const f = [lerp(s.fromX ?? yx, x, k), lerp(ground(yx, yz), y, k), lerp(s.fromZ ?? yz, z, k)], way = yt + Math.atan2(Math.sin(player.yaw + Math.PI - yt), Math.cos(player.yaw + Math.PI - yt)) * k;
    yoke.put(f[0], f[1], f[2], way, lean * k, 0, SIZE, false);
    yokeTurn.setFromEuler(e.set(lean * k, way, 0));
    waters.forEach((w, i) => {
      if (s.level < .04) { w.hide(); return; }
      const a = i ? swing.uBack.value : swing.uFront.value, drop = PIVOT - lerp(...NECK, s.level); // hangs from the pole like its pot
      hung.set(Math.sin(a.x) * drop, PIVOT - Math.cos(a.x) * Math.cos(a.y) * drop, (i ? -1 : 1) * HANGS + Math.sin(a.y) * drop).multiplyScalar(SIZE).applyQuaternion(yokeTurn);
      w.put(f[0] + hung.x, f[1] + hung.y, f[2] + hung.z, SIZE * lerp(.55, 1, s.level));
    });
    if (k > .5) { // his hand lies on the pole
      ahead.set(-sin, 0, -cos);
      up.set(0, Math.sin(-lean), Math.cos(lean)).applyAxisAngle(right.set(0, 1, 0), way);
      p.set(0, POLE + .012, .17).multiplyScalar(SIZE).applyQuaternion(yokeTurn).add(hung.set(f[0], f[1], f[2]));
      right.set(cos, 0, -sin);
      touch.right.reach(p.x, p.y + .02, p.z, [right.x * .35, 1, right.z * .35], [ahead.x * .62 - right.x, -.35, ahead.z * .62 - right.z], 1.5, undefined, CARRIES);
    }
  }

  // ---------- the kitchen ----------
  // The ladle of the model is part of its pot. It is pressed down to the rim, out of sight, and one made in code takes its place.
  for (const { geometry: g } of ironShape.children) {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const r = Math.hypot(a.getX(i), a.getZ(i)); if (a.getY(i) > .392) a.setY(i, .386); else if (r < .165 && a.getY(i) > .29) a.setY(i, .29); }
    a.needsUpdate = true;
  }
  const [hx, hz] = W.HEARTH, hy = ground(hx, hz), iron = body(ironShape, .42), soup = liquid(.178, [.17, .085, .025], .35), [ladle] = copies(W.makeLadle(), dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1], tint: [1.6, 1.15, .75], dry: 1 }), 1), fire = makeFire(engine, [hx, hy + .02, hz], .92);
  const around = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 6.283 + .3; return [[hx + Math.cos(a) * .20, hy + .02, hz + Math.sin(a) * .20], .13, .34]; }), licks = makeBlaze(engine, around, 2); // the flames come out from under the pot, all around it
  let burns = 0, cold = false;
  root.add(fire.group, licks.mesh);
  const raw = new THREE.Color(.20, .105, .030), burnt = new THREE.Color(.010, .007, .005);
  const cook = things.add({
    at: [hx, hy + .5, hz], size: .35, mark: [hx, hy + .95, hz], low: true, word: 'Stir', icon: 'hand', ring: true,
    ready: () => now === 'cook' && Math.hypot(hx - player.x, hz - player.z) < 1.45,
    use() {
      if (s.rounds >= ROUNDS) { done('served'); return; }
      s.stirs = 1;
      s.tends = true;
      sound.play('sparks', .3);
      if (s.need > .08) { s.need = 0; s.calm = 2.4 + 1.6 * Math.random(); s.rounds++; cook.done = s.rounds / ROUNDS; hud.buzz(); if (s.rounds >= ROUNDS) { cook.word = 'Serve it'; cook.icon = 'pot'; cook.done = 0; done('cooked'); } }
    },
  });
  function cookIt(dt) {
    const on = now === 'cook' || now === 'meal';
    if (now === 'cook' && s.rounds < ROUNDS) {
      if (s.calm > 0) s.calm -= dt;
      else { if (!s.need) sound.play('hiss', .55); s.need += dt / (HOT * (s.fails.cook > 2 ? 1.8 : 1)); if (s.need > 1) { if (s.rounds) { s.need = .01; s.burnt = Math.min(1, s.burnt + .34); sound.play('hiss', .9); if (++s.fails.cook % 2 === 0) hud.hint('Stir when it hisses', 6); } else s.need = 1; } } // the first time it waits for him
    } else s.need = Math.max(0, s.need - dt);
    s.stirs = Math.max(0, s.stirs - dt / 1.5);
    const away = Math.hypot(hx - player.x, hz - player.z);
    if (now !== 'cook' || away > 1.6 || (s.stirs <= 0 && Math.hypot(player.vx, player.vz) > .25)) s.tends = false; // he goes
    if (s.tends && s.stirs > 0) { const k = (1 - Math.exp(-dt * 3)) * (1 - BY_POT / away); player.x += (hx - player.x) * k; player.z += (hz - player.z) * k; } // he kneels down by the pot
    s.round += dt * (touch.right.there > .6 && touch.right.short < .03 ? 4.4 : 0) * Math.sin(Math.min(1, s.stirs * 1.4) * Math.PI / 2);
    iron.put(hx, hy - .02, hz, 0);
    soup.put(hx, hy + .325, hz);
    soup.mesh.material.color.lerpColors(raw, burnt, clamp(.22 + .50 * s.burnt + .42 * (s.rounds / ROUNDS)));
    const mine = s.tends ? Math.atan2(hz - player.z, player.x - hx) + .30 : LADLE; // on his side of the pot, a little to the right
    s.ladle += Math.atan2(Math.sin(mine - s.ladle), Math.cos(mine - s.ladle)) * (1 - Math.exp(-dt * 3));
    const a = s.ladle + .60 * Math.sin(s.round), sway = .05 * Math.sin(time * .7);
    ladle.put(hx, hy + .02, hz, a, 0, sway);
    burns += ((cold ? 0 : on ? .85 : s.day ? .30 : .55) - burns) * (1 - Math.exp(-dt * 1.2));
    licks.time.value = time;
    around.forEach(([at], i) => { licks.burning[i] = burns; licks.move(i, ...at); });
    licks.changed();
    fire.coals.value = cold ? .10 : .8;
    fire.smoke.value += ((cold ? .04 : on ? .22 + .78 * s.need : .28) - fire.smoke.value) * (1 - Math.exp(-dt * 2.4));
    if (s.tends) { // his hand is on the ladle
      const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      p.set(hx + Math.cos(a) * .20, hy + .02 + .60, hz - Math.sin(a) * .20);
      up.set(Math.cos(a) * .47, .88, -Math.sin(a) * .47);
      along.set(-sin - cos * .5, 0, -cos + sin * .5);
      grab(touch.right, 1, 2.6, STIRS);
    }
  }

  let hear = 0;
  const work = {
    use: { milking, lift, putDown, takeYoke, fill, pour, cook, putAway }, // for story mode
    cow, pot, cowSide: [W.COW[0] + 1.25, W.COW[1] - .45],
    get state() { return s; },
    get now() { return now; },
    start(name) { now = name; },
    liquid,
    // the pot is on fire: one good stir saves it
    burns() { now = 'cook'; Object.assign(s, { rounds: ROUNDS - 1, need: .3, calm: 0, burnt: .9 }); s.fails.cook = 9; cook.word = 'Stir'; cook.icon = 'hand'; cook.done = 0; },
    shows(side) { s.pull[side] = 1; s.demo = .9; sound.play('milk', .5); }, // somebody else milks her, so that one can see and hear how
    asked() { s.asked = true; cow.rests('idle2'); },
    // the thing that the firefly shows, when it is his turn to do something
    goal() {
      if (now === 'cow') return s.asked ? milking : null;
      if (now === 'carry') return s.carries ? putDown : lift;
      if (now === 'yoke') return !s.yoked ? takeYoke : s.level > .3 ? pour : fill;
      return now === 'cook' ? cook : null;
    },
    get kneels() { return s.kneels ? .78 : things.working === fill ? fill.kneel : now === 'cook' && things.current === cook ? s.tends ? LOW : .30 : 0; },
    get tends() { return s.tends && s.stirs > 0; },
    get still() { return s.kneels || things.working === fill || things.working === pour; },
    get flame() { return burns; },
    day(bright) { s.day = bright; },
    cold(yes) { cold = yes; }, // in the three nights only the fire on the altar burns
    arrange() {
      now = '';
      s = { asked: false, squirts: 0, last: -9, beat: 0, uneven: 0, side: 0, pull: [0, 0], kneels: false, full: false, carries: false, tries: 0, fails: { milk: 0, cook: 0, spill: 0 }, demo: 0, sets: 1, setFrom: null, lifted: 0, potAt: [teats.x, ground(...W.COW), teats.z], yoked: false, shoulder: 0, level: 0, jar: 0, yaw: player.yaw, spin: 0, wasSpin: 0, vf: 0, vs: 0, far: 0, drip: 0, gurgles: false, pours: false, rounds: 0, calm: 3, need: 0, burnt: 0, stirs: 0, tends: false, ladle: LADLE, round: 0, day: true };
      for (const q of pots) q.side = q.vs = q.fore = q.vf = 0;
      cook.word = 'Stir'; cook.icon = 'hand';
      for (const t of [milking, cook, fill, pour]) t.done = 0;
      cow.stand(W.COW[0], ground(...W.COW), W.COW[1], 0);
    },
    // jumps to a later moment, for tests: the work before it is done
    skipTo(name) { if (name === 'cow') return; milking.done = 1; s.full = s.asked = true; s.potAt = [PUT[0], ground(...PUT), PUT[1]]; if (name === 'cook') s.jar = 1; },
    update(dt) {
      time += dt;
      props.update?.(dt);
      cow.update(dt, eye);
      milkIt(dt);
      carryIt(dt);
      cookIt(dt);
      if ((hear -= dt) > 0) return;
      hear = .06;
      const near = clamp(1.25 - Math.hypot(hx - player.x, hz - player.z) / 9), walks = Math.hypot(player.vx, player.vz);
      sound.near('stew', near * (now === 'cook' || now === 'meal' ? .45 + .4 * s.need : 0), 0);
      sound.near('fire', near * .5 * burns, 0);
      sound.near('slosh', s.yoked && s.level > .05 ? clamp(.10 * walks + 1.4 * Math.max(0, s.far - .08)) * .8 : 0, 0);
    },
    light(pixels) { fire.pixels.value = pixels; fire.show(false); },
    leave() { player.burden = player.still = false; player.low = 0; WORK_MODELS.forEach(unloadModel); },
  };
  work.arrange();
  return work;
}
