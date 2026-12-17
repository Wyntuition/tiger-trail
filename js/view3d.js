// A small 3D renderer on a 2D canvas: flat-shaded low-poly faces, painter's sort, fog.
// No WebGL, so it works in every platform art style (kit.begin gives the 2D context).
//
//   const m = mesh()                      a list of faces (world or local space)
//   m.box(...), m.cone(...), m.poly(...)  add faces; each face has one colour
//   const cam = camera(target, yaw, pitch, dist)
//   const r = frame(cam, opts)            start a frame
//   r.add(mesh, transform?)               queue the faces of a mesh
//   r.draw(g)                             sort and draw on context g (logical px)
//
// Colours are [r, g, b] 0..255. Light is fixed (sun from the upper left), so a face's lit
// colour is worked out once, when the face is added.

const VW = 960, VH = 540;
const SUN = norm([-0.45, 0.8, -0.35]);
export const FOCAL = 620;

function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// lit colour for a face normal n: ambient + sun
export function shade(c, n, amb = 0.62) {
  const d = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
  const k = amb + (1 - amb) * d * 1.05;
  return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
}

export function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }

// A mesh: faces with 3 or more points (convex, counter-clockwise seen from the front).
// flag: 2 = never cull (two sided), bias: depth bias (negative draws later, on top).
export function mesh() {
  const m = {
    faces: [],
    poly(pts, col, opt = {}) {
      const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      m.faces.push({ p: pts, c: opt.flat ? col : shade(col, n, opt.amb), two: !!opt.two, bias: opt.bias || 0, a: opt.alpha || 1 });
      return m;
    },
    // axis-aligned box from its centre and size; skip: faces to leave out ('-x','+x','-y','+y','-z','+z')
    box(cx, cy, cz, sx, sy, sz, col, skip = '') {
      const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
      if (!skip.includes('+y')) m.poly([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], col);
      if (!skip.includes('-y')) m.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], col);
      if (!skip.includes('+x')) m.poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], col);
      if (!skip.includes('-x')) m.poly([[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], col);
      if (!skip.includes('+z')) m.poly([[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]], col);
      if (!skip.includes('-z')) m.poly([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], col);
      return m;
    },
    // cone or pyramid: base centre (x, y, z), radius r, height h, n sides
    cone(x, y, z, r, h, col, n = 6, rot = 0) {
      const top = [x, y + h, z];
      for (let i = 0; i < n; i++) {
        const a0 = rot + (i / n) * Math.PI * 2, a1 = rot + ((i + 1) / n) * Math.PI * 2;
        m.poly([[x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], top], col);
      }
      return m;
    },
    // a prism: n-sided column from y0 to y1 (a tile, a trunk, a plinth)
    prism(x, z, r, y0, y1, col, n = 6, rot = 0, topCol = col) {
      const pt = (i, y) => { const a = rot + (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
      const top = [];
      for (let i = n - 1; i >= 0; i--) top.push(pt(i, y1));
      m.poly(top, topCol);
      for (let i = 0; i < n; i++) m.poly([pt(i + 1, y0), pt(i, y0), pt(i, y1), pt(i + 1, y1)], col);
      return m;
    },
    // a low blob (crown of a tree): an octahedron squashed in y
    blob(x, y, z, r, h, col) {
      const P = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]], T = [x, y + h, z], B = [x, y - h * 0.5, z];
      for (let i = 0; i < 4; i++) {
        const a = P[i], b = P[(i + 1) % 4];
        m.poly([b, a, T], col);
        m.poly([a, b, B], col);
      }
      return m;
    },
  };
  return m;
}

// Camera looking at target from yaw (around y) and pitch (down from level), at distance dist.
export function camera(target, yaw, pitch, dist) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = [-Math.sin(yaw) * cp, -sp, -Math.cos(yaw) * cp]; // from eye to target
  const pos = [target[0] - fwd[0] * dist, target[1] - fwd[1] * dist, target[2] - fwd[2] * dist];
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  return { pos, fwd, right, up, pitch, yaw };
}

// Start a frame. opts: { fog: [r,g,b], near, far, cx, cy }
export function frame(cam, opts = {}) {
  const list = [];
  const fog = opts.fog || [200, 220, 240], fogNear = opts.near || 18, fogFar = opts.far || 60;
  const cx = opts.cx || VW / 2, cy = opts.cy || VH / 2, f = opts.focal || FOCAL;
  const [px, py, pz] = cam.pos, R = cam.right, U = cam.up, F = cam.fwd;
  const proj = (x, y, z) => {
    const dx = x - px, dy = y - py, dz = z - pz;
    const zc = dx * F[0] + dy * F[1] + dz * F[2];
    if (zc < 0.3) return null;
    const xc = dx * R[0] + dy * R[1] + dz * R[2], yc = dx * U[0] + dy * U[1] + dz * U[2];
    return [cx + (xc / zc) * f, cy - (yc / zc) * f, zc];
  };
  const r = {
    proj,
    count: 0,
    // add a mesh; tf(point) -> world point (optional); tint: alpha for every face
    add(m, tf, alpha = 1) {
      for (const fc of m.faces) {
        const pts = fc.p, sp = [];
        let zs = 0, zmax = 0, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
        let ok = true;
        for (const p of pts) {
          const w = tf ? tf(p) : p;
          const q = proj(w[0], w[1], w[2]);
          if (!q) { ok = false; break; }
          sp.push(q[0], q[1]);
          zs += q[2]; if (q[2] > zmax) zmax = q[2];
          if (q[0] < minx) minx = q[0]; if (q[0] > maxx) maxx = q[0];
          if (q[1] < miny) miny = q[1]; if (q[1] > maxy) maxy = q[1];
        }
        if (!ok || maxx < 0 || minx > VW || maxy < 0 || miny > VH) continue;
        if (zs / pts.length > fogFar + 4) continue;
        if (!fc.two) {
          // screen winding: counter-clockwise in world = clockwise on a y-down screen
          let a = 0;
          for (let i = 0, n = sp.length; i < n; i += 2) { const j = (i + 2) % n; a += sp[i] * sp[j + 1] - sp[j] * sp[i + 1]; }
          if (a >= 0) continue;
        }
        const d = zs / pts.length;
        const k = Math.max(0, Math.min(1, (d - fogNear) / (fogFar - fogNear)));
        const c = fc.c;
        const col = `rgb(${(c[0] + (fog[0] - c[0]) * k) | 0},${(c[1] + (fog[1] - c[1]) * k) | 0},${(c[2] + (fog[2] - c[2]) * k) | 0})`;
        list.push({ d: d + fc.bias, sp, col, a: fc.a * alpha });
      }
    },
    // a flat marker in screen space at a world point (snow, sparkles): size in px at distance 10
    dot(x, y, z, size, col) {
      const q = proj(x, y, z);
      if (!q || q[0] < 0 || q[0] > VW || q[1] < 0 || q[1] > VH) return;
      list.push({ d: q[2], dot: true, x: q[0], y: q[1], s: size * 10 / q[2], col });
    },
    draw(g, seams = true) {
      list.sort((a, b) => b.d - a.d);
      g.lineJoin = 'round';
      g.lineWidth = 0.9;
      for (const it of list) {
        g.fillStyle = it.col;
        if (it.dot) { g.fillRect(it.x - it.s / 2, it.y - it.s / 2, it.s, it.s); continue; }
        if (it.a < 1) g.globalAlpha = it.a;
        const s = it.sp;
        g.beginPath();
        g.moveTo(s[0], s[1]);
        for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]);
        g.closePath();
        g.fill();
        // a thin edge in the same colour hides the hairline gaps between faces
        if (seams && it.a === 1) { g.strokeStyle = it.col; g.stroke(); }
        if (it.a < 1) g.globalAlpha = 1;
      }
      r.count = list.length;
    },
  };
  return r;
}

// transform for a model: rotate by yaw around y, scale, then move to (x, y, z)
export function place(x, y, z, yaw = 0, s = 1) {
  const c = Math.cos(yaw), si = Math.sin(yaw);
  return (p) => [x + (p[0] * c + p[2] * si) * s, y + p[1] * s, z + (-p[0] * si + p[2] * c) * s];
}
