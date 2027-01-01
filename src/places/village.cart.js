// The cart that brings the harvest to the granary, unhitched, with its pole on the ground, and the bullock who pulls it. He rests, tosses his head,
// swings his tail at the flies, and looks at whoever comes near.
//
//   const cart = await createCart(ctx, { root, blocks });   cart.begin(); cart.update(dt, eye); cart.sift();   cart.bullock is a cow as in src/creatures.js
import * as THREE from 'three';
import * as W from './village.world.js';
import { createCow } from '../creatures.js';
import { farShape } from '../people.js';
import { loadModel, loadShape, unloadModel } from '../models.js';
import { belong } from '../lit.js';

export const CART_MODELS = ['bullock', 'bullock_cart'];
export const CART = { at: [14.6, 2.0], turn: -2.2 };     // where its axle is, and where its pole points
export const BULLOCK = { at: [10.7, 2.15], turn: -1.15 };
const AXLE = [.740, -.982], POLE = 3.05, DIPS = .257;    // metres on the model: how high and how far back the axle is, and how far in front of it the yoke; radians it is tipped
const SEES = 5.5;                                        // metres: from here on he looks at somebody
const SIMPLER = [[22, .095], [13, .034]];                // from so many metres on, points so close together become one

export async function createCart({ engine }, { root, blocks }) {
  const [shape, model] = await Promise.all([loadShape('bullock_cart', { foot: [0, ...AXLE], bright: 1.0, metal: 0 }), loadModel('bullock')]), { camera } = engine;
  const ahead = ({ at: [x, z], turn }, metres) => [x + Math.sin(turn) * metres, z + Math.cos(turn) * metres];

  // the cart never moves, so the sun's shadow on the ground is its own
  const cart = new THREE.Group();
  cart.add(shape);
  shape.traverse(o => { if (o.isMesh) o.material.color.multiply(new THREE.Color(1.16, .98, .80)); }); // old wood, not grey stone
  const { shade } = belong(cart, engine.U, { radius: 1 });
  cart.rotation.set(DIPS, CART.turn, 0, 'YXZ');
  cart.position.set(CART.at[0], W.floorAt(...CART.at) + AXLE[0] - .012, CART.at[1]);
  root.add(cart);
  for (const [side, metres, wide, long] of [[0, 0, 1.7, 2.0], [0, -.2, 1.4, 1.7], [-.86, 0, .46, .95], [.86, 0, .46, .95], [-.86, 0, .30, .60], [.86, 0, .30, .60], [0, POLE, .85, .32]]) { // the soft dark under it, and darker where it touches the ground: both wheels and the yoke
    const dark = shade.clone(), [x, z] = ahead(CART, metres), px = x + Math.cos(CART.turn) * side, pz = z - Math.sin(CART.turn) * side;
    dark.scale.set(wide, 1, long);
    dark.rotation.y = CART.turn;
    dark.position.set(px, W.floorAt(px, pz) + .025, pz);
    root.add(dark);
  }
  for (const [metres, r] of [[-.75, .95], [.45, .95], [1.5, .35], [2.2, .35], [POLE, .75]]) blocks.push([...ahead(CART, metres), r]);

  const bullock = createCow(engine, model, { bright: .56, tint: [1.04, 1, .96] });
  root.add(bullock.group);
  for (const [metres, r] of [[.60, .44], [.08, .52], [-.48, .52]]) blocks.push([...ahead(BULLOCK, metres), r]);

  const shapes = [];
  for (const [object, tall] of [[cart, 1.7], [bullock.object, 1.5]]) object.traverse(o => { if (o.isMesh) { o.castShadow = true; shapes.push({ mesh: o, near: o.geometry, far: [], tall }); } });
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere();
  let next = 6;
  return {
    cart, bullock,
    begin() { bullock.stand(BULLOCK.at[0], W.floorAt(...BULLOCK.at), BULLOCK.at[1], BULLOCK.turn); bullock.rests('idle'); next = 5 + 6 * Math.random(); },
    update(dt, eye) {
      const near = Math.hypot(eye.x - bullock.at.x, eye.z - bullock.at.z) < SEES;
      if ((next -= dt) < 0 && !bullock.busy) { // now and then a fly, or a while with his head low
        const fly = Math.random() < .5;
        next = 9 + 12 * Math.random();
        if (fly) bullock.does(Math.random() < .6 ? 'toss' : 'stamp'); else bullock.rests(Math.random() < .5 ? 'idle2' : 'idle');
      }
      bullock.watch(near && !bullock.busy);
      bullock.update(dt, eye);
    },
    // as for the people: whoever is not in the picture costs nothing
    sift() {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      ball.center.set(bullock.at.x, bullock.at.y + .8, bullock.at.z);
      ball.radius = 1.5;
      bullock.object.visible = frustum.intersectsSphere(ball);
      const far = Math.hypot(camera.position.x - 12.6, camera.position.z - 2), k = SIMPLER.findIndex(([metres]) => far > metres);
      for (const s of shapes) s.mesh.geometry = k < 0 ? s.near : s.far[k] ??= farShape(s.near, s.tall, SIMPLER[k][1]);
    },
    leave() { for (const { near, far } of shapes) { near.dispose(); far.forEach(shape => shape.dispose()); } CART_MODELS.forEach(unloadModel); },
  };
}
