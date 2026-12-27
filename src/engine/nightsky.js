// A clear night above a mountain top: stars that turn around the Pole Star and can leave trails, the Milky Way, the moon,
// snow peaks to the north, and a sea of cloud below. Everything is drawn around the eye, as if it were infinitely far away.
import * as THREE from 'three';
import { rng } from '../world.js';

const POLE = [0, .45399, -.89101];     // 27 degrees above the northern horizon
const SIDE = [1, 0, 0], UP = [0, .89101, .45399]; // right and up, as seen by somebody who looks at it
const mix3 = (...parts) => [0, 1, 2].map(i => parts.reduce((s, [k, v]) => s + k * v[i], 0));
const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
// The Milky Way stands to the right of the star and leans over it, 27 degrees away where it is closest.
const LEAN = .62, NEAREST = 27 * Math.PI / 180, towards = mix3([Math.cos(LEAN), SIDE], [Math.sin(LEAN), UP]);
const CLOSE = unit(mix3([Math.cos(NEAREST), POLE], [Math.sin(NEAREST), towards])), BAND = unit(mix3([-Math.sin(NEAREST), POLE], [Math.cos(NEAREST), towards]));
const ALONG = [BAND[1] * CLOSE[2] - BAND[2] * CLOSE[1], BAND[2] * CLOSE[0] - BAND[0] * CLOSE[2], BAND[0] * CLOSE[1] - BAND[1] * CLOSE[0]];
const vec = v => `vec3(${v.map(x => x.toFixed(5)).join(', ')})`;
const RAYS = 3.9;                      // how long the points of a bright star are, counted from its middle in halves of its width
const FAR_AWAY = 'vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * at, 1.); gl_Position = p.xyww;';

// light: { zenith, horizon, cloud } three colours that the place may change; peaks: a shape from buildPeaks() in hill.world.js
export function makeNightSky(engine, { peaks, count = 3500 }) {
  const { U, slow } = engine, { uNoise, uSunD, uSunC, uSkyC } = U, group = new THREE.Group(), color = () => ({ value: new THREE.Color() });
  const uTurn = { value: 0 }, uTrail = { value: 0 }, uShine = { value: 1 }, uMilky = { value: .5 }, uMoon = { value: 1 }, uPix = { value: 800 }, uT = { value: 0 };
  const uZenith = color(), uHorizon = color(), uCloud = color(), uPole = { value: 1 }, uRing = { value: new THREE.Vector4() }; // ring: radius in radians, strength, its widest radius, how closed it is
  const uniforms = { uNoise, uSunD, uSunC, uSkyC, uTurn, uTrail, uShine, uMilky, uMoon, uPix, uT, uZenith, uHorizon, uCloud, uPole, uRing };
  const layer = (name, geometry, order, vertexShader, fragmentShader, more = {}) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, depthWrite: false, toneMapped: false, uniforms, vertexShader, fragmentShader, ...more }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };
  const GLOW = { transparent: true, blending: THREE.AdditiveBlending };
  const TURNED = /* glsl */`uniform float uTurn; vec3 turned(vec3 d, float a) { vec3 k = ${vec(POLE)}; float s = sin(a), o = cos(a); return d * o + cross(k, d) * s + k * dot(k, d) * (1. - o); }`;

  // ---------- the sky itself, and the sea of cloud below the horizon ----------
  layer('night sky', new THREE.SphereGeometry(70, 48, 32), 9, `varying vec3 vD; void main() { vD = position; vec3 at = position; ${FAR_AWAY} }`, /* glsl */`
    varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uSunD, uSunC, uZenith, uHorizon, uCloud; uniform float uMilky, uMoon, uT;
    ${TURNED}
    vec4 nz(vec2 p) { return texture2D(uNoise, p); }
    vec4 far(vec2 p, vec2 dx, vec2 dy) { return textureGrad(uNoise, p, dx, dy); }
    float billows(vec2 p, vec2 dx, vec2 dy) { vec2 q = p + (far(p * .031, dx * .031, dy * .031).ba - .5) * 3.; float a = far(q * .047, dx * .047, dy * .047).r, b = far(q * .13 + .4, dx * .13, dy * .13).g, c = far(q * .37, dx * .37, dy * .37).b, d = far(q * .95 + .2, dx * .95, dy * .95).a; return smoothstep(.16, .88, a * .56 + b * .28 + c * .13 + d * .06); } // large heads with small ones on them
    void main() {
      vec3 d = normalize(vD); float up = max(d.y, 0.), toMoon = max(dot(d, uSunD), 0.);
      vec3 c = mix(uHorizon, uZenith, 1. - pow(1. - up, 3.2));
      c += uSunC * uMoon * (.004 * pow(toMoon, 6.) + .013 * pow(toMoon, 60.) + .22 * pow(toMoon, 1400.)); // light around the moon
      if (d.y > 0. && uMilky > 0.) {
        vec3 q = turned(d, -uTurn); float w = dot(q, ${vec(BAND)}), a = atan(dot(q, ${vec(ALONG)}), dot(q, ${vec(CLOSE)})) / 6.2831853;
        vec4 big = nz(vec2(a * 3., w * .9 + .3)), mid = nz(vec2(a * 9. + .2, w * 2.7)), fine = nz(vec2(a * 26., w * 8.));
        float width = .10 + .10 * big.r, body = exp(-w * w / (width * width)), clouds = .25 + 1.1 * big.g * big.g + .55 * (mid.r - .4) + .30 * (fine.g - .5);
        float rift = smoothstep(.055, .0, abs(w + .05 * (big.b - .5) + .035 * (mid.g - .5))) * smoothstep(.30, .62, mid.b * .6 + big.a * .55);
        float bright = body * max(clouds, 0.) * (1. - .80 * rift);
        c += uMilky * smoothstep(.0, .30, d.y) * bright * mix(vec3(.052, .066, .110), vec3(.120, .098, .088), exp(-w * w / .004) * big.r) * 1.7;
      }
      float disc = smoothstep(.99988, .99993, dot(d, uSunD));
      if (disc > 0.) { vec3 s = normalize(cross(uSunD, vec3(0., 1., 0.))), t = cross(s, uSunD); vec2 m = vec2(dot(d, s), dot(d, t)) * 60.; c = mix(c, vec3(1.25, 1.20, 1.05) * (2.6 - 1.5 * smoothstep(.45, .75, nz(m * .13 + .31).r * .7 + nz(m * .34).g * .4)), disc * min(1., uMoon)); }
      if (d.y < .02) { // the tops of the clouds, far below him
        // the eye goes down into them in small steps, so that near heads stand in front of far ones
        float down = max(-d.y, .006), k = 0., h = 0.; vec2 way = d.xz / down, p = way * 1.5 + uT * vec2(.012, .005), dx = dFdx(p), dy = dFdy(p); float wide = length(dx) + length(dy); if (wide > 2.) { dx *= 2. / wide; dy *= 2. / wide; }
        float off = length(way); vec2 back = way / max(1., off * .11) * .55 * exp(-off * .035); p -= back * .5; float last = 0., before = 0.;
        for (int i = 0; i < CLOUDS; i++) { k = float(i) / float(CLOUDS); h = billows(p + back * k, dx, dy); if (h > 1. - k) break; before = 1. - k - h; last = k; }
        k = mix(last, k, before / max(.001, before + h - 1. + k)); h = billows(p + back * k, dx, dy); // the exact place between the last two steps
        p += back * k; vec2 m = normalize(uSunD.xz) * .55; float lee = billows(p + m, dx, dy) * .5 + billows(p + m * 2.6, dx, dy) * .5;
        float lit = clamp(.42 + (h - lee) * 1.7, 0., 1.2), hazy = exp(-down * 8.);
        vec3 sea = uCloud * (.20 + .46 * h) + uCloud * vec3(1.05, 1.03, .98) * lit * (.22 + .62 * h); sea = mix(sea, uCloud * .74, hazy * .94);
        c = mix(c, sea, smoothstep(.012, -.010, d.y));
      }
      gl_FragColor = vec4(c, 1.);
    }`, { side: THREE.BackSide, defines: { CLOUDS: slow ? 5 : 9 } });

  // ---------- the peaks ----------
  // They keep their own depth among themselves, squeezed into the last sliver before infinity.
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(peaks.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(peaks.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(peaks.uv, 2));
  g.setIndex(peaks.i);
  const mountains = layer('peaks', g, 8.5, /* glsl */`varying vec3 vN, vP; varying float vA;
    void main() { vN = normal; vP = position; vA = uv.x; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 40., 1.); float far = (length(position.xz) - 1.) / .55; gl_Position = vec4(p.xy, p.w * mix(.99990, .99998, far), p.w); }`, /* glsl */`
    varying vec3 vN, vP; varying float vA; uniform sampler2D uNoise; uniform vec3 uSunD, uSunC, uSkyC, uHorizon, uCloud;
    void main() {
      vec4 a = texture2D(uNoise, vP.xz * 1.7 + vP.y * 2.1), b = texture2D(uNoise, vec2(vA * 9., vP.y * 26.)); vec3 N = normalize(vN + vec3(a.r - .5, 0., a.g - .5) * .55 + vec3(b.g - .5, 0., b.b - .5) * .35);
      float snow = smoothstep(.20, .42, N.y + .34 * (b.r - .5) + smoothstep(.02, .20, vP.y) * .16), sun = smoothstep(-.02, .30, dot(N, uSunD)) * max(dot(N, uSunD), 0.);
      vec3 al = mix(vec3(.085, .088, .100), vec3(.78, .82, .90), snow); vec3 c = al * (uSunC * sun * .34 + uSkyC * (.26 + .30 * N.y));
      float haze = exp(-max(vP.y + .018 * (a.b - .5), 0.) * 24.) * .98 + .08; c = mix(c, mix(uCloud * .74, uHorizon, smoothstep(.0, .05, vP.y)), clamp(haze, 0., 1.)); gl_FragColor = vec4(c, 1.);
    }`, { depthWrite: true, side: THREE.DoubleSide });

  // ---------- stars ----------
  // Every star is a short ribbon along its circle around the pole. While the sky stands still it is as short as it is wide: a dot.
  const random = rng(27), stars = slow ? Math.round(count * .55) : count, S = slow ? 7 : 12, at = [], look = [], corners = [], index = [];
  const pole = new THREE.Vector3(...POLE), v = new THREE.Vector3();
  while (at.length < stars * 3) {
    const kind = random();
    if (kind < .30) { const a = random() * Math.PI * 2, w = (random() + random() + random() - 1.5) * .22; v.set(...mix3([Math.cos(a), CLOSE], [Math.sin(a), ALONG], [w, BAND])).normalize(); } // three of ten belong to the Milky Way
    else if (kind < .45) { const a = random() * Math.PI * 2, r = Math.acos(1 - random() * .30); v.set(...mix3([Math.cos(r), POLE], [Math.sin(r) * Math.cos(a), SIDE], [Math.sin(r) * Math.sin(a), UP])); }   // more of them around the pole, for the circles
    else { // the rest lie evenly all around, also below the horizon: the sky turns, and what is down there now stands beside the moon later
      const y = 1 - 2 * random(), a = random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
      v.set(Math.cos(a) * r, y, Math.sin(a) * r);
      if (v.dot(pole) < -.89) continue; // so close to the other pole that they never rise
    }
    const near = v.angleTo(pole);
    if (near < .060) continue;             // he stands alone
    at.push(v.x, v.y, v.z);
    look.push((kind < .30 ? .035 + .12 * random() ** 2.5 : kind < .45 ? .05 + .90 * random() ** 7 : .055 + .90 * random() ** 7.5) * (near < .20 ? .6 : 1), random());
  }
  for (let j = 0; j <= S; j++) corners.push(j / S, -1, 0, j / S, 1, 0);
  for (let j = 0; j < S; j++) { const q = j * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  const sg = new THREE.InstancedBufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  sg.setIndex(index);
  sg.setAttribute('star', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
  sg.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(look), 2));
  sg.instanceCount = stars;
  layer('stars', sg, 9.5, /* glsl */`attribute vec3 star; attribute vec2 look; varying vec2 q; varying vec3 c; varying float vL, vRays; uniform float uTrail, uPix, uT, uShine;
    ${TURNED}
    void main() {
      vec3 k = ${vec(POLE)}, d0 = normalize(star), d0t = turned(d0, uTurn); float wide = max(1.75, uPix * (.0019 + .0026 * look.x)) * .93 / uPix, out2 = length(cross(k, d0)), arc = uTrail * (.75 + .5 * look.y), l = arc * out2 / wide; // its length, counted in half widths
      float t = position.x, x = mix(-1., l + 1., t), a = uTurn - x * wide / max(out2, .02); vec3 d = turned(d0, a), side = normalize(cross(d, cross(k, d)));
      vec3 at = d + side * position.y * wide; q = vec2(x, position.y); vL = l;
      // While the sky stands still a bright star has four fine points, upright for whoever looks at it. They need room: the card gets larger.
      vRays = smoothstep(.16, .55, look.x) * (1. - smoothstep(0., .04, uTrail));
      if (vRays > 0.) { q = vec2(t * 2. - 1., position.y) * ${RAYS.toFixed(1)}; vec3 rise = normalize(vec3(0., 1., 0.) - d0t * d0t.y); at = d0t + (cross(d0t, rise) * q.x + rise * q.y) * wide; }
      ${FAR_AWAY}
      float b = look.x * (1. + .28 * sin(uT * (2. + 5. * look.y) + look.y * 80.) * (1. - min(1., uTrail * 3.))) * smoothstep(-.01, .20, d.y); c = mix(vec3(1., .82, .62), vec3(.70, .82, 1.), look.y) * b * uShine / (1. + .10 * min(l, 14.));
    }`, `varying vec2 q; varying vec3 c; varying float vL, vRays; void main() {
      if (vRays > 0.) { vec2 s = abs(q); float core = pow(max(0., 1. - length(q)), mix(1.4, 2.6, vRays)) * mix(1., 1.5, vRays), rays = exp(-s.y * 5.2) * pow(max(0., 1. - s.x / ${RAYS.toFixed(1)}), 2.2) + exp(-s.x * 5.2) * pow(max(0., 1. - s.y / ${RAYS.toFixed(1)}), 2.2); gl_FragColor = vec4(c * (core + .22 * rays * vRays), 1.); return; }
      float x = q.x < 0. ? q.x : max(0., q.x - vL), r = length(vec2(x, q.y)), tail = vL > 1. ? 1. - .75 * clamp(q.x / vL, 0., 1.) : 1.; gl_FragColor = vec4(c * tail * pow(max(0., 1. - r), 1.4), 1.); }`, { ...GLOW, side: THREE.DoubleSide });

  // ---------- the star that does not move, and the ring of breath around it ----------
  layer('the star', new THREE.PlaneGeometry(2, 2), 9.6, /* glsl */`varying vec2 q; void main() { q = position.xy; vec3 at = ${vec(POLE)} + (${vec(SIDE)} * position.x + ${vec(UP)} * position.y) * .30; ${FAR_AWAY} }`, /* glsl */`
    varying vec2 q; uniform float uPole, uPix, uT, uShine; uniform vec4 uRing; uniform sampler2D uNoise;
    void main() {
      vec2 p = q * .30; float r = length(p), dot1 = max(.0016, 1.5 * .93 / uPix), beat = 1. + .10 * sin(uT * 2.3) * sin(uT * 1.1);
      vec3 c = vec3(.86, .93, 1.) * uPole * beat * (22. * exp(-r * r / (dot1 * dot1)) + uPole * (.42 * exp(-r / .0055) + .030 * exp(-r / .035) * uPole));
      vec2 s = abs(p); c += vec3(.80, .90, 1.) * uPole * uPole * .30 * (exp(-s.x / .0011) * exp(-s.y / .014) + exp(-s.y / .0011) * exp(-s.x / .014)); // the faint cross that an eye makes of a bright point
      if (uRing.y > 0.) {
        float a = atan(p.y, p.x), n = texture2D(uNoise, vec2(a * .4775, uT * .05)).r - .5, e = (r - uRing.x - .0022 * n) / mix(.0062, .0040, uRing.w), rim = exp(-e * e), within = smoothstep(uRing.x, uRing.x * .35, r);
        c += vec3(1., .86, .58) * uRing.y * (.95 * rim + .30 * exp(-abs(e) * .42) + .050 * (1. - within) * step(r, uRing.x)) + vec3(.75, .85, 1.) * uRing.y * .07 * exp(-pow((r - uRing.z) / .0022, 2.)); // and, very faint, how far it opens
      }
      gl_FragColor = vec4(c * smoothstep(.30, .26, r), 1.);
    }`, { ...GLOW, side: THREE.DoubleSide });

  return {
    group, pole, zenith: uZenith.value, horizon: uHorizon.value, cloud: uCloud.value, ring: uRing.value, mountains,
    turn: uTurn, trail: uTrail, shine: uShine, milky: uMilky, moon: uMoon, star: uPole, pixels: uPix, time: uT,
  };
}
