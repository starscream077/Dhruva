// The painted scroll. It unrolls by lamplight, its figures move like shadow puppets, and its torn end becomes the forest.
// There are three scrolls. What happens on each is written in scroll.score.js, scroll.war.js and scroll.last.js, at whose top one finds
// what such a book may contain. The layers are made by "npm run scroll", the armies by "npm run armies".
import * as THREE from 'three';
import { PANEL, LAYERS } from './scroll.layers.js';
import { crowdGeometry, PUPPET, CROWD } from './crowd.js';
import { LINES } from './lines.js';
import { voicesOf } from './story.js';

const PX = 1 / PANEL.h, WIDE = PANEL.w * PX;   // a panel is 1 high
const SKIP_AFTER = 3;                          // seconds before the player may skip
const RUSH = .9;                               // seconds that the last picture still takes when it is skipped
const ROLL = .068;                             // thickness of the rolled-up cloth
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

// One oil lamp lights everything. Cloth is never quite flat, so the light moves over it.
const LAMP = /* glsl */`
uniform vec3 uLamp; uniform float uGlow, uNow; uniform vec2 uOpen; varying vec2 vUv; varying vec3 vP, vN;
float wave(vec2 p) { return .020 * sin(p.x * 2.1 + .4) + .011 * sin(p.x * 4.7 + p.y * 1.7) + .008 * sin(p.y * 5. + p.x * 1.3); }
vec3 light(vec3 c) {
  vec3 L = uLamp - vP; float d2 = dot(L, L), k = max(0., dot(normalize(vN), L / sqrt(d2))) / (1. + d2 * d2 * .62);
  return c * (vec3(1., .77, .50) * k * 2.35 + vec3(.040, .034, .036)) * uGlow;
}
vec4 finish(vec3 x, float a) { x = 1. - exp(-x * 1.35); return vec4(pow(x, vec3(1. / 2.2)), a); }
float underRolls() { return mix(.22, 1., smoothstep(0., .17, vP.x - uOpen.x) * smoothstep(0., .17, uOpen.y - vP.x)); }
`;
const FLAT = LAMP + /* glsl */`
void main() {
  vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); float z = wave(w.xy), e = .01;
  vN = vec3((z - wave(w.xy + vec2(e, 0.))) / e, (z - wave(w.xy + vec2(0., e))) / e, 1.); w.z += z; vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export function createScroll({ engine, sound, hud, say, calm }, book) {
  const { SCORE, FIRST_WORD, TRAVEL, SOUNDS, DRUM = [], OPENS = 4.2, INK = false, OPEN = INK, ROLLS_UP = 0 } = book, LAST = SCORE.length - 1;
  const { renderer, U } = engine;
  const shared = { uLamp: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uNow: { value: 0 }, uOpen: { value: new THREE.Vector2() }, uNoise: U.uNoise };
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 30);
  const pose = { x: 0, y: 0, turn: 0, size: [1, 1] };
  const tan = Math.tan(15 * Math.PI / 180);

  // when each panel slides in, speaks and leaves
  let end = 0;
  const parts = SCORE.map((part, i) => {
    const from = i ? end : 0, arrives = i ? from + TRAVEL : OPENS, long = part.say ? LINES[part.say].voice ?? 4 : 0;
    const speaks = i ? from + TRAVEL * .8 : FIRST_WORD;
    const again = speaks + long + .6; // a second line on the same panel
    end = part.also ? again + (LINES[part.also].voice ?? 4) + part.after : part.say ? speaks + long + part.after : arrives + part.stays;
    return { ...part, x: i * WIDE, from, arrives, speaks, long, again, leaves: end };
  });
  const words = parts.flatMap(p => [p.say, p.also]).filter(Boolean);
  const closes = end;            // the moment when the cloth begins to roll up, if this scroll does
  const turns = end + ROLLS_UP;  // the moment when the paint starts to become real, or when all is over

  const cues = [
    ...(book.CUES ?? []).map(([at, name, gain, ...more]) => [at, () => sound.play(name, gain, ...more)]),
    ...ROLLS_UP ? [[closes + .2, () => sound.play('unroll', .8)]] : [],
    ...parts.flatMap(p => (p.cues ?? []).map(([at, name, gain, ...more]) => [p.arrives + at, () => sound.play(name, gain, ...more)])),
    ...parts.slice(1).map(p => [p.from, () => sound.play('unroll', .55)]),
    ...parts.filter(p => p.say).map(p => [p.speaks, () => say(p.say)]),
    ...parts.filter(p => p.also).map(p => [p.again, () => say(p.also)]),
    ...DRUM.map((s, i) => [parts[LAST].arrives + s, () => sound.play('drum', i ? 1 : .85)]),
  ].sort((a, b) => a[0] - b[0]);

  let stage = null, loading = null, ready = false;
  let panels = [], rolls = [], owned = [], ink = null;
  let t = 0, next = 0, skipping = -1, rush = 0; // rush: how many times faster its last picture runs once that has been skipped too

  // ---------- building ----------
  const loader = new THREE.TextureLoader();
  async function picture(name) {
    const p = await loader.loadAsync(`./scroll/${name}.webp`);
    p.colorSpace = THREE.SRGBColorSpace;
    p.anisotropy = 2;
    renderer.initTexture(p); // hand it to the graphics card now, not in the middle of the story
    owned.push(p);
    return p;
  }
  function material(fragmentShader, uniforms = {}, more = {}) {
    const m = new THREE.ShaderMaterial({
      vertexShader: FLAT, fragmentShader: LAMP + fragmentShader, uniforms: { ...shared, ...uniforms },
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...more,
    });
    owned.push(m);
    return m;
  }
  function plane(w, h, m, order, x = 0, y = 0, z = 0) {
    const g = new THREE.PlaneGeometry(w, h, Math.ceil(w * 16), Math.ceil(h * 12)), mesh = new THREE.Mesh(g, m);
    owned.push(g);
    mesh.position.set(x, y, z);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    return mesh;
  }
  const localX = px => (px - PANEL.w / 2) * PX, localY = py => (PANEL.h / 2 - py) * PX;

  async function build() {
    stage = new THREE.Scene();
    // the table underneath: dark wood, only just there
    stage.add(plane(60, 5, material(/* glsl */`uniform sampler2D uNoise;
      void main() {
        if (vP.x > uOpen.x + .02 && vP.x < uOpen.y - .02 && abs(vP.y) < .47) discard;
        float n = texture2D(uNoise, vec2(vP.x * .06, vP.y * .9)).r * .6 + texture2D(uNoise, vec2(vP.x * .4, vP.y * 5.)).g * .4;
        float shade = smoothstep(.46, .66, abs(vP.y)) + smoothstep(.0, .2, uOpen.x - vP.x) + smoothstep(.0, .2, vP.x - uOpen.y);
        gl_FragColor = finish(light(vec3(.050, .024, .012) * (.4 + 1.1 * n)) * min(1., .25 + shade), 1.);
      }`), 0, 8, 0, -.05));

    let crowd = null;
    const border = await picture('border');
    const { inner } = PANEL, under = 12; // the picture reaches a little under its border
    await Promise.all(parts.map(async part => {
      const group = new THREE.Group(), figures = [];
      group.position.x = part.x;
      group.visible = false;
      stage.add(group);
      panels[parts.indexOf(part)] = { group, figures };

      if (part.torn) {
        // The torn end. Its leaves begin to stir, more and more. The little torches along the lower border flicker.
        const forest = material(/* glsl */`uniform sampler2D map, uNoise; uniform float uStir;
          void main() {
            vec2 u = vUv; float inside = smoothstep(.07, .16, u.x) * smoothstep(.90, .84, u.x) * smoothstep(.14, .24, u.y) * smoothstep(.90, .84, u.y);
            vec2 n = texture2D(uNoise, u * vec2(2.4, 1.1) + uNow * vec2(.021, .013)).rg - .5, m = texture2D(uNoise, u * vec2(7., 3.) - uNow * vec2(.05, .02)).ba - .5;
            u += (n * .022 + m * .007) * vec2(.45, 1.) * uStir * inside;
            vec4 c = texture2D(map, u); if (c.a < .02 || vP.x < uOpen.x) discard;
            float torch = smoothstep(.12, .08, vUv.y) * step(.06, vUv.x) * smoothstep(.45, .8, c.r) * step(c.b, .45);
            vec3 x = light(c.rgb) * underRolls(); x += c.rgb * torch * (1.2 + 1.6 * texture2D(uNoise, vec2(vUv.x * 9., uNow * .9)).r) * uGlow;
            vec2 q = (vUv - vec2(.487, .57)) * vec2(2.36, 1.); x += vec3(1., .86, .55) * exp(-dot(q, q) * 26.) * uStir * .5 * uGlow; // the light at the end of the path
            gl_FragColor = finish(x, c.a);
          }`, { map: { value: await picture(part.panel) }, uStir: { value: 0 } });
        group.add(plane(WIDE, 1, forest, 5));
        panels[LAST].forest = forest;
        return;
      }

      const lit = map => material(/* glsl */`uniform sampler2D map;
        void main() { vec4 c = texture2D(map, vUv); if (c.a < .01 || vP.x < uOpen.x || vP.x > uOpen.y) discard; gl_FragColor = finish(light(c.rgb) * underRolls(), c.a); }`, { map: { value: map } });
      const back = plane((inner.w + 2 * under) * PX, (inner.h + 2 * under) * PX, lit(await picture(part.panel)), 1, localX(inner.x + inner.w / 2), localY(inner.y + inner.h / 2));
      const uv = back.geometry.attributes.uv; // stretch the edge of the picture under the border
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - .5) * (1 + 2 * under / inner.w) + .5, (uv.getY(i) - .5) * (1 + 2 * under / inner.h) + .5);
      group.add(back, plane(WIDE, 1, lit(border), 8, 0, 0, .012));

      // puppets, hung a little in front of the cloth, each with its own soft shadow; the first one named hangs in front
      const clip = { value: new THREE.Vector4(part.x + localX(inner.x), part.x + localX(inner.x + inner.w), localY(inner.y + inner.h), localY(inner.y)) };
      const layers = part.layers ? part.layers.map(([panel, name]) => ({ panel, ...LAYERS[panel].find(l => l.name === name) })) : LAYERS[part.panel] ?? [];
      await Promise.all(layers.map(async (layer, k) => {
        const map = { value: await picture(`${layer.panel ?? part.panel}_${layer.name}`) }, w = layer.w * PX, h = layer.h * PX, front = layers.length - k;
        const [px, py] = layer.pivot ?? [layer.x + layer.w / 2, layer.y + layer.h]; // turns about its feet, unless it says otherwise
        const pivot = new THREE.Group(), depth = .02 + .006 * front;
        pivot.position.set(localX(px), localY(py), 0);
        const inPanel = 'uniform sampler2D map; uniform vec4 uClip; bool outside() { return vP.x < uClip.x || vP.x > uClip.y || vP.y < uClip.z || vP.y > uClip.w || vP.x < uOpen.x || vP.x > uOpen.y; }';
        const body = plane(w, h, material(/* glsl */`${inPanel}
          void main() { vec4 c = texture2D(map, vUv); if (c.a < .01 || outside()) discard; gl_FragColor = finish(light(c.rgb) * underRolls(), c.a); }`, { map, uClip: clip }), 3 + front * .2, localX(layer.x + w / 2 / PX) - localX(px), localY(layer.y + h / 2 / PX) - localY(py), depth);
        const shadow = plane(w * 1.1, h * 1.1, material(/* glsl */`${inPanel}
          void main() { vec2 u = (vUv - .5) * 1.1 + .5; float a = 0.; for (int i = 0; i < 4; i++) { vec2 q = clamp(u + (vec2(i & 1, i >> 1) - .5) * .018, 0., 1.); a += textureLod(map, q, 2.5).a * step(abs(q.x - .5), .499) * step(abs(q.y - .5), .499); }
            if (outside()) discard; gl_FragColor = vec4(.05, .02, .01, a * .25 * .36 * min(1., uGlow)); }`, { map, uClip: clip }), 2, body.position.x + .014, body.position.y - .012, .002);
        pivot.add(shadow, body);
        group.add(pivot);
        figures.push({ pivot, at: pivot.position.clone(), move: part.moves?.[layer.name] });
      }));

      // rows of small figures, each row one drawing. Later rows hang in front
      for (const [k, row] of (part.rows ?? []).entries()) {
        const rowClip = 'uniform vec4 uClip; bool outside() { return vP.x < uClip.x || vP.x > uClip.y || vP.y < uClip.z || vP.y > uClip.w || vP.x < uOpen.x || vP.x > uOpen.y; }', beat = { value: 0 };
        const uniforms = { ...shared, map: { value: crowd ??= await picture(CROWD) }, uClip: clip, uBeat: beat };
        const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms,
          vertexShader: `${LAMP}${PUPPET} void main() { vUv = uv; vec2 q = puppet(); vec4 w = modelMatrix * vec4(stands + vec3(q, 0.), 1.); vP = w.xyz; vN = vec3(0., 0., 1.); gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: `${LAMP} uniform sampler2D map; varying vec2 vCard; varying float vShade; ${rowClip}
            void main() { vec4 c = texture2D(map, vCard); if (c.a < .02 || outside()) discard; float fire = smoothstep(.62, .85, c.r) * smoothstep(.45, .25, c.b) * smoothstep(.98, .80, c.g) * step(.25, vShade);
              vec3 x = light(mix(c.rgb, vec3(.030, .022, .026), vShade * (1. - fire))) * underRolls(); x += c.rgb * fire * vec3(1.6, 1.1, .7) * uGlow; gl_FragColor = finish(x, c.a); }` });
        const mesh = new THREE.Mesh(crowdGeometry(row.list.map(o => ({ ...o, x: o.x * WIDE - WIDE / 2, y: .5 - o.y, from: (o.from ?? -4) * WIDE - WIDE / 2, to: (o.to ?? 5) * WIDE - WIDE / 2, speed: (o.speed ?? 0) }))), m);
        owned.push(m, mesh.geometry);
        mesh.frustumCulled = false;
        mesh.renderOrder = (row.front ? 7.5 : 1.5) + k * .05;
        mesh.position.z = .01;
        group.add(mesh);
        figures.push({ pivot: mesh, at: mesh.position.clone(), move: row.move, beat, row: true });
      }
      if (part.dust) { // clouds of dust between two armies
        const dust = material(/* glsl */`uniform sampler2D uNoise; uniform vec4 uClip; uniform float uThickness;
          void main() { if (vP.x < uClip.x || vP.x > uClip.y || vP.y < uClip.z || vP.y > uClip.w) discard; vec2 u = (vUv - .5) * vec2(2.36, 1.);
            float n = texture2D(uNoise, u * .55 + vec2(uNow * .010, -uNow * .035)).r * .6 + texture2D(uNoise, u * 1.4 - vec2(uNow * .02, uNow * .05)).g * .4, curl = smoothstep(.40, .47, n);
            float a = curl * uThickness * smoothstep(.10, .30, vUv.y) * exp(-pow((vUv.x - .5) * 2.6, 2.)) * smoothstep(1., .55, vUv.y); gl_FragColor = finish(light(mix(vec3(.30, .19, .12), vec3(.72, .53, .35), smoothstep(.40, .50, n) * (.62 + .38 * smoothstep(.62, .56, n)))), a * .92); }`, { uClip: clip, uThickness: { value: 0 } });
        group.add(plane(WIDE, 1, dust, 7, 0, 0, .012));
        panels[parts.indexOf(part)].dust = dust.uniforms.uThickness;
      }

      if (part.rain) { // long painted lines of rain that never stop falling
        const drops = material(/* glsl */`uniform vec4 uClip; uniform float uThick;
          float line(vec2 u, float wide, float fast, float seed) { float c = floor(u.x), r = fract(sin(c * 91.7 + seed) * 4375.5), y = fract(u.y * (.55 + .25 * r) + uNow * fast * (.85 + .3 * r) + r * 7.); return smoothstep(wide, wide * .35, abs(fract(u.x) - .5)) * smoothstep(.0, .05, y) * smoothstep(.34 + .2 * r, .26 + .2 * r, y) * step(.35, fract(r * 13.7)); }
          void main() { if (vP.x < uClip.x || vP.x > uClip.y || vP.y < uClip.z || vP.y > uClip.w || vP.x < uOpen.x || vP.x > uOpen.y) discard; vec2 u = vec2((vUv.x - .5) * 2.36 + vUv.y * .13, vUv.y);
            float a = line(u * vec2(34., 1.6), .055, 1.15, 3.) * .75 + line(u * vec2(52., 2.3) + 9., .05, .95, 8.) * .45; gl_FragColor = finish(light(vec3(.16, .22, .34)) * underRolls(), a * uThick * .8); }`, { uClip: clip, uThick: { value: part.rain } });
        group.add(plane(WIDE, 1, drops, 7, 0, 0, .012));
      }
      if (part.star) {
        const star = plane(.42, .42, material(/* glsl */`uniform float uShine;
          void main() { vec2 q = (vUv - .5) * 2.; float r = length(q), a = atan(q.y, q.x), rays = pow(abs(cos(a * 2.)), 40.) + .5 * pow(abs(cos(a * 2. + .785)), 60.);
            if (vP.x > uOpen.y) discard; gl_FragColor = vec4(vec3(1., .95, .80) * (exp(-r * r * 18.) * .7 + rays * exp(-r * 4.5) * .55) * uShine * uGlow, 1.); }`, { uShine: { value: 0 } }, { blending: THREE.AdditiveBlending }), 4, localX(part.star[0]), localY(part.star[1]), .004);
        group.add(star);
        panels[parts.indexOf(part)].shine = star.material.uniforms.uShine;
      }
    }));

    if (INK) { // black ink that has poured over everything, and runs off again
      ink = material(/* glsl */`uniform sampler2D uNoise; uniform float uInk, uWide;
        void main() { vec2 u = vUv * vec2(uWide, 1.); float n = texture2D(uNoise, u * .42).r * .62 + texture2D(uNoise, u * 1.7 + .3).g * .26 + texture2D(uNoise, u * 7.).b * .12, k = uInk * 1.7 - n - .35 * (1. - vUv.y);
          float a = smoothstep(-.012, .012, k); if (a <= 0.) discard; gl_FragColor = vec4(vec3(.012, .009, .014) + vec3(.05, .03, .03) * exp(-k * 14.), a); }`, { uInk: { value: 1 }, uWide: { value: 2 } }, { vertexShader: 'varying vec2 vUv; varying vec3 vP, vN; void main() { vUv = uv; vP = position; vN = normal; gl_Position = vec4(position.xy * 2., 0., 1.); }' });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ink);
      owned.push(sheet.geometry);
      sheet.renderOrder = 20;
      sheet.frustumCulled = false;
      stage.add(sheet);
    }

    // the two rolls, cloth wound on wooden rods
    const round = (fragment, uniforms) => material(fragment, uniforms, { vertexShader: LAMP + 'void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }' });
    const cylinder = (r, h, m, order, y = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 36, 1, true), mesh = new THREE.Mesh(g, m); owned.push(g); mesh.renderOrder = order; mesh.position.y = y; mesh.frustumCulled = false; return mesh; };
    for (let side = 0; side < 2; side++) {
      const group = new THREE.Group(), turn = { value: 0 };
      const cloth = round(/* glsl */`uniform sampler2D uNoise; uniform float uTurn;
        void main() {
          vec2 u = vec2(fract(vUv.x + uTurn) * .43, vUv.y); float n = texture2D(uNoise, u * vec2(1.3, 2.6)).r, weave = texture2D(uNoise, u * vec2(30., 60.)).g;
          vec3 c = vec3(.60, .42, .24) * (.72 + .4 * n) * (.88 + .24 * weave); c *= mix(.55, 1., smoothstep(0., .02, vUv.y) * smoothstep(1., .98, vUv.y));
          gl_FragColor = finish(light(c), 1.);
        }`, { uTurn: turn });
      const wood = round(/* glsl */`uniform sampler2D uNoise; void main() { gl_FragColor = finish(light(vec3(.20, .07, .025) * (.6 + .8 * texture2D(uNoise, vUv * vec2(.3, .7)).r)), 1.); }`);
      group.add(cylinder(.021, 1.30, wood, 10), cylinder(ROLL, 1.03, cloth, 11), cylinder(.034, .035, wood, 12, .655), cylinder(.034, .035, wood, 12, -.655));
      stage.add(group);
      rolls.push({ group, turn });
    }
    await sound.load([...SOUNDS, ...voicesOf(words)]);
    await renderer.compileAsync(stage, camera);
    ready = true;
  }

  // ---------- playing ----------
  function look(i, at, out) {
    const part = parts[i], k = smooth(part.arrives - .6, part.leaves + .2, at), [a, b] = part.look;
    const push = i === LAST ? k * k : k; // slowly at first, then into the forest
    out.x = part.x + (mix(a[0], b[0], push) - .5) * WIDE;
    out.y = .5 - mix(a[1], b[1], push);
    out.zoom = mix(a[2], b[2], push);
    return out;
  }
  const here = { x: 0, y: 0, zoom: 1 }, before = { x: 0, y: 0, zoom: 1 };

  function arrange() {
    let i = parts.findIndex(p => t < p.leaves);
    if (i < 0) i = LAST;
    const part = parts[i], sliding = i ? smooth(part.from, part.arrives, t) : 1;

    look(i, t, here);
    if (sliding < 1) {
      look(i - 1, t, before);
      here.x = mix(before.x, here.x, sliding);
      here.y = mix(before.y, here.y, sliding);
      here.zoom = mix(before.zoom, here.zoom, sliding) * (1 - .05 * Math.sin(sliding * Math.PI)); // a step back while the cloth moves
    }
    camera.aspect = innerWidth / innerHeight;
    const high = Math.max(1.06, 2.40 / camera.aspect) / here.zoom, float = calm ? 0 : .004;
    camera.position.set(here.x + float * Math.sin(t * .31), here.y + float * Math.sin(t * .43 + 1), high / 2 / tan);
    camera.updateProjectionMatrix();

    // the cloth is open between the two rolls; the right one runs ahead, the left one follows
    const left = p => p.x - WIDE / 2 - ROLL * .5, right = p => p.torn ? p.x + WIDE * 2 : p.x + WIDE / 2 + ROLL * .5;
    if (i === 0) shared.uOpen.value.set(left(part), OPEN ? right(part) : mix(left(part) + .2, right(part), smooth(1.2, OPENS, t)));
    else shared.uOpen.value.set(mix(left(parts[i - 1]), left(part), smooth(.12, 1, sliding)), mix(right(parts[i - 1]), right(part), smooth(0, .88, sliding)));
    if (ROLLS_UP) { const k = smooth(closes, closes + ROLLS_UP * .82, t); shared.uOpen.value.y = mix(shared.uOpen.value.y, shared.uOpen.value.x + .10, k); } // and at the very end it rolls up again
    [shared.uOpen.value.x, shared.uOpen.value.y].forEach((x, k) => {
      rolls[k].group.position.set(x + (k ? 1 : -1) * ROLL * .55, 0, ROLL * .8);
      rolls[k].turn.value = x / (2 * Math.PI * ROLL);
    });

    // the lamp stands below on the left, comes up at the start, and flinches at the drum
    const flicker = 1 + .035 * Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1) + .025 * Math.sin(t * 17.3) + .015 * Math.sin(t * 31);
    let beat = 0;
    for (const s of DRUM) { const since = t - parts[LAST].arrives - s; if (since > 0) beat = Math.max(beat, Math.exp(-since * 3.2)); }
    const hop = skipping < 0 ? 1 : Math.abs(1 - 2 * Math.min(1, skipping)); // skipping dims the lamp and brings it back
    shared.uGlow.value = (INK ? smooth(0, .8, t) : OPEN ? 1 : smooth(.1, 2.2, t)) * (ROLLS_UP ? 1 - smooth(turns - .9, turns, t) : 1) * (calm ? 1 : flicker) * (1 - .35 * beat) * hop;
    shared.uNow.value = t;
    if (ink) { ink.uniforms.uInk.value = 1.05 * (1 - smooth(.3, 3.4, t)); ink.uniforms.uWide.value = camera.aspect; }
    shared.uLamp.value.set(here.x - .20 + .012 * Math.sin(t * 5.3), here.y - .12 + .010 * Math.sin(t * 7.9), .92);

    panels.forEach(({ group, figures, shine, forest, dust }, k) => {
      group.visible = k === i || (k === i - 1 && sliding < 1);
      if (!group.visible) return;
      const p = parts[k];
      for (const { pivot, at, move, beat } of figures) {
        pose.x = pose.y = pose.turn = 0;
        pose.size[0] = pose.size[1] = 1;
        move?.(pose, t - p.arrives, t - p.speaks, p.long);
        if (beat) beat.value = Math.max(0, t - p.from);
        pivot.position.set(at.x + pose.x, at.y + pose.y, beat ? at.z : 0);
        pivot.rotation.z = pose.turn;
        pivot.scale.set(pose.size[0], pose.size[1], 1);
      }
      if (shine) shine.value = .30 + 1.1 * smooth(p.long * .62, p.long * .9, t - p.speaks);
      if (dust) dust.value = p.dust(t - p.arrives);
      if (forest) forest.uniforms.uStir.value = smooth(p.arrives + 1.2, p.leaves + .6, t);
    });
  }

  const scroll = {
    // Loads once, quietly, while the title is showing.
    load() { return loading ??= build().catch(e => { loading = null; throw e; }); },
    get ready() { return ready; },
    get time() { return t; },
    get canSkip() { return ready && t > SKIP_AFTER && t < turns - RUSH && skipping < 0 && !rush; },
    parts, turns,

    begin() { t = 0; next = 0; skipping = -1; rush = 0; },
    // Moves on. Gives back true from the moment when the painted forest should start to become real.
    update(dt) {
      if (!ready) return false; // still loading: the room stays dark
      t += dt * (rush || 1);
      if (skipping >= 0) {
        const was = skipping;
        skipping += dt / .7;
        if (was < .5 && skipping >= .5) t = parts[LAST].arrives + .3;
        if (skipping >= 1) skipping = -1;
      }
      while (next < cues.length && cues[next][0] <= t) {
        if (cues[next][0] > t - .5 && !rush) cues[next][1](); // what was skipped over stays silent
        next++;
      }
      return t >= turns;
    },
    // Before the last picture: on to that one. In the last picture: it hurries to its end.
    skip() {
      if (!scroll.canSkip) return;
      if (t < parts[LAST].from) skipping = 0; else rush = (turns - t) / RUSH;
      sound.hush();
      hud.hideSubtitle();
    },

    draw(target = null) {
      renderer.setRenderTarget(target);
      renderer.clear();
      if (!ready) return;
      arrange();
      renderer.render(stage, camera);
      renderer.info.reset();
    },
    // for test pictures
    jump(seconds) { t = seconds; next = cues.findIndex(c => c[0] > t); if (next < 0) next = cues.length; skipping = -1; rush = 0; },

    // gives the memory back; the next load() starts afresh
    // keep: names of sounds that somebody else still needs
    free(keep = []) {
      if (!ready) return;
      owned.forEach(o => o.dispose());
      sound.forget([...SOUNDS, ...voicesOf(words)].filter(name => !keep.includes(name)));
      stage = loading = null;
      ready = false;
      panels = []; rolls = []; owned = []; ink = null;
    },
  };
  return scroll;
}
