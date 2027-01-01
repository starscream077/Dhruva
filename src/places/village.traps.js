// What hangs ready in the lanes for riders who come at night: nets rolled up between two poles, sheaves on a rope, and troughs full of water.
// One arrow into the knot, and it comes down. What can be hit gleams a little.
//
//   const traps = createTraps(ctx, { root, tex, millet, bow, blocks });     traps.arm()   everything hangs again       traps.show(yes)
//   traps.onFall(trap)                 a knot was hit: trap.kind 'net' or 'sheaf', trap.at, trap.over(x, z): does it come down on somebody who stands there
//   traps.drapes(trap, men)            the net lies over these: [{ x, z }]; call it in every frame
//   traps.posts                        [x, z]: where somebody can hide, and where a sleeve can be pinned
//   traps.gleam(i, x, y, z, much)      for anything else that can be hit; 0: no more
import * as THREE from 'three';
import * as W from './village.world.js';
import { Mesh, clamp, lerp, noise, smooth, tube } from '../world.js';
import { toGeometry, dress } from '../engine/materials.js';
import { makeSheaf } from '../engine/millet.js';
import { meetsBall } from '../bow.js';
import { belong } from '../lit.js';

const WIDE = 3.7, DEEP = 3.0, HIGH = 3.25, KNOT = 1.95, NX = 18, NZ = 14;        // metres
export const NETS = [{ at: [0, -4.8], turn: 0 }, { at: [0, -14.6], turn: 0 }, { at: [-6.9, -8.7], turn: Math.PI / 2 }];
export const SHEAVES = [{ at: [5.1, 4.5], turn: 2.2 }, { at: [7.0, -8.3], turn: -2.0 }];
export const TROUGHS = [[2.75, -1.9, .12], [-2.7, -7.0, -.10], [2.8, -12.3, .05]];  // x, z, turn
const ARM = 1.15, HANGS = 2.55, FALLS = .46, SHEAF = .95, GLEAMS = 20, KNOTS = NETS.length + SHEAVES.length;

function net() { // knotted cord: a picture with holes
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = canvas.height = 64;
  c.strokeStyle = '#cdb78c'; c.lineWidth = 7;
  c.beginPath(); for (const [a, b] of [[0, 0], [64, 0]]) { c.moveTo(a - 64, b); c.lineTo(a + 64, b + 128); c.moveTo(a + 64, b - 64); c.lineTo(a - 64, b + 64); c.moveTo(a + 128, b - 64); c.lineTo(a - 64, b + 128); c.moveTo(a - 64, b - 64); c.lineTo(a + 64, b + 64); } c.stroke();
  c.fillStyle = '#a8905f'; for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64], [32, 32]]) { c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createTraps(ctx, { root, tex, millet, bow, blocks }) {
  const { engine, sound } = ctx, group = new THREE.Group(), wood = dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1], tint: [1.05, .88, .70], dry: 1 }), g = (x, z) => W.groundH(x, z);
  root.add(group);
  const mine = [], stops = (x, z, r) => { const b = [x, z, 0]; b.full = r; mine.push(b); blocks.push(b); }, posts = [], still = new Mesh(), cord = new Mesh(), water = [], picture = net();
  const pole = (x, z, high) => { const y = g(x, z); tube(still, [[x, y - .2, z, .062], [x + .015, y + high * .5, z, .056], [x, y + high, z, .046]], 9, 1); posts.push([x, z]); stops(x, z, .15); };
  const rope = points => tube(cord, points.map(p => [...p, .0115]), 6, 1), knot = (x, y, z) => { for (let k = 0; k < 3; k++) tube(cord, Array.from({ length: 11 }, (_, i) => { const a = i / 10 * 6.283; return [x + Math.cos(a) * .073, y + (k - 1) * .034 + .008 * Math.sin(a * 2 + k), z + Math.sin(a) * .073, .019]; }), 6, 1); };

  // ---------- the nets ----------
  const weave = new THREE.MeshStandardMaterial({ map: picture, alphaTest: .45, roughness: 1, metalness: 0, side: THREE.DoubleSide, color: new THREE.Color(.85, .80, .72) });
  const list = NETS.map(({ at: [x, z], turn }, i) => {
    const c = Math.cos(turn), s = Math.sin(turn), y = g(x, z), to = (a, b) => [x + a * c + b * s, z - a * s + b * c], [lx, lz] = to(-WIDE / 2, 0), [rx, rz] = to(WIDE / 2, 0);
    pole(lx, lz, HIGH); pole(rx, rz, HIGH);
    rope(Array.from({ length: 9 }, (_, k) => { const u = k / 8, [px, pz] = to(lerp(-WIDE / 2, WIDE / 2, u), 0); return [px, y + HIGH - .07 - .10 * Math.sin(u * Math.PI), pz]; }));
    rope([[rx, y + HIGH - .07, rz], [rx + .07 * c, y + KNOT + .55, rz - .07 * s], [rx + .07 * c, y + KNOT, rz - .07 * s]]);
    knot(rx, y + KNOT, rz);
    const shape = new THREE.PlaneGeometry(1, 1, NX, NZ), uv = shape.attributes.uv, mesh = new THREE.Mesh(shape, weave), holder = new THREE.Group();
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 15, uv.getY(k) * 12);
    holder.add(mesh);
    belong(holder, engine.U, { radius: .01 });
    holder.children[0].frustumCulled = false;
    group.add(holder);
    return { kind: 'net', i, at: new THREE.Vector3(x, y, z), knot: new THREE.Vector3(rx, y + KNOT, rz), to, mesh: holder.children[0], holder, state: 'up', time: 0, over(px, pz) { const dx = px - x, dz = pz - z; return Math.abs(dx * c - dz * s) < WIDE / 2 + .15 && Math.abs(dx * s + dz * c) < DEEP / 2 + .25; } };
  });
  function lays(t, men = []) { // u along the rope, v across the lane
    const p = t.mesh.geometry.attributes.position, fall = t.state === 'up' ? 0 : clamp(t.time / FALLS), open = smooth(0, .8, fall), down = fall * fall;
    for (let j = 0; j <= NZ; j++) for (let k = 0; k <= NX; k++) {
      const u = k / NX, v = j / NZ, a = (u - .5) * (WIDE - .18) * lerp(1, .94, open), b = (v - .5) * DEEP * open + .07 * Math.sin(v * 19 + u * 7) * (1 - open), [x, z] = t.to(a, b);
      const high = t.at.y + HIGH - .17 - .12 * Math.sin(u * Math.PI) - .10 * Math.abs(Math.sin(v * 31 + u * 23)) - .07 * v;
      let low = g(x, z) + .035 + .03 * Math.abs(noise(x * 5, z * 5, 3));
      for (const m of men) { const d = Math.hypot(x - m.x, z - m.z); low = Math.max(low, g(m.x, m.z) + (m.high ?? 1.2) * smooth(.85, .16, d) + .03 * Math.sin(ctx.engine.U.uLit.value.z * 9 + x * 8) * smooth(.9, .2, d)); }
      p.setXYZ(j * (NX + 1) + k, x, lerp(high, low, down) + .5 * Math.sin(Math.PI * open) * Math.abs(v - .5) * (1 - down), z);
    }
    p.needsUpdate = true;
    t.mesh.geometry.computeVertexNormals();
  }

  // ---------- the sheaves ----------
  const sheaves = new THREE.InstancedMesh(toGeometry(makeSheaf(false, 9)), millet.still, SHEAVES.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), size = new THREE.Vector3();
  sheaves.frustumCulled = false;
  sheaves.renderOrder = 1;
  group.add(sheaves);
  const lines = new THREE.InstancedMesh(new THREE.CylinderGeometry(.011, .011, 1, 6).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: new THREE.Color(.40, .32, .20), roughness: 1 }), SHEAVES.length), holder = new THREE.Group();
  holder.add(lines); belong(holder, engine.U, { radius: .01 }); const ropes = holder.children[0]; ropes.frustumCulled = false; group.add(holder);
  SHEAVES.forEach(({ at: [x, z], turn }, n) => {
    const y = g(x, z), px = x + Math.sin(turn) * ARM, pz = z + Math.cos(turn) * ARM;
    pole(px, pz, HIGH + .1);
    tube(still, [[px - Math.sin(turn) * .12 * -1, y + HIGH - .28, pz + Math.cos(turn) * .12, .045], [x - Math.sin(turn) * .15, y + HIGH - .10, z - Math.cos(turn) * .15, .036]], 8, 1);
    rope([[x, y + HIGH - .07, z], [px, y + HIGH - .10, pz], [px + .06, y + KNOT, pz]]);
    knot(px, y + KNOT, pz);
    list.push({ kind: 'sheaf', i: n, at: new THREE.Vector3(x, y, z), knot: new THREE.Vector3(px, y + KNOT, pz), state: 'up', time: 0, over: (ax, az) => Math.hypot(ax - x, az - z) < 1.0 });
  });
  function hangs(t) {
    const fall = t.state === 'up' ? 0 : clamp(t.time / FALLS), top = t.at.y + HANGS - 1.0, y = t.state === 'up' ? top : lerp(top, t.at.y + .16, fall * fall), lean = smooth(.55, 1.25, t.time / FALLS) * 1.42, sway = t.state === 'up' ? .05 * Math.sin(ctx.engine.U.uLit.value.z * 1.1 + t.i) : 0;
    sheaves.setMatrixAt(t.i, m.compose(v.set(t.at.x, y, t.at.z), q.setFromEuler(e.set(lean + sway, t.i * 2 + .6, 0)), size.setScalar(SHEAF)));
    ropes.setMatrixAt(t.i, t.state === 'up' ? m.compose(v.set(t.at.x, top + .55, t.at.z), q.identity(), size.set(1, HIGH - HANGS + .40, 1)) : m.makeTranslation(0, -60, 0));
    sheaves.instanceMatrix.needsUpdate = ropes.instanceMatrix.needsUpdate = true;
  }

  // ---------- the troughs: a hollow log on two stones ----------
  for (const [x, z, turn] of TROUGHS) {
    const y = g(x, z), c = Math.cos(turn), s = Math.sin(turn), L = .98, R = .34, to = (a, up, b) => [x + a * c + b * s, y + up, z - a * s + b * c];
    still.patch(3, 12, (u, w) => { const a = Math.PI * (1.0 + w), r = R * (1 + .04 * noise(w * 4, u * 3, 2)); return to(Math.cos(a) * r, .44 + Math.sin(a) * r * .95, (u * 2 - 1) * L); }, (u, w) => [w * 2, u * 2], 1, false);
    still.patch(3, 10, (u, w) => { const a = Math.PI * (1.0 + w), r = R - .05; return to(Math.cos(a) * r, .45 + Math.sin(a) * r * .9, (u * 2 - 1) * (L - .08)); }, (u, w) => [w * 2, u * 2], .7, true);
    for (const side of [-1, 1]) { still.patch(8, 3, (u, w) => { const a = Math.PI * (1.0 + u), r = R * w; return to(Math.cos(a) * r, .44 + Math.sin(a) * r * .95, side * L); }, (u, w) => [u, w], 1, side > 0); still.patch(2, 6, (u, w) => to(side * (R - .05 * u), .445, (w * 2 - 1) * L), (u, w) => [u * .2, w * 3], 1, side > 0); }
    water.push([x, y + .37, z, turn]);
    for (const d of [-.6, 0, .6]) stops(x + d * s, z + d * c, .42);
  }
  const wet = new THREE.Group(), surface = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: new THREE.Color(.014, .022, .024), roughness: .34, metalness: 0 })), wp = [], wi = [];
  water.forEach(([x, y, z, turn], n) => { const c = Math.cos(turn), s = Math.sin(turn); for (const [a, b] of [[-.27, -.9], [.27, -.9], [-.27, .9], [.27, .9]]) wp.push(x + a * c + b * s, y, z - a * s + b * c); wi.push(n * 4, n * 4 + 2, n * 4 + 1, n * 4 + 1, n * 4 + 2, n * 4 + 3); });
  surface.geometry.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); surface.geometry.setIndex(wi); surface.geometry.computeVertexNormals();
  wet.add(surface); belong(wet, engine.U, { radius: .01 }); group.add(wet);

  const solid = (shape, material) => { const mesh = new THREE.Mesh(toGeometry(shape), material); mesh.castShadow = false; mesh.renderOrder = 1; group.add(mesh); return mesh; };
  solid(still, wood); solid(cord, dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [2, 2], tint: [2.1, 1.75, 1.2], dry: 1 }));

  // ---------- what gleams ----------
  const at = new Float32Array(GLEAMS * 3).fill(-60), much = new Float32Array(GLEAMS), dots = new THREE.BufferGeometry(), places = new THREE.BufferAttribute(at, 3), shine = new THREE.BufferAttribute(much, 1), pixels = { value: 800 };
  dots.setAttribute('position', places); dots.setAttribute('much', shine);
  const gleams = new THREE.Points(dots, new THREE.ShaderMaterial({
    name: 'gleams', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { uLit: engine.U.uLit, uPix: pixels },
    vertexShader: 'attribute float much; uniform vec4 uLit; uniform float uPix; varying float a; void main() { vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_Position.z -= .0006 * gl_Position.w; float k = .62 + .38 * sin(uLit.z * 3.1 + position.x * 5. + position.z * 3.); a = much * k; gl_PointSize = clamp(uPix * (.11 + .05 * k) / max(.5, -v.z), 4., 46.); }',
    fragmentShader: 'varying float a; void main() { vec2 p = (gl_PointCoord - .5) * 2.; float r = length(p), rays = exp(-abs(p.x) * 16.) * exp(-abs(p.y) * 3.) + exp(-abs(p.y) * 16.) * exp(-abs(p.x) * 3.), k = pow(max(0., 1. - r), 3.) * .8 + rays * smoothstep(1., .2, r); gl_FragColor = vec4(vec3(1., .88, .58) * k * a * 1.5, 1.); }',
  }));
  gleams.frustumCulled = false; gleams.renderOrder = 6.4;
  group.add(gleams);

  // ---------- what an arrow can hit ----------
  const turnTo = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const targets = list.map(t => ({ trap: t, at: t.knot, r: .19, sound: 'hit_wood', matrix: new THREE.Matrix4().compose(t.knot, turnTo, one), meets: (a, b) => meetsBall(a, b, t.knot, .19), hit() { falls(t); } }));
  function falls(t) { if (t.state !== 'up') return; t.state = 'falls'; t.time = 0; bow.targets.delete(targets[list.indexOf(t)]); sound.play('rope_snaps', .75, 0, undefined, undefined, 0); }
  const traps = {
    list, posts, pixels, group, onFall: null, GLEAMS: [KNOTS, GLEAMS],
    gleam(i, x, y, z, k) { at[i * 3] = x; at[i * 3 + 1] = k > 0 ? y : -60; at[i * 3 + 2] = z; much[i] = k; },
    falls,
    arm() { list.forEach((t, i) => { if (t.state !== 'up') bow.drop(targets[i]); t.state = 'up'; t.time = 0; bow.targets.add(targets[i]); if (t.kind === 'net') lays(t); else hangs(t); }); },
    rest() { for (const t of targets) bow.targets.delete(t); },
    show(yes) { group.visible = yes; for (const b of mine) b[2] = yes ? b.full : 0; },
    drapes(t, men) { if (t.state === 'down') lays(t, men); },
    update(dt, on = true) {
      list.forEach((t, i) => {
        t.time += dt;
        traps.gleam(i, t.knot.x, t.knot.y, t.knot.z, on && t.state === 'up' ? 1 : 0);
        if (t.kind === 'sheaf' && (t.state === 'up' || t.time < 1)) hangs(t);
        if (t.state === 'falls') {
          if (t.kind === 'net') lays(t);
          if (t.time > FALLS) { t.state = 'down'; sound.play(t.kind === 'net' ? 'net_drops' : 'lay', .8); if (t.kind === 'sheaf') sound.play('rustle', .7); traps.onFall?.(t); }
        }
      });
      places.needsUpdate = shine.needsUpdate = true;
    },
    // for arrows: what stands here
    solid(stands) { stands.add(still, 'wood'); },
    leave() { picture.dispose(); },
  };
  return traps;
}
