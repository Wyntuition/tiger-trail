// A figure that is made in code from many small meshes costs one drawing for each of them, and that is what makes a phone
// slow. fuse() makes one mesh of all parts that share a material. From the Nightswell boards (crew.js): a crab of 22
// drawings became one of 6. Call it once, when the figure is made.
//
//   const crab = fuse(makeCrab());
//
// A part with a name can move (an arm, a wing), so it stays a part, and what is inside it is fused on its own. So: give a
// name only to what moves, and use the same material for all parts that look the same.
import * as THREE from './lib/three.module.js';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';

const simple = (n) => n.isMesh && n.visible && !n.isSkinnedMesh && !n.isInstancedMesh && !n.isBatchedMesh && !Array.isArray(n.material) && !Object.keys(n.geometry.morphAttributes).length;

// the shape of a part at its place in the figure
function placed(shape, at) {
  const g = shape.clone().applyMatrix4(at);
  if (at.determinant() > 0) return g;
  // a mirrored part: turn its triangles, or we would see them from inside
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i); g.index.setX(i, g.index.getX(i + 2)); g.index.setX(i + 2, a); }
  return g;
}
// all shapes in one. They must have the same data: an index or not, colours or not
function joined(list) {
  const plain = list.some((g) => !g.index) ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list;
  for (const g of plain) for (const name of Object.keys(g.attributes)) if (!plain.every((o) => o.attributes[name])) g.deleteAttribute(name);
  return mergeGeometries(plain);
}

export function fuse(figure) {
  const sets = new Map(); // material -> shapes
  (function take(parent, at) {
    for (const n of [...parent.children]) {
      if (n.name) { fuse(n); continue; }
      n.updateMatrix();
      const here = new THREE.Matrix4().multiplyMatrices(at, n.matrix);
      take(n, here);
      if (n.children.length) continue; // something in it stays, so it stays too
      if (simple(n)) sets.set(n.material, [...(sets.get(n.material) || []), placed(n.geometry, here)]);
      if (simple(n) || n.isGroup) parent.remove(n);
    }
  })(figure, new THREE.Matrix4());
  for (const [material, list] of sets) figure.add(new THREE.Mesh(joined(list), material));
  return figure;
}
