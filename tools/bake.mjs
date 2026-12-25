// Works out soft shadows, bounced light and lamp light for one place, and saves them as two images in public/tex/.
//   npm run bake                     the temple, from src/world.js
//   npm run bake -- camp             another place, from src/places/camp.world.js: makes camp_static.png and camp_ground.webp
//   npm run bake -- camp --quick     a rough version in about ten seconds, while the layout still changes
// Run it again after ANY change to the shapes in that file, or the light will sit on the wrong stones.
// Such a file must offer: buildWorld() with stone, roots, liana and trees, and groundH, GROUND, TREES, LAMP, SUN, POSTS, postFlame.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { clamp, Mesh, makeTree } from '../src/world.js';

const QUICK = process.argv.includes('--quick'), RAYS = QUICK ? 5 : 12, LAMP_RAYS = QUICK ? 6 : 20, ALBEDO = [.34, .16, .13, .10], here = fileURLToPath(import.meta.url), shared = (A, n) => new A(new SharedArrayBuffer(n * A.BYTES_PER_ELEMENT));

// ---------- tracing (runs in every worker) ----------
function tracer({ tri, mat, box, link }) {
  const st = new Int32Array(96); let seed = 1; const hit = { t: 0 };
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 8) / 16777216; };
  function cast(ox, oy, oz, dx, dy, dz, tm, any) { // nearest hit, or any hit; leaves let about 55% of rays through
    let best = tm, h = -1, sp = 0; const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; st[sp++] = 0;
    while (sp) {
      const n = st[--sp], b = n * 6; let a = (box[b] - ox) * ix, c = (box[b + 3] - ox) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a;
      a = (box[b + 1] - oy) * iy; c = (box[b + 4] - oy) * iy; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c;
      a = (box[b + 2] - oz) * iz; c = (box[b + 5] - oz) * iz; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c;
      if (!(t1 >= (t0 > 0 ? t0 : 0) && t0 < best)) continue; const l = link[n * 2], k = link[n * 2 + 1];
      if (k) for (let i = l; i < l + k; i++) {
        const q = i * 12, ex = tri[q + 3], ey = tri[q + 4], ez = tri[q + 5], fx = tri[q + 6], fy = tri[q + 7], fz = tri[q + 8], px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, de = ex * px + ey * py + ez * pz; if (de < 1e-9 && de > -1e-9) continue;
        const inv = 1 / de, sx = ox - tri[q], sy = oy - tri[q + 1], sz = oz - tri[q + 2], u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue; const kx = sy * ez - sz * ey, ky = sz * ex - sx * ez, kz = sx * ey - sy * ex, v = (dx * kx + dy * ky + dz * kz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (fx * kx + fy * ky + fz * kz) * inv; if (t > 1e-4 && t < best) { if (mat[i] == 3 && rnd() < .55) continue; best = t; h = i; if (any) { hit.t = t; return h; } }
      } else { st[sp++] = l; st[sp++] = n + 1; }
    }
    hit.t = best; return h;
  }
  return { cast, hit, rnd, reseed: i => { seed = (Math.imul(i, 2654435761) + 12345) | 1; } };
}
if (!isMainThread) {
  const { pts, out, next, lamp, sun, posts } = workerData, { tri, mat } = workerData, { cast, hit, rnd, reseed } = tracer(workerData), N = pts.length / 6, L0 = Math.hypot(...sun), S = sun.map(v => v / L0);
  for (;;) {
    const from = Atomics.add(next, 0, 512); if (from >= N) break;
    for (let i = from; i < Math.min(N, from + 512); i++) {
      reseed(i); const o = i * 6, nx = pts[o + 3], ny = pts[o + 4], nz = pts[o + 5], px = pts[o] + nx * .018, py = pts[o + 1] + ny * .018, pz = pts[o + 2] + nz * .018;
      let ux, uy, uz; if (Math.abs(ny) < .9) { ux = -nz; uy = 0; uz = nx; } else { ux = 0; uy = nz; uz = -ny; } let l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux; let sky = 0, sb = 0, lb = 0;
      for (let a = 0; a < RAYS; a++) for (let b = 0; b < RAYS; b++) {
        const x = (a + rnd()) / RAYS, ph = 6.2831853 * (b + rnd()) / RAYS, r = Math.sqrt(x), c = r * Math.cos(ph), s = r * Math.sin(ph), w = Math.sqrt(1 - x); let dx = ux * c + vx * s + nx * w, dy = uy * c + vy * s + ny * w, dz = uz * c + vz * s + nz * w; l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const h = cast(px, py, pz, dx, dy, dz, 60, false); if (h < 0) { const g = Math.max(0, dx * S[0] + dy * S[1] + dz * S[2]); sky += dy < -.02 ? .05 : .42 + .58 * Math.min(1, dy * 1.6 + .1) + 1.6 * g ** 6; continue; }
        const t = hit.t, q = h * 12, m = mat[h], al = ALBEDO[m]; let gx = tri[q + 9], gy = tri[q + 10], gz = tri[q + 11]; if (dx * gx + dy * gy + dz * gz > 0) { gx = -gx; gy = -gy; gz = -gz; } const hx = px + dx * t + gx * .012, hy = py + dy * t + gy * .012, hz = pz + dz * t + gz * .012, cs = gx * S[0] + gy * S[1] + gz * S[2], lit = m == 3 ? .45 + .3 * Math.abs(cs) : Math.max(0, cs);
        sky += al * .42; if (lit > 0 && t < 30 && cast(hx, hy, hz, S[0], S[1], S[2], 60, true) < 0) sb += al * lit;
        let lx = lamp[0] - hx, ly = lamp[1] - hy, lz = lamp[2] - hz; const d2 = lx * lx + ly * ly + lz * lz; if (d2 < 200) { const d = Math.sqrt(d2); lx /= d; ly /= d; lz /= d; const cl = gx * lx + gy * ly + gz * lz; if (cl > 0 && cast(hx, hy, hz, lx, ly, lz, d - .12, true) < 0) lb += al * cl / Math.max(d2, .05); }
      }
      const k = 1 / (RAYS * RAYS); let lv = 0, po = 0;
      for (let a = 0; a < LAMP_RAYS; a++) { const lx = lamp[0] + (rnd() - .5) * .36 - px, ly = lamp[1] + (rnd() - .5) * .16 - py, lz = lamp[2] + (rnd() - .5) * .36 - pz, d = Math.hypot(lx, ly, lz); if (lx * nx + ly * ny + lz * nz < -.35 * d) continue; if (cast(px, py, pz, lx / d, ly / d, lz / d, d - .06, true) < 0) lv += 1 / LAMP_RAYS; }
      for (const w of posts) { const lx = w[0] - px, ly = w[1] - py, lz = w[2] - pz, d2 = lx * lx + ly * ly + lz * lz; if (d2 > 64) continue; const c = (lx * nx + ly * ny + lz * nz) / Math.sqrt(d2); if (c <= 0) continue; let vis = 0; for (let a = 0; a < 4; a++) { const qx = lx + (rnd() - .5) * .1, qy = ly + (rnd() - .5) * .06 + .03, qz = lz + (rnd() - .5) * .1, d = Math.hypot(qx, qy, qz); if (cast(px, py, pz, qx / d, qy / d, qz / d, d - .1, true) < 0) vis += .25; } po += vis * c / Math.max(d2, .03); }
      out[o] = sky * k; out[o + 1] = sb * k; out[o + 2] = lv; out[o + 3] = lb * k; out[o + 4] = po;
    }
    parentPort.postMessage(from);
  }
} else await main();

// ---------- gather the world, build the search tree, share the work, save ----------
async function main() {
  const name = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'temple', file = name === 'temple' ? '../src/world.js' : `../src/places/${name}.world.js`, out0 = name === 'temple' ? 'bake' : name;
  if (!existsSync(fileURLToPath(new URL(file, import.meta.url)))) { console.log(`There is no place "${name}": ${file.slice(3)} does not exist.`); process.exit(1); }
  const W = await import(file), t0 = Date.now(), w = W.buildWorld(), T = [], M = [], G = W.GROUND;
  const add = (m, mat, xf) => { const v = i => { const a = [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]]; return xf ? xf(a) : a; }; for (let i = 0; i < m.i.length; i += 3) { T.push(...v(m.i[i]), ...v(m.i[i + 1]), ...v(m.i[i + 2])); M.push(mat); } };
  add(w.stone, 0); add(w.roots, 1); add(w.liana, 1); // this order must match the `base` values in the place's file
  const g = new Mesh(), n = 150; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = G.x0 + G.size * i / n, z = G.z0 + G.size * j / n; g.p.push(x, W.groundH(x, z), z); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, r = q + n + 1; g.i.push(q, r, q + 1, q + 1, r, r + 1); } add(g, 2);
  W.TREES.forEach((o, k) => { const t = makeTree(5 + k, o); for (const [x, y, z, s, a, l] of w.trees[k]) { const c = Math.cos(a), q = Math.sin(a), xf = p => { const X = p[0] * s, Y = p[1] * s, Z = p[2] * s; return [x + X * c + Z * q + Y * l, y + Y, z - X * q + Z * c]; }; add(t.wood, 1, xf); add(t.leaf, 3, xf); } });
  const P = []; for (const m of [w.stone, w.roots, w.liana]) for (let i = 0; i < m.count; i++) P.push(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2], m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2]); const ns = P.length / 6, B = QUICK ? G.bake / 2 : G.bake;
  for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const x = G.x0 + G.size * (i + .5) / B, z = G.z0 + G.size * (j + .5) / B, e = .1, nx = W.groundH(x - e, z) - W.groundH(x + e, z), nz = W.groundH(x, z - e) - W.groundH(x, z + e), l = Math.hypot(nx, 2 * e, nz); P.push(x, W.groundH(x, z) + .03, z, nx / l, 2 * e / l, nz / l); }
  const nt = M.length, pts = shared(Float32Array, P.length); pts.set(P); const tri = shared(Float32Array, nt * 12), mat = shared(Uint8Array, nt), box = shared(Float32Array, nt * 12), link = shared(Int32Array, nt * 4), id = new Uint32Array(nt), lo = new Float32Array(nt * 3), hi = new Float32Array(nt * 3), mid = new Float32Array(nt * 3);
  for (let i = 0; i < nt; i++) { id[i] = i; for (let k = 0; k < 3; k++) { const a = T[i * 9 + k], b = T[i * 9 + 3 + k], c = T[i * 9 + 6 + k]; lo[i * 3 + k] = Math.min(a, b, c); hi[i * 3 + k] = Math.max(a, b, c); mid[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2; } }
  let nn = 0; const K = 16, area = b => { const x = Math.max(0, b[3] - b[0]), y = Math.max(0, b[4] - b[1]), z = Math.max(0, b[5] - b[2]); return x * y + y * z + x * z; }, empty = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], grow = (b, i) => { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], lo[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], hi[i * 3 + k]); } }, join = (b, c) => { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], c[k]); b[k + 3] = Math.max(b[k + 3], c[k + 3]); } };
  (function split(s, e) {
    const me = nn++, b = empty(), c = empty(); for (let i = s; i < e; i++) { const q = id[i]; grow(b, q); for (let k = 0; k < 3; k++) { c[k] = Math.min(c[k], mid[q * 3 + k]); c[k + 3] = Math.max(c[k + 3], mid[q * 3 + k]); } } box.set(b, me * 6); if (e - s <= 4) { link[me * 2] = s; link[me * 2 + 1] = e - s; return me; }
    let ax = 0, wd = 0; for (let k = 0; k < 3; k++) if (c[k + 3] - c[k] > wd) { wd = c[k + 3] - c[k]; ax = k; } let m = (s + e) >> 1;
    if (wd > 1e-6) { const bin = q => Math.min(K - 1, Math.max(0, ((mid[q * 3 + ax] - c[ax]) / wd * K) | 0)), bb = Array.from({ length: K }, empty), cn = new Int32Array(K); for (let i = s; i < e; i++) { const z = bin(id[i]); grow(bb[z], id[i]); cn[z]++; } const la = [], ln = [], L = empty(); let q = 0; for (let z = 0; z < K - 1; z++) { join(L, bb[z]); q += cn[z]; la[z] = area(L); ln[z] = q; } const R = empty(); let r = 0, best = Infinity, at = -1; for (let z = K - 1; z > 0; z--) { join(R, bb[z]); r += cn[z]; const co = la[z - 1] * ln[z - 1] + area(R) * r; if (ln[z - 1] && r && co < best) { best = co; at = z; } } if (at > 0) { let i = s, j = e - 1; while (i <= j) if (bin(id[i]) < at) i++; else { const t = id[i]; id[i] = id[j]; id[j--] = t; } m = i; } }
    split(s, m); link[me * 2] = split(m, e); link[me * 2 + 1] = 0; return me;
  })(0, nt);
  for (let i = 0; i < nt; i++) { const q = id[i] * 9, o = i * 12, ex = T[q + 3] - T[q], ey = T[q + 4] - T[q + 1], ez = T[q + 5] - T[q + 2], fx = T[q + 6] - T[q], fy = T[q + 7] - T[q + 1], fz = T[q + 8] - T[q + 2], x = ey * fz - ez * fy, y = ez * fx - ex * fz, z = ex * fy - ey * fx, l = Math.hypot(x, y, z) || 1; tri.set([T[q], T[q + 1], T[q + 2], ex, ey, ez, fx, fy, fz, x / l, y / l, z / l], o); mat[i] = M[id[i]]; }
  const out = shared(Float32Array, P.length), next = shared(Int32Array, 1), N = P.length / 6, threads = Math.max(1, cpus().length - (cpus().length > 4 ? 1 : 0)), posts = W.POSTS.map(W.postFlame); console.log(`${nt.toLocaleString()} triangles, ${N.toLocaleString()} light points, ${threads} threads`);
  let done = 0, shown = 0; await Promise.all(Array.from({ length: threads }, () => new Promise((ok, no) => { const k = new Worker(here, { workerData: { tri, mat, box, link, pts, out, next, lamp: W.LAMP, sun: W.SUN, posts } }); k.on('message', () => { done += 512; const p = Math.min(100, done / N * 100 | 0); if (p >= shown + 10) { shown = p - p % 10; console.log(`  ${shown}%`); } }); k.on('error', no); k.on('exit', ok); })));
  // square-root coded so dark areas keep detail; the ranges are repeated in shaders.js and materials.js
  const range = [2, .35, 1, 1.2, 4, 1], code = (v, k) => k == 2 ? clamp(v) : Math.sqrt(clamp(v / range[k])), px = v => Math.round(clamp(v) * 255);
  const save = async (file, wd, ht, get) => { const b = Buffer.alloc(wd * ht * 6); for (let h = 0; h < 2; h++) for (let i = 0; i < wd * ht; i++) for (let k = 0; k < 3; k++) b[(h * wd * ht + i) * 3 + k] = px(get(i, h * 3 + k)); const im = sharp(b, { raw: { width: wd, height: ht * 2, channels: 3 } }); await (file.endsWith('.png') ? im.png({ compressionLevel: 9 }) : im.webp({ quality: 95, effort: 6 })).toFile(fileURLToPath(new URL('../public/tex/' + file, import.meta.url))); console.log('saved public/tex/' + file); };
  await save(out0 + '_static.png', 512, Math.ceil(ns / 512), (i, k) => i < ns ? code(out[i * 6 + k], k) : 0);
  const raw = Array.from({ length: 6 }, (_, k) => Float32Array.from({ length: B * B }, (_, i) => code(out[(ns + i) * 6 + k], k))), soft = raw.map(a => { const r = new Float32Array(B * B); for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const c = a[y * B + x]; let s = 0, q = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { if (u * u + v * v > 4) continue; const d = a[clamp(y + v, 0, B - 1) * B + clamp(x + u, 0, B - 1)], g = Math.exp(-(u * u + v * v) / 3.92 - (d - c) ** 2 / .0288); s += d * g; q += g; } r[y * B + x] = s / q; } return r; });
  await save(out0 + '_ground.webp', B, B, (i, k) => soft[k][i]); console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s`);
}
