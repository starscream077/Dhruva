// A field of ripe millet that waves in the wind and parts around whoever walks through it.
// Three layers, from near to far: whole plants, simple plants, and from there on one golden surface with ears standing out of it.
// There are no pictures of leaves here, only real shapes: nothing has to be cut out, so even a thick field costs few dots.
// All light is worked out at the corners of the plants, once for each, and not again for every dot.
//
//   const millet = makeMillet(engine, flocks, { inside, groundH, area, wind });     inside(x, z): how many metres inside the field that is, below 0 outside
//   millet.parts[i].set(x, z, radius, how much)      up to four who walk through it: 0 is he himself
//   millet.trail.walks(x, z, time, who, wide)        the plants stay bent where somebody walked, and rise again after half a minute; .bent(x, z, time), .forget()
//   gustAt(wind, x, z, time)                          how hard the wind blows there now, 0 to 1: the same that one sees in the field
import * as THREE from 'three';
import { Mesh, clamp, smooth, lerp, noise, rng, tube } from '../world.js';
import { toGeometry } from './materials.js';
import { LIB } from '../shaders.js';
import { SKYLIGHT } from './leaves.js';

const STAYS_BENT = 30, RISES_IN = 14;   // seconds that a trail lies there, and that it takes until the last plant stands again
export const TALL = 1.22;            // metres, to the tip of the ears: he looks out over the field
const SIMPLE = 8.5, GONE = 27;       // metres: from here on simple plants, and from here on only the surface
const RIM = 1.6, STAYS = 50;         // where the field ends one sees its side, so there the plants stay: how wide that rim is, and up to which distance
const RISES = .10, FULL = .17, FALLS = .42; // one gust, as shares of the way from one to the next: it comes quickly and goes slowly

// The same sum in both languages. Whoever changes one must change the other.
// Its front is no straight line: here and there it runs a little ahead.
export function gustAt({ dir, long, speed }, x, z, time) {
  const aside = z * dir[0] - x * dir[1], s = (time * speed - (x * dir[0] + z * dir[1]) - 1.1 * Math.sin(aside * .23 + 1.7) - .6 * Math.sin(aside * .61)) / long, p = s - Math.floor(s), own = .72 + .28 * Math.sin(Math.floor(s) * 2.4 + 1.3);
  return smooth(0, FULL, p) * smooth(FALLS, FULL + .03, p) * own;
}
export const GUST = /* glsl */`
uniform vec4 uWindy; // where it blows (x, z), metres from gust to gust, metres a second
float gustWay(vec2 p) { float a = dot(p, vec2(-uWindy.y, uWindy.x)); return (uLit.z * uWindy.w - dot(p, uWindy.xy) - 1.1 * sin(a * .23 + 1.7) - .6 * sin(a * .61)) / uWindy.z; }
float gust(vec2 p) { float s = gustWay(p), k = fract(s); return smoothstep(0., ${FULL.toFixed(3)}, k) * smoothstep(${FALLS.toFixed(3)}, ${(FULL + .03).toFixed(3)}, k) * (.72 + .28 * sin(floor(s) * 2.4 + 1.3)); }
// What one sees of it from far away: where the plants bend down they shine, and behind that line they stand in one another's shade.
float shine(vec2 p) { float k = fract(gustWay(p)); return 1. + .95 * smoothstep(.02, .10, k) * smoothstep(.20, .12, k) - .42 * smoothstep(.13, .22, k) * smoothstep(.44, .26, k); }`;

// ---------- one tuft of three stalks ----------
// aK: how high on the plant, 0 to 1; uv2x: what it is (0 leaf, 1 stalk, 2 ear), and dice for its colour
function makeTuftOf(seed, lite) {
  const m = new Mesh(), R = rng(seed);
  m.o = [];
  const mark = (from, what, dice, k) => { for (let i = from; i < m.count; i++) { m.k[i] = clamp(k ?? m.p[i * 3 + 1] / TALL); m.o.push(what, dice); } };
  for (let n = 0; n < 3; n++) {
    const a = n * 2.1 + R() * .9, r = .07 + .13 * R(), bx = Math.cos(a) * r, bz = Math.sin(a) * r, high = TALL * (.80 + .17 * R()), lean = .05 + .09 * R(), la = R() * 6.28, dice = R();
    const at = t => [bx + Math.cos(la) * lean * t * t * high, t * high, bz + Math.sin(la) * lean * t * t * high];
    let b = m.count;
    if (lite) { const s = [-Math.sin(la) * .010, 0, Math.cos(la) * .010]; for (const t of [0, .84]) for (const w of [-1, 1]) { const p = at(t); m.p.push(p[0] + s[0] * w, p[1], p[2] + s[2] * w); m.n.push(Math.cos(la), .2, Math.sin(la)); m.uv.push(0, 0); m.k.push(0); } m.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    else tube(m, [0, .3, .6, .86].map(t => [...at(t), .0085 - .003 * t]), 3, 0);
    mark(b, 1, dice);
    // long leaves that hang over
    for (let l = 0; l < (lite ? 2 : 4); l++) {
      const t0 = lite ? .34 + .30 * l : .20 + .17 * l, w = la + l * 2.5 + R(), long = (.34 + .16 * R()) * (lite ? 1.1 : 1), wide = (.019 + .006 * R()) * (lite ? 1.5 : 1), up = .55 + .35 * R(), steps = lite ? 2 : 4, o = at(t0), c = Math.cos(w), s = Math.sin(w);
      b = m.count;
      for (let j = 0; j <= steps; j++) { const t = j / steps, d = long * t * (.55 + .30 * t), y = long * (up * t - .95 * t * t), h = wide * Math.sin(Math.PI * clamp(.16 + .84 * t)) ** .7; for (const e of [-1, 1]) { m.p.push(o[0] + c * d - s * h * e, o[1] + y, o[2] + s * d + c * h * e); m.n.push(-c * .45 * (1 - 2 * t), .85, -s * .45 * (1 - 2 * t)); m.uv.push(e, t); m.k.push(0); } }
      for (let j = 0; j < steps; j++) { const q = b + j * 2; m.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      mark(b, 0, dice);
    }
    // the ear: a thick candle of grain
    const [ex, ey, ez] = at(.82), ear = .20 + .06 * R(), nod = [Math.cos(la) * (.03 + .05 * R()), 0, Math.sin(la) * (.03 + .05 * R())], rows = lite ? [[0, .010], [.45, .021], [1, .004]] : [[0, .006], [.07, .0165], [.35, .0205], [.75, .0165], [.95, .009], [1, .002]];
    b = m.count;
    tube(m, rows.map(([t, r]) => [ex + nod[0] * t * t, ey + ear * t, ez + nod[2] * t * t, r]), lite ? 3 : 7, 0);
    mark(b, 2, dice);
  }
  return m;
}

// A sheaf: some forty cut stalks, tied in the middle, with their ears on top. It stands still.
// lite: every stalk in the same place, but made of fewer pieces, for a sheaf that stands further away.
export function makeSheaf(lite = false, seed = 4) {
  const m = new Mesh(), R = rng(seed), N = 46;
  m.o = [];
  const mark = (from, what, dice, f) => { for (let i = from; i < m.count; i++) { m.k[i] = f(m.p[i * 3 + 1]); m.o.push(what, dice); } };
  for (let n = 0; n < N; n++) {
    const a = n * 2.4, r = Math.sqrt((n + .5) / N), dice = R(), high = .92 + .16 * R(), c = Math.cos(a), s = Math.sin(a), wide = y => r * (y < .5 ? lerp(.165, .070, smooth(0, .5, y)) : lerp(.070, .235, smooth(.5, 1.1, y) ** 1.2)), at = y => [c * wide(y), y, s * wide(y)], open = y => .52 + .42 * r * (y > .7 ? 1 : .75);
    let b = m.count;
    tube(m, (lite ? [0, .5, high] : [0, .25, .5, .75, high]).map(y => [...at(y), .0095]), 3, 0); mark(b, 1, dice, open);
    b = m.count;
    const [x, y, z] = at(high), nod = .10 + .16 * r;
    tube(m, (lite ? [[0, .010], [.40, .022], [1, .004]] : [[0, .007], [.08, .017], [.40, .021], [.80, .016], [1, .003]]).map(([t, w]) => [x + c * nod * t * t, y + .22 * t - .05 * t * t, z + s * nod * t * t, w]), lite ? 4 : 6, 0); mark(b, 2, dice, () => .80 + .2 * r);
    if (n % 3 === 0) { b = m.count; const y0 = .55 + .3 * R(), o = at(y0), l = .22 + .12 * R(); for (let j = 0; j <= 3; j++) { const t = j / 3, w = .016 * (1 - t); for (const e of [-1, 1]) { m.p.push(o[0] + c * l * t - s * w * e, o[1] + .10 * t - .30 * t * t, o[2] + s * l * t + c * w * e); m.n.push(c * .5, .8, s * .5); m.uv.push(0, 0); m.k.push(0); } } for (let j = 0; j < 3; j++) { const q = b + j * 2; m.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } mark(b, 0, dice, () => .8); }
  }
  let b = m.count;
  tube(m, Array.from({ length: lite ? 9 : 17 }, (_, i) => { const a = i / (lite ? 8 : 16) * 6.283; return [Math.cos(a) * .078, .50 + .012 * Math.sin(a * 2), Math.sin(a) * .078, .013]; }), lite ? 3 : 5, 0); mark(b, 0, .3, () => .9);
  return m;
}

const LIGHT = /* glsl */`
uniform vec4 uParts[4];
vec3 ripe(float what, float dice, float k) { // colours: dry leaves, stalks, ears full of grain
  vec3 leaf = mix(vec3(.170, .125, .034), vec3(.335, .215, .060), fract(dice * 7.3)); leaf = mix(leaf, vec3(.115, .150, .040), smoothstep(.55, 1., fract(dice * 3.7)) * smoothstep(.75, .1, k) * .8);
  vec3 ear = mix(vec3(.235, .125, .036), vec3(.43, .255, .078), dice);
  return what < .5 ? leaf : what < 1.5 ? vec3(.275, .190, .056) : ear;
}
vec3 inTheSun(vec3 p, vec3 n, vec3 colour, float open, float thin) { // open: how much sky it sees between the others
  float po; vec4 b = bakeAt(p.xz, po); vec3 V = normalize(cameraPosition - p); float h = dot(n, uSunD), into = pow(max(0., dot(-V, uSunD)), 5.);
  float sun = sunHard(p + uSunD * .06) * smoothstep(.12, .62, open); vec3 c = colour * RECIPROCAL_PI;
  return c * (uSkyC * skylight(normalize(n + vec3(0., .5, 0.))) * pow(b.x, .72) * 1.12 * mix(.10, 1., open * open) + uSunC * (sun * (.32 + .68 * abs(h) + thin * (.35 + 2.6 * into)) + b.y * 1.2 * open) + LAMPC * (uLit.x * b.w * 1.6 + lampsAt(p, n)) * open);
}`;

// Where somebody walked through the field. Every cell keeps which way its plants were pushed, how far, and when; the shader works out the rest,
// so nothing has to be done while they rise. A phone gets only the few cells that have changed.
function makeTrail([x0, x1, z0, z1]) {
  const N = 256, data = new Float32Array(N * N * 4), map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType), last = new Map(), dx = (x1 - x0) / N, dz = (z1 - z0) / N, STEP = .22;
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  const lies = (age, dice = .5) => 1 - smooth(0, 1, (age - STAYS_BENT - dice * (RISES_IN - 6)) / 6);
  return {
    map, at: [x0, z0, x1 - x0, z1 - z0],
    // wide: metres to each side that are trodden down
    walks(x, z, time, who = 0, wide = .62) {
      const was = last.get(who);
      if (!was) { last.set(who, [x, z]); return; }
      const wx = x - was[0], wz = z - was[1], went = Math.hypot(wx, wz);
      if (went < STEP) return;
      was[0] = x; was[1] = z;
      if (went > 2) return; // he was put somewhere else
      const ax = wx / went, az = wz / went, r = wide * 1.5, i0 = Math.max(0, Math.floor((x - r - x0) / dx)), i1 = Math.min(N - 1, Math.floor((x + r - x0) / dx)), j0 = Math.max(0, Math.floor((z - r - z0) / dz)), j1 = Math.min(N - 1, Math.floor((z + r - z0) / dz));
      if (i0 > i1) return;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + .5) * dx - x, pz = z0 + (j + .5) * dz - z, side = px * -az + pz * ax, along = Math.abs(px * ax + pz * az), much = smooth(r, wide * .75, Math.hypot(side, along * .8)), k = (j * N + i) * 4;
          if (much <= .02 || much < data[k + 2] * lies(time - data[k + 3]) * .9) { if (much > .4) data[k + 3] = time; continue; } // what already lies stays as it lies
          const s = clamp(side / (wide * .8), -1, 1), fx = ax * .62 - az * s, fz = az * .62 + ax * s, l = Math.hypot(fx, fz) || 1; // they fall forward, and to the side on which they stood
          data[k] = fx / l; data[k + 1] = fz / l; data[k + 2] = much; data[k + 3] = time;
        }
        map.addUpdateRange((j * N + i0) * 4, (i1 - i0 + 1) * 4);
      }
      map.needsUpdate = true;
    },
    // how far the plants are bent there now, 0 to 1: for tests
    bent(x, z, time) { const i = Math.floor((x - x0) / dx), j = Math.floor((z - z0) / dz); if (i < 0 || j < 0 || i >= N || j >= N) return 0; const k = (j * N + i) * 4; return data[k + 2] * lies(time - data[k + 3]); },
    forget() { data.fill(0); last.clear(); map.clearUpdateRanges(); map.needsUpdate = true; },
  };
}

export function makeMillet(engine, flocks, { inside, groundH, area: [x0, x1, z0, z1], wind }) {
  const trail = makeTrail([x0, x1, z0, z1]), own = { uTrail: { value: trail.map }, uField: { value: new THREE.Vector4(...trail.at) }, uWindy: { value: new THREE.Vector4(...wind.dir, wind.long, wind.speed) }, uParts: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, .6, 0)) } }, slow = engine.slow;
  const plant = (near, still) => new THREE.ShaderMaterial({
    name: near ? 'millet, near' : 'millet, simple', side: THREE.DoubleSide, toneMapped: false, uniforms: { ...engine.U, ...own }, defines: { ...(near && { NEAR: 1 }), ...(still && { STILL: 1 }) },
    vertexShader: `attribute vec2 uv2x; attribute float aK; varying vec3 vC; varying vec3 vP; uniform sampler2D uTrail; uniform vec4 uField;
      #include <common>
      #include <packing>
      ${LIB} ${SKYLIGHT} ${GUST} ${LIGHT}
      void main() {
        vec3 o = instanceMatrix[3].xyz, p = (instanceMatrix * vec4(position, 1.)).xyz, n = normalize(mat3(instanceMatrix) * normal); float dice = fract(sin(dot(o.xz, vec2(12.98, 78.23))) * 43758.5), bends = aK * aK, t = uLit.z;
        float g = gust(o.xz); vec2 side = vec2(-uWindy.y, uWindy.x);
        // it leans with the gust and trembles in it, and never stands quite still
        vec2 off = uWindy.xy * (g * (.66 + .09 * sin(t * 7. + dice * 9.)) + .035 * sin(t * 1.3 + dice * 6.3 + o.x * .5)) + side * (.030 * sin(t * 1.7 + dice * 12.) + .05 * g * sin(t * 5.1 + dice * 20.));
        for (int i = 0; i < 4; i++) { vec2 d = o.xz - uParts[i].xy; float l = length(d); off += d / max(l, .05) * uParts[i].w * smoothstep(uParts[i].z, uParts[i].z * .30, l) * .95; }
        float down = 0.;
        #ifdef STILL
          off = vec2(0.);
        #else
          vec4 lay = texture2D(uTrail, (o.xz - uField.xy) / uField.zw); // where somebody walked: they rise one after the other
          down = lay.z * (1. - smoothstep(0., 1., (t - lay.w - ${STAYS_BENT.toFixed(1)} - dice * ${(RISES_IN - 6).toFixed(1)}) / 6.));
          off = mix(off, lay.xy * (1.02 + .16 * dice) + off * .12, down);
          float most = length(off); if (most > 1.2) off *= 1.2 / most;
        #endif
        off *= bends; p.xz += off; p.y -= dot(off, off) * .55; p.y = mix(p.y, o.y + (p.y - o.y) * .62, down * aK); n.xz += off * .5;
        vC = inTheSun(p, normalize(n), ripe(uv2x.x, fract(uv2x.y + dice), aK), smoothstep(.0, .92, aK), uv2x.x < .5 ? .55 : uv2x.x < 1.5 ? .15 : .30);
        #ifndef STILL
          vC *= mix(1., shine(o.xz), aK) * (1. - .22 * down);
        #endif
        vP = vec3(uv2x.x, position.y * 330., atan(normal.z, normal.x) * 6.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec3 vC, vP; void main() { vec3 c = vC;
      #ifdef NEAR // an ear is a thousand small grains
        if (vP.x > 1.5) { float g = sin(vP.y + 1.57 * floor(vP.z / 3.1416)) * sin(vP.z), fine = 1. - smoothstep(.5, 1.6, max(fwidth(vP.y), fwidth(vP.z))); c *= .92 + .34 * g * fine; }
      #endif
      gl_FragColor = vec4(c, 1.); }`,
  });
  // ---------- the plants ----------
  const R = rng(911), field = m => smooth(0, .55, m), kinds = [[], [], []], rim = [], thick = slow ? 2.3 : 3.6, cell = 1 / Math.sqrt(thick); // tufts on a square metre
  for (let x = x0; x < x1; x += cell) for (let z = z0; z < z1; z += cell) {
    const px = x + cell * (.1 + .8 * R()), pz = z + cell * (.1 + .8 * R()), deep = inside(px, pz), f = field(deep);
    if (R() > f) continue;
    (deep < RIM ? rim : kinds[R() * 3 | 0]).push([px, groundH(px, pz) - .02, pz, (.88 + .20 * R()) * (.80 + .20 * f), R() * 6.28]);
  }
  const near = plant(true), simple = plant(false), part = (shape, material) => ({ geometry: toGeometry(shape), material, cast: false, order: 1.5 });
  [...kinds, rim].forEach((list, k) => flocks.add(list, ([x, y, z, size, angle], position, turn, scale) => { position.set(x, y, z); turn.set(0, angle, 0); scale.setScalar(size); }, [part(makeTuftOf(k * 5 + 3, false), near)], [part(makeTuftOf(k * 5 + 3, true), simple)], { simplify: slow ? 5.5 : SIMPLE, vanish: list === rim ? STAYS : slow ? 20 : GONE, sort: true }));

  // ---------- from further on: one surface, as high as the ears ----------
  const step = 1.15, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), p = [], open = [], index = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * step, z = z0 + j * step, f = field(inside(x, z)); p.push(x, groundH(x, z) + (TALL * .90) * smooth(.05, .8, f) - .05, z); open.push(f); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i, r = q + nx + 1; if (Math.max(open[q], open[q + 1], open[r], open[r + 1]) > .05) index.push(q, r, q + 1, q + 1, r, r + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('open', new THREE.Float32BufferAttribute(open, 1));
  g.setIndex(index);
  const far = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'millet, far', side: THREE.DoubleSide, toneMapped: false, uniforms: { ...engine.U, ...own, uFrom: { value: slow ? 17 : GONE - 4 } },
    vertexShader: `attribute float open; varying vec3 vW; varying float vOpen, vG, vShine;
      #include <common>
      #include <packing>
      ${LIB} ${GUST}
      void main() { vec3 p = position; vG = gust(p.xz); vShine = shine(p.xz); p.y -= vG * .24 * open; p.y += .05 * open * sin(p.x * 2.3 + p.z * 1.7); vOpen = open; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec3 vW; varying float vOpen, vG, vShine; uniform float uFrom;
      #include <common>
      #include <packing>
      ${LIB} ${SKYLIGHT} ${LIGHT}
      void main() {
        float d = distance(vW.xz, cameraPosition.xz), comes = smoothstep(uFrom - 3., uFrom + 1., d); // it comes in dot by dot, behind the last plants
        if (vOpen < .30 || fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584)))) > comes) discard;
        vec4 a = nz(vW.xz * vec2(.33, .33)), b = nz(vW.xz * 1.9); float ears = smoothstep(.42, .72, b.r * .6 + b.g * .5), fine = smoothstep(60., 24., d), high = smoothstep(.05, .8, vOpen); high *= high; ears = mix(.4, ears, high); // its side: dark between the stalks, further down the darker
        vec3 c = mix(ripe(0., a.r, .8), ripe(2., b.b, 1.), .45 + .45 * ears) * (.70 + .5 * a.g) * (1. - .35 * fine * (1. - ears)); c = mix(ripe(1., .5, .5) * .55, c, high);
        gl_FragColor = vec4(inTheSun(vW, normalize(vec3((b.r - .5) * .9 - .3 * vG, 1., (b.g - .5) * .9)), c, mix(.22, .80 + .20 * ears, high), .30 * high) * mix(1., vShine, high), 1.);
      }`,
  }));
  far.frustumCulled = false;
  far.renderOrder = 4.7;
  return { far, trail, still: plant(true, true), parts: own.uParts.value, many: kinds.reduce((n, l) => n + l.length, rim.length), gust: (x, z) => gustAt(wind, x, z, engine.U.uLit.value.z) };
}

// Bits of straw that every gust carries along at its front: they are there before the wind is.
// around: [x, z], the place that they fly towards and a little past
export function makeStraws(engine, wind, around) {
  const many = engine.slow ? 90 : engine.phone ? 170 : 240, R = rng(77), p = [], index = [], way = [], N = 3;
  for (let i = 0; i <= N; i++) for (const e of [-1, 1]) p.push(e * .5 * Math.sin(Math.PI * (.2 + .7 * i / N)), Math.sin(i / N * 3) * .12, i / N - .5);
  for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  for (let i = 0; i < many; i++) way.push((R() * 2 - 1) * 24, R() ** 1.6 * 8 - .8, .75 + 1.9 * R() ** 1.5, R());
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('way', new THREE.InstancedBufferAttribute(new Float32Array(way), 4)); // metres aside, metres behind the front, height, dice
  g.setIndex(index);
  g.instanceCount = many;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'straws in the wind', side: THREE.DoubleSide, toneMapped: false, uniforms: { ...engine.U, uWindy: { value: new THREE.Vector4(...wind.dir, wind.long, wind.speed) }, uAround: { value: new THREE.Vector2(...around) } },
    vertexShader: `attribute vec4 way; varying vec3 vC; uniform vec2 uAround;
      #include <common>
      #include <packing>
      ${LIB} ${GUST}
      void main() {
        float t = uLit.z, d = way.w, from = uWindy.z - 6., x = mod(t * uWindy.w - way.y - dot(uAround, uWindy.xy) + from, uWindy.z) - from; vec2 aside = vec2(-uWindy.y, uWindy.x);
        vec3 c = vec3(0.); c.xz = uAround + uWindy.xy * x + aside * (way.x + .7 * sin(t * 1.1 + d * 40.)); c.y = way.z + .22 * sin(t * (1.6 + 2. * d) + d * 60.);
        float away = distance(c, cameraPosition), size = (.09 + .08 * fract(d * 7.)) * (1. + .05 * away) * smoothstep(.8, 3., away) * smoothstep(-from, 3. - from, x) * smoothstep(6., 2.5, x), a = t * (4. + 5. * fract(d * 13.)) + d * 50., b = d * 30. + t * 1.7;
        vec3 q = position * vec3(.30, 1., 1.) * size; q.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.yz; q.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * q.xz;
        vec3 w = c + q; float into = pow(max(0., dot(normalize(w - cameraPosition), uSunD)), 4.);
        vC = mix(vec3(.40, .22, .055), vec3(.72, .47, .15), fract(d * 5.)) * RECIPROCAL_PI * (uSkyC * .8 + uSunC * (.30 + .30 * sin(a) + .55 * into));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }',
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4.8;
  return mesh;
}
