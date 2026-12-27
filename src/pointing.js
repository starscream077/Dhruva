// The right hand of somebody whose skeleton ends at the wrist: he can point with one finger, and hold a stick.
// His arm is laid by code over whatever movement plays; his fingers have no bones, so how each corner of them lies in a fist is
// worked out once, when he is loaded, and the graphics chip only goes from one to the other.
import * as THREE from 'three';
import { clamp, smooth } from './world.js';

const ROLLED = 4.1;                 // radians from the knuckle to the tip of a closed finger
const RAISES = .62, LOWERS = .85;   // seconds for the arm to go up, and down again
const LONG = .965;                  // how straight his arm is when he points; 1 would be stiff

// how: metres on the model at rest
//   wrist   where the bone of his hand begins      along, out    where his fingers point, and where his palm looks
//   fingers little, ring, middle, index: [knuckle, tip], each [along, towards the thumb, out] from the wrist; the last one points
//   thumb   [root, tip, tip in the fist], the same way
export function createHand(object, bones, how, tall) {
  const f = new THREE.Vector3(...how.along).normalize(), n = new THREE.Vector3(...how.out), a = new THREE.Vector3(), wrist = new THREE.Vector3(...how.wrist);
  n.addScaledVector(f, -n.dot(f)).normalize();
  a.crossVectors(f, n); // towards the thumb
  const at = ([x, y, z], out = new THREE.Vector3()) => out.copy(wrist).addScaledVector(f, x).addScaledVector(a, y).addScaledVector(n, z);
  const fingers = how.fingers.map(([base, tip]) => {
    const from = at(base), e = at(tip).sub(from), long = e.length(), s = new THREE.Vector3(), m = new THREE.Vector3();
    e.normalize();
    m.copy(n).addScaledVector(e, -n.dot(e)).normalize();
    s.crossVectors(m, e);
    return { base, tip, from, e, m, s, r: long / ROLLED };
  });
  const root = at(how.thumb[0]), was = at(how.thumb[1]).sub(root), thumb = new THREE.Quaternion().setFromUnitVectors(was.clone().normalize(), at(how.thumb[2]).sub(root).normalize()), length = was.length();
  was.normalize();

  // ---------- his fingers ----------
  const uFist = { value: new THREE.Vector2() }; // how far closed: the three fingers and the thumb, the index finger
  const p = new THREE.Vector3(), q = new THREE.Vector3(), w = new THREE.Vector3(), turn = new THREE.Quaternion(), normal = new THREE.Vector3();
  object.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, { position, normal: normals, skinIndex, skinWeight } = g.attributes, bone = o.skeleton.bones.indexOf(bones.righthand);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, k = (max.y - min.y) / tall, fold = new Float32Array(position.count * 4), folded = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      normal.fromBufferAttribute(normals, i);
      let held = 0;
      for (let c = 0; c < 4; c++) if (skinIndex.getComponent(i, c) === bone) held += skinWeight.getComponent(i, c);
      if (held > .3) {
        p.set(position.getX(i) / k, (position.getY(i) - min.y) / k, position.getZ(i) / k);
        w.copy(p).sub(wrist);
        const x = w.dot(f), y = w.dot(a), u = q.copy(p).sub(root).dot(was);
        q.copy(p);
        if (y > (x > .078 ? .048 : .036) && x < .110) { // the thumb
          turn.identity().slerp(thumb, smooth(-.12 * length, .45 * length, u));
          q.sub(root).applyQuaternion(turn).add(root);
          normal.applyQuaternion(turn);
        } else if (x > how.fingers[0][0][0] - .012) { // the finger whose middle line is nearest
          let best = null, near = 9;
          fingers.forEach((one, j) => { const t = clamp((x - one.base[0]) / (one.tip[0] - one.base[0])), d = Math.abs(y - one.base[1] - (one.tip[1] - one.base[1]) * t); if (d < near) { near = d; best = one; fold[i * 4 + 3] = j === 3 ? 1 : 0; } });
          const { from, e, m, s, r } = best;
          w.copy(p).sub(from);
          const far = w.dot(e), h = w.dot(m), side = w.dot(s), t = Math.max(0, far) / r;
          if (t > 0) {
            q.copy(from).addScaledVector(s, side).addScaledVector(e, (r - h) * Math.sin(t)).addScaledVector(m, r - (r - h) * Math.cos(t));
            normal.applyQuaternion(turn.setFromAxisAngle(s, -t));
          }
        }
        q.sub(p).multiplyScalar(k).toArray(fold, i * 4);
      }
      normal.toArray(folded, i * 3);
    }
    g.setAttribute('fold', new THREE.BufferAttribute(fold, 4));
    g.setAttribute('folded', new THREE.BufferAttribute(folded, 3));
    const m = o.material, before = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + '-hand';
    m.onBeforeCompile = s => {
      before(s);
      s.uniforms.uFist = uFist;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fold; attribute vec3 folded; uniform vec2 uFist;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat fist = fold.w > .5 ? uFist.y : uFist.x; objectNormal = normalize(mix(objectNormal, folded, fist) + 1e-5);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += fold.xyz * fist;');
    };
  });

  // ---------- his arm ----------
  const chain = [bones.rightarm, bones.rightforearm, bones.righthand], [upper, fore, hand] = chain;
  object.updateMatrixWorld(true);
  const restTurn = chain.map(b => b.getWorldQuaternion(new THREE.Quaternion())), restAt = chain.map(b => b.getWorldPosition(new THREE.Vector3()));
  // along each bone, seen from the bone itself
  const upperWay = restAt[1].clone().sub(restAt[0]).normalize().applyQuaternion(restTurn[0].clone().invert()), foreWay = restAt[2].clone().sub(restAt[1]).normalize().applyQuaternion(restTurn[1].clone().invert());
  // his hand is laid along the finger that points, not along the middle of his palm
  const pointer = fingers[3].e.clone(), palm = n.clone().addScaledVector(pointer, -n.dot(pointer)).normalize(), frame = (F, N, out) => { m4.makeBasis(side.crossVectors(F, N), F, N); return out.setFromRotationMatrix(m4); };
  const m4 = new THREE.Matrix4(), side = new THREE.Vector3(), restFrame = frame(pointer, palm, new THREE.Quaternion()).invert();
  const middle = fingers[2], loop = hand.worldToLocal(middle.from.clone().addScaledVector(middle.m, middle.r)); // in the middle of his closed fingers
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), end = new THREE.Vector3(), way = new THREE.Vector3(), pole = new THREE.Vector3(), F = new THREE.Vector3(), N = new THREE.Vector3(), v = new THREE.Vector3();
  const now = chain.map(() => new THREE.Quaternion()), turned = new THREE.Quaternion(), ideal = new THREE.Quaternion(), wanted = new THREE.Quaternion(), swing = new THREE.Quaternion(), parent = new THREE.Quaternion();
  const align = (quat, axis, to) => quat.premultiply(swing.setFromUnitVectors(v.copy(axis).applyQuaternion(quat), to)); // the shortest turn that lays a bone along `to`
  function set(bone, quat) { bone.parent.getWorldQuaternion(parent); bone.quaternion.copy(parent.invert()).multiply(quat); bone.updateMatrixWorld(true); }

  let up = 0, points = false, wants = null, closed = 0, finger = 0;
  const target = new THREE.Vector3();
  return {
    chain, uFist,
    get up() { return up; }, // 0: his arm does what the movement does
    // points at a spot of the world until he is told otherwise
    point(x, y, z) { target.set(x, y, z); points = true; wants = 'point'; },
    // holds a stick that stands upright there
    hold(x, y, z) { target.set(x, y, z); points = false; wants = 'hold'; },
    rest() { wants = null; },
    drop() { up = closed = finger = 0; wants = null; uFist.value.set(0, 0); },
    // the middle of his closed fingers, in the world
    grasp: out => out.copy(loop).applyMatrix4(hand.matrixWorld),
    // after everything else has moved his bones; `turn` is where he faces
    update(dt, turn) {
      up = clamp(up + (wants ? dt / RAISES : -dt / LOWERS));
      closed += ((wants ? 1 : 0) - closed) * (1 - Math.exp(-dt * 9));
      finger += ((wants === 'hold' ? 1 : wants ? 0 : .12) - finger) * (1 - Math.exp(-dt * 9));
      uFist.value.set(wants || closed > .01 ? closed : 0, up > 0 ? finger : 0);
      if (up <= 0) return;
      const k = smooth(0, 1, up);
      object.updateMatrixWorld(true);
      chain.forEach((b, i) => b.getWorldQuaternion(now[i]));
      shoulder.setFromMatrixPosition(upper.matrixWorld);
      const one = v.setFromMatrixPosition(fore.matrixWorld).distanceTo(shoulder), two = end.setFromMatrixPosition(hand.matrixWorld).distanceTo(v), most = (one + two) * LONG;
      way.subVectors(target, shoulder);
      if (points) { F.copy(way).normalize(); way.copy(F).multiplyScalar(most); } else { F.set(way.x, 0, way.z).normalize(); way.addScaledVector(F, -.10); } // the stick stands in his fingers, not in his wrist
      const far = clamp(way.length(), .22, most);
      way.normalize();
      // his palm looks to his left, and a little down when he points
      N.set(F.z, points ? -.75 : 0, -F.x);
      N.addScaledVector(F, -N.dot(F)).normalize();
      pole.set(-Math.cos(turn) * .35, -1, Math.sin(turn) * .35); // his elbow hangs down and a little out
      pole.addScaledVector(way, -pole.dot(way)).normalize();
      const x = (one * one + far * far - two * two) / (2 * far), h = Math.sqrt(Math.max(0, one * one - x * x));
      elbow.copy(shoulder).addScaledVector(way, x).addScaledVector(pole, h);
      end.copy(shoulder).addScaledVector(way, far);
      frame(F, N, turned).multiply(restFrame); // how far his hand is turned from where it is at rest
      // the turn of the palm is shared by the whole arm: a third in the shoulder, a third below the elbow, the rest at the wrist
      elbow.sub(shoulder).normalize();
      align(wanted.copy(now[0]), upperWay, elbow);
      align(ideal.copy(turned).multiply(restTurn[0]), upperWay, elbow);
      wanted.slerp(ideal, .34);
      set(upper, now[0].slerp(wanted, k));
      way.subVectors(end, v.setFromMatrixPosition(fore.matrixWorld)).normalize();
      if (k < 1) way.lerp(v.copy(foreWay).applyQuaternion(now[1]), 1 - k).normalize();
      fore.getWorldQuaternion(wanted);
      align(wanted, foreWay, way);
      align(ideal.copy(turned).multiply(restTurn[1]), foreWay, way);
      wanted.slerp(ideal, .6 * k);
      set(fore, wanted);
      set(hand, now[2].slerp(wanted.copy(turned).multiply(restTurn[2]), k));
    },
  };
}
