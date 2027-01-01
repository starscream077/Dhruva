// Everything drawn over the picture while playing: the three buttons, hints and subtitles.
const ICONS = { // 24 x 24 line drawings
  hand: 'M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-.5v-4a1.5 1.5 0 0 1 3 0V14c0 4-2.4 6.5-5.8 6.5-2.7 0-4.1-1.2-5.3-3.3L4.2 14a1.5 1.5 0 0 1 2.5-1.6L8 14',
  water: 'M12 3.5c3 4 5.5 6.8 5.5 10.2a5.5 5.5 0 0 1-11 0C6.5 10.3 9 7.5 12 3.5zM9.5 14.5c.2 1.3 1 2.2 2.3 2.5',
  leaf: 'M5 19C4 10 9 4.5 20 4c.5 10-4.5 15.5-12 14M5 19c2-5 5-8 9-9.5',
  wood: 'M4 15.5 18.5 7M5.5 18.5 20 10M4 15.5a1.75 1.75 0 0 0 1.5 3M18.5 7a1.75 1.75 0 0 1 1.5 3M12 11 9.5 6.5',
  fruit: 'M12 8c-4.5-2-7.5 1-7 5 .5 4 3.5 6.5 7 6.5s6.5-2.5 7-6.5c.5-4-2.5-7-7-5zM12 8c0-2 1-3.5 3-4.5',
  wind: 'M3 9.5h10.5a2.5 2.5 0 1 0-2.5-2.5M3 13.5h15a2.7 2.7 0 1 1-2.7 2.7M3 17.5h7.5',
  sandal: 'M9 3.5c3-1 5.5 1.5 5.5 5 0 3-1 4-1 6.5 0 3-1 5.5-3.300 5.5S7 18 7 15.5 5.5 11 5.5 8 7 4.200 9 3.5zM10 7.5v1.5',
  pot: 'M8.5 4h7M9.5 4v2.500C6.500 7.500 4.500 10 4.500 13c0 4 3 7 7.500 7s7.500-3 7.500-7c0-3-2-5.500-5-6.500V4',
  turban: 'M4 15.500c0-5.500 3.500-9 8-9s8 3.500 8 9c-2.500 2-5 3-8 3s-5.500-1-8-3zM4.500 14c4-3.500 9.500-5 14.500-3.500M6.500 10c4 .5 8.500 3 11.500 7M12 6.500c0-2 1-3.500 2.500-4',
  bow: 'M12 4.500a2 2 0 1 0 0-.01M12 9c-3 1.500-4.500 4-4 7h8c.5-3-1-5.500-4-7zM8 16l-2.500 4h13L16 16',
  arrow: 'M4 20 19 5M13 4.5l6.500 0 0 6.500M4 20l.5-4M4 20l4-.5M6.500 17.500l.5-4M6.500 17.500l4-.5',
  moon: 'M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5z',
  flame: 'M12 3c.8 3.6 5.5 5.7 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1.2-3.6 2.3-4.8.3 1.5 1 2.3 1.9 2.7C10.2 8.3 10.7 5.2 12 3z',
};
const RING = 2 * Math.PI * 46; // length of the ring that fills around Action

export function createHud({ settings, phone }) {
  const $ = id => document.getElementById(id);
  const action = $('action'), voice = $('voice'), ring = action.querySelector('.ring'), icon = action.querySelector('.icon path');
  const word = action.querySelector('.word'), voiceWord = voice.querySelector('.word');
  const aimDot = $('aim'), heardBox = $('heard'), stepBoxes = $('steps').children, stepped = [-1, -1];
  const cueBox = $('cue');
  let aimed = -1, cued = '';
  const hintBox = $('hint'), subtitleBox = $('subtitle'), nameBox = $('name');
  let named = '';
  const askBox = $('ask'), askText = askBox.querySelector('p'), askAnswers = askBox.querySelector('div');
  const speaker = subtitleBox.querySelector('b'), line = subtitleBox.querySelector('span');
  let shown = null, shownDone = -1, shownWord = '', pulses = false, voiceTimer = 0, voiceNext = null, lesson = null;
  let hintLeft = 0;                 // seconds that the hint still stays
  let pages = [], pageLeft = 0;     // a long line is shown in parts: [{ text, seconds }]
  let choose = null;                // what to do with the answer while a question is on the screen
  ring.style.strokeDasharray = RING;

  // Cuts a line into parts of at most two rows on this screen, at the best place near the middle.
  function split(text) {
    line.textContent = text;
    const style = getComputedStyle(subtitleBox), rows = (subtitleBox.clientHeight - parseFloat(style.paddingTop) * 2) / parseFloat(style.lineHeight);
    if (rows < 2.4 || text.length < 30) return [text];
    let best = 0, worth = -1;
    for (let i = 12; i < text.length - 12; i++) {
      if (text[i] !== ' ') continue;
      const stop = /[.?!]/.test(text[i - 1]) ? 1 : /[,;:]/.test(text[i - 1]) ? .75 : .4, w = stop - Math.abs(i / text.length - .5) * 1.2;
      if (w > worth) { worth = w; best = i; }
    }
    return best ? [...split(text.slice(0, best)), ...split(text.slice(best + 1))] : [text];
  }

  const hud = {
    action, voice, jump: $('jump'),

    // Called every frame, so it touches the page only when something changed. thing: see things.js, or null
    setAction(thing) {
      if (thing !== shown) {
        shown = thing;
        shownDone = -1;
        action.classList.toggle('ready', !!thing);
        if (thing) { word.textContent = shownWord = thing.word; icon.setAttribute('d', ICONS[thing.icon] ?? ICONS.hand); }
      }
      if (thing && thing.word !== shownWord) word.textContent = shownWord = thing.word; // the same button may say what to do next
      const calls = !!thing?.pulses?.() && !thing.done;
      if (calls !== pulses) { pulses = calls; action.classList.toggle('pulses', calls); }
      const done = thing?.hold || thing?.ring ? thing.done : 0;
      if (Math.abs(done - shownDone) > .004 || (done !== shownDone && (done === 0 || done === 1))) {
        shownDone = done;
        ring.style.strokeDashoffset = RING * (1 - done); // phone: a ring around the button
        action.style.setProperty('--done', done);        // PC: a line under the word
      }
    },

    // The word is Dhruva's character. It dissolves and forms again; nobody explains it. '' leaves the button blank.
    // `now`: without dissolving, at the start of a scene
    // May be called in every picture with the same word.
    setVoice(text, now = false) {
      if (now) { clearTimeout(voiceTimer); voiceNext = null; voiceWord.textContent = text; voice.classList.remove('melting', 'open'); return; }
      if (text === (voiceNext ?? voiceWord.textContent)) return; // it is there already, or on its way
      clearTimeout(voiceTimer);
      voiceNext = text;
      voice.classList.add('melting');
      voiceTimer = setTimeout(() => { voiceNext = null; voiceWord.textContent = text; voice.classList.remove('melting'); }, 750);
    },
    // nothing but Action, for moments when nothing else matters
    onlyAction(yes) { document.body.classList.toggle('calm', yes); },
    // somebody would listen if he spoke to them now
    openVoice(yes) { if (yes !== voice.classList.contains('open')) voice.classList.toggle('open', yes); },
    pressVoice() { voice.classList.remove('spoken'); void voice.offsetWidth; voice.classList.add('spoken'); },

    // a quiet word from the game itself, at the top
    hushed: false,   // story mode: he knows what to do, so nobody has to be told which button it is; `anyway` is for what the player has to know there
    hint(text, seconds, anyway = false) {
      if (hud.hushed && !anyway) return;
      hintBox.textContent = text;
      hintBox.classList.add('show');
      hintLeft = seconds;
    },
    // something calls beyond the edge of the picture: x, y from -1 to 1, right and up are positive
    hears(x, y) {
      heardBox.style.left = (x + 1) * 50 + '%';
      heardBox.style.top = (1 - y) * 50 + '%';
      heardBox.classList.remove('now');
      void heardBox.offsetWidth; // so that it begins again
      heardBox.classList.add('now');
    },
    hideHint() { hintLeft = 0; hintBox.classList.remove('show'); },

    // One or two words in the middle of the screen while a button is held, because the thumb covers the button. '' takes them away. now: this is the moment
    // May be called in every picture with the same words.
    cue(text, now = false) {
      if (hud.hushed) text = '';
      if (text === cued) return;
      cued = text;
      if (text) cueBox.textContent = text; // the old word stays while it fades
      cueBox.classList.toggle('show', !!text);
      cueBox.classList.toggle('now', !!text && now);
    },

    // Shows each lesson until the player has done it once. lessons: [{ text, done() }]
    teach(lessons) { lesson = { list: lessons, at: -1, since: 0 }; },
    learn(dt) {
      if (!lesson) return;
      lesson.since += dt;
      const now = lesson.list[lesson.at];
      if (now && !now.done() && lesson.since < 14) return;
      if (now && !lesson.over) { lesson.over = true; lesson.since = 0; hud.hideHint(); return; }
      if (now && lesson.since < 1.2) return; // a breath between two lessons
      lesson.at++;
      lesson.since = 0;
      lesson.over = false;
      const next = lesson.list[lesson.at];
      if (next) hud.hint(next.text, 14, true); else lesson = null;
    },

    // a spoken line; who is the speaker's name; faint: only a memory
    subtitle(who, text, seconds, faint = false) {
      if (!settings.subtitles) return;
      subtitleBox.classList.toggle('faint', faint);
      speaker.textContent = who;
      const parts = split(text);
      pages = parts.map(part => ({ text: part, seconds: seconds * part.length / text.length }));
      hud.turnPage();
      subtitleBox.classList.add('show');
    },
    turnPage() {
      const page = pages.shift();
      if (!page) { hud.hideSubtitle(); return; }
      line.textContent = page.text;
      pageLeft = page.seconds;
    },
    // The name of somebody, over his head: x and y as the camera sees them, from -1 to 1. Called in every picture; '' takes it away
    name(text, x = 0, y = 0, much = 1) {
      if (!text) { if (named) { named = ''; nameBox.style.opacity = 0; } return; }
      if (text !== named) nameBox.textContent = named = text;
      nameBox.style.opacity = (much * .92).toFixed(2);
      nameBox.style.transform = `translate(${((x * .5 + .5) * innerWidth).toFixed(1)}px, ${((.5 - y * .5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
    },
    hideSubtitle() { pages = []; pageLeft = 0; subtitleBox.classList.remove('show'); },

    // Called every frame except while paused, so words wait together with the voices.
    update(dt) {
      if (hintLeft > 0 && (hintLeft -= dt) <= 0) hud.hideHint();
      if (pageLeft > 0 && (pageLeft -= dt) <= 0) hud.turnPage();
    },

    // A question that waits as long as it likes. `chosen` gets the number of the answer, straight from the tap or the key.
    // large: two big buttons without a question, for a choice in story mode
    ask(question, answers, chosen, large = false) {
      hud.hideSubtitle();
      askText.textContent = question;
      askText.hidden = !question;
      askBox.classList.toggle('large', large);
      askAnswers.replaceChildren(...answers.map((text, i) => {
        const button = document.createElement('button'), key = document.createElement('kbd'), words = document.createElement('span');
        button.type = 'button';
        button.tabIndex = -1;
        key.textContent = i + 1;
        words.textContent = text;
        button.append(key, words);
        button.onclick = () => answer(i);
        return button;
      }));
      choose = chosen;
      askBox.hidden = false;
      document.body.classList.add('asking');
    },
    blindfold(on) { document.body.classList.toggle('blindfolded', on); },
    get asking() { return !!choose; },
    endAsking() { choose = null; askBox.hidden = true; document.body.classList.remove('asking'); },

    // the dot he aims with: a ring that closes, from 0 to 1; -1 is none
    aim(share) {
      if (share === aimed) return;
      if ((share < 0) !== (aimed < 0)) aimDot.classList.toggle('show', share >= 0);
      if ((share === 1) !== (aimed === 1)) aimDot.classList.toggle('full', share === 1);
      aimed = share;
      if (share >= 0) aimDot.style.setProperty('--open', (1 - share) ** 1.5);
    },

    // steps to the left and to the right, in a dance: a ring for each that closes, from 0 to 1; -1 is none
    steps(left, right) {
      [left, right].forEach((share, i) => {
        if (share === stepped[i]) return;
        const box = stepBoxes[i];
        if ((share < 0) !== (stepped[i] < 0)) box.classList.toggle('show', share >= 0);
        box.classList.toggle('full', share > .90);
        stepped[i] = share;
        if (share >= 0) box.style.setProperty('--open', 1 - share);
      });
    },

    // he was struck: the edges of the picture grow dark and clear again
    hurt(much) { const edge = $('hurt'); edge.style.transition = 'none'; edge.style.opacity = much; void edge.offsetWidth; edge.style.transition = ''; edge.style.opacity = 0; },

    // a short buzz for a useful press
    buzz(ms = 12) { if (phone) navigator.vibrate?.(ms); },

    clear() { lesson = null; hud.cue(''); hud.hideHint(); hud.hideSubtitle(); hud.setAction(null); hud.openVoice(false); hud.onlyAction(false); hud.aim(-1); hud.steps(-1, -1); hud.endAsking(); hud.name(''); },
  };
  function answer(i) {
    const then = choose;
    if (!then || i >= askAnswers.children.length) return;
    hud.endAsking();
    then(i);
  }
  addEventListener('keydown', e => {
    const number = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (number && !e.repeat && !document.body.classList.contains('paused')) answer(number[1] - 1);
  });
  return hud;
}
