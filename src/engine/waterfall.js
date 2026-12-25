// A waterfall: three curved sheets of falling water, one behind another, and drops that jump up where it lands.
// The cloud of spray and the rainbow are not here: they are part of the mist (uSpray, see MIST in shaders.js).
import * as THREE from 'three';
import { LIB } from '../shaders.js';
import { rng } from '../world.js';

const GRAVITY = 9.8;

// lip: [x, y, z] the middle of the edge it falls from      half: half its width there      foot: height where it lands
// reach: metres that the front sheet lands away from the edge
export function makeWaterfall(engine, { lip, half, foot, reach }) {
  const group = new THREE.Group(), [X, Y, Z] = lip, high = Y - foot, lasts = Math.sqrt(2 * high / GRAVITY);
  const SHEETS = 3, ACROSS = 12, DOWN = 22, at = [], fall = [], index = [];
  for (let k = 0; k < SHEETS; k++) {
    const first = at.length / 3, out = reach * (.62 + .19 * k);
    for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ACROSS; i++) {
      const t = j / DOWN, u = i / ACROSS * 2 - 1, wide = half * (1 + .30 * t) * (1 + .05 * k); // t is time, so rows lie closer at the top
      at.push(X + u * wide + .10 * Math.sin(t * 5 + k * 2), Y - high * t * t + (j ? 0 : .04), Z + out * t + (1 - u * u) * .32 * (.35 + .65 * t) + (j ? 0 : -.5));
      fall.push(u, t, k);
    }
    for (let j = 0; j < DOWN; j++) for (let i = 0; i < ACROSS; i++) { const q = first + j * (ACROSS + 1) + i, r = q + ACROSS + 1; index.push(q, r, q + 1, q + 1, r, r + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('fall', new THREE.Float32BufferAttribute(fall, 3));
  g.setIndex(index);
  const premultiplied = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const sheets = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'waterfall', side: THREE.DoubleSide, ...premultiplied, uniforms: { ...engine.U, uLasts: { value: lasts } },
    vertexShader: `attribute vec3 fall; varying vec3 vW, vF; varying float vSun;
      #include <packing>
      ${LIB}
      void main() { // how much sun is there is averaged over half a metre: water in the air has no sharp shadows on it
        vW = position; vF = fall; vSun = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * 2.4; vSun += sunHard(position + uSunD * .3 + vec3(cos(a), sin(a) * 1.2, 0.) * (.2 + .06 * float(i))) * .125; }
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vW, vF; varying float vSun; uniform float uLasts;
      #include <packing>
      ${LIB}
      void main() {
        // Every bit of water left the edge some time ago. Patterns are fixed to that moment, so they speed up and grow longer as they fall, like real water.
        float u = vF.x, t = vF.y, k = vF.z, left = t * uLasts - uLit.z * (.92 + .06 * k);
        float clumps = nz(vec2(u * .16 + k * .37, left * .19 + k * .5)).r, bend = (clumps - .5) * .05;
        float strands = nz(vec2(u * .50 + k * .21 + bend, left * .13)).g, threads = nz(vec2(u * 1.5 + k * .43 + bend * 2., left * .24)).b;
        float fine = nz(vec2(u * 4.3 + k * .61 + bend * 5., left * .46)).a, rope = smoothstep(.30, .74, strands * .60 + threads * .46 - .03);  // ropes of water, and fine threads inside them
        float thick = clumps * .50 + strands * .62 + threads * .42 - .09 * k, torn = mix(.20, .62, smoothstep(.04, .85, t));   // whole at the edge, torn further down
        float body = smoothstep(torn, torn + .30, thick + (fine - .5) * .22 * t) * smoothstep(1., .58, abs(u) + (strands - .5) * .60 * t + .06 * k);    // with ragged sides
        float glass = smoothstep(.30, .03, t), alpha = body * mix(.60 + .35 * rope, .55, glass) * smoothstep(1., .97, t);
        if (alpha < .01) discard;
        float depth = .20 + .72 * rope + .55 * (fine - .5) * (.4 + .6 * t);                                                       // bright ropes, darker water between them
        vec3 white = vec3(.90, .94, .95) * (uSkyC * .42 + uSunC * vSun * .082) * max(depth, .08), clear = vec3(.10, .17, .14) * (uSkyC * .55 + uSunC * vSun * .05) + uSunC * vSun * .06 * pow(threads, 5.);
        gl_FragColor = vec4(mix(white, clear, glass * .75) * alpha, alpha);
      }`,
  }));
  sheets.frustumCulled = false;
  sheets.renderOrder = 4.4;
  group.add(sheets);

  // drops that jump out of the pond where the water lands, and fall back
  const random = rng(31), dice = [], drops = new THREE.BufferGeometry(), pixels = { value: 800 };
  for (let i = 0; i < 70; i++) dice.push(random(), random(), random());
  drops.setAttribute('position', new THREE.Float32BufferAttribute(dice, 3));
  const dots = new THREE.Points(drops, new THREE.ShaderMaterial({
    name: 'drops', ...premultiplied, uniforms: { ...engine.U, uPix: pixels, uFrom: { value: new THREE.Vector4(X, foot, Z + reach * .85, half) } },
    vertexShader: `varying float c; uniform vec4 uFrom; uniform float uPix;
      #include <packing>
      ${LIB}
      void main() {
        float life = uLit.z * (.9 + .5 * position.x) + position.y * 7., turn = floor(life), d = fract(position.z + turn * .618), a = fract(position.x + turn * .381) * 6.283; life = fract(life);
        float s = life * 1.15; vec3 p = uFrom.xyz + vec3((d * 2. - 1.) * uFrom.w * 1.25, 0., (position.y - .5) * .7) + vec3(cos(a) * .9, 2.2 + 2.6 * d, sin(a) * .5 + .7) * s; p.y -= 4.9 * s * s;
        vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPix * .017 * (.5 + d) / max(.4, -v.z), 1., 9.);
        c = step(uFrom.y - .05, p.y) * (.35 + .65 * sunHard(p));
      }`,
    fragmentShader: `varying float c; uniform vec3 uSunC, uSkyC; void main() { float r = length(gl_PointCoord - .5) * 2., a = c * smoothstep(1., .5, r) * .75; gl_FragColor = vec4(vec3(.9, .95, 1.) * (uSkyC * .4 + uSunC * .07) * a, a); }`,
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 4.5;
  group.add(dots);
  return { group, pixels };
}
