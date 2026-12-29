// The wood of each tree with fewer triangles, for trees that are far away and for shadows. The corners stay where they are,
// so only a short list of triangles comes on top: far.wood.few.
// Usage, after trees.mjs:  npm i meshoptimizer && node studio/fewer.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';

const FILE = new URL('../js/assets/trees.js', import.meta.url), WANT = 160; // triangles
const { TREES } = await import(FILE);
await S.ready;
const bytes = (s) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
for (const [name, models] of Object.entries(TREES)) {
  models.forEach(({ far: { wood: m } }, v) => {
    const p = Float32Array.from(new Uint16Array(bytes(m.p)), (x, i) => m.lo[i % 3] + (x / 65535) * (m.hi[i % 3] - m.lo[i % 3]));
    const all = new Uint32Array(new Uint16Array(bytes(m.i))), [few, off] = S.simplify(all, p, 3, WANT * 3, 1);
    m.few = Buffer.from(new Uint16Array(few).buffer).toString('base64');
    console.log(name, v, `${all.length / 3} -> ${few.length / 3} triangles, at most ${(off * S.getScale(p, 3) * 100).toFixed(1)} cm away`);
  });
}
const [head] = readFileSync(FILE, 'utf8').split('export const');
writeFileSync(FILE, `${head}export const TREES = ${JSON.stringify(TREES)};\n`);
