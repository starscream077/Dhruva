// Winnowing: threshed grain is thrown up out of a flat basket, the wind carries the chaff away, and the heavy grain falls back.
// Hold the button, swing the view up, let go: that is the throw. What counts is the wind in that moment, and one sees it coming.
//
//   const work = await createWinnowing(ctx, { root, tex, touch, heap, clean, stands, yard, basket, groundH, gust, wind });
//   yard: [x, z, radius]: whoever goes further puts the basket down first, and finds it there again
//   heap, clean, stands: [x, z] of the grain that is still mixed, of the clean heap, and where he stands       gust(x, z): how hard the wind blows there now
//   work.begin(); work.rests(): his hands are free   work.update(dt);  work.state   work.use: { fill, toss, pour, take }   work.done(what)  'filled', 'thrown', 'clean', 'poured'
import * as THREE from 'three';
import { clamp, smooth, lerp, noise, rng } from './world.js';
import { dress } from './engine/materials.js';
import { belong } from './lit.js';
import { createProps } from './props.js';
import { createGrip } from './hands.js';

const SWING = 1.9;                 // radians a second: a view that goes up so fast is a full throw
const LEAST = .34;                 // a throw without any swing
const NEEDS = .34;                 // so much wind, and the screen says Let go
const LEAVES = .10;                // share of chaff that nobody minds: the basket is clean
const TAKES = .78;                 // how much of the chaff one perfect throw in a full gust takes away
const LOADS = 4;                   // full baskets until the heap is gone
const HOLD = [-.345, .62, .22];    // where the basket is: metres below his eyes, metres ahead of him, and how far it follows when he looks up or down
const WHEAT = [.215, .098, .022];

// a mound of grain with a radius of 1 and a height of 1, in many small steps of light and dark
function mound(seed) {
  const p = [], c = [], index = [], N = 40, M = 12, R = rng(seed);
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, r = j / M, w = 1 + .09 * noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6), k = .74 + .42 * R(); p.push(Math.cos(a) * r * w, Math.cos(r * Math.PI / 2) ** 1.25 * (1 + .05 * noise(r * 6, a * 2, seed)), Math.sin(a) * r * w); c.push(k, k * (.96 + .08 * R()), k * (.9 + .2 * R())); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, r = q + N + 1; index.push(q, q + 1, r, q + 1, r + 1, r); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

export async function createWinnowing(ctx, { root, tex, touch, heap, clean, stands, yard = null, basket, groundH, gust, wind }) {
  const { engine, player, input, things, sound, hud, phone } = ctx, { U, camera, slow } = engine, eye = camera.position;
  const { copies, ...props } = createProps({ engine, root }), [flat] = copies(basket, dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [2.4, 2.4], straw: true, dry: 1.3, tint: [1.7, 1.45, 1.05] }), 1, 2), grip = createGrip(flat);
  const pile = (seed, tint) => { const mesh = new THREE.Mesh(mound(seed), new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(...tint), roughness: .92, metalness: 0 })), holder = new THREE.Group(); holder.add(mesh); const seat = belong(holder, U, { radius: .01 }); root.add(holder); return { holder, seat, mesh, material: holder.children[0].material }; };
  const mixed = pile(3, [.215, .135, .050]), golden = pile(8, WHEAT), load = pile(5, WHEAT);

  // ---------- what flies: grain that falls, and chaff that the wind takes ----------
  const GRAIN = slow ? 80 : phone ? 130 : 170, CHAFF = slow ? 190 : phone ? 360 : 520, DUST = slow ? 14 : 26, ALL = GRAIN + CHAFF + DUST, P = new Float32Array(ALL * 3), V = new Float32Array(ALL * 3), life = new Float32Array(ALL), look = new Float32Array(ALL * 2), g = new THREE.BufferGeometry(), random = rng(19);
  const at = new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage), shown = new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < ALL; i++) { look[i * 2] = i < GRAIN ? 0 : i < GRAIN + CHAFF ? 1 : 2; look[i * 2 + 1] = random(); P[i * 3 + 1] = -50; }
  g.setAttribute('position', at); g.setAttribute('life', shown); g.setAttribute('look', new THREE.BufferAttribute(look, 2));
  const pixels = { value: 800 }, dots = new THREE.Points(g, new THREE.ShaderMaterial({
    name: 'grain and chaff', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uSunD: U.uSunD, uSunC: U.uSunC, uSkyC: U.uSkyC, uLit: U.uLit, uPix: pixels },
    vertexShader: `attribute float life; attribute vec2 look; varying vec4 vC; varying float vKind; uniform vec3 uSunD, uSunC, uSkyC; uniform vec4 uLit; uniform float uPix;
      void main() { vec4 v = viewMatrix * vec4(position, 1.); float d = -v.z, into = pow(max(0., dot(normalize(position - cameraPosition), uSunD)), 6.); vKind = look.x; float turns = .55 + .45 * sin(uLit.z * (9. + 8. * look.y) + look.y * 60.);
        vec3 c; float a, s; // against the sun the chaff glows like sparks of gold, and the dust between it like a cloud
        if (look.x < .5) { c = vec3(.62, .36, .10) * (uSkyC * .30 + uSunC * (.08 + .16 * into)); a = 1.; s = .0062; }
        else if (look.x < 1.5) { c = vec3(1., .56, .13) * (uSkyC * .10 + uSunC * turns * (.045 + .34 * into)); a = .80; s = .0115 + .0085 * look.y; }
        else { c = vec3(1., .60, .18) * uSunC * (.0025 + .020 * into); a = .10; s = .42 + .34 * look.y; }
        float on = smoothstep(0., .25, life) * step(position.y, 40.); vC = vec4(c, a) * on * (look.x > 1.5 ? smoothstep(.9, 2.6, d) : 1.);
        gl_PointSize = on > 0. ? clamp(uPix * s * 1.25 / max(d, .2), 1.3, look.x > 1.5 ? 420. : 26.) : 0.; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying vec4 vC; varying float vKind; void main() { vec2 q = gl_PointCoord - .5; float r = length(q) * 2., k = vKind < .5 ? smoothstep(1., .7, r) : vKind < 1.5 ? smoothstep(1., .25, r) : pow(max(0., 1. - r), 2.) ; if (k < .01) discard; gl_FragColor = vC * k; }',
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 6;
  root.add(dots);
  let next = [0, GRAIN, GRAIN + CHAFF], moving = 0;
  const RANGE = [[0, GRAIN], [GRAIN, GRAIN + CHAFF], [GRAIN + CHAFF, ALL]];
  function let_go(kind, x, y, z, vx, vy, vz, seconds) { const i = next[kind]; next[kind] = i + 1 < RANGE[kind][1] ? i + 1 : RANGE[kind][0]; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz; life[i] = seconds; moving = Math.max(moving, seconds); }
  function fly(dt) {
    if (moving <= 0) return;
    moving -= dt;
    const blows = .22 + 1.55 * gust(player.x, player.z), wx = wind.dir[0] * blows, wz = wind.dir[1] * blows, [bx, by, bz] = flat.at, held = s.held;
    for (let i = 0; i < ALL; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const o = i * 3, light = i >= GRAIN, drag = light ? 3.4 : .25;
      V[o] += (wx - V[o]) * drag * dt; V[o + 2] += (wz - V[o + 2]) * drag * dt; V[o + 1] += light ? (-.42 + .5 * Math.sin(i * 7 + life[i] * 5) - V[o + 1]) * 2.6 * dt : -9.8 * dt;
      P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      if (!light && V[o + 1] < 0 && held && P[o + 1] < by + .05 && Math.abs(P[o] - bx) < .34 && Math.abs(P[o + 2] - bz) < .34) life[i] = 0; // back in the basket
      else { const floor = groundH(P[o], P[o + 2]) + .008; if (P[o + 1] < floor) { P[o + 1] = floor; V[o] = V[o + 2] = V[o + 1] = 0; life[i] = Math.min(life[i], .8); } }
      if (life[i] <= 0) { life[i] = 0; P[o + 1] = -50; }
    }
    at.needsUpdate = shown.needsUpdate = true;
  }

  // ---------- the work ----------
  let s;
  const fresh = () => ({ held: false, load: 0, chaff: 0, left: LOADS, clean: 0, throws: 0, good: 0, time: 0, swings: false, peak: 0, speed: 0, pitch: 0, dip: 0, back: 0, wait: 0, tilt: 0, pours: 0, watches: 0, set: null, brings: false }); // set: where he has put the basket down; brings: he has reached in from outside the yard for it; watches: seconds that he looks after what he has thrown

  const h = new THREE.Vector3(), right = new THREE.Vector3(), feel = () => gust(player.x, player.z), report = what => work.done?.(what);
  const near = ([x, z]) => Math.hypot(x - player.x, z - player.z);
  const fill = things.add({
    at: [heap[0], groundH(...heap) + .25, heap[1]], size: .75, mark: [heap[0], groundH(...heap) + 1.0, heap[1]], low: true, word: 'Fill the basket', icon: 'hand', hold: .9, kneel: .55,
    ready: () => s.left > 0 && s.load <= 0 && !s.pours && !s.set,
    use() { Object.assign(s, { held: true, load: 1, chaff: 1, wait: .5, swings: false }); s.left--; sound.play('lay', .5); sound.play('rustle', .7); hud.buzz(); report('filled'); },
  });
  // The same button all the time, wherever he looks. What the wind says stands in the middle of the screen, because the thumb covers the button (the author, 29 December 2026).
  const toss = things.add({
    at: [0, 0, 0], size: 0, mark: null, word: 'Hold', icon: 'wind', ring: true,
    ready() { const d = things.looking; toss.at[0] = eye.x + d.x * 1.9; toss.at[1] = eye.y + d.y * 1.9; toss.at[2] = eye.z + d.z * 1.9; return s.held && s.load > 0 && s.chaff > LEAVES && !s.pours && s.wait <= 0 && near(stands) < 5; },
    use() {},
  });
  const pour = things.add({
    at: [clean[0], groundH(...clean) + .25, clean[1]], size: .75, mark: [clean[0], groundH(...clean) + 1.0, clean[1]], low: true, word: 'Pour it out', icon: 'hand', hold: .9, kneel: .35,
    ready: () => s.held && s.load > 0 && s.chaff <= LEAVES && !s.pours,
    use() { s.pours = .001; hud.buzz(); sound.play('lay', .6); },
  });
  const take = things.add({
    at: [0, 0, 0], size: .45, mark: [0, 0, 0], low: true, word: 'Take the basket', icon: 'hand',
    ready: () => !!s.set && (s.load > 0 || s.left > 0),
    use() { Object.assign(s, { held: true, set: null, brings: true, wait: .5, swings: false }); sound.play('rustle', .4); hud.buzz(); },
  });
  // He puts it down on his right, inside the yard and not on a heap
  function setsDown() {
    const sn = Math.sin(player.yaw), cs = Math.cos(player.yaw);
    let x = player.x + cs * .62 - sn * .15, z = player.z - sn * .62 - cs * .15;
    for (const [hx, hz] of [heap, clean]) { const d = Math.hypot(x - hx, z - hz); if (d < .85) { x = hx + (x - hx) / (d || 1) * .85; z = hz + (z - hz) / (d || 1) * .85; } }
    if (yard) { const [cx, cz, r] = yard, d = Math.hypot(x - cx, z - cz), most = r - .35; if (d > most) { x = cx + (x - cx) / d * most; z = cz + (z - cz) / d * most; } }
    Object.assign(s, { held: false, swings: false, tilt: 0, set: [x, z] });
    take.at = [x, groundH(x, z) + .1, z]; take.mark = [x, groundH(x, z) + .8, z];
    sound.play('lay', .35);
  }
  function throws(power) {
    s.throws++;
    s.wait = 1.05;
    s.watches = 2.9;
    s.back = 1;
    const wind_ = Math.max(feel(), .35 * gust(player.x - wind.dir[0] * 2, player.z - wind.dir[1] * 2)), [x, y, z] = flat.at, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), up = 1.7 + 1.5 * power;
    for (let i = 0; i < GRAIN * .8; i++) { const a = random() * 6.28, r = .20 * Math.sqrt(random()); let_go(0, x + Math.cos(a) * r, y + .03, z + Math.sin(a) * r, (random() - .5) * .35 - sin * .10, up * (.80 + .30 * random()), (random() - .5) * .35 - cos * .10, 1.6); }
    const much = Math.round(CHAFF * .8 * clamp(.25 + s.chaff));
    for (let i = 0; i < much; i++) { const a = random() * 6.28, r = .24 * Math.sqrt(random()); let_go(1, x + Math.cos(a) * r, y + .04, z + Math.sin(a) * r, (random() - .5) * 1.3 - sin * 1.1, up * (.50 + .70 * random()), (random() - .5) * 1.3 - cos * 1.1, 2.4 + 2.4 * random()); }
    for (let i = 0; i < DUST * .7 * s.chaff; i++) let_go(2, x - sin * .3 + (random() - .5) * .3, y + .2, z - cos * .3 + (random() - .5) * .3, (random() - .5) * .5 - sin * .6, up * (.5 + .5 * random()), (random() - .5) * .5 - cos * .6, 2.2 + 1.8 * random());
    sound.play('rustle', .35 + .45 * power, .1); sound.play('broom', .30 + .3 * power, .1, .5);
    hud.buzz(14);
    const took = TAKES * smooth(.10, .62, wind_) * (.45 + .55 * power);
    s.chaff *= 1 - took;
    if (took > .3) s.good++;
    report('thrown');
    if (s.chaff <= LEAVES) { s.chaff = 0; later = .9; }
  }
  let later = 0, gone = false;
  function swing(dt) {
    s.watches = Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .004 && s.watches < 2.4 ? 0 : Math.max(0, s.watches - dt); // whoever looks around himself is left alone
    const action = ctx.tour?.drives ? ctx.tour.action : input.action, v = (player.toPitch - s.pitch) / Math.max(dt, .004);
    s.pitch = player.toPitch;
    s.speed += (v - s.speed) * (1 - Math.exp(-dt * 26));
    s.wait = Math.max(0, s.wait - dt);
    if (later > 0 && (later -= dt) <= 0) report('clean');
    if (things.current === toss && action.pressed && !s.swings && s.wait <= 0) { s.swings = true; s.peak = 0; s.time = 0; }
    if (!s.swings) return;
    s.time += dt;
    s.peak = Math.max(s.peak * Math.exp(-dt * 5), s.speed);
    if (action.lost || !s.held) { s.swings = false; return; }
    if (!action.down) { s.swings = false; throws(Math.max(LEAST, clamp(s.peak / SWING))); }
  }
  function shows(dt) {
    const quick = k => 1 - Math.exp(-dt * k), y0 = groundH(...heap), y1 = groundH(...clean);
    s.dip += ((s.swings ? 1 : 0) - s.dip) * quick(9);
    s.back *= Math.exp(-dt * 7);
    const m = Math.max(.02, s.left / LOADS), c = s.clean / LOADS;
    if (gone) { mixed.holder.visible = golden.holder.visible = load.holder.visible = false; flat.hide(); hud.cue(''); return; }
    mixed.holder.visible = s.left > 0; mixed.seat.place(heap[0], y0 - .03, heap[1]); mixed.mesh.scale.set(.88 * m ** .4, .40 * m ** .55, .88 * m ** .4);
    golden.holder.visible = s.clean > 0; golden.seat.place(clean[0], y1 - .02, clean[1]); golden.mesh.scale.set(.80 * c ** .4, .42 * c ** .55, .80 * c ** .4);
    const beyond = yard ? Math.hypot(player.x - yard[0], player.z - yard[1]) - yard[2] : -1;
    if (beyond < 0) s.brings = false;
    if (s.held && !s.pours && beyond > (s.brings ? 1.8 : 0)) setsDown();
    if (s.held) {
      if (s.pours) { // tipped over the clean heap
        s.pours += dt;
        const k = smooth(0, .35, s.pours) * smooth(1.5, 1.1, s.pours);
        s.tilt = 1.25 * k;
        if (s.pours > .3 && s.load > 0) { s.load = Math.max(0, s.load - dt / .7); s.clean = Math.min(LOADS, s.clean + dt / .7); if (Math.random() < .8) { const [x, y, z] = flat.at, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw); for (let i = 0; i < 3; i++) let_go(0, x - sin * .22 + (random() - .5) * .3 * cos, y, z - cos * .22 - (random() - .5) * .3 * sin, -sin * .5, -.2, -cos * .5, .9); } }
        if (s.pours > 1.5) { s.pours = 0; s.tilt = 0; s.load = 0; s.clean = Math.round(s.clean); if (!s.left) setsDown(); report('poured'); }
      }
      const e = Math.sin(U.uLit.value.z * 1.5) * .006, sn = Math.sin(player.yaw), cs = Math.cos(player.yaw), ahead = HOLD[1] - .05 * s.dip, k = quick(17), [x, y, z] = flat.at;
      h.set(eye.x - sn * ahead, eye.y + HOLD[0] + HOLD[2] * player.pitch - .075 * s.dip + .15 * s.back + e, eye.z - cs * ahead); // at his body, not at his eyes: when he looks up it stays below
      const far = Math.hypot(h.x - x, h.y - y, h.z - z) > 1.4;
      flat.put(far ? h.x : lerp(x, h.x, k), far ? h.y : lerp(y, h.y, k), far ? h.z : lerp(z, h.z, k), player.yaw, .10 + .16 * s.back - .10 * s.dip - s.tilt, 0, 1);
      grip.holds(touch.right, [.262, .012, .06], [1, -.45, 0], [-.25, .35, -1], 1.15); grip.holds(touch.left, [-.262, .012, .06], [-1, -.45, 0], [.25, .35, -1], 1.15);
      player.burden = true;
    } else if (s.set) { // from his hands to the ground
      const [x, y, z] = flat.at, [gx, gz] = s.set, gy = groundH(gx, gz) + .02, k = quick(9), far = Math.hypot(gx - x, gz - z) > 2.5;
      flat.put(far ? gx : lerp(x, gx, k), far ? gy : lerp(y, gy, k), far ? gz : lerp(z, gz, k), flat.at[3], far ? 0 : lerp(flat.at[4], 0, k), 0, 1);
    } else flat.put(heap[0] + .55, y0 + .10, heap[1] - .62, 1.0, .12, .10, 1);
    if (s.held || (s.set && s.load > 0)) { // what lies in it
      grip.point(right, 0, .012, .02);
      load.holder.visible = s.load > .02; load.seat.place(right.x, right.y, right.z, flat.at[3]); load.holder.rotation.set(0, 0, 0); load.mesh.scale.set(.205 * s.load ** .4, .055 * s.load ** .6 * (1 - .5 * s.back), .180 * s.load ** .4);
      load.mesh.rotation.set(flat.at[4], flat.at[3], 0, 'YXZ');
      load.material.color.setRGB(lerp(WHEAT[0], .225, s.chaff), lerp(WHEAT[1], .145, s.chaff), lerp(WHEAT[2], .055, s.chaff));
    } else load.holder.visible = false;
    toss.done = s.swings ? clamp(feel() / .8) : 0;
    const now = s.swings && feel() > NEEDS;
    hud.cue(!s.swings ? '' : now ? 'Let go!' : 'Wait', now);
  }
  const work = {
    use: { fill, toss, pour, take }, done: null, pixels,
    get state() { return s; },
    get wind() { return feel(); },
    get still() { return !!s.pours; },
    get watches() { return s.watches > 0 && s.watches < 1.95 && s.chaff < 1; }, // his eyes come down again to the cloud
    get kneels() { return things.working === fill ? fill.kneel : things.working === pour || s.pours ? .35 : 0; },
    get goal() { return s.set && take.ready() ? take : s.load <= 0 ? s.left > 0 ? fill : null : s.chaff <= LEAVES ? pour : null; },
    away(yes) { gone = yes; if (yes) { s.held = false; s.set = null; s.load = s.left = 0; } shows(.016); }, // the work is done: nothing lies there any more
    get gone() { return gone; },
    rests() { Object.assign(s, { held: false, swings: false, set: null, pours: 0, tilt: 0 }); shows(.016); }, // he has other things to do: it lies by the heap
    begin() { s = fresh(); s.pitch = player.toPitch; life.fill(0); for (let i = 0; i < ALL; i++) P[i * 3 + 1] = -50; at.needsUpdate = shown.needsUpdate = true; moving = later = 0; shows(.016); },
    update(dt) { swing(dt); shows(dt); fly(dt); props.update(dt); },
    // for test pictures: a throw in the best wind, so many seconds ago
    pose(seconds, chaff = 1) { Object.assign(s, { held: true, set: null, load: 1, chaff, wait: 0 }); s.pitch = player.toPitch; for (let i = 0; i < 30; i++) shows(.05); throws(1); for (let t = 0; t < seconds; t += .02) { fly(.02); shows(.02); } },
  };
  s = fresh();
  work.begin();
  return work;
}
