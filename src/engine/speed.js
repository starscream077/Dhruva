// Is this device slow? Slow phones and old laptops get the light version of the forest: a smaller picture, simpler leaves
// and surfaces, half-size textures. It looks nearly the same on a small screen, and takes about half the work and a third of the memory.
// The choice is made once, before anything is built: by the player's own picture setting, or else by a quick test and by how
// the last visits went.
import * as THREE from 'three';
import { save, write } from '../save.js';

const TOO_LONG = 12; // ms for the test picture. An Intel UHD 630, the chip in many laptops, needs 9 to 10; slow phones 20 to 50

export function isSlow(engine) { return slow = decide(engine); }
function decide(engine) {
  if ('__slow' in window) return window.__slow; // for test pictures and play tests
  if (window.__still) return false;
  const { picture } = save.settings;
  if (picture !== 'auto') return picture === 'light';
  return save.trouble > 1 || navigator.deviceMemory <= 3 || test(engine) > TOO_LONG; // gigabytes; some browsers do not tell
}

// How it really went is reported by pace.js, and by main.js if the browser had to give up the picture. One bad visit can be an accident, for example when another program was busy.
// After two in a row the light version comes, until it runs so easily that the full one deserves another try.
const before = save.trouble;
let slow = false, bad = false;
function note(trouble) { if (trouble !== save.trouble) { save.trouble = trouble; write(); } }
export function wentBadly() { if (!slow) { bad = true; note(Math.min(2, before + 1)); } }
export function wentWell(easily) { if (!bad && (!slow || easily)) note(0); }

// How long the graphics chip needs for one picture with much reading and much arithmetic, like the forest floor.
// The best of several tries within a fifth of a second, because a chip that was resting needs a moment to wake up.
export function test({ renderer, U, paint, paintMaterial }) {
  const gl = renderer.getContext(), one = new Uint8Array(4), target = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false });
  const heavy = paintMaterial(`varying vec2 vU; uniform sampler2D uNoise;
    void main() {
      vec4 q = vec4(0.); vec3 n = vec3(vU, 1.);
      for (int i = 0; i < 40; i++) { q += texture2D(uNoise, n.xy * 3.7 + q.yz * .13); n = normalize(n + vec3(q.x - .5, .3 * sin(q.y), exp(-q.z * q.z))); q *= pow(.5 + .5 * n.z, 1.7); }
      gl_FragColor = vec4(q.xyz * n, 1.);
    }`, { uNoise: U.uNoise });
  let best = Infinity, first = 0;
  for (let i = 0; i < 5 || performance.now() - first < 200; i++) {
    const from = performance.now();
    paint(heavy, target);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); // waits until the picture is finished
    if (i) best = Math.min(best, performance.now() - from); else first = performance.now(); // the first one also had to be prepared
  }
  heavy.dispose();
  target.dispose();
  renderer.setRenderTarget(null);
  return best;
}
