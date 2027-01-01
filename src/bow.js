// The bow: drawing, aiming, letting go, and the arrows that fly. Any place can put it into his hands.
//
//   const bow = await createBow(ctx, { root, solid, things });    solid(x, y, z) says what is at this point: 'ground', 'stone', 'water', 'beast' or null;
//                                                   things: what stands there, from solid.js, met exactly where one sees it
//   bow.targets.add(target);                        what an arrow can hit, see below
//   bow.update(dt);                                 every frame, after the player has moved, also while nobody can shoot: or arrows stand still in the air
//   bow.clear();                                    no arrow is left anywhere: at every wipe, and when a lesson or a night is over
//
// A target: {
//   at        Vector3, its middle              r          metres from the middle to the edge
//   way       Vector3, how it moves, in metres a second; may be missing
//   matrix    where it stands; arrows that hit it stick to this
//   meets(a, b)            how far along the line from a to b it is hit, 0 to 1, or -1
//   hit(point, way, power) what happens then; power is 0 to 1
//   sound     the clip of a hit
// }
// bow.spares: people whom no arrow may hit: { at: Vector3, where he stands; r, tall: metres; missed(seconds) }. Whoever aims at one of them misses, by a hand's breadth, every time;
// `missed` is told how long it takes until the arrow has passed him. A target that somebody has on him, his sleeve for example, can still be hit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { belong } from './lit.js';
import { loadHands } from './hands.js';
import { clamp, smooth, lerp } from './world.js';

export const BOW_SOUNDS = ['bow_draw', 'bow_shot', 'hit_straw', 'hit_wood', 'splash'];

// How it feels. These numbers are meant to be changed after trying it on the phone.
const DRAW = .7;                 // seconds to a full draw
const CANCEL = .25;              // seconds: letting go sooner than this does not shoot
const NEXT = .42;                // seconds until the next arrow lies on the string
const SLOWEST = 5, FASTEST = 45; // metres a second, without any draw and at full draw; half a draw is just between
const GRAVITY = 6;
const SIGHT = 12;                // metres at which a full draw hits exactly the dot
const TIRED = 4, SWAY = .013;    // seconds at full draw before his arm begins to tremble, and how much, in radians
const CLOSER = 7;                // degrees by which the view narrows while he aims
const STEPS = .5;                // share of his usual pace while he draws
const HELP = { phone: { near: 4, slow: .6, bend: 3 }, pc: { near: 0, slow: 1, bend: 1 }, story: { bend: 5 } }; // degrees; share of the turning speed
const ARROWS = 24;               // so many can lie about before the oldest is used again
const STAYS = 20, FADES = 1.6;   // seconds that an arrow sticks where it has landed, and that it takes to fade
const LONG = .80;                // metres from tip to string
const LONGER = 1.18, NOCK = .050; // the arrow in his hands is a little longer, to reach past the fist at full draw; and how high above the middle of the grip it lies
const CROOKED = 15;              // degrees: an arrow that sticks hangs a little to one side, or from behind nobody would see it

const deg = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1);

// ---------- shapes ----------
function painted(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, n = g.attributes.position.count, c = new THREE.Color(...color), list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  return g;
}
// The tip is at 0, the shaft runs back along +z.
function arrowShape(what) { // 'shaft' or 'feathers' for only that part
  const parts = what === 'feathers' ? [] : [
    painted(new THREE.CylinderGeometry(.0050, .0050, LONG - .06, 6).rotateX(Math.PI / 2).translate(0, 0, .06 + (LONG - .06) / 2), [.27, .155, .065]),
    painted(new THREE.ConeGeometry(.0125, .085, 4).rotateX(-Math.PI / 2).translate(0, 0, .0425), [.16, .15, .14]),
  ];
  if (what !== 'feathers') parts.push(painted(new THREE.SphereGeometry(.0115, 8, 6).scale(1, 1, 1.5).translate(0, 0, LONG - .012), [.95, .88, .70])); // a bone end: from behind it is all one sees
  if (what !== 'shaft') parts.push(painted(new THREE.CylinderGeometry(.0066, .0066, .03, 6).rotateX(Math.PI / 2).translate(0, 0, .60), [.40, .03, .02]));
  if (what !== 'shaft') for (let k = 0; k < 3; k++) { // feathers
    const vane = new THREE.PlaneGeometry(.17, .032, 3, 1), p = vane.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * .72 + .022);
    parts.push(painted(vane.translate(0, .020, 0).rotateY(-Math.PI / 2).rotateZ(k * Math.PI * 2 / 3 + .5).translate(0, 0, .69), k ? [.86, .83, .76] : [.62, .06, .035]));
  }
  return mergeGeometries(parts);
}

// The wood of the bow: rings along a curve that bends with the draw. In its own space y is up, -z is where the arrow goes.
const HALF = .64, RINGS = 34, AROUND = 8;
const alongY = (t, d) => HALF * t * (1 - .09 * d * t * t);
const alongZ = (t, d) => { const s = Math.abs(t); return (.20 + .23 * d) * s ** 1.9 - .035 * Math.sin(Math.PI * Math.min(1, s * 2.2)) - (.085 - .03 * d) * smooth(.74, 1, s); };
function makeWood() {
  const n = (RINGS + 1) * (AROUND + 1), g = new THREE.BufferGeometry(), colours = new Float32Array(n * 3), index = [], c = new THREE.Color();
  for (let j = 0; j <= RINGS; j++) {
    const s = Math.abs(j / RINGS * 2 - 1);
    if (s < .13) c.setRGB(.30, .03, .02); // red cloth where the hand goes
    else if (s < .165 || (s > .60 && s < .64) || (s > .87 && s < .90)) c.setRGB(.75, .47, .13);
    else c.setRGB(.15, .065, .028);
    for (let i = 0; i <= AROUND; i++) c.toArray(colours, (j * (AROUND + 1) + i) * 3);
    if (j < RINGS) for (let i = 0; i < AROUND; i++) { const a = j * (AROUND + 1) + i, b = a + AROUND + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  g.setIndex(index);
  return {
    g,
    bend(d) {
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let j = 0; j <= RINGS; j++) {
        const t = j / RINGS * 2 - 1, s = Math.abs(t), y = alongY(t, d), z = alongZ(t, d), e = .01;
        let ty = alongY(t + e, d) - alongY(t - e, d), tz = alongZ(t + e, d) - alongZ(t - e, d);
        const l = Math.hypot(ty, tz);
        ty /= l; tz /= l;
        const wide = s < .13 ? .0165 : lerp(.0185, .0065, smooth(.15, 1, s)), deep = s < .13 ? .0185 : lerp(.0125, .0060, smooth(.15, 1, s));
        for (let i = 0; i <= AROUND; i++) {
          const a = i / AROUND * Math.PI * 2, x = Math.cos(a), o = Math.sin(a), at = (j * (AROUND + 1) + i) * 3;
          P[at] = x * wide; P[at + 1] = y - o * tz * deep; P[at + 2] = z + o * ty * deep;
          N[at] = x; N[at + 1] = -o * tz; N[at + 2] = o * ty;
        }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    },
  };
}

// the bow without its string, for whoever else holds it
export function bowShape() { const wood = makeWood(); wood.bend(0); return wood.g; }

// ---------- the bow ----------
export async function createBow(ctx, { root, solid, things: stands = null }) {
  const { engine, player, input, sound, hud, things, settings, phone, calm } = ctx, { camera, U } = engine;
  const help = phone ? HELP.phone : HELP.pc, targets = new Set(), spares = new Set();
  const lit = (geometry, o, n) => {
    const material = new THREE.MeshStandardMaterial({ roughness: .5, metalness: 0, vertexColors: true, ...o });
    const mesh = n ? new THREE.InstancedMesh(geometry, material, n) : new THREE.Mesh(geometry, material);
    belong(mesh, U);
    mesh.frustumCulled = false;
    return mesh;
  };
  const wood = makeWood(), held = new THREE.Group(), shape = arrowShape();
  const nocked = lit(arrowShape('shaft'), { roughness: .7 }), feathers = lit(arrowShape('feathers'), { side: THREE.DoubleSide, roughness: .7 }), cord = [0, 1].map(() => lit(painted(new THREE.CylinderGeometry(.0016, .0016, 1, 5).translate(0, .5, 0), [.55, .47, .34]), { roughness: .8 }));
  const hands = await loadHands(U), { left, right } = hands;
  nocked.scale.z = LONGER;
  nocked.add(feathers);
  held.add(lit(wood.g, { roughness: .38 }), nocked, ...cord, left, right);
  held.visible = false; // until he really holds it, or it would lie on the ground in the middle of the place
  const flying = lit(shape.clone().scale(1.35, 1.35, 1), { side: THREE.DoubleSide, roughness: .7 }, ARROWS);
  flying.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // an arrow fades by losing dot after dot: it needs no sorting, and costs nothing while nothing fades
  const remains = new THREE.InstancedBufferAttribute(new Float32Array(ARROWS).fill(1), 1).setUsage(THREE.DynamicDrawUsage), lights = flying.material.onBeforeCompile;
  flying.geometry.setAttribute('aLeft', remains);
  flying.material.customProgramCacheKey = () => 'arrows';
  flying.material.onBeforeCompile = s => {
    lights(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLeft; varying float vLeft;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeft = aLeft;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeft;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vLeft < .999 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > vLeft) discard;');
  };
  const fades = (i, k) => { if (remains.array[i] !== k) { remains.array[i] = k; remains.needsUpdate = true; } };

  // a pale streak behind every arrow, or nobody would see where it went
  const streaks = new THREE.InstancedBufferGeometry(), ends = new THREE.InstancedBufferAttribute(new Float32Array(ARROWS * 3), 3), backs = new THREE.InstancedBufferAttribute(new Float32Array(ARROWS * 4), 4);
  streaks.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  streaks.setIndex([0, 1, 2, 1, 3, 2]);
  streaks.setAttribute('front', ends);
  streaks.setAttribute('back', backs);
  streaks.instanceCount = ARROWS;
  const streak = new THREE.Mesh(streaks, new THREE.ShaderMaterial({
    name: 'arrow streaks', transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 front; attribute vec4 back; varying vec3 v;
      void main() {
        vec3 p = mix(back.xyz, front, position.y), e = cameraPosition - p, s = cross(front - back.xyz, e); float d = length(e);
        p += s / max(1e-5, length(s)) * position.x * max(.005, .0011 * d); v = vec3(position.x, position.y, back.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: 'varying vec3 v; void main() { gl_FragColor = vec4(vec3(1.1, .98, .78), v.z * v.y * v.y * (1. - v.x * v.x) * .55); }',
  }));
  streak.frustumCulled = false;
  streak.renderOrder = 6;
  root.add(held, flying, streak);

  // ---------- arrows in the air and where they ended ----------
  const arrows = Array.from({ length: ARROWS }, () => ({ live: false, stuck: false, tip: new THREE.Vector3(), way: new THREE.Vector3(), aim: new THREE.Vector3(), from: new THREE.Vector3(), since: 0, power: 0, target: null, place: new THREE.Matrix4(), shake: 0, streak: 0 }));
  let oldest = 0;
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), wobble = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), next = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), side = new THREE.Vector3();
  const show = (a, i) => {
    turn.setFromUnitVectors(AHEAD, q.copy(a.aim));
    if (a.shake > .002) { side.crossVectors(a.aim, UP).normalize(); turn.premultiply(wobble.setFromAxisAngle(side, a.shake * Math.sin(a.since * 62))); }
    const thick = clamp(a.tip.distanceTo(camera.position) / 3.6, 1, 4.5); // far away it is drawn thicker, or it would shrink to a hair
    matrix.compose(a.tip, turn, one.set(thick, thick, 1 + .12 * (thick - 1)));
    one.set(1, 1, 1);
    flying.setMatrixAt(i, matrix);
    flying.instanceMatrix.needsUpdate = true;
  };
  function clear() {
    arrows.forEach((a, i) => { a.live = a.stuck = false; a.streak = 0; a.target = null; a.tip.set(0, -80, 0); a.aim.copy(AHEAD); a.shake = 0; fades(i, 1); show(a, i); backs.setW(i, 0); });
    backs.needsUpdate = true;
  }

  // its end goes up and to one side, a little differently for each
  function crooked(way, i) {
    side.crossVectors(way, UP).normalize();
    way.applyAxisAngle(side, -CROOKED * deg * (.7 + .3 * Math.sin(i * 2.4))).applyAxisAngle(UP, CROOKED * deg * .8 * Math.sin(i * 4.1 + 1));
  }
  function land(a, i, what, target) {
    a.live = false;
    a.since = 0;
    const far = a.tip.distanceTo(camera.position), loud = clamp(1.15 - far / 45, .3, 1);
    if (target) {
      a.tip.addScaledVector(a.aim, .10 + .06 * a.power);
      a.stuck = true;
      a.target = target;
      a.shake = .10;
      target.hit(p.copy(a.tip), a.aim, a.power);
      crooked(a.aim, i);
      if (!target.matrix) { a.stuck = false; a.tip.y = -80; show(a, i); }
      else a.place.copy(target.matrix).invert().multiply(matrix.compose(a.tip, turn.setFromUnitVectors(AHEAD, q.copy(a.aim)), one));
      hud.buzz(30);
      sound.play(target.sound ?? 'hit_straw', .95 * loud);
    } else if (what === 'water' || what === 'beast') { // from an animal it glances off, and nothing happens to her
      a.tip.y = -80;
      sound.play(what === 'water' ? 'splash' : 'hit_wood', (what === 'water' ? .55 : .3) * loud);
    } else {
      a.stuck = true;
      a.tip.addScaledVector(a.aim, what === 'stone' ? .01 : .09);
      a.shake = what === 'ground' ? .05 : .09;
      crooked(a.aim, i);
      if (what === 'ground') sound.play('steps', .5 * loud, .03, .4); else sound.play('hit_wood', .8 * loud);
    }
    bow.onLand?.(target, what, a.tip);
    show(a, i);
  }

  function fly(dt) {
    arrows.forEach((a, i) => {
      a.since += dt;
      if (a.live) {
        a.way.y -= GRAVITY * dt;
        next.copy(a.tip).addScaledVector(a.way, dt);
        a.aim.copy(a.way).normalize();
        let first = 2, hit = null;
        for (const target of targets) {
          const t = target.meets(a.tip, next);
          if (t >= 0 && t < first) { first = t; hit = target; }
        }
        let what = null, wall = stands ? stands.meets(a.tip, next) : -1;
        if (wall > first) wall = -1;
        const long = a.tip.distanceTo(next), most = wall < 0 ? Math.min(1, first) : wall;
        for (let k = 1, n = Math.ceil(long / .12); k <= n; k++) { // the ground and the water
          const t = Math.min(most, k / n);
          p.lerpVectors(a.tip, next, t);
          what = solid(p.x, p.y, p.z);
          if (what) { a.tip.copy(p); break; }
          if (t === most) break;
        }
        if (!what && wall >= 0) { what = stands.kind; a.tip.lerp(next, wall); }
        if (what) land(a, i, what, null);
        else if (hit) { a.tip.lerpVectors(a.tip, next, first); land(a, i, null, hit); }
        else { a.tip.copy(next); if (a.since > 4 || a.tip.y < -30) { a.live = false; bow.onLand?.(null, 'nothing', a.tip); a.tip.y = -80; } show(a, i); }
      } else if (a.stuck) {
        a.shake = a.shake > .002 ? a.shake * Math.exp(-dt * 8) : 0;
        if (a.target) {
          matrix.multiplyMatrices(a.target.matrix, a.place);
          a.tip.setFromMatrixPosition(matrix);
          a.aim.copy(AHEAD).transformDirection(matrix);
        }
        if (a.since > STAYS) { fades(i, Math.max(0, 1 - (a.since - STAYS) / FADES)); if (a.since > STAYS + FADES) { a.stuck = false; a.target = null; a.tip.y = -80; } }
        show(a, i);
      }
      if (a.live) a.streak = 1; else if (a.streak > 0) a.streak = Math.max(0, a.streak - dt * 1.5); // it lingers a moment, so that one sees where the arrow went
      if (a.streak > 0 || backs.getW(i) > 0) {
        const back = Math.min(3.2, a.from.distanceTo(a.tip)) * a.streak;
        q.copy(a.tip).addScaledVector(a.aim, -back);
        ends.setXYZ(i, a.tip.x, a.tip.y, a.tip.z);
        backs.setXYZW(i, q.x, q.y, q.z, a.tip.y < -20 ? 0 : a.streak);
        ends.needsUpdate = backs.needsUpdate = true;
      }
    });
  }

  // ---------- aiming ----------
  const look = new THREE.Vector3(), start = new THREE.Vector3(), aim = new THREE.Vector3(), best = new THREE.Vector3(), to = new THREE.Vector3();
  const lift = (v, angle) => { side.crossVectors(v, UP).normalize(); return v.applyAxisAngle(side, angle); };
  // where the dot points: the first thing in that direction
  function pointedAt(out) {
    next.copy(camera.position).addScaledVector(look, 60);
    let far = 30, straight = false, beside = 30;
    for (const target of targets) {
      const t = target.meets(camera.position, next);
      if (t >= 0) { far = Math.min(far, t * 60); straight = true; continue; }
      to.subVectors(target.at, camera.position);
      const d = to.length();
      if (look.angleTo(to) - Math.asin(Math.min(1, target.r / d)) < 4 * deg) beside = Math.min(beside, d);
    }
    if (!straight) far = Math.min(far, beside); // just beside a target: dot and arrow meet there, or the arrow would always pass a little too far left
    const wall = stands ? stands.meets(camera.position, next) * 60 : -1;
    if (wall > 1) far = Math.min(far, wall);
    for (let d = 1; d < far; d += .3) { p.copy(camera.position).addScaledVector(look, d); if (solid(p.x, p.y, p.z)) { far = d; break; } }
    return out.copy(camera.position).addScaledVector(look, Math.max(3, far));
  }
  // is the dot close to a target? Then the view turns more slowly
  function closeTo() {
    if (!settings.aimHelp || !help.near) return false;
    for (const target of targets) {
      to.subVectors(target.at, camera.position);
      const d = to.length();
      if (d < 45 && look.angleTo(to) - Math.asin(Math.min(1, target.r / d)) < help.near * deg) return true;
    }
    return false;
  }
  function spare(speed) {
    if (!spares.size) return;
    next.copy(start).addScaledVector(aim, 50);
    for (const target of targets) if (target.meets(start, next) >= 0) return;
    for (const one of spares) {
      const dx = one.at.x - start.x, dz = one.at.z - start.z, flat = Math.hypot(aim.x, aim.z) || 1, ax = aim.x / flat, az = aim.z / flat, far = dx * ax + dz * az, side_ = dx * az - dz * ax; // far: along the arrow's way; side_: how far he stands beside it
      if (far < .4 || far > 40) continue;
      const high = start.y + aim.y / flat * far - .5 * GRAVITY * (far / speed) ** 2, clear = one.r + .17;
      if (high < one.at.y - .1 || high > one.at.y + one.tall + .1 || Math.abs(side_) > clear) continue;
      aim.applyAxisAngle(UP, Math.atan2(clear - Math.abs(side_), far) * (side_ >= 0 ? -1 : 1));
      one.missed?.(far / speed);
    }
  }
  function shoot(power) {
    const speed = SLOWEST + (FASTEST - SLOWEST) * power, a = arrows[oldest], i = oldest;
    oldest = (oldest + 1) % ARROWS;
    camera.getWorldDirection(look);
    start.set(HOLD[1][0] + .02, HOLD[1][1] + .02, HOLD[1][2] - .25).applyMatrix4(camera.matrixWorld);
    pointedAt(aim).sub(start).normalize();
    lift(aim, GRAVITY * SIGHT / (2 * FASTEST * FASTEST));
    // a little help: the arrow leaves in a direction that is up to a few degrees better. A good aim is left as it is.
    if (settings.aimHelp || ctx.tour?.drives) {
      let least = (ctx.tour?.drives ? HELP.story.bend : help.bend) * deg;
      let bend = 0;
      for (const target of targets) {
        const t = start.distanceTo(target.at) / speed;
        to.copy(target.at);
        if (target.way) to.addScaledVector(target.way, t);
        to.y += .5 * GRAVITY * t * t;
        const d = to.sub(start).length(), miss = aim.angleTo(to) - Math.asin(Math.min(1, .8 * target.r / d));
        if (miss > 0 && miss < least) { least = bend = miss; best.copy(to).normalize(); }
        else if (miss <= 0) { bend = 0; least = 0; }
      }
      if (bend) aim.applyAxisAngle(side.crossVectors(aim, best).normalize(), bend);
    }
    spare(speed);
    Object.assign(a, { live: true, stuck: false, since: 0, power, target: null, shake: 0, streak: 1 });
    fades(i, 1);
    a.tip.copy(start);
    a.from.copy(start);
    a.aim.copy(aim);
    a.way.copy(aim).multiplyScalar(speed);
    show(a, i);
    s.shots++;
    s.kick = 1;
    s.empty = NEXT;
    s.string = power;
    if (!calm) player.shake = Math.max(player.shake, .10 * power);
    sound.play('bow_shot', .45 + .5 * power);
    hud.buzz(12);
  }

  // ---------- in his hands ----------
  // The button shows how far he has drawn. Nothing else can be used at the same distance, so the bow never takes a button away from anything.
  const thing = things.add({
    at: [0, 0, 0], size: 0, mark: [0, -60, 0], get word() { return bow.word ?? 'Draw'; }, icon: 'arrow', ring: true,
    ready() { thing.at[0] = camera.position.x + things.looking.x * 2.1; thing.at[1] = camera.position.y + things.looking.y * 2.1; thing.at[2] = camera.position.z + things.looking.z * 2.1; return s.up; },
    use() {},
  });
  const HOLD = [[-.20, -.40, -.72], [-.080, -.100, -.74]], LEAN = [[-.22, .30, -1.28], [0, 0, -.24]]; // where the bow is, at rest and drawn: right, up, back; and how it is turned
  const place = new THREE.Vector3(), lean = new THREE.Euler(0, 0, 0, 'YXZ'), notch = new THREE.Vector3(), tip = new THREE.Vector3();
  let s;
  const fresh = () => ({ up: true, draw: 0, held: 0, drawing: false, waiting: false, raised: 0, kick: 0, hand: 0, string: 0, empty: 0, tired: 0, near: 0, lagX: 0, lagY: 0, time: 0, shots: 0, creak: null, full: false, yaw: 0, pitch: 0, none: false, reach: 0, tries: 0 });
  const hushCreak = () => { s.creak?.volume.gain.setTargetAtTime(0, sound.context.currentTime, .04); s.creak = null; };

  function drawIt(dt) {
    const action = ctx.tour?.drives ? ctx.tour.action : input.action;
    if (s.none) { // his hand goes to the quiver, and there is nothing in it
      s.reach = Math.max(0, s.reach - dt);
      if (action.pressed && !s.reach && s.up) { s.reach = .95; s.tries++; sound.play('rustle', .75); sound.play('stick', .5); bow.onEmpty?.(s.tries); }
      s.drawing = s.waiting = false;
      s.draw = Math.max(0, s.draw - dt * 5);
      return;
    }
    if (action.pressed) s.waiting = true;
    if (!action.down) s.waiting = false;
    if (!s.drawing && s.waiting && s.up && s.empty <= .06 && !player.still) { // a press that comes too early waits for the arrow
      Object.assign(s, { drawing: true, waiting: false, held: 0, full: false, tired: 0 });
      s.creak = sound.play('bow_draw', .55);
    }
    if (s.drawing) {
      s.held += dt;
      const t = Math.min(1, s.held / DRAW);
      s.draw = t;
      if (t === 1 && !s.full) { s.full = true; hud.buzz(8); }
      if (action.lost || !s.up) { s.drawing = false; hushCreak(); } // the game was paused, or somebody took the bow
      else if (!action.down) {
        s.drawing = false;
        hushCreak();
        if (s.held >= CANCEL) { shoot(s.draw); s.draw = 0; }
      }
    } else s.draw = Math.max(0, s.draw - dt * 5);
  }

  function hold(dt) {
    const quick = k => 1 - Math.exp(-dt * k);
    s.raised += ((s.drawing ? 1 : s.empty > 0 || s.reach > 0 ? .75 : 0) - s.raised) * quick(s.drawing ? 11 : 4.5);
    s.empty = Math.max(0, s.empty - dt);
    s.kick *= Math.exp(-dt * 9);
    s.string *= Math.exp(-dt * 7);
    s.time += dt;
    // the bow follows his eyes a little late
    s.lagX += (clamp((player.yaw - s.yaw) / Math.max(dt, .004), -4, 4) * .010 - s.lagX) * quick(9);
    s.lagY += (clamp((player.pitch - s.pitch) / Math.max(dt, .004), -4, 4) * .010 - s.lagY) * quick(9);
    s.yaw = player.yaw;
    s.pitch = player.pitch;

    const k = s.raised, breath = calm ? 0 : Math.sin(s.time * 1.5) * .004 * (1 - .6 * k), stride = calm ? 0 : Math.sin(player.stride * Math.PI) * .010 * player.bob * (1 - .7 * k), slack = 1 - .8 * k;
    for (const [i, name] of ['x', 'y', 'z'].entries()) place[name] = lerp(HOLD[0][i], HOLD[1][i], k);
    place.x += s.lagX * slack + stride;
    place.y += breath - s.lagY * slack - Math.abs(stride) * .5;
    place.z -= .035 * s.kick;
    lean.set(lerp(LEAN[0][0], LEAN[1][0], k) + .10 * s.kick, lerp(LEAN[0][1], LEAN[1][1], k), lerp(LEAN[0][2], LEAN[1][2], k));
    held.visible = s.up;
    held.position.copy(place).applyMatrix4(camera.matrixWorld);
    held.quaternion.copy(camera.quaternion).multiply(turn.setFromEuler(lean));

    const d = smooth(0, 1, s.draw) * .35 + s.draw * .65, ring = s.string * Math.sin(s.time * 95) * .05;
    wood.bend(clamp(d + ring * .5, -.1, 1));
    const pull = alongZ(1, d) + (d > 0 ? .50 * d : ring);
    notch.set(0, NOCK, pull);
    cord.forEach((c, i) => {
      tip.set(0, alongY(i ? 1 : -1, d), alongZ(1, d) + .004);
      c.position.copy(notch);
      c.scale.set(1, tip.distanceTo(notch), 1);
      c.quaternion.setFromUnitVectors(UP, tip.sub(notch).normalize());
    });
    const comes = smooth(NEXT * .55, 0, s.empty); // the next arrow slides onto the string
    nocked.visible = comes > .02 && !s.none;
    nocked.position.set(.021, NOCK + .008, pull - LONG * LONGER + .30 * (1 - comes));

    feathers.scale.x = feathers.scale.y = 1 - .9 * smooth(.22, .5, d); // or they would cover half the picture on their way past his eye

    // The left hand never leaves the grip. The right one brings the arrow, pulls the string, and sinks away in between.
    const busy = s.drawing || (s.empty > 0 && s.empty < NEXT * .6) || (s.reach > .15 && s.reach < .60);
    s.hand += ((busy ? 1 : 0) - s.hand) * (dt ? quick(busy ? 22 : 9) : 1);
    if (!dt && d > 0) s.hand = 1;
    right.visible = s.hand > .02;
    const away = 1 - s.hand;
    right.position.set(.012 + .08 * away, NOCK - .30 * away, nocked.position.z + LONG * LONGER + .10 * away);
    right.rotation.set(.5 * away, 0, 0);
  }

  function aiming(dt) {
    const quick = 1 - Math.exp(-dt * 10), d = s.draw;
    camera.getWorldDirection(look);
    s.near += ((s.drawing && closeTo() ? 1 : 0) - s.near) * quick;
    const closer = calm ? 0 : CLOSER * smooth(0, 1, d), wide = camera.aspect < 1 ? 66 : 50;
    if (Math.abs(camera.fov - (wide - closer)) > .01) { camera.fov = wide - closer; camera.updateProjectionMatrix(); }
    player.ease = lerp(1, help.slow, s.near) * (1 - closer / wide);
    player.pace = s.drawing ? STEPS : 1;
    if (s.drawing && s.held > DRAW + TIRED) { // his arm trembles; the view goes with it and comes back
      const before = s.tired;
      s.tired += dt;
      const at = (t, a, b) => SWAY * smooth(0, 3, t) * (Math.sin(t * a) * .7 + Math.sin(t * b) * .3);
      player.toYaw += at(s.tired, 1.9, 4.3) - at(before, 1.9, 4.3);
      player.toPitch += at(s.tired, 2.7, 5.1) - at(before, 2.7, 5.1);
    }
    thing.done = d;
    hud.aim(s.drawing ? d : -1);
  }

  const bow = {
    targets, spares, arrows, held, meshes: [flying, streak], onLand: null, onEmpty: null,
    word: null, // what his button says instead of "Draw"
    get state() { return s; },
    begin() { s = fresh(); s.yaw = player.yaw; s.pitch = player.pitch; clear(); },
    // arrows that stick in this target are gone
    drop(target) { arrows.forEach((a, i) => { if (a.target !== target) return; a.target = null; a.stuck = false; a.tip.y = -80; show(a, i); }); },
    // there are no arrows left
    empties() { hushCreak(); Object.assign(s, { none: true, drawing: false, waiting: false }); },
    clear,
    // what an arrow sticks in begins to move: which(tip) gives the matrix of the thing it sticks in, now as it was when the arrow hit it, or null
    ties(which) { arrows.forEach(a => { const now = a.stuck && !a.target && which(a.tip); if (!now) return; a.place.copy(now).invert().multiply(matrix.compose(a.tip, turn.setFromUnitVectors(AHEAD, q.copy(a.aim)), one)); a.target = { matrix: now }; }); },
    // the arrows that stick somewhere begin to fade now, not only after a while
    fades() { arrows.forEach(a => { if (a.stuck) a.since = Math.max(a.since, STAYS); }); },
    // false: he has no bow in his hands, from this moment on, even if nobody calls `update` any more
    take(yes) { s.up = yes; if (yes) return; held.visible = s.drawing = s.waiting = false; hushCreak(); hud.aim(-1); },
    update(dt) {
      camera.updateMatrixWorld();
      drawIt(dt);
      aiming(dt);
      hold(dt);
      fly(dt);
    },
    // for a test picture: drawn this far
    pose(d) { s.draw = d; s.drawing = d > 0; s.raised = d > 0 ? 1 : 0; s.empty = 0; camera.updateMatrixWorld(); hold(0); s.drawing = false; },
    leave() { hands.leave(); hud.aim(-1); player.ease = player.pace = 1; camera.fov = camera.aspect < 1 ? 66 : 50; camera.updateProjectionMatrix(); },
  };
  bow.begin();
  return bow;
}

// Two simple shapes of targets. Both give back how far along the line from a to b they are hit, or -1.
export function meetsBall(a, b, at, r) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, ox = a.x - at.x, oy = a.y - at.y, oz = a.z - at.z;
  const A = dx * dx + dy * dy + dz * dz, B = ox * dx + oy * dy + oz * dz, C = ox * ox + oy * oy + oz * oz - r * r, D = B * B - A * C;
  if (C < 0) return 0;
  if (D < 0 || A === 0) return -1;
  const t = (-B - Math.sqrt(D)) / A;
  return t >= 0 && t <= 1 ? t : -1;
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), back = new THREE.Matrix4();
export function meetsDisc(a, b, matrix, r, front = 0) { // its face is at z = front, in its own space
  back.copy(matrix).invert();
  A.copy(a).applyMatrix4(back);
  B.copy(b).applyMatrix4(back);
  if (A.z < front || B.z > front) return -1;
  const t = (A.z - front) / Math.max(1e-9, A.z - B.z);
  return Math.hypot(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t) < r ? t : -1;
}
