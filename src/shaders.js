// Shader code shared by every surface: one sun, one soft shadow, baked light, lamp light, and mist.
export const LIB = /* glsl */`
uniform highp sampler2DShadow uShadow; uniform sampler2D uBakeG, uNoise; uniform mat4 uShadowM; uniform vec3 uLampP, uSunD, uSunC; uniform vec4 uLit; uniform vec3 uG; uniform float uSh;
// These describe the place the player is in, and each place sets its own (see src/places/temple.js):
uniform vec4 uPath;     // the footpath: how far it swings, where the swing starts, how tightly it bends, and the z where it begins
uniform vec2 uPathIn;   // the swing grows from nothing between these two z values
uniform vec4 uHaze;     // far mist: middle x, z, then where it starts and where it is full
uniform vec4 uClearing; // thinner mist: middle x, z, how wide (squared metres), how much is taken away
uniform vec4 uRoom;     // the lamp's room: half its width, z from, z to, ceiling height
uniform vec4 uIndoor;   // baked light for things standing in that room: sky, sun bounce, sees the lamp, lamp bounce
uniform vec2 uCentre;   // lamp light on trees fades with distance from here
uniform float uLampEnd; // no lamp glow in the mist beyond this z
uniform float uLampFar; // extra light far from the lamp, for a fire that is the only light of the night; 0 is how light really fades
uniform vec3 uLampLid;  // how steeply the lamp shines upwards into the mist: fades out between slopes x and y (a roof is above the temple's lamp); z: how much the mist glows
uniform vec4 uWater;    // the stream: its height is x + y * worldX + z * worldZ ; w is 1 where there is a stream and 0 where there is none
uniform vec4 uFall;     // a waterfall: x and z where it lands, how far the water boils there, its height; all 0 where there is none
uniform vec4 uSpray;    // the cloud of spray around it: middle x, y, z and radius; radius 0 is none
uniform vec3 uSkyC;     // colour and strength of the light that comes from the whole sky; goes down at dusk
uniform float uAir;     // the thin mist that is everywhere; less of it on a mountain
uniform vec2 uHigh;     // between these two heights dead leaves give way to short grass, and the path to gravel
uniform vec2 uWaterFrom; // the stream begins at the z in x, there is none further north; and y: only so far to both sides can anything be wet from it
uniform float uShore;   // how dull wet sand is: .22 shines; where a wide flat bed lies dry it must be higher, or all of it turns white
uniform float uWet;     // how wet the rain has made everything under the open sky, 0 to 1
float overWater(vec3 p) { return p.y - uWater.x - uWater.y * p.x - uWater.z * p.z; }
float pathAt(float z) { return uPath.x * sin((z - uPath.y) * uPath.z) * smoothstep(uPathIn.x, uPathIn.y, z); }
uniform vec3 uLampC;    // the colour of that light: a flame, or fireflies
uniform float uRoams;   // 1 while the light moves about (the fireflies): then nothing baked says what it reaches
#define LAMPC uLampC
// Is there light of the lamp at all here? A light that moves is small, and beyond six metres nothing needs to be worked out.
bool lampReaches(vec3 p) { vec3 d = uLampP - p; return uLit.x > 0. && (uRoams < .5 || dot(d, d) < 36.); }
vec4 nz(vec2 p) { return texture2D(uNoise, p); }
float sunHard(vec3 p) { vec3 c = (uShadowM * vec4(p, 1.)).xyz; if (any(greaterThan(abs(c.xy - .5), vec2(.498)))) return .3; return texture(uShadow, vec3(c.xy, c.z - .0012)); }
// For leaves. Sunlight that falls through a high canopy has edges some ten centimetres soft; sharp ones make single leaves flash like sparks.
float sunDappled(vec3 p) { vec3 c = (uShadowM * vec4(p, 1.)).xyz; if (any(greaterThan(abs(c.xy - .5), vec2(.494)))) return .3; float z = c.z - .0014, r = .0011 * clamp(distance(p, cameraPosition) * .16, .7, 2.6);
  return (texture(uShadow, vec3(c.xy + r * vec2(.38, .92), z)) + texture(uShadow, vec3(c.xy + r * vec2(-.92, .38), z)) + texture(uShadow, vec3(c.xy + r * vec2(-.38, -.92), z)) + texture(uShadow, vec3(c.xy + r * vec2(.92, -.38), z))) * .25; }
float sunSoft(vec3 p, vec3 n) { // a smooth 4x4 filter; the graphics chip blends four at a time, so this is only four reads
  vec3 c = (uShadowM * vec4(p + n * .035, 1.)).xyz; if (any(greaterThan(abs(c.xy - .5), vec2(.495)))) return .3; float z = c.z - .0007;
  vec2 t = c.xy * uSh - .5, i = floor(t) + .5, f = fract(t), wa = 2. - f, wb = 1. + f, a = (i - 1. + 1. / wa) / uSh, b = (i + 1. + f / wb) / uSh;
  return (wa.x * wa.y * texture(uShadow, vec3(a, z)) + wb.x * wa.y * texture(uShadow, vec3(b.x, a.y, z)) + wa.x * wb.y * texture(uShadow, vec3(a.x, b.y, z)) + wb.x * wb.y * texture(uShadow, vec3(b, z))) / 9.; }
// The light of many small flames, torches and lamps, written into a picture of the ground (engine/lamplight.js). uLamps: its corner x, z, metres, and how strong; 0 where there are none
uniform sampler2D uLampMap; uniform vec4 uLamps;
float lampsAt(vec3 p, vec3 n) {
  if (uLamps.w <= 0.) return 0.;
  vec2 g = (p.xz - uLamps.xy) / uLamps.z; if (any(greaterThan(abs(g - .5), vec2(.49)))) return 0.;
  float a = textureLod(uLampMap, g, 0.).r; if (a < .004) return 0.;
  vec2 to = vec2(textureLod(uLampMap, g + vec2(.009, 0.), 0.).r, textureLod(uLampMap, g + vec2(0., .009), 0.).r) - a; // where it gets brighter, there the flame is
  float up = max(0., p.y - 1.3); return a * a * 4. * uLamps.w * (.30 + .85 * max(0., dot(n, normalize(vec3(to.x, .012 + a * .05, to.y) + vec3(0., 1e-5, 0.))))) / (1. + .9 * up * up) * mix(1., smoothstep(.5, -.1, n.y), smoothstep(.2, .7, up)); } // and no light on top of the roofs
float lampGlow(vec3 p) { float a = textureLod(uLampMap, clamp((p.xz - uLamps.xy) / uLamps.z, .01, .99), 0.).r, up = max(0., p.y - 1.3); return a * a * 4. * uLamps.w / (1. + .9 * up * up); } // the same for the air, with one reading instead of three
// baked light on the ground: x open sky, y sun bounce, z sees the lamp, w lamp bounce ; second value: small lamps
vec4 bakeAt(vec2 xz, out float po) { vec2 g = clamp((xz - uG.xy) / uG.z, .004, .996); vec3 a = texture2D(uBakeG, vec2(g.x, g.y * .5)).rgb, b = texture2D(uBakeG, vec2(g.x, g.y * .5 + .5)).rgb; po = b.y * b.y * 4.; return vec4(a.x * a.x * 2., a.y * a.y * .35, mix(a.z, 1., uRoams), b.x * b.x * 1.2 * (1. - uRoams)); }
`;
export const LIGHT_END = /* glsl */`
{ vec3 D = material.diffuseColor * RECIPROCAL_PI; float sky = pow(vBk.x, .72) * 1.12 * cav * smoothstep(-.015, .075, vBk.x);
  reflectedLight.indirectDiffuse *= sky * uSkyC; reflectedLight.indirectSpecular *= smoothstep(.02, .7, sky) * uSkyC;
  reflectedLight.indirectDiffuse += D * cav * (uSunC * vBk.y * 1.6 + LAMPC * (uLit.x * vBk.w * 1.6 + uLit.y * vPo + lampsAt(vW, gN)));
  vec3 L = uLampP - vW; float d2 = dot(L, L); vec3 l = L / sqrt(d2);
  IncidentLight q; q.color = LAMPC * uLit.x * vBk.z * (1. / max(d2, .10) + uLampFar / (d2 + 9.)); q.direction = (viewMatrix * vec4(l, 0.)).xyz; q.visible = true;
  RE_Direct(q, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}`;
export const TANGENT = /* glsl */`
vec3 bend(vec3 N, vec2 uv, vec2 t, float k) { vec3 a = dFdx(vW), b = dFdy(vW); vec2 p = dFdx(uv), q = dFdy(uv); vec3 S = a * q.y - b * p.y, T = -a * q.x + b * p.x; float d = p.x * q.y - q.x * p.y; S = normalize(S * sign(d) + 1e-9); T = normalize(T * sign(d) + 1e-9); return normalize(N + (S * t.x + T * t.y) * k); }`;
export const STONE = /* glsl */`
vec3 facing = vN;
#ifdef PAVED // a floor of slabs: far away the joints are thinner than a dot and would flicker, so there their sides get the light of the top
{ float far = smoothstep(3.5, 8., distance(vW, cameraPosition)) * (1. - smoothstep(.35, .85, vN.y)); facing = mix(vN, vec3(0., 1., 0.), far); bk = mix(bk, vec4(.80, .05, 1., .02), far); }
#endif
vec3 N = normalize(facing), w3 = pow(abs(N), vec3(5.)); w3 = max(w3 / (w3.x + w3.y + w3.z) - .03, 0.); w3 /= w3.x + w3.y + w3.z; vec3 P = vW * .46; vec2 gx = dFdx(vUv2), gy = dFdy(vUv2);
vec3 al = vec3(0.), nn = vec3(0.), t3 = vec3(.5, .5, .72); float rgh = 0., close = smoothstep(BUMPS * 1.6, BUMPS * 1.1, distance(vW, cameraPosition));   // read only the sides that this point faces, and bumps only where they can be seen
if (w3.x > 0.) { if (close > 0.) t3 = texture2D(tN, P.zy).xyz; al += texture2D(tA, P.zy).rgb * w3.x; rgh += t3.z * w3.x; t3 = t3 * 2. - 1.; nn += vec3(0., t3.y, t3.x) * w3.x; }
if (w3.y > 0.) { if (close > 0.) t3 = texture2D(tN, P.xz).xyz; al += texture2D(tA, P.xz).rgb * w3.y; rgh += t3.z * w3.y; t3 = t3 * 2. - 1.; nn += vec3(t3.x, 0., t3.y) * w3.y; }
if (w3.z > 0.) { if (close > 0.) t3 = texture2D(tN, P.xy).xyz; al += texture2D(tA, P.xy).rgb * w3.z; rgh += t3.z * w3.z; t3 = t3 * 2. - 1.; nn += vec3(t3.x, t3.y, 0.) * w3.z; }
float fine = dot(texture2D(tA, (w3.y > .5 ? P.xz : w3.x > .5 ? P.zy : P.xy) * 3.7).rgb, vec3(.6)); al *= .55 + 1.5 * fine;
rgh = mix(.72, rgh, close); vec3 N2 = normalize(N + nn * .95 * close); float cav = 1.;
if (vRow > .5) {
  vec2 u = vUv2; float v = u.y; if (vRow > 5.5 && vRow < 6.5) { float f = floor(v); u.x += fract(sin(f * 12.99 + 3.) * 437.5) * 8.; v = fract(v); } v = clamp(v, .02, .98);
  vec2 dx = vec2(gx.x, -gx.y) / 8., dy = vec2(gy.x, -gy.y) / 8.; float s = max(length(dx), length(dy)) * 1024.; if (s > 14.) { dx *= 14. / s; dy *= 14. / s; }
  vec3 c = textureGrad(tC, vec2(u.x / 8., (floor(vRow + .5) + 1. - v) / 8.), dx, dy).rgb; float k = smoothstep(26., 5., s);
  N2 = bend(N2, vUv2, c.xy * 2. - 1., 1.15 * k + .25); cav = mix(1., clamp(c.z * 1.9 + .08, .22, 1.12), .35 + .65 * k);
}
float a1 = nz(vW.xz * .045 + vW.y * .031).r, a2 = nz(vW.xy * .13 + vW.zz * .17).g, a3 = nz(vW.zy * .41 + vW.xx * .37).b;
al *= mix(vec3(.80, .84, .90), vec3(1.22, 1.08, .92), a1) * (.72 + .56 * a2);
float side = 1. - abs(N.y), st = nz(vec2((vW.x + vW.z) * .34, vW.y * .022)).g; al *= 1. - .62 * side * smoothstep(.50, .72, st) * smoothstep(-.2, 1.2, vW.y);   // rain streaks
float li = smoothstep(.60, .70, nz(vW.xz * .33 + vW.yy * .29).b) * (.4 + .6 * a2); al = mix(al, vec3(.36, .37, .29) * (.6 + fine), li * .55);                        // lichen
float damp = smoothstep(2.2, -.1, vW.y), ms = smoothstep(.40, .78, N2.y * .40 + a1 * .55 + (a3 - .5) * .7 + (1. - cav) * .35 + damp * .20 - uDry) * smoothstep(.05, .30, bk.x + .5 * bk.y) * mix(1., .45, (1. - smoothstep(.7, 1.5, abs(vW.x - pathAt(vW.z)))) * step(uPath.w, vW.z));
vec3 mo = mix(vec3(.030, .046, .008), vec3(.105, .125, .020), a3 * a3 + .25 * fine) * (.7 + fine); al = mix(al, mo, ms); cav *= mix(1., .82, ms);
al *= mix(.62, 1., cav); rgh = mix(clamp(rgh * .95 + .1, .5, 1.), 1., ms); rgh = mix(rgh, .42, damp * smoothstep(.75, 1., N.y) * smoothstep(.45, .62, a2) * (1. - ms));  // dew on level stone
if (uWater.w > 0. && vW.z > uWaterFrom.x && abs(vW.x) < uWaterFrom.y) { float soak = smoothstep(.20, .04, overWater(vW) + .10 * (a2 - .5)); if (uSpray.w > 0.) soak = max(soak, smoothstep(1.25, .55, length((vW - uSpray.xyz) / uSpray.w * vec3(1.15, .42, 1.)) + .5 * (a2 - .5)) * (1. - .75 * ms)); al *= 1. - .5 * soak; rgh = mix(rgh, .24, soak); }
if (uWet > 0.) { float rained = uWet * smoothstep(.03, .22, bk.x) * (.5 + .5 * smoothstep(-.3, .8, N.y)), pool = smoothstep(.93, .985, N.y) * smoothstep(.44, .60, a2 + .25 * (a3 - .5)); al *= 1. - (.30 + .22 * pool) * rained; rgh = mix(rgh, mix(.36, .10, pool), rained * (1. - .55 * ms)); N2 = normalize(mix(N2, N, pool * rained * .85)); }
#ifdef MUD // a wall of clay, smoothed by hand: calm colours, hardly any cracks
al = mix(al, vec3(.215, .205, .190) * (.80 + .22 * a1 + .16 * a2 + .10 * fine), .74); N2 = normalize(mix(N2, N, .55)); rgh = max(rgh, .85);
#endif
diffuseColor.rgb = al * uTint;`;
export const GROUND = /* glsl */`
// Two layers of dead leaves turned against each other, so that no pattern repeats, and moss. Reading pictures is what costs time here, so each one is read only where it shows.
vec3 N = normalize(vN); vec2 xz = vW.xz; float px = pathAt(xz.y), d = abs(xz.x - px); vec4 q = nz(xz * .031), q2 = nz(xz * .17);
vec2 u = xz * .52, r = mat2(.8, .6, -.6, .8) * xz * .41; float mx = smoothstep(.42, .58, q2.r), close = smoothstep(BUMPS, BUMPS * .68, distance(vW, cameraPosition)); // bumps cannot be seen from afar
vec3 A = vec3(0.), M = vec3(0.), An = vec3(.5, .5, 1.) * step(close, 0.), Mn = vec3(.5, .5, 1.), t;
if (mx < 1.) { A += texture2D(tA, u).rgb * (1. - mx); if (close > 0.) An += texture2D(tN, u).xyz * (1. - mx); }
if (mx > 0.) { A += texture2D(tA, r + .37).rgb * mx; if (close > 0.) { t = texture2D(tN, r + .37).xyz; An += vec3(mat2(.8, -.6, .6, .8) * (t.xy - .5) + .5, t.z) * mx; } }
float high = smoothstep(uHigh.x, uHigh.y, vW.y + 5. * (q.b - .5)), lw = smoothstep(.30, .62, q.r * .7 + q2.g * .35 + .16 * smoothstep(.6, 2.2, d) - .10) * (1. - high), h = dot(A, vec3(.5));
float trodden = 0.;
#ifdef YARD
  vec2 yu = (xz - uYard.xy) / uYard.z; vec4 yd = texture2D(tYard, clamp(yu, .002, .998)); yd.a *= step(abs(yu.x - .5), .498) * step(abs(yu.y - .5), .498); lw = max(lw, yd.a); // people walk here: no moss
#endif
if (lw < .86) { M = texture2D(tC, xz * .36).rgb; if (close > 0.) Mn = texture2D(tMn, xz * .36).xyz; }
lw = smoothstep(.30, .62, lw * .8 + h * .9 - .06) * (1. - high);
#ifdef YARD
  lw = max(lw, yd.a);
#endif
vec3 al = mix(M * mix(vec3(.95, .95, .8), vec3(1.02, .92, .56), high), A * mix(vec3(.75, .72, .70), vec3(1.05, .95, .85), q.g), lw); al *= .70 + .55 * q.b;
vec2 n = (mix(Mn.xy, An.xy, lw) * 2. - 1.) * close; vec3 N2 = normalize(N + vec3(n.x, 0., -n.y) * vec3(1.25, 0., 1.25)); float cav = mix(1., .55 + .75 * smoothstep(.02, .30, h), lw * .7), rgh = mix(Mn.z, An.z, lw); rgh = mix(rgh, .48, smoothstep(.5, .7, q2.b) * .55);
if (high > 0.) { float trod = high * smoothstep(1.05, .40, d + .55 * (q2.r - .5)); al = mix(al, mix(vec3(.105, .088, .066), vec3(.25, .22, .175), clamp(q2.b * .8 + h * .7 - .1, 0., 1.)), trod * .85); rgh = mix(rgh, .92, trod); }
vec2 sx = dFdx(r) * 2.1, sy = dFdy(r) * 2.1; float over = overWater(vW);
if (uWater.w > 0. && over < .40 && vW.z > uWaterFrom.x && abs(vW.x) < uWaterFrom.y) { // sand and fine gravel along the stream, dark where it is wet
  float bank = smoothstep(.27, .09, over + .22 * (q2.b - .5)), soak = smoothstep(.17, .03, over + .08 * (q2.r - .5));
  vec3 G = textureGrad(tMn, r * 2.1, sx, sy).xyz; float grain = clamp(q2.b * .5 + dot(textureGrad(tC, r * 2.1, sx, sy).rgb, vec3(.9)) * 1.1, 0., 1.); vec3 sand = mix(vec3(.075, .056, .036), vec3(.27, .22, .155), grain) * (.75 + .5 * q.g);
  al = mix(al, sand, bank); N2 = normalize(mix(N2, normalize(N + vec3(G.x - .5, 0., .5 - G.y) * 1.6), bank)); cav = mix(cav, .7 + .4 * grain, bank); rgh = mix(rgh, .9, bank); al *= 1. - .55 * soak; rgh = mix(rgh, uShore, soak); if (uShore > .3) { float under = smoothstep(.06, -.16, over); rgh = mix(rgh, .95, under); al *= 1. - .62 * under; } }
#ifdef YARD // trodden earth under the leaves of a yard. tYard: which way the broom went (red, green), how much still lies there (blue), how much of this is yard (alpha)
{ vec4 y = yd; al = mix(al, al * vec3(1.42, 1.02, .68), y.a); trodden = y.a * .75;
  float bare = y.a * smoothstep(.60, .30, y.b + .55 * (h - .30) + .30 * (q2.g - .5)), clean = bare * smoothstep(.35, .02, y.b); vec2 went = y.rg * 2. - 1.;
#ifdef SHADED
  went = vec2(0.);
#endif
  float strong = min(1., length(went) * 1.3);
  if (bare > 0.) {
    vec3 earth = mix(vec3(.105, .046, .019), vec3(.205, .104, .049), clamp(q.g * .55 + q2.r * .55 - .05, 0., 1.)) * (.72 + 1.5 * texture2D(tC, xz * 1.3).g); al = mix(al, earth, bare); cav = mix(cav, 1., bare); N2 = normalize(mix(N2, N, bare * .85)); rgh = mix(rgh, .86, bare);
    // the fine lines that a broom leaves, seen from near
    float seen = smoothstep(9., 2.5, distance(vW, cameraPosition)) * strong * clean; vec2 side = vec2(-went.y, went.x) / max(length(went), .05); float line = dot(xz, side), a = sin(line * 118. + 5. * q2.b) + .6 * sin(line * 211. + 9. * q2.r);
    al *= 1. + .085 * a * seen; N2 = normalize(N2 + vec3(side.x, 0., side.y) * cos(line * 118. + 5. * q2.b) * .22 * seen * close); rgh = mix(rgh, .62, clean * .6); trodden = max(trodden, bare);
  } }
#ifdef SHADED // red says how much stands over it here: under a field it is dark
  al *= 1. - .72 * yd.r;
#endif
#endif
if (uWet > 0.) { float pool = smoothstep(.56, .70, q.b * .55 + q2.r * .5) * smoothstep(.9, .99, N.y) * (1. - .55 * trodden); al *= 1. - (.30 + .25 * pool) * uWet; rgh = mix(rgh, mix(mix(.46, .66, trodden), mix(.14, .24, trodden), pool), uWet); N2 = normalize(mix(N2, N, pool * uWet * .8)); }
diffuseColor.rgb = al;`;
export const BARK = /* glsl */`
vec3 N = normalize(vN); vec2 u = vUv2 * uTile; vec3 al = texture2D(tA, u).rgb, N2 = N; float close = smoothstep(BUMPS * 1.4, BUMPS, distance(vW, cameraPosition));
if (close > 0.) N2 = bend(N, u, texture2D(tN, u).xy * 2. - 1., close);
float cav = mix(.55, 1.1, smoothstep(.02, .35, dot(al, vec3(.4)))) * mix(.22, 1., vKv), rgh = .88; // vKv: open sky, less of it inside a crown
#ifdef STRAW // old thatch: the picture only gives its light and dark
al = mix(vec3(.105, .068, .033), vec3(.330, .225, .108), clamp(dot(al, vec3(1.5)) * .9 + .55 * (nz(vUv2 * vec2(9., .5)).g - .4), 0., 1.));
#endif
float a1 = nz(vW.xz * .21 + vW.y * .05).r, a3 = nz(vec2(vW.x + vW.z, vW.y) * .33).b; al *= (.75 + .5 * a1) * uTint; float ms = smoothstep(.45, .8, .42 * smoothstep(5., 0., vB0y) + N.y * .35 + a1 * .45 + (a3 - .5) * .6 - .06 - uDry);
al = mix(al, mix(vec3(.030, .046, .008), vec3(.10, .12, .022), a3), ms * .85); al *= 1. - .32 * uWet; rgh = mix(rgh, .52, uWet); diffuseColor.rgb = al;`;
export const POST_VS = /* glsl */`varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
// Every picture is stored at full size but drawn into part of it (s.xy = part used, s.zw = last safe point),
// so sharpness can change from one frame to the next without rebuilding anything.
export const TX = /* glsl */`vec4 tx(sampler2D t, vec2 u, vec4 s) { return texture2D(t, min(u * s.xy, s.zw)); }
`;
// morning mist, lit by sun shafts and by the lamp
export const MIST = /* glsl */`
#include <packing>
varying vec2 vU; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam; uniform float uSeed, uThick; uniform vec3 uAmb; uniform vec4 sS;
` + TX + LIB + /* glsl */`
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  float z = tx(tDepth, vU, sS).r; vec4 w = uInv * vec4(vec3(vU, z) * 2. - 1., 1.); vec3 ray = w.xyz / w.w - uCam; float far = min(length(ray), 58.); vec3 d = normalize(ray); float T = 1.; vec3 S = vec3(0.);
  float c = dot(d, uSunD), g = .66, hg = (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .0796, ph = min(hg, .62) * .8 + .03, j = ign(gl_FragCoord.xy + uSeed), t0 = 0.; const float N = float(STEPS);
  vec3 bow = vec3(0.); if (uSpray.w > 0.) { // a rainbow stands 42 degrees around the point opposite the sun, wherever there is spray in the sunlight
    float a = degrees(acos(clamp(-c, -1., 1.))); vec3 k = (a - vec3(42.7, 41.4, 40.1)) / vec3(1., .95, 1.05); bow = exp(-k * k); }
  for (int i = 0; i < STEPS; i++) {
    float a = (float(i) + 1.) / N, t1 = far * a * (.35 + .65 * a), dt = t1 - t0; vec3 p = uCam + d * mix(t0, t1, j); t0 = t1;
    vec4 q = nz(p.xz * .021 + uLit.z * vec2(.0022, .0011) + p.y * .012), q2 = nz(p.xz * .083 - uLit.z * vec2(.004, .001) + p.y * .05); float gh = max(0., p.y + .2);
    float den = uAir + .012 * smoothstep(uHaze.z, uHaze.w, length(p.xz - uHaze.xy)) + .050 * exp(-gh / 1.15) * smoothstep(.25, .8, q.r * .75 + q2.g * .4) + .026 * exp(-gh / 5.) * (q.g * 1.5); den *= 1. - uClearing.w * exp(-dot(p.xz - uClearing.xy, p.xz - uClearing.xy) / uClearing.z); den += uThick;
    float sun = sunHard(p); vec3 Li = uSunC * sun * ph * .60 + uAmb * mix(.45, 1., smoothstep(0., 7., gh)) * .080;
    if (uSpray.w > 0.) { // white against the light and with it, because drops throw light back
      vec3 o = (p - uSpray.xyz) / uSpray.w; o.y *= o.y > 0. ? .8 : 2.2; float drops = .052 * exp(-dot(o, o) * 2.6) * (.35 + 1.3 * q2.r);
      Li = (Li * den + (uSunC * sun * (.016 + ph * .1 + bow * .062) + uAmb * .10) * drops) / (den + drops); den += drops; }
    if (lampReaches(p)) { // lamp glow, only once it burns
      float po; vec4 b = bakeAt(p.xz, po); vec3 L = uLampP - p; float l2 = dot(L, L), up = (p.y - uLampP.y) / max(.6, length(L.xz)), vis = b.z * smoothstep(uLampLid.x, uLampLid.y, up) * step(uLampEnd, p.z);
      if (abs(p.x) < uRoom.x && p.z > uRoom.y && p.z < uRoom.z) vis = p.y < uRoom.w ? 1. : 0.; vis = mix(vis, 1., uRoams); Li += LAMPC * uLit.x * .062 * uLampLid.z * vis / (l2 + .35) + LAMPC * uLit.y * po * .020 * exp(-abs(p.y - 1.) * 1.1);
    }
    if (uLamps.w > 0.) Li += LAMPC * lampGlow(p) * .026;
    float e = exp(-den * dt); S += T * Li * (1. - e) * 5.0; T *= e;
  }
  gl_FragColor = vec4(S, T);
}`;
export const BLUR = /* glsl */`
varying vec2 vU; uniform sampler2D tIn, tDepth; uniform vec2 uDir, uNF; uniform vec4 sI, sS; float lin(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
` + TX + /* glsl */`
void main() { float z = lin(tx(tDepth, vU, sS).r); vec4 s = vec4(0.); float w = 0.; for (int i = -3; i <= 3; i++) { vec2 u = max(vU + uDir * float(i), 0.); float k = exp(-float(i * i) * .16) * exp(-abs(lin(tx(tDepth, u, sS).r) - z) / (.04 * z + .05)); s += tx(tIn, u, sI) * k; w += k; } gl_FragColor = s / w; }`;
// glow: first the bright, misted picture at half size, then smaller and smaller, then back up
export const BRIGHT = /* glsl */`
varying vec2 vU; uniform sampler2D tScene, tMist; uniform vec2 uPx; uniform vec4 sS, sM;
` + TX + /* glsl */`
void main() { vec4 m = tx(tMist, vU, sM); vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec3 c = min(tx(tScene, vU + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx, sS).rgb * m.a + m.rgb, vec3(30.)); float k = 1. / (1. + max(c.r, max(c.g, c.b))); s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.); }`;
export const DOWN = /* glsl */`
varying vec2 vU; uniform sampler2D tIn; uniform vec2 uPx; uniform vec4 sI;
` + TX + /* glsl */`
void main() { vec3 s = tx(tIn, vU, sI).rgb * 4.; for (int i = 0; i < 4; i++) s += tx(tIn, vU + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx, sI).rgb * 3.; gl_FragColor = vec4(s / 16., 1.); }`;
export const UP = /* glsl */`
varying vec2 vU; uniform sampler2D tIn, tAdd; uniform vec2 uPx; uniform vec4 sI, sA;
` + TX + /* glsl */`
void main() { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) s += tx(tIn, vU + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx, sI).rgb; gl_FragColor = vec4(tx(tAdd, vU, sA).rgb + s * .25 * 1.15, 1.); }`;
// scene + mist + glow, then film-like colour
export const FINAL = /* glsl */`
varying vec2 vU; uniform sampler2D tIn, tMist, tDepth, tBloom; uniform vec2 uPx, uMx, uNF; uniform vec4 sS, sM, sB; uniform float uFade, uExp, uWarm, uColour, uListen; float lin(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
vec3 aces(vec3 v) { v = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * v; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .432951) + .238081; return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b), 0., 1.); }
` + TX + /* glsl */`
void main() {
  vec2 c = vU - .5; float z = lin(tx(tDepth, vU, sS).r); vec4 f; 
  if (fwidth(z) < .035 * z) f = tx(tMist, vU, sM); else { f = vec4(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec2 u = vU + (vec2(i & 1, i >> 1) - .5) * uMx; float k = 1. / (.02 + abs(lin(tx(tDepth, u, sS).r) - z) / z); f += tx(tMist, u, sM) * k; w += k; } f /= w; } // at edges, take mist from the right side
  vec3 m = tx(tIn, vU, sS).rgb, n = tx(tIn, vU + vec2(uPx.x, 0.), sS).rgb + tx(tIn, vU - vec2(uPx.x, 0.), sS).rgb + tx(tIn, vU + vec2(0., uPx.y), sS).rgb + tx(tIn, vU - vec2(0., uPx.y), sS).rgb;
  if (uListen > 0.) f = mix(f, vec4(0., 0., 0., 1.), uListen * smoothstep(1.5, 5., max(m.r, max(m.g, m.b)) - min(m.r, min(m.g, m.b)))); // the mist does not lie on what he hears
  vec3 x = min(m + clamp(m - n * .25, -m * .5, m * .5) * .35, vec3(60.)) * f.a + f.rgb; x = mix(x, tx(tBloom, vU, sB).rgb * .2, .085); x *= uExp * (1. - .85 * dot(c, c)); float heard = smoothstep(.10, .34, max(x.r, max(x.g, x.b)) - min(x.r, min(x.g, x.b))); x = aces(x);
  float l = dot(x, vec3(.3, .6, .1)); x = mix(vec3(l), x, uListen > 0. ? mix(uColour, 1.35 * heard, uListen) : uColour); /* while he listens only what he hears keeps its colour */ x += (1. - l) * (1. - l) * mix(vec3(-.0010, .0004, .0020), vec3(.0008, .0002, -.0006), uWarm); x = pow(max(x, 0.), vec3(1. / 2.2)); x = mix(x, x * x * (3. - 2. * x), .22); gl_FragColor = vec4(x * uFade, dot(x, vec3(.299, .587, .114))); }`;
// smooth jagged edges
export const EDGES = /* glsl */`
varying vec2 vU; uniform sampler2D tIn; uniform vec2 uPx; uniform vec4 sI;
` + TX + /* glsl */`
#define G(o) tx(tIn, vU + (o), sI)
void main() { vec4 M = G(vec2(0.)); float a = G(vec2(-1., -1.) * uPx).a, b = G(vec2(1., -1.) * uPx).a, c = G(vec2(-1., 1.) * uPx).a, d = G(vec2(1., 1.) * uPx).a, lo = min(M.a, min(min(a, b), min(c, d))), hi = max(M.a, max(max(a, b), max(c, d))); vec3 x = M.rgb;
  // only one bright corner and all else dark: that is not an edge but a lone dot, a star or a firefly, which must stay round
  float top = max(max(a, b), max(c, d)), few = lo + .16 * (hi - lo); bool dot1 = M.a < lo + .35 * (hi - lo) && (a + b + c + d - top) / 3. < few;
  if (hi - lo > .03 && !dot1) { vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float r = max((a + b + c + d) * .03125, .0078); g = clamp(g / (min(abs(g.x), abs(g.y)) + r), -8., 8.) * uPx; vec4 A = .5 * (G(-g / 6.) + G(g / 6.)), B = A * .5 + .25 * (G(-g * .5) + G(g * .5)); x = (B.a < lo || B.a > hi) ? A.rgb : B.rgb; }
  gl_FragColor = vec4(x, dot(x, vec3(.299, .587, .114))); }`;
// Enlarge the picture to the real size of the screen, keep fine detail crisp, add a little film grain
// and, while uPaint is above 0, the change between paint and real: 1 is all painted (tPaper), 0 is all real.
// It opens from the centre like ink in water. At the front the real picture is still a painting itself: flat colours and ink lines on cloth.
// uDrops: water on the eye, 1 just splashed, 0 dry again. Every drop bends the picture like a small lens, then shrinks away.
export const SCREEN = /* glsl */`
uniform sampler2D tPaper, uNoise; uniform float uPaint, uWide, uCrisp, uDrops;
varying vec2 vU; uniform sampler2D tIn; uniform vec2 uPx; uniform vec4 sI; uniform float uT; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
` + TX + /* glsl */`
#define AT(u) tx(tIn, max(u, 0.), sI)
vec3 drops(vec2 u) { // how far to look aside, and how bright the rim is
  vec3 o = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float n = i == 0 ? 4.5 : i == 1 ? 9. : 17.; vec2 g = u * vec2(uWide, 1.) * n + float(i) * 3.7; g.y += (1. - uDrops) * (i == 0 ? .9 : .3); vec2 cell = floor(g), f = fract(g) - .5;
    vec3 dice = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5);
    float left = uDrops * 1.25 - dice.z * (i == 0 ? 1.45 : 1.1); if (left <= 0.) continue;
    vec2 q = f - (dice.xy - .5) * .5; q.y *= .82; q.x *= 1. + .25 * sin(q.y * 9. + dice.x * 6.); float r = .24 * min(1., left * 2.2) * (.55 + .45 * dice.x), d = length(q) / r;
    if (d < 1.) { o.xy -= q / n * vec2(1. / uWide, 1.) * 2.6 * smoothstep(1., .75, d); o.z += .16 * smoothstep(.72, .95, d) * smoothstep(1., .95, d) * (q.y < 0. ? 1. : -.7) + .5 * smoothstep(.16, .05, length(q / r - vec2(-.35, .42))); }
  }
  return o;
}
void main() {
  vec2 at = vU; float rim = 0.; if (uDrops > 0.) { vec3 o = drops(vU); at = clamp(at + o.xy, 0., 1.); rim = o.z; }
#ifdef SLOW // three reads: the point itself and two slanted neighbours, sharpened a little
  vec4 M = AT(at), N = AT(at + uPx * vec2(.9, .45)), W = AT(at - uPx * vec2(.9, .45)); float lo = min(N.a, W.a), hi = max(N.a, W.a); vec3 x = clamp(M.rgb + clamp(M.rgb - (N.rgb + W.rgb) * .5, -.05, .05) * uCrisp * 5., 0., 1.);
#else
  // Catmull-Rom: a smooth curve through the neighbouring dots, instead of the plain blur of ordinary enlarging. Five reads: the middle and four around it.
  vec2 p = at / uPx, i = floor(p - .5) + .5, f = p - i, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), c = f * (.5 + f * (2. - 1.5 * f)), d = f * f * (-.5 + .5 * f), m = b + c;
  vec2 A = (i - 1.) * uPx, M = (i + c / m) * uPx, D = (i + 2.) * uPx; float n = m.x * a.y, w = a.x * m.y, o = m.x * m.y, e = d.x * m.y, s = m.x * d.y;
  vec4 N = AT(vec2(M.x, A.y)), W = AT(vec2(A.x, M.y)), E = AT(vec2(D.x, M.y)), S = AT(vec2(M.x, D.y));
  vec3 x = max((N.rgb * n + W.rgb * w + AT(M).rgb * o + E.rgb * e + S.rgb * s) / (n + w + o + e + s), 0.);
  // sharpen with the same four, where there is room between the darkest and the brightest, so that nothing gets a halo
  vec3 dark = min(x, min(min(N.rgb, W.rgb), min(E.rgb, S.rgb))), pale = max(x, max(max(N.rgb, W.rgb), max(E.rgb, S.rgb))), k = sqrt(clamp(min(dark, 1. - pale) / max(pale, 1e-3), 0., 1.)) * -uCrisp;
  x = clamp((x + (N.rgb + W.rgb + E.rgb + S.rgb) * k) / (1. + 4. * k), 0., 1.); float lo = min(min(N.a, W.a), min(E.a, S.a)), hi = max(max(N.a, W.a), max(E.a, S.a));
#endif
  if (uPaint > 0.) {
    vec2 q = (vU - .5) * vec2(uWide, 1.); float far = length(q) / length(vec2(uWide, 1.) * .5);
    float blot = texture2D(uNoise, q * .55 + .3).r * .62 + texture2D(uNoise, q * 2.3).g * .26 + texture2D(uNoise, q * 9.).b * .12;
    float k = (1. - uPaint) * 2.05 - far * .85 - blot * .80, weave = texture2D(uNoise, vU * vec2(uWide, 1.) * 14.).a;  // below 0 still the scroll, then painted, above .4 real
    float l = dot(x, vec3(.3, .6, .1)), steps = (floor(l * 5.) + smoothstep(.35, .65, fract(l * 5.))) / 5., line = smoothstep(.07, .26, hi - lo);
    vec3 pigment = mix(vec3(l), x, .75) * (steps + .06) / (l + .06); // few shades, but the colours stay as they are
    vec3 painted = mix((pigment * .86 + .10) * vec3(1.06, .97, .80) * (.90 + .20 * weave), vec3(.13, .08, .05), line * .60);
    x = mix(painted, x, smoothstep(.10, .40, k)); x = mix(texture2D(tPaper, vU).rgb, x, smoothstep(-.012, .012, k)); x *= 1. - .75 * exp(-k * k * 2600.);
  }
  x = clamp(x + rim * .5, 0., 1.);
  gl_FragColor = vec4(x + (h(gl_FragCoord.xy + fract(uT) * 91.) - .5) * .024, 1.); }`;
