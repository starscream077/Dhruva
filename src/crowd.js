// The painted armies: flat puppets cut out of one picture, many of them in a single drawing. They rock and march like figures
// on sticks. The scroll uses them, and so does the courtyard, where they fight in the smoke behind the real demons.
import * as THREE from 'three';
import { SHEET, CELLS } from './crowd.cells.js';

export const CROWD = 'crowd'; // public/scroll/crowd.webp
// how tall each one is, in metres, if a soldier is 1.75 (with spear, tower or flame, and so on)
export const TALL = { soldier: 1.80, archer: 1.80, elephant: 4.3, chariot: 2.5, torch: 2.2, runner: 1.85, club: 1.95, horn: 2.3, mother: 1.65, elder: 1.85, boy: 1.35, king_mask: 1.95, king: 1.95 };
const LEFT = ['torch', 'runner', 'club', 'horn']; // painted looking to the left

// list: { who, x, y, z, tall, faces, yaw, speed, from, to, phase, rock, shade }
//   faces: 1 looks to the right, -1 to the left     yaw: how the card stands, in radians     tall: its height, else the usual one
//   speed: how fast it goes to the right; between `from` and `to` it starts again on the other side
//   rock: how far it rocks, in radians              shade: 0 as painted, 1 only a black shape
export function crowdGeometry(list) {
  const g = new THREE.InstancedBufferGeometry(), n = list.length, cell = new Float32Array(n * 4), place = new Float32Array(n * 4), go = new Float32Array(n * 4), size = new Float32Array(n * 4);
  list.forEach((o, i) => {
    const [x, y, w, h] = CELLS[o.who], tall = o.tall ?? TALL[o.who], turned = (o.faces ?? 1) !== (LEFT.includes(o.who) ? -1 : 1), a = x / SHEET[0], b = (x + w) / SHEET[0];
    cell.set([turned ? b : a, 1 - (y + h) / SHEET[1], turned ? a : b, 1 - y / SHEET[1]], i * 4);
    place.set([o.x, o.y, o.z ?? 0, o.yaw ?? 0], i * 4);
    go.set([o.speed ?? 0, o.from ?? -1e3, o.to ?? 1e3, o.phase ?? (i * .618) % 1], i * 4);
    size.set([tall * w / h, tall, o.rock ?? .05, o.shade ?? 0], i * 4);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  for (const [name, a] of Object.entries({ cell, place, go, size })) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n;
  return g;
}

// For a vertex shader: `puppet()` gives the point of the card (to the right and up from its feet, in metres), sets vCard and vShade,
// and `vec3 stands` is where its feet are now. Needs `uniform float uBeat`, a time in seconds.
export const PUPPET = /* glsl */`
attribute vec4 cell, place, go, size; uniform float uBeat; varying vec2 vCard; varying float vShade;
vec3 stands;
float stick(float a) { float s = sin(a); return sign(s) * pow(abs(s), .6); } // moved by sticks: it hurries from one pose to the next
vec2 puppet() {
  float t = uBeat * (5.4 + 2.4 * fract(go.w * 7.3)) + go.w * 40., a = size.z * stick(t), c = cos(a), s = sin(a), wide = go.z - go.y;
  stands = place.xyz; stands.x = go.y + mod(place.x - go.y + go.x * uBeat, wide);
  vCard = mix(cell.xy, cell.zw, vec2(position.x + .5, position.y)); vShade = size.w;
  vec2 q = position.xy * size.xy; q.y += abs(sin(t)) * size.z * .30 * size.y;
  return vec2(q.x * c - q.y * s, q.x * s + q.y * c);
}`;
