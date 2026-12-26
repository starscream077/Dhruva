// What is left of a demon: glowing embers that rise from where he stood and go out.
import * as THREE from 'three';
import { smooth, rng } from './world.js';

// count: how many; size: 1 for somebody as tall as a boy; lasts: seconds in which one after the other sets off
export function makeEmbers({ count = 80, size = 1, lasts = 1.2, seed = 41 } = {}) {
  const g = new THREE.BufferGeometry(), place = new Float32Array(count * 3), glow = new Float32Array(count), pixels = { value: 700 }, chance = rng(seed), v = new THREE.Vector3();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1).setUsage(THREE.DynamicDrawUsage));
  const dots = new THREE.Points(g, new THREE.ShaderMaterial({
    name: 'embers', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uPix: pixels },
    vertexShader: `attribute float glow; varying float v; uniform float uPix; void main() { v = glow; vec4 p = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = glow > 0. ? clamp(uPix * ${(.030 * size ** .6).toFixed(3)} / max(.3, -p.z), 1.5, 30.) : 0.; }`,
    fragmentShader: 'varying float v; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .34, .07) * pow(max(0., 1. - r), 2.) * v * 6., 1.); }',
  }));
  dots.frustumCulled = false;
  dots.renderOrder = 7;
  dots.visible = false;
  const fly = Array.from({ length: count }, () => ({ way: new THREE.Vector3(), from: 0, life: 0 }));
  let clock = 0;
  return {
    dots, pixels, chance,
    // they come out of these bones
    burst(bones) {
      dots.visible = true;
      fly.forEach((e, i) => {
        v.setFromMatrixPosition(bones[i % bones.length].matrixWorld);
        place[i * 3] = v.x + (chance() - .5) * .34 * size;
        place[i * 3 + 1] = v.y + (chance() - .3) * .26 * size;
        place[i * 3 + 2] = v.z + (chance() - .5) * .34 * size;
        e.way.set((chance() - .5) * 1.1, .5 + 1.5 * chance(), (chance() - .5) * 1.1).multiplyScalar(size ** .5);
        e.from = chance() * lasts;
        e.life = (1.2 + 1.4 * chance()) * size ** .3;
        glow[i] = 0;
      });
    },
    stop() { dots.visible = false; },
    update(dt) {
      clock += dt;
      if (!dots.visible) return;
      let any = false;
      fly.forEach((e, i) => {
        if (e.from > 0) { e.from -= dt; any = true; return; }
        if (e.life <= 0) { glow[i] = 0; return; }
        any = true;
        e.life -= dt;
        e.way.x += Math.sin(clock * 3.1 + i) * dt * .9;
        e.way.z += Math.cos(clock * 2.7 + i * 1.7) * dt * .9;
        e.way.y += dt * .35;
        for (let k = 0; k < 3; k++) place[i * 3 + k] += e.way.getComponent(k) * dt;
        glow[i] = smooth(0, .9, e.life) * (.6 + .4 * Math.sin(clock * 17 + i * 5));
      });
      g.attributes.position.needsUpdate = g.attributes.glow.needsUpdate = true;
      dots.visible = any;
    },
  };
}
