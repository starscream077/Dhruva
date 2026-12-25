// Loads models made by "npm run shrink". Files are cached; each call returns its own copy, so one deer file can become three deer.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map();
let shrink = null;

// For slow devices: `change` gets every picture on a model and gives back a smaller one. Set it before the first model is loaded.
export function shrinkPictures(change) { shrink = change; }

async function open(name) {
  const file = await loader.loadAsync(`models/${name}.glb`);
  if (!shrink) return file;
  const done = new Map(); // the same picture can serve twice, as roughness and as metal
  file.scene.traverse(o => {
    for (const m of [o.material].flat().filter(Boolean)) {
      for (const [slot, picture] of Object.entries(m)) {
        if (!picture?.isTexture) continue;
        if (!done.has(picture)) {
          const small = shrink(picture);
          done.set(picture, small);
          done.set(small, small); // parts often share one material: the next part meets the small picture and must leave it as it is
        }
        m[slot] = done.get(picture);
      }
    }
  });
  return file;
}

export async function loadModel(name) {
  if (!files.has(name)) files.set(name, open(name));
  const file = await files.get(name);
  const object = clone(file.scene);
  const mixer = file.animations.length ? new THREE.AnimationMixer(object) : null;
  const clips = Object.fromEntries(file.animations.map(a => [a.name, a]));
  let current = null;
  return {
    object, mixer, clips,
    play(clip, fade = 0.3) { // blends from whatever is playing now
      const next = mixer?.clipAction(clips[clip]);
      if (!next || next === current) return next;
      next.reset().play();
      if (current) current.crossFadeTo(next, fade, false);
      return (current = next);
    },
    update(dt) { mixer?.update(dt); },
  };
}

// For models without a skeleton that our own code moves or bends: the same model, but turned to look along +z, with its
// origin where it stands, and with every point stored in plain metres.
//   turn: radians to turn it by      foot: the point it stands on, in the model as it was made      size: 1 keeps its size
//   bright: below 1 it gets darker than it was made      metal: how much of its shine is metal      dull: true takes its shine away, for old stone
export async function loadShape(name, { turn = 0, foot = [0, 0, 0], size = 1, bright = .75, metal = 1, dull = false } = {}) {
  const { object } = await loadModel(name), group = new THREE.Group();
  const place = new THREE.Matrix4().makeScale(size, size, size).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(-foot[0], -foot[1], -foot[2])), m = new THREE.Matrix4();
  object.updateMatrixWorld(true);
  object.traverse(o => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const [key, parts] of [['position', 3], ['normal', 3], ['uv', 2]]) { // files hold small whole numbers; make them real ones
      const from = o.geometry.attributes[key], to = new Float32Array(from.count * parts);
      for (let i = 0; i < from.count; i++) for (let k = 0; k < parts; k++) to[i * parts + k] = from.getComponent(i, k);
      g.setAttribute(key, new THREE.BufferAttribute(to, parts));
    }
    if (o.geometry.index) g.setIndex(o.geometry.index.clone());
    g.applyMatrix4(m.multiplyMatrices(place, o.matrixWorld));
    const material = o.material.clone();
    material.color.multiplyScalar(bright);
    material.metalness *= metal;
    if (dull) { material.roughnessMap = null; material.roughness = .95; }
    group.add(new THREE.Mesh(g, material));
  });
  return group;
}

export async function unloadModel(name) { // call when leaving a place, or phones run out of memory
  const file = await files.get(name);
  files.delete(name);
  file?.scene.traverse(o => {
    o.geometry?.dispose();
    for (const m of [o.material].flat().filter(Boolean)) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}
