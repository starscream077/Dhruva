// The painted scroll. It unrolls by lamplight, its figures move like shadow puppets, and its torn end becomes the forest.
// What happens on it is written in scroll.score.js. The layers are made by "npm run scroll".
import * as THREE from 'three';
import { PANEL, LAYERS } from './scroll.layers.js';
import { SCORE, FIRST_WORD, TRAVEL, FOREST_STAYS } from './scroll.score.js';
import { LINES } from './lines.js';
import { voicesOf } from './story.js';

const PX = 1 / PANEL.h, WIDE = PANEL.w * PX;   // a panel is 1 high
const LAST = SCORE.length - 1;
const SKIP_AFTER = 3;                          // seconds before the player may skip
const ROLL = .068;                             // thickness of the rolled-up cloth
const DRUM = [.5, 2.1];                        // two beats, after the torn end has arrived
const SOUNDS = ['hum', 'drum', 'unroll'];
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

export function createScroll({ engine, sound, hud, say, calm }) {
  const { renderer, U } = engine;
  const shared = { uLamp: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uNow: { value: 0 }, uOpen: { value: new THREE.Vector2() }, uNoise: U.uNoise };
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 30);
  const pose = { x: 0, y: 0, turn: 0, size: [1, 1] };
  const tan = Math.tan(15 * Math.PI / 180);

  // when each panel slides in, speaks and leaves
  let end = 0;
  const parts = SCORE.map((part, i) => {
    const from = i ? end : 0, arrives = i ? from + TRAVEL : 4.2, long = part.say ? LINES[part.say].voice ?? 4 : 0;
    const speaks = i ? from + TRAVEL * .8 : FIRST_WORD;
    end = part.say ? speaks + long + part.after : arrives + FOREST_STAYS;
    return { ...part, x: i * WIDE, from, arrives, speaks, long, leaves: end };
  });
  const turns = end; // the moment when the paint starts to become real

  const cues = [
    [.7, () => sound.play('hum', .9)],
    [1.2, () => sound.play('unroll', .8)],
    ...parts.slice(1).map(p => [p.from, () => sound.play('unroll', .55)]),
    ...parts.filter(p => p.say).map(p => [p.speaks, () => say(p.say)]),
    ...DRUM.map((s, i) => [parts[LAST].arrives + s, () => sound.play('drum', i ? 1 : .85)]),
  ].sort((a, b) => a[0] - b[0]);

  let stage = null, loading = null, ready = false;
  let panels = [], rolls = [], owned = [];
  let t = 0, next = 0, skipping = -1;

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

    const border = await picture('border');
    const { inner } = PANEL, under = 12; // the picture reaches a little under its border
    await Promise.all(parts.map(async part => {
      const group = new THREE.Group(), figures = [];
      group.position.x = part.x;
      group.visible = false;
      stage.add(group);
      panels[parts.indexOf(part)] = { group, figures };

      if (part === parts[LAST]) {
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
      const layers = LAYERS[part.panel];
      await Promise.all(layers.map(async (layer, k) => {
        const map = { value: await picture(`${part.panel}_${layer.name}`) }, w = layer.w * PX, h = layer.h * PX, front = layers.length - k;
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

      if (part.star) {
        const star = plane(.42, .42, material(/* glsl */`uniform float uShine;
          void main() { vec2 q = (vUv - .5) * 2.; float r = length(q), a = atan(q.y, q.x), rays = pow(abs(cos(a * 2.)), 40.) + .5 * pow(abs(cos(a * 2. + .785)), 60.);
            if (vP.x > uOpen.y) discard; gl_FragColor = vec4(vec3(1., .95, .80) * (exp(-r * r * 18.) * .7 + rays * exp(-r * 4.5) * .55) * uShine * uGlow, 1.); }`, { uShine: { value: 0 } }, { blending: THREE.AdditiveBlending }), 4, localX(part.star[0]), localY(part.star[1]), .004);
        group.add(star);
        panels[parts.indexOf(part)].shine = star.material.uniforms.uShine;
      }
    }));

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
    await sound.load([...SOUNDS, ...voicesOf(parts.filter(p => p.say).map(p => p.say))]);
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
    const left = p => p.x - WIDE / 2 - ROLL * .5, right = p => p === parts[LAST] ? p.x + WIDE * 2 : p.x + WIDE / 2 + ROLL * .5;
    if (i === 0) shared.uOpen.value.set(left(part), mix(left(part) + .2, right(part), smooth(1.2, 4.2, t)));
    else shared.uOpen.value.set(mix(left(parts[i - 1]), left(part), smooth(.12, 1, sliding)), mix(right(parts[i - 1]), right(part), smooth(0, .88, sliding)));
    [shared.uOpen.value.x, shared.uOpen.value.y].forEach((x, k) => {
      rolls[k].group.position.set(x + (k ? 1 : -1) * ROLL * .55, 0, ROLL * .8);
      rolls[k].turn.value = x / (2 * Math.PI * ROLL);
    });

    // the lamp stands below on the left, comes up at the start, and flinches at the drum
    const flicker = 1 + .035 * Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1) + .025 * Math.sin(t * 17.3) + .015 * Math.sin(t * 31);
    let beat = 0;
    for (const s of DRUM) { const since = t - parts[LAST].arrives - s; if (since > 0) beat = Math.max(beat, Math.exp(-since * 3.2)); }
    const hop = skipping < 0 ? 1 : Math.abs(1 - 2 * Math.min(1, skipping)); // skipping dims the lamp and brings it back
    shared.uGlow.value = smooth(.1, 2.2, t) * (calm ? 1 : flicker) * (1 - .35 * beat) * hop;
    shared.uNow.value = t;
    shared.uLamp.value.set(here.x - .20 + .012 * Math.sin(t * 5.3), here.y - .12 + .010 * Math.sin(t * 7.9), .92);

    panels.forEach(({ group, figures, shine, forest }, k) => {
      group.visible = k === i || (k === i - 1 && sliding < 1);
      if (!group.visible) return;
      const p = parts[k];
      for (const { pivot, at, move } of figures) {
        pose.x = pose.y = pose.turn = 0;
        pose.size[0] = pose.size[1] = 1;
        move?.(pose, t - p.arrives, t - p.speaks, p.long);
        pivot.position.set(at.x + pose.x, at.y + pose.y, 0);
        pivot.rotation.z = pose.turn;
        pivot.scale.set(pose.size[0], pose.size[1], 1);
      }
      if (shine) shine.value = .30 + 1.1 * smooth(p.long * .62, p.long * .9, t - p.speaks);
      if (forest) forest.uniforms.uStir.value = smooth(p.arrives + 1.2, p.leaves + .6, t);
    });
  }

  const scroll = {
    // Loads once, quietly, while the title is showing.
    load() { return loading ??= build().catch(e => { loading = null; throw e; }); },
    get ready() { return ready; },
    get time() { return t; },
    get canSkip() { return ready && t > SKIP_AFTER && t < parts[LAST].from && skipping < 0; },
    parts, turns,

    begin() { t = 0; next = 0; skipping = -1; },
    // Moves on. Gives back true from the moment when the painted forest should start to become real.
    update(dt) {
      if (!ready) return false; // still loading: the room stays dark
      t += dt;
      if (skipping >= 0) {
        const was = skipping;
        skipping += dt / .7;
        if (was < .5 && skipping >= .5) t = parts[LAST].arrives + .3;
        if (skipping >= 1) skipping = -1;
      }
      while (next < cues.length && cues[next][0] <= t) {
        if (cues[next][0] > t - .5) cues[next][1](); // what was skipped over stays silent
        next++;
      }
      return t >= turns;
    },
    skip() { if (scroll.canSkip) { skipping = 0; sound.hush(); hud.hideSubtitle(); } },

    draw(target = null) {
      renderer.setRenderTarget(target);
      renderer.clear();
      if (!ready) return;
      arrange();
      renderer.render(stage, camera);
      renderer.info.reset();
    },
    // for test pictures
    jump(seconds) { t = seconds; next = cues.findIndex(c => c[0] > t); if (next < 0) next = cues.length; skipping = -1; },

    // gives the memory back; the next load() starts afresh
    free() {
      if (!ready) return;
      owned.forEach(o => o.dispose());
      sound.forget([...SOUNDS, ...voicesOf(parts.filter(p => p.say).map(p => p.say))]);
      stage = loading = null;
      ready = false;
      panels = []; rolls = []; owned = [];
    },
  };
  return scroll;
}
