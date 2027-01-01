// The light of many small flames: torches that are carried about, and hundreds of lamps on walls and steps. No graphics card could work out so many lights
// one by one. So they are written into one small picture of the ground, as seen from above, and every surface reads there how much light reaches it
// (`lampsAt` in shaders.js). A flame that goes out takes its light with it.
//
//   const light = createLampLight(engine, [x0, z0, metres]);
//   light.clear();   light.add(x, z, strength, reach);   light.send(how strong all of it is);   light.off();   light.leave();
import * as THREE from 'three';

const CELLS = 160;

export function createLampLight(engine, [x0, z0, size]) {
  const { U } = engine, cell = size / CELLS, sum = new Float32Array(CELLS * CELLS), data = new Uint8Array(CELLS * CELLS * 4), map = new THREE.DataTexture(data, CELLS, CELLS), before = U.uLampMap.value, stamps = new Map();
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  U.uLampMap.value = map;
  U.uLamps.value.set(x0, z0, size, 0);
  // what one flame gives to the cells around it: much close by, and nothing at `reach`
  function stamp(reach) {
    if (stamps.has(reach)) return stamps.get(reach);
    const n = Math.ceil(reach / cell), list = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * cell, k = 1 - d / reach; if (k > 0) list.push(i, j, k * k * (3 - 2 * k) / (.55 + d * d * .55)); }
    stamps.set(reach, list);
    return list;
  }
  const light = {
    clear() { sum.fill(0); },
    add(x, z, strength, reach = 3.5) {
      const i0 = Math.round((x - x0) / cell - .5), j0 = Math.round((z - z0) / cell - .5), list = stamp(reach);
      for (let n = 0; n < list.length; n += 3) { const i = i0 + list[n], j = j0 + list[n + 1]; if (i >= 0 && j >= 0 && i < CELLS && j < CELLS) sum[j * CELLS + i] += list[n + 2] * strength; }
    },
    send(strength = 1) { // stored as a square root, so that faint light does not fall into steps
      for (let i = 0; i < sum.length; i++) data[i * 4] = Math.min(255, Math.sqrt(sum[i] * .25) * 255);
      map.needsUpdate = true;
      U.uLamps.value.w = strength;
    },
    at(x, z) { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= CELLS || j >= CELLS ? 0 : sum[j * CELLS + i]; }, // for tests
    off() { U.uLamps.value.w = 0; },
    leave() { U.uLamps.value.w = 0; U.uLampMap.value = before; map.dispose(); },
  };
  return light;
}
