// Makes the forest's leaf, grass and floor pictures from photographs: "npm run textures".
//   models-raw/textures/   ->   public/tex/  leaves, leaves_n, grass, litter, litter_n, moss, moss_n, bark0, bark0_n
// The twigs of the trees come from "npm run twigs"; run that first if they should change.
// Where the photographs come from is in CREDITS.md. All are free for any use.
import sharp from 'sharp';
import { statSync } from 'node:fs';
import { LEAVES, LEAF_EDGE } from '../src/world.js';

const RAW = 'models-raw/textures/', OUT = 'public/tex/';
// Average colours that the light of the temple was tuned for (red, green, blue). New pictures are brought to them,
// so the mood stays the same when a picture is exchanged.
const MOOD = { sal: [70, 96, 40], peepal: [86, 118, 44], jamun: [58, 86, 36], small: [80, 100, 44], fern: [50, 78, 26], broad: [46, 78, 24], grass: [70, 88, 34], litter: [71, 50, 32], moss: [94, 86, 56] };

const written = file => console.log(`${file.padEnd(16)} ${(statSync(OUT + file).size / 1024).toFixed(0)} KB`);

// the picture, its outline, and nothing else
async function cutOut(picture, outline, box, w, h) {
  const rgb = sharp(RAW + picture).removeAlpha(), alpha = outline ? sharp(RAW + outline).extractChannel(0) : sharp(RAW + picture).ensureAlpha().extractChannel(3);
  if (box) { const [left, top, right, bottom] = box, area = { left, top, width: right - left, height: bottom - top }; rgb.extract(area); alpha.extract(area); }
  return { w, h, rgb: await rgb.resize(w, h, { fit: 'fill' }).raw().toBuffer(), alpha: await alpha.resize(w, h, { fit: 'fill' }).raw().toBuffer() };
}

function toMood(rgb, alpha, mood, how = 1) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < rgb.length / 3; i++) if (!alpha || alpha[i] > 128) { n++; for (let c = 0; c < 3; c++) sum[c] += rgb[i * 3 + c]; }
  const gain = sum.map((s, c) => 1 + (mood[c] / (s / n) - 1) * how);
  for (let i = 0; i < rgb.length; i++) rgb[i] = Math.min(255, rgb[i] * gain[i % 3]);
}

// Brings out the veins: every dot moves away from the average of its surroundings.
async function veins(cell, much) {
  const soft = await sharp(cell.rgb, { raw: { width: cell.w, height: cell.h, channels: 3 } }).blur(9).raw().toBuffer();
  for (let i = 0; i < cell.rgb.length; i++) if (cell.alpha[i / 3 | 0] > 128) cell.rgb[i] = Math.min(255, Math.max(0, cell.rgb[i] + (cell.rgb[i] - soft[i]) * much));
  return cell;
}

// Lets the colour of a leaf run outwards under its edge. Otherwise a pale or dark rim shows from far away.
function bleed({ w, h, rgb, alpha }, steps = 24) {
  let known = Uint8Array.from(alpha, a => a > 110 ? 1 : 0);
  for (let s = 0; s < steps; s++) {
    const next = known.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (known[i]) continue;
      let k = 0, r = 0, g = 0, b = 0;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && known[j]) { k++; r += rgb[j * 3]; g += rgb[j * 3 + 1]; b += rgb[j * 3 + 2]; }
      if (k) { rgb[i * 3] = r / k; rgb[i * 3 + 1] = g / k; rgb[i * 3 + 2] = b / k; next[i] = 1; }
    }
    known = next;
  }
  // far from any leaf: the average colour
  const sum = [0, 0, 0]; let n = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > 128) { n++; for (let c = 0; c < 3; c++) sum[c] += rgb[i * 3 + c]; }
  for (let i = 0; i < alpha.length; i++) if (!known[i]) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = sum[c] / n;
}

async function sheet(file, w, h, cells) {
  const out = Buffer.alloc(w * h * 4);
  for (const { cell, x, y, mood, how } of cells) {
    toMood(cell.rgb, cell.alpha, mood, how);
    bleed(cell);
    for (let v = 0; v < cell.h; v++) for (let u = 0; u < cell.w; u++) {
      const from = v * cell.w + u, to = ((y + v) * w + x + u) * 4;
      out[to] = cell.rgb[from * 3]; out[to + 1] = cell.rgb[from * 3 + 1]; out[to + 2] = cell.rgb[from * 3 + 2]; out[to + 3] = cell.alpha[from];
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, exact: true, effort: 6 }).toFile(OUT + file);
  written(file);
}

// ---------- leaves ----------
// One sheet for every plant. Where each one sits is written in LEAVES in src/world.js, because the shapes need it too.
// leaves.webp: colour and outline. leaves_n.webp, half the size: which way each point is turned (red, green) and how much light shines through (blue).
const SHEET = 2048, HALF = SHEET / 2;
const place = ([left, bottom, right, top]) => { const x = Math.round((left - LEAF_EDGE) * SHEET), y = Math.round((1 - top - LEAF_EDGE) * SHEET); return { x, y, w: Math.round((right + LEAF_EDGE) * SHEET) - x, h: Math.round((1 - bottom + LEAF_EDGE) * SHEET) - y }; };
const linear = v => (v / 255) ** 2.2, screen = v => 255 * v ** (1 / 2.2);

// a twig from "npm run twigs": the light on it is already worked out, so leaves behind other leaves are darker
async function twig(name) {
  const c = await sharp(`${RAW}twigs/${name}_colour.png`).raw().toBuffer(), l = await sharp(`${RAW}twigs/${name}_light.png`).raw().toBuffer(), w = 512, h = 512;
  const cell = { w, h, rgb: Buffer.alloc(w * h * 3), alpha: Buffer.alloc(w * h), turned: Buffer.alloc(w * h * 3) };
  for (let i = 0; i < w * h; i++) {
    cell.alpha[i] = c[i * 4 + 3];
    const light = .30 + .70 * l[i * 4 + 3] / 255;
    for (let k = 0; k < 3; k++) cell.rgb[i * 3 + k] = screen(linear(c[i * 4 + k]) * light);
    cell.turned[i * 3] = l[i * 4]; cell.turned[i * 3 + 1] = l[i * 4 + 1]; cell.turned[i * 3 + 2] = l[i * 4 + 2];
  }
  return cell;
}

// one leaf or frond from a photograph, standing upright in the middle of its cell.  spin: quarter turns to the left
async function single({ colour, outline, bumps, box: [left, top, right, bottom], wide, w, h, spin = 0, veiny = .8 }) {
  const area = { left, top, width: right - left, height: bottom - top }, tall = h - 12, x0 = (w - wide) >> 1;
  const cut = async (file, one) => { let im = sharp(RAW + file).removeAlpha(); if (one) im = im.extractChannel(0); im = sharp(await im.extract(area).png().toBuffer()); return im.rotate(-90 * spin).resize(wide, tall, { fit: 'fill' })[one ? 'extractChannel' : 'removeAlpha'](...(one ? [0] : [])).raw().toBuffer(); };
  const [rgb, alpha, turned] = await Promise.all([cut(colour), cut(outline, true), cut(bumps)]);
  await veins({ w: wide, h: tall, rgb, alpha }, veiny);
  const cell = { w, h, rgb: Buffer.alloc(w * h * 3), alpha: Buffer.alloc(w * h), turned: Buffer.alloc(w * h * 3, 128) };
  let sum = 0, n = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > 128) { sum += linear(rgb[i * 3 + 1]); n++; }
  for (let v = 0; v < tall; v++) for (let u = 0; u < wide; u++) {
    const from = v * wide + u, to = (v + 6) * w + x0 + u, [nx, ny] = [turned[from * 3], turned[from * 3 + 1]];
    cell.alpha[to] = alpha[from];
    for (let k = 0; k < 3; k++) cell.rgb[to * 3 + k] = rgb[from * 3 + k];
    [cell.turned[to * 3], cell.turned[to * 3 + 1]] = spin === 1 ? [255 - ny, nx] : [nx, ny];
    cell.turned[to * 3 + 2] = Math.min(255, 255 * (.35 + .45 * linear(rgb[from * 3 + 1]) / (sum / n))); // thin parts let more light through than veins
  }
  return cell;
}
const fern = { colour: 'fern_diff.jpg', outline: 'fern_alpha.png', bumps: 'fern_normal.jpg', w: 512, h: 1024, veiny: 1.2 };
const leaf = set => ({ colour: `leaf/${set}_color.jpg`, outline: `leaf/${set}_opacity.jpg`, bumps: `leaf/${set}_normal.jpg`, w: 512, h: 512 });
const CELLS = [
  ...await Promise.all(['sal', 'peepal', 'jamun', 'small'].flatMap(kind => [0, 1].map(async i => ({ cell: await twig(kind + i), at: LEAVES[kind][i], mood: MOOD[kind], how: .85 })))),
  { cell: await single({ ...fern, box: [1049, 1043, 1292, 1979], wide: 440 }), at: LEAVES.fern[0], mood: MOOD.fern },
  { cell: await single({ ...fern, box: [645, 51, 935, 1566], wide: 330 }), at: LEAVES.fern[1], mood: MOOD.fern },
  { cell: await single({ ...leaf('LeafSet022'), box: [1494, 82, 1868, 954], wide: 262, veiny: 2 }), at: LEAVES.broad[0], mood: MOOD.broad },
  { cell: await single({ ...leaf('LeafSet023'), box: [1024, 40, 2008, 690], wide: 330, spin: 1, veiny: 1.4 }), at: LEAVES.broad[1], mood: MOOD.broad },
  { cell: await single({ ...leaf('LeafSet024'), box: [96, 698, 580, 1340], wide: 372, veiny: 1.4 }), at: LEAVES.broad[2], mood: MOOD.broad },
  { cell: await single({ ...leaf('LeafSet024'), box: [1470, 8, 1952, 660], wide: 366, veiny: 1.4 }), at: LEAVES.broad[3], mood: MOOD.broad },
];
{
  const out = Buffer.alloc(SHEET * SHEET * 4), turned = Buffer.alloc(SHEET * SHEET * 3, 128);
  for (const { cell, at, mood, how } of CELLS) {
    const { x, y, w, h } = place(at);
    if (w !== cell.w || h !== cell.h) throw new Error(`a cell of ${cell.w} x ${cell.h} does not fit ${w} x ${h}`);
    toMood(cell.rgb, cell.alpha, mood, how);
    bleed(cell);
    bleed({ w, h, rgb: cell.turned, alpha: cell.alpha });
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      const from = v * w + u, to = (y + v) * SHEET + x + u;
      for (let k = 0; k < 3; k++) { out[to * 4 + k] = cell.rgb[from * 3 + k]; turned[to * 3 + k] = cell.turned[from * 3 + k]; }
      out[to * 4 + 3] = cell.alpha[from];
    }
  }
  await sharp(out, { raw: { width: SHEET, height: SHEET, channels: 4 } }).webp({ quality: 80, alphaQuality: 88, exact: true, effort: 6 }).toFile(OUT + 'leaves.webp');
  written('leaves.webp');
  await sharp(turned, { raw: { width: SHEET, height: SHEET, channels: 3 } }).resize(HALF, HALF).webp({ quality: 82, effort: 6 }).toFile(OUT + 'leaves_n.webp');
  written('leaves_n.webp');
}

// ---------- grass: four photographed tufts, 512 x 256 each ----------
const TUFTS = [[410, 1528, 1017, 1797], [1201, 1541, 1625, 1750], [485, 1821, 1017, 2015], [1181, 1767, 1618, 2033]];
await sheet('grass.webp', 1024, 512, await Promise.all(TUFTS.map(async (box, i) => ({ cell: await cutOut('grass_diff.jpg', 'grass_alpha.png', box, 512, 256), x: (i % 2) * 512, y: (i >> 1) * 256, mood: MOOD.grass, how: .8 }))));

// ---------- the floor: a colour picture, and one with the bumps (red, green) and the roughness (blue) ----------
for (const [name, from, how] of [['litter', 'forest_leaves_03', .8], ['moss', 'forest_leaves_02', .8]]) {
  const rgb = await sharp(`${RAW}${from}_diff.jpg`).resize(2048, 2048).removeAlpha().raw().toBuffer();
  toMood(rgb, null, MOOD[name], how);
  await sharp(rgb, { raw: { width: 2048, height: 2048, channels: 3 } }).webp({ quality: 71, effort: 6 }).toFile(`${OUT}${name}.webp`);
  written(`${name}.webp`);
  const bumps = await sharp(`${RAW}${from}_nor.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer(), rough = await sharp(`${RAW}${from}_rough.jpg`).resize(1024, 1024).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < rough.length; i++) bumps[i * 3 + 2] = rough[i];
  await sharp(bumps, { raw: { width: 1024, height: 1024, channels: 3 } }).webp({ quality: 88, effort: 6 }).toFile(`${OUT}${name}_n.webp`);
  written(`${name}_n.webp`);
}

// ---------- the mossy bark of the sal trees: colour, and bumps with roughness, like the floor ----------
{
  await sharp(`${RAW}bark_oak_diff.jpg`).resize(1024, 1024).removeAlpha().webp({ quality: 80, effort: 6 }).toFile(OUT + 'bark0.webp');
  written('bark0.webp');
  const bumps = await sharp(`${RAW}bark_oak_nor_gl.jpg`).resize(1024, 1024).removeAlpha().raw().toBuffer(), rough = await sharp(`${RAW}bark_oak_rough.jpg`).resize(1024, 1024).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < rough.length; i++) bumps[i * 3 + 2] = rough[i];
  await sharp(bumps, { raw: { width: 1024, height: 1024, channels: 3 } }).webp({ quality: 82, effort: 6 }).toFile(OUT + 'bark0_n.webp');
  written('bark0_n.webp');
}
