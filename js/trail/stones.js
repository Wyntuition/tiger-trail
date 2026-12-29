// What the game puts on the land: the stones of the trail, the gate at home, a sign to find with a scent that leads to it,
// and the light over the two stones that your cards reach. Looks only.
import { THREE } from '../platform/3d/view3d.js';
import { mergeGeometries } from '../platform/3d/lib/BufferGeometryUtils.js';
import { fuse } from '../platform/3d/fuse.js';
import { FLAT, N, SPOTS, TOP, height, stoneSize, vnoise } from './land.js';
import { TILES } from './rules.js';
import { SIGNS } from './facts.js';
import { picture } from '../world/pictures.js';

export const COLOURS = [{ name: 'Red', css: '#e0483e' }, { name: 'Gold', css: '#efb32c' }, { name: 'Green', css: '#3fae62' }, { name: 'Blue', css: '#3b86d8' }, { name: 'Violet', css: '#9466d6' }];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), std = (o) => new THREE.MeshStandardMaterial(o);
const mesh = (geo, mat, act = () => {}) => { const m = new THREE.Mesh(geo, mat); act(m); return m; };
function canvas(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/* ---------- the trail ---------- */
// a flat stone with a round, uneven edge
const EDGE = [[1.03, -0.3], [1.02, -0.06], [1, 0.02], [0.965, 0.075], [0.9, 0.095], [0.55, 0.1], [0, 0.1]];
function slab(r, s, round) {
  const g = new THREE.LatheGeometry(EDGE.map(([x, y]) => new THREE.Vector2(x * r, y)), round), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), d = Math.hypot(x, z) / r;
    const k = 1 + 0.035 * clamp((d - 0.6) / 0.4, 0, 1) * (Math.sin(a * 3 + s) + 0.6 * Math.sin(a * 7 + s * 2) + 0.4 * Math.sin(a * 13 + s * 5));
    p.setX(i, x * k); p.setZ(i, z * k); uv.setXY(i, (x + s) * 0.4, (z + p.getY(i) * 1.5) * 0.4);
  }
  g.computeVertexNormals();
  return g;
}
// old paint: thick in the middle, chipped at the edge
const paint = () => canvas(256, (g, S) => {
  const im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, d = Math.hypot(u - 0.5, v - 0.5) * 2, ring = Math.abs(d - 0.80) < 0.022 ? 0.75 : 0, k = (y * S + x) * 4;
    const n = vnoise(u * 26, v * 26) * 0.5 + vnoise(u * 61 + 7, v * 61) * 0.3 + vnoise(u * 9 + 3, v * 9) * 0.35;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = 205 + 50 * vnoise(u * 40, v * 40 + 9);
    im.data[k + 3] = 255 * clamp((1.18 - n * 0.62 - ring - Math.max(0, d - 0.86) * 9) * 3.2 - 1.2, 0, 1) * 0.93;
  }
  g.putImageData(im, 0, 0);
});
const PAW = [[64, 82, 27, 21], [30, 56, 10, 14], [51, 36, 10, 15], [77, 36, 10, 15], [98, 56, 10, 14]];
const paw = () => canvas(128, (g) => { g.fillStyle = '#2a1608'; for (const [x, y, a, b] of PAW) { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); } });

export function makeTrail(scene, light) {
  const rep = { repeat: [1, 1] }, normalMap = picture('ground-rock-n', { ...rep, colour: false });
  const stone = std({ color: '#e8dfcf', map: picture('ground-rock', rep), normalMap, roughness: 0.92 });
  const over = { transparent: true, depthWrite: false, polygonOffset: true }, normalScale = new THREE.Vector2(0.5, 0.5);
  const face = std({ vertexColors: true, map: paint(), normalMap, normalScale, roughness: 0.62, polygonOffsetFactor: -1, ...over });
  const print = std({ map: paw(), roughness: 0.8, polygonOffsetFactor: -3, ...over }), c = new THREE.Color(), prints = [];
  // eight stones are one shape, so that the part of the trail that you do not see costs nothing
  for (let from = 0; from < N; from += 8) {
    const rims = [], faces = [];
    for (let i = from; i < Math.min(N, from + 8); i++) {
      const t = TILES[i], s = SPOTS[i], r = stoneSize(i), big = r > 2;
      rims.push(slab(r, i * 1.7, light ? 26 : 56).translate(s.x, FLAT, s.z));
      const g = new THREE.CircleGeometry(r * 0.93, light ? 24 : 48).rotateZ(i * 2.1).rotateX(-Math.PI / 2).translate(s.x, FLAT + TOP + 0.004, s.z);
      c.set(t.special === 'tiger' ? '#f08a2a' : big ? '#f3ead6' : COLOURS[t.colour].css);
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c.toArray()).flat(), 3));
      faces.push(g);
      if (t.special === 'tiger') prints.push(new THREE.PlaneGeometry(1.7, 1.7).rotateZ(s.dir - Math.PI / 2).rotateX(-Math.PI / 2).translate(s.x, FLAT + TOP + 0.012, s.z));
    }
    scene.add(mesh(mergeGeometries(rims), stone, (m) => { m.castShadow = m.receiveShadow = true; }), mesh(mergeGeometries(faces), face, (m) => { m.receiveShadow = true; }));
  }
  scene.add(mesh(mergeGeometries(prints), print, (m) => { m.receiveShadow = true; m.renderOrder = 1; }));

  // home: a wooden gate with a warm light behind it
  const e = SPOTS[N - 1], wood = std({ color: '#c9a98a', map: picture('bark'), normalMap: picture('bark-n', { colour: false }), roughness: 0.9 }), gate = new THREE.Group();
  for (const s of [-1, 1]) gate.add(mesh(new THREE.CylinderGeometry(0.22, 0.3, 5.2, 10), wood, (m) => m.position.set(0, 2.6, s * 2.9)));
  for (const [y, w] of [[5.1, 7.6], [4.3, 6.4]]) gate.add(mesh(new THREE.BoxGeometry(0.3, 0.32, w), wood, (m) => { m.position.y = y; }));
  fuse(gate);
  gate.children[0].castShadow = true;
  gate.position.set(e.x + Math.cos(e.dir) * 2.4, FLAT, e.z - Math.sin(e.dir) * 2.4); gate.rotation.y = e.dir;
  const lamp = new THREE.PointLight('#ffb45a', 30, 14);
  lamp.position.y = 3.6;
  gate.add(lamp);
  scene.add(gate);
}

/* ---------- a sign: a mark in the world, a glow, and a scent on the air ---------- */
const TOES = [[0, 0, 0.115, 0.14], [0.16, -0.12, 0.05, 0.042], [0.21, -0.042, 0.055, 0.042], [0.21, 0.042, 0.055, 0.042], [0.16, 0.12, 0.05, 0.042]];
const DUST = 46;
const soft = () => canvas(64, (g) => {
  const q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, 64, 64);
});
export function makeSign(scene) {
  const dark = std({ color: '#2b2118', roughness: 1 }), bark = std({ color: '#75604c', roughness: 1 }), raw = std({ color: '#e0bd8c', roughness: 0.9 });
  const pad = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), group = () => new THREE.Group();
  const props = { prints: group(), scratch: group(), rest: group() }, { prints, scratch, rest } = props, sign = group();
  for (let i = 0; i < 6; i++) for (const [x, z, a, b] of TOES) prints.add(mesh(pad, dark, (m) => { m.position.set(x - 1.3 + i * 0.52, 0.035, z + (i % 2 ? 0.2 : -0.2)); m.scale.set(a, 1, b); }));
  scratch.add(mesh(new THREE.CylinderGeometry(0.34, 0.46, 6, 12), bark, (m) => { m.position.y = 2.8; }));
  for (let i = 0; i < 4; i++) {
    const a = -0.42 + i * 0.28;
    const line = new THREE.BoxGeometry(0.03, 0.95 - (i % 2) * 0.2, 0.05);
    scratch.add(mesh(line, raw, (m) => { m.position.set(-Math.cos(a) * 0.4, 1.75 + (i % 2) * 0.08, Math.sin(a) * 0.4); m.rotation.set(0.1, a, 0.03); }));
  }
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4, d = 0.75 + (i % 5) * 0.09;
    rest.add(mesh(new THREE.ConeGeometry(0.035, 0.7, 4), i % 3 ? raw : bark, (m) => {
      m.position.set(Math.cos(a) * d, 0.09, Math.sin(a) * d * 0.8); m.rotation.set(0, -a, -1.25 - (i % 4) * 0.08);
    }));
  }
  rest.add(mesh(pad, dark, (m) => { m.scale.set(0.8, 1, 0.62); m.position.y = 0.04; }));
  for (const p of Object.values(props)) { fuse(p); p.traverse((o) => { o.castShadow = o.receiveShadow = true; }); sign.add(p); }
  const gold = { color: '#ffcf5a', transparent: true, depthWrite: false };
  const halo = mesh(new THREE.RingGeometry(1.35, 1.55, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...gold, side: THREE.DoubleSide }), (m) => { m.position.y = 0.1; });
  sign.add(halo);
  const air = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(DUST * 3), 3)), p = air.attributes.position;
  const scent = new THREE.Points(air, new THREE.PointsMaterial({ ...gold, map: soft(), size: 0.42, blending: THREE.AdditiveBlending, fog: false }));
  scent.frustumCulled = false;
  scene.add(sign, scent);

  // goal: the sign to find, or null. from: [x, y, z] of the tiger. strong: 0..1, how well you see the scent
  return (goal, from, t, water, strong) => {
    sign.visible = !!goal; scent.visible = !!goal && strong > 0;
    if (!goal) return;
    const { prop } = SIGNS[goal.zone][goal.sign], at = SPOTS[goal.near], tree = prop === 'scratch';
    for (const k in props) props[k].visible = k === prop;
    sign.position.set(goal.x, goal.h, goal.z);
    sign.rotation.y = tree ? Math.atan2(-(goal.z - at.z), goal.x - at.x) : goal.near;
    halo.scale.setScalar(tree ? 1.1 : 1); halo.material.opacity = 0.45 + 0.3 * Math.sin(t * 3);
    for (let i = 0; i < DUST; i++) {
      const f = (i / DUST + t * 0.07) % 1, x = from[0] + (goal.x - from[0]) * f, z = from[2] + (goal.z - from[2]) * f, w = Math.sin(f * 9 + t) * 0.5 * Math.sin(f * Math.PI);
      p.setXYZ(i, x + w, Math.max(height(x, z), water) + 0.35 + 0.3 * Math.sin(i * 1.7 + t * 1.5), z + w);
    }
    p.needsUpdate = true; scent.material.opacity = strong;
  };
}

/* ---------- light over the stones that your cards reach ---------- */
export function makeMarks(scene) {
  const beam = new THREE.CylinderGeometry(1.3, 1.34, 2.2, 32, 1, true).translate(0, 1.1, 0), at = beam.attributes.position, c = [];
  for (let i = 0; i < at.count; i++) { const v = at.getY(i) > 1 ? 0 : 1; c.push(v, v, v); }
  beam.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const list = [0, 1].map(() => mesh(beam, new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, vertexColors: true,
  }), (m) => scene.add(m)));
  // stones: [{ tile, colour }] or []
  return (stones, t) => list.forEach((m, i) => {
    const o = stones[i];
    m.visible = !!o;
    if (!o) return;
    m.position.set(SPOTS[o.tile].x, FLAT + TOP, SPOTS[o.tile].z);
    m.material.color.set(COLOURS[o.colour].css); m.material.opacity = 0.2 + 0.08 * Math.sin(t * 2.5 + i * 2);
  });
}
