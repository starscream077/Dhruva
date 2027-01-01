// What the village has painted on its walls with rice paste: people who dance, sow and harvest, bullocks, trees, the sun, and borders of
// dots and waves. Drawn here with a few lines, not a bought picture. And the cloths on the washing line, which show the wind.
import * as THREE from 'three';
import * as W from './village.world.js';
import { rng, lerp } from '../world.js';
import { LIB } from '../shaders.js';
import { SKYLIGHT } from '../engine/leaves.js';
import { GUST } from '../engine/millet.js';
import { BARE } from './village.wall.js';

const WIDE = 1280, HIGH = 512, METRE = 218; // dots
const DOOR = [-.95, .43, 1.72], WINDOW = [1.35, .27, 1.02, 1.52];

function draw(kind, small) {
  const canvas = document.createElement('canvas'), k = small ? .5 : 1, c = canvas.getContext('2d'), R = rng(41 + kind * 17);
  canvas.width = WIDE * k; canvas.height = HIGH * k;
  c.scale(k, k);
  c.strokeStyle = c.fillStyle = '#fff';
  c.lineCap = c.lineJoin = 'round';
  const px = x => WIDE / 2 + x * METRE, py = y => HIGH - 12 - y * METRE, dot = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }, line = (w, ...p) => { c.lineWidth = w; c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
  const shake = v => v + (R() - .5) * 1.6;
  // a person: two triangles that meet at the waist, a round head, thin arms and legs
  function person(x, y, s, arms = 0, step = 0, more = null) {
    const t = (...p) => { c.beginPath(); p.forEach(([a, b], i) => i ? c.lineTo(x + a * s, y - b * s) : c.moveTo(x + a * s, y - b * s)); c.closePath(); c.fill(); };
    t([-.17, .98], [.17, .98], [0, .66]); t([-.13, .40], [.13, .40], [0, .68]); dot(x + .02 * s, y - 1.13 * s, .088 * s); line(.030 * s, [x + .10 * s, y - 1.15 * s], [x + .15 * s, y - 1.19 * s]);
    line(.036 * s, [x - .07 * s, y - .42 * s], [x - (.10 + step) * s, y - .20 * s], [x - (.07 + step * 1.4) * s, y], [x - (.01 + step * 1.4) * s, y]); line(.036 * s, [x + .07 * s, y - .42 * s], [x + (.10 + step) * s, y - .20 * s], [x + (.08 + step) * s, y], [x + (.14 + step) * s, y]);
    for (const e of [-1, 1]) { const a = Array.isArray(arms) ? arms[e < 0 ? 0 : 1] : arms; line(.034 * s, [x + e * .16 * s, y - .97 * s], [x + e * (.30) * s, y - (.80 + a * .22) * s], [x + e * (.40) * s, y - (.78 + a * .52) * s]); }
    more?.(x, y, s);
  }
  const sun = (x, y, r) => { for (const q of [1, .72, .40]) { c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * q, 0, 7); c.stroke(); } for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; line(2.6, [x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12], [x + Math.cos(a) * r * 1.42, y + Math.sin(a) * r * 1.42]); } };
  function tree(x, y, h) { line(5, [x, y], [x + 2, y - h * .45]); for (let i = 0; i < 9; i++) { const a = -Math.PI * (.12 + .76 * i / 8), l = h * (.46 + .12 * R()), ex = x + Math.cos(a) * l * .8, ey = y - h * .42 + Math.sin(a) * l; line(2.6, [x + 2, y - h * .42], [ex, ey]); for (let j = 2; j < 9; j++) { const t = j / 9, qx = lerp(x + 2, ex, t), qy = lerp(y - h * .42, ey, t); for (const e of [-1, 1]) line(1.8, [qx, qy], [qx + Math.cos(a + e * .9) * 9, qy + Math.sin(a + e * .9) * 9]); } } }
  function bullock(x, y, s) { c.beginPath(); c.moveTo(x - .55 * s, y - .72 * s); c.lineTo(x + .50 * s, y - .70 * s); c.lineTo(x, y - .46 * s); c.closePath(); c.fill(); c.beginPath(); c.moveTo(x - .55 * s, y - .72 * s); c.lineTo(x - .38 * s, y - .36 * s); c.lineTo(x, y - .56 * s); c.lineTo(x + .38 * s, y - .36 * s); c.lineTo(x + .50 * s, y - .70 * s); c.closePath(); c.fill(); dot(x + .28 * s, y - .74 * s, .10 * s); c.beginPath(); c.ellipse(x + .68 * s, y - .72 * s, .13 * s, .07 * s, .5, 0, 7); c.fill();
    for (const lx of [-.46, -.32, .30, .44]) line(.04 * s, [x + lx * s, y - .42 * s], [x + (lx + .02) * s, y]); line(.026 * s, [x + .60 * s, y - .80 * s], [x + .62 * s, y - 1.02 * s], [x + .74 * s, y - 1.08 * s]); line(.026 * s, [x + .66 * s, y - .80 * s], [x + .74 * s, y - .98 * s], [x + .86 * s, y - 1.0 * s]); line(.022 * s, [x - .55 * s, y - .70 * s], [x - .66 * s, y - .40 * s]); }
  const stalk = (x, y, h) => { line(2.4, [x, y], [x + 3, y - h]); c.beginPath(); c.ellipse(x + 3.5, y - h - 9, 4.2, 12, .05, 0, 7); c.fill(); for (const e of [-1, 1]) line(2, [x + 1, y - h * .45], [x + e * 13, y - h * .62], [x + e * 18, y - h * .45]); };
  // borders: a band along the floor, one below the roof, and around the door
  const band = (y, up) => { line(3, [14, y], [WIDE - 14, y]); line(3, [14, y - 26 * up], [WIDE - 14, y - 26 * up]); for (let x = 20; x < WIDE - 26; x += 26) { if (kind === 0) line(2.6, [shake(x), y - 3 * up], [shake(x + 13), y - 23 * up], [shake(x + 26), y - 3 * up]); else if (kind === 1) { dot(shake(x + 13), y - 13 * up, 4.4); line(2, [x, y - 4 * up], [x, y - 22 * up]); } else { c.lineWidth = 2.6; c.beginPath(); c.arc(x + 13, y - 4 * up, 11, Math.PI, 0, up < 0); c.stroke(); } } };
  band(py(.08), 1); band(py(1.98), -1);
  { const x0 = px(DOOR[0] - DOOR[1]) - 16, x1 = px(DOOR[0] + DOOR[1]) + 16, y1 = py(DOOR[2]) - 18; line(3, [x0, py(.2)], [x0, y1], [x1, y1], [x1, py(.2)]); line(3, [x0 - 22, py(.2)], [x0 - 22, y1 - 20], [x1 + 22, y1 - 20], [x1 + 22, py(.2)]); for (let y = py(.24); y > y1 - 8; y -= 17) { dot(x0 - 11, shake(y), 3.6); dot(x1 + 11, shake(y), 3.6); } for (let x = x0; x < x1 + 6; x += 17) dot(shake(x), y1 - 10, 3.6); }
  { const x0 = px(WINDOW[0] - WINDOW[1]) - 12, x1 = px(WINDOW[0] + WINDOW[1]) + 12, y0 = py(WINDOW[2]) + 12, y1 = py(WINDOW[3]) - 12; line(3, [x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]); for (let i = 0; i < 5; i++) line(2.4, [lerp(x0, x1, i / 4), y1 - 4], [lerp(x0, x1, i / 4) + (i - 2) * 5, y1 - 20]); }
  const base = py(.30), right = px(.02), left = 52;
  if (kind === 0) { // the round dance, and the drummer in its middle
    const x = px(.27), y = py(1.18), r = 104; for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, s = 38; c.save(); c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r * .92); c.rotate(a + Math.PI / 2); person(0, 0, s, .6, .05); c.restore(); } person(x, y + 28, 46, [.1, .7]); sun(px(2.25), py(1.52), 30); person(px(1.98), base, 74, [1, .2], .04); bullock(px(2.42), base, 82); tree(left + 60, base, 210); person(left + 150, base, 84, [.2, 1], .05); }
  if (kind === 1) { // harvest: they cut, carry and throw the grain into the wind
    for (let i = 0; i < 9; i++) stalk(left + i * 24, base, 96 + 16 * Math.sin(i * 2)); person(left + 236, base, 88, [.9, .1], .08); person(right + 20, base, 96, [1, 1], .03, (x, y, s) => { c.beginPath(); c.ellipse(x, y - 1.36 * s, .42 * s, .09 * s, 0, 0, 7); c.fill(); for (let i = 0; i < 46; i++) dot(x + (R() - .35) * 1.5 * s, y - (1.45 + R() * .75) * s, 2.2); }); person(right + 122, base, 80, [-.1, .1], 0, (x, y, s) => { c.beginPath(); c.ellipse(x, y - 1.30 * s, .20 * s, .11 * s, 0, 0, 7); c.fill(); }); person(right + 194, base, 74, [.1, -.1], .06, (x, y, s) => { c.beginPath(); c.ellipse(x, y - 1.30 * s, .20 * s, .11 * s, 0, 0, 7); c.fill(); }); sun(px(2.3), py(1.45), 34); tree(px(2.3), base, 170); }
  if (kind === 2) { // bullocks before the plough, a peacock, children
    bullock(left + 86, base, 104); bullock(left + 196, base, 104); line(4, [left + 246, base - 74], [left + 300, base - 40], [left + 322, base]); person(left + 330, base - 2, 82, [.1, .3], .10); tree(right + 60, base, 250); for (let i = 0; i < 3; i++) person(right + 128 + i * 40, base, 50 + 5 * i, [.8 - i * .3, .9], .07); { const x = px(2.2), y = base - 40; c.beginPath(); c.ellipse(x, y, 26, 14, -.3, 0, 7); c.fill(); line(5, [x + 20, y - 8], [x + 34, y - 44]); dot(x + 36, y - 50, 6); line(2.4, [x - 4, y + 12], [x - 6, base]); line(2.4, [x + 6, y + 12], [x + 6, base]); for (let i = 0; i < 9; i++) { const a = 2.5 + i * .16; line(2, [x - 16, y], [x + Math.cos(a) * 96, y - Math.sin(a) * 96]); dot(x + Math.cos(a) * 98, y - Math.sin(a) * 98, 5); } } sun(right + 10, py(1.62), 26); }
  c.globalCompositeOperation = 'destination-out'; // rain and hands have worn some of it away, and nothing is painted where the door is
  for (let i = 0; i < 260; i++) { c.globalAlpha = .10 + .4 * R(); dot(WIDE * R(), HIGH * (1 - R() * R()), 3 + 16 * R() * R()); }
  c.globalAlpha = 1;
  c.fillRect(px(DOOR[0] - DOOR[1]) - 4, py(DOOR[2]) - 4, DOOR[1] * 2 * METRE + 8, HIGH); c.fillRect(px(WINDOW[0] - WINDOW[1]) - 3, py(WINDOW[3]) - 3, WINDOW[1] * 2 * METRE + 6, (WINDOW[3] - WINDOW[2]) * METRE + 6);
  const t = new THREE.CanvasTexture(canvas);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}

export function makePaintings(engine) {
  const group = new THREE.Group(), pictures = [0, 1, 2].map(k => draw(k, engine.slow));
  pictures.forEach((map, k) => {
    const p = [], n = [], uv = [], index = [];
    W.HOUSES.forEach((h, i) => {
      if (i % 3 !== k) return;
      const at = W.place(h), w = h[3] / 2 - .04, front = h[4] / 2 + .034, s = Math.sin(h[2]), c = Math.cos(h[2]), b = p.length / 3, N = 8;
      for (let j = 0; j <= N; j++) for (const v of [0, 1]) { const x = lerp(-w, w, j / N), y = v * HIGH / METRE; p.push(...at(x, .34 + y, front)); n.push(s, 0, c); uv.push(.5 + x * METRE / WIDE, v + (v ? 0 : 12 / HIGH * 0)); }
      for (let j = 0; j < N; j++) { const q = b + j * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'painted walls', transparent: true, depthWrite: false, toneMapped: false, uniforms: { ...engine.U, map: { value: map }, uBare: { value: new THREE.Vector4(BARE.at[0], BARE.at[2], ...BARE.way) }, uBareTo: { value: new THREE.Vector3(BARE.half, BARE.at[1] + BARE.from, BARE.at[1] + BARE.to) } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec3 vW, vN; varying vec2 vU; void main() { vW = position; vN = normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vW, vN; varying vec2 vU; uniform sampler2D map; uniform vec4 uBare; uniform vec3 uBareTo;
        #include <common>
        #include <packing>
        ${LIB} ${SKYLIGHT}
        void main() { float a = texture2D(map, vU).a; a *= .55 + .45 * smoothstep(.30, .55, nz(vW.xz * .8 + vW.y * 1.3).r); vec2 off = vW.xz - uBare.xy; if (dot(off, off) < 1.4) a *= 1. - smoothstep(.05, -.04, abs(dot(off, uBare.zw)) - uBareTo.x) * smoothstep(-.04, .05, vW.y - uBareTo.y) * smoothstep(.05, -.04, vW.y - uBareTo.z); // one piece of one wall was left free
          if (a < .02) discard; float po; vec4 b = bakeAt(vW.xz + vN.xz * 1.5, po); vec3 D = vec3(.94, .90, .80) * RECIPROCAL_PI;
          gl_FragColor = vec4(D * (uSkyC * skylight(vN) * pow(b.x, .72) * .85 + uSunC * (sunSoft(vW, vN) * max(0., dot(vN, uSunD)) + b.y * 1.6) + LAMPC * (uLit.x * b.w * 1.6 + lampsAt(vW, vN))), a * .94); }`,
    }));
    mesh.renderOrder = 3; mesh.frustumCulled = false;
    group.add(mesh);
  });
  return { group, pictures };
}

// ---------- the cloths ----------
const CLOTHS = [[.05, .19, 1.15, [.55, .055, .040], [.80, .52, .14]], [.27, .15, .80, [.80, .74, .62], [.50, .06, .05]], [.45, .20, 1.25, [.075, .115, .26], [.72, .66, .52]], [.68, .13, .72, [.74, .43, .070], [.55, .06, .04]], [.83, .13, .90, [.16, .25, .11], [.78, .56, .20]]]; // where on the line, how wide (shares of it), how long, colour, border
export function makeCloths(engine, wind) {
  const [a, b] = W.LINE, long = Math.hypot(b[0] - a[0], b[1] - a[1]), ya = W.groundH(...a) + 2.06, yb = W.groundH(...b) + 2.06, hangs = t => lerp(ya, yb, t) - .16 * Math.sin(Math.PI * t), p = [], uv = [], colour = [], edge = [], index = [], X = 10, Y = 9;
  for (const [t0, wide, high, c, e] of CLOTHS) {
    const start = p.length / 3;
    for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { const t = t0 + wide * i / X; p.push(lerp(a[0], b[0], t), hangs(t) - high * j / Y, lerp(a[1], b[1], t)); uv.push(i / X, j / Y); colour.push(...c); edge.push(...e); }
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const q = start + j * (X + 1) + i, r = q + X + 1; index.push(q, r, q + 1, q + 1, r, r + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('colour', new THREE.Float32BufferAttribute(colour, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 3)); g.setIndex(index);
  const cloth = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'cloths on the line', side: THREE.DoubleSide, toneMapped: false, uniforms: { ...engine.U, uWindy: { value: new THREE.Vector4(...wind.dir, wind.long, wind.speed) } },
    vertexShader: `attribute vec3 colour, edge; varying vec3 vW, vC, vE; varying vec2 vU;
      #include <common>
      #include <packing>
      ${LIB} ${GUST}
      void main() { vec3 q = position; float g = gust(q.xz), k = uv.y * uv.y, t = uLit.z; // the lower end flies
        float wave = sin(uv.x * 6. + uv.y * 4. - t * 6.5 + position.x * 3.); q.xz += uWindy.xy * k * (g * (.95 + .22 * wave) + .05 + .035 * sin(t * 1.4 + position.x * 4.)); q.y += k * g * (.52 + .10 * wave); q.xz += vec2(-uWindy.y, uWindy.x) * uv.y * .03 * sin(uv.x * 9. + t * (1. + 4. * g));
        vW = q; vC = colour; vE = edge; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: `varying vec3 vW, vC, vE; varying vec2 vU;
      #include <common>
      #include <packing>
      ${LIB} ${SKYLIGHT}
      void main() { vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.) N = -N; float po; vec4 b = bakeAt(vW.xz, po), w = nz(vU * vec2(26., 34.) * .11 + vW.xz);
        vec3 c = mix(vC, vE, step(.86, vU.y) * (1. - step(.95, vU.y) * step(vU.y, .965)) + step(vU.x, .045) + step(.955, vU.x)); c *= .84 + .3 * w.r; vec3 D = c * RECIPROCAL_PI; float h = dot(N, uSunD), sun = sunSoft(vW, N);
        gl_FragColor = vec4(D * (uSkyC * skylight(N) * pow(b.x, .72) * 1.1 + uSunC * (sun * (max(0., h) + max(0., -h) * vec3(.85, .72, .52) * .85) + b.y * 1.6)), 1.); }`,
  }));
  cloth.frustumCulled = false; cloth.renderOrder = 2;
  // ---------- the strips on their poles ----------
  // They hang down when the air is still, and stand out straight in a gust.
  const strips = new THREE.InstancedBufferGeometry(), sp = [], si = [], S = 9;
  for (let j = 0; j <= S; j++) for (const e of [-.5, .5]) sp.push(e, j / S, 0);
  for (let j = 0; j < S; j++) si.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
  strips.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); strips.setIndex(si);
  const two = W.STRIPS.flatMap(([x, z, high], i) => { const y = W.groundH(x, z) + high; return [[x, y, z, i], [x, y - .20, z, i + .5]]; }); // two strips on every pole
  strips.setAttribute('top', new THREE.InstancedBufferAttribute(new Float32Array(two.flat()), 4));
  strips.setAttribute('colour', new THREE.InstancedBufferAttribute(new Float32Array(two.flatMap((_, i) => i % 2 ? [.095, .125, .215] : [.40, .085, .048])), 3));
  strips.instanceCount = two.length;
  const flags = new THREE.Mesh(strips, new THREE.ShaderMaterial({
    name: 'strips against the birds', side: THREE.DoubleSide, toneMapped: false, uniforms: { ...engine.U, uWindy: { value: new THREE.Vector4(...wind.dir, wind.long, wind.speed) } },
    vertexShader: `attribute vec4 top; attribute vec3 colour; varying vec3 vW, vC;
      #include <common>
      #include <packing>
      ${LIB} ${GUST}
      void main() { float g = smoothstep(.02, .42, gust(top.xz)), t = uLit.z, v = position.y, own = top.w * 2.7, low = fract(top.w) > .2 ? 1. : 0., size = 1.60 - .30 * low, lift = 1.46 * g * (1. - .10 * low) + .10 + .07 * sin(t * 1.2 + own), bend = lift * mix(1., .55 + .45 * v, 1. - g);
        vec2 aside = vec2(-uWindy.y, uWindy.x); float side = position.x * mix(.13, .27, g) * (1. - .25 * v), wave = g * v * .17 * sin(v * 9. - t * 13. + own * 3.) + (1. - g) * v * .07 * sin(t * 1.5 + own + v * 4.) + (1. - g) * position.x * .05 * sin(v * 11. + own);
        vec3 q = top.xyz; q.xz += uWindy.xy * sin(bend) * v * size + aside * wave; q.y += -cos(bend) * v * size + g * v * .05 * sin(t * 9. + own) + side * g; q.xz += aside * side * (1. - g) + uWindy.xy * .03;
        vW = q; vC = colour * (.82 + .18 * sin(v * 23. + own) * (1. - g)) * (1. + .5 * v * v); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: `varying vec3 vW, vC;
      #include <common>
      #include <packing>
      ${LIB} ${SKYLIGHT}
      void main() { vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.) N = -N; float h = dot(N, uSunD);
        gl_FragColor = vec4(vC * RECIPROCAL_PI * (uSkyC * skylight(N) * 1.1 + uSunC * (.10 + max(0., h) + max(0., -h) * .55)), 1.); }`,
  }));
  flags.frustumCulled = false; flags.renderOrder = 2;
  const poles = W.STRIPS.map(([x, z, high], i) => { const y = W.groundH(x, z), l = .10 * Math.sin(i * 2.4); return [[x - l, y - .2, z, .034], [x - l * .5, y + high * .5, z, .028], [x, y + high + .06, z, .018]]; });
  const rope = Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [lerp(a[0], b[0], t), hangs(t) + .012, lerp(a[1], b[1], t), .009]; });
  return { cloth, rope, long, flags, poles };
}
