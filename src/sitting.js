// How people sit on the ground with crossed legs. The bought movement slumps, and its hands sink into the legs. So its legs are kept,
// and the rest is laid by code, once for each person: an upright back that breathes, and both hands on the thighs, on top of the cloth.
import * as THREE from 'three';

const LEAN = .035;                   // radians that his chest still leans forward
const BREATH = 4.6, RISES = .013;    // seconds for one breath, and how far his chest rises with it, in radians
const ON_THIGH = .52, HAND = .155;   // where his wrist is between hip and knee; from wrist to finger tips in metres
const ABOVE = .023;                  // the wrist over the cloth, in metres
const INWARDS = .30;                 // radians that his fingers point further inwards than his thigh
const TWIST = [.34, .62];            // how much of the turn of his palm the upper arm and the forearm take

const v = new THREE.Vector3(), q = new THREE.Quaternion(), parent = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), m = new THREE.Matrix4();
const align = (quat, axis, to) => quat.premultiply(q.setFromUnitVectors(v.copy(axis).applyQuaternion(quat), to));
const setWorld = (bone, quat) => { bone.parent.getWorldQuaternion(parent); bone.quaternion.copy(parent.invert()).multiply(quat); bone.updateMatrixWorld(true); };
const frame = (F, N) => { const n = N.clone().addScaledVector(F, -N.dot(F)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(new THREE.Vector3().crossVectors(F, n), F, n)); };

// object: the model at rest, at 0.   gives back a clip that goes round and round
export function sitting(object, skin, clip) {
  const bones = {}, nameOf = track => track.name.slice(0, track.name.lastIndexOf('.')).replace(/^.*[:|]/, '').toLowerCase();
  for (const bone of skin.skeleton.bones) bones[bone.name.replace(/^.*[:|]/, '').toLowerCase()] = bone;
  const all = Object.values(bones), was = all.map(b => [b.quaternion.clone(), b.position.clone()]);
  object.updateMatrixWorld(true);
  const rest = {};
  for (const name in bones) rest[name] = { q: bones[name].getWorldQuaternion(new THREE.Quaternion()), p: bones[name].getWorldPosition(new THREE.Vector3()), own: bones[name].quaternion.clone() };
  const { skinIndex, skinWeight, position } = skin.geometry.attributes, owner = i => { let best = 0, k = 0; for (let c = 0; c < 4; c++) if (skinWeight.getComponent(i, c) > best) { best = skinWeight.getComponent(i, c); k = skinIndex.getComponent(i, c); } return skin.skeleton.bones[k]; };
  // which way his fingers point at rest: from the wrist to the middle of what hangs on the bone of his hand
  const fingers = {};
  for (const side of ['left', 'right']) {
    const sum = new THREE.Vector3(), hand = bones[side + 'hand'];
    let n = 0;
    for (let i = 0; i < position.count; i++) if (owner(i) === hand) { skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld); if (v.distanceTo(rest[side + 'hand'].p) > .10) { sum.add(v); n++; } }
    fingers[side] = n ? sum.divideScalar(n).sub(rest[side + 'hand'].p).normalize() : rest[side + 'hand'].p.clone().sub(rest[side + 'forearm'].p).normalize();
  }

  // the legs, as they were bought
  const last = track => track.values.slice(-track.getValueSize());
  for (const track of clip.tracks) { const bone = bones[nameOf(track)]; if (bone) { if (track.name.endsWith('quaternion')) bone.quaternion.fromArray(last(track)); else if (track.name.endsWith('position')) bone.position.fromArray(last(track)); } }
  object.updateMatrixWorld(true);

  // his back: his hips lean back, and up to his chest the spine makes good for it
  const hips = bones.hips.getWorldQuaternion(new THREE.Quaternion()).multiply(rest.hips.q.clone().invert()), tilt = 2 * Math.atan2(hips.x, hips.w);
  const back = extra => {
    for (const [name, angle] of [['spine02', tilt * .40], ['spine01', tilt * .10 + LEAN * .5 + extra * .5], ['spine', LEAN + extra], ['neck', LEAN * .6], ['head', 0]]) if (bones[name]) setWorld(bones[name], new THREE.Quaternion().setFromAxisAngle(X, angle).multiply(rest[name].q));
  };
  back(0);
  for (const side of ['left', 'right']) for (const part of ['shoulder', 'arm', 'forearm', 'hand']) bones[side + part].quaternion.copy(rest[side + part].own);
  object.updateMatrixWorld(true);

  // how high his legs and the cloth on them are: the skin is asked where it is now
  const arms = new Set(['left', 'right'].flatMap(s => ['arm', 'forearm', 'hand'].map(p => bones[s + p]))), top = [];
  for (let i = 0; i < position.count; i++) if (!arms.has(owner(i))) { skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld); if (v.y < bones.spine01.getWorldPosition(new THREE.Vector3()).y + .06 && v.z > 0) top.push([v.x, v.y, v.z]); }
  const height = (x, z) => { let y = 0; for (const p of top) if (Math.hypot(p[0] - x, p[2] - z) < .045 && p[1] > y) y = p[1]; return y; };

  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    const [upper, fore, hand] = ['arm', 'forearm', 'hand'].map(p => bones[side + p]), at = b => b.getWorldPosition(new THREE.Vector3()), hip = at(bones[side + 'upleg']), knee = at(bones[side + 'leg']), shoulder = at(upper);
    const one = rest[side + 'arm'].p.distanceTo(rest[side + 'forearm'].p), two = rest[side + 'forearm'].p.distanceTo(rest[side + 'hand'].p);
    const way = Math.atan2(knee.x - hip.x, knee.z - hip.z) - sign * INWARDS, x = hip.x + (knee.x - hip.x) * ON_THIGH, z = hip.z + (knee.z - hip.z) * ON_THIGH, tx = x + Math.sin(way) * HAND * .8, tz = z + Math.cos(way) * HAND * .8;
    const under = Math.max(height(x, z), height((x + tx) / 2, (z + tz) / 2) - .02), end = new THREE.Vector3(x, under + ABOVE, z), slope = Math.max(-.6, Math.min(.35, (height(tx, tz) + .015 - end.y) / (HAND * .8)));
    const F = new THREE.Vector3(Math.sin(way), slope, Math.cos(way)).normalize(), turned = frame(F, new THREE.Vector3(0, -1, 0)).multiply(frame(fingers[side], new THREE.Vector3(0, 0, 1)).invert());
    // two bones of known length between shoulder and wrist; the elbow hangs out to the side and back
    const line = end.clone().sub(shoulder), far = Math.min(line.length(), (one + two) * .985), pole = new THREE.Vector3(sign * .75, -.55, -.55);
    line.normalize();
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const along = (one * one + far * far - two * two) / (2 * far), elbow = line.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, one * one - along * along)));
    const lay = (bone, name, next, to, share) => {
      const axis = rest[side + next].p.clone().sub(rest[side + name].p).normalize().applyQuaternion(rest[side + name].q.clone().invert()), short = align(bone.getWorldQuaternion(new THREE.Quaternion()), axis, to), ideal = align(turned.clone().multiply(rest[side + name].q), axis, to);
      setWorld(bone, short.slerp(ideal, share));
    };
    lay(upper, 'arm', 'forearm', elbow.clone().normalize(), TWIST[0]);
    lay(fore, 'forearm', 'hand', shoulder.clone().addScaledVector(line, far).sub(at(fore)).normalize(), TWIST[1]);
    setWorld(hand, turned.clone().multiply(rest[side + 'hand'].q));
  }

  // one breath
  const pose = {}, breath = {};
  for (const name in bones) pose[name] = bones[name].quaternion.toArray();
  back(-RISES);
  for (const name of ['spine02', 'spine01', 'spine', 'neck', 'head']) if (bones[name]) breath[name] = bones[name].quaternion.toArray();
  const tracks = clip.tracks.map(track => {
    const name = nameOf(track), turn = track.name.endsWith('quaternion') && pose[name];
    if (!turn) { const value = last(track); return new track.constructor(track.name, [0, BREATH], [...value, ...value]); }
    return breath[name] ? new track.constructor(track.name, [0, BREATH * .42, BREATH], [...turn, ...breath[name], ...turn]) : new track.constructor(track.name, [0, BREATH], [...turn, ...turn]);
  });
  all.forEach((b, i) => { b.quaternion.copy(was[i][0]); b.position.copy(was[i][1]); });
  object.updateMatrixWorld(true);
  return new THREE.AnimationClip('sit', BREATH, tracks);
}
