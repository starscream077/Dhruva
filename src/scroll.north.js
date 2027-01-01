// The closing scroll of the third chapter: one panel, a river that comes down from white mountains, and somebody who walks up along it. Then the cloth rolls up.
// Nobody speaks. The parts of such a book are explained in scroll.score.js.
const { sin, abs, min, max } = Math;
const ease = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

export const FIRST_WORD = 2, TRAVEL = 1, OPENS = 0, OPEN = true, ROLLS_UP = 4.6;
export const SOUNDS = ['unroll', 'hum', 'brook'];
export const SCORE = [{
  panel: 'c3c', stays: 9, look: [[.30, .54, 1.45], [.50, .5, 1]],
  moves: { traveller(p, t) { const k = ease(.6, 8.5, t), going = k > 0 && k < 1 ? 1 : 0; p.x += .17 * k; p.y += going * .010 * abs(sin(t * 4.2)); p.turn += going * .018 * sin(t * 4.2); } },
}];
export const CUES = [[.4, 'brook', .30]];
