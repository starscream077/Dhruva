// Plays the drums: "npm run drums". It makes three things: war_drums, the march that comes nearer; war_march, the same without an end, for the
// background; and war_burst_1 to _4, short bursts for the great moments, cut out of a second recording (models-raw/sound/war_drums_2.mp3).
// Out of one real, heavy strike (from models-raw/sound/war_drums.mp3) comes a slow march for many drummers:
// far away beyond the plain at first, then nearer and heavier. Always on the beat and never quick, so that nobody wants to dance.
import { read, write, filter, tidy, cut, loudness, seconds, forSmallSpeakers, RATE } from './sound.mjs';

const BEAT = 1.5;                            // seconds: 40 strikes a minute
const ONE = [.795, 1.87];                    // where the strike is in the recording
const LONG = 60;
const raw = read('models-raw/sound/war_drums.mp3', 'highpass=f=38'), strike = cut(raw, ...ONE), n0 = strike.length;
for (let i = 0; i < n0; i++) strike[i] *= Math.min(1, i / (RATE * .002), (n0 - i) / (RATE * .30));
// the same drum, larger: deeper and longer
const larger = semitones => filter(strike, `asetrate=${Math.round(RATE * 2 ** (semitones / 12))},aresample=${RATE}`);
const DRUM = { high: larger(0), middle: larger(-3), deep: larger(-7), giant: larger(-12) };

const near = new Float32Array((LONG + 6) * RATE), far = new Float32Array(near.length);
let seed = 7;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function hit(track, name, t, strength, men = 1) { // `men` strike together, but never at quite the same moment
  const x = DRUM[name];
  for (let m = 0; m < men; m++) {
    const at = Math.round((t + (m ? (chance() - .35) * .055 : 0)) * RATE), k = strength * (m ? .5 + .3 * chance() : 1) / Math.sqrt(men);
    for (let i = 0; i < x.length && at + i < track.length; i++) if (at + i >= 0) track[at + i] += x[i] * k;
  }
}
for (let b = 0; b * BEAT < LONG - 3; b++) {
  const t = .4 + b * BEAT, k = t / LONG, close = Math.max(0, Math.min(1, (k - .22) / .55)), men = 1 + Math.round(7 * close);
  if (k < .28 && b % 2) continue; // far away only every second one is heard
  const strength = .45 + .55 * close, first = b % 4 === 0;
  for (const [track, share] of [[far, 1 - .75 * close], [near, close ** 1.3]]) {
    hit(track, 'middle', t, strength * share, men);
    hit(track, 'giant', t, (first ? 1 : .75) * strength * share, Math.min(3, men));
    if (k > .42 && b % 2) hit(track, 'deep', t + BEAT / 2, .50 * strength * share, Math.min(4, men)); // a second row answers
    if (k > .62 && b % 4 === 3) hit(track, 'high', t + BEAT * .84, .42 * strength * share, men);      // one step before the heavy one
  }
}
const plain = filter(far, 'lowpass=f=420,lowpass=f=900,aecho=0.8:0.8:170|290|430|680|990:0.45|0.38|0.30|0.22|0.14'), gate = filter(near, 'aecho=0.9:0.8:90|210|370|610:0.22|0.18|0.13|0.08');
const all = new Float32Array(Math.min(plain.length, gate.length));
for (let i = 0; i < all.length; i++) { const k = Math.min(1, i / RATE / (LONG * .85)); all[i] = (plain[i] * .8 + gate[i]) * (.22 + .78 * k ** 1.4); }
const drums = tidy(forSmallSpeakers(all, -7), { level: -17, before: .1, after: 1.2 });
write('public/snd/war_drums.mp3', drums, 112);
console.log(`public/snd/war_drums.mp3  ${seconds(drums).toFixed(1)} s, one strike of ${seconds(strike).toFixed(2)} s`);

// ---------- the same march without an end ----------
const BEATS = 16, ROUND = BEATS * BEAT, loop = new Float32Array(Math.ceil((ROUND * 3 + 4) * RATE));
for (let b = 0; b < BEATS * 3; b++) {
  const t = b * BEAT, k = b % BEATS;
  if (k === 0) seed = 11; // every round is played exactly the same, or one would hear the join
  hit(loop, 'middle', t, .85, 5);
  hit(loop, 'giant', t, k % 4 ? .8 : 1, 3);
  if (k % 2) hit(loop, 'deep', t + BEAT / 2, .45, 4);
  if (k % 8 === 7) hit(loop, 'high', t + BEAT * .84, .40, 5);
}
const rolling = filter(loop, 'aecho=0.9:0.8:110|230|390|610:0.26|0.20|0.14|0.09'), round = cut(forSmallSpeakers(rolling, -6), ROUND - .2, ROUND * 2 + .2); // the second round, which already has the echo of the first; .2 s more on both sides, see src/audio.js
const gain = 10 ** ((-16 - loudness(round)) / 20);
for (let i = 0; i < round.length; i++) round[i] = Math.tanh(round[i] * gain * 1.1) / 1.1;
write('public/snd/war_march.mp3', round, 96);
console.log(`public/snd/war_march.mp3  ${ROUND} s, without an end`);

// ---------- bursts ----------
const second = read('models-raw/sound/war_drums_2.mp3');
[0, 20, 32, 40].forEach((from, i) => { // each begins on a full four seconds and rings on into the pause
  const x = forSmallSpeakers(cut(second, from + .03, from + 3.7), -4), n = x.length;
  for (let j = 0; j < n; j++) x[j] *= Math.min(1, (n - j) / (RATE * 1.2));
  write(`public/snd/war_burst_${i + 1}.mp3`, tidy(x, { level: -13, before: .01, after: .3 }), 96);
});
console.log('public/snd/war_burst_1 to _4.mp3');
