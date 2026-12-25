// The Last Lamp: every shape in the scene is built here from numbers. No rendering code in this file,
// so the same world can be loaded by the page and by the light-baking tool.

// ---------- small maths ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const f = (a, b, c) => hash(X + a, Y + b, Z + c);
  return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w) * 2 - 1;
}
export const fbm = (x, y, z, o = 3) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; z = z * 2.03 + 5.7; a *= .5; } return s; };

// ---------- layout (metres) ----------
export const PLATFORM = 1.15, LAMP = [0, 2.60, -0.45], SUN = [-0.573, 0.40, -0.715];
export const PATH = { swing: 1.5, start: 6, bend: .17, grow: [6.5, 13] }; // the shaders read these too, through uPath
export const pathX = z => PATH.swing * Math.sin((z - PATH.start) * PATH.bend) * smooth(PATH.grow[0], PATH.grow[1], z);
const rectDist = (x, z, cx, cz, hx, hz) => Math.hypot(Math.max(Math.abs(x - cx) - hx, 0), Math.max(Math.abs(z - cz) - hz, 0));
const templeDist = (x, z) => Math.min(rectDist(x, z, 0, -3.05, 4.7, 6.5), rectDist(x, z, 0, 4.4, 1.8, 1.2));
export function groundH(x, z) {
  const d = Math.abs(x - pathX(z)), far = smooth(1.4, 9, d) * smooth(.4, 7, templeDist(x, z));
  return far * (.55 + 1.5 * (fbm(x * .07 + 3, z * .07, 1, 3) + .12) + .8 * smooth(6, 26, d)) + .05 * fbm(x * .7, z * .7, 4, 3) - .05 * (1 - smooth(.5, 1.6, d));
}
// where the visitor's feet are
export function floorAt(x, z) {
  if (Math.abs(x) < 4.6 && z < 3.4 && z > -9.5) return PLATFORM;
  if (Math.abs(x) < 1.35 && z >= 3.4 && z < 5.4) return clamp((5.4 - z) / 2) * PLATFORM;
  return groundH(x, z);
}

// ---------- mesh building ----------
export class Mesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.k = []; this.i = []; this.xf = null; this.bites = []; }
  get count() { return this.p.length / 3; }
  // a grid patch: f(u,v) -> [x,y,z]; normals come from the final, weathered positions
  patch(nu, nv, f, uvf, row = 0, flip = false, wrap = false) {
    const b = this.count, P = [], broken = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let q = f(i / nu, j / nv); if (this.xf) q = this.xf(q); let hit = 0;
      for (const [cx, cy, cz, r, to] of this.bites) { // stone inside the ball is pushed back towards the heart of the building
        const dx = q[0] - cx, dy = q[1] - cy, dz = q[2] - cz, d = Math.hypot(dx, dy, dz), R = r * (1 + .34 * fbm(q[0] * 1.6, q[1] * 1.6, q[2] * 1.6, 2) + .16 * noise(q[0] * 6, q[1] * 6, q[2] * 6));
        if (d < R) { const a = [to[0] - cx, to[1] - cy, to[2] - cz], l = Math.hypot(...a), h = (dx * a[0] + dy * a[1] + dz * a[2]) / l, t = (Math.sqrt(h * h + R * R - d * d) - h) / l; q = [q[0] + a[0] * t, q[1] + a[1] * t, q[2] + a[2] * t]; hit = 1; }
      }
      P.push(q); broken.push(hit);
    }
    const at = (i, j) => P[j * (nu + 1) + i];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = at(i, j), a = at(i > 0 ? i - 1 : wrap ? nu - 1 : 0, j), c = at(i < nu ? i + 1 : wrap ? 1 : nu, j), d = at(i, j > 0 ? j - 1 : 0), e = at(i, j < nv ? j + 1 : nv);
      const ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2], bx = e[0] - d[0], by = e[1] - d[1], bz = e[2] - d[2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; if (flip) l = -l;
      this.p.push(...q); this.n.push(x / l, y / l, z / l); const t = uvf(i / nu, j / nv); this.uv.push(t[0], t[1]); this.k.push(broken[j * (nu + 1) + i] ? 0 : row);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = b + j * (nu + 1) + i, r = q + nu + 1; flip ? this.i.push(q, r, q + 1, q + 1, r, r + 1) : this.i.push(q, q + 1, r, q + 1, r + 1, r); }
  }
}
// rain, roots and eight hundred years: every stone point is nudged by the same field so edges stay joined
const worn = (x, y, z, a = 1) => { const f = 1.15; return [x + a * (.045 * fbm(x * f, y * f, z * f, 3) + .010 * noise(x * 7, y * 7, z * 7)), y + a * (.035 * fbm(x * f + 40, y * f, z * f, 3)), z + a * (.045 * fbm(x * f, y * f + 40, z * f, 3) + .010 * noise(x * 7 + 9, y * 7, z * 7))]; };
const chip = (x, y, z) => .012 + .10 * smooth(.12, .62, noise(x * 1.7, y * 1.7, z * 1.7)) + .04 * smooth(.2, .7, noise(x * 5, y * 5, z * 5));

// ground plans: list of corners going round, each knows its outward mitre
function plan(pts) { // anticlockwise seen from above (x right, z towards viewer) => outward normals
  const n = pts.length, E = [];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); E.push([(b[1] - a[1]) / l * -1, (b[0] - a[0]) / l, l]); }
  let u = 0; return pts.map((a, i) => { const p = E[(i + n - 1) % n], q = E[i], b = pts[(i + 1) % n], r = E[(i + 1) % n], o = { a, b, ma: [p[0] + q[0], p[1] + q[1]], mb: [q[0] + r[0], q[1] + r[1]], n: q, l: q[2], u }; u += q[2]; return o; });
}
const rect = (hx, hz) => plan([[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]]);
function ratha(h, s1 = .66, s2 = .32, p1 = .16, p2 = .16) { // stepped plan of a north-Indian tower
  const side = [[-h, h], [-h * s1, h], [-h * s1, h + p1], [-h * s2, h + p1], [-h * s2, h + p1 + p2], [h * s2, h + p1 + p2], [h * s2, h + p1], [h * s1, h + p1], [h * s1, h]], out = [];
  for (let k = 0; k < 4; k++) for (const [x, z] of side) out.push(k == 0 ? [x, z] : k == 1 ? [z, -x] : k == 2 ? [-x, -z] : [-z, x]); return plan(out);
}
// sweep a moulding profile round a plan. prof: [offset, y, scale?, row] ; row describes the band that ends at this point
function loft(m, pl, prof, cx, cz, ds = .22, keep = null, wear = 1) {
  for (let k = 1; k < prof.length; k++) {
    const A = prof[k - 1], B = prof[k], row = B[3] ?? 0, sA = A[2] ?? 1, sB = B[2] ?? 1, len = Math.hypot(B[0] - A[0], B[1] - A[1], (sB - sA) * 2.5), nv = Math.max(1, Math.round(len / ds)), bh = Math.max(len, .05);
    for (const e of pl) {
      if (keep && !keep(e)) continue;
      const nu = Math.max(1, Math.round(e.l * sA / ds));
      m.patch(nu, nv, (t, v) => {
        const o = lerp(A[0], B[0], v), y = lerp(A[1], B[1], v), s = lerp(sA, sB, v), x0 = lerp(e.a[0] * s + e.ma[0] * o, e.b[0] * s + e.mb[0] * o, t), z0 = lerp(e.a[1] * s + e.ma[1] * o, e.b[1] * s + e.mb[1] * o, t);
        const mx = t == 0 ? e.ma[0] : t == 1 ? e.mb[0] : e.n[0], mz = t == 0 ? e.ma[1] : t == 1 ? e.mb[1] : e.n[1], corner = t == 0 || t == 1;
        const x = cx + x0, z = cz + z0; const c = corner && wear ? chip(x, y, z) * wear : 0; return worn(x - mx * c * .7, y, z - mz * c * .7, wear);
      }, (t, v) => row == 6 || row == 0 ? [(e.u + t * e.l) / .42, (A[1] + (B[1] - A[1]) * v + (B[0] - A[0]) * v) / .42] : [(e.u + t * e.l * sA) / bh, v], row, false);
    }
  }
}
// a weathered block. rows: carving on its sides; vert: run the carving upwards
export function box(m, c, h, rot = [0, 0, 0], o = {}) {
  const ds = o.ds ?? .2, w = o.wear ?? 1, cy = Math.cos(rot[1]), sy = Math.sin(rot[1]), cx = Math.cos(rot[0]), sx = Math.sin(rot[0]), cz = Math.cos(rot[2]), sz = Math.sin(rot[2]);
  const T = (x, y, z) => { let a = x * cz - y * sz, b = x * sz + y * cz; let d = b * cx - z * sx, e = b * sx + z * cx; return [c[0] + a * cy + e * sy, c[1] + d, c[2] - a * sy + e * cy]; };
  const S = o.seed ?? 0, V = (x, y, z) => { // pull edges and corners in
    const ex = Math.abs(Math.abs(x) - h[0]) < 1e-6, ey = Math.abs(Math.abs(y) - h[1]) < 1e-6, ez = Math.abs(Math.abs(z) - h[2]) < 1e-6, k = ex + ey + ez;
    if (k > 1) { const q = (chip(x + S + c[0], y + c[1], z + S + c[2]) + (o.round ?? .015)) * w * (k > 2 ? 1.5 : 1), lim = .35; x -= ex * Math.sign(x) * Math.min(q, h[0] * lim); y -= ey * Math.sign(y) * Math.min(q, h[1] * lim); z -= ez * Math.sign(z) * Math.min(q, h[2] * lim); }
    const g = T(x, y, z), r = o.rough ?? 0; const wv = worn(g[0], g[1], g[2], w); if (r) { const f = 2.6, a = r * fbm(x * f + S, y * f, z * f, 3); wv[0] += a * (g[0] - c[0]); wv[1] += a * (g[1] - c[1]); wv[2] += a * (g[2] - c[2]); } return wv;
  };
  const F = [[0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1], [0, 2, 1, 1], [0, 2, 1, -1]];
  F.forEach(([a, b, n, s], fi) => {
    if (o.skip?.includes(fi)) return; const nu = Math.max(1, Math.round(2 * h[a] / ds)), nv = Math.max(1, Math.round(2 * h[b] / ds)), row = fi < 4 ? (o.row ?? 0) : 0, bh = o.vert ? 2 * h[a] : 2 * h[b];
    const flip = (a == 0 && n == 2) ? s < 0 : (a == 2 && n == 0) ? s > 0 : s > 0;
    m.patch(nu, nv, (u, v) => { const q = [0, 0, 0]; q[a] = (u * 2 - 1) * h[a]; q[b] = (v * 2 - 1) * h[b]; q[n] = s * h[n]; return V(...q); },
      (u, v) => row && row != 6 ? (o.vert ? [v * 2 * h[b] / bh, u] : [u * 2 * h[a] / bh, v]) : [(u * 2 * h[a] + S) / (o.tile ?? .42), v * 2 * h[b] / (o.tile ?? .42)], row, flip);
  });
}
// turned and faceted work: pillars, lamp, ribbed discs. prof: [radius, y, sides, row]
const PERIOD = [1, .4, 4 / 13, 4 / 3, 1, 2, 1, 1];
export function turn(m, prof, c, N = 28, o = {}) {
  const shape = (th, s) => s == 4 ? Math.min(1 / Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th))), 1.36) : s ? 1 / Math.cos(((th % (6.28318530718 / s)) + 6.28318530718 / s) % (6.28318530718 / s) - Math.PI / s) : 1;
  for (let k = 1; k < prof.length; k++) {
    const A = prof[k - 1], B = prof[k], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 1e-5) continue; const row = B[3] ?? 0, nv = o.nv ?? Math.max(1, Math.round(len / (o.ds ?? .16))), per = PERIOD[row], K = row ? Math.max(per, Math.round(6.283 * (A[0] + B[0]) / 2 / len / per) * per) : 6.283 * (A[0] + B[0]) / .84;
    m.patch(N, nv, (t, v) => {
      const th = t * Math.PI * 2 + Math.PI / 4, r = lerp(A[0], B[0], v) * lerp(shape(th, A[2] ?? B[2] ?? 0), shape(th, B[2] ?? 0), v) * (o.rib ? 1 + o.rib * (Math.abs(Math.cos(th * o.ribs / 2)) - .6) : 1), y = lerp(A[1], B[1], v);
      let q = [Math.cos(th) * r, y, -Math.sin(th) * r]; if (o.tilt) q = o.tilt(q); q = [c[0] + q[0], c[1] + q[1], c[2] + q[2]]; return o.wear === 0 ? q : worn(q[0], q[1], q[2], o.wear ?? .7);
    }, (t, v) => row ? [t * K, v] : [t * K, y01(A, B, v) / .42], row, false, true);
  }
}
const y01 = (A, B, v) => lerp(A[1], B[1], v);
export const smoothProfile = (f, n, y0, y1, row = 0) => Array.from({ length: n + 1 }, (_, i) => [f(i / n), lerp(y0, y1, i / n), 0, row]);

// a bent tube along points [x,y,z,r]
export function tube(m, pts, N = 7, row = 0, [around, along] = [1, 1]) {
  const b = m.count; let len = 0, up = [.3, 1, .2];
  pts.forEach((p, j) => {
    const a = pts[Math.max(0, j - 1)], c = pts[Math.min(pts.length - 1, j + 1)]; let t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...t) || 1; t = t.map(v => v / l);
    let d = up[0] * t[0] + up[1] * t[1] + up[2] * t[2], s = [up[0] - t[0] * d, up[1] - t[1] * d, up[2] - t[2] * d]; l = Math.hypot(...s); if (l < .05) { s = [t[1], -t[0], .01]; l = Math.hypot(...s) || 1; } s = s.map(v => v / l); up = s;
    const w = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]; if (j) len += Math.hypot(p[0] - pts[j - 1][0], p[1] - pts[j - 1][1], p[2] - pts[j - 1][2]);
    for (let i = 0; i <= N; i++) { const h = i / N * Math.PI * 2, C = Math.cos(h), S = Math.sin(h), r = typeof p[3] == 'function' ? p[3](h) : p[3], n = [s[0] * C + w[0] * S, s[1] * C + w[1] * S, s[2] * C + w[2] * S]; m.p.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); m.n.push(...n); m.uv.push(i / N * around, len * along); m.k.push(row); }
  });
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < N; i++) { const q = b + j * (N + 1) + i, r = q + N + 1; m.i.push(q, r, q + 1, q + 1, r, r + 1); }
}

// ---------- rocks for any place ----------
// A rounded boulder standing at [x, y, z], sunk a little into the ground. r: radius, h: height.
// o: sides and rows make it finer; flat: worn level at this height, to sit or stand on
export function boulder(m, at, r, h, seed, o = {}) {
  turn(m, smoothProfile(t => r * Math.sin(Math.PI * clamp(t * .93 + .07) ** .8) ** .62 + .002, o.rows ?? 7, -h * .35, h).map(([a, y]) => [a, y, 0, 0]), at, o.sides ?? 22, {
    wear: .6, ds: .2,
    tilt: ([a, y, c]) => {
      const k = 1 + .34 * fbm(a * 1.1 + seed, y * 1.1, c * 1.1 + seed, 3) + .07 * noise(a * 4 + seed, y * 4, c * 4);
      let up = y * (1 + .22 * noise(a * 1.7 + seed, c * 1.7));
      if (o.flat) up = Math.min(up, o.flat + .12 * (up - o.flat));
      return [a * k, up, c * k];
    },
  });
}
// a flat stone whose top is at [x, y, z]
export function flatStone(m, at, r, seed, thick = .22) {
  turn(m, [[.01, -thick, 0], [r * .8, -thick, 0], [r * 1.02, -thick * .5, 0], [r, -.035, 0], [r * .90, -.004, 0], [r * .5, .004, 0], [.01, 0, 0]], at, 20, {
    wear: .25, ds: .16, tilt: ([a, y, c]) => { const w = Math.atan2(c, a), k = 1 + .16 * Math.sin(w * 2 + seed) + .10 * Math.sin(w * 3 + seed * 2.3) + .05 * Math.sin(w * 7 + seed); return [a * k, y + .02 * noise(a * 3 + seed, c * 3), c * k]; },
  });
}
// a pebble: a squashed ball with few corners, uneven through the way it is turned
export function makePebble(rows, sides) {
  const m = new Mesh();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
    const a = j / rows * Math.PI, b = i / sides * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b), r = 1 + .16 * noise(x * 1.7, y * 1.7, z * 1.7);
    m.p.push(x * r, y * r * .62, z * r * .8);
    m.n.push(x, y, z);
    m.uv.push(0, 0);
    m.k.push(0);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const q = j * (sides + 1) + i, r = q + sides + 1; m.i.push(q, q + 1, r, q + 1, r + 1, r); }
  return m;
}

// ---------- the temple ----------
const SZ = -5.75, SH = 2.75, WALL = 4.75, TOP = 11.9;                     // sanctum centre, half-width, wall top, tower top
const towerScale = y => { const t = clamp((y - WALL) / (TOP - WALL)); return 1 - .13 * t - .47 * Math.pow(t, 2.4); };
function pillar(m, x, z, h = 2.75, cut = 9, y0 = PLATFORM) {
  const P = [[.30, 0, 4], [.30, .15, 4], [.255, .19, 4], [.255, .62, 4, 4], [.215, .66, 8], [.25, .69, 0], [.225, .85, 0, 1], [.20, .88, 8], [.195, 1.36, 8], [.225, 1.38, 0], [.225, 1.48, 0, 2], [.185, 1.51, 16], [.18, 1.98, 16], [.20, 2.0, 0], [.235, 2.14, 0, 1], [.27, 2.20, 0], [.275, 2.28, 0], [.20, 2.38, 0], [.21, 2.42, 4], [.31, 2.46, 4], [.31, 2.60, 4, 3], [.27, 2.62, 4]].map(p => [p[0], p[1] * h / 2.75, p[2], p[3]]);
  const Q = P.filter(p => p[1] < cut); if (Q.length < P.length) { const l = Q[Q.length - 1]; Q.push([l[0], cut, l[2]], [l[0] * .55, cut + .06, 0], [.001, cut + .03, 0]); }
  turn(m, Q, [x, y0, z], 28, { wear: .5 });
  if (cut > h) for (const [hx, hz] of [[.62, .15], [.15, .62]]) box(m, [x, y0 + h - .065, z], [hx, .085, hz], [0, 0, 0], { row: 2, wear: .7, ds: .14 });
}
function buildTemple(m, R) {
  // platform with its mouldings
  const pl = rect(4.6, 6.45), cz = -3.05;
  loft(m, pl, [[.34, -.25], [.34, .12], [.27, .16], [.27, .30, 1, 1], [.17, .34], [.12, .36], [.12, .40], [.12, .74, 1, 4], [.20, .77], [.24, .86, 1, 2], [.12, .90], [.10, .93], [.22, .97], [.24, 1.13, 1, 3], [.18, PLATFORM]], 0, cz, .2, e => !(e.n[1] > .5) || true);
  m.patch(30, 40, (u, v) => worn(lerp(-4.78, 4.78, u), PLATFORM - .012 * Math.abs(noise(u * 20, v * 20)), lerp(cz + 6.63, cz - 6.63, v), .8), (u, v) => [u * 9.4 / .62, v * 13 / .62], 6, false);
  // steps, hollowed by feet
  for (let i = 0; i < 6; i++) { const y = PLATFORM - (i + 1) * .19 + .04, z = 3.68 + i * .33; m.xf = q => Math.abs(q[0]) < 1.2 && q[1] > y + .05 ? [q[0], q[1] - .035 * Math.cos(q[0] / 1.25 * 1.57) * (1 + .5 * noise(q[0] * 3, i)), q[2]] : q; box(m, [0, y - .13, z], [1.32, .225, .24], [.012 * noise(i, 3), 0, .010 * noise(i, 7)], { ds: .16, seed: i * 3.1, tile: .8 }); } m.xf = null;
  for (const s of [-1, 1]) { // curling stair walls
    const top = t => lerp(1.52, .42, smooth(0, .95, t)) + .16 * Math.exp(-(((t - .9) / .09) ** 2)), X = s * 1.55, W = .19;
    const side = (x, fl) => m.patch(14, 5, (t, v) => worn(X + x, lerp(-.15, top(t), v), lerp(3.35, 5.62, t), .8), (t, v) => [t * 5, v * 3], 0, fl);
    side(W, true); side(-W, false); m.patch(14, 2, (t, v) => worn(X + lerp(-W, W, v), top(t) + .03 * Math.sin(v * Math.PI), lerp(3.35, 5.62, t), .8), (t, v) => [t * 6, v], 0, false); m.patch(2, 4, (t, v) => worn(X + lerp(-W, W, t), lerp(-.15, top(1), v), 5.62, .8), (t, v) => [t, v], 0, false);
  }
  // hall of pillars; the front right corner has fallen
  const bite = [[4.1, 5.15, 3.4, 2.15, [.6, 4.0, .2]], [2.5, 6.25, 2.6, 1.05, [.6, 4.6, .2]]];
  for (const z of [2.35, .15]) for (const x of [-2.9, -1.12, 1.12, 2.9]) { const cut = x > 2 && z > 2 ? .98 : 9; pillar(m, x, z, 2.75, cut); }
  for (const x of [-2.9, 2.9]) pillar(m, x, -2.05, 2.75, 9);
  m.bites = bite; const by = PLATFORM + 2.75;
  for (const z of [2.35, .15, -2.05]) box(m, [0, by + .17, z], [3.35, .18, .20], [0, 0, 0], { row: 5, ds: .2 });
  for (const x of [-2.9, -1.12, 1.12, 2.9]) for (const [z, h] of [[1.25, .9], [-.95, .9]]) box(m, [x, by + .17, z], [.19, .17, h], [0, 0, 0], { row: 5, ds: .22 });
  m.patch(16, 14, (u, v) => worn(lerp(-3.4, 3.4, u), by + .35, lerp(2.75, -2.5, v)), (u, v) => [u * 6.8 / .8, v * 5.2 / .8], 6, true);
  const hz = .1; loft(m, rect(3.35, 2.55), [[-.1, by + .34], [.62, by + .16], [.66, by + .22], [.64, by + .27, 1, 2], [.12, by + .56, 1, 0], [.05, by + .60], [.12, by + .64], [.12, by + .86, 1, 3], [.02, by + .90], [-.35, by + .98], [-.42, by + 1.02], [-.34, by + 1.06], [-.32, by + 1.26, 1, 1], [-.42, by + 1.30], [-.80, by + 1.38], [-.88, by + 1.42], [-.80, by + 1.46], [-.78, by + 1.64, 1, 3], [-.88, by + 1.68], [-1.35, by + 1.80], [-1.35, by + 1.98, 1, 2], [-1.5, by + 2.02], [-2.52, by + 2.16]], 0, hz, .24);
  m.bites = [];
  turn(m, [[.62, 0, 0], [.55, .12, 0], [.40, .16, 0], [.36, .26, 0, 1], ...smoothProfile(t => .22 + .44 * Math.sin(Math.PI * clamp(t * .94 + .03)) ** .6, 6, .28, .60), [.2, .64, 0], [.02, .78, 0]], [-.05, by + 2.05, hz], 36, { rib: .10, ribs: 18 });
  // sanctum walls, with a doorway left open in the middle of the front
  const pr = ratha(SH), dw = .74, lintel = PLATFORM + 2.25, mid = pr.findIndex(e => e.n[1] > .5 && Math.abs(e.a[0] + e.b[0]) < .01);
  const full = pr, e0 = pr[mid], L = { ...e0, b: [-dw, e0.a[1]], mb: [0, 1], l: Math.abs(e0.a[0]) - dw }, Rr = { ...e0, a: [dw, e0.a[1]], ma: [0, 1], l: Math.abs(e0.a[0]) - dw, u: e0.u + e0.l / 2 + dw }, open = [...pr.slice(0, mid), L, Rr, ...pr.slice(mid + 1)];
  m.bites = [[2.9, 3.2, -8.9, 1.3, [0, 3, SZ]]];
  loft(m, open, [[.26, PLATFORM - .02], [.26, PLATFORM + .12], [.20, PLATFORM + .15], [.21, PLATFORM + .33, 1, 1], [.10, PLATFORM + .37], [.06, PLATFORM + .40], [.12, PLATFORM + .43], [.12, PLATFORM + .55, 1, 2], [.02, PLATFORM + .58], [0, PLATFORM + 1.30, 1, 7], [.07, PLATFORM + 1.33], [.07, PLATFORM + 1.47, 1, 5], [0, PLATFORM + 1.5], [0, lintel, 1, 7]], 0, SZ, .24);
  loft(m, full, [[0, lintel], [0, lintel + .30, 1, 4], [.10, lintel + .34], [.12, lintel + .48, 1, 3], [.02, lintel + .52], [.02, lintel + .66, 1, 2], [.22, lintel + .74], [.26, lintel + .86, 1, 1], [.10, lintel + .92], [.02, WALL - .32], [.16, WALL - .26], [.18, WALL - .08, 1, 3], [.02, WALL]], 0, SZ, .24);
  // tower: thirteen shrinking storeys following one curve
  m.bites = [[2.75, 11.0, -4.2, 1.75, [-.2, 9.6, SZ]], [-2.75, 7.2, -2.9, .85, [0, 6.8, SZ]]]; const prof = [[.02, WALL, 1]]; let y = WALL; const nL = 13; let hsum = 0; const hs = Array.from({ length: nL }, (_, i) => { const h = 1 - .035 * i; hsum += h; return h; });
  hs.forEach((q, i) => { const H = q / hsum * (TOP - WALL), s = v => towerScale(y + v * H); prof.push([.02, y + .05 * H, s(.05)], [.02, y + .52 * H, s(.52), i % 3 == 2 ? 4 : 3], [-.06, y + .56 * H, s(.56)], [-.06, y + .64 * H, s(.64)], [.05, y + .68 * H, s(.68)], [.065, y + .90 * H, s(.9), i % 2 ? 2 : 1], [-.03, y + .95 * H, s(.95)], [-.03, y + H, s(1)]); y += H; });
  loft(m, full, prof, 0, SZ, .24); const ts = towerScale(TOP), tr = SH * ts; loft(m, full, [[-.03, TOP, ts], [-.5, TOP + .10, ts * .7], [-.6, TOP + .12, ts * .2]], 0, SZ, .3);
  m.bites = []; const a = .10, tilt = q => [q[0] * Math.cos(a) - q[1] * Math.sin(a), q[0] * Math.sin(a) + q[1] * Math.cos(a), q[2]];
  turn(m, [[.78, 0, 0], [.74, .34, 0], ...smoothProfile(t => .9 + .55 * Math.sin(Math.PI * clamp(t * .92 + .04)) ** .7, 8, .34, .98), [.55, 1.06, 0], [.50, 1.16, 0], [.05, 1.30, 0]], [-.05, TOP + .02, SZ], 56, { rib: .10, ribs: 28, tilt });
  // great horseshoe window on the tower's face
  const fz = SZ + (SH + .32) * towerScale(7.4) + .02, disc = [[1.02, -.35, 0], [1.02, .10, 0], [.98, .15, 0], [.80, .17, 0, 1], [.76, .06, 0], [.70, .06, 0], [.66, .12, 0], [.50, .13, 0, 2], [.46, .02, 0], [.30, .02, 0], [.26, .10, 0], [.16, .17, 0], [.02, .19, 0]];
  turn(m, disc, [0, 7.35, fz], 36, { tilt: q => [q[0], -q[2] * 1.08, q[1]] }); box(m, [0, 6.32, fz - .05], [1.15, .11, .22], [0, 0, 0], { row: 1 }); box(m, [0, 8.62, fz - .16], [.16, .22, .16], [0, 0, .78], { row: 0 });
  // doorway: three nested frames, a threshold, and the dark room behind
  const dz = SZ + SH + .32; [[.66, 0, 5, .09], [.80, .07, 4, .085], [.955, .13, 2, .07]].forEach(([x, d, row, w]) => { for (const s of [-1, 1]) box(m, [s * x, PLATFORM + 1.08, dz + d - .02], [w, 1.08, .10], [0, 0, 0], { row, vert: true, wear: .5, ds: .18 }); box(m, [0, PLATFORM + 2.16 + w + (x - .66) * .9, dz + d - .02], [x + w, w, .10], [0, 0, 0], { row, wear: .5, ds: .18 }); });
  box(m, [0, PLATFORM + 2.32, dz + .16], [.13, .15, .08], [0, 0, 0], { row: 4, wear: .4 }); box(m, [0, PLATFORM + .05, dz + .12], [1.05, .07, .26], [0, 0, 0], { row: 0 }); turn(m, [[.34, 0, 0], [.32, .05, 0], [.02, .06, 0]], [0, PLATFORM + .01, dz + .62], 24, { wear: .4 });
  const rx = 1.45, rz = 1.5, rc = SZ + .55, wall = (f, uvx) => m.patch(8, 8, (u, v) => { const q = f(u); return worn(q[0], lerp(PLATFORM, PLATFORM + 2.7, v), q[1]); }, (u, v) => [u * uvx / .42, v * 6.4], 6, false);
  wall(u => [lerp(-rx, rx, u), rc - rz], 2.9); wall(u => [-rx, lerp(rc + rz + .7, rc - rz, u)], 3.6); wall(u => [rx, lerp(rc - rz, rc + rz + .7, u)], 3.6);
  turn(m, [[.62, 0, 0], [.62, .06, 0], [.58, .08, 0], [.40, .10, 0, 1], [.37, .05, 0], [.34, .05, 0], [.31, .09, 0], [.24, .10, 0, 2], [.21, .05, 0], [.17, .12, 0], [.02, .16, 0]], [0, PLATFORM + 1.42, rc - rz + .0], 40, { tilt: q => [q[0], -q[2], q[1]], wear: .4 }); box(m, [0, PLATFORM + .28, rc - rz + .42], [.72, .30, .34], [0, 0, 0], { row: 1, wear: .4 });
  m.patch(6, 6, (u, v) => [lerp(-rx - .1, rx + .1, u), PLATFORM + 2.62, lerp(rc + rz + .8, rc - rz - .1, v)], (u, v) => [u * 5, v * 5], 6, true); box(m, [0, PLATFORM + 2.66, dz - .16], [1.05, .46, .15], [0, 0, 0], { wear: .3 });
  // pedestal for the lamp
  turn(m, [[.40, 0, 4], [.40, .07, 4], [.33, .10, 4], [.33, .26, 4, 1], [.38, .29, 4], [.38, .35, 4], [.01, .36, 4]], [LAMP[0], PLATFORM, LAMP[2]], 28, { wear: .4 });
}
// surface of the temple as seen from the sanctum's axis: lets roots crawl over it
function skin(phi, y) {
  const c = Math.cos(phi), s = Math.sin(phi), ray = (hx, hz) => 1 / Math.max(Math.abs(c) / hx, Math.abs(s) / hz);
  const sq = h => { let r = ray(h, h); const t = Math.min(Math.abs(c), Math.abs(s)) / Math.max(Math.abs(c), Math.abs(s)); if (t < .62) r += .15; if (t < .30) r += .15; return r; };
  if (y > WALL) return sq(SH * towerScale(y)) + .03; if (y > PLATFORM + .05) return sq(SH) + .10; return Math.min(4.95 / Math.max(Math.abs(c), 1e-3), 3.95 / Math.max(-s, 1e-3), s > 0 ? 99 : 99);
}
function buildRoots(m, R) {
  const grow = (phi, y, r, drift) => {
    const pts = []; let ph = phi, yy = y, side = 0, plat = 0; const w = R() * 9;
    for (let k = 0; k < 150 && yy > -.3; k++) {
      ph += drift * .02 + .055 * noise(yy * .9 + w, w) + .02 * noise(yy * 3 + w, 4); const rad = skin(ph, yy) + r * .55, x = Math.cos(ph) * rad, z = SZ + Math.sin(ph) * rad; if (z > SZ + SH + .1 && Math.abs(x) < 1.25 && yy < WALL) return;
      const prev = pts[pts.length - 1]; if (prev) { const d = Math.hypot(x - prev[0], z - prev[2]); if (d > .35) { const n = Math.ceil(d / .3); for (let q = 1; q < n; q++) { const t = q / n; pts.push([lerp(prev[0], x, t), prev[1] + (yy - prev[1]) * t * t + (yy < WALL - .5 ? r * .3 : .0), lerp(prev[2], z, t), r * (.95 + .2 * noise(k, q, w))]); } } }
      pts.push([x, yy, z, r * (1 + .35 * noise(yy * 1.7, w) + .5 * smooth(1.2, .0, yy))]); yy -= .13 + .05 * R(); r *= .9965;
    }
    if (pts.length > 4) { const e = pts[pts.length - 1], d = Math.hypot(e[0], e[2] - SZ); for (let k = 1; k < 5; k++) pts.push([e[0] + e[0] / d * k * .28, groundH(e[0], e[2]) + .05 - k * .05, e[2] + (e[2] - SZ) / d * k * .28 + .1 * noise(k, w), r * (1 - k * .16)]); tube(m, pts, 8, 1); }
  };
  for (let i = 0; i < 15; i++) grow(2.25 + .75 * (R() - .5) * 2, 8.9 - R() * 1.2, .055 + .10 * R() * R() + (i < 4 ? .07 : 0), (R() - .5) * 1.2);
  for (let i = 0; i < 7; i++) grow(1.15 + .5 * R(), 8.3 + .6 * R(), .04 + .05 * R(), (R() - .7) * 1.6);
  for (let i = 0; i < 6; i++) grow(3.3 + .5 * R(), 8.7, .05 + .06 * R(), .8 * R());
  // a few that fell across the hall roof and hang before the pillars
  for (let i = 0; i < 9; i++) { const x0 = -3.75 + 2.1 * R(), pts = [], z0 = 2.2 + 1.1 * R(), r = .018 + .022 * R(); for (let k = 0; k < 16; k++) { const t = k / 15; pts.push([x0 + .25 * noise(k * .3, i), lerp(4.35, 1.2 + 1.9 * R() * 0 + i % 3 * .7, t), 3.32 + .1 * noise(k * .4, i, 3), r * (1 - .6 * t)]); } tube(m, pts, 5, 1); }
}
function buildRubble(m, R) {
  // path stones, sunk and tilted
  for (let z = 25; z > 5.9; z -= .78 + .1 * R()) for (let s = -1; s <= 1; s++) { if (R() < .16 || (s && R() < .22)) continue; const x = pathX(z) + s * .84 + .14 * (R() - .5), hx = .33 + .09 * R(); box(m, [x, groundH(x, z) - .035 + .03 * R(), z + .2 * (R() - .5)], [hx, .10, .31 + .06 * R()], [.07 * (R() - .5), .3 * (R() - .5), .07 * (R() - .5)], { ds: .17, seed: z * 3 + s, round: .035, tile: .9, rough: .25 }); }
  // fallen blocks
  const fall = [[3.9, 4.4], [4.6, 5.2], [5.3, 4.1], [3.4, 5.6], [4.4, 6.3], [6.1, 5.3], [5.4, 2.4], [5.6, .6], [2.9, 6.6], [5.9, 6.9], [-5.3, 4.2], [-5.8, 1.6], [-4.5, 5.0], [-6.2, -3.0], [6.0, -3.5], [3.2, 8.4], [-3.1, 7.4]];
  fall.forEach(([x, z], i) => { const h = [.16 + .24 * R(), .12 + .14 * R(), .14 + .2 * R()]; x += R() * .4; box(m, [x, groundH(x, z) + h[1] * .55, z], h, [.5 * (R() - .5), R() * 6, .6 * (R() - .5)], { ds: .11, seed: i * 7.7, row: i % 3 == 0 ? 4 : i % 5 == 1 ? 3 : 0, round: .03, rough: .3 }); });
  for (let i = 0; i < 46; i++) { const a = R(), x = a < .7 ? 3 + 3.6 * R() : -4.8 - 1.6 * R(), z = a < .7 ? 2 + 6 * R() : -4 + 9 * R(), s = .04 + .09 * R() * R(); box(m, [x, groundH(x, z) + s * .5, z], [s * 1.3, s, s * 1.1], [R() * 6, R() * 6, R() * 6], { ds: .09, seed: i, round: .02, rough: .5 }); }
  // broken pillar lying in the leaves, and the crown stone that rolled down
  const lie = (th, rz, off) => q => { let x = q[0], y = q[1] - off, z = q[2]; const a = x * Math.cos(rz) - y * Math.sin(rz), b = x * Math.sin(rz) + y * Math.cos(rz); return [a * Math.cos(th) + z * Math.sin(th), b, -a * Math.sin(th) + z * Math.cos(th)]; };
  turn(m, [[.02, .97, 0], [.12, .98, 0], [.20, 1.0, 8], [.195, 1.36, 8], [.225, 1.38, 0], [.225, 1.48, 0, 2], [.185, 1.51, 16], [.18, 1.98, 16], [.20, 2.0, 0], [.235, 2.14, 0, 1], [.27, 2.20, 0], [.275, 2.28, 0], [.20, 2.38, 0], [.21, 2.42, 4], [.31, 2.46, 4], [.31, 2.60, 4, 3], [.02, 2.62, 4]], [2.55, groundH(2.55, 7.3) + .20, 7.3], 28, { tilt: lie(.55, 1.50, 1.8), wear: .5 });
  turn(m, [[.02, -.02, 0], [.42, .0, 0], [.55, .05, 0], ...smoothProfile(t => .55 + .28 * Math.sin(Math.PI * clamp(t * .92 + .04)) ** .7, 7, .07, .42), [.4, .46, 0], [.24, .48, 0], [.20, .40, 0], [.01, .38, 0]], [-2.55, groundH(-2.55, 10.2) + .34, 10.2], 48, { rib: .11, ribs: 24, tilt: lie(.6, .95, .2), wear: .5 });
  // stone lamp posts beside the path
  POSTS.forEach(([x, z], i) => { const g = groundH(x, z) - .08, a = .05 * noise(i, 2) * 2, t = q => [q[0] - q[1] * a, q[1], q[2] + q[1] * a * .6]; turn(m, [[.27, 0, 4], [.27, .16, 4], [.20, .20, 4], [.19, .56, 4, 7], [.15, .60, 8], [.14, .86, 8], [.19, .90, 0], [.21, .98, 0, 1], [.24, 1.02, 0], [.24, 1.09, 0], [.17, 1.10, 0], [.13, 1.055, 0], [.01, 1.05, 0]], [x, g, z], 24, { tilt: t, wear: .5 }); });
}
export const POSTS = [[-1.95, 7.0], [1.95, 6.6], [-1.5, 12.0], [2.55, 12.4], [.1, 17.2], [3.6, 17.0]].map(([x, z]) => [x, z]);
export const postFlame = ([x, z]) => [x, groundH(x, z) + 1.06, z];

// ---------- brass lamp ----------
export function buildLamp() {
  const m = new Mesh(), P = [[.001, 0], [.21, 0], [.215, .012], [.20, .03], [.155, .05], [.10, .075], [.06, .11], [.035, .16], [.03, .20], [.045, .215], [.05, .23], [.045, .245], [.028, .26], [.024, .40], [.022, .52], [.034, .535], [.042, .555], [.034, .575], [.022, .59], [.019, .80], [.030, .815], [.036, .83], [.030, .845], [.022, .86], [.026, .885], [.07, .91], [.145, .93], [.168, .95], [.172, .965], [.166, .968], [.150, .955], [.06, .945], [.024, .95], [.018, .98], [.03, 1.0], [.038, 1.03], [.03, 1.06], [.014, 1.09], [.010, 1.13], [.001, 1.17]];
  turn(m, P.map(p => [p[0], p[1], 0, 0]), [LAMP[0], PLATFORM + .35, LAMP[2]], 40, { wear: 0, nv: 2 }); return m;
}
export const WICKS = Array.from({ length: 5 }, (_, i) => { const a = Math.PI / 2 + i / 5 * Math.PI * 2; return [LAMP[0] + Math.cos(a) * .155, PLATFORM + .35 + .972, LAMP[2] + Math.sin(a) * .155]; });

// ---------- leaves ----------
// Where each plant sits in the picture leaves.webp: left, bottom, right, top, from 0 to 1. "npm run textures" puts them there.
export const LEAF_EDGE = .0015; // a little less than the whole cell, or a neighbour shows at the edge
const cell = (x, y, w, h) => [x / 4 + LEAF_EDGE, 1 - (y + h) / 4 + LEAF_EDGE, (x + w) / 4 - LEAF_EDGE, 1 - y / 4 - LEAF_EDGE];
export const LEAVES = {
  sal: [cell(0, 0, 1, 1), cell(1, 0, 1, 1)], peepal: [cell(2, 0, 1, 1), cell(3, 0, 1, 1)],     // leafy twigs of four trees
  jamun: [cell(0, 1, 1, 1), cell(1, 1, 1, 1)], small: [cell(2, 1, 1, 1), cell(3, 1, 1, 1)],
  fern: [cell(0, 2, 1, 2), cell(1, 2, 1, 2)],                                                  // two fronds
  broad: [cell(2, 2, 1, 1), cell(3, 2, 1, 1), cell(2, 3, 1, 1), cell(3, 3, 1, 1)],             // four single big leaves
};

// ---------- trees ----------
// A flat piece with a picture of leaves on it, from `o` along `dir`. `at` is its place in LEAVES. The list k says how far
// along the branch a corner is, for the wind; the list o holds how much open sky it sees, and one throw of dice for the whole piece.
export function card(m, o, dir, up, len, wid, [left, bottom, right, top], bend, cn, seg = 2, look = null) {
  const b = m.count, s = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]], sl = Math.hypot(...s) || 1;
  for (let j = 0; j <= seg; j++) {
    const t = j / seg;
    for (let i = 0; i < 2; i++) {
      const x = i - .5;
      m.p.push(o[0] + dir[0] * len * t + s[0] / sl * wid * x, o[1] + dir[1] * len * t + s[1] / sl * wid * x - bend * len * t * t, o[2] + dir[2] * len * t + s[2] / sl * wid * x);
      m.n.push(...cn);
      m.uv.push(i ? right : left, bottom + t * (top - bottom));
      m.k.push(t);
      if (look) (m.o ??= []).push(look.foot + (look.tip - look.foot) * t, look.dice);
    }
  }
  for (let j = 0; j < seg; j++) { const q = b + j * 2; m.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
}

// How much open sky a point inside a crown sees, from 0 to 1. The leaves are counted in boxes of one metre; then a few rays go up through them.
function openSky(cards) {
  const boxes = new Map(), box = (x, y, z) => (Math.floor(x) + 64) * 65536 + (Math.floor(y) + 64) * 256 + Math.floor(z) + 64;
  for (const { at, dir, size } of cards) { const k = box(at[0] + dir[0] * size * .5, at[1] + dir[1] * size * .5, at[2] + dir[2] * size * .5); boxes.set(k, (boxes.get(k) ?? 0) + size * size * .5); }
  const rays = [[0, 1, 0], ...Array.from({ length: 6 }, (_, i) => [.77 * Math.cos(i * 1.047), .64, .77 * Math.sin(i * 1.047)])];
  return (x, y, z) => {
    let open = 0;
    for (const [dx, dy, dz] of rays) {
      let leaves = 0;
      for (let t = .8; t < 7; t += .9) leaves += boxes.get(box(x + dx * t, y + dy * t, z + dz * t)) ?? 0;
      open += Math.exp(-leaves * .42);
    }
    return open / rays.length;
  };
}

// o: see TREES. lite: the same tree with fewer sides, no twigs and half the leaves (each larger), for the distance
export function makeTree(seed, o, lite = false) {
  const R = rng(seed), wood = new Mesh(), leaf = new Mesh(), heart = [0, o.h * .8, 0], cards = [];
  // the bark picture goes around thin branches once and around the trunk more often, and is never stretched
  const bark = r => { const times = Math.max(1, Math.round(o.tile * r / o.r)); return [times / o.tile, times / (2 * Math.PI * r * .75)]; };
  // level 0 is the trunk, 1 a limb, 2 a twig
  const branch = (from, towards, len, r, level) => {
    const n = [16, 7, 4][level], pts = [], kids = [], w = R() * 50;
    let q = [...from], v = [...towards];
    for (let k = 0; k <= n; k++) {
      const t = k / n, thick = r * lerp(1, level === 0 ? .42 : .25, t), y = q[1];
      pts.push([...q, level === 0
        ? h => { const foot = o.buttress * Math.exp(-y / 1.1) * Math.max(0, Math.cos(h * 5 + w) * .7 + Math.cos(h * 3 + w * 2) * .5); return thick * (1 + foot + .5 * Math.exp(-y / .5) + .13 * noise(Math.cos(h) * 1.4 + w, Math.sin(h) * 1.4, y * .6) + .05 * Math.cos(h * 7 + w + y * .3)); }
        : thick]);
      if (level === 0 ? t > o.bare : t > .25) kids.push([[...q], [...v], t, thick]);
      const wander = (level === 0 ? o.lean : .34) * .6;
      v[0] += wander * noise(k * .5, w);
      v[2] += wander * noise(k * .5, w, 9);
      v[1] += level === 0 ? .1 : level === 1 ? .10 : -.02;
      const l = Math.hypot(...v);
      v = v.map(a => a / l);
      q = q.map((a, i) => a + v[i] * len / n);
    }
    if (!lite) tube(wood, pts, level === 0 ? o.sides : level === 1 ? 6 : 4, 1, bark(r));
    else if (level < 2) tube(wood, pts.filter((_, i) => i % 2 === 0 || (level === 0 && i < 4) || i === pts.length - 1), level === 0 ? Math.max(5, Math.round(o.sides * .6)) : 3, 1, bark(r));
    if (level < 2) {
      const many = level === 0 ? o.limbs : o.twigs;
      for (let i = 0; i < many; i++) {
        const f = level === 0 ? i / many + R() / many : R(), kid = kids[Math.min(kids.length - 1, Math.floor(f * kids.length))];
        if (!kid) continue;
        const a = i * 2.4 + R() * .8, e = level === 0 ? lerp(...o.rise ?? [.15, .95], f) : (o.rise ? -.12 + .3 * R() : -.1 + .8 * R());
        let d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
        if (level) d = d.map((x, k) => x * .8 + kid[1][k] * .7);
        const l = Math.hypot(...d);
        branch(kid[0], d.map(x => x / l), level === 0 ? o.reach * lerp(1, o.top ?? .55, f) * (.75 + .5 * R()) : len * (.35 + .25 * R()), kid[3] * (level === 0 ? .5 : .55), level + 1);
      }
    }
    if (level < 2 && !(level === 1 && o.twigs < 3)) return;
    for (let i = 0; i < o.cards; i++) {
      const at = pts[1 + Math.floor(R() * (pts.length - 1))].slice(0, 3), a = R() * 6.28, e = -.35 + 1.1 * R(), dir = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      const one = { at, dir, up: [(R() - .5) * 2.4, .25 + R(), (R() - .5) * 2.4], size: o.card * (.7 + .6 * R()) * (lite ? 1.36 : 1), sag: .25 + .2 * R(), dice: R(), which: R() * o.leaves.length | 0, turned: R() < .5 };
      if (!lite || i % 2 === 0) cards.push(one);
    }
  };
  branch([0, -.35, 0], [0, 1, 0], o.h, o.r, 0);

  const sky = openSky(cards);
  for (const { at, dir, up, size, sag, dice, which, turned } of cards) {
    // Leaves are turned mostly outwards from the heart of the crown, so that the whole crown looks round, but every piece a little its own way.
    let n = [at[0] - heart[0] + dir[0], (at[1] - heart[1]) * 1.2 + 1.2, at[2] - heart[2] + dir[2]];
    const l = Math.hypot(...n) || 1, u = Math.hypot(...up), own = up[1] * n[1] + up[0] * n[0] + up[2] * n[2] < 0 ? -.45 : .45;
    n = n.map((x, i) => x / l + own * up[i] / u);
    const s = Math.hypot(...n), [left, bottom, right, top] = o.leaves[which], end = at.map((x, i) => x + dir[i] * size * .8);
    card(leaf, at, dir, up, size, size, turned ? [right, bottom, left, top] : [left, bottom, right, top], sag, n.map(x => x / s), lite ? 1 : 2, { foot: sky(...at), tip: sky(end[0], end[1] - sag * size * .6, end[2]), dice });
  }
  // wood inside the crown is in the shade too; below the crown it is not
  for (let i = 0; i < wood.count; i++) wood.k[i] = lerp(1, sky(wood.p[i * 3], wood.p[i * 3 + 1], wood.p[i * 3 + 2]), smooth(o.h * o.bare * .7, o.h * (o.bare + .12), wood.p[i * 3 + 1]));
  return { wood, leaf };
}
// h, r: height and thickness of the trunk    tile: how often the bark goes around it    bare: share of the trunk without limbs
// limbs, twigs, cards: how many of each on the one before    reach: length of the limbs    card: size of a leafy piece, all in metres
// rise: how steeply the limbs climb, in radians, from the lowest to the highest; top: how long the highest are, as a share of `reach`
// sal, the giant of these forests; jamun; young trees; and the peepal that grows out of old temples
export const TREES = [
  { h: 21, r: .62, tile: 2, bare: .50, limbs: 12, twigs: 8, reach: 6.5, cards: 4, card: 1.60, leaves: LEAVES.sal, buttress: 1.0, lean: .06, sides: 22 },
  { h: 15, r: .33, tile: 2, bare: .34, limbs: 12, twigs: 7, reach: 4.6, cards: 3, card: 1.40, leaves: LEAVES.jamun, buttress: .55, lean: .16, sides: 14 },
  { h: 5.2, r: .055, tile: 1, bare: .25, limbs: 10, twigs: 3, reach: 1.5, cards: 3, card: .70, leaves: LEAVES.small, buttress: .2, lean: .22, sides: 6 },
  { h: 4.6, r: .20, tile: 1, bare: .18, limbs: 9, twigs: 6, reach: 3.4, cards: 5, card: .94, leaves: LEAVES.peepal, buttress: .2, lean: .35, sides: 10 },
];

// ---------- small plants (one clump each, copied many times) ----------
export function makeFern(seed, lite) {
  const R = rng(seed), m = new Mesh(), [left, bottom, right, top] = LEAVES.fern[seed % 2], fronds = 11, rows = lite ? 3 : 5, C = lite ? 2 : 3;
  for (let i = 0; i < fronds; i++) {
    const a = i / fronds * 6.28 + R() * .5, L = .62 + .38 * R(), W = (.165 * L + .044) * (lite ? 1.25 : 1), e = .95 + .35 * R(), b = m.count, cos = Math.cos(a), sin = Math.sin(a);
    if (lite && i % 3 === 1) continue;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, r = L * t * (.45 + .5 * t), y = L * (t * 1.15 - t * t * (.75 + .35 * (1.3 - e)));
      for (let k = 0; k < C; k++) {
        const s = lite ? k * 2 : k, x = (s - 1) * W;
        m.p.push(cos * r - sin * x, y - (s === 1 ? 0 : .18 * W), sin * r + cos * x);
        m.n.push(cos * (.25 + .5 * t) - sin * (s - 1) * .3, .9, sin * (.25 + .5 * t) + cos * (s - 1) * .3);
        m.uv.push(left + s / 2 * (right - left), bottom + t * (top - bottom));
        m.k.push(t);
      }
    }
    for (let j = 0; j < rows; j++) for (let s = 0; s < C - 1; s++) { const q = b + j * C + s; m.i.push(q, q + 1, q + C, q + 1, q + C + 1, q + C); }
  }
  return m;
}
export function makeBroad(seed, lite) {
  const R = rng(seed), m = new Mesh(), [left, bottom, right, top] = LEAVES.broad[seed % 4], rows = lite ? 2 : 4, C = lite ? 2 : 3;
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + R(), L = .34 + .30 * R(), stem = .18 + .42 * R(), cos = Math.cos(a), sin = Math.sin(a), bx = cos * stem * .55, bz = sin * stem * .55, by = stem * .9, b0 = m.count;
    if (!lite) tube(m, [[0, 0, 0, .008], [bx * .5, by * .65, bz * .5, .007], [bx, by, bz, .005]], 3);
    for (let q = b0 * 2; q < m.uv.length; q += 2) { m.uv[q] = (left + right) / 2; m.uv[q + 1] = bottom + .3 * (top - bottom); } // stems take their colour from the middle of the leaf
    const b = m.count;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, r = L * t, y = by + L * (.38 * t - .75 * t * t);
      for (let k = 0; k < C; k++) {
        const s = lite ? k * 2 : k, x = (s - 1) * L * .5;
        m.p.push(bx + cos * r - sin * x, y + Math.abs(s - 1) * .09 * L, bz + sin * r + cos * x);
        m.n.push(cos * (t - .2) * .8 + sin * (s - 1) * .25, .9, sin * (t - .2) * .8 - cos * (s - 1) * .25);
        m.uv.push(left + s / 2 * (right - left), bottom + t * (top - bottom));
        m.k.push(.4 + .6 * t);
      }
    }
    for (let j = 0; j < rows; j++) for (let s = 0; s < C - 1; s++) { const q = b + j * C + s; m.i.push(q, q + 1, q + C, q + 1, q + C + 1, q + C); }
  }
  return m;
}
// a tuft of photographed grass: a few upright cards that cross each other; grass.webp holds four different tufts
export function makeTuft(seed, lite) {
  const R = rng(seed), m = new Mesh(), cards = lite ? 2 : 3, rows = lite ? 1 : 2;
  for (let c = 0; c < cards; c++) {
    const a = c / cards * Math.PI + .5 * R(), cos = Math.cos(a), sin = Math.sin(a), wide = .23 + .07 * R(), high = .20 + .07 * R(), lean = .10 * (R() - .5), side = .06 * (R() - .5), cell = R() * 4 | 0, b = m.count;
    for (let j = 0; j <= rows; j++) for (const s of [-1, 1]) {
      const t = j / rows, off = side + lean * t * t;
      m.p.push(cos * wide * s - sin * off, high * t - .012, sin * wide * s + cos * off);
      m.n.push(-sin * .25, .95, cos * .25);
      m.uv.push((cell % 2 + .5 + s * .49) / 2, (cell < 2 ? .5 : 0) + .004 + t * .490);
      m.k.push(t);
    }
    for (let j = 0; j < rows; j++) { const q = b + j * 2; m.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  return m;
}
// one single leaf, lying flat, a little curled
export function makeLeaflet() {
  const m = new Mesh(), [left, bottom, right, top] = LEAVES.broad[2];
  for (let j = 0; j <= 2; j++) for (let s = 0; s < 3; s++) {
    const t = j / 2;
    m.p.push((s - 1) * .5, .16 * Math.abs(s - 1) + .44 * (t - .5) * (t - .5), t - .5);
    m.n.push((s - 1) * -.35, .93, 0);
    m.uv.push(left + s / 2 * (right - left), bottom + t * (top - bottom));
    m.k.push(0);
  }
  for (let j = 0; j < 2; j++) for (let s = 0; s < 2; s++) { const q = j * 3 + s; m.i.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
  return m;
}
export function makeCreeper(seed) {
  const R = rng(seed), m = new Mesh();
  for (let i = 0; i < 3; i++) {
    const a = -.5 + R() + (i - 1) * .8, L = .45 + .75 * R(), dir = [Math.sin(a) * .30, -1, .06 + .16 * R()], l = Math.hypot(...dir);
    card(m, [(R() - .5) * .5, .05, .03 + .05 * R()], dir.map(x => x / l), [0, .2, 1], L, L * .56, i % 2 ? LEAVES.peepal[seed % 2] : LEAVES.small[seed % 2], -.05, [.2 * (R() - .5), .45, .9]);
  }
  return m;
}

// ---------- the whole place ----------
export const GROUND = { x0: -32, z0: -34, size: 66, n: 176, bake: 384 };
export function buildWorld() {
  const R = rng(108), stone = new Mesh(); buildTemple(stone, R); const nTemple = stone.count; buildRubble(stone, R); const roots = new Mesh(); buildRoots(roots, R);
  // trees: keep the path, the clearing and the sun's way in clear
  const trees = [[], [], [], []], trunks = [], free = (x, z, d) => trunks.every(t => Math.hypot(t[0] - x, t[1] - z) > d + t[2]);
  const put = (k, x, z, s, a) => { trees[k].push([x, groundH(x, z) - .1, z, s, a, (R() - .5) * .06]); trunks.push([x, z, k == 0 ? 1.3 * s : k == 1 ? .6 * s : .2]); };
  put(0, -5.6, 13.2, 1.0, .4); put(0, 6.6, 10.6, .92, 2.2); put(1, -3.9, 18.4, .95, 1.1); put(0, 7.4, 19.0, 1.05, 4.0); put(1, 8.2, 1.5, 1.1, 2.0); put(0, -9.6, 3.0, 1.1, 5.0); put(1, 4.9, 15.0, .8, 3.0); put(0, -10.4, -6.6, 1.0, 1.0); put(0, 7.6, -9.8, 1.05, 2.5); put(0, -5.4, -17.5, 1.1, .3); put(1, 3.8, -14.5, 1.1, 1.7); put(1, -7.4, 6.4, .9, 5.1); put(0, .4, 28.6, 1.1, 1.9); put(1, -2.8, 27.0, 1.0, .7); put(1, 4.4, 26.9, 1.05, 3.9); put(0, -7.2, 26.5, 1.0, 2.2); put(0, 9.6, 26.2, 1.0, .2);
  const sx = -SUN[0], sz = -SUN[2], sl = Math.hypot(sx, sz), sunLane = (x, z, px, pz) => { const dx = px - x, dz = pz - z, t = (dx * sx + dz * sz) / sl; return t > 0 && t < 30 && Math.abs(dx * sz - dz * sx) / sl < 2.7; };
  for (let i = 0, t = 0; i < 74 && t < 4000; t++) {
    const x = -32 + 64 * R(), z = -31 + 60 * R(), d = Math.abs(x - pathX(z)), k = R() < .42 ? 0 : 1;
    if (templeDist(x, z) < 3.4 || (d < 3.6 && z > 0) || !free(x, z, k ? 1.7 : 2.6)) continue; if (sunLane(x, z, -2.5, -4) || sunLane(x, z, 0, 3.5) || sunLane(x, z, 1.2, 11.5)) continue; if (x < 3 && x > -9 && z > 3.5 && z < 23 && k && R() < .8) continue; put(k, x, z, .8 + .4 * R(), R() * 6.28); i++;
  }
  for (let i = 0, t = 0; i < 74 && t < 4000; t++) { const x = -22 + 44 * R(), z = -20 + 46 * R(), d = Math.abs(x - pathX(z)); if (templeDist(x, z) < 1.6 || (d < 2.6 && z > -1) || !free(x, z, .7)) continue; put(2, x, z, .6 + .7 * R(), R() * 6.28); i++; }
  trees[3].push([-1.95, 7.9, -4.7, .72, 1.0, .22], [1.2, 10.7, -5.4, .30, 3.0, -.1]);             // fig rooted in the tower
  // undergrowth
  const inst = { fern: [], broad: [], grass: [], leaf: [], creeper: [] };
  const scatter = (list, n, near, f) => { for (let i = 0, t = 0; i < n && t < n * 30; t++) { const r = near ? 13 : 24, x = -r + 2 * r * R(), z = near ? -3 + 29 * R() : -16 + 44 * R(), d = Math.abs(x - pathX(z)), td = templeDist(x, z), q = f(d, td, noise(x * .35, z * .35, n)); if (q <= 0 || R() > q) continue; list.push([x, groundH(x, z) - .02, z, q, R() * 6.28, R()]); i++; } };
  scatter(inst.fern, 560, false, (d, t, n) => t < .5 || d < 1.65 ? 0 : clamp(.25 + n * .9 + .5 * smooth(1.6, 3.2, d)) * (t < 2 ? .8 : 1));
  scatter(inst.broad, 330, false, (d, t, n) => t < .45 || d < 1.8 ? 0 : clamp(.15 - n));
  scatter(inst.grass, 2500, true, (d, t, n) => t < .15 ? 0 : clamp(.35 + n * .8) * (d < 1.35 ? .22 : 1) * smooth(9, 4, d));
  scatter(inst.leaf, 1300, true, (d, t, n) => t < .05 ? 0 : smooth(6, 2, d));
  for (let i = 0; i < 150; i++) { const x = -4.4 + 8.8 * R(), z = -2 + 5.2 * R(); if (rectDist(x, z, LAMP[0], LAMP[2], .5, .5) > .1) inst.leaf.push([x, PLATFORM + .012, z, 1, R() * 6.28, R()]); }
  // creepers hang from ledges: [x,y,z,scale,angle]
  const ledge = (n, x0, x1, y, z, a) => { for (let i = 0; i < n; i++) inst.creeper.push([lerp(x0, x1, R()), y + .1 * (R() - .5), z, .6 + .7 * R(), a + .3 * (R() - .5), R()]); };
  ledge(11, -4.0, .4, 4.13, 3.33, 0); ledge(12, -4.0, -4.0, 4.13, 0, -1.57); for (const c of inst.creeper.slice(-12)) c[2] = -2 + 5 * R(); ledge(9, -4.7, -1.8, 1.12, 3.68, 0); ledge(8, 1.9, 4.7, 1.12, 3.68, 0); ledge(8, -3.0, 1.0, 4.78, 2.85, 0);
  for (let i = 0; i < 46; i++) { const y = 5 + 6.4 * R(), ph = .5 + 2.6 * R(), r = skin(ph, y) + .02; inst.creeper.push([Math.cos(ph) * r, y, SZ + Math.sin(ph) * r, .5 + .6 * R(), Math.PI / 2 - Math.round(ph / 1.5708) * 1.5708, R()]); }
  // lianas slung between trees
  const liana = new Mesh(); [[-5.6, 9.5, 13.2, 6.6, 10.5, 10.6, 3.2], [-3.9, 8, 18.4, 4.9, 7.5, 15, 2.2], [-9.6, 9, 3, -5.6, 8, 13.2, 3.5], [6.6, 7.5, 10.6, 8.2, 8, 1.5, 3.4]].forEach((l, i) => { for (let j = 0; j < 2; j++) { const pts = []; for (let k = 0; k <= 22; k++) { const t = k / 22, s = 4 * t * (1 - t); pts.push([lerp(l[0], l[3], t) + .3 * noise(k * .3, i, j) + j * .3, lerp(l[1], l[4], t) - s * (l[6] + j * 1.1), lerp(l[2], l[5], t) + .3 * noise(k * .3, i + 9, j), .022 + .014 * j]); } tube(liana, pts, 5, 1); } });
  for (const [x, z] of [[-5.2, 12.6], [6.0, 10.2], [-3.7, 18.0], [-8.8, 3.3]]) for (let j = 0; j < 3; j++) { const a = R() * 6.28, pts = []; for (let k = 0; k <= 14; k++) { const t = k / 14; pts.push([x + Math.cos(a) * (1 + .3 * noise(k * .3, j, x)), lerp(11, .6 + 2 * R() * 0 + j * .9, t), z + Math.sin(a) * (1 + .3 * noise(k * .3, j, z)), .014]); } tube(liana, pts, 4, 1); }
  // grass tufts, thick along both sides of the path; their own dice, so that everything above stays where it was
  const T = rng(4711); inst.tuft = [];
  for (let i = 0, t = 0; i < 3600 && t < 60000; t++) {
    const x = -11 + 22 * T(), z = -2 + 27 * T(), d = Math.abs(x - pathX(z)), clump = noise(x * .55, z * .55, 77);
    const q = templeDist(x, z) < .25 ? 0 : clamp(.42 + clump * 1.1) * smooth(.55, 1.5, d) * smooth(10, 3.5, d);
    if (T() < q) { inst.tuft.push([x, groundH(x, z) - .015, z, q, T() * 6.28, T()]); i++; }
  }
  return { stone, roots, liana, lamp: buildLamp(), trees, trunks, inst, nTemple };
}
// The ground of any place, finer near its middle. G: a corner, the size, and the number of squares; height(x, z) is how high it is there.
export function makeGround(G, height) {
  const m = new Mesh(), n = G.n, w = t => { const c = t * 2 - 1; return .5 + .5 * Math.sign(c) * (.45 * Math.abs(c) + .55 * Math.abs(c) ** 2.2); };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = G.x0 + G.size * w(i / n), z = G.z0 + G.size * w(j / n), e = .08;
    const nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz);
    m.p.push(x, height(x, z), z);
    m.n.push(nx / l, 2 * e / l, nz / l);
    m.uv.push((x - G.x0) / G.size, (z - G.z0) / G.size);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, r = q + n + 1; m.i.push(q, r, q + 1, q + 1, r, r + 1); }
  return m;
}
export const buildGround = () => makeGround(GROUND, groundH);
