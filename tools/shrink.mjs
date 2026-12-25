// Makes a generated model small enough for phones.
//   npm run shrink -- <raw file in models-raw> <name> [max triangles] [texture size] [height in metres]
//   npm run shrink -- deer.glb deer 12000 1024 0.95
//   npm run shrink -- demon.glb demon_small 12000 1024 1.8 --clip walk=demon_walk.glb --clip attack=demon_attack.glb
//   npm run shrink -- deer.glb deer_plain 12000 1024 0.95 --plain     (a copy for rigging websites, saved in models-raw)
// --clip adds the movement from another file with the same skeleton and gives it that name.
// Writes public/models/<name>.glb, standing on the ground, centred, at real size, facing the way it was made.
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, normals, simplify, resample, textureCompress, reorder, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import draco from 'draco3dgltf';
import sharp from 'sharp';
import { statSync, mkdirSync } from 'node:fs';
const args = process.argv.slice(2).filter(a => a != '--plain'), plain = process.argv.includes('--plain'), extra = []; for (let i; (i = args.indexOf('--clip')) >= 0;) extra.push(args.splice(i, 2)[1].split('='));
const [src, name, tris = '10000', tex = '1024', tall] = args, raw = f => f.includes('/') || f.includes('\\') ? f : `models-raw/${f}`; if (!src || !name) { console.log('Use: npm run shrink -- deer.glb deer 12000 1024 0.95'); process.exit(1); }
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder, 'draco3d.decoder': await draco.createDecoderModule() }), from = raw(src), doc = await io.read(from), root = doc.getRoot();
const count = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0), before = count(), limit = +tris;
for (const [clip, file] of extra) { // copy movement across by bone name
  const other = (await io.read(raw(file))).getRoot(), bones = new Map(root.listNodes().map(n => [n.getName(), n])), buf = root.listBuffers()[0] ?? doc.createBuffer(), copy = a => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buf), a = other.listAnimations()[0]; let lost = 0; if (!a) { console.log(`Warning: ${file} has no movement in it`); continue; }
  const to = doc.createAnimation(clip); for (const c of a.listChannels()) { const n = bones.get(c.getTargetNode()?.getName()), q = c.getSampler(); if (!n) { lost++; continue; } const k = doc.createAnimationSampler().setInput(copy(q.getInput())).setOutput(copy(q.getOutput())).setInterpolation(q.getInterpolation()); to.addSampler(k).addChannel(doc.createAnimationChannel().setTargetNode(n).setTargetPath(c.getTargetPath()).setSampler(k)); }
  if (lost) console.log(`Warning: ${lost} tracks in ${file} did not match a bone in ${src}`);
}
for (const e of root.listExtensionsUsed()) if (e.extensionName.includes('draco')) e.dispose();
await doc.transform(dedup(), weld(), normals({ overwrite: false })); // some generators leave the surface directions out
if (count() > limit) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: limit / count(), error: .02 })); if (count() > limit * 1.15) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: limit / count(), error: .2 }));
await doc.transform(resample(), prune(), textureCompress({ encoder: sharp, targetFormat: plain ? 'jpeg' : 'webp', resize: [+tex, +tex], quality: 82 }));
const scene = root.getDefaultScene() ?? root.listScenes()[0], b = posedBounds(), h = b.max[1] - b.min[1], k = tall ? +tall / h : 1; // stand it on the floor at real height
const holder = doc.createNode(name).setScale([k, k, k]).setTranslation([-(b.min[0] + b.max[0]) / 2 * k, -b.min[1] * k, -(b.min[2] + b.max[2]) / 2 * k]); for (const c of scene.listChildren()) holder.addChild(c); scene.addChild(holder);
if (!plain) { await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize()); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); }
mkdirSync('public/models', { recursive: true }); const to = `${plain ? 'models-raw' : 'public/models'}/${name}.glb`; await io.write(to, doc);
// a rigged model is sized by its bones, so measure where the skin really ends up
function posedBounds() {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let any = false;
  for (const n of root.listNodes()) {
    const m = n.getMesh(), s = n.getSkin(); if (!m || !s) continue; any = true; const inv = s.getInverseBindMatrices(), J = s.listJoints().map((j, i) => { const a = j.getWorldMatrix(), b = inv ? inv.getElement(i, []) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; return Array.from({ length: 16 }, (_, k) => { const c = k >> 2, r = k & 3; return a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; }); });
    for (const p of m.listPrimitives()) { const P = p.getAttribute('POSITION'), Q = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'); for (let i = 0; i < P.getCount(); i++) { const v = P.getElement(i, []), q = Q.getElement(i, []), w = W.getElement(i, []), o = [0, 0, 0]; for (let k = 0; k < 4; k++) if (w[k]) { const M = J[q[k]]; for (let r = 0; r < 3; r++) o[r] += w[k] * (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); } for (let r = 0; r < 3; r++) { lo[r] = Math.min(lo[r], o[r]); hi[r] = Math.max(hi[r], o[r]); } } }
  }
  return any ? { min: lo, max: hi } : getBounds(scene);
}
const kb = f => Math.round(statSync(f).size / 1024).toLocaleString() + ' KB'; console.log(`${to}: ${Math.round(before).toLocaleString()} -> ${Math.round(count()).toLocaleString()} triangles, ${kb(from)} -> ${kb(to)}, ${(h * k).toFixed(2)} m tall${root.listSkins().length ? `, skeleton with ${root.listSkins()[0].listJoints().length} bones` : ', no skeleton'}`); const clips = root.listAnimations().map(a => a.getName()); if (clips.length) console.log('animations:', clips.join(', '));
if (count() > limit * 1.15) console.log('Warning: still over the limit. Generate it again with a lower face limit, or decimate it in Blender.');
