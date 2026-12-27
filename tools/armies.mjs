// Turns the paintings of the war into what the game uses: "npm run armies".
//   models-raw/scroll/w1.png, w2, w5, s7e, c2d ->  public/scroll/*.webp         backgrounds, without their border
//   models-raw/scroll/sheet_*.png           ->  public/scroll/crowd.webp     all small figures side by side in one picture, for the many
//                                               public/scroll/king.webp, king_mask.webp, lord.webp
//                                               src/crowd.cells.js           where each figure is in crowd.webp
// The figures were painted on pure green, so everything that is not green belongs to them.
import sharp from 'sharp';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';

const RAW = 'models-raw/scroll/', OUT = 'public/scroll/', W = 1600, H = 679, INNER = { left: 84, top: 84, width: 1432, height: 514 }; // as in tools/scroll.mjs
const SHEETS = { army: ['soldier', 'archer', 'elephant', 'chariot'], demons: ['torch', 'runner', 'club', 'horn'], people: ['king_mask', 'king', 'mother', 'elder', 'boy'], lord: ['lord'] };
const ALONE = { king_mask: 640, king: 640, lord: 1024 }; // these get a picture of their own, because one sees them close, so many pixels high
const TALL = 300, WIDE = 2048;                           // how high a figure is in crowd.webp, and how wide that picture is
const size = file => (statSync(file).size / 1024).toFixed(0) + ' KB';
mkdirSync(OUT, { recursive: true });

// ---------- backgrounds ----------
for (const name of ['w1', 'w2', 'w5', 's7e', 'c2d']) {
  let px = await sharp(`${RAW}${name}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (name === 's7e') withoutAntlers(px.data, px.info.width);
  await sharp(px.data, { raw: px.info }).resize(W, H, { fit: 'fill' }).extract(INNER).webp({ quality: 82, effort: 6 }).toFile(`${OUT}${name}.webp`);
  console.log(`${name}  ${size(`${OUT}${name}.webp`)}`);
}
// She is a doe. The painter gave her antlers: every stroke of them is replaced by what lies to its left and right.
function withoutAntlers(px, w) {
  const shape = [[455, 662], [506, 662], [530, 700], [560, 715], [553, 752], [541, 762], [520, 754], [470, 738]], mask = new Set(); // in the raw painting
  const inside = (x, y) => shape.reduce((yes, [ax, ay], i) => { const [bx, by] = shape[(i + 1) % shape.length]; return ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !yes : yes; }, false);
  for (let y = 655; y < 765; y++) for (let x = 440; x < 570; x++) {
    const i = (y * w + x) * 3, warm = px[i] - px[i + 2];
    if (inside(x, y) && (px[i] < 150 || warm > 70) && !(px[i + 1] > px[i] - 4)) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) mask.add((y + dy) * w + x + dx);
  }
  for (const i of mask) {
    let l = i, r = i;
    while (mask.has(l)) l--;
    while (mask.has(r)) r++;
    const k = (i - l) / (r - l);
    for (let c = 0; c < 3; c++) px[i * 3 + c] = px[(l - 2) * 3 + c] * (1 - k) + px[(r + 2) * 3 + c] * k;
  }
}

// ---------- figures ----------
const figures = [];
for (const [sheet, names] of Object.entries(SHEETS)) {
  const { data, info: { width: w, height: h } } = await sharp(`${RAW}sheet_${sheet}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], most = Math.max(r, b), green = g - most, a = Math.min(1, Math.max(0, (150 - green) / 90));
    out[i * 4] = r; out[i * 4 + 1] = green > 40 ? most : sheet === 'demons' && g > r && g > b ? r : g; out[i * 4 + 2] = b; out[i * 4 + 3] = a * 255;
  }
  // paint that hangs together is one figure; small loose pieces (a spark, the tip of a flame) go to the big one they are nearest to
  const label = new Int32Array(w * h), pieces = [];
  for (let s = 0; s < w * h; s++) {
    if (label[s] || out[s * 4 + 3] < 128) continue;
    const id = pieces.length + 1, todo = [s], box = [w, h, 0, 0];
    let count = 0;
    label[s] = id;
    while (todo.length) {
      const i = todo.pop(), x = i % w, y = i / w | 0;
      count++;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, j = Y * w + X; if (X >= 0 && X < w && Y >= 0 && Y < h && !label[j] && out[j * 4 + 3] >= 128) { label[j] = id; todo.push(j); } }
    }
    pieces.push({ id, box, count });
  }
  const big = pieces.filter(p => p.count > 30000).sort((a, b) => a.box[0] - b.box[0]);
  if (big.length !== names.length) throw new Error(`${sheet}: found ${big.length} figures instead of ${names.length}`);
  const owner = new Int32Array(pieces.length + 1), away = (p, q) => Math.max(0, q.box[0] - p.box[2], p.box[0] - q.box[2]) + Math.max(0, q.box[1] - p.box[3], p.box[1] - q.box[3]);
  for (const p of pieces) { const b = big.includes(p) ? p : p.count < 12 ? null : big.reduce((a, q) => away(p, q) < away(p, a) ? q : a); if (!b) continue; owner[p.id] = b.id; b.box = [Math.min(b.box[0], p.box[0]), Math.min(b.box[1], p.box[1]), Math.max(b.box[2], p.box[2]), Math.max(b.box[3], p.box[3])]; }
  for (const [k, { id, box: [x0, y0, x1, y1] }] of big.entries()) {
    const l = Math.max(0, x0 - 3), t = Math.max(0, y0 - 3), cw = Math.min(w, x1 + 4) - l, ch = Math.min(h, y1 + 4) - t, own = Buffer.alloc(cw * ch * 4);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { // soft edge pixels belong to whatever they touch
      const X = x + l, Y = y + t, i = Y * w + X; let mine = owner[label[i]] === id;
      for (let dy = -2; dy <= 2 && !mine; dy++) for (let dx = -2; dx <= 2; dx++) { const q = (Y + dy) * w + X + dx; if (X + dx >= 0 && X + dx < w && q >= 0 && q < w * h && !label[i] && owner[label[q]] === id) { mine = true; break; } }
      if (mine) out.copy(own, (y * cw + x) * 4, i * 4, i * 4 + 4);
    }
    const cut = sharp(own, { raw: { width: cw, height: ch, channels: 4 } });
    if (names[k].startsWith('king')) figures.push({ name: names[k], ...(await cut.clone().png().toBuffer({ resolveWithObject: true })) }); // he also marches on the scroll
    if (ALONE[names[k]]) {
      const file = `${OUT}${names[k]}.webp`, { width, height } = await cut.png().toBuffer({ resolveWithObject: true }).then(p => sharp(p.data).resize({ height: ALONE[names[k]] }).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toFile(file));
      console.log(`${names[k]}  ${width} x ${height}  ${size(file)}`);
    } else figures.push({ name: names[k], ...(await cut.png().toBuffer({ resolveWithObject: true })) });
  }
}
// all the small ones in rows
const cells = {}, parts = [];
let x = 4, y = 4;
for (const f of figures) {
  const { data, info } = await sharp(f.data).resize({ height: TALL }).png().toBuffer({ resolveWithObject: true });
  if (x + info.width + 4 > WIDE) { x = 4; y += TALL + 8; }
  parts.push({ input: data, left: x, top: y });
  cells[f.name] = [x, y, info.width, info.height];
  x += info.width + 8;
}
const high = Math.ceil((y + TALL + 4) / 4) * 4;
await sharp({ create: { width: WIDE, height: high, channels: 4, background: { r: 30, g: 18, b: 14, alpha: 0 } } }).composite(parts).webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(`${OUT}crowd.webp`);
writeFileSync('src/crowd.cells.js', `// Made by "npm run armies". Where each painted figure stands in public/scroll/crowd.webp: left, top, width and height in pixels.
// The army looks to the right, the demons look to the left.
export const SHEET = [${WIDE}, ${high}];
export const CELLS = {
${Object.entries(cells).map(([n, c]) => `  ${n}: [${c.join(', ')}],`).join('\n')}
};
`);
console.log(`crowd  ${WIDE} x ${high}  ${size(`${OUT}crowd.webp`)}`);
