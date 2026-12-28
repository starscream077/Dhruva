// Trees and undergrowth for any forest place: turns the lists of positions that a place made into flocks of plants.
import * as W from '../world.js';
import { dress, toGeometry } from './materials.js';

// kinds: the shapes of the trees, see TREES in world.js
// world: { trees: a list of [x, y, z, size, turn, lean] for each kind,
//          inst: { fern, broad, tuft, leaf, creeper, pebble }: lists of [x, y, z, size, turn, chance]; the last two may be missing }
// Gives back the wood of the trees and where each copy stands, for whatever has to meet them (src/solid.js).
export function plantForest(flocks, engine, tex, kinds, world) {
  const part = (shape, material, cast, order) => ({ geometry: toGeometry(shape), material, cast, order });
  // every kind of leaf in two versions: a full one for near plants, a cheaper one for far ones
  const leaf = options => [true, false].map(near => dress(engine, 'leaf', { map: tex.leaves, light: tex.leaves_n, near, ...options }));

  // sal, jamun, young trees, and the peepal that grows out of the temple's tower
  const trees = [
    { bark: 0, barkTint: [.85, .85, .8], tall: 1.9, wind: .10, simplify: 15 },
    { bark: 1, barkTint: [.80, .76, .68], tall: 1, wind: .10, simplify: 15 },
    { bark: 0, barkTint: [1, .97, .9], tall: .3, wind: .05, simplify: 11 },
    { bark: 1, barkTint: [.80, .76, .68], tall: .3, wind: .10, simplify: 18 },
  ];
  const woods = [];
  trees.forEach((t, k) => {
    if (!kinds[k]) return;
    const full = W.makeTree(5 + k, kinds[k]), lite = W.makeTree(5 + k, kinds[k], true);
    const bark = dress(engine, 'bark', { a: tex['bark' + t.bark], n: tex[`bark${t.bark}_n`], tile: [kinds[k].tile, 1], tint: t.barkTint, tall: t.tall });
    const [leaves, farLeaves] = leaf({ tree: true, wind: t.wind, tall: .3 });
    flocks.add(world.trees[k], ([x, y, z, scale, angle, lean], position, turn, size) => {
      position.set(x, y, z);
      turn.set(lean, angle, lean * .7);
      size.setScalar(scale);
    }, [part(full.wood, bark, true, 2), part(full.leaf, leaves, true, 4)],
    [part(lite.wood, bark, false, 2), part(lite.leaf, farLeaves, false, 4)], { simplify: t.simplify, sort: true });
    woods.push({ shape: full.wood, copies: flocks.list.at(-1).matrices });
  });

  // undergrowth: each kind has three shapes, so neighbours never look alike
  const low = tilt => ([x, y, z, , angle, chance], position, turn, size) => {
    position.set(x, y, z);
    turn.set((chance - .5) * tilt, angle, W.noise(x * 9, z * 9) * .5 * tilt);
    size.setScalar(.65 + .55 * chance);
  };
  const tufts = dress(engine, 'leaf', { map: tex.grass, soft: true, wind: .025, tint: [1.7, 1.45, 1.0] });
  for (let v = 0; v < 3; v++) {
    const third = list => list.filter((_, i) => i % 3 === v);
    const [fern, farFern] = leaf({ soft: true, wind: .022, tint: [1.35, 1.20, 1.0] });
    const [broad, farBroad] = leaf({ soft: true, wind: .016, tint: [1.25, 1.12, 1.0] });
    flocks.add(third(world.inst.fern), low(.3), [part(W.makeFern(v + 1), fern, true, 3)], [part(W.makeFern(v + 1, true), farFern, false, 3)], { simplify: 6.5, vanish: 26, sort: true });
    flocks.add(third(world.inst.broad), low(.2), [part(W.makeBroad(v + 4), broad, true, 3)], [part(W.makeBroad(v + 4, true), farBroad, false, 3)], { simplify: 6.5, vanish: 26, sort: true });
    flocks.add(third(world.inst.tuft), low(.25), [part(W.makeTuft(v + 21), tufts, false, 3)], [part(W.makeTuft(v + 21, true), tufts, false, 3)], { simplify: 6, vanish: 17, sort: true });
    if (world.inst.creeper) flocks.add(third(world.inst.creeper), ([x, y, z, scale, angle], position, turn, size) => {
      position.set(x, y, z);
      turn.set(0, angle, 0);
      size.setScalar(scale);
    }, [part(W.makeCreeper(v + 2), leaf({ wind: .02, tint: [.72, .78, .84] })[0], true, 3)], null);
  }
  flocks.add(world.inst.leaf, ([x, y, z, , angle, chance], position, turn, size) => {
    position.set(x, y + .028, z);
    turn.set(.5 * (chance - .5), angle, .6 * W.noise(x * 7, z * 7));
    size.set(.075, .075, .085).multiplyScalar(.7 + .7 * chance);
  }, [part(W.makeLeaflet(), leaf({ fallen: true })[1], false, 3)], null, { vanish: 13 });
  if (world.inst.pebble) {
    const stone = [6, 3].map(rows => part(W.makePebble(rows, rows === 6 ? 9 : 6), dress(engine, 'stone', { a: tex.stone, n: tex.stone_n, dry: .5 }), false, 2));
    flocks.add(world.inst.pebble, ([x, y, z, scale, angle, chance], position, turn, size) => {
      position.set(x, y, z);
      turn.set((chance - .5) * .7, angle, (chance * 7 % 1 - .5) * .7);
      size.set(scale * (.9 + .5 * (chance * 13 % 1)), scale, scale);
    }, [stone[0]], [stone[1]], { simplify: 4, vanish: 16 });
  }
  return woods;
}
