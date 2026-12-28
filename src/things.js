// Things the player can use with the Action button. A place adds them; this decides which one is meant.
import * as THREE from 'three';

const REACH = 2.2;                         // metres, to the thing's edge, if the thing does not say otherwise
const WITHIN = Math.cos(30 * Math.PI / 180); // from the middle of the view
const LET_GO = Math.cos(36 * Math.PI / 180); // a little more once chosen, so the button never flickers at the edge

export class Things {
  constructor(camera) {
    this.camera = camera;
    this.list = new Set();
    this.current = null; // the thing that Action would use now
    this.working = null; // the thing being held right now
    this.looking = new THREE.Vector3();
  }

  // thing: {
  //   at: [x, y, z]      where to look            size: metres from its middle to its edge
  //   mark: [x, y, z]    where the firefly sits; null: there is nothing to show, it goes on showing where the story continues
  //   word, icon         what the button says
  //   hold: seconds      leave out for a quick tap
  //   pace()             how fast the work goes right now, 1 is usual; may be missing
  //   within: metres     how near he has to be, to its edge; for work with bare hands, which do not reach far
  //   low: true          it lies on the ground: the player need not look straight down at it
  //   ring: true         a tapped thing that shows `done` as a ring, for work done in many small taps
  //   first()            true while it comes before everything else; may be missing
  //   pulses()           true while its button pulses gently; may be missing
  //   ready()            true while it can be used
  //   use()              what happens
  // }
  add(thing) {
    thing.done = 0; // share of a hold that is finished; letting go early keeps it
    this.list.add(thing);
    return thing;
  }
  clear() { this.list.clear(); this.current = this.working = null; }

  distance(thing) {
    const [x, , z] = thing.at, p = this.camera.position;
    return Math.max(0, Math.hypot(x - p.x, z - p.z) - (thing.size ?? 0));
  }
  // how directly the player looks at it: 1 is dead centre
  facing(thing) {
    const [x, y, z] = thing.at, p = this.camera.position, d = this.looking;
    const dx = x - p.x, dy = (y - p.y) * (thing.low ? .4 : 1), dz = z - p.z;
    return (dx * d.x + dy * d.y + dz * d.z) / (Math.hypot(dx, dy, dz) || 1);
  }

  choose() {
    this.camera.getWorldDirection(this.looking);
    let best = null, bestDistance = Infinity;
    for (const thing of this.list) {
      if (!thing.ready()) continue;
      const d = this.distance(thing);
      if (thing.first?.() && d < (thing.within ?? REACH) && this.facing(thing) > WITHIN) { this.current = thing; return; }
      if (d < bestDistance && d < (thing.within ?? REACH) && this.facing(thing) > WITHIN) { best = thing; bestDistance = d; }
    }
    // stay with the chosen one until another is clearly closer
    const old = this.current;
    if (old && old !== best && old.ready()) {
      const d = this.distance(old);
      if (d < (old.within ?? REACH) * 1.05 && this.facing(old) > LET_GO && !(best && bestDistance < d * .9)) best = old;
    }
    this.current = best;
  }

  // action: { down, pressed }. Returns true when something was used.
  update(dt, action) {
    // while holding, he may look away to aim; only walking off or letting go ends it
    const working = this.working;
    if (working && action.down && working.ready() && this.distance(working) < REACH * 1.15) {
      this.current = working;
      working.done = Math.min(1, working.done + dt / working.hold * (working.pace?.() ?? 1));
      if (working.done < 1) return false;
      this.working = null;
      working.use();
      return true;
    }
    this.working = null;
    this.choose();
    if (!action.pressed || !this.current) return false;
    if (this.current.hold) { this.working = this.current; return false; }
    this.current.use();
    return true;
  }
}
