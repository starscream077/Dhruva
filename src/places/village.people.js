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

// feet: how fast each walk was made for, measured after src/natural.js.   lids: read off with for-claude/look/eyes.mjs
export const LOOKS = {
  old_woman: { name: 'old_woman', raise: { stand: .030, walk: -.004, work: .037, sit: .066 }, tall: 1.5, feet: { walk: .78 }, stride: .66, bright: .86, lids: { at: [[-.0343, 1.3764, .078], [.031, 1.3764, .078]], wide: .0130, high: .0050, skin: [.190, .084, .046] }, cloth: [{ low: .22, high: .80, from: -.26, to: .26 }] },
  headman: { name: 'headman', raise: { stand: .030, walk: -.018, work: -.026, sit: .073 }, tall: 1.7, feet: { walk: 1.26, carry: .16 }, bright: .80, lids: { at: [[-.0335, 1.538, .086], [.034, 1.538, .086]], wide: .0150, high: .0062, skin: [.120, .056, .034] }, cloth: [{ low: .32, high: .88, from: -.26, to: .26 }] },
  wrestler: { name: 'wrestler', raise: { stand: .028, walk: -.013, work: -.053, sit: .077 }, tall: 1.75, feet: { walk: 1.30, run: 5.16, carry: .16 }, bright: .80, lids: { at: [[-.0334, 1.631, .081], [.033, 1.631, .081]], wide: .0140, high: .0066, skin: [.235, .135, .085] } },
  village_woman: { name: 'village_woman', raise: { stand: .027, walk: -.018, work: -.028, sit: .060 }, tall: 1.6, feet: { walk: 1.24, carry: .16 }, bright: .84, lids: { at: [[-.029, 1.480, .057], [.033, 1.480, .057]], wide: .0148, high: .0068, skin: [.190, .098, .060] }, cloth: [{ low: .30, high: .84, from: -.24, to: .24 }] },
  village_child: { name: 'village_child', raise: { stand: .015, walk: -.010, skip: -.018, work: -.038, sit: .050 }, tall: 1.15, feet: { walk: .82, run: 3.27, skip: .93 }, bright: .84, lids: { at: [[-.0159, 1.0222, .072], [.0373, 1.0222, .072]], wide: .0118, high: .0058, skin: [.180, .084, .042] }, trunk: [[.80, .104], [.50, .172]] },
};
export const PEOPLE_MODELS = [...Object.keys(LOOKS), 'pot'];

const before = (house, right, front) => { const [x, , z] = W.place(W.HOUSES[house])(right, 0, W.HOUSES[house][4] / 2 + W.VERANDA + front); return [x, z]; };
const KNEELS = before(1, -1.0, .58), POTS = [[...before(1, -.58, .98), .74, .4], [...before(1, -1.72, .40), 1.0, 2.1], [...before(1, -2.16, .62), .86, 4.0], [...before(1, -1.86, -.46), .92, 1.2]]; // where the potter kneels; her pots: x, z, size, turn. The first is the one she works on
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
  village_child: { fast: .93, how: 'skip', stays: [ // he cannot stand still, except when there is somebody to stare at
    { at: AROUND[0], looks: W.WINNOWS, does: 'stand', stays: 8 },
    { at: AROUND[3], looks: W.WINNOWS, does: 'stand', stays: 10, by: [AROUND[1], AROUND[2]] },
    { at: AROUND[0], looks: W.WINNOWS, does: 'listen', stays: 6, by: [AROUND[2], AROUND[1]] },
  ] },
};
const FAR = 14; // metres: from here on a simpler shape is enough
const ground = (x, z) => W.floorAt(x, z) + W.rimAt(x, z); // they step over the rim of the threshing floor, not through it
const FIRST = { old_woman: 1, headman: 1, wrestler: 0, village_woman: 0, village_child: 1 }; // where each of them is when he arrives

export async function createPeople({ engine }, { root, blocks }) {
  const names = Object.keys(LOOKS), [jar, ...all] = await Promise.all([loadShape('pot', { bright: 1.15, metal: 0 }), ...names.map(name => createPerson(engine, LOOKS[name]))]), people = Object.fromEntries(names.map((name, i) => [name, all[i]]));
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
    update(dt, eye) {
      for (const name of names) {
        const person = people[name], r = round[name];
        if (!r.held && (r.left -= dt) <= 0) goesOn(name);
        person.update(dt, eye, ground);
        r.block[0] = person.at.x; r.block[1] = person.at.z;
      }
    },
    leave() { for (const name of names) people[name].leave(); PEOPLE_MODELS.forEach(unloadModel); },
    // Whoever is not in the picture costs the graphics chip nothing. To be called when the camera stands where the picture is taken from, or they appear too late.
    sift() {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const name of names) { const person = people[name], { at, object } = person; ball.center.set(at.x, at.y + .9, at.z); if ((object.visible = frustum.intersectsSphere(ball))) person.simple(Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > FAR); }
    },
  });
}
