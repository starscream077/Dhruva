// Listening. While he listens the picture grows dark and loses its colour, and every sound becomes a ripple of light at the place where
// it is made. One sees it through walls and trees, because sound does not mind them. He stands still while he listens.
//
//   const ears = createEars(ctx, root, { bands });          bands: [{ points: [[x, y, z], ...], high, colour }] what sounds all along, like a river: a soft band that stands up from there
//   ears.hear(x, y, z, 'step', loud);                       something is heard there, whether he listens or not; loud: 0 to 1
//   ears.listen(true);   ears.amount                        0 to 1: how far he is in it; the place darkens its picture with it (`light`)
//   ears.blind(true)                                        a cloth over his eyes: nothing is left to see, and he hears a little all the time
import * as THREE from 'three';
import { smooth } from './world.js';

const MOST = 64;                    // ripples at a time; the oldest gives way
const HEARS = .62;                  // how much he hears with the cloth over his eyes, without holding still for it
const SINKS = .5;                   // seconds until the picture has gone dark
export const DARK = .10;            // what is left of its brightness then
// What a sound looks like: colour, how far its ripple goes in metres, how many seconds it takes, how many rings, how thin they are, how jagged
const KINDS = {
  teeth: { colour: [.75, .88, 1.0], far: .42, lasts: .8, rings: 1, thin: 9, jag: .7 },   // small, quick and pale: nobody else sounds like that
  step: { colour: [1.0, .48, .13], far: .55, lasts: .9, rings: 1, thin: 5, jag: 0 },
  voice: { colour: [1.0, .70, .30], far: 1.5, lasts: 1.5, rings: 3, thin: 6, jag: 0 },
  beast: { colour: [1.0, .46, .12], far: 2.6, lasts: 2.6, rings: 3, thin: 5, jag: 0 },   // large and slow: a cow, an elephant
  bird: { colour: [.70, 1.0, .25], far: 1.0, lasts: .8, rings: 3, thin: 10, jag: 0 },
  work: { colour: [1.0, .70, .35], far: .8, lasts: 1.0, rings: 1, thin: 6, jag: 0 },
  fire: { colour: [1.0, .30, .05], far: .45, lasts: .7, rings: 1, thin: 3, jag: .35 },
  leaf: { colour: [.85, 1.0, .75], far: .35, lasts: .6, rings: 1, thin: 9, jag: 0 },       // something that falls through leaves
  gold: { colour: [1.0, .64, .08], far: 1.15, lasts: .9, rings: 2, thin: 6, jag: 0 },     // it falls, now
  thud: { colour: [1.0, .95, .80], far: 1.8, lasts: 1.3, rings: 2, thin: 7, jag: 0 },
  cold: { colour: [.35, .60, 1.0], far: 1.2, lasts: 1.1, rings: 2, thin: 7, jag: 1 },
};

export function createEars({ engine }, root, { bands = [] } = {}) {
  const { camera } = engine, time = { value: 0 }, amount = { value: 0 }, strong = { value: 0 }, // strong: the same, but brighter while the picture itself is black
    group = new THREE.Group();
  group.visible = false;
  root.add(group);

  // ---------- ripples ----------
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2), at = new Float32Array(MOST * 4).fill(-1e3), how = new Float32Array(MOST * 4), hue = new Float32Array(MOST * 4);
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  const attributes = [['aAt', at], ['aHow', how], ['aHue', hue]].map(([name, list]) => { const a = new THREE.InstancedBufferAttribute(list, 4); g.setAttribute(name, a); return a; }); // at: place, and when it began. how: far, lasts, rings, thin. hue: colour, jag
  g.instanceCount = MOST;
  const ripples = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'what he hears', transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uT: time, uOn: strong },
    vertexShader: `attribute vec4 aAt, aHow, aHue; uniform float uT; varying vec2 vP; varying float vAge, vFade; varying vec4 vHow, vHue;
      void main() { vP = position.xy; vHow = aHow; vHue = aHue; vAge = (uT - aAt.w) / aHow.y; vFade = 1.;
        vec4 v = viewMatrix * vec4(aAt.xyz, 1.); float d = length(v.xyz), far = max(aHow.x, d * .030); // far away it is never smaller than one can see
        vFade = 1. / (1. + d * .035); v.xy += position.xy * far;
        vec4 seen = projectionMatrix * v; // what sounds beside him or behind his back glimmers at the edge of the picture, on the side where it is
        vec4 c = viewMatrix * vec4(aAt.xyz, 1.); vec2 side = vec2(atan(c.x, -c.z), atan(c.y, length(c.xz))) / atan(1. / vec2(projectionMatrix[0][0], projectionMatrix[1][1])), beyond = abs(side);
        if (max(beyond.x, beyond.y) > 1.06) { seen = vec4(clamp(side, -1., 1.) + position.xy * .20 * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.), 0., 1.); vFade = .8 / (1. + d * .05); }
        gl_Position = vAge < 0. || vAge > 1. ? vec4(0., 0., 2., 1.) : seen; }`,
    fragmentShader: `uniform float uOn, uT; varying vec2 vP; varying float vAge, vFade; varying vec4 vHow, vHue;
      void main() { float r = length(vP), a = atan(vP.y, vP.x), jag = vHue.w * .10 * (abs(fract(a * 1.75) * 2. - 1.) - .5) * 2., sum = 0.;
        for (int i = 0; i < 3; i++) { if (float(i) >= vHow.z) break; float t = vAge * 1.45 - float(i) * .22; if (t < 0.) continue; float ring = (r + jag * t - sqrt(t) * .92) * vHow.w * 3.4; sum += exp(-ring * ring) * (1. - t * t) * (1. - float(i) * .22); }
        sum = sum * .8 + exp(-r * r * 160.) * pow(1. - vAge, 1.5) * 1.3; // a point where it comes from
        sum *= smoothstep(1., .86, r) * (1. - vAge * vAge) * uOn * vFade;
        if (sum < .002) discard; gl_FragColor = vec4(vHue.rgb * sum * 24., 1.); }` // so strong that the darkened picture knows it by its colour (`heard` in shaders.js),
  }), MOST);
  ripples.frustumCulled = false;
  ripples.renderOrder = 9;
  group.add(ripples);

  // ---------- what sounds all along ----------
  for (const { points, high = 1.6, colour = [.25, .55, 1.0] } of bands) {
    const p = [], uv = [], index = [];
    let along = 0;
    points.forEach(([x, y, z], i) => {
      if (i) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][2]);
      p.push(x, y - high * .25, z, x, y + high * .75, z);
      uv.push(along, -1, along, 1);
      if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    });
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    b.setIndex(index);
    const mesh = new THREE.Mesh(b, new THREE.ShaderMaterial({
      name: 'a long sound', side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uT: time, uOn: strong, uC: { value: new THREE.Color(...colour) } },
      vertexShader: 'varying vec2 v; varying float d; void main() { v = uv; vec4 p = viewMatrix * vec4(position, 1.); d = length(p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float uT, uOn; uniform vec3 uC; varying vec2 v; varying float d;
        void main() { float w = 0.; for (int i = 0; i < 3; i++) { float k = float(i); w += exp(-pow((v.y - .45 * (k - 1.) - .16 * sin(v.x * (.9 + .3 * k) - uT * (1.6 + .4 * k) + k * 2.)) * 6., 2.)) * (.6 + .4 * sin(v.x * 1.7 - uT * 2.6 + k)); }
          float s = (w * .5 + .08) * (1. - v.y * v.y) * uOn / (1. + d * .03); gl_FragColor = vec4(uC * s * 26., 1.); }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    group.add(mesh);
  }

  let next = 0, on = false, cloth = false, black = 0;
  const ears = {
    fades: SINKS, // seconds until the picture is back; longer where he has to do something with what he has heard
    get amount() { return amount.value; },
    get on() { return on; },
    listen(yes) { on = yes; },
    hear(x, y, z, kind = 'work', loud = 1) {
      const k = KINDS[kind] ?? KINDS.work, i = next;
      next = (next + 1) % MOST;
      at.set([x, y, z, time.value], i * 4);
      how.set([k.far * (.6 + .4 * loud), k.lasts, k.rings, k.thin], i * 4);
      hue.set([...k.colour.map(c => c * (.35 + .65 * loud)), k.jag], i * 4);
      for (const a of attributes) a.needsUpdate = true;
    },
    update(dt) {
      time.value += dt;
      const goal = on ? 1 : cloth ? HEARS : 0, was = amount.value, step = dt / (goal < was ? ears.fades : SINKS);
      amount.value = was < goal ? Math.min(goal, was + step) : Math.max(goal, was - step);
      black = Math.max(0, Math.min(1, black + (cloth ? dt : -dt) / .7));
      strong.value = amount.value / (1 - .94 * smooth(0, 1, black));
      group.visible = amount.value > 0;
    },
    blind(yes) { cloth = yes; },
    stop() { on = cloth = false; amount.value = black = 0; group.visible = false; at.fill(-1e3); attributes[0].needsUpdate = true; },
    // how bright the picture is now, 1 is as always
    get light() { return (1 - (1 - DARK) * smooth(0, 1, Math.max(amount.value, black))) * (1 - .94 * smooth(0, 1, black)); },
  };
  return ears;
}
