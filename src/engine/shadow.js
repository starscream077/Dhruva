// The sun never moves inside a place. So its shadows are drawn once, when the place is built,
// then kept in the form that the graphics chip reads fastest.
import * as THREE from 'three';

// box: { middle: [x, y, z], left, right, bottom, top, near, far, distance } is the part of the world that gets sharp shadows.
// Returns the kept shadow, so that the place can free it on leaving.
export function drawSunShadow(engine, box) {
  const { renderer, scene, camera, sun, U, shadowSize, paint, paintMaterial } = engine;
  const middle = new THREE.Vector3(...box.middle);
  sun.position.copy(middle).addScaledVector(U.uSunD.value, box.distance);
  sun.target.position.copy(middle);
  Object.assign(sun.shadow.camera, { left: box.left, right: box.right, bottom: box.bottom, top: box.top, near: box.near, far: box.far });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(shadowSize, shadowSize);

  // three.js draws a shadow while it draws a picture, so draw one tiny, plain picture
  const plain = new THREE.MeshBasicMaterial(), tiny = new THREE.WebGLRenderTarget(4, 4);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.needsUpdate = true;
  sun.castShadow = true;
  scene.overrideMaterial = plain;
  renderer.setRenderTarget(tiny);
  renderer.render(scene, camera);
  scene.overrideMaterial = null;

  const kept = new THREE.WebGLRenderTarget(shadowSize, shadowSize, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const depth = kept.depthTexture = new THREE.DepthTexture(shadowSize, shadowSize, THREE.UnsignedShortType); // steps of 1.4 mm are fine enough
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const copy = paintMaterial(`#include <packing>
    varying vec2 vU; uniform sampler2D t; void main() { gl_FragDepth = unpackRGBAToDepth(texture2D(t, vU)); gl_FragColor = vec4(1.); }`,
  { t: { value: sun.shadow.map.texture } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
  paint(copy, kept);
  U.uShadow.value = depth;
  U.uShadowM.value.copy(sun.shadow.matrix);

  // from here on three.js must not think about shadows at all
  sun.shadow.map.dispose();
  sun.shadow.map = null;
  sun.castShadow = false;
  renderer.shadowMap.enabled = false;
  copy.dispose();
  plain.dispose();
  tiny.dispose();
  kept.depthTexture = null; // only the shadow itself stays; the colours that had to be made with it are not needed
  kept.dispose();
  return depth;
}
