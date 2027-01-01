// What he sees when he looks down at himself: bare feet, his silk, and the old sash, with the place where it was torn and the blue thread that holds it together now.
//   const sash = createSash(engine);   root.add(sash.group);   sash.look(player, floorAt, yes)   in every frame; yes: he may look       sash.mended = true
import * as THREE from 'three';
import { belong } from './lit.js';
import { createFeet } from './feet.js';
import { clamp, lerp, noise, smooth } from './world.js';

const DOWN = -.66, FULL = -.86;            // radians: from here on he sees himself
const TEAR = [.30, .74], STITCHES = 15;    // where on the hanging end it was torn, from top to bottom; and how often the thread goes through

export function createSash(engine) {
  const holder = new THREE.Group(), feet = createFeet(engine, new THREE.Group());
  feet.shod(false);
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), plain = document.createElement('canvas');
  for (const q of [canvas, plain]) { q.width = 128; q.height = 512; }
  const paint = (x, mended) => { // a good cloth once: dark red with a worn golden hem
    x.fillStyle = '#7c2a1c'; x.fillRect(0, 0, 128, 512);
    for (let y = 0; y < 512; y += 2) { x.fillStyle = `rgba(0,0,0,${.05 + .10 * Math.abs(noise(y * .09, 3))})`; x.fillRect(0, y, 128, 1); }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,220,180,${.02 + .05 * ((i * 37) % 10) / 10})`; x.fillRect((i * 53) % 128, (i * 97) % 512, 1 + i % 3, 5 + i % 11); }
    x.fillStyle = '#b07a2a'; x.fillRect(0, 0, 7, 512); x.fillRect(121, 0, 7, 512); x.fillRect(0, 486, 128, 12); x.fillStyle = '#8a5a1e'; x.fillRect(0, 502, 128, 6);
    const y0 = TEAR[0] * 512, y1 = TEAR[1] * 512, at = t => 58 + 15 * Math.sin(t * 4.2) + 4 * Math.sin(t * 13);
    x.strokeStyle = mended ? '#3a120c' : '#120504'; x.lineWidth = mended ? 2.5 : 9; x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40; x.lineTo(at(t), lerp(y0, y1, t)); } x.stroke();
    if (!mended) return;
    x.strokeStyle = '#2f6fd6'; x.lineWidth = 4.2; x.lineCap = 'round';
    for (let i = 0; i < STITCHES; i++) { const t = (i + .5) / STITCHES, y = lerp(y0, y1, t), m = at(t), w = 9 + 2.5 * Math.sin(i * 2.3); x.beginPath(); x.moveTo(m - w, y + 5 + 1.5 * Math.sin(i * 5)); x.lineTo(m + w, y - 5); x.stroke(); }
    x.lineWidth = 3; x.beginPath(); x.moveTo(at(1) + 8, y1 - 2); x.quadraticCurveTo(at(1) + 22, y1 + 8, at(1) + 15, y1 + 24); x.stroke(); // the end of the thread
  };
  paint(c, true); paint(plain.getContext('2d'), false);
  const picture = q => { const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }, whole = picture(canvas), torn = picture(plain);
  const cloth = new THREE.MeshStandardMaterial({ map: whole, roughness: .9, metalness: 0, side: THREE.DoubleSide, color: new THREE.Color(.82, .78, .74) }), band = new THREE.MeshStandardMaterial({ color: new THREE.Color(.150, .030, .016), roughness: .9, metalness: 0, side: THREE.DoubleSide });
  const sheet = (nu, nv, at) => { const g = new THREE.BufferGeometry(), p = [], uv = [], index = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...at(i / nu, j / nv)); uv.push(i / nu, 1 - j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i, r = q + nu + 1; index.push(q, r, q + 1, q + 1, r, r + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g; };
  // round his waist, with a knot on his left; the end hangs down before his leg. Ahead of him is -z
  const waist = sheet(36, 5, (u, v) => { const a = u * 6.283, wrinkle = .006 * Math.sin(v * 15 + 3 * Math.sin(a * 2)); return [Math.cos(a) * (.158 + wrinkle), 1.06 - v * .11 + .012 * Math.sin(a * 3), .20 - Math.sin(a) * (.118 + wrinkle)]; });
  const end = sheet(10, 34, (u, v) => { const x = (u - .5) * lerp(.085, .185, smooth(0, .4, v)), fold = .012 * Math.sin(u * 7 + v * 5) * smooth(0, .3, v); return [-.070 + x - .03 * v, 1.00 - v * .70, .060 - .330 * smooth(0, .80, v) + fold]; });
  const knot = new THREE.SphereGeometry(.036, 14, 10).scale(1.25, .85, .8).translate(-.075, 1.005, .068), cords = new THREE.Group();
  cords.add(new THREE.Mesh(waist, band), new THREE.Mesh(end, cloth), new THREE.Mesh(knot, band));
  const seat = belong(cords, engine.U, { radius: .01 }), hangs = cords.children[1];
  holder.add(feet.group, cords);
  holder.visible = false;
  let glint = -1, seen = false;
  const sash = {
    group: holder, seen: null,
    get shown() { return holder.visible; },
    set mended(yes) { hangs.material.map = yes ? whole : torn; sash.is = yes; },
    look(player, floorAt, yes, dt) {
      const on = yes && player.pitch < DOWN && player.sunk < .1 && !player.inAir;
      holder.visible = on;
      if (!on) return;
      const turn = player.yaw;
      feet.show(player.x, floorAt, player.z, turn);
      seat.place(player.x, floorAt(player.x, player.z), player.z, turn);
      if (player.pitch < FULL && !seen && sash.is) { seen = true; glint = 0; sash.seen?.(); }
      if (glint >= 0) { glint += dt; if (glint > 2.4) glint = -1; }
      hangs.material.color.setRGB(.82, .78, .74).multiplyScalar(1 + .55 * (glint >= 0 ? Math.sin(clamp(glint / 2.4) * Math.PI) ** 2 : 0));
    },
    begin() { seen = false; glint = -1; holder.visible = false; },
    leave() { whole.dispose(); torn.dispose(); },
  };
  sash.mended = true;
  return sash;
}
