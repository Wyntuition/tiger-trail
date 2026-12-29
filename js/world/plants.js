// Small plants made of picture cards, rocks, and many copies of them at little cost. It knows nothing about a game.
import { THREE } from '../platform/3d/view3d.js';
import { mergeVertices, mergeGeometries } from '../platform/3d/lib/BufferGeometryUtils.js';
import { rng } from '../platform/core.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
function shape(P, N, T, C, I) {
  const g = new THREE.BufferGeometry(), at = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  at('position', P, 3); at('normal', N, 3); at('uv', T, 2); at('color', C, 3); g.setIndex(I);
  return g;
}
// n cards. at(i, r) gives the place of a card, the way it faces (out), its size, and how much light gets there (shade)
export function cards(n, seed, at) {
  const P = [], N = [], T = [], C = [], I = [], r = rng(seed), o = new THREE.Object3D(), v = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const { p, out, size, up = size, shade = 1, rot } = at(i, r);
    o.position.copy(p);
    if (rot) o.rotation.copy(rot); else { o.lookAt(v.copy(p).add(out)); o.rotateX((r() - 0.5) * 1.3); o.rotateY((r() - 0.5) * 1.3); o.rotateZ(r() * 6.3); }
    o.updateMatrix();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(a * size * 0.5, b * up * 0.5, 0).applyMatrix4(o.matrix);
      const s = Array.isArray(shade) ? shade[b > 0 ? 1 : 0] : shade;
      P.push(v.x, v.y, v.z); N.push(out.x, out.y, out.z); T.push((a + 1) / 2, (b + 1) / 2); C.push(s, s, s);
    }
    const k = i * 4; I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return shape(P, N, T, C, I);
}
export const bush = (n, rx, ry, size, seed) => cards(n, seed, (i, r) => {
  const y = 1 - 1.25 * ((i + 0.5) / n), a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)), d = 0.55 + 0.45 * Math.sqrt(r());
  const p = V(Math.cos(a) * q * rx * d, ry * (0.35 + y * d * 0.8), Math.sin(a) * q * rx * d), out = V(Math.cos(a) * q, y * 0.9 + 0.35, Math.sin(a) * q).normalize();
  return { p, out, size: size * (0.8 + r() * 0.5), shade: (0.35 + 0.65 * smooth(y * 0.6 + 0.6)) * d };
});
// a plant with leaves that bend in an arch. parts: how many pieces each leaf has
export function fronds(n, len, wide, seed, { lift = 1.15, parts = 5 } = {}) {
  const P = [], N = [], T = [], C = [], I = [], r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r() * 0.5, long = len * (0.75 + r() * 0.4), bend = 1.5 + r() * 0.6, ca = Math.cos(a), sa = Math.sin(a), k0 = P.length / 3;
    let x = 0, y = 0, t = lift - r() * 0.35;
    for (let s = 0; s <= parts; s++) {
      const nx = -Math.sin(t) * ca, ny = Math.cos(t), nz = -Math.sin(t) * sa, c = 0.42 + 0.58 * (s / parts);
      for (const e of [-1, 1]) {
        P.push(ca * x - sa * e * wide * 0.5, y, sa * x + ca * e * wide * 0.5); N.push(nx * 0.5, Math.abs(ny) * 0.5 + 0.6, nz * 0.5);
        T.push((e + 1) / 2, s / parts); C.push(c, c, c);
      }
      x += Math.cos(t) * long / parts; y += Math.sin(t) * long / parts; t -= bend / parts;
    }
    for (let s = 0; s < parts; s++) { const k = k0 + s * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  return shape(P, N, T, C, I);
}
// a tuft of grass: crossed pictures, lit from above
export const tuft = (n, w, h) => cards(n, 7, (i, r) => ({
  p: V((r() - 0.5) * w * 0.5, h * 0.5, (r() - 0.5) * w * 0.5), rot: new THREE.Euler((r() - 0.5) * 0.3, (i / n) * Math.PI + r() * 0.4, 0, 'YXZ'),
  out: V(0, 1, 0), size: w, up: h, shade: [0.5, 1.05],
}));
// a rock with flat broken sides. fine: 2 is a pebble, 5 is a rock, 9 is a rock that you look at from near. noise(x, z): 0..1
const SIDES = [[0.8, 0.5, 0.2, 0.74], [-0.5, 0.75, 0.4, 0.70], [0.1, 0.4, -0.9, 0.76], [-0.85, 0.1, -0.4, 0.78], [0.3, 0.2, 0.95, 0.75]];
export function rock(s, fine, noise) {
  const ico = new THREE.IcosahedronGeometry(1, fine); ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico), p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 0.78 + 0.42 * noise(v.x * 1.4 + s + v.y, v.z * 1.4 + v.y * 0.7);
    for (const [a, b, c, d] of SIDES) {
      const q = v.x * Math.cos(s) * a - v.z * Math.sin(s) * a + v.y * b + (v.z * Math.cos(s) + v.x * Math.sin(s)) * c;
      if (q * k > d) k = d / q + (k - d / q) * 0.12;
    }
    k += 0.05 * (noise(v.x * 5 + s, v.z * 5 + v.y * 4) - 0.5) + 0.022 * (noise(v.x * 13, v.z * 13 + v.y * 11) - 0.5);
    v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  return g;
}

// one shape of many copies of a shape: roots round a trunk. place(o, k) puts copy k
export function several(geo, n, place) {
  return mergeGeometries(Array.from({ length: n }, (_, k) => {
    const o = new THREE.Object3D();
    place(o, k); o.updateMatrix();
    return geo.clone().applyMatrix4(o.matrix);
  }));
}

// a crown of picture cards with half of the cards, each one larger: for trees that are far away
export function fewer(geo, size = 1.38) {
  const g = geo.clone(), p = g.attributes.position, index = [], mid = V(0, 0, 0), v = V(0, 0, 0);
  for (let k = 0; k + 3 < p.count; k += 8) {
    mid.set(0, 0, 0);
    for (let i = 0; i < 4; i++) mid.add(v.fromBufferAttribute(p, k + i));
    mid.multiplyScalar(0.25);
    for (let i = 0; i < 4; i++) { v.fromBufferAttribute(p, k + i).sub(mid).multiplyScalar(size).add(mid); p.setXYZ(k + i, v.x, v.y, v.z); }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  g.setIndex(index);
  return g;
}

const dummy = new THREE.Object3D(), colour = new THREE.Color();
// Many copies in groups along x, so that a group that the camera cannot see costs nothing.
//   list: [x, height, z, 0..1] for each copy. place(o, item, i) moves, turns and scales it. tints: colours, one after the other
//   wide: m of a group. most: m: a group that is further from the camera is not drawn (see `small` in look.js)
export function copies(scene, geo, mat, list, place, tints, { shadow = true, wide = 15, most = Infinity } = {}) {
  const groups = new Map();
  list.forEach((p, i) => { const k = Math.floor(p[0] / wide); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([p, i]); });
  return [...groups.values()].map((group) => {
    const m = new THREE.InstancedMesh(geo, mat, group.length);
    m.castShadow = shadow; m.receiveShadow = true;
    group.forEach(([p, i], n) => {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, i * 2.4, 0); dummy.scale.setScalar(1);
      place(dummy, p, i); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix);
      m.setColorAt(n, colour.set(tints[i % tints.length]).offsetHSL(0, 0, (p[3] - 0.5) * 0.08));
    });
    m.computeBoundingSphere(); m.userData.most = most;
    scene.add(m);
    return m;
  });
}
