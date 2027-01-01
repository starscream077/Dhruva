// The wall beside one of the doors: a few very faint dots of rice paste, and somebody who paints a star on one of them now and then.
// Nobody explains it and nothing points there. The places are the true ones (right ascension and declination), seen as on an autumn evening.
import * as THREE from 'three';
import * as W from './village.world.js';
import { LIB } from '../shaders.js';
import { SKYLIGHT } from '../engine/leaves.js';

const HOUSE = 0, MIDDLE = -2.17, TOP = 1.82, DEGREE = .034; // which house; on its front, in metres: the middle of the painting, its highest point, and a degree of the sky
const SKY = [[11.0622, 61.751], [11.0307, 56.3825], [11.8972, 53.6948], [12.2571, 57.0326], [12.9005, 55.9598], [13.3988, 54.9254], [13.7923, 49.3133], [2.5303, 89.2641]]; // hours, degrees; the last one is the small empty place
const HOUR = 24.25, SIZE = .062;                            // the hour of the sky; half the side of the square that one star is painted in
const PLINTH = .34;

const spots = SKY.map(([hours, high]) => { const a = (hours - HOUR) * Math.PI / 12, far = 90 - high; return [MIDDLE + (far * Math.sin(a) + 2.7) * DEGREE, TOP + (far * Math.cos(a) - .61) * DEGREE]; });
const house = W.HOUSES[HOUSE], at = W.place(house), FRONT = house[4] / 2;
export const BARE = { at: at(-2.27, PLINTH, FRONT), way: [Math.cos(house[2]), -Math.sin(house[2])], half: .67, from: .30, to: 1.90 }; // here no other painting is on the wall

export function createStarWall(engine) {
  const p = [], uv = [], n = [], index = [], seeds = [], s = Math.sin(house[2]), c = Math.cos(house[2]), lit = new THREE.BufferAttribute(new Float32Array(spots.length * 4), 1).setUsage(THREE.DynamicDrawUsage);
  spots.forEach(([x, y], k) => {
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { p.push(...at(x + u * SIZE, PLINTH + y + v * SIZE, FRONT + .036)); uv.push(u, v); n.push(s, 0, c); seeds.push(k); }
    index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 1)); g.setAttribute('lit', lit); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'stars on a wall', transparent: true, depthWrite: false, toneMapped: false, uniforms: engine.U, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'attribute float seed, lit; varying vec3 vW, vN; varying vec2 vU; varying float vSeed, vLit; void main() { vW = position; vN = normal; vU = uv; vSeed = seed; vLit = lit; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vW, vN; varying vec2 vU; varying float vSeed, vLit;
      #include <common>
      #include <packing>
      ${LIB} ${SKYLIGHT}
      void main() {
        float r = length(vU), t = atan(vU.y, vU.x) + vSeed * .37 + .1 * sin(vSeed * 9.), e = nz(vU * .11 + vSeed * .31).r - .5;
        float w = .30 + .62 * pow(abs(cos(t * 3.)), 2.6) * (.86 + .14 * sin(t * 2. + vSeed * 5.)), star = smoothstep(.05, -.05, r - w * min(1., vLit * 1.25) - e * .10) * step(.01, vLit); // six rays, painted with a finger
        float dot_ = smoothstep(.20, .11, r + e * .08) * .17 * step(vSeed, 6.5), a = max(star * (.86 + .5 * e), dot_);
        if (a < .01) discard; float po; vec4 b = bakeAt(vW.xz + vN.xz * 1.5, po); vec3 D = vec3(.94, .90, .80) * RECIPROCAL_PI;
        gl_FragColor = vec4(D * (uSkyC * skylight(vN) * pow(b.x, .72) * .85 + uSunC * (sunSoft(vW, vN) * max(0., dot(vN, uSunD)) + b.y * 1.6) + LAMPC * (uLit.x * b.w * 1.6 + lampsAt(vW, vN))), a * .96); }`,
  }));
  mesh.renderOrder = 3.1;
  mesh.frustumCulled = false;
  const shown = spots.map(() => 0), stands = (right, front) => { const [x, , z] = at(right, 0, FRONT + front); return [x, z]; };
  return {
    mesh, shown,
    spot: k => at(spots[k][0], PLINTH + spots[k][1], FRONT + .03), // where star k is, in the world
    before: k => stands(spots[k][0] + .10, .46),                   // where somebody stands who paints it
    way: [stands(MIDDLE + .2, W.VERANDA + .62), stands(MIDDLE + .15, W.VERANDA + .05)], // up to the veranda
    // how much of star k is painted: 0 only its faint dot, 1 all of it
    set(k, much) { shown[k] = much; for (let i = 0; i < 4; i++) lit.setX(k * 4 + i, much); lit.needsUpdate = true; },
  };
}

// The boy who paints them. Whenever a name has been learned he runs over, paints, and goes on with what he did. names: in the order of the stars
const WAY = [[-1.8, 9.9], [-3.6, 8.3], [-5.9, 6.2], [-6.7, 2.9]];  // from the threshing floor to that house, between the sheaves
const PAINTS = 2.6, RUNS = { fast: 1.5, how: 'skip' };
export function createPainter({ people, wall, names, knows, free }) {
  const boy = people.village_child, queue = [];
  let job = null;
  const star = name => names.indexOf(name);
  return {
    get busy() { return !!job; }, queue,
    wants(name) { queue.push(star(name)); },
    begin() { queue.length = 0; job = null; names.forEach((name, k) => wall.set(k, knows(name) ? 1 : 0)); wall.set(7, 0); },
    update(dt) {
      if (!job) {
        if (!queue.length || !free()) return;
        const k = queue.shift(), from = WAY.findIndex(([x, z]) => Math.hypot(x - boy.at.x, z - boy.at.z) < 2.2), away = WAY.slice(from < 0 ? 0 : from + 1);
        job = { k, time: 0, part: 'goes' };
        people.holds('village_child', true);
        boy.does('stand');
        boy.walk([...away, ...wall.way, wall.before(k)], () => { job.part = 'paints'; job.time = 0; }, RUNS);
        return;
      }
      if (job.part === 'paints') {
        const [x, y, z] = wall.spot(job.k);
        job.time += dt;
        boy.face(x, z);
        if (job.time > .5) boy.reaches(x + .010 * Math.sin(job.time * 9), y + .012 * Math.sin(job.time * 6.3), z);
        const much = Math.min(1, Math.max(0, job.time - 1.3) / PAINTS);
        if (much > wall.shown[job.k]) wall.set(job.k, much);
        if (job.time > PAINTS + 1.7) { job.part = 'looks'; job.time = 0; boy.reaches(); }
      } else if (job.part === 'looks' && (job.time += dt) > 1.0) {
        job.part = 'back';
        if (queue.length) { // there is more to paint already
          const k = queue.shift();
          job = { k, time: 0, part: 'goes' };
          boy.walk([wall.before(k)], () => { job.part = 'paints'; job.time = 0; }, { fast: .9 });
        } else boy.walk([...wall.way.slice().reverse(), ...WAY.slice(1).reverse()], () => { job = null; people.goesOn('village_child'); }, RUNS);
      }
    },
  };
}
