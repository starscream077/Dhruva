// Shortens something that hangs in front of a rigged model, for example the ends of a sash, so that it does not swing with a leg. Nothing has to be made or rigged again.
//   node tools/shorten.mjs bijli_rigged.glb bijli_rigged_short.glb 1.7 .60 .95,.525 .021,.235 .130,.137 [bijli_plain.glb]
//   from, to (both in models-raw/), height in metres, how much of its length is left, where it hangs from and where it ends now, between which x it lies,
//   and z: everything further in front than the second number belongs to it, nothing behind the first. The last file gives the colours: what is red belongs to it, too.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [, , from, to, tall, left, high_low, across, deep, colours] = process.argv, raw = f => `models-raw/${f}`;
const [top, end] = high_low.split(',').map(Number), [x0, x1] = across.split(',').map(Number), [z0, z1] = deep.split(',').map(Number), smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(raw(from));
const skin = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).sort((a, b) => b.getAttribute('POSITION').getCount() - a.getAttribute('POSITION').getCount())[0];
const P = skin.getAttribute('POSITION'), N = skin.getAttribute('NORMAL'), U = skin.getAttribute('TEXCOORD_0'), I = skin.getIndices(), n = P.getCount(), at = Array.from({ length: n }, (_, i) => P.getElement(i, []));
const low = at.reduce((m, p) => Math.min(m, p[1]), 1e9), high = at.reduce((m, p) => Math.max(m, p[1]), -1e9), k = +tall / (high - low);

// how much every corner belongs to it, from 0 to 1
let red = () => 0;
if (colours) {
  const image = (await io.read(raw(colours))).getRoot().listMaterials()[0].getBaseColorTexture().getImage(), { data, info } = await sharp(Buffer.from(image)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  red = i => { const [u, v] = U.getElement(i, []), o = (Math.min(info.height - 1, Math.floor((v - Math.floor(v)) * info.height)) * info.width + Math.min(info.width - 1, Math.floor((u - Math.floor(u)) * info.width))) * 3; const [r, g, b] = [data[o], data[o + 1], data[o + 2]]; // its back lies in the shade and is nearly black, but still redder than anything else; dust has less blue
    return r > 1.8 * g && r > 1.6 * b && r > 38 || r > 1.28 * g && r > 1.1 * b && b > (r > 38 ? .84 : .55) * g ? 1 : 0; };
}
const mine = at.map(([x, y, z], i) => { const X = x * k, Y = (y - low) * k, Z = z * k; return Y > top || Y < end || X < x0 - .02 || X > x1 + .02 || Z < z0 - .03 ? 0 : Math.max(red(i), smooth(z0, z1, Z) * smooth(x0, x0 + .007, X) * smooth(x1, x1 - .007, X)); });

// corners at the same place (seams of the texture) go together, and the border is softened over their neighbours
const inside = ([x, y, z]) => { const X = x * k, Y = (y - low) * k; return Y < top && Y > end + .04 && X > x0 && X < x1 && z * k > z0 - .03; };
const places = new Map(), place = at.map(p => { const key = p.map(v => Math.round(v * 20000)).join(); if (!places.has(key)) places.set(key, places.size); return places.get(key); }), share = new Float32Array(places.size), open = [], near = Array.from({ length: places.size }, () => new Set());
at.forEach((p, i) => { open[place[i]] = inside(p); });
mine.forEach((m, i) => { share[place[i]] = Math.max(share[place[i]], m); });
for (let f = 0; f < I.getCount(); f += 3) { const a = [0, 1, 2].map(j => place[I.getScalar(f + j)]); for (const p of a) for (const q of a) if (p !== q) near[p].add(q); }
for (let round = 0; round < 3; round++) { const more = []; share.forEach((s, i) => { if (s < 1 && open[i] && [...near[i]].filter(q => share[q] > .9).length > .55 * near[i].size) more.push(i); }); for (const i of more) share[i] = 1; } // whatever is surrounded by it belongs to it
const soft = share.map((s, i) => { let sum = 0; for (const q of near[i]) sum += share[q]; return near[i].size ? Math.max(s, .5 * sum / near[i].size) : s; });

let moved = 0, ends = [9, 9];
for (let i = 0; i < n; i++) {
  const m = soft[place[i]], Y = (at[i][1] - low) * k;
  if (m <= 0 || Y >= top) continue;
  const y = Y + (top - (top - Y) * +left - Y) * m;
  P.setElement(i, [at[i][0], low + y / k, at[i][2]]);
  if (N) { const [a, b, c] = N.getElement(i, []), e = b / (1 + (+left - 1) * m), l = Math.hypot(a, e, c) || 1; N.setElement(i, [a / l, e / l, c / l]); }
  if (m > .9) { moved++; ends = [Math.min(ends[0], Y), Math.min(ends[1], y)]; }
}
await io.write(raw(to), doc);
console.log(`${raw(to)}: ${moved} corners moved; its lower end is now at ${ends[1].toFixed(2)} m instead of ${ends[0].toFixed(2)} m`);
