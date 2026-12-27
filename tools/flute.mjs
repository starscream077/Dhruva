// Plays the flute: "npm run flute" for the evening at the camp, "npm run flute -- river" for the morning at the river, "npm run flute -- hill" for the night on the hill, "npm run flute -- dawn" for the morning after it.
// One real bansuri note, held for a minute (models-raw/sound/flute.mp3), is bent into a melody. A flute player also
// slides from note to note, so the whole piece is one long note whose pitch and breath change all the time.
// The key is the tanpura's, C sharp. The scale is Bhupali, five notes, made for the first hours of the night.
// The morning has the same five notes in the way of Deshkar, a raga for sunrise: higher, quicker, and in love with the sixth note, DHA.
// Neither may sound like the storyteller's hum (tune.mjs).
import { read, write, filter, tidy, pitch, cut, seconds, RATE } from './sound.mjs';

const SA = 61, RE = 63, GA = 65, PA = 68, DHA = 70, HIGH_SA = 73, HIGH_RE = 75, LOW_DHA = 58, LOW_PA = 56, HIGH_GA = 77;
// Phrases with silence between them. Each note: [key, seconds, loudness, how it is reached: seconds of sliding]
const EVENING = [
  { rest: .5, notes: [[LOW_PA, .5, .5], [LOW_DHA, .5, .6, .14], [SA, 2.6, .8, .20]] },
  { rest: 1.9, notes: [[SA, .4, .6], [RE, .45, .7, .10], [GA, 2.4, .9, .24], [RE, .5, .6, .16], [SA, 1.6, .6, .20]] },
  { rest: 2.4, notes: [[GA, .5, .7], [PA, 2.0, 1, .26], [GA, .4, .7, .12], [RE, .4, .6, .10], [GA, 1.9, .8, .18]] },
  { rest: 2.2, notes: [[GA, .3, .7], [PA, .4, .8, .10], [DHA, 1.9, 1, .22], [PA, 1.3, .8, .26], [GA, .5, .6, .16], [RE, 1.7, .7, .20]] },
  { rest: 2.8, notes: [[PA, .45, .8], [DHA, .35, .85, .08], [HIGH_SA, 3.0, 1, .32], [DHA, .6, .7, .18], [PA, 1.5, .7, .24]] },
  { rest: 2.4, notes: [[GA, .5, .7], [RE, .5, .6, .12], [LOW_DHA, .6, .55, .30], [SA, 3.6, .65, .30]] },
];
const MORNING = [
  { rest: .3, notes: [[SA, .22, .6], [RE, .22, .65, .05], [GA, .22, .75, .05], [PA, .44, .85, .08], [DHA, 1.5, 1, .14], [PA, .3, .75, .08], [DHA, .9, .85, .10]] },
  { rest: .7, notes: [[PA, .22, .7], [DHA, .22, .8, .05], [HIGH_SA, 1.2, 1, .12], [DHA, .3, .8, .08], [PA, .3, .75, .08], [GA, .3, .7, .08], [PA, 1.1, .85, .12]] },
  { rest: .8, notes: [[GA, .2, .7], [PA, .2, .75, .05], [DHA, .2, .8, .05], [PA, .2, .75, .05], [GA, .4, .75, .08], [RE, .2, .65, .05], [GA, .2, .7, .05], [RE, .2, .6, .05], [SA, 1.2, .75, .12]] },
  { rest: 1.0, notes: [[DHA, .25, .8], [HIGH_SA, .25, .9, .06], [HIGH_RE, .7, 1, .12], [HIGH_SA, .25, .9, .06], [DHA, .5, .85, .08], [HIGH_SA, 1.4, 1, .14]] },
  { rest: .6, notes: [[DHA, .22, .85], [PA, .22, .8, .05], [GA, .22, .75, .05], [PA, .22, .8, .05], [DHA, .22, .85, .05], [PA, .22, .75, .05], [GA, .22, .7, .05], [RE, .22, .65, .05], [GA, .5, .75, .08], [PA, .3, .8, .06], [DHA, 1.6, .95, .16]] },
  { rest: 1.1, notes: [[PA, .3, .7], [GA, .3, .7, .08], [RE, .3, .65, .08], [SA, .3, .65, .08], [LOW_DHA, .5, .6, .14], [SA, 2.4, .75, .22]] },
];
// On the hill hardly more than held notes, with long silences: Sa and Pa, the two that never change in any raga.
const HILL = [
  { rest: .5, notes: [[LOW_PA, 6.0, .55]] },
  { rest: 3.2, notes: [[LOW_PA, .7, .45], [SA, 7.0, .75, .35]] },
  { rest: 4.0, notes: [[SA, .8, .5], [PA, 6.5, .85, .50], [GA, 1.2, .55, .40], [SA, 3.6, .55, .45]] },
  { rest: 4.2, notes: [[LOW_DHA, 1.2, .45], [SA, 7.5, .60, .35]] },
];
// The morning after: it begins with the two notes of the night, Pa and Sa, and then climbs with the light, a little higher in every phrase, until the sun is up.
const DAWN = [
  { rest: .4, notes: [[LOW_PA, 1.0, .5], [LOW_DHA, .5, .55, .16], [SA, 3.4, .75, .30]] },
  { rest: 1.5, notes: [[SA, .5, .6], [RE, .5, .7, .12], [GA, 2.8, .85, .26], [RE, .45, .6, .14], [GA, 1.7, .75, .18]] },
  { rest: 1.4, notes: [[GA, .4, .7], [PA, .6, .8, .12], [DHA, 2.6, .95, .24], [PA, .45, .75, .14], [GA, .45, .7, .12], [PA, 2.0, .8, .20]] },
  { rest: 1.2, notes: [[PA, .35, .75], [DHA, .35, .85, .08], [HIGH_SA, 3.4, 1, .30], [DHA, .4, .75, .14], [HIGH_SA, 1.4, .9, .16]] },
  { rest: 1.0, notes: [[DHA, .35, .8], [HIGH_SA, .35, .9, .08], [HIGH_RE, .8, .95, .12], [HIGH_GA, 2.8, 1, .28], [HIGH_RE, .5, .85, .14], [HIGH_SA, 2.4, .9, .22]] },
  { rest: 1.5, notes: [[HIGH_SA, .4, .8], [DHA, .5, .75, .12], [PA, .5, .7, .12], [GA, 1.3, .75, .16], [PA, .4, .7, .10], [DHA, .5, .8, .10], [PA, 1.8, .75, .22]] },
  { rest: 1.7, notes: [[PA, .4, .65], [GA, .5, .65, .12], [RE, .5, .6, .12], [LOW_DHA, .7, .55, .24], [SA, 4.4, .70, .32]] },
];
// The days of work in the rains: Megh, the raga of the clouds. It has MA and the low NI in place of GA and DHA, and swings slowly between them.
const MA = 66, NI = 71, LOW_NI = 59;
const RAINS = [
  { rest: .5, notes: [[LOW_PA, .5, .5], [LOW_NI, .6, .6, .16], [SA, 2.8, .8, .28]] },
  { rest: 1.8, notes: [[SA, .35, .6], [RE, .8, .7, .12], [MA, .5, .8, .22], [RE, 1.9, .8, .26], [SA, 1.3, .6, .20]] },
  { rest: 2.0, notes: [[RE, .4, .7], [MA, .5, .8, .14], [PA, 2.6, 1, .26], [MA, .5, .75, .16], [PA, 1.2, .85, .14]] },
  { rest: 2.2, notes: [[MA, .35, .7], [PA, .4, .8, .10], [NI, 1.0, .95, .20], [PA, 1.5, .85, .24], [MA, .4, .7, .14], [RE, 2.0, .75, .28]] },
  { rest: 2.4, notes: [[PA, .4, .8], [NI, .4, .85, .10], [HIGH_SA, 3.0, 1, .30], [NI, .6, .75, .18], [PA, 1.7, .75, .22]] },
  { rest: 2.4, notes: [[MA, .5, .7], [RE, .8, .65, .22], [LOW_NI, .7, .55, .24], [SA, 3.8, .65, .30]] },
];
const PIECES = { ashram: RAINS, river: MORNING, hill: HILL, dawn: DAWN }, which = Object.keys(PIECES).find(name => process.argv.includes(name)) ?? '', PHRASES = PIECES[which] ?? EVENING, FILE = `public/snd/flute${which && '_' + which}.mp3`;

const raw = read('models-raw/sound/flute.mp3');
const START = 3, END = 63;                          // the steady part of the recording
// How the recorded note itself wanders in pitch and loudness, measured every tenth of a second, to be taken out again.
const STEP = .1, keys = [], loud = [];
for (let t = START; t < END; t += STEP) {
  const x = cut(raw, t, t + .2);
  let e = 0;
  for (const v of x) e += v * v;
  loud.push(Math.sqrt(e / x.length));
  keys.push(pitch(x));
}
const middle = [...keys].sort((a, b) => a - b)[keys.length >> 1];
const at = (list, t) => { const i = Math.min(list.length - 1.001, Math.max(0, (t - START) / STEP)), k = i | 0; return list[k] + (list[k + 1] - list[k]) * (i - k); };
for (let i = 0; i < keys.length; i++) if (Math.abs(keys[i] - middle) > 1) keys[i] = middle; // a misheard moment

const total = PHRASES.reduce((s, p) => s + p.rest + p.notes.reduce((n, [, length]) => n + length, 0), 1.5);
const out = new Float32Array(Math.ceil(total * RATE));
let now = 0, from = START;                          // seconds in the piece, seconds in the recording
for (const { rest, notes } of PHRASES) {
  now += rest;
  const length = notes.reduce((n, [, s]) => n + s, 0), n = Math.round(length * RATE), first = Math.round(now * RATE);
  if (from + length * 2.3 > END) from = START + .7; // not enough of the recording left for this phrase: use its beginning again
  let k = 0, began = 0, key = notes[0][0] - .5, breath = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    while (k < notes.length - 1 && t >= began + notes[k][1]) began += notes[k++][1];
    const [to, lasts, strength, slide = .08] = notes[k], into = t - began, before = k ? notes[k - 1][0] : to - .6;
    const s = Math.min(1, into / slide), eased = s * s * (3 - 2 * s);
    key = before + (to - before) * eased;
    const swell = Math.max(0, Math.min(1, (into - .7) / .8)); // long notes begin to tremble after a while
    key += swell * .16 * Math.sin(2 * Math.PI * 5.1 * t) * Math.min(1, (lasts - into) / .3);
    breath += (strength * (.86 + .14 * Math.min(1, into / .5)) - breath) * (1 - Math.exp(-1 / (RATE * .07)));
    const edge = Math.min(1, t / .09) * Math.min(1, (length - t) / .34);
    const rate = 2 ** ((key - at(keys, from)) / 12), p = from * RATE, j = p | 0;
    out[first + i] += (raw[j] + (raw[j + 1] - raw[j]) * (p - j)) / at(loud, from) * .1 * breath * edge * edge;
    from += rate / RATE;
  }
  now += length;
}
// the forest answers a little
const wet = filter(out, 'highpass=f=150,lowpass=f=5200,aecho=0.85:0.6:190|310|520:0.22|0.15|0.09');
const flute = tidy(wet, { level: -23, before: .3, after: 1.2 });
write(FILE, flute, 96);
console.log(`${FILE}  ${seconds(flute).toFixed(1)} s; the recorded note was key ${middle.toFixed(2)}`);
