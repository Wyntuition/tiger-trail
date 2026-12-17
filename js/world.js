// The board world: the trail of tiles, the terrain of the 9 regions, trees and landmarks.
// Built once (it never changes). Looks only: the rules use only `tiles` (type, colour, region).
import { rng } from './platform/core.js';
import { mesh, hex } from './view3d.js';
import { REGIONS } from './tigers.js';

export const COLORS = [
  { name: 'Red', css: '#e84855', rgb: hex('#e84855') },
  { name: 'Yellow', css: '#ffc93c', rgb: hex('#ffc93c') },
  { name: 'Green', css: '#3fbf6a', rgb: hex('#3fbf6a') },
  { name: 'Blue', css: '#3f8ff5', rgb: hex('#3f8ff5') },
  { name: 'Purple', css: '#a16ee8', rgb: hex('#a16ee8') },
];
export const PER = 7;                      // tiles per region
export const TIGER_AT = 3;                 // the tiger tile in each region
export const END = 1 + REGIONS.length * PER; // last tile: the sanctuary
export const PATH_Y = 0.35;                // trail height (above the water at 0)

// Climate events: a tile that moves you or makes you wait. go: spaces (+ ahead, - back), wait: turns.
export const EVENTS = {
  tide: { region: 0, at: 5, go: 2, title: 'High tide!', text: 'The Sundarbans floods with the tide twice a day. Ride it 2 spaces ahead.' },
  monsoon: { region: 1, at: 1, wait: 1, title: 'Monsoon rain!', text: 'Heavy summer rain floods the trail. Wait one turn.' },
  peat: { region: 3, at: 5, wait: 1, title: 'Peat swamp!', text: 'Sumatra has deep, soft peat swamps. Stuck! Wait one turn.' },
  ferry: { region: 4, at: 1, go: 7, title: 'Island ferry!', text: 'Java and Bali are islands. Take the boat 7 spaces ahead.' },
  dust: { region: 7, at: 5, go: -3, title: 'Dust storm!', text: 'Central Asia is dry country. The wind blows you 3 spaces back.' },
  snow: { region: 8, at: 1, wait: 1, title: 'Deep snow!', text: 'Amur winters are long and very cold. Wait one turn.' },
  ice: { region: 8, at: 4, go: 2, title: 'Frozen river!', text: 'In winter the rivers freeze hard. Slide 2 spaces ahead.' },
};

// The tiles. type: start | color | tiger | event | end
export function makeTiles() {
  const tiles = [{ type: 'start', region: 0 }];
  let ci = 0;
  for (let r = 0; r < REGIONS.length; r++) {
    for (let o = 0; o < PER; o++) {
      const ev = Object.keys(EVENTS).find((k) => EVENTS[k].region === r && EVENTS[k].at === o);
      if (o === TIGER_AT) tiles.push({ type: 'tiger', region: r });
      else if (ev) tiles.push({ type: 'event', region: r, event: ev });
      else tiles.push({ type: 'color', region: r, color: ci++ % COLORS.length });
    }
  }
  tiles.push({ type: 'end', region: REGIONS.length - 1 });
  return tiles;
}

/* ---------- layout: a snake of 3 rows through a 3 x 3 grid of regions ---------- */
const ROWZ = [-20, 0, 20], X0 = -28, X1 = 28, TURN = 10;
function trailLine() {
  const pts = [];
  const wig = (x, row) => ROWZ[row] + 3.2 * Math.sin(x * 0.22 + row * 1.7);
  for (let row = 0; row < 3; row++) {
    const dir = row % 2 ? -1 : 1;
    for (let i = 0; i <= 80; i++) { const x = dir > 0 ? X0 + (X1 - X0) * i / 80 : X1 - (X1 - X0) * i / 80; pts.push([x, wig(x, row)]); }
    if (row < 2) {
      // half circle to the next row
      const ex = dir > 0 ? X1 : X0, z0 = wig(ex, row), z1 = wig(ex, row + 1), cz = (z0 + z1) / 2, rz = (z1 - z0) / 2;
      for (let i = 1; i < 30; i++) { const a = -Math.PI / 2 + Math.PI * i / 30; pts.push([ex + dir * Math.cos(a) * TURN, cz + Math.sin(a) * rz]); }
    }
  }
  return pts;
}

// tile positions, evenly spaced along the trail
export function layout(n) {
  const line = trailLine(), acc = [0];
  for (let i = 1; i < line.length; i++) acc.push(acc[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = acc[acc.length - 1], out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const want = total * k / (n - 1);
    while (j < acc.length - 2 && acc[j + 1] < want) j++;
    const f = (want - acc[j]) / ((acc[j + 1] - acc[j]) || 1);
    out.push([line[j][0] + (line[j + 1][0] - line[j][0]) * f, line[j][1] + (line[j + 1][1] - line[j][1]) * f]);
  }
  return { pos: out, line };
}

/* ---------- terrain ---------- */
const GX0 = -48, GX1 = 48, GZ0 = -36, GZ1 = 36, CELL = 3.2;
const NX = Math.round((GX1 - GX0) / CELL), NZ = Math.round((GZ1 - GZ0) / CELL);

function noise2(seed) {
  const r = rng(seed), N = 64, v = [];
  for (let i = 0; i < N * N; i++) v.push(r());
  const at = (i, j) => v[((j & 63) * N) + (i & 63)];
  return (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sz;
  };
}

const LAND = {
  mangrove: { col: '#5f8f48', base: 0.12, amp: 0.5 },
  monsoon: { col: '#9aa64a', base: 0.6, amp: 2.4 },
  rainforest: { col: '#2f8a45', base: 0.5, amp: 1.4 },
  jungle: { col: '#277a40', base: 0.5, amp: 1.8 },
  island: { col: '#4f9a4a', base: 0.5, amp: 1.0 },
  bamboo: { col: '#6fae55', base: 0.7, amp: 2.2 },
  reeds: { col: '#c6ad6a', base: 0.3, amp: 0.4 },
  snow: { col: '#e9eff6', base: 0.6, amp: 2.2 },
};

export function buildWorld(tiles) {
  const { pos, line } = layout(tiles.length);
  const n1 = noise2(11), n2 = noise2(23), r = rng(5);
  const nearest = (x, z) => {
    let best = 1e9, bi = 0;
    for (let i = 0; i < pos.length; i++) { const d = (pos[i][0] - x) ** 2 + (pos[i][1] - z) ** 2; if (d < best) { best = d; bi = i; } }
    return bi;
  };
  const lineDist = (x, z) => {
    let best = 1e9;
    for (let i = 0; i < line.length; i += 2) { const d = (line[i][0] - x) ** 2 + (line[i][1] - z) ** 2; if (d < best) best = d; }
    return Math.sqrt(best);
  };
  const regionAt = (x, z) => tiles[nearest(x, z)].region;
  // height at a grid point
  const H = [], REG = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = GX0 + i * CELL, z = GZ0 + j * CELL, reg = REGIONS[regionAt(x, z)], L = LAND[reg.land];
    const n = n1(x * 0.12, z * 0.12) * 0.7 + n2(x * 0.3, z * 0.3) * 0.3;
    let h = L.base + L.amp * n * n;
    if (reg.land === 'mangrove' && Math.sin(x * 0.55 + n * 3) * Math.cos(z * 0.45) > 0.25) h = -0.6;
    if (reg.land === 'reeds' && Math.abs(Math.sin(x * 0.18) * 6 + z - ROWZ[2] - 7) < 1.6) h = -0.5; // a river
    const d = lineDist(x, z);
    if (reg.land === 'island' && d > 4.5 + n * 5) h = -0.8;
    // mountains at the edge of the world
    const edge = Math.max(0, Math.max(Math.abs(x) - 38, (Math.abs(z) - 26) * 1.2));
    h += edge * edge * 0.35 * (0.6 + n);
    // flat trail
    if (d < 2.6) h = PATH_Y - 0.1 + (h - PATH_Y + 0.1) * Math.max(0, (d - 1.6) / 1.0);
    H.push(h); REG.push(reg);
  }
  const hAt = (i, j) => H[j * (NX + 1) + i];
  const world = mesh();
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x0 = GX0 + i * CELL, z0 = GZ0 + j * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    const h00 = hAt(i, j), h10 = hAt(i + 1, j), h01 = hAt(i, j + 1), h11 = hAt(i + 1, j + 1);
    const reg = REG[j * (NX + 1) + i];
    const tri = (a, b, c) => {
      const avg = (a[1] + b[1] + c[1]) / 3, top = Math.max(a[1], b[1], c[1]), low = Math.min(a[1], b[1], c[1]);
      const P = [a, b, c].map((p) => [p[0], Math.max(0, p[1]), p[2]]);
      let col;
      if (avg < 0) col = hex(reg.land === 'mangrove' ? '#3f7f86' : '#3a86b8');
      else if (top > 7) col = hex('#f4f7fb');
      else if (top - low > 2.6 || top > 4.5) col = hex(reg.land === 'snow' ? '#d6dde6' : '#8a8178');
      else if (low < 0.05 && reg.land !== 'mangrove') col = hex(reg.land === 'snow' ? '#dfe6ee' : '#d9c690');
      else col = hex(LAND[reg.land].col);
      const jit = (r() - 0.5) * 16;
      world.poly(P, [col[0] + jit, col[1] + jit, col[2] + jit]);
    };
    const A = [x0, h00, z0], B = [x1, h10, z0], C = [x1, h11, z1], D = [x0, h01, z1];
    // counter-clockwise from above
    if ((i + j) % 2) { tri(A, D, C); tri(A, C, B); } else { tri(A, D, B); tri(B, D, C); }
  }
  // ground height at any point (bilinear on the grid; water is 0)
  const heightAt = (x, z) => {
    const fi = Math.max(0, Math.min(NX - 0.001, (x - GX0) / CELL)), fj = Math.max(0, Math.min(NZ - 0.001, (z - GZ0) / CELL));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const a = hAt(i, j) + (hAt(i + 1, j) - hAt(i, j)) * u, b = hAt(i, j + 1) + (hAt(i + 1, j + 1) - hAt(i, j + 1)) * u;
    return a + (b - a) * v;
  };

  /* trees and landmarks */
  const props = mesh();
  const regionCentre = REGIONS.map((_, ri) => {
    const ts = tiles.map((t, k) => [t, k]).filter(([t]) => t.region === ri).map(([, k]) => pos[k]);
    return [ts.reduce((s, p) => s + p[0], 0) / ts.length, ts.reduce((s, p) => s + p[1], 0) / ts.length];
  });
  for (let k = 0; k < 230; k++) {
    const x = GX0 + 4 + r() * (GX1 - GX0 - 8), z = GZ0 + 4 + r() * (GZ1 - GZ0 - 8);
    const h = heightAt(x, z), reg = REGIONS[regionAt(x, z)];
    if (h < 0.1 || h > 5 || lineDist(x, z) < 2.8) continue;
    tree(props, reg.land, x, h - 0.1, z, 0.8 + r() * 0.5, r);
  }
  // a volcano behind Sumatra
  const sc = regionCentre[3];
  props.cone(sc[0] + 2, heightAt(sc[0] + 2, sc[1] - 11) - 0.5, sc[1] - 11, 7, 7.5, hex('#6b6660'), 9);
  props.cone(sc[0] + 2, heightAt(sc[0] + 2, sc[1] - 11) + 5.2, sc[1] - 11, 2.4, 1.6, hex('#3f7a3f'), 9);

  /* the trail tiles */
  const board = mesh();
  tiles.forEach((t, k) => {
    const [x, z] = pos[k];
    const big = t.type === 'start' || t.type === 'end';
    const rad = big ? 2.0 : 1.35, top = PATH_Y + 0.28;
    let col;
    if (t.type === 'color') col = COLORS[t.color].rgb;
    else if (t.type === 'tiger') col = REGIONS[t.region].lost ? hex('#9aa0a8') : hex('#ff8a1e');
    else if (t.type === 'event') col = hex('#f4f1e8');
    else if (t.type === 'start') col = hex('#ffffff');
    else col = hex('#ffd23f');
    const side = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62];
    board.prism(x, z, rad, -0.4, top, side, 6, 0.3, col);
    if (t.type === 'tiger') {
      // stripes on the tiger tile
      for (const o of [-0.5, 0, 0.5]) board.poly([[x + o - 0.08, top + 0.01, z - 0.8], [x + o - 0.08, top + 0.01, z + 0.8], [x + o + 0.08, top + 0.01, z + 0.8], [x + o + 0.08, top + 0.01, z - 0.8]], hex('#2a1f1a'), { bias: -0.05 });
    }
    if (t.type === 'event') {
      const ic = { tide: '#3a86b8', monsoon: '#5577aa', peat: '#6b4b2a', ferry: '#3a86b8', dust: '#c49a50', snow: '#9cc7ee', ice: '#7fd0f0' }[t.event];
      board.prism(x, z, 0.62, top, top + 0.04, hex(ic), 4, 0.78);
    }
    if (t.type === 'end') {
      // the sanctuary gate
      board.box(x - 1.5, top + 1.3, z, 0.3, 2.6, 0.3, hex('#8a5a2b'));
      board.box(x + 1.5, top + 1.3, z, 0.3, 2.6, 0.3, hex('#8a5a2b'));
      board.box(x, top + 2.7, z, 3.8, 0.35, 0.45, hex('#ff8a1e'));
      board.box(x, top + 3.0, z, 3.0, 0.2, 0.3, hex('#2a1f1a'));
    }
    if (t.type === 'start') {
      board.box(x - 1.2, top + 0.9, z + 1.0, 0.2, 1.8, 0.2, hex('#8a5a2b'));
      board.box(x - 0.7, top + 1.55, z + 1.0, 0.9, 0.5, 0.08, hex('#ffd23f'));
    }
  });

  // snow for the Amur region (drawn as dots, falling)
  const ac = regionCentre[8];
  const flakes = [];
  for (let k = 0; k < 70; k++) flakes.push([ac[0] + (r() - 0.5) * 30, r() * 9, ac[1] + (r() - 0.5) * 18]);
  return { tiles, pos, world, props, board, heightAt, regionCentre, flakes };
}

function tree(m, land, x, y, z, s, r) {
  const trunk = [110, 78, 50];
  if (land === 'mangrove') {
    m.prism(x, z, 0.12 * s, y, y + 1.0 * s, trunk, 4);
    m.blob(x, y + 1.2 * s, z, 1.0 * s, 0.7 * s, hex('#2f6b35'));
  } else if (land === 'monsoon') {
    m.prism(x, z, 0.14 * s, y, y + 1.6 * s, trunk, 4);
    m.blob(x, y + 1.9 * s, z, 1.1 * s, 0.8 * s, hex(r() < 0.4 ? '#a99b3c' : '#6f8a35'));
  } else if (land === 'rainforest' || land === 'jungle') {
    m.prism(x, z, 0.16 * s, y, y + 2.6 * s, trunk, 4);
    m.blob(x, y + 2.2 * s, z, 1.2 * s, 0.7 * s, hex('#1f6b34'));
    m.blob(x, y + 3.0 * s, z, 0.9 * s, 0.7 * s, hex('#2c8a3e'));
  } else if (land === 'island') {
    m.prism(x, z, 0.1 * s, y, y + 2.2 * s, [150, 120, 80], 4);
    m.blob(x, y + 2.3 * s, z, 1.1 * s, 0.35 * s, hex('#3f9a45'));
  } else if (land === 'bamboo') {
    for (let i = 0; i < 3; i++) m.prism(x + (i - 1) * 0.3, z + (i % 2) * 0.3, 0.08 * s, y, y + (2.2 + i * 0.5) * s, hex('#7fbf4a'), 3);
    m.blob(x, y + 2.6 * s, z, 0.7 * s, 0.4 * s, hex('#5aa040'));
  } else if (land === 'reeds') {
    for (let i = 0; i < 3; i++) m.cone(x + (i - 1) * 0.35, y, z + (i % 2) * 0.3, 0.12 * s, 1.3 * s, hex(i % 2 ? '#b89a50' : '#d1b768'), 3);
  } else if (land === 'snow') {
    m.prism(x, z, 0.12 * s, y, y + 0.6 * s, trunk, 4);
    m.cone(x, y + 0.5 * s, z, 0.9 * s, 1.5 * s, hex('#1f5a40'), 5);
    m.cone(x, y + 1.4 * s, z, 0.65 * s, 1.3 * s, hex('#24664a'), 5);
    m.cone(x, y + 2.3 * s, z, 0.3 * s, 0.5 * s, hex('#f2f6fa'), 5);
  }
}
