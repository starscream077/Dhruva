// Help that grows until nobody can miss it, in every chapter. Without progress on the way of the story:
//   15 seconds   a gust with 6 leaves          45 seconds   a gust with 20, and the parrot flies there
//   30 seconds   12, and he mutters            60 seconds   a steady stream from his feet to the place, until he arrives
// By day the wind carries leaves, at night it is fireflies. All of it is gone at once when he has done the next thing or arrives, and
// everything waits while he is busy with something or with an animal, so that it never pulls him away. Where waiting is right the
// place has no goal, and then there is no help at all.
//
//   const help = createHelp(ctx, { wind, night, dark, mutter, ahead });
//       wind, night     two winds (src/wind.js): by day, and as long as dark() is true; one of them is enough
//       mutter()        he says something useful
//       ahead(first)    the parrot flies there; first is false when he only calls again
//   help.update(dt, goal, { busy, quiet });     every frame
//       goal            { mark: [x, y, z], near, leg, along } or null: where the story goes on. near: from so close on he has arrived.
//                       leg: true if that is only a piece of the way; the stream then goes on to the next piece.
//                       along: with leg, how many metres of the way he has done; only more of them are progress, not walking back
//   help.done();        he got somewhere: everything begins again
const STEPS = [15, 30, 45, 60];     // seconds without progress
const MANY = [6, 12, 20];           // leaves in a gust; the stream has as many as the wind can carry, 40
const AGAIN = 15;                   // seconds from one call of the parrot to the next while the stream flows
const CLOSER = 1.5, FURTHER = 3;    // metres that count as progress: towards the place, or along a way
const THERE = 30;                   // seconds at the place without doing anything until he mutters

export function createHelp({ player, things }, { wind, night = wind, dark = () => false, mutter = () => {}, ahead = () => {} }) {
  const last = [0, 0, 0], winds = night === wind ? [wind] : [wind, night];
  let has = false, leg = false, best = 0, done = 0, waited = 0, there = 0, step = 0, air = wind; // best: the closest he has been; done: the most of the way
  const again = () => { waited = 0; step = 0; };
  const over = () => { again(); for (const w of winds) w.fades(); };
  const help = {
    get step() { return step; },       // how much help there has been: 1 and 2 gusts, 3 the parrot, 4 the stream
    get waited() { return waited; },   // seconds without progress
    get mark() { return last; },
    done: over,
    reset() { has = false; again(); for (const w of winds) w.stop(); },
    update(dt, goal, { busy, quiet }) {
      for (const w of winds) w.update(dt);
      if (!goal) { if (has) { has = false; over(); } return; }
      const [x, y, z] = goal.mark, d = Math.hypot(player.x - x, player.z - z), flows = step === STEPS.length;
      if (!has || Math.hypot(x - last[0], z - last[2]) > CLOSER) { // another place
        if (has && !leg) over(); else if (!flows && !(has && goal.leg)) again();
        if (!has || !leg) done = goal.along ?? 0;
        has = true;
        best = d;
        there = 0;
      }
      last[0] = x; last[1] = y; last[2] = z;
      leg = !!goal.leg;
      if (things.current === goal || d < (goal.near ?? 0)) { // he is there
        best = Math.min(best, d);
        if (leg) return;
        over();
        if (!busy && quiet && (there += dt) > THERE) { there = 0; mutter(); }
        return;
      }
      there = 0;
      const nearer = leg ? goal.along > done + FURTHER : d < best - CLOSER;
      if (nearer) { best = d; done = goal.along ?? 0; if (!flows) again(); } // he is on his way: what is in the air may finish its flight, so that he can follow it
      if (busy) { for (const w of winds) w.fades(); return; }
      const now = dark() ? night : wind;
      if (now !== air) { air.fades(); air = now; }
      waited += dt;
      if (flows) {
        air.stream(goal);
        if (waited > STEPS.at(-1) + AGAIN && quiet) { waited = STEPS.at(-1); ahead(false); }
        return;
      }
      if (waited < STEPS[step] || !quiet || air.blows) return;
      waited = STEPS[step];            // whatever had to wait for somebody who spoke does not come all at once afterwards
      step++;
      if (step === STEPS.length) { air.stream(goal); return; }
      air.blow(goal, MANY[step - 1]);
      if (step === 2) mutter();
      if (step === 3) ahead(true);
    },
  };
  return help;
}
