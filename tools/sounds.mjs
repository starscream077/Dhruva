// Makes the game's sound files from the raw recordings: "npm run sounds", or only some: "npm run sounds -- river fall".
//   models-raw/sound/fire.mp3   ->   public/snd/fire.mp3
// One channel, no silence in front, and a sensible loudness, so that numbers in the code mean the same for every file.
import { existsSync } from 'node:fs';
import { read, write, filter, tidy, cut, join, loudness, seconds, forSmallSpeakers } from './sound.mjs';

// Loops: the recording already joins its own end. `src/audio.js` needs .2 s more on both sides, or the join clicks.
const LOOPS = { stream: -27, night: -28, fire: -27, river: -26, fall_far: -25, fall: -24, scrub: -24, rain: -26, rain_roof: -26, breath: -27, wind: -28, brook: -27, battle: -26, chant: -27, broom: -24, slosh: -26, stew: -27, hooves: -24, teeth: -25, sages_hum: -27, night_drone: -27, spoons: -30, village: -30, festival: -29, herd_drinks: -27, running: -27, locusts: -26 };
// These do not join their own end: only these seconds are used, and the end is blended into the beginning
const JOINS = { sages_hum: [.1, 9.0, 1.2], night_drone: [2, 50, 4] };
// Clips: loudness; then, if needed: which part to keep in seconds, a filter, how much of the fading end stays
const CLIPS = {
  bell: { level: -24, after: 1.1 },
  drink: { level: -24 },
  sparks: { level: -23 },
  catch: { level: -22 },
  blow: { level: -26, how: 'highpass=f=180' },
  hiss: { level: -25 },
  rustle: { level: -24 },
  lay: { level: -22 },
  slide: { level: -21 },
  stick: { level: -25, part: [0, .26] },
  slip: { level: -23, part: [0, .62] },
  clack: { level: -26 },
  wings: { level: -26 },
  squawk: { level: -22 }, squawk2: { level: -22 }, // the second call of an animal: src/audio.js takes them in turn
  monkey: { level: -23 }, monkey2: { level: -23 },
  sniff: { level: -24 },
  roast: { level: -26 },
  koel: { level: -27 },
  peacock: { level: -27 },
  frog: { level: -25 },
  trumpet: { level: -23 }, trumpet2: { level: -23 },
  purr: { level: -25 },
  spray: { level: -21 },
  fill: { level: -24 },
  pour: { level: -23 },
  snatch: { level: -22 },
  glow: { level: -27, after: .8 },
  splash: { level: -25 },
  bite: { level: -25 },
  croak: { level: -22 },
  robin: { level: -27 },
  bulbul: { level: -27 },
  gust: { level: -21, after: .5 },
  cry: { level: -21 },
  tear: { level: -23 },
  bend: { level: -24 },
  dig: { level: -24 },
  spout: { level: -24 },
  grind: { level: -25 },
  dab: { level: -26 },
  puff: { level: -24 },
  sigh: { level: -25, after: .4 },
  inhale: { level: -27, after: .3 },
  exhale: { level: -27, after: .3 },
  owl: { level: -27, after: .5 },
  drips: { level: -27 },
  bow_draw: { level: -25, after: .1 },
  bow_shot: { level: -21, after: .3 },
  hit_straw: { level: -21 },
  hit_wood: { level: -22 },
  demon_growl: { level: -21, after: .3 },
  demon_hurt: { level: -21 },
  demon_break: { level: -21, after: .6 },
  demon_slam: { level: -19, after: .3 },
  conch: { level: -20, after: .8 },
  wave: { level: -18, after: .5 },
  steam: { level: -20, after: .6 },
  gate_falls: { level: -16, after: .8 },
  giant_step: { level: -19, after: .3, small: -8 },
  giant_roar: { level: -18, after: .5 },
  arrow_burns: { level: -21 },
  moo: { level: -22, after: .4 }, moo2: { level: -22, after: .4 },
  snort: { level: -23 },
  milk: { level: -24, after: .1 },
  empty: { level: -23 },
  boar_grunt: { level: -21, after: .3 },
  boar_flees: { level: -21, after: .5 },
  whispers: { level: -26, after: .5 },
  slap: { level: -21 },
  laundry: { level: -19, after: .5 },
  ghee: { level: -21, after: .4 },
  small_feet: { level: -25 },
  laugh_grumpy: { level: -20, after: .4 },
  rhyme: { level: -24, after: 1.5 },
  chew: { level: -23 },
  harvest: { level: -24, how: 'rubberband=pitch=.79370:formant=preserved', after: 1.5 }, // it came in F: four semitones down it is in C sharp, like the tanpura (for-claude/sound/key.mjs)
  harvest_slow: { of: 'harvest', level: -26, how: 'rubberband=pitch=.79370:tempo=.78:formant=preserved', after: 2.5 }, // for a farewell
  hens: { level: -27 },
  salt: { level: -29 },
  cheer: { level: -23, after: .5 },
  laughs: { level: -25, after: .5 },
  rumble: { level: -22, after: .5, small: -6 },
  trumpet_deep: { level: -21, after: .5 },
  millet_cracks: { level: -22, after: .5 },
  rope_snaps: { level: -22 },
  net_drops: { level: -22 },
  scuffle: { level: -23 },
  anklets: { level: -27 },
  great_gust: { level: -18, after: .8 },
  kabaddi_drum: { level: -24, after: .6 },
  dance: { level: -22, how: 'rubberband=pitch=1.05946', after: 1.5 }, // it came in C: one semitone up (for-claude/sound/key.mjs)
};
// Thunder is put together from two real recordings of the National Park Service (public domain): one strike that rolls for half a minute, and a long far storm.
// Two of each kind, which are heard in turn (TWICE in src/audio.js).
//   from: seconds in the recording   lasts   fades: seconds at its end   low: nothing above so many Hz, for the birds in the far storm and for the distance   slower: 1.06 is deeper and longer
//   crack: loudness of the sharp first crack over it, which no microphone far away has caught   level: loudness of its loudest second
const THUNDER = {
  thunder_near: { of: 'nri-Thunder', from: 3.25, lasts: 12.5, fades: 6, crack: .85, level: -11 },
  thunder_near2: { of: 'nri-Thunder', from: 12.15, lasts: 12, fades: 6, crack: .7, slower: .94, level: -11 },
  thunder: { of: 'nri-Thunder', from: 2.6, lasts: 14, fades: 7, low: 2600, level: -13 },
  thunder2: { of: 'nri-Thunder', from: 11.6, lasts: 13, fades: 7, low: 1800, slower: 1.05, level: -13, small: -1 },
  thunder_far: { of: 'yell-Thunderandbirds140704', from: 11.4, lasts: 12, fades: 5, low: 420, level: -17, small: -3 },
  thunder_far2: { of: 'yell-Thunderandbirds140704', from: 81.6, lasts: 11, fades: 5, low: 420, level: -17, small: -3 },
};
const ONLY = process.argv.slice(2); // names to make; without names, everything

const RAW = 'models-raw/sound/', OUT = 'public/snd/';
const say = (name, x) => console.log(`${name.padEnd(8)} ${seconds(x).toFixed(2).padStart(6)} s  ${loudness(x).toFixed(1)} dB`);

// A waterfall far away is a rumble so deep that no phone can play it. So the middle tones of the near one are mixed in, softened as if by the forest between.
function farAway(rumble) {
  const near = read(`${RAW}fall.mp3`), n = Math.min(rumble.length, near.length), soft = cut(filter(join(near, near), 'highpass=f=240,lowpass=f=700,lowpass=f=1500'), n / 44100, 2 * n / 44100); // twice in a row, so that the loop still joins
  const k = 10 ** ((loudness(rumble) - 1 - loudness(soft)) / 20);
  return rumble.slice(0, n).map((v, i) => v + (soft[i] ?? 0) * k);
}
function joined(x, from, to, blend) {
  const all = cut(x, from, to), n = Math.round(blend * 44100), y = all.slice(0, all.length - n);
  for (let i = 0; i < n; i++) { const k = i / n; y[i] = all[i] * Math.sqrt(k) + all[y.length + i] * Math.sqrt(1 - k); }
  return y;
}
for (const [name, level] of Object.entries(LOOPS)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  let x = read(`${RAW}${name}.mp3`);
  if (JOINS[name]) x = joined(x, ...JOINS[name]);
  if (name === 'fall_far') x = farAway(x);
  if (name === 'chant') x = cut(forSmallSpeakers(x, -9), 0, seconds(x));
  const gain = 10 ** ((level - loudness(x)) / 20), whole = seconds(x);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * gain * 1.1) / 1.1; // rounds off single loud cracks
  const y = join(cut(x, whole - .2, whole), x, cut(x, 0, .2));
  write(`${OUT}${name}.mp3`, y, 96);
  say(name, x);
}
for (const [name, { of, from, lasts, fades, low, slower = 1, crack, level, small }] of Object.entries(THUNDER)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  if (!existsSync(`${RAW}thunder/${of}.mp3`)) { console.log(`! ${name} has no recording`); continue; }
  let x = cut(read(`${RAW}thunder/${of}.mp3`), from, from + lasts / slower);
  x = filter(x, ['highpass=f=28', ...(low ? [`lowpass=f=${low}`, `lowpass=f=${low}`] : []), ...(slower !== 1 ? [`asetrate=${Math.round(44100 / slower)}`, 'aresample=44100'] : [])].join(','));
  if (small) x = forSmallSpeakers(x, small);
  const R = 44100, loudest = y => { let best = 1e-9; for (let i = 0; i + R <= y.length; i += R >> 2) { let s = 0; for (let j = 0; j < R; j++) s += y[i + j] ** 2; best = Math.max(best, s / R); } return Math.sqrt(best); };
  const gain = 10 ** (level / 20) / loudest(x), sharp = crack && read(`${RAW}thunder_near.mp3`), more = sharp && crack * 10 ** (level / 20) / loudest(sharp), y = new Float32Array(x.length);
  for (let i = 0; i < y.length; i++) {
    const t = i / R, end = Math.max(0, Math.min(1, (y.length / R - t) / fades)), v = (x[i] * gain * Math.min(1, t / (crack ? .02 : .25)) + (sharp && i < sharp.length ? sharp[i] * more * Math.exp(-Math.max(0, t - .5) / .55) : 0)) * end * end * (3 - 2 * end);
    y[i] = Math.abs(v) < .7 ? v : Math.sign(v) * (.7 + .28 * Math.tanh((Math.abs(v) - .7) / .28));
  }
  write(`${OUT}${name}.mp3`, y, 80);
  say(name, y);
}
for (const [name, { of = name, level, part, how, small, after = .25 }] of Object.entries(CLIPS)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  if (!existsSync(`${RAW}${of}.mp3`)) { console.log(`! ${name} has no recording`); continue; }
  let x = read(`${RAW}${of}.mp3`);
  if (part) x = cut(x, ...part);
  if (how) x = filter(x, how);
  if (small) x = forSmallSpeakers(x, small); // too deep for a phone: see sound.mjs
  const y = tidy(x, { level, before: .015, after });
  write(`${OUT}${name}.mp3`, y, 80);
  say(name, y);
}
