// He cooks beside the old woman. Three choices: how much salt, when to turn, when to stop. She raises an eyebrow just before he makes a mistake,
// and whatever he does, it will be good: what counts comes afterwards (village.meal.js).
import * as THREE from 'three';
import * as W from './village.world.js';
import { HEARTH } from './village.pot.js';
import { clamp } from '../world.js';

export const COOK_SOUNDS = ['stew', 'hiss', 'salt', 'voice/3c07', 'voice/3c22'];
const [hx, hz] = HEARTH, LOW = .58, FAR = .78, AWAY = Math.atan2(.72, -.50);   // how far he goes down, how far from the middle of the pot he kneels, and on which side: the same as at the meal
const SALT = { all: 4.6, little: .42, warns: .62, much: .76 };                 // seconds for all of it; shares: less is too little, she warns him, more is too much
const TURN = { early: 2.6, warns: 6.4, late: 8.0, speaks: 9.6 };               // seconds: before that it does not boil yet; she warns him; it has gone quiet; he says so himself
const STOP = { all: 7.0, thin: .46, warns: .72, over: .84 };                   // stirring until it is ready
const STIRS = { elbow: [1, -.45, 0], lean: .27, honest: true }, GRAINS = 46;
const around = (angle, far) => [hx + Math.sin(AWAY + angle) * far, hz + Math.cos(AWAY + angle) * far];

export function createCooking(ctx, { root, people, director, touch, pot, then }) {
  const { player, things, sound, hud, engine, phone } = ctx, { later } = director, she = people.old_woman, boy = people.village_child;
  const at = new THREE.Vector3(), up = new THREE.Vector3(), along = new THREE.Vector3(), out = new THREE.Vector3();
  let part = '', s, time = 0;
  const fresh = () => ({ clock: 0, held: false, told: false, quiet: false, muttered: false, spoils: 0, turns: 0, hinted: new Set() });

  // ---------- the salt ----------
  const fall = new Float32Array(GRAINS * 3).fill(-50), life = new Float32Array(GRAINS), dots = new THREE.BufferGeometry(), places = new THREE.BufferAttribute(fall, 3).setUsage(THREE.DynamicDrawUsage), pixels = { value: 800 };
  dots.setAttribute('position', places);
  const grains = new THREE.Points(dots, new THREE.ShaderMaterial({ name: 'salt', toneMapped: false, uniforms: { uSkyC: engine.U.uSkyC, uPix: pixels }, vertexShader: 'uniform float uPix; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = max(1.5, .0034 * uPix / -p.z); }', fragmentShader: 'uniform vec3 uSkyC; void main() { gl_FragColor = vec4(uSkyC * .6 + vec3(1.5, 1.2, .9), 1.); }' }));
  grains.frustumCulled = false;
  grains.visible = false;
  root.add(grains);
  let next = 0;
  function trickles(dt, yes) {
    if (yes) for (let n = Math.ceil(dt * 70); n--;) { const i = next++ % GRAINS; fall[i * 3] = at.x + (Math.random() - .5) * .022; fall[i * 3 + 1] = at.y - .055; fall[i * 3 + 2] = at.z + (Math.random() - .5) * .022; life[i] = .01; }
    for (let i = 0; i < GRAINS; i++) if (life[i] > 0) { life[i] += dt; fall[i * 3 + 1] -= (1.1 + 7 * life[i]) * dt; if (fall[i * 3 + 1] < pot.at[1] + .33) { life[i] = 0; fall[i * 3 + 1] = -50; } }
    places.needsUpdate = true;
  }

  const place = { at: [hx, pot.at[1] + .38, hz], size: .35, mark: [hx, pot.at[1] + .95, hz], low: true, first: () => true };
  const salt = things.add({ ...place, word: 'Salt', icon: 'pour', hold: SALT.all, ready: () => part === 'salt', use() { seasoned(); } });
  const turn = things.add({ ...place, word: 'Turn', icon: 'hand', ready: () => part === 'turn', use() { turned(); } });
  const stop = things.add({ ...place, word: 'Stir', icon: 'hand', hold: STOP.all, ready: () => part === 'stop', use() { ready(); } });

  const once = (id, text, seconds = 6) => { if (s.hinted.has(id)) return; s.hinted.add(id); hud.hint(text, seconds); };
  function speaks() { if (s.told) return; s.told = true; she.talk(director.sayNow('3c07')); }
  function seasoned() { if (part !== 'salt') return; speaks(); part = 'turn'; s.clock = 0; s.spoils += salt.done > SALT.much ? 1 : 0; once('turn', 'Turn it before it goes quiet'); }
  function turned() {
    s.turns = 1.5;
    sound.play('stew', .5, 0, 1.4);
    if (s.clock < TURN.early) { s.clock *= .4; return; } // too early: no harm done
    if (s.clock > TURN.late) { s.spoils++; sound.play('hiss', .5); }
    part = 'stop';
    s.clock = 0;
    once('stop', phone ? 'Hold to stir. Let go when it is ready' : 'Hold E to stir, and let go when it is ready');
  }
  function ready() { if (part !== 'stop') return; part = 'done'; she.brow = 0; later(.7, () => she.nod()); later(2.6, () => then()); }

  return {
    get on() { return !!part; }, get part() { return part; }, get state() { return s; }, low: LOW, salt, turn, stop,
    begin() {
      s = fresh();
      part = 'salt';
      salt.done = stop.done = 0;
      pot.show('burns');
      pot.thick = 0;
      pot.boils = .25;
      for (const name of people.names) { people.holds(name, true); people[name].vanish(); }
      for (const [person, angle, far] of [[she, 2.10, .98], [boy, 3.45, 1.45]]) { const [x, z] = around(angle, far); person.appear(x, W.floorAt(x, z), z, Math.atan2(hx - x, hz - z)); person.does('sit'); person.down = .22; }
      boy.watch(false);
      const [x, z] = around(0, FAR), y = W.floorAt(x, z);
      player.stand(x, z, y, Math.atan2(x - hx, z - hz) - .22, -.44);
      grains.visible = true;
      hud.onlyAction(true);
      sound.mood({ forest: .10, village: .12, tanpura: .10, wind: 0, stream: 0, fire: .55, spoons: 0 }, .6);
      later(2.0, () => once('salt', phone ? 'Hold to add salt, let go when it is enough' : 'Hold E to add salt, let go when it is enough'));
    },
    hide() { if (part) hud.onlyAction(false); part = ''; grains.visible = false; she.brow = she.tilt = 0; boy.watch(true); },
    update(dt) {
      if (!part) return;
      time += dt;
      s.clock += dt;
      const working = things.working, sure = k => Math.max(0, Math.sin(k));
      let brow = 0, hears = .25;
      if (part === 'salt') {
        const on = working === salt;
        if (on && salt.done > .30) speaks();                       // he hesitates, and she sees it
        if (s.held && !on && salt.done < SALT.little) speaks();
        if (s.held && !on && salt.done >= SALT.little) seasoned();
        s.held = on;
        brow = salt.done > SALT.warns && salt.done < SALT.much + .06 ? 1 : 0;
        const rx = Math.cos(AWAY), rz = -Math.sin(AWAY); // his right, as he kneels there: the hand comes in from that side, so that one sees the grains fall
        at.set(hx - rx * .015, pot.at[1] + .60 + (on ? .004 * Math.sin(time * 21) : 0), hz - rz * .015);
        touch.right.reach(at.x + rx * .085, at.y, at.z + rz * .085, [rx * .25, .95, rz * .25], [-rx * .92 - Math.sin(AWAY) * .25, -.34, -rz * .92 - Math.cos(AWAY) * .25], on ? 1.0 : 1.35, 1.2, STIRS);
        trickles(dt, on && touch.right.there > .8);
        sound.during('salt', .5, on);
      } else trickles(dt, false);
      if (part === 'turn') {
        const t = s.clock;
        hears = t < TURN.warns ? clamp(.25 + t / 4.5) : clamp(1 - (t - TURN.warns) / (TURN.late - TURN.warns));  // it boils up, and falls quiet when it begins to catch
        brow = t > TURN.warns - .5 && t < TURN.late + .6 ? 1 : 0;
        if (t > TURN.late) pot.thick = .35 + .05 * (t - TURN.late); else pot.thick = .05 * t;
        if (t > TURN.speaks && !s.muttered && director.quiet) { s.muttered = true; director.sayNow('3c22'); }
      }
      if (part === 'stop') {
        const on = working === stop;
        hears = .75;
        pot.thick = .40 + .60 * clamp(stop.done / STOP.warns) + 1.0 * Math.max(0, stop.done - STOP.over);
        brow = stop.done > STOP.warns - .05 && stop.done < STOP.over + .05 ? 1 : 0;
        if (s.held && !on && stop.done >= STOP.thin) ready();
        s.held = on;
        if (on) s.turns = Math.max(s.turns, .4);
      }
      if (part === 'done') hears = .45;
      she.brow = brow;
      she.down = brow ? -.03 : .24;      // she lifts her head from the pot, tilts it a little, and looks at him
      she.tilt = brow ? .20 : 0;
      she.watch(!!brow || part === 'done' || !director.quiet);
      pot.boils += (hears - pot.boils) * (1 - Math.exp(-dt * 2.2));
      sound.near('stew', .10 + .55 * pot.boils * (.9 + .1 * sure(time * 3)), 0);
      // his hand on the ladle
      if (s.turns > 0 && part !== 'salt') {
        s.turns -= dt;
        pot.stir(pot.angle + dt * (touch.right.there > .6 ? 3.6 : 0) * Math.sin(Math.min(1, s.turns * 2.4) * Math.PI / 2));
      }
      if (part === 'turn' || part === 'stop') {
        pot.grip(at, up);
        const c = Math.cos(player.yaw), n = Math.sin(player.yaw);
        along.set(-n - c * .5, 0, -c + n * .5).addScaledVector(up, -along.dot(up)).normalize();
        out.crossVectors(along, up);
        touch.right.reach(at.x + out.x * .014, at.y + out.y * .014, at.z + out.z * .014, out.toArray(), along.toArray(), 2.6, .95, STIRS);
      }
    },
    light(height) { pixels.value = height; },
  };
}
