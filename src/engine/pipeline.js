// From the 3D scene to the finished picture: scene, mist, glow, film colours, smooth edges, screen.
//
// The scene is drawn smaller than the screen, because phones have far more dots than they can light well. The last step
// enlarges it to the real size of the screen and keeps it crisp.
// Storage is made once per screen shape and never while walking. To draw faster, a smaller part of
// the same storage is used (see `use`), so sharpness can change from one frame to the next for free.
import * as THREE from 'three';
import { MIST, BLUR, BRIGHT, DOWN, UP, FINAL, EDGES, SCREEN } from '../shaders.js';

const v2 = () => ({ value: new THREE.Vector2() });
const v4 = () => ({ value: new THREE.Vector4(1, 1, 1, 1) });
const picture = () => ({ value: null });
const pixel = (uniform, target, k = 1) => uniform.value.set(k / target.viewport.z, k / target.viewport.w);
function read(uniform, part, target) { uniform.value = target.texture; part.value.copy(target.part); }

export function createPipeline(engine, { phone, still, calm }) {
  const { renderer, scene, camera, U, paint, paintMaterial, slow } = engine;
  const small = renderer.extensions.has('EXT_color_buffer_float')
    ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false }
    : { type: THREE.HalfFloatType, depthBuffer: false };
  const withAlpha = { type: THREE.HalfFloatType, depthBuffer: false };
  const uNF = { value: new THREE.Vector2(camera.near, camera.far) };
  const mistSteps = slow ? 10 : phone && !still ? 16 : 26;

  const step = (name, shader, uniforms, more) => paintMaterial(shader, uniforms, { name, ...more }); // the names are for "npm run speed"
  const mist = step('mist', MIST, { ...U, tDepth: picture(), sS: v4(), uInv: { value: new THREE.Matrix4() }, uCam: { value: camera.position }, uSeed: { value: 0 } }, { defines: { STEPS: mistSteps } });
  const blur = step('soft mist', BLUR, { tIn: picture(), tDepth: picture(), uDir: v2(), uNF, sI: v4(), sS: v4() });
  const bright = step('glow', BRIGHT, { tScene: picture(), tMist: picture(), uPx: v2(), sS: v4(), sM: v4() });
  const down = step('glow', DOWN, { tIn: picture(), uPx: v2(), sI: v4() });
  const up = step('glow', UP, { tIn: picture(), tAdd: picture(), uPx: v2(), sI: v4(), sA: v4() });
  const film = step('film colours', FINAL, { tIn: picture(), tMist: picture(), tDepth: picture(), tBloom: picture(), uPx: v2(), uMx: v2(), uNF, sS: v4(), sM: v4(), sB: v4(), uFade: { value: 1 }, uExp: { value: 1 }, uWarm: { value: 0 }, uColour: { value: 1.10 }, uListen: { value: 0 } });
  const edges = step('smooth edges', EDGES, { tIn: picture(), uPx: v2(), sI: v4() });
  const last = step('enlarging', SCREEN, { tIn: picture(), uPx: v2(), sI: v4(), uT: { value: 0 }, uCrisp: { value: 0 }, tPaper: picture(), uNoise: U.uNoise, uPaint: { value: 0 }, uWide: { value: 1 }, uDrops: { value: 0 } }, { defines: slow ? { SLOW: 1 } : {} });

  const mostPixels = slow ? 1.2e6 : phone ? 2.1e6 : 2.6e6, screenPixels = slow ? 1.2e6 : phone ? 3.6e6 : 4.2e6; // the most that is drawn, and the most that is shown
  const density = Math.min(devicePixelRatio || 1, 3);
  const START = phone || slow ? .80 : 1, LOWEST = slow ? .55 : .45; // the share to begin with, and the smallest; pace.js moves it up or down
  const all = [], rt = { glow: [], sum: [] };
  const size = { part: START, height: 0 };
  const look = { exposure: film.uniforms.uExp, warmth: film.uniforms.uWarm, fade: film.uniforms.uFade, listen: film.uniforms.uListen, colour: film.uniforms.uColour, // colour: 1.1 is a bright day; an eye sees less of it by moonlight
    drops: last.uniforms.uDrops };
  // the change between paint and real: `amount` 1 shows the picture in `paper`, 0 shows the real one
  const paper = { amount: last.uniforms.uPaint, paper: last.uniforms.tPaper, wide: last.uniforms.uWide };

  function resize() {
    const cw = innerWidth, ch = innerHeight, r = Math.min(density, Math.sqrt(mostPixels / (cw * ch))), shown = Math.min(density, Math.sqrt(screenPixels / (cw * ch)));
    const w = Math.max(2, Math.round(cw * r)), h = Math.max(2, Math.round(ch * r));
    renderer.setPixelRatio(1);
    renderer.setSize(Math.max(2, Math.round(cw * shown)), Math.max(2, Math.round(ch * shown)), false);
    camera.aspect = cw / ch;
    camera.fov = cw < ch ? 66 : 50;
    camera.updateProjectionMatrix();

    all.forEach(t => t.dispose());
    all.length = rt.glow.length = rt.sum.length = 0;
    const target = (a, b, options) => {
      const t = new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), options);
      t.scissorTest = true;
      t.part = new THREE.Vector4();
      all.push(t);
      return t;
    };
    rt.scene = target(w, h, { ...small, depthBuffer: true });
    rt.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const coarse = slow ? 3 : 2.5, mw = Math.ceil(w / coarse), mh = Math.ceil(h / coarse);
    rt.mist = target(mw, mh, withAlpha);
    rt.mist2 = target(mw, mh, withAlpha);
    rt.film = target(w, h, { depthBuffer: false });
    rt.smooth = target(w, h, { depthBuffer: false });
    const first = slow ? 2 : 1; // the glow starts at half the size, or at a quarter
    for (let i = first, a = w >> i, b = h >> i; i < 7 && a > 4 && b > 4; i++, a >>= 1, b >>= 1) {
      rt.glow.push(target(a, b, small));
      rt.sum.push(target(a, b, small));
    }
    use(size.part);
  }

  // draw into this share of the storage, LOWEST to 1
  function use(part) {
    size.part = part;
    for (const t of all) {
      const a = Math.max(1, Math.round(t.width * part)), b = Math.max(1, Math.round(t.height * part));
      t.viewport.set(0, 0, a, b);
      t.scissor.set(0, 0, a, b);
      t.part.set(a / t.width, b / t.height, (a - .5) / t.width, (b - .5) / t.height);
    }
    size.height = rt.scene.viewport.w; // dots such as dust are sized from this
  }

  // Phones draw in small tiles, and for each tile first bring back what was there before. All of it gets painted over, so tell them not to.
  // Worth it for the large pictures only, and never on a PC.
  const gl = renderer.getContext(), COLOUR = [gl.COLOR_ATTACHMENT0], ALL = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT];
  function start(target, parts) {
    renderer.setRenderTarget(target);
    if (phone) gl.invalidateFramebuffer(gl.FRAMEBUFFER, parts);
  }
  function onto(target, material) {
    start(target, COLOUR);
    paint(material, target);
  }

  // Draws one picture. Afterwards `triangles` and `calls` say how much work it was.
  function draw(time, target = null) {
    start(rt.scene, ALL);
    renderer.clear();
    renderer.render(scene, camera);
    const depth = rt.scene.depthTexture, part = rt.scene.part;

    const m = mist.uniforms;
    m.tDepth.value = depth;
    m.sS.value.copy(part);
    m.uInv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    m.uSeed.value = still || calm ? 0 : (time * 60 % 8 | 0) * 5.59;
    onto(rt.mist, mist);

    const b = blur.uniforms;
    b.tDepth.value = depth;
    b.sS.value.copy(part);
    read(b.tIn, b.sI, rt.mist);
    b.uDir.value.set(1 / rt.mist.viewport.z, 0);
    onto(rt.mist2, blur);
    read(b.tIn, b.sI, rt.mist2);
    b.uDir.value.set(0, 1 / rt.mist.viewport.w);
    onto(rt.mist, blur);

    // glow: the bright parts, made smaller and smaller, then added back up
    const h = bright.uniforms;
    read(h.tScene, h.sS, rt.scene);
    read(h.tMist, h.sM, rt.mist);
    pixel(h.uPx, rt.scene, slow ? 1.7 : 1);
    paint(bright, rt.glow[0]);
    let from = rt.glow[0];
    const d = down.uniforms;
    for (let i = 1; i < rt.glow.length; i++) {
      read(d.tIn, d.sI, from);
      pixel(d.uPx, from);
      paint(down, from = rt.glow[i]);
    }
    const u = up.uniforms;
    for (let i = rt.glow.length - 2; i >= 0; i--) {
      read(u.tIn, u.sI, from);
      read(u.tAdd, u.sA, rt.glow[i]);
      pixel(u.uPx, from, .75);
      paint(up, from = rt.sum[i]);
    }

    const f = film.uniforms;
    read(f.tIn, f.sS, rt.scene);
    read(f.tMist, f.sM, rt.mist);
    read(f.tBloom, f.sB, from);
    f.tDepth.value = depth;
    pixel(f.uPx, rt.scene);
    pixel(f.uMx, rt.mist);
    onto(rt.film, film);

    const x = edges.uniforms;
    read(x.tIn, x.sI, rt.film);
    pixel(x.uPx, rt.film);
    onto(rt.smooth, edges);
    const l = last.uniforms;
    read(l.tIn, l.sI, rt.smooth);
    pixel(l.uPx, rt.smooth);
    l.uT.value = time;
    l.uCrisp.value = .12 * Math.min(1, (renderer.domElement.width / rt.smooth.viewport.z - 1) * 1.6); // the more it is enlarged, the more it is sharpened; not at all when it fits
    paint(last, target);
    pipeline.triangles = renderer.info.render.triangles;
    pipeline.calls = renderer.info.render.calls;
    renderer.info.reset();
  }

  const pipeline = { START, LOWEST, resize, use, draw, look, size, paint: paper, get ready() { return all.length > 0; }, triangles: 0, calls: 0 };
  return pipeline;
}
