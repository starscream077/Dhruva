// Small glowing things: flames, a campfire, dust in the sunbeams, fireflies, and the firefly that marks what can be used.
import * as THREE from 'three';
import { LIB } from '../shaders.js';
import { rng } from '../world.js';

// spots: a list of [[x, y, z], size]. `burning[i]` from 0 to about 1.5 says how strongly each one burns.
export function makeFlames(spots) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap(([p, s]) => [...p, s])), 4));
  const on = new THREE.InstancedBufferAttribute(new Float32Array(spots.length), 1);
  g.setAttribute('on', on);
  g.instanceCount = spots.length;

  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uLean: { value: new THREE.Vector2() } },
    vertexShader: `attribute vec4 at; attribute float on; uniform vec2 uLean; varying vec2 v; varying float s, o;
      void main() {
        v = vec2(position.x * 2., position.y); s = at.x * 7. + at.z * 3.; o = on;
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 p = at.xyz + (r * position.x * 1.15 + vec3(0., 1., 0.) * (position.y - .12) * 1.35 * (.3 + .7 * on)) * at.w; p.xz += uLean * position.y * position.y * at.w; p.y -= length(uLean) * .45 * position.y * at.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec2 v; varying float s, o; uniform float uT;
      void main() {
        float y = v.y, w = sin(uT * 9. + s * 5. - y * 4.) * .5 + sin(uT * 15.7 + s * 3. - y * 7.) * .3;
        float x = v.x + w * .16 * y * y;
        float b = .44 * sqrt(max(0., y * 1.06)) * pow(max(0., 1. - y), .72) * 2.1;
        float f = smoothstep(b, b * .25, abs(x)) * smoothstep(.0, .12, y), core = smoothstep(b * .7, 0., abs(x)) * smoothstep(.75, .2, y);
        vec3 c = mix(vec3(1., .26, .03), vec3(1., .74, .32), core) * f * (5. + 26. * core); c += vec3(.05, .12, .5) * smoothstep(.16, .02, y) * f * 2.;
        gl_FragColor = vec4(c * o, 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const places = g.attributes.at;
  return {
    mesh, burning: on.array, time: mesh.material.uniforms.uT, lean: mesh.material.uniforms.uLean.value, // lean: where the wind pushes them, x and z
    changed() { on.needsUpdate = true; },
    move(i, x, y, z, size) { places.setXYZW(i, x, y, z, size); places.needsUpdate = true; },
  };
}

// Real tongues of fire on several places at once, each a few flames thick: fire bowls, or somebody who burns.
// spots: a list of [[x, y, z], width, height]. `burning[i]` from 0 to 1 says how strongly each one burns.
export function makeBlaze(engine, spots, tongues = 3) {
  const n = spots.length * tongues, g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4), how = new Float32Array(n * 4), random = rng(71);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  const places = new THREE.InstancedBufferAttribute(at, 4).setUsage(THREE.DynamicDrawUsage), looks = new THREE.InstancedBufferAttribute(how, 4);
  g.setAttribute('at', places);
  g.setAttribute('how', looks);
  g.instanceCount = n;
  const uWind = { value: new THREE.Vector2() }, uTime = { value: 0 }, burning = new Float32Array(spots.length).fill(1);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'blaze', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { uNoise: engine.U.uNoise, uWind, uTime },
    vertexShader: `attribute vec4 at, how; varying vec2 v; varying float k, on; uniform vec2 uWind;
      void main() { v = position.xy; k = how.z * 17.; on = at.w; vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])), p = at.xyz + r * position.x * how.x * (.6 + .4 * on) + vec3(uWind.x * position.y * position.y, position.y * how.y * (.35 + .65 * on), uWind.y * position.y * position.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 v; varying float k, on; uniform sampler2D uNoise; uniform float uTime;
      void main() {
        float t = uTime, y = v.y, a = texture2D(uNoise, vec2(v.x * .10 + k, y * .16 - t * .34 + k)).r, b = texture2D(uNoise, vec2(v.x * .26 + k * 2., y * .34 - t * .72)).g;
        float x = v.x + (a - .5) * 1.5 * y, wide = pow(max(0., 1. - y), .75) * sqrt(y * 1.4 + .12) * .92;
        float f = wide - abs(x) + (b - .5) * 1.15 * y, body = smoothstep(.0, .34, f) * smoothstep(0., .10, y) * smoothstep(1., .78, y), core = smoothstep(.18, .62, f) * smoothstep(.95, .25, y);
        gl_FragColor = vec4(mix(vec3(1., .20, .02) * 2.2, vec3(1., .58, .18) * 9., core) * body * on, 1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const dice = Array.from({ length: n }, () => [random() - .5, random() - .5, random(), .7 + .6 * random()]);
  const blaze = {
    mesh, burning, time: uTime, wind: uWind.value,
    move(i, x, y, z, size = 1) { const w = spots[i][1] * size, h = spots[i][2] * size; for (let k = 0; k < tongues; k++) { const q = i * tongues + k, d = dice[q]; places.setXYZW(q, x + d[0] * w * .9, y, z + d[1] * w * .9, Math.min(1, burning[i] * d[3] * 1.2)); looks.setXYZW(q, w * (.55 + .4 * d[2]), h * d[3], d[2], 0); } },
    changed() { places.needsUpdate = looks.needsUpdate = true; },
  };
  spots.forEach(([p], i) => blaze.move(i, ...p));
  return blaze;
}

// A campfire. `burn`, `smoke` and `coals` are strengths from 0 to 1; the fire on the wood, the smoke above it, the glow underneath.
//   at: [x, y, z] on the ground in the middle of the fire      size: 1 is a fire to cook on
export function makeFire(engine, at, size = 1) {
  const group = new THREE.Group(), { uNoise, uSkyC, uLit } = engine.U;
  const burn = { value: 0 }, smoke = { value: 0 }, coals = { value: 0 }, wind = { value: 0 }, pixels = { value: 800 }, uAt = { value: new THREE.Vector3(...at) }, uSize = { value: size };
  const uniforms = { uSize, uNoise, uSkyC, uLit, uBurn: burn, uSmoke: smoke, uCoals: coals, uWind: wind, uPix: pixels, uAt };
  const square = [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0];
  const cards = (list, size, vertexShader, fragmentShader, more) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(square, 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(list), size));
    g.instanceCount = list.length / size;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms, vertexShader, fragmentShader, ...more }));
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  // tongues of flame: x, z, width, height
  const flames = cards([0, 0, .30, .86, -.13, .07, .20, .58, .14, .03, .19, .62, .02, -.12, .21, .50, -.02, .14, .17, .40], 4,
    `attribute vec4 s; varying vec2 v; varying float k; uniform vec3 uAt; uniform float uBurn, uWind, uSize;
      void main() {
        v = position.xy; k = s.x * 17. + s.y * 31. + 3.; vec3 r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
        float tall = s.w * (.25 + .75 * uBurn); vec3 p = uAt + (vec3(s.x, .03, s.y) * (.5 + .5 * uBurn) + r * position.x * s.z * (.5 + .5 * uBurn) + vec3(uWind * position.y * position.y * .3, position.y * tall, 0.)) * uSize;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    `varying vec2 v; varying float k; uniform sampler2D uNoise; uniform vec4 uLit; uniform float uBurn;
      void main() {
        float t = uLit.z, y = v.y, a = texture2D(uNoise, vec2(v.x * .10 + k, y * .16 - t * .34 + k)).r, b = texture2D(uNoise, vec2(v.x * .26 + k * 2., y * .34 - t * .72)).g;
        float x = v.x + (a - .5) * 1.5 * y, wide = pow(max(0., 1. - y), .75) * sqrt(y * 1.4 + .12) * .92;
        float f = wide - abs(x) + (b - .5) * 1.15 * y, body = smoothstep(.0, .34, f) * smoothstep(0., .06, y) * smoothstep(1., .78, y), core = smoothstep(.18, .62, f) * smoothstep(.95, .25, y);
        gl_FragColor = vec4(mix(vec3(1., .20, .02) * 2.6, vec3(1., .62, .20) * 15., core) * body * min(1., uBurn * 1.6), 1.);
      }`, { blending: THREE.AdditiveBlending });
  flames.renderOrder = 5;

  // smoke: puffs that rise, widen and thin out. s: where in its life each one starts, and its own dice
  const puffs = cards(Array.from({ length: 9 }, (_, i) => [i / 9, i * .618 % 1]).flat(), 2,
    `attribute vec2 s; varying vec2 v; varying float k, life; uniform vec3 uAt; uniform vec4 uLit; uniform float uWind, uSize;
      void main() {
        v = vec2(position.x, position.y * 2. - 1.); k = s.y; life = fract(uLit.z * .15 + s.x); float big = .10 + .62 * life;
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 c = uAt + vec3((.25 + uWind) * life * life + .12 * sin(life * 7. + k * 20.), .10 + 2.5 * life, .10 * cos(life * 6. + k * 30.) - .2 * life);
        gl_Position = projectionMatrix * viewMatrix * vec4(uAt + (c - uAt + (r * v.x + u * v.y) * big) * uSize, 1.);
      }`,
    `varying vec2 v; varying float k, life; uniform sampler2D uNoise; uniform vec3 uSkyC; uniform vec4 uLit; uniform float uSmoke;
      void main() {
        float n = texture2D(uNoise, v * .16 + k * 7. - vec2(0., uLit.z * .03)).r * .7 + texture2D(uNoise, v * .37 + k * 3.).g * .4;
        float a = smoothstep(1., .2, length(v)) * smoothstep(.28, .85, n) * smoothstep(0., .10, life) * pow(1. - life, 1.3) * uSmoke * .55;
        vec3 c = uSkyC * vec3(.42, .43, .45) + vec3(1., .45, .16) * uLit.x * .035 * exp(-life * 4.); gl_FragColor = vec4(c, a);
      }`, {});
  puffs.renderOrder = 6;

  // glowing coals, flat on the ground
  const bed = new THREE.Mesh(new THREE.CircleGeometry(.40 * size, 20).rotateX(-Math.PI / 2).translate(at[0], at[1] + .035, at[2]), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p; uniform sampler2D uNoise; uniform vec3 uAt; uniform vec4 uLit; uniform float uCoals, uSize;
      void main() {
        vec2 q = (p.xz - uAt.xz) / uSize; float r = length(q) / .40, n = texture2D(uNoise, q * 1.3 + .4).r, m = texture2D(uNoise, q * 3.1 - uLit.z * .02).g;
        float hot = smoothstep(.42, .75, n * .6 + m * .5 - r * .25) * uCoals * (.8 + .2 * sin(uLit.z * 2.3 + n * 20.)), ash = smoothstep(1., .55, r + (n - .5) * .5);
        gl_FragColor = vec4(vec3(.016, .014, .012) + vec3(1., .22, .03) * hot * 7., ash * .92);
      }`,
  }));
  bed.renderOrder = 3.6;
  bed.frustumCulled = false;
  group.add(bed);

  // embers that fly up
  const random = rng(9), seeds = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < 26; i++) seeds.push(random(), random(), random());
  g.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const embers = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: `varying vec3 c; uniform vec3 uAt; uniform vec4 uLit; uniform float uBurn, uPix, uWind, uSize;
      void main() {
        float life = fract(uLit.z * (.22 + .25 * position.x) + position.y), a = position.z * 40.;
        vec3 p = uAt + vec3((position.x - .5) * .35 + .22 * sin(life * 6. + a) * life + uWind * life, .15 + 2.1 * life * (.5 + position.z), (position.y - .5) * .35 + .22 * cos(life * 5. + a) * life) * uSize;
        vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPix * .009 / max(.3, -v.z), 1.2, 7.);
        c = vec3(1., .38, .08) * 9. * uBurn * (1. - life) * step(.35, fract(position.z * 7. + floor(uLit.z * (.22 + .25 * position.x) + position.y) * .37));
      }`,
    fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * max(0., 1. - r), 1.); }',
  }));
  embers.frustumCulled = false;
  embers.renderOrder = 7;
  group.add(embers);

  return {
    group, burn, smoke, coals, wind, pixels,
    // what does not burn is not drawn; `all` draws it anyway, so that the graphics card can get ready for it
    show(all) {
      flames.visible = embers.visible = all || burn.value > .01;
      puffs.visible = all || smoke.value > .01;
      bed.visible = all || coals.value > .01;
    },
  };
}

// Dust that shows where the sunbeams are. One in seven is a firefly, awake only when the small lamps burn (uLit.y).
// box: middle x, half its width, height, z from, z length
export function makeMotes(engine, count, { x, half, height, z, length }) {
  const random = rng(77), at = [], seed = [];
  for (let i = 0; i < count; i++) {
    at.push(x - half + 2 * half * random(), .1 + height * random() * random(), z + length * random());
    seed.push(random());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('s', new THREE.Float32BufferAttribute(seed, 1));

  const dots = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...engine.U, uPix: { value: 800 }, uSpan: { value: new THREE.Vector2(half - x, 2 * half) } },
    vertexShader: `attribute float s; varying vec3 c; uniform float uPix; uniform vec2 uSpan;
      #include <packing>
      ${LIB}
      void main() {
        vec3 p = position; float t = uLit.z;
        p += vec3(sin(t * .23 + s * 40.), sin(t * .31 + s * 70.) * .5, cos(t * .19 + s * 55.)) * .7;
        p.x = mod(p.x + t * .05 + uSpan.x, uSpan.y) - uSpan.x; // drifts on the breeze and comes back on the other side
        vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float d = -v.z;
        if (s > .86) { // firefly
          float k = pow(max(0., sin(t * (.8 + s) + s * 90.)), 6.) * uLit.y; c = vec3(.75, 1., .25) * k * 5.; gl_PointSize = clamp(uPix * .020 / d, 1.5, 12.);
        } else {
          float h = pow(max(0., dot(normalize(p - cameraPosition), uSunD)), 3.);
          c = uSunC * sunHard(p) * (.02 + .16 * h) + LAMPC * uLit.x * .012 / (.4 + dot(p - uLampP, p - uLampP) * .25); gl_PointSize = clamp(uPix * .0052 / d, 1., 5.);
        }
        c *= smoothstep(.25, .9, d);
      }`,
    fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * pow(max(0., 1. - r), 2.), 1.); }',
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 6;
  return { dots, pixels: dots.material.uniforms.uPix, thin(yes) { g.setDrawRange(0, yes ? count >> 1 : Infinity); } };
}

// One firefly that flies to the thing the player can use and hovers there. No arrow, no outline.
export function makeMarker(engine) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const glow = { value: 0 }, pixels = { value: 800 };
  const dot = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uGlow: glow, uPix: pixels },
    vertexShader: 'uniform float uPix; void main() { vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPix * .055 / max(.3, -v.z), uPix * .020, 40.); }',
    fragmentShader: `uniform float uGlow;
      void main() { float r = length(gl_PointCoord - .5) * 2., k = max(0., 1. - r); gl_FragColor = vec4((vec3(.75, 1., .25) * pow(k, 3.) * 2.5 + vec3(1., 1., .7) * smoothstep(.78, .95, k) * 9.) * uGlow, 1.); }`,
  }));
  dot.frustumCulled = false;
  dot.renderOrder = 7;
  dot.visible = false;
  let time = 0;

  return {
    dot, pixels,
    // thing: { mark: [x, y, z] } or null
    update(dt, thing) {
      time += dt;
      const wanted = thing ? .65 + .35 * Math.sin(time * 3.1) : 0;
      glow.value += (wanted - glow.value) * (1 - Math.exp(-dt * 5));
      dot.visible = glow.value > .01;
      if (!thing) return;
      const [x, y, z] = thing.mark, p = dot.position, ease = 1 - Math.exp(-dt * 3);
      const tx = x + .10 * Math.sin(time * 1.3), ty = y + .06 * Math.sin(time * 2.1), tz = z + .10 * Math.cos(time * 1.1);
      if (glow.value < .05) p.set(tx + .8, ty + .5, tz + .8); // arrives from a little way off
      else p.set(p.x + (tx - p.x) * ease, p.y + (ty - p.y) * ease, p.z + (tz - p.z) * ease);
    },
    dispose() { g.dispose(); dot.material.dispose(); },
  };
}

// A short jet of water drops that flies in an arc from one point to another: out of a trunk, or out of a pot.
export function makeJet(engine, count = 170) {
  const random = rng(63), dice = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < count; i++) dice.push(random(), random(), random());
  g.setAttribute('position', new THREE.Float32BufferAttribute(dice, 3));
  const age = { value: 0 }, lasts = { value: 1 }, from = { value: new THREE.Vector3() }, to = { value: new THREE.Vector3() }, shape = { value: new THREE.Vector4(.4, .1, .05, 1) }, pixels = { value: 800 };
  const dots = new THREE.Points(g, new THREE.ShaderMaterial({
    name: 'jet', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uSunC: engine.U.uSunC, uSkyC: engine.U.uSkyC, uAge: age, uLasts: lasts, uFrom: from, uTo: to, uShape: shape, uPix: pixels },
    vertexShader: `uniform float uAge, uLasts, uPix; uniform vec3 uFrom, uTo; uniform vec4 uShape; varying float a; // uShape: seconds in the air, height of the arc, how far it spreads, size
      void main() {
        float start = position.x * uLasts, life = (uAge - start) / (uShape.x * (.8 + .4 * position.y)), k = clamp(life, 0., 1.), t = fract(position.z * 17.3);
        vec3 aside = (vec3(position.y, t, position.z) - .5) * 2. * uShape.z * (.12 + .88 * k), p = mix(uFrom, uTo, k) + aside; p.y += 4. * k * (1. - k) * uShape.y;
        vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPix * .020 * uShape.w * (.4 + t) / max(.25, -v.z), 1.2, 26.); a = step(0., life) * step(life, 1.) * (1. - .5 * k);
      }`,
    fragmentShader: `varying float a; uniform vec3 uSunC, uSkyC; void main() { float r = length(gl_PointCoord - .5) * 2., k = a * smoothstep(1., .35, r) * .62; if (k < .01) discard; gl_FragColor = vec4(vec3(.84, .92, .96) * (uSkyC * .42 + uSunC * .06) * k, k); }`,
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 6.5;
  dots.visible = false;
  return {
    dots, pixels, from: from.value, to: to.value, // both may still move while it flies
    // seconds: how long water comes out; air: how long each drop flies; arc, spread: metres; size: 1 is usual
    start({ seconds = .7, air = .4, arc = .3, spread = .12, size = 1 } = {}) { age.value = 0; lasts.value = seconds; shape.value.set(air, arc, spread, size); dots.visible = true; },
    stop() { dots.visible = false; },
    update(dt) { if (dots.visible && (age.value += dt) > lasts.value + shape.value.x * 1.3) dots.visible = false; },
  };
}

// Fireflies that belong to somebody: they gather around a point, follow it in a loose swarm, and light the leaves a little.
export function makeSwarm(engine, count = 9) {
  const random = rng(118), dice = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < count; i++) dice.push(random(), random(), i / count);
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('dice', new THREE.Float32BufferAttribute(dice, 3));
  const glow = { value: 0 }, pixels = { value: 800 }, at = g.attributes.position, speed = new Float32Array(count * 3), middle = new THREE.Vector3();
  const dots = new THREE.Points(g, new THREE.ShaderMaterial({
    name: 'swarm', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: glow, uPix: pixels, uLit: engine.U.uLit },
    vertexShader: `attribute vec3 dice; uniform float uPix, uGlow; uniform vec4 uLit; varying float a;
      void main() { vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; a = clamp(uGlow * 1.6 - dice.z * .6, 0., 1.) * (.62 + .38 * sin(uLit.z * (1.6 + dice.x) + dice.y * 40.)); gl_PointSize = clamp(uPix * .062 * (.7 + .5 * dice.x) / max(.4, -v.z), 3., 46.); }`,
    fragmentShader: `varying float a; void main() { float r = length(gl_PointCoord - .5) * 2., k = max(0., 1. - r); gl_FragColor = vec4((vec3(.72, 1., .24) * pow(k, 3.) * 2.6 + vec3(1., 1., .72) * smoothstep(.76, .95, k) * 11.) * a, 1.); }`,
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 7;
  dots.visible = false;
  let time = 0, wanted = 0, wide = 1, slow = 1;
  return {
    dots, pixels, middle,
    // they settle in the grass: further apart, lower, and slower
    settle(much) { wide = 1 + 2.6 * much; slow = 1 - .72 * much; },
    get glow() { return glow.value; },
    // they come out of this place, one after another
    gather(x, y, z) { for (let i = 0; i < count; i++) at.setXYZ(i, x + (dice[i * 3] - .5) * 2.4, y - .5 * dice[i * 3 + 1], z + (dice[i * 3 + 2] - .5) * 2.4); speed.fill(0); middle.set(x, y, z); wanted = 1; dots.visible = true; },
    leave() { wanted = 0; },
    gone() { wide = slow = 1; wanted = glow.value = 0; dots.visible = false; },
    // to: the point to swarm around
    update(dt, x, y, z) {
      if (!dots.visible) return;
      time += dt;
      glow.value += (wanted - glow.value) * (1 - Math.exp(-dt * 1.1));
      if (!wanted && glow.value < .02) { dots.visible = false; return; }
      const ease = 1 - Math.exp(-dt * 1.3), calm = Math.exp(-dt * 2.2);
      middle.set(middle.x + (x - middle.x) * ease, middle.y + (y - middle.y) * ease, middle.z + (z - middle.z) * ease);
      for (let i = 0; i < count; i++) {
        const a = dice[i * 3] * 6.28 + time * slow * (.5 + .5 * dice[i * 3 + 1]), r = (.28 + .42 * dice[i * 3 + 2]) * wide, k = i * 3;
        const wx = middle.x + Math.cos(a) * r, wy = middle.y + .26 / wide * Math.sin(time * 1.3 * slow + i * 2.1), wz = middle.z + Math.sin(a * 1.2 + i) * r;
        speed[k] = speed[k] * calm + (wx - at.getX(i)) * dt * 5;
        speed[k + 1] = speed[k + 1] * calm + (wy - at.getY(i)) * dt * 5;
        speed[k + 2] = speed[k + 2] * calm + (wz - at.getZ(i)) * dt * 5;
        at.setXYZ(i, at.getX(i) + speed[k] * dt, at.getY(i) + speed[k + 1] * dt, at.getZ(i) + speed[k + 2] * dt);
      }
      at.needsUpdate = true;
    },
  };
}
