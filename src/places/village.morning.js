// The morning he arrives: the headman looks him over, and a boy asks him something that he himself has never asked anybody.
import * as W from './village.world.js';

export const MORNING_SOUNDS = ['3b01', '3b02', '3b03', '3b04', '3b05', '3b06', '3b07', '3b08', '3b09', '3b10', '3b11'].map(id => 'voice/' + id);
const GOPAL = [.75, 11.9], BALU = [2.1, 10.5];      // where they are when he comes out of the field
const TALKS = 3.1, LOOKS = 9;                       // metres: from here on they speak with him; they look up
const WAITS = 14;                                   // seconds until the boy says his name without being asked

export function createMorning(ctx, { people, director, names }) {
  const { player, hud, phone } = ctx, { later } = director, { headman, village_child: boy } = people;
  let part = 'over', since = 0, walks = 0;
  const far = person => Math.hypot(person.at.x - player.x, person.at.z - player.z);
  const says = (person, id) => { const long = director.sayNow(id); person?.talk(long); return long; };
  // lines with their pauses: [who or null for himself, line, seconds afterwards]
  function goes(list, then) { const [now, ...rest] = list; if (!now) { then(); return; } const long = says(now[0], now[1]); later(long + now[2], () => goes(rest, then)); }
  // somebody comes up to him, and stays an arm's length away
  function comes(person, near, how) {
    const d = far(person);
    if (d < near + .25) { if (person.doing === 'walk' || person.doing === 'skip') person.stops(); person.face(player.x, player.z); return true; }
    if ((walks -= 1) < 0) { walks = 40; person.stops(); person.walk([[player.x + (person.at.x - player.x) / d * near, player.z + (person.at.z - player.z) / d * near]], null, how); }
    return false;
  }
  function asksBack() {
    part = 'greet';
    since = 0;
    hud.setVoice('Greet');
  }
  function named() { // he has asked, or the boy could not wait any longer
    part = 'named';
    names.folds(2.4);
    later(.9, () => {
      boy.greets(1.8);
      names.learn('village_child');
      later(.5, () => goes([[boy, '3b10', 1.6], [null, '3b11', .6]], over));
    });
  }
  function over() { part = 'over'; ctx.safe('floor'); people.holds('village_child', false); people.holds('headman', false); }
  const api = {
    way: { mark: [GOPAL[0], W.floorAt(...GOPAL) + 1.7, GOPAL[1]], near: 6 }, // where the village begins, for the wind that shows the way
    get part() { return part; }, get on() { return part !== 'over'; },
    begin() {
      part = 'way'; since = walks = 0;
      for (const [name, [x, z], look] of [['headman', GOPAL, [3.7, 9.0]], ['village_child', BALU, [-.4, 15]]]) { const person = people[name]; people.holds(name, true); person.appear(x, W.floorAt(x, z), z, Math.atan2(look[0] - x, look[1] - z)); person.does(name === 'headman' ? 'listen' : 'stand'); }
    },
    skip() { part = 'over'; },
    press() { if (part !== 'greet') return false; named(); return true; },
    update(dt) {
      since += dt;
      if (part === 'way') {
        if (far(headman) < LOOKS) { headman.does('stand'); headman.face(player.x, player.z); boy.face(player.x, player.z); }
        if (far(headman) < 6.5 && player.z < 17.5 && comes(headman, 2.3, { fast: 1.05 }) && far(headman) < TALKS && director.quiet) {
          part = 'asks';
          later(.5, () => goes([[headman, '3b01', .55], [null, '3b02', .7], [headman, '3b03', .9], [null, '3b04', 1.0], [headman, '3b05', .5]], () => { headman.nod(); part = 'boy'; walks = 0; later(1.1, () => people.holds('headman', false)); }));
        }
      } else if (part === 'asks') headman.face(player.x, player.z);
      else if (part === 'boy') {
        if (comes(boy, 1.55, { fast: 1.5, how: 'skip' }) && director.quiet) { part = 'talks'; later(.4, () => goes([[boy, '3b06', .45], [null, '3b07', .5], [boy, '3b08', .6], [null, '3b09', .5]], asksBack)); }
      } else if (part === 'greet') {
        boy.face(player.x, player.z);
        if (since > 4 && !api.hinted) { api.hinted = true; hud.hint(phone ? 'Tap Greet' : 'Q to greet', 6); }
        if (since > WAITS) named();
      } else if (part === 'talks' || part === 'named') boy.face(player.x, player.z);
    },
    hinted: false,
  };
  return api;
}
