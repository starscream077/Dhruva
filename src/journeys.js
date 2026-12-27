// The three journeys on the title: the list, the questions before something new begins, and the way to another phone or PC and back.
// What a journey is, is in save.js; which one is being played, in story.js; the code itself in journey.code.js.
// Nothing here may ever say which good deeds a journey holds.
import { journeys, keepJourney, tidy, askToKeep } from './save.js';
import { target, describe, playing } from './story.js';
import { toCode, fromCode } from './journey.code.js';

const $ = id => document.getElementById(id);
function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}
const button = (text, onclick, strong) => make('button', { type: 'button', textContent: text, className: strong ? 'strong' : '', onclick });

// ---------- the code and the file ----------
// On the home network (http://192.168...) the browser offers no clipboard; there the old way still works.
export async function copyCode(journey) {
  const code = toCode(journey);
  if (!code) return false;
  try { await navigator.clipboard.writeText(code); return true; } catch { /* the old way */ }
  const field = make('textarea', { value: code, readOnly: true });
  field.style.cssText = 'position: fixed; top: 0; opacity: 0; user-select: text; -webkit-user-select: text';
  document.body.append(field);
  field.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch { /* then he copies it himself */ }
  field.remove();
  return done;
}
export const showCode = journey => make('span', { className: 'code', textContent: toCode(journey) ?? '' });

function saveFile(journey) {
  const code = toCode(journey), day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  if (!code) return false;
  const text = [`Dhruva: Exile. My journey: ${describe(journey)}. Saved on ${day}.`, '', `To go on with it, open ${location.origin}${location.pathname}`, 'choose "Bring back a journey", and pick this file or paste this code:', '', code, ''].join('\r\n');
  const link = make('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: `dhruva-journey-chapter-${journey.chapter}.txt` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return true;
}

// ---------- words ----------
const DAY = 864e5, midnight = time => new Date(time).setHours(0, 0, 0, 0);
export function lastPlayed(time, now = Date.now()) {
  if (!time) return 'Saved by an earlier version of the game';
  const days = Math.round((midnight(now) - midnight(time)) / DAY), date = new Date(time), clock = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (days <= 0) return `Last played today at ${clock}`;
  if (days === 1) return `Last played yesterday at ${clock}`;
  return `Last played on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' } })}`;
}
const PROBLEMS = {
  none: 'There is no journey in this. A code begins with DHRUVA.',
  wrong: 'Something in this code is missing or mistyped. Please copy it once more. Nothing has been changed.',
  newer: 'This journey comes from a newer version of the game. Reload this page, then try again.',
  file: 'This file could not be read. Nothing has been changed.',
};

export function createJourneys({ onGo, onNew, onAgain, onChange }) {
  const sheet = $('sheet'), body = $('sheet-body'), buttons = $('sheet-buttons');
  let back = null, from = null;
  // One sheet for everything: a title, a sentence, what is in the middle, and the buttons. `leave` is what Esc does.
  function open(title, said, middle, below, leave = close) {
    if (sheet.hidden) from = document.activeElement;
    $('sheet-title').textContent = title;
    say(said);
    body.replaceChildren(...middle);
    body.scrollTop = 0;
    buttons.replaceChildren(...below);
    back = leave;
    sheet.hidden = false;
    document.body.classList.add('sheeted'); // what lies behind it is hidden
    (sheet.querySelector('.strong') ?? buttons.firstElementChild)?.focus({ preventScroll: true });
  }
  const say = text => { $('sheet-said').textContent = text; };
  function close() { sheet.hidden = true; document.body.classList.remove('sheeted'); body.replaceChildren(); from?.focus?.({ preventScroll: true }); if (from === document.body) document.activeElement?.blur(); }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !sheet.hidden) { e.stopPropagation(); back(); } }, true);

  const row = (j, ...more) => make('div', { className: 'journey' }, make('p', {}, make('b', { textContent: j ? describe(j) : 'A free place' }), make('small', { textContent: j ? lastPlayed(j.played) : '' })), ...more);
  const free = () => journeys().indexOf(null);

  // ---------- the list ----------
  function show(said = '') {
    open('My journeys', said, journeys().map((j, i) => {
      if (!j) return row(null);
      if (target(j)) return row(j, button('Continue', () => { close(); onGo(i); }, true));
      if (j.ended.length && !j.scene) return row(j, button('Play again', () => { close(); onAgain(i); }));
      return row(j, make('small', { textContent: 'Reload the page to go on' })); // a newer version of the game has saved this
    }), [button('Bring back a journey', () => bringBack()), button('Back', close)]);
  }

  // ---------- a new one ----------
  // Without any journey it simply begins. Else he is asked first, and an old one only goes if he says so twice.
  function begin() {
    const all = journeys(), i = free(), others = all.filter(Boolean).length;
    if (!others) { onNew(0); return; }
    if (i >= 0) { open('New journey', others > 1 ? 'Begin a new journey, and keep the others?' : 'Begin a new journey, and keep the old one?', [], [button('Begin', () => { close(); onNew(i); }, true), button('Not now', close)]); return; }
    makeRoom('New journey', i => { close(); onNew(i); }, close);
  }
  // All places are taken: which one may go?
  function makeRoom(title, then, leave) {
    const ask = () => open(title, 'All three places are taken. Which journey may the new one replace?', journeys().map((j, i) => row(j, button('Replace', () => {
      open(title, `Give up “${describe(j)}” for good?`, [], [button('No, keep it', ask, true), button('Yes, replace it', () => then(i))], ask);
    }))), [button('Back', leave)], leave);
    ask();
  }

  // ---------- back from another phone or PC ----------
  function bringBack() {
    const leave = () => { if (journeys().some(Boolean)) show(); else close(); };
    const field = make('input', { type: 'text', placeholder: 'DHRUVA-…', autocomplete: 'off', spellcheck: false, maxLength: 20000 }), file = make('input', { type: 'file', accept: '.txt,text/plain', hidden: true });
    field.setAttribute('aria-label', 'The code of your journey');
    field.setAttribute('autocapitalize', 'characters');
    field.setAttribute('enterkeyhint', 'go');
    const paste = () => arrives(field.value);
    field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); paste(); } };
    field.oninput = () => say(HOW);
    file.onchange = async () => {
      const [chosen] = file.files;
      file.value = '';
      if (!chosen) return;
      try { if (chosen.size > 20000) say(PROBLEMS.none); else arrives(await chosen.text()); } catch { say(PROBLEMS.file); }
    };
    const HOW = 'Paste the code of your journey, or choose its file.';
    open('Bring back a journey', HOW, [make('div', { className: 'bring' }, field, button('Bring it back', paste, true)), file], [button('Choose the file', () => file.click()), button('Back', leave)], leave);
    field.focus({ preventScroll: true });

    function arrives(text) {
      const { journey, problem } = fromCode(text);
      if (problem) { say(PROBLEMS[problem]); return; }
      const code = toCode(journey), all = journeys(), same = all.findIndex(j => j && toCode(j) === code);
      if (same >= 0) { show('This journey is here already. Nothing has been changed.'); return; }
      const lay = i => { keepJourney(i, tidy({ ...journey, played: Date.now() })); onChange(); show('Your journey is back.'); };
      const i = free();
      if (i >= 0) lay(i); else makeRoom('Bring back a journey', lay, bringBack);
    }
  }

  // ---------- the end of a chapter ----------
  // Once for every chapter: take the code or the file, or simply go on.
  function offer(yes) {
    $('safe').hidden = !yes;
    $('safe-said').textContent = '';
  }
  $('safe-code').onclick = async () => { const done = await copyCode(playing.journey); $('safe-said').replaceChildren(done ? 'Copied. Paste it somewhere safe, for example into a message to yourself.' : 'Copy this code and keep it somewhere safe.', ...done ? [] : [showCode(playing.journey)]); askToKeep(); };
  $('safe-file').onclick = () => { $('safe-said').textContent = saveFile(playing.journey) ? 'Saved among your downloads.' : ''; askToKeep(); };

  return { get open() { return !sheet.hidden; }, show, begin, bringBack, offer, go: i => onGo(i) };
}
