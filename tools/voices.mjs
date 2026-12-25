// Turns raw recordings into the game's voice files: "npm run voices". Afterwards run "npm run lines".
//   models-raw/voice/s1a.mp3   ->   public/voice/s1a.mp3   (one channel, no silence, all equally loud)
// The parrot is made here from Dhruva's own lines, so it really does repeat him.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { read, write, filter, tidy, cut, join, seconds } from './sound.mjs';
import { readScript } from './lines.mjs';

const RAW = 'models-raw/voice/', OUT = 'public/voice/', SPOKEN = 'tools/spoken.json';

// What the parrot says: the line he is mocking, the words he picks, and how often he says them.
// The words are found with the timing file that comes with the recording (ask fal for `timestamps`).
const PARROT = {
  s1g: { from: 's1f', words: 'green one', times: 2 },
  s1l: { from: 's1k', words: 'meant to be black', times: 1 },
  s1o: { from: 's1n', words: 'send for somebody', times: 1 },
};
const SQUAWK = 'rubberband=pitch=1.498:tempo=1.06,vibrato=f=24:d=0.22,highpass=f=520,equalizer=f=2600:t=q:w=1.1:g=7,asoftclip=type=tanh:threshold=0.55,lowpass=f=8200';

mkdirSync(OUT, { recursive: true });
const script = readScript(), spoken = existsSync(SPOKEN) ? JSON.parse(readFileSync(SPOKEN, 'utf8')) : {};
const save = (id, x) => {
  write(`${OUT}${id}.mp3`, x);
  spoken[id] = script[id].text;
  console.log(`${id}  ${seconds(x).toFixed(1)} s  ${script[id].text}`);
};

for (const file of readdirSync(RAW).sort()) {
  const id = file.replace('.mp3', '');
  if (!file.endsWith('.mp3') || !script[id] || PARROT[id]) continue;
  save(id, tidy(read(RAW + file)));
}

for (const [id, { from, words, times }] of Object.entries(PARROT)) {
  if (!existsSync(`${RAW}${from}.mp3`)) continue;
  const timing = JSON.parse(readFileSync(`${RAW}${from}.json`, 'utf8'));
  const letters = timing.flatMap(t => t.characters), starts = timing.flatMap(t => t.character_start_times_seconds), ends = timing.flatMap(t => t.character_end_times_seconds);
  const at = letters.join('').lastIndexOf(words);
  const said = cut(read(`${RAW}${from}.mp3`), starts[at] - .02, ends[at + words.length - 1] + .06);
  const bird = tidy(filter(said, SQUAWK), { level: -20, after: .05 });
  save(id, join(...Array.from({ length: times }, (_, k) => k ? [.13, bird] : [bird]).flat(), .08));
}
writeFileSync(SPOKEN, JSON.stringify(spoken, null, 1) + '\n');
