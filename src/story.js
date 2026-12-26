// The order of the scenes, the hidden deeds, and say(), which speaks a line from the script.
import { LINES } from './lines.js';
import { save, write } from './save.js';

// `place` is the file in src/places/ where a scene happens. A scene counts as built once it says so here.
// `voice` is the word on the Voice button when it begins; without it, Command.
// `scroll` is painted first (see `books` in main.js), `last` afterwards. `silent`: no mist and no birds on the way there.
// `busy`: no lessons in walking, there is no time for them.
export const SCENES = [
  { id: 'scroll', name: 'The painted scroll', scroll: 'first', built: true },
  { id: 'camp', name: 'Nobody comes', place: 'camp', built: true },
  { id: 'river', name: 'The river', place: 'river', built: true },
  { id: 'snare', name: 'The snare', place: 'camp', built: true },
  { id: 'storm', name: 'The temple in the storm', place: 'temple', voice: 'Ask', built: true },
  { id: 'star', name: 'The star', place: 'hill', voice: 'Ask', built: true },
  { id: 'war', name: 'The war', place: 'gate', voice: 'Ask', scroll: 'war', silent: true, busy: true, built: true },
  { id: 'dawn', name: 'Dawn', place: 'hill', voice: 'Bow', last: 'last', silent: true, busy: true, built: true },
];
// Only for trying the bow; it belongs to no story and is never saved.
const PRACTICE = [{ id: 'bow', name: 'The bow' }, { id: 'demon', name: 'The small demon' }].map(p => ({ ...p, place: 'camp', built: true, practice: true }));
const practice = id => PRACTICE.find(p => p.id === id);
export const sceneById = id => practice(id) ?? SCENES.find(s => s.id === id);
export const sceneAfter = id => practice(id) ? undefined : SCENES.slice(SCENES.findIndex(s => s.id === id) + 1).find(s => s.built);

// The scene to continue from, or null. A save may name a scene that no longer exists.
export const savedScene = () => { const s = sceneById(save.scene); return s?.built ? s : null; };
export const reachedScenes = () => SCENES.filter(s => s.built && save.reached.includes(s.id));

// Call at the start of every scene. This is the point the player comes back to.
export function reach(id) {
  if (practice(id)) return;
  save.scene = id;
  if (!save.reached.includes(id)) save.reached.push(id);
  write();
}

// The chapter is over: the title begins anew, and every scene can be played again.
export function finished() { save.scene = null; write(); }

// Hidden deeds (GAMEPLAY.md, section 5). Saved quietly. Nothing on screen may ever mention them.
const DEEDS = ['parrotFed', 'elephantClean', 'monkeyKind', 'askedPond', 'thankedTree'];
export function doDeed(name) {
  if (!DEEDS.includes(name)) throw new Error('unknown deed ' + name);
  if (save.deeds[name]) return;
  save.deeds[name] = true;
  write();
}
export const hasDone = name => !!save.deeds[name];

// "?scene=river" at the end of the address opens that scene from the title, for testing.
export function askedScene() {
  const id = new URLSearchParams(location.search).get('scene');
  if (!id) return {};
  const scene = sceneById(id);
  if (scene?.built) return { scene };
  return { problem: scene ? `"${id}" is built in Stage ${scene.stage}.` : `There is no scene "${id}". Try: ${SCENES.map(s => s.id).join(', ')}.` };
}

const SPEAKERS = { N: 'Storyteller', D: 'Dhruva', P: 'Parrot', K: 'King', Y: 'Yaksha', S: 'Soldier', G: 'Sage', DK: 'Demon King' };

// say('s1a') shows the subtitle and plays the voice, if it has been recorded. Gives back how long the line takes, in seconds.
// `as` is the name of another recording of the same line, for example 's1a_frog'; the usual one is played if that is missing.
export function createSay({ sound, hud }) {
  return function say(id, as = id) {
    const line = LINES[id];
    if (!line) throw new Error('no line ' + id);
    const seconds = line.voice ?? 1.4 + line.text.length * .06; // without a voice, long enough to read
    hud.subtitle(SPEAKERS[line.who], line.text, seconds + .5);
    if (line.voice) sound.speak(sound.has('voice/' + as) ? as : id);
    return seconds;
  };
}
// the voice files for some lines, for sound.load()
export const voicesOf = ids => ids.filter(id => LINES[id].voice).map(id => 'voice/' + id);
