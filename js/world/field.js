// Many things that stand on the land: trees, bushes, rocks. Near the player each one has its full model, further away a
// lighter one, what the camera cannot see is not drawn, and only a light model throws shadows. All things that have the same
// model are one drawing. What stands between the camera and the player is drawn as glass (look.js).
// It knows nothing about a game.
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
import { GLASS, glass } from './look.js';

const MOVED = 1, TURNED = Math.cos(0.09); // m and rad: then it chooses again
const CLEAR = 3.4 + 2 * MOVED, MOST = 24; // m round the line from the camera to the player, and how many things of one kind can be glass
const AHEAD = 0.13; // it looks so far past the edge of the picture (a part of the distance), so that nothing comes too late

export function makeField({ scene }, reach) {
  const kinds = [], glasses = new Map(), view = new THREE.Frustum(), m = new THREE.Matrix4(), ball = new THREE.Sphere(), o = new THREE.Object3D();
  const was = { eye: new THREE.Vector3(1e9, 0, 0), at: new THREE.Vector3(), way: new THREE.Vector3() }, way = new THREE.Vector3();
  const many = (geo, mat, n, tint, order = 0) => {
    const g = new THREE.InstancedMesh(geo, mat, n);
    g.renderOrder = order;
    g.frustumCulled = false; g.receiveShadow = true;
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix();
    for (let i = 0; i < n; i++) { g.setMatrixAt(i, o.matrix); if (tint) g.setColorAt(i, tint[i]); }
    g.count = 1; // the view draws one of each before the run
    scene.add(g);
    return g;
  };
  // the first n of them are the ones that you see now
  const send = (attribute, n) => { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * attribute.itemSize); attribute.needsUpdate = true; };
  const done = (g, n) => {
    g.visible = n > 0; g.count = Math.max(1, n);
    if (n) { send(g.instanceMatrix, n); if (g.instanceColor) send(g.instanceColor, n); }
  };
  const put = (g, n, k, i) => { g.setMatrixAt(n, k.at[i]); if (g.instanceColor) g.setColorAt(n, k.tint[i]); };
  // how far the parts of a model reach to the side, and where they begin over the ground
  const extent = (geo) => {
    const { array } = geo.attributes.position;
    let wide = 0, low = Infinity;
    for (let i = 0; i < array.length; i += 3) { wide = Math.max(wide, Math.hypot(array[i], array[i + 2])); low = Math.min(low, array[i + 1]); }
    return { wide, low };
  };
  // does this part of thing i stand near the camera, or between the camera and the player?
  function inWay({ wide, low }, matrix, eye, to) {
    const e = matrix.elements, size = Math.hypot(e[0], e[1], e[2]), dx = to.x - eye.x, dz = to.z - eye.z, x = e[12] - eye.x, z = e[14] - eye.z;
    const k = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - dx * k, z - dz * k) < wide * size + CLEAR && e[13] + low * size < Math.max(eye.y, to.y) + CLEAR;
  }
  function choose(k, eye, to) {
    const n = k.steps.map(({ parts }) => parts.map(() => [0, 0]));
    let dark = 0;
    k.list.forEach(([x, h, z], i) => {
      const d = Math.hypot(x - to.x, z - to.z), far = Math.hypot(x - eye.x, z - eye.z);
      if (k.shade && d < reach) { for (const g of k.shade) g.setMatrixAt(dark, k.at[i]); dark++; }
      ball.center.set(x, h + k.tall, z); ball.radius = k.round + MOVED + far * AHEAD;
      if (!view.intersectsSphere(ball)) return;
      const s = k.steps.findIndex(({ upTo }) => Math.min(d, far) < upTo);
      if (s < 0) return;
      k.steps[s].parts.forEach(({ solid, clear, size }, j) => {
        const count = n[s][j];
        if (clear && count[1] < MOST && inWay(size, k.at[i], eye, to)) { for (const g of clear) put(g, count[1], k, i); count[1]++; } else put(solid, count[0]++, k, i);
      });
    });
    k.steps.forEach(({ parts }, s) => parts.forEach(({ solid, clear }, j) => {
      done(solid, n[s][j][0]);
      if (clear) for (const g of clear) done(g, n[s][j][1]);
    }));
    if (k.shade) for (const g of k.shade) done(g, dark);
  }
  return {
    add({ list, place, mats, steps, shade = null, tints, vary = 0.08, tall = 0, round = 1 }) {
      const at = list.map((p, i) => {
        o.position.set(0, 0, 0); o.rotation.set(0, i * 2.4, 0); o.scale.setScalar(1);
        place(o, p, i); o.updateMatrix();
        return o.matrix.clone();
      });
      const tint = list.map((p, i) => new THREE.Color(tints[i % tints.length]).offsetHSL(0, 0, (p[3] - 0.5) * vary)), last = mats.length - 1;
      // only a near model can stand in the way
      const part = (geo, j, s) => {
        const colours = j === last ? tint : null, most = Math.min(MOST, list.length);
        return { solid: many(geo, mats[j], list.length, colours), clear: s < 2 && clears[j].map((mat, i) => many(geo, mat, most, colours, GLASS + i * 0.5)), size: extent(geo) };
      };
      const clears = mats.map((mat) => { if (!glasses.has(mat)) glasses.set(mat, glass(mat)); return glasses.get(mat); });
      const kind = {
        list, at, tint, tall, round, steps: steps.map(([upTo, model], s) => ({ upTo, parts: model.map((geo, j) => part(geo, j, s)) })),
        shade: shade && shade.map((geo, j) => many(geo, mats[j], list.length, null)),
      };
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
