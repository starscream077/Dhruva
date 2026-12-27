// The wind shows the way: leaves by day, fireflies at night. A soft gust picks something up before the player's eyes and carries it to
// the place where the story goes on. There it circles once and fades. When it comes, and how much of it, is decided in src/help.js.
// What it carries is the only thing that changes from place to place: LEAVES and FIREFLIES below, another load elsewhere.
//
//   const wind = createWind(ctx, root, LEAVES, { floorAt, over, solid });
//   wind.blow({ mark: [x, y, z] }, 12);          one gust with so many leaves
//   wind.stream({ mark: [x, y, z] });            from now on a steady stream from his feet to that place; call it again when the place changes
//   wind.fades();                                whatever is in the air is gone in a moment
//   wind.update(dt);   wind.blows, wind.streams, wind.since
import * as THREE from 'three';
import { clamp, smooth, lerp } from './world.js';

const STARTS = 1.9, ASIDE = .60;    // it begins so many metres before his eyes, and so far from the middle of the view (1 is the edge)
const QUICK = 4.4, SHORT = 2.3, LONG = 4.8; // metres a second; seconds that the flight takes at least and at most
const ROUND = 2.3, WIDE = .72, FADES = .9;  // seconds for the one circle, its radius in metres, seconds until it is gone
const SAMPLES = 28;
const MOST = 40;                    // pieces at the same time, never more: a phone has to draw them too
const FEET = .9, TURNS = 3.2, STREAMS = 3.4, GOES = .35; // the stream begins so many metres before his feet, follows his eyes so fast, flies so many metres a second; seconds until it is gone

// A load:
//   count, size       how many are in the first, smallest gust, and how large in metres
//   seen              but never smaller than this share of the picture's height, however far away
//   lag, apart        seconds from the first to the last; metres between them, to the sides and up
//   tumbles           true: turns over and over like a leaf. false: always faces the eye, like a flake or a drop
//   soft              true: see-through, drawn over the picture. false: solid, with a sharp edge
//   dark, light       its two colours, as the eye sees them
//   glows             how much brighter than white it is; only for what shines by itself
//   sound             what one hears as it comes: [name, how loud]
//   shape             what one of them looks like: gets p, from -1 to 1 both ways, and returns how much of it is there (x) and which of the two colours (y)
export const LEAVES = {
  count: 7, size: .16, seen: .042, lag: .85, apart: [.42, .34], tumbles: true, soft: false,
  dark: [1.0, .34, .0], light: [1.0, .68, .05], sound: ['gust', .55],
  shape: `float w = .60 * pow(max(0., 1. - pow(abs(p.y + .12) / 1.02, 2.2)), .8) * (1. - .30 * p.y); float rib = smoothstep(.07, .02, abs(p.x)) + .35 * smoothstep(.10, .0, abs(fract(p.y * 3.2 + abs(p.x) * 1.7) - .5));
    return vec2(step(abs(p.x), w), clamp(.25 + .5 * (p.y * .5 + .5) + .45 * rib, 0., 1.));`,
};

export const FIREFLIES = {
  count: 6, size: .15, seen: .034, lag: 1.1, apart: [.50, .40], tumbles: false, soft: true,
  dark: [.30, .52, .06], light: [1.0, 1.0, .60], glows: 7, sound: ['glow', .22],
  shape: 'float r = length(p), k = max(0., 1. - r); return vec2(pow(k, 3.) * .55 + smoothstep(.76, .95, k), smoothstep(.70, .95, k));',
};

function sheet(tumbles) { // a small sheet, bent like a leaf if it tumbles
  const g = new THREE.PlaneGeometry(1, 1, 2, tumbles ? 5 : 1), a = g.attributes.position;
  if (tumbles) for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, .55 * x * x - .42 * y * y); }
  g.computeVertexNormals();
  return g;
}

// over(x, z): how high it has to be there, to pass over a roof.   solid: [x, z, radius], walls and trunks: it never begins behind or in one, and goes round it
export function createWind(ctx, root, load, { over = () => -99, solid = [], floorAt }) {
  const { engine, player, things, sound, pipeline } = ctx, { U, camera } = engine, eye = camera.position;
  const uniforms = { uBright: { value: 1 }, uSunD: U.uSunD, uDark: { value: new THREE.Color(...load.dark) }, uLight: { value: new THREE.Color(...load.light) } };
  const mesh = new THREE.InstancedMesh(sheet(load.tumbles), new THREE.ShaderMaterial({
    name: 'what the wind carries', side: THREE.DoubleSide, toneMapped: false, transparent: load.soft, depthWrite: !load.soft, blending: load.glows ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms,
    vertexShader: `attribute float aThere; varying vec2 vP; varying vec3 vN, vW; varying float vThere;
      void main() { vP = uv * 2. - 1.; vThere = aThere; vN = mat3(instanceMatrix) * normal; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vN, vW; varying float vThere; uniform float uBright; uniform vec3 uSunD, uDark, uLight;
      vec2 look(vec2 p) { ${load.shape} }
      void main() {
        vec2 l = look(vP); float a = l.x * vThere;
        if (a < ${load.soft ? '.004' : '.5'}) discard;
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
        float sun = ${load.tumbles ? 'max(0., dot(N, uSunD)) * .55 + pow(max(0., dot(N, normalize(V + uSunD))), 12.) * .9 + .62' : '1.'}; // a glint whenever it turns to the sun
        gl_FragColor = vec4(mix(uDark, uLight, l.y) * sun * uBright, ${load.soft ? 'a' : '1.'});
      }`,
  }), MOST);
  const there = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  mesh.geometry.setAttribute('aThere', there);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = load.soft ? 6 : 1;
  root.add(mesh);

  const dice = Array.from({ length: MOST }, (_, i) => { const r = k => { const x = Math.sin((i + 1) * k) * 43758.5; return x - Math.floor(x); }; return { side: r(12.9) * 2 - 1, up: r(78.2) * 2 - 1, spin: 2.4 + 2.6 * r(37.7), lean: r(91.3) * 6.28, size: .82 + .36 * r(53.1) }; });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), e = new THREE.Euler(), big = new THREE.Vector3(), needs = new Float32Array(SAMPLES + 1);
  const way = { yaw0: 0, sweep: 0, r0: 0, r1: 0, y0: 0, y1: 0, x: 0, z: 0, gx: 0, gy: 0, gz: 0, enters: 0, hand: 1, long: 1 };
  const wants = [0, 0, 0];            // where the stream should lead; it glides there from where it leads now
  let time = -1, gusts = 0, since = 1e3, n = load.count, lag = load.lag, wide = 1, stream = null, leaving = 0, shows = 0, rounds = 0; // stream: where it leads; leaving: seconds since it began to fade, or 0; shows: 0 to 1; rounds: how often the stream has come round

  // Where the way goes at u, from 0 to 1, seen from where he stood when it began: round him while it goes out to the goal,
  // so that it also finds the way when the goal lies behind him.
  function along(u, out) {
    const a = way.yaw0 + way.sweep * smooth(0, .72, u), r = lerp(way.r0, way.r1, u ** 1.35);
    let x = way.x - Math.sin(a) * r, z = way.z - Math.cos(a) * r;
    const k = u * SAMPLES, i = Math.min(SAMPLES - 1, k | 0), y = Math.max(lerp(way.y0, way.y1, smooth(0, 1, u)) + .45 * Math.sin(u * Math.PI), lerp(needs[i], needs[i + 1], k - i));
    if (y < over(x, z) - .4 || over(x, z) < 0) for (const [ax, az, ar] of solid) { const dx = x - ax, dz = z - az, d = Math.hypot(dx, dz) || 1e-3, r2 = ar + .30; if (d < r2) { x = ax + dx / d * r2; z = az + dz / d * r2; } }
    return out.set(x, y, z);
  }
  // how far one can go from where he stands, that way, until something solid is there
  function free(yaw, most) {
    const sx = -Math.sin(yaw), sz = -Math.cos(yaw);
    for (const [ax, az, ar] of solid) {
      const dx = ax - player.x, dz = az - player.z, ahead = dx * sx + dz * sz, side = dx * sz - dz * sx, r = ar + .35;
      if (ahead > 0 && Math.abs(side) < r) most = Math.min(most, ahead - Math.sqrt(r * r - side * side));
    }
    return most;
  }
  function starts(goal, many) {
    n = Math.min(MOST, many);
    wide = (n / load.count) ** .4;              // more of them take more room
    lag = load.lag * (n / load.count) ** .75;
    stream = null;
    leaving = 0;
    shows = 1;
    plans(goal.mark, player.yaw);
    needsRoom();
    let long = 0;
    along(0, q);
    for (let i = 1; i <= SAMPLES; i++) { along(i / SAMPLES, p); long += p.distanceTo(q); q.copy(p); }
    way.long = clamp(long / QUICK, SHORT, LONG);
    time = 0;
    since = 0;
    gusts++;
    mesh.visible = true;
    sounds();
  }
  const sounds = () => sound.play(load.sound[0], load.sound[1], 0, undefined, undefined, -.6 * Math.sin(way.off));
  function plans([gx, gy, gz], yaw) {
    const dx = player.x - gx, dz = player.z - gz, d = Math.hypot(dx, dz) || 1, half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), off = wrap(Math.atan2(dx, dz) - yaw), hand = off < 0 ? -1 : 1; // off: how far to his left it lies
    Object.assign(way, { off, x: player.x, z: player.z, gx, gy: Math.max(gy, floorAt(gx, gz) + 1.1), gz, hand });
    way.enters = Math.atan2(dx, dz) + hand * Math.PI / 2; // it comes in at the edge of the circle
    const ex = gx + Math.sin(way.enters) * WIDE, ez = gz + Math.cos(way.enters) * WIDE;
    // on the other side of the view, so that it crosses the whole picture; but where there is room
    let aside = ASIDE, room = -9;
    for (let k = 0; k < 5; k++) { const a = ASIDE * (1 - k * .5), r = free(yaw - hand * a * half, STARTS); if (r > room + .25) { room = r; aside = a; } }
    way.yaw0 = yaw - hand * aside * half;
    way.sweep = off + hand * aside * half + wrap(Math.atan2(player.x - ex, player.z - ez) - Math.atan2(dx, dz));
    way.r0 = Math.max(.7, Math.min(STARTS, room, Math.max(1.3, d)));
    way.r1 = Math.hypot(ex - player.x, ez - player.z);
    const floor = floorAt(player.x, player.z);
    way.y0 = Math.max(floor + .45, eye.y + Math.tan(clamp(player.pitch, -.75, .5) - .06) * way.r0); // wherever he looks
    way.y1 = way.gy;
  }
  // The stream comes from his feet and rises into the picture. If the place lies behind him it begins like a gust, further out and higher, or he would not see it.
  function plansStream(dt) {
    for (let i = 0; i < 3; i++) stream[i] += (wants[i] - stream[i]) * (1 - Math.exp(-dt * 1.8));
    way.eyes += Math.atan2(Math.sin(player.yaw - way.eyes), Math.cos(player.yaw - way.eyes)) * (1 - Math.exp(-dt * TURNS));
    plans(stream, way.eyes);
    const floor = floorAt(player.x, player.z), behind = smooth(.5, 1.4, Math.abs(way.off)), aside = way.yaw0 - way.eyes;
    way.yaw0 -= aside * (1 - behind);
    way.sweep += aside * (1 - behind);
    way.r0 = lerp(Math.min(FEET, way.r0), way.r0, behind);
    way.y0 = lerp(floor + .22, way.y0, behind);
    needsRoom(behind < .5 ? 5 : 0);
    let long = 0;
    along(0, q);
    for (let i = 1; i <= SAMPLES; i += 3) { along(i / SAMPLES, p); long += p.distanceTo(q); q.copy(p); }
    const l = clamp(long / STREAMS, 2.6, 9);
    way.long = way.long ? way.long + (l - way.long) * (1 - Math.exp(-dt * 2)) : l;
  }
  function needsRoom(low = 0) { // how high it has to be on each piece of the way; the first `low` pieces may lie near the ground
    const { gx, gz } = way;
    needs.fill(-99);
    for (let i = 0; i <= SAMPLES; i++) { along(i / SAMPLES, p); needs[i] = Math.max(floorAt(p.x, p.z) + (i < low ? .20 + .11 * i : .75), i > 8 && Math.hypot(p.x - gx, p.z - gz) > 1.3 ? over(p.x, p.z) : -99); } // the first piece of the way stays low, inside his view
    for (let k = 0; k < 2; k++) { // it climbs and sinks gently before and after a roof
      for (let i = 1; i <= SAMPLES; i++) needs[i] = Math.max(needs[i], needs[i - 1] - 22 / SAMPLES);
      for (let i = SAMPLES; i--;) needs[i] = Math.max(needs[i], needs[i + 1] - 22 / SAMPLES);
    }
  }
  // where one is t seconds after it has set out: on its way, on the circle, or fading
  function where(t, out) {
    if (t < way.long) { const u = t / way.long; return along(.35 * u + .65 * u * u * (3 - 2 * u), out); }
    const c = (t - way.long) / ROUND, a = way.enters + way.hand * c * Math.PI * 2, r = WIDE * (1 + .25 * Math.max(0, c - 1)); // round to where it came in, then a little further
    return out.set(way.gx + Math.sin(a) * r, way.gy + .10 * Math.sin(c * 6.28) + .55 * Math.max(0, c - .8), way.gz + Math.cos(a) * r);
  }
  function gone() { time = -1; stream = null; leaving = 0; shows = 0; mesh.visible = false; U.uPuff.value.z = 0; }
  function flies(dt) {
    time += dt;
    if (leaving) { leaving += dt; shows = Math.max(0, shows - dt / GOES); if (!shows) { gone(); return; } }
    if (stream) { if (!leaving) shows = Math.min(1, shows + dt / 1.2); plansStream(dt); }
    const all = way.long + ROUND + FADES; if (stream) rounds += dt / all;
    const high = 2 * Math.tan(camera.fov * Math.PI / 360) * load.seen;
    if (!stream && time > all + lag) { gone(); return; }
    uniforms.uBright.value = (load.glows ?? 1.25) / pipeline.look.exposure.value; // equally bright in rain and in sun
    mesh.count = n;
    for (let i = 0; i < n; i++) {
      // in a stream each one sets out again as soon as it has faded; those that have not set out yet wait their turn
      const d = dice[i], turnOf = rounds - i / n, t = stream ? Math.max(0, turnOf - Math.floor(turnOf)) * (turnOf > 0) * all : Math.max(0, time - lag * i / Math.max(1, n - 1)), on = shows * smooth(0, .35, t) * smooth(all, all - FADES, t), calm = smooth(way.long * .7, way.long, t);
      where(t, p);
      where(t + .05, q).sub(p).setY(0).normalize();
      const near = stream ? smooth(0, .9, t) : 1, aside = d.side * load.apart[0] * wide * near * lerp(1, .45, calm) + .10 * Math.sin(t * 2.3 + d.lean), up = d.up * load.apart[1] * wide * near + .09 * Math.sin(t * 3.1 + d.lean * 2);
      p.x += q.z * aside; p.z -= q.x * aside; p.y += up;
      const s = Math.max(load.size, high * p.distanceTo(eye)) * d.size * (load.soft ? 1 : on);
      if (load.tumbles) turn.setFromEuler(e.set(d.lean + t * d.spin, d.lean * 2 + t * d.spin * .7, t * d.spin * .5)); else turn.copy(camera.quaternion);
      mesh.setMatrixAt(i, m.compose(p, turn, big.setScalar(Math.max(1e-4, s))));
      there.array[i] = load.soft ? on : on > .02 ? 1 : 0;
    }
    mesh.instanceMatrix.needsUpdate = there.needsUpdate = true;
    // grass and cloth feel it as it goes by
    const mid = stream ? time % way.long : Math.max(0, time - lag * .5);
    where(mid, p); where(mid + .05, q).sub(p);
    U.uPuff.value.set(p.x, p.z, shows * (stream ? .6 * smooth(0, .5, mid) * smooth(way.long, way.long - .8, mid) : smooth(0, .5, time) * smooth(all, all - 1.4, time)), .16);
    if (q.lengthSq() > 1e-8) { q.setY(0).normalize(); U.uPuffTo.value.set(q.x, q.z); }
  }

  const wind = {
    get gusts() { return gusts; },     // how many there have been in this place
    get since() { return since; },     // seconds since the last one began
    get blows() { return time >= 0; },
    get streams() { return !!stream && !leaving; },
    get many() { return time >= 0 ? n : 0; }, // how many are in the air
    blow: (goal, many = load.count) => starts(goal, many),
    stream({ mark: [x, y, z] }) {
      wants[0] = x; wants[1] = y; wants[2] = z;
      if (stream && !leaving) return;
      const still = time >= 0 && !!stream;
      stream = [x, y, z];
      leaving = 0;
      if (still) return;
      n = MOST; wide = 1.15; shows = rounds = time = 0; since = 0; gusts++;
      way.eyes = player.yaw; way.long = 0;
      mesh.visible = true;
      plansStream(0);
      sounds();
    },
    fades() { if (time >= 0 && !leaving) leaving = 1e-6; },
    update(dt) { since += dt; if (time >= 0) flies(dt); },
    stop() { gone(); since = 1e3; },
  };
  return wind;
}
