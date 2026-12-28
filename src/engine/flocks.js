// A flock is many copies of one plant. Before drawing it keeps only the copies in view,
// near ones in full detail and far ones simplified, nearest first.
import * as THREE from 'three';

const PER_FRAME = 6; // flocks sorted in one frame, so that no single frame pays for all of them

export class Flocks {
  constructor(engine, parent, leafPicture) {
    this.camera = engine.camera;
    this.parent = parent;
    this.list = [];
    this.next = 0;
    this.usual = this.reach = engine.slow ? .85 : 1; // below 1, plants simplify and vanish sooner
    this.planes = new Float32Array(20); // left, right, top, bottom and far edge of what the camera sees
    this.seen = { yaw: 9, pitch: 9, x: 99, z: 99, left: 0 };
    this.wide = new THREE.PerspectiveCamera();
    this.frustum = new THREE.Frustum();
    this.matrix = new THREE.Matrix4();
    this.leafShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafPicture, alphaTest: .5, side: THREE.DoubleSide });
    // Real crowns are full of small gaps between the leaves. Without these the forest floor would lie in one great shadow, with them it gets flecks of sun.
    this.sunny = { uSunny: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uSunWay: { value: new THREE.Vector3(0, 1, 0) } }; // where the crowns have a gap: a place on the ground and a radius
    this.leafShadow.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.sunny);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere;').replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w_ = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            w_ = instanceMatrix * w_;
          #endif
          vWhere = (modelMatrix * w_).xyz; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere; uniform vec4 uSunny[2]; uniform vec3 uSunWay;');
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        { vec2 q = vMapUv * 150.; if (sin(q.x + 2.1 * sin(q.y * .7)) * sin(q.y + 1.7 * sin(q.x * .6)) > .10) discard;
          for (int i = 0; i < 2; i++) { vec3 o_ = vWhere - uSunny[i].xyz; float l_ = dot(o_, uSunWay); if (length(o_ - uSunWay * l_) < uSunny[i].w * (.88 + .12 * sin(q.x * .35 + q.y * .2))) discard; } }`);
    };
  }

  // items     one entry per copy
  // pose      (item, position, turn, size) => sets where that copy stands
  // near, far lists of { geometry, material, cast, order }; far may be null
  // simplify  distance where `far` takes over;  vanish  distance where copies are left out
  add(items, pose, near, far, { simplify = 1e9, vanish = 1e9, sort = false } = {}) {
    const n = items.length;
    const matrices = new Float32Array(n * 16), balls = new Float32Array(n * 4), wasFar = new Uint8Array(n), distance = new Float32Array(n);

    // one ball around each copy, to test quickly whether it is in view
    const box = new THREE.Box3();
    for (const { geometry } of near) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
    const centre = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
    const position = new THREE.Vector3(), turn = new THREE.Euler(), size = new THREE.Vector3(), q = new THREE.Quaternion(), c = new THREE.Vector3();
    items.forEach((item, i) => {
      pose(item, position, turn, size);
      this.matrix.compose(position, q.setFromEuler(turn), size).toArray(matrices, i * 16);
      c.copy(centre).applyMatrix4(this.matrix);
      balls.set([c.x, c.y, c.z, radius * Math.max(size.x, size.y, size.z)], i * 4);
    });

    const make = (parts, full) => parts.map(({ geometry, material, cast, order }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.castShadow = cast && full;
      if (full) mesh.instanceMatrix.array.set(matrices); else mesh.visible = false;
      if (mesh.castShadow && material.alphaTest) mesh.customDepthMaterial = this.leafShadow;
      this.parent.add(mesh);
      return mesh;
    });
    this.list.push({
      n, matrices, balls, wasFar, distance, simplify, vanish, sort,
      near: make(near, true), far: far ? make(far, false) : null, nearIds: [], farIds: [],
      byDistance: (a, b) => distance[a] - distance[b],
    });
  }

  // lets the sun through the crowns to these places: [[x, y, z, radius], ...], two at most. Before the shadow is drawn
  letSunIn(places, sun) { places.forEach((p, i) => this.sunny.uSunny.value[i].set(...p)); this.sunny.uSunWay.value.set(...sun).normalize(); }

  // for a device that struggles: far plants become simpler
  lean(yes) { this.reach = this.usual * (yes ? .72 : 1); this.forget(); }

  // call when the camera jumps
  forget() { this.seen.x = 99; }

  // decides what is in view; `all` does every flock now, otherwise a few per frame while the camera moves
  sift(all) {
    const { camera, seen, wide, planes } = this, turn = camera.rotation;
    const turned = Math.abs(Math.atan2(Math.sin(turn.y - seen.yaw), Math.cos(turn.y - seen.yaw))) + Math.abs(turn.x - seen.pitch);
    if (all || turned > .035 || Math.hypot(camera.position.x - seen.x, camera.position.z - seen.z) > .4) {
      seen.left = this.list.length;
      seen.yaw = turn.y; seen.pitch = turn.x; seen.x = camera.position.x; seen.z = camera.position.z;
    }
    if (!seen.left) return;

    // a little wider than the real view, so nothing is missing at the edge while the camera turns
    wide.position.copy(camera.position);
    wide.quaternion.copy(camera.quaternion);
    wide.fov = Math.min(110, camera.fov + 16);
    wide.aspect = Math.tan(Math.atan(Math.tan(camera.fov * .00872665) * camera.aspect) + .16) / Math.tan(wide.fov * .00872665);
    wide.near = .05;
    wide.far = 90;
    wide.updateProjectionMatrix();
    wide.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
    for (let i = 0; i < 5; i++) {
      const p = this.frustum.planes[i], at = i * 4;
      planes[at] = p.normal.x; planes[at + 1] = p.normal.y; planes[at + 2] = p.normal.z; planes[at + 3] = p.constant;
    }

    for (let i = all ? this.list.length : Math.min(seen.left, PER_FRAME); i--;) {
      this.next = (this.next + 1) % this.list.length;
      this.choose(this.list[this.next]);
      seen.left--;
    }
  }

  choose(flock) {
    const { n, balls, matrices, wasFar, distance, nearIds, farIds } = flock, { planes, camera } = this;
    const simplify = flock.simplify * this.reach, vanish = flock.vanish * this.reach;
    nearIds.length = farIds.length = 0;
    for (let i = 0; i < n; i++) {
      const b = i * 4, x = balls[b], y = balls[b + 1], z = balls[b + 2], r = balls[b + 3];
      let inside = true;
      for (let k = 0; k < 20; k += 4) if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3] < -r) { inside = false; break; }
      if (!inside) continue;
      const d = distance[i] = Math.hypot(matrices[i * 16 + 12] - camera.position.x, matrices[i * 16 + 14] - camera.position.z);
      if (d > vanish) continue;
      const far = flock.far && d > (wasFar[i] ? simplify * .93 : simplify * 1.05); // two limits, so a copy does not flicker between shapes
      wasFar[i] = far ? 1 : 0;
      (far ? farIds : nearIds).push(i);
    }
    if (flock.sort) { nearIds.sort(flock.byDistance); farIds.sort(flock.byDistance); }
    this.fill(flock.near, nearIds, matrices);
    if (flock.far) this.fill(flock.far, farIds, matrices);
  }

  fill(meshes, ids, matrices) {
    for (const mesh of meshes) {
      mesh.count = ids.length;
      mesh.visible = ids.length > 0;
      if (!ids.length) continue;
      const to = mesh.instanceMatrix.array;
      for (let k = 0; k < ids.length; k++) {
        const from = ids[k] * 16, at = k * 16;
        for (let e = 0; e < 16; e++) to[at + e] = matrices[from + e];
      }
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, ids.length * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() { this.leafShadow.dispose(); this.list.length = 0; }
}
