// Makes an imported model belong in this world. Without it a model gets raw sun with no tree shade and glows.
// It reads the same sun shadow, baked light and lamp light as the stones, and adds a soft shadow under the feet.
//
//   const deer = await loadModel('deer');
//   const seat = belong(deer.object, U, { radius: 0.5 });
//   scene.add(deer.object, seat.shade);
//   seat.place(x, y, z, turn);            // every time it moves; y is the floor height there
import * as THREE from 'three';
import { LIB, LIGHT_END } from './shaders.js';

const CHUNK = THREE.ShaderChunk;
let blob = null;

function shadeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 v; void main() { v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 v; void main() { float r = length(v); gl_FragColor = vec4(0., 0., 0., .62 * pow(max(0., 1. - r), 1.6)); }',
  });
}

export function belong(object, U, { radius = 0.4, indoors = false } = {}) {
  const own = { uFoot: { value: 0 }, uIn: { value: indoors ? 1 : 0 } };

  object.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = false; // the sun's shadow is drawn once at the start and never again
    o.frustumCulled = !o.isSkinnedMesh; // a moving skeleton can leave its resting box and vanish at the screen edge
    const m = o.material = o.material.clone();
    m.customProgramCacheKey = () => 'belong';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, own);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
          #endif
          vW = (modelMatrix * wp).xyz; vN = mat3(modelMatrix) * wn;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN; uniform float uFoot, uIn;')
        .replace('void main() {', LIB + 'void main() {')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 gN = dot(vN, vN) > 1e-12 ? normalize(vN) : normalize(cross(dFdx(vW), dFdy(vW))); float sunShade = sunSoft(vW, gN), vPo; vec4 vBk = bakeAt(vW.xz, vPo);
          vBk = mix(vBk, uIndoor, uIn); vPo *= 1. - uIn;
          float cav = mix(.5, 1., smoothstep(-.9, .4, gN.y)) * mix(.55, 1., smoothstep(0., .35, vW.y - uFoot));`)
        .replace('#include <lights_fragment_begin>', CHUNK.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunShade * cav;'))
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHT_END);
    };
  });

  if (!blob) {
    const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    blob = { disc, material: shadeMaterial() };
  }
  const shade = new THREE.Mesh(blob.disc, blob.material);
  shade.scale.setScalar(radius);
  shade.renderOrder = 3.5; // after the ground, before leaves and flames

  return {
    shade,
    setIndoors(yes) { own.uIn.value = yes ? 1 : 0; },
    place(x, y, z, turn = object.rotation.y) {
      object.position.set(x, y, z);
      object.rotation.y = turn;
      own.uFoot.value = y;
      shade.position.set(x, y + 0.03, z);
      shade.updateMatrixWorld();
    },
  };
}
