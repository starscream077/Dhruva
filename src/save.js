// What the browser remembers: how far the player got, the quiet good deeds, and the settings.
// Saving can fail (private windows, full storage). The game must then simply go on without it.
const KEY = 'dhruva-exile';

export const DEFAULTS = {
  subtitles: true,
  textSize: 1,          // 1, 2 or 3
  lookSpeed: 1,         // 0.4 to 2
  invertLook: false,
  leftHanded: false,
  aimHelp: true,        // the bow: arrows bend a little towards a target
  picture: 'auto',      // 'auto', 'light' or 'full'
  softLightning: false, // one slow glow instead of flashes
  soundAll: 1,          // sound levels, 0 to 1
  soundVoices: 1,
  soundMusic: 1,
};

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

const stored = read();
export const save = {
  scene: typeof stored.scene === 'string' ? stored.scene : null, // the scene to continue from, or null
  reached: Array.isArray(stored.reached) ? stored.reached : [],  // scenes that can be replayed from the pause screen
  deeds: { ...stored.deeds },
  settings: { ...DEFAULTS },
  trouble: stored.trouble === 1 || stored.trouble === 2 ? stored.trouble : 0, // visits in a row that were too much for this device, see engine/speed.js
};
// keep only settings that still exist and still have the right kind of value
for (const [name, value] of Object.entries(stored.settings ?? {})) {
  if (typeof value === typeof DEFAULTS[name]) save.settings[name] = value;
}

export function write() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; }
}

// a new game: the deeds are forgotten, but scenes once reached can still be replayed
export function startOver() { save.scene = null; save.deeds = {}; write(); }

const listeners = new Set();
export function onSetting(listener) { listeners.add(listener); }
export function setSetting(name, value) {
  save.settings[name] = value;
  write();
  for (const listener of listeners) listener(name, value);
}
