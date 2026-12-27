// A burning city around a courtyard: the sky full of smoke with one star in it, walls of smoke, the painted armies that fight in them,
// and clouds of steam. Nothing here hides the courtyard itself: one must see whom one is shooting at.
import * as THREE from 'three';
import { crowdGeometry, PUPPET } from '../crowd.js';
import { rng } from '../world.js';

const FAR_AWAY = 'vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * at, 1.); gl_Position = p.xyww;';

// inner, outer: metres from the middle to the two walls of smoke; squash: below 1 they are nearer in the north and south; fighters: a list for crowdGeometry (src/crowd.js)
export function makeSmoke(engine, { inner, outer, squash = 1, fighters, picture, star }) {
  const { U, slow } = engine, { uNoise } = U, group = new THREE.Group();
  const uT = { value: 0 }, uFire = { value: 1 }, uOpening = { value: 0 }, uPix = { value: 800 }, uStar = { value: new THREE.Vector3(...star).normalize() }, uBeat = { value: 0 };
  const uniforms = { uNoise, uT, uFire, uOpening, uStar, uPix, uBeat };
  const layer = (name, geometry, order, vertexShader, fragmentShader, more = {}) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, toneMapped: false, depthWrite: false, uniforms: { ...uniforms, ...more.uniforms }, vertexShader, fragmentShader, ...more.material }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };

  // ---------- the sky ----------
  layer('smoky sky', new THREE.SphereGeometry(70, 32, 20), 9, `varying vec3 vD; void main() { vD = position; vec3 at = position; ${FAR_AWAY} }`, /* glsl */`
    varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uStar; uniform float uT, uFire, uOpening;
    void main() {
      vec3 d = normalize(vD); float up = max(d.y, 0.); vec2 p = d.xz / (up + .22);
      float a = texture2D(uNoise, p * .11 + uT * vec2(.0035, .0016)).r, b = texture2D(uNoise, p * .31 - uT * vec2(.005, .002)).g, n = a * .65 + b * .35, low = exp(-up * 4.2);
      vec3 c = mix(vec3(.0060, .0066, .0110), vec3(.030, .024, .024), smoothstep(.35, .75, n)); // black sky behind, grey smoke in front
      c += vec3(.40, .105, .022) * low * (.35 + 1.1 * smoothstep(.30, .80, n)) * uFire * .55 + vec3(.060, .018, .006) * smoothstep(.45, .80, n) * uFire * (1. - low);
      vec2 g = vec2(d.x / max(.1, -d.z), d.y / max(.1, -d.z) - .40) * vec2(1.5, 1.9); c += vec3(.62, .145, .030) * exp(-dot(g, g) * 2.2) * step(d.z, 0.) * uOpening * (.30 + 1.1 * n); // light behind the one who stands there
      // the smoke leaves one hole, and in it stands the star
      vec3 q = d - uStar; float r = length(q), hole = smoothstep(.17, .03, r + .10 * (b - .5)); c = mix(c, vec3(.0050, .0066, .0125), hole * .85);
      c += vec3(.80, .90, 1.) * (9. * exp(-r * r * 90000.) + .22 * exp(-r / .010) + .020 * exp(-r / .05)) * (.9 + .1 * sin(uT * 2.3));
      gl_FragColor = vec4(c, 1.);
    }`, { material: { side: THREE.BackSide } });

  // ---------- the armies ----------
  const crowd = layer('armies', crowdGeometry(fighters), 4, `${PUPPET} varying float vFar; varying vec3 vAt; void main() { vec2 q = puppet(); float c = cos(place.w), s = sin(place.w); vec3 w = stands + vec3(q.x * c, q.y, -q.x * s); vFar = distance(w, cameraPosition); vAt = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, /* glsl */`
    varying vec2 vCard; varying float vShade, vFar; varying vec3 vAt; uniform sampler2D map, uNoise; uniform float uT, uFire;
    void main() {
      vec4 c = texture2D(map, vCard); if (c.a < .5) discard; vec3 al = pow(c.rgb, vec3(2.2));
      float flame = smoothstep(.62, .85, c.r) * smoothstep(.45, .25, c.b) * smoothstep(.98, .80, c.g), flicker = .75 + .5 * texture2D(uNoise, vec2(uT * .31, vAt.x * .02 + vAt.z * .03)).r, low = exp(-max(vAt.y, 0.) * .32);
      vec3 x = al * (vec3(.95, .46, .19) * flicker * uFire * (.35 + .65 * low) * .36 + vec3(.030, .036, .055)); x = mix(x, vec3(.010, .007, .007), vShade * (1. - flame)); x += al * flame * vec3(5., 2.4, 1.) * step(.01, vShade);
      gl_FragColor = vec4(x, 1.);
    }`, { uniforms: { map: { value: picture } }, material: { depthWrite: true, side: THREE.DoubleSide } });

  // ---------- two walls of smoke, one behind the armies and one before them ----------
  const wall = (radius, high, order, thick, grain) => {
    const g = new THREE.CylinderGeometry(radius, radius * 1.02, high, slow ? 28 : 44, 1, true).translate(0, high / 2 - .3, 0).scale(1, 1, squash);
    return layer('smoke', g, order, 'varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */`
      varying vec3 vP; varying vec2 vUv; uniform sampler2D uNoise; uniform float uT, uFire, uOpening, uThick;
      void main() {
        vec2 u = vec2(vUv.x * ${grain.toFixed(1)}, vP.y * .062); float a = texture2D(uNoise, u + vec2(uT * .004, -uT * .021)).r, b = texture2D(uNoise, u * 2.7 + vec2(-uT * .007, -uT * .046) + a * .12).g, n = a * .62 + b * .38;
        float body = smoothstep(.30, .72, n + uThick) * smoothstep(1., .55, vUv.y) * smoothstep(0., .04, vUv.y), glow = exp(-vP.y * .30) * smoothstep(.75, .35, b);
        // in the north it can open, so that one sees who stands there
        float north = smoothstep(9.5, 4., abs(vP.x)) * step(vP.z, 0.); body *= 1. - uOpening * north;
        vec3 c = mix(vec3(.013, .012, .014), vec3(.060, .050, .048), n) + vec3(.62, .19, .045) * glow * (.35 + .9 * a) * uFire * .55;
        gl_FragColor = vec4(c, body);
      }`, { uniforms: { uThick: { value: thick } }, material: { transparent: true, side: THREE.BackSide } });
  };
  wall(outer, 15, 10, .26, 9);
  const front = wall(inner, 6.5, 10.4, -.06, 7);
  if (slow) front.visible = false;

  // ---------- steam ----------
  const N = 22, chance = rng(83), seeds = [];
  for (let i = 0; i < N; i++) seeds.push(chance(), chance(), chance(), i / N);
  const sg = new THREE.InstancedBufferGeometry(), uFrom = { value: new THREE.Vector4(0, 0, 0, 1) }, uAge = { value: -1 }, uDark = { value: 0 };
  sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  sg.setIndex([0, 1, 2, 1, 3, 2]);
  sg.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  sg.instanceCount = N;
  const steam = layer('steam', sg, 10.6, /* glsl */`attribute vec4 s; uniform vec4 uFrom; uniform float uAge; varying vec2 v; varying float k, a;
    void main() { float life = clamp((uAge - s.w * 1.1) / (2.4 + 1.6 * s.x), 0., 1.), e = 1. - (1. - life) * (1. - life), t = s.y * 6.283; v = position.xy; k = s.z; a = step(.001, life) * smoothstep(0., .08, life) * pow(1. - life, 1.4);
      vec3 c = uFrom.xyz + vec3(cos(t), 0., sin(t)) * uFrom.w * (.25 + .9 * s.x) * (.3 + e) + vec3(0., uFrom.w * (.2 + 1.9 * e * (.5 + .5 * s.z)), 0.); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      gl_Position = projectionMatrix * viewMatrix * vec4(c + (r * v.x + u * v.y) * uFrom.w * (.35 + .75 * e), 1.); }`, /* glsl */`
    varying vec2 v; varying float k, a; uniform sampler2D uNoise; uniform float uT, uDark;
    void main() { float n = texture2D(uNoise, v * .17 + k * 5. - vec2(0., uT * .05)).r * .65 + texture2D(uNoise, v * .43 + k * 3. - vec2(0., uT * .09)).g * .4, q = smoothstep(1., .15, length(v)) * smoothstep(.28, .75, n) * a * .75; if (q < .004) discard;
      gl_FragColor = vec4(mix(mix(vec3(.20, .21, .24), vec3(.50, .51, .54), n), mix(vec3(.022, .018, .018), vec3(.10, .070, .055), n), uDark), q); }`, { uniforms: { uFrom, uAge, uDark }, material: { transparent: true } });
  steam.visible = false;

  return {
    group, pixels: uPix, time: uT, fire: uFire, opening: uOpening, crowd, beat: uBeat,
    // a cloud that bursts out of one place; dark: smoke or dust instead of steam
    burst(x, y, z, size, dark = 0) { uFrom.value.set(x, y, z, size); uAge.value = 0; uDark.value = dark; steam.visible = true; },
    calm() { steam.visible = false; uAge.value = -1; },
    update(dt) { if (steam.visible && (uAge.value += dt) > 5.2) steam.visible = false; },
  };
}

// ---------- a wall of river water that crosses the courtyard ----------
// It runs from `from` to `to` (both z) over the whole width; `at` is where its front is now.
export function makeSurge(engine, { wide, high = 3.7 }) {
  const { U } = engine, nx = 60, ny = 16, p = [], index = [], uAt = { value: 0 }, uX = { value: 0 }, uWay = { value: 1 }, uLow = { value: 0 }, uPower = { value: 0 }, uT = { value: 0 };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(i / nx - .5, j / ny, 0);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'surge', transparent: true, toneMapped: false, side: THREE.DoubleSide, uniforms: { uNoise: U.uNoise, uLit: U.uLit, uLampP: U.uLampP, uAt, uX, uWay, uLow, uPower, uT }, // uX: its middle; uWay: 1 it runs towards -z, -1 towards +z
    // along v: 0 is the trailing sheet far behind, .55 the back, .8 the crest, 1 the foot of the curl in front
    vertexShader: /* glsl */`uniform float uAt, uX, uWay, uLow, uPower, uT; uniform sampler2D uNoise; varying vec3 vW; varying vec2 vQ;
      void main() { float x = position.x * ${wide.toFixed(1)}, v = position.y, n = textureLod(uNoise, vec2(position.x * 1.3, uT * .13), 0.).r - .5, m = textureLod(uNoise, vec2(position.x * 4.1 + v * .3, uT * .4), 0.).g - .5;
        float H = ${high.toFixed(1)} * uPower * (1. + .35 * n - .55 * pow(abs(position.x) * 2., 4.)), z, y;
        if (v < .55) { float k = v / .55; z = 7.5 * (1. - k) + 1.6; y = H * (.06 + .55 * k * k * k); } else if (v < .80) { float k = (v - .55) / .25; z = 1.6 * (1. - k) - .35 * k; y = H * mix(.61, 1., sin(k * 1.5708)); } else { float k = (v - .80) / .20; z = -.35 - .75 * sin(k * 2.4) + .55 * k; y = H * (1. - k * k); }
        y += m * .30 * smoothstep(0., .5, v) * uPower; vW = vec3(x + uX, max(y, .02) + uLow, uAt + uWay * (z + 1.4 * n + m * .3)); vQ = vec2(x, v); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: /* glsl */`varying vec3 vW; varying vec2 vQ; uniform sampler2D uNoise; uniform float uT, uPower; uniform vec4 uLit; uniform vec3 uLampP;
      void main() { vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); vec3 V = normalize(cameraPosition - vW); if (dot(N, V) < 0.) N = -N; float a = texture2D(uNoise, vec2(vQ.x * .11, vQ.y * 1.6 - uT * .9)).r, b = texture2D(uNoise, vec2(vQ.x * .37, vQ.y * 4.2 - uT * 1.7)).g, c = texture2D(uNoise, vec2(vQ.x * .9, vQ.y * 9. - uT * 2.6)).b;
        N = normalize(N + vec3(a - .5, b - .5, c - .5) * .9); float rim = pow(1. - max(dot(N, V), 0.), 3.), foam = smoothstep(.50, .74, a * .35 + b * .35 + c * .30 + .34 * smoothstep(.62, .95, vQ.y) + .10 * smoothstep(.12, 0., vQ.y)); vec3 L = uLampP - vW; float d2 = dot(L, L); L /= sqrt(d2);
        vec3 x = mix(vec3(.006, .030, .036), vec3(.020, .085, .090), a) + vec3(.09, .12, .15) * rim + vec3(1., .55, .2) * uLit.x * (pow(max(dot(reflect(-L, N), V), 0.), 24.) * 1.4 + .02) / (4. + d2) ; x = mix(x, vec3(.34, .40, .43) + vec3(.25, .13, .05), foam * .85);
        gl_FragColor = vec4(x, mix(.86, .97, foam) * smoothstep(0., .10, vQ.y) * min(1., uPower * 2.)); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 10.2;
  mesh.visible = false;
  return { mesh, at: uAt, x: uX, way: uWay, low: uLow, power: uPower, time: uT };
}

// ---------- the ring of breath ----------
// It hangs before his eyes. `open` goes from 1, wide, to 0, when it meets the inner one.
export function makeRing(engine) {
  const uOpen = { value: 1 }, uStrength = { value: 0 }, uMet = { value: 0 }, mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    name: 'breath', transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { uNoise: engine.U.uNoise, uOpen, uStrength, uMet, uLit: engine.U.uLit },
    vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 q; uniform sampler2D uNoise; uniform float uOpen, uStrength, uMet; uniform vec4 uLit;
      void main() { float r = length(q), a = atan(q.y, q.x), n = texture2D(uNoise, vec2(a * .4775, uLit.z * .05)).r - .5, R = mix(.30, .93, uOpen), e = (r - R - .012 * n) / .020, f = (r - .30) / .010, near = 1. - smoothstep(0., .20, abs(uOpen));
        vec3 c = vec3(.45, .80, 1.) * (.95 * exp(-e * e) + .26 * exp(-abs(e) * .42)) + vec3(1., .86, .58) * (.45 + 1.4 * near) * (exp(-f * f) + .20 * exp(-abs(f) * .30)) + vec3(.5, .85, 1.) * uMet * exp(-r * r * 9.) * 1.2; gl_FragColor = vec4(c * uStrength * smoothstep(1., .96, r), 1.); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  mesh.visible = false;
  return { mesh, open: uOpen, strength: uStrength, met: uMet };
}
