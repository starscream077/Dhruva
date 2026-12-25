// A stream: clear over the pebbles at its edges, dark in the middle, with ripples that slide along with the flow,
// a mirror of the sky, sparkle where the sun or the fire reaches it, and foam at the banks and around rocks.
import * as THREE from 'three';
import { LIB } from '../shaders.js';
import { DOME } from './sky.js';

const MOST_ROCKS = 10;

// Ripples that tile without a seam: the slope of the water in red and green, its height in blue.
function makeRipples() {
  const n = 256, high = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
  // waves whose lengths fit the tile a whole number of times
  const waves = [];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399, k = 2 + (i * 7 % 23) * .9, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k * .7);
    if (x || y) waves.push([x, y, i * 1.7, 1 / Math.hypot(x, y) ** 1.15]);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let h = 0;
    for (const [a, b, start, strength] of waves) h += strength * Math.sin((a * x + b * y) / n * Math.PI * 2 + start);
    high[y * n + x] = h;
  }
  const at = (x, y) => high[(y + n) % n * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    data[i] = 128 + 330 * (at(x - 1, y) - at(x + 1, y));
    data[i + 1] = 128 + 330 * (at(x, y - 1) - at(x, y + 1));
    data[i + 2] = Math.max(0, Math.min(255, 128 + 42 * at(x, y)));
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// shape: a ribbon with its `flow` list (see buildStream in places/camp.world.js). photo: the picture of the backdrop.
// rocks: [x, z, radius] of what stands in the water. deep: the colour of deep water.
export function makeWater(engine, shape, photo, rocks, deep = [.030, .040, .020]) {
  const g = new THREE.BufferGeometry(), ripples = makeRipples();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape.p, 3));
  g.setAttribute('flow', new THREE.Float32BufferAttribute(shape.flow, 4));
  g.setIndex(shape.i);
  const list = Array.from({ length: MOST_ROCKS }, (_, i) => new THREE.Vector3(...(rocks[i] ?? [0, 0, -99])));

  const material = new THREE.ShaderMaterial({
    name: 'water', transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // colour is already multiplied by its strength
    uniforms: { ...engine.U, tSky: { value: photo }, tRipple: { value: ripples }, uRocks: { value: list }, uDeep: { value: new THREE.Color(...deep) } },
    vertexShader: `attribute vec4 flow; varying vec3 vW; varying vec4 vF;
      void main() { vW = position; vF = flow; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vW; varying vec4 vF; uniform sampler2D tRipple; uniform vec3 uDeep, uRocks[${MOST_ROCKS}];
      #include <packing>
      ${LIB}
      ${DOME}
      void main() {
        float t = uLit.z, depth = vF.x, speed = vF.w; vec2 p = vec2(vF.z, vF.y);
        // Two layers of ripples slide with the flow. Speeds differ across the stream, so each layer starts again now and then, faded by the other.
        float a = fract(t * .22), b = fract(t * .22 + .5), mixAB = abs(a * 2. - 1.); vec2 go = vec2(0., -speed * .9 / .22);
        vec3 r1 = texture2D(tRipple, (p + go * a) * vec2(.42, .30)).xyz, r2 = texture2D(tRipple, (p + go * b) * vec2(.42, .30) + .37).xyz, r = mix(r1, r2, mixAB);
        vec3 s1 = texture2D(tRipple, (p + go * a * 1.25) * vec2(1.7, 1.05) + .2).xyz, s2 = texture2D(tRipple, (p + go * b * 1.25) * vec2(1.7, 1.05) + .7).xyz; r = r * .72 + mix(s1, s2, mixAB) * .28;
        vec2 n = (r.xy - .5) * 2.;

        // rings of broken water around the rocks
        float ring = 0.; for (int i = 0; i < ${MOST_ROCKS}; i++) { vec2 d = vW.xz - uRocks[i].xy; float l = length(d) - uRocks[i].z; ring = max(ring, smoothstep(.24, .02, l + .10 * n.x)); n += d / max(.1, length(d)) * smoothstep(.35, 0., abs(l)) * .35 * sin(l * 38. - t * 5.); }

        if (uFall.w > 0.) { // under a waterfall the water boils, and rings run outwards
          vec2 d = vW.xz - uFall.xy; float l = length(d * vec2(.8, 1.1)); ring = max(ring, 1.5 * smoothstep(uFall.z, uFall.z * .25, l + (r.z - .5) * 1.6)); n += d / max(.2, l) * sin(l * 5.5 - t * 7. + n.x * 2.) * .32 * smoothstep(uFall.z * 2.6, uFall.z * .6, l);
        }

        vec3 V = cameraPosition - vW; float far = length(V); V /= far;
        float calm = 1. / (1. + far * .045); vec3 N = normalize(vec3(n.x * .26 * calm, 1., n.y * .26 * calm)); // far ripples flatten, or they would flicker
        float po; vec4 bk = bakeAt(vW.xz, po); float open = smoothstep(.02, .7, pow(bk.x, .72));
        float facing = max(dot(N, V), 0.), F = .02 + .98 * pow(1. - facing, 5.);

        vec3 R = reflect(-V, N); R.y = abs(R.y);
        // low rays meet the dark trees of the other bank, high ones the open sky between the crowns
        float round = atan(R.z, R.x), tree = nz(vec2(round * 1.9, R.y * .35)).r * .6 + nz(vec2(round * 5.3, R.y * 1.1)).g * .4, gap = smoothstep(.30, .62, R.y * 1.15 + (tree - .5) * 1.1);
        vec3 mirror = mix(vec3(.050, .058, .030) * uSkyC + domeAt(R, uSunD) * .10, domeAt(R, uSunD), gap) * (.45 + .55 * open);
        if (uFall.w > 0. && R.z < -.02) { // the waterfall in the mirror
          vec3 hit = vW + R * ((uFall.y - .4 - vW.z) / R.z); float seen = smoothstep(1.75, 1.05, abs(hit.x - uFall.x) + .25 * n.x) * smoothstep(uFall.w, uFall.w - 1., hit.y); mirror = mix(mirror, vec3(.80, .86, .90) * (uSkyC * .40 + uSunC * .055), seen * .85); }
        float shade = sunDappled(vW), glint = pow(max(dot(R, uSunD), 0.), 900. * calm + 60.) * (.6 + 40. * calm * calm);
        vec3 L = uLampP - vW; float d2 = dot(L, L); vec3 l = L / sqrt(d2);
        vec3 light = mirror * F + uSunC * shade * glint * .055 * (.15 + F) * 6. + LAMPC * uLit.x * bk.z / (d2 + 2.) * pow(max(dot(R, l), 0.), 70.) * 1.6;

        // the water itself: the deeper, the darker and greener
        float murk = 1. - exp(-max(depth, 0.) * 4.2), body = clamp(murk * (1.2 - .35 * facing), 0., .93);
        vec3 inside = uDeep * (uSkyC * bk.x * 1.6 + uSunC * (shade * .10 + bk.y * .5)) + vec3(.03, .035, .018) * LAMPC * uLit.x * bk.z / (d2 + 1.);
        vec3 c = light + inside * body; float cover = F + (1. - F) * body;

        // foam at the banks and around rocks
        float edge = .55 * smoothstep(.05, .0, depth) * smoothstep(-.03, .0, depth);
        float froth = smoothstep(.55, .85, r.z * .65 + .55 * max(edge * .75, ring) + .12 * (speed - .9));
        c = mix(c, vec3(.75, .74, .68) * (uSkyC * bk.x * .34 + uSunC * shade * .09 + LAMPC * uLit.x * bk.z * .10 / (d2 + .5)), froth * .75); cover = mix(cover, 1., froth * .75);
        float rim = smoothstep(-.005, .03, depth); gl_FragColor = vec4(c, cover) * rim;
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, ripples };
}
