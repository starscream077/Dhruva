// Reads every spoken line from the tables in docs/STORY.md and writes src/lines.js: "npm run lines".
// So the script lives in one place. Change a line in STORY.md, run this, and the subtitle follows.
// It also says which recordings no longer match what is written.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const STORY = 'docs/STORY.md', CHAPTERS = readdirSync('docs/chapters').sort().map(file => 'docs/chapters/' + file), // of these only what has been recorded goes into the game
   BUILT = 2, // lines of later chapters go into src/lines.later.js, which the game does not load
   SPARE = ['0a08', '0a12'], // spare lines that a finished chapter uses
   NOW = /^3[abcd]\d/, // spoken in a scene that is being built, and can be tried with a test link
   VOICE = 'public/voice/', SPOKEN = 'tools/spoken.json';

// { s0a: { who: 'N', text: 'In Anandarajya, ...' }, ... } in the order of the story
export function readScript() {
  const lines = {};
  for (const file of [STORY, ...CHAPTERS]) for (const row of readFileSync(file, 'utf8').split('\n')) {
    const cells = row.split('|').map(c => c.trim());
    if (cells.length < 5 || !/^(s\d+[a-z]+|\d[a-z]\d+[a-z]?)$/.test(cells[1])) continue;
    const said = cells[3]
      .replace(/\*?\((?:[^()]|\([^()]*\))*\)\*?/g, ' ') // stage directions and answers stand in brackets
      .replace(/\*\*?/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const [, who, text] = said.match(/^([A-Z]{1,2}):\s*(.+)$/) ?? [];
    if (!who && !said) continue; // a line that only says what happens
    if (!who) { console.log(`! ${cells[1]}: no speaker found in "${cells[3]}"`); continue; }
    if (lines[cells[1]]) console.log(`! ${cells[1]} appears twice`);
    lines[cells[1]] = { who, text };
  }
  return lines;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const script = readScript(), spoken = existsSync(SPOKEN) ? JSON.parse(readFileSync(SPOKEN, 'utf8')) : {};
  const quote = s => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  let voiced = 0;
  const row = ([id, { who, text }]) => {
    const file = `${VOICE}${id}.mp3`;
    let voice = 0;
    if (existsSync(file)) {
      voice = +(statSync(file).size * 8 / 64000).toFixed(1); // the files are always 64 kbit a second
      voiced++;
      if (spoken[id] !== text) console.log(`! ${id} was changed after it was recorded. Record it again:\n    said    ${spoken[id]}\n    script  ${text}`);
    }
    return `  ${/^\d/.test(id) ? `'${id}'` : id}: { who: '${who}', text: ${quote(text)}${voice ? `, voice: ${voice}` : ''} },`;
  };
  const wanted = Object.entries(script).filter(([id]) => id.startsWith('s') || NOW.test(id) || existsSync(`${VOICE}${id}.mp3`)), later = ([id]) => /^\d/.test(id) && !(+id[0] >= 1 && +id[0] <= BUILT) && !SPARE.includes(id) && !NOW.test(id);
  const rows = wanted.filter(line => !later(line)).map(row), laterRows = wanted.filter(later).map(row);
  writeFileSync('src/lines.later.js', `// Made by "npm run lines". Nothing loads this file yet, so nobody downloads it, and nobody downloads the recordings that belong to it.
export const LATER = {
${laterRows.join('\n')}
};
`);
  writeFileSync('src/lines.js', `// Made by "npm run lines" from the tables in docs/STORY.md. Do not edit here: change the line there and run it again.
// voice: length of public/voice/<id>.mp3 in seconds; left out while a line has no recording.
export const LINES = {
${rows.join('\n')}
};
`);
  console.log(`src/lines.js: ${rows.length} lines, src/lines.later.js: ${laterRows.length}; ${voiced} with a voice`);
}
