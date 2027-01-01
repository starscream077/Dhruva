// The order of the scenes, the journey that is being played, the hidden deeds, and say(), which speaks a line from the script.
import { LINES } from './lines.js';
import { journeys, keepJourney, emptyJourney } from './save.js';

// `place` is the file in src/places/ where a scene happens. A scene counts as built once it says so here.
// `voice` is the word on the Voice button when it begins; without it, Command.
// `scroll` is painted first (see `books` in main.js), `last` afterwards. `way`: what stands on the screen while it loads. `silent`: no mist and no birds on the way there.
// `busy`: no lessons in walking, there is no time for them.
// `points`: the safe points inside a scene, not more than about three minutes apart, with what stands after the name of the scene in the list of journeys.
// The scene calls ctx.safe('fire') when one is reached, and begins there when ctx.at says so.
// `waits` instead of `built`: not finished yet. It opens with "?scene=..." and nowhere else.
// Every new scene, point and deed also needs its number at the END of the lists in journey.code.js. Names are never changed: old saves know them.
export const SCENES = [
  { id: 'scroll', chapter: 1, name: 'The painted scroll', way: 'An old scroll is being unrolled', scroll: 'first', built: true },
  { id: 'camp', chapter: 1, name: 'Nobody comes', way: 'The forest grows dark', place: 'camp', built: true, points: { fire: '', hut: '' } },
  { id: 'river', chapter: 1, name: 'The river', way: 'He follows the sound of water', place: 'river', built: true, points: { tree: '', pond: '' } },
  { id: 'snare', chapter: 1, name: 'The snare', way: 'Back to the camp, and very hungry', place: 'camp', built: true },
  { id: 'storm', chapter: 1, name: 'The temple in the storm', way: 'The wind is rising', place: 'temple', voice: 'Ask', built: true, points: { flame: '', tend: '' } },
  { id: 'star', chapter: 1, name: 'The star', way: 'Up, to where the trees end', place: 'hill', voice: 'Ask', built: true, points: { seat: '' } },
  { id: 'war', chapter: 1, name: 'The war', way: 'Drums, very far away', place: 'gate', voice: 'Ask', scroll: 'war', silent: true, busy: true, built: true, points: { great: '' } },
  { id: 'dawn', chapter: 1, name: 'Dawn', way: 'Somewhere, a bird wakes up', place: 'hill', voice: 'Bow', last: 'last', silent: true, busy: true, built: true },
  { id: 'ashram', chapter: 2, name: 'The yard', way: 'Two days of walking, in the rain', place: 'ashram', voice: 'Bow', scroll: 'road', busy: true, built: true, points: { sweep: '', cow: 'the first day', yoke: 'the first day', cook: 'the first evening', second: 'the second day', flour: 'the second day', third: 'the third day', blind: 'the third day', night1: 'the first night', night2: 'the second night', night3: 'the third night', dawn: 'the last morning', water: 'the last morning', leaves: 'the last morning' }, last: 'flame' },
  { id: 'village', chapter: 3, name: 'The harvest', way: 'He follows the river down', place: 'village', voice: 'Bow', scroll: 'harvest', busy: true, built: true, points: { floor: 'the harvest', cook: 'the evening', meal: 'the evening', games: 'the next morning', match: 'the next morning' } },
  { id: 'visitors', chapter: 3, name: 'The night visitors', way: 'A night, and something in the millet', place: 'village', voice: 'Bow', silent: true, busy: true, built: true, points: { riders: 'two nights later', field: 'two nights later' } },
  { id: 'lamps', chapter: 3, name: 'The night of the lamps', way: 'The darkest night of autumn', place: 'village', voice: 'Bow', silent: true, busy: true, built: true, points: { swarm: 'the festival', leaves: 'the last morning' }, last: 'north' },
];
if (import.meta.env?.DEV && globalThis.__open) for (const s of SCENES) if (s.waits) { s.waits = false; s.built = true; } // for tests: as if everything were finished
// Only for trying: they belong to no story.
const PRACTICE = [{ id: 'bow', name: 'The bow', place: 'camp' }, { id: 'demon', name: 'The small demon', place: 'camp' }].map(p => ({ ...p, practice: true }));
const practice = id => PRACTICE.find(p => p.id === id);
export const sceneById = id => practice(id) ?? SCENES.find(s => s.id === id);
export const sceneAfter = id => practice(id) || sceneById(id)?.waits ? undefined : SCENES.slice(SCENES.findIndex(s => s.id === id) + 1).find(s => s.built);

// ---------- test links ----------
// "?scene=river" at the end of the address opens that scene from the title, "&at=pond" at one of its safe points (some scenes know more such moments),
// "&helped=monkey" as if he had helped just that one in Chapter 1 (or parrot, elephant, "monkey,parrot", none).
// Behind such a link everything is only pretended: no journey is changed, whatever happens there.
const address = new URLSearchParams(globalThis.location?.search), HELPED = { parrot: 'parrotFed', monkey: 'monkeyKind', elephant: 'elephantClean' };
export const trial = address.has('scene');
export const askedMode = trial && address.get('mode'); // "&mode=story": Dhruva walks by himself (storymode.js)
export function askedScene() {
  const id = address.get('scene'), at = address.get('at');
  if (!id) return {};
  const scene = sceneById(id);
  if (scene?.id === 'war' && at === 'watch') return { scene: { ...scene, name: 'The ones who watch' }, at };
  if (scene) return { scene, at };
  return { problem: `There is no scene "${id}". Try: ${SCENES.map(s => s.id).join(', ')}.` };
}

// ---------- the journey that is being played ----------
// `now` is the journey itself. While a scene is only played again, or behind a test link, nothing is written into it: what he does then is
// kept in `acted` and forgotten afterwards. Whoever plays on from there and comes to the point where his journey stands, is on it again.
let place = -1, now = emptyJourney(), acted = null;
const pretend = () => { acted = { ...now.deeds }; };
const written = () => { if (place < 0) place = Math.max(0, journeys().indexOf(null)); now.played = Date.now(); keepJourney(place, now); };

// Where a journey goes on: { scene, at, bits }. null: everything that exists has been played, or it was saved by a newer version of the game.
export function target(j) {
  if (!j) return null;
  const built = SCENES.filter(s => s.built), first = chapter => built.find(s => s.chapter === chapter), scene = built.find(s => s.id === j.scene);
  if (scene) return j.at && scene.points && j.at in scene.points ? { scene, at: j.at, bits: j.bits } : { scene, at: null, bits: 0 };
  const start = first(j.scene || !j.ended.length ? j.chapter : Math.max(...j.ended) + 1); // that scene no longer exists: from the start of its chapter
  return start ? { scene: start, at: null, bits: 0 } : null;
}
// what the list of journeys says about one
export function describe(j) {
  const to = target(j), done = !j.scene && j.ended.length ? Math.max(...j.ended) : 0;
  if (to) { const day = to.at ? to.scene.points[to.at] : ''; return `Chapter ${to.scene.chapter}, ${to.scene.name}${day ? ', ' + day : ''}`; }
  return done ? `Chapter ${done}, finished` : `Chapter ${j.chapter}`;
}
// the journey that was played last: one that can go on, if there is any
export function latest() {
  const all = journeys(), order = all.map((j, i) => i).filter(i => all[i]).sort((a, b) => (all[b].played ?? 0) - (all[a].played ?? 0));
  return order.find(i => target(all[i])) ?? order[0] ?? -1;
}
function choose(i) { place = i; now = journeys()[i] ?? emptyJourney(); acted = null; }
// From now on this journey is played, from where it stands.
export function goOnWith(i) { choose(i); return target(now); }
// A new one. It is written down when its first scene begins, and only then is an older one in this place gone.
export function newJourney(i) { choose(i); now = emptyJourney(); }
export function playAgain() { if (!acted) pretend(); }
export const playing = { get place() { return place; }, get journey() { return now; }, get pretends() { return !!acted; } };
export const reachedScenes = () => SCENES.filter(s => s.built && now.reached.includes(s.id));

choose(latest());
if (trial) {
  pretend();
  if (address.get('at') === 'watch' || address.has('helped')) acted = Object.fromEntries((address.get('helped') ?? '').split(',').filter(n => HELPED[n]).map(n => [HELPED[n], true]));
}

// Call at the start of every scene, and at every safe point in it. This is what the player comes back to.
export function reach(id, at = null, bits = 0) {
  const scene = sceneById(id);
  if (at && !(at in (scene.points ?? {}))) throw new Error(`unknown safe point ${at} in ${id}`);
  if (trial || !scene.built) return;
  if (acted) {
    const to = target(now);
    if (to?.scene !== scene || to.at !== at) return;
    acted = null; // he has caught up with his journey
  }
  Object.assign(now, { chapter: scene.chapter, scene: id, at, bits });
  if (!now.reached.includes(id)) now.reached.push(id);
  written();
}
// The chapter is over. Says whether this journey has finished it for the first time.
export function finished(chapter) {
  if (trial || acted) return false;
  const first = !now.ended.includes(chapter);
  if (first) now.ended.push(chapter);
  Object.assign(now, { chapter, scene: null, at: null, bits: 0 });
  written();
  return first;
}
// he stops playing: this is when it was last played
export function rests() { if (!trial && !acted && now.reached.length) written(); }

// Hidden deeds (GAMEPLAY.md, section 5). Saved quietly. Nothing on screen may ever mention them.
export const DEEDS = ['parrotFed', 'elephantClean', 'monkeyKind', 'askedPond', 'thankedTree', 'spokeInRhyme', 'coalGiven', 'metBalu', 'metGopal', 'metTara', 'metBhima', 'metHari', 'metKamala', 'metSavitri', 'namesLearned', 'herdLed', 'grainGiven', 'metAnna'];
export const deeds = () => acted ?? now.deeds;
export function doDeed(name) {
  if (!DEEDS.includes(name)) throw new Error('unknown deed ' + name);
  if (deeds()[name]) return;
  deeds()[name] = true;
  if (!trial && !acted) written();
}
export const hasDone = name => !!deeds()[name];

const SPEAKERS = { N: 'Storyteller', D: 'Dhruva', P: 'Parrot', K: 'King', Y: 'Yaksha', S: 'Soldier', G: 'Sage', DK: 'Demon King', SG: 'Sage', ND: 'Nandan', GS: 'Grumpy sage', CH: 'Small demon', GP: 'Gopal', TR: 'Tara', BH: 'Bhima', BL: 'Balu', HR: 'Hari', KM: 'Kamala', SV: 'Savitri', OW: 'Anna', BJ: 'Rider' };
// Whoever has not told him his name yet has none in the subtitles either: the deed that changes it, and what stands there until then
const STRANGERS = { GP: ['metGopal', 'Headman'], TR: ['metTara', 'Potter'], BH: ['metBhima', 'Thin man'], BL: ['metBalu', 'Boy'], HR: ['metHari', 'Cartman'], KM: ['metKamala', 'Weaver'], SV: ['metSavitri', 'Woman at the well'], OW: ['metAnna', 'Old woman'] };

// say('s1a') shows the subtitle and plays the voice, if it has been recorded. Gives back how long the line takes, in seconds.
// `as` is the name of another recording of the same line, for example 's1a_frog'; the usual one is played if that is missing.
export function createSay({ sound, hud }) {
  return function say(id, as = id) {
    const line = LINES[id];
    if (!line) throw new Error('no line ' + id);
    const seconds = line.voice ?? 1.4 + line.text.length * .06; // without a voice, long enough to read
    const [met, stranger] = STRANGERS[line.who] ?? [];
    hud.subtitle(met && !hasDone(met) ? stranger : SPEAKERS[line.who], line.text, seconds + .5);
    if (line.voice) sound.speak(sound.has('voice/' + as) ? as : id);
    return seconds;
  };
}
// the voice files for some lines, for sound.load()
export const voicesOf = ids => ids.filter(id => LINES[id].voice).map(id => 'voice/' + id);
