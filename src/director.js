// Keeps the time of one scene: things that happen a little later, and lines that wait until the one before is over.
// Everything here stops while the game is paused, because the place only updates it while time runs.
export function createDirector({ say }) {
  const jobs = [], waiting = [];
  const director = {
    clock: 0,       // seconds since the scene began
    busy: 0,        // the clock at which the last line is over
    later(seconds, run) { jobs.push({ at: director.clock + seconds, run }); },
    // says a line when nobody else is speaking, but not before `delay` seconds from now
    speak(id, delay = 0) { waiting.push({ id, from: director.clock + delay }); },
    sayNow(id) {
      const seconds = say(id);
      director.busy = director.clock + seconds + .25;
      return seconds;
    },
    get quiet() { return director.clock > director.busy; },
    get expecting() { return waiting.length > 0; }, // lines that still have to be said
    forget(...ids) { for (let i = waiting.length; i--;) if (!ids.length || ids.includes(waiting[i].id)) waiting.splice(i, 1); }, // without names: all lines
    restart() { director.clock = director.busy = 0; jobs.length = waiting.length = 0; },
    update(dt) {
      const now = director.clock += dt;
      for (let i = 0; i < jobs.length; i++) if (now >= jobs[i].at) { jobs.splice(i--, 1)[0].run(); if (director.clock !== now) return; } // it has begun anew: what was planned since then counts from there
      if (now < director.busy) return;
      for (let i = 0; i < waiting.length; i++) if (now >= waiting[i].from) { director.sayNow(waiting.splice(i, 1)[0].id); return; }
    },
  };
  return director;
}
