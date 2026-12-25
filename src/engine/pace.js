// Steady timing. An even beat looks smoother than a fast one with gaps, and drawing less keeps a phone cool.
//
// Screens show 60, 90, 120 or more pictures a second. The game draws at every one, every second one and so on: 60 a second where the
// screen allows it. When pictures come late, the sharpness goes down in small steps. When even the lowest sharpness is
// too slow, the game draws at the next slower beat, for example an even 30, and gets its sharpness back.
import { clamp } from '../world.js';
import { wentWell, wentBadly } from './speed.js';

const FASTEST = 10.5, SLOWEST = 36; // ms between two pictures: not faster than about 90 a second, and not slower than 30 on purpose
const PATIENCE = 12;                // spells of 40 pictures

export function createPace(engine, pipeline, { isWaiting, onLean }) {
  const gl = engine.renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), asked = [], { LOWEST, START } = pipeline;
  let last = 0, lastTick = 0, average = 16.7, owed = 0, drew = false; // timing
  let refresh = 16.7, guess = 99, seen = 0;                           // ms between two refreshes of the screen
  let every = 1, slowed = false, tried = false;                       // draw at every one, every second one ...; slower than usual; a quicker beat was tried again
  let late = 0, count = 0, good = 0, uneasy = 0, bad = 0, gpu = 0, lean = false, played = 0; // how it goes
  let wall = 9, patience = PATIENCE, climbing = false;                // the sharpness that was too much; how many good spells until it is tried again
  let quality = 'auto';

  const usual = () => Math.max(1, Math.ceil(FASTEST / refresh - .1)); // the beat for a device that is fast enough
  const between = () => every * refresh;                              // ms between two pictures
  // 'light' keeps a phone cool. Until the next start brings the light forest, that means the lowest sharpness.
  const sharpest = () => quality !== 'light' ? 1 : engine.slow ? START : LOWEST;
  // More than 60 a second is a luxury: rather a slower beat than a blurred picture, if the next one is still quick.
  const lowest = room => room < 15 && room + refresh < 24 ? START * .9 : LOWEST;
  function setLean(yes) { if (lean !== yes) { lean = yes; onLean(yes); } }
  function startAfresh() {
    count = late = good = uneasy = bad = gpu = 0;
    wall = 9;
    patience = PATIENCE;
    climbing = false;
  }

  // 'auto' adjusts by itself, 'light' is for phones that get hot, 'full' is always as sharp as it can be. See also speed.js.
  function setQuality(q) {
    quality = q;
    startAfresh();
    every = usual();
    slowed = tried = false;
    setLean(q === 'light');
    pipeline.use(q === 'full' ? 1 : Math.min(START, sharpest()));
  }

  // The shortest time between two calls is one refresh of the screen. It counts once it was seen four times in a short while, because a single call can come early.
  function watchScreen(tick) {
    if (tick < 3.5 || tick > 400) return;
    if (tick > refresh * .94) {
      if (tick < refresh + .8) refresh += (tick - refresh) * .02;
      return;
    }
    const close = .7 + guess * .05;
    if (tick > guess + close && seen > 0) seen -= .1; // longer than the guess: says little
    else if (tick < guess - close || seen <= 0) { guess = tick; seen = 1; }
    else seen++;
    if (seen < 4) return;
    const same = Math.round(between() / guess); // the beat it had, counted in the shorter steps
    refresh = guess;
    seen = 0;
    every = slowed ? Math.max(usual(), same) : usual();
  }

  function readTimers() {
    while (asked.length && gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = asked.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT) && ms > .1 && ms < 200) gpu += (ms - gpu) * (gpu ? .08 : 1);
    }
  }

  function changeBeat(to) {
    const part = pipeline.size.part * Math.sqrt(to / every) * .92;
    every = to;
    slowed = every > usual();
    startAfresh();
    pipeline.use(clamp(part, LOWEST, sharpest()));
  }

  // Looks at a spell of 40 pictures, or fewer when it is clear earlier that too many come late, and decides what to change.
  function govern(gap) {
    count++;
    played += gap;
    if (gap > between() + refresh * .5) late++;
    const waiting = isWaiting(), spell = waiting ? 14 : 40; // while the title is showing it may take bigger steps, because nobody is walking
    if (count < spell && late <= spell * .18) return;
    const share = late / spell, room = between(), least = lowest(room), top = Math.max(least, sharpest());
    count = late = 0;
    uneasy = share > .04 ? uneasy + 1 : 0; // a few late ones can be chance, but not twice in a row
    let part = pipeline.size.part;

    if (share > .18 || uneasy > (climbing ? 0 : 1)) { // too slow
      good = uneasy = 0;
      bad++;
      if (climbing) { patience = Math.min(160, patience * 2); climbing = false; }
      const notThePicture = gpu > 0 && gpu < room * .45; // then the rest of the device is too slow, and a smaller picture would not help
      if (part <= least + .01 || notThePicture) {
        if (part <= LOWEST + .01) setLean(true);
        if (bad > 5 && room + refresh < SLOWEST) { changeBeat(every + 1); return; }
      }
      if (!notThePicture) {
        wall = Math.min(wall, part);
        part *= share < .18 ? .97 : waiting ? .88 : .94;
      }
    } else if (gpu > room * .78) part *= .97; // still in time, but only just
    else if (!uneasy) { // time to spare
      bad = 0;
      good++;
      if (part >= wall - .05 && good > patience) { wall += .05; good = 0; climbing = true; }
      if (gpu ? gpu < room * .63 : good > 3 || climbing) part = Math.min(part + .02, Math.max(part, wall - .03));
    }
    part = clamp(part, least, top);
    if (Math.abs(part - pipeline.size.part) > .008) pipeline.use(part);

    if (played > 30000 && room > 24) wentBadly();
    else if (played > 180000 && !slowed) wentWell(gpu > 0 && gpu < 5 && part > .98);
    // Much time to spare after all? Then a quicker beat again; tried only once, so that it does not go back and forth.
    const faster = room - refresh;
    if (slowed && !tried && (gpu ? good > 6 && gpu * Math.max(.45, (lowest(faster) / part) ** 2) < faster * .6 : good > 40 && part > top - .02)) { tried = true; changeBeat(every - 1); }
  }

  // Calls frame(seconds) at an even rate. `frame` returns false when it did not draw the forest, for example while paused.
  function start(frame) {
    engine.renderer.setAnimationLoop(now => {
      watchScreen(now - lastTick);
      lastTick = now;
      const gap = now - last;
      if (gap < (drew ? between() : usual() * refresh) - refresh * .5) return;
      last = now;
      if (document.hidden || gap > 400) { count = late = 0; owed = 0; return; }
      const raw = Math.min(50, gap); // evens out small timing wobbles
      average += (raw - average) * .12;
      owed += raw - average;
      const pay = owed * .15;
      owed -= pay;

      let q = null;
      if (timer && asked.length < 4) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
      drew = frame(Math.max(.004, (average + pay) / 1000));
      if (q) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        if (drew) asked.push(q); else gl.deleteQuery(q);
      }
      if (timer) readTimers();
      if (drew && quality !== 'full') govern(gap); else count = late = 0;
    });
  }

  return { start, setQuality, get gpu() { return gpu; }, get rate() { return 1000 / between(); }, get refresh() { return refresh; } };
}
