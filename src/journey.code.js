// A journey as a short code, DHRUVA-7K3M-..., to take it to another phone or PC. The small file holds the same code.
// It is a row of bits: version, chapter, scene, safe point, what the point has to know, scenes reached, deeds, chapters finished; then 20 bits
// that are worked out from all the others, so that a slip of the finger is noticed. Five bits make one character.
//
// A code written today must still be understood in years: THESE LISTS MAY ONLY GROW AT THEIR ENDS, also when something is taken out of the game.
const SCENES = ['scroll', 'camp', 'river', 'snare', 'storm', 'star', 'war', 'dawn', 'ashram', 'village', 'visitors', 'lamps'];
const POINTS = {
  camp: ['fire', 'hut'], river: ['tree', 'pond'], storm: ['flame', 'tend'], star: ['seat'], war: ['great'],
  ashram: ['sweep', 'cow', 'yoke', 'cook', 'second', 'flour', 'third', 'blind', 'night1', 'night2', 'night3', 'dawn', 'water', 'leaves'],
  village: ['floor', 'cook', 'meal', 'games', 'match'],
  visitors: ['riders', 'field'], lamps: ['swarm', 'leaves'],
};
const DEEDS = ['parrotFed', 'elephantClean', 'monkeyKind', 'askedPond', 'thankedTree', 'spokeInRhyme', 'coalGiven', 'metBalu', 'metGopal', 'metTara', 'metBhima', 'metHari', 'metKamala', 'metSavitri', 'namesLearned', 'herdLed', 'grainGiven', 'metAnna'];
export const NUMBERS = { SCENES, POINTS, DEEDS }; // a test checks that everything in story.js is in here

const VERSION = 1, SIGNS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U: they are too easy to misread
const HEAD = 'DHRUVA', CHECK = 20;

function check(bits) { // a CRC-32, of which 20 bits are kept
  let c = 0xffffffff;
  for (const b of bits) c = (c >>> 1) ^ ((c ^ b) & 1 ? 0xedb88320 : 0);
  return (~c >>> 0) >>> (32 - CHECK);
}
const put = (bits, value, wide) => { for (let i = wide; i--;) bits.push(value >>> i & 1); };

// null if there is something in this journey that has no number
export function toCode(j) {
  const bits = [], scene = SCENES.indexOf(j.scene) + 1, at = j.at ? (POINTS[j.scene]?.indexOf(j.at) ?? -1) + 1 : 0;
  if (j.scene && !scene) return null;
  put(bits, VERSION, 4);
  put(bits, Math.min(15, j.chapter), 4);
  put(bits, scene, 7);
  put(bits, at, 5);
  put(bits, at ? j.bits & 15 : 0, 4);
  const marks = (names, has, wide) => { const last = names.findLastIndex(has) + 1; put(bits, last, wide); for (const n of names.slice(0, last)) bits.push(has(n) ? 1 : 0); };
  marks(SCENES, n => j.reached.includes(n), 7);
  marks(DEEDS, n => j.deeds[n] === true, 6);
  for (let c = 1; c <= 8; c++) bits.push(j.ended.includes(c) ? 1 : 0);
  while ((bits.length + CHECK) % 20) bits.push(0); // always whole groups of four characters
  put(bits, check(bits), CHECK);
  let code = '';
  for (let i = 0; i < bits.length; i += 5) code += SIGNS[bits.slice(i, i + 5).reduce((n, b) => n * 2 + b, 0)];
  return [HEAD, ...code.match(/.{4}/g)].join('-');
}

const NEWER = { problem: 'newer' }, WRONG = { problem: 'wrong' };
function read(signs) {
  if (signs.length % 4 || signs.length < 16) return WRONG;
  const bits = [];
  for (const s of signs) { const n = SIGNS.indexOf(s); if (n < 0) return WRONG; put(bits, n, 5); }
  let i = 0;
  const take = wide => { let n = 0; while (wide--) n = n * 2 + (bits[i++] ?? 0); return n; }, body = bits.slice(0, -CHECK);
  i = body.length;
  if (take(CHECK) !== check(body)) return WRONG;
  i = 0;
  if (take(4) !== VERSION) return NEWER;
  const chapter = take(4), scene = take(7), at = take(5), points = POINTS[SCENES[scene - 1]] ?? [], j = { chapter, scene: SCENES[scene - 1] ?? null, at: points[at - 1] ?? null, bits: take(4), reached: [], deeds: {}, ended: [] };
  if (scene > SCENES.length || at > points.length) return NEWER;
  for (let n = take(7), k = 0; k < n; k++) if (take(1)) { if (!SCENES[k]) return NEWER; j.reached.push(SCENES[k]); }
  for (let n = take(6), k = 0; k < n; k++) if (take(1)) { if (!DEEDS[k]) return NEWER; j.deeds[DEEDS[k]] = true; }
  for (let c = 1; c <= 8; c++) if (take(1)) j.ended.push(c);
  if (i > body.length || !chapter || (!scene && !j.ended.length)) return WRONG;
  return { journey: j };
}

// Reads a code out of whatever was pasted: a whole message or the text of the file, small letters, spaces, an O instead of a zero.
// Gives { journey }, or { problem }: 'none' there is no code in it, 'wrong' it is damaged, 'newer' it comes from a newer version of the game.
export function fromCode(text) {
  const plain = String(text).slice(0, 20000).toUpperCase().replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-');
  const starts = [...plain.matchAll(/DHRUVA(?:[\s-]+(?=[0-9A-Z])|(?=\d))/g)].map(m => plain.slice(m.index + m[0].length));
  const bare = plain.replace(/[\s-]/g, '');
  if (!starts.length && /^[0-9A-Z]{16,120}$/.test(bare) && /\d/.test(bare)) starts.push(plain); // only the second half was copied
  let problem = 'none';
  for (const rest of starts) {
    const pieces = rest.split(/[^0-9A-Z-]/).filter(Boolean).slice(0, 40); // a messenger may have broken the line, or somebody typed spaces
    let signs = '';
    for (const piece of pieces) {
      signs += piece.replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
      const found = read(signs);
      if (found.journey) return found;
      if (found.problem === 'newer') return found;
    }
    if (/\d/.test(signs) || signs.length >= 16) problem = 'wrong';
  }
  return { problem };
}
