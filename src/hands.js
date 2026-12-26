// The two hands that hold the bow. They are models without a skeleton: src/bow.js moves each of them as one piece.
// Here they are turned and sized so that the left one closes around the grip, which stands upright at 0, and the right one
// holds the string at 0. The arms run back along +z.
import * as THREE from 'three';
import { loadShape, unloadModel } from './models.js';
import { belong } from './lit.js';
import { smooth } from './world.js';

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
