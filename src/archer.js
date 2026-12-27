// How Dhruva aims and shoots by himself in story mode (src/storymode.js), with the same bow and the same few wishes as everybody: hold, look, let go.
//
//   const shoots = createArcher({ eye, looking, bow });
//   shoots(target, hands, { reach, now });       in every frame of a step with `does`
// target: { at, way, r } as in bow.js; reach: metres from which on he draws; now: false, he keeps the bow drawn and waits
import { clamp } from './world.js';

const AHEAD = .40;                 // seconds: his eyes follow somebody who runs this much too late
const ENOUGH = 2.2;                // seconds with a drawn bow; then a fair aim must do
const FAST = 45;                   // metres a second of an arrow at full draw

export function createArcher({ eye, looking, bow }) {
  return function shoots({ at, way, r }, hands, { reach = 30, now = true } = {}) {
    const b = bow.state, far = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), flies = far / FAST, wx = way?.x ?? 0, wy = way?.y ?? 0, wz = way?.z ?? 0;
    hands.look(at.x + wx * (flies + AHEAD), at.y + wy * flies, at.z + wz * (flies + AHEAD));
    const dx = at.x + wx * flies - eye.x, dy = at.y + wy * flies - eye.y, dz = at.z + wz * flies - eye.z, l = Math.hypot(dx, dy, dz) || 1;
    const off = Math.acos(clamp((dx * looking.x + dy * looking.y + dz * looking.z) / l, -1, 1)), wide = Math.atan(r / l);
    if (!b.drawing) { hands.hold(false); if (far < reach && off < .5 && b.empty <= .05) hands.hold(true); return; }
    hands.hold(!(now && b.full && (off < wide * .7 + .02 || b.held > ENOUGH && off < wide + .09)));
  };
}
