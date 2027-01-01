// The animals: what makes them seem alive. Each function takes finished 3D models and gives back an animal that a place can
// send somewhere and must update every frame. Nothing here knows about the story.
import * as THREE from 'three';
import { belong } from './lit.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = k => k * k * (3 - 2 * k);
const smooth = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const turnTo = (from, to, step) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -step, step); };

// Bends a model in the graphics chip while it moves. `code` may change `transformed`, a point of the model in its own space.
// paint: { declare, colour, rough } may change `diffuseColor` and `roughnessFactor` at vP, the same point at rest. Call it after belong().
// `objectNormal` may be turned along, so that the light falls right on parts that are bent far.
// functions: GLSL functions that `code` calls.
export function bend(object, name, uniforms, code, paint = null, functions = '') {
  object.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, before = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'belong-' + name;
    m.onBeforeCompile = s => {
      before(s);
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\n' + Object.entries(uniforms).map(([u, { value }]) => `uniform ${value.isVector3 ? 'vec3' : 'float'} ${u};`).join(' ') + functions)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code);
      if (!paint) return;
      Object.assign(s.uniforms, paint.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP; ' + paint.declare)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + paint.colour)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + paint.rough);
    };
  });
}

// Eyelids for a model without a skeleton: whatever lies around an eye is painted over with skin, from above. Call it after belong() and bend().
//   eyes: [[x, y, z], [x, y, z]] on the model at rest      size: radius of an eye in metres      skin: the colour of the lids
//   update(dt) blinks now and then; blink() at once
export function addLids(object, eyes, size, skin) {
  const uShut = { value: 0 }, uEyeAt = { value: eyes.map(e => new THREE.Vector3(...e)) }, uSkin = { value: new THREE.Color(...skin) };
  let shut = 0, next = 1 + Math.random() * 2;
  object.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, before = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + '-lids';
    m.onBeforeCompile = s => {
      before(s);
      Object.assign(s.uniforms, { uShut, uEyeAt, uSkin });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLid;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLid = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLid; uniform vec3 uEyeAt[2], uSkin; uniform float uShut;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (uShut > 0.) for (int i = 0; i < 2; i++) { vec3 d = (vLid - uEyeAt[i]) / ${size.toFixed(4)}; float r = length(d); if (r < 1.) diffuseColor.rgb = mix(diffuseColor.rgb, uSkin * (.8 + .2 * d.y), smoothstep(1., .8, r) * step(1. - 2. * uShut, d.y)); }`);
    };
  });
  return { blink() { shut = .18; }, get shut() { return uShut.value; }, update(dt) { if ((next -= dt) < 0) { next = 1.8 + Math.random() * 3.2; shut = .18; } shut = Math.max(0, shut - dt); uShut.value = shut > 0 ? Math.sin(shut / .18 * Math.PI) : 0; } };
}

// ---------- the parrot ----------
// sit, fly: models that look along +z. It is always one of the two, exchanged as it lands.
export function createParrot(engine, { sit, fly, sound }) {
  const flap = { uFlap: { value: 0 }, uFold: { value: 0 } };
  const sitSeat = belong(sit, engine.U, { radius: .1 }), flySeat = belong(fly, engine.U, { radius: .1 });
  bend(fly, 'flap', flap, `
    float wing = max(0., abs(transformed.x) - .035);
    transformed.y += wing * (uFlap * (1. + wing * 1.6)) ; transformed.x *= 1. - .18 * abs(uFlap) - uFold * .5;`);
  const group = new THREE.Group();
  group.add(sit, fly); // no soft shade underneath: it sits on branches
  fly.visible = false;
  sit.rotation.order = fly.rotation.order = 'YXZ';

  const at = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  let time = 0, air = -1, lasts = 1, turn = 0, wantedTurn = 0, bob = 0, tilt = 0, wantedTilt = 0, nextLook = 2, sway = 0, landed = null, beat = 0, stares = false;

  return {
    group, at,
    get flying() { return air >= 0; },
    sitAt(x, y, z, facing) { at.set(x, y, z); turn = wantedTurn = facing; air = -1; sit.visible = true; fly.visible = false; landed = null; stares = false; },
    // flies there in an arc; `then` runs after it has landed
    flyTo(x, y, z, facing, then) {
      from.copy(at);
      to.set(x, y, z);
      lasts = Math.max(.9, from.distanceTo(to) / 4.6);
      air = 0;
      wantedTurn = facing;
      landed = then ?? null;
      sound.play('wings', .5);
    },
    chatter(seconds) { bob = seconds; },
    stare(yes) { stares = yes; }, // looks at the player and nowhere else
    // eye: where the player's eyes are
    update(dt, eye) {
      time += dt;
      if (air >= 0) {
        air = Math.min(1, air + dt / lasts);
        const k = ease(air), high = .35 + from.distanceTo(to) * .10;
        at.lerpVectors(from, to, k);
        at.y += Math.sin(air * Math.PI) * high;
        const heading = Math.atan2(to.x - from.x, to.z - from.z);
        turn = turnTo(turn, air < .85 ? heading : wantedTurn, dt * 9);
        beat += dt * (air < .3 || air > .8 ? 30 : 21);
        flap.uFlap.value = Math.sin(beat) * (air > .35 && air < .6 ? .55 : .95);
        flySeat.place(at.x, at.y + .10 + .03 * Math.cos(beat), at.z, turn);
        fly.rotation.x = -.35 * Math.cos(air * Math.PI) * (air < .5 ? 1 : 1.5); // nose up as it lands
        fly.visible = true;
        sit.visible = false;
        if (air < 1) return;
        air = -1;
        fly.visible = false;
        sit.visible = true;
        bob = Math.max(bob, .25);
        landed?.();
        landed = null;
      }
      // small life: looks about, mostly at the player, with its head on one side
      nextLook -= dt;
      if (nextLook < 0) {
        nextLook = .8 + Math.random() * 2.6;
        const towards = Math.atan2(eye.x - at.x, eye.z - at.z);
        wantedTurn = towards + (Math.random() < .6 ? (Math.random() - .5) * .5 : (Math.random() - .5) * 2.4);
        wantedTilt = Math.random() < .4 ? (Math.random() - .5) * .5 : 0;
      }
      if (stares) { wantedTurn = Math.atan2(eye.x - at.x, eye.z - at.z); wantedTilt *= .5; }
      turn = turnTo(turn, wantedTurn, dt * 7);
      tilt += (wantedTilt - tilt) * (1 - Math.exp(-dt * 9));
      bob = Math.max(0, bob - dt);
      sway += ((bob > 0 ? 1 : 0) - sway) * (1 - Math.exp(-dt * 12));
      sitSeat.place(at.x, at.y + .012 * sway * Math.abs(Math.sin(time * 13)), at.z, turn);
      sit.rotation.x = .03 * Math.sin(time * 1.7) + .16 * sway * Math.sin(time * 13);
      sit.rotation.z = tilt;
    },
  };
}

// ---------- the monkey ----------
// On the ground it walks on all fours, or runs; up to a perch and down again it hops, squashes a little as it lands, and sits.
//   sit, run: two models that look along +z. `run` is stretched out in a leap; for walking its legs are bent under it (WALKS)
//   floorAt(x, z): the height of the ground, for walking
//   hat: something it can put on its head, for example a turban; may be missing
const HEAD = { sit: [.012, .432, -.012, -.10], run: [0, .335, .205, .35] }; // where a hat belongs on each model: x, y, z, and how far it leans
const AMBLE = 1.15, DASH = 2.9;   // metres a second: at ease, and when it is in a hurry
const STANDS = 0;                 // how far the model must be lifted so that its feet are on the ground
const PITCH = .13;                // its back, more level than in the leap
// uWalk: 0 the leap as it was modelled, 1 standing and walking      uStep: where in the round of four steps it is, 0 to 1
const WALKS = `
  { vec3 p = transformed, o = transformed, n = objectNormal; float left = step(0., p.x), wide = abs(p.x);
    #define TURN(Z, Y, A) { float a_ = A, c_ = cos(a_), s_ = sin(a_); vec2 q_ = vec2(p.z - (Z), p.y - (Y)); p.z = (Z) + q_.x * c_ - q_.y * s_; p.y = (Y) + q_.x * s_ + q_.y * c_; n.yz = vec2(n.z * s_ + n.y * c_, n.z * c_ - n.y * s_); }
    #define SWING(P) (P < .62 ? mix(1., -1., P / .62) : mix(-1., 1., smoothstep(0., 1., (P - .62) / .38)))
    #define LIFT(P) (P < .62 ? 0. : sin((P - .62) / .38 * 3.14159))
    float f = fract(uStep + .5 * left), h = fract(uStep + .5 * left + .42), fs = SWING(f), fl = LIFT(f), hs = SWING(h), hl = LIFT(h);
    // arms: hand, elbow, shoulder
    float arm = smoothstep(.280, .235, o.y) * smoothstep(.140, .185, o.z), hand = arm * smoothstep(.295, .325, o.z), upper = max(arm, smoothstep(.35, .25, o.y) * smoothstep(.045, .070, wide) * smoothstep(.090, .125, o.z));
    TURN(.312, .195, uWalk * hand * (1.15 - .38 * fs - .30 * fl)) TURN(.158, .228, uWalk * arm * (-1.33 + .60 * fl)) TURN(.150, .335, uWalk * upper * .38 * fs)
    // legs: ankle, knee, hip
    float thigh = smoothstep(-.005, .085, dot(vec2(o.z + .140, o.y - .270), vec2(-.53, -.85))) * smoothstep(-.085, -.135, o.z), shin = thigh * smoothstep(-.015, .030, dot(vec2(o.z + .215, o.y - .150), vec2(-.84, -.54))), foot = shin * smoothstep(-.005, .030, dot(vec2(o.z + .300, o.y - .095), vec2(-.43, -.90)));
    TURN(-.300, .095, uWalk * foot * (1.20 - .34 * hs + .10 * hl)) TURN(-.215, .150, uWalk * shin * (-.35 - .55 * hl)) TURN(-.140, .270, uWalk * thigh * (.91 + .40 * hs))
    transformed = p; objectNormal = n; }`;
export function createMonkey(engine, { sit, run, hat, sound, floorAt }) {
  const legs = { uStep: { value: 0 }, uWalk: { value: 0 } };
  const seat = belong(sit, engine.U, { radius: .30 }), runSeat = run && belong(run, engine.U, { radius: .30 }), group = new THREE.Group();
  group.add(sit, seat.shade);
  if (run) { bend(run, 'monkey', legs, WALKS); group.add(run, runSeat.shade); run.visible = runSeat.shade.visible = false; run.rotation.order = 'YXZ'; }
  if (hat) { belong(hat, engine.U, { radius: .1 }); hat.scale.setScalar(.78); hat.visible = false; sit.add(hat); }
  group.visible = false;
  sit.rotation.order = 'YXZ';
  const at = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), path = [];
  let time = 0, air = -1, lasts = 1, squash = 0, turn = 0, facing = null, lean = 0, wantedLean = 0, glance = 0, nextGlance = 2, done = null, wait = 0, quick = 1, tall = 0, wantedTall = 0, walks = false, speed = 0, strides = 0, jig = 0;

  function next() {
    const p = path.shift();
    if (!p) { const then = done; done = null; then?.(); return; } // `then` may send it on
    from.copy(at);
    to.set(p[0], p[1], p[2]);
    walks = p[3] === true;
    if (walks) { air = -1; speed = 0; return; }
    lasts = clamp(from.distanceTo(to) / (3.4 * quick), .34, .8);
    air = 0;
  }
  // How it gets from one point to the next: down to the ground if it sits high, on all fours, and up again.
  function route(a, b) {
    const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1, high = p => Math.abs(p[1] - floorAt(p[0], p[2])) > .10, on = m => { const x = a[0] + dx * m / d, z = a[2] + dz * m / d; return [x, floorAt(x, z), z]; };
    const down = high(a) ? .75 : 0, up = high(b) ? .75 : 0;
    if (!run || d - down - up < .5) return [b];
    const way = down ? [on(down)] : [];
    way.push([...(up ? on(d - up) : b), true]);
    if (up) way.push(b);
    return way;
  }
  function wear(on) { // the same hat on whichever of the two models is showing
    if (!hat) return;
    const [x, y, z, tip] = HEAD[on];
    (on === 'run' ? run : sit).add(hat);
    hat.position.set(x, y, z);
    hat.rotation.x = tip;
  }
  if (hat) wear('sit');
  return {
    group, at,
    get busy() { return walks || air >= 0 || path.length > 0; },
    appear(x, y, z) { at.set(x, y, z); group.visible = true; seat.place(x, y, z, turn); },
    vanish() { group.visible = walks = false; path.length = 0; air = -1; done = null; if (run) run.visible = runSeat.shade.visible = false; sit.visible = true; if (hat) { hat.visible = false; wear('sit'); } },
    // hops from point to point; `then` runs at the last one. speed: 1 is usual
    hop(points, then, speed = 1) { path.push(...points); done = then ?? null; quick = speed; if (air < 0) next(); },
    // the same, but on all fours wherever it can. speed: from 1.3 on it runs
    go(points, then, speed = 1) { let last = path.length ? path.at(-1) : walks || air >= 0 ? to.toArray() : at.toArray(); for (const p of points) { path.push(...route(last, p)); last = p; } done = then ?? null; quick = speed; if (air < 0 && !walks) next(); },
    face(x, z) { facing = [x, z]; },
    watch() { facing = null; }, // looks at the player again
    bow(to) { wantedLean = to; }, // leans forward by this many radians, for example to sniff at something
    stretch(to) { wantedTall = to; }, // sits up very straight, 0 to 1
    chatter() { sound.play('monkey', .6); squash = .5; },
    jigs(seconds) { jig = seconds; }, // bounces on the spot, so that his branch shakes
    // for test pictures: standing there at one moment of its walk
    pose(x, z, way, k) { at.set(x, floorAt(x, z), z); group.visible = run.visible = true; sit.visible = false; legs.uWalk.value = 1; legs.uStep.value = k; run.rotation.x = PITCH; runSeat.place(x, at.y + STANDS, z, way); },
    hat(on) { if (hat) hat.visible = on; },
    update(dt, eye) {
      if (!group.visible) return;
      time += dt;
      if (air >= 0) {
        air = Math.min(1, air + dt / lasts);
        at.lerpVectors(from, to, air);
        at.y += Math.sin(air * Math.PI) * (.18 + .13 * from.distanceTo(to));
        turn = turnTo(turn, Math.atan2(to.x - from.x, to.z - from.z), dt * 12);
        if (air === 1) { air = -1; squash = 1; wait = (.10 + Math.random() * .12) / quick; }
      } else if (walks) {
        const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz), pace = quick < 1.3 ? AMBLE : DASH;
        speed += (Math.min(pace, .5 + d * 3.2) - speed) * (1 - Math.exp(-dt * 6));
        const m = Math.min(d, speed * dt);
        if (d > 1e-4) { at.x += dx / d * m; at.z += dz / d * m; turn = turnTo(turn, Math.atan2(dx, dz), dt * 9); }
        at.y = floorAt(at.x, at.z);
        strides = (strides + m / (.46 + .13 * speed)) % 1; // the feet keep up with the ground
        if (d - m < .02) { walks = false; at.copy(to); if (path.length) next(); else { squash = .5; wait = .12; } }
      } else if (wait > 0 && (wait -= dt) <= 0 && (path.length || done)) next();
      else {
        nextGlance -= dt;
        if (nextGlance < 0) { nextGlance = 1.2 + Math.random() * 3; glance = Math.random() < .55 ? 0 : (Math.random() - .5) * 1.6; }
        const [x, z] = facing ?? [eye.x, eye.z];
        turn = turnTo(turn, Math.atan2(x - at.x, z - at.z) + glance * (facing ? 0 : 1), dt * 5);
      }
      const leap = !!run && air > .10 && air < .90 && from.distanceTo(to) > .7; // stretched out in the middle of a long leap
      const out = leap || walks; // the stretched model shows
      if (run && out !== run.visible) { run.visible = out; sit.visible = !out; wear(out ? 'run' : 'sit'); }
      squash *= Math.exp(-dt * 9);
      jig = Math.max(0, jig - dt);
      lean += (wantedLean - lean) * (1 - Math.exp(-dt * 6));
      tall += (wantedTall - tall) * (1 - Math.exp(-dt * 5));
      const flat = air >= 0 ? -.10 * Math.sin(air * Math.PI) : .20 * squash * Math.cos((1 - squash) * 9) + .012 * Math.sin(time * 2.1) - .13 * tall; // breathes
      seat.place(at.x, at.y + .11 * Math.min(1, jig * 3) * Math.abs(Math.sin(jig * 12)), at.z, turn);
      seat.shade.visible = air < 0 && !walks;
      if (run) runSeat.shade.visible = walks;
      sit.rotation.x = lean + (air >= 0 ? .35 * Math.cos(air * Math.PI) : 0);
      sit.scale.set(1 + flat * .5, 1 - flat, 1 + flat * .5);
      if (walks) {
        legs.uWalk.value = 1;
        legs.uStep.value = strides;
        runSeat.place(at.x, at.y + STANDS + .006 * Math.sin(strides * Math.PI * 4), at.z, turn);
        run.rotation.x = PITCH;
        run.rotation.z = .025 * Math.sin(strides * Math.PI * 2);
      }
      if (leap) {
        legs.uWalk.value = run.rotation.z = 0;
        runSeat.place(at.x, at.y + .06, at.z, turn);
        run.rotation.x = -.75 * Math.cos(air * Math.PI); // climbs, then dives
      }
    },
  };
}

// ---------- the spotted deer ----------
// The model stands still; legs, neck and tail are moved in the graphics chip. `shape` says where they are, in metres,
// in the model's own space, looking along +z:
//   mid: x between left and right      fore, hind: z of the front and back legs      hip: height they swing from
//   belly: below this everything is leg      knee: height where they bend      tail: z where the tail begins
//   swing: how far the legs swing, in radians      pace: metres walked in one round of four steps
const EASY = .92; // metres a second
// Her neck bends like a neck: in one even curve from the shoulders to the skull, and her head always goes on where it ends.
//   collar, skull: the middle of the neck where it leaves the body and where the skull begins, in metres on the model
//   slant: which way a slice of the neck looks      shoulders: so much of the body behind the collar helps when she bends down, 1 is as long as her neck
//   withers: from there to the collar      lean: how far the neck leans to where she looks      bows: which way she bends down, if her head looks aside already in the model, in radians from +z
//   legs: [none, all]: below the first height nothing moves, above the second everything
const STANDING = { collar: [0, .620, .380], skull: [0, .805, .460], slant: [0, .64, .77], shoulders: .7, withers: [0, .04, .13], lean: .30, bows: null, legs: [.34, .40] };
const LYING = { collar: [-.045, .272, .245], skull: [-.045, .445, .265], slant: [.44, .78, .44], shoulders: .9, withers: [.028, .065, .150], lean: 0, bows: .45, legs: [.10, .20] };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], less = (a, b) => a.map((v, i) => v - b[i]);
const alongNeck = (neck, p) => dot3(less(p, neck.collar), neck.slant) / dot3(less(neck.skull, neck.collar), neck.slant); // 0 at the collar, 1 where the skull begins
// neckBend(p, n, bow, aside): bow: how far the shoulders, the neck and the head on it bend down; aside: how far she looks to the side; radians
function neckCode({ collar, skull, slant, shoulders, withers, lean, bows, legs }) {
  const v = a => `vec3(${a.map(n => n.toFixed(4))})`, f = n => n.toFixed(4), pitch = 'v = vec3(v.x, v.y * cos(a.x) - v.z * sin(a.x), v.z * cos(a.x) + v.y * sin(a.x));', yaw = 'v = neckRound(v, a.y);';
  return `
vec3 neckRound(vec3 v, float a) { return vec3(v.x * cos(a) + v.z * sin(a), v.y, v.z * cos(a) - v.x * sin(a)); }
vec2 neckTurn(float t, vec3 bow, float aside) { float b = clamp(t / ${f(shoulders)} + 1., 0., 1.), k = clamp(t, 0., 1.); return vec2(bow.x * b * (.5 + .5 * b) + bow.y * k + bow.z * smoothstep(.75, 1.15, t), aside * k); } // how a slice at t is turned
vec3 neckWay(vec3 v, vec2 a) { ${bows === null ? pitch + yaw : `${yaw} v = neckRound(v, ${f(-bows)}); ${pitch} v = neckRound(v, ${f(bows)});`} return v; }
vec3 neckBend(vec3 p, inout vec3 n, vec3 bow, float aside) {
  const vec3 C = ${v(collar)}, K = ${v(less(skull, collar))}, W = ${v(withers)}; const float S = ${f(shoulders)};
  float along = dot(p - C, ${v(slant)}) / ${f(dot3(less(skull, collar), slant))}, t = min(along, 1.), moves = smoothstep(${f(legs[0])}, ${f(legs[1])}, p.y);
  if (t <= -S || moves <= 0.) return p;
  vec3 was = C + (t < 0. ? W / S : K) * t, now = C - W; float s1 = (min(t, 0.) + S) / 4., s2 = max(t, 0.) / 6.; // each slice goes to its place on the curve, and turns with it
  for (int i = 0; i < 4; i++) now += neckWay(W / S * s1, neckTurn(-S + (float(i) + .5) * s1, bow, aside));
  for (int i = 0; i < 6; i++) { float u = (float(i) + .5) * s2; now += neckWay(K * s2, neckTurn(u, bow, aside)); now.x += ${f(lean)} * aside * u * s2; }
  vec2 a = neckTurn(along, bow, aside);
  n = normalize(mix(n, neckWay(n, a), moves) + 1e-5);
  return mix(p, now + neckWay(p - was, a), moves);
}
`;
}
const LEANS = [.020, .040], ASIDE = .635; // in the standing model her neck begins at this x and leans so far to the side, and her head looks aside, in radians: `straighten` takes both away
const ROUND = .82;                    // the furthest that head and neck together turn to one side, in radians
const FOLLOWS = [1.2, .74], AROUND = .85; // somebody further round than the first angle: she turns her body until it is only the second; radians a second
function straighten(object, mid) {
  object.traverse(o => {
    if (!o.isMesh || o.geometry.userData.straight) return;
    o.geometry.userData.straight = true; // the next place may get the same model again
    const { position: p, normal: n } = o.geometry.attributes;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i), t = clamp(alongNeck(STANDING, [0, y, z]), 0, 1);
      if (t <= 0 || z < .2) continue;
      const a = -ASIDE * t, c = Math.cos(a), s = Math.sin(a), pivot = STANDING.collar[2] + (STANDING.skull[2] - STANDING.collar[2]) * t, x = p.getX(i) - LEANS[0] - LEANS[1] * smooth(0, .9, t), w = z - pivot;
      p.setXYZ(i, mid + LEANS[0] * (1 - t) + x * c + w * s, y, pivot + w * c - x * s);
      n.setXYZ(i, n.getX(i) * c + n.getZ(i) * s, n.getY(i), n.getZ(i) * c - n.getX(i) * s);
    }
    p.needsUpdate = n.needsUpdate = true;
  });
}
export function createDeer(engine, { stand, shape }) {
  const u = { uStep: { value: 0 }, uWalk: { value: 0 }, uTurnHead: { value: 0 }, uNod: { value: new THREE.Vector3() }, uBreath: { value: 0 }, uTail: { value: 0 }, uSink: { value: 0 } };
  straighten(stand, shape.mid);
  const seat = belong(stand, engine.U, { radius: .50 }), group = new THREE.Group(), f = n => n.toFixed(4);
  group.add(stand, seat.shade);
  group.visible = false;
  stand.traverse(o => { o.frustumCulled = false; }); // the bent shape can leave its resting box
  // In a walk each foot is on the ground for more than half of the time, and they follow one another: hind left, front left, hind right, front right.
  bend(stand, 'deer', u, `
    { vec3 p = transformed; float front = step(0., p.z), left = step(${f(shape.mid)}, p.x), z0 = mix(${f(shape.hind)}, ${f(shape.fore)}, front);
      float near = 1. - smoothstep(.10, .19, abs(p.z - z0 + (1. - front) * .05)), leg = mix(1., near, smoothstep(${f(shape.belly - .08)}, ${f(shape.belly + .02)}, p.y)) * (1. - smoothstep(${f(shape.belly - .02)}, ${f(shape.hip + .02)}, p.y));
      float phase = fract(uStep + .5 * left + .25 * front), swing = phase < .62 ? mix(1., -1., phase / .62) : mix(-1., 1., smoothstep(0., 1., (phase - .62) / .38)), lift = phase < .62 ? 0. : sin((phase - .62) / .38 * 3.14159);
      float a = -swing * ${f(shape.swing)} * uWalk * leg, c = cos(a), s = sin(a); vec2 q = vec2(p.y - ${f(shape.hip)}, p.z - z0); p.y = ${f(shape.hip)} + q.x * c - q.y * s; p.z = z0 + q.x * s + q.y * c;
      float shin = (1. - smoothstep(${f(shape.knee * .75)}, ${f(shape.knee * 1.2)}, transformed.y)) * lift * uWalk; p.y += shin * .06; p.z -= shin * .09;
      p.y += uWalk * .008 * sin(uStep * 12.566) * (1. - leg);
      p.x = ${f(shape.mid)} + (p.x - ${f(shape.mid)}) * (1. + uBreath * smoothstep(${f(shape.belly)}, ${f(shape.hip)}, transformed.y) * smoothstep(.30, .05, abs(transformed.z)));
      p = neckBend(p, objectNormal, uNod, uTurnHead);
      p.x += uTail * .05 * smoothstep(${f(shape.tail)}, ${f(shape.tail - .05)}, transformed.z);
      // her legs fold under her and she goes down
      float under = max(0., ${f(shape.belly)} - p.y); p.z -= uSink * under * .75; p.y = p.y - uSink * (min(p.y, ${f(shape.belly)}) * .80);
      transformed = p; }`, null, neckCode(STANDING));

  const at = new THREE.Vector3(), path = [];
  let time = 0, turn = 0, speed = 0, step = 0, head = 0, nod = 0, wantedNod = 0, pull = 0, wantedPull = 0, low = 0, flick = 0, done = null, watch = true, pace = EASY, eats = 0, alone = 0, held = false, patience = 0, follows = false, round = 0;
  const ahead = [0, 0];
  return {
    group, at,
    get speed() { return speed; },
    appear(x, y, z, facing) { at.set(x, y, z); turn = facing; speed = eats = alone = pull = wantedPull = low = 0; u.uSink.value = 0; watch = true; held = follows = false; head = patience = round = 0; path.length = 0; group.visible = true; },
    vanish() { group.visible = false; path.length = 0; done = null; },
    stays(yes) { held = yes; if (yes) follows = false, round = 0; }, // she cannot turn round: only head and neck follow him
    get looks() { return head; }, // how far her head is turned from straight ahead, for tests
    struggle(much) { wantedPull = much; }, // something holds her: 0 she stands still, 1 she pulls with all her strength
    lower(much) { low = much; },           // lowers her head to somebody, 0 to 1
    sink(much) { u.uSink.value = much; },  // 0 stands, 1 lies on her folded legs
    get turn() { return turn; },
    // walks along these [x, z] points; `then` runs at the last one. how fast: metres a second
    walk(points, then, fast = EASY) { path.push(...points); done = then ?? null; watch = false; pace = fast; },
    // the same towards one point that may move from frame to frame
    go(x, z, fast) { ahead[0] = x; ahead[1] = z; path.length = 1; path[0] = ahead; watch = false; pace = fast; },
    stop() { if (!path.length) return; path.length = 0; watch = true; alone = 0; },
    watchPlayer(yes) { watch = yes; },
    update(dt, eye, floorAt) {
      if (!group.visible) return;
      time += dt;
      const goal = path[0];
      let wanted = 0;
      if (goal) {
        const dx = goal[0] - at.x, dz = goal[1] - at.z, d = Math.hypot(dx, dz), heading = Math.atan2(dx, dz);
        const off = Math.abs(Math.atan2(Math.sin(heading - turn), Math.cos(heading - turn)));
        turn = turnTo(turn, heading, dt * (1.9 + .5 * speed));
        wanted = off > 1 ? .30 : pace;
        if (d < .25) { path.shift(); if (!path.length) { const then = done; done = null; then?.(); } }
      }
      speed += (wanted - speed) * (1 - Math.exp(-dt * 3));
      at.x += Math.sin(turn) * speed * dt;
      at.z += Math.cos(turn) * speed * dt;
      at.y = floorAt(at.x, at.z);
      const long = 1 + .42 * Math.max(0, speed - EASY); // longer steps when she hurries
      step = (step + speed * dt / (shape.pace * long)) % 1; // the feet keep up with the ground
      u.uStep.value = step;
      u.uWalk.value = Math.min(1, speed / .8) * Math.min(1.45, 1 + .30 * Math.max(0, speed - EASY));
      // left standing for a while she lowers her head to the leaves, and now and then looks up again
      alone = speed < .1 ? alone + dt : 0;
      pull += (wantedPull - pull) * (1 - Math.exp(-dt * 5));
      if (pull > .02) { // short, hard steps that lead nowhere
        const jerk = Math.max(0, Math.sin(time * 5.3) + .6 * Math.sin(time * 8.9)) * pull;
        step = (step + dt * (.6 + 1.6 * jerk) * pull) % 1;
        u.uStep.value = step;
        u.uWalk.value = .75 * pull * Math.min(1, .3 + jerk);
      }
      if (low || u.uSink.value || wantedPull) alone = 0;
      if (alone > 7 && Math.random() < dt * .3) eats = eats ? 0 : 1;
      if (alone < 1) eats = 0;
      const towards = Math.atan2(eye.x - at.x, eye.z - at.z) - turn, side = Math.atan2(Math.sin(towards), Math.cos(towards));
      // whoever stands behind her makes her turn round with small steps; if she cannot, she does not twist her neck for him either
      const free = watch && !goal && !held && !eats && !low && !u.uSink.value && !wantedPull && pull < .05;
      patience = free && Math.abs(side) > FOLLOWS[0] ? patience + dt : 0;
      if (patience > .5) follows = true;
      if (!free || Math.abs(side) < FOLLOWS[1]) follows = false;
      round += ((follows ? 1 : 0) - round) * (1 - Math.exp(-dt * 5));
      if (round > .03) {
        turn += Math.sign(side) * AROUND * round * dt;
        step = (step + dt * .95 * round) % 1;
        u.uStep.value = step;
        u.uWalk.value = Math.max(u.uWalk.value, .42 * round);
      }
      const behind = smooth(1.7, 2.6, Math.abs(side));
      head += ((watch && !eats ? clamp(side, -ROUND, ROUND) * (1 - .75 * behind) : 0) - head) * (1 - Math.exp(-dt * 2.4));
      if (Math.random() < dt * .35) wantedNod = Math.random() < .5 ? 0 : (Math.random() - .3) * .16;
      nod += ((eats ? 1.15 + .06 * Math.sin(time * 7) : low ? low * .85 : wantedNod) - nod) * (1 - Math.exp(-dt * (eats ? 2 : low ? 1.6 : 4)));
      if (Math.random() < dt * .5) flick = 1;
      flick *= Math.exp(-dt * 3.2);
      u.uTurnHead.value = head;
      const deep = nod + .03 * Math.sin(step * Math.PI * 4) * u.uWalk.value, down = Math.max(0, deep);
      u.uNod.value.set(.70 * down, deep - .17 * down, -.30 * down); // shoulders, neck, and the head comes up a little again
      u.uTail.value = flick * Math.sin(time * 26);
      u.uBreath.value = .012 * Math.sin(time * 2.4);
      const sway = .035 * pull * Math.sin(time * 5.3);
      seat.place(at.x + sway * Math.cos(turn), at.y, at.z - sway * Math.sin(turn), turn + .06 * pull * Math.sin(time * 4.1));
    },
  };
}

// ---------- the deer, lying down ----------
// Her second model. She breathes, turns her head, lowers it on her leg and closes her eyes.
// `shape`, in metres in the model's own space, with her back along z and her chest at +z:
//   neck: [x, y, z] where it leaves the body      gaze: which way her head looks in the model, in radians from +z
//   eyes: two points      leg: [from, to] the part of her stretched leg that is hurt
// cloth: a shape made of a long band, wound around that leg, that appears from one end to the other
export function createLyingDeer(engine, { rest, cloth, shape }) {
  const v3 = p => new THREE.Vector3(...p), f = n => n.toFixed(4), [nx, ny, nz] = shape.neck;
  const u = { uNod: { value: new THREE.Vector3() }, uTurnHead: { value: 0 }, uBreath: { value: 0 }, uFlick: { value: 0 }, uAsleep: { value: 0 } };
  const uLids = { value: 0 }, uMuddy = { value: 0 }, uPaste = { value: 0 }, uEyes = { value: shape.eyes.map(v3) }, uLeg = { value: shape.leg.map(v3) };
  const seat = belong(rest, engine.U, { radius: .56 }), group = new THREE.Group();
  group.add(rest, seat.shade);
  group.visible = false;
  rest.rotation.order = 'YXZ';
  rest.traverse(o => { o.frustumCulled = false; });
  bend(rest, 'lying deer', u, `
    { vec3 p = transformed; float neck = smoothstep(${f(ny + .03)}, ${f(ny + .17)}, p.y) * max(smoothstep(${f(nz - .17)}, ${f(nz - .09)}, p.z), smoothstep(${f(ny + .11)}, ${f(ny + .16)}, p.y)); // whatever is higher than her back is head
      float body = smoothstep(.02, .20, p.y) * (1. - neck); p.x += (p.x - ${f(nx)}) * uBreath * body * smoothstep(-.45, -.10, p.z); p.y += uBreath * .10 * body;
      float ear = smoothstep(.515, .60, transformed.y); p.y += uFlick * .02 * ear; ear *= uAsleep; p.xz = mix(p.xz, vec2(-.015, .285), ear * .42); p.y -= ear * .035; // asleep, her ears hang
      transformed = neckBend(p, objectNormal, uNod, uTurnHead); }`, {
    uniforms: { uLids, uMuddy, uPaste, uEyes, uLeg },
    declare: 'uniform float uLids, uMuddy, uPaste; uniform vec3 uEyes[2], uLeg[2];',
    colour: `for (int i = 0; i < 2; i++) { // the lids come down over the eyes
        vec3 q = vP - uEyes[i]; float inside = smoothstep(.021, .015, length(q * vec3(1., 1.25, 1.))), edge = mix(.018, -.013, uLids), down = smoothstep(edge - .003, edge + .001, q.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.010, .006, .004), vec3(.17, .085, .036), smoothstep(.001, .006, q.y - edge)), inside * down * step(.02, uLids)); }
      { vec3 a = uLeg[1] - uLeg[0]; float t = clamp(dot(vP - uLeg[0], a) / dot(a, a), 0., 1.), d = distance(vP, uLeg[0] + a * t), n = nz(vP.xz * 3.1 + vP.y * 2.3).r, m = nz(vP.xy * 7.7 + vP.z * 5.).g;
        float on = smoothstep(.050, .028, d + (n - .5) * .02) * smoothstep(-.02, .12, t + (m - .5) * .2) * smoothstep(1.02, .88, t + (n - .5) * .2);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.030, .017, .010), vec3(.085, .030, .018), smoothstep(.45, .65, m)), on * uMuddy * .75 * smoothstep(.38, .62, n * .5 + m * .6));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.16, .17, .03), vec3(.42, .27, .03), m), on * smoothstep(0., .25, uPaste * 1.25 - m * .6)); }`,
    rough: '',
  }, neckCode(LYING));

  // the band is part of the model, so that it goes wherever she is carried
  const clothSeat = belong(cloth, engine.U, { radius: .1 });
  const band = [];
  cloth.traverse(o => { if (o.isMesh) { o.frustumCulled = false; band.push([o.geometry, o.geometry.index.count]); } });
  rest.add(cloth);
  const at = new THREE.Vector3(), wound = new THREE.Vector3(), middle = v3(shape.leg[0]).add(v3(shape.leg[1])).multiplyScalar(.5);
  let time = 0, head = 0, nod = 0, lids = 0, flick = 0, sleep = 0, tired = 0, blink = 0, fast = 1, wantedNod = 0, watch = true, indoors = false;
  const lying = {
    group, at, muddy: uMuddy, paste: uPaste,
    vanish() { group.visible = false; },
    // lean, roll: tilted in his arms; shade: false while she is carried
    place(x, y, z, turn, lean = 0, roll = 0, shade = true) {
      at.set(x, y, z);
      group.visible = true;
      seat.place(x, y, z, turn);
      seat.shade.visible = shade;
      rest.rotation.x = lean;
      rest.rotation.z = roll;
    },
    // In his arms, low in the view. step: -1 to 1, the swing of his walk. k: from 0, where she lay (`was`: x, y, z, turn), to 1, lifted up
    carry(camera, yaw, pitch, step, k = 1, was = null) {
      const ahead = .60, tip = clamp(pitch, -.5, .25) * .55, x = camera.position.x - .02 * Math.cos(yaw) - ahead * Math.sin(yaw), z = camera.position.z + .02 * Math.sin(yaw) - ahead * Math.cos(yaw); // she moves with his body, and only half as much with his eyes
      const y = camera.position.y - .70 + ahead * Math.tan(tip) + .010 * step, facing = yaw - Math.PI * .5 - .45; // across his arms, her head to the left, where no buttons are
      if (!was || k >= 1) { lying.place(x, y, z, facing, 0, .06 + .015 * step, false); return; }
      lying.place(was.x + (x - was.x) * k, was.y + (y - was.y) * k, was.z + (z - was.z) * k, was.turn + Math.atan2(Math.sin(facing - was.turn), Math.cos(facing - was.turn)) * k, 0, .06 * k, k < .05);
    },
    indoors(yes) { if (yes !== indoors) { seat.setIndoors(indoors = yes); clothSeat.setIndoors(yes); } },
    bandage(share) { cloth.visible = share > 0; for (const [g, n] of band) g.setDrawRange(0, Math.floor(share * n / 3) * 3); },
    sleep(much) { sleep = much; },      // 0 awake, 1 fast asleep
    tired(much) { tired = much; },      // how low she lets her head hang
    breathe(quick) { fast = quick; },   // 1 calm, 2 afraid
    watchPlayer(yes) { watch = yes; },
    stir() { flick = 1; },
    get looks() { return head + shape.gaze; }, // how far her head is turned from straight ahead, for tests
    get wound() { rest.updateMatrixWorld(); return wound.copy(middle).applyMatrix4(rest.matrixWorld); },
    reset() { sleep = tired = head = nod = lids = 0; fast = 1; watch = true; uMuddy.value = 1; uPaste.value = 0; lying.bandage(0); group.visible = false; lying.indoors(false); },
    update(dt, eye) {
      if (!group.visible) return;
      time += dt;
      // Her head may go this far from straight ahead, and no further; for somebody behind her she does not twist it. Tired, she lets it be.
      const towards = Math.atan2(eye.x - at.x, eye.z - at.z) - rest.rotation.y, side = Math.atan2(Math.sin(towards), Math.cos(towards)), behind = smooth(1.7, 2.6, Math.abs(side));
      const looks = clamp(side, -.55, .92) * (1 - behind) + .42 * behind, easy = .8 * tired;
      head += ((watch && sleep < .3 ? looks * (1 - easy) + .74 * easy - shape.gaze : -.35 * sleep) - head) * (1 - Math.exp(-dt * 1.8));
      if (Math.random() < dt * .3) wantedNod = (Math.random() - .3) * .10;
      nod += (wantedNod * (1 - sleep) + .45 * tired * (1 - sleep) + 1.48 * ease(sleep) - nod) * (1 - Math.exp(-dt * 1.5));
      if (Math.random() < dt * .28) blink = .22;
      blink = Math.max(0, blink - dt);
      lids += (Math.max(blink > 0 ? 1 : 0, ease(clamp(sleep * 1.6 - .1, 0, 1)), .35 * tired) - lids) * (1 - Math.exp(-dt * (blink > 0 ? 26 : 9)));
      if (Math.random() < dt * .4 * (1 - sleep)) flick = 1;
      flick *= Math.exp(-dt * 5);
      u.uTurnHead.value = head;
      u.uNod.value.set(.50 * nod, .92 * nod, -.50 * nod); // shoulders, neck, and the head comes up a little again
      u.uAsleep.value = clamp(nod * .7, 0, 1);
      uLids.value = lids;
      u.uFlick.value = flick * Math.sin(time * 30);
      u.uBreath.value = .035 * Math.sin(time * (1.5 + 2.6 * (fast - 1))) * (1 + .4 * (fast - 1));
    },
  };
  return lying;
}

// ---------- the baby elephant ----------
// Bent in the graphics chip like the deer. `shape` in metres, in the model's own space, looking along +z:
//   mid, fore, hind, hip, belly, knee, swing, pace: as for the deer
//   trunk: [x, y, z, length] where it leaves the face, hanging straight down      ear: how far from the middle the ears begin
//   size: so many times as large as the model; `shape` stays in the metres of the model
//   split: z between the hind and the front legs      chin: z from where on the front of the face belongs to the trunk      ears: z where they begin, are whole, are whole still and end, and the height where they begin and are whole
//   tail: z where it begins and is whole      rump: what hangs further back than this is no leg      round: how large the shade under her is      (all of these only if the model is not built like the small one)
//   neck: z where the head begins to turn      mud: five points [x, y, z] on the skin with patches of mud
const PATCH = .265; // radius of a patch of mud
export function createElephant(engine, { stand, shape, sound, size = 1 }) {
  const f = n => n.toFixed(4), number = names => Object.fromEntries(names.map(n => [n, { value: 0 }]));
  const u = number(['uStep', 'uWalk', 'uLook', 'uLift', 'uSwing', 'uFlap', 'uTail', 'uBreath', 'uShift']);
  const uMud = { value: [1, 1, 1, 1, 1] }, uSoaked = { value: 0 }, uMudAt = { value: shape.mud.map(p => new THREE.Vector3(...p)) };
  const { split = -.15, rump = -9, chin = [shape.trunk[2] - .15, shape.trunk[2] - .07], ears = [.13, .25, .38, .50, .80, .90], tail: tailAt = [-.70, -.80], round = .85 } = shape;
  const seat = belong(stand, engine.U, { radius: round * size }), group = new THREE.Group(), [tx, ty, tz, long] = shape.trunk;
  stand.scale.setScalar(size);
  group.add(stand, seat.shade);
  group.visible = false;
  stand.traverse(o => { o.frustumCulled = false; });
  bend(stand, 'elephant' + shape.trunk.join(), u, `
    { vec3 p = transformed; float front = step(${f(split)}, p.z), left = step(${f(shape.mid)}, p.x), z0 = mix(${f(shape.hind)}, ${f(shape.fore)}, front);
      // the trunk is bent into an arc: uLift is how far its tip turns up, in radians
      float s = ${f(ty)} - p.y, trunk = smoothstep(${f(chin[0])}, ${f(chin[1])}, p.z) * step(0., s);
      if (trunk > 0.) { float th = uLift * s / ${f(long)}, e = p.z - ${f(tz)}, r = abs(uLift) < .01 ? s : sin(th) / uLift * ${f(long)}, o = abs(uLift) < .01 ? 0. : (1. - cos(th)) / uLift * ${f(long)};
        p.yz = mix(p.yz, vec2(${f(ty)} - r + e * sin(th), ${f(tz)} + o + e * cos(th)), trunk); p.x += uSwing * s * s / ${f(long)} * trunk; }
      // four legs, as with the deer: never more than one in the air
      float near = 1. - smoothstep(.12, .24, abs(transformed.z - z0)), leg = mix(1., near, smoothstep(${f(shape.belly - .08)}, ${f(shape.belly + .02)}, transformed.y)) * (1. - smoothstep(${f(shape.belly - .04)}, ${f(shape.hip + .04)}, transformed.y)) * (1. - step(${f(shape.neck)}, transformed.z)) * step(${f(rump)}, transformed.z);
      float phase = fract(uStep + .5 * left + .25 * front), swing = phase < .68 ? mix(1., -1., phase / .68) : mix(-1., 1., smoothstep(0., 1., (phase - .68) / .32)), lift = phase < .68 ? 0. : sin((phase - .68) / .32 * 3.14159);
      float a = -swing * ${f(shape.swing)} * uWalk * leg, c = cos(a), n = sin(a); vec2 q = vec2(p.y - ${f(shape.hip)}, p.z - z0); p.y = mix(p.y, ${f(shape.hip)} + q.x * c - q.y * n, leg); p.z = mix(p.z, z0 + q.x * n + q.y * c, leg);
      p.y += leg * lift * uWalk * .05 * (1. - smoothstep(${f(shape.knee)}, ${f(shape.belly)}, transformed.y));
      // breath, weight from side to side, ears, tail, and the head that turns
      float up = smoothstep(${f(shape.belly - .1)}, ${f(shape.hip + .2)}, transformed.y), side = transformed.x - ${f(shape.mid)};
      p.x += side * uBreath * up * smoothstep(.4, 0., abs(transformed.z)) + uShift * up; p.y += uWalk * .010 * sin(uStep * 12.566) * up;
      p.x += sign(side) * uFlap * .12 * smoothstep(${f(shape.ear)}, ${f(shape.ear + .11)}, abs(side)) * smoothstep(${f(ears[0])}, ${f(ears[1])}, transformed.z) * smoothstep(${f(ears[3])}, ${f(ears[2])}, transformed.z) * smoothstep(${f(ears[4])}, ${f(ears[5])}, transformed.y);
      p.x += uTail * .10 * smoothstep(${f(tailAt[0])}, ${f(tailAt[1])}, transformed.z) * smoothstep(.85, .35, transformed.y);
      float w = uLook * smoothstep(${f(shape.neck)}, ${f(shape.neck + .22)}, transformed.z), k = cos(w), l = sin(w); vec2 h = vec2(p.x - ${f(shape.mid)}, p.z - ${f(shape.neck)}); if (transformed.z > ${f(shape.neck)}) p.xz = vec2(${f(shape.mid)} + h.x * k + h.y * l, ${f(shape.neck)} + h.y * k - h.x * l);
      transformed = p; }`, {
    uniforms: { uMud, uSoaked, uMudAt },
    declare: 'uniform float uMud[5], uSoaked; uniform vec3 uMudAt[5]; float mud = 0.;',
    // the mud goes in blotches, not all at once
    colour: `{ float a = nz(vP.xy * .62 + vP.z * .47).r, b = nz(vP.zy * 1.7 + vP.x * 1.3).g, c = nz(vP.xz * 4.3 + vP.y * 3.1).b, crust = 0.;
      for (int i = 0; i < 5; i++) { float edge = distance(vP, uMudAt[i]) + (a - .5) * .26 + (b - .5) * .16 + (c - .5) * .05, left = uMud[i] * 1.25 - b * .62 - c * .40; mud = max(mud, smoothstep(${f(PATCH + .012)}, ${f(PATCH - .012)}, edge) * smoothstep(0., .07, left)); crust = max(crust, smoothstep(${f(PATCH - .10)}, ${f(PATCH)}, edge)); }
      vec3 dried = mix(vec3(.020, .010, .005), vec3(.072, .037, .017), clamp(c * .75 + b * .35 - .1, 0., 1.)) * mix(1.25, .8, crust); diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .40 * uSoaked), dried * (1. - .45 * uSoaked), mud); }`,
    rough: 'roughnessFactor = mix(mix(roughnessFactor, .30, uSoaked * .8), mix(.95, .5, uSoaked), mud);',
  });

  // Her skin around each patch of mud, so that a palm can lie on it: every point near by, as steps aside, up and out from the middle of the patch
  const skins = shape.mud.map(m => {
    const near = [], out = new THREE.Vector3(), up = new THREE.Vector3(), aside = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), middle = new THREE.Vector3(...m);
    stand.traverse(o => { if (!o.isMesh) return; const { position, normal } = o.geometry.attributes; for (let i = 0; i < position.count; i++) if (p.fromBufferAttribute(position, i).sub(middle).lengthSq() < .28 ** 2) near.push([p.clone(), n.fromBufferAttribute(normal, i).clone()]); });
    for (const [q, w] of near) if (q.lengthSq() < .12 ** 2) out.add(w);
    if (out.lengthSq() < .01) out.set(Math.sign(m[0]), 0, 0);
    out.normalize();
    up.set(0, Math.abs(out.y) > .8 ? 0 : 1, Math.abs(out.y) > .8 ? 1 : 0).addScaledVector(out, -(Math.abs(out.y) > .8 ? out.z : out.y)).normalize();
    aside.crossVectors(up, out);
    return { out, up, aside, points: near.filter(([, w]) => w.dot(out) > .25).map(([q, w]) => ({ a: q.dot(aside), b: q.dot(up), c: q.dot(out), n: w })) };
  });
  const at = new THREE.Vector3(), path = [], tip = new THREE.Vector3();
  let time = 0, turn = 0, speed = 0, step = 0, look = 0, lift = 0, wantedLift = 0, spraying = -1, ear = 0, wantedEar = 0, tail = 0, done = null, busy = null, joy = 0, pace = .75, fear = 0, meal = Math.random() * 5;
  const feeds = () => { const long = beast.mood === 'drinks' ? 5.2 : 3.9, k = ((time + meal) % long) / long; return k < .48 ? -.30 : k < .92 ? 2.75 : .4; }; // down, up to the mouth, and a pause
  const local = (x, y, z, out) => out.set(at.x + (x * Math.cos(turn) + z * Math.sin(turn)) * size, at.y + y * size, at.z + (z * Math.cos(turn) - x * Math.sin(turn)) * size);
  const beast = {
    group, at, mud: uMud.value, wet: uSoaked,
    mood: '',                      // 'eats': her trunk goes to the ground and to her mouth; 'drinks': the same, more slowly
    fears: 0,                      // 1: she spreads her ears
    get speed() { return speed; },
    halts() { path.length = 0; done = null; }, // stays where she is
    get turn() { return turn; },
    get spraying() { return spraying >= 0; },
    appear(x, y, z, facing) { at.set(x, y, z); turn = facing; speed = joy = 0; spraying = -1; path.length = 0; group.visible = true; },
    vanish() { group.visible = false; path.length = 0; done = null; },
    // fast: metres a second, if she is in a hurry
    walk(points, then, fast = .75) { path.push(...points); done = then ?? null; pace = fast; },
    // towards one point that may move from frame to frame
    runTo(x, z, fast) { path.length = 0; path.push([x, z]); done = null; pace = fast; },
    // where patch i is in the world, and the tip of the trunk
    patch(i, out) { return local(...shape.mud[i], out); },
    // Her skin near patch i, `a` metres aside and `b` up from its middle, and in `out` the way that points away from her there. Her head turns, and her brow with it.
    skin(i, a, b, spot, out) {
      const { points, aside, up, out: away } = skins[i], [mx, my, mz] = shape.mud[i];
      let sum = 1e-6, c = 0;
      out.copy(away).multiplyScalar(1e-6);
      for (const p of points) { const w = Math.exp(-((p.a - a) ** 2 + (p.b - b) ** 2) * 260); sum += w; c += w * p.c; out.addScaledVector(p.n, w); }
      out.normalize();
      let x = mx + aside.x * a + up.x * b + away.x * c / sum, y = my + aside.y * a + up.y * b + away.y * c / sum, z = mz + aside.z * a + up.z * b + away.z * c / sum;
      const w = look * smooth(shape.neck, shape.neck + .22, z), k = Math.cos(w), l = Math.sin(w), hx = x - shape.mid, hz = z - shape.neck;
      if (z > shape.neck) { x = shape.mid + hx * k + hz * l; z = shape.neck + hz * k - hx * l; out.set(out.x * k + out.z * l, out.y, out.z * k - out.x * l); }
      out.set(out.x * Math.cos(turn) + out.z * Math.sin(turn), out.y, out.z * Math.cos(turn) - out.x * Math.sin(turn));
      return local(x, y, z, spot);
    },
    trunkTip(out = tip) { const th = lift, r = Math.abs(th) < .01 ? long : Math.sin(th) / th * long, o = Math.abs(th) < .01 ? 0 : (1 - Math.cos(th)) / th * long; return local(tx + Math.sin(look) * (tz + o - shape.neck), ty - r, shape.neck + Math.cos(look) * (tz + o - shape.neck), out); },
    flap() { wantedEar = 1; ear = .4; },
    rejoice(seconds) { joy = seconds; }, // swings her trunk and flaps, quite pleased with herself
    // raises her trunk; `then` runs when the water comes out
    spray(then) { if (spraying < 0) { spraying = 0; busy = then ?? null; } },
    update(dt, eye, floorAt) {
      if (!group.visible) return;
      time += dt;
      let wanted = 0;
      const goal = path[0], towards = Math.atan2(eye.x - at.x, eye.z - at.z);
      if (goal) {
        const dx = goal[0] - at.x, dz = goal[1] - at.z, heading = Math.atan2(dx, dz), off = Math.abs(Math.atan2(Math.sin(heading - turn), Math.cos(heading - turn)));
        turn = turnTo(turn, heading, dt * (1.1 + .5 * (pace - .75)) / Math.sqrt(size));
        wanted = off > .9 && pace < 2 ? .15 : pace;
        if (Math.hypot(dx, dz) < .25) { path.shift(); if (!path.length) { const then = done; done = null; then?.(); } }
      } else if (spraying >= 0) turn = turnTo(turn, towards, dt * .9);
      speed += (wanted - speed) * (1 - Math.exp(-dt * 2.5));
      at.x += Math.sin(turn) * speed * dt;
      at.z += Math.cos(turn) * speed * dt;
      at.y = floorAt(at.x, at.z);
      step = (step + speed * dt / (shape.pace * size * (1 + .28 * Math.max(0, speed - .75)))) % 1; // longer steps when she runs
      const side = Math.atan2(Math.sin(towards - turn), Math.cos(towards - turn));
      look += (clamp(goal ? 0 : side, -.62, .62) - look) * (1 - Math.exp(-dt * 2.2));
      joy = Math.max(0, joy - dt);
      wantedLift = joy > 0 ? 1.1 + .9 * Math.sin(time * 5) : beast.mood && speed < .2 ? feeds() : .22 + .16 * Math.sin(time * .7);
      if (spraying >= 0) { // draws breath, throws the trunk up, and blows
        const before = spraying;
        spraying += dt;
        wantedLift = spraying < .35 ? -.35 : 2.35;
        if (before < .62 && spraying >= .62) { sound.play('spray', .9); busy?.(); busy = null; }
        if (spraying > 1.5) spraying = -1;
      }
      lift += (wantedLift - lift) * (1 - Math.exp(-dt * (spraying >= 0 ? 11 : 4)));
      if (Math.random() < dt * (joy > 0 ? 3 : .45)) wantedEar = 1;
      ear += (wantedEar - ear) * (1 - Math.exp(-dt * 10));
      if (ear > .9) wantedEar = 0;
      fear += (beast.fears - fear) * (1 - Math.exp(-dt * 5));
      if (Math.random() < dt * .4) tail = 1;
      tail *= Math.exp(-dt * 1.4);
      u.uStep.value = step;
      u.uWalk.value = Math.min(1, speed / (.6 * Math.sqrt(size)));
      u.uLook.value = look;
      u.uLift.value = lift;
      u.uSwing.value = .22 * Math.sin(time * 1.1) * (1 - Math.min(1, Math.abs(lift - .2)));
      u.uFlap.value = Math.max(ear, fear);
      u.uTail.value = tail * Math.sin(time * 9);
      u.uBreath.value = .010 * Math.sin(time * 1.9);
      u.uShift.value = .018 * Math.sin(time * .55) * (1 - u.uWalk.value);
      seat.place(at.x, at.y, at.z, turn);
    },
  };
  return beast;
}

// ---------- the cow ----------
// She has a skeleton and bought movements (see docs/MODELS.md): idle with her head low, idle2 with it up, toss, stamp.
// Her neck is turned on top of them, so that she can look at somebody. She walks in code: the bought walk tore her skin at the flank.
// A bullock has the same bones and movements, so he is made here too: createCow(engine, await loadModel('bullock'), { tint: [1, 1, 1] })
// Each leg: its bones from the top down, and when in the step it swings, from 0 to 1 (hind left, front left, hind right, front right)
const COW_LEGS = [[['LeftUpLeg', 'LeftLeg', 'LeftHindFoot'], 0, -1], [['LeftArm', 'LeftForeArm', 'LeftFrontFoot'], .25, 1], [['RightUpLeg', 'RightLeg', 'RightHindFoot'], .5, -1], [['RightArm', 'RightForeArm', 'RightFrontFoot'], .75, 1]];
const COW_STRIDE = .92, COW_SWINGS = .30; // metres for a whole step of all four; how far a leg swings, in radians
export function createCow(engine, model, { bright = .80, tint = [1.13, .93, .97] } = {}) {
  const { object, mixer, clips } = model, group = new THREE.Group(), seat = belong(object, engine.U, { radius: 1.05 }), bones = {};
  object.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.material.metalness = 0;
    o.material.color.multiply(new THREE.Color(...tint).multiplyScalar(bright));
  });
  group.add(object, seat.shade);
  for (const name in clips) clips[name].tracks = clips[name].tracks.filter(track => !/Tail\d/.test(track.name)); // the bought movements bend the root of her tail into a lump: it swings in code
  const tail = ['Tail1', 'Tail2', 'Tail3'].map(name => ({ bone: bones[name], was: bones[name].quaternion.clone() })), back = new THREE.Vector3();
  for (const name of ['toss', 'stamp']) { const a = mixer.clipAction(clips[name]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
  const neck = [['Neck', .34], ['Neck1', .33], ['Head', .33]].map(([name, share]) => ({ bone: bones[name], share, was: bones[name].quaternion.clone() }));
  const at = new THREE.Vector3(), parent = new THREE.Quaternion(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const legs = COW_LEGS.map(([names, phase, knee]) => ({ phase, knee, bones: names.map(name => ({ bone: bones[name], was: bones[name].quaternion.clone() })) })), side = new THREE.Vector3(), path = [];
  let step = 0, walks = 0, pace = .9, done = null, floorOf = null; // step: where in the step she is; walks: 0 to 1
  let skin = null;
  object.traverse(o => { if (o.isSkinnedMesh) skin = o; });
  // Something that hangs on her skin and has to go with it: `follow(x, y, z, near)` takes the corners of the skin around that point,
  // and from then on hang.x, .y, .z say how far they have moved, and hang.tip how far they lean, all seen from herself
  const hangs = [], corner = new THREE.Vector3(), inverse = new THREE.Matrix4();
  function measure(h) {
    inverse.copy(object.matrixWorld).invert();
    for (const side of h.sides) {
      side.now.set(0, 0, 0);
      for (const i of side.of) side.now.add(skin.getVertexPosition(i, corner).applyMatrix4(skin.matrixWorld).applyMatrix4(inverse));
      side.now.divideScalar(side.of.length);
    }
  }
  function follow(x, y, z, near) {
    const p = skin.geometry.attributes.position, found = [];
    mixer.stopAllAction();
    mixer.clipAction(clips.idle).reset().play();
    mixer.update(0);
    object.updateMatrixWorld(true);
    inverse.copy(object.matrixWorld).invert();
    for (let i = 0; i < p.count; i++) { skin.getVertexPosition(i, corner).applyMatrix4(skin.matrixWorld).applyMatrix4(inverse); if (corner.distanceTo(back.set(x, y, z)) < near) found.push([i, corner.z]); }
    const half = side => found.filter(([, cz]) => cz > z === side).filter((_, k, list) => k % Math.ceil(list.length / 10) === 0).map(([i]) => i); // ten in front, ten behind are enough
    const hang = { x: 0, y: 0, z: 0, tip: 0, sides: [true, false].map(side => ({ of: half(side), was: new THREE.Vector3(), now: new THREE.Vector3() })) };
    measure(hang);
    for (const side of hang.sides) side.was.copy(side.now);
    hangs.push(hang);
    return hang;
  }
  let turn = 0, playing = null, calm = 'idle', left = 0, looks = false, look = 0, time = 0;
  function play(name, fade = .5) {
    const a = mixer.clipAction(clips[name]);
    if (a === playing) return;
    a.reset().play();
    if (playing) playing.crossFadeTo(a, fade, false);
    playing = a;
  }
  // she follows her path, and her legs follow her
  function goes(dt) {
    if (path.length) {
      const [x, z] = path[0], dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz), off = Math.atan2(Math.sin(Math.atan2(dx, dz) - turn), Math.cos(Math.atan2(dx, dz) - turn));
      turn += clamp(off, -1, 1) * (1 - Math.exp(-dt * 2.2));
      const m = pace * walks * Math.max(.25, Math.cos(off)) * dt;
      at.x += Math.sin(turn) * m; at.z += Math.cos(turn) * m; at.y = floorOf(at.x, at.z);
      step = (step + m / COW_STRIDE) % 1;
      if (d < .35 || (d < .9 && Math.abs(off) > 1.2)) { path.shift(); if (!path.length) { const then = done; done = null; then?.(); } }
      seat.place(at.x, at.y + .010 * walks * Math.sin(step * 12.57), at.z, turn);
    }
    walks += ((path.length ? 1 : 0) - walks) * (1 - Math.exp(-dt * 4));
    if (walks < .01) return;
    object.updateMatrixWorld(true);
    side.set(Math.cos(turn), 0, -Math.sin(turn));
    for (const { phase, knee, bones: [top, low, foot] } of legs) { // two thirds of the time the foot is on the ground and goes back evenly
      const k = (step + phase) % 1, on = k < .64, t = on ? k / .64 : (k - .64) / .36, a = on ? lerp(1, -1, t) : -Math.cos(t * Math.PI), lift = on ? 0 : Math.sin(t * Math.PI);
      swings(top, -a * COW_SWINGS * walks - .22 * lift * walks); swings(low, knee * .62 * lift * walks); swings(foot, -knee * .55 * lift * walks + a * .16 * walks);
    }
  }
  function swings({ bone }, angle) {
    bone.parent.getWorldQuaternion(parent);
    q.setFromAxisAngle(side, angle).multiply(parent).premultiply(parent.invert());
    bone.quaternion.premultiply(q);
    bone.updateMatrixWorld(true);
  }
  return {
    group, object, at,
    get turn() { return turn; },
    get look() { return look; }, // how far her head is turned, for tests
    get busy() { return left > 0; }, // she stamps or tosses her head
    get walking() { return path.length > 0; },
    // walks along these [x, z] points; `then` runs at the last one. floor(x, z): how high the ground is
    walk(points, floor, then, speed = .9) { path.length = 0; path.push(...points); floorOf = floor; done = then ?? null; pace = speed; },
    follow,
    stand(x, y, z, way) { at.set(x, y, z); turn = way; look = 0; looks = false; left = 0; calm = 'idle'; path.length = 0; walks = 0; done = null; mixer.stopAllAction(); playing = null; play('idle', 0); mixer.update(Math.random() * 3); seat.place(x, y, z, way); },
    rests(name) { calm = name; },      // what she does while nothing happens
    does(name) { play(name, .25); left = clips[name].duration * .92; },
    watch(yes) { looks = yes; },       // turns her head to the player
    update(dt, eye) {
      if (left > 0) left -= dt; else play(calm);
      if (!playing) play('idle', 0);
      for (const n of neck) n.bone.quaternion.copy(n.was); // see people.js: a movement that has ended does not do this
      for (const l of legs) for (const b of l.bones) b.bone.quaternion.copy(b.was);
      mixer.update(dt);
      for (const n of neck) n.was.copy(n.bone.quaternion);
      for (const l of legs) for (const b of l.bones) b.was.copy(b.bone.quaternion);
      goes(dt);
      const side = Math.atan2(eye.x - at.x, eye.z - at.z) - turn, wanted = looks ? clamp(Math.atan2(Math.sin(side), Math.cos(side)), -1.15, 1.15) : 0;
      look += (wanted - look) * (1 - Math.exp(-dt * 2.6));
      object.updateMatrixWorld(true);
      time += dt;
      for (const h of hangs) {
        measure(h);
        const [f, b] = h.sides;
        h.x = (f.now.x - f.was.x + b.now.x - b.was.x) / 2; h.y = (f.now.y - f.was.y + b.now.y - b.was.y) / 2; h.z = (f.now.z - f.was.z + b.now.z - b.was.z) / 2;
        h.tip = Math.atan2(b.now.y - f.now.y, f.now.z - b.now.z) - Math.atan2(b.was.y - f.was.y, f.was.z - b.was.z);
      }
      back.set(Math.sin(turn), 0, Math.cos(turn));
      tail.forEach(({ bone, was }, i) => { // it swings to the side, and now and then harder, at a fly
        const much = .05 + .16 * Math.max(0, Math.sin(time * .47) * Math.sin(time * .31 + 1));
        bone.quaternion.copy(was);
        bone.parent.getWorldQuaternion(parent);
        q.setFromAxisAngle(back, much * Math.sin(time * 2.1 - i * .8)).multiply(parent).premultiply(parent.invert());
        bone.quaternion.premultiply(q);
        bone.updateMatrixWorld(true);
      });
      if (Math.abs(look) < .002) return;
      for (const { bone, share } of neck) {
        bone.parent.getWorldQuaternion(parent);
        q.setFromAxisAngle(up, look * share).multiply(parent).premultiply(parent.invert());
        bone.quaternion.premultiply(q);
        bone.updateMatrixWorld(true);
      }
    },
  };
}
