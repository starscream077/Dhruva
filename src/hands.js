// The two hands that hold the bow. They are models without a skeleton: src/bow.js moves each of them as one piece.
// Here they are turned and sized so that the left one closes around the grip, which stands upright at 0, and the right one
// holds the string at 0. The arms run back along +z.
import * as THREE from 'three';
import { loadShape, unloadModel } from './models.js';
import { belong } from './lit.js';
import { clamp, smooth } from './world.js';
import { bend } from './creatures.js';

const NAMES = ['bow_hand', 'draw_hand'];
// at: this point of the model comes to 0    roll: turned around the arm    size: until both have the hands of the same young man
// wrist: behind this the arm is drawn out to `long` times its length, bending by `down` and `out`, so that its end is never seen
// lower: the fist closes a little below the middle, so that the arrow can lie on top of it
const LEFT = { at: [0, .142, -.135], roll: -.83, size: .75, lower: .022, wrist: .09, long: 2.6, down: .30, out: -.32 };
const RIGHT = { at: [.004, .112, .082], half: true, roll: 0, size: 1.17, wrist: .10, long: 2.6, down: .25, out: .12 };

async function loadHand(U, name, o) {
  const group = await loadShape(name, { bright: .74, metal: .9 }), place = new THREE.Matrix4().makeScale(o.size, o.size, o.size);
  if (o.half) place.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  place.multiply(new THREE.Matrix4().makeRotationZ(o.roll)).multiply(new THREE.Matrix4().makeTranslation(-o.at[0], -o.at[1], -o.at[2]));
  for (const mesh of group.children) {
    mesh.geometry.applyMatrix4(place);
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const behind = Math.max(0, p.getZ(i) - o.wrist), k = behind / .16;
      p.setXYZ(i, p.getX(i) + o.out * .16 * k * k, p.getY(i) - o.down * .16 * k * k, p.getZ(i) + behind * (o.long - 1) * smooth(0, 1.2, k));
    }
    // the stick inside the fist only shows where the bow bends away from it
    if (!o.half) for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y) > .058 && Math.hypot(p.getX(i), p.getZ(i)) < .03) p.setXYZ(i, 0, Math.sign(y) * .058, 0); }
    if (o.lower) mesh.geometry.translate(0, -o.lower, 0);
    p.needsUpdate = true;
  }
  belong(group, U);
  group.traverse(m => { m.frustumCulled = false; });
  return group;
}

export async function loadHands(U) {
  const [left, right] = await Promise.all([loadHand(U, NAMES[0], LEFT), loadHand(U, NAMES[1], RIGHT)]);
  return { left, right, leave: () => NAMES.forEach(unloadModel) };
}

// ---------- his bare hands at work ----------
// One model, `open_hand`: a flat right hand, palm down, that points along +z with the arm behind it; the left one is its mirror image.
// In the graphics chip its fingers curl around things (uCurl, in radians), and its arm is laid from the wrist to the elbow (uElbow)
// and from there to the shoulder (uEnd): two straight bones with a joint between them.
export const WORKING_HAND = 'open_hand';
const PALM = [0, .046, .095];      // this point of it lies on what he touches
const SHOULDER = [.21, -.30, .03]; // seen from his eyes: to the right, up, behind
const FOREARM = .275, UPPER = .30; // metres
const BENT = 1.13;       // the way along his bones is always so much longer than the straight one
const OUT = 1.25;                    // while he is still further away than this he walks, and his hands stay down
const ELBOW = 68 / 180 * Math.PI, WRIST = 68 / 180 * Math.PI; // no joint bends further than this; 0 is a straight arm
const ARM = { elbow: [.80, -1, .10], lean: .30, honest: true }; // where his elbow points, seen from his eyes, and how far that shoulder may come forward; `honest`: what is too far away he only reaches for, with open fingers. Without it his arm is drawn longer than it is
const JOINT = `
vec3 turnedAlong(vec3 v, vec3 a, vec3 b) { vec3 c = cross(a, b); return v + cross(c, v) + cross(c, cross(c, v)) / max(.05, 1. + dot(a, b)); } // the shortest turn that brings a to b
`;
const WORKS = `
  { vec3 p = transformed, n = objectNormal;
    float finger = smoothstep(.040, .056, p.y) * max(0., p.z - .070), t = finger / .130 * uCurl;
    if (t > .0001) { float r = .130 / uCurl + p.y - .070, c = cos(t), s = sin(t); p.yz = vec2(.070 - .130 / uCurl + r * c, .070 + r * s); n.yz = vec2(n.y * c - n.z * s, n.z * c + n.y * s); }
    if (p.z < 0.) {
      const float SOFT = .055; // so far before and after the elbow the skin goes round the corner
      vec3 a = vec3(0., .060, 0.), wrist = a - vec3(0., 0., .030), one = uElbow - wrist, two = uEnd - uElbow; float l1 = length(one), l2 = length(two); one /= l1; two /= l2;
      float k = min(1., -p.z / .208), s = k < .86 ? k / .86 * (l1 + .030) : l1 + .030 + (k - .86) / .14 * l2, fat = 1. + .16 * smoothstep(.55, 1., k);
      vec3 at, way; float m = s - .030, e = m - l1; // m: from the wrist on; e: from the elbow on
      if (m < .035) { float q = clamp((s + .005) / .070, 0., 1.); vec3 from = a + vec3(0., 0., .005), to = wrist + one * .035; at = mix(mix(from, wrist, q), mix(wrist, to, q), q); way = normalize(mix(wrist - from, to - wrist, q)); }
      else if (e < -SOFT) { at = wrist + one * m; way = one; }
      else if (e < SOFT) { float q = (e + SOFT) / (2. * SOFT); vec3 from = uElbow - one * SOFT, to = uElbow + two * SOFT; at = mix(mix(from, uElbow, q), mix(uElbow, to, q), q); way = normalize(mix(one, two, q)); }
      else { at = uElbow + two * e; way = two; }
      vec3 off = vec3((p.xy - a.xy) * fat, 0.); bool past = e > -SOFT; vec3 first = past ? one : way;
      off = turnedAlong(off, vec3(0., 0., -1.), first); n = turnedAlong(n, vec3(0., 0., -1.), first);
      if (past) { off = turnedAlong(off, one, way); n = turnedAlong(n, one, way); }
      p = at + off;
    }
    transformed = p; objectNormal = n; }`;
// The light model has few corners along the arm. Around the elbow it needs more: each large triangle there becomes four, twice.
function finer(g) {
  for (let round = 0; round < 2; round++) {
    const names = ['position', 'normal', 'uv'], lists = names.map(name => Array.from(g.attributes[name].array)), sizes = names.map(name => g.attributes[name].itemSize), z = i => lists[0][i * 3 + 2], old = g.index.array, index = [], middles = new Map();
    const middle = (a, b) => {
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      if (!middles.has(key)) { middles.set(key, lists[0].length / 3); lists.forEach((l, k) => { for (let c = 0; c < sizes[k]; c++) l.push((l[a * sizes[k] + c] + l[b * sizes[k] + c]) / 2); }); }
      return middles.get(key);
    };
    for (let i = 0; i < old.length; i += 3) {
      const [a, b, c] = [old[i], old[i + 1], old[i + 2]];
      if (Math.min(z(a), z(b), z(c)) > -.10) { index.push(a, b, c); continue; } // where it borders on these the arm is straight, so no gap can open
      const ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
      index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    names.forEach((name, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(lists[k], sizes[k])));
    g.setIndex(index);
  }
}

// Nobody's arm grows, so whoever works with his hands steps up to it first. For guide() of a place: `look` is where his eyes are led, and this adds
// the steps to the spot `far` metres from x, z, on the side to which nx, nz points. Things in the way still stop him (canGo in player.js).
const led = { yaw: 0, pitch: 0, pull: 1.6, vx: 0, vz: 0, steps: true };
export function stepUp(player, look, x, z, far, nx = player.x - x, nz = player.z - z) {
  const l = Math.hypot(nx, nz) || 1, dx = x + nx / l * far - player.x, dz = z + nz / l * far - player.z, off = Math.hypot(dx, dz), speed = off < .02 ? 0 : Math.min(1.9, off * 5) / off;
  led.yaw = look.yaw; led.pitch = look.pitch; led.pull = look.pull;
  led.vx = dx * speed; led.vz = dz * speed;
  return led;
}

// His hands on something that he carries, a prop from props.js, wherever it goes and however it is tipped.
// Points and directions as seen from its foot: x to the right, y up, z towards him.
export function createGrip(prop) {
  const tilt = new THREE.Euler(0, 0, 0, 'YXZ'), palm = new THREE.Vector3(), away = new THREE.Vector3(), fingers = new THREE.Vector3();
  const turned = (v, x, y, z) => { const [, , , turn, lean, roll] = prop.at; return v.set(x, y, z).applyEuler(tilt.set(lean, turn, roll)); };
  const point = (v, x, y, z) => { turned(v, x, y, z).multiplyScalar(prop.at[6]); v.x += prop.at[0]; v.y += prop.at[1]; v.z += prop.at[2]; return v; };
  const holds = (hand, at, out, along, curl) => { point(palm, ...at); hand.reach(palm.x, palm.y, palm.z, turned(away, ...out).normalize().toArray(), turned(fingers, ...along).toArray(), curl); };
  return {
    point, holds,
    // the clay pot, with both hands at its belly
    pot(touch) { holds(touch.right, [.172, .12, .03], [1, -.1, .1], [-.15, -.25, -1], .75); holds(touch.left, [-.172, .12, .03], [-1, -.1, .1], [.15, -.25, -1], .75); },
  };
}

// and work only gets on once he is there: pace() of a thing
export const atHand = (player, x, z) => Math.hypot(player.x - x, player.z - z) < 1.25 ? 1 : .1;

// For a place: const touch = await createTouch(engine, root); then in every frame, for each hand that is busy,
//   touch.right.reach(x, y, z, out, along, curl, most, arm)   the palm on that point; `out` points away from the surface, `along` is where the fingers point; `most`: how far the wrist may bend; `arm`: like ARM
// and touch.update(dt) once. A hand that nobody has asked for in a frame goes back to where it came from.
export async function createTouch(engine, root, { indoors = false } = {}) {
  const { U, camera } = engine, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4(), back = new THREE.Matrix4();
  const hands = await Promise.all([1, -1].map(async side => {
    const group = await loadShape(WORKING_HAND, { bright: .74, metal: .9 }), own = { uCurl: { value: .2 }, uElbow: { value: new THREE.Vector3(0, 0, -.3) }, uEnd: { value: new THREE.Vector3(0, -.2, -.5) } };
    for (const { geometry } of group.children) finer(geometry);
    if (side < 0) for (const { geometry: g } of group.children) { // the mirror image
      for (const name of ['position', 'normal']) { const a = g.attributes[name]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); a.needsUpdate = true; }
      const f = g.index; for (let i = 0; i < f.count; i += 3) { const k = f.getX(i); f.setX(i, f.getX(i + 1)); f.setX(i + 1, k); } f.needsUpdate = true;
    }
    const seat = belong(group, U, { indoors });
    bend(group, 'hand', own, WORKS, null, JOINT);
    group.traverse(m => { m.frustumCulled = false; });
    group.visible = group.matrixAutoUpdate = false;
    root.add(group);
    const at = new THREE.Vector3(), out = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(0, 0, -1), shoulder = new THREE.Vector3(), stays = new THREE.Vector3(), origin = new THREE.Vector3(), wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), line = new THREE.Vector3(), down = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion(), bends = { elbow: 0, wrist: 0, long: 1 };
    let asked = false, there = 0, short = 0, curl = .2, stiff = WRIST, arm = ARM;
    return {
      group, bends, // how far his joints are bent, and how many times longer than in life his arm is drawn, for tests
      get short() { return short; }, // metres that an honest arm is too short
      get there() { return there; }, // 0 not to be seen, 1 on the spot
      reach(x, y, z, [ox, oy, oz], [ax, ay, az], bent = .2, most = WRIST, how = ARM) { stiff = most; arm = how; at.set(x, y, z); out.set(ox, oy, oz); along.set(ax, ay, az); curl = bent; asked = camera.position.distanceToSquared(at) < OUT ** 2; },
      update(dt) {
        there += ((asked ? 1 : 0) - there) * (1 - Math.exp(-dt * (asked ? 9 : 7)));
        asked = false;
        group.visible = there > .03;
        if (!group.visible) { there = 0; return; }
        own.uCurl.value += (Math.max(.02, curl * (1 - .75 * smooth(0, .20, short))) - own.uCurl.value) * (1 - Math.exp(-dt * 10));
        Z.copy(along).normalize();
        Y.copy(out).addScaledVector(Z, -out.dot(Z)).normalize();
        for (let round = 0; ; round++) { // where the arm goes depends on how the hand lies, and the hand may not be bent too far from the arm
          X.crossVectors(Y, Z);
          shoulder.set(SHOULDER[0] * side, SHOULDER[1], SHOULDER[2]).applyMatrix4(camera.matrixWorld);
          stays.copy(shoulder);
          basis.makeBasis(X, Y, Z);
          origin.set(PALM[0], PALM[1], PALM[2]).applyMatrix4(basis).negate().add(at).lerp(shoulder, (1 - there) ** 1.5);
          group.matrix.copy(basis).setPosition(origin);
          // the elbow: two bones of known length between wrist and shoulder leave only one circle for it, and it hangs where that circle is lowest
          wrist.set(0, .060, -.030).applyMatrix4(group.matrix);
          line.subVectors(wrist, shoulder);
          let far = line.length();
          const easy = (FOREARM + UPPER) / BENT; // as far as he can reach with his elbows still bent
          line.divideScalar(far);
          if (far > easy) { const lean = Math.min(arm.lean, far - easy); shoulder.addScaledVector(line, lean); far -= lean; } // he leans forward
          short = arm.honest ? Math.max(0, far - easy) : 0;
          if (short) { origin.addScaledVector(line, -short); wrist.addScaledVector(line, -short); group.matrix.setPosition(origin); far = easy; }
          const least = Math.sqrt(UPPER ** 2 + FOREARM ** 2 + 2 * UPPER * FOREARM * Math.cos(ELBOW));
          if (far < least) { shoulder.addScaledVector(line, far - least); far = least; } // close to his body he takes his shoulder back instead of folding his arm
          const longer = Math.max(1, far / easy), upper = UPPER * longer, fore = FOREARM * longer, a = (upper ** 2 + far ** 2 - fore ** 2) / (2 * far), h = Math.sqrt(Math.max(0, upper ** 2 - a * a));
          down.set(arm.elbow[0] * side, arm.elbow[1], arm.elbow[2]).transformDirection(camera.matrixWorld);
          down.addScaledVector(line, -down.dot(line)).normalize();
          elbow.copy(shoulder).addScaledVector(line, a).addScaledVector(down, h);
          way.subVectors(wrist, elbow).normalize();
          bends.long = longer;
          bends.wrist = Math.acos(clamp(way.dot(Z), -1, 1));
          bends.elbow = Math.acos(clamp(way.dot(line.subVectors(elbow, shoulder).normalize()), -1, 1));
          const over = bends.wrist - stiff;
          if (over < .01 || round > 5) break;
          // first the hand turns on what it touches; only what is still missing lifts it
          const aside = Math.atan2(way.dot(X), way.dot(Z));
          if (round < 3) turn.setFromAxisAngle(Y, Math.sign(aside) * Math.min(Math.abs(aside), over)); else turn.setFromAxisAngle(X.crossVectors(Z, way).normalize(), over);
          Z.applyQuaternion(turn); Y.applyQuaternion(turn);
        }
        seat.place(origin.x, origin.y - 1, origin.z);
        group.matrixWorldNeedsUpdate = true;
        back.copy(group.matrix).invert();
        own.uElbow.value.copy(elbow).applyMatrix4(back);
        own.uEnd.value.copy(shoulder).lerp(stays, .85).applyMatrix4(back); // his eyes stay where they are when he leans forward, and so must the end of his arm, or one would see it
      },
    };
  }));
  const [right, left] = hands;
  return { right, left, update(dt) { right.update(dt); left.update(dt); }, hide() { for (const h of hands) h.group.visible = false; }, leave: () => unloadModel(WORKING_HAND) };
}
