// The headman's shawl: indigo, with a red border. He wears it over one shoulder, it can lie over somebody who sleeps, and it can be folded and given back.
//   const shawl = createShawl(engine, root, people.headman);      right after the person was made, before he moves: it is measured on him
//   shawl.worn(true)    shawl.covers(x, z, turn, k)   k: 1 he lies under it, 0 it has slipped to his feet    shawl.folded   a prop like those of props.js    shawl.hide()    shawl.update()
import * as THREE from 'three';
import * as W from './village.world.js';
import { belong } from '../lit.js';
import { clamp, lerp, noise, smooth } from '../world.js';

const WIDE = .17, STEPS = 30, ACROSS = 7;             // metres of the strip on his shoulder; its pieces
const LONG = 1.95, SPREAD = 1.25;                     // metres, when it lies over somebody
const AHEAD = .17;                                    // it begins so far in front of his eyes

function weave() {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = 128; canvas.height = 256;
  c.fillStyle = '#232f5e'; c.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 2) { c.fillStyle = `rgba(255,255,255,${.02 + .03 * (y * 7 % 5) / 5})`; c.fillRect(0, y, 128, 1); }
  c.fillStyle = '#8e2117'; c.fillRect(0, 0, 9, 256); c.fillRect(119, 0, 9, 256); c.fillRect(0, 0, 128, 9); c.fillRect(0, 247, 128, 9); // the border goes all round
  c.fillStyle = '#c9942e'; for (const x of [12, 114]) c.fillRect(x, 9, 2, 238);
  for (const y of [15, 236]) for (let x = 20; x < 110; x += 9) { c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x + 3, y); c.lineTo(x + 6, y + 4); c.fill(); }
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  return picture;
}

export function createShawl(engine, root, person) {
  const picture = weave(), cloth = () => new THREE.MeshStandardMaterial({ map: picture, color: new THREE.Color(.50, .46, .44), roughness: 1, metalness: 0, side: THREE.DoubleSide });
  const add = (geometry, radius = .01) => { const holder = new THREE.Group(), mesh = new THREE.Mesh(geometry, cloth()); holder.add(mesh); const seat = belong(holder, engine.U, { radius }); mesh.frustumCulled = false; holder.visible = false; root.add(holder); return { holder, mesh: holder.children[0], seat }; };
  const grid = (nu, nv, at) => { const g = new THREE.BufferGeometry(), p = [], uv = [], index = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...at(i / nu, j / nv)); uv.push(i / nu, j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, r = q + nu + 1; index.push(q, r, q + 1, q + 1, r, r + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g; };

  // ---------- on his shoulder ----------
  // his body at rest, as points in metres; what belongs to his arms does not count
  const { object, bones } = person, chest = bones.spine02 ?? bones.neck.parent, points = [], v = new THREE.Vector3(), names = [];
  object.updateMatrixWorld(true);
  object.traverse(o => { if (!o.isSkinnedMesh) return; const { position, skinIndex, skinWeight } = o.geometry.attributes, arm = o.skeleton.bones.map(b => /forearm|hand|head/i.test(b.name)); names.push(o); for (let i = 0; i < position.count; i++) { let held = 0; for (let k = 0; k < 4; k++) if (arm[skinIndex.getComponent(i, k)]) held += skinWeight.getComponent(i, k); if (held < .3) points.push(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).clone()); } });
  const S = new THREE.Vector3().setFromMatrixPosition(bones.leftarm.matrixWorld), T = new THREE.Vector3().setFromMatrixPosition(bones.neck.matrixWorld), middle = lerp(T.x, S.x, .60), side = Math.sign(S.x - T.x);
  const reach = (x, y, front) => { let best = -9, near = .05; for (const p of points) { const d = Math.hypot(p.x - x, p.y - y); if (d < near) best = Math.max(best, front ? p.z : -p.z); } return best > -9 ? best : null; }, top = x => { let y = 0; for (const p of points) if (Math.abs(p.x - x) < .03 && p.y < T.y + .06) y = Math.max(y, p.y); return y; };
  // the line it takes: up his front, over the shoulder, down his back
  const lines = Array.from({ length: ACROSS + 1 }, (_, i) => {
    const u = i / ACROSS, x = middle + side * (u - .5) * WIDE, high = top(x), line = [];
    for (let k = 0; k <= 12; k++) { const y = lerp(.88, high - .03, k / 12), z = reach(x, y, true); line.push([x, y, (z ?? line.at(-1)?.[2] ?? .1) + .016]); }
    for (let k = 1; k < 6; k++) { const a = k / 6 * Math.PI, z0 = line[12][2], z1 = -(reach(x, high - .03, false) ?? .08) - .016; line.push([x, high - .03 + .046 * Math.sin(a), lerp(z0, z1, .5 - .5 * Math.cos(a))]); }
    for (let k = 0; k <= 12; k++) { const y = lerp(high - .03, .80, k / 12), z = reach(x, y, false); line.push([x, y, (z === null ? line.at(-1)[2] + .016 : -z) - .016]); }
    for (let round = 0; round < 3; round++) for (let k = 1; k < line.length - 1; k++) line[k][2] = lerp(line[k][2], (line[k - 1][2] + line[k + 1][2]) / 2, .6); // cloth does not follow every hollow
    return line;
  });
  const worn = add(grid(ACROSS, STEPS - 1, (u, w) => { const line = lines[Math.round(u * ACROSS)], [x, y, z] = line[Math.min(line.length - 1, Math.round(w * (line.length - 1)))], low = smooth(1.15, .85, y); return [x + .006 * Math.sin(u * 9), y, z + Math.sign(z) * (.007 * Math.sin(u * 14 + y * 4) + .012 * low)]; }));
  const back = new THREE.Matrix4().copy(chest.matrixWorld).invert();
  worn.holder.matrixAutoUpdate = false;

  // ---------- over somebody who lies there ----------
  const NU = 26, NV = 38, over = add(grid(NU, NV, () => [0, 0, 0]), .9), body = (x, s) => { const high = .235 * smooth(-.30, .10, s) + .05 * Math.exp(-(((s - .95) / .20) ** 2)) - .10 * smooth(1.05, 1.45, s) + .07 * Math.exp(-(((s - 1.62) / .09) ** 2)) - .12 * smooth(1.66, 1.80, s), wide = lerp(.27, .20, smooth(.4, 1.5, s)); return Math.max(0, high) * Math.sqrt(Math.max(0, 1 - (x / wide) ** 2)) ** .8; };
  let lies = -1;
  function spread(k) {
    const p = over.mesh.geometry.attributes.position;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const x = (i / NU - .5) * SPREAD * lerp(.72, 1, k), s = lerp(1.02 + .62 * j / NV, j / NV * LONG, k), crease = .010 * Math.sin(x * 21 + s * 3) * Math.sin(s * 9 + x * 4) + lerp(.055, 0, k) * (.5 + .5 * Math.sin(j * .9 + x * 5)) * smooth(.6, .3, Math.abs(x));
      p.setXYZ(j * (NU + 1) + i, x + .03 * noise(s * 2, 3), Math.max(.012, body(x, s) * k + .018 + crease), s);
    }
    p.needsUpdate = true;
    over.mesh.geometry.computeVertexNormals();
  }

  // ---------- folded ----------
  const packet = new THREE.BoxGeometry(.34, .062, .25, 10, 5, 8), q = packet.attributes.position, t = packet.attributes.uv;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), r = 1 - .10 * Math.abs(x / .17) ** 4 - .10 * Math.abs(z / .125) ** 4; q.setXYZ(i, x * (.97 + .03 * Math.sin(y * 200)), y * r + .004 * Math.sin(x * 18 + z * 11), z * (.97 + .03 * Math.sin(y * 230))); t.setXY(i, .5 + z * 3.9, .5 + x * 1.1); }
  packet.computeVertexNormals();
  const packed = add(packet, .22);
  packed.holder.rotation.order = 'YXZ';
  const folded = { at: [0, 0, 0, 0, 0, 0, 1], shown: false, put(x, y, z, turn = 0, lean = 0, roll = 0) { Object.assign(folded.at, [x, y, z, turn, lean, roll, 1]); folded.shown = packed.holder.visible = true; packed.seat.place(x, y, z, turn); packed.holder.rotation.x = lean; packed.holder.rotation.z = roll; }, hide() { folded.shown = packed.holder.visible = false; } };

  let on = false;
  const shawl = {
    folded, lies: null,
    get isWorn() { return on; },
    worn(yes) { on = worn.holder.visible = yes; if (yes) { over.holder.visible = false; folded.hide(); } shawl.update(); },
    // x, z: where his eyes are; turn: where his feet point, as for a person
    covers(x, z, turn, k) {
      const px = x + Math.sin(turn) * AHEAD, pz = z + Math.cos(turn) * AHEAD;
      over.holder.visible = true;
      on = worn.holder.visible = false;
      over.seat.place(px, W.floorAt(px, pz), pz, turn);
      shawl.lies = [x + Math.sin(turn) * 1.45, z + Math.cos(turn) * 1.45];
      if (Math.abs(k - lies) > .002) spread(lies = clamp(k));
    },
    uncovers() { over.holder.visible = false; },
    hide() { on = worn.holder.visible = over.holder.visible = false; folded.hide(); },
    update() { worn.holder.visible = on && person.group.visible && person.object.visible; if (!worn.holder.visible) return; worn.holder.matrix.multiplyMatrices(chest.matrixWorld, back); worn.holder.matrixWorldNeedsUpdate = true; },
    leave() { picture.dispose(); },
  };
  return shawl;
}
