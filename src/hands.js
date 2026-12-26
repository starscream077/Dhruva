// The two hands that hold the bow. They are models without a skeleton: src/bow.js moves each of them as one piece.
// Here they are turned and sized so that the left one closes around the grip, which stands upright at 0, and the right one
// holds the string at 0. The arms run back along +z.
import * as THREE from 'three';
import { loadShape, unloadModel } from './models.js';
import { belong } from './lit.js';
import { smooth } from './world.js';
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
// In the graphics chip its fingers curl around things (uCurl, in radians) and its arm runs in a bow to where his shoulder is (uEnd).
export const WORKING_HAND = 'open_hand';
const PALM = [0, .046, .095];      // this point of it lies on what he touches
const SHOULDER = [.25, -.46, .06]; // seen from his eyes: to the right, up, behind
const WORKS = `
  { vec3 p = transformed, n = objectNormal;
    float finger = smoothstep(.040, .056, p.y) * max(0., p.z - .070), t = finger / .130 * uCurl;
    if (t > .0001) { float r = .130 / uCurl + p.y - .070, c = cos(t), s = sin(t); p.yz = vec2(.070 - .130 / uCurl + r * c, .070 + r * s); n.yz = vec2(n.y * c - n.z * s, n.z * c + n.y * s); }
    if (p.z < 0.) {
      vec3 a = vec3(0., .060, 0.), b = a - vec3(0., 0., .30 * distance(a, uEnd)); float k = min(1., -p.z / .208);
      vec3 at = mix(mix(a, b, k), mix(b, uEnd, k), k), z = -normalize(mix(b - a, uEnd - b, k)), x = normalize(cross(vec3(0., 1., 0.), z)), y = cross(z, x); vec2 q = (p.xy - a.xy) * (1. + .30 * k);
      p = at + x * q.x + y * q.y; n = x * n.x + y * n.y + z * n.z;
    }
    transformed = p; objectNormal = n; }`;

// For a place: const touch = await createTouch(engine, root); then in every frame, for each hand that is busy,
//   touch.right.reach(x, y, z, out, along, curl)   the palm on that point; `out` points away from the surface, `along` is where the fingers point
// and touch.update(dt) once. A hand that nobody has asked for in a frame goes back to where it came from.
export async function createTouch(engine, root, { indoors = false } = {}) {
  const { U, camera } = engine, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4(), back = new THREE.Matrix4();
  const hands = await Promise.all([1, -1].map(async side => {
    const group = await loadShape(WORKING_HAND, { bright: .74, metal: .9 }), own = { uCurl: { value: .2 }, uEnd: { value: new THREE.Vector3(0, 0, -.6) } };
    if (side < 0) for (const { geometry: g } of group.children) { // the mirror image
      for (const name of ['position', 'normal']) { const a = g.attributes[name]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); a.needsUpdate = true; }
      const f = g.index; for (let i = 0; i < f.count; i += 3) { const k = f.getX(i); f.setX(i, f.getX(i + 1)); f.setX(i + 1, k); } f.needsUpdate = true;
    }
    const seat = belong(group, U, { indoors });
    bend(group, 'hand', own, WORKS);
    group.traverse(m => { m.frustumCulled = false; });
    group.visible = group.matrixAutoUpdate = false;
    root.add(group);
    const at = new THREE.Vector3(), out = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(0, 0, -1), shoulder = new THREE.Vector3(), origin = new THREE.Vector3();
    let asked = false, there = 0, curl = .2;
    return {
      group,
      get there() { return there; }, // 0 not to be seen, 1 on the spot
      reach(x, y, z, [ox, oy, oz], [ax, ay, az], bent = .2) { at.set(x, y, z); out.set(ox, oy, oz); along.set(ax, ay, az); curl = bent; asked = true; },
      update(dt) {
        there += ((asked ? 1 : 0) - there) * (1 - Math.exp(-dt * (asked ? 9 : 7)));
        asked = false;
        group.visible = there > .03;
        if (!group.visible) { there = 0; return; }
        own.uCurl.value += (Math.max(.02, curl) - own.uCurl.value) * (1 - Math.exp(-dt * 10));
        shoulder.set(SHOULDER[0] * side, SHOULDER[1], SHOULDER[2]).applyMatrix4(camera.matrixWorld);
        Z.copy(along).normalize();
        Y.copy(out).addScaledVector(Z, -out.dot(Z)).normalize();
        X.crossVectors(Y, Z);
        basis.makeBasis(X, Y, Z);
        origin.set(PALM[0], PALM[1], PALM[2]).applyMatrix4(basis).negate().add(at).lerp(shoulder, (1 - there) ** 1.5);
        seat.place(origin.x, origin.y - 1, origin.z);
        group.matrix.copy(basis).setPosition(origin);
        group.matrixWorldNeedsUpdate = true;
        own.uEnd.value.copy(shoulder).applyMatrix4(back.copy(group.matrix).invert());
      },
    };
  }));
  const [right, left] = hands;
  return { right, left, update(dt) { right.update(dt); left.update(dt); }, hide() { for (const h of hands) h.group.visible = false; }, leave: () => unloadModel(WORKING_HAND) };
}
