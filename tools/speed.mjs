// How much work is one picture for the graphics chip? Run it when a place is new, or after adding something to it.
//   npm run speed                       every view of the camp, in the full and in the light version
//   npm run speed -- --scene storm      another scene, by its name in src/story.js
//   npm run speed -- --leaves 1          with the full stream of leaves or fireflies in the air (src/wind.js)
//   npm run speed -- --things arrive    what each step and each kind of thing costs in this view
// It draws for a phone's screen (2400 x 1080) with this PC's graphics chip, in a hidden Chrome. Takes about a minute; close other games and videos first.
// The limits are in docs/WORLD.md, section 8. The views are the ones in tools/views.mjs.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { VIEWS } from './views.mjs';
import { sceneById } from '../src/story.js';

const option = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const scene = sceneById(option('scene', 'camp')), only = option('things');
const known = VIEWS[scene?.id] ?? VIEWS[scene?.place];
if (!scene || !known) { console.log('There is no such scene yet, or it has no views in tools/views.mjs.'); process.exit(1); }
const views = Object.entries(known).filter(([name]) => !only || name === only);
if (!views.length) { console.log(`Known views: ${Object.keys(known).join(', ')}`); process.exit(1); }

const server = await createServer({ server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const args = ['--ignore-gpu-blocklist', '--enable-gpu'];
const browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ channel: 'chromium', args }));

// Runs inside the page. The chip's own clock is read around every step; the chip is kept busy all the time, or it would slow down and spoil the numbers.
async function measure({ views, things, leaves }) {
  const { ctx, place } = window.game, { engine, pipeline } = ctx, { renderer, camera } = engine, gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), wait = ms => new Promise(r => setTimeout(r, ms));
  if (!timer) return null;
  renderer.setAnimationLoop(null);
  let log = null;
  const open = name => { const q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); log.push([name, q]); }, close = () => gl.endQuery(timer.TIME_ELAPSED_EXT);
  const render = renderer.render.bind(renderer);
  renderer.render = (what, view) => {
    const isScene = what === engine.scene;
    if (!log || (isScene && things)) { render(what, view); return; }
    open(isScene ? 'the scene' : what.material.name);
    render(what, view);
    close();
  };
  if (things) engine.scene.traverse(o => {
    if (!o.isMesh && !o.isPoints) return;
    o.onBeforeRender = () => { if (log) open(o.material.name || 'other things'); };
    o.onAfterRender = () => { if (log) close(); };
  });

  const out = [], frames = [];
  for (const [name, [x, y, z, atX, atY, atZ, moment]] of views) for (const part of [pipeline.START, pipeline.LOWEST]) {
    pipeline.use(part);
    place.pretend(moment);
    camera.position.set(x, y, z);
    camera.lookAt(atX, atY, atZ);
    place.cameraJumped();
    if (leaves) {
      const now = place.morning ?? place.evening ?? place.day ?? place.star ?? place.story, wind = now.wind ?? now.night, { player } = ctx;
      Object.assign(player, { x, z, yaw: Math.atan2(x - atX, z - atZ) });
      wind.stop();
      wind.stream({ mark: [atX, atY, atZ] });
      for (let i = 0; i < 300; i++) wind.update(1 / 30);
    }
    frames.length = 0;
    for (let i = -16; i < 24; i++) {
      if (i >= 0) frames.push(log = []);
      place.light(ctx, 30 + i / 60);
      camera.updateMatrixWorld();
      place.sift(true);
      pipeline.draw(30 + i / 60);
      log = null;
      if (i % 4 === 0) { gl.flush(); await wait(0); }
    }
    for (let i = 0; i < 400 && !gl.getQueryParameter(frames.at(-1).at(-1)[1], gl.QUERY_RESULT_AVAILABLE); i++) await wait(5);
    const steps = {};
    frames.forEach((frame, i) => { for (const [step, q] of frame) { steps[step] ??= new Array(frames.length).fill(0); steps[step][i] += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } });
    for (const step in steps) steps[step] = steps[step].sort((a, b) => a - b)[frames.length >> 1];
    out.push({ name, part, wide: Math.round(pipeline.size.height * camera.aspect), high: pipeline.size.height, steps, ms: Object.values(steps).reduce((a, b) => a + b, 0) });
  }
  return out;
}

for (const slow of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true });
  page.on('pageerror', e => console.log('  problem:', e.message));
  await page.addInitScript(slow => { window.__slow = slow; }, slow);
  await page.goto(`${server.resolvedUrls.local[0]}?scene=${scene.id}`);
  await page.waitForFunction(() => window.game && document.body.classList.contains('ready'), null, { timeout: 60000 });
  const rows = await page.evaluate(measure, { views, things: !!only, leaves: process.argv.includes('--leaves') });
  if (!rows) { console.log('This browser does not tell how long the graphics chip works.'); break; }
  if (!slow) console.log(await page.evaluate(() => { const gl = window.game.ctx.engine.renderer.getContext(), more = gl.getExtension('WEBGL_debug_renderer_info'); return 'Graphics chip: ' + gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER); }));
  console.log(slow ? '\nLight version' : '\nFull version');
  for (const { name, part, wide, high, steps, ms } of rows) {
    console.log(`  ${name.padEnd(10)} sharpness ${part.toFixed(2)}  ${`${wide} x ${high}`.padEnd(11)} ${ms.toFixed(1).padStart(5)} ms`);
    if (only) for (const [step, t] of Object.entries(steps).sort((a, b) => b[1] - a[1])) if (t > .04) console.log(`      ${step.padEnd(22)} ${t.toFixed(2)}`);
  }
  await page.close();
}
await browser.close();
await server.close();
process.exit(0);
