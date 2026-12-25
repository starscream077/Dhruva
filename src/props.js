// Things that lie around, are picked up, carried and put down. Every place can use this.
// Each prop has the same two actions, whatever it is made of:
//   put(x, y, z, turn, lean, roll, size)      hide()
import * as THREE from 'three';
import { belong } from './lit.js';
import { toGeometry } from './engine/materials.js';

export function createProps({ engine, root }) {
  const { U, camera } = engine;
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), scale = new THREE.Vector3();
  const glides = [], point = new THREE.Vector3();

  function keep(at, x, y, z, turn, lean, roll, size) { at[0] = x; at[1] = y; at[2] = z; at[3] = turn; at[4] = lean; at[5] = roll; at[6] = size; }

  // n copies of a shape from a .world.js file, in our own bark or leaves. `base`, a matrix, moves a copy along with something bigger.
  function copies(shape, material, n, order = 3) {
    const mesh = new THREE.InstancedMesh(toGeometry(shape), material, n);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    root.add(mesh);
    return Array.from({ length: n }, (_, i) => {
      const prop = {
        at: [0, 0, 0, 0, 0, 0, 1], shown: true, base: null,
        put(x, y, z, turn = 0, lean = 0, roll = 0, size = 1) {
          keep(prop.at, x, y, z, turn, lean, roll, size);
          prop.shown = true;
          matrix.compose(position.set(x, y, z), quaternion.setFromEuler(euler.set(lean, turn, roll)), scale.setScalar(size));
          if (prop.base) matrix.premultiply(prop.base);
          mesh.setMatrixAt(i, matrix);
          mesh.instanceMatrix.needsUpdate = true;
        },
        hide() { prop.put(0, -50, 0); prop.shown = false; },
      };
      prop.hide();
      return prop;
    });
  }

  // a 3D model, or a plain shape with a standard material. radius: of the soft shade underneath
  function body(object, radius) {
    const seat = belong(object, U, { radius }), holder = new THREE.Group();
    object.rotation.order = 'YXZ';
    holder.add(object, seat.shade);
    root.add(holder);
    const prop = {
      object, at: [0, 0, 0, 0, 0, 0, 1], shown: true,
      put(x, y, z, turn = 0, lean = 0, roll = 0, size = 1, shade = true) {
        keep(prop.at, x, y, z, turn, lean, roll, size);
        prop.shown = holder.visible = true;
        seat.shade.visible = shade;
        seat.place(x, y, z, turn);
        object.rotation.x = lean;
        object.rotation.z = roll;
        object.scale.setScalar(size);
      },
      hide() { prop.shown = holder.visible = false; },
      indoors: seat.setIndoors, // under a roof the ground's light does not count
    };
    return prop;
  }

  // a point that moves with the eyes: x to the right, y up, z behind, in metres. The same object every time.
  const beforeEyes = (x, y, z) => point.set(x, y, z).applyMatrix4(camera.matrixWorld);

  // Moves a prop along an arc. `to` is a list like the one for put(), or 'hand' for the lower right of the view. `then` runs at the end.
  function glide(prop, to, seconds, then, high = .15) { glides.push({ prop, from: [...prop.at], to, seconds, time: 0, then, high }); }

  return {
    copies, body, beforeEyes, glide,
    // it floats to the lower right of the view, then it is gone
    pickUp(prop, then) { glide(prop, 'hand', .5, () => { prop.hide(); then?.(); }, .05); },
    stop() { glides.length = 0; },
    update(dt) {
      for (let i = 0; i < glides.length; i++) {
        const { prop, from: a, to, seconds, then, high } = glides[i], t = Math.min(1, (glides[i].time += dt) / seconds), k = t * t * (3 - 2 * t), arc = Math.sin(k * Math.PI) * high;
        if (to === 'hand') {
          const p = beforeEyes(.30, -.24, -.62);
          prop.put(a[0] + (p.x - a[0]) * k, a[1] + (p.y - a[1]) * k + arc, a[2] + (p.z - a[2]) * k, a[3], a[4], a[5], a[6] + (.55 - a[6]) * k, false);
        } else prop.put(a[0] + (to[0] - a[0]) * k, a[1] + (to[1] - a[1]) * k + arc, a[2] + (to[2] - a[2]) * k, a[3] + ((to[3] ?? 0) - a[3]) * k, a[4] + ((to[4] ?? 0) - a[4]) * k, a[5] + ((to[5] ?? 0) - a[5]) * k, a[6] + ((to[6] ?? 1) - a[6]) * k, t === 1);
        if (t < 1) continue;
        glides.splice(i--, 1);
        then?.();
      }
    },
  };
}
