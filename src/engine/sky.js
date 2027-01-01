// Turns one photograph of a forest into the light that falls on everything, and into the far backdrop.
import * as THREE from 'three';
import { rng } from '../world.js';

// the photograph, unrolled around the player, with its bright spots made truly bright again
const FOREST = /* glsl */`
vec3 forest(vec2 u, sampler2D t) {
  vec3 c = texture2D(t, vec2(u.x + .4214, u.y)).rgb; c = pow(c, vec3(2.2)); c = min(c / max(vec3(1.) - c, .012), vec3(26.));
  float l = dot(c, vec3(.3, .6, .1)); return mix(vec3(l), c, .55);
}`;

// The same light in nine numbers for each colour ("spherical harmonics"): enough for leaves, and much quicker than reading a picture.
function lightInNumbers(photo, strength, out) {
  const W = 256, H = 128, canvas = document.createElement('canvas'), clamp = x => Math.min(1, Math.max(0, x)), soft = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  canvas.width = W;
  canvas.height = H;
  const c2 = canvas.getContext('2d', { willReadFrequently: true });
  c2.drawImage(photo.image, 0, 0, W, H);
  const dots = c2.getImageData(0, 0, W, H).data, basis = new Float32Array(9), c = [0, 0, 0], ABOVE = [.75, .90, 1.05], BELOW = [.10, .09, .05], TINT = [.97, 1, 1.02];
  for (const v of out) v.set(0, 0, 0);
  let all = 0;
  for (let j = 0; j < H; j++) {
    const v = 1 - (j + .5) / H, up = v * 2 - 1, height = (v - .5) * Math.PI, y = Math.sin(height), r = Math.cos(height);
    for (let i = 0; i < W; i++) {
      const at = ((i + .5) / W - .4214 - .5) * Math.PI * 2, x = r * Math.cos(at), z = r * Math.sin(at), k = (j * W + i) * 4;
      for (let e = 0; e < 3; e++) { const a = (dots[k + e] / 255) ** 2.2; c[e] = Math.min(26, a / Math.max(1 - a, .012)); }
      const grey = c[0] * .3 + c[1] * .6 + c[2] * .1;
      for (let e = 0; e < 3; e++) { // the same steps as in the shader below
        c[e] = grey + (c[e] - grey) * .55;
        c[e] += (ABOVE[e] - c[e]) * soft(up / .8) * .65;
        c[e] = (c[e] + (BELOW[e] - c[e]) * soft(up / -.4) * .8) * TINT[e];
      }
      basis.set([.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]);
      for (let b = 0; b < 9; b++) { const w = basis[b] * r; out[b].x += c[0] * w; out[b].y += c[1] * w; out[b].z += c[2] * w; }
      all += r;
    }
  }
  for (const v of out) v.multiplyScalar(4 * Math.PI / all * strength);
}

// Light from all around. Returns the picture that holds it, so that the place can free it on leaving.
export function lightFromPhoto(engine, photo, strength) {
  const { renderer, scene, paint, paintMaterial } = engine;
  lightInNumbers(photo, strength, engine.U.uSky.value);
  const wide = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping });
  const material = paintMaterial(`varying vec2 vU; uniform sampler2D t; ${FOREST}
    void main() {
      vec3 c = forest(vU, t); float up = vU.y * 2. - 1.;
      c = mix(c, vec3(.50, .60, .70) * 1.5, smoothstep(.0, .8, up) * .65); c = mix(c, vec3(.10, .09, .05), smoothstep(.0, -.4, up) * .8);
      gl_FragColor = vec4(c * vec3(.97, 1., 1.02), 1.);
    }`, { t: { value: photo } });
  paint(material, wide);
  wide.texture.mapping = THREE.EquirectangularReflectionMapping;

  const maker = new THREE.PMREMGenerator(renderer);
  const light = maker.fromEquirectangular(wide.texture);
  scene.environment = engine.U.uGloss.value = light.texture;
  scene.environmentIntensity = engine.U.uGlossy.value = strength;
  maker.dispose();
  material.dispose();
  wide.dispose();
  return light;
}

// What the backdrop looks like in direction d. The stream uses it too, so that it mirrors the same sky.
export const DOME = /* glsl */`
uniform sampler2D tSky; uniform vec3 uDomeTint, uDomeTop, uDomeSun;
vec3 domeAt(vec3 d, vec3 sun) {
  float a = atan(d.z, d.x) / 6.2831853; vec2 u = vec2(a + .5, asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5);
  vec3 c = textureGrad(tSky, vec2(u.x + .4214, u.y), vec2(.0065, 0.), vec2(0., .012)).rgb; // read softly, so it seems out of focus
  c = pow(c, vec3(2.2)); c = min(c / max(vec3(1.) - c, .012), vec3(12.));
  c = mix(vec3(dot(c, vec3(.33))), c, .45) * vec3(.85, .95, 1.05) * .55;
  return c * uDomeTint + uDomeTop * smoothstep(.05, .8, d.y) * .75 + uDomeSun * pow(max(0., dot(d, sun)), 5.) * 3.2;
}`;

// The backdrop: a ball that moves with the camera, so it always looks infinitely far away.
export function makeDome(engine, photo) {
  const { uSunD, uDomeTint, uDomeTop, uDomeSun } = engine.U;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 24), new THREE.ShaderMaterial({
    name: 'backdrop', side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { tSky: { value: photo }, uSunD, uDomeTint, uDomeTop, uDomeSun },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSunD; ${DOME}
      void main() { gl_FragColor = vec4(domeAt(normalize(vD), uSunD), 1.); }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 9;
  return dome;
}

// Stars, as far away as the backdrop. They turn around the point 27 degrees above the northern horizon, where the Pole Star stands.
export function makeStars(count) {
  const random = rng(27), at = [], look = [];
  for (let i = 0; i < count; i++) {
    let y = -.25 + 1.25 * random(), a = random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
    const milky = i % 2 === 1; // every second one belongs to the Milky Way: small, and close to one great circle
    if (milky) { const w = (random() + random() + random() - 1.5) * .20, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(1, w); at.push((c * .80 + w * .55) / l, (s * .88 - w * .20) / l, (c * -.60 + s * .47 + w * .80) / l); } else at.push(Math.cos(a) * r, y, Math.sin(a) * r);
    look.push(milky ? .05 + .13 * random() ** 2 : .12 + .88 * random() ** 5, random()); // a few bright ones, many faint ones; warm or cold
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('look', new THREE.Float32BufferAttribute(look, 2));
  const uniforms = { uShine: { value: 0 }, uTurn: { value: 0 }, uPix: { value: 800 }, uT: { value: 0 } };
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms,
    vertexShader: `attribute vec2 look; varying vec3 c; uniform float uTurn, uPix, uT, uShine;
      void main() {
        vec3 k = vec3(0., .45399, -.89101); float s = sin(uTurn), o = cos(uTurn);
        vec3 d = normalize(position); d = d * o + cross(k, d) * s + k * dot(k, d) * (1. - o);
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d * 60., 1.); gl_Position = p.xyww;
        float b = look.x * (.8 + .2 * sin(uT * (2. + 5. * look.y) + look.y * 80.)) * smoothstep(-.02, .22, d.y);
        gl_PointSize = max(1.6, uPix * (.0021 + .0032 * look.x)); c = mix(vec3(1., .82, .62), vec3(.70, .82, 1.), look.y) * b * uShine;
      }`,
    fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * pow(max(0., 1. - r), 1.6), 1.); }',
  }));
  stars.frustumCulled = false;
  stars.renderOrder = 9.5;
  return { dots: stars, shine: uniforms.uShine, turn: uniforms.uTurn, pixels: uniforms.uPix, time: uniforms.uT };
}

// The sky over open country by day, for places where no forest closes it off: haze of the fields at the horizon, blue above, a few long clouds.
// low, high: colours near the horizon and overhead      cloud: how much of the sky they cover, 0 to 1
export function makeOpenSky(engine, { low, high, cloud = .45 }) {
  const { uSunD, uDomeSun, uNoise, uLit } = engine.U;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 24), new THREE.ShaderMaterial({
    name: 'open sky', side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { uSunD, uDomeSun, uNoise, uLit, uLow: { value: new THREE.Color(...low) }, uHighC: { value: new THREE.Color(...high) }, uCloud: { value: cloud }, uCloudC: { value: 1 } }, // uCloudC: how bright the clouds are, much less at night
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSunD, uDomeSun, uLow, uHighC; uniform sampler2D uNoise; uniform vec4 uLit; uniform float uCloud, uCloudC;
      void main() {
        vec3 d = normalize(vD); float up = max(0., d.y), s = max(0., dot(d, uSunD)); vec3 c = mix(uLow, uHighC, 1. - exp(-up * 3.6));
        vec2 p = d.xz / (up + .16), w = vec2(uLit.z * .0011, 0.); // long bands, thin at their edges, brighter towards the sun
        float a = texture2D(uNoise, p * vec2(.045, .075) + w).r * .62 + texture2D(uNoise, p * vec2(.13, .21) + w * 1.7 + .3).g * .28 + texture2D(uNoise, p * .52 + w * 2.6).b * .13;
        float k = smoothstep(1. - uCloud * .62, 1.12 - uCloud * .42, a) * smoothstep(.02, .20, up);
        c = mix(c, mix(vec3(.86, .84, .84), vec3(1.25, 1.10, .90), .35 + .65 * s) * .95 * uCloudC, k * .72);
        c += uDomeSun * (pow(s, 7.) * .9 + pow(s, 90.) * 3.5 + smoothstep(.99955, .9998, s) * 26.);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 9;
  return sky;
}
