// How leaves, ferns and grass take the light. They are most of what one sees, so this is a small shader of its own instead of
// three.js's large general one: a leaf is lit on one side, and light shines through it from the other.
// Two versions: near ones have the relief of every single leaf and a waxy shine; far ones do without and cost less than half.
import * as THREE from 'three';
import { LIB } from '../shaders.js';

// light from the whole sky that falls on a surface turned towards n; worked out once from the photograph of the forest (see sky.js)
export const SKYLIGHT = /* glsl */`
uniform vec3 uSky[9];
vec3 skylight(vec3 n) {
  return max(uSky[0] * .886227 + (uSky[1] * n.y + uSky[2] * n.z + uSky[3] * n.x) * 1.023328
    + (uSky[4] * n.x * n.y + uSky[5] * n.y * n.z + uSky[7] * n.x * n.z) * .858086 + uSky[6] * (.743125 * n.z * n.z - .247708) + uSky[8] * .429043 * (n.x * n.x - n.y * n.y), 0.);
}`;

const VERTEX = /* glsl */`
attribute vec2 uv2x; attribute float aK; uniform float uWind, uTall, uGale; uniform vec4 uPuff; uniform vec2 uPuffTo;
varying vec3 vW, vN, vAbove, vBelow; varying vec2 vAt; varying vec4 vBk, vLook; // vLook: dice for the colour, how far along the leaf, open sky, small lamps
#include <packing>
${LIB}
${SKYLIGHT}
void main() {
  mat4 IM = mat4(1.);
  #ifdef USE_INSTANCING
    IM = instanceMatrix;
  #endif
  vec3 org = IM[3].xyz, at = position, w0 = (IM * vec4(position, 1.)).xyz; float dice =
  #ifdef LOOSE // it moves: a colour that came from its place would change in every frame
    fract(float(gl_InstanceID) * .618 + .88)
  #else
    fract(sin(dot(org.xz, vec2(12.98, 78.23))) * 43758.5)
  #endif
    , tw = uLit.z * 1.1 + dot(w0, vec3(.35, .2, .45));
  vec3 sway = vec3(sin(tw) + .5 * sin(tw * 2.3 + dice * 6.), .35 * sin(tw * 1.7), cos(tw * .8) + .4 * sin(tw * 3.1)) * uWind * uGale * aK;
  { vec2 d = w0.xz - uPuff.xy; float puff = uPuff.z * exp(-dot(d, d) * uPuff.w); sway += vec3(uPuffTo.x, -.18, uPuffTo.y) * (4.2 + 1.6 * sin(uLit.z * 9. + dot(w0, vec3(2.1, 1.3, 1.7)))) * puff * uWind * aK; } // a gust goes by
  at += transpose(mat3(IM)) * sway / max(.01, dot(IM[0].xyz, IM[0].xyz));
  vW = (IM * vec4(at, 1.)).xyz; vN = normalize(mat3(IM) * normal); vAt = uv; vAbove = skylight(vN); vBelow = skylight(-vN);
  float po; vec2 toL = normalize(uLampP.xz - org.xz) * uTall; vec4 b = bakeAt(org.xz + toL, po); float hh = vW.y - org.y;
  if (abs(org.x) < uRoom.x && org.z > uRoom.y && org.z < uRoom.z && org.y > .9 && org.y < uRoom.w) b = uIndoor; // blown into the lamp's room
  b.x = mix(b.x, 1.05, smoothstep(-1., 13., hh)); b.z *= smoothstep(6.5, 2.2, hh - length(org.xz - uCentre) * .28); vBk = b;
  vLook = vec4(dice, aK, 1., po * smoothstep(3.5, .5, hh));
  #ifdef TREE
    vLook.z = uv2x.x; vLook.x = fract(dice + (uv2x.y - .5) * .55); // every leafy piece has its own shade of green
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

const FRAGMENT = /* glsl */`
varying vec3 vW, vN, vAbove, vBelow; varying vec2 vAt; varying vec4 vBk, vLook; uniform sampler2D map, tLight; uniform vec3 uTint;
${LIB}
// how a leaf turned by h towards a light looks: lit from the front, and from behind with the light coming through
vec3 lit(vec3 front, vec3 through, float h) { return front * max(0., (h + .15) / 1.15) + through * max(0., (.15 - h) / 1.15); }
void main() {
  vec4 t = texture2D(map, vAt);
  vec2 dd = fwidth(vAt) * TEXELS; t.a *= 1. + .20 * max(0., log2(max(dd.x, dd.y) + 1e-4)); // keeps far leaves from thinning out
  vec3 V = normalize(cameraPosition - vW), wx = dFdx(vW), wy = dFdy(vW);
  #ifdef TREE
    t.a *= smoothstep(.06, .42, abs(dot(normalize(cross(wx, wy)), V))); // a flat piece seen from its edge would look like a streak
  #endif
  if (t.a < .42) discard;
  #ifdef NEAR
    t.rgb = texture2D(map, vAt, -.7).rgb; // crisp colours, calm outlines
  #endif
  vec3 N = normalize(vN), relief = vec3(0.); float thin = .50, side = smoothstep(-.30, .30, dot(N, V)), dark = 1.;
  #ifdef NEAR
    vec3 m = texture2D(tLight, vAt).xyz; vec2 pu = dFdx(vAt), pv = dFdy(vAt); m.xy = m.xy * 2. - 1.; thin = m.z;
    relief = normalize(wx * pv.y - wy * pu.y + 1e-9) * m.x + normalize(wy * pu.x - wx * pv.x + 1e-9) * m.y; // right for both sides: seen from behind, the picture is mirrored
  #endif
  #ifdef FALLEN
    { float l = dot(t.rgb, vec3(.5)); t.rgb = l * mix(mix(vec3(1.5, .85, .38), vec3(.75, .42, .22), fract(vLook.x * 7.)), vec3(2.2, 1.55, .75), step(.8, vLook.x)) * 1.9; thin *= .3; }
  #else
    t.rgb *= mix(vec3(.80, .86, .78), vec3(1.18, 1., .74), vLook.x) * uTint;
  #endif
  #ifdef STRAW
    t.rgb = mix(vec3(.12, .082, .044), vec3(.46, .345, .185), clamp(dot(t.rgb, vec3(1.25)), 0., 1.)) * (.80 + .4 * vLook.x); thin *= .35;
  #endif
  #ifdef TREE
    dark = mix(.10, 1., vLook.z);
  #endif
  #ifdef THATCH
    dark = mix(.45, 1.05, vLook.y * .6 + .4 * fract(vLook.x + vAt.x * 9.)); thin *= .45;
  #endif
  #ifdef SOFT
    dark = mix(.25, 1.05, smoothstep(0., .8, vLook.y));
  #endif
  #ifdef SOFT
    { float dry = smoothstep(uHigh.x - 3., uHigh.y, vW.y); t.rgb = mix(t.rgb, dot(t.rgb, vec3(.42)) * vec3(2.3, 1.95, 1.15), dry * .85); }
  #endif
  t.rgb *= 1. - .25 * uWet;
  vec3 front = t.rgb * RECIPROCAL_PI, through = front * vec3(1.45, 1.32, .52) * thin;

  // the whole sky, then sunlight that the ground throws back
  float sky = pow(vBk.x, .72) * 1.12 * smoothstep(-.015, .075, vBk.x) * dark;
  vec3 c = uSkyC * sky * (front * mix(vBelow, vAbove, side) + through * .6 * mix(vAbove, vBelow, side)) * (1. + .7 * relief.y);
  c += front * dark * (uSunC * vBk.y * 1.6 + LAMPC * (uLit.x * vBk.w * 1.6 + uLit.y * vLook.w + lampsAt(vW, N * (2. * side - 1.))));

  // the sun, straight and through the leaf
  float into = max(0., dot(-V, uSunD)), h = dot(N, uSunD) * (2. * side - 1.) + dot(relief, uSunD);
  #ifdef NEAR
    float sun = sunDappled(vW + uSunD * .06);
  #else
    float sun = sunHard(vW + uSunD * .10);
  #endif
  c += uSunC * sun * (lit(front, through, h) + through * (.12 + 1.5 * pow(into, 6.))) * mix(dark, 1., .5);

  // the lamp or the fire
  if (lampReaches(vW)) { vec3 L = uLampP - vW; float d2 = dot(L, L); L /= sqrt(d2); c += LAMPC * uLit.x * vBk.z * (1. / max(d2, .10) + uLampFar / (d2 + 9.)) * mix(dark, 1., .5) * (lit(front, through, dot(N, L) * (2. * side - 1.) + dot(relief, L)) + through * .15); }

  #ifdef NEAR // a waxy skin: a spark of the sun, and a little sky at a low angle
    vec3 F = normalize(N * (2. * side - 1.) + relief * .9 + V * .15);
    c += uSunC * sun * (.05 + .10 * uWet) * pow(max(dot(F, normalize(V + uSunD)), 0.), 36.) + uSkyC * sky * vAbove * RECIPROCAL_PI * (.010 + .09 * pow(1. - max(dot(F, V), 0.), 5.));
  #endif
  gl_FragColor = vec4(c, 1.);
}`;

// Options: see dress() in materials.js. `near` asks for the full version and needs `light`, the second picture of the leaves. Slow devices never get it.
export function leafMaterial(engine, o) {
  const near = o.near && o.light && !engine.slow;
  const m = new THREE.ShaderMaterial({
    name: near ? 'leaves, near' : 'leaves, far', side: THREE.DoubleSide, toneMapped: false, vertexShader: VERTEX, fragmentShader: '#include <common>\n' + FRAGMENT,
    uniforms: { ...engine.U, map: { value: o.map }, tLight: { value: o.light ?? null }, uTint: { value: new THREE.Color(...(o.tint ?? [1, 1, 1])) }, uWind: { value: o.wind ?? 0 }, uTall: { value: o.tall ?? 0 } },
    defines: { TEXELS: o.map.image.width.toFixed(1), ...(near && { NEAR: 1 }), ...(o.tree && { TREE: 1 }), ...(o.soft && { SOFT: 1 }), ...(o.fallen && { FALLEN: 1 }), ...(o.thatch && { THATCH: 1 }), ...(o.loose && { LOOSE: 1 }), ...(o.straw && { STRAW: 1 }) },
  });
  // three.js reads these three when it draws the shadow; without them every leaf would throw the shadow of a solid square
  m.shadowSide = THREE.DoubleSide;
  m.alphaTest = .42;
  m.map = o.map;
  return m;
}
