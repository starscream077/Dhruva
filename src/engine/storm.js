// Lightning and thunder. `flash` says how bright the sky is right now, 0 to 1; the place adds it to its light.
// Never more than two flashes in one second, and with "Soft lightning" or reduced motion one slow glow instead.
const SOFT = .42, APART = 1.3; // how bright the soft one gets; the least seconds between two strikes

export function createStorm({ sound, settings, player, calm }) {
  let age = 99, power = 0, soft = false, next = 5, since = 99;
  const rolling = [];
  const burst = (t, lasts, fades) => t < 0 ? 0 : t < lasts ? 1 : Math.exp((lasts - t) / fades);
  const storm = {
    flash: 0, strikes: 0,
    every: [9, 15],   // seconds between two strikes that come by themselves; null: none
    distance: .5,     // 0 right above him, 1 far beyond the hills
    // seconds: how long after the flash the thunder comes. Returns false when the last one was too short a while ago.
    strike(strength = 1, seconds = .5 + 2 * storm.distance * (.6 + .4 * Math.random())) {
      if (since < APART) return false;
      since = age = 0;
      power = strength;
      soft = calm || settings.softLightning;
      storm.strikes++;
      if (storm.every) next = storm.every[0] + Math.random() * (storm.every[1] - storm.every[0]);
      rolling.push({ wait: seconds, near: seconds });
      return true;
    },
    // only thunder, from beyond the hills: for the time before the rain, when no lightning is to be seen
    rumble(seconds = 0) { rolling.push({ wait: seconds, near: 9 }); },
    // lets the next one come after so many seconds
    wait(seconds) { next = seconds; },
    reset() { age = since = 99; rolling.length = 0; storm.flash = 0; storm.strikes = 0; storm.every = [9, 15]; storm.distance = .5; next = 5; },
    update(dt) {
      age += dt;
      since += dt;
      if (storm.every && (next -= dt) <= 0) storm.strike(.75 + .25 * Math.random());
      storm.flash = age > 3 ? 0 : power * (soft ? SOFT * Math.sin(Math.min(1, age / 1.1) * Math.PI) ** 2
        : Math.max(burst(age, .08, .055), .6 * burst(age - .17, .06, .09)) + .10 * Math.exp(-age / .4)); // a flash, a weaker one, and the clouds that glow after it
      for (let i = 0; i < rolling.length; i++) {
        if ((rolling[i].wait -= dt) > 0) continue;
        const [{ near }] = rolling.splice(i--, 1);
        sound.play(near < .8 ? 'thunder_near' : near < 1.7 ? 'thunder' : 'thunder_far', near < .8 ? .85 : near < 1.7 ? .75 : .7);
        if (near < .8 && !calm) player.shake = Math.max(player.shake, .10);
      }
    },
  };
  return storm;
}
