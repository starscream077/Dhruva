// Torches: a stick with burning cloth around its end. Somebody holds it, or it stands in the ground, or it lies there and goes out.
//   const torches = createTorches(ctx, root, light, 6);      light: from engine/lamplight.js
//   torches.put(i, hand, way, 1)        hand: where it is held, way: where its burning end points, both THREE.Vector3; then how strongly it burns, 0 to 1
//   torches.inHand(i, person)           in the right hand of somebody from people.js, every frame, before people are updated     torches.hide(i)     torches.update(dt)
// What they shine on comes from `light`: whoever calls light.clear() and light.send() in this frame also gets their light with torches.shines().
import * as THREE from 'three';
import { Mesh, clamp, noise, tube } from './world.js';
import { createProps } from './props.js';
import { dress } from './engine/materials.js';
import { makeBlaze } from './engine/effects.js';

const LONG = .62, HELD = .13;          // metres: the whole stick, and how far from its end he holds it
const REACH = 6.5;                     // metres that its light goes

function makeStick() {
  const m = new Mesh();
  tube(m, Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [.006 * noise(t * 3, 2), t * LONG, .006 * noise(t * 3, 7), .0135 + .002 * noise(t * 5, 4)]; }), 7, 1);
  tube(m, [[0, LONG - .17, 0, .018], [0, LONG - .14, 0, .034], [0, LONG - .07, 0, .038], [0, LONG, 0, .030], [0, LONG + .02, 0, .004]], 9, 1); // the cloth around its end
  return m;
}

export function createTorches({ engine }, root, light, n, { tex }) {
  const { copies } = createProps({ engine, root }), sticks = copies(makeStick(), dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [.75, .58, .44], dry: 1 }), n), blaze = makeBlaze(engine, Array.from({ length: n }, () => [[0, -50, 0], .075, .25]), 3);
  const list = sticks.map(stick => ({ stick, tip: new THREE.Vector3(0, -50, 0), burns: 0, shown: false, grip: { right: { at: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() } } })), f = new THREE.Vector3(), l = new THREE.Vector3(), way = new THREE.Vector3(), d0 = new THREE.Vector3(), hand = new THREE.Vector3();
  root.add(blaze.mesh);
  let time = 0;
  blaze.burning.fill(0);
  const torches = {
    list, reach: REACH,
    put(i, at, to, burns = 1) {
      const t = list[i], d = d0.copy(to).normalize(), lean = Math.acos(clamp(d.y, -1, 1)), turn = Math.atan2(d.x, d.z);
      t.stick.put(at.x - d.x * HELD, at.y - d.y * HELD, at.z - d.z * HELD, turn, lean);
      t.tip.copy(at).addScaledVector(d, LONG - HELD - .06);
      t.burns = burns; t.shown = true;
    },
    // high: how far above his shoulder he holds it
    inHand(i, person, burns = 1, { high = .02, ahead = .34, side = -.20 } = {}) {
      const e = person.bones.rightarm.matrixWorld.elements, grip = list[i].grip.right;
      f.set(Math.sin(person.turn), 0, Math.cos(person.turn)); l.set(f.z, 0, -f.x);
      hand.set(e[12], e[13] + high + .012 * Math.sin(time * 1.7 + i), e[14]).addScaledVector(f, ahead).addScaledVector(l, side * .5);
      way.copy(f).multiplyScalar(.24).addScaledVector(l, -.10); way.y = 1;
      grip.along.copy(f).multiplyScalar(.9).addScaledVector(l, .25); grip.along.y = .25;
      grip.palm.copy(l).multiplyScalar(.9); grip.palm.y = .1;
      grip.at.copy(hand).addScaledVector(f, -.075).addScaledVector(l, -.022);
      person.holding = list[i].grip;
      torches.put(i, hand, way, burns);
    },
    hide(i) { const t = list[i]; t.burns = 0; t.shown = false; t.stick.hide(); t.tip.y = -50; },
    clear() { for (let i = 0; i < n; i++) torches.hide(i); },
    flicker: i => .84 + .10 * Math.sin(time * 8.3 + i * 2) * Math.sin(time * 3.1 + i) + .06 * Math.sin(time * 17 + i * 5),
    shines(strength = 1, but = -1) { for (let i = 0; i < n; i++) if (list[i].burns > .02 && i !== but) light.add(list[i].tip.x, list[i].tip.z, strength * list[i].burns * torches.flicker(i), REACH); },
    update(dt) {
      time += dt;
      blaze.time.value = time;
      for (let i = 0; i < n; i++) {
        const t = list[i];
        blaze.burning[i] += (t.burns - blaze.burning[i]) * (1 - Math.exp(-dt * 7));
        blaze.move(i, t.tip.x, t.tip.y - .02, t.tip.z, .6 + .4 * t.burns);
      }
      blaze.changed();
    },
  };
  torches.clear();
  return torches;
}
