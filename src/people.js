// People: what makes them seem alive. A person knows nothing about the story; a place sends them somewhere, lets them talk,
// and updates them every frame.
//
//   const nandan = await createPerson(engine, { name: 'disciple', feet: { walk: 1.2 } });   root.add(nandan.group);
//   nandan.appear(x, y, z, facing);   nandan.walk([[x, z], ...], then);   nandan.does('work');   nandan.talk(seconds);   nandan.nod();
//   nandan.update(dt, eye, floorAt);
//   sage.point(x, y, z, seconds);   sage.hand.hold(x, y, z);   sage.hand.rest();      only with `hand` (src/pointing.js)
// All of them share one set of movements (docs/MODELS.md), so a new person only needs a model.
import * as THREE from 'three';
import { loadModel } from './models.js';
import { belong } from './lit.js';
import { natural } from './natural.js';
import { createHand } from './pointing.js';
import { createArms, frame } from './arms.js';
import { createGestures } from './gestures.js';
import { clamp, smooth } from './world.js';

const turnTo = (from, to, most) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -most, most); };
const ONCE = ['bow', 'pick', 'shoot', 'sinks', 'rises']; // movements that end; the others go round and round
const LOW = ['work', 'sit'];                         // what is done on the ground: he has to get down for it, and up again
const RATE = { work: .66, talk: .86, open: .86, listen: .8, stand: .8 }; // slower than they were recorded
const BENT = 1.7;                                    // seconds into `work`: there he is bent as low as when he has just got down
const TURNS = 1.75;                                  // radians a second: how fast he turns on the spot, with small steps
const SEES = 6.5;                                    // metres: from here on somebody who comes near is looked at
const NECK = .92, LIFT = .40;                       // how far he turns his head on purpose, to the side and up or down, in radians
const MOST = 1.22;                                   // 70 degrees from straight ahead: no head goes further, whatever a movement does as well
const NOD = 1.35;                                    // seconds for two nods

// what belongs to which cloth, told by its colour alone: skin has little blue and much less green than red
const CLOTH = { white: 'smoothstep(.58, .68, dyed.g / max(dyed.r, 1e-4)) * smoothstep(1.10, 1., dyed.g / max(dyed.r, 1e-4))', green: 'smoothstep(.95, 1.12, dyed.g / max(dyed.r, 1e-4)) * smoothstep(.004, .012, dyed.g)', hair: 'smoothstep(.034, .016, dot(dyed, vec3(.34)))', red: 'smoothstep(.27, .19, dyed.g / max(dyed.r, 1e-4)) * smoothstep(.010, .022, dyed.r)' };
const glsl = x => Number(x).toFixed(4);

// The same body with about a quarter of the triangles, for somebody far away: corners that lie within a few centimetres of each other become one. Only the list of triangles is new.
const COARSE = .034, COARSER = [0, COARSE, .075]; // metres
export function farShape(geometry, tall, coarse = COARSE) { // coarse: metres
  const known = geometry.userData.far ??= {};
  if (known[coarse]) return known[coarse]; // one file, several children
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, cell = coarse * (max.y - min.y) / tall, { position: p, uv } = geometry.attributes, old = geometry.index, places = new Map(), first = new Map(), place = new Uint32Array(p.count), to = new Uint32Array(p.count), index = [];
  for (let i = 0; i < p.count; i++) {
    const where = `${Math.round(p.getX(i) / cell)} ${Math.round(p.getY(i) / cell)} ${Math.round(p.getZ(i) / cell)}`, key = uv ? `${where} ${Math.round(uv.getX(i) * 5)} ${Math.round(uv.getY(i) * 5)}` : where; // corners from different parts of the picture stay apart, or colours would smear across
    if (!places.has(where)) places.set(where, i);
    if (!first.has(key)) first.set(key, i);
    place[i] = places.get(where);
    to[i] = first.get(key);
  }
  for (let i = 0; i < old.count; i += 3) { const a = old.getX(i), b = old.getX(i + 1), c = old.getX(i + 2); if (place[a] !== place[b] && place[b] !== place[c] && place[c] !== place[a]) index.push(to[a], to[b], to[c]); }
  const far = known[coarse] = new THREE.BufferGeometry();
  for (const [name, from] of Object.entries(geometry.attributes)) {
    if (!['position', 'skinIndex', 'skinWeight'].includes(name)) { far.setAttribute(name, from); continue; }
    const n = from.itemSize, all = name === 'skinIndex' ? new Uint16Array(p.count * n) : new Float32Array(p.count * n); // but they stand in exactly the same spot and move together, or there would be cracks
    for (let i = 0; i < p.count; i++) for (let k = 0; k < n; k++) all[i * n + k] = from.getComponent(place[i], k);
    far.setAttribute(name, new THREE.BufferAttribute(all, n));
  }
  far.setIndex(index);
  return far;
}

// The rigging tool ties the sides of a loose shirt to the arms as well, so raised arms would pull it up like a tent. Here that is undone, softly towards the armpits.
function freeTrunk(mesh, tall, [[top, wide], [low, wider]]) {
  const g = mesh.geometry;
  if (g.userData.freed) return; // one file, several children
  g.userData.freed = true;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, k = (max.y - min.y) / tall, { position: p, skinIndex: bone, skinWeight: weight } = g.attributes, names = mesh.skeleton.bones.map(b => b.name.toLowerCase());
  const arm = names.map(n => /arm|hand/.test(n)), back = Math.max(0, names.findIndex(n => /spine02$/.test(n))), w = [0, 0, 0, 0], b = [0, 0, 0, 0];
  const fixed = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const y = (p.getY(i) - min.y) / k, edge = wide + (wider - wide) * (top - y) / (top - low), free = smooth(top, top - .06, y) * smooth(edge + .008, edge - .008, Math.abs(p.getX(i) / k));
    let rest = 0;
    for (let j = 0; j < 4; j++) { b[j] = bone.getComponent(i, j); w[j] = weight.getComponent(i, j) * (arm[b[j]] ? 1 - free : 1); rest += w[j]; }
    if (rest < .02) { bone.setComponent(i, 0, back); w[0] = rest = 1; w[1] = w[2] = w[3] = 0; }
    for (let j = 0; j < 4; j++) fixed[i * 4 + j] = w[j] / rest;
  }
  g.setAttribute('skinWeight', new THREE.BufferAttribute(fixed, 4));
}

// name: the model.   feet: metres a second that `walk` and `carry` are made for, or their feet would slide
// cloth: [{ low, high, from, to }] in metres on the model at rest: what hangs loose between two heights, and between two x; its lower end moves most when a gust goes by (src/wind.js)
// moss: true for somebody who can be covered with it (person.moss from 1 to 0); then he looks like a root as long as he sits still
// trunk: [[y, x], [y, x]] in metres on the model at rest: the line between body and hanging arm, from the armpit down. Cloth inside it no longer follows his arms. For wide sleeveless shirts
// stride: below 1 he takes shorter steps, for old people; `feet` is then slower too (for-claude/look/pace.mjs measures it)
// loose: { much, palms } how loosely his arms hang (src/natural.js); only for somebody on whom the usual looks wrong
// raise: { stand, walk, work, sit } metres by which he is lifted while he does it, so that feet, knees or cloth lie on the ground (for-claude/look/on-ground.mjs); a movement that is not named takes the one of `stand`
// arms: true for somebody whose arms are also led by code (src/arms.js): he can fold his hands, reach up to a wall, and eat
// dye: other cloth and hair on the same model, so that one model can be two people: [{ of: 'white' | 'green' | 'hair', like: how bright it is now, to: [[from, up to, [r, g, b]], ...] }], heights in metres on the model at rest
//      'red' is meant for the wrestler's cloth
// turban: { from, middle: [y, z], round: [wide, high, deep] } in metres on the model at rest: person.bare = 1 takes it off (it is a part of the head, so it shrinks to the hair underneath)
//      (for-claude/look/cloth-colours.mjs shows what colours a model has; skin is never touched)
// tall: his height in metres.   lids: { at: [[x, y, z], [x, y, z]], wide, high, skin } his eyes in metres on the model at rest, so that he can blink; without it he does not
export async function createPerson(engine, { name, tall = 1.7, feet = {}, lids = null, hand: how = null, bright = .82, cloth = null, moss = false, trunk = null, stride = 1, raise = null, arms: led = false, dye = null, brow = false, turban = null, loose = {} }) {
  const { U } = engine, model = await loadModel(name), { object, mixer } = model, clips = natural(object, model.clips, { stride, loose }), group = new THREE.Group(), seat = belong(object, U, { radius: .48 });
  const bones = {}, uLids = { value: 0 }, uBrow = { value: 0 }, uBare = { value: 0 }, uMoss = { value: 0 }, uEyes = { value: [new THREE.Vector3(), new THREE.Vector3()] }, uSize = { value: new THREE.Vector3() }, uSkin = { value: new THREE.Color(...(lids?.skin ?? [.235, .118, .066])) };
  object.traverse(o => {
    if (o.isBone) bones[o.name.replace(/^.*[:|]/, '').toLowerCase()] = o;
    if (!o.isMesh) return;
    o.frustumCulled = false;
    if (lids) { // the skin is stored in numbers of its own: metres times k
      o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox, k = (max.y - min.y) / tall;
      lids.at.forEach(([x, y, z], i) => uEyes.value[i].set(x * k, min.y + y * k, z * k));
      uSize.value.set(lids.wide * k, lids.high * k, .035 * k);
    }
    if (cloth) {
      const a = o.geometry.attributes.position, loose = new Float32Array(a.count);
      o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox, k = (max.y - min.y) / tall;
      for (let i = 0; i < a.count; i++) { const x = a.getX(i) / k, y = (a.getY(i) - min.y) / k; for (const c of cloth) if (x > c.from && x < c.to && y > c.low - .015) loose[i] = Math.max(loose[i], smooth(c.high, c.low, y) * smooth(c.from, c.from + .03, x) * smooth(c.to, c.to - .03, x)); }
      o.geometry.setAttribute('loose', new THREE.BufferAttribute(loose, 1));
    }
    if (trunk && o.isSkinnedMesh) freeTrunk(o, tall, trunk);
    let dyes = '';
    if (dye) { // heights become the numbers the skin is stored in
      o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox, k = (max.y - min.y) / tall, at = y => glsl(min.y + y * k);
      dyes = `{ vec3 dyed = diffuseColor.rgb; float bright = dot(dyed, vec3(.3, .6, .1));${dye.map(({ of, like, to }) => `{ float is = ${CLOTH[of]}; ${to.map(([from, upTo, [red, green, blue]]) => `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${glsl(red)}, ${glsl(green)}, ${glsl(blue)}) * (bright / ${glsl(like)}), is * step(${at(from)}, vP.y) * step(vP.y, ${at(upTo)}));`).join(' ')} }`).join('')} }`;
    }
    let bald = '';
    if (turban) {
      o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox, k = (max.y - min.y) / tall, { from, middle: [y, z], round: [a, b, c] } = turban;
      bald = `{ vec3 c = vec3(0., ${glsl(min.y + y * k)}, ${glsl(z * k)}), r = position - c, w = vec3(${glsl(a * k)}, ${glsl(b * k)}, ${glsl(c * k)}); float l = length(r / w); transformed = mix(transformed, c + r / max(l, 1.), uBare * smoothstep(${glsl(min.y + (from - .012) * k)}, ${glsl(min.y + (from + .012) * k)}, position.y)); }`;
      dyes += `{ float cap = uBare * smoothstep(${glsl(min.y + (from - .006) * k)}, ${glsl(min.y + (from + .006) * k)}, vP.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .080, .076) * (.7 + .6 * fract(sin(dot(floor(vP.xz * ${glsl(260 / k)}), vec2(12.9, 78.2))) * 43758.5)), cap); }`;
    }
    const m = o.material, before = m.onBeforeCompile;
    m.metalness = 0;
    m.color.multiply(new THREE.Color(1.10 * bright, .97 * bright, .86 * bright)); // the forest throws green light on everybody
    m.customProgramCacheKey = () => 'belong-person' + (cloth ? '-cloth' : '') + (moss ? '-moss' : '') + (brow ? '-brow' : '') + bald + dyes;
    m.onBeforeCompile = s => {
      before(s);
      Object.assign(s.uniforms, { uLids, uEyes, uSize, uSkin, uMoss, uBrow, uBare });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      if (bald) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBare;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + bald);
      if (bald) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBare;');
      if (brow) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEyes[2], uSize; uniform float uBrow;') // the skin over one eye goes up by less than a centimetre
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec2 d = (position.xy - uEyes[1].xy - vec2(0., uSize.x * 1.15)) / (uSize.x * vec2(1.5, .62)); transformed.y += uBrow * exp(-dot(d, d)) * step(abs(position.z - uEyes[1].z), uSize.z * 1.4) * uSize.x * .95; }');
      if (cloth) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float loose; uniform vec4 uPuff; uniform vec2 uPuffTo; uniform vec4 uLit;')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          if (uPuff.z > 0. && loose > 0.) { mat3 M = mat3(modelMatrix); vec3 at = (modelMatrix * vec4(transformed, 1.)).xyz; vec2 d = at.xz - uPuff.xy;
            float puff = uPuff.z * exp(-dot(d, d) * uPuff.w) * loose; transformed += transpose(M) * vec3(uPuffTo.x, .25, uPuffTo.y) / dot(M[0], M[0]) * puff * (.045 + .030 * sin(uLit.z * 15. + at.y * 16. + dot(at.xz, vec2(9., 7.)))); }`);
      if (moss) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMoss;')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          if (uMoss > 0.) { float l = dot(diffuseColor.rgb, vec3(.3, .6, .1)), k = smoothstep(.0, .55, uMoss * 1.5 - .5 * fract(sin(dot(floor(vP.xy * 60.), vec2(12.9, 78.2))) * 43758.5)); // it comes off in patches
            vec3 bark = mix(vec3(.150, .118, .080), vec3(.092, .105, .040), smoothstep(-.2, .7, sin(vP.y * 13. + vP.x * 9.) * sin(vP.x * 11. - vP.z * 15.) + .35 * sin(vP.y * 47.))) * (.72 + .5 * l) * (.78 + .22 * sin(vP.x * 95. + 3. * sin(vP.y * 9.))); diffuseColor.rgb = mix(diffuseColor.rgb, bark, k); roughnessFactor = mix(roughnessFactor, .95, k); }`);
      // eyelids: the skin from just above the eye is drawn down over it
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uLids; uniform vec3 uEyes[2], uSize, uSkin; float inEye = 0.;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          ${dyes}
          if (uSize.x > 0.) for (int i = 0; i < 2; i++) { vec2 d = (vP.xy - uEyes[i].xy) / uSize.xy; if (abs(d.x) < 1. && abs(vP.z - uEyes[i].z) < uSize.z) { inEye = 1. - smoothstep(.8, 1.1, length(d)); float iris = smoothstep(.46, .32, length(d * uSize.xy) / uSize.x); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.030, .016, .009), iris * step(abs(d.y), .85)); // the model maker leaves the eyes pale
              float edge = sqrt(1. - d.x * d.x); if (abs(d.y) < edge && uLids > 0. && d.y > edge * (1. - 2. * uLids)) diffuseColor.rgb = uSkin * (.7 + .3 * smoothstep(-1., 1., d.y)) * mix(.22, 1., smoothstep(.0, .35, d.y - edge * (1. - 2. * uLids))); } }`) // with a dark line of lashes at its edge
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor, .55), .75, inEye);') // no mirrors in his face
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 1. - .85 * inEye; material.specularF90 *= 1. - .85 * inEye;'); // the sky would make his eyes grey
    };
  });
  const shapes = [];
  object.traverse(o => { if (o.isSkinnedMesh) shapes.push({ mesh: o, near: o.geometry, far: [] }); });
  const hand = how && createHand(object, bones, how, tall), arms = led ? createArms(object, bones, shapes[0].mesh) : null;
  group.add(object, seat.shade);
  group.visible = false;
  for (const n of ONCE) if (clips[n]) { const a = mixer.clipAction(clips[n]); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }

  const at = new THREE.Vector3(), path = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), parent = new THREE.Quaternion(), own = new THREE.Quaternion();
  // How far his head is twisted on his neck: measured around the neck itself, so that it is also right when he bends down
  const { head: skull, neck: throat } = bones, chest = (throat ?? skull)?.parent, spine = led ? [bones.spine, bones.spine01].filter(Boolean) : [], turned = [throat, skull, ...spine, ...(hand?.chain ?? []), ...(arms?.chain ?? [])].filter(Boolean).map(bone => ({ bone, was: bone.quaternion.clone() }));
  group.updateMatrixWorld(true);
  const restOf = b => b ? b.getWorldQuaternion(new THREE.Quaternion()).invert() : null, headRest = restOf(skull), chestRest = restOf(chest), way = new THREE.Quaternion();
  const twist = () => {
    if (!skull || !chest) return 0;
    chest.getWorldQuaternion(way).multiply(chestRest).invert();
    way.multiply(skull.getWorldQuaternion(q).multiply(headRest));
    const a = 2 * Math.atan2(way.y, way.w);
    return Math.atan2(Math.sin(a), Math.cos(a));
  };
  let low = false, moving = null, fresh = false, turning = false, turn = 0, speed = 0, pace = 1, playing = null, doing = 'stand', done = null, facing = null, look = 0, lift = 0, nodding = -1, talking = 0, shut = 0, nextBlink = 2, watch = true, time = Math.random() * 9, shows = null, raised = null, bow = 0, folded = 0, folds = 0, tips = 0, wall = null, stretch = 0, stoops = 0, rounds = false, gestures = null;
  const target = new THREE.Vector3(), wrist = new THREE.Vector3(), along = new THREE.Vector3(), palm = new THREE.Vector3(), pole = new THREE.Vector3(), hold = new THREE.Quaternion(), f = new THREE.Vector3(), l = new THREE.Vector3(), middle = new THREE.Vector3();
  // low: he is on the ground.   moving: { name, left } while he gets down or up; nothing else happens then
  function play(clip, fade = .35, rate = 1, from = 0) {
    const a = mixer.clipAction(clips[clip] ?? clips.stand);
    if (playing === a) { a.timeScale = rate; return; }
    const old = playing;
    a.reset();
    a.time = from;
    a.timeScale = rate;
    a.play();
    if (old) old.crossFadeTo(a, fade, false);
    playing = a;
  }
  function getDown() { play('sinks', .4, .76); moving = { name: 'sinks', left: clips.sinks.duration / .76 }; }
  function getUp() { play('rises', .6, .78); moving = { name: 'rises', left: clips.rises.duration / .78 }; }
  // what code does with his arms: folded hands, or one that reaches up
  function leads(dt) {
    folded = Math.max(0, folded - dt);
    folds += ((folded > 0 ? 1 : 0) - folds) * (1 - Math.exp(-dt * 5));
    stretch += ((wall ? 1 : 0) - stretch) * (1 - Math.exp(-dt * 3.2));
    const more = gestures.busy || person.opens || person.claps || person.rubs || person.holding || person.dances;
    if (folds < .004 && stretch < .004 && !more) return;
    const size = tall / 1.7;
    f.set(Math.sin(turn), 0, Math.cos(turn));
    l.set(f.z, 0, -f.x); // his left
    object.updateMatrixWorld(true);
    arms.turned(turn);
    if (folds >= .004) {
      middle.setFromMatrixPosition(bones.leftarm.matrixWorld).lerp(v.setFromMatrixPosition(bones.rightarm.matrixWorld), .5);
      for (const [name, sign] of [['left', 1], ['right', -1]]) { // both palms meet in front of his chest, fingers up
        along.set(0, .95, 0).addScaledVector(f, .24).addScaledVector(l, -sign * .08).normalize();
        wrist.copy(middle).addScaledVector(f, .205 * size).addScaledVector(l, sign * .018 * size).addScaledVector(pole.set(0, 1, 0), -.120 * size);
        arms.reach(name, wrist, frame(along, palm.copy(l).multiplyScalar(-sign), hold), pole.copy(l).multiplyScalar(sign * .42).add(v.set(0, -.95, 0)).addScaledVector(f, -.1), smooth(0, 1, folds)); // his elbows hang, so that his forearms rise towards his hands
      }
    }
    if (stretch >= .004) {
      along.copy(target).sub(v.setFromMatrixPosition(bones.rightarm.matrixWorld)).normalize();
      wrist.copy(target).addScaledVector(along, -.15 * size);
      arms.reach('right', wrist, frame(along, palm.set(0, -1, 0).addScaledVector(l, .6), hold), pole.copy(l).multiplyScalar(-.8).add(v.set(0, -.6, 0)), smooth(0, 1, stretch));
    }
    if (more) gestures.update(dt, f, l);
  }
  // his back bends forward, over the movement
  function bends(dt) {
    stoops += (person.stoop - stoops) * (1 - Math.exp(-dt * 3.5));
    if (Math.abs(stoops) < .003) return;
    object.updateMatrixWorld(true);
    l.set(Math.cos(turn), 0, -Math.sin(turn));
    for (const bone of spine) { bone.parent.getWorldQuaternion(parent); q.setFromAxisAngle(l, stoops / spine.length).multiply(parent).premultiply(own.copy(parent).invert()); bone.quaternion.premultiply(q); bone.updateMatrixWorld(true); }
  }
  const settle = fade => play(doing, fade, RATE[doing] ?? 1, doing === 'work' ? BENT : 0);
  const person = {
    group, object, at, bones, clips, hand, arms,
    laughs: 0,                     // 0 to 1: his shoulders and his head shake, and he cannot stop
    sleeps: false,                 // his eyes stay shut
    brow: 0,                       // 1: one eyebrow goes up; only with `brow` in his description
    tilt: 0,                       // radians: his head to one side
    down: 0,                       // radians: how far his head is bent, over his food for example
    stoop: 0,                      // radians: how far his back is bent forward; only with `arms`, like the gestures of src/gestures.js
    moves: null,                   // { vx, vz, face: [x, z], clip, rate, fade }: for somebody who is led step by step, as in a game: metres a second, whom he faces, which movement
    get bare() { return uBare.value; }, set bare(k) { uBare.value = k; },
    get moss() { return uMoss.value; }, set moss(k) { uMoss.value = k; },
    get neck() { return twist(); }, // for tests
    get turn() { return turn; },
    get busy() { return path.length > 0 || talking > 0; },
    get doing() { return path.length ? 'walk' : doing; },
    get up() { return !low && !moving; },
    // 0 or false: as he is; 1 or true: from about 14 metres on nobody sees the difference; 2: from about 22
    simple(how) { const k = +how; for (const shape of shapes) shape.mesh.geometry = k ? shape.far[k] ??= farShape(shape.near, tall, COARSER[k]) : shape.near; },
    leave() { for (const { near: fine, far } of shapes) { fine.dispose(); far.forEach(shape => shape.dispose()); } }, // engine.clear only knows the shape he has on
    stops() { path.length = 0; done = null; }, // he stays where he is
    appear(x, y, z, way = 0) { at.set(x, y, z); turn = way; path.length = 0; speed = talking = 0; facing = done = null; group.visible = true; mixer.stopAllAction(); playing = null; doing = 'stand'; low = turning = false; moving = null; fresh = true; play('stand', 0); mixer.update(Math.random() * 2); shows = raised = wall = null; folded = folds = stretch = stoops = 0; person.moves = null; person.stoop = 0; if (gestures) Object.assign(person, { opens: 0, claps: 0, rubs: 0, holding: null, dances: null }); hand?.drop(); },
    vanish() { group.visible = false; path.length = 0; done = null; },
    // walks along these [x, z] points; `then` runs at the last one. how: 'walk' or 'carry'
    // round: true: he steps round the player instead of waiting until the way is free
    walk(points, then, { fast = 1.15, how = 'walk', round = false } = {}) { path.push(...points); done = then ?? null; pace = fast; person.how = how; facing = null; rounds = round; },
    // what he does while he stays where he is: any movement by its name. `then` runs when one that ends has ended
    does(what, then) { doing = what; if (fresh && LOW.includes(what)) { low = true; mixer.stopAllAction(); playing = null; settle(0); } if (then) { const a = clips[what]; person.after = { left: a ? a.duration : 1, then }; } else person.after = null; },
    // folds his hands in front of his chest for so many seconds, and bows his head a little
    greets(seconds = 2.2) { folded = seconds; },
    // his right hand goes to this point of the world, and stays until reaches() is called without one
    reaches(x, y, z) { if (x === undefined) wall = null; else wall = target.set(x, y, z); },
    get reached() { return stretch; }, // 1: his hand is there
    // speaks for so many seconds, with his hands too, and then goes on with what he did
    talk(seconds) { talking = seconds; },
    // shows somebody a spot of the world: his arm goes out, he looks there, and then back at whom he shows it
    point(x, y, z, seconds) { shows = { x, y, z, left: seconds, long: seconds }; },
    nod() { nodding = 0; },
    blink() { shut = .17; },
    face(x, z) { facing = x === undefined ? null : [x, z]; },
    watch(yes) { watch = yes; }, // whether he looks at the player when he comes near
    after: null, how: 'walk',
    speech: 'talk', // the movement he speaks with
    update(dt, eye, floorAt) {
      if (!group.visible) return;
      time += dt;
      const goal = path[0], dx = eye.x - at.x, dz = eye.z - at.z, near = Math.hypot(dx, dz);
      let wanted = 0;
      fresh = false;
      // getting down and up takes its time; whatever comes next waits for it
      const ground = !goal && LOW.includes(doing);
      if (moving) {
        if ((moving.left -= dt) <= 0) { low = moving.name === 'sinks'; moving = null; if (low && ground) settle(.6); }
      } else if (low && !ground) getUp();
      const busy = moving || low;
      turning = false;
      const { moves } = person;
      if (moves && !busy) {
        turn = turnTo(turn, Math.atan2(moves.face[0] - at.x, moves.face[1] - at.z), dt * 5.5);
        at.x += moves.vx * dt; at.z += moves.vz * dt;
        speed = 0;
      } else if (busy && goal) speed = 0;
      else if (goal) {
        const gx = goal[0] - at.x, gz = goal[1] - at.z, d = Math.hypot(gx, gz);
        let heading = Math.atan2(gx, gz);
        if (rounds && near < 1.5 && near < d + .4) { const to = Math.atan2(dx, dz), aside = Math.atan2(Math.sin(heading - to), Math.cos(heading - to)); if (Math.abs(aside) < 1.25) heading = to + (aside < 0 ? -1.25 : 1.25); }
        const off = Math.abs(Math.atan2(Math.sin(heading - turn), Math.cos(heading - turn)));
        turning = off > (speed > .3 ? 1.2 : .55); // first he turns, then he goes
        turn = turnTo(turn, heading, dt * (turning ? TURNS : 2.4));
        wanted = turning ? 0 : pace;
        if (!rounds && near < 1.25 && Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - turn), Math.cos(Math.atan2(dx, dz) - turn))) < .9) wanted = 0; // somebody stands in his way: he waits
        if (d < (path.length > 1 ? .35 : .12)) { path.shift(); if (!path.length) { const then = done; done = null; then?.(); } }
      } else if (!busy && (facing || talking > 0)) {
        const [fx, fz] = facing ?? [eye.x, eye.z];
        const to = Math.atan2(fx - at.x, fz - at.z), off = Math.abs(Math.atan2(Math.sin(to - turn), Math.cos(to - turn)));
        turning = off > (playing === mixer.clipAction(clips.steps) ? .06 : .42); // his head goes first; his feet follow only when it is far
        if (turning) turn = turnTo(turn, to, dt * TURNS * Math.min(1, .35 + off));
        else if (ground) getDown();
      } else if (ground && !busy) getDown();
      speed += (wanted - speed) * (1 - Math.exp(-dt * 6));
      at.x += Math.sin(turn) * speed * dt;
      at.z += Math.cos(turn) * speed * dt;
      const floor = floorAt(at.x, at.z);
      at.y += (floor - at.y) * (1 - Math.exp(-dt * 10));
      talking = Math.max(0, talking - dt);
      if (person.after && !goal && (person.after.left -= dt) <= 0) { const { then } = person.after; person.after = null; then(); }
      if (moving) { /* it plays already */ }
      else if (low) settle(.8);
      else if (moves) play(moves.clip, moves.fade ?? .2, moves.rate ?? 1);
      else if (turning) play('steps', .3, 1.05);
      else if ((goal && wanted) || speed > .15) play(person.how, .35, Math.max(.45, speed / (feet[person.how] ?? 1.2)));
      else if (talking > .4 && doing === 'stand') play(person.speech, .55, RATE[person.speech] ?? 1);
      else if (!LOW.includes(doing)) play(doing, .5, RATE[doing] ?? 1);
      else play('stand', .4, RATE.stand);
      // A movement that has ended does not set his bones again: without this the turn of his head would be added to itself in every frame
      for (const b of turned) b.bone.quaternion.copy(b.was);
      mixer.update(dt);
      for (const b of turned) b.was.copy(b.bone.quaternion);
      if (raise) { const up = raise[low || moving?.name === 'sinks' ? doing : speed > .15 ? person.how : 'stand'] ?? raise.stand; raised = raised === null ? up : raised + (up - raised) * (1 - Math.exp(-dt * 5)); }
      seat.place(at.x, at.y + (raised ?? 0), at.z, turn);

      if (spine.length) bends(dt);

      // his head: he looks at whoever is near, nods, and moves it a little while he speaks
      const { head, neck } = bones;
      if (head) {
        const sees = watch && near < SEES && !(goal && near > 3), side = Math.atan2(dx, dz) - turn, yaw = Math.atan2(Math.sin(side), Math.cos(side));
        const there = shows && shows.left > shows.long * .42 ? Math.atan2(shows.x - at.x, shows.z - at.z) - turn : null; // first he looks where he points
        const wantedLook = there !== null ? clamp(Math.atan2(Math.sin(there), Math.cos(there)), -NECK, NECK) : sees && Math.abs(yaw) < 2.0 ? clamp(yaw, -NECK, NECK) : .12 * Math.sin(time * .43) * Math.sin(time * .19), bends = low || !!moving;
        object.updateMatrixWorld(true);
        v.setFromMatrixPosition(head.matrixWorld);
        const wantedLift = there === null && sees && Math.abs(yaw) < 2.0 && !bends ? clamp(Math.atan2(eye.y - v.y - .06, Math.max(.6, near)), -LIFT, LIFT) : 0;
        look += (wantedLook * (bends ? .5 : 1) - look) * (1 - Math.exp(-dt * (shows ? 3.6 : 2.6)));
        lift += (wantedLift - lift) * (1 - Math.exp(-dt * 2.6));
        bow += (person.down + .17 * folds - bow) * (1 - Math.exp(-dt * 4));
        tips += (person.tilt - tips) * (1 - Math.exp(-dt * 5));
        let bend = bow - lift;
        if (nodding >= 0) { nodding += dt; bend += .16 * Math.sin(Math.min(1, nodding / NOD) * Math.PI * 2 - Math.PI / 2 + Math.PI / 2) ** 2; if (nodding > NOD) nodding = -1; }
        if (person.laughs > .01) { const k = person.laughs, fit = .55 + .45 * Math.sin(time * 1.1); bend += k * (-.16 + .30 * Math.max(0, Math.sin(time * .9)) + .055 * fit * Math.sin(time * 23)); if (chest) { chest.rotation.x += k * .035 * fit * Math.sin(time * 23 + 1); chest.updateMatrixWorld(true); } }
        const speaks = smooth(0, .3, talking);
        bend += speaks * .024 * Math.sin(time * 4.3) * Math.sin(time * 1.7);
        const own0 = twist(), aside = clamp(own0 + look + speaks * .05 * Math.sin(time * 2.3), -MOST, MOST) - own0; // own0: what the movement itself does with his head
        for (const [bone, share] of [[neck, .40], [head, neck ? .60 : 1]]) { // turned as seen from his body, whatever the movement does with the bone
          if (!bone) continue;
          bone.parent.getWorldQuaternion(parent);
          q.setFromEuler(e.set(0, turn, 0));
          own.setFromEuler(e.set(bend * share, aside * share, tips * share));
          q.multiply(own).multiply(own.setFromEuler(e.set(0, turn, 0)).invert());
          bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
          bone.updateMatrixWorld(true);
        }
        const over = twist(), most = clamp(over, -MOST, MOST);
        if (over !== most) { // still too far: turned back around the neck itself
          chest.getWorldQuaternion(q).multiply(chestRest);
          own.setFromAxisAngle(v.set(0, 1, 0).applyQuaternion(q), most - over);
          skull.parent.getWorldQuaternion(parent);
          skull.quaternion.premultiply(q.copy(parent).invert().multiply(own).multiply(parent));
          skull.updateMatrixWorld(true);
        }
      }
      if (shows) { if ((shows.left -= dt) > 0) hand?.point(shows.x, shows.y, shows.z); else { shows = null; hand?.rest(); } }
      hand?.update(dt, turn);
      if (arms) leads(dt);
      uBrow.value += ((brow ? person.brow : 0) - uBrow.value) * (1 - Math.exp(-dt * 11));
      if ((nextBlink -= dt) < 0) { nextBlink = 1.6 + Math.random() * 3.8; shut = .17; }
      shut = Math.max(0, shut - dt);
      uLids.value = lids && person.sleeps ? 1 : lids && shut > 0 ? Math.sin(shut / .17 * Math.PI) : 0;
    },
  };
  if (arms) gestures = createGestures(person, { arms, bones }, tall);
  return person;
}
