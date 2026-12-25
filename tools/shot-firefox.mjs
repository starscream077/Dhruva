// The standard test pictures in Firefox, which is stricter than Chrome and once left out the whole forest floor.
//   npm run shot:firefox                       pictures in shots/firefox/, and any complaint from the graphics driver
//   npm run shot:firefox -- --place temple     another place than the camp
//   npm run shot:firefox -- --scroll 8,20,31   the painted scroll at these seconds
// Needs geckodriver, which comes with Firefox on Ubuntu. It opens its own hidden Firefox and leaves the real one alone.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { VIEWS } from './views.mjs';

const WIDTH = 1280, HEIGHT = 720, DRIVER = 4455, OUT = 'shots/firefox/';
const option = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const place = option('place', 'camp'), seconds = option('scroll', '9,38,48').split(',').map(Number);
if (!VIEWS[place]) { console.log(`No views for "${place}". Known: ${Object.keys(VIEWS).join(', ')}`); process.exit(1); }
const wait = ms => new Promise(r => setTimeout(r, ms));

const still = { name: 'still', transformIndexHtml: () => [{ tag: 'script', injectTo: 'head-prepend', children: `window.__still = 1; window.__place = '${place}'` }] };
const server = await createServer({ server: { port: 5198 }, logLevel: 'error', plugins: [still] });
await server.listen();
mkdirSync(OUT, { recursive: true });
const driver = spawn('geckodriver', ['--port', String(DRIVER), '--websocket-port', String(DRIVER + 1)], { stdio: 'ignore' });
driver.on('error', () => { console.log('geckodriver is missing. Run:  sudo snap install firefox'); process.exit(1); });

async function ask(method, path, body) {
  const answer = await fetch(`http://127.0.0.1:${DRIVER}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const { value } = await answer.json();
  if (value?.error) throw new Error(value.message.split('\n')[0]);
  return value;
}

let session = '', problems = 0;
try {
  for (let i = 0; i < 40; i++) { try { await ask('GET', '/status'); break; } catch { await wait(150); } }
  const { sessionId } = await ask('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless', `--width=${WIDTH}`, `--height=${HEIGHT + 90}`] } } } });
  session = '/session/' + sessionId;
  const run = (script, ...args) => ask('POST', session + '/execute/sync', { script, args });
  // The first picture of a place takes long to draw. Photographed too early, it still shows the one before.
  const shown = () => ask('POST', session + '/execute/async', { script: 'const done = arguments[0]; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60)))', args: [] });
  const picture = async name => {
    await shown();
    writeFileSync(`${OUT}${name}.png`, Buffer.from(await ask('GET', session + '/screenshot'), 'base64'));
    const error = await run('const gl = window.game.ctx.engine.renderer.getContext(); return gl.getError()');
    if (error) problems++;
    console.log(`${OUT}${name}.png${error ? `   problem: the graphics driver reports ${error}` : ''}`);
  };

  await ask('POST', session + '/url', { url: server.resolvedUrls.local[0] });
  const [w, h] = await run('return [innerWidth, innerHeight]'); // make the page exactly as large as in "npm run shot"
  const window = await ask('GET', session + '/window/rect');
  await ask('POST', session + '/window/rect', { width: window.width + WIDTH - w, height: window.height + HEIGHT - h });
  for (let i = 0; i < 200 && !await run('return !!window.game'); i++) await wait(150);
  await wait(400);
  await run(`const s = document.createElement('style'); s.textContent = 'body > *:not(canvas) { display: none !important } #view { transition: none !important; opacity: 1 !important }'; document.head.append(s);
    const gl = window.game.ctx.engine.renderer.getContext(); while (gl.getError()); window.game.pipeline.use(.8);`);
  for (const [name, view] of Object.entries(VIEWS[place])) {
    await run('window.game.picture(arguments[0], 30, arguments[0][6])', view);
    await picture(name);
  }
  for (const s of seconds) {
    await run('window.__done = false; window.game.scrollPicture(arguments[0]).then(() => { window.__done = true; })', s);
    for (let i = 0; i < 100 && !await run('return window.__done'); i++) await wait(100);
    await picture('scroll-' + String(s).padStart(2, '0'));
  }
} catch (e) { problems++; console.log('problem:', e.message); }

if (session) await ask('DELETE', session).catch(() => {});
driver.kill();
await server.close();
console.log(problems ? `${problems} problem(s) reported` : 'no errors');
process.exit(problems ? 1 : 0);
