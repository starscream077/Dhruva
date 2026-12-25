// Makes a generated model small enough for phones.
//   npm run shrink -- <raw file in models-raw> <name> [max triangles] [texture size] [height in metres]
//   npm run shrink -- deer.glb deer 12000 1024 0.95
//   npm run shrink -- demon.glb demon_small 12000 1024 1.8 --clip walk=demon_walk.glb --clip attack=demon_attack.glb
//   npm run shrink -- deer.glb deer_plain 12000 1024 0.95 --plain     (a copy for rigging websites, saved in models-raw)
// --clip adds the movement from another file and gives it that name. The other body may have another size, as long as the same tool rigged both.
// Name movements that go somewhere walk, run or carry: they are kept on the spot, and the speed is printed.
// --turn -90 turns the model before anything else. Rigging tools want it to face +Z. From facing +X that is -90, from -X 90, from -Z 180.
// --look deer_plain.glb takes the surface from that copy, because rigging tools throw the bumps away. It must be the copy that was rigged.
// Give it the most detailed model you have. It builds a light one and paints the fine detail onto its surface (tools/detail.mjs).
// Writes public/models/<name>.glb, standing on the ground, centred, at real size, facing the way it was made.
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, weld, normals, simplify, resample, listTextureSlots, reorder, quantize, flatten, clearNodeTransform } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import draco from 'draco3dgltf';
import sharp from 'sharp';
import { statSync, mkdirSync } from 'node:fs';
const args = process.argv.slice(2).filter(a => a != '--plain' && a != '--wrap'), plain = process.argv.includes('--plain'), force = process.argv.includes('--wrap'), extra = []; for (let i; (i = args.indexOf('--clip')) >= 0;) extra.push(args.splice(i, 2)[1].split('=')); const li = args.indexOf('--look'), look = li < 0 ? null : args.splice(li, 2)[1], ti = args.indexOf('--turn'), turn = ti < 0 ? 0 : +args.splice(ti, 2)[1] || 0;
const [src, name, tris = '10000', tex = '1024', tall] = args, raw = f => f.includes('/') || f.includes('\\') ? f : `models-raw/${f}`; if (!src || !name) { console.log('Use: npm run shrink -- deer.glb deer 12000 1024 0.95'); process.exit(1); }
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder, 'draco3d.decoder': await draco.createDecoderModule() }), from = raw(src), doc = await io.read(from), root = doc.getRoot();
const count = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0), before = count(), limit = +tris;
const { borrow, stay } = await import('./moves.mjs'), helpers = r => { if (r.listSkins().length) for (const n of r.listNodes()) if (n.getMesh() && !n.getSkin() && [n, n.getMesh()].some(o => /^icosphere/i.test(o.getName()))) { n.dispose(); console.log('Left out a stray ball that the rigging tool had added.'); } }; helpers(root);
if (turn && root.listSkins().length) console.log('Note: --turn was left out. This model already has a skeleton: turn it before rigging.');
else if (turn) { const all = root.getDefaultScene() ?? root.listScenes()[0], n = doc.createNode('turn').setRotation([0, Math.sin(turn * Math.PI / 360), 0, Math.cos(turn * Math.PI / 360)]); for (const c of all.listChildren()) n.addChild(c); all.addChild(n); }
for (const [clip, file] of extra) { // give it the movement of another file, by bone name
  const r = borrow(doc, await io.read(raw(file)), clip);
  if (r.empty) console.log(`Warning: ${file} has no movement in it`); else if (r.none) console.log(`Warning: no bone in ${file} has a name that ${src} knows. Were both rigged with the same tool?`);
  else { if (r.lost) console.log(`Warning: ${r.lost} bones in ${file} are unknown in ${src}`); if (r.frames) console.log(`${clip}: fitted to this body`); }
}
const speeds = stay(doc);
for (const e of root.listExtensionsUsed()) if (e.extensionName.includes('draco')) e.dispose();
let kept = ''; await doc.transform(dedup());
for (const m of root.listMaterials()) if (m.getAlphaMode() != 'OPAQUE' && m.getAlpha() == 1) { const t = m.getBaseColorTexture(); if (!t || (await sharp(Buffer.from(t.getImage())).stats()).isOpaque) m.setAlphaMode('OPAQUE'); } // marked see-through, but it is not
if (look) { // rigging tools often drop the bumps: take the surface from another copy, if both have the same skin
  const other = (await io.read(raw(look))).getRoot(), m = other.listMaterials()[0], tx = t => t && doc.createTexture(t.getName()).setMimeType(t.getMimeType()).setImage(t.getImage());
  const skinOf = r => r.listMeshes().flatMap(x => x.listPrimitives()).flatMap(p => { const a = p.getAttribute('TEXCOORD_0'), o = []; for (let i = 0; a && i < a.getCount(); i++) o.push(a.getElement(i, []).map(v => Math.round(v * 2048))); return o; });
  const known = new Set(skinOf(other).map(String)), points = skinOf(root), near = ([u, v]) => { for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) if (known.has(`${u + x},${v + y}`)) return true; return false; };
  if (!m || !root.listMaterials().length) console.log(`Warning: could not take the surface from ${look}`);
  else if (points.filter(near).length < points.length * .6 || !points.length) console.log(`Warning: the skin of ${look} does not fit ${src}, so it keeps its own surface. Use the copy that was sent to the rigging tool.`);
  else for (const mine of root.listMaterials()) mine.setBaseColorTexture(tx(m.getBaseColorTexture())).setMetallicRoughnessTexture(tx(m.getMetallicRoughnessTexture())).setNormalTexture(tx(m.getNormalTexture())).setEmissiveTexture(tx(m.getEmissiveTexture())).setEmissiveFactor(m.getEmissiveFactor()).setBaseColorFactor(m.getBaseColorFactor()).setRoughnessFactor(m.getRoughnessFactor()).setMetallicFactor(m.getMetallicFactor());
}
const cutOut = root.listMaterials().some(m => m.getAlphaMode() != 'OPAQUE'); // leaves or hair with see-through pictures cannot be repainted
if (before > limit * 1.6 && !cutOut) { // a very detailed model: build a light one and paint the detail onto it
  console.log(`${src} has ${Math.round(before).toLocaleString()} triangles. Painting its detail onto a light copy: up to two minutes.`);
  const { lighten } = await import('./detail.mjs'), r = await lighten(doc, { triangles: limit, size: +tex, sharp, simplifier: MeshoptSimplifier, force }); if (r) kept = `, detail of the big model painted on${r.wrapped ? ' a wrapped skin' : ''}`;
} else { // already light, for example a model that comes back from a rigging website
  if (root.listMeshes().some(m => m.listPrimitives().some(p => !p.getAttribute('NORMAL')))) await doc.transform(normals({ overwrite: false })); // some generators leave the surface directions out
  await doc.transform(weld()); for (const error of [.02, .2]) if (count() > limit * (error > .1 ? 1.15 : 1)) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: limit / count(), error }));
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (p.getMaterial()?.getNormalTexture() && !p.getAttribute('TANGENT') && p.getAttribute('TEXCOORD_0') && p.getIndices()) { // bumps need to know which way the skin runs
    const { directions } = await import('./detail.mjs'), get = s => { const a = p.getAttribute(s), k = a.getElementSize(), e = [], o = new Float32Array(a.getCount() * k); for (let i = 0; i < a.getCount(); i++) o.set(a.getElement(i, e), i * k); return o; }, P = get('POSITION'), d = directions(P, get('NORMAL'), get('TEXCOORD_0'), p.getIndices().getArray()); p.setAttribute('TANGENT', doc.createAccessor().setType('VEC4').setBuffer(root.listBuffers()[0]).setArray(Float32Array.from({ length: P.length / 3 * 4 }, (_, i) => i % 4 < 3 ? d.t[(i >> 2) * 3 + i % 4] : d.w[i >> 2])));
  }
}
await doc.transform(resample(), prune());
for (const t of root.listTextures()) { // colour and bumps at full size, shine at half. Never webp for bumps: it blurs them sideways and the seams show
  if (!t.getImage()) continue; const slots = listTextureSlots(t).join(' '), bump = /normal/.test(slots), side = /baseColor|emissive|normal/.test(slots) ? +tex : Math.max(256, +tex / 2), s = sharp(Buffer.from(t.getImage())).resize(side, side, { fit: 'inside', withoutEnlargement: true });
  const [type, img] = !plain ? bump ? ['jpeg', s.jpeg({ quality: 74, chromaSubsampling: '4:4:4', mozjpeg: true })] : ['webp', s.webp({ quality: 82 })] : cutOut && /baseColor/.test(slots) ? ['png', s.png()] : ['jpeg', s.jpeg({ quality: bump ? 95 : 92, chromaSubsampling: '4:4:4' })]; t.setImage(new Uint8Array(await img.toBuffer())).setMimeType('image/' + type);
}
for (const e of root.listExtensionsUsed()) if (/webp|avif|basisu/.test(e.extensionName)) e.dispose(); if (root.listTextures().some(t => t.getMimeType() == 'image/webp')) doc.createExtension(EXTTextureWebP).setRequired(true);
const scene = root.getDefaultScene() ?? root.listScenes()[0], b = posedBounds(), h = b.max[1] - b.min[1], k = tall ? +tall / h : 1; // stand it on the floor at real height
const holder = doc.createNode(name).setScale([k, k, k]).setTranslation([-(b.min[0] + b.max[0]) / 2 * k, -b.min[1] * k, -(b.min[2] + b.max[2]) / 2 * k]); for (const c of scene.listChildren()) holder.addChild(c); scene.addChild(holder);
if (plain) console.log(`Size: ${((b.max[0] - b.min[0]) * k).toFixed(2)} m wide (X), ${(h * k).toFixed(2)} m tall, ${((b.max[2] - b.min[2]) * k).toFixed(2)} m deep (Z)`);
if (plain && !root.listSkins().length && !root.listAnimations().length && new Set(root.listNodes().map(n => n.getMesh()).filter(Boolean)).size == root.listNodes().filter(n => n.getMesh()).length) { await doc.transform(flatten()); for (const n of root.listNodes()) if (n.getMesh()) clearNodeTransform(n); } // rigging tools like plain numbers
if (!plain) { await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize()); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); }
mkdirSync('public/models', { recursive: true }); const to = `${plain ? 'models-raw' : 'public/models'}/${name}.glb`; await io.write(to, doc);
// a rigged model is sized by its bones, so measure where the skin really ends up
function posedBounds() {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let any = false;
  for (const n of root.listNodes()) {
    const m = n.getMesh(), s = n.getSkin(); if (!m) continue; if (!s) { const M = n.getWorldMatrix(); for (const p of m.listPrimitives()) { const P = p.getAttribute('POSITION'); for (let i = 0; i < P.getCount(); i++) { const v = P.getElement(i, []); for (let r = 0; r < 3; r++) { const x = M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]; lo[r] = Math.min(lo[r], x); hi[r] = Math.max(hi[r], x); } } } continue; } any = true; const inv = s.getInverseBindMatrices(), J = s.listJoints().map((j, i) => { const a = j.getWorldMatrix(), b = inv ? inv.getElement(i, []) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; return Array.from({ length: 16 }, (_, k) => { const c = k >> 2, r = k & 3; return a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; }); });
    for (const p of m.listPrimitives()) { const P = p.getAttribute('POSITION'), Q = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'); for (let i = 0; i < P.getCount(); i++) { const v = P.getElement(i, []), q = Q.getElement(i, []), w = W.getElement(i, []), o = [0, 0, 0]; for (let k = 0; k < 4; k++) if (w[k]) { const M = J[q[k]]; for (let r = 0; r < 3; r++) o[r] += w[k] * (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); } for (let r = 0; r < 3; r++) { lo[r] = Math.min(lo[r], o[r]); hi[r] = Math.max(hi[r], o[r]); } } }
  }
  return any ? { min: lo, max: hi } : getBounds(scene);
}
const bones = [...new Map(root.listNodes().map(n => n.getSkin()).filter(Boolean).map(s => [s.listJoints()[0], s.listJoints().length])).values()]; const kb = f => Math.round(statSync(f).size / 1024).toLocaleString() + ' KB'; console.log(`${to}: ${Math.round(before).toLocaleString()} -> ${Math.round(count()).toLocaleString()} triangles, ${kb(from)} -> ${kb(to)}, ${(h * k).toFixed(2)} m tall${kept}${bones.length ? `, ${bones.length > 1 ? bones.length + ' skeletons' : 'skeleton'} with ${bones.join(' + ')} bones` : ', no skeleton'}`); const clips = root.listAnimations().map(a => a.getName()); if (clips.length) console.log('animations:', clips.join(', '));
for (const [clip, v] of speeds) console.log(`${clip}: stays on the spot. Move the character ${(v * k).toFixed(2)} m a second while it plays`);
if (count() > limit * 1.15) console.log('Warning: still over the limit. Generate it again with fewer triangles, or lighten it in Blender.');
if (cutOut && before > limit * 1.6) console.log('Note: this model has see-through parts, so it was made light in the simple way. Look at it closely.');
