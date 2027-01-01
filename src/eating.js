// People who sit on the ground and eat with a wooden spoon from a wooden bowl. Their arms are laid by code over the sitting movement (src/sitting.js):
// the left palm is under the bowl, the right hand goes from the bowl to the mouth, and the head comes a little to meet it.
//
//   const table = createTable(engine, root, 4);                   the bowls and spoons of four people, in three draw calls
//   const tara = createEater(person, LOOKS.village_woman, table, 0);   right after createPerson, before anybody moves: it measures the model at rest
//   tara.begin(seconds);   tara.update(dt);   after person.update, in every frame
//   tara.eats = false;     she lets the spoon rest        tara.holdsOut(1, x, y, z)   she holds out her bowl to somebody; 0: takes it back        tara.left   1: full, 0: empty
import * as THREE from 'three';
import { belong } from './lit.js';
import { clamp, lerp, smooth } from './world.js';

const BOWL = { radius: .078, high: .050 }, SPOON = .205;  // metres; the spoon from his wrist to its tip, for somebody 1.7 m tall
const TIMES = { dips: .55, lifts: .75, mouth: .38, lowers: .80, chews: [1.5, 3.1] }; // seconds
const SPOONFULS = 15;                                     // until the bowl is empty
const DOWN = .40, MEETS = .10;                            // radians: how far a head is bent over the food, and how much further when the spoon comes

const v = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), parent = new THREE.Quaternion(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const align = (quat, axis, to) => quat.premultiply(q.setFromUnitVectors(v.copy(axis).applyQuaternion(quat), to));
const setWorld = (bone, quat) => { bone.parent.getWorldQuaternion(parent); bone.quaternion.copy(parent.invert()).multiply(quat); bone.updateMatrixWorld(true); };
function frame(F, N, out) { // fingers along F, palm towards N
  const n = new THREE.Vector3().copy(N).addScaledVector(F, -N.dot(F)).normalize();
  return out.setFromRotationMatrix(m.makeBasis(side.crossVectors(F, n), F, n));
}

export function createTable(engine, root, n) {
  const wood = new THREE.MeshStandardMaterial({ color: new THREE.Color(.30, .165, .080), roughness: .62, metalness: 0, side: THREE.DoubleSide }), { radius: r, high: h } = BOWL;
  const bowl = new THREE.LatheGeometry([[0, .004], [.030, .000], [.034, .004], [.058, .016], [r - .004, h * .62], [r, h], [r - .006, h], [r - .011, h * .62], [.052, .022], [0, .012]].map(p => new THREE.Vector2(...p)), 20);
  const spoon = new THREE.CylinderGeometry(.0042, .0052, .135, 6).translate(0, -.085, 0), cup = new THREE.SphereGeometry(.019, 10, 8).scale(.86, 1.28, .42);
  const food = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), holder = new THREE.Group(), many = (geometry, material) => { const mesh = new THREE.InstancedMesh(geometry, material, n); holder.add(mesh); return mesh; };
  const parts = { bowl: many(bowl, wood), food: many(food, new THREE.MeshStandardMaterial({ color: new THREE.Color(.50, .36, .16), roughness: .8, metalness: 0 })), stick: many(spoon, wood), cup: many(cup, wood) };
  belong(holder, engine.U, { radius: .01 });
  for (const mesh of holder.children) mesh.frustumCulled = false; // they are never where they were at first
  root.add(holder);
  const at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), level = new THREE.Vector3(), M = new THREE.Matrix4();
  const put = (part, i, p, turn, size = one) => { parts[part].setMatrixAt(i, M.compose(p, turn, size)); parts[part].instanceMatrix.needsUpdate = true; };
  return {
    holder,
    set(i, B, tilt, left, tip, along) { // the bowl, how it leans, how full it is, and the spoon: its tip, and the turn that lays y along it
      put('bowl', i, B, tilt);
      const wide = lerp(.030, r - .010, clamp(left * 1.2)) * (left > .02 ? 1 : 0), high = .014 + (h - .020) * left;
      put('food', i, at.copy(up).applyQuaternion(tilt).multiplyScalar(high).add(B), tilt, level.set(wide, 1, wide));
      put('stick', i, tip, along);
      put('cup', i, tip, along);
    },
    show(yes) { holder.visible = yes; },
  };
}

// look: what createPerson was given (tall, lids)
// bends: how much further his head has to go down than that of the others, in radians
export function createEater(person, { tall, lids }, table, index, { bends = 0 } = {}) {
  const { bones, object } = person, s = tall / 1.7, skin = [];
  object.updateMatrixWorld(true);
  object.traverse(o => { if (o.isSkinnedMesh) skin.push(o); });
  const rest = {};
  for (const name in bones) rest[name] = { q: bones[name].getWorldQuaternion(new THREE.Quaternion()), p: bones[name].getWorldPosition(new THREE.Vector3()) };
  // which way the fingers point at rest: from the wrist to the middle of what hangs on the hand
  const arms = Object.fromEntries(['left', 'right'].map(name => {
    const [upper, fore, hand] = ['arm', 'forearm', 'hand'].map(part => name + part), { skinIndex, skinWeight, position } = skin[0].geometry.attributes, index = skin[0].skeleton.bones.indexOf(bones[hand]), sum = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < position.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (skinIndex.getComponent(i, c) === index) w += skinWeight.getComponent(i, c); if (w > .6) { skin[0].getVertexPosition(i, v).applyMatrix4(skin[0].matrixWorld); sum.add(v); n++; } }
    const F = n ? sum.divideScalar(n).sub(rest[hand].p).normalize() : rest[hand].p.clone().sub(rest[fore].p).normalize();
    return [name, {
      upper: bones[upper], fore: bones[fore], hand: bones[hand], q: [upper, fore, hand].map(b => rest[b].q), one: rest[upper].p.distanceTo(rest[fore].p), two: rest[fore].p.distanceTo(rest[hand].p),
      ways: [rest[fore].p.clone().sub(rest[upper].p).normalize(), rest[hand].p.clone().sub(rest[fore].p).normalize()], frame: frame(F, new THREE.Vector3(0, 0, 1), new THREE.Quaternion()).invert(),
    }];
  }));
  const [e0, e1] = lids.at, mouth = bones.head.worldToLocal(new THREE.Vector3((e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2 - .070 * Math.min(1, s * 1.05), (e0[2] + e1[2]) / 2 + .012));

  const turned = new THREE.Quaternion(), f = new THREE.Vector3(), l = new THREE.Vector3(), hips = new THREE.Vector3(), B = new THREE.Vector3(), tilt = new THREE.Quaternion(), M = new THREE.Vector3(), tip = new THREE.Vector3(), W = new THREE.Vector3(), F = new THREE.Vector3(), N = new THREE.Vector3(), pole = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), bowlWay = new THREE.Quaternion(), mouthWay = new THREE.Quaternion(), hold = new THREE.Quaternion(), along = new THREE.Quaternion();
  const S = new THREE.Vector3(), line = new THREE.Vector3(), elbow = new THREE.Vector3(), qu = new THREE.Quaternion(), qf = new THREE.Quaternion(), qh = new THREE.Quaternion(), twist = new THREE.Quaternion(), neutral = new THREE.Quaternion(), none = new THREE.Quaternion();
  const to = (x, y, z, out) => out.copy(l).multiplyScalar(x).addScaledVector(up, y).addScaledVector(f, z); // his left, up, in front of him

  // lays one arm: the wrist at W, the hand in the frame `hold`, the elbow towards `pole`
  function reach(arm) {
    S.setFromMatrixPosition(arm.upper.matrixWorld);
    line.subVectors(W, S);
    const { one, two } = arm, far = Math.min(line.length(), (one + two) * .985);
    line.normalize();
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const k = (one * one + far * far - two * two) / (2 * far);
    elbow.copy(S).addScaledVector(line, k).addScaledVector(pole, Math.sqrt(Math.max(0, one * one - k * k)));
    align(qu.copy(turned).multiply(arm.q[0]), a.copy(arm.ways[0]).applyQuaternion(q.copy(arm.q[0]).invert()).clone(), b.subVectors(elbow, S).normalize());
    b.copy(S).addScaledVector(line, far).sub(elbow).normalize();
    align(qf.copy(turned).multiply(arm.q[1]), a.copy(arm.ways[1]).applyQuaternion(q.copy(arm.q[1]).invert()).clone(), b);
    qh.copy(hold).multiply(arm.frame).multiply(arm.q[2]);
    // the forearm turns half the way with the hand, or the wrist would look wrung
    neutral.copy(qf).multiply(q.copy(arm.q[1]).invert()).multiply(arm.q[2]);
    twist.copy(qh).multiply(neutral.invert());
    const d = twist.x * b.x + twist.y * b.y + twist.z * b.z;
    twist.set(b.x * d, b.y * d, b.z * d, twist.w).normalize();
    if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
    qf.premultiply(none.identity().slerp(twist, .55));
    setWorld(arm.upper, qu); setWorld(arm.fore, qf); setWorld(arm.hand, qh);
  }

  let part = 'chews', left = 1, time = 0, out = 0, wantsOut = 0;
  const gives = new THREE.Vector3(), next = { chews: 'dips', dips: 'lifts', lifts: 'mouth', mouth: 'lowers', lowers: 'chews' };
  const long = name => Array.isArray(TIMES[name]) ? lerp(...TIMES[name], Math.random()) : TIMES[name] * (.9 + .2 * Math.random());
  let lasts = 1;
  const eater = {
    person, eats: true, left: 1,
    get part() { return part; },
    begin(wait = 0) { part = 'chews'; time = 0; lasts = .4 + wait; eater.left = 1; eater.eats = true; out = wantsOut = 0; person.down = DOWN + bends; },
    holdsOut(yes, x, y, z) { wantsOut = yes; if (yes) gives.set(x, y, z); },
    update(dt) {
      time += dt;
      if (time > lasts && (part !== 'chews' || (eater.eats && eater.left > 0))) { if (part === 'mouth') eater.left = Math.max(0, eater.left - 1 / SPOONFULS); part = next[part]; time = 0; lasts = long(part); }
      out += (wantsOut - out) * (1 - Math.exp(-dt * 2.6));
      const t = clamp(time / lasts), k = part === 'lifts' ? smooth(0, 1, t) : part === 'mouth' ? 1 : part === 'lowers' ? 1 - smooth(0, 1, t) : 0;
      person.down = lerp(DOWN + bends + MEETS * smooth(.35, 1, k) - (part === 'chews' ? .07 : 0), 0, smooth(0, .7, wantsOut ? 1 : out));
      object.updateMatrixWorld(true);
      turned.setFromAxisAngle(up, person.turn);
      f.set(Math.sin(person.turn), 0, Math.cos(person.turn));
      l.set(f.z, 0, -f.x);
      hips.setFromMatrixPosition(bones.hips.matrixWorld);

      // the bowl, and the left hand under it. She holds it out with both hands, as one does
      to(.045 * s, .255 * s, .285 * s, B).add(hips);
      if (out > .001) { a.subVectors(gives, hips).setY(0).normalize(); b.copy(hips).addScaledVector(a, .50 * s).addScaledVector(up, .385 * s); B.lerp(b, smooth(0, 1, out)); }
      tilt.setFromAxisAngle(l, .16 * (1 - out)); // a little towards himself
      to(-.80, .06, .58, F).normalize();
      if (out > .001) F.lerp(a.subVectors(gives, hips).setY(0).normalize().addScaledVector(l, -.35), out).normalize();
      frame(F, up, hold);
      W.copy(B).addScaledVector(F, -.088 * s).addScaledVector(up, -.026 * s).addScaledVector(l, .030 * s * out);
      to(.55, -.75, -.25, pole);
      reach(arms.left);

      // the spoon, and the right hand that leads it
      M.copy(mouth).applyMatrix4(bones.head.matrixWorld);
      const scoops = part === 'dips' ? Math.sin(Math.PI * t) : 0, rests = part === 'chews' ? 1 : 0;
      tip.copy(up).multiplyScalar(.024 - .008 * scoops + .006 * rests).addScaledVector(l, .030 * scoops - .012).addScaledVector(f, -.020 * scoops).add(B);
      tip.lerp(M, k).addScaledVector(f, .050 * s * Math.sin(Math.PI * k));
      frame(to(.60, -.72, .22, F).normalize(), to(.45, .10, -.85, N), bowlWay);
      frame(to(.70, .30, -.62, F).normalize(), to(-.25, -.30, -.90, N), mouthWay);
      hold.copy(bowlWay).slerp(mouthWay, smooth(0, .85, k));
      F.set(0, 1, 0).applyQuaternion(hold);
      W.copy(tip).addScaledVector(F, -SPOON * s);
      along.copy(hold);
      if (out > .001) { // the spoon stays in the bowl, and this hand goes under it too
        const share = smooth(.05, .85, out);
        F.subVectors(gives, hips).setY(0).normalize().addScaledVector(l, .35).normalize();
        a.copy(B).addScaledVector(F, -.088 * s).addScaledVector(up, -.026 * s).addScaledVector(l, -.030 * s);
        W.lerp(a, share).addScaledVector(f, .05 * s * Math.sin(Math.PI * share)).addScaledVector(l, -.07 * s * Math.sin(Math.PI * share));
        hold.slerp(frame(F, up, none), share);
        tip.copy(B).addScaledVector(up, .020).addScaledVector(l, .018);
        frame(to(.50, -.62, .30, F).normalize(), to(.45, .10, -.85, N), along);
      }
      to(-.60, -.75, -.15, pole);
      reach(arms.right);
      table.set(index, B, tilt, eater.left, tip, along);
    },
  };
  return eater;
}
