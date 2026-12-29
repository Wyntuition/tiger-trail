// Many things that stand on the land: trees, bushes, rocks. Near the player each one has its full model, further away a
// lighter one, what the camera cannot see is not drawn, and only a light model throws shadows. All things that have the same
// model are one drawing. It knows nothing about a game.
//   const field = makeField(world, 30);            30 m from the player nothing throws a shadow
//   field.add({
//     list: [[x, height, z, 0..1, ...], ...],      where the things are
//     place(o, item, i) { ... },                   moves, turns and scales thing i
//     mats: [trunk, leaves],                       a model has one shape for each material
//     steps: [[21, [wood, leaf]], [125, [wood, leaf]]],     the model up to 21 m, up to 125 m. Nothing is drawn after the last
//     shade: [wood, leaf],                         the model that throws the shadow (may be left out)
//     tints: ['#d9cf8a', ...], vary: 0.08,         colours for the last material, one after the other, a little lighter or darker
//     tall: 7, round: 12,                          its middle is so high over the ground, and it fits in a ball of 12 m
//   });
//   field.look(camera, at)                         in pose(). It chooses again only after the camera moved or turned
import { THREE, SHADE } from '../platform/3d/view3d.js';

const MOVED = 1, TURNED = Math.cos(0.09); // m and rad: then it chooses again
const AHEAD = 0.13; // it looks so far past the edge of the picture (a part of the distance), so that nothing comes too late

export function makeField({ scene }, reach) {
  const kinds = [], view = new THREE.Frustum(), m = new THREE.Matrix4(), ball = new THREE.Sphere(), o = new THREE.Object3D();
  const was = { eye: new THREE.Vector3(1e9, 0, 0), at: new THREE.Vector3(), way: new THREE.Vector3() }, way = new THREE.Vector3();
  const many = (geo, mat, n, tint) => {
    const g = new THREE.InstancedMesh(geo, mat, n);
    g.frustumCulled = false; g.receiveShadow = true;
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix();
    for (let i = 0; i < n; i++) { g.setMatrixAt(i, o.matrix); if (tint) g.setColorAt(i, tint[i]); }
    g.count = 1; // the view draws one of each before the run
    scene.add(g);
    return g;
  };
  // the first n of them are the ones that you see now
  const send = (attribute, n) => { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * attribute.itemSize); attribute.needsUpdate = true; };
  const done = (group, n) => {
    for (const g of group) {
      g.visible = n > 0; g.count = Math.max(1, n);
      if (n) { send(g.instanceMatrix, n); if (g.instanceColor) send(g.instanceColor, n); }
    }
  };
  function choose(k, eye, to) {
    const n = k.steps.map(() => 0);
    let dark = 0;
    k.list.forEach(([x, h, z], i) => {
      const d = Math.hypot(x - to.x, z - to.z), far = Math.hypot(x - eye.x, z - eye.z);
      if (k.shade && d < reach) { for (const g of k.shade) g.setMatrixAt(dark, k.at[i]); dark++; }
      ball.center.set(x, h + k.tall, z); ball.radius = k.round + MOVED + far * AHEAD;
      if (!view.intersectsSphere(ball)) return;
      const s = k.steps.findIndex(([upTo]) => Math.min(d, far) < upTo);
      if (s < 0) return;
      const group = k.steps[s][1];
      for (const g of group) { g.setMatrixAt(n[s], k.at[i]); if (g.instanceColor) g.setColorAt(n[s], k.tint[i]); }
      n[s]++;
    });
    k.steps.forEach(([, group], s) => done(group, n[s]));
    if (k.shade) done(k.shade, dark);
  }
  return {
    add({ list, place, mats, steps, shade = null, tints, vary = 0.08, tall = 0, round = 1 }) {
      const at = list.map((p, i) => {
        o.position.set(0, 0, 0); o.rotation.set(0, i * 2.4, 0); o.scale.setScalar(1);
        place(o, p, i); o.updateMatrix();
        return o.matrix.clone();
      });
      const tint = list.map((p, i) => new THREE.Color(tints[i % tints.length]).offsetHSL(0, 0, (p[3] - 0.5) * vary)), last = mats.length - 1;
      const group = (model, colours) => model.map((geo, j) => many(geo, mats[j], list.length, colours && j === last ? tint : null));
      const kind = { list, at, tint, tall, round, steps: steps.map(([upTo, model]) => [upTo, group(model, true)]), shade: shade && group(shade, false) };
      for (const g of kind.shade || []) { g.castShadow = true; g.layers.set(SHADE); }
      kinds.push(kind);
    },
    look(camera, to) {
      const eye = camera.position;
      camera.getWorldDirection(way);
      if (was.eye.distanceTo(eye) < MOVED && was.at.distanceTo(to) < MOVED && was.way.dot(way) > TURNED) return;
      was.eye.copy(eye); was.at.copy(to); was.way.copy(way);
      view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const k of kinds) choose(k, eye, to);
    },
  };
}
