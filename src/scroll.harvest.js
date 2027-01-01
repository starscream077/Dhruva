// The scroll before the village: a river that has gone down too far, and people who look at his hands. The parts of such a book are explained in scroll.score.js.
const { sin, abs, min, max } = Math;
const ease = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const stick = a => { const s = sin(a); return (s < 0 ? -1 : 1) * abs(s) ** .6; };

export const FIRST_WORD = 3.2, TRAVEL = 1.6, OPENS = 2.6;
export const SOUNDS = ['unroll', 'hum', 'brook'];
export const CUES = [[.5, 'unroll', .8], [1.4, 'brook', .35]];
export const SCORE = [
  {
    panel: 'c3a', say: '3a01', after: 1.1, look: [[.34, .52, 1.10], [.66, .5, 1.05]],
    moves: { traveller(p, t) { const k = ease(-.5, 7.5, t); p.x += -.24 + .30 * k; const going = k > 0 && k < 1 ? 1 : 0; p.y += going * .010 * abs(sin(t * 4.2)); p.turn += going * .020 * sin(t * 4.2); } },
  },
  {
    panel: 'c3b', say: '3a02', after: 1.8, look: [[.40, .52, 1.06], [.52, .53, 1.26]],
    moves: {
      // he has just come, and then he looks at his hands himself
      traveller(p, t) { const k = ease(-.4, 2.2, t); p.x += -.16 * (1 - k); p.y += (k < 1 ? 1 : 0) * .010 * abs(sin(t * 5)); p.turn += .05 * ease(4.2, 5.2, t) + .008 * sin(t * 1.2); },
      // they lean over, all three at once
      people(p, t, s, long) { p.turn += .045 - .085 * ease(long * .42, long * .42 + .8, s) + .010 * stick(t * 1.1); },
    },
  },
];
