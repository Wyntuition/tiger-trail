// Low-poly models: tigers and player pieces. Looks only.
// A model faces +x. Build the still parts once; legs move, so they are built per frame.
import { mesh, hex } from './view3d.js';

// Coat colours per region look. statue: grey stone for an extinct tiger.
const COATS = {
  normal: { fur: hex('#e8832a'), dark: hex('#2a1f1a'), white: hex('#f3ece0') },
  pale: { fur: hex('#eba25a'), dark: hex('#3a2c22'), white: hex('#f6f1e8') }, // Amur: paler, thick winter coat
  deep: { fur: hex('#d0651c'), dark: hex('#1f1712'), white: hex('#efe3d0') }, // Sumatran: darker, close stripes
  statue: { fur: hex('#a7a9ad'), dark: hex('#7d8086'), white: hex('#c4c6ca') },
};

const cache = {};
export function tigerBody(coat = 'normal') {
  if (cache[coat]) return cache[coat];
  const C = COATS[coat], m = mesh();
  // body: rings of fur and stripes along x, so the stripes never fight the body for depth
  const rings = coat === 'deep' ? [0.17, 0.06] : [0.22, 0.07];
  let x = -0.8, i = 0;
  const n = Math.ceil(1.6 / (rings[0] + rings[1])) * 2;
  for (let k = 0; k < n && x < 0.8; k++) {
    const w = Math.min(k % 2 ? rings[1] : rings[0], 0.8 - x);
    const skip = (k === 0 ? '' : '-x') + (x + w >= 0.79 ? '' : '+x');
    m.box(x + w / 2, 0.78, 0, w, 0.46, 0.52, k % 2 ? C.dark : C.fur, skip);
    x += w; i++;
  }
  // belly
  m.box(0, 0.54, 0, 1.3, 0.04, 0.4, C.white, '+y');
  // head, muzzle, nose, ears, eyes
  m.box(1.0, 1.02, 0, 0.44, 0.42, 0.5, C.fur);
  m.box(1.0, 1.235, 0, 0.3, 0.01, 0.06, C.dark, '-y');
  m.box(1.28, 0.92, 0, 0.16, 0.2, 0.32, C.white);
  m.box(1.365, 0.97, 0, 0.02, 0.07, 0.1, C.dark);
  for (const z of [-0.17, 0.17]) {
    m.box(0.93, 1.29, z, 0.1, 0.14, 0.13, C.fur);
    m.box(0.875, 1.29, z, 0.01, 0.08, 0.07, C.white, '+x'); // white spot on the back of the ear
    m.box(1.225, 1.1, z * 0.75, 0.01, 0.06, 0.08, C.dark);
    m.box(1.15, 0.95, z * 1.53, 0.14, 0.16, 0.01, C.white); // cheeks
  }
  // tail
  const tail = [[-0.95, 0.85, 0.22, C.fur], [-1.17, 0.75, 0.22, C.dark], [-1.36, 0.62, 0.18, C.fur], [-1.52, 0.52, 0.14, C.dark]];
  for (const [tx, ty, w, c] of tail) m.box(tx, ty, 0, w, 0.1, 0.1, c);
  cache[coat] = m;
  return m;
}

// legs for a walk phase (radians); still = standing
export function tigerLegs(phase, coat = 'normal', still = false) {
  const C = COATS[coat], m = mesh();
  const legs = [[0.6, -0.17, 0], [0.6, 0.17, Math.PI], [-0.6, -0.17, Math.PI], [-0.6, 0.17, 0]];
  for (const [lx, lz, off] of legs) {
    const sw = still ? 0 : Math.sin(phase + off) * 0.12;
    m.box(lx + sw * 0.5, 0.38, lz, 0.15, 0.36, 0.15, C.fur, '+y');
    m.box(lx + sw, 0.11, lz, 0.17, 0.2, 0.17, C.dark === COATS.statue.dark ? C.fur : C.white, '+y');
  }
  return m;
}

export function plinth() {
  return mesh().prism(0, 0, 1.0, -0.3, 0.25, hex('#8c8f95'), 6, 0, hex('#b9bcc2'));
}

const pawns = {};
// a player piece: a base, a body and a round head
export function pawn(css) {
  if (pawns[css]) return pawns[css];
  const c = hex(css), dark = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7];
  const m = mesh();
  m.prism(0, 0, 0.42, 0, 0.16, dark, 8);
  m.cone(0, 0.16, 0, 0.32, 0.9, c, 8);
  m.blob(0, 0.95, 0, 0.26, 0.26, c);
  m.blob(0, 0.95, 0, 0.26, 0.26, c);
  pawns[css] = m;
  return m;
}
