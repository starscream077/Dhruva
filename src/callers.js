// Animals make themselves noticed. Whoever the player could meet, but has not looked at yet, calls when the player is near: with its own voice, from
// its own side. A branch shakes or water splashes there, and at that edge of the picture a soft ripple shows for whoever plays without sound.
// It never says what to do. Nothing calls while somebody speaks, and only one animal at a time.
//
//   const callers = createCallers(ctx, root, { floorAt, solid, quiet });     quiet(): true while a call would not disturb anything
//   const monkey = callers.add({ sound: 'monkey', at: () => monkey.at, up: .25, tall: .5, here: () => true, shows() {}, moves(k) {} });
//       at, up, tall     where it is, how far above that its middle is, how tall it is; metres
//       here()           it is there, can be met, and has not been met yet
//       shows()          something moves or splashes as it calls            moves(k)   every frame while its branch shakes: k goes from 1 to 0
//       keeps()          he may still have something to do with it, so nothing may lead him away; if missing: here()
//       leaves           false: no leaves fall where it sits
//       left()           he is leaving it behind for good; if missing: he was near it and is GONE metres away
//       loud             1 is usual
//   monkey.met();                          he knows it now: it falls back to its quiet sounds
//   callers.update(dt, { going });         going: he is about to leave the place, so whoever he has not seen calls once more
//   callers.beside                         true while he stands before an animal and looks at it; help waits then, but not for ever (STAYS)
//
// Surprises never call: do not add them.
import * as THREE from 'three';
import { clamp, smooth, lerp } from './world.js';

const HEARD = 15, GONE = 17;         // metres: from here on it calls; and here he has walked past it without a look
const TOO_FAR = 26;                  // and from here on it is too late even for that
const EVERY = [6, 8], FIRST = 1.1;   // seconds from one call to the next, whoever calls; and until the first
const NEW = 3.4, LAST = 2.2;         // whoever has not called yet need not wait so long, and a last call even less
// Looked at: for so many seconds, after it has called. An animal that sits still among leaves can be in the picture and nobody knows, so everybody calls at least once.
const LOOKS = 1;
const SEEN = .060, SEEN_MIDDLE = .025; // it has to fill this share of the picture's height, or the second one if he looks straight at it
const WITHIN = [.50, .62], MIDDLE = .20; // how far from the middle of the picture it may be to count, 1 is the edge
const LOUD = 1.15, SOFTER = .60;     // the call from close by, and from HEARD metres away
const SHAKES = 1.5;                  // seconds
const BESIDE = 4.2, STAYS = 25;      // metres; and after so many seconds before the same animal he may be stuck after all
const FALL = 9;                      // leaves that come down from a branch that shakes

export function createCallers(ctx, root, { floorAt, solid = [], quiet }) {
  const { engine, player, sound, hud } = ctx, { camera, U } = engine, eye = camera.position, list = [], v = new THREE.Vector3(), c = new THREE.Vector3();
  let gap = 0, next = FIRST, talks = 0, total = 0; // gap: seconds since anybody has called; next: how long that has to be

  // ---------- leaves that come down ----------
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    name: 'leaves shaken off', side: THREE.DoubleSide, toneMapped: false, uniforms: { uSunC: U.uSunC, uSkyC: U.uSkyC },
    vertexShader: 'varying vec2 vP; varying float vK; void main() { vP = uv * 2. - 1.; vK = fract(float(gl_InstanceID) * .37); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; varying float vK; uniform vec3 uSunC, uSkyC;
      void main() { float w = .58 * pow(max(0., 1. - pow(abs(vP.y + .1) / 1.02, 2.2)), .8); if (abs(vP.x) > w) discard;
        gl_FragColor = vec4(mix(vec3(.17, .26, .035), vec3(.42, .30, .05), vK) * (.6 + .4 * step(.06, abs(vP.x))) * (uSkyC * .9 + uSunC * .10), 1.); }`,
  }), FALL);
  leaves.frustumCulled = false;
  leaves.visible = false;
  root.add(leaves);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3(), from = { x: 0, y: 0, z: 0, floor: 0, time: 99 }, dice = (i, k) => { const x = Math.sin((i + 1) * k) * 43758.5; return x - Math.floor(x); };
  function falls(dt) {
    if (!leaves.visible) return;
    from.time += dt;
    let any = false;
    for (let i = 0; i < FALL; i++) {
      const t = from.time - .7 * dice(i, 12.9), a = dice(i, 78.2) * 6.28, r = .18 + .55 * dice(i, 37.7), y = from.y + .15 - Math.max(0, t) * (.75 + .4 * dice(i, 91.3)), on = t > 0 && y > from.floor + .02;
      any ||= t < 0 || on;
      v.set(from.x + Math.cos(a) * r + .16 * Math.sin(t * 3 + i), y, from.z + Math.sin(a) * r + .16 * Math.cos(t * 2.6 + i));
      leaves.setMatrixAt(i, m.compose(v, q.setFromEuler(e.set(t * 3 + i, i * 2 + t * 2, .8 * Math.sin(t * 4 + i))), size.setScalar(on ? .085 + .05 * dice(i, 53.1) : 1e-4)));
    }
    leaves.instanceMatrix.needsUpdate = true;
    leaves.visible = any;
  }

  // ---------- what he sees ----------
  // where it is in the picture: x and y, 1 is the edge, more is beyond it, also behind his back; and how much of the picture's height it fills
  const view = { x: 0, y: 0, tall: 0, far: 0 };
  function sees(a) {
    const at = a.at();
    v.set(at.x, at.y + (a.up ?? 0), at.z);
    view.far = Math.hypot(v.x - player.x, v.z - player.z);
    c.copy(v).applyMatrix4(camera.matrixWorldInverse);
    const high = Math.tan(camera.fov * Math.PI / 360);
    view.x = Math.atan2(c.x, -c.z) / Math.atan(high * camera.aspect);
    view.y = Math.atan2(c.y, Math.hypot(c.x, c.z)) / Math.atan(high);
    view.tall = a.tall / (2 * high * Math.max(.3, v.distanceTo(eye)));
    return view;
  }
  function hidden() { // a trunk or a wall stands in between
    const dx = v.x - eye.x, dz = v.z - eye.z, l = Math.hypot(dx, dz) || 1;
    for (const [x, z, r] of solid) {
      const along = ((x - eye.x) * dx + (z - eye.z) * dz) / l;
      if (r > .3 && along > r && along < l - r - .3 && Math.abs((x - eye.x) * dz - (z - eye.z) * dx) / l < r * .8) return true;
    }
    return false;
  }
  const inPicture = w => Math.abs(w.x) < 1 && Math.abs(w.y) < 1;
  function looksAt(w) {
    const x = Math.abs(w.x), y = Math.abs(w.y);
    return x < WITHIN[0] && y < WITHIN[1] && (w.tall > SEEN || (w.tall > SEEN_MIDDLE && x < MIDDLE && y < MIDDLE * 1.6)) && !hidden();
  }

  // ---------- the call ----------
  function calls(a, clearly) {
    const w = sees(a), side = clamp(Math.sin(clamp(w.x * .7, -1.57, 1.57)), -1, 1) * .85;
    const long = sound.call(a.sound, (a.loud ?? 1) * (clearly ? LOUD : lerp(LOUD, SOFTER, smooth(3, HEARD, w.far))), side);
    a.calls++;
    total++;
    a.shakes = 1;
    next = EVERY[0] + (EVERY[1] - EVERY[0]) * Math.random();
    gap = 0;
    talks = long;
    a.shows?.();
    if (a.leaves !== false) Object.assign(from, { x: v.x, y: v.y, z: v.z, floor: floorAt(v.x, v.z), time: 0 }, leaves.visible = true);
    if (Math.abs(w.x) >= 1) hud.hears(Math.sign(w.x), clamp(w.y, -.7, .7)); else if (Math.abs(w.y) >= 1) hud.hears(clamp(w.x, -.8, .8), Math.sign(w.y)); // never quite in a corner, where one sees only a quarter of it
    callers.onCall?.(a.sound, w.far, w.x, w.y, !!clearly);
  }

  const fresh = () => ({ calls: 0, looked: 0, known: false, close: false, past: false, shakes: 0, stays: 0 }); // close: he has been near it; past: it has called after him
  const callers = {
    list,
    get total() { return total; },
    get talks() { return talks > 0; },
    beside: false,
    onCall: null,                    // for tests
    add(a) {
      Object.assign(a, fresh(), { met() { a.known = true; } });
      list.push(a);
      return a;
    },
    // a new visit: nobody has been noticed yet
    reset() { for (const a of list) Object.assign(a, fresh()); gap = 0; next = FIRST; talks = 0; leaves.visible = false; },
    update(dt, { going = false } = {}) {
      talks = Math.max(0, talks - dt);
      falls(dt);
      let best = null, most = -1e3, clearly = false, beside = false;
      gap += dt;
      for (const a of list) {
        if (a.shakes > 0) {
          a.shakes = Math.max(0, a.shakes - dt / SHAKES);
          a.moves?.(a.shakes);
          if (a.leaves !== false) { const at = a.at(), t = U.uLit.value.z; U.uPuff.value.set(at.x, at.z, 1.1 * a.shakes, .7); U.uPuffTo.value.set(Math.sin(t * 17), Math.cos(t * 13)); }
        }
        const here = a.here(), holds = a.keeps?.() ?? here;
        if (!here && !holds) continue;
        const w = sees(a);
        if (w.far > BESIDE + 1.5) a.stays = 0; else if (holds && w.far < BESIDE && inPicture(w) && (a.stays += dt) < STAYS) beside = true;
        if (a.known || !here) continue;
        a.looked = a.calls && looksAt(w) ? a.looked + dt : Math.max(0, a.looked - dt * .25);
        if (a.looked >= LOOKS) { a.known = true; continue; }
        if (w.far < HEARD) a.close = true;
        const last = !a.past && a.close && w.far < TOO_FAR && (going || (a.left ? a.left() : w.far > GONE)); // now or never
        if (gap < Math.min(next, last ? LAST : a.calls ? 99 : NEW) || (!last && w.far > HEARD)) continue;
        const worth = (last ? 200 : 0) - w.far - 12 * a.calls; // the closest, but whoever has not called yet comes first
        if (worth > most) { most = worth; best = a; clearly = last; }
      }
      callers.beside = beside;
      if (!best || talks > 0 || !quiet()) return;
      calls(best, clearly);
      if (clearly) best.past = true;
    },
  };
  return callers;
}
