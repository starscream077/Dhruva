// Bought movements, made natural. They were recorded for a stranger's body and overdo things, so before a person uses them:
//   - his palms turn towards his thighs. The models stood with their palms to the front, and every movement carried that along
//   - his arms hang closer to his body
//   - his shoulders hang and his elbows are a little bent (LOOSE)
//   - what sways too much sways less (CALM)
//   - when he stands, listens or speaks, his legs are the same quiet ones, so his feet never slide
//   - he sits upright, with his hands on his thighs (src/sitting.js)
//   - three new movements are cut from the others: `sinks` and `rises`, the way down to the ground and up again, and `steps`, for turning on the spot
import * as THREE from 'three';
import { sitting } from './sitting.js';

const TWIST = [.62, .46];         // how far forearm and hand turn inwards, in radians
const CLOSER = .13;               // how far the upper arms come in, in radians
const LOOSE = { stand: 1, listen: 1, walk: .6, skip: .3, talk: .35, open: .35, scold: .3, refuse: .3 }; // in which movements his shoulders hang and his elbows are a little bent, and how much
const ELBOWS = { left: .25, right: .34 }, WRISTS = .18, SHOULDERS = { drop: .10, forward: .10 }, BEHIND = .07; // radians: both arms never hang in the same way
const LEGS = ['hips', 'leftupleg', 'leftleg', 'leftfoot', 'lefttoebase', 'rightupleg', 'rightleg', 'rightfoot', 'righttoebase'];
const ARMS = ['leftshoulder', 'leftarm', 'leftforearm', 'lefthand', 'rightshoulder', 'rightarm', 'rightforearm', 'righthand'], BACK = ['spine02', 'spine01', 'spine'], HEAD = ['neck', 'head'];
// what is left of a movement, 1 is all of it. Only the way it strays from its own middle gets smaller
const CALM = {
  walk: { hips: .55, back: .55, head: .4, arms: .72, legs: .88 }, stand: { back: .7, head: .6, arms: .6 }, listen: { back: .6, head: .5, arms: .55 }, talk: { back: .6, head: .5, arms: .8 },
  open: { back: .6, head: .5, arms: .8 }, scold: { back: .7, head: .6, arms: .85 }, refuse: { back: .6, head: .6, arms: .9 }, work: { back: .85, head: .7, arms: .62 }, skip: { arms: .7 },
};
const QUIET = { clip: 'bow', at: 1.3 }; // the moment when somebody stands best: upright, his feet a hand apart
const DOWN = [.40, 1.62], UP = [3.30, 4.85]; // the two halves of `pick`, in seconds
const STEP = .36;                 // how much of a walk is left in steps on the spot

const a = new THREE.Quaternion(), b = new THREE.Quaternion(), c = new THREE.Quaternion(), v = new THREE.Vector3();
const nameOf = track => track.name.slice(0, track.name.lastIndexOf('.')).replace(/^.*[:|]/, '').toLowerCase(), kind = track => track.name.slice(track.name.lastIndexOf('.') + 1);
const find = (clip, bone, what = 'quaternion') => clip.tracks.find(t => nameOf(t) === bone && kind(t) === what);
const each = (track, change) => { for (let i = 0; i < track.values.length; i += 4) { a.fromArray(track.values, i); change(a, track.times[i / 4]); a.normalize().toArray(track.values, i); } };
function sample(track, t, out) { // where a turn is at the time t
  const { times, values } = track;
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  if (times.length < 2) return out.fromArray(values, 0);
  return out.fromArray(values, i * 4).slerp(c.fromArray(values, i * 4 + 4), THREE.MathUtils.clamp((t - times[i]) / (times[i + 1] - times[i]), 0, 1));
}
function middle(track, out) {
  const first = [track.values[0], track.values[1], track.values[2], track.values[3]], sum = [0, 0, 0, 0];
  for (let i = 0; i < track.values.length; i += 4) { let same = 0; for (let k = 0; k < 4; k++) same += track.values[i + k] * first[k]; for (let k = 0; k < 4; k++) sum[k] += (same < 0 ? -1 : 1) * track.values[i + k]; }
  return out.set(...sum).normalize();
}
function calm(clip, bones, share) {
  if (share === undefined || share === 1) return;
  for (const name of bones) { const track = find(clip, name), rest = new THREE.Quaternion(); if (!track) continue; middle(track, rest); each(track, q => q.slerp(rest, 1 - share)); }
}
function cut(clip, name, [from, to]) {
  const tracks = clip.tracks.map(track => {
    const size = track.getValueSize(), times = [], values = [];
    track.times.forEach((t, i) => { if (t >= from - 1e-4 && t <= to + 1e-4) { times.push(t - from); for (let k = 0; k < size; k++) values.push(track.values[i * size + k]); } });
    if (!times.length) { times.push(0); for (let k = 0; k < size; k++) values.push(track.values[k]); }
    return new track.constructor(track.name, times, values);
  });
  return new THREE.AnimationClip(name, to - from, tracks);
}

// gives back new clips; the ones in the file stay as they are
// stride: how long his steps are, 1 is as they were bought
// loose: { much, palms } how much his shoulders hang and his elbows bend, 1 is usual, 0 as they were bought; palms: radians that his hands turn further inwards, for a model whose palms look too far ahead
export function natural(object, bought, { stride = 1, loose = {} } = {}) {
  let skin = null;
  object.traverse(o => { if (o.isSkinnedMesh) skin ??= o; });
  const rest = {}, clips = Object.fromEntries(Object.entries(bought).map(([name, clip]) => [name, clip.clone()]));
  skin.skeleton.bones.forEach((bone, i) => { const r = rest[bone.name.replace(/^.*[:|]/, '').toLowerCase()] = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; new THREE.Matrix4().copy(skin.skeleton.boneInverses[i]).invert().decompose(r.p, r.q, v); });

  // the arms, the same in every movement
  const turns = [];
  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    const { [side + 'forearm']: fore, [side + 'hand']: hand, [side + 'shoulder']: shoulder } = rest;
    if (!fore || !hand || !shoulder) continue;
    const along = hand.p.clone().sub(fore.p).normalize(); // from elbow to wrist
    [[side + 'forearm', fore, TWIST[0]], [side + 'hand', hand, TWIST[1]]].forEach(([name, r, much]) => turns.push([name, new THREE.Quaternion().setFromAxisAngle(along.clone().applyQuaternion(b.copy(r.q).invert()), sign * much), false]));
    const inwards = new THREE.Quaternion().setFromAxisAngle(v.set(0, 0, 1), -sign * CLOSER);
    turns.push([side + 'arm', shoulder.q.clone().invert().multiply(inwards).multiply(shoulder.q), true]);
  }
  const { much: share = 1, palms = 0 } = loose;
  if (share) for (const [side, sign] of [['left', 1], ['right', -1]]) {
    const { [side + 'forearm']: fore, [side + 'hand']: hand, [side + 'shoulder']: shoulder, [side + 'arm']: upper, spine } = rest;
    if (!fore || !hand || !shoulder || !upper || !spine) continue;
    const hinge = hand.p.clone().sub(fore.p).normalize().cross(v.set(0, 0, 1)).normalize(), own = (r, axis) => axis.clone().applyQuaternion(b.copy(r.q).invert()); // around this axis his hand comes up to the front
    const along = hand.p.clone().sub(fore.p).normalize();
    for (const [clipName, part] of Object.entries(LOOSE)) {
      const much = part * share, clip = clips[clipName], turn = (bone, q, before) => { const track = clip && find(clip, bone); if (track) each(track, old => before ? old.premultiply(q) : old.multiply(q)); };
      turn(side + 'forearm', new THREE.Quaternion().setFromAxisAngle(own(fore, hinge), ELBOWS[side] * much));
      turn(side + 'hand', new THREE.Quaternion().setFromAxisAngle(own(hand, hinge), WRISTS * much));
      if (palms) for (const [bone, r] of [['forearm', fore], ['hand', hand]]) turn(side + bone, new THREE.Quaternion().setFromAxisAngle(own(r, along), sign * palms * part / 2));
      const falls = new THREE.Quaternion().setFromAxisAngle(v.set(0, 0, 1), -sign * SHOULDERS.drop * much).multiply(new THREE.Quaternion().setFromAxisAngle(v.set(0, 1, 0), -sign * SHOULDERS.forward * much));
      turn(side + 'shoulder', spine.q.clone().invert().multiply(falls).multiply(spine.q), true);
      const back = new THREE.Quaternion().setFromAxisAngle(v.set(1, 0, 0), BEHIND * much).multiply(falls.invert()); // the arm itself does not go along with his shoulder
      turn(side + 'arm', shoulder.q.clone().invert().multiply(back).multiply(shoulder.q), true);
    }
  }
  for (const clip of Object.values(clips)) for (const [name, turn, before] of turns) { const track = find(clip, name); if (track) each(track, q => before ? q.premultiply(turn) : q.multiply(turn)); }

  for (const [name, much] of Object.entries(CALM)) {
    const clip = clips[name];
    if (!clip) continue;
    calm(clip, ['hips'], much.hips); calm(clip, BACK, much.back); calm(clip, HEAD, much.head); calm(clip, ARMS, much.arms); calm(clip, LEGS.slice(1), name === 'walk' ? much.legs * stride : much.legs);
  }

  // one pair of quiet legs for all that he does standing
  const still = clips[QUIET.clip];
  if (still) {
    const legs = {}, where = find(still, 'hips', 'position');
    for (const name of LEGS) { const track = find(still, name); if (track) legs[name] = sample(track, QUIET.at, new THREE.Quaternion()); }
    const at = where && Math.max(0, where.times.findIndex(t => t >= QUIET.at)) * 3;
    for (const name of ['stand', 'listen', 'talk', 'open', 'scold', 'refuse']) {
      const clip = clips[name], hips = clip && find(clip, 'hips'), back = clip && find(clip, BACK[0]);
      if (!hips || !back) continue;
      const old = hips.clone(), newly = legs.hips.clone().invert(); // his back stays as upright as it was, on other hips
      each(back, (q, t) => q.premultiply(sample(old, t, b)).premultiply(newly));
      for (const bone in legs) { const track = find(clip, bone); if (track) each(track, q => q.copy(legs[bone])); }
      const place = find(clip, 'hips', 'position');
      if (place && where) for (let i = 0; i < place.values.length; i++) place.values[i] = where.values[at + i % 3];
    }
  }
  if (clips.sit) clips.sit = sitting(object, skin, clips.sit);
  if (clips.pick) { clips.sinks = cut(clips.pick, 'sinks', DOWN); clips.rises = cut(clips.pick, 'rises', UP); }
  if (clips.walk && clips.stand) { // steps on the spot: a walk that hardly leaves the way he stands
    const steps = clips.steps = clips.walk.clone(), from = new THREE.Quaternion();
    steps.name = 'steps';
    for (const track of steps.tracks) {
      const other = find(clips.stand, nameOf(track), kind(track));
      if (!other) continue;
      if (kind(track) === 'quaternion') { sample(other, 0, from); each(track, q => q.slerp(from, 1 - STEP)); }
      else if (kind(track) === 'position') for (let i = 0; i < track.values.length; i++) track.values[i] = other.values[i % 3] + (track.values[i] - other.values[i % 3]) * STEP;
    }
  }
  return clips;
}
