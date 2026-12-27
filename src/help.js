// Help without nagging, from the second chapter on. Without progress: the wind after 15 seconds, he mutters after 30, the parrot flies
// ahead after 45, and from then on the wind comes again every 15 seconds and the parrot calls. Never while the player is busy with something.
//
//   const help = createHelp(ctx, { wind, mutter, ahead });     mutter(): says something useful and returns true, or false if there is nothing to say
//                                                              ahead(first): the parrot flies there; first is false when he only calls again
//   help.update(dt, goal, { busy, quiet });                    goal: { mark: [x, y, z], near } or null, the place where the story goes on
const EVERY = 15;                   // seconds without progress until the first help, and from each to the next
const CLOSER = 1.5;                 // metres that count as progress

export function createHelp({ player, things }, { wind, mutter, ahead }) {
  const last = [0, 0, 0];
  let has = false, best = 0, waited = 0, step = 0, calls = false;
  const again = () => { waited = 0; step = 0; calls = false; };
  return {
    get step() { return step; },       // how much help there has been: 1 the wind, 2 he muttered, 3 the parrot
    get waited() { return waited; },
    get mark() { return last; },
    reset() { has = false; again(); wind.stop(); },
    update(dt, goal, { busy, quiet }) {
      wind.update(dt);
      if (!goal) { has = false; return; }
      const [x, , z] = goal.mark, d = Math.hypot(player.x - x, player.z - z);
      if (!has || Math.hypot(x - last[0], z - last[2]) > CLOSER) { has = true; best = d; again(); goal.mark.forEach((v, i) => { last[i] = v; }); }
      if (things.current === goal || d < (goal.near ?? 0)) { best = Math.min(best, d); again(); return; } // he is there
      if (d < best - CLOSER) { best = d; again(); }
      if (busy) return;
      if (calls && !wind.blows && quiet) { calls = false; ahead(false); }
      if ((waited += dt) < EVERY || !quiet || wind.blows) return;
      waited = 0;
      step++;
      if (step === 2 && mutter()) return;
      if (step === 3) { ahead(true); return; }
      wind.blow(goal);
      calls = step > 3;
    },
  };
}
