// The days at the ashram, scenes B and C of chapter 2: he bows, the parrot speaks first, he is handed a broom, and he sweeps; then
// the first day of work: the cow, the water, the cooking. The work itself is in ashram.work.js; here is what happens, and who says what.
//   parts, in this order:  arrive  greet  offer  sweep  |  cow  carry  yoke  |  cook  meal  |  free
//   "?scene=ashram&at=cow" begins there. `broom`: only the yard and the broom, without the story
import * as THREE from 'three';
import * as W from './ashram.world.js';
import { clamp, smooth, lerp } from '../world.js';
import { dress, toGeometry } from '../engine/materials.js';
import { createDirector } from '../director.js';
import { createTouch, WORKING_HAND } from '../hands.js';
import { createPerson } from '../people.js';
import { unloadModel } from '../models.js';
import { loadShape } from '../models.js';
import { createParrot } from '../creatures.js';
import { createFriends, FRIEND_MODELS, FRIEND_SOUNDS } from './ashram.friends.js';
import { createWork, WORK_MODELS, WORK_SOUNDS } from './ashram.work.js';
import { createWind, LEAVES, FIREFLIES } from '../wind.js';
import { createHelp } from '../help.js';
import { createCallers } from '../callers.js';
import { createSounds } from './ashram.sounds.js';
import { createTale } from './ashram.tale.js';
import { createCurse, CURSE_MODELS, CURSE_SOUNDS, CURSE_LINES } from './ashram.curse.js';
import { createHearing, HEARING_SOUNDS, HEARING_LINES } from './ashram.hearing.js';
import { createWood, CLEANS } from './ashram.wood.js';
import { createNights, NIGHT_SOUNDS, NIGHT_MODELS } from './ashram.nights.js';
import { createDawn, DAWN_SOUNDS } from './ashram.dawn.js';
import { voicesOf } from '../story.js';
import { LINES } from '../lines.js';

const MUTTERS = { arrive: '2c20', wall: '2c21', cow: '2c22', carry: '2c23', yoke: '2c24', river: '2c25', jar: '2c26' }; // what he mutters when he does not know how to go on
export const DAY_SOUNDS = [...new Set(['broom', 'rustle', 'stick', 'koel', 'robin', 'bulbul', 'monkey', 'wings', 'squawk', 'chew', 'gust', 'flute_ashram', ...WORK_SOUNDS, ...FRIEND_SOUNDS, ...CURSE_SOUNDS, ...HEARING_SOUNDS, ...voicesOf([...CURSE_LINES, ...HEARING_LINES, ...Object.values(MUTTERS), '2b01', '2b02', '2b03', '2b04', '2b05', '2c01', '2c02', '2c03', '2c04', '2c05', '2c14', '2c15', '2c16', '2c17', '2c18', '2c19']), ...NIGHT_SOUNDS, ...DAWN_SOUNDS])];
const PARROT = { parrot_sit: { turn: .65, foot: [-.045, .162, .050], size: 1.2, bright: 1, metal: 0 }, parrot_fly: { turn: -Math.PI / 2, foot: [.02, .10, 0], size: 1.2, bright: 1, metal: 0 } };
export const DAY_MODELS = [WORKING_HAND, 'disciple', 'sage_lead', ...Object.keys(PARROT), ...WORK_MODELS, ...FRIEND_MODELS, ...CURSE_MODELS, ...NIGHT_MODELS, 'bow_hand', 'draw_hand'];
export const SAGE = {
  name: 'sage_lead', tall: 1.75, feet: { walk: 1.165 }, bright: .86, loose: { much: .62, palms: .62 }, cloth: [{ low: .26, high: 1.05, from: -.27, to: .27 }],
  hand: {
    wrist: [-.427, .920, .078], along: [-.399, -.804, .441], out: [.266, .359, .895],
    fingers: [[[.104, -.033, .003], [.176, -.033, .024]], [[.104, -.009, -.004], [.200, -.003, .006]], [[.104, .018, -.010], [.200, .026, -.013]], [[.104, .041, -.016], [.178, .057, -.016]]],
    thumb: [[.060, .046, -.002], [.102, .092, .022], [.112, .026, .040]],
  },
  lids: { at: [[-.030, 1.541, .135], [.034, 1.541, .135]], wide: .0175, high: .0075 },
};
export const NANDAN = { name: 'disciple', tall: 1.7, feet: { walk: 1.24, carry: .17 }, loose: { much: .62, palms: .50 }, cloth: [{ low: .31, high: .95, from: -.27, to: .27 }, { low: .88, high: 1.40, from: .02, to: .20 }], lids: { at: [[-.034, 1.5735, .083], [.031, 1.5735, .083]], wide: .0185, high: .0085 } };
const WORKS = [[5.75, 1.15], [-8.7, 5.0], [7.3, 7.1]]; // where he has something to do: the kitchen, the cow's corner, a seat by the way in
const AHEAD = 1.58;                       // metres in front of his feet, where the broom touches the ground
const WIDE = .82, NEAR = -.32, FAR = .36; // how far the broom can be led to the sides, back and forward
const LEADS = 1.75;                       // metres that the broom goes for one radian of dragging
const STROKES = 1.9;                      // seconds that the sage's two strokes take
const TAKES = .95, DEEP = .62;             // seconds until he has it in his hands; metres he bends down when it lies on the ground
const LIES = [1.15, 6.6, 1.1];            // where the broom waits: x, z, turn
const APART = .25, UPRIGHT = 1.20;         // metres between his hands while he sweeps; how far from its tip he holds it while he carries it
const ARMS = [{ elbow: [1, .6, 0], lean: .26, honest: true }, { elbow: [1, .15, 0], lean: .50, honest: true }]; // his elbows stick out to the sides, and he bends forward to it
const PERCH = [W.ALTAR[0] + .50, .54, W.ALTAR[1] + .50]; // the corner of the altar: x, height above the ground, z
const CORNER = [PERCH[0], W.groundH(PERCH[0], PERCH[2]) + PERCH[1], PERCH[2]];
const NOT_THERE = Math.PI * .22;          // nobody may lead his eyes to the banyan: so far beside it is close enough
const ARRIVES = [W.SEAT[0] - .62, W.SEAT[1] + .13, W.SEAT[2] - .66]; // the parrot's place on the mango bough when Dhruva arrives
const HUT = W.HUTS[0], DOOR = W.doorOf(HUT), from = (a, d) => [HUT[0] + Math.cos(a) * d, HUT[1] - Math.sin(a) * d], WALL = W.WALL * HUT[2];
const LEANS = DOOR - .80;                 // where the broom leans on the hut's wall
const ENOUGH = 30;                        // square metres after which he may stop. He need not
const SOON = 12;                          // square metres after which Nandan goes to the wall, so that he is there in time to call
const CALLS = [1.15, -9.35], BY_WALL = [2.15, -7.9]; // where he stands and calls; where Dhruva stands when he leans the broom on the wall
const WHERE = { // "Where was I?", in his own words; where he has something to mutter it is that
  greet: 'The old sage went to fetch something. I still have not said what I came to say.',
  offer: 'The old sage is holding out a broom. I think it is meant for me.',
  given: 'I have a broom in my hands. I am not sure how that happened.',
  sweep: 'I am sweeping the yard.',
  milks: 'I am milking the cow. Left, right, evenly.',
  cook: 'I am cooking. When it hisses, I stir.',
  meal: 'They are eating what I cooked. Nobody has said anything yet.',
  left: 'Supper is over, and there is some left in the pot.',
  free: 'Nobody needs me just now. The yard could do with a sweep.',
};
const OFFERS = 4;                         // metres from the wall where he may put the broom away
// Where the parrot sits when wind and words have not shown the way: above the place itself if he is a friend, else somewhere high up
const roofAt = (hut, a, r) => [hut[0] + Math.cos(a) * r, W.roofY(hut, r) + .07, hut[1] - Math.sin(a) * r], g = W.groundH(...W.COW);
const topOf = ([x, z, s]) => [x, W.groundH(x, z) - .05 + 4.26 * s, z]; // the very tip, against the light
const BRANCHES = [[[-10.9, g + 2.9, 9.6], [-10.3, g + 3.25, 6.9]], [[-8.3, g + 1.1, -15.7], [-3.6, g + 1.75, -16.4]]]; // by the cow, and at the river
export const RIM = [W.JAR[0], W.groundH(...W.JAR) + .575, W.JAR[1] + .20]; // on the edge of the big water jar
const PERCHES = [
  { at: W.ALTAR, low: CORNER, high: topOf(HUT) },
  { at: [2.3, -8.8], low: roofAt(HUT, LEANS, 2.80), high: topOf(HUT) },
  { at: W.COW, low: [-10.6, W.groundH(-10.6, 7.9) + 1.06, 7.9], high: W.onPerch(...BRANCHES[0]) },
  { at: W.JAR, low: RIM, high: topOf(W.HUTS[1]) },
  { at: W.LANDING, low: [-3.7, W.groundH(-3.7, -17.6) + .59, -17.6], high: W.onPerch(...BRANCHES[1]) },
];
const SUN_COMES = [3, 34];                // square metres: from the first on the rain gets thinner, at the second the sun is out

const BY_DAY = { night: 0, dawn: 0, rain: null };
const SKY = { clear: null, dusk: 0, ...BY_DAY, cut: false }; // clear and rain: null, the sweeping decides
export async function createDay(ctx, { root, tex, sweeping, stands, blocks }) {
  const { engine, player, things, sound, say, hud, input, phone, calm } = ctx, { camera } = engine, eye = camera.position;
  const director = createDirector({ say }), { later, speak } = director, ground = W.groundH;

  // ---------- the broom ----------
  const part = (shape, material, order) => { const mesh = new THREE.InstancedMesh(toGeometry(shape), material, 1); mesh.frustumCulled = false; mesh.renderOrder = order; root.add(mesh); return mesh; };
  const pieces = [
    part(W.makeHandle(), dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [1.9, 1.45, 1.0], dry: 1 }), 2),
    part(W.makeBrush(), dress(engine, 'leaf', { map: tex.grass, loose: true, straw: true }), 3),
  ];
  const touch = await createTouch(engine, root);
  const tip = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), front = new THREE.Vector3(), grip = new THREE.Vector3(), spot = new THREE.Vector3(), last = new THREE.Vector3(), out = new THREE.Vector3(), along = new THREE.Vector3(), basis = new THREE.Matrix4(), right = new THREE.Vector3();
  const shown = yes => { for (const mesh of pieces) mesh.visible = yes; };
  // stands the broom on `tip`, its handle towards `grip`
  function hold() {
    up.subVectors(grip, tip).normalize();
    side.copy(right).addScaledVector(up, -right.dot(up)).normalize();
    front.crossVectors(side, up);
    basis.makeBasis(side, up, front).setPosition(tip);
    for (const mesh of pieces) { mesh.setMatrixAt(0, basis); mesh.instanceMatrix.needsUpdate = true; }
  }
  // a hand closes around the handle, so far from the tip
  function clasp(hand, far, way) {
    spot.copy(tip).addScaledVector(up, far);
    along.copy(right).multiplyScalar(-way * .75); along.x -= Math.sin(player.yaw); along.z -= Math.cos(player.yaw); // fingers point inwards and ahead, so that the wrist stays easy
    along.addScaledVector(up, -along.dot(up)).normalize();
    out.crossVectors(along, up).multiplyScalar(way);
    if (out.dot(front) < 0 && out.y < 0) out.negate();
    const goes = s.takes < 1 ? smooth(.60, .25, s.takes) : 0; // on its way there his hand is held as if to greet somebody
    if (goes) { side.copy(right).multiplyScalar(.8 * way); side.y += .6; out.lerp(side, goes).normalize(); along.lerp(side.subVectors(spot, eye).normalize(), goes).normalize(); }
    hand.reach(spot.x + out.x * .014, spot.y + out.y * .014, spot.z + out.z * .014, out.toArray(), along.toArray(), 2.7, .84, ARMS[way > 0 ? 0 : 1]);
  }

  // ---------- the others ----------
  const [nandan, sage, ...birds] = await Promise.all([createPerson(engine, NANDAN), createPerson(engine, SAGE), ...Object.entries(PARROT).map(([name, how]) => loadShape(name, how))]), body = [0, 0, .42], other = [0, 0, .42];
  const parrot = createParrot(engine, { sit: birds[0], fly: birds[1], sound });
  root.add(nandan.group, sage.group, parrot.group);
  blocks.push(body, other); // nobody walks through them
  const work = await createWork(ctx, { root, tex, touch, blocks, done: name => finished(name) });
  const friends = await createFriends(ctx, { root, tex, touch, parrot, director, blocks, work, day: { get part() { return s.part; }, get second() { return !!tale(); }, get sweeps() { return s.sweeps; }, get swings() { return clamp(s.x / .56, -1, 1); }, get held() { return !!s.leaning || s.calling > 0 || (s.enough && s.called < 0 && s.part === 'sweep'); }, get broom() { return things.working === sweep && s.down > .5; }, ends() { if (s.part === 'left' && !s.over) { s.over = true; ctx.wipe(() => dayTwo()); } } } });
  for (const b of BRANCHES) { const mesh = part(W.makePerch(...b), dress(engine, 'bark', { a: tex.bark0, n: tex.bark0_n, tile: [1, 1], tint: [1.4, 1.3, 1.1], dry: 1 }), 2); mesh.setMatrixAt(0, basis.identity()); }
  const winds = {
    floorAt: W.floorAt, solid: [...W.HUTS.map(([x, z, s]) => [x, z, W.WALL * s]), [...W.BANYAN, 1.7]],
    over(x, z) { for (const h of W.HUTS) { const r = Math.hypot(x - h[0], z - h[1]); if (r < W.EAVES * h[2] + .3) return W.roofY(h, r) + .7; } return -99; },
  }, wind = createWind(ctx, root, LEAVES, winds), flies = createWind(ctx, root, FIREFLIES, winds);
  const dark = () => sky.dusk > .5 || sky.night > .5;
  const help = createHelp(ctx, { wind, night: flies, dark, mutter: () => mutters(), ahead: () => { if (!dark()) parrotHelps(); } }); // at night he sleeps
  // Whoever has not been seen yet calls, but only on the first day, when they are new here (src/callers.js).
  const newHere = () => !tale() && ['sweep', 'cow', 'carry', 'yoke', 'free', 'left'].includes(s.part);
  const callers = createCallers(ctx, root, { floorAt: W.floorAt, solid: winds.solid, quiet: () => director.quiet && !director.expecting && !friends.shows && s.calling <= 0 && !busy() && !parrot.flying && !friends.monkey.busy && !friends.elephant.spraying });
  callers.add({ sound: 'squawk', at: () => parrot.at, up: .15, tall: .32, leaves: false, left: () => false, here: () => newHere() && !parrot.flying, keeps: () => newHere() && s.part === 'left' && !friends.tame, shows: () => parrot.chatter(1.2) });
  callers.add({ sound: 'monkey', at: () => friends.monkey.at, up: .25, tall: .55, here: () => newHere() && ['away', 'watches', 'rests'].includes(friends.state.monkey), keeps: () => newHere() && friends.state.monkey === 'watches', shows: () => friends.monkey.jigs(1.4) });
  callers.add({ sound: 'trumpet', loud: 1.35, at: () => friends.elephant.at, up: .7, tall: 1.2, leaves: false, here: () => newHere() && ['edge', 'plays', 'watches'].includes(friends.state.elephant), keeps: () => newHere() && friends.state.elephant === 'watches', shows: () => friends.plays() });
  callers.add({ sound: 'moo', loud: .9, at: () => work.cow.at, up: 1.0, tall: 1.5, leaves: false, here: () => newHere() && s.part === 'cow' && !s.asking, shows: () => work.cow.does('toss') });
  const busy = () => !!things.working || !!tale()?.busy || player.still || !!s.leaning || (s.part === 'cow' && s.shown >= 0) || s.shows >= 0; // the last two: Nandan or the sage shows him something
  const wood = createWood(sage, { engine, material: { shape: toGeometry(W.makeLogs()), bark: dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, .9], tint: [1.05, .90, .72], dry: 1 }) }, root, blocks, sound });
  const oldRoot = part(W.makeRoot(), dress(engine, 'bark', { a: tex.bark1, n: tex.bark1_n, tile: [1, 1], tint: [.95, .92, .80], dry: .25 }), 2);
  oldRoot.setMatrixAt(0, basis.identity().setPosition(W.ROOT[0], 0, W.ROOT[1])); // only a root, on the first day
  blocks.push([...W.ROOT, .75]);
  const curse = await createCurse(ctx, { root, tex, nandan, sage, parrot, work, friends, wood, sweeping, director, blocks, touch, tip, RIM, sky: SKY, state: () => s, sweeps: () => things.working === sweep && s.down > .5, say: id => director.sayNow(id), speaks: (...a) => speaks(...a), put: (...a) => put(...a), stand: (...a) => stand(...a), looksAt: (...a) => looksAt(...a), takesBroom: () => { s.has = true; s.takes = 1; s.leans = false; s.down = 0; s.first = true; shown(true); }, laysBroom: () => { s.has = false; rests(LEANS); touch.hide(); }, next: () => dayThree(), showsRoot: yes => { oldRoot.visible = yes; } });
  const heard = createSounds(ctx, root, { nandan, sage, parrot, work, friends }), { ears } = heard;
  // What an arrow meets: the ground, the river, and what the kitchen has. Everything else is in `stands`, as exactly as one sees it. Never use `blocks` for this:
  // they only say where nobody can walk, and arrows once hung in the air above the altar, which is not as high as a man.
  const POTS = [[...W.JAR, .30, .44], [...W.HEARTH, .24, .40]].map(([x, z, r, high]) => [x, z, r * r, ground(x, z) + high]);
  const solid = (x, y, z) => { if (W.across(x, z) < 1 && y < W.waterY(x)) return 'water'; if (y < W.floorAt(x, z)) return 'ground'; for (const [px, pz, rr, top] of POTS) if (y < top && (x - px) ** 2 + (z - pz) ** 2 < rr) return 'stone'; for (const [cx, cz, r] of work.herself) if (y > .42 && y < 1.15 && (x - cx) ** 2 + (z - cz) ** 2 < r * r * .5) return 'beast'; return null; };
  const hearing = await createHearing(ctx, { root, nandan, sage, friends, wood, ears, director, solid, stands, say: id => director.sayNow(id), speaks: (...a) => speaks(...a), put: (...a) => put(...a), stand: (...a) => stand(...a), looksAt: (...a) => looksAt(...a), learns: () => { s.ears = true; hud.setVoice('Listen'); }, next: () => afterThat() });
  const shared = { root, tex, nandan, sage, grumpy: curse.grumpy, parrot, bow: hearing.bow, ears, director, blocks, sky: SKY, seat: ARRIVES, say: id => director.sayNow(id), speaks: (...a) => speaks(...a), put: (...a) => put(...a), stand: (...a) => stand(...a), hides: () => { freeDays(); wood.arrange(5, false); s.part = 'night'; s.nandan = 'night'; s.ears = true; }, takesBroom: () => { s.has = true; s.takes = 1; s.leans = false; s.down = 0; s.first = true; shown(true); }, givesBroom: who => { s.has = false; s.keeper = who; touch.hide(); } };
  const nights = await createNights(ctx, { ...shared, shown: () => help.step === 4, night: k => theNight(k), next: () => theDawn() }), dawn = await createDawn(ctx, { ...shared, nights });
  const tale = () => curse.runs ? curse : hearing.runs ? hearing : nights.runs ? nights : dawn.runs ? dawn : null; // the second or the third day, the nights, the last morning
  const near = who => Math.hypot(who.at.x - player.x, who.at.z - player.z), put = (who, [x, z], [ax, az], what = 'stand') => { who.appear(x, ground(x, z), z, Math.atan2(ax - x, az - z)); who.face(ax, az); who.does(what); };

  // He goes from one work to the next. The first time that Dhruva comes near he gets up, looks at him and nods, without a word: "Ask her" is only said beside the cow.
  function atWork(dt) {
    if (s.nandan === 'works' && s.part === 'sweep' && sweeping.swept > SOON) { toTheWall(); return; }
    if (s.nandan === 'wall' && s.enough && s.called < 0 && !s.leaning && director.quiet && !director.expecting && !friends.shows) calls();
    if (s.nandan === 'works') {
      s.worked += dt;
      if (!s.greeted && !s.told && near(nandan) < 3.3 && director.quiet) { s.greeted = true; s.nandan = 'greets'; nandan.does('stand'); later(2.4, () => nandan.nod()); later(5.5, () => { if (s.nandan === 'greets') goOn(); }); }
      else if (s.worked > 26 && near(nandan) > 2) goOn();
    }
  }
  function goOn() {
    s.place = (s.place + 1) % WORKS.length;
    s.nandan = 'goes';
    nandan.does('stand');
    const [x, z] = WORKS[s.place], way = s.place === 1 ? [[2.5, 2.4], [-4, 3.6]] : s.place === 2 ? [[-4, 4.6], [2.5, 6.4]] : [[6.3, 4.2]];
    nandan.walk([...way, [x, z]], () => { s.nandan = 'works'; s.worked = 0; settle(); });
  }
  // The broom belongs to the wall of this hut. He waits beside it, and when the yard is clean enough he calls, once.
  function toTheWall() {
    s.nandan = 'goes';
    nandan.does('stand');
    nandan.walk([...(s.place === 1 ? [[-4, 3.6], [-2.3, -2.6], [-1.4, -6.8]] : [...(s.place ? [[5.4, 4.4]] : []), [3.8, .9], [4.1, -4.0], [2.0, -7.1]]), CALLS], () => { s.nandan = 'wall'; nandan.face(1.5, 0); }, { fast: 1.4 });
  }
  function calls() {
    s.called = director.clock;
    nandan.face(player.x, player.z);
    const long = speaks(nandan, '2c18');
    s.calling = long;
    later(long * .5, () => nandan.face(...from(LEANS, WALL))); // he looks where it belongs
    later(long + .9, () => { nandan.face(player.x, player.z); later(.8, () => nandan.nod()); });
  }
  // Wind and words have not helped: the parrot flies ahead, sits down above the place and calls.
  const squawks = side => { sound.play('squawk', .62, 0, undefined, undefined, side); parrot.chatter(1.1); };
  function parrotHelps() {
    if (parrot.flying) return;
    s.flew = true;
    const [x, , z] = help.mark, spot = PERCHES.reduce((a, b) => Math.hypot(b.at[0] - x, b.at[1] - z) < Math.hypot(a.at[0] - x, a.at[1] - z) ? b : a), [px, py, pz] = friends.tame ? spot.low : spot.high;
    const cry = () => { const side = .8 * ((px - player.x) * Math.cos(player.yaw) - (pz - player.z) * Math.sin(player.yaw)) / (Math.hypot(px - player.x, pz - player.z) || 1); squawks(side); later(1.0, () => squawks(side)); };
    if (Math.hypot(parrot.at.x - px, parrot.at.z - pz) < .3) cry(); else { sound.play('squawk', .4); parrot.flyTo(px, py, pz, Math.atan2(player.x - px, player.z - pz), cry); }
  }
  // which of his places he is at, for what he mutters and for the pause screen
  const place = () => s.part === 'sweep' && s.enough ? 'wall' : s.part === 'yoke' ? (!work.state.yoked ? 'yoke' : work.state.level > .3 ? 'jar' : 'river') : s.part === 'cow' && s.asking ? 'milks' : s.part;
  // What he mutters to himself when he does not know how to go on: the line for each place, once each
  function mutters() {
    const t = tale(), id = t ? t.MUTTERS[t.state.step] : MUTTERS[place()];
    if (!id || s.said.has(id)) return false;
    s.said.add(id);
    say1(id);
    return true;
  }
  function settle() {
    if (s.place === 0) nandan.face(...W.HEARTH); else if (s.place === 1) nandan.face(...W.COW); else nandan.face(2.4, 12);
    nandan.does(s.place === 2 ? 'sit' : 'work');
  }

  // ---------- what happens ----------
  const say1 = id => director.sayNow(id);
  function speaks(who, id, how = 'talk') { const long = say1(id); who.speech = how; who.talk(long); return long; }
  // he bows, opens his mouth, and the parrot is faster
  function greet() {
    s.part = 'greet';
    hud.openVoice(false);
    hud.hideHint();
    later(1.7, () => {
      const off = Math.atan2(player.x - parrot.at.x, player.z - parrot.at.z) - player.yaw; // from behind him; but nobody may see him vanish from where he sits
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 1.0 && !s.flew) { const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), x = player.x + sin * 3 - cos, z = player.z + cos * 3 + sin; parrot.sitAt(x, ground(x, z) + 2.7, z, 0); }
      parrot.flyTo(...(friends.roof('greet') ?? CORNER), .4, () => {
      const long = say1('2b01');
      parrot.chatter(long);
      later(long * .55, () => sage.watch(true));
      later(long + .9, () => { const l = say1('2b02'); later(l + .2, () => { sage.nod(); later(1.3, fetch); }); });
      });
    });
  }
  // the sage goes into his hut without a word, and comes back with a broom
  function fetch() {
    const brisk = { fast: 1.45 };
    sage.walk([...(sage.at.x < .5 ? [[-.5, -6.2], [1.6, -6.7]] : []), from(DOOR, WALL + 1.5), from(DOOR, WALL - .9)], () => later(.8, () => {
      s.sageHas = true;
      const back = () => { const d = Math.hypot(sage.at.x - player.x, sage.at.z - player.z) || 1, k = Math.max(0, d - 1.55) / d; return [lerp(sage.at.x, player.x, k), lerp(sage.at.z, player.z, k)]; };
      sage.walk([from(DOOR, WALL + 1.3)], () => sage.walk([back()], () => { sage.face(player.x, player.z); later(.4, () => { s.shows = 0; }); }, brisk), brisk);
    }), brisk);
  }
  // first he shows how: two strokes, right in front of Dhruva's feet
  function offers() { s.shows = -1; s.part = 'offer'; later(.4, () => speaks(sage, '2b03')); }
  function handsOver() { // it is in his hands before he has said anything
    s.part = 'given';
    later(1.0, () => { const l = say1('2b04'); later(l + .1, () => { const long = speaks(sage, '2b05', 'stand'); showsYard(long + 1.3); later(long + 1.2, () => {
      s.part = 'sweep';
      ctx.safe('sweep');
      s.goal = null;
      hud.hint(phone ? 'Hold and drag to sweep' : 'Hold E, and move the mouse', 7);
      later(1.5, () => { sage.face(); wood.begin(); });
    }); }); });
  }
  // He points at the open yard: where there is most of it, on his right-hand side, and never through the one he speaks to.
  function showsYard(seconds) {
    const to = Math.atan2(player.x - sage.at.x, player.z - sage.at.z);
    let best = .45, most = -9;
    for (let i = 0; i < 36; i++) {
      const off = .45 + i * .06, a = to - off;
      let open = 0;
      for (let d = 2; d <= 7; d++) open += W.yard(sage.at.x + Math.sin(a) * d, sage.at.z + Math.cos(a) * d) / 6;
      const beside = a - Math.atan2(W.BANYAN[0] - sage.at.x, W.BANYAN[1] - sage.at.z);
      if (Math.abs(Math.atan2(Math.sin(beside), Math.cos(beside))) < NOT_THERE) continue;
      if (open - .22 * Math.abs(off - .9) > most) { most = open - .22 * Math.abs(off - .9); best = off; }
    }
    const x = sage.at.x + Math.sin(to - best) * 6, z = sage.at.z + Math.cos(to - best) * 6, body = to - Math.max(.25, best - .8);
    s.turns = [sage.at.x + Math.sin(body) * 3, sage.at.z + Math.cos(body) * 3]; // half turned to the yard
    sage.point(x, ground(x, z) + .75, z, seconds);
    later(seconds + .5, () => { s.turns = null; });
  }
  // He goes up to the wall and leans the broom on it. On the first day the next morning comes then.
  function lean() { s.leaning = { time: 0, k: 0, from: null, day: s.part === 'sweep' }; }
  function leansIt(dt) {
    const l = s.leaning;
    l.time += dt;
    if (!l.from) {
      if (Math.hypot(BY_WALL[0] - player.x, BY_WALL[1] - player.z) < .3 || l.time > 3) l.from = [tip.clone(), grip.clone(), right.clone()];
      return;
    }
    l.k = Math.min(1, l.k + dt / .6);
    const k = smooth(0, 1, l.k);
    atWall(LEANS);
    tip.lerpVectors(l.from[0], tip, k); grip.lerpVectors(l.from[1], grip, k); right.lerpVectors(l.from[2], right, k);
    hold();
    if (l.k < .9) clasp(touch.right, UPRIGHT, 1);
    if (l.k < 1) return;
    s.leaning = null;
    s.has = false;
    rests(LEANS);
    sound.play('stick', .5);
    const goes = () => { if (director.quiet) ctx.wipe(() => morning()); else later(.2, goes); }; // nobody is cut short
    if (l.day) later(.5, goes);
  }
  function atWall(a) { // its tip on the ground, its handle on the wall of the hut
    const [x, z] = from(a, WALL + .52), [gx, gz] = from(a, WALL + .10);
    right.set(Math.sin(a), 0, Math.cos(a));
    tip.set(x, ground(x, z) + .02, z);
    grip.set(gx, ground(x, z) + 1.45, gz);
  }
  function rests(a) {
    atWall(a);
    s.leans = true;
    shown(true);
    hold();
  }
  const stand = (x, z, ax, ay, az) => { const f = W.floorAt(x, z), dx = ax - x, dz = az - z; player.stand(x, z, f, Math.atan2(-dx, -dz), Math.atan2(ay - f - 1.62, Math.hypot(dx, dz))); };
  const sky = SKY;
  function morning() {
    touch.hide();
    help.reset();
    ctx.safe('cow');
    s.part = 'cow';
    s.told = false;
    s.nandan = 'waits';
    Object.assign(sky, { clear: 1, dusk: 0, ...BY_DAY, cut: true });
    work.arrange();
    work.start('cow');
    stand(-4.6, 6.3, W.COW[0], ground(...W.COW) + 1.0, W.COW[1]);
    put(nandan, work.cowSide, [W.COW[0], work.cowSide[1]], 'work'); // he shows how it is done
    s.shown = 0;
    wood.arrange(3);
    parrot.sitAt(...(friends.roof('cow') ?? [-10.6, ground(-10.6, 7.9) + 1.06, 7.9]), 2.4); // on the fence
    friends.arrange();
    hud.setVoice('Ask');
    hud.openVoice(false);
    s.fluteAt = director.clock + 2;
    s.tellAt = 1e9;
  }
  function ask() { // "Ask her. Don't tell her."
    if (s.asking) return;
    s.asking = true;
    hud.openVoice(false);
    const long = say1('2c02');
    work.cow.watch(true);
    later(long * .8, () => sound.play('bell', .5));
    later(long + .7, () => { sound.play('moo', .7); work.asked(); nandan.nod(); hud.hint(phone ? 'Tap evenly, left and right' : 'Tap E evenly, left and right', 6); });
  }
  function evening() {
    touch.hide();
    help.reset();
    ctx.safe('cook');
    s.part = 'cook';
    s.nandan = 'rests';
    Object.assign(sky, { clear: 1, dusk: 1, ...BY_DAY, cut: true });
    work.start('cook');
    const [hx, hz] = W.HEARTH;
    player.burden = false;
    stand(hx - .72, hz + .72, hx + .1, ground(hx, hz) + .62, hz - .1);
    wood.arrange(4, false);
    put(sage, [hx + 1.55, hz - .55], [hx - .3, hz + .2], 'sit');
    put(nandan, [hx + .2, hz - 1.75], [hx, hz], 'sit');
    parrot.sitAt(...(friends.roof('cook') ?? RIM), 1.2);
    friends.arrange();
    hud.setVoice('Bow', true);
    later(2.2, () => hud.hint('Stir when it hisses', 6));
  }
  function meal() {
    s.part = 'meal';
    work.start('meal');
    s.meal = 0;
    sage.watch(false); nandan.watch(false);
    later(.8, () => sound.play('chew', .8));
    later(3.4, () => friends.steals());
    later(5.4, () => sound.play('chew', .6));   // for a long time
    later(10.2, () => { sage.watch(true); nandan.watch(true); });
    later(11.4, () => { const l = say1('2c04'); later(l + .9, () => { const k = say1('2c05'); parrot.chatter(k); later(.5, () => nandan.nod()); later(k + 3, () => { if (friends.leftover) left(); else ctx.wipe(() => dayTwo()); }); }); });
  }
  // There is food left, and somebody on the roof who has not been given any. He may do something about it, or not.
  function left() {
    s.part = 'left';
    s.over = false;
    work.start('');
    friends.startsNight();
  }
  // What comes after this is not built yet: he may sweep as long as he likes.
  function freeDays() {
    s.part = 'free';
    s.nandan = 'works';
    s.place = 0; s.worked = 0; s.told = true;
    Object.assign(sky, { clear: 1, dusk: 0, ...BY_DAY, cut: true });
    work.start('');
    stand(1.2, 7.4, 1.2, 1.2, 0);
    put(nandan, WORKS[0], W.HEARTH, 'work');
    wood.arrange(5);
    parrot.sitAt(...(friends.roof('cook') ?? CORNER), .4);
    s.thought = true;
    friends.arrange();
  }
  function dayTwo() { ctx.safe('second'); freeDays(); s.nandan = 'second'; curse.begin(); }
  function dayThree() { ctx.safe('third'); freeDays(); s.nandan = 'third'; hearing.begin(); }
  function afterThat() { theNight(1); }
  function theNight(k) { ctx.safe('night' + k); nights.begin(k); }
  function theDawn(at) { ctx.safe(at ?? 'dawn'); dawn.begin(at); }
  // what ashram.work.js tells
  function finished(name) {
    if (curse.runs) { if (name === 'cooked') curse.saved(); return; }
    if (name === 'refused') { if (s.told && director.quiet) nandan.nod(); }
    else if (name === 'milked') { s.part = 'carry'; work.start('carry'); hud.setVoice('Bow'); work.cow.watch(false); }
    else if (name === 'carried') { s.part = 'yoke'; ctx.safe('yoke'); work.start('yoke'); s.nandan = 'works'; s.place = 1; s.worked = 20; }
    else if (name === 'filled') { if (!s.thought) { s.thought = true; speak('2c03', 2.2); } }
    else if (name === 'poured' && s.part !== 'yoke') return; // on a free day it is only water
    else if (name === 'poured') later(1.6, () => { if (director.quiet) ctx.wipe(() => evening()); else later(3.5, () => ctx.wipe(() => evening())); });
    else if (name === 'served') meal();
  }
  function happens(dt) {
    body[0] = nandan.at.x; body[1] = nandan.at.z;
    other[0] = sage.at.x; other[1] = sage.at.z;
    if (s.part === 'arrive') {
      const close = near(sage) < 4.4;
      if (close && !s.seen) { s.seen = true; sage.does('stand'); later(1.7, () => { if (s.part === 'arrive') hud.openVoice(true); }); }
      if (s.seen) { sage.face(player.x, player.z); if ((s.waited += dt) > 6 && !s.hinted && !ctx.tour.drives) { s.hinted = true; hud.hint(phone ? 'Tap Bow' : 'Q to bow', 6); } }
    } else if (s.part === 'greet' || s.part === 'offer' || s.part === 'given') {
      if (!sage.busy || s.part !== 'greet') sage.face(...(s.turns ?? [player.x, player.z]));
    } else if (s.part === 'cow') {
      if (s.shown >= 0) {
        const was = s.shown, at = t => was < t && s.shown >= t;
        s.shown += dt;
        for (let i = 0; i < 6; i++) if (at(.7 + i * .55)) work.shows(i % 2);
        if (at(4.3)) nandan.does('stand');
        if (at(5.7)) { s.shown = -1; nandan.walk([[-8.7, 5.2], [-8.7, 6.35]], () => { nandan.face(...W.COW); s.tellAt = director.clock + .3; }, { fast: 1.3 }); }
      }
      const close = Math.hypot(player.x - W.COW[0], player.z - W.COW[1]) < 3.4;
      if (!s.told && !s.asking && director.clock > s.tellAt && director.quiet && (close || near(nandan) < 3.6)) { s.told = true; const l = speaks(nandan, '2c01'); later(l + .3, () => { nandan.face(...W.COW); if (!s.asking) hud.openVoice(true); }); later(l + 9, () => { if (!s.asking && !ctx.tour.drives) hud.hint(phone ? 'Tap Ask' : 'Q to ask', 6); }); }
    } else if (s.part === 'meal') s.meal += dt;
    if (s.part !== 'arrive' && s.part !== 'broom' && s.fluteAt < director.clock && director.quiet && api.clears > .8) { s.fluteAt = director.clock + 95; s.flute = sound.play('flute_ashram', .30); }
    if (s.sageHas) { // he uses it as a stick while he walks, and holds it out when he stands in front of Dhruva
      if (s.shows >= 0) { showsStrokes(dt); return; }
      s.gives += ((s.part === 'offer' ? 1 : 0) - s.gives) * (1 - Math.exp(-dt * 3));
      const a = sage.turn, far = lerp(.34, .52, s.gives), aside = lerp(.20, .10, s.gives), step = sage.doing === 'walk' ? .03 * Math.sin(director.clock * 7) : 0;
      sage.hand.hold(sage.at.x + Math.sin(a) * far - Math.cos(a) * aside, sage.at.y + lerp(1.02, 1.12, s.gives) + step, sage.at.z + Math.cos(a) * far + Math.sin(a) * aside);
      sage.hand.grasp(grip);
      right.set(Math.cos(a), 0, -Math.sin(a));
      tip.set(grip.x + Math.sin(a) * .10, sage.at.y + .02 + Math.max(0, step), grip.z + Math.cos(a) * .10);
      shown(true);
      hold();
      offered.at[0] = grip.x; offered.at[1] = grip.y; offered.at[2] = grip.z;
      offered.mark[0] = grip.x; offered.mark[1] = grip.y + .75; offered.mark[2] = grip.z;
    }
  }

  function showsStrokes(dt) {
    const a = sage.turn, sin = Math.sin(a), cos = Math.cos(a), wx = tip.x, wz = tip.z, side = -.42 * Math.cos(s.shows / STROKES * Math.PI * 4), first = s.shows === 0;
    s.shows += dt;
    sage.hand.hold(sage.at.x + sin * .40 - cos * (.12 - side * .16), sage.at.y + 1.05, sage.at.z + cos * .40 + sin * (.12 - side * .16));
    sage.hand.grasp(grip);
    right.set(cos, 0, -sin);
    const x = sage.at.x + sin * .92 + cos * side, z = sage.at.z + cos * .92 - sin * side;
    tip.set(x, ground(x, z) + .015, z);
    if (!first && W.yard(x, z) > .02) sweeping.stroke(wx, wz, x, z, dt, sin, cos);
    if (!first && Math.floor(s.shows / STROKES * 4) !== Math.floor((s.shows - dt) / STROKES * 4)) sound.play('rustle', .34);
    hold();
    if (s.shows >= STROKES) offers();
  }

  let s;
  const fresh = () => ({ tale: {}, part: 'broom', greeted: false, turns: null, gives: 0, lies: false, sweeps: 0, flew: false, ears: false, word: '', wordFor: 0, shows: -1, shown: -1, said: new Set(), tellAt: 0, pause: 9, called: -1, calling: 0, enoughAt: 0, leaning: null, over: false, seen: false, waited: 0, hinted: false, sageHas: false, asking: false, leans: false, enough: false, thought: false, keeper: null, meal: 0, fluteAt: 12, flute: null, goal: null, held: null, nandan: 'works', place: 0, worked: 0, told: false, began: -1, has: false, takes: 0, x: 0, y: 0, swing: 0, alone: 0, down: 0, speed: 0, first: true, taught: new Set(), nextCall: 5, best: 0 });
  function arrange() {
    s?.flute?.source.stop();
    s = fresh();
    director.restart();
    Object.assign(sky, { clear: null, dusk: 0, ...BY_DAY, cut: true });
    work.arrange();
    sweeping.reset();
    help.reset();
    callers.reset();
    ears.stop();
    curse.arrange();
    hearing.arrange();
    nights.arrange();
    dawn.arrange();
    touch.hide();
    player.shoes = 'bare';
    player.pace = player.ease = 1;
    for (const thing of things.list) thing.done = 0;
    put(nandan, WORKS[0], W.HEARTH);
    settle();
    sage.watch(true); nandan.watch(true);
    wood.arrange(0);
    parrot.sitAt(...CORNER, .4);
    friends.arrange(true);
    lay();
  }
  function keeps() { // the grumpy sage has it now: it stands beside him
    const { at, turn: a } = s.keeper, sin = Math.sin(a), cos = Math.cos(a), x = at.x + sin * .22 - cos * .38, z = at.z + cos * .22 + sin * .38;
    right.set(cos, 0, -sin);
    tip.set(x, ground(x, z) + .02, z);
    grip.set(x - sin * .05 + cos * .06, at.y + 1.5, z - cos * .05 - sin * .06);
    shown(true);
    hold();
  }
  function lay() { // it lies on the ground, as someone has left it
    const [x, z, a] = LIES, y = ground(x, z);
    shown(true);
    right.set(Math.cos(a), 0, -Math.sin(a));
    tip.set(x, y + .05, z);
    grip.set(x + Math.sin(a) * 1.3, y + .07, z + Math.cos(a) * 1.3);
    hold();
  }
  function begin() {
    arrange();
    s.began = 0;
    const { at } = ctx; // where he goes on; besides the safe points (`points` in story.js) there are some moments only for trying
    if (at === 'broom') return;
    s.part = 'arrive';
    s.told = true;
    shown(false);
    if (!at) {
      wood.arrange(0);
      wood.stop(); // he has only begun: he kneels there until somebody comes
      parrot.sitAt(...ARRIVES, 3.4); // he has flown ahead, and waits on the bough by the way in
      return;
    }
    rests(LEANS);
    if (at === 'sweep') sweepsOn();
    else if (at === 'cow') morning();
    else if (at === 'yoke') { morning(); work.skipTo('yoke'); s.told = s.asking = true; hud.setVoice('Bow', true); stand(1.0, -5.9, W.YOKE[0], .3, W.YOKE[1]); finished('carried'); }
    else if (at === 'cook') { work.skipTo('cook'); evening(); }
    else if (at === 'second') dayTwo();
    else if (at === 'flour') { freeDays(); s.nandan = 'second'; curse.begin('flour'); }
    else if (at === 'third') dayThree();
    else if (/^night[123]$/.test(at)) theNight(+at[5]);
    else if (at === 'teeth') nights.toTeeth();
    else if (at === 'dawn') theDawn();
    else if (at === 'water') theDawn('water');
    else if (at === 'leaves') { ctx.safe('leaves'); dawn.toLeave(); }
    else if (at === 'blind') { freeDays(); s.nandan = 'third'; hearing.begin('blind'); }
    else freeDays();
    if (at === 'listen') { s.ears = true; hud.setVoice('Listen', true); }
  }

  function sweepsOn() { // the broom is his, and the yard is waiting
    s.part = 'sweep';
    Object.assign(s, { has: true, takes: 1, leans: false });
    shown(true);
    const [x, z] = [LIES[0] - .6, LIES[1] + .6];
    stand(x, z, x - 2, .4, z - 4);
    put(sage, [x + 2.2, z - 2.6], [W.ALTAR[0], W.ALTAR[1]]);
    wood.arrange(0);
    wood.begin();
  }

  things.add({
    at: [LIES[0] + Math.sin(LIES[2]) * .6, ground(LIES[0], LIES[1]) + .1, LIES[1] + Math.cos(LIES[2]) * .6], size: .5, mark: [LIES[0] + .5, ground(LIES[0], LIES[1]) + .5, LIES[1] + .3], low: true, word: 'Take the broom', icon: 'hand',
    ready: () => s.part === 'broom' && !s.has,
    use() { takeUp(); later(.9, () => hud.hint(phone ? 'Hold and drag to sweep' : 'Hold E, and move the mouse', 7)); },
  });
  // the same broom: from the sage's hand, from the wall, and back to the wall
  const offered = things.add({
    at: [0, -50, 0], size: .45, mark: [0, -50, 0], word: 'Take the broom', icon: 'hand',
    ready: () => s.part === 'offer',
    use() { s.sageHas = false; sage.hand.rest(); takeUp(); handsOver(); },
  });
  const [lx, lz] = from(LEANS, WALL + .35), lean0 = ground(lx, lz), wall = [lx, lean0 + .8, lz], over = [lx, wall[1] + .75, lz];
  things.add({ at: wall, size: .4, mark: over, word: 'Take the broom', icon: 'hand', ready: () => s.leans && s.part === 'free' && !work.state.yoked, use() { takeUp(); } });
  const away = things.add({
    at: [...wall], size: OFFERS, mark: [2.47, lean0 + 1.3, -8.9], word: 'Lean it here', icon: 'hand',
    ready() { // not in the middle of sweeping; but then from some way off, however low he still looks
      const d = Math.hypot(lx - player.x, lz - player.z);
      away.at[1] = eye.y + Math.tan(player.pitch) * d;
      return s.has && !s.leaning && !curse.runs && s.takes >= 1 && d < OFFERS && s.pause > .7 && (s.part === 'free' || (s.part === 'sweep' && s.enough));
    },
    use: lean,
  });
  function takeUp() { s.held = [...tip.toArray(), ...grip.toArray()]; s.leans = false; s.lies = tip.y + .4 > grip.y; s.has = true; s.takes = 0; sound.play('stick', .5); hud.buzz(); }
  // Sweeping has no end and no counter: it is there wherever there is yard.
  const sweep = things.add({
    at: [0, 0, 0], size: 0, mark: null, low: true, word: 'Sweep', icon: 'hand', hold: 1e7,
    ready() {
      const x = player.x - Math.sin(player.yaw) * AHEAD, z = player.z - Math.cos(player.yaw) * AHEAD;
      sweep.at[0] = x; sweep.at[1] = ground(x, z) + .6; sweep.at[2] = z;
      return s.has && !s.leaning && !tale()?.busy && s.takes >= 1 && s.part !== 'given' && (things.working === sweep || W.yard(x, z) > .2);
    },
    use() {},
  });

  function broom(dt) {
    if (!s.has || s.leaning?.from) return;
    s.takes = Math.min(1, s.takes + dt / TAKES);
    const busy = things.working === sweep, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), drag = Math.abs(input.turnYaw) + Math.abs(input.turnPitch);
    right.set(cos, 0, -sin);
    s.pause = busy ? 0 : s.pause + dt;
    s.down += ((busy ? 1 : 0) - s.down) * (1 - Math.exp(-dt * (busy ? 11 : 7)));
    player.pace = 1 - .52 * s.down;
    player.ease = 1 - .74 * s.down;
    if (busy) {
      s.alone = drag > .001 ? 0 : s.alone + dt;
      s.sweeps += dt;
      // Dragging leads the broom. A thumb that only holds lets him sweep by himself, in slow even strokes.
      s.x = clamp(s.x - input.turnYaw * LEADS, -WIDE, WIDE);
      s.y = clamp(s.y + input.turnPitch * LEADS, NEAR, FAR);
      const own = smooth(.35, 1.1, s.alone);
      if (own > 0) {
        s.swing += dt * 2.7;
        s.x += (.56 * Math.sin(s.swing) - s.x) * own * (1 - Math.exp(-dt * 9));
        s.y += (.10 + .16 * Math.cos(s.swing * 2) - s.y) * own * (1 - Math.exp(-dt * 5));
      } else { s.swing = Math.asin(clamp(s.x / .56, -1, 1)); s.x *= Math.exp(-dt * .35); s.y += (.06 - s.y) * (1 - Math.exp(-dt * .5)); }
    } else { s.x += (.10 - s.x) * (1 - Math.exp(-dt * 6)); s.y += (.05 - s.y) * (1 - Math.exp(-dt * 6)); s.alone = 0; }

    // the tip on the ground while he sweeps, else carried upright at his side
    const ax = player.x - sin * (AHEAD + s.y) + cos * s.x, az = player.z - cos * (AHEAD + s.y) - sin * s.x, k = s.down * smooth(0, 1, s.takes);
    camera.updateMatrixWorld();
    const beside = Math.max(0, camera.aspect - 1.78) * .32; // a phone shows more at the sides, and has its buttons there
    tip.set(.07 + beside, -1.55, -.65).applyMatrix4(camera.matrixWorld); // carried, its upper end leans out of the picture to the right
    tip.set(lerp(tip.x, ax, k), lerp(tip.y, ground(ax, az) + .015, k), lerp(tip.z, az, k));
    grip.set(lerp(.58 + beside, .16 + .16 * s.x, k), lerp(0, -.27, k), lerp(-.65, -.64 - .16 * s.y, k)).applyMatrix4(camera.matrixWorld);
    if (s.takes < 1) { // first his hand goes there, then it comes from where it was
      const [x, y, z, gx, gy, gz] = s.held, q = smooth(.30, 1, s.takes);
      tip.set(lerp(x, tip.x, q), lerp(y, tip.y, q), lerp(z, tip.z, q));
      grip.set(lerp(gx, grip.x, q), lerp(gy, grip.y, q), lerp(gz, grip.z, q));
    }
    hold();
    const high = Math.min(W.BROOM.long - .04, grip.distanceTo(tip)); // his right hand, as he sweeps, stays where his arm is easy; the handle slides a little in it
    ARMS[0].elbow[1] = lerp(-.8, .6, k); // it hangs down while he takes and carries the broom
    clasp(touch.right, lerp(UPRIGHT, high, k), 1);
    if (s.down > .3) clasp(touch.left, high - APART, -1);

    let speed = 0;
    if (busy && s.down > .55 && !s.first) {
      speed = Math.hypot(ax - last.x, az - last.z) / dt;
      if (W.yard(ax, az) > .02) sweeping.stroke(last.x, last.z, ax, az, dt, -sin, -cos);
    }
    s.first = !busy;
    last.set(ax, 0, az);
    s.speed += (Math.min(1, speed / 1.8) - s.speed) * (1 - Math.exp(-dt * 12));
  }

  // ---------- the Voice button ----------
  // Tap is for whoever he looks at. With nobody in front of him he can hold it and listen, once he has learned how.
  const looksAt = (x, z, most) => { const off = Math.atan2(player.x - x, player.z - z) - player.yaw; return Math.hypot(x - player.x, z - player.z) < most && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < .55; };
  function word() {
    if (nights.runs) return 'Listen';
    if (tale()) return tale().word() ?? (!hearing.blind && looksAt(sage.at.x, sage.at.z, 4) ? 'Bow' : s.ears ? 'Listen' : 'Bow');
    if (s.part === 'cow' && !s.asking && looksAt(...W.COW, 5.5)) return 'Ask';
    if (looksAt(sage.at.x, sage.at.z, 5)) return 'Bow';
    return s.ears ? 'Listen' : s.part === 'cow' && !s.asking ? 'Ask' : 'Bow';
  }
  function listens(dt) {
    heard.update(dt, sky.night > .5);
    if (!s.ears && !tale()) return;
    const now = word();
    s.wordFor = now === s.word ? s.wordFor + dt : 0; // not for every glance
    s.word = now;
    if (s.wordFor > .35 && !ears.on) { hud.setVoice(now); hud.openVoice(!!tale()?.word()); }
    if (!s.ears) return;
    ears.listen((input.voice.down || ctx.tour.listens) && (ears.on || now === 'Listen') && !things.working && !s.leaning);
  }

  let hear = 0;
  function listen(dt) {
    const dry = smooth(.35, .85, api.clears);
    if (director.clock > s.nextCall && director.quiet) { s.nextCall = director.clock + 5 + Math.random() * 10; if (Math.random() < dry && !(sky.night > .5)) sound.play(['koel', 'robin', 'bulbul'][Math.random() * 3 | 0], .10 + .14 * Math.random()); } // birds wait for the sun
    if ((hear -= dt) > 0) return;
    hear = .06;
    if (s.calling > 0) sound.comesFrom(.85 * ((nandan.at.x - player.x) * Math.cos(player.yaw) - (nandan.at.z - player.z) * Math.sin(player.yaw)) / (near(nandan) || 1)); // one hears where he stands
    sound.near('broom', s.has ? .95 * s.speed : 0, .4 * clamp(s.x));
    const night = sky.night > .5, wet = sky.rain ?? 1 - smooth(.15, .75, api.clears), close = Math.min(...W.HUTS.map(h => Math.hypot(h[0] - player.x, h[1] - player.z) - W.EAVES * h[2]));
    sound.near('rain', .85 * wet, 0);
    sound.near('rain_roof', .70 * wet * smooth(6, .5, close), 0);
    sound.near('forest', night ? .05 : .06 + .44 * dry, 0);
    sound.near('tanpura', night ? 0 : .03 + .13 * dry, 0);
    sound.near('stream', .42 * smooth(16, 3, player.z - W.streamZ(player.x)), 0);
  }

  const storyTale = createTale({
    state: () => s, player, eye, looking: things.looking, sage, nandan, work, friends, curse, hearing, nights, dawn, use: { offered, away },
    quiet: () => director.quiet && !director.expecting,
  });
  const api = {
    get clears() { return sky.clear ?? smooth(...SUN_COMES, sweeping.swept); }, // how far the sky has cleared: the more he sweeps, the more
    begin,
    sky,
    command() {
      if (s.began < 0 || curse.asking || (s.ears && word() === 'Listen')) return; // he holds it down and listens: see `listens`
      if (tale()?.command()) return;
      if (s.part === 'cow' && !s.asking && Math.hypot(player.x - W.COW[0], player.z - W.COW[1]) < 4.5) { ask(); return; }
      if (player.bow() && s.part === 'arrive' && s.seen && near(sage) < 5) greet();
    },
    // where the story goes on: the wind shows it by day, the firefly when it is dark
    goal() {
      if (nights.byHimself) return help.waited >= 30 ? nights.leads() : null; // the small light, too, comes only when he has not found out for a while
      if (tale()) return tale().goal();
      if (s.part === 'arrive') { goal.mark[0] = sage.at.x; goal.mark[1] = sage.at.y + 2.15; goal.mark[2] = sage.at.z; goal.near = 4.4; return goal; }
      if (s.part === 'offer') return offered;
      if (s.part === 'sweep') return s.enough && !s.leaning && (s.called >= 0 || director.clock > s.enoughAt + 25) ? away : null; // also while he goes on sweeping
      if (s.part === 'cow' && !s.asking) { goal.mark[0] = W.COW[0] + .2; goal.mark[1] = ground(...W.COW) + 1.95; goal.mark[2] = W.COW[1] + .8; goal.near = 3.4; return goal; }
      return work.goal();
    },
    guide() {
      const led = friends.guide();
      if (led) return led;
      const shown = tale()?.guide();
      if (shown) return shown;
      if (s.leaning) { const dx = BY_WALL[0] - player.x, dz = BY_WALL[1] - player.z, d = Math.hypot(dx, dz) || 1, v = s.leaning.from ? 0 : Math.min(1.9, d * 3.5) / d; return Object.assign(walks, { vx: dx * v, vz: dz * v, yaw: Math.atan2(player.x - lx, player.z - lz), pitch: -.32 }); }
      if (things.working === sweep && !ctx.tour.drives) return Object.assign(looks, { yaw: player.yaw, pitch: -.60, pull: 2.2 });
      if (s.shows >= 0 && !input.looking) return Object.assign(looks, { yaw: Math.atan2(player.x - tip.x, player.z - tip.z), pitch: -.52, pull: 2.0 }); // the old sage shows him something
      if (s.calling > 0 && director.clock < s.called + 2.6 && Math.hypot(player.vx, player.vz) < .4 && Math.hypot(lx - player.x, lz - player.z) > OFFERS && !input.looking && Math.abs(input.turnYaw) + Math.abs(input.turnPitch) < .003) return Object.assign(looks, { yaw: Math.atan2(player.x - nandan.at.x, player.z - nandan.at.z), pitch: -.04, pull: 1.6 }); // he turns his head to whoever calls
      if (work.kneels > .5 && work.now === 'cow') return Object.assign(looks, { yaw: Math.PI / 2, pitch: -.42, pull: 1.4 });
      if (work.tends) return Object.assign(looks, { yaw: Math.atan2(player.x - W.HEARTH[0], player.z - W.HEARTH[1]), pitch: -.60, pull: 1.4 });
      if (s.part === 'meal') { const dx = sage.at.x - player.x, dz = sage.at.z - player.z; return Object.assign(looks, { yaw: Math.atan2(-dx, -dz), pitch: -.10, pull: 1.2 }); }
      return null;
    },
    reset: arrange,
    wind, flies, help, callers, wood, ears, curse, hearing, nights, dawn,
    // the pause screen asks: one sentence that says what he was doing
    where() {
      const t = tale();
      if (t) { const { step } = t.state, id = t.MUTTERS[step]; return id ? LINES[id].text : t.WHERE[step] ?? ''; }
      const id = MUTTERS[place()];
      return id ? LINES[id].text : WHERE[place()] ?? '';
    },
    leave() { s.flute?.source.stop(); work.leave(); friends.leave(); curse.leave(); hearing.leave(); nights.leave(); dawn.leave(); heard.leave(); touch.leave(); ['disciple', 'sage_lead', ...Object.keys(PARROT)].forEach(unloadModel); player.pace = player.ease = 1; },
    update(dt) {
      if (s.began >= 0) s.began += dt;
      director.update(dt);
      happens(dt);
      player.burden = false;
      if (!s.has) player.pace = player.ease = 1;
      broom(dt);
      if (s.leaning) leansIt(dt);
      s.calling = Math.max(0, s.calling - dt);
      work.state.spare = s.part === 'free' && friends.muddy && !s.has;
      work.cold(nights.runs);
      work.update(dt);
      friends.update(dt);
      wood.update(dt);
      listens(dt);
      callers.update(dt);
      help.update(dt, s.part === 'broom' || ctx.tour.drives ? null : nights.byHimself ? nights.leads() : api.goal(), { busy: busy() || callers.beside, quiet: director.quiet && !director.expecting && !friends.shows && s.calling <= 0 && !callers.talks });
      player.low = nights.low ? nights.low : s.part === 'meal' ? .62 : s.has && s.lies && s.takes < .5 ? DEEP : work.kneels;
      player.still = work.still || s.part === 'meal' || (ears.on && !hearing.blind) || curse.asking || dawn.still;
      ears.fades = nights.runs ? nights.state.night === 3 ? 3 : 1.7 : .5; // what he has heard stays before his eyes for a moment
      touch.update(dt);
      sweeping.update(dt);
      if (s.part === 'sweep' && !s.enough && sweeping.swept > ENOUGH) { s.enough = true; s.enoughAt = director.clock; }
      atWork(dt);
      for (const who of [nandan, sage]) who.update(dt, eye, W.floorAt);
      curse.update(dt, eye);
      hearing.update(dt);
      nights.update(dt);
      dawn.update(dt);
      if (s.keeper) keeps();
      parrot.update(dt, eye);
      listen(dt);
    },
    idle(dt) { if (s.pretends === 'second') curse.update(dt, eye); if (s.pretends === 'third') hearing.update(dt); if (s.pretends === 'night') nights.update(dt); if (s.pretends === 'morning2') dawn.update(dt); if (s.pretends === 'listen') { ears.listen(true); heard.update(dt); } sweeping.update(dt); work.update(dt); wood.update(dt); for (const who of [nandan, sage]) who.update(dt, eye, W.floorAt); parrot.update(dt, eye); },
    nandan, sage, work, touch, parrot, friends,
    skip: { morning, evening, meal, left, freeDays },
    // for test pictures: rain, sun, swept (three wide strokes), second and third (the days after the first), listen
    pretend(name) {
      arrange();
      s.pretends = name;
      if (/^night[123]$|^tiny$/.test(name)) { s.pretends = 'night'; rests(LEANS); nights.begin(+name[5] || 3); nights.still(name === 'tiny'); }
      if (name === 'last') { s.pretends = 'morning2'; rests(LEANS); dawn.begin(); }
      if (name === 'second') { dayTwo(); shown(false); } else if (name === 'third') { rests(LEANS); dayThree(); hearing.state.step = 'takes'; } else if (name === 'listen') { rests(LEANS); morning(); } // `listen`: what he hears
      if (name === 'morning') { rests(LEANS); morning(); } else if (name === 'evening') { rests(LEANS); work.skipTo('cook'); evening(); }
      if (name === 'swept') for (let row = 0; row < 7; row++) for (let i = 0; i < 40; i++) { const t = i / 39 * 2 - 1, u = (i + 1) / 39 * 2 - 1, z = 6 - row * .55, f = q => [1.6 * q * (row % 2 ? -1 : 1), z - .5 * (1 - q * q)], [a, b] = f(t), [c, d] = f(u); sweeping.stroke(a, b, c, d, .03, 0, -1); sweeping.update(.03); }
      if (name === 'swept') for (let i = 0; i < 60; i++) sweeping.update(.03);
    },
    pose() { if (s.pretends === 'swept') { s.has = true; s.takes = 1; s.down = 1; const a = camera.rotation.y; player.x = eye.x; player.z = eye.z; player.yaw = a; s.down = .98; things.working = sweep; s.x = .3; broom(.016); things.working = null; for (let i = 0; i < 30; i++) { clasp(touch.right, 1.62, 1); clasp(touch.left, 1.62 - APART, -1); touch.update(.03); } } },
    get state() { return s; },
    sweeping, tale: storyTale,
  };
  const looks = { yaw: 0, pitch: 0, pull: 1 }, goal = { mark: [0, 0, 0], near: 0 }, walks = { vx: 0, vz: 0, yaw: 0, pitch: 0, pull: 2.4 };
  arrange();
  return api;
}
