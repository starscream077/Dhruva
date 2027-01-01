// Start-up, and the order in which things happen: title, scroll, walk in, play, travel, pause.
import '@fontsource/tiro-devanagari-hindi';
import * as THREE from 'three';
import { createEngine } from './engine/engine.js';
import { createPipeline } from './engine/pipeline.js';
import { createPace } from './engine/pace.js';
import { wentBadly } from './engine/speed.js';
import { halve } from './engine/assets.js';
import { shrinkPictures } from './models.js';
import { makeMarker } from './engine/effects.js';
import { Sound } from './audio.js';
import { Player } from './player.js';
import { Things } from './things.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createMenu } from './menu.js';
import { createScroll } from './scroll.js';
import { createStoryMode, READY as STORY_READY } from './storymode.js';
import { createJourneys } from './journeys.js';
import { createBefore } from './before.js';
import { save, onSetting, askToKeep, canSave, journeys as kept } from './save.js';
import * as FIRST from './scroll.score.js';
import * as WAR from './scroll.war.js';
import * as LAST from './scroll.last.js';
import * as ROAD from './scroll.road.js';
import * as HARVEST from './scroll.harvest.js';
import * as FLAME from './scroll.flame.js';
import * as NORTH from './scroll.north.js';
import { SCENES, sceneById, sceneAfter, askedScene, askedMode, trial, latest, target, describe, goOnWith, newJourney, playAgain, playing, reach, finished, rests, createSay } from './story.js';
import { fillScreen, keepAwake, letSleep, toggleFullScreen, whenScreenShrinks, isPhone, isApple, isInstalled } from './screen.js';
import ashram from './places/ashram.js';
import camp from './places/camp.js';
import gate from './places/gate.js';
import hill from './places/hill.js';
import river from './places/river.js';
import temple from './places/temple.js';
import village from './places/village.js';

const PLACES = { camp, river, temple, hill, gate, ashram, village }; // every built place, by the name that story.js uses

const $ = id => document.getElementById(id), page = document.body.classList;
const still = !!window.__still; // set by "npm run shot": hold still for a picture
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = isPhone || still;
const settings = save.settings;
const TO_REAL = 2;              // seconds for the paint to become real
const MIST_CLOSES = 1.5;        // seconds for the mist to hide a change of place
const BED = { forest: .9, tanpura: .22 }; // what one hears at the start of a scene, unless the place has its own `bed`

// where a scene happens; the scroll ends in the place of the scene after it
const playedIn = scene => scene.place ? scene : sceneAfter(scene.id);
const placeOf = scene => PLACES[playedIn(scene).place];
const rest = () => new Promise(r => setTimeout(r, 0)); // lets the loading bar move
function progress(share, text) {
  $('bar').style.setProperty('--f', share);
  $('between').style.setProperty('--f', share);
  if (text) $('stage').textContent = text;
}
function fail(text) {
  page.remove('ready', 'begun', 'playing', 'paused', 'painted');
  $('stage').textContent = text;
  $('bar').hidden = true;
  $('between').classList.remove('show');
  page.remove('travels');
}

async function start() {
  const engine = createEngine($('view'), { phone });
  const { camera, canvas, renderer, scene, U } = engine;
  if (engine.slow) shrinkPictures(picture => halve(picture, engine));
  const pipeline = createPipeline(engine, { phone, still, calm });
  const sound = new Sound();
  const player = new Player({ camera, sound, calm });
  const things = new Things(camera);
  const hud = createHud({ settings, phone });
  const say = createSay({ sound, hud });
  const input = createInput({ canvas, stick: $('stick'), buttons: hud, phone, settings });
  if (askedMode) settings.mode = askedMode === 'story' ? 'story' : 'play'; // only until this page is closed
  const tour = createStoryMode({ player, things, hud, input, camera, settings, phone, isOn: () => (STORY_READY || trial) && settings.mode === 'story' });
  const marker = makeMarker(engine);
  scene.add(marker.dot);
  const tools = { engine, sound, hud, say, calm }, books = { first: createScroll(tools, FIRST), war: createScroll(tools, WAR), last: createScroll(tools, LAST), road: createScroll(tools, ROAD), harvest: createScroll(tools, HARVEST), flame: createScroll(tools, FLAME), north: createScroll(tools, NORTH) };
  const ends = [books.last, books.flame, books.north], closing = scroll => ends.includes(scroll); // the scrolls that end a chapter (`last` in story.js)
  let scroll = books.first; // the one that is shown, or was shown last
  const ctx = { engine, pipeline, sound, player, things, hud, input, settings, say, phone, calm, progress, rest, goTo, film, wipe, finish, safe, tour, at: null, bits: 0 };
  const asked = askedScene();
  const saved = i => target(kept()[i]); // where the journey in this place goes on: { scene, at, bits }, or null
  // the place where the player will go on, or the forest behind the title; test pictures ask for another one, by the name of a scene or of a place
  const wish = still && window.__place, first = playedIn((still ? sceneById(wish) ?? SCENES.find(s => s.place === wish) : asked.scene ?? saved(latest())?.scene) ?? SCENES[0]);
  let place = placeOf(first);
  let openFor = null; // the scene that `place` was built for: the camp is used twice, and looks different the second time
  let openWith = -1;  // and the journey: some things are built according to what he has done
  let mist = null; // a change of place that is under way: { to, at, bits, thick, closing, waiting }

  function draw(time, everything, target = null) {
    place.light(ctx, time);
    if (mist) pipeline.look.exposure.value *= 1 - .55 * mist.thick; // thick mist in front of the sun would be blinding
    marker.pixels.value = pipeline.size.height;
    camera.updateMatrixWorld();
    place.sift(everything);
    pipeline.draw(time, target);
  }

  await open(place, first);
  // Builds a place for a scene and gets the graphics card ready for it. The place finds the name of the scene in ctx.scene.
  async function open(next, played) {
    openFor = ctx.scene = playedIn(played).id;
    openWith = playing.place;
    await next.build(ctx);
    if (!pipeline.ready) pipeline.resize();
    progress(.95);
    await rest();
    camera.position.set(0, 1.6, 17);
    camera.rotation.set(0, 0, 0);
    camera.updateMatrixWorld();
    await renderer.compileAsync(scene, camera);
    place = next;
    await rehearse();
    engine.sweep(); // what the place before has left behind and this one did not need
  }

  const stands = scene => placeOf(scene) === place && openFor === playedIn(scene).id && (openWith === playing.place || !scene.place); // is it ready for this scene?

  // Fetches the files of the next place while this one is played, one by one and without hurry. The browser keeps them.
  const fetched = new Set();
  async function fetchAhead(scene) {
    const next = sceneAfter(scene.id), there = next && placeOf(next);
    if (!there?.files || fetched.has(next)) return;
    fetched.add(next);
    for (const file of typeof there.files === 'function' ? there.files(next.id) : there.files) {
      while (paused || mist) await new Promise(r => setTimeout(r, 2000));
      try { await (await fetch(file, { priority: 'low' })).arrayBuffer(); } catch { fetched.delete(next); return; } // no connection just now: it is loaded later, when it is needed
    }
  }

  // Draws the main views once, lamp lit and firefly out, and waits for the graphics card to finish each one.
  // What is still hidden is drawn too: the deer must not make the picture stumble at the moment she appears.
  async function rehearse() {
    const gl = renderer.getContext(), one = new Uint8Array(4), hidden = new THREE.WebGLRenderTarget(4, 4), shy = [], culled = [];
    scene.traverse(o => {
      if (!o.visible && !o.isInstancedMesh) shy.push(o);
      if (o.isMesh && !o.isInstancedMesh && o.frustumCulled) culled.push(o);
    });
    shy.forEach(o => { o.visible = true; });
    culled.forEach(o => { o.frustumCulled = false; });
    for (const [x, y, z, yaw] of place.rehearsal) {
      camera.position.set(x, y, z);
      camera.rotation.set(0, yaw, 0);
      place.light(ctx, 0);
      U.uLit.value.set(10, 1, 0, 1);
      camera.updateMatrixWorld();
      place.sift(true);
      pipeline.draw(0, page.contains('ready') ? hidden : null); // during play nobody may see this
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
      progress(.97);
      await rest();
    }
    shy.forEach(o => { o.visible = false; });
    culled.forEach(o => { o.frustumCulled = true; });
    hidden.dispose();
  }

  // ---------- scenes ----------
  //   title    the menu            scroll   the painted scroll
  //   arrive   the camera walks in           play     the player walks
  //   film     the place moves the camera, for example while he falls asleep
  //   travel   from the title to a scene that happens somewhere else
  //   close    the end of the chapter: what is real becomes a painting
  let mode = 'title', paused = false, redraw = false;
  let clock = 0, modeTime = 0; // seconds; they stop while paused
  let paint = 0;               // how much of the picture is still painted, 1 to 0
  let paper = null;            // the painted picture while it is becoming real
  let frozen = false;          // that picture is a still one: see `wipe`
  let current = null;          // the scene that is being played
  let filmStep = null;         // moves the camera in a film: (seconds) => true when it is over
  let filmThen = null;         // what follows a film in the middle of a scene; null: the scene is over

  // Must run straight from the tap: full screen, sound and hiding the mouse are refused otherwise.
  function begin({ scene, at = null, bits = 0 }) {
    if (mode !== 'title') return;
    $('note').hidden = true;
    keepAwake();
    fillScreen();
    input.hideMouse();
    sound.start();
    page.add('begun');
    if (stands(scene)) enterScene(scene, at, bits);
    else { mode = 'travel'; mist = { to: scene, at, bits, thick: 0, closing: true, waiting: false }; }
    // Whoever goes on from a saved scene does not see the scroll: give its memory back.
    if (scene.id !== 'scroll') books.first.load().then(() => { if (current === scene && mode !== 'title') books.first.free(place.sounds); }, () => {});
  }

  // Starts a scene in the place that is already open, at its beginning or at one of its safe points (`points` in story.js).
  function enterScene(scene, at = null, bits = 0) {
    if (!at || scene.points?.[at] !== undefined) reach(scene.id, at, bits);
    openWith = playing.place;
    current = scene;
    ctx.at = at;
    ctx.bits = bits;
    modeTime = 0;
    if (scene.scroll && !at) {
      scroll = books[scene.scroll];
      mode = 'scroll';
      page.add('painted');
      page.remove('playing');
      mist = null;
      U.uThick.value = 0;
      sound.only(scene.place ? {} : { tanpura: .16 }, scene.place ? .6 : 2);
      scroll.load().catch(e => { console.error(e); scrollEnds(); }); // without its pictures, go straight into the forest
      scroll.begin();
      return;
    }
    sound.only(place.bed ?? BED, 4);
    hud.setVoice(scene.voice ?? 'Command', true);
    pipeline.look.fade.value = 1;
    place.enter(ctx);
    play();
  }

  // The torn end of the scroll becomes the forest, and we are already walking into it.
  function scrollEnds() {
    if (mode !== 'scroll') return;
    if (closing(scroll)) { chapterEnds(); return; }
    if (current.place) { // the scene begins where its scroll ends
      page.remove('painted', 'skippable');
      hud.setVoice(current.voice ?? 'Command', true);
      sound.only(place.bed ?? BED, 2);
      pipeline.look.fade.value = 1;
      place.enter(ctx);
      if (scroll.ready) { newPaper(); paint = 1; }
      play();
      return;
    }
    const next = sceneAfter('scroll');
    reach(next.id);
    ctx.at = null;
    current = next;
    page.remove('painted', 'skippable');
    hud.setVoice(next.voice ?? 'Command', true);
    sound.only(BED, 3);
    mode = 'arrive';
    modeTime = 0;
    place.cameraJumped();
    if (!scroll.ready) return;
    newPaper();
    paint = 1;
  }
  function newPaper() {
    paper?.dispose();
    paper = new THREE.WebGLRenderTarget(canvas.width, canvas.height, { depthBuffer: false });
    pipeline.paint.paper.value = paper.texture;
    pipeline.paint.wide.value = innerWidth / innerHeight;
  }
  function paintIsGone() {
    paint = pipeline.paint.amount.value = 0;
    pipeline.paint.paper.value = null;
    paper?.dispose();
    paper = null;
    if (!frozen) scroll.free(place.sounds);
    frozen = false;
  }
  // The scene as it is now runs off like wet paint, and underneath stands what `then` has set up.
  function wipe(then) {
    sound.letsGo();
    if (paper) paintIsGone();
    newPaper();
    pipeline.paint.paper.value = null; // nobody may read a picture while it is being drawn
    draw(clock, false, paper);
    pipeline.paint.paper.value = paper.texture;
    then();
    place.cameraJumped();
    frozen = true;
    paint = 1;
  }
  // The end of the chapter: the picture becomes the last panel of the scroll, which then speaks and rolls up.
  function finish() {
    if (mode !== 'play' && mode !== 'film') return;
    if (paper) paintIsGone();
    mode = 'close';
    modeTime = 0;
    filmThen = null;
    input.on = false;
    input.release();
    hud.clear();
    page.remove('playing');
    page.add('painted');
    scroll = books[current.last ?? 'last'];
    scroll.load().catch(e => { console.error(e); chapterEnds(); });
    scroll.begin();
    newPaper();
  }
  function chapterEnds() {
    if (mode === 'title') return;
    const { chapter } = current, first = finished(chapter);
    journeys.offer(first); // to keep it safe, once
    backToTitle();
    letSleep();
    page.add('ended');
    $('end').querySelector('p').textContent = `End of the ${['first', 'second', 'third'][chapter - 1] ?? 'last'} scroll.`;
    const on = !trial && wayOn(); // the next chapter, if it is open already
    $('next-chapter').hidden = !on;
    if (on) $('next-chapter').textContent = `Go on to Chapter ${on.scene.chapter}`;
    $('soon').hidden = !!on || trial;
    $('end').hidden = false;
  }

  // Where it goes on after a chapter: where his journey stands. If that has seen everything and he only plays it again, the next chapter, once more too.
  function wayOn() {
    const next = playing.pretends && sceneAfter(current.id);
    return target(playing.journey) ?? (next ? { scene: next, again: true } : null);
  }

  let taught = false; // walking and looking are explained once
  function play() {
    mode = 'play';
    setTimeout(() => { if (mode === 'play') fetchAhead(current); }, 20000);
    if (current.last) books[current.last].load().catch(e => console.error(e)); // it must be there when he goes down the path
    place.cameraJumped();
    input.release();
    input.on = !paused;
    page.add('playing');
    teaches();
  }
  // The first hints. They change with the mode, also when it is changed in the middle of a scene.
  function teaches() {
    const from = { x: player.x, z: player.z };
    const [walkingThumb, lookingThumb] = settings.leftHanded ? ['Right', 'Left'] : ['Left', 'Right'];
    let turned = 0;
    const basics = [
      { text: phone ? `${walkingThumb} thumb to walk` : 'W A S D to walk', done: () => player.used && Math.hypot(player.x - from.x, player.z - from.z) > 1 },
      { text: phone ? `${lookingThumb} thumb to look` : input.locked ? 'Mouse to look' : 'Drag to look', done: () => (turned += Math.abs(input.turnYaw)) > .5 },
    ];
    if (tour.on && place.tale) hud.teach([{ text: phone ? 'Swipe to look around' : input.locked ? 'Move the mouse to look around' : 'Drag to look around', done: basics[1].done }]);
    else {
      const alone = tour.on ? [{ text: 'From here on you walk yourself, for now', done: () => modeTime > 6 }] : []; // story mode does not know this scene yet
      hud.teach([...alone, ...taught || current.practice || current.busy ? [] : basics, ...place.lessons?.(ctx) ?? []]);
      taught ||= !current.practice && !current.busy;
    }
  }

  // The place takes the camera. When `step` returns true, the scene is over; or, with `then`, the player goes on.
  function film(step, then = null) {
    mode = 'film';
    modeTime = 0;
    filmStep = step;
    filmThen = then;
    input.on = false;
    input.release();
    hud.clear();
    page.remove('playing');
  }
  function filmEnds() {
    if (!filmThen) { sceneEnds(); return; }
    const then = filmThen;
    filmThen = null;
    mode = 'play';
    place.cameraJumped();
    input.release();
    input.on = !paused;
    page.add('playing');
    then();
  }
  function sceneEnds() {
    const next = sceneAfter(current.id);
    if (next) { goTo(next.id); return; }
    backToTitle();
    letSleep();
    hud.hint(`Next comes: ${SCENES[SCENES.indexOf(current) + 1]?.name.toLowerCase() ?? 'the end'}. It is still being built.`, 14);
  }

  // The scene has come to a point from which it can go on another time. `bits`: up to four small things it has to know then.
  function safe(at, bits = 0) { if (mode !== 'title') reach(current.id, at, bits); }

  // Goes to another scene. Mist thickens, the place is exchanged behind it, and the mist thins again.
  function goTo(id) {
    if (mist || mode === 'title') return;
    const scene = sceneById(id);
    mist = { to: scene, thick: 0, closing: true, waiting: false };
    input.on = false;
    input.release();
    hud.clear();
  }
  function driftMist(dt) {
    if (!mist || mist.waiting) return;
    mist.thick = Math.min(1, Math.max(0, mist.thick + (mist.closing ? dt : -dt) / MIST_CLOSES));
    U.uThick.value = mist.thick ** 3 * 1.6;
    if (mist.closing && mist.thick === 1) {
      mist.waiting = true;
      const { to, at, bits } = mist; // after this frame, so that nothing is taken apart while it is being drawn
      setTimeout(() => changePlace(to, at, bits).catch(e => { console.error(e); fail('The next place could not load. Check your connection and reload.'); }));
    } else if (!mist.closing && mist.thick === 0) mist = null;
  }
  // While there is nothing to see yet, a sentence says where he is going (`way` in story.js).
  let told = null;
  function tellWay() {
    const place = mist?.closing && (mist.fresh || !stands(mist.to)), to = place ? mist.to : mode === 'scroll' && !scroll.ready ? current : null;
    if (to === told) return;
    told = to;
    const box = $('between');
    if (to) { box.firstElementChild.textContent = to.way ?? 'The mist is moving'; box.classList.toggle('bare', !place); if (place) progress(0); }
    box.classList.toggle('show', !!to);
    page.toggle('travels', !!to);
  }
  async function changePlace(scene, at, bits) {
    const job = mist, before = place.sounds, next = placeOf(scene);
    if (!stands(scene) || mist.fresh) {
      sound.only(scene.silent ? {} : { forest: .35 }, 2);
      sound.letsGo();
      place.leave(ctx);
      if (!scene.last) ends.forEach(book => book.free(place.sounds));
      await open(next, scene);
      sound.forget(before.filter(name => !next.sounds.includes(name)));
      place.cameraJumped();
      if (scene.scroll && scene.place && !at) await books[scene.scroll].load().catch(e => console.error(e));
    } else place.reset();
    if (mist !== job) return; // the player went back to the title meanwhile
    mist.waiting = false;
    mist.closing = false;
    enterScene(scene, at, bits);
    if (pauseSoon) { pauseSoon = false; pause(); }
  }

  function backToTitle() {
    rests();
    tour.stop();
    mode = 'title';
    modeTime = 0;
    input.on = false;
    input.release();
    input.freeMouse();
    hud.clear();
    input.showMouse = false;
    sound.hush();
    sound.only(place.bed ?? BED, 2);
    if (paper) paintIsGone();
    ends.forEach(book => book.free(place.sounds));
    if (scroll !== books.first) { scroll.free(place.sounds); scroll = books.first; }
    paint = 0;
    mist = null;
    tellWay();
    U.uThick.value = 0;
    place.reset();
    place.cameraJumped();
    page.remove('begun', 'playing', 'painted', 'skippable');
    offerStart();
    prepareScroll();
  }

  // What the title offers: go on with the journey that was played last, or begin a new one. Behind a test link: that scene, and nothing is saved.
  function offerStart() {
    const i = latest(), any = !trial && i >= 0, on = trial ? !!asked.scene : any && !!saved(i);
    $('continue').hidden = !on;
    $('continue').textContent = asked.scene ? `Test: ${asked.scene.name}` : 'Continue';
    $('enter').textContent = trial ? 'Start again' : any ? 'New journey' : 'Enter the forest';
    $('which').hidden = !(on && any);
    if (any) $('which').textContent = describe(kept()[i]);
    $('journeys').hidden = trial;
    $('journeys').textContent = any ? 'My journeys' : 'Bring back a journey';
    page.toggle('saved', on);
    if (asked.problem) hud.hint(asked.problem, 12);
    if (trial) tell('A test link: nothing here is saved.');
    else if (!canSave() && !toldOnce) { toldOnce = true; tell('This browser can\'t save your journey. Keep this page open until you have finished.'); }
    if (any && !still) askToKeep();
  }
  let toldOnce = false; // that nothing can be saved here
  function tell(text) { $('note').textContent = text; $('note').hidden = false; }
  // the card at the end of the chapter, and the credits behind it
  function closeCard() { page.remove('ended'); $('end').hidden = true; $('credits').hidden = true; }
  $('again').onclick = () => startNew();
  $('next-chapter').onclick = () => { const on = wayOn(), to = on?.again ? on : goOnWith(playing.place); if (!to) return; closeCard(); begin(to); }; // straight from the tap: full screen and sound need that
  $('show-credits').onclick = $('pause-credits').onclick = () => { $('credits').hidden = false; $('credits').scrollTop = 0; $('close-credits').focus({ preventScroll: true }); };
  $('close-credits').onclick = () => { $('credits').hidden = true; $($('end').hidden ? 'resume' : 'again').focus({ preventScroll: true }); };
  $('to-title').onclick = closeCard;

  // All of these run straight from a tap.
  const journeys = createJourneys({
    onGo(i) { closeCard(); const to = goOnWith(i); if (to) begin(to); },
    onNew(i) { // first one calm screen. Nothing is written over before he really begins
      closeCard();
      newOne = i;
      fillScreen();
      before.open();
    },
    onAgain(i) { closeCard(); goOnWith(i); playAgain(); begin({ scene: SCENES[0] }); }, // a finished one: only looked at once more
    onChange() { openWith = null; if (mode === 'title') offerStart(); }, // another journey lies in one of the places now
  });
  let newOne = 0; // where the new journey will lie
  const before = createBefore({ phone, calm, onBegin() { newJourney(newOne); begin({ scene: SCENES[0] }); }, onBack: offerStart });
  const goOn = () => { if (asked.scene) begin({ scene: asked.scene, at: asked.at }); else journeys.go(latest()); };
  const startNew = () => { if (trial) { closeCard(); begin({ scene: SCENES[0] }); } else journeys.begin(); }; // asks first if there is a journey already

  // The scroll is fetched while the title is showing, so that Start never has to wait for it.
  function prepareScroll() { if (!still) books.first.load().catch(e => console.error(e)); }

  // ---------- pause ----------
  const menu = createMenu({
    phone,
    onResume: resume,
    onRestart() { closeMenu(); sound.resume(); backToTitle(); letSleep(); },
    onReplay(scene) { // straight from the tap, like `begin`
      closeMenu();
      sound.resume();
      backToTitle();
      playAgain(); // his journey stays where it is
      begin({ scene });
    },
  });

  let pauseSoon = false; // asked for a pause while a new place was being built
  function pause() {
    if (paused || mode === 'title') return;
    rests();
    if (mist?.waiting) { pauseSoon = true; return; }
    paused = true;
    input.on = false;
    input.release();
    input.freeMouse();
    sound.pause();
    letSleep();
    page.add('paused');
    menu.open(mode === 'play' ? place.where?.() : '');
  }
  function closeMenu() {
    paused = false;
    page.remove('paused');
    menu.close();
  }
  function resume() { // straight from the tap, like `begin`
    if (!paused) return;
    keepAwake();
    fillScreen();
    input.hideMouse();
    sound.resume();
    closeMenu();
    input.on = mode === 'play' && !mist;
  }

  whenScreenShrinks(pause);
  input.onPause = pause;
  input.onMouseFree = () => { if (!input.showMouse) pause(); }; // Esc, or another window
  // Another app, another tab, the screen switched off: it pauses and is silent. Phones tell it in different ways, so all of them count.
  const leaves = () => { try { pause(); } finally { sound.pause(); } }, returns = () => { if (!paused && !document.hidden) sound.resume(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leaves(); else returns(); });
  document.addEventListener('freeze', leaves);
  addEventListener('pagehide', leaves);
  addEventListener('pageshow', returns);
  // on a phone something may lie over the game without hiding it: the list of open apps, a small floating window
  addEventListener('blur', () => { if (phone && !still) setTimeout(() => { if (!document.hasFocus()) leaves(); }, 300); });
  addEventListener('focus', returns);

  // ---------- Voice and Jump ----------
  input.onVoice = () => { hud.pressVoice(); hud.buzz(); place.voice?.(ctx); };
  input.onJump = () => { tour.takes(); if (player.jump()) hud.buzz(); };

  // ---------- buttons, keys and settings ----------
  $('tip').hidden = !(isPhone && isApple && !isInstalled);
  $('enter').onclick = startNew;
  $('continue').onclick = goOn;
  $('journeys').onclick = () => { if (latest() < 0) journeys.bringBack(); else journeys.show(); };
  $('pause').onclick = pause;
  $('skip').onclick = () => scroll.skip();
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || journeys.open) return; // he may be typing a code
    if (e.code === 'KeyF') toggleFullScreen();
    if (e.code === 'Escape' && (mode === 'arrive' || mode === 'scroll')) pause();
    if (mode === 'scroll' && !paused && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); scroll.skip(); }
    if (before.shown) {
      if (e.code === 'Escape') $('before-back').click();
      if (document.activeElement === document.body && ['Enter', 'Space', 'KeyE'].includes(e.code)) { e.preventDefault(); before.begin(); }
      return;
    }
    if (mode === 'title' && page.contains('ready') && !page.contains('ended') && document.activeElement === document.body && ['Enter', 'Space', 'KeyE'].includes(e.code)) {
      e.preventDefault();
      if ($('continue').hidden) startNew(); else goOn();
    }
  });

  function apply(name) {
    const value = settings[name];
    if (name === 'textSize') document.documentElement.style.setProperty('--text', ['18px', '23px', '29px'][value - 1] ?? '18px');
    if (name === 'leftHanded') page.toggle('left', value);
    if (name === 'subtitles' && !value) hud.hideSubtitle();
    if (name === 'mode' && mode === 'play') { hud.hideHint(); teaches(); }
    if (name === 'picture') { pace.setQuality(value); redraw = true; }
    if (name.startsWith('sound')) sound.setLevel(name, value);
  }

  // ---------- the loop ----------
  function show(everything) {
    if (mode === 'scroll') { scroll.draw(); return; }
    if (paint > 0 && paper) { // first the painting, then the real picture that grows through it
      if (!frozen) scroll.draw(paper);
      pipeline.paint.amount.value = paint;
    }
    draw(clock, everything);
  }
  function frame(dt) {
    if (paused) { // the last picture stays on the screen, and the phone rests
      if (!redraw) return false;
      redraw = false;
      show(true);
      return false;
    }
    tellWay();
    if (mist?.waiting) return false; // a new place is being built behind the mist
    clock += dt;
    modeTime += dt;
    hud.update(dt);

    if (mode === 'scroll') {
      const over = scroll.update(dt);
      page.toggle('skippable', scroll.canSkip);
      if (over) scrollEnds();
      show();
      return false; // light work; it says nothing about how fast the forest can be drawn
    }
    if (mode === 'close') {
      if (scroll.ready) { scroll.update(dt); paint += dt / TO_REAL; }
      place.update(ctx, dt);
      if (paint >= 1) { // now it is all painted
        mode = 'scroll';
        paint = pipeline.paint.amount.value = 0;
        pipeline.paint.paper.value = null;
        paper.dispose();
        paper = null;
        sound.only({ tanpura: .12 }, 3);
      }
      show();
      return false;
    }
    if (paint > 0) {
      if (!frozen) scroll.update(dt);
      paint -= dt / TO_REAL;
      if (paint <= 0) paintIsGone();
    }
    driftMist(dt);
    if (mode === 'title') {
      place.title(ctx, modeTime);
      before.turns(engine.camera, modeTime, dt);
      pipeline.look.fade.value = Math.min(1, modeTime / 1.6);
    }
    if (mode === 'arrive' && place.arrive(ctx, modeTime)) play();
    if (mode === 'play') {
      input.update(dt);
      const led = tour.update(dt, place, ctx); // story mode: where he goes by himself
      player.calm = calm || tour.on;           // no swaying steps there
      player.update(dt, input, place, led ?? place.guide(ctx));
      things.update(dt, led ? tour.action : input.action);
      hud.setAction(mist || led ? null : things.current);
      hud.learn(dt);
      place.update(ctx, dt);
    }
    if (mode === 'film') {
      place.update(ctx, dt);
      if (!mist && filmStep(modeTime)) filmEnds();
    }
    marker.update(dt, mode === 'play' && !mist && !tour.drives && (place.fireflies?.() ?? true) ? (things.current?.mark ? things.current : place.goal?.(ctx)) : null);
    show();
    return paint <= 0;
  }

  const pace = createPace(engine, pipeline, { isWaiting: () => mode === 'title', onLean: yes => place.lean(yes) });
  let resizing = 0;
  addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => { pipeline.resize(); pipeline.paint.wide.value = innerWidth / innerHeight; place.cameraJumped(); redraw = true; }, 120);
  });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    wentBadly();
    fail('The picture was lost to save memory. Reload to start again.');
  });

  page.toggle('touch', phone);
  place.title(ctx, 0);
  draw(0, true);
  progress(1);
  offerStart();
  page.add('ready');

  if (still) { // "npm run shot" takes over
    window.game = {
      ctx, place, draw, rehearse, scroll, books, pipeline, Target: THREE.WebGLRenderTarget,
      picture([x, y, z, atX, atY, atZ], time, lit) {
        place.pretend(lit);
        camera.position.set(x, y, z);
        camera.lookAt(atX, atY, atZ);
        draw(time, true);
        return { triangles: pipeline.triangles, calls: pipeline.calls };
      },
      // the scroll at this second of the opening
      async scrollPicture(seconds, book = 'first') { const b = books[book]; await b.load(); b.jump(seconds); b.draw(); },
    };
    return;
  }
  if (import.meta.env.DEV) { // only while developing
    window.game = { ctx, books, get scroll() { return scroll; }, pace, frame, get place() { return place; }, now: () => ({ mode, paused, clock, paint, mist: !!mist, scene: current?.id, at: ctx.at }), playing, rebuild(id) { goTo(id); mist.fresh = true; } };
  }
  Object.keys(settings).forEach(apply);
  onSetting(apply);
  pace.start(frame);
  prepareScroll();
}

if (!document.createElement('canvas').getContext('webgl2')) fail('This scene needs WebGL 2, which this browser does not offer.');
else start().catch(e => { console.error(e); fail('The scene could not load. Check your connection and reload.'); });
