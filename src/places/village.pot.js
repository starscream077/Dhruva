// The cooking pot of the village over its fire, for the evening: what is in it, how it boils, and the ladle.
//   pot.show('cold' | 'burns' | '')   pot.boils 0 to 1   pot.thick 0: water and grain, 1: golden and ready, 1.4: too long on the fire   pot.stir(angle)
import * as THREE from 'three';
import * as W from './village.world.js';
import { makeLadle } from './ashram.world.js';
import { loadShape } from '../models.js';
import { createProps } from '../props.js';
import { dress } from '../engine/materials.js';
import { makeBlaze, makeFire } from '../engine/effects.js';
import { clamp, lerp } from '../world.js';

export const HEARTH = W.COURT;
const [hx, hz] = HEARTH, LOOKS = [[0, [.115, .088, .050]], [.55, [.085, .050, .018]], [1, [.062, .029, .007]], [1.4, [.016, .009, .005]]], BUBBLES = 16, FULL = .315; // what it looks like, from raw to burnt; how high the soup stands

export async function createPot(ctx, { root, tex }) {
  const { engine } = ctx, iron = await loadShape('cauldron', { bright: .70, metal: .5 }), { body, copies } = createProps({ engine, root }), hy = W.floorAt(hx, hz);
  // The ladle of the model is pressed down out of sight, and one made in code takes its place (ashram.work.js)
  for (const { geometry: g } of iron.children) {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const r = Math.hypot(a.getX(i), a.getZ(i)); if (a.getY(i) > .392) a.setY(i, .386); else if (r < .165 && a.getY(i) > .29) a.setY(i, .29); }
    a.needsUpdate = true;
  }
  const stuff = new THREE.MeshStandardMaterial({ color: new THREE.Color(...LOOKS[0][1]), roughness: .75, metalness: 0 }), round = new THREE.Group(), surface = new THREE.Mesh(new THREE.CircleGeometry(.178, 24).rotateX(-Math.PI / 2), stuff);
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5, 0, 6.2832, 0, 1.45), stuff, BUBBLES);
  round.add(surface, bubbles);
  const kettle = body(iron, .42), soup = body(round, .01), colours = round.children.map(mesh => mesh.material.color), [ladle] = copies(makeLadle(), dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1], tint: [.62, .44, .28], dry: 1 }), 1), fire = makeFire(engine, [hx, hy + .02, hz], .92);
  bubbles.frustumCulled = false;
  const spots = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 6.283 + .3; return [[hx + Math.cos(a) * .20, hy + .02, hz + Math.sin(a) * .20], .13, .34]; }), licks = makeBlaze(engine, spots, 2), m = new THREE.Matrix4(), pops = Array.from({ length: BUBBLES }, () => ({ at: [0, 0], time: Math.random(), long: 1, size: 0 }));
  root.add(fire.group, licks.mesh);
  let how = '', time = 0, angle = 2.2, now = 0;
  const pot = {
    at: [hx, hy, hz], boils: 0, thick: 1, pixels: fire.pixels,
    get on() { return how === 'burns'; },
    show(what) {
      how = what;
      fire.group.visible = licks.mesh.visible = what === 'burns';
      if (what) { kettle.put(hx, hy - .02, hz); soup.put(hx, hy + FULL, hz, 0, 0, 0, 1, false); ladle.put(hx, hy + .02, hz, angle); } else { kettle.hide(); soup.hide(); ladle.hide(); }
    },
    stir(a) { angle = a; ladle.put(hx, hy + .02, hz, a, 0, .03 * Math.sin(a)); },
    get angle() { return angle; },
    // where his hand holds the ladle, and which way the ladle stands there
    grip(at, up) { const c = Math.cos(angle), s = Math.sin(angle); at.set(hx + c * .20, hy + .62, hz - s * .20); up.set(c * .47, .88, -s * .47); },
    update(dt) {
      if (!how) return;
      time += dt;
      now += (pot.thick - now) * (1 - Math.exp(-dt * 2));
      let i = 0;
      while (i < LOOKS.length - 2 && LOOKS[i + 1][0] < now) i++;
      const [a, from] = LOOKS[i], [b, to] = LOOKS[i + 1], k = clamp((now - a) / (b - a));
      for (const colour of colours) colour.setRGB(...from.map((v, j) => lerp(v, to[j], k)));
      pops.forEach((p, j) => { // bubbles rise, swell and burst
        if ((p.time += dt / p.long) > 1) { const r = .155 * Math.sqrt(Math.random()), t = Math.random() * 6.283; p.at = [Math.cos(t) * r, Math.sin(t) * r]; p.time = 0; p.long = .35 + .5 * Math.random(); p.size = Math.random() < pot.boils * 1.1 && how === 'burns' ? .010 + .016 * Math.random() * (.4 + .6 * pot.boils) : 0; }
        const s = p.size * Math.sin(Math.min(1, p.time * 1.1) * Math.PI / 2) * (p.time > .93 ? 0 : 1);
        bubbles.setMatrixAt(j, m.makeScale(s + 1e-5, s * .8 + 1e-5, s + 1e-5).setPosition(p.at[0], -.002, p.at[1]));
      });
      bubbles.instanceMatrix.needsUpdate = true;
      if (how !== 'burns') return;
      licks.time.value = time;
      spots.forEach(([at], j) => { licks.burning[j] = .62; licks.move(j, ...at); });
      licks.changed();
      fire.coals.value = .9;
      fire.smoke.value = .22 + .5 * Math.max(0, now - 1);
      fire.show();
    },
    flicker: t => .86 + .10 * Math.sin(t * 8.3) * Math.sin(t * 3.1) + .06 * Math.sin(t * 17),
  };
  pot.show('');
  return pot;
}
