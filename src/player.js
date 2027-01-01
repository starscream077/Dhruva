// The player's body: walking, running, hopping, looking. The camera is the player's eyes.
import { clamp } from './world.js';

const EYES = 1.62;               // metres above the feet
const WALK = 2.1, RUN = 3.6;     // metres a second
const STRIDE = .78, RUN_STRIDE = 1.15;
const STEP_UP = .3, STEP_DOWN = .6; // the highest edge he walks up, and down, without jumping
const GRAVITY = 9.8, HOP = Math.sqrt(2 * GRAVITY * .45); // a hop of 0.45 m
const LOOK_DOWN = -1.2, LOOK_UP = 1.3;
const SLIP = .85;                // seconds a slip lasts
const BOW = 1.6;                 // seconds for bowing his head and lifting it again

// the directions in which somebody at `from` sees the point x, y, z; the same object every time
const aimed = { yaw: 0, pitch: 0 };
export function aimAt(from, x, y, z) {
  const dx = x - from.x, dy = y - from.y, dz = z - from.z;
  aimed.yaw = Math.atan2(-dx, -dz);
  aimed.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return aimed;
}

export class Player {
  constructor({ camera, sound, calm }) {
    this.camera = camera;
    this.sound = sound;
    this.calm = calm; // the person asked their device for less motion: no head bob
    this.shoes = null; // 'wood' for the golden sandals, 'bare' without them, null where it does not matter
    this.x = this.z = this.y = 0;
    this.stand(0, 0, 0, 0, 0);
  }

  // put him somewhere, standing still
  stand(x, z, floor, yaw, pitch) {
    this.x = x;
    this.z = z;
    this.y = floor + EYES; // eye height, follows the ground softly
    this.yaw = this.toYaw = yaw;
    this.pitch = this.toPitch = pitch;
    this.placed = true; // for story mode: it begins again from here
    this.vx = this.vz = 0;
    this.air = this.rise = 0; // height above the ground while hopping, and speed upward
    this.stride = 0;
    this.bob = 0;
    this.idle = 0;
    this.used = false; // true once the player has walked by themselves
    this.low = this.sunk = 0; // how far he should kneel down, in metres, and how far he has
    this.still = false;       // busy with his hands: he stays where he is
    this.pace = 1;            // share of his usual speed
    this.burden = false;      // he carries something in both arms: no hopping
    this.grip = 20;           // how closely the view follows what the thumb or the mouse wants
    this.ease = 1;            // share of the usual look speed, less while dragging does something else
    this.shake = 0;           // something hit his head: the view jumps, 1 is a lot
    this.slipping = 0;        // seconds left of a slip
    this.tilt = 0;
    this.roll = this.rolled = 0; // how far he lies on his side, in radians
    this.bowing = 0;          // seconds left of a bow
  }

  bow() { if (this.bowing > 0 || this.inAir) return false; this.bowing = BOW; return true; }

  get inAir() { return this.air > 0 || this.rise > 0; }

  jump() {
    if (this.inAir || this.still || this.burden || this.low > .2) return false;
    this.rise = HOP;
    return true;
  }

  // his feet go one way and the view leans the other; no fall
  slip() {
    if (this.slipping > 0) return;
    this.slipping = SLIP;
    this.side = Math.random() < .5 ? -1 : 1;
    const speed = Math.max(1.5, Math.hypot(this.vx, this.vz) * 1.1), way = Math.atan2(this.vx, this.vz) + this.side * .35;
    this.slideX = Math.sin(way) * speed;
    this.slideZ = Math.cos(way) * speed;
  }

  // may he stand at x, z, coming from where he is now?
  canGo(place, x, z) {
    if (!place.canStand(x, z)) return false;
    const up = place.floorAt(x, z) - place.floorAt(this.x, this.z);
    if (up > STEP_UP + this.air || up < -STEP_DOWN - this.air) return false;
    for (const [bx, bz, r] of place.blocks) { // round things; he may always walk away from one, never deeper in
      const d = (x - bx) ** 2 + (z - bz) ** 2;
      if (d < r * r && d < (this.x - bx) ** 2 + (this.z - bz) ** 2) return false;
    }
    return true;
  }

  // guide: null, or { vx, vz, yaw, pitch } while the place leads him along by itself; without vx and vz he walks as he likes
  update(dt, input, place, guide) {
    const ease = 1 - Math.exp(-dt * 6);

    this.toYaw += input.turnYaw * this.ease;
    this.toPitch = clamp(this.toPitch + input.turnPitch * this.ease, LOOK_DOWN, LOOK_UP);
    if (guide) { // `pull`: how firmly his eyes are led, 1.1 is gentle
      const pull = dt * (guide.pull ?? 1.1);
      this.toYaw += Math.atan2(Math.sin(guide.yaw - this.yaw), Math.cos(guide.yaw - this.yaw)) * pull;
      this.toPitch += (guide.pitch - this.toPitch) * pull;
    }
    this.grip += ((input.locked ? 45 : 20) - this.grip) * (1 - Math.exp(-dt * 2.5)); // a mouse should answer at once, a thumb should feel smooth. Never from one picture to the next, or a view that is being led would jump
    const glide = 1 - Math.exp(-dt * this.grip);
    this.yaw += (this.toYaw - this.yaw) * glide;
    this.pitch += (this.toPitch - this.pitch) * glide;

    const forward = this.still ? 0 : input.forward, side = this.still ? 0 : input.side;
    const pushing = Math.abs(forward) + Math.abs(side) > .05;
    if (pushing || input.looking) this.idle = 0; else this.idle += dt;
    if (pushing) this.used = true;

    if (guide && 'vx' in guide) { // led along; without vx only his eyes are led
      this.vx += (guide.vx - this.vx) * ease;
      this.vz += (guide.vz - this.vz) * ease;
    } else {
      const speed = (input.run ? RUN : WALK) * (this.shoes === 'bare' ? 1.1 : 1) * this.pace * (1 - .6 * Math.min(1, this.sunk)) / Math.max(1, Math.hypot(forward, side));
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      this.vx += ((-sin * forward + cos * side) * speed - this.vx) * ease;
      this.vz += ((-cos * forward - sin * side) * speed - this.vz) * ease;
    }
    if (this.slipping > 0) {
      this.slipping = Math.max(0, this.slipping - dt);
      const k = (this.slipping / SLIP) ** 1.5; // fast at first, then the foot finds hold
      this.vx = this.slideX * k;
      this.vz = this.slideZ * k;
    }

    // walk; along a wall, slide
    const oldX = this.x, oldZ = this.z, x = oldX + this.vx * dt, z = oldZ + this.vz * dt;
    if (this.canGo(place, x, z)) { this.x = x; this.z = z; }
    else if (this.canGo(place, x, oldZ)) this.x = x;
    else if (this.canGo(place, oldX, z)) this.z = z;
    const moved = Math.hypot(this.x - oldX, this.z - oldZ), pace = moved / dt;

    if (this.inAir) {
      this.rise -= GRAVITY * dt;
      this.air = Math.max(0, this.air + this.rise * dt);
      if (this.air === 0) { this.rise = 0; this.step(place); }
    } else {
      const before = Math.floor(this.stride);
      this.stride += moved / (pace > (WALK + RUN) / 2 ? RUN_STRIDE : STRIDE);
      if (Math.floor(this.stride) !== before) this.step(place);
    }

    const floor = place.floorAt(this.x, this.z) + EYES;
    this.y += (floor - this.y) * (1 - Math.exp(-dt * 9));
    this.sunk += (this.low - this.sunk) * (1 - Math.exp(-dt * 4.5));
    const lean = this.slipping > 0 && !this.calm ? Math.sin((1 - this.slipping / SLIP) * Math.PI) * .07 * this.side : 0; // 4 degrees
    this.tilt += (lean - this.tilt) * (1 - Math.exp(-dt * 16));
    this.rolled += (this.roll - this.rolled) * (1 - Math.exp(-dt * 7));
    const bob = this.calm || this.inAir ? 0 : Math.min(1, pace / 1.5 || 0);
    this.bob += (bob - this.bob) * ease;
    const swing = this.stride * Math.PI;
    this.camera.position.set(
      this.x + Math.cos(swing) * .012 * this.bob * Math.cos(this.yaw),
      this.y - this.sunk + this.air + (Math.abs(Math.sin(swing)) - .5) * .034 * this.bob,
      this.z);
    this.bowing = Math.max(0, this.bowing - dt);
    const bow = Math.sin((1 - this.bowing / BOW) * Math.PI) ** 1.5 * (this.calm ? .5 : 1);
    this.camera.position.y -= bow * .26;
    this.shake *= Math.exp(-dt * 7);
    const jolt = this.calm ? 0 : this.shake;
    this.camera.rotation.set(this.pitch - jolt * .10 - bow * Math.max(.35, .75 + this.pitch), this.yaw + jolt * .05, Math.cos(swing) * .0025 * this.bob + this.tilt + this.rolled + jolt * .08, 'YXZ');
  }

  step(place) { this.sound.step(place.surfaceAt(this.x, this.z), this.shoes); }
}
