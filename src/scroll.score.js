// The opening, panel by panel: what is said, where we look, and how each puppet moves. scroll.js plays it.
//
//   say     the line from STORY.md        after   seconds of quiet when it has been said
//   look    [x, y, zoom] at the start and at the end; x and y from 0 to 1 across the panel, zoom 1 shows all of it
//   moves   one function for each figure. It gets:
//             p    where to write the pose: p.x, p.y (1 is the height of a panel), p.turn (radians, about the feet), p.size
//             t    seconds since the panel arrived; below 0 while it is still sliding in
//             s    seconds since the line began
//             long how many seconds the line takes
//   also    a second line on the same panel      rain   how much painted rain falls over it, from 0 to 1
//   stays   for a panel without words: how many seconds it is looked at       torn   the scroll ends here in a ragged edge
//   cues    [seconds after it has come, sound, loudness]
//   layers  [panel, figure] borrowed from other panels       rows   many small figures, see src/crowd.js: { list, move(p, t), front }
//           In a list x and y are from 0 to 1 across the panel (y is where the feet are, from the top), tall and speed in heights of a panel
//   dust    how thick the dust is, from 0 to 1, for (seconds)
const { sin, abs, min, max, exp, PI } = Math;
const ease = (a, b, t) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
// Shadow puppets are moved by sticks: they hurry from one pose to the next and rest there a little.
const stick = a => { const s = sin(a); return (s < 0 ? -1 : 1) * abs(s) ** .6; };
const sway = (p, t, much, speed, phase = 0) => { p.turn += much * stick(t * speed + phase); };
// walks in from `far` to the left and stops at its place
function walkIn(p, t, far, from, to) {
  const k = min(1, max(0, (t - from) / (to - from))), going = k > 0 && k < 1 ? 1 : 0;
  p.x += -far * (1 - k);
  p.y += going * abs(sin(t * 7)) * .012;
  p.turn += going * .035 * sin(t * 7);
}

// A book is everything a file like this one gives away: SCORE, FIRST_WORD, TRAVEL and SOUNDS, and if wanted
//   CUES     [seconds, sound, loudness] from the beginning      DRUM   seconds after the last panel has come, when a drum makes the lamp flinch
//   OPENS    seconds until the first panel lies open            INK    true: the scroll appears from under black ink
//   OPEN     true: it lies open and lit from the first moment
//   ROLLS_UP seconds in which the cloth rolls up at the end
export const SOUNDS = ['hum', 'drum', 'unroll'];
export const CUES = [[.7, 'hum', .9], [1.2, 'unroll', .8]];
export const DRUM = [.5, 2.1];   // two beats, after the torn end has arrived
export const FIRST_WORD = 5.7;   // seconds of lamp, humming and unrolling before the storyteller speaks
export const TRAVEL = 1.7;       // seconds from one panel to the next

export const SCORE = [
  {
    panel: 's0a', say: 's0a', after: 1.1, look: [[.44, .5, 1], [.55, .47, 1.14]],
    star: [1115, 131], // the only thing on this panel that never moves
    moves: {
      queen(p, t) { sway(p, t, .014, 1.7); },
      king(p, t) { const up = ease(1, 3.4, t); p.turn += -.07 * (1 - up); p.y += -.012 * (1 - up); sway(p, t, .008, 1.1, 1); },
    },
  },
  {
    panel: 's0b', say: 's0b', after: .8, look: [[.46, .52, 1.02], [.52, .55, 1.12]],
    moves: {
      boy(p, t) { // he lands, bounces once, and then does not look up
        const fall = max(0, .5 - t - .2) * 2.2;
        p.y += fall * fall * .32 + (t > .3 ? .02 * exp(-(t - .3) * 5) * abs(sin((t - .3) * 9)) : 0);
        p.turn += fall * .5;
      },
      prince(p, t) { const laugh = ease(.9, 1.3, t) * (.55 + .45 * sin(t * 1.1)); p.turn += .02 * laugh + .035 * laugh * abs(sin(t * 8.5)); p.y += .006 * laugh * abs(sin(t * 8.5)); },
    },
  },
  {
    panel: 's0c', say: 's0c', after: .9, look: [[.38, .5, 1.02], [.66, .46, 1.16]],
    moves: {
      teacher(p, t) { sway(p, t, .012, 1.5); },
      cushion() { /* it has been very patient */ },
      spider(p, t, s, long) { const down = ease(long * .62, long * .8, s) - ease(long * .97, long * 1.2, s); p.y += -.085 * down; p.turn += .10 * down * sin(t * 2.6); },
    },
  },
  {
    panel: 's0d', say: 's0d', after: 1.4, look: [[.55, .5, 1.02], [.50, .5, 1.07]],
    moves: { // he does not move from his couch; four people come to him
      prince(p, t) { p.size[1] += .003 * sin(t * 1.5); },
      hand(p, t) { const hurry = ease(.3, .7, t) - ease(2.7, 3.2, t); p.turn += -.30 * hurry * max(0, sin(t * 8.4)); }, // hurry up, hurry up
      cup(p, t) { walkIn(p, t, .95, -1.1, 3.6); },
      shade(p, t) { walkIn(p, t, .80, -1.0, 3.0); sway(p, t, .008 * ease(3, 3.4, t), 1.4, 1); },
      fan(p, t) { walkIn(p, t, .66, -.9, 2.9); sway(p, t, .012 * ease(2.9, 3.3, t), 1.9); },
      fourth(p, t) { walkIn(p, t, .40, -.8, 2.8); sway(p, t, .026 * ease(2.8, 3.4, t), 1.35); }, // still humming
    },
  },
  {
    panel: 's0e', say: 's0e', after: .8, look: [[.40, .5, 1.02], [.60, .5, 1.12]],
    moves: {
      sage(p, t, s) { walkIn(p, t, .46, -.5, 2.6); p.turn += -.02 * ease(3, 4, t) + .010 * sin(s * 2.1); },
      first(p, t) { p.turn += -.13 * (1 - ease(1.9, 2.8, t)); sway(p, t, .006, 1.2); }, // both turn to the sage and bow
      second(p, t) { p.turn += -.13 * (1 - ease(2.2, 3.1, t)); sway(p, t, .006, 1.2, 2); },
      king(p, t) { p.turn += -.08 * (1 - ease(2.4, 3.4, t)); sway(p, t, .006, 1.0, 2); },
      prince(p, t) { p.turn += .008 * stick(t * 5); }, // chewing
    },
  },
  {
    panel: 's0f', say: 's0f', after: .7, look: [[.54, .5, 1.04], [.62, .5, 1.24]],
    moves: {
      hand(p, t, s) { const wave = max(0, sin((s - .1) * PI / .55)) * (s > .1 && s < 1.75 ? 1 : 0); p.turn += .42 * wave; },
      lounge(p, t) { p.size[1] += .0035 * sin(t * 1.6); },
    },
  },
  {
    panel: 's0g', say: 's0g', after: 1.1, look: [[.50, .5, 1], [.62, .5, 1.10]],
    moves: {
      sage(p, t, s, long) { // he stands and looks for a long moment, then he goes
        const away = ease(long * .42, long * 1.25, s), steps = away > 0 && away < 1 ? 1 : 0;
        p.x += .030 * away;
        p.size[0] = p.size[1] = 1 - .30 * away;
        p.y += steps * abs(sin(t * 4.2)) * .006;
        p.turn += steps * .02 * sin(t * 4.2);
      },
    },
  },
  {
    panel: 's0h', say: 's0h', after: 1.3, look: [[.44, .5, 1.02], [.53, .5, 1.12]],
    moves: {
      king(p, t, s) { p.turn += .02 * ease(0, 3, s); sway(p, t, .004, .9); },
      prince(p, t, s, long) { p.turn += -.03 * ease(.1, .5, s); const go = ease(long + .2, long + 2.6, s); p.x += .13 * go; p.y += (go > 0 && go < 1 ? 1 : 0) * abs(sin(t * 6)) * .008; },
    },
  },
  { panel: 's0i', torn: true, stays: 5.4, look: [[.47, .5, 1.02], [.487, .43, 2.3]] }, // the torn end: no words, a far drum
];
