// The morning after the third night, scene F of chapter 2: what he came to say, the blessing, the water that comes when it is asked,
// a month of washing, a laugh after eleven years, a village in a flame, and the way on. "?scene=ashram&at=dawn" begins there, "&at=water" at the river.
//   steps: talk | river (he goes down to it) | ask, breath, wave (three tries; the last one always goes over everybody) | wet, laughs | flame | broom, leaves | over
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { dress } from '../engine/materials.js';
import { makeSurge, makeRing } from '../engine/smoke.js';
import { makeFlames } from '../engine/effects.js';
import { belong } from '../lit.js';
import { createProps } from '../props.js';
import { loadShape } from '../models.js';
import { voicesOf } from '../story.js';

const MUTTERS = { river: '2f12', leaves: '2f13' };
export const DAWN_LINES = ['2f01', '2f02', '2f03', '2f04', '2f05', '2f06', '2f07', '2f08', '2f09', '2f10', '2f11', ...Object.values(MUTTERS)];
export const DAWN_SOUNDS = ['inhale', 'exhale', 'wave', 'laundry', 'laugh_grumpy', 'pour', 'splash', 'glow', 'drips', 'light', 'flute_ashram', ...voicesOf(DAWN_LINES)];

const [ax, az] = W.ALTAR, ay = W.groundH(ax, az);
const STANDS = [-.6, -.9], SAGE_AT = [-.35, -3.0], GRUMPY_AT = [2.9, -5.4], NANDAN_AT = [3.6, -2.7]; // the four of them at the fire, in the morning
const STRAW = [-.35, -20.35];                       // the straw man in the river
const BREATH = 2.5, NEARLY = .42, EASIER = .14;     // seconds until the rings meet; how far beside it still counts, and how much more after every slip
const TRIES = 3;                                    // the third one is the last, whatever he does
const LINE = { from: [2.55, -12.75], to: [6.35, -13.75], high: 1.62 }; // the washing line, beside the way to the river
const WASH = [[.16, .62, .78, [.78, .72, .60]], [.36, .50, .62, [.80, .50, .20]], [.58, .70, .84, [.82, .79, .72]], [.82, .46, .58, [.66, .30, .14]]]; // where on the line, wide, long, colour
const WETS = [[.55, -12.6], [-1.05, -12.2], [1.75, -12.0]]; // where grumpy sage, sage and Nandan stand when it goes over them
const LEAVES = [-.2, 1.2], GONE = 13.2;             // where he stands with the broom; so far along the way out he is gone
const NOTES = { talk: 'The fire is still burning. There is something I never said.', ask: 'The water comes when it is asked. I should ask it, and breathe with it.', breath: 'Breathe in, and let go when the two rings meet.', wet: 'Everybody is wet. The washing too.', laughs: 'He is laughing. I did not know that he could.', flame: 'The old sage is looking into a flame with his eyes shut.', broom: 'I have the broom in my hands. Somebody will have to have it.' };

export async function createDawn(ctx, o) {
  const { engine, player, things, sound, hud, input, phone, calm } = ctx, { camera, U } = engine, eye = camera.position, { root, tex, nandan, sage, grumpy, parrot, director, sky } = o, { later } = director, look = ctx.pipeline.look;
  const { copies, ...props } = createProps({ engine, root });

  // ---------- the straw man ----------
  // two sticks, straw at his cuffs and under his shirt, a pot for a head with a face painted on it
  const straw = dress(engine, 'leaf', { map: tex.grass, loose: true, straw: true }), pole = dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [1.6, 1.25, .9], dry: 1 });
  const [post, arms] = copies(W.makeHandle(), pole, 2, 2), tufts = copies(W.makeBrush(), straw, 5, 3), man = { lean: 0, turn: 0, swings: 0 };
  const him = new THREE.Group(), potHead = await loadShape('pot', { bright: 1.15, metal: 0 });
  {
    const plain = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: .95, metalness: 0, side: THREE.DoubleSide, ...more }), cloth = plain(0x8a5a34), g = new THREE.CylinderGeometry(.13, .30, .80, 18, 6, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), low = .4 - p.getY(i), k = 1 + .10 * low * Math.sin(a * 6) + .05 * low * Math.sin(a * 11 + 2); p.setXYZ(i, p.getX(i) * k, p.getY(i) - .05 * low * Math.sin(a * 3 + 1), p.getZ(i) * k * .72); }
    g.computeVertexNormals();
    him.add(new THREE.Mesh(g.translate(0, 1.02, 0), cloth));
    for (const s of [-1, 1]) him.add(new THREE.Mesh(new THREE.CylinderGeometry(.055, .105, .52, 12, 1, true).rotateZ(s * 1.50).translate(s * .33, 1.33, 0), cloth));
    potHead.scale.setScalar(.92); potHead.rotation.x = Math.PI; potHead.position.y = 1.72; // upside down
    him.add(potHead);
    const ink = plain(0x1c0f08), white = plain(0xe8dcc0);
    for (const s of [-1, 1]) { him.add(new THREE.Mesh(new THREE.CircleGeometry(.030, 14).translate(s * .052, 1.60, .165), white), new THREE.Mesh(new THREE.CircleGeometry(.014, 10).translate(s * .050, 1.598, .170), ink)); him.add(new THREE.Mesh(new THREE.TorusGeometry(.036, .006, 5, 12, 2.2).rotateZ(.47).translate(s * .052, 1.622, .163), ink)); }
    him.add(new THREE.Mesh(new THREE.TorusGeometry(.055, .007, 5, 16, 2.4).rotateZ(Math.PI + .37).translate(0, 1.565, .160), ink)); // he is content with his place
  }
  const hisSeat = belong(him, U, { radius: .01 });
  him.rotation.order = 'YXZ';
  root.add(him);
  function strawMan(dt) {
    man.swings = Math.max(0, man.swings - dt * .4);
    const [x, z] = STRAW, y = W.waterY(x) - .40, sway = man.lean + .16 * man.swings * Math.sin(clock * 5.5), turn = man.turn + .5 * man.swings * Math.sin(clock * 3.1), sin = Math.sin(turn), cos = Math.cos(turn), at = (side, up, ahead) => [x + cos * side + sin * (ahead - sway * up), y + up, z - sin * side + cos * (ahead - sway * up)];
    post.put(...at(0, 0, 0), turn, -sway, 0, .95);
    arms.put(...at(.72, 1.36, 0), turn, -sway, Math.PI / 2, .77);
    [[.60, 1.36, 0, -Math.PI / 2 - .2, .42], [-.60, 1.36, 0, Math.PI / 2 + .2, .42], [.07, .82, .05, .22, .95], [-.07, .82, -.04, -.22, .95], [0, .80, .02, 0, 1.0]].forEach(([side, up, ahead, roll, size], i) => tufts[i].put(...at(side, up, ahead), turn, -sway, Math.PI + roll, size));
    hisSeat.place(x, y, z, turn);
    him.position.set(x, y, z);
    him.rotation.set(-sway, turn, 0);
  }

  // ---------- the washing ----------
  const cloths = [], cord = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x6a5638, roughness: 1 })), group = new THREE.Group(), NX = 7, NY = 6, sag = t => LINE.high - .20 * 4 * t * (1 - t);
  const lineAt = t => { const x = lerp(LINE.from[0], LINE.to[0], t), z = lerp(LINE.from[1], LINE.to[1], t); return [x, Math.max(W.groundH(...LINE.from), W.groundH(...LINE.to)) + sag(t), z]; };
  cord.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(...lineAt(i / 8)))), 24, .008, 5);
  group.add(cord);
  for (const [t, wide, long, colour] of WASH) {
    const g = new THREE.PlaneGeometry(wide, long, NX, NY), mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(...colour), roughness: .95, metalness: 0, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    group.add(mesh);
    cloths.push({ t, wide, long, mesh, dry: mesh.material.color.clone(), g });
  }
  belong(group, U, { radius: .01 });
  root.add(group);
  const posts = copies(W.makeHandle(), pole, 2, 2);
  posts.forEach((p, i) => { const [x, z] = i ? LINE.to : LINE.from; p.put(x, W.groundH(x, z) - .1, z, i, 0, 0, 1.05); });
  let wet = 0, clock = 0;
  const along = Math.atan2(-(LINE.to[1] - LINE.from[1]), LINE.to[0] - LINE.from[0]), ux = Math.cos(along), uz = -Math.sin(along);
  function washing(dt) { // a light wind by day; wet, it hangs heavy and drips
    clock += dt;
    for (const c of cloths) {
      const p = c.g.attributes.position, blow = lerp(.085, .02, wet) + (d.gust ?? 0) * .5;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const u = i / NX, v = j / NY, t = c.t + (u - .5) * c.wide / Math.hypot(LINE.to[0] - LINE.from[0], LINE.to[1] - LINE.from[1]), [x, y, z] = lineAt(t), wave = v * v * (blow * (Math.sin(clock * 1.9 + u * 3 + c.t * 9 - v * 2) + .5 * Math.sin(clock * 3.3 + u * 5)) + .02 * Math.sin(u * 9 + c.t * 5));
        p.setXYZ(j * (NX + 1) + i, x + uz * wave, y - v * c.long * (1 + .06 * wet), z - ux * wave);
      }
      p.needsUpdate = true;
      c.g.computeVertexNormals();
      c.mesh.material.color.copy(c.dry).multiplyScalar(1 - .48 * wet);
      c.mesh.material.roughness = .95 - .45 * wet;
    }
  }

  // ---------- the water ----------
  const surge = makeSurge(engine, { wide: 15, high: 2.7 }), ring = makeRing(engine);
  root.add(surge.mesh, ring.mesh);

  // ---------- the flame in the old sage's hand, and what is in it ----------
  const lamp = makeFlames([[[0, -50, 0], .16]]), dish = new THREE.Mesh(new THREE.LatheGeometry([[.001, .006], [.026, .004], [.046, .020], [.052, .036], [.046, .035], [.030, .018], [.001, .012]].map(p => new THREE.Vector2(...p)), 18), new THREE.MeshStandardMaterial({ color: 0x8a4a2a, roughness: .85, metalness: 0, side: THREE.DoubleSide })), dishes = new THREE.Group();
  dishes.add(dish);
  const dishSeat = belong(dishes, U, { radius: .01 });
  root.add(lamp.mesh, dishes);
  const picture = await new THREE.TextureLoader().loadAsync('./tex/vision.webp'), uOpen = { value: 0 }, uWide = { value: 1 };
  picture.colorSpace = THREE.SRGBColorSpace;
  const vision = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    name: 'vision', transparent: true, depthFunc: THREE.AlwaysDepth, toneMapped: false, // it writes how near it is, or the mist of the forest would be laid over it
    uniforms: { map: { value: picture }, uOpen, uWide, uNoise: U.uNoise, uLit: U.uLit },
    vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = vec4(position.xy, -.96, 1.); }',
    fragmentShader: `varying vec2 q; uniform sampler2D map, uNoise; uniform float uOpen, uWide; uniform vec4 uLit;
      void main() { float t = uLit.z, n = texture2D(uNoise, vec2(q.x * .20, q.y * .16 - t * .10)).r - .5, m = texture2D(uNoise, vec2(q.x * .6, q.y * .5 - t * .33)).g - .5;
        vec2 p = vec2(q.x * uWide, q.y + .08); float k = uOpen, tall = mix(.05, 2.9, k * k), y = (p.y + .20 + tall * .42) / tall; // a flame that grows until it is all there is
        float yy = clamp(y, .0001, .9999), half_ = tall * .92 * pow(yy, .52) * pow(1. - yy, .95), e = half_ - abs(p.x + (n * .20 + m * .06) * yy * tall), a = smoothstep(0., .045 * tall, e) * step(0., y) * step(y, 1.);
        vec2 uv = vec2(p.x / 1.42 + .5, (q.y + .98) / 1.95) + vec2(n, m) * .010; vec3 c = vec3(1., .30, .05) * (1.0 + 1.6 * (1. - smoothstep(0., .16, e / tall))); float inside = smoothstep(.62, .95, k);
        if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) { vec4 s = texture2D(map, uv); c = mix(c, s.rgb * (1.05 + .25 * m) * vec3(1.12, .98, .80), inside * s.a); }
        c += vec3(1., .42, .10) * .22 * (1. - inside * .7) * (1. + n); if (a < .03) discard; gl_FragColor = vec4(c, a); }`,
  }));
  const night = new THREE.Mesh(vision.geometry, new THREE.ShaderMaterial({ name: 'the rest grows dark', transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uOpen }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float uOpen; void main() { gl_FragColor = vec4(.022, .006, .001, .94 * smoothstep(0., .5, uOpen)); }' }));
  for (const [mesh, order] of [[night, 13], [vision, 14]]) { mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; root.add(mesh); }

  // ---------- the state ----------
  let d;
  const fresh = () => ({ tale: {}, step: '', time: 0, idle: 0, tries: 0, right: 0, asked: false, holding: false, held: 0, slips: 0, pause: 0, wave: null, passed: false, met: 0, drops: 0, led: 0, ledTo: null, said: new Set(), flame: 0, gust: 0, laughs: 0, voice: null, hinted: false, gave: false });
  const go = step => { d.step = step; d.time = d.idle = 0; }, lead = (x, y, z, seconds, pull = 1.5) => { d.led = seconds; d.ledTo = [x, y, z, pull]; }, near = (x, z) => Math.hypot(x - player.x, z - player.z), side = (x, z) => .8 * ((x - player.x) * Math.cos(player.yaw) - (z - player.z) * Math.sin(player.yaw)) / (near(x, z) || 1);
  const says = (who, id, how) => o.speaks(who, id, how), chain = (list, then) => { const next = i => { if (i >= list.length) { then?.(); return; } const [id, who, wait = .8, how] = list[i], long = who ? says(who, id, how) : o.say(id); later(long + wait, () => next(i + 1)); }; next(0); };

  function begins(at) {
    d = fresh();
    director.forget();
    o.hides();
    Object.assign(sky, { clear: 1, dusk: 0, night: 0, dawn: 1, rain: 0, cut: true });
    o.nights.embers(.72);
    wet = 0;
    man.lean = man.swings = 0; man.turn = .25;
    for (const [who, spot] of [[sage, SAGE_AT], [grumpy, GRUMPY_AT], [nandan, NANDAN_AT]]) { o.put(who, spot, who === sage ? STANDS : W.ALTAR, who === sage ? 'stand' : 'sit'); who.watch(true); who.face(...(who === sage ? STANDS : W.ALTAR)); }
    grumpy.sleeps = true;
    parrot.sitAt(ax + .5, ay + .54, az + .5, .8);
    hud.setVoice('Bow', true);
    sound.mood({ night_drone: 0, sages_hum: 0, night: 0, tanpura: .15 }, 3);
    if (at === 'water') { o.stand(-.9, -13.2, STRAW[0], -1, STRAW[1]); go('river'); return; }
    o.stand(...STANDS, SAGE_AT[0], ay + 1.35, SAGE_AT[1]);
    go('talk');
    later(2.6, () => chain([['2f01', null, .7], ['2f02', sage, 1.0], ['2f03', null, .7], ['2f04', sage, 1.3], ['2f05', sage, .9, 'open']], () => { ctx.safe('water'); go('river'); sound.play('glow', .4); sound.play('bell', .25); }));
  }

  // ---------- asking the water ----------
  const atRiver = () => near(W.LANDING[0], W.LANDING[1]) < 2.4;
  const breath = things.add({
    at: [0, 0, 0], size: 2, mark: [0, -60, 0], word: 'Breathe in', icon: 'wind', hold: 1e7,
    ready() { const l = things.looking; breath.at[0] = eye.x + l.x; breath.at[1] = eye.y + l.y; breath.at[2] = eye.z + l.z; return d?.step === 'breath' && d.pause <= 0; },
    use() {},
  });
  function asks() {
    go('breath');
    d.pause = .8;
    hud.openVoice(false);
    hud.onlyAction(true);
    sound.play('glow', .3);
    d.gust = .15;
    if (!d.hinted) { d.hinted = true; later(.8, () => hud.hint(phone ? 'Hold still and breathe in' : 'Stand still and hold E', 7)); }
  }
  function breathes(dt) {
    d.pause = Math.max(0, d.pause - dt);
    const asking = d.step === 'breath', holds = asking && things.working === breath, enough = NEARLY + EASIER * d.slips;
    if (holds) {
      if (!d.holding) { d.holding = true; d.held = 0; d.voice = sound.play('inhale', .7); hud.hideHint(); }
      d.held += dt;
      if (d.held > .7 && !d.said.has('meet')) { d.said.add('meet'); hud.hint('Let go when they meet', 3); }
      if (d.held > BREATH + enough + .15) letsGo(false);
    } else if (d.holding) {
      d.holding = false;
      d.voice?.volume.gain.setTargetAtTime(0, sound.context.currentTime, .1);
      if (d.held > .35) letsGo(Math.abs(d.held - BREATH) <= enough); else d.held = 0;
    }
    if (asking) breath.done = holds ? Math.min(.999, d.held / BREATH) : 0;
    ring.strength.value += ((asking && d.pause <= 0 ? holds ? 1 : .42 : 0) - ring.strength.value) * (1 - Math.exp(-dt * 7));
    d.met = Math.max(0, d.met - dt * 1.4);
    ring.met.value = d.met;
    ring.open.value = holds ? 1 - d.held / BREATH : 1;
    ring.mesh.visible = ring.strength.value > .01 || d.met > 0;
    if (ring.mesh.visible) { ring.mesh.position.set(0, 0, -1).applyMatrix4(camera.matrixWorld); ring.mesh.quaternion.copy(camera.quaternion); }
  }
  function letsGo(right) {
    d.holding = false;
    d.held = 0;
    things.working = null;
    d.tries++;
    hud.onlyAction(false);
    const last = d.tries >= TRIES;
    if (right || last) { d.met = 1; d.right++; }
    if (last) { rises('home'); return; } // it has listened very well this time
    if (right) { rises('river'); return; }
    // a pot's worth, on his own head
    d.slips++;
    d.drops = 1;
    sound.play('pour', .8);
    later(.12, () => sound.play('splash', 1));
    player.shake = calm ? 0 : Math.max(player.shake, .7);
    hud.buzz(50);
    go('ask');
    d.pause = 1.6;
    if (d.slips > 1) later(1.2, () => hud.hint('Let go when the rings meet', 5));
  }
  // The river stands up. The first times it goes the other way, over the straw man; the last time it comes home with him.
  function rises(way) {
    go('wave');
    d.wave = { way, time: 0, from: way === 'river' ? -18.3 : -25.5, to: way === 'river' ? -27 : -5.5, long: way === 'river' ? 2.1 : 3.4 };
    d.passed = d.hit = d.over = false;
    surge.way.value = way === 'river' ? 1 : -1;
    surge.x.value = STRAW[0];
    sound.play('wave', way === 'river' ? .75 : 1);
    lead(STRAW[0], -.4, STRAW[1], 1.6, 1.8);
    if (way === 'home') for (const [i, who] of [grumpy, sage, nandan].entries()) { o.put(who, WETS[i], W.LANDING, 'stand'); who.face(...W.LANDING); } // they have come to watch, behind his back
  }
  function waves(dt) {
    const f = d.wave;
    if (f) {
      f.time += dt;
      const k = f.time / f.long, z = lerp(f.from, f.to, k), power = smooth(0, .22, k) * (1 - smooth(.80, 1.08, k));
      surge.mesh.visible = k < 1.08;
      surge.at.value = z;
      surge.low.value = (f.way === 'river' ? W.waterY(0) : Math.max(W.waterY(0), W.groundH(.2, z))) - .25; // it stands on the river, and climbs the bank
      surge.power.value = power * (f.way === 'home' ? 1.15 : .8);
      surge.time.value = f.time;
      if (!d.hit && (f.way === 'river' ? z < STRAW[1] + .3 : z > STRAW[1] - .3)) { d.hit = true; man.swings = 1; man.lean = f.way === 'river' ? .10 * d.right : -.55; sound.play('splash', .8, 0, undefined, undefined, side(...STRAW)); }
      if (f.way === 'home' && !d.passed && z > player.z - .6) { d.passed = true; d.drops = 1; player.shake = calm ? 0 : .8; hud.buzz(90); }
      if (f.way === 'home' && !d.over && z > -13) { d.over = true; d.soaks = true; sound.play('laundry', 1); d.gust = .5; }
      if (k > 1.1) { d.wave = null; surge.mesh.visible = false; if (f.way === 'river') { go('ask'); d.pause = .8; sound.play('bell', .2); } else drenched(); }
    }
    if (d.soaks) wet = Math.min(1, wet + dt * 1.6);
    d.gust *= Math.exp(-dt * 1.3);
    d.drops = Math.max(0, d.drops - dt * .20);
    look.drops.value = d.drops;
    U.uWet.value = Math.max(U.uWet.value, .95 * wet);
  }
  // He turns round. There they all stand.
  function drenched() {
    go('wet');
    sound.play('drips', .7);
    sound.play('drips', .5, 0, undefined, undefined, .5);
    grumpy.sleeps = false;
    lead(WETS[0][0], W.groundH(...WETS[0]) + 1.35, WETS[0][1], 6.5, 2.0);
    for (const who of [grumpy, sage, nandan]) { who.face(player.x, player.z); who.watch(true); }
    later(2.6, () => { const l = o.say('2f06'); later(l + 3.0, () => { // a long silence
      go('laughs');
      sound.play('laugh_grumpy', .95, 0, undefined, undefined, side(...WETS[0]) * .6);
      later(1.8, () => { d.laughing = true; });
      later(3.6, () => nandan.nod());
      later(5.6, () => { const k = o.say('2f07'); later(k + 4.2, () => { d.laughing = false; ctx.wipe(sees); }); });
    }); });
  }

  // ---------- Divya Drishti ----------
  function sees() {
    go('flame');
    d.drops = 0; look.drops.value = 0;
    wet = .55;
    d.soaks = false;
    grumpy.laughs = 0;
    o.put(sage, [-.2, -2.6], STANDS, 'stand'); o.put(grumpy, [2.3, -4.9], STANDS, 'stand'); o.put(nandan, [-2.5, -3.4], STANDS, 'stand');
    o.stand(...STANDS, -.2, ay + 1.28, -2.6);
    sage.sleeps = true;
    sage.watch(false);
    later(.9, () => { sound.play('light', .5); d.lamp = true; });
    later(3.0, () => { d.opens = true; sound.play('glow', .7); });
    later(5.2, () => chain([['2f08', sage, 1.1], ['2f09', sage, .9]], () => { d.opens = false; later(2.4, () => { sage.sleeps = false; sage.watch(true); d.lamp = false; later(1.6, () => ctx.wipe(() => { ctx.safe('leaves'); goes(); })); }); }));
  }
  function flame(dt) {
    const on = d.lamp ? 1 : 0, a = sage.turn;
    d.flame += (on - d.flame) * (1 - Math.exp(-dt * 3));
    if (d.flame > .01 && d.step === 'flame') { sage.hand.hold(sage.at.x + Math.sin(a) * .40 - Math.cos(a) * .10, sage.at.y + 1.10, sage.at.z + Math.cos(a) * .40 + Math.sin(a) * .10); const x = sage.at.x + Math.sin(a) * .47 - Math.cos(a) * .06, z = sage.at.z + Math.cos(a) * .47 + Math.sin(a) * .06, y = sage.at.y + 1.13; dishSeat.place(x, y, z); dishes.position.set(x, y, z); dishes.visible = true; lamp.move(0, x, y + .045, z, .17 * d.flame); } else { lamp.move(0, 0, -50, 0, .1); dishes.visible = false; }
    lamp.burning[0] = d.flame; lamp.changed(); lamp.time.value = clock;
    lamp.mesh.visible = d.flame > .01;
    uOpen.value = clamp(uOpen.value + (d.opens ? dt / 2.6 : -dt / 1.8));
    uWide.value = camera.aspect;
    vision.visible = night.visible = uOpen.value > .005;
  }

  // ---------- who will sweep? ----------
  function goes() {
    go('broom');
    wet = .35;
    sage.sleeps = false;
    sage.hand.rest();
    o.put(sage, [-1.3, -1.7], LEAVES, 'stand'); o.put(grumpy, [2.9, -3.0], LEAVES, 'stand'); o.put(nandan, [-2.7, -.4], LEAVES, 'stand');
    o.stand(...LEAVES, .4, ay + 1.3, -2.4);
    o.takesBroom();
    parrot.sitAt(...o.seat, 3.4);
    for (const who of [sage, grumpy, nandan]) { who.watch(true); who.face(...LEAVES); }
    later(2.4, () => { const l = o.say('2f10'); later(l + .8, () => {
      grumpy.walk([[LEAVES[0] + .75, LEAVES[1] - 1.15]], () => { grumpy.face(player.x, player.z); later(.3, () => { const k = says(grumpy, '2f11', 'scold'); later(k * .5, () => { d.gave = true; o.givesBroom(grumpy); sound.play('stick', .5); hud.buzz(); }); later(k + 1.1, () => { go('leaves'); sage.nod(); sound.play('flute_ashram', .34); hud.setVoice('Bow'); later(1.2, () => nandan.nod()); }); }); }, { fast: 1.25 });
    }); });
  }

  const goal = { mark: [0, 0, 0], near: 0 }, looks = { yaw: 0, pitch: 0, pull: 1.4 }, mark = (x, y, z, far) => { goal.mark[0] = x; goal.mark[1] = y; goal.mark[2] = z; goal.near = far; return goal; };
  const dawn = {
    MUTTERS, WHERE: NOTES, surge, get state() { return d; }, get wet() { return wet; },
    arrange() { d = fresh(); wet = 0; surge.mesh.visible = ring.mesh.visible = vision.visible = night.visible = lamp.mesh.visible = dishes.visible = false; uOpen.value = 0; hud.onlyAction(false); look.drops.value = 0; if (grumpy) grumpy.laughs = 0; sage.sleeps = false; strawMan(0); washing(0); },
    begin: begins,
    toLeave() { begins(); director.restart(); goes(); },
    get runs() { return !!d?.step; },
    get busy() { return !['river', 'leaves'].includes(d.step); },
    get still() { return ['breath', 'wave', 'wet', 'laughs', 'flame'].includes(d?.step); },
    word: () => d.step === 'ask' || (d.step === 'river' && atRiver()) ? 'Ask' : null,
    command() { if ((d.step === 'ask' && d.pause <= 0) || (d.step === 'river' && atRiver())) { asks(); return true; } return ['breath', 'wave', 'wet', 'laughs', 'flame'].includes(d.step); },
    goal() {
      if (d.step === 'river') return mark(W.LANDING[0], W.waterY(-1) + 1.1, W.LANDING[1], 2.0);
      if (d.step === 'leaves') return mark(W.pathX(12), 1.4, 12, 2);
      return null;
    },
    guide() {
      if (d.step === 'flame') return Object.assign(looks, { yaw: Math.atan2(player.x - sage.at.x, player.z - sage.at.z), pitch: Math.atan2(sage.at.y + 1.2 - eye.y, near(sage.at.x, sage.at.z)), pull: 1.6 });
      if (d.step === 'breath' && !input.looking) return Object.assign(looks, { yaw: Math.atan2(player.x - STRAW[0], player.z - STRAW[1]), pitch: Math.atan2(-.7 - eye.y, near(...STRAW)), pull: 1.0 });
      if (!(d.led > 0) || input.looking || Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .003) return null;
      const [x, y, z, pull] = d.ledTo;
      return Object.assign(looks, { yaw: Math.atan2(player.x - x, player.z - z), pitch: Math.atan2(y - eye.y, near(x, z)), pull });
    },
    update(dt) {
      strawMan(dt);
      washing(dt);
      props.update(dt);
      if (!dawn.runs) return;
      d.time += dt;
      d.led = Math.max(0, d.led - dt);
      if (d.step === 'river' && atRiver() && !d.arrived) { d.arrived = true; if (!ctx.tour.drives) hud.hint(phone ? 'Tap Ask' : 'Q to ask', 6); }
      if (d.step === 'ask') d.pause = Math.max(0, d.pause - dt);
      d.laughs += ((d.laughing ? 1 : 0) - d.laughs) * (1 - Math.exp(-dt * 1.4));
      if (grumpy) grumpy.laughs = d.laughs;
      breathes(dt);
      waves(dt);
      flame(dt);
      if (d.step === 'leaves' && player.z > GONE) { go('over'); ctx.finish(); }
    },
    leave() { look.drops.value = 0; picture.dispose(); hud.onlyAction(false); },
  };
  d = fresh();
  return dawn;
}
