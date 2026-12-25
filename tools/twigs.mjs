// Builds leafy twigs from photographs of single leaves, and takes pictures of them: "npm run twigs".
//   models-raw/textures/leaf/<set>_color.jpg, _opacity.jpg, _normal.jpg   ->   models-raw/textures/twigs/<name>_*.png
// Afterwards run "npm run textures", which puts the twigs into the game's leaf picture.
//
// Every twig is a small 3D scene: real leaves, folded and bent a little, on thin wood. A hidden browser photographs it from the
// front three times: its colours; which way each point is turned; and how much light reaches it from the front and through
// it from behind. Where leaves cover each other it is darker. That is what makes a crown look deep instead of flat.
import { chromium } from 'playwright';
import sharp from 'sharp';
import { createServer } from 'vite';
import { mkdirSync } from 'node:fs';

const RAW = 'models-raw/textures/leaf/', OUT = 'models-raw/textures/twigs/';
const SIZE = 512, SHARPER = 4;            // the finished picture, and how much larger it is photographed

// long: length of a leaf (1 is the height of the picture)   stalk: bare part between twig and leaf
// side: side twigs   each: leaves on each of them   turn: how wildly the leaves are turned, in radians
// fold: how far a leaf is folded along its middle   bend: how far its tip hangs over   tip: where the tips point in the photograph
const SAL = { set: 'LeafSet024', tip: 'up', long: .175, stalk: .014, side: 10, each: 6, turn: .62, fold: .34, bend: .30, wood: [.20, .145, .095] };
const PEEPAL = { set: 'LeafSet023', tip: 'right', long: .175, stalk: .050, side: 11, each: 7, turn: .72, fold: .26, bend: .34, wood: [.30, .27, .21] };
const JAMUN = { set: 'LeafSet022', tip: 'up', long: .170, stalk: .012, side: 11, each: 7, turn: .66, fold: .42, bend: .24, wood: [.24, .20, .15] };
const SMALL = { set: 'LeafSet002', tip: 'up', long: .18, stalk: .006, side: 12, each: 7, turn: .50, fold: .10, bend: .30, wood: [.22, .17, .12] };
const TWIGS = {
  sal0: { ...SAL, seed: 3 }, sal1: { ...SAL, seed: 14, side: 11 },
  peepal0: { ...PEEPAL, seed: 5 }, peepal1: { ...PEEPAL, seed: 21, side: 12 },
  jamun0: { ...JAMUN, seed: 8 }, jamun1: { ...JAMUN, seed: 30, side: 12 },
  small0: { ...SMALL, seed: 2 }, small1: { ...SMALL, seed: 17, side: 13 },
};

// finds the single leaves in a photograph: their boxes, from 0 to 1, with the origin at the top left
async function findLeaves(set) {
  const n = 512, a = await sharp(`${RAW}${set}_opacity.jpg`).resize(n, n).extractChannel(0).raw().toBuffer(), seen = new Uint8Array(n * n), boxes = [];
  for (let start = 0; start < n * n; start++) {
    if (seen[start] || a[start] < 128) continue;
    const stack = [start], box = [n, n, 0, 0];
    let size = 0;
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % n, y = i / n | 0;
      size++;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x + 1); box[3] = Math.max(box[3], y + 1);
      for (const j of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y ? i - n : -1, y < n - 1 ? i + n : -1]) if (j >= 0 && !seen[j] && a[j] >= 128) { seen[j] = 1; stack.push(j); }
    }
    if (size > n * n * .004) boxes.push(box.map(v => v / n));
  }
  return boxes;
}

// ---------- runs inside the browser ----------
async function photograph({ spec, boxes, path, size }) {
  const THREE = await import('/node_modules/three/build/three.module.js');
  let a = spec.seed * 7919;
  const R = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), wide = r => (R() - .5) * 2 * r;

  const load = async (kind, colour) => { const t = await new THREE.TextureLoader().loadAsync(`${path}${spec.set}_${kind}.jpg`); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 16; return t; };
  const [tColor, tOpacity, tNormal] = await Promise.all([load('color', true), load('opacity'), load('normal')]);

  // ---------- the shape ----------
  const p = [], n = [], s = [], uv = [], tint = [], index = [];
  // one leaf: from `at` along `along`, its upper side towards `up`
  function leaf(at, along, up, long) {
    const box = boxes[R() * boxes.length | 0], y = along.clone().normalize(), x = y.clone().cross(up).normalize(), z = x.clone().cross(y);
    const bw = box[2] - box[0], bh = box[3] - box[1], sideways = spec.tip === 'right', half = long * (sideways ? bh / bw : bw / bh) / 2, first = p.length / 3;
    const fold = spec.fold * (.6 + .8 * R()), bend = spec.bend * (.4 + 1.2 * R()), twist = wide(.35), wave = R() * 6, mirror = R() < .5;
    const old = R() < .05, light = .80 + .36 * R(), warm = wide(.10), colour = old ? [1.55 * light, 1.05 * light, .7 * light] : [light * (1 + warm), light, light * (1 - warm * .8)];
    const W = 6, L = 9, point = (u, v) => {
      const w = u * half, lift = Math.abs(w) * fold + .010 * long * Math.sin(v * 9 + wave) * Math.abs(u) * 4, t = twist * v;
      const X = w * Math.cos(t) - lift * Math.sin(t), Z = lift * Math.cos(t) + w * Math.sin(t) - bend * long * v * v * .5, Y = v * long * (1 - .10 * bend * v);
      return at.clone().addScaledVector(x, X).addScaledVector(y, Y).addScaledVector(z, Z);
    };
    for (let j = 0; j <= L; j++) for (let i = 0; i <= W; i++) {
      const u = i / W * 2 - 1, v = j / L, q = point(u, v), du = point(Math.min(1, u + .02), v).sub(point(Math.max(-1, u - .02), v)).normalize(), dv = point(u, Math.min(1, v + .02)).sub(point(u, Math.max(0, v - .02))).normalize(), m = du.clone().cross(dv).normalize();
      p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); s.push(du.x, du.y, du.z, mirror ? -1 : 1);
      const c = mirror ? 1 - i / W : i / W, [tx, ty] = sideways ? [box[0] + bw * v, box[1] + bh * c] : [box[0] + bw * c, box[3] - bh * v];
      uv.push(tx, 1 - ty); tint.push(...colour, 0);
    }
    for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { const q = first + j * (W + 1) + i, r = q + W + 1; index.push(q, q + 1, r, q + 1, r + 1, r); }
  }
  // thin wood along some points
  function wood(points, r0, r1) {
    const first = p.length / 3, N = 6;
    points.forEach((q, j) => {
      const d = (points[j + 1] ?? q).clone().sub(points[j - 1] ?? q).normalize(), x = d.clone().cross(V(0, 0, 1)).normalize(), z = x.clone().cross(d), r = r0 + (r1 - r0) * j / (points.length - 1);
      for (let i = 0; i <= N; i++) { const h = i / N * Math.PI * 2, m = x.clone().multiplyScalar(Math.cos(h)).addScaledVector(z, Math.sin(h)), k = .8 + .4 * R(); p.push(q.x + m.x * r, q.y + m.y * r, q.z + m.z * r); n.push(m.x, m.y, m.z); s.push(1, 0, 0, 1); uv.push(0, 0); tint.push(spec.wood[0] * k, spec.wood[1] * k, spec.wood[2] * k, 1); }
    });
    for (let j = 0; j < points.length - 1; j++) for (let i = 0; i < N; i++) { const q = first + j * (N + 1) + i, r = q + N + 1; index.push(q, q + 1, r, q + 1, r + 1, r); }
  }
  // the twig fills an oval; nothing reaches over the edge of the picture
  const middle = V(0, .50, 0), oval = [.485, .485], sway = wide(.10), main = t => V(sway * Math.sin(t * 2.6), .80 * t, .05 * Math.sin(t * 4 + sway * 20));
  const inside = q => ((q.x - middle.x) / oval[0]) ** 2 + ((q.y - middle.y) / oval[1]) ** 2 < 1;
  wood(Array.from({ length: 12 }, (_, i) => main(i / 11)), .0085, .003);
  const hang = (at, along, long) => {
    const up = V(wide(spec.turn), .30 + wide(spec.turn), 1).normalize(), tip = at.clone().addScaledVector(along.clone().normalize(), long * .96 + spec.stalk);
    if (!inside(tip)) return false;
    const foot = at.clone().addScaledVector(along.clone().normalize(), spec.stalk);
    if (spec.stalk > .02) wood([at, at.clone().lerp(foot, .5).add(V(0, 0, .004)), foot], .0022, .0016);
    leaf(foot, along.clone().add(V(0, 0, wide(.45))), up, long);
    return true;
  };
  for (let i = 0; i < spec.side; i++) {
    const t = .05 + .87 * (i + .5 * R()) / spec.side, from = main(t), left = i % 2 ? 1 : -1, angle = (1.32 - .74 * t + wide(.16)) * left;
    let d = V(Math.sin(angle), Math.cos(angle), wide(.55)).normalize(), at = from.clone();
    const points = [at.clone()], step = .038;
    while (points.length < 16 && inside(at.clone().addScaledVector(d, step + spec.long * .55))) { d = d.add(V(wide(.10), .06, wide(.12))).normalize(); at = at.clone().addScaledVector(d, step); points.push(at); }
    if (points.length < 2) continue;
    wood(points, .0045, .0018);
    for (let k = 0; k < spec.each; k++) {
      const u = (k + .6) / spec.each * (points.length - 1), q = points[u | 0].clone().lerp(points[Math.min(points.length - 1, (u | 0) + 1)], u % 1), where = points[Math.min(points.length - 1, (u | 0) + 1)].clone().sub(points[u | 0]).normalize();
      const out = (k % 2 ? 1 : -1) * (.75 + wide(.30)), long = spec.long * (.72 + .45 * R());
      for (let again = 0; again < 4; again++) if (hang(q.clone().add(V(0, 0, wide(.05))), where.clone().applyAxisAngle(V(0, 0, 1), out * (1 - again * .22)), long * (1 - again * .10))) break;
    }
    hang(points.at(-1), d, spec.long * (.85 + .3 * R()));
  }
  for (const out of [-.5, 0, .5]) hang(main(1), V(Math.sin(out + sway), Math.cos(out), wide(.2)), spec.long * (.8 + .3 * R()));

  const g = new THREE.BufferGeometry();
  for (const [name, list, k] of [['position', p, 3], ['normal', n, 3], ['side', s, 4], ['uv', uv, 2], ['tint', tint, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, k));
  g.setIndex(index);

  // ---------- the camera, and the light from many directions ----------
  const renderer = window.__renderer ??= new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false;
  const camera = new THREE.OrthographicCamera(-.5, .5, 1, 0, .01, 4); camera.position.set(0, 0, 2); camera.updateMatrixWorld();
  const vertex = `attribute vec4 side, tint; varying vec3 vP, vN, vS; varying float vM; varying vec2 vU; varying vec4 vT;
    void main() { vP = position; vN = normal; vS = side.xyz; vM = side.w; vU = uv; vT = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
  const head = `varying vec3 vP, vN, vS; varying float vM; varying vec2 vU; varying vec4 vT; uniform sampler2D tC, tO, tN;
    void cut() { if (vT.a < .5 && texture2D(tO, vU).r < .5) discard; }
    // which way this point is turned, always towards the camera
    vec3 facing() { vec3 N = normalize(vN); if (vT.a < .5) { vec3 T = normalize(vS), B = normalize(cross(N, T)); vec2 t = texture2D(tN, vU).xy * 2. - 1.; ${spec.tip === 'right' ? 't = vec2(-t.y, t.x);' : ''} N = normalize(N + (T * t.x * vM + B * t.y) * 1.1); } return N.z < 0. ? -N : N; }`;
  const uniforms = { tC: { value: tColor }, tO: { value: tOpacity }, tN: { value: tNormal }, tD: { value: null }, uLight: { value: new THREE.Matrix4() }, uDir: { value: V(0, 0, 1) } };
  const material = (fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: head + fragmentShader, side: THREE.DoubleSide, toneMapped: false, ...more });
  const mColour = material('void main() { cut(); vec3 c = vT.a > .5 ? vT.rgb * .55 : texture2D(tC, vU).rgb * vT.rgb; gl_FragColor = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }');
  const mFacing = material('void main() { cut(); gl_FragColor = vec4(facing() * .5 + .5, 1.); }');
  const mDepth = material('void main() { cut(); gl_FragColor = vec4(1.); }');
  const mLight = material(`uniform sampler2D tD; uniform mat4 uLight; uniform vec3 uDir;
    void main() { cut(); vec3 N = facing(), l = (uLight * vec4(vP, 1.)).xyz * .5 + .5; float seen = texture2D(tD, l.xy).r > l.z - .006 ? 1. : 0., c = dot(N, uDir);
      gl_FragColor = vec4(max(c, 0.) * seen, max(c, 0.), max(-c, 0.) * seen, max(-c, 0.)) * .02; }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthFunc: THREE.EqualDepth, depthWrite: false });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(g, mColour); mesh.frustumCulled = false; scene.add(mesh);
  const shot = m => { mesh.material = m; renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); };
  const colour = shot(mColour), facing = shot(mFacing);

  const sum = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), far = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  far.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType); uniforms.tD.value = far.depthTexture;
  renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear(); mesh.material = mDepth; mDepth.colorWrite = false; renderer.render(scene, camera); // only the depth, so that the light is added up for the front leaves alone
  const lamp = new THREE.OrthographicCamera(-.8, .8, .8, -.8, .1, 4), RAYS = 90;
  for (let i = 0; i < RAYS; i++) { // evenly over the whole ball, a little more from above
    const z = 1 - 2 * (i + .5) / RAYS, r = Math.sqrt(1 - z * z), h = i * 2.39996, d = V(r * Math.cos(h), r * Math.sin(h) + .25, z).normalize();
    lamp.position.copy(middle).addScaledVector(d, 2); lamp.up.set(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0); lamp.lookAt(middle); lamp.updateMatrixWorld();
    uniforms.tD.value = null; mesh.material = mDepth; renderer.setRenderTarget(far); renderer.clear(); renderer.render(scene, lamp);
    uniforms.tD.value = far.depthTexture; uniforms.uLight.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse); uniforms.uDir.value.copy(d); mesh.material = mLight; renderer.setRenderTarget(sum); renderer.render(scene, camera);
  }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: sum.texture } }, depthTest: false, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main() { vec4 s = texture2D(t, v); gl_FragColor = vec4(s.r / max(s.g, 1e-4), s.b / max(s.a, 1e-4), 0., s.g + s.a > 0. ? 1. : 0.); }' }));
  quad.frustumCulled = false; renderer.setRenderTarget(null); renderer.clear(); renderer.render(quad, new THREE.Camera()); const light = renderer.domElement.toDataURL('image/png');
  sum.dispose(); far.dispose(); g.dispose();
  return { colour, facing, light, leaves: (index.length / 3 / 108) | 0 };
}

const png = url => sharp(Buffer.from(url.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer();
const only = process.argv.slice(2), names = Object.keys(TWIGS).filter(name => !only.length || only.includes(name));
mkdirSync(OUT, { recursive: true });
const server = await createServer({ server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chromium', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }), page = await browser.newPage();
page.on('pageerror', e => console.log('problem:', e.message));
page.on('console', m => m.type() === 'error' && !m.text().includes('404') && console.log('problem:', m.text()));
await page.goto(server.resolvedUrls.local[0] + 'favicon.png');

for (const name of names) {
  const spec = TWIGS[name], boxes = await findLeaves(spec.set), big = SIZE * SHARPER;
  const shots = await page.evaluate(`(${photograph})(${JSON.stringify({ spec, boxes, path: '/' + RAW, size: big })})`);
  const [colour, facing, light] = await Promise.all([shots.colour, shots.facing, shots.light].map(png));
  // Make them smaller by averaging, but only over dots that show a leaf; how many there are becomes the outline.
  const rgb = Buffer.alloc(SIZE * SIZE * 4), other = Buffer.alloc(SIZE * SIZE * 4);
  let covered = 0;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const c = [0, 0, 0], f = [0, 0, 0], l = [0, 0];
    let hit = 0;
    for (let v = 0; v < SHARPER; v++) for (let u = 0; u < SHARPER; u++) {
      const i = ((y * SHARPER + v) * big + x * SHARPER + u) * 4;
      if (colour[i + 3] < 128) continue;
      hit++;
      for (let k = 0; k < 3; k++) { c[k] += (colour[i + k] / 255) ** 2.2; f[k] += facing[i + k] / 127.5 - 1; }
      l[0] += light[i] / 255; l[1] += light[i + 1] / 255;
    }
    const o = (y * SIZE + x) * 4, most = SHARPER * SHARPER;
    rgb[o + 3] = 255 * hit / most;
    covered += hit / most;
    if (!hit) { other[o] = other[o + 1] = 128; other[o + 3] = 255; continue; }
    for (let k = 0; k < 3; k++) rgb[o + k] = 255 * (c[k] / hit) ** (1 / 2.2);
    const long = Math.hypot(...f) || 1;
    other[o] = 127.5 * (f[0] / long + 1); other[o + 1] = 127.5 * (f[1] / long + 1); other[o + 2] = 255 * l[1] / hit; other[o + 3] = 255 * l[0] / hit;
  }
  const raw = { raw: { width: SIZE, height: SIZE, channels: 4 } };
  await sharp(rgb, raw).png().toFile(`${OUT}${name}_colour.png`);   // colour and outline
  await sharp(other, raw).png().toFile(`${OUT}${name}_light.png`);  // red, green: turned to; blue: light through it; alpha: light on it
  console.log(`${name.padEnd(8)} ${shots.leaves} leaves from ${boxes.length} photographs, fills ${Math.round(covered / SIZE / SIZE * 100)}% of the picture`);
}
await browser.close();
await server.close();
process.exit(0);
