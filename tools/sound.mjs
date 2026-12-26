// Small helpers for the sound tools. They need ffmpeg: "sudo apt install ffmpeg", or set FFMPEG to where it is.
import { execFileSync } from 'node:child_process';

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const RATE = 44100;

function run(args, input) {
  try { return execFileSync(FFMPEG, ['-v', 'error', ...args], { input, maxBuffer: 1 << 30 }); } catch (e) {
    if (e.code === 'ENOENT') { console.log('ffmpeg is missing. Run:  sudo apt install ffmpeg'); process.exit(1); }
    throw e;
  }
}
const floats = b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const bytes = x => Buffer.from(x.buffer, x.byteOffset, x.byteLength);

// one channel of numbers from -1 to 1
export const read = (file, filter) => floats(run(['-i', file, ...(filter ? ['-af', filter] : []), '-ac', '1', '-ar', RATE, '-f', 'f32le', '-']));
export const filter = (x, how) => floats(run(['-f', 'f32le', '-ar', RATE, '-ac', '1', '-i', '-', '-af', how, '-ac', '1', '-ar', RATE, '-f', 'f32le', '-'], bytes(x)));
export const write = (file, x, kbps = 64) => run(['-y', '-f', 'f32le', '-ar', RATE, '-ac', '1', '-i', '-', '-ac', '1', '-b:a', kbps + 'k', file], bytes(x));

export const seconds = x => x.length / RATE;
export const cut = (x, from, to) => x.slice(Math.max(0, Math.round(from * RATE)), Math.round(to * RATE));

// loudness in decibels, leaving out the pauses
export function loudness(x) {
  const n = 882, parts = [];
  for (let i = 0; i + n <= x.length; i += n) { let e = 0; for (let j = 0; j < n; j++) e += x[i + j] ** 2; parts.push(e / n); }
  const loud = parts.filter(p => p > Math.max(...parts) / 1000);
  return 10 * Math.log10(loud.reduce((a, b) => a + b, 0) / loud.length || 1e-12);
}

// cuts the silence off both ends, fades the cuts, and brings the voice to the same loudness as all the others
export function tidy(x, { level = -19, before = .04, after = .16 } = {}) {
  const n = 441, parts = [];
  for (let i = 0; i + n <= x.length; i += n) { let e = 0; for (let j = 0; j < n; j++) e += x[i + j] ** 2; parts.push(Math.sqrt(e / n)); }
  const floor = Math.max(...parts) * .02;
  const first = parts.findIndex(p => p > floor), last = parts.findLastIndex(p => p > floor);
  const y = cut(x, first * n / RATE - before, (last + 1) * n / RATE + after);
  const gain = 10 ** ((level - loudness(y)) / 20), edge = RATE * .012;
  for (let i = 0; i < y.length; i++) {
    const v = y[i] * gain * Math.min(1, i / edge, (y.length - 1 - i) / (edge * 6));
    y[i] = Math.abs(v) < .7 ? v : Math.sign(v) * (.7 + .28 * Math.tanh((Math.abs(v) - .7) / .28)); // round off peaks instead of clipping them
  }
  return y;
}

export function join(...parts) { // numbers are pauses in seconds
  const all = parts.map(p => typeof p === 'number' ? new Float32Array(Math.round(p * RATE)) : p);
  const out = new Float32Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

// the pitch of a steady note, as a piano key number (69 is the A of 440 Hz)
export function pitch(x) {
  const mid = x.length >> 1, win = 4096;
  let best = 0, lag = 0;
  const at = l => { let c = 0, a = 0, b = 0; for (let j = 0; j < win; j++) { const p = x[mid - win / 2 + j], q = x[mid - win / 2 + j + l]; c += p * q; a += p * p; b += q * q; } return c / Math.sqrt(a * b); };
  for (let l = 110; l < 600; l++) { const c = at(l); if (c > best + .01) { best = c; lag = l; } }
  const [p, q, r] = [at(lag - 1), at(lag), at(lag + 1)];
  return 69 + 12 * Math.log2(RATE / (lag + (p - r) / (2 * (p - 2 * q + r))) / 440);
}

// Phones and laptops can hardly play anything below 200 Hz, and that is where nearly all of a big drum or a giant's step is. So its overtones are added,
// made out of the sound itself: a small speaker plays those, and the ear hears the deep sound in them. `bite` is how loud they are.
export function forSmallSpeakers(x, bite) {
  const top = loudness(x), push = 10 ** ((-9 - top) / 20) * 2.4, y = filter(x, 'lowpass=f=420');
  for (let i = 0; i < y.length; i++) { const v = y[i] * push; y[i] = Math.tanh(v + .35 * v * v); }
  const over = filter(y, 'highpass=f=230,highpass=f=230,lowpass=f=2600'), skin = filter(x, 'highpass=f=260'); // `skin`: what the recording itself has up there
  const k = 10 ** ((top + bite - loudness(over)) / 20);
  const out = new Float32Array(Math.min(x.length, over.length, skin.length));
  for (let i = 0; i < out.length; i++) out[i] = x[i] + over[i] * k + skin[i] * 1.5;
  return out;
}
