// His own legs and feet, for the one moment when he looks down at them: silk with a golden hem, and the golden sandals.
// Everything but the sandals is made here from numbers. Ahead of him is -z.
//
//   const feet = createFeet(engine, sandals);        sandals: the model of the pair as loadShape() gives it without a turn, not yet touched by belong()
//   root.add(feet.group);
//   feet.show(x, floorAt, z, turn);                  each foot stands on the height that the ground has there
//   feet.slide(k, side);  0 to 1: one foot has slid away, to the left (-1) or to the right (1)
//   feet.shod(false);  feet.hide();
import * as THREE from 'three';
import { belong } from './lit.js';
import { noise, smooth, lerp } from './world.js';

const SOLE = .042;               // metres: how high he stands on his sandals
const APART = .118;              // from the middle to each foot
const AHEAD = -.355;             // where his ankles are, seen from below his eyes: the body leans back a little
const SKIN = [.42, .235, .140], SILK = [.66, .56, .40], GOLD = [.86, .48, .09], RED = [.36, .035, .032];

// rings of points, one after the other, closed at both ends
function skinOver(rings, colour) {
  const p = [], c = [], index = [], n = rings[0].length;
  rings.forEach((ring, j) => ring.forEach((v, i) => { p.push(...v); c.push(...colour(j, i)); if (j && i < n) { const a = (j - 1) * n + i, b = (j - 1) * n + (i + 1) % n; index.push(a, a + n, b, b, a + n, b + n); } }));
  for (const [j, flip] of [[0, true], [rings.length - 1, false]]) { const m = p.length / 3, mid = [0, 1, 2].map(k => rings[j].reduce((s, v) => s + v[k], 0) / n); p.push(...mid); c.push(...colour(j, 0)); for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; index.push(...(flip ? [m, a, b] : [m, b, a])); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const around = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));

// a right foot, its sole at 0, its heel behind; `side` -1 makes the left one
function footShape(side) {
  const rings = 13, foot = skinOver(Array.from({ length: rings }, (_, j) => {
    const t = j / (rings - 1), z = lerp(.112, -.082, t), wide = (.027 + .017 * smooth(.35, .92, t)) * Math.sqrt(Math.max(.02, 1 - (Math.max(0, .12 - t) / .125) ** 2)) * (1 - .12 * smooth(.92, 1, t)), high = lerp(.078, .026, smooth(.12, .95, t)) * (t < .1 ? .80 + 2 * t : 1), off = side * .006 * smooth(.3, 1, t);
    return around(16, a => [off + side * wide * Math.cos(a), Math.max(0, high * (.42 + .58 * Math.sin(a))), z]);
  }), () => SKIN), parts = [foot];
  // the great toe is on the inside; the knob of the sandal stands between it and the next one
  [[-.030, -.103, .0135, .026], [-.004, -.108, .0100, .022], [.012, -.102, .0092, .020], [.026, -.093, .0088, .018], [.038, -.081, .0084, .016]].forEach(([x, z, r, long]) => {
    const toe = skinOver(Array.from({ length: 7 }, (_, j) => { const a = (j + .15) / 6.3 * Math.PI; return around(9, b => [side * x + Math.cos(b) * Math.sin(a) * r, r * .95 + Math.sin(b) * Math.sin(a) * r * .85, z - Math.cos(a) * -long]); }), () => SKIN);
    parts.push(toe);
  });
  const leg = skinOver(Array.from({ length: 4 }, (_, j) => around(12, a => [Math.cos(a) * .030, .045 + j * .028, .070 + Math.sin(a) * .036 + j * .008])), () => SKIN);
  return [...parts, leg];
}
// One leg of his silk, from the hip to the ankle, in long folds
function silkShape(side) {
  const rows = 26, folds = (a, t) => Math.sin(a * 9 + side + 2.0 * noise(t * 2.0, side * 3, 1) + .8 * Math.sin(a * 2 + side));
  return skinOver(Array.from({ length: rows + 1 }, (_, j) => {
    const t = j / rows, y = lerp(.98, .150, t), x = side * lerp(.100, APART + .006, t), z = lerp(.34, AHEAD + .112, t ** 1.1), wide = lerp(.105, .060, smooth(0, .60, t)) + .020 * smooth(.62, 1, t);
    return around(34, a => { const fold = 1 + (.05 + .11 * t) * folds(a, t) + .10 * noise(Math.cos(a) * 1.6 + side * 4, Math.sin(a) * 1.6, t * 4); return [x + Math.cos(a) * wide * fold, y + (t > .98 ? .010 * folds(a, t) : 0), z + Math.sin(a) * wide * 1.08 * fold]; });
  }), (j, i) => { const deep = .50 + .50 * smooth(-1, .7, folds(i / 34 * Math.PI * 2, j / rows)), c = j >= rows - 1 ? GOLD : j === rows - 2 ? RED : j === rows - 3 ? GOLD : SILK; return c.map(v => v * deep); }); // the light does not reach into the folds
}

export function createFeet({ U }, sandals) {
  const group = new THREE.Group(), legs = [], pairs = [], cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0, side: THREE.DoubleSide }), skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: 0, side: THREE.DoubleSide });
  // the model is one pair; each foot needs its own
  sandals.updateWorldMatrix(true, true);
  const lies = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().copy(sandals.matrixWorld).invert()), v = new THREE.Vector3(), w = new THREE.Vector3();
  const half = way => { const g = new THREE.Group(), span = [9, -9]; sandals.traverse(o => {
    if (!o.isMesh) return;
    const flat = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), { position } = flat.attributes, keep = [], own = lies.clone().multiply(o.matrixWorld);
    for (let i = 0; i < position.count; i += 3) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) v.add(w.fromBufferAttribute(position, i + k).applyMatrix4(own)); if (Math.sign(v.x) !== way) continue; keep.push(i, i + 1, i + 2); span[0] = Math.min(span[0], v.x / 3); span[1] = Math.max(span[1], v.x / 3); }
    flat.setIndex(keep);
    const mesh = new THREE.Mesh(flat, o.material.clone());
    mesh.material.color.multiply(new THREE.Color(1.5, 1.02, .40)); // from above, in the evening sun, the gold would look like bone
    mesh.applyMatrix4(own);
    g.add(mesh);
  }); g.children.forEach(m => { m.position.x -= (span[0] + span[1]) / 2; }); return g; };
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(), foot = new THREE.Group(), shoe = half(side);
    for (const g of footShape(side)) foot.add(new THREE.Mesh(g, skin));
    foot.position.y = SOLE;
    foot.add(shoe);
    shoe.scale.set(1.30, 1, 1.16); // broad enough that the gold is seen around his foot
    shoe.position.set(side * -.010, -SOLE, -.012); // its knob between the great toe and the next one
    foot.position.set(side * APART, SOLE, AHEAD);
    foot.rotation.y = -side * .10;
    leg.add(foot, new THREE.Mesh(silkShape(side), cloth));
    group.add(leg);
    legs.push(leg); pairs.push(shoe);
  }
  const holder = new THREE.Group(), seat = belong(group, U, { radius: .34 });
  holder.add(group, seat.shade);
  holder.visible = false;
  return {
    group: holder,
    get shown() { return holder.visible; },
    show(x, floorAt, z, turn) {
      const y = floorAt(x, z), sin = Math.sin(turn), cos = Math.cos(turn), under = (r, f) => floorAt(x + cos * r + sin * f, z - sin * r + cos * f);
      legs.forEach((leg, i) => { const r = (i ? 1 : -1) * APART, high = Math.max(...[.09, 0, -.12].flatMap(f => [-.045, .045].map(a => under(r + a, AHEAD + f)))) - y; leg.position.y = Math.min(.20, Math.max(-.03, high)) + .016; }); // no foot sinks into a stone
      holder.visible = true; seat.place(x, y, z, turn); seat.shade.position.x -= Math.sin(turn) * .25; seat.shade.position.z -= Math.cos(turn) * .25; seat.shade.updateMatrixWorld(); },
    slide(k, side = 1) { legs.forEach((leg, i) => { const own = (i ? 1 : -1) === side ? k : -.25 * k; leg.rotation.set(-.16 * own, 0, (i ? 1 : -1) * .10 * Math.max(0, own)); leg.position.z = -.05 * own; }); },
    shod(yes) { for (const s of pairs) s.visible = yes; },
    hide() { holder.visible = false; },
  };
}
