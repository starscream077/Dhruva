// The animals: what makes them seem alive. Each function takes finished 3D models and gives back an animal that a place can
// send somewhere and must update every frame. Nothing here knows about the story.
import * as THREE from 'three';
import { belong } from './lit.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = k => k * k * (3 - 2 * k);
const turnTo = (from, to, step) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -step, step); };

// Bends a model in the graphics chip while it moves. `code` may change `transformed`, a point of the model in its own space.
// Call it after belong().
function bend(object, name, uniforms, code) {
  object.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, before = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'belong-' + name;
    m.onBeforeCompile = s => {
      before(s);
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\n' + Object.keys(uniforms).map(u => `uniform float ${u};`).join(' '))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code);
    };
  });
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
  let time = 0, air = -1, lasts = 1, turn = 0, wantedTurn = 0, bob = 0, tilt = 0, wantedTilt = 0, nextLook = 2, sway = 0, landed = null, beat = 0;

  return {
    group, at,
    get flying() { return air >= 0; },
    sitAt(x, y, z, facing) { at.set(x, y, z); turn = wantedTurn = facing; air = -1; sit.visible = true; fly.visible = false; landed = null; },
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
// It never walks: it hops, squashes a little as it lands, and sits again.
export function createMonkey(engine, { sit, sound }) {
  const seat = belong(sit, engine.U, { radius: .30 }), group = new THREE.Group();
  group.add(sit, seat.shade);
  group.visible = false;
  sit.rotation.order = 'YXZ';
  const at = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), path = [];
  let time = 0, air = -1, lasts = 1, squash = 0, turn = 0, facing = null, lean = 0, wantedLean = 0, glance = 0, nextGlance = 2, done = null, wait = 0;

  function next() {
    const p = path.shift();
    if (!p) { done?.(); done = null; return; }
    from.copy(at);
    to.set(...p);
    lasts = clamp(from.distanceTo(to) / 3.4, .34, .8);
    air = 0;
  }
  return {
    group, at,
    get busy() { return air >= 0 || path.length > 0; },
    appear(x, y, z) { at.set(x, y, z); group.visible = true; seat.place(x, y, z, turn); },
    vanish() { group.visible = false; path.length = 0; air = -1; done = null; },
    // hops from point to point; `then` runs at the last one
    hop(points, then) { path.push(...points); done = then ?? null; if (air < 0) next(); },
    face(x, z) { facing = [x, z]; },
    bow(to) { wantedLean = to; }, // leans forward by this many radians, for example to sniff at something
    chatter() { sound.play('monkey', .6); squash = .5; },
    update(dt, eye) {
      if (!group.visible) return;
      time += dt;
      if (air >= 0) {
        air = Math.min(1, air + dt / lasts);
        at.lerpVectors(from, to, air);
        at.y += Math.sin(air * Math.PI) * (.18 + .13 * from.distanceTo(to));
        turn = turnTo(turn, Math.atan2(to.x - from.x, to.z - from.z), dt * 12);
        if (air === 1) { air = -1; squash = 1; wait = .10 + Math.random() * .12; }
      } else if (wait > 0 && (wait -= dt) <= 0 && (path.length || done)) next();
      else {
        nextGlance -= dt;
        if (nextGlance < 0) { nextGlance = 1.2 + Math.random() * 3; glance = Math.random() < .55 ? 0 : (Math.random() - .5) * 1.6; }
        const [x, z] = facing ?? [eye.x, eye.z];
        turn = turnTo(turn, Math.atan2(x - at.x, z - at.z) + glance * (facing ? 0 : 1), dt * 5);
      }
      squash *= Math.exp(-dt * 9);
      lean += (wantedLean - lean) * (1 - Math.exp(-dt * 6));
      const flat = air >= 0 ? -.10 * Math.sin(air * Math.PI) : .20 * squash * Math.cos((1 - squash) * 9) + .012 * Math.sin(time * 2.1); // breathes
      seat.place(at.x, at.y, at.z, turn);
      seat.shade.visible = air < 0;
      sit.rotation.x = lean + (air >= 0 ? .35 * Math.cos(air * Math.PI) : 0);
      sit.scale.set(1 + flat * .5, 1 - flat, 1 + flat * .5);
    },
  };
}

// ---------- the spotted deer ----------
// The model stands still; legs, neck and tail are moved in the graphics chip. `shape` says where they are, in metres,
// in the model's own space, looking along +z:
//   mid: x between left and right      fore, hind: z of the front and back legs      hip: height they swing from
//   belly: below this everything is leg      knee: height where they bend      neck: [height, z] where the neck begins
//   tail: z where the tail begins      rest: how far the head is turned already in the model, in radians
//   swing: how far the legs swing, in radians      pace: metres walked in one round of four steps
export function createDeer(engine, { stand, shape }) {
  const u = { uStep: { value: 0 }, uWalk: { value: 0 }, uTurnHead: { value: 0 }, uNod: { value: 0 }, uBreath: { value: 0 }, uTail: { value: 0 } };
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
      float neck = smoothstep(${f(shape.neck[0])}, ${f(shape.neck[0] + .22)}, transformed.y) * smoothstep(${f(shape.neck[1] - .10)}, ${f(shape.neck[1] + .04)}, transformed.z);
      vec3 o = vec3(${f(shape.mid)}, ${f(shape.neck[0])}, ${f(shape.neck[1])}), r = p - o; float h = uTurnHead * neck, d = uNod * neck;
      r = vec3(r.x * cos(h) + r.z * sin(h), r.y, r.z * cos(h) - r.x * sin(h)); r = vec3(r.x, r.y * cos(d) - r.z * sin(d), r.z * cos(d) + r.y * sin(d)); p = r + o;
      p.x += uTail * .05 * smoothstep(${f(shape.tail)}, ${f(shape.tail - .05)}, transformed.z);
      transformed = p; }`);

  const at = new THREE.Vector3(), path = [];
  let time = 0, turn = 0, speed = 0, step = 0, head = 0, nod = 0, wantedNod = 0, flick = 0, done = null, watch = true;
  return {
    group, at,
    appear(x, y, z, facing) { at.set(x, y, z); turn = facing; speed = 0; path.length = 0; group.visible = true; },
    vanish() { group.visible = false; path.length = 0; done = null; },
    // walks along these [x, z] points at an easy pace; `then` runs at the last one
    walk(points, then) { path.push(...points); done = then ?? null; watch = false; },
    watchPlayer(yes) { watch = yes; },
    update(dt, eye, floorAt) {
      if (!group.visible) return;
      time += dt;
      const goal = path[0];
      let wanted = 0;
      if (goal) {
        const dx = goal[0] - at.x, dz = goal[1] - at.z, d = Math.hypot(dx, dz), heading = Math.atan2(dx, dz);
        const off = Math.abs(Math.atan2(Math.sin(heading - turn), Math.cos(heading - turn)));
        turn = turnTo(turn, heading, dt * 1.9);
        wanted = off > 1 ? .30 : .92;
        if (d < .25) { path.shift(); if (!path.length) { const then = done; done = null; then?.(); } }
      }
      speed += (wanted - speed) * (1 - Math.exp(-dt * 3));
      at.x += Math.sin(turn) * speed * dt;
      at.z += Math.cos(turn) * speed * dt;
      at.y = floorAt(at.x, at.z);
      step = (step + speed * dt / shape.pace) % 1; // the feet keep up with the ground
      u.uStep.value = step;
      u.uWalk.value = Math.min(1, speed / .8);
      const towards = Math.atan2(eye.x - at.x, eye.z - at.z) - turn, side = Math.atan2(Math.sin(towards), Math.cos(towards));
      head += ((watch ? clamp(side - shape.rest, -1.3, .9) : -shape.rest) - head) * (1 - Math.exp(-dt * 2.6));
      if (Math.random() < dt * .35) wantedNod = Math.random() < .5 ? 0 : (Math.random() - .3) * .16;
      nod += (wantedNod - nod) * (1 - Math.exp(-dt * 4));
      if (Math.random() < dt * .5) flick = 1;
      flick *= Math.exp(-dt * 3.2);
      u.uTurnHead.value = head;
      u.uNod.value = nod + .03 * Math.sin(step * Math.PI * 4) * u.uWalk.value;
      u.uTail.value = flick * Math.sin(time * 26);
      u.uBreath.value = .012 * Math.sin(time * 2.4);
      seat.place(at.x, at.y, at.z, turn);
    },
  };
}
