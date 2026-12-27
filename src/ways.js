// Finds a way on foot from here to there, round trunks and stones and over whatever one can step on. Used by story mode (storymode.js).
// It asks the place the same questions as the player's own feet do (canGo in player.js), on a grid of small squares, and only where it has to.
//
//   const ways = createWays(place);
//   const search = ways.search(x, z, there, tx, tz);     there(x, z): is this a good place to end?  tx, tz: roughly where that is
//   search.next()                                         one small piece of work, so that no picture has to wait. When it is done, its value is
//                                                         the way as corners [[x, z], ...], or null if there is none
const CELL = .25;                   // metres
const UP = .26, DOWN = .5;          // the highest step from one square to the next; a little less than his feet can do
export const HOP = .62;             // with a hop he gets up so high; that is only done where there is no other way
const AWAY = .10, CLOSE = .45;      // metres that he keeps from trunks and stones; and from where on it is better to keep a bit more
const PIECE = 80, MOST = 14000;    // squares in one piece of work, and altogether

export function createWays(place) {
  const heights = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  // the height of the ground there, or NaN where nobody can stand
  function floor(i, j) {
    const k = key(i, j);
    let h = heights.get(k);
    if (h === undefined) { const x = i * CELL, z = j * CELL; heights.set(k, h = place.canStand(x, z) ? place.floorAt(x, z) : NaN); }
    return h;
  }
  const room = (x, z) => { let least = 9; for (const [bx, bz, r] of place.blocks) least = Math.min(least, Math.hypot(x - bx, z - bz) - r); return least; }; // to the nearest round thing
  // can he go straight from a to b?
  function straight(ax, az, bx, bz, fromRoom) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / .12));
    let h = place.floorAt(ax, az);
    for (let k = 1; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      if (!place.canStand(x, z) || (room(x, z) < AWAY && room(x, z) < fromRoom)) return false;
      const next = place.floorAt(x, z);
      if (next - h > UP || h - next > DOWN) return false;
      h = next;
    }
    return true;
  }
  function* search(sx, sz, there, tx, tz) {
    const si = Math.round(sx / CELL), sj = Math.round(sz / CELL), start = key(si, sj), best = new Map([[start, 0]]), from = new Map(), done = new Set(), heap = [], fromRoom = room(sx, sz);
    const push = (f, i, j) => { heap.push([f, i, j]); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let p = 0; ;) { let c = 2 * p + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top; };
    push(0, si, sj);
    let end = null;
    for (let n = 0; heap.length && n < MOST; n++) {
      if (n % PIECE === PIECE - 1) yield;
      const [, i, j] = pop(), k = key(i, j);
      if (done.has(k)) continue;
      done.add(k);
      if (there(i * CELL, j * CELL)) { end = k; break; }
      const h = k === start ? place.floorAt(sx, sz) : floor(i, j), g = best.get(k);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj, kk = key(a, b), hh = floor(a, b);
        if (done.has(kk) || !(hh - h <= HOP && h - hh <= DOWN)) continue;
        if (di && dj && (Number.isNaN(floor(a, j)) || Number.isNaN(floor(i, b)))) continue; // not across a corner
        const near = room(a * CELL, b * CELL);
        if (near < AWAY && near < fromRoom) continue; // he may always walk away from something he stands too close to
        const cost = g + CELL * Math.hypot(di, dj) * (near < CLOSE ? 1.7 : 1) + (hh - h > UP ? 3 : 0);
        if (cost >= (best.get(kk) ?? 1e9)) continue;
        best.set(kk, cost);
        from.set(kk, [k, i, j, a, b]);
        push(cost + Math.hypot(a * CELL - tx, b * CELL - tz), a, b);
      }
    }
    if (end === null) return null;
    const cells = [];
    for (let k = end; k !== start;) { const [before, , , a, b] = from.get(k); cells.push([a * CELL, b * CELL]); k = before; }
    cells.push([sx, sz]);
    cells.reverse();
    // only the corners that are needed
    const way = [cells[0]];
    let looked = 0;
    for (let i = 0; i < cells.length - 1;) {
      let j = Math.min(cells.length - 1, i + 40);
      while (j > i + 1 && !straight(...cells[i], ...cells[j], fromRoom)) { j--; if (++looked % 4 === 0) yield; }
      way.push(cells[i = j]);
    }
    return way;
  }
  return { search };
}
