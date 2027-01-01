// The parts that live as long as the page does: the renderer, the scene, the camera, the sun,
// and U, the values that every shader shares. A place fills in its own numbers in U when it is built.
import * as THREE from 'three';
import { POST_VS } from '../shaders.js';
import { makeNoise, dropSpares } from './assets.js';
import { isSlow } from './speed.js';

export function createEngine(canvas, { phone }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); // only finished pictures reach the canvas
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, .06, 90);
  camera.rotation.order = 'YXZ';

  const U = {
    // light
    uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uSh: { value: 1 },
    uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
    uBakeG: { value: null }, uBakeS: { value: null }, uG: { value: new THREE.Vector3(0, 0, 1) },
    uLampP: { value: new THREE.Vector3() },
    uLit: { value: new THREE.Vector4(0, 0, 0, 1) }, // x the lamp's strength, y the small lamps, z the time in seconds
    uAmb: { value: new THREE.Color(.56, .72, .86) }, // colour of the sky in the mist
    uThick: { value: 0 }, // extra mist, to hide the change from one place to another
    uNoise: { value: makeNoise() },
    // the shape of the place, explained in shaders.js
    uPath: { value: new THREE.Vector4() }, uPathIn: { value: new THREE.Vector2(0, 1) },
    uHaze: { value: new THREE.Vector4(0, 0, 1e4, 2e4) }, uClearing: { value: new THREE.Vector4(0, 0, 1, 0) },
    uLampMap: { value: Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }) }, uLamps: { value: new THREE.Vector4() }, // many small flames, see engine/lamplight.js
    uRoom: { value: new THREE.Vector4() }, uIndoor: { value: new THREE.Vector4() },
    uCentre: { value: new THREE.Vector2() }, uLampEnd: { value: -1e4 }, uLampLid: { value: new THREE.Vector3(9, 8, 1) }, uLampFar: { value: 0 },
    uWater: { value: new THREE.Vector4() }, uFall: { value: new THREE.Vector4() }, uSpray: { value: new THREE.Vector4() }, uSkyC: { value: new THREE.Color(1, 1, 1) },
    uLampC: { value: new THREE.Color(1, .52, .19) }, uRoams: { value: 0 }, // see shaders.js
    uGale: { value: 1 }, // how hard the wind moves the leaves, 1 is a calm day
    uPuff: { value: new THREE.Vector4(0, 0, 0, .16) }, uPuffTo: { value: new THREE.Vector2(0, 1) }, // one gust that goes by: x, z, how strong, how narrow; and where it blows (src/wind.js)
    uAir: { value: .0095 }, uHigh: { value: new THREE.Vector2(1e4, 2e4) }, uWaterFrom: { value: new THREE.Vector2(-1e4, 1e4) }, // for places that are not a forest floor, see shaders.js
    uShore: { value: .22 }, uWet: { value: 0 }, // rain on everything under the open sky, 0 dry to 1 soaked
    uSky: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, // light from all around, see SKYLIGHT in leaves.js
    uGloss: { value: null }, uGlossy: { value: 1 }, // the same as a picture, for what is wet or polished, and its strength
    // the backdrop: tint of the photographed forest, glow of the open sky above it, glow around the sun or moon
    uDomeTint: { value: new THREE.Color(1, 1, 1) }, uDomeTop: { value: new THREE.Color() }, uDomeSun: { value: new THREE.Color() },
  };

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sun, sun.target);
  function setSun(direction, color) {
    U.uSunD.value.fromArray(direction).normalize();
    U.uSunC.value.copy(color);
    sun.color.copy(color);
  }

  // One rectangle that covers the screen, for everything that is painted over the whole picture.
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function paint(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quad, flat);
  }
  const paintMaterial = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({
    vertexShader: POST_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more,
  });

  // Takes a place apart. Its materials are kept until the next place stands (`sweep`), because that one needs mostly the same
  // shaders, and preparing them anew is what takes longest on a phone.
  const old = [];
  function clear(root) {
    scene.remove(root);
    root.traverse(o => { o.geometry?.dispose(); o.skeleton?.dispose(); if (o.material) old.push(o.material); o.dispose?.(); });
  }
  function sweep() { old.forEach(m => m.dispose()); old.length = 0; dropSpares(); }

  const engine = { clear, sweep, canvas, renderer, scene, camera, sun, setSun, U, paint, paintMaterial, phone };
  engine.slow = isSlow(engine); // true: the light version, see speed.js
  engine.shadowSize = U.uSh.value = Math.min(renderer.capabilities.maxTextureSize, engine.slow ? 2048 : phone ? 3072 : 4096);
  return engine;
}
