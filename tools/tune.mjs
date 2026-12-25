// Hums the storyteller's tune: "npm run tune". It opens the game.
// One real hummed note (models-raw/voice/hum-sfx.mp3) is sung at seven pitches, in the key of the tanpura, C sharp.
import { read, write, filter, tidy, cut, pitch, seconds, RATE } from './sound.mjs';

//             dha  pa   ga   re   ga   re   sa
const NOTES = [58, 56, 53, 51, 53, 51, 49];
const LENGTH = [.46, .44, .74, .38, .44, .52, 1.25]; // seconds
const BREATH = .22;                                  // he breathes after the third note
const TAKES = [[.32, 1.40], [2.32, 3.42], [4.62, 5.58]]; // the steady parts of the recording

const raw = read('models-raw/voice/hum-sfx.mp3'), takes = TAKES.map(([a, b]) => cut(raw, a, b)), keys = takes.map(pitch);
const total = LENGTH.reduce((a, b) => a + b, BREATH + .6), out = new Float32Array(Math.ceil(total * RATE));
const JOIN = .07;
let at = .02;
NOTES.forEach((note, i) => {
  const k = i % takes.length, starts = i === 0 || i === 3, want = LENGTH[i] + JOIN, have = seconds(takes[k]);
  const slow = Math.min(1, have * .92 / want); // stretch only if the note is longer than the recording
  const sung = filter(takes[k], `rubberband=pitch=${2 ** ((note - keys[k]) / 12)}:tempo=${slow}:formant=preserved`);
  const from = starts ? 0 : .10, x = cut(sung, from, from + want), fadeIn = (starts ? .09 : JOIN) * RATE, fadeOut = (i === 6 ? .75 : JOIN) * RATE;
  const strength = [.92, .86, 1, .8, .88, .8, .84][i];
  for (let j = 0; j < x.length; j++) out[Math.round(at * RATE) + j] += x[j] * strength * Math.min(1, j / fadeIn) * Math.min(1, (x.length - j) / fadeOut);
  at += LENGTH[i] + (i === 2 ? BREATH : 0);
});
const hum = tidy(filter(out, 'highpass=f=70,aecho=0.9:0.5:43|71:0.16|0.10'), { level: -23, after: .4 }); // a small warm room
write('public/snd/hum.mp3', hum, 96);
console.log(`public/snd/hum.mp3  ${seconds(hum).toFixed(1)} s, sung from notes at ${keys.map(k => k.toFixed(2)).join(', ')}`);
