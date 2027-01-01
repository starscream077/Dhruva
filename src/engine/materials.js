// Every surface that is built from code: stone, ground, bark, leaves and brass.
// Leaves have their own file. Stone, ground and bark share the small shader below: what the surface looks like at a point comes from
// STONE, GROUND or BARK in shaders.js, and here the light falls on it. three.js's general material looks the same but costs twice as much.
import * as THREE from 'three';
import { LIB, LIGHT_END, TANGENT, STONE, GROUND, BARK } from '../shaders.js';
import { leafMaterial, SKYLIGHT } from './leaves.js';

const SURFACE = { stone: STONE, ground: GROUND, bark: BARK };

const VERTEX = /* glsl */`
attribute vec2 uv2x; attribute float aK; uniform sampler2D uBakeS; uniform int uBase, uRows; uniform float uTall;
varying vec3 vW, vN; varying vec2 vUv2; varying vec4 vBk; varying float vPo, vB0y, vKv; flat varying float vRow;
#include <packing>
${LIB}
void main() {
  mat4 IM = mat4(1.);
  #ifdef USE_INSTANCING
    IM = instanceMatrix;
  #endif
  vec3 org = IM[3].xyz; float po = 0.;
  vW = (IM * vec4(position, 1.)).xyz; vN = normalize(mat3(IM) * normal); vUv2 = uv2x; vRow = aK; vKv = aK; vB0y = vW.y;
  #ifdef STATIC
    int id = gl_VertexID + uBase; ivec2 cc = ivec2(id % 512, id / 512);
    vec3 ba = texelFetch(uBakeS, cc, 0).rgb, bb = texelFetch(uBakeS, cc + ivec2(0, uRows), 0).rgb;
    vBk = vec4(ba.x * ba.x * 2., ba.y * ba.y * .35, mix(ba.z, 1., uRoams), bb.x * bb.x * 1.2 * (1. - uRoams)); vPo = bb.y * bb.y * 4.;
  #else
    vec2 toL = normalize(uLampP.xz - org.xz) * uTall; vec4 b = bakeAt(org.xz + toL, po); float hh = vW.y - org.y;
    b.x = mix(b.x, 1.05, smoothstep(-1., 13., hh)); b.z *= smoothstep(6.5, 2.2, hh - length(org.xz - uCentre) * .28);
    vBk = b; vPo = po * smoothstep(3.5, .5, hh);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

const LIGHT = /* glsl */`
// How one light with direction L looks on this surface, seen from V: evenly spread, plus the shine of a rough surface.
float shine(vec3 N, vec3 V, vec3 L, float nv, float a) {
  vec3 H = normalize(L + V); float nl = max(dot(N, L), 0.), nh = max(dot(N, H), 0.), a2 = a * a, d = nh * nh * (a2 - 1.) + 1.;
  return (.04 + .96 * exp2((-5.55473 * dot(V, H) - 6.98316) * dot(V, H))) * RECIPROCAL_PI * a2 / (d * d) * .5 / max(mix(2. * nl * nv, nl + nv, a), 1e-4); }
// how much of the light from all around is thrown back as shine
float skyShine(float nv, float r) { vec4 q = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; return .04 * (-1.04 * a + q.z) + 1.04 * a + q.w; }`;

const fragment = kind => /* glsl */`
varying vec3 vW, vN; varying vec2 vUv2; varying vec4 vBk; varying float vPo, vB0y, vKv; flat varying float vRow;
uniform sampler2D tA, tN, tC, tMn, uGloss; uniform vec2 uTile; uniform vec3 uTint; uniform float uDry, uGlossy;
#ifdef YARD
  uniform sampler2D tYard; uniform vec3 uYard;
#endif
#include <common>
#define ENVMAP_TYPE_CUBE_UV
#ifdef SLOW
  #define BUMPS 9. // so many metres away the bumps of ground and bark fade out
#else
  #define BUMPS 19.
#endif
#include <cube_uv_reflection_fragment>
${LIB}
${TANGENT}
${SKYLIGHT}
${LIGHT}
void main() {
  vec4 diffuseColor = vec4(1.), bk = vBk; float small = vPo;
  ${SURFACE[kind]}
  ${kind === 'ground' ? 'bk = bakeAt(vW.xz, small);' : ''}
  // Now known: diffuseColor, the direction N2 with all bumps, cav (dark inside cracks) and rgh (1 dull, 0 a mirror).
  vec3 V = normalize(cameraPosition - vW), D = diffuseColor.rgb * RECIPROCAL_PI, turn = max(abs(dFdx(N)), abs(dFdy(N)));
  float nv = clamp(dot(N2, V), 0., 1.), rough = min(max(rgh, .06) + max(turn.x, max(turn.y, turn.z)), 1.), rr = rough * rough;
  float sky = pow(bk.x, .72) * 1.12 * cav * smoothstep(-.015, .075, bk.x), back = skyShine(nv, rough);

  // The whole sky: evenly spread, and its reflection; only wet and polished spots need the exact picture for that.
  // 1.10, 1.07 and 1.25 make the nine numbers of skylight() match that picture to within two percent.
  vec3 R = normalize(mix(reflect(-V, N2), N2, rr)), mirror = 1.10 * RECIPROCAL_PI * skylight(R * 1.25);
  #ifdef GLOSS
    if (rough < .66 && uWet < .02) mirror = mix(textureCubeUV(uGloss, R, rough).rgb * uGlossy, mirror, smoothstep(.52, .66, rough));
  #endif
  vec3 sum = uSkyC * (D * (1. - back) * 1.10 * skylight(N2 * 1.07) * sky + mirror * back * smoothstep(.02, .7, sky));

  // sunlight that the ground throws back, and light of the lamps that has bounced
  sum += D * cav * (uSunC * bk.y * 1.6 + LAMPC * (uLit.x * bk.w * 1.6 + uLit.y * small + lampsAt(vW, N2)));

  float toSun = dot(N2, uSunD);
  #ifdef SLOW
    if (toSun > 0.) sum += uSunC * sunHard(vW + N * .035) * cav * toSun * (D + (rough < .7 ? shine(N2, V, uSunD, nv, rr) : 0.)); // only wet stones and sand sparkle
  #else
    if (toSun > 0.) sum += uSunC * sunSoft(vW, N) * cav * toSun * (D + shine(N2, V, uSunD, nv, rr));
  #endif

  // the lamp or the fire
  if (lampReaches(vW)) {
    vec3 L = uLampP - vW; float d2 = dot(L, L); L /= sqrt(d2);
    sum += LAMPC * uLit.x * bk.z * (1. / max(d2, .10) + uLampFar / (d2 + 9.)) * max(dot(N2, L), 0.) * (D + shine(N2, V, L, nv, rr));
  }
  gl_FragColor = vec4(sum, 1.);
}`;

// kind: 'stone', 'ground', 'bark' or 'leaf'. Options:
//   a, n        colour picture and bumps        c, mn   second colour and bumps (carving for stone, moss for ground)
//   tile, tint  repeat and recolour
//   baked       light is stored by corner number, counting from `base` (stones and roots only)
//   wind        how far leaves sway in metres   tall    how far a plant leans its light lookup towards the lamp
//   dry         less moss; 1 is none at all
//   paved       a floor of slabs with open joints
//   straw       old thatch, for bark and leaves           mud   a wall of clay, for stone
//   yard        { map, at: [x, z, size] } ground that can be swept, see src/sweeping.js; with `shaded` the red of the map says how dark it is under a field
// For leaves only (they are drawn by leaves.js):
//   map         the picture, leaves.webp or grass.webp       light   the second one, leaves_n.webp       near   the full version, for what is close
//   tree        a crown: every piece knows how much sky it sees      soft   small undergrowth, darker at its foot
//   fallen      dead leaves on the ground                    thatch  cut leaves that are carried or lie on a roof
export function dress(engine, kind, o = {}) {
  if (kind === 'leaf') return leafMaterial(engine, o);
  const height = engine.U.uGloss.value.image.height, most = Math.log2(height) - 2; // the four numbers below are how three.js stores blurred reflections
  return new THREE.ShaderMaterial({
    name: kind, toneMapped: false, shadowSide: THREE.DoubleSide, vertexShader: VERTEX, fragmentShader: fragment(kind),
    defines: {
      CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(2 ** most, 112))).toFixed(9), CUBEUV_TEXEL_HEIGHT: (1 / height).toFixed(9), CUBEUV_MAX_MIP: most.toFixed(1),
      ...(kind !== 'bark' && !engine.slow && { GLOSS: 1 }), ...(o.baked && { STATIC: 1 }), ...(o.paved && { PAVED: 1 }), ...(o.yard && { YARD: 1 }), ...(o.yard?.shaded && { SHADED: 1 }), ...(o.straw && { STRAW: 1 }), ...(o.mud && { MUD: 1 }), ...(engine.slow && { SLOW: 1 }),
    },
    uniforms: {
      ...engine.U,
      uBase: { value: o.base ?? 0 }, uRows: { value: engine.U.uBakeS.value.image.height / 2 },
      uTall: { value: o.tall ?? 0 }, uDry: { value: o.dry ?? 0 },
      uTile: { value: new THREE.Vector2(...(o.tile ?? [1, 1])) }, uTint: { value: new THREE.Color(...(o.tint ?? [1, 1, 1])) },
      tA: { value: o.a }, tN: { value: o.n }, tC: { value: o.c ?? null }, tMn: { value: o.mn ?? null },
      ...(o.yard && { tYard: { value: o.yard.map }, uYard: { value: new THREE.Vector3(...o.yard.at) } }),
    },
  });
}

// three.js works out the sun here; we add our own shadow and the darkness inside cracks
const SUN_LINE = 'getDirectionalLightInfo( directionalLight, directLight );';
const sunlight = extra => THREE.ShaderChunk.lights_fragment_begin.replace(SUN_LINE, `${SUN_LINE} directLight.color *= ${extra};`);

// Old brass, polished in places and dark in others. Stands inside the lamp's room.
// at: where it stands, x and z; the pattern of its patina starts there
export function brass(engine, [atX, , atZ] = engine.U.uLampP.value.toArray()) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .4, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, engine.U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = position; vN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;')
      .replace('void main() {', LIB + 'void main() {')
      .replace('#include <map_fragment>', `vec3 sq = vW - vec3(${atX.toFixed(3)}, 0., ${atZ.toFixed(3)});
        float pa = nz(vec2(sq.x * .9 + vW.y * .55, sq.z * .9 - vW.y * .8)).r, pb = nz(vec2(sq.x * 3.1 - vW.y * 1.9, sq.z * 3.3 + vW.y * 2.3)).g, cr = smoothstep(.40, .66, pa * .62 + pb * .42);
        diffuseColor.rgb = mix(vec3(.50, .33, .13), vec3(.075, .070, .045), cr); float cav = 1., sunShade = 0.; vec4 vBk = uIndoor; float vPo = 0.;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.30 + .3 * pb, .9, cr);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 1. - cr * .9;')
      .replace('#include <lights_fragment_begin>', sunlight('0.'))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHT_END.replace('smoothstep(.02, .7, sky)', '.42').replace('lampsAt(vW, gN)', '0.'));
  };
  return m;
}

// world.js makes plain lists of numbers; this hands them to the graphics card
export function toGeometry(shape) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(shape.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uv, 2));
  g.setAttribute('uv2x', shape.o ? new THREE.Float32BufferAttribute(shape.o, 2) : g.getAttribute('uv'));
  // The floor has no such numbers. They must still be there: Firefox does not draw a shape with a list that is too short, while Chrome does.
  g.setAttribute('aK', new THREE.Float32BufferAttribute(shape.k.length ? shape.k : new Float32Array(shape.p.length / 3), 1));
  g.setIndex(shape.i);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200); // always drawn: these shapes surround the player
  return g;
}
