// The second scroll: what the star shows him. It has no words but the first; drums that come nearer all the time carry it.
// The parts of such a book are explained at the top of scroll.score.js.
const { sin, abs, min, max, PI } = Math;
const ease = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const dice = seed => { let a = seed; return () => (a = (a * 16807) % 2147483647) / 2147483647; };
// n figures side by side, not too evenly. x and y from 0 to 1 across the panel, y where their feet are, counted from the top
function line(n, who, { from = -.1, to = 1.1, seed = 5, ...o }) {
  const d = dice(seed);
  return Array.from({ length: n }, (_, i) => ({ ...o, who: who[(d() * who.length) | 0], x: from + (to - from) * (i + .5 + .5 * (d() - .5)) / n, y: o.y + .012 * (d() - .5), tall: o.tall * (.94 + .12 * d()), phase: d(), from: o.wraps === false ? undefined : from, to: o.wraps === false ? undefined : to }));
}
// The demons come from the right and look to the left (faces: -1), towards the soldiers
const HORDE = ['torch', 'club', 'torch', 'horn', 'runner'];

export const FIRST_WORD = 2.6, TRAVEL = 1.3, OPENS = 1.6, INK = true;
export const SOUNDS = ['unroll', 'war_drums', 'conch', 'battle', 'giant_roar', 'fire'];
export const CUES = [[.3, 'war_drums', 1]];

export const SCORE = [
  { // torches cross a dark plain, more and more of them
    panel: 'w1', say: 's6a', after: 4.0, look: [[.50, .42, 1.02], [.50, .60, 1.34]],
    rows: [
      { list: line(30, ['torch'], { y: .595, tall: .050, speed: -.010, faces: -1, shade: 1, seed: 3 }), move(p, t) { p.x = 1.5 * (1 - ease(-1, 5, t)); } },
      { list: line(20, HORDE, { y: .665, tall: .092, speed: -.018, faces: -1, shade: 1, seed: 11 }), move(p, t) { p.x = 1.8 * (1 - ease(.6, 6, t)); } },
      { list: line(13, HORDE, { y: .765, tall: .165, speed: -.034, faces: -1, shade: .75, seed: 23 }), move(p, t) { p.x = 2.1 * (1 - ease(2.2, 7.4, t)); } },
      { list: line(7, HORDE, { y: .945, tall: .330, speed: -.070, faces: -1, shade: .35, seed: 41 }), move(p, t) { p.x = 2.3 * (1 - ease(4.2, 9.2, t)); } },
    ],
  },
  { // a village runs
    panel: 'w2', stays: 6.0, look: [[.46, .5, 1.04], [.58, .54, 1.18]],
    rows: [
      { list: line(5, ['torch', 'runner'], { y: .765, tall: .20, speed: .05, faces: 1, shade: 1, from: -.75, to: .05, wraps: false, seed: 9 }), move(p, t) { p.x = 1.1 * ease(2.6, 6.4, t); } },
      { list: line(5, ['mother', 'elder', 'boy'], { y: .775, tall: .27, speed: .17, rock: .07, from: -.35, to: 1.15, seed: 14 }) },
      { list: [{ who: 'boy', x: .30, y: .80, tall: .26, speed: .21, from: -.5, to: 1.3, rock: .08 }, { who: 'mother', x: .06, y: .81, tall: .34, speed: .21, from: -.5, to: 1.3, rock: .07 }, { who: 'elder', x: -.22, y: .81, tall: .36, speed: .21, from: -.5, to: 1.3, rock: .07 }], front: false },
    ],
  },
  { // the King and his elephants come out of the gate
    panel: 's0h', layers: [], stays: 6.2, // the same gate as in the first scroll, but nobody is sent away now
    cues: [[-.3, 'conch', .8]], look: [[.36, .5, 1.06], [.56, .5, 1.12]],
    rows: [
      { list: [{ who: 'elephant', x: .30, y: .772, tall: .56, speed: .055 }, { who: 'elephant', x: .60, y: .772, tall: .52, speed: .055 }, { who: 'elephant', x: .02, y: .772, tall: .54, speed: .055 }].map(o => ({ ...o, rock: .025, from: -.4, to: 1.4 })) },
      { list: line(9, ['soldier', 'archer', 'soldier'], { y: .775, tall: .285, speed: .075, from: -.35, to: 1.1, seed: 31 }) },
      { list: [{ who: 'king_mask', x: .36, y: .80, tall: .43, speed: .050, rock: .022, from: -.4, to: 1.4 }] },
      { list: line(5, ['soldier'], { y: .815, tall: .33, speed: .085, from: -.5, to: 1.1, seed: 57 }), move(p, t) { p.x = -.9 * (1 - ease(1, 6, t)); } },
    ],
  },
  { // two armies meet in the dust; then the horned ones are everywhere
    panel: 'w1', stays: 9.2, cues: [[.2, 'battle', .55], [5.2, 'giant_roar', .5]], look: [[.50, .56, 1.10], [.50, .60, 1.30]],
    dust: t => .15 + .85 * ease(.8, 3.4, t),
    rows: [
      ...[[.62, .10, 13, 1], [.70, .17, 9, .5], [.80, .27, 6, .15]].flatMap(([y, tall, n, shade], k) => [
        { list: line(n, k ? ['soldier', 'archer', 'soldier', 'soldier'] : ['soldier'], { y, tall, shade: shade * .55, rock: .11, from: -.10, to: .47, wraps: false, seed: 61 + k }), move(p, t) { p.x = -1.2 * (1 - ease(-.8, 2.0, t)) + .02 * sin(t * 3 + k) + .30 * max(0, ease(4.6, 9, t)) * -1; } },
        { list: line(n, HORDE, { y: y + .008, tall: tall * 1.12, shade: shade * .9, faces: -1, rock: .11, from: .53, to: 1.10, wraps: false, seed: 71 + k }), move(p, t) { p.x = 1.2 * (1 - ease(-.8, 2.0, t)) + .02 * sin(t * 2.7 + k + 2) - .55 * ease(4.6, 9, t); } },
      ]),
      { list: [{ who: 'elephant', x: .30, y: .73, tall: .36, rock: .04 }], move(p, t) { p.x = -1.2 * (1 - ease(-.4, 2.4, t)); p.turn = .10 * ease(5.4, 7, t); p.y = -.1 * ease(5.4, 8, t); } },
      { list: [{ who: 'horn', x: .80, y: 1.10, tall: 1.02 }, { who: 'club', x: .22, y: 1.12, tall: .98 }, { who: 'torch', x: .54, y: 1.16, tall: 1.12 }].map(o => ({ ...o, faces: -1, shade: .97, rock: .025 })), front: true, move(p, t) { p.y = -1.25 * (1 - ease(5.0, 8.4, t)); } },
    ],
  },
  { panel: 'w5', stays: 3.0, cues: [[0, 'fire', .5]], look: [[.5, .5, 1.04], [.5, .60, 2.15]] }, // the gate, which becomes real
];
