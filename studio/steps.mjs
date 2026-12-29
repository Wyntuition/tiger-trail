// The skin of the tiger in three steps: all triangles, fewer, and few. The corners stay where they are, with their paint and
// their bones, so a coarse step has the same coat as the fine one. For hair, shadows, and a tiger that is far away.
// Usage, after pack.py:  npm i meshoptimizer && node studio/steps.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';

const FILE = new URL('../js/assets/tiger-mesh.js', import.meta.url), STEPS = [7000, 3500]; // triangles
const { MESH } = await import(FILE), { low: m } = MESH;
if (!m) throw new Error('the steps are made already: run pack.py first');
await S.ready;
const bytes = (s) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const q = new Uint16Array(bytes(m.p)), p = Float32Array.from(q, (v, i) => m.lo[i % 3] + (v / 65535) * (m.hi[i % 3] - m.lo[i % 3])), count = p.length / 3;
const all = new Uint32Array(new Uint16Array(bytes(m.i))), n = new Int8Array(bytes(m.n)), uv = new Uint16Array(bytes(m.uv)), look = new Float32Array(count * 5);
for (let i = 0; i < count; i++) look.set([n[i * 3] / 127, n[i * 3 + 1] / 127, n[i * 3 + 2] / 127, uv[i * 2] / 65535, uv[i * 2 + 1] / 65535], i * 5);
const less = STEPS.map((want) => {
  const [out, off] = S.simplifyWithAttributes(all, p, 3, look, 5, [0.3, 0.3, 0.3, 1.5, 1.5], null, want * 3, 1, []);
  console.log(`${out.length / 3} triangles, at most ${(off * S.getScale(p, 3) * 1000).toFixed(1)} mm away from the skin`);
  return Buffer.from(new Uint16Array(out).buffer).toString('base64');
});
const text = readFileSync(FILE, 'utf8'), { i, ...rest } = m;
writeFileSync(FILE, text.replace(/^export const MESH = .*$/m, () => `export const MESH = ${JSON.stringify({ ...rest, steps: [i, ...less] })};`));
