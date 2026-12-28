// Turns raw recordings into the game's voice files: "npm run voices". Afterwards run "npm run lines".
//   models-raw/voice/s1a.mp3   ->   public/voice/s1a.mp3   (one channel, no silence, all equally loud)
// The parrot is made here from Dhruva's own lines, so it really does repeat him. So is his voice as a frog, and the wet stone around the Yaksha.
// "npm run voices -- s2a s2b" makes only these.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { read, write, filter, tidy, cut, join, seconds } from './sound.mjs';
import { readScript } from './lines.mjs';

const RAW = 'models-raw/voice/', OUT = 'public/voice/', SPOKEN = 'tools/spoken.json';

// What the parrot says: the line he is mocking, the words he picks, and how often he says them.
// The words are found with the timing file that comes with the recording (ask fal for `timestamps`).
const SASH = [2.12, 3.22], HELP = [.08, 1.15], MIND = [.2, 1.04], THINK = [.96, 1.95];
const PARROT = {
  s1g: { from: 's1f', words: 'green one', times: 2 },
  s1l: { from: 's1k', words: 'meant to be black', times: 1 },
  s1o: { from: 's1n', words: 'send for somebody', times: 1 },
  s2f: { from: 's2e', words: 'come back here', times: 1 },
  s7d: { from: 's7c', words: 'need any help', times: 2 },
  '2a04': { from: '2a03', words: ['Great one', 'No'], times: 2 }, // two pieces, one after the other
  '2c05': { from: 's1k', words: 'meant to be black', times: 1 },
  // without a timing file: the seconds in the raw recording
  '5c03': { from: '5c02', at: SASH, times: 2 },
  '5d05': { from: '5c02', at: SASH, times: 1 },
  '6g04': { from: '6a09', at: HELP, times: 1, level: -27 },
  '7b03': { from: '7b02', at: MIND, times: 2 },
  '7g07': { from: '7g06', at: THINK, times: 2 },
};
const SQUAWK = 'rubberband=pitch=1.498:tempo=1.06,vibrato=f=24:d=0.22,highpass=f=520,equalizer=f=2600:t=q:w=1.1:g=7,asoftclip=type=tanh:threshold=0.55,lowpass=f=8200';

// Recordings where he says it twice: only these seconds are used. Several pieces are put together, with a short breath between them.
const PART = { s2la: [0, .95], s2ma: [0, 1.85], s3d: [0, 1.95], s3e: [0, 1.3], s4e: [0, 1.8], s4i: [2.6, 9], s5a: [.85, 9], s5c: [1.75, 9], s5g: [1.35, 9], s6f: [0, 1.05], s6g: [1.55, 9], s6h: [1.5, 9], s6i: [4.0, 5.8], s6l: [1.95, 9], s6o: [1.75, 9], s6p: [1.9, 9], s7a: [0, 2.5], '2b05': [0, 2.25], '2c02': [0, 3.7], '2c22': [[0, 1.80], [4.52, 6.25]], '2c23': [1.52, 9], '2c25': [1.66, 9], '2c07': [0, 4.95], '2d03': [0, 4.25], '2d05': [1.05, 9], '2d06': [1.05, 9], '2e01': [6.40, 99], '2e07': [1.80, 9], '2e11': [1.18, 9], '2f04': [3.18, 9.25], '2f06': [0, 2.35], '2f08': [0, 5.75], '2f10': [0, 1.40], '2f11': [0, 1.30] };
Object.assign(PART, Object.fromEntries(Object.entries(JSON.parse(readFileSync('tools/parts.json', 'utf8'))).map(([id, { parts, pause }]) => [id, Object.assign(parts, { pause })])));
// What he only mutters to himself is quieter than what he says.
const MUTTERED = ['2c20', '2c21', '2c22', '2c23', '2c24', '2c25', '2c26', '2c27', '2c28', '2c29', '2c30', '2c31', '2c32', '2c33', '2e09', '2e10', '2e11', '2e12', '2e13', '2e14', '2f12', '2f13',
  '3c20', '3c21', '3c22', '3c23', '3d20', '3d21', '3e20', '4b20', '4b21', '4d20', '4f20', '4f21', '5b20', '5c20', '5c21', '5c22', '5d20', '5d21', '5d22', '6d20', '6f20', '6f21', '7b20', '7c20', '7d20', '7e20', '7g20', '8b20', '8d20', '8e22', '8f20', '8f21', '8h20'], MUTTERS = -23.5; // decibels; everybody else speaks at -19
// What he can say as a frog: his orders, and what he says when he notices. Each becomes a second file, for example s1c_frog.mp3
const FROG = ['s1c', 's1d', 's1e', 's1f', 's2r', 's2s', 's2t', 's2u', 's2y'], ALWAYS_FROG = ['s2z'];
const CROAKY = 'rubberband=pitch=0.72:formant=shifted,tremolo=f=27:d=0.82,vibrato=f=6:d=0.25,highpass=f=150,equalizer=f=750:t=q:w=1.2:g=7,asoftclip=type=tanh:threshold=0.6,lowpass=f=5200';
// What drifts past while he meditates: old lines, thin and far away. Each becomes a second file, for example s1d_far.mp3
const FAR = ['s1d', 's1h', 's0f', 's0h', '4d01'];
const DISTANT = 'highpass=f=380,lowpass=f=2600,aecho=0.8:0.75:97|211|383|640|910:0.42|0.34|0.26|0.18|0.11';
// The Yaksha speaks from the hollow behind the waterfall.
const HOLLOW = 'highpass=f=90,aecho=0.9:0.8:43|91|157|241|367:0.30|0.24|0.18|0.13|0.08,lowpass=f=7800';

// Lines that the parrot says of his own accord: spoken by Dhruva, squawked by him.
const BIRD = ['s6c', '2b01', '2c12', '3c10', '3e06', '4b03', '6a09'], AS_LOUD_AS_HE_CAN = ['4b03'];
// He himself without words. They have no line in the script.
const WORDLESS = ['0c01', '0c02', '0c03', '0c04', '0c05', '0c06', '0c07'];
// The one who stands higher than the wall: lower than any man, with a little of a great empty place around him.
const VAST = 'rubberband=pitch=0.76:formant=shifted,equalizer=f=170:t=q:w=1:g=5,aecho=0.9:0.8:71|163|311|523:0.34|0.26|0.18|0.11';
const PLAIN = ['8g12']; // here without it, as the author chose
// The smallest demon: a small voice, made smaller still. It is cold.
const SMALL = 'highpass=f=90,rubberband=pitch=1.26:formant=shifted';
// The sage is not there; only his voice is. Later only in these lines.
const AWAY = ['3f08', '5f02', '7g09'];
const INWARD = 'highpass=f=140,aecho=0.9:0.7:61|149|283:0.26|0.17|0.09';

mkdirSync(OUT, { recursive: true });
const script = readScript(), spoken = existsSync(SPOKEN) ? JSON.parse(readFileSync(SPOKEN, 'utf8')) : {};
const save = (id, x) => {
  write(`${OUT}${id}.mp3`, x);
  spoken[id] = script[id].text;
  console.log(`${id}  ${seconds(x).toFixed(1)} s  ${script[id].text}`);
};

const only = process.argv.slice(2), wanted = id => !only.length || only.includes(id);
const croak = read('models-raw/sound/croak.mp3');
const asFrog = x => join(tidy(filter(x, CROAKY), { after: .05 }), .10, tidy(croak, { level: -21, after: .1 })); // and one croak that slips out at the end
for (const file of readdirSync(RAW).sort()) {
  const id = file.replace('.mp3', '');
  if (!file.endsWith('.mp3') || (!script[id] && !WORDLESS.includes(id)) || PARROT[id] || !wanted(id)) continue;
  const raw = read(RAW + file), part = PART[id] ?? [0, 1e4], x = Array.isArray(part[0]) ? join(...part.flatMap((p, i) => i ? [part.pause ?? .38, cut(raw, ...p)] : [cut(raw, ...p)])) : cut(raw, ...part);
  if (WORDLESS.includes(id)) write(`${OUT}${id}.mp3`, tidy(x));
  else if (script[id].who === 'Y') save(id, tidy(filter(tidy(x, { after: .7 }), HOLLOW), { after: .45 }));
  else if (BIRD.includes(id)) save(id, tidy(filter(x, SQUAWK), { level: AS_LOUD_AS_HE_CAN.includes(id) ? -14.5 : -18, after: .05 }));
  else if (script[id].who === 'CH') save(id, tidy(filter(tidy(x, { after: .3 }), SMALL), { level: -21, after: .2 }));
  else if (script[id].who === 'DK' && !PLAIN.includes(id)) save(id, tidy(filter(tidy(x, { after: .9 }), VAST), { level: -17, after: .6 }));
  else if (script[id].who === 'G' || AWAY.includes(id)) save(id, tidy(filter(tidy(x, { after: .6 }), INWARD), { after: .4 }));
  else save(id, ALWAYS_FROG.includes(id) ? asFrog(x) : tidy(x, MUTTERED.includes(id) ? { level: MUTTERS } : {}));
  if (FROG.includes(id)) write(`${OUT}${id}_frog.mp3`, asFrog(x));
  if (FAR.includes(id)) write(`${OUT}${id}_far.mp3`, tidy(filter(tidy(x, { after: 1.6 }), DISTANT), { level: -23, after: .6 }));
}

for (const [id, { from, words, times, at: seen, level = -20 }] of Object.entries(PARROT)) {
  if (!existsSync(`${RAW}${from}.mp3`) || !wanted(id)) continue;
  if (seen) {
    const bird = tidy(filter(cut(read(`${RAW}${from}.mp3`), ...seen), SQUAWK), { level, after: .05 });
    save(id, join(...Array.from({ length: times }, (_, k) => k ? [.13, bird] : [bird]).flat(), .08));
    continue;
  }
  const timing = JSON.parse(readFileSync(`${RAW}${from}.json`, 'utf8'));
  const letters = timing.flatMap(t => t.characters), starts = timing.flatMap(t => t.character_start_times_seconds), ends = timing.flatMap(t => t.character_end_times_seconds);
  const birds = [words].flat().map(piece => {
    const at = letters.join('').lastIndexOf(piece), said = cut(read(`${RAW}${from}.mp3`), starts[at] - .02, ends[at + piece.length - 1] + .06);
    return tidy(filter(said, SQUAWK), { level: -20, after: .05 });
  });
  save(id, join(...Array.from({ length: times }, () => birds).flat().flatMap((bird, k) => k ? [.13, bird] : [bird]), .08));
}
writeFileSync(SPOKEN, JSON.stringify(spoken, null, 1) + '\n');
