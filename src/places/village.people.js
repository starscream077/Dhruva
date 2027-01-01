// The people of the village: what they look like, and what each of them does all day. They go round and round through their work,
// look up when Dhruva comes near, and wait when he stands in their way. What they say belongs to village.day.js.
//
//   const people = await createPeople(ctx, { root, blocks });   people.old_woman ... are persons as in src/people.js
//   people.begin(); people.update(dt, eye);   people.holds('wrestler', true)   he stops his round, and the story may use him; false: he goes on
import * as THREE from 'three';
import * as W from './village.world.js';
import { createPerson } from '../people.js';
import { loadShape, unloadModel } from '../models.js';
import { belong } from '../lit.js';
import { BULLOCK as PULLS } from './village.cart.js';

// feet: how fast each walk was made for, measured after src/natural.js.   lids: read off with for-claude/look/eyes.mjs
export const LOOKS = {
  old_woman: { name: 'old_woman', brow: true, raise: { stand: .030, walk: -.004, work: .037, sit: .066 }, tall: 1.5, feet: { walk: .78 }, stride: .66, bright: .86, lids: { at: [[-.0343, 1.3764, .078], [.031, 1.3764, .078]], wide: .0130, high: .0050, skin: [.190, .084, .046] }, cloth: [{ low: .22, high: .80, from: -.26, to: .26 }] },
  headman: { name: 'headman', turban: { from: 1.575, middle: [1.560, -.012], round: [.082, .115, .100] }, raise: { stand: .030, walk: -.018, work: -.026, sit: .073 }, tall: 1.7, feet: { walk: 1.26, carry: .16 }, bright: .80, lids: { at: [[-.0335, 1.538, .086], [.034, 1.538, .086]], wide: .0150, high: .0062, skin: [.120, .056, .034] }, cloth: [{ low: .32, high: .88, from: -.26, to: .26 }] },
  wrestler: { name: 'wrestler', raise: { stand: .028, walk: -.013, work: -.053, sit: .077 }, tall: 1.75, feet: { walk: 1.30, run: 5.16, carry: .16 }, bright: .80, lids: { at: [[-.0334, 1.631, .081], [.033, 1.631, .081]], wide: .0140, high: .0066, skin: [.235, .135, .085] } },
  village_woman: { name: 'village_woman', raise: { stand: .027, walk: -.018, work: -.028, sit: .060 }, tall: 1.6, feet: { walk: 1.24, carry: .16 }, bright: .84, lids: { at: [[-.029, 1.480, .057], [.033, 1.480, .057]], wide: .0148, high: .0068, skin: [.190, .098, .060] }, cloth: [{ low: .30, high: .84, from: -.24, to: .24 }] },
  village_child: { name: 'village_child', raise: { stand: .015, walk: -.010, skip: -.018, work: -.038, sit: .050 }, tall: 1.15, feet: { walk: .82, run: 3.27, skip: .93 }, bright: .84, lids: { at: [[-.0159, 1.0222, .072], [.0373, 1.0222, .072]], wide: .0118, high: .0058, skin: [.180, .084, .042] }, trunk: [[.80, .104], [.50, .172]] },
};
// Three more, who wear other cloth and hair on the same models
const CREAM = .47, GREEN = .070, WHITE = .55;
Object.assign(LOOKS, {
  cartman: { ...LOOKS.headman, bright: .74, dye: [{ of: 'white', like: CREAM, to: [[1.545, 1.8, [.40, .115, .030]], [.60, 1.40, [.120, .140, .160]], [0, .60, [.34, .285, .205]]] }] },
  weaver: { ...LOOKS.village_woman, bright: .80, dye: [{ of: 'green', like: GREEN, to: [[0, 1.45, [.036, .047, .110]]] }, { of: 'white', like: WHITE, to: [[.9, 1.45, [.42, .30, .10]]] }, { of: 'hair', like: .0055, to: [[1.40, 1.7, [.040, .038, .036]]] }] },
  water_woman: { ...LOOKS.village_woman, bright: .74, dye: [{ of: 'green', like: GREEN, to: [[0, 1.45, [.185, .026, .034]]] }, { of: 'white', like: WHITE, to: [[.9, 1.45, [.46, .215, .035]]] }] },
});
export const PEOPLE_MODELS = [...new Set(Object.values(LOOKS).map(look => look.name)), 'pot'];

const BULLOCK = PULLS.at;
const before = (house, right, front) => { const [x, , z] = W.place(W.HOUSES[house])(right, 0, W.HOUSES[house][4] / 2 + W.VERANDA + front); return [x, z]; };
const KNEELS = before(1, -1.0, .58), POTS = [[...before(1, -.58, .98), .74, .4], [...before(1, -1.72, .40), 1.0, 2.1], [...before(1, -2.16, .62), .86, 4.0], [...before(1, -1.86, -.46), .92, 1.2],
  [W.WELL[0] - .72, W.WELL[1] - 2.02, .92, 2.2], [W.WELL[0] - .18, W.WELL[1] - 2.25, .80, .6], [W.WELL[0] + .30, W.WELL[1] - 1.95, .98, 4.4]]; // and three beside the well // where the potter kneels; her pots: x, z, size, turn. The first is the one she works on
const WEAVES = before(3, .35, .95), CLOTH = before(3, .35, 1.50), [WX, WZ] = W.WELL;
const AROUND = [[2.75, 9.25], [1.5, 10.0], [-1.8, 9.9], [-3.6, 8.3]]; // along the rim of the threshing floor, outside where somebody winnows

// Each round is a list of stays: at: where; looks: what he turns to; does: a movement of src/people.js; stays: seconds; by: points on the way there; how, fast: how he goes there
const ROUNDS = {
  old_woman: { fast: .74, stays: [ // the grain is hers: she cleans it, and watches how others do it
    { at: [2.25, 7.75], looks: W.CLEAN, does: 'work', stays: 15 },
    { at: [2.95, 5.9], looks: W.WINNOWS, does: 'stand', stays: 13 },
    { at: [3.0, 4.5], looks: [3.6, 3.2], does: 'listen', stays: 7 },
  ] },
  headman: { fast: 1.05, stays: [ // he counts everything twice
    { at: [10.1, 4.6], looks: W.GRANARY, does: 'stand', stays: 10 },
    { at: [6.9, 6.0], looks: [9.4, 7.6], does: 'listen', stays: 9 },
    { at: [1.0, -3.2], looks: [0, 5], does: 'stand', stays: 11, by: [[6.4, 3.0], [2.4, -1.2]] },
    { at: [1.3, -7.2], looks: W.WELL, does: 'stand', stays: 8 },
    { at: [7.4, 4.9], looks: W.GRANARY, does: 'listen', stays: 6, by: [[1.2, -2.0], [5.6, 2.2]] },
  ] },
  wrestler: { fast: 1.1, stays: [ // he carries the sheaves, and would like somebody to see it
    { at: [-2.95, 3.5], looks: [-4.0, 3.0], does: 'work', stays: 12, by: [[-4.5, 1.8], [-3.0, 2.0]] },
    { at: [-7.2, 5.1], looks: W.SHADE, does: 'stand', stays: 8, by: [[-4.2, 4.5]] },
    { at: [-5.05, 2.75], looks: [-4.0, 3.0], does: 'work', stays: 10 },
  ] },
  village_woman: { fast: 1.0, stays: [
    { at: KNEELS, looks: [POTS[0][0], POTS[0][1]], does: 'work', stays: 34 },
    { at: before(1, .5, .9), looks: [0, 5], does: 'stand', stays: 9 },
  ] },
  cartman: { fast: .95, stays: [ // he looks after the cart, and after the one who pulls it
    { at: [13.25, 3.15], looks: [14.1, 2.7], does: 'work', stays: 17, by: [[11.9, 3.5]] },
    { at: [11.35, 3.45], looks: BULLOCK, does: 'stand', stays: 12 },
    { at: [8.95, 3.15], looks: [9.9, 2.5], does: 'listen', stays: 9, by: [[10.1, 3.55]] },
  ] },
  weaver: { fast: .95, stays: [ // a length of cloth lies in front of her, and she goes over every thread of it
    { at: WEAVES, looks: CLOTH, does: 'work', stays: 38 },
    { at: before(3, -.9, 1.3), looks: W.WELL, does: 'stand', stays: 10 },
  ] },
  water_woman: { fast: 1.0, stays: [
    { at: [WX - 1.62, WZ + .55], looks: W.WELL, does: 'stand', stays: 13 },
    { at: [WX - 1.25, WZ - 1.55], looks: [WX - .75, WZ - 2.05], does: 'work', stays: 15, by: [[WX - 1.95, WZ - .5]] },
    { at: [WX - 2.1, WZ - .9], looks: [0, 5], does: 'listen', stays: 9 },
  ] },
  village_child: { fast: .93, how: 'skip', stays: [ // he cannot stand still, except when there is somebody to stare at
    { at: AROUND[0], looks: W.WINNOWS, does: 'stand', stays: 8 },
    { at: AROUND[3], looks: W.WINNOWS, does: 'stand', stays: 10, by: [AROUND[1], AROUND[2]] },
    { at: AROUND[0], looks: W.WINNOWS, does: 'listen', stays: 6, by: [AROUND[2], AROUND[1]] },
  ] },
};
const FAR = [14, 22]; // metres: from here on a simpler shape is enough, and then a much simpler one
const ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z); // they step over the rim of the threshing floor, not through it
const FIRST = { old_woman: 1, headman: 1, wrestler: 0, village_woman: 0, cartman: 1, weaver: 0, water_woman: 0, village_child: 1 }; // where each of them is when he arrives

export async function createPeople({ engine }, { root, blocks }) {
  const names = Object.keys(LOOKS), [jar, ...all] = await Promise.all([loadShape('pot', { bright: 1.15, metal: 0 }), ...names.map(name => createPerson(engine, { arms: true, ...LOOKS[name] }))]), people = Object.fromEntries(names.map((name, i) => [name, all[i]]));
  const round = {}, frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.25), { camera } = engine;
  for (const name of names) { const person = people[name], block = [0, 0, name === 'village_child' ? .30 : .40]; round[name] = { at: 0, left: 0, held: false, block }; root.add(person.group); blocks.push(block); } // nobody walks through them

  // her pots stand before her house
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  jar.updateMatrixWorld(true);
  const part = jar.children[0], many = new THREE.InstancedMesh(part.geometry, part.material, POTS.length), holder = new THREE.Group();
  POTS.forEach(([x, z, size, way], i) => { many.setMatrixAt(i, m.compose(new THREE.Vector3(x, W.floorAt(x, z) - .01, z), turn.setFromAxisAngle(up, way), new THREE.Vector3(size, size, size))); blocks.push([x, z, .26 * size]); });
  holder.add(many);
  belong(holder, engine.U, { radius: .01 });
  many.frustumCulled = false;
  many.castShadow = true;
  root.add(holder);

  // the length of cloth that the weaver works on
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = 128; canvas.height = 256;
  for (const [from, wide, colour] of [[0, 128, '#a89878'], [0, 10, '#7c2016'], [14, 4, '#22305c'], [114, 4, '#22305c'], [118, 10, '#7c2016']]) { c.fillStyle = colour; c.fillRect(from, 0, wide, 256); }
  c.fillStyle = '#22305c';
  for (let y = 24; y < 256; y += 32) for (let x = 26; x < 108; x += 16) c.fillRect(x + (y / 32 | 0) % 2 * 8, y, 6, 6);
  const weave = new THREE.CanvasTexture(canvas), sheet = new THREE.PlaneGeometry(.62, 1.5, 10, 24).rotateX(-Math.PI / 2), spot = sheet.attributes.position, spread = new THREE.Group();
  weave.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < spot.count; i++) { const x = spot.getX(i), z = spot.getZ(i); spot.setY(i, .018 + .010 * Math.sin(x * 9 + z * 5) * Math.sin(z * 7) + .05 * Math.max(0, z - .55) * (1 + Math.sin(x * 20))); }
  sheet.computeVertexNormals();
  spread.add(new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ map: weave, roughness: .95, metalness: 0, side: THREE.DoubleSide })));
  belong(spread, engine.U, { radius: .01 });
  spread.position.set(CLOTH[0], W.floorAt(...CLOTH), CLOTH[1]);
  spread.rotation.y = W.HOUSES[3][2];
  root.add(spread);
  blocks.push([...CLOTH, .38]);

  const stays = name => ROUNDS[name].stays;
  function arrives(name, k) { const { does, stays: long } = stays(name)[k], r = round[name]; r.at = k; r.left = long * (.8 + .4 * Math.random()); people[name].face(...stays(name)[k].looks); people[name].does(does); }
  function goesOn(name) {
    const k = (round[name].at + 1) % stays(name).length, { at, by = [] } = stays(name)[k], { fast, how } = ROUNDS[name];
    round[name].left = Infinity;
    people[name].does('stand');
    people[name].walk([...by, at], () => arrives(name, k), { fast, how });
  }
  return Object.assign(people, {
    names,
    begin() {
      for (const name of names) {
        const k = FIRST[name], { at: [x, z], looks: [lx, lz] } = stays(name)[k];
        people[name].appear(x, ground(x, z), z, Math.atan2(lx - x, lz - z));
        arrives(name, k);
        round[name].held = false;
      }
    },
    holds(name, yes) { const r = round[name]; r.held = yes; if (yes) people[name].stops(); else if (r.left === Infinity) goesOn(name); },
    goesOn(name) { round[name].held = false; goesOn(name); }, // on to the next stay, from wherever he is
    AROUND,
    // slim: in story mode he squeezes past them, or he would wait behind somebody who waits for him
    update(dt, eye, slim = false) {
      for (const name of names) {
        const person = people[name], r = round[name];
        if (!r.held && (r.left -= dt) <= 0) goesOn(name);
        person.update(dt, eye, ground);
        r.block[0] = person.at.x; r.block[1] = person.at.z; r.block[2] = slim ? .12 : name === 'village_child' ? .30 : .40;
      }
    },
    leave() { for (const name of names) people[name].leave(); PEOPLE_MODELS.forEach(unloadModel); weave.dispose(); },
    // Whoever is not in the picture costs the graphics chip nothing. To be called when the camera stands where the picture is taken from, or they appear too late.
    sift(simple = FAR[0], much = FAR[1]) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const name of names) { const person = people[name], { at, object } = person; ball.center.set(at.x, at.y + .9, at.z); if ((object.visible = frustum.intersectsSphere(ball))) { const far = Math.hypot(at.x - camera.position.x, at.z - camera.position.z); person.simple(far > much ? 2 : far > simple ? 1 : 0); } }
    },
  });
}
