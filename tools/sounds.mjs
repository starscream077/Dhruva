// Makes the game's sound files from the raw recordings: "npm run sounds".
//   models-raw/sound/fire.mp3   ->   public/snd/fire.mp3
// One channel, no silence in front, and a sensible loudness, so that numbers in the code mean the same for every file.
import { existsSync } from 'node:fs';
import { read, write, filter, tidy, cut, join, loudness, seconds } from './sound.mjs';

// Loops: the recording already joins its own end. `src/audio.js` needs .2 s more on both sides, or the join clicks.
const LOOPS = { stream: -27, night: -28, fire: -27 };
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
  squawk: { level: -22 },
  monkey: { level: -23 },
  sniff: { level: -24 },
  roast: { level: -26 },
  koel: { level: -27 },
  peacock: { level: -27 },
  frog: { level: -25 },
};

const RAW = 'models-raw/sound/', OUT = 'public/snd/';
const say = (name, x) => console.log(`${name.padEnd(8)} ${seconds(x).toFixed(2).padStart(6)} s  ${loudness(x).toFixed(1)} dB`);

for (const [name, level] of Object.entries(LOOPS)) {
  const x = read(`${RAW}${name}.mp3`), gain = 10 ** ((level - loudness(x)) / 20), whole = seconds(x);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * gain * 1.1) / 1.1; // rounds off single loud cracks
  const y = join(cut(x, whole - .2, whole), x, cut(x, 0, .2));
  write(`${OUT}${name}.mp3`, y, 96);
  say(name, x);
}
for (const [name, { level, part, how, after = .25 }] of Object.entries(CLIPS)) {
  if (!existsSync(`${RAW}${name}.mp3`)) { console.log(`! ${name} has no recording`); continue; }
  let x = read(`${RAW}${name}.mp3`);
  if (part) x = cut(x, ...part);
  if (how) x = filter(x, how);
  const y = tidy(x, { level, before: .015, after });
  write(`${OUT}${name}.mp3`, y, 80);
  say(name, y);
}
