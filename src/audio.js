// All sound is played from finished clips (public/snd/ and public/voice/), so the phone does no sound-making while it draws.
//
//   steps, clips ─────────────────────────┐
//   birds and insects ──────────── birds ─┤
//   stream, wind, rain ─────────── water ─┤
//   tanpura, flute ─ calm ─ music ─ tunes ┴─ world ─┐    `world` goes down while somebody speaks, `calm` while a loud sound is heard,
//   war drums ────────────┘                         │    `birds`, `water` and `tunes` while an animal calls (call)
//   an animal that calls ─────────────────── calls ─┤
//   voices ─────────────────────────────────────────┴─ out
// seconds in each loop; the files are .4 s longer so the join cannot be heard
const LOOPS = { forest: 32, tanpura: 19.2, stream: 20, night: 22, fire: 15, river: 20, fall_far: 20, fall: 20, scrub: 3.5, rain: 20, rain_roof: 20, breath: 8, wind: 20, brook: 20, war_march: 24, hooves: 4, teeth: 5, sages_hum: 7.7, night_drone: 44, battle: 20, chant: 15, broom: 8, slosh: 5, stew: 7, spoons: 13.6, village: 20, festival: 14.36, herd_drinks: 8.36, running: 4.40, locusts: 12.36 };
const MUSIC = ['tanpura', 'flute', 'flute_river', 'flute_hill', 'flute_dawn', 'flute_ashram', 'war_drums', 'war_march', 'night_drone', 'rhyme', 'harvest', 'harvest_slow', 'kabaddi_drum', 'dance'];
const DRUMS = ['war_drums', 'war_march'];    // these do not step back for anything
const LOUD = .6, BEHIND_A_SOUND = .5;        // from this loudness on a sound makes the quiet instruments step back, so far
const LOUDEST = .85, BEHIND_A_VOICE = .42;   // 7.5 decibels down
// While an animal calls, the rest steps back, so softly that one notices the animal and not the silence. A recording with birds in it goes down as a whole.
const BIRDS = ['forest', 'night', 'koel', 'peacock', 'robin', 'bulbul', 'frog', 'owl'], WATER = ['stream', 'river', 'fall', 'fall_far', 'rain', 'rain_roof', 'wind', 'brook'];
const BEHIND_A_CALL = { tunes: .5, birds: .33, water: .8 }, GOES = .10, COMES = .5; // it has gone down after three times GOES seconds, and is back after three times COMES
const BEFORE = .18;                          // seconds that the rest begins to step back before the call
const ANIMALS = ['monkey', 'squawk', 'trumpet', 'purr', 'moo', 'snort', 'croak', 'bell', 'boar_grunt']; // wait until a call is over. Birds and frogs that only belong to the forest are left out

const TWICE = ['monkey', 'squawk', 'trumpet', 'moo', 'thunder_near', 'thunder', 'thunder_far']; // these have a second recording, for example moo2.mp3: they are heard in turn, so that an animal does not always say the same

export class Sound {
  constructor() {
    this.clips = {};
    this.levels = { soundAll: 1, soundVoices: 1, soundMusic: 1 };
    this.wanted = {}; // how loud each loop should be; kept here until there is sound at all
    this.loops = {};  // the loops that are running: { volume, side, source }
    this.speaking = null;
    this.playing = {}; // the last start of every clip
    this.held = new Map(); // what sounds only as long as he holds something, by name
    this.second = {};  // which of its two recordings comes next
  }

  // Fetch and unpack while something else is on the screen. Names with "voice/" in front come from public/voice/.
  async load(names, tick) {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    this.unpacker ??= Offline && new Offline(2, 1, 48000);
    await Promise.all(names.flatMap(name => TWICE.includes(name) ? [name, name + '2'] : [name]).map(async name => {
      if (!this.clips[name]) try {
        const file = await (await fetch(name.startsWith('voice/') ? `./${name}.mp3` : `./snd/${name}.mp3`)).arrayBuffer();
        this.clips[name] = await new Promise((ok, no) => this.unpacker.decodeAudioData(file, ok, no));
      } catch { /* the game still plays without this clip */ }
      if (names.includes(name)) tick?.();
    }));
  }
  forget(names) {
    for (const name of names) {
      delete this.clips[name];
      delete this.clips[name + '2'];
      delete this.wanted[name];
      if (!this.loops[name]) continue;
      this.loops[name].source.stop();
      this.loops[name].side.disconnect();
      delete this.loops[name];
    }
  }

  // must be called straight from a tap
  start() {
    if (this.context) { this.resume(); return; }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    const c = this.context = new Context({ latencyHint: 'playback' }); // keeps a deep buffer, so a busy moment cannot break the sound
    const bus = (gain, to) => { const g = c.createGain(); g.gain.value = gain; g.connect(to); return g; };
    this.out = bus(LOUDEST * this.levels.soundAll, c.destination);
    this.voices = bus(this.levels.soundVoices, this.out);
    this.calls = bus(1, this.out);
    this.world = bus(1, this.out);
    this.birds = bus(1, this.world);
    this.water = bus(1, this.world);
    this.tunes = bus(1, this.world);
    this.music = bus(this.levels.soundMusic, this.tunes);
    this.calm = bus(1, this.music);
    this.mood(this.wanted, 1.5);
    this.silent = false;
    c.addEventListener('statechange', () => { if (this.silent && c.state === 'running') c.suspend(); });
    c.resume();
  }

  // a loop starts running the first time it is needed, and then only changes its loudness
  loop(name) {
    if (this.loops[name] || !this.context || !this.clips[name]) return this.loops[name];
    const c = this.context, volume = c.createGain(), side = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), source = c.createBufferSource();
    volume.gain.value = 0;
    source.buffer = this.clips[name];
    source.loop = true;
    source.loopStart = .2;
    source.loopEnd = .2 + LOOPS[name];
    source.connect(volume).connect(side).connect(this.busFor(name));
    source.start(c.currentTime, .2);
    return (this.loops[name] = { volume, side, source });
  }

  busFor(name) { return BIRDS.includes(name) ? this.birds : WATER.includes(name) ? this.water : !MUSIC.includes(name) ? this.world : DRUMS.includes(name) ? this.music : this.calm; }
  // the recording that is heard now, if there are two
  now(name) { return this.second[name] && this.clips[name + '2'] ? name + '2' : name; }
  // An animal calls, when nobody speaks (src/callers.js). Returns the seconds until it is over.
  call(name, gain, side = 0) {
    const now = this.context?.currentTime ?? 0, long = Math.min(this.clips[this.now(name)]?.duration ?? 1, 3) + BEFORE;
    if (!this.context || !this.clips[name]) return long; // without sound it can still be seen
    this.calling = this.play(name, gain, 0, undefined, this.calls, side, now + BEFORE);
    this.callOver = now + long;
    for (const [bus, far] of Object.entries(BEHIND_A_CALL)) {
      const g = this[bus].gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(far, now, GOES);
      g.setTargetAtTime(1, now + long, COMES);
    }
    return long;
  }
  // speech comes first, and so does everything that happens in the story
  endCall() {
    const now = this.context?.currentTime;
    if (!this.calling || now === undefined || now >= this.callOver) return;
    this.fade(this.calling.volume, 0, .12);
    this.callOver = now;
    for (const bus of Object.keys(BEHIND_A_CALL)) { const g = this[bus].gain; g.cancelScheduledValues(now); g.setTargetAtTime(1, now, COMES); }
  }
  // the tanpura and the flutes are quieter for so many seconds, and come back softly
  stepBack(seconds) {
    const now = this.context.currentTime, g = this.calm.gain, until = now + seconds;
    if (until < (this.backAt ?? 0)) return;
    this.backAt = until;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(BEHIND_A_SOUND, now, .10);
    g.setTargetAtTime(1, until, .9);
  }

  fade(volume, to, seconds) {
    const now = this.context.currentTime, g = volume.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + seconds);
  }

  // How loud some loops should be from now on, for example { forest: .9, tanpura: .2 }. The others stay as they are.
  mood(levels, seconds) {
    for (const [name, level] of Object.entries(levels)) {
      this.wanted[name] = level;
      const loop = this.loop(name);
      if (loop) this.fade(loop.volume, level, seconds);
    }
  }
  // the same, but every other loop falls silent
  only(levels, seconds) { this.mood({ ...Object.fromEntries(Object.keys(this.wanted).map(name => [name, 0])), ...levels }, seconds); }

  // for a loop that has a place in the world: call often. side: -1 is fully left, 1 fully right
  near(name, level, side) {
    this.wanted[name] = level;
    const loop = this.loop(name);
    if (!loop) return;
    loop.volume.gain.setTargetAtTime(level, this.context.currentTime, .15);
    loop.side.pan?.setTargetAtTime(side, this.context.currentTime, .15);
  }

  // side: -1 comes from the left, 1 from the right; at: when it begins, on the clock of the sound
  play(name, gain, from = 0, length, to = this.busFor(name), side = 0, at = 0) {
    this.heard?.(name, gain); // a place may want to show where a sound comes from (src/ears.js)
    if (!this.context || !this.clips[name]) return null;
    if (to !== this.calls && this.context.currentTime < (this.callOver ?? 0)) { // one animal at a time
      if (BIRDS.includes(name)) return null;
      if (ANIMALS.includes(name)) at = this.callOver + .1;
    }
    if (gain >= LOUD && to === this.world) this.stepBack(Math.min(length ?? 9, this.clips[name].duration - from, 3));
    const clip = this.clips[this.now(name)];
    if (TWICE.includes(name)) this.second[name] = !this.second[name];
    const source = this.context.createBufferSource(), volume = this.context.createGain();
    source.buffer = clip;
    volume.gain.value = gain;
    if (side && this.context.createStereoPanner) { const pan = this.context.createStereoPanner(); pan.pan.value = side; pan.connect(to); to = pan; }
    source.connect(volume).connect(to);
    source.start(at, from, length ?? source.buffer.duration);
    source.onended = () => volume.disconnect();
    return (this.playing[name] = { source, volume });
  }
  // lets a long clip that was started somewhere else fade away
  fadeOut(name, seconds) {
    const clip = this.playing[name];
    if (!clip || !this.context) return;
    delete this.playing[name];
    this.fade(clip.volume, 0, seconds);
    try { clip.source.stop(this.context.currentTime + seconds + .05); } catch { /* it was over already */ }
  }

  // The sound of work that he does with a held button: call it in every frame, `yes` as long as he is at it. It begins once, and when he
  // takes his hands away it stops with them. Gives back true in the moment it begins. Never use play() for such a sound: it would go on.
  during(name, gain, yes) {
    const own = this.held.get(name);
    if (yes) { if (own) return false; this.held.set(name, this.play(name, gain) ?? {}); return true; }
    if (own) this.lets(name);
    return false;
  }
  lets(name) {
    const { source, volume } = this.held.get(name);
    this.held.delete(name);
    if (!source || !this.context) return;
    volume.gain.setTargetAtTime(0, this.context.currentTime, .05);
    try { source.stop(this.context.currentTime + .3); } catch { /* it was over already */ }
  }
  letsGo() { for (const name of [...this.held.keys()]) this.lets(name); } // he is somewhere else now

  has(name) { return !!this.clips[name]; }

  // Whoever is speaking now stands over there. Call it often: side -1 is fully left, 1 fully right.
  comesFrom(side) {
    const voice = this.speaking;
    if (!voice || !this.context.createStereoPanner) return;
    if (!voice.pan) {
      voice.pan = this.context.createStereoPanner();
      voice.volume.disconnect();
      voice.volume.connect(voice.pan).connect(this.voices);
      voice.pan.pan.value = side;
    }
    voice.pan.pan.setTargetAtTime(side, this.context.currentTime, .1);
  }

  // Plays a recorded line. Only one person speaks at a time.
  speak(id) {
    this.hush();
    this.endCall();
    const voice = this.play('voice/' + id, 1, 0, undefined, this.voices);
    if (!voice) return;
    this.speaking = voice;
    this.world.gain.setTargetAtTime(BEHIND_A_VOICE, this.context.currentTime, .07);
    voice.source.onended = () => {
      voice.volume.disconnect();
      if (this.speaking !== voice) return;
      this.speaking = null;
      this.world.gain.setTargetAtTime(1, this.context.currentTime, .3);
    };
  }
  hush() {
    if (!this.speaking) return;
    const { source, volume } = this.speaking, now = this.context.currentTime;
    this.speaking = null;
    volume.gain.setTargetAtTime(0, now, .04);
    source.stop(now + .2);
    this.world.gain.setTargetAtTime(1, now, .3);
  }

  // one footstep on 'leaves', on 'stone' or in 'water'; steps.mp3 holds five on leaves, then four on stone, half a second apart
  step(surface, shoes) {
    if (surface === 'water') { this.play('splash', .30 + .20 * Math.random()); return; }
    const onStone = surface === 'stone';
    let k;
    do k = onStone ? 5 + (Math.random() * 4 | 0) : Math.random() * 5 | 0; while (k === this.lastStep);
    this.lastStep = k;
    this.play('steps', (onStone ? .5 : .42) * (shoes === 'bare' ? .5 : 1) * (.85 + .3 * Math.random()), k * .5 + .03, .47);
    if (shoes === 'wood') this.play('clack', (onStone ? .5 : .20) * (.8 + .4 * Math.random())); // golden soles
  }

  // name: soundAll, soundVoices or soundMusic; level: 0 to 1
  setLevel(name, level) {
    this.levels[name] = level;
    if (!this.context) return;
    const [node, most] = { soundAll: [this.out, LOUDEST], soundVoices: [this.voices, 1], soundMusic: [this.music, 1] }[name];
    node.gain.setTargetAtTime(most * level, this.context.currentTime, .05);
  }

  // Silence that nothing can undo: the clock of the sound is stopped, and its last cable is pulled out as well. A phone may start the clock
  // again by itself, for example when another app gives the sound back; then it is stopped once more, and until then nothing is heard.
  pause() {
    this.silent = true;
    if (!this.context) return;
    this.out.disconnect();
    this.context.suspend();
  }
  resume() {
    this.silent = false;
    if (!this.context) return;
    this.out.connect(this.context.destination);
    this.context.resume();
  }
}
