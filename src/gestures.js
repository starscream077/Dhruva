// What people do with both arms beyond the movements that were bought for them, laid by code (src/arms.js) over whatever they do:
//   person.opens = 1        arms wide, like somebody who wants to catch you: up to 1 wide, from there to 2 reaching forward
//   person.claps = 1        claps with the others          person.rubs = 1    rubs his upper arms in the cold
//   person.dances = { much: 1, sway: -1, up: .5 }      both arms go to one side and the other (sway: his left is 1), and up; much: how far he takes part. null: no more
//   person.holding = { right: { at, along, palm, pole }, left: { ... } }   his wrists go to these points of the world and stay there; null: no more
//                           along: where his fingers point; palm: where his palm looks; pole: where his elbow points, may be missing. All THREE.Vector3
import * as THREE from 'three';
import { frame } from './arms.js';
import { lerp, smooth } from './world.js';

const QUICK = { opens: 9, claps: 7, rubs: 4, holding: 8, dances: 6 };
const CLAPS = 2.1, RUBS = 1.25;          // times a second

export function createGestures(person, { arms, bones }, tall) {
  const size = tall / 1.7, now = { opens: 0, claps: 0, rubs: 0, holding: 0, dances: 0 }, W = new THREE.Vector3(), F = new THREE.Vector3(), N = new THREE.Vector3(), pole = new THREE.Vector3(), middle = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), hold = new THREE.Quaternion();
  let time = Math.random() * 7, last = null, f, l;
  const own = (out, side, up, ahead) => out.copy(l).multiplyScalar(side).addScaledVector(f, ahead).setY(up); // his left, up, in front of him
  const sides = [['left', 1], ['right', -1]];
  Object.assign(person, { opens: 0, claps: 0, rubs: 0, holding: null, dances: null });
  const step = { sway: 0, up: 0 };
  return {
    get busy() { return now.opens + now.claps + now.rubs + now.holding + now.dances > .01; },
    update(dt, forward, left) {
      f = forward; l = left;
      time += dt;
      if (person.holding) last = person.holding;
      const want = { opens: person.opens, claps: person.claps, rubs: person.rubs, holding: person.holding ? 1 : 0, dances: person.dances?.much ?? 0 };
      let any = false;
      for (const name in now) { now[name] += (want[name] - now[name]) * (1 - Math.exp(-dt * QUICK[name])); if (now[name] > .004) any = true; else now[name] = 0; }
      if (!any) return;
      middle.setFromMatrixPosition(bones.leftarm.matrixWorld).lerp(a.setFromMatrixPosition(bones.rightarm.matrixWorld), .5);
      if (now.opens) { // first wide, then around whoever stands before him
        const wide = smooth(0, 1, Math.min(1, now.opens)), closes = smooth(1, 2, now.opens);
        for (const [name, s] of sides) {
          W.copy(middle).add(own(a, s * lerp(.47, .20, closes) * size, lerp(-.16, -.12, closes) * size, lerp(.26, .44, closes) * size));
          own(F, s * lerp(.55, .12, closes), .12, .8).normalize();
          arms.reach(name, W, frame(F, own(N, -s * .75, -.15, .25), hold), own(pole, s * .85, -.5, -.3), wide);
        }
      }
      if (person.dances) { step.sway = person.dances.sway; step.up = person.dances.up; }
      if (now.dances) { // the hands swing like branches in the wind, palms to the front
        const k = smooth(0, 1, now.dances), { sway, up } = step;
        for (const [name, s] of sides) {
          W.copy(middle).add(own(a, (s * .30 + sway * .24) * size, lerp(-.16, .36, up) * size + .05 * s * sway * size, (.30 - .10 * up) * size));
          own(F, s * .22 + sway * .50, .85, .10).normalize();
          arms.reach(name, W, frame(F, own(N, -s * .25, 0, .95), hold), own(pole, s * .9, -.5, -.15), k);
        }
      }
      if (now.claps) {
        const beat = Math.abs(Math.sin(time * Math.PI * CLAPS)), k = smooth(0, 1, now.claps);
        for (const [name, s] of sides) {
          W.copy(middle).add(own(a, s * (.022 + .13 * beat) * size, -.13 * size, .25 * size));
          own(F, -s * .10, .80, .55).normalize();
          arms.reach(name, W, frame(F, own(N, -s, 0, .1), hold), own(pole, s * .8, -.65, -.1), k);
        }
      }
      if (now.rubs) { // his right hand is on his left arm, and the other way round
        const k = smooth(0, 1, now.rubs);
        for (const [name, s] of sides) {
          const other = s > 0 ? 'right' : 'left', slide = Math.sin(time * Math.PI * 2 * RUBS + (s > 0 ? 0 : Math.PI)), low = s > 0 ? .55 : .42;
          b.setFromMatrixPosition(bones[other + 'arm'].matrixWorld).lerp(a.setFromMatrixPosition(bones[other + 'forearm'].matrixWorld), low + .17 * slide);
          W.copy(b).add(own(a, s * .060 * size, -.01 * size, (s > 0 ? .112 : .080) * size));
          own(F, -s * .88, .22, -.34).normalize();
          arms.reach(name, W, frame(F, own(N, -s * .30, 0, -.95), hold), own(pole, s * .55, -.8, .25), k);
        }
      }
      if (now.holding && last) {
        const k = smooth(0, 1, now.holding);
        for (const [name, s] of sides) { const grip = last[name]; if (grip) arms.reach(name, grip.at, frame(F.copy(grip.along).normalize(), grip.palm, hold), grip.pole ?? own(pole, s * .7, -.7, -.1), k * (grip.much ?? 1)); }
      }
      if (!person.holding && now.holding < .01) last = null;
    },
  };
}
