// Arms that are led by code, on top of whatever movement plays: a wrist goes to a point of the world, and elbow and shoulder follow.
// For eating (src/eating.js), for folded hands, and for somebody who reaches up to a wall.
//
//   const arms = createArms(person.object, bones, skin);      while the model is at rest, before anybody moves
//   arms.turned(way);   arms.eases('right', wrist, fingers, pole, most): turns the fingers until the wrist bends no further than `most` radians
//   arms.reach('right', wrist, hold, pole, k);   hold = arms.frame(along, palm, new THREE.Quaternion())   k: 0 the movement, 1 the code
import * as THREE from 'three';

const v = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), parent = new THREE.Quaternion(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3();
const align = (quat, axis, to) => quat.premultiply(q.setFromUnitVectors(v.copy(axis).applyQuaternion(quat), to));

// the turn of a hand whose fingers point along F and whose palm looks towards N
export function frame(F, N, out) {
  n.copy(N).addScaledVector(F, -N.dot(F)).normalize();
  return out.setFromRotationMatrix(m.makeBasis(side.crossVectors(F, n), F, n));
}

export function createArms(object, bones, skin) {
  object.updateMatrixWorld(true);
  const rest = name => ({ q: bones[name].getWorldQuaternion(new THREE.Quaternion()), p: bones[name].getWorldPosition(new THREE.Vector3()) });
  const arms = Object.fromEntries(['left', 'right'].map(name => {
    const names = ['arm', 'forearm', 'hand'].map(part => name + part), [a, b, c] = names.map(rest), { skinIndex, skinWeight, position } = skin.geometry.attributes, index = skin.skeleton.bones.indexOf(bones[names[2]]), sum = new THREE.Vector3();
    let count = 0; // which way the fingers point at rest: from the wrist to the middle of what hangs on the hand
    for (let i = 0; i < position.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === index) w += skinWeight.getComponent(i, k); if (w > .6) { sum.add(skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld)); count++; } }
    const F = count ? sum.divideScalar(count).sub(c.p).normalize() : c.p.clone().sub(b.p).normalize();
    return [name, {
      upper: bones[names[0]], fore: bones[names[1]], hand: bones[names[2]], q: [a.q, b.q, c.q], one: a.p.distanceTo(b.p), two: b.p.distanceTo(c.p),
      // along each bone, seen from the bone itself
      ways: [b.p.clone().sub(a.p).normalize().applyQuaternion(a.q.clone().invert()), c.p.clone().sub(b.p).normalize().applyQuaternion(b.q.clone().invert())],
      palm: frame(F, new THREE.Vector3(0, 0, 1), new THREE.Quaternion()).invert(), // the models stand with their palms to the front
    }];
  }));
  const chain = ['left', 'right'].flatMap(name => [arms[name].upper, arms[name].fore, arms[name].hand]);
  const way = new THREE.Quaternion(), S = new THREE.Vector3(), line = new THREE.Vector3(), elbow = new THREE.Vector3(), b = new THREE.Vector3(), bend = new THREE.Vector3(), now = [0, 1, 2].map(() => new THREE.Quaternion()), want = [0, 1, 2].map(() => new THREE.Quaternion()), twist = new THREE.Quaternion(), neutral = new THREE.Quaternion(), none = new THREE.Quaternion();
  const set = (bone, quat) => { bone.parent.getWorldQuaternion(parent); bone.quaternion.copy(parent.invert()).multiply(quat); bone.updateMatrixWorld(true); };
  function solve(arm, W, pole) { // elbow: where it goes; line: from his shoulder to the wrist. Gives back how long that is, and how much of it his arm can do
    const { one, two } = arm;
    S.setFromMatrixPosition(arm.upper.matrixWorld);
    line.subVectors(W, S);
    const whole = line.length(), far = Math.min(whole, (one + two) * .985);
    line.normalize();
    bend.copy(pole).addScaledVector(line, -pole.dot(line)).normalize();
    const t = (one * one + far * far - two * two) / (2 * far);
    elbow.copy(S).addScaledVector(line, t).addScaledVector(bend, Math.sqrt(Math.max(0, one * one - t * t)));
    return [whole, far];
  }
  return {
    chain, arms, frame,
    eases(name, W, F, pole, most) {
      solve(arms[name], W, pole);
      b.subVectors(W, elbow).normalize();
      const off = F.angleTo(b);
      if (off > most) F.applyQuaternion(q.setFromAxisAngle(v.crossVectors(F, b).normalize(), off - most));
      return F;
    },
    turned(angle) { way.setFromAxisAngle(up, angle); }, // where his body looks: call it once before reach()
    // how far the wrist is from where it should be, in metres: 0 unless his arm is too short
    reach(name, W, hold, pole, k = 1) {
      const arm = arms[name], bonesOf = [arm.upper, arm.fore, arm.hand];
      if (k <= 0) return 0;
      bonesOf.forEach((bone, i) => bone.getWorldQuaternion(now[i]));
      const [whole, far] = solve(arm, W, pole);
      align(want[0].copy(way).multiply(arm.q[0]), arm.ways[0], b.subVectors(elbow, S).normalize());
      b.copy(S).addScaledVector(line, far).sub(elbow).normalize();
      align(want[1].copy(way).multiply(arm.q[1]), arm.ways[1], b);
      want[2].copy(hold).multiply(arm.palm).multiply(arm.q[2]);
      // the forearm turns half the way with the hand, or the wrist would look wrung
      neutral.copy(want[1]).multiply(q.copy(arm.q[1]).invert()).multiply(arm.q[2]);
      twist.copy(want[2]).multiply(neutral.invert());
      const d = twist.x * b.x + twist.y * b.y + twist.z * b.z;
      twist.set(b.x * d, b.y * d, b.z * d, twist.w).normalize();
      if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
      want[1].premultiply(none.identity().slerp(twist, .55));
      bonesOf.forEach((bone, i) => set(bone, k >= 1 ? want[i] : now[i].slerp(want[i], k)));
      return whole - far;
    },
  };
}
