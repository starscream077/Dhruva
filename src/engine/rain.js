// Rain: streaks that fall around the camera, small splashes where they land, and drops that run from the edge of a roof.
// It takes its light from the same sky, lightning and lamps as everything else, so it turns gold in front of a lamp.
import * as THREE from 'three';
import { LIB } from '../shaders.js';
import { rng } from '../world.js';

const BOX = 11.5, HIGH = 7;      // metres: the piece of air around the camera that is filled with rain
const AHEAD = 3.6;             // most of it in front of him, where he looks
const SPEED = 9;               // metres a second
const MOST_ROOFS = 4;

const SHARED = /* glsl */`
uniform float uRain, uPix; uniform vec2 uMiddle; uniform vec4 uRoofs[${MOST_ROOFS}]; uniform float uRoofY[${MOST_ROOFS}];
#include <packing>
${LIB}
bool sheltered(vec3 p) { for (int i = 0; i < ${MOST_ROOFS}; i++) if (p.x > uRoofs[i].x && p.z > uRoofs[i].y && p.x < uRoofs[i].z && p.z < uRoofs[i].w && p.y < uRoofY[i]) return true; return false; }
// light on a drop of water: the sky, the moon or a flash behind it, the big lamp and the small ones
vec3 onDrop(vec3 p) {
  float po; bakeAt(p.xz, po); vec3 L = uLampP - p, d = normalize(p - cameraPosition);
  return uSkyC * 1.3 + uSunC * (.04 + .22 * pow(max(0., dot(d, uSunD)), 3.)) + LAMPC * (uLit.x * 1.1 / (dot(L, L) + 1.6) + uLit.y * po * 1.1 * exp(-abs(p.y - 1.) * .9)); }
`;
const SOFT = 'varying vec2 q; varying vec3 c; void main() { float a = max(0., 1. - abs(q.x)) * 4. * q.y * (1. - q.y); gl_FragColor = vec4(c * a, 1.); }';

// roofs: [x0, z0, x1, z1, height]: no rain below them
// eaves: [x, y, z, y where the drops land, how closely one follows the other: 0 now and then, 1 a steady run]
// ground(x, z, out): writes the height into out[0], and into out[1] what it is: 0 leaves, 1 stone, 2 water, -1 nothing to see
export function makeRain(engine, { roofs = [], eaves = [], ground }) {
  const { U, slow } = engine, random = rng(314), group = new THREE.Group();
  const rain = { value: 0 }, pixels = { value: 800 }, time = { value: 0 }, wind = { value: new THREE.Vector2(.6, .3) }, middle = { value: new THREE.Vector2() };
  const uniforms = {
    ...U, uRain: rain, uPix: pixels, uT: time, uWind: wind, uMiddle: middle,
    uRoofs: { value: Array.from({ length: MOST_ROOFS }, (_, i) => new THREE.Vector4(...(roofs[i]?.slice(0, 4) ?? [9e3, 9e3, 9e3, 9e3]))) },
    uRoofY: { value: Array.from({ length: MOST_ROOFS }, (_, i) => roofs[i]?.[4] ?? -99) },
  };
  const layer = (name, corners, index, lists, count, vertexShader, fragmentShader, order) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.setIndex(index);
    for (const [key, size, list] of lists) g.setAttribute(key, new THREE.InstancedBufferAttribute(list instanceof Float32Array ? list : new Float32Array(list), size));
    g.instanceCount = count;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms, vertexShader, fragmentShader }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };
  const QUAD = [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], TWO = [0, 1, 2, 1, 3, 2];
  // a thin card along `d` that is turned towards the eye, and never thinner than a dot of the picture
  const CARD = /* glsl */`
    vec4 card(vec3 p, vec3 d, float wide, float tall, vec2 k, out float thin) {
      vec3 e = p - cameraPosition; float far = length(e), least = far * .93 / uPix; thin = min(1., wide / least);
      return projectionMatrix * viewMatrix * vec4(p + normalize(cross(d, e)) * k.x * max(wide, least) - d * k.y * tall, 1.); }`;

  // ---------- streaks ----------
  const streaks = slow ? 650 : engine.phone ? 1150 : 1500, dice = [];
  for (let i = 0; i < streaks; i++) dice.push(random(), random(), random(), i / streaks);
  layer('rain', QUAD, TWO, [['s', 4, dice]], streaks, `attribute vec4 s; varying vec2 q; varying vec3 c; uniform float uT; uniform vec2 uWind;
    ${SHARED} ${CARD}
    void main() {
      q = position.xy; float quick = .8 + .4 * fract(s.w * 37.3), y = mod(s.y * ${HIGH.toFixed(1)} - uT * ${SPEED.toFixed(1)} * quick, ${HIGH.toFixed(1)}); vec2 slope = uWind / ${SPEED.toFixed(1)};
      vec3 p = vec3(0., cameraPosition.y - 3.0 + y, 0.); p.xz = mod(s.xz * ${BOX.toFixed(1)} - slope * y - uMiddle, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uMiddle;
      float a = smoothstep(.45, 1.5, length(p.xz - cameraPosition.xz)) * smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX / 2 - 1.6).toFixed(1)}, length(p.xz - uMiddle)), thin;
      if (s.w > uRain || sheltered(p)) { gl_Position = vec4(0., 0., 9., 1.); return; }
      gl_Position = card(p, normalize(vec3(slope.x, -1., slope.y)), .0024, .15 + .20 * fract(s.w * 91.7), position.xy, thin); c = onDrop(p) * a * thin * .62;
    }`, SOFT, 6.2);

  // ---------- from the edge of the roof ----------
  if (eaves.length) {
    const list = eaves.flatMap(([x, y, z, low, steady]) => [x, y, z, low, random(), steady]), n = eaves.length, at = new Float32Array(n * 4), more = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { at.set(list.slice(i * 6, i * 6 + 4), i * 4); more.set(list.slice(i * 6 + 4, i * 6 + 6), i * 2); }
    layer('eaves', QUAD, TWO, [['at', 4, at], ['more', 2, more]], n, `attribute vec4 at; attribute vec2 more; varying vec2 q; varying vec3 c; uniform float uT; uniform vec2 uWind;
      ${SHARED} ${CARD}
      void main() {
        q = position.xy; float drop = at.y - at.w, lasts = sqrt(drop / 4.9), every = mix(lasts * (1.25 + 1.6 * more.x), lasts, more.y) / max(.25, uRain), t = mod(uT + more.x * 7., every), k = min(t, lasts), y = at.y - 4.9 * k * k, v = 9.8 * k, thin;
        if (t > lasts || uRain < .02) { gl_Position = vec4(0., 0., 9., 1.); return; }
        vec3 p = vec3(at.x + uWind.x * .02 * k + .012 * sin(more.x * 50. + uT * 3.) * more.y, y, at.z + uWind.y * .02 * k);
        gl_Position = card(p, vec3(0., -1., 0.), .0042, .03 + v * mix(.022, .055, more.y), position.xy, thin); c = onDrop(p) * thin * (1. + .6 * more.y);
      }`, SOFT, 6.2);
  }

  // ---------- where they land ----------
  // Each splash is a flat ring that grows (on stone and water), and four small drops that jump up.
  const many = slow ? 34 : 70, at = new Float32Array(many * 4), kind = new Float32Array(many), born = new Float32Array(many), place = [0, 0];
  const splashes = layer('splashes', [-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], [0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6], [['at', 4, at], ['kind', 1, kind]], many,
    `attribute vec4 at; attribute float kind; varying vec3 q; varying vec3 c; varying float k; uniform float uT;
      ${SHARED}
      void main() {
        bool ring = gl_VertexID < 4; float age = clamp((uT - at.w) / (ring ? .42 : .20), 0., 1.); k = age; q = vec3(position.x, ring ? position.z : position.y, ring ? 0. : 1.);
        if (kind < 0. || age >= 1. || (ring && kind < .5)) { gl_Position = vec4(0., 0., 9., 1.); return; }
        vec3 p = at.xyz, r = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]); float size = .035 + .05 * fract(at.x * 17.3 + at.z * 31.7);
        p += ring ? vec3(position.x, 0., position.z) * size * (.3 + 1.5 * age) + vec3(0., .012, 0.) : normalize(r) * position.x * size * .6 + vec3(0., position.y * size * 1.1, 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); c = onDrop(at.xyz + vec3(0., .1, 0.)) * smoothstep(9., 4., distance(at.xyz, cameraPosition)) * (1. - age);
      }`,
    `varying vec3 q; varying vec3 c; varying float k; void main() { float a; if (q.z < .5) { float r = length(q.xy); a = smoothstep(.62, .86, r) * smoothstep(1., .88, r) * .55; } else { a = 0.; for (int i = 0; i < 4; i++) { float s = float(i) - 1.5, h = .35 + .5 * fract(s * 3.7); vec2 d = q.xy - vec2(s * (.16 + .5 * k), h * 2.6 * k * (1. - .75 * k)); a += smoothstep(.13, .0, length(d * vec2(1., .8))); } a *= .8; } gl_FragColor = vec4(c * a, 1.); }`, 6.1);
  const spots = splashes.geometry.attributes.at, kinds = splashes.geometry.attributes.kind;
  spots.setUsage(THREE.DynamicDrawUsage);
  kinds.setUsage(THREE.DynamicDrawUsage);

  const under = (x, z, y) => roofs.some(([x0, z0, x1, z1, top]) => x > x0 && z > z0 && x < x1 && z < z1 && y < top);
  return {
    group, pixels, wind: wind.value, under,
    amount: 0, // 0 dry, 1 a downpour
    // eye: the camera's position; yaw: where it looks. Splashes are only made where he can see them
    update(dt, eye, yaw) {
      const now = time.value += dt;
      rain.value = this.amount;
      middle.value.set(eye.x - Math.sin(yaw) * AHEAD, eye.z - Math.cos(yaw) * AHEAD);
      group.visible = this.amount > .01;
      if (!group.visible) return;
      let changed = false;
      for (let i = 0; i < many; i++) {
        if (now < born[i]) continue;
        const a = yaw + (Math.random() - .5) * 1.7, d = .9 + 6.5 * Math.random() ** .7, x = eye.x - Math.sin(a) * d, z = eye.z - Math.cos(a) * d;
        ground(x, z, place);
        const dry = Math.random() > this.amount * 1.3 || under(x, z, place[0] + .1);
        at[i * 4] = x; at[i * 4 + 1] = place[0]; at[i * 4 + 2] = z; at[i * 4 + 3] = now;
        kind[i] = dry ? -1 : place[1];
        born[i] = now + .22 + .35 * Math.random();
        changed = true;
      }
      if (changed) spots.needsUpdate = kinds.needsUpdate = true;
    },
  };
}
