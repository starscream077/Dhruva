// A crowd of people who move, in one draw call for every model. One real person does the movement once, while the place is built; where every corner of his
// shape is in each moment is written into a small picture, and from then on the graphics chip reads it from there, for dozens of people at no cost for the processor.
// For anybody further away than about four metres: the shape has only about a tenth of the triangles.
//
//   const men = createThrong(engine, person, { count: 12, seconds: 1.5, moments: 24, does: [{ clip: 'steps', rate: 1, moves(t) { person.sway = ...; } }, ...] });      does: one or more movements; each has to come round
//   root.add(men.mesh);   men.put(i, x, y, z, turn, { size, late, shade });   men.hide(i);   men.time.value = ...  seconds   men.which.value = 1   the second movement
import * as THREE from 'three';
import { farShape } from './people.js';

const COARSE = .050; // metres: corners closer than this become one

export function createThrong(engine, person, { count, seconds = 1.5, moments = 24, does, tall = 1.7, coarse = COARSE }) {
  const { object } = person;
  let skin = null;
  object.traverse(o => { if (o.isSkinnedMesh) skin = o; });
  // only the corners that are really used, one after the other
  const from = farShape(skin.geometry, tall, coarse), { index } = from, used = new Map(), order = [], list = new Uint32Array(index.count);
  for (let i = 0; i < index.count; i++) { const a = index.getX(i); if (!used.has(a)) { used.set(a, order.length); order.push(a); } list[i] = used.get(a); }
  const n = order.length, shape = new THREE.BufferGeometry(), wide = Math.min(1024, n), rows = Math.ceil(n / wide), high = rows * moments * does.length, at = new Float32Array(wide * high * 4), facing = new Float32Array(wide * high * 4);
  for (const name of ['position', 'uv', 'normal', 'loose']) { const a = from.attributes[name]; if (!a) continue; const b = new Float32Array(n * a.itemSize); order.forEach((i, k) => { for (let c = 0; c < a.itemSize; c++) b[k * a.itemSize + c] = a.getComponent(i, c); }); shape.setAttribute(name, new THREE.BufferAttribute(b, a.itemSize)); }
  shape.setIndex(new THREE.BufferAttribute(list, 1));

  // ---------- he does it once ----------
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), eye = { x: 0, y: 1.6, z: 40 }, flat = () => 0, steps = 4, dt = seconds / moments / steps, was = person.group.visible;
  person.appear(0, 0, 0, 0);
  person.watch(false);
  does.forEach(({ clip = 'steps', rate = 1, moves }, which) => { for (let k = -moments; k < moments; k++) {
    for (let j = 0; j < steps; j++) { person.moves = { vx: 0, vz: 0, face: [0, 5], clip, rate, fade: .01 }; moves(((k + j / steps) / moments * seconds + seconds) % seconds); person.update(dt, eye, flat); }
    if (k < 0) continue; // the first time round only gets him going
    object.updateMatrixWorld(true);
    const o = (k + which * moments) * rows * wide * 4, now = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { skin.getVertexPosition(order[i], v).applyMatrix4(skin.matrixWorld); now.set([v.x, v.y, v.z], i * 3); at.set([v.x, v.y, v.z, 1], o + i * 4); }
    for (let t = 0; t < list.length; t += 3) { const [i, j, l] = [list[t], list[t + 1], list[t + 2]]; a.fromArray(now, i * 3); b.fromArray(now, j * 3).sub(a); c.fromArray(now, l * 3).sub(a); b.cross(c); for (const q of [i, j, l]) for (let e = 0; e < 3; e++) facing[o + q * 4 + e] += b.getComponent(e); }
  } });
  for (let i = 0; i < facing.length; i += 4) { const l = Math.hypot(facing[i], facing[i + 1], facing[i + 2]) || 1; facing[i] /= l; facing[i + 1] /= l; facing[i + 2] /= l; }
  person.moves = null; person.watch(true);
  if (!was) person.vanish();
  const picture = data => { const t = new THREE.DataTexture(Uint16Array.from(data, x => THREE.DataUtils.toHalfFloat(x)), wide, high, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; }, tAt = picture(at), tFacing = picture(facing);

  // ---------- and everybody does it after him ----------
  const time = { value: 0 }, which = { value: 0 }, late = new THREE.InstancedBufferAttribute(new Float32Array(count), 1), material = skin.material.clone(), before = skin.material.onBeforeCompile, key = skin.material.customProgramCacheKey();
  const own = { tAt: { value: tAt }, tFacing: { value: tFacing }, uTime: time, uWhich: which, uFoot: { value: 0 } };
  material.onBeforeCompile = s => {
    before(s);
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform sampler2D tAt, tFacing; uniform float uTime, uWhich; attribute float late;
        vec3 throng(sampler2D t, float k) { int i = gl_VertexID, m = int(mod(k, ${moments}.) + uWhich * ${moments}.); return texelFetch(t, ivec2(i % ${wide}, i / ${wide} + m * ${rows}), 0).xyz; }`)
      .replace('#include <beginnormal_vertex>', `float when = fract(uTime / ${seconds.toFixed(4)} + late) * ${moments}., part = fract(when); vec3 objectNormal = normalize(mix(throng(tFacing, floor(when)), throng(tFacing, floor(when) + 1.), part));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(throng(tAt, floor(when)), throng(tAt, floor(when) + 1.), part);')
      .replace(/transformed\.y \+= uBrow[^;]*;/, '');
  };
  material.customProgramCacheKey = () => key + '-throng' + does.length + '-' + moments + '-' + wide + '-' + rows + '-' + seconds;
  const mesh = new THREE.InstancedMesh(shape, material, count), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), colour = new THREE.Color();
  shape.setAttribute('late', late);
  mesh.frustumCulled = false;
  const throng = {
    mesh, time, which, count, triangles: list.length / 3, corners: n,
    put(i, x, y, z, turn_, { size: s = 1, late: l = 0, shade = 1 } = {}) { mesh.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromAxisAngle(up, turn_), size.setScalar(s))); mesh.setColorAt(i, colour.setScalar(shade)); late.setX(i, l); mesh.instanceMatrix.needsUpdate = late.needsUpdate = mesh.instanceColor.needsUpdate = true; },
    hide(i) { mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; },
    leave() { tAt.dispose(); tFacing.dispose(); shape.dispose(); mesh.dispose(); },
  };
  for (let i = 0; i < count; i++) throng.hide(i);
  return throng;
}
