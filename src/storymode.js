// Story mode, for people who have never walked through a game: Dhruva walks and acts by himself. The player looks around and chooses.
//
// He does nothing that a player could not do. He walks on the same ground, looks at the same things and presses the same Action. So whatever
// works here works in normal play too, and where he gets stuck a player would as well.
//
// What he does next is said by the place, in every frame, from what has happened so far: `place.tale(ctx)` gives one step, or null while he
// only has to wait. So he can always go on, wherever the player has led him meanwhile, and after every pause. A step:
//   id          its name; a new name is a new step
//   at          [x, z], where he stands for it; without it: close to `thing`, or where he is
//   face        [x, y, z], what he looks at; without it: `thing`
//   thing       what he uses there (things.js), tapped or held as it has to be          here: true, without taking a step
//   alike       other things that would do just as well, if his hand is on one of them
//   beat(n)     seconds before his tap number n, if it has to be tapped in a rhythm
//   voice       true: he presses the Voice button
//   yours       'ask', 'bow' or 'greet': this moment belongs to the player, who presses that button (YOURS). He stands there and waits, however long it takes
//   does(dt, hands, time)   for skills: called in every frame while he is at it. hands: hold(yes), tap(), look(x, y, z), walk(vx, vz), listen(yes), stir and quick (1 is usual)
//   stay        seconds that he stands and looks
//   choice      two answers, for the player: [text, text]; `chosen(i)` gets the number
//   waits       true: he does not begin yet, for example because somebody speaks
//   done()      runs when a step with `voice`, `stay` or only `at` is over; the others are over when the story has changed
//
// The player may look around at any time, and the view comes back by itself. Whoever touches the stick (or W A S D) walks himself.
import { clamp } from './world.js';
import { createWays, HOP } from './ways.js';

export const READY = true;          // story mode can play all of Chapter 1. While this was false, only test links knew it
const PACE = 1.25, GAINS = 1.2;     // metres a second, and how much faster he gets in each second
const TURN = .70, SOON = 1.5, SOFT = 2.8; // the most he turns in a second, in radians; how early he slows down; how softly he starts
const COMES_BACK = 3, SOFTLY = 2;   // seconds after the player has looked around until the view comes back, and in which it does
const OWN = 5;                      // seconds after the player has let go of the stick until he walks on by himself
const LOW = -.58;                   // he does not look steeper down than this at things on the ground, in radians
const BREATH = .8;                  // seconds between looking at something and using it
const REACH = [.70, 1.25];          // metres from the edge of a thing that is a good place to use it
const STUCK = 3.5, MEETS = .7, TRIES = 3; // seconds without getting anywhere, and how often he looks for another way before he is simply put there

const YOURS = { ask: ['Press Ask', 'Press Q to ask'], bow: ['Press Bow', 'Press Q to bow'], greet: ['Press Greet', 'Press Q to greet'] }; // on a phone and on a PC

export function createStoryMode({ player, things, hud, input, camera, settings, phone, isOn }) {
  const act = { down: false, pressed: false, lost: false }, guide = { vx: 0, vz: 0, yaw: 0, pitch: 0, pull: 5 }, page = document.body.classList;
  let place = null, ways = null, step = null, phase = 'go', time = 0, way = null, search = null, corner = 0, taps = 0, tries = 0, closer = 0;
  let own = 0, free = 0, back = 1, drives = false, speed = 0, yaw = 0, pitch = 0, turns = 0, tilts = 0, far = 0, lastFar = 0, still = 0, round = false, asked = false, told = false;
  let goalX = 0, goalZ = 0;         // where the way leads that he is on
  let listens = false;              // he holds the Listen button
  let dirX = 0, dirZ = 0, wasWalking = 0; // which way he went last, so that he does not stop short between two pieces of a way
  const log = [];                   // what he has done, and where he was stuck: for tests

  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const from = (x, z) => Math.hypot(x - player.x, z - player.z);
  const facing = (x, y, z) => { const p = camera.position; return [Math.atan2(p.x - x, p.z - z), clamp(Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z)), -.95, .95)]; };

  function letGo() { act.down = act.pressed = false; }
  function begin(next) {
    if (asked) { hud.endAsking(); asked = false; input.showMouse = false; }
    step = next;
    ways?.forget();
    letGo();
    hands.stir = 0; hands.quick = 1;
    listens = false;
    phase = 'go';
    time = taps = tries = closer = 0;
    way = search = null;
    still = 0;
    if (next) log.push(next.id);
  }
  // is x, z a good place for this step?
  const fits = (x, z, there = 0) => { // there: he stands a little too close already. That is no reason to step back
    if (step.at) return Math.hypot(x - step.at[0], z - step.at[1]) < (step.near ?? .3);
    const [tx, , tz] = step.thing.at, d = Math.hypot(x - tx, z - tz) - (step.thing.size ?? 0), most = step.thing.within ?? 9; // work with bare hands is done close by
    return d > (there && most < 9 ? -1 : Math.min(REACH[0], most * .5) - there) && d < Math.min(REACH[1], most - .10); // and his hands may have taken him right up to it
  };
  const target = () => step.at ?? [step.thing.at[0], step.thing.at[2]];

  // one step further on the way; returns true when he is there
  function walks(dt) {
    if (step.here || (!step.at && !step.thing) || fits(player.x, player.z, way ? 0 : .15)) { way = search = null; return true; }
    if (way && Math.hypot(target()[0] - goalX, target()[1] - goalZ) > .5) way = search = null; // what he goes to has moved
    if (!way) {
      if (!search) [goalX, goalZ] = target();
      search ??= ways.search(player.x, player.z, fits, ...target());
      const { value, done } = search.next();
      if (!done) { if (wasWalking > 0) { guide.vx = dirX * speed; guide.vz = dirZ * speed; } return false; }
      search = null;
      if (!value) { fails('no way'); return false; }
      way = value;
      corner = 1;
      if (way.length < 2) return true;
    }
    while (corner < way.length - 1 && (from(...way[corner]) < .12 || from(...way[corner]) < .32 && ways.free(player.x, player.z, ...way[corner + 1]))) corner++; // he never cuts a corner that something stands in
    const [x, z] = way[corner], d = from(x, z);
    let left = d;
    for (let i = corner; i < way.length - 1; i++) left += Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]);
    if (d < .12 && corner === way.length - 1) { way = null; return true; }
    const heading = Math.atan2(player.x - x, player.z - z), off = Math.abs(wrap(heading - player.yaw));
    const wants = Math.min(PACE * Math.min(1, player.pace * 1.3), .35 + left * 1.3) * (free > 0 ? .8 : clamp(1.45 - off * .9, .12, 1)); // he turns first, and walks then
    speed += clamp(wants - speed, -GAINS * 2 * dt, GAINS * dt);
    dirX = (x - player.x) / (d || 1); dirZ = (z - player.z) / (d || 1);
    guide.vx = dirX * speed;
    guide.vz = dirZ * speed;
    wasWalking = .4;
    // a ledge: he hops up. A steep slope rises as much, but not all at once
    if (off < .7 && !player.inAir) {
      let low = place.floorAt(player.x, player.z), edge = 0;
      for (let r = .085; r < .35; r += .085) { const high = place.floorAt(player.x + dirX * r, player.z + dirZ * r); edge = Math.max(edge, high - low); low = high; }
      if (edge > .22 && edge < HOP + .1) player.jump();
    }
    // his eyes are on the way a little ahead, and in good time on what he goes to
    if (left > 2.4 || (!step.face && !step.thing)) { let i = corner, more = d; while (i < way.length - 1 && more < 2.4) { i++; more += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]); } looks(way[i][0], player.y - .22 * Math.min(3, more), way[i][1]); } else looksThere();
    // does he get anywhere?
    far = left;
    if (Math.abs(far - lastFar) > .25) { lastFar = far; still = 0; round = false; }
    else if ((still += dt) > STUCK) fails();
    else if (still > MEETS && !round && inFront()) { round = true; way = search = null; } // somebody has come towards him: he looks for a way round, before both of them wait for each other
    return false;
  }
  function inFront() { // does something stand right before him, where he wants to go?
    return place.blocks.some(([x, z, r]) => { const ox = x - player.x, oz = z - player.z, along = ox * dirX + oz * dirZ; return along > 0 && along < r + .6 && Math.abs(ox * dirZ - oz * dirX) < r + .25; });
  }
  function fails(why = 'gets nowhere') {
    way = search = null;
    still = 0;
    log.push(`stuck: ${step.id} at ${player.x.toFixed(2)} ${player.z.toFixed(2)}, ${why}`);
    if (!step.here) ways.avoid(player.x + dirX * .3, player.z + dirZ * .3); // not the same way again
    if (++tries < TRIES || step.here) return;
    tries = 0;
    const [x, z] = target(); // nobody should ever see this; but the story goes on in any case
    log.push('put there: ' + step.id);
    for (let k = 0; k < 24; k++) { const a = k * 2.4, r = .4 + k * .07, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (place.canStand(px, pz) && place.blocks.every(([bx, bz, br]) => Math.hypot(px - bx, pz - bz) > br)) { player.x = px; player.z = pz; return; } }
  }

  let wantYaw = 0, wantPitch = 0;
  function looks(x, y, z) { [wantYaw, wantPitch] = facing(x, y, z); }
  function looksThere() { if (step.face) looks(...step.face); else if (step.thing && !step.here) { const [x, y, z] = step.thing.at; looks(x, step.thing.low ? y + .35 : y, z); if (step.thing.low) wantPitch = Math.max(wantPitch, LOW); } }

  const press = () => { act.down = act.pressed = true; };
  const hands = {
    stir: 0, quick: 1,
    hold(yes) { if (yes && !act.down) press(); else if (!yes) act.down = false; },
    tap: press,
    look: looks,
    walk(vx, vz) { guide.vx = vx; guide.vz = vz; },
    listen(yes) { listens = yes; },
  };
  function acts(dt) {
    time += dt;
    if (step.choice) {
      if (asked) return;
      asked = true;
      input.showMouse = true;
      input.freeMouse();
      input.release();
      const now = step;
      hud.ask('', now.choice, i => { // straight from the tap. It stays as long as he likes
        asked = false;
        input.showMouse = false;
        input.hideMouse();
        hud.buzz();
        log.push(`chose: ${now.choice[i]}`);
        now.chosen(i);
      }, true);
      return;
    }
    if (step.yours && step.at && from(...step.at) > (step.near ?? .3) + .6) { phase = 'go'; time = 0; return; } // whoever he wants to greet has walked on: after him
    if (step.yours) { if (time > 3) { time = -14; hud.hint(YOURS[step.yours][phone ? 0 : 1], 8, true); } return; }
    if (step.does) { step.does(dt, hands, time); return; }
    if (step.voice) { if (time > .1) { input.onVoice(); step.done?.(); } return; }
    if (step.stay || !step.thing) { if (time > (step.stay ?? 0)) step.done?.(); return; }
    if (step.beat) { if (time > step.beat(taps)) { time = 0; taps++; press(); } return; }
    if (things.current !== step.thing && !step.alike?.includes(things.current) && !things.working) { letGo(); if (time > 1.2) { phase = 'closer'; time = 0; } return; }
    if (step.thing.hold) { if (!act.down) { press(); time = 0; } else if (!things.working && time > .6) letGo(); return; }
    if (taps === 0) { press(); taps = 1; } else if (time > 3) { taps = 0; phase = 'go'; time = 0; } // nothing has happened: once more
  }

  const story = {
    log,
    get on() { return isOn(); },
    get drives() { return drives; },   // he walks by himself at this moment
    get step() { return step?.id ?? null; },
    get phase() { return phase; },
    get way() { return way; },          // for tests
    get waitsFor() { return phase === 'act' && !(player.bowing > 0) && step?.yours || null; }, // the button that he waits for
    get own() { return own; },
    get listens() { return drives && listens; },
    get stir() { return hands.stir; },  // how quickly his hands move while he rubs or sweeps, 0 to 1
    get looked() { return free > 0; }, // the player is looking around
    action: act,
    // the player wants to walk himself, or has pressed something
    takes() {
      if (own <= 0 && drives) { begin(null); if (!told) { told = true; hud.hint(phone ? 'You walk now. Let go, and he walks on' : 'You walk now. Stop, and he walks on', 6, true); } }
      own = OWN;
    },
    // Called in every frame of play. Returns the way he goes, for player.js, or null when the player walks himself.
    update(dt, now, ctx) {
      lifts();
      wasWalking -= dt;
      const can = isOn() && !!now.tale;
      if (now !== place) { place = now; ways = createWays(now); begin(null); own = 0; }
      if (can && input.walks) story.takes(); else own = Math.max(0, own - dt);
      const was = drives;
      drives = can && own <= 0;
      if (drives !== was) { page.toggle('led', drives); hud.hushed = drives; if (drives) { hud.hideHint(); yaw = player.yaw; pitch = player.pitch; turns = tilts = speed = 0; back = 0; } else begin(null); }
      if (!drives) return null;
      player.used = true;               // nobody has to be led into the clearing
      const next = now.tale(ctx), led = now.guide(ctx);
      if (next?.id !== step?.id) begin(next); else if (next) step = next;

      if (player.placed || Math.abs(wrap(player.yaw - yaw)) > .5 || Math.abs(player.pitch - pitch) > .5) { player.placed = false; yaw = player.yaw; pitch = player.pitch; turns = tilts = speed = 0; } // the place has put him somewhere else, for example out of bed
      guide.vx = guide.vz = 0;
      wantYaw = yaw; wantPitch = clamp(pitch, -.25, .25); // with nothing to look at his eyes come back to the horizon
      let goes = false;
      if (step) {
        if (phase === 'go') { if (walks(dt)) { phase = 'look'; time = 0; } else goes = true; }
        if (phase === 'closer') { // things.js means something else, or he stands a little too far away
          const [x, z] = [step.thing.at[0], step.thing.at[2]], d = from(x, z) || 1;
          looksThere();
          if (d > (step.thing.size ?? 0) + .62 && time < 1.4) { guide.vx = (x - player.x) / d * .45; guide.vz = (z - player.z) / d * .45; }
          if ((time += dt) > 1.8) { phase = 'look'; time = 0; if (++closer > 4) { closer = 0; fails(); } }
        }
        if (phase === 'look') {
          looksThere();
          if (led?.pull) { wantYaw = led.yaw; wantPitch = led.pitch; } // the place shows him the same thing, perhaps from closer by: that counts as looking
          time = Math.abs(wrap(wantYaw - player.yaw)) < .10 && Math.abs(wantPitch - player.pitch) < .16 && !step.waits && free <= 0 ? time + dt : 0;
          if (time > BREATH) { phase = 'act'; time = taps = 0; }
        }
        if (phase === 'act') { looksThere(); acts(dt); }
      }
      if (!goes) speed = Math.max(0, speed - GAINS * 2 * dt);
      if (led && led.pull !== 0) { // the place shows him something, or he watches his hands; sometimes it takes him along
        wantYaw = led.yaw; wantPitch = led.pitch;
        if (led.vx || led.vz) { const calm = led.steps ? Math.min(1, PACE / Math.hypot(led.vx, led.vz)) : 1; guide.vx = led.vx * calm; guide.vz = led.vz * calm; }
      }

      // his eyes: slowly, and softly at both ends
      const looking = input.looking || Math.abs(input.turnYaw) + Math.abs(input.turnPitch) > .0005;
      if (looking) { free = COMES_BACK; back = 0; }
      else if (free > 0) free -= dt;
      else back = Math.min(1, back + dt / SOFTLY);
      if (free > 0) { yaw = player.yaw; pitch = player.pitch; turns = tilts = 0; guide.pull = 0; guide.yaw = player.yaw; guide.pitch = player.pitch; return guide; }
      const { quick } = hands, soon = SOON * quick, most = TURN * back * quick, gently = 1 - Math.exp(-dt * SOFT * quick);
      turns += (clamp(wrap(wantYaw - yaw) * soon, -most, most) - turns) * gently;
      tilts += (clamp((wantPitch - pitch) * soon, -TURN * .7 * back, TURN * .7 * back) - tilts) * gently;
      yaw += turns * dt;
      pitch += tilts * dt;
      guide.yaw = yaw;
      guide.pitch = pitch;
      guide.pull = 5 * quick;
      return guide;
    },
    stop() { begin(null); drives = false; own = free = 0; place = null; told = false; page.remove('led'); hud.hushed = false; log.length = 0; },
  };
  // a tap lasts one picture; only work that takes time is held
  function lifts() { act.pressed = false; if (!step?.thing?.hold && !step?.does) act.down = false; }
  return story;
}
