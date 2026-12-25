// Gives one character the movement of another. Used by shrink.mjs for --clip.
// Both must have bones with the same names, so rig them with the same tool. Size, limbs and resting pose may differ:
// every arm and leg points where it points on the first body, and the feet meet the ground at the right height.
import { Matrix4, Quaternion, Vector3 } from 'three';

const STEPS = 30; // frames a second
const GOING = /walk|run|carry|sneak|crawl|march|strut|skip|trot|gallop|swim|charge/i;
const word = n => n.getName().replace(/^.*[:|]/, '').replace(/^mixamorig_?/i, '').replace(/[\s_.]/g, '').toLowerCase();
const isLimb = w => /(arm|leg|thigh|calf|shin)\d*[lr]?$/.test(w); // arms and legs, but not shoulders, hands or feet
const isLow = w => /(leg|calf|shin|foot|ankle|toe|ball)/.test(w) && !/up/.test(w);
const flat = v => v.setY(0).normalize();
const turnOf = m => new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m));
const local = n => new Matrix4().compose(new Vector3(...n.getTranslation()), new Quaternion(...n.getRotation()), new Vector3(...n.getScale()));

// Reads a skeleton: its bones by name, and how they stand at rest.
function body(root, wanted, common) {
  const skin = root.listSkins().sort((a, b) => b.listJoints().length - a.listJoints().length)[0];
  const joints = skin ? skin.listJoints() : root.listNodes().filter(n => wanted.has(word(n)));
  const world = new Map(joints.map(j => [j, new Matrix4().fromArray(j.getWorldMatrix())]));
  const binds = skin?.getInverseBindMatrices();
  if (binds) { // some files leave the skeleton in the first frame of the movement: then take the rest pose from the skin
    const undo = joints.map((_, i) => new Matrix4().fromArray(binds.getElement(i, [])));
    const off = joints.map((j, i) => world.get(j).clone().multiply(undo[i]));
    const middle = turnOf(off[0]), wide = Math.max(...off.map(m => turnOf(m).angleTo(middle)));
    if (wide < .05) common = off[0];
    else if (common) joints.forEach((j, i) => world.set(j, common.clone().multiply(undo[i].clone().invert())));
  }
  const named = new Map(joints.map(j => [word(j), j])), at = j => new Vector3().setFromMatrixPosition(world.get(j));
  const low = joints.filter(j => isLow(word(j))), ground = Math.min(...(low.length ? low : joints).map(j => at(j).y));
  const inside = new Set(joints), first = joints.find(j => !inside.has(j.getParentNode())) ?? joints[0];
  const left = named.get('leftupleg') ?? named.get('leftthigh') ?? named.get('thighl'), right = named.get('rightupleg') ?? named.get('rightthigh') ?? named.get('thighr');
  const side = left && right ? flat(at(left).sub(at(right))) : new Vector3(1, 0, 0);
  return { joints, world, named, at, low, ground, first, side, common, tall: at(first).y - ground };
}

const next = (b, j) => { // the bone that an arm or leg leads to
  const kids = j.listChildren().filter(c => b.world.has(c)); return kids.find(c => /(arm|leg|calf|shin|hand|wrist|foot|ankle)/.test(word(c))) ?? kids[0];
};

function reader(channel) { // value of one track at any moment
  const s = channel.getSampler(), T = s.getInput().getArray(), V = s.getOutput(), smooth = s.getInterpolation() == 'CUBICSPLINE', step = s.getInterpolation() == 'STEP';
  const get = i => V.getElement(smooth ? i * 3 + 1 : i, []), turn = channel.getTargetPath() == 'rotation'; let i = 0;
  return t => {
    if (i && T[i] > t) i = 0; while (i < T.length - 2 && T[i + 1] <= t) i++;
    const a = get(i), j = Math.min(i + 1, T.length - 1), f = j == i || step ? +(t >= T[j]) : Math.min(1, Math.max(0, (t - T[i]) / (T[j] - T[i] || 1))), b = get(j);
    return turn ? new Quaternion(...a).slerp(new Quaternion(...b), f) : new Vector3(...a).lerp(new Vector3(...b), f);
  };
}

const track = (doc, to, node, path, times, values, type) => {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer(), s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(values).setBuffer(buffer)).setInterpolation('LINEAR');
  to.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
};

// Adds the first movement of another file under a new name.
export function borrow(doc, file, name) {
  const mine = body(doc.getRoot()), from = file.getRoot().listAnimations()[0]; if (!from) return { empty: true };
  const theirs = body(file.getRoot(), mine.named, mine.common), pairs = [...mine.named].filter(([w]) => theirs.named.has(w)).map(([w, j]) => [w, j, theirs.named.get(w)]);
  const lost = [...theirs.named.keys()].filter(w => !mine.named.has(w)).length; if (!pairs.length) return { lost, none: true };
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer(), to = doc.createAnimation(name), channels = from.listChannels().filter(c => c.getTargetNode());

  const same = pairs.every(([, a, b]) => { // the same body: take the tracks as they are
    const p = new Vector3(...a.getTranslation()), q = new Vector3(...b.getTranslation()), move = a != mine.first && channels.some(c => c.getTargetNode() == b) ? 1 : 0;
    return turnOf(mine.world.get(a)).angleTo(turnOf(theirs.world.get(b))) < .02 && (!move || p.distanceTo(q) < .01 * mine.tall / Math.max(1e-9, new Vector3().setFromMatrixScale(mine.world.get(a)).x) + 1e-6);
  }) && Math.abs(mine.tall / theirs.tall - 1) < .01;
  if (same) {
    const copy = a => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buffer);
    for (const c of channels) {
      const n = mine.named.get(word(c.getTargetNode())), q = c.getSampler(); if (!n) continue;
      const s = doc.createAnimationSampler().setInput(copy(q.getInput())).setOutput(copy(q.getOutput())).setInterpolation(q.getInterpolation());
      to.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(n).setTargetPath(c.getTargetPath()).setSampler(s));
    }
    return { lost, same };
  }

  // Another body: work out every frame anew.
  const reads = new Map(); for (const c of channels) { const n = c.getTargetNode(); if (!reads.has(n)) reads.set(n, {}); if (c.getTargetPath() != 'weights') reads.get(n)[c.getTargetPath()] = reader(c); }
  const ends = channels.map(c => c.getSampler().getInput().getArray()), t0 = Math.min(...ends.map(a => a[0])), t1 = Math.max(...ends.map(a => a.at(-1)));
  const count = Math.max(2, Math.round((t1 - t0) * STEPS) + 1), times = Float32Array.from({ length: count }, (_, i) => (t1 - t0) * i / (count - 1));
  const face = new Quaternion().setFromUnitVectors(theirs.side, mine.side), ratio = mine.tall / theirs.tall; // both looking the same way
  const partner = new Map(pairs.map(([, a, b]) => [a, b])), fix = new Map();
  for (const [w, a, b] of pairs) { // how my bone at rest has to be turned to stand like theirs at rest
    const rest = turnOf(mine.world.get(a)), other = face.clone().multiply(turnOf(theirs.world.get(b))).invert(), k = isLimb(w) && next(mine, a), l = k && next(theirs, b);
    const lean = new Quaternion(); if (k && l && word(k) == word(l)) lean.setFromUnitVectors(mine.at(k).sub(mine.at(a)).normalize(), theirs.at(l).sub(theirs.at(b)).normalize().applyQuaternion(face));
    fix.set(a, other.multiply(lean).multiply(rest));
  }
  const order = [], seen = new Set(), visit = j => { if (seen.has(j)) return; const p = j.getParentNode(); if (p && mine.world.has(p)) visit(p); seen.add(j); order.push(j); }; mine.joints.forEach(visit);
  const above = mine.first.getParentNode() ? new Matrix4().fromArray(mine.first.getParentNode().getWorldMatrix()) : new Matrix4(), under = above.clone().invert();
  const turns = new Map(pairs.map(([, a]) => [a, new Float32Array(count * 4)])), place = new Float32Array(count * 3), hip = partner.get(mine.first) ?? theirs.first;

  for (let f = 0; f < count; f++) {
    const t = t0 + times[f], cache = new Map(), them = n => { // their bones in the world at this moment
      if (cache.has(n)) return cache.get(n); const r = reads.get(n), m = r ? new Matrix4().compose(r.translation?.(t) ?? new Vector3(...n.getTranslation()), r.rotation?.(t) ?? new Quaternion(...n.getRotation()), r.scale?.(t) ?? new Vector3(...n.getScale())) : local(n);
      const p = n.getParentNode(); if (p) m.premultiply(them(p)); cache.set(n, m); return m;
    };
    const now = new Map(), turned = new Map(), theirPlace = n => new Vector3().setFromMatrixPosition(them(n));
    for (const j of order) {
      const p = j.getParentNode(), up = now.get(p) ?? (p ? new Matrix4().fromArray(p.getWorldMatrix()) : new Matrix4()), upTurn = turned.get(p) ?? turnOf(up), b = partner.get(j);
      const want = b ? face.clone().multiply(turnOf(them(b))).multiply(fix.get(j)) : upTurn.clone().multiply(new Quaternion(...j.getRotation())), q = upTurn.clone().invert().multiply(want).normalize();
      turned.set(j, want); now.set(j, up.clone().multiply(new Matrix4().compose(new Vector3(...j.getTranslation()), q, new Vector3(...j.getScale()))));
      const out = turns.get(j); if (out) { if (f && out[f * 4 - 4] * q.x + out[f * 4 - 3] * q.y + out[f * 4 - 2] * q.z + out[f * 4 - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(out, f * 4); }
    }
    const goal = theirPlace(hip).sub(theirs.at(hip)).applyQuaternion(face).multiplyScalar(ratio).add(mine.at(mine.first)), stands = new Vector3().setFromMatrixPosition(now.get(mine.first)), shift = goal.clone().sub(stands);
    const lows = mine.low.filter(j => partner.has(j)); if (lows.length) { // the lowest of knees and feet is as high above the ground as theirs
      const me = Math.min(...lows.map(j => new Vector3().setFromMatrixPosition(now.get(j)).y)) + shift.y - mine.ground, they = Math.min(...lows.map(j => theirPlace(partner.get(j)).y)) - theirs.ground; goal.y += they * ratio - me;
    }
    goal.applyMatrix4(under).toArray(place, f * 3);
  }
  const clock = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  for (const [j, v] of turns) track(doc, to, j, 'rotation', clock, v, 'VEC4');
  track(doc, to, mine.first, 'translation', clock, place, 'VEC3');
  return { lost, frames: count };
}

// Movements that go somewhere stay on the spot, so that the game can move the character itself. Gives back how fast to move it.
export function stay(doc) {
  const mine = doc.getRoot().listSkins().length ? body(doc.getRoot()) : null, speeds = []; if (!mine) return speeds;
  const p = mine.first.getParentNode(), M = p ? new Matrix4().fromArray(p.getWorldMatrix()) : new Matrix4(), back = M.clone().invert();
  for (const a of doc.getRoot().listAnimations()) {
    if (!GOING.test(a.getName())) continue; const c = a.listChannels().find(c => c.getTargetNode() == mine.first && c.getTargetPath() == 'translation'); if (!c || c.getSampler().getInterpolation() == 'CUBICSPLINE') continue;
    const T = c.getSampler().getInput().getArray(), out = c.getSampler().getOutput(), P = Array.from({ length: T.length }, (_, i) => new Vector3(...out.getElement(i, [])).applyMatrix4(M)), way = P.at(-1).clone().sub(P[0]).setY(0), long = T.at(-1) - T[0];
    if (!(long > 0) || way.length() < .2 * mine.tall) continue;
    const kept = new Float32Array(T.length * 3); P.forEach((v, i) => v.addScaledVector(way, -(T[i] - T[0]) / long).applyMatrix4(back).toArray(kept, i * 3));
    c.getSampler().setOutput(doc.createAccessor().setType('VEC3').setArray(kept).setBuffer(out.getBuffer() ?? doc.getRoot().listBuffers()[0])); speeds.push([a.getName(), way.length() / long]);
  }
  return speeds;
}
