// Turns the raw scroll paintings into moving layers: "npm run scroll".
//   models-raw/scroll/s0a.png ...   ->   public/scroll/*.webp  and  src/scroll.layers.js
// Each figure is lifted off its panel, and the bare cloth behind it is filled in from another panel.
// That works because every panel was painted on the same cloth, stains and all.
import sharp from 'sharp';
import { existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';

const RAW = 'models-raw/scroll/', OUT = 'public/scroll/';
const W = 1600, H = 679;                       // size of a finished panel in pixels
const INNER = { x: 84, y: 84, w: 1432, h: 514 }; // the picture inside the painted border
const GROUND = 526;                            // the line that everybody stands on

// Which figures to lift. The first one named is in front of the others on its panel.
//   box    where to look for it: left, top, right, bottom. Everything that is not cloth is taken
//   poly   the same, but only inside this many-cornered shape
//   mask   take what the mask picture shows instead, plus whatever is painted inside the `also` boxes
//   flip   turn it around: painted facing the wrong way
//   at     stand it somewhere else: the x of its middle
//   legs   painted walking the other way than he looks: from this line on, corner by corner in pixels of the finished figure, he is turned around
//   dark   take only the darkest paint: the spider, not its web
//   green  a box below the ground line from which only green paint and its dark outline are taken: a tail that hangs down
//   pivot  the point it turns about, if that is not the middle of its feet
// The first letter of a name is its scroll: s the first one, c2 the road to the ashram. c3 the one before the village. Bare cloth is only borrowed from older panels with the same first letter, so that what is finished stays as it is.
const PANELS = {
  s0a: { queen: { box: [190, 120, 440, GROUND] }, king: { box: [580, 90, 930, GROUND] } },
  s0b: { prince: { box: [225, 100, 545, GROUND] }, boy: { box: [740, 270, 1127, GROUND] } },
  s0c: { teacher: { box: [225, 170, 560, GROUND] }, cushion: { box: [670, 390, 900, GROUND] }, spider: { box: [1440, 188, 1478, 224], dark: true, pivot: [1459, 100] } },
  // painted in the wrong order, the cup last; `at` puts each one where it belongs. Two were painted looking away from the prince
  s0d: {
    hand: { poly: [[1208, 306], [1262, 310], [1285, 317], [1284, 334], [1279, 342], [1262, 339], [1250, 344], [1208, 344]], pivot: [1280, 331] }, prince: { box: [1150, 180, 1512, GROUND] },
    cup: { box: [155, 190, 354, GROUND], at: 1036 }, shade: { box: [350, 87, 580, GROUND], at: 706, flip: true }, fan: { box: [625, 105, 845, GROUND], at: 442 }, fourth: { box: [862, 160, 1045, GROUND], at: 196, flip: true, legs: [[66, 152], [67, 160], [75, 165], [88, 168], [100, 167], [113, 163], [117, 155]] },
  },
  s0e: { sage: { box: [180, 150, 440, GROUND] }, first: { mask: true, flip: true }, second: { mask: true, flip: true }, king: { box: [965, 165, 1175, GROUND] }, prince: { mask: true, also: [[1300, 268, 1372, 330]] } },
  s0f: { hand: { poly: [[1050, 250], [1135, 250], [1147, 284], [1140, 303], [1117, 307], [1109, 291.5], [1062, 291.5], [1050, 278]], pivot: [1137, 296] }, lounge: { box: [800, 90, 1512, GROUND] } },
  s0g: { sage: { mask: true, also: [[1318, 300, 1356, 545]] } },
  s0h: { king: { box: [365, 150, 690, GROUND] }, prince: { box: [890, 92, 1115, GROUND] } },
  // the road to the ashram
  c2a: { traveller: { box: [100, 90, 640, GROUND] } },
  c2b: { traveller: { box: [330, 180, 620, GROUND], flip: true, at: 640 } },
  c2c: { traveller: { box: [260, 190, 700, GROUND - 3] }, parrot: { box: [820, 90, 1512, GROUND - 3], pivot: [1165, 520], green: [1300, GROUND - 1, 1512, 598] } },
  // the road to the village
  c3a: { traveller: { box: [300, 180, 524, GROUND] } },
  c3b: { traveller: { box: [460, 180, 650, GROUND] }, people: { box: [856, 200, 1180, GROUND] } },
  // and on from there
  c3c: { traveller: { box: [288, 180, 534, GROUND] } },
};
const walls = (n, i) => n === 's0c' && i % W > 1150; // the spider hangs on a red wall, not on cloth
const FLOW = ['s0g'];                          // panels where the picture itself, not cloth, lies behind the figure
// Painted by mistake, or not wanted any more: covered with the cloth so many pixels beside it. The raw painting stays as it is.
const COVER = { s0g: [{ box: [512, 531, 594, 596], beside: -142 }] }; // a mango on the floor
const LAST = 's0i';                            // the torn end of the scroll, kept in one piece

const names = Object.keys(PANELS);
const images = {}, cloth = {};                 // cloth[name][pixel] is 1 where the panel shows bare cloth
const load = file => sharp(file).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer();

// Bare cloth is everything pale that can be reached from pale cloth without crossing a painted outline.
function findCloth(px) {
  const pale = new Uint8Array(W * H), found = new Uint8Array(W * H), stack = [];
  for (let i = 0; i < W * H; i++) {
    const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2];
    pale[i] = r > 185 && g > 150 && b > 105 && r - b < 105 && r >= g && g >= b ? 1 : 0;
  }
  for (let y = INNER.y + 6; y < GROUND - 6; y += 8) for (let x = INNER.x + 6; x < INNER.x + INNER.w - 6; x += 8) {
    let all = true; // start only from open spaces
    for (let dy = -6; dy <= 6 && all; dy += 3) for (let dx = -6; dx <= 6; dx += 3) if (!pale[(y + dy) * W + x + dx]) { all = false; break; }
    if (all) stack.push(y * W + x);
  }
  // open spaces that are fenced in by outlines, such as white cloth on a person, are sorted out later
  const label = new Int32Array(W * H);
  let next = 0;
  const areas = [];
  for (const seed of stack) {
    if (label[seed]) continue;
    const id = ++next, todo = [seed], cells = [];
    label[seed] = id;
    while (todo.length) {
      const i = todo.pop();
      cells.push(i);
      const x = i % W, y = i / W | 0;
      if (y >= GROUND - 1 || y <= INNER.y || x <= INNER.x || x >= INNER.x + INNER.w - 1) continue;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (!label[j] && pale[j]) { label[j] = id; todo.push(j); }
    }
    areas.push(cells);
  }
  areas.sort((a, b) => b.length - a.length);
  for (const cells of areas) if (cells.length > 22000) for (const i of cells) found[i] = 1;
  return { found, areas };
}

const grow = (mask, r) => {
  let from = mask;
  for (let k = 0; k < r; k++) {
    const to = from.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!from[i] && (from[i - 1] || from[i + 1] || from[i - W] || from[i + W])) to[i] = 1;
    }
    from = to;
  }
  return from;
};
const within = (poly, x, y) => { // is the point inside the many-cornered shape?
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) yes = !yes;
  }
  return yes;
};
const soften = async (mask, sigma) => sharp(Buffer.from(mask.map(v => v * 255)), { raw: { width: W, height: H, channels: 1 } }).blur(sigma).extractChannel(0).raw().toBuffer();

// Everything under the painted line is turned around, about the middle of that line. The line itself is not quite even, so what
// hangs from it is moved up or down a little until both halves meet, less and less towards the feet.
function turnLegs(cut, w, h, line) {
  const [first, last] = [line[0], line.at(-1)], both = first[0] + last[0], wide = Math.max(w, both + 1), out = Buffer.alloc(wide * h * 4), low = Math.max(...line.map(p => p[1]));
  const under = x => { const k = line.findIndex(p => p[0] >= x); if (k < 0) return last[1]; if (k === 0) return first[1]; const [ax, ay] = line[k - 1], [bx, by] = line[k]; return ay + (by - ay) * (x - ax) / (bx - ax); };
  const read = (x, y, c) => { if (x < 0 || x >= w) return 0; const a = Math.max(0, Math.min(h - 1, Math.floor(y))), b = Math.min(h - 1, a + 1), k = Math.max(0, Math.min(1, y - a)); return cut[(a * w + x) * 4 + c] * (1 - k) + cut[(b * w + x) * 4 + c] * k; };
  for (let x = 0; x < wide; x++) for (let y = 0; y < h; y++) {
    const from = both - x, turned = Math.max(0, Math.min(1, (y - under(x)) / 2 + .5)), y2 = y + (under(from) - under(x)) * Math.max(0, 1 - Math.max(0, y - under(x)) / (h - low) * 2);
    const a = x < w ? cut[(y * w + x) * 4 + 3] : 0, b = read(from, y2, 3), alpha = a * (1 - turned) + b * turned, o = (y * wide + x) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = alpha ? ((x < w ? cut[(y * w + x) * 4 + c] * a : 0) * (1 - turned) + read(from, y2, c) * b * turned) / alpha : read(from, y2, c);
    out[o + 3] = alpha;
  }
  return { cut: out, w: wide };
}

// Cloth from beside the spot, and its colour changed evenly from left to right and from top to bottom so that it meets what is around it
function cover(px, { box: [l, t, r, b], beside }) {
  const from = Buffer.from(px), edge = (x, y, c) => { let s = 0, k = 0; for (let dy = -6; dy <= 6; dy++) for (let dx = -3; dx <= 3; dx++) { const Y = Math.max(t, Math.min(b, y + dy)); s += from[(Y * W + x + dx) * 3 + c] - from[(Y * W + x + dx + beside) * 3 + c]; k++; } return s / k; };
  for (let y = t; y < b; y++) for (let c = 0; c < 3; c++) {
    const left = edge(l - 4, y, c), right = edge(r + 4, y, c);
    for (let x = l; x < r; x++) {
      const k = (x - l) / (r - l), soft = Math.min(1, Math.min(x - l, r - 1 - x, y - t, b - 1 - y) / 6), i = (y * W + x) * 3 + c;
      px[i] = Math.max(0, Math.min(255, from[i] * (1 - soft) + (from[i + beside * 3] + left * (1 - k) + right * k) * soft));
    }
  }
}

mkdirSync(OUT, { recursive: true });
const areas = {};
for (const n of names) {
  images[n] = await load(`${RAW}${n}.png`);
  for (const spot of COVER[n] ?? []) cover(images[n], spot);
  const c = findCloth(images[n]);
  cloth[n] = c.found;
  areas[n] = c.areas;
}

// What the cloth looks like behind pixel i of panel n: the average of the other panels that are bare there.
const bare = Object.fromEntries(names.map(n => {
  const notCloth = Uint8Array.from(cloth[n], v => 1 - v), near = grow(notCloth, 4);
  return [n, Uint8Array.from(near, v => 1 - v)];
}));
function clothBehind(n, i, out) {
  let r = 0, g = 0, b = 0, k = 0;
  for (const m of names) if (m !== n && m[0] === n[0] && !(m[0] === 'c' && m[1] > n[1]) && bare[m][i]) { r += images[m][i * 3]; g += images[m][i * 3 + 1]; b += images[m][i * 3 + 2]; k++; }
  if (!k) return false;
  out[0] = r / k; out[1] = g / k; out[2] = b / k;
  return true;
}

// Spaces between an arm and a body look like the cloth behind them, so they are cloth too.
const behind = [0, 0, 0];
for (const n of names) for (const cells of areas[n]) {
  if (cells.length > 22000 || cells.length < 60) continue;
  let off = 0, k = 0;
  for (let q = 0; q < cells.length; q += 7) if (clothBehind(n, cells[q], behind)) {
    const i = cells[q] * 3;
    off += Math.abs(images[n][i] - behind[0]) + Math.abs(images[n][i + 1] - behind[1]) + Math.abs(images[n][i + 2] - behind[2]);
    k++;
  }
  if (k && off / k < 26) for (const i of cells) cloth[n][i] = 1;
}

const layers = {};
let bytes = 0;
const written = file => { const s = statSync(file).size; bytes += s; return (s / 1024).toFixed(0) + ' KB'; };

for (const n of names) {
  const px = images[n], lifted = new Uint8Array(W * H);
  layers[n] = [];
  for (const [name, { box, poly, mask: fromMask, also = [], flip, dark, green, pivot, at, legs }] of Object.entries(PANELS[n])) {
    const mask = new Uint8Array(W * H);
    const [x0, y0, x1, y1] = box ?? (poly ? [Math.min(...poly.map(p => p[0])), Math.min(...poly.map(p => p[1])), Math.max(...poly.map(p => p[0])), Math.ceil(Math.max(...poly.map(p => p[1])))] : [0, 0, 0, 0]);
    if (dark) {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 3; if (px[i] < 92 && px[i + 1] < 62) mask[y * W + x] = 1; }
    } else if (fromMask) {
      const m = await sharp(`${RAW}${n}-${name}-mask.png`).resize(W, H, { fit: 'fill' }).extractChannel(0).raw().toBuffer();
      for (let i = 0; i < W * H; i++) mask[i] = m[i] > 127 ? 1 : 0;
      for (const [l, t, r, b] of also) for (let y = t; y < b; y++) for (let x = l; x < r; x++) if (!cloth[n][y * W + x] && (y < GROUND || px[(y * W + x) * 3] < 150)) mask[y * W + x] = 1; // below the ground line only dark paint, not the floor
    } else {
      // everything in the shape that is not cloth; crumbs that belong to a neighbour or to a stain are left behind
      const free = (x, y) => cloth[n][y * W + x] || lifted[y * W + x] || (poly && !within(poly, x, y));
      const seen = new Uint8Array(W * H);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const s = y * W + x;
        if (seen[s] || free(x, y)) continue;
        const todo = [s], cells = [];
        let outside = false;
        seen[s] = 1;
        while (todo.length) {
          const i = todo.pop(), cx = i % W, cy = i / W | 0;
          cells.push(i);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const X = cx + dx, Y = cy + dy, j = Y * W + X;
            if (X < x0 || X >= x1 || Y < y0 || Y >= y1) { if (Y < y1 && !cloth[n][j]) outside = true; continue; }
            if (!seen[j] && !free(X, Y)) { seen[j] = 1; todo.push(j); }
          }
        }
        if (cells.length > 260 && !(outside && cells.length < 6000 && !poly)) for (const i of cells) mask[i] = 1;
      }
    }

    if (green) { // only green, and the dark lines that touch it
      const [l, t, r, b] = green, is = new Uint8Array(W * H);
      for (let y = t; y < b; y++) for (let x = l; x < r; x++) { const i = (y * W + x) * 3; if (px[i + 1] > px[i] * 1.02 && px[i + 1] > 45) is[y * W + x] = 1; }
      const near = grow(is, 4);
      for (let y = t; y < b; y++) for (let x = l; x < r; x++) { const i = y * W + x; if (is[i] || (near[i] && Math.max(px[i * 3], px[i * 3 + 1]) < 95)) mask[i] = 1; }
    }

    // cut it out with a soft edge, a hair inside the outline so no cloth comes along
    const alpha = await soften(mask, .7);
    let l = W, t = H, r = 0, b = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > 8) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    const w = r - l + 1, h = b - t + 1, cut = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y + t) * W + (flip ? r - x : x + l), o = (y * w + x) * 4;
      cut[o] = px[i * 3]; cut[o + 1] = px[i * 3 + 1]; cut[o + 2] = px[i * 3 + 2]; cut[o + 3] = alpha[i];
    }
    const done = legs ? turnLegs(cut, w, h, legs) : { cut, w };
    await sharp(done.cut, { raw: { width: done.w, height: h, channels: 4 } }).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(`${OUT}${n}_${name}.webp`);
    layers[n].push({ name, x: at === undefined ? l : Math.round(at - w / 2), y: t, w: done.w, h, ...(pivot && { pivot }) });
    for (let i = 0; i < W * H; i++) lifted[i] |= mask[i];
    console.log(`  ${n}_${name}  ${done.w} x ${h}  ${written(`${OUT}${n}_${name}.webp`)}`);
  }

  // fill the places where they stood
  const hole = grow(lifted, 4), blend = await soften(hole, 2), filled = Buffer.from(px), unknown = new Uint8Array(W * H);
  const GROUND_LINE = GROUND - 5;
  for (let i = 0; i < W * H; i++) {
    if (!blend[i]) continue;
    if ((i / W | 0) >= GROUND_LINE) { // the ground line and the floor go on from the nearest free place on the same row
      if (!hole[i]) continue;
      let k = 1;
      while (hole[i - k] && hole[i + k]) k++;
      const from = hole[i - k] ? i + k : i - k;
      for (let c = 0; c < 3; c++) filled[i * 3 + c] = px[from * 3 + c];
    } else if (!FLOW.includes(n) && !walls(n, i) && clothBehind(n, i, behind)) {
      const a = Math.min(1, blend[i] / 200);
      for (let c = 0; c < 3; c++) filled[i * 3 + c] = px[i * 3 + c] * (1 - a) + behind[c] * a;
    } else if (hole[i]) unknown[i] = 1;
  }
  // where no panel shows bare cloth, let the colours around the hole flow in
  for (let left = 1, round = 0; left && round < 400; round++) {
    left = 0;
    const done = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!unknown[i]) continue;
      left++;
      let k = 0; const s = [0, 0, 0];
      for (const j of [i - 1, i + 1, i - W, i + W]) if (!unknown[j]) { k++; for (let c = 0; c < 3; c++) s[c] += filled[j * 3 + c]; }
      if (k) { for (let c = 0; c < 3; c++) filled[i * 3 + c] = s[c] / k; done.push(i); }
    }
    for (const i of done) unknown[i] = 0;
  }
  await sharp(filled, { raw: { width: W, height: H, channels: 3 } }).extract({ left: INNER.x, top: INNER.y, width: INNER.w, height: INNER.h }).webp({ quality: 82, effort: 6 }).toFile(`${OUT}${n}.webp`);
  console.log(`${n}  ${written(`${OUT}${n}.webp`)}`);
}

// the painted border, shared by all panels, with a hole in the middle
{
  const px = images.s0f, out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, inside = x >= INNER.x - 2 && x < INNER.x + INNER.w + 2 && y >= INNER.y - 2 && y < INNER.y + INNER.h + 2;
    out[i * 4] = px[i * 3]; out[i * 4 + 1] = px[i * 3 + 1]; out[i * 4 + 2] = px[i * 3 + 2]; out[i * 4 + 3] = inside ? 0 : 255;
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 80, effort: 6 }).toFile(`${OUT}border.webp`);
  console.log(`border  ${written(`${OUT}border.webp`)}`);
}

// the torn end: the black beyond the tear becomes empty
if (existsSync(`${RAW}${LAST}.png`)) {
  const px = await load(`${RAW}${LAST}.png`), black = new Uint8Array(W * H), todo = [];
  for (let y = 0; y < H; y++) todo.push(y * W + W - 1);
  while (todo.length) {
    const i = todo.pop();
    if (black[i] || Math.max(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]) > 46) continue;
    black[i] = 1;
    const x = i % W, y = i / W | 0;
    if (x > 1330) todo.push(i - 1);
    if (x < W - 1) todo.push(i + 1);
    if (y > 0) todo.push(i - W);
    if (y < H - 1) todo.push(i + W);
  }
  const alpha = await soften(Uint8Array.from(black, v => 1 - v), .6), out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { out[i * 4] = px[i * 3]; out[i * 4 + 1] = px[i * 3 + 1]; out[i * 4 + 2] = px[i * 3 + 2]; out[i * 4 + 3] = alpha[i]; }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 84, effort: 6 }).toFile(`${OUT}${LAST}.webp`);
  console.log(`${LAST}  ${written(`${OUT}${LAST}.webp`)}`);
}

writeFileSync('src/scroll.layers.js', `// Made by "npm run scroll". Where each lifted figure stands on its panel, in pixels of a ${W} x ${H} panel.
export const PANEL = ${JSON.stringify({ w: W, h: H, inner: INNER, ground: GROUND })};
export const LAYERS = ${JSON.stringify(layers, null, 1).replace(/\n\s+(?=[\w"}])/g, ' ').replace(/ "([sc]\d\w)"/g, '\n  $1').replace(/"(\w+)":/g, '$1:')};
`);
console.log(`all together ${(bytes / 1e6).toFixed(2)} MB`);
