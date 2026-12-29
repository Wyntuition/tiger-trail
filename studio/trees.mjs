// Grows the trees with ez-tree (MIT, @dgreenheck/ez-tree 1.1.0) and writes them as small static models.
// Run: node trees.mjs <folder with node_modules/three and node_modules/@dgreenheck/ez-tree>
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }; // the library asks for pictures that we do not need here
const req = createRequire(process.argv[2] + '/x.js');
const THREE = await import(pathToFileURL(req.resolve('three')).href.replace('three.cjs', 'three.module.js'));
const { Tree, TreePreset } = await import(pathToFileURL(process.argv[2] + '/node_modules/@dgreenheck/ez-tree/build/ez-tree.es.js').href);

const KIND = { // preset, height in the game, how wide, near and far detail. bare: how much of the trunk has no branches
  jungle: { from: 'Oak Large', h: 19, wide: 0.6, seeds: [11, 28], near: { kids: [8, 4, 2], leaves: 7, size: 1.9 }, far: { kids: [6, 3, 0], leaves: 7, size: 3.6 }, bare: 0.5, clear: 0.34 },
  mangrove: { from: 'Oak Medium', h: 6.4, wide: 0.9, seeds: [5, 9], near: { kids: [7, 4, 2], leaves: 7, size: 1.45 }, far: { kids: [6, 3, 0], leaves: 7, size: 2.9 }, bare: 0.25, clear: 0.24 },
  sal: { from: 'Ash Large', h: 14, wide: 0.68, seeds: [3, 14], near: { kids: [8, 4, 2], leaves: 7, size: 1.45 }, far: { kids: [7, 3, 0], leaves: 7, size: 3.0 }, bare: 0.3, clear: 0.26 },
  spruce: { from: 'Pine Large', h: 13, wide: 0.72, seeds: [2, 21], near: { kids: [80], leaves: 11, size: 1.25 }, far: { kids: [44], leaves: 6, size: 2.2 }, bare: 0.08, clear: 0.05 },
  birch: { from: 'Aspen Large', h: 10, wide: 0.95, seeds: [4, 8], near: { kids: [8, 4, 2], leaves: 5, size: 1.0 }, far: { kids: [6, 3, 0], leaves: 5, size: 2.0 }, bare: 0.3, clear: 0.28 },
};
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
function pack(p, n, uv, shade, idx) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  p.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  return { lo: lo.map((v) => +v.toFixed(4)), hi: hi.map((v) => +v.toFixed(4)),
    p: b64(Uint16Array.from(p, (v, i) => Math.round(((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3])) * 65535))), n: b64(Int8Array.from(n, (v) => Math.round(v * 127))),
    uv: b64(Uint8Array.from(uv, (v) => Math.round(v * 255))), c: b64(Uint8Array.from(shade, (v) => Math.round(v * 255))), i: b64(Uint16Array.from(idx)) };
}
const out = {}; let total = 0;
for (const [name, K] of Object.entries(KIND)) {
  out[name] = [];
  for (const seed of K.seeds) {
    const both = {};
    let scale = 0;
    for (const lod of ['near', 'far']) {
      const D = K[lod], t = new Tree(), o = JSON.parse(JSON.stringify(TreePreset[K.from] ?? TreePreset)), far = lod === 'far';
      t.createBranchesGeometry = t.createLeavesGeometry = t.createTrellis = () => {};
      o.seed = seed; o.branch.children = Object.fromEntries(D.kids.map((v, i) => [i, v]));
      o.branch.levels = D.kids.filter((v) => v > 0).length;
      if (o.type !== 'evergreen') o.branch.start[1] = Math.max(K.bare, o.branch.start[1] ?? 0);
      o.branch.sections = far ? { 0: 4, 1: 2, 2: 2, 3: 2 } : { 0: 8, 1: 4, 2: 3, 3: 2 };
      o.branch.segments = far ? { 0: 5, 1: 3, 2: 3, 3: 3 } : { 0: 8, 1: 4, 2: 3, 3: 3 };
      o.leaves.count = D.leaves; o.leaves.size *= D.size; o.leaves.billboard = far ? 'single' : 'double';
      t.loadFromJson(o);
      const { branches: W, leaves: L } = t;
      let top = 0; for (let i = 1; i < W.verts.length; i += 3) top = Math.max(top, W.verts[i]);
      scale ||= K.h / top;
      const size = (v, i) => v * scale * (i % 3 === 1 ? 1 : K.wide), wp = W.verts.map(size), all = L.verts.map(size), lp = [], luv = [], li = [];
      for (let q = 0; q < all.length; q += 12) { // no leaves close to the ground
        if (Math.min(all[q + 1], all[q + 4], all[q + 7]) < K.clear * K.h) continue;
        const k = lp.length / 3; li.push(k, k + 1, k + 2, k, k + 2, k + 3); luv.push(0, 1, 0, 0, 1, 0, 1, 1); lp.push(...all.slice(q, q + 12));
      }
      // light the leaves as one soft crown, darker inside and below
      const c = [0, 0, 0]; lp.forEach((v, i) => { c[i % 3] += v / (lp.length / 3); });
      let rad = 0; for (let i = 0; i < lp.length; i += 3) rad = Math.max(rad, Math.hypot(lp[i] - c[0], lp[i + 2] - c[2]));
      let up = 0; for (let i = 1; i < lp.length; i += 3) up = Math.max(up, Math.abs(lp[i] - c[1]));
      const ln = [], ls = [];
      for (let q = 0; q < lp.length; q += 12) {
        const m = [0, 0, 0]; for (let k = 0; k < 12; k++) m[k % 3] += lp[q + k] / 4;
        for (let k = 0; k < 4; k++) {
          const x = lp[q + k * 3], y = lp[q + k * 3 + 1], z = lp[q + k * 3 + 2];
          const v = new THREE.Vector3((x - (name === 'spruce' ? 0 : c[0])) / rad, name === 'spruce' ? 0.45 : (y - c[1]) / up * 0.8 + 0.3, (z - (name === 'spruce' ? 0 : c[2])) / rad);
          const edge = name === 'spruce' ? Math.hypot(m[0], m[2]) / (0.16 * (K.h * 1.02 - m[1]) + 0.12) : Math.hypot((m[0] - c[0]) / rad, (m[1] - c[1]) / up, (m[2] - c[2]) / rad) * 1.15;
          const reach = Math.min(1, edge);
          const low = 0.5 + 0.5 * (m[1] - c[1]) / up; ls.push(Math.min(1, (0.30 + 0.70 * reach * reach) * (0.72 + 0.28 * low)));
          v.normalize(); ln.push(v.x, v.y, v.z);
        }
      }
      const ws = []; for (let i = 0; i < wp.length; i += 3) ws.push(Math.min(1, 0.55 + 0.45 * Math.hypot((wp[i] - c[0]) / rad, (wp[i + 1] - c[1]) / up, (wp[i + 2] - c[2]) / rad)));
      both[lod] = { wood: pack(wp, W.normals, W.uvs, ws, W.indices), leaf: pack(lp, ln, luv, ls, li) };
      total += 1; console.log(name, seed, lod, 'wood', W.indices.length / 3, 'leaf', li.length / 3, 'wide', rad.toFixed(1), 'crown', (c[1] - up).toFixed(1), (c[1] + up).toFixed(1));
    }
    out[name].push(both);
  }
}
fs.writeFileSync(new URL('../js/assets/trees.js', import.meta.url), '// Made by studio/trees.mjs with ez-tree (MIT). Do not edit.\nexport const TREES = ' + JSON.stringify(out) + ';\n');
console.log(total, 'models', fs.statSync(new URL('../js/assets/trees.js', import.meta.url)).size);
