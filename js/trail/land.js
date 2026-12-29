// The land of the trail: how high it is, where the trail goes, and what stands on it. No drawing here, so that the rules
// can use it: a tiger swims, climbs, and walks round a tree. Four climates from west to east, 60 m each.
// All numbers come from one random list, always in the same order: the world is the same for every player.

export const zoneAt = (x) => Math.max(0, Math.min(3, Math.floor((x + 120) / 60)));
export const pathZ = (x) => 14 * Math.sin(x / 22) + 5 * Math.sin(x / 9 + 1);
export const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
export function random(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

const R = random(42), table = Array.from({ length: 512 }, R);
export function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const h = (a, b) => table[((a * 73 + b * 151) & 511 + 512) % 512];
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * sx, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * sx;
  return a + (b - a) * sz;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;

// how far it is to the middle of the trail (corrected for its slope, so that bends are as wide as straight parts)
export function trailDist(x, z) {
  const s = (14 / 22) * Math.cos(x / 22) + (5 / 9) * Math.cos(x / 9 + 1);
  return Math.abs(z - pathZ(x)) / Math.hypot(1, s);
}
export const FLAT = 0.55; // how high the trail is
const HILLS = [1.0, 7, 2.2, 10], BASE = [0.2, 1.2, 0.8, 1.4];
export function height(x, z) {
  const zi = zoneAt(x), f0 = (x + 120) / 60, f = f0 - Math.floor(f0), nz = Math.min(3, zi + 1), k = smooth((f - 0.82) / 0.18);
  const n = fbm(x * 0.045, z * 0.045);
  const raw = (q) => {
    if (q === 0) return 0.55 + 1.3 * n - 2.1 * smooth((Math.sin(x * 0.21 + n * 4) * Math.cos(z * 0.17) - 0.02) * 4);
    return BASE[q] + HILLS[q] * n * n * 2;
  };
  let h = raw(zi) * (1 - k) + raw(nz) * k;
  const e = Math.max(0, Math.abs(z) - 42);
  h += e * e * 0.05 * (0.6 + n);
  const wide = 3.4 + 12 * smooth((x + 66) / 10); // a narrow bank in the mangroves, an open valley everywhere else
  const t = smooth((trailDist(x, z) - 2.9) / wide);
  return FLAT + (h - FLAT) * t;
}

/* ---------- the stones of the trail ---------- */
export const N = 64, TOP = 0.1; // how many, and how high a stone is
export const stoneSize = (i) => (i === 0 || i === N - 1 ? 2.5 : 1.45);
// { x, z, dir (the way of the trail here), nx, nz (to the side) }, all the same way apart
export const SPOTS = (() => {
  const step = 0.02, far = [0];
  for (let x = -110; x < 110 - step / 2; x += step) far.push(far.at(-1) + Math.hypot(step, pathZ(x + step) - pathZ(x)));
  let k = 0;
  return Array.from({ length: N }, (_, i) => {
    const want = far.at(-1) * i / (N - 1);
    while (k < far.length - 2 && far[k + 1] < want) k++;
    const x = -110 + step * (k + (want - far[k]) / (far[k + 1] - far[k])), s = (pathZ(x + 0.01) - pathZ(x - 0.01)) / 0.02, l = Math.hypot(1, s);
    return { x, z: pathZ(x), dir: Math.atan2(-s, 1), nx: -s / l, nz: 1 / l };
  });
})();
export function nearestSpot(x, z) {
  let b = 0, bd = 1e9;
  for (let i = 0; i < N; i++) { const d = (SPOTS[i].x - x) ** 2 + (SPOTS[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } }
  return b;
}
// the ground under a foot: the land, or a stone
export function groundAt(x, z) {
  const h = height(x, z);
  if (trailDist(x, z) > 3) return h;
  const i = nearestSpot(x, z), s = SPOTS[i];
  return Math.hypot(x - s.x, z - s.z) < stoneSize(i) - 0.05 ? FLAT + TOP : h;
}

/* ---------- plants and rocks ---------- */
// [x, height, z, 0..1] for each one. Trees have a fifth number: how much they lean.
function scatter(count, zone, clear, test = () => true, reach = 60) {
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const x = -120 + zone * 60 + R() * 60, z = reach === 60 ? -60 + R() * 120 : pathZ(x) + (R() * 2 - 1) * reach, h = height(x, z);
    if (trailDist(x, z) < clear || !test(h)) continue;
    out.push([x, h, z, R()]);
  }
  return out;
}
export const MODELS = 2; // there are two models of each tree. Tree i has the model i % MODELS
function trees(list) {
  for (let v = 0; v < MODELS; v++) for (let i = v; i < list.length; i += MODELS) list[i].push((R() - 0.5) * 0.08);
  return list;
}
const near = (h) => h > 0.42;
// do not change the order: each list takes the next numbers of the random list
export const PLANTS = (() => {
  const p = {};
  p.mangrove = trees(scatter(130, 0, 7.5, (h) => h > -0.9 && h < 2.4));
  p.spikes = scatter(2400, 0, 3.6, (h) => h > -0.7 && h < 0.62, 26);
  p.jungle = trees(scatter(150, 1, 8.5, (h) => h > 0.4));
  p.bush = [...scatter(230, 1, 5.5, (h) => h > 0.4, 26), ...scatter(60, 0, 6, (h) => h > 0.6, 24), ...scatter(50, 2, 6, (h) => h > 0.5, 24)];
  p.fern = [...scatter(620, 1, 3.3, (h) => h > 0.3, 24), ...scatter(80, 0, 4, (h) => h > 0.7, 20), ...scatter(60, 2, 4, (h) => h > 0.5, 20)];
  p.palm = scatter(80, 1, 6, (h) => h > 0.4, 26);
  p.fan = scatter(130, 1, 4.6, (h) => h > 0.4, 22);
  p.tall = scatter(3300, 2, 4.7, (h) => h > 0.3 && h < 6);
  p.grass = [scatter(4600, 0, 2.3, near, 15), scatter(5200, 1, 2.3, near, 13), scatter(2400, 2, 2.2, near, 13), scatter(1700, 2, 2.4, near, 14), scatter(520, 3, 2.8, near, 18)];
  p.flower = [0, 1, 2].flatMap((q) => scatter(130, q, 2.7, near, 12));
  p.sal = trees(scatter(75, 2, 8, (h) => h > 0.6));
  p.spruce = trees(scatter(230, 3, 7, (h) => h > 0.4 && h < 14));
  p.birch = trees(scatter(70, 3, 6.5, (h) => h > 0.4 && h < 9));
  p.rock = [0, 1, 2, 3].flatMap((q) => scatter(45, q, 5, (h) => h > 0.3));
  p.pebble = [0, 1, 2, 3].flatMap((q) => scatter(110, q, 2.5, (h) => h > 0.3, 14));
  p.log = [1, 3, 1].flatMap((q) => scatter(9, q, 6.5, (h) => h > 0.4 && h < 6, 22));
  return p;
})();

// what a tiger walks round: a trunk or a rock, as a circle
const WIDE = { mangrove: 0.75, jungle: 0.95, palm: 0.5, sal: 0.75, spruce: 0.7, birch: 0.5, rock: 1.05, log: 1.1 };
const grid = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
for (const kind in WIDE) {
  for (const [x, , z] of PLANTS[kind]) { const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, z, WIDE[kind]]); }
}
function around(x, z, act) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of grid.get(key(x + i * 4, z + j * 4)) || []) act(s); }
export function pushOut(p) {
  around(p.x, p.z, ([x, z, r]) => {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 0.01;
    if (d < r) { p.x += (dx / d) * (r - d) + (dz / d) * 0.004; p.z += (dz / d) * (r - d) - (dx / d) * 0.004; }
  });
}
export function isClear(x, z, gap) { let ok = true; around(x, z, ([a, b, r]) => { if (Math.hypot(a - x, b - z) < r + gap) ok = false; }); return ok; }

// a free place near the trail: not in the water, not on a hill, not in a tree
export function findPlace(k, side, spin = 0) {
  const s = SPOTS[k], clamp = (v, m) => Math.max(-m, Math.min(m, v));
  for (let i = 0; i < 90; i++) {
    const sd = i % 2 ? -side : side, d = 9 + ((i * 7 + spin * 5) % 6), f = 2 + ((i * 5 + spin * 3) % 9) - (i > 40 ? 6 : 0);
    const x = clamp(s.x + s.nx * sd * d + Math.cos(s.dir) * f, 115), z = clamp(s.z + s.nz * sd * d - Math.sin(s.dir) * f, 40), h = height(x, z);
    if (h > 0.45 && h < 6.5 && trailDist(x, z) > 5.5 && isClear(x, z, i > 60 ? 0.8 : 1.4)) return { x, z, h };
  }
  return { x: s.x + s.nx * 3.4, z: s.z + s.nz * 3.4, h: FLAT };
}
