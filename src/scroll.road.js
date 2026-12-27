// The scroll before the ashram: two days on the road, in the rain. The parts of such a book are explained in scroll.score.js.
const { sin, abs, min, max } = Math;
const ease = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const stick = a => { const s = sin(a); return (s < 0 ? -1 : 1) * abs(s) ** .6; };

export const FIRST_WORD = 3.4, TRAVEL = 1.6, OPENS = 2.6;
export const SOUNDS = ['unroll', 'rain', 'hum'];
export const CUES = [[.5, 'unroll', .8], [1.2, 'rain', .5]];
export const SCORE = [
  {
    panel: 'c2a', say: '2a01', after: .7, rain: 1, look: [[.30, .52, 1.10], [.52, .5, 1.04]],
    moves: { traveller(p, t) { const k = ease(-.5, 8.5, t); p.x += -.20 + .72 * k; p.y += .010 * abs(sin(t * 4.4)); p.turn += .022 * sin(t * 4.4); } },
  },
  {
    panel: 'c2b', say: '2a02', also: '2a03', after: .3, rain: .7, look: [[.44, .54, 1.05], [.46, .54, 1.30]],
    moves: {
      traveller(p, t, s, long) { // down and up again, over and over; and then the way he says it: Great one ... no. Most respected ... no
        const own = s - long - .6;
        if (own < -.4) p.turn += -.17 * (.5 + .5 * stick(t * 2.1)); else p.turn += -.17 * ease(-.4, .5, own) * (1 - ease(1.9, 2.3, own)) + .03 * ease(2, 2.3, own) - .15 * ease(2.8, 3.3, own) * (1 - ease(4.2, 4.6, own));
      },
    },
  },
  {
    panel: 'c2c', say: '2a04', after: 1.5, rain: .5, look: [[.52, .5, 1.02], [.62, .47, 1.12]],
    moves: {
      parrot(p, t, s, long) { const loud = s > 0 && s < long ? 1 : 0; p.turn += .012 * sin(t * 1.3) + loud * .030 * abs(sin(s * 5.6)); p.size[1] *= 1 + loud * .012 * sin(s * 11); },
      traveller(p, t) { p.turn += .010 * sin(t * 1.1) - .05 * ease(.6, 1.0, t); },
    },
  },
];
