// The old sage gets the fire altar ready: he fetches wood from the pile by the hut, stacks it beside the altar, and cleans the bricks.
// He does it all day long, and always stands so that he looks at his work, the yard or the huts. ashram.day.js says when.
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { smooth, lerp } from '../world.js';

const [ax, az] = W.ALTAR;
export const CLEANS = [ax - 1.95, az - .15];  // where he kneels when Dhruva arrives, beside the altar
const PLACES = [[ax + .45, az - 1.85], CLEANS];  // where he cleans, in turn
const PILE = [7.75, -6.75], STACK = [ax + 1.72, az + .10], STACKS = [STACK[0] + .55, STACK[1] - .95]; // at the woodpile; the stack beside the altar; where he kneels at the stack
const SLOTS = [[-.02, 0], [.32, 0], [.15, .21], [-.02, 0, .70], [.32, 0, .70], [.15, .21, .70]]; // sideways, up, along: each three logs
const TAKES = 2.2, CLEANING = 17;             // seconds

export function createWood(sage, { engine, material, root, blocks, sound }) {
  const mesh = new THREE.InstancedMesh(material.shape, material.bark, SLOTS.length + 1), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), grip = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(1e-4, 1e-4, 1e-4), y = W.groundH(...STACK);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  root.add(mesh);
  const block = [STACK[0] + .15, STACK[1] + .30, .50];
  blocks.push(block);
  let on = false, step = '', left = 0, turn = 1, // turn: which of the places he is at or was last
     count = 0, carries = 0, from = null, lands = 1; // carries: 0 nothing, 1 under his arm
  const put = (i, x, h, z, a, big = one) => mesh.setMatrixAt(i, m.compose(p.set(x, h, z), q.setFromEuler(e.set(0, a, 0)), big));
  const slot = i => { const [side, up, along = 0] = SLOTS[i]; return [STACK[0] + side, y + up, STACK[1] + along]; };
  function show() {
    for (let i = 0; i < SLOTS.length; i++) if (i < count - (lands < 1 ? 1 : 0)) put(i, ...slot(i), .06 * Math.sin(i * 7)); else put(i, 0, -9, 0, 0, none);
    mesh.instanceMatrix.needsUpdate = true;
  }
  function cleans() {
    step = 'cleans';
    left = CLEANING;
    turn = (turn + 1) % PLACES.length;
    const [x, z] = PLACES[turn], corner = turn ? [[ax + .2, az - 2.1], [ax - 1.75, az - 1.75]] : sage.at.x < ax - 1 ? [[ax - 1.75, az - 1.75]] : [];
    step = 'walks';
    sage.walk([...corner, [x, z]], () => { step = 'cleans'; sage.face(ax, az); sage.does('work'); });
  }
  function fetches() {
    step = 'walks';
    sage.does('stand');
    sage.walk([...(turn ? [[ax - 1.75, az - 1.75], [ax + .2, az - 2.1]] : []), [4.2, -6.35], PILE], () => { step = 'takes'; left = TAKES; sage.face(W.WOODPILE[0], W.WOODPILE[1]); sage.does('pick'); });
  }
  function brings() {
    step = 'walks';
    carries = 1;
    sound.play('lay', .16);
    sage.does('stand');
    sage.walk([[4.2, -6.35], STACKS], () => { step = 'stacks'; left = 3.4; sage.face(STACK[0], STACK[1] + .2); sage.does('work'); });
  }
  return {
    get state() { return { on, step, count, carries }; },
    // a new time of day: so many bundles lie there already, and he is at work
    arrange(already, works = true) {
      count = Math.min(SLOTS.length, already);
      lands = 1; carries = 0; turn = 1; on = works; step = 'cleans'; left = 8;
      sage.hand.rest();
      show();
      if (!works) return;
      sage.appear(CLEANS[0], W.groundH(...CLEANS), CLEANS[1], Math.atan2(ax - CLEANS[0], az - CLEANS[1]));
      sage.face(ax, az);
      sage.does('work');
    },
    // he goes back to his work from wherever he stands
    begin() { on = true; carries = 0; if (count >= SLOTS.length) cleans(); else { turn = 0; fetches(); } },
    stop() { on = false; carries = 0; sage.hand.rest(); show(); },
    update(dt) {
      if (on && step !== 'walks' && (left -= dt) < 0) {
        if (step === 'takes') brings();
        else if (step === 'stacks') cleans();
        else if (count < SLOTS.length) fetches(); else cleans();
      }
      if (carries) { // under his right arm, his hand below it
        const a = sage.turn, sin = Math.sin(a), cos = Math.cos(a);
        sage.hand.hold(sage.at.x + sin * .16 - cos * .27, sage.at.y + .86 + .012 * Math.sin(left), sage.at.z + cos * .16 + sin * .27);
        sage.hand.grasp(grip);
        if (step === 'stacks' && left < 2.3) { carries = 0; count++; lands = 0; from = [grip.x, grip.y - .10, grip.z, a]; sage.hand.rest(); sound.play('lay', .30); }
        else { put(SLOTS.length, grip.x + sin * .04, grip.y - .10, grip.z + cos * .04, a); mesh.instanceMatrix.needsUpdate = true; }
      }
      if (lands < 1) {
        lands = Math.min(1, lands + dt / .7);
        const k = smooth(0, 1, lands), [x, h, z] = slot(count - 1);
        put(SLOTS.length, lerp(from[0], x, k), lerp(from[1], h, k) + .10 * Math.sin(k * Math.PI), lerp(from[2], z, k), lerp(from[3] - Math.round(from[3] / Math.PI) * Math.PI, .06 * Math.sin((count - 1) * 7), k));
        if (lands >= 1) { show(); put(SLOTS.length, 0, -9, 0, 0, none); }
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (!carries && lands >= 1) { put(SLOTS.length, 0, -9, 0, 0, none); }
    },
  };
}
