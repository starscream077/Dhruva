// The pause screen and its settings.
import { save, setSetting, onSetting } from './save.js';
import { reachedScenes, trial, playing } from './story.js';
import { READY } from './storymode.js';
import { copyCode, showCode } from './journeys.js';

const ROWS = [
  ...READY || trial ? [{ name: 'mode', label: 'Mode', kind: 'choice', options: [['play', 'Play'], ['story', 'Story']], says: v => v === 'story' ? 'Dhruva walks by himself. You look around and choose.' : 'You walk, look and act yourself.' }] : [],
  { name: 'subtitles', label: 'Subtitles', kind: 'switch' },
  { name: 'textSize', label: 'Text size', kind: 'choice', options: [[1, 'Small'], [2, 'Medium'], [3, 'Large']] },
  { name: 'lookSpeed', label: 'Look speed', kind: 'slider', min: .4, max: 2 },
  { name: 'view', label: 'View', kind: 'choice', options: phone => [['follows', phone ? 'Follows my thumb' : 'Follows my mouse'], ['other', 'Moves the other way']], says: (v, phone) => `${phone ? 'Swipe' : 'Move the mouse'} up to look ${v === 'other' ? 'down' : 'up'}` },
  { name: 'leftHanded', label: 'Left-handed buttons', kind: 'switch', only: 'phone' },
  { name: 'aimHelp', label: 'Aim help', kind: 'switch' },
  { name: 'picture', label: 'Picture quality', kind: 'choice', options: [['auto', 'Auto'], ['light', 'Light'], ['full', 'Full']], note: 'Complete when you open the game again' },
  { name: 'softLightning', label: 'Soft lightning', kind: 'switch' },
  { name: 'soundAll', label: 'Sound', kind: 'slider', min: 0, max: 1 },
  { name: 'soundVoices', label: 'Voices', kind: 'slider', min: 0, max: 1 },
  { name: 'soundMusic', label: 'Music', kind: 'slider', min: 0, max: 1 },
];

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

const CONTROLS = {
  switch({ name, label }) {
    const button = make('button', { type: 'button', className: 'switch' });
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', label);
    const show = () => button.setAttribute('aria-checked', save.settings[name]);
    button.onclick = () => { setSetting(name, !save.settings[name]); show(); };
    show();
    return button;
  },
  choice({ name, label, options }) {
    const group = make('div', { className: 'choice' });
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    const show = () => [...group.children].forEach((b, i) => b.setAttribute('aria-pressed', save.settings[name] === options[i][0]));
    for (const [value, text] of options) {
      group.append(make('button', { type: 'button', textContent: text, onclick() { setSetting(name, value); show(); } }));
    }
    show();
    return group;
  },
  slider({ name, label, min, max }) {
    const slider = make('input', { type: 'range', min, max, step: .05, value: save.settings[name] });
    slider.setAttribute('aria-label', label);
    slider.oninput = () => setSetting(name, +slider.value);
    return slider;
  },
};

// A row of the settings, ready to be put somewhere.  says(value): what the chosen setting means, always to be read under its name
function makeRow(row, phone) {
  const shown = { ...row, options: typeof row.options === 'function' ? row.options(phone) : row.options }, label = make('span', { textContent: row.label });
  if (row.says) {
    const says = make('small', { textContent: row.says(save.settings[row.name], phone) });
    label.append(says);
    onSetting((name, value) => { if (name === row.name) says.textContent = row.says(value, phone); });
  }
  return { label, row: make('div', { className: 'row' }, label, CONTROLS[row.kind](shown)) };
}

// one row by its name, for another screen
export const settingRow = (name, phone) => makeRow(ROWS.find(row => row.name === name), phone).row;

export function createMenu({ phone, onResume, onRestart, onReplay }) {
  const menu = document.getElementById('menu'), resume = document.getElementById('resume');
  const list = document.getElementById('settings'), whereWas = document.getElementById('where');
  for (const row of ROWS) {
    if (row.only === 'phone' && !phone) continue;
    const { label, row: line } = makeRow(row, phone);
    list.append(line);
    if (!row.note) continue;
    const note = make('small', { textContent: row.note, hidden: true }), before = save.settings[row.name];
    label.append(note);
    onSetting((name, value) => { if (name === row.name) note.hidden = value === before; });
  }
  // his journey as a code, to go on with it on another phone or PC. Behind a test link there is none
  const take = make('small', { hidden: true }), copy = make('button', { type: 'button', textContent: 'Copy the code' });
  take.setAttribute('role', 'status');
  copy.onclick = async () => { const done = await copyCode(playing.journey); take.replaceChildren((done ? 'Copied.' : 'Copy this code.') + ' Paste it on the other device, under “Bring back a journey”.', showCode(playing.journey)); take.hidden = false; };
  if (!trial) list.append(make('div', { className: 'row take' }, make('span', {}, 'Take my journey with me', take), make('div', { className: 'choice' }, copy)));
  // scenes that were reached once can be played again
  const scenes = make('div', { className: 'choice' }), sceneRow = make('div', { className: 'row' }, make('span', { textContent: 'Play again' }), scenes);
  list.append(sceneRow);
  function listScenes() {
    const reached = reachedScenes();
    sceneRow.hidden = !reached.length;
    scenes.replaceChildren(...reached.map(scene => make('button', { type: 'button', textContent: scene.name, onclick() { onReplay(scene); } })));
  }
  resume.onclick = onResume;
  document.getElementById('restart').onclick = onRestart;
  return {
    // where: one sentence in his own words that says what he was doing; empty where a place has none
    open(where = '') { take.hidden = true; whereWas.hidden = !where; whereWas.querySelector('p').textContent = where; listScenes(); menu.hidden = false; list.scrollTop = 0; resume.focus({ preventScroll: true }); },
    close() { menu.hidden = true; document.activeElement?.blur(); },
  };
}
