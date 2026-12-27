// Looks at the game without a person: opens it, puts the camera somewhere, saves pictures in shots/, reports errors.
//   npm run shot                                    standard views of the camp, phone and PC size
//   npm run shot -- --place temple                  another place
//   npm run shot -- --at 0,2.8,12,0,2.4,0 --t 30    one view: camera x,y,z, looking at x,y,z, at second 30
//   npm run shot -- --lit                           with the temple's lamps burning; at the camp: --lit dusk, --lit night
//   npm run shot -- --size 915x412                  another screen size
//   npm run shot -- --light                         the light version for slow devices
//   npm run shot -- --start                         taps Start, then shows the buttons as a player sees them
//   npm run shot -- --scroll 8,20,31                the painted scroll at these seconds of the opening
//   npm run shot -- --scroll 5,12 --book war        the same for the second scroll; `last` is the closing one
//   npm run shot -- --out shots/before              saves in another folder
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { existsSync, mkdirSync } from 'node:fs';
import { VIEWS } from './views.mjs';

function option(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return fallback;
  const next = process.argv[i + 1];
  return !next || next.startsWith('--') ? true : next;
}

const sizes = option('size') ? [option('size')] : ['1280x720', '915x412'];
const time = +option('t', 30);
const lit = option('lit', false);
const start = option('start', false);
const light = option('light', false);
const at = option('at');
const out = option('out', 'shots');
const seconds = option('scroll') ? option('scroll').split(',').map(Number) : null;
const place = option('place', 'camp');
if (!VIEWS[place]) { console.log(`No views for "${place}". Known: ${Object.keys(VIEWS).join(', ')}`); process.exit(1); }
const views = at ? { [option('name', 'view')]: at.split(',').map(Number) } : VIEWS[place];

// uses the graphics card when there is one, and slow software drawing when there is not
const drawing = process.platform === 'linux' && !existsSync('/dev/dri')
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'];

// tries the Chrome or Edge already on this PC first, then the one that Playwright can download
async function openBrowser() {
  const tries = process.env.CHROME
    ? [{ executablePath: process.env.CHROME }]
    : [{ channel: 'chrome' }, { channel: 'msedge' }, { channel: 'chromium' }];
  let why;
  for (const t of tries) {
    try { return await chromium.launch({ ...t, args: drawing }); } catch (e) { why = e; }
  }
  console.log('No browser found. Run: npx playwright install chromium');
  throw why;
}

const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const address = server.resolvedUrls.local[0]; // takes the next free port when two of these run at once
mkdirSync(out, { recursive: true });
const browser = await openBrowser();
let problems = 0;

async function pictureOfButtons(page, size) {
  await page.locator('#enter').click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/before-${size}.png` });
  await page.locator('#before-begin').click();
  await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 60000 })
    .catch(() => console.log('  (slow machine: picture taken before the walk-in finished)'));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/start-${size}.png` });
  console.log(`${out}/start-${size}.png`);
}

async function picturesOfViews(page, size) {
  await page.waitForFunction(() => window.game);
  // no buttons, and no fade: the page brightens slowly, which made early pictures too dark
  await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important } #view { transition: none !important; opacity: 1 !important }' });
  for (const s of seconds ?? []) {
    await page.evaluate(([s, book]) => window.game.scrollPicture(s, book), [s, option('book', 'first')]);
    await page.screenshot({ path: `${out}/scroll-${String(s).padStart(2, '0')}-${size}.png` });
    console.log(`${out}/scroll-${String(s).padStart(2, '0')}-${size}.png`);
  }
  if (seconds) return;
  for (const [name, view] of Object.entries(views)) {
    const { triangles, calls } = await page.evaluate(([view, time, lit]) => window.game.picture(view, time, lit), [view, time, lit || view[6]]);
    await page.screenshot({ path: `${out}/${name}-${size}.png` });
    console.log(`${out}/${name}-${size}.png  (${triangles.toLocaleString()} triangles in ${calls} draws)`);
  }
}

for (const size of sizes) {
  const [width, height] = size.split('x').map(Number);
  const phone = height < 500;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  page.setDefaultTimeout(180000);
  const problem = text => { problems++; console.log('  problem:', text); };
  page.on('pageerror', e => problem(e.message));
  page.on('console', m => m.type() === 'error' && problem(m.text()));
  page.on('response', r => r.status() >= 400 && problem(r.status() + ' ' + r.url()));
  if (!start) await page.addInitScript(place => { window.__still = 1; window.__place = place; }, place);
  if (light) await page.addInitScript(() => { window.__slow = true; });
  await page.goto(address);
  await (start ? pictureOfButtons : picturesOfViews)(page, size);
  await page.close();
}

await browser.close();
await server.close();
console.log(problems ? `${problems} problem(s) reported` : 'no errors');
process.exit(problems ? 1 : 0);
