// Pictures used as surfaces, and the noise that shaders use to make them uneven.
import * as THREE from 'three';
import { clamp, rng } from '../world.js';

const loader = new THREE.TextureLoader();

function loadImage(url) {
  return new Promise((ok, no) => loader.load(url, ok, undefined, () => no(new Error('missing ' + url))));
}

// Two places share most of their pictures. A place that is left hands them over here, and the next one takes what it needs from them.
const spare = new Map();
export function handOver(pictures) { for (const [name, picture] of Object.entries(pictures)) { spare.get(name)?.dispose(); spare.set(name, picture); } }
export function dropSpares() { for (const picture of spare.values()) picture.dispose(); spare.clear(); }

// names: { stone: 'color', stone_n: 'data', leaves: 'color' } reads public/tex/stone.webp and so on.
// 'color' is a picture the eye sees; 'data' is bumps and roughness, which must be read as plain numbers.
export async function loadTextures(names, engine, tick) {
  const { renderer, phone, slow } = engine, out = {};
  const sharp = Math.min(slow ? 2 : phone ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); // how clear a surface stays when seen at a low angle
  if (slow) names = { ...names, leaves_n: undefined }; // the relief of the leaves, which the light version leaves out
  await Promise.all(Object.entries(names).filter(([, kind]) => kind).map(async ([name, kind]) => {
    if (spare.has(name)) { out[name] = spare.get(name); spare.delete(name); tick?.(); return; }
    const t = await loadImage(`./tex/${name}.webp`);
    t.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = ['leaves', 'leaves_n', 'grass'].includes(name) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.anisotropy = sharp;
    if (name === 'carve') t.flipY = false;
    if (name === 'env') t.wrapT = THREE.ClampToEdgeWrapping;
    out[name] = slow && !['env', 'grass'].includes(name) ? halve(t, engine) : t;
    tick?.();
  }));
  return out;
}

// Half as wide and half as high: a quarter of the memory. For slow devices, whose own picture is too small to show the difference.
export function halve(big, { paint, paintMaterial }) {
  const { colorSpace, wrapS, wrapT, anisotropy } = big;
  const small = new THREE.WebGLRenderTarget(big.image.width >> 1, big.image.height >> 1, { colorSpace, wrapS, wrapT, anisotropy, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const copy = paintMaterial('varying vec2 vU; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, vU); }', { t: { value: big } });
  paint(copy, small);
  copy.dispose();
  big.dispose();
  small.texture.dispose = () => small.dispose(); // so that a place can free it like any other picture
  return small.texture;
}

// The two pictures that "npm run bake" makes: light on the stones (by corner number) and light on the ground.
export async function loadBakedLight(stones, ground, tick) {
  const [s, g] = await Promise.all([stones, ground].map(async file => {
    const t = await loadImage(`./tex/${file}`);
    t.flipY = false;
    t.generateMipmaps = false;
    tick?.();
    return t;
  }));
  s.minFilter = s.magFilter = THREE.NearestFilter;
  g.minFilter = THREE.LinearFilter;
  return { stones: s, ground: g };
}

// Soft noise that tiles without a seam, a different one in each of the four colour channels.
export function makeNoise() {
  const n = 256, data = new Uint8Array(n * n * 4), random = rng(5);
  for (let channel = 0; channel < 4; channel++) {
    const sum = new Float32Array(n * n);
    let total = 0;
    for (let octave = 0; octave < 5; octave++) {
      const f = 4 << octave, grid = Float32Array.from({ length: f * f }, () => random()), strength = .5 ** octave;
      const at = (i, j) => grid[(j % f) * f + i % f];
      total += strength;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const X = x / n * f, Y = y / n * f, i = X | 0, j = Y | 0;
        let u = X - i, v = Y - j;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        sum[y * n + x] += strength * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
      }
    }
    for (let i = 0; i < n * n; i++) data[i * 4 + channel] = 255 * clamp((sum[i] / total - .5) * 1.7 + .5);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
