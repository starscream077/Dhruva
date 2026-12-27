// What the browser remembers: up to three journeys, and the settings. A journey is how far a player got, and the quiet good deeds.
// Which journey is being played, and when something is written down, is decided in story.js.
//
// Saving can fail (blocked, or no room left). The game then goes on without it: everything lasts until the page is closed.
//
// A save that was written once must work for ever. So:
//   - never rename or reuse the name of a scene, a safe point or a deed; new fields only get added, and unknown ones are kept
//   - a scene that no longer exists leads to the start of its chapter (`target` in story.js)
//   - the first save of all, under the name BEFORE, is only read, never written or deleted
const KEY = 'dhruva-exile-journeys', BEFORE = 'dhruva-exile';
export const PLACES = 3; // so many journeys fit in

export const DEFAULTS = {
  subtitles: true,
  textSize: 1,          // 1, 2 or 3
  lookSpeed: 1,         // 0.4 to 2
  view: 'follows',      // 'follows': swipe right, look right. 'other': the world moves with the thumb, like a map. (`invertLook` in old saves is no longer read)
  leftHanded: false,
  mode: 'play',         // 'play', or 'story': Dhruva walks and acts by himself (storymode.js)
  aimHelp: true,        // the bow: arrows bend a little towards a target
  picture: 'auto',      // 'auto', 'light' or 'full'
  softLightning: false, // one slow glow instead of flashes
  soundAll: 1,          // sound levels, 0 to 1
  soundVoices: 1,
  soundMusic: 1,
};

// ---------- reading ----------
const isThing = x => !!x && typeof x === 'object' && !Array.isArray(x), whole = (x, or) => Number.isInteger(x) && x >= 0 ? x : or, name = x => typeof x === 'string' && x ? x : null;
const list = (x, fits) => Array.isArray(x) ? [...new Set(x.filter(fits))] : [];

// Whatever is found there becomes a journey that the game can trust, or null.
export function tidy(j) {
  if (!isThing(j)) return null;
  return {
    ...j,
    chapter: whole(j.chapter, 1) || 1,
    scene: name(j.scene),      // the scene to go on from; null: the chapter is finished
    at: name(j.at),            // the safe point in it, or null for its beginning
    bits: whole(j.bits, 0),    // small things that this safe point has to know, for example whether he is barefoot
    reached: list(j.reached, x => typeof x === 'string'), // scenes that can be played again from the pause screen
    deeds: Object.fromEntries(Object.entries(isThing(j.deeds) ? j.deeds : {}).filter(([, done]) => done === true)),
    ended: list(j.ended, x => Number.isInteger(x) && x > 0), // chapters he has finished
    played: Number.isFinite(j.played) ? j.played : null,     // when last, in milliseconds
  };
}
export const emptyJourney = () => tidy({});

// the save from the time when there was only one: it had no chapters, and the last scene of the first chapter was the dawn
function fromBefore(old) {
  const j = tidy({ scene: old.scene, reached: old.reached, deeds: old.deeds });
  if (!j.scene && j.reached.includes('dawn')) j.ended = [1];
  return { places: [j.scene || j.reached.length ? j : null], settings: old.settings, trouble: old.trouble };
}
const inOrder = all => ({ ...all, version: 1, places: Array.from({ length: PLACES }, (_, i) => tidy(all.places?.[i])) });

let memory = null, blocked = typeof document === 'undefined'; // the tools read this file too, without a browser
function stored(key) { try { const found = JSON.parse(localStorage.getItem(key)); return isThing(found) ? found : null; } catch { return null; } }
function read() {
  if (blocked) return memory ??= inOrder({});
  const all = stored(KEY);
  if (all) return inOrder(all);
  const old = stored(BEFORE);
  return inOrder(old ? fromBefore(old) : {});
}

// ---------- writing ----------
// Everything is read again first and only one part of it exchanged: the game may be open in a second window.
function change(edit) {
  const all = read();
  edit(all);
  memory = all;
  if (blocked) return false;
  try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { blocked = true; return false; }
}
if (!blocked) try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); } catch { memory = read(); blocked = true; }
export const canSave = () => !blocked;

export const journeys = () => read().places;
export function keepJourney(place, journey) { return change(all => { all.places[place] = tidy(journey); }); }

// ---------- what belongs to this device, whoever plays ----------
const before = read();
export const save = {
  settings: { ...DEFAULTS },
  trouble: before.trouble === 1 || before.trouble === 2 ? before.trouble : 0, // visits in a row that were too much for this device, see engine/speed.js
  asked: before.asked === true, // the browser has already been asked to keep the save for good
};
// keep only settings that still exist and still have the right kind of value
for (const [name, value] of Object.entries(isThing(before.settings) ? before.settings : {})) {
  if (typeof value === typeof DEFAULTS[name]) save.settings[name] = value;
}
export function write() { return change(all => { all.settings = { ...all.settings, ...save.settings }; all.trouble = save.trouble; all.asked = save.asked; }); }

const listeners = new Set();
export function onSetting(listener) { listeners.add(listener); }
export function setSetting(name, value) {
  save.settings[name] = value;
  write();
  for (const listener of listeners) listener(name, value);
}

// ---------- for good ----------
// A browser that runs out of room may throw away what pages have stored, unless it has promised not to. If it says no, nothing happens.
// Firefox puts the question to the player, so it is asked only once there.
export async function askToKeep() {
  const { storage } = navigator;
  try {
    if (blocked || !storage?.persist || await storage.persisted()) return;
    if (/Firefox/.test(navigator.userAgent)) {
      if (save.asked) return;
      save.asked = true;
      write();
    }
    await storage.persist();
  } catch { /* an old browser, or a page without https */ }
}
