// A procedural tiger. Faces +x. One smooth body skin that bends at the spine, a sculpted head,
// legs that are solved for each planted foot, and four gaits' worth of motion from one phase.
import * as THREE from 'three';

function rng(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

export const COATS = {
  bengal: { back: '#b9551a', side: '#dd7f2c', belly: '#f4ecdf', stripe: '#17100b', n: 17, w: 1.0, size: 1, ruff: 1 },
  malayan: { back: '#a94c14', side: '#cf6f22', belly: '#efe4d0', stripe: '#130c08', n: 20, w: 0.8, size: 0.92, ruff: 0.98 },
  sumatran: { back: '#a04510', side: '#c9661c', belly: '#ecdfc8', stripe: '#110a07', n: 23, w: 0.85, size: 0.85, ruff: 1.08 },
  amur: { back: '#c47838', side: '#e3a262', belly: '#fbf7f0', stripe: '#33241a', n: 14, w: 0.75, size: 1.1, ruff: 1.16 },
};

/* ---------- skins: a tube through cross-sections. u = 0.25 is the belly, 0.75 the spine ---------- */
function loft(sections, rings, seg = 28, shape = () => 1) {
  const pos = [], uv = [], idx = [], n = sections.length - 1;
  const at = (t, k) => { // smooth curve through the sections
    const f = t * n, i = Math.min(n - 1, Math.floor(f)), q = f - i;
    const p = (j) => sections[clamp(j, 0, n)][k];
    const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
    return b + 0.5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a)));
  };
  for (let r = 0; r <= rings; r++) {
    const t = r / rings, x = at(t, 0), y = at(t, 1), ry = Math.max(0, at(t, 2)), rz = Math.max(0, at(t, 3));
    for (let s = 0; s <= seg; s++) {
      const u = s / seg, a = u * Math.PI * 2, c = Math.cos(a), h = -Math.sin(a), k = shape(t, c, h);
      pos.push(x, y + h * ry * k, c * rz * k); uv.push(u, t);
    }
  }
  const w = seg + 1;
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) {
    const a = r * w + s;
    idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // join the normals where the skin meets itself
  const nm = g.attributes.normal;
  for (let r = 0; r <= rings; r++) {
    const a = r * w, b = a + seg, v = new THREE.Vector3(nm.getX(a) + nm.getX(b), nm.getY(a) + nm.getY(b), nm.getZ(a) + nm.getZ(b)).normalize();
    nm.setXYZ(a, v.x, v.y, v.z); nm.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/* ---------- painted coats ---------- */
function canvasTexture(W, H, paint) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  paint(g, W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
// a tapered, wavy brush stroke through points [x, y, half width]
function stroke(g, pts) {
  const top = [], bot = [];
  pts.forEach(([x, y, w], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    top.push([x - (dy / l) * w, y + (dx / l) * w]); bot.push([x + (dy / l) * w, y - (dx / l) * w]);
  });
  g.beginPath();
  [...top, ...bot.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath(); g.fill();
}
function grain(g, W, H, r, n, long) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,235,205,${0.05 + r() * 0.09})` : `rgba(50,22,6,${0.04 + r() * 0.08})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 1.5, long * (0.5 + r()));
  }
}
function coatBase(g, W, H, c) {
  const k = g.createLinearGradient(0, 0, W, 0);
  k.addColorStop(0, c.side); k.addColorStop(0.1, c.side); k.addColorStop(0.17, c.belly);
  k.addColorStop(0.33, c.belly); k.addColorStop(0.4, c.side); k.addColorStop(0.5, c.side);
  k.addColorStop(0.64, c.back); k.addColorStop(0.86, c.back); k.addColorStop(1, c.side);
  g.fillStyle = k; g.fillRect(0, 0, W, H);
}
const bodyTexture = (c, seed) => canvasTexture(1024, 1024, (g, W, H) => {
  const r = rng(seed * 97 + 5);
  coatBase(g, W, H, c);
  g.fillStyle = c.stripe;
  for (let i = 0; i < c.n; i++) {
    const v = H * (0.96 - 0.8 * ((i + r() * 0.35) / c.n));
    for (const dir of [1, -1]) {
      const y0 = v + r() * 14, len = (0.27 + r() * 0.13) * W, w0 = (7 + r() * 6) * c.w, drift = (r() - 0.5) * 50, split = r() < 0.45 ? 0.3 + r() * 0.3 : 2;
      const line = (from, dy, wk) => {
        const pts = [];
        for (let k = 0; k <= 22; k++) {
          const f = from + (1 - from) * (k / 22), taper = Math.sin(Math.min(1, k / 22 + 0.18) * Math.PI) ** 0.7;
          pts.push([0.75 * W + dir * (f * len + 8), y0 + drift * f + dy * (f - from) + Math.sin(f * 7 + i * 1.7) * 9, w0 * wk * taper + 0.6]);
        }
        for (const off of [0, W, -W]) stroke(g, pts.map(([x, y, w]) => [x + off, y, w]));
      };
      line(0, 0, 1);
      if (split < 1) line(split, 46 * (r() < 0.5 ? -1 : 1), 0.7);
    }
    // short marks low on the side, that reach the white belly
    if (r() < 0.75) for (const dir of [1, -1]) {
      const x0 = (dir > 0 ? 0.08 : 0.42) * W, y0 = v + 20 + r() * 20;
      stroke(g, Array.from({ length: 9 }, (_, k) => [x0 + dir * k * 8, y0 + Math.sin(k * 0.6) * 5, (4.5 * c.w + 1) * Math.sin(((k + 0.5) / 9) * Math.PI)]));
    }
  }
  grain(g, W, H, r, 16000, 10);
});
// head: v = 0 is the back of the skull, v = 1 the nose; u = 0.75 the top
const headTexture = (c, seed) => canvasTexture(1024, 1024, (g, W, H) => {
  const r = rng(seed * 31 + 7), X = (u) => u * W, Y = (v) => (1 - v) * H;
  coatBase(g, W, H, c);
  const blob = (u, v, a, b, col, soft = 0.55) => {
    for (const off of [0, W, -W]) {
      const x = X(u) + off, y = Y(v);
      g.save(); g.translate(x, y); g.scale(a * W, b * H);
      const q = g.createRadialGradient(0, 0, soft, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, `${col}00`);
      g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    }
  };
  blob(0.25, 0.72, 0.21, 0.42, c.belly); // chin, throat
  for (const s of [-1, 1]) {
    blob(0.75 + s * 0.31, 0.45, 0.13, 0.16, c.belly); // cheeks
    blob(0.75 + s * 0.2, 0.87, 0.15, 0.1, c.belly); // muzzle sides
    blob(0.75 + s * 0.125, 0.615, 0.055, 0.04, c.belly); // above the eyes
    blob(0.75 + s * 0.215, 0.6, 0.05, 0.04, c.belly); // under the eyes
  }
  blob(0.75, 0.82, 0.07, 0.16, c.side); // bridge of the nose
  g.fillStyle = c.stripe;
  const line = (pts, w) => {
    const P = pts.map(([u, v], i) => [X(u), Y(v), w * Math.sin(((i + 0.6) / pts.length) * Math.PI) + 0.7]);
    for (const off of [0, W, -W]) stroke(g, P.map(([x, y, h]) => [x + off, y, h]));
  };
  const curve = (a, b, c2, n = 14) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), k = 1 - t;
    return [k * k * a[0] + 2 * k * t * b[0] + t * t * c2[0], k * k * a[1] + 2 * k * t * b[1] + t * t * c2[1]];
  });
  // forehead: arches over the brow, and the middle line
  for (let i = 0; i < 5; i++) {
    const v = 0.31 + i * 0.062, d = 0.115 - i * 0.012 + r() * 0.01;
    for (const s of [-1, 1]) line(curve([0.75 + s * 0.012, v + 0.03], [0.75 + s * d * 0.6, v + 0.05], [0.75 + s * d, v - 0.02]), 9 * c.w);
  }
  line(curve([0.75, 0.3], [0.752, 0.42], [0.75, 0.58]), 7 * c.w);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) line(curve([0.75 + s * 0.02, 0.26 - i * 0.05], [0.75 + s * 0.12, 0.28 - i * 0.05], [0.75 + s * 0.24, 0.22 - i * 0.05]), 8 * c.w);
  // cheeks: curved bars behind the eyes
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const v = 0.5 - i * 0.1;
    line(curve([0.75 + s * 0.19, v + 0.03], [0.75 + s * 0.29, v + 0.045], [0.75 + s * (0.38 + r() * 0.03), v - 0.06]), (11 - i) * c.w);
  }
  // eye rims, mouth line, whisker spots
  for (const s of [-1, 1]) {
    line(curve([0.75 + s * 0.105, 0.665], [0.75 + s * 0.16, 0.6], [0.75 + s * 0.195, 0.52]), 15);
    line(curve([0.75 + s * 0.12, 0.985], [0.75 + s * 0.3, 0.95], [0.75 + s * 0.36, 0.79]), 4);
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(X((0.75 + s * (0.17 + (i % 3) * 0.028)) % 1), Y(0.89 - Math.floor(i / 3) * 0.025), 3, 0, 7); g.fill(); }
  }
  grain(g, W, H, r, 14000, 9);
});
const legTexture = (c, seed, front) => canvasTexture(256, 256, (g, W, H) => {
  const r = rng(seed * 13 + front);
  const k = g.createLinearGradient(0, 0, W, 0);
  k.addColorStop(0, c.side); k.addColorStop(0.36, c.side); k.addColorStop(0.45, c.belly);
  k.addColorStop(0.58, c.belly); k.addColorStop(0.68, c.side); k.addColorStop(1, c.side);
  g.fillStyle = k; g.fillRect(0, 0, W, H);
  g.fillStyle = c.stripe;
  for (let i = 0; i < (front ? 4 : 7); i++) {
    const y = 20 + i * 34 + r() * 8, a = r() < 0.5 ? 0 : 0.62;
    stroke(g, Array.from({ length: 10 }, (_, j) => [(a + j * 0.038) * W, y + Math.sin(j * 0.5 + i) * 5, (front ? 3 : 5) * c.w * Math.sin(((j + 0.5) / 10) * Math.PI) + 0.5]));
  }
  grain(g, W, H, r, 1800, 7);
});
const tailTexture = (c) => canvasTexture(512, 32, (g) => {
  g.fillStyle = c.side; g.fillRect(0, 0, 512, 32);
  g.fillStyle = c.belly; g.fillRect(0, 0, 512, 7);
  g.fillStyle = c.stripe;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(80 + i * 44, 18, 8 + i * 0.6, 22, 0.1, 0, 7); g.fill(); }
  g.fillRect(468, 0, 44, 32);
});

/* ---------- shapes: [x, centre y, half height, half width] ---------- */
const BODY = [
  [-1.14, 1.15, 0.0, 0.0], [-1.1, 1.15, 0.13, 0.11], [-1.0, 1.12, 0.27, 0.23], [-0.84, 1.08, 0.37, 0.31], [-0.62, 1.05, 0.39, 0.335],
  [-0.38, 1.02, 0.355, 0.315], [-0.1, 1.0, 0.35, 0.32], [0.18, 1.0, 0.37, 0.335], [0.45, 1.01, 0.41, 0.345], [0.68, 1.04, 0.43, 0.335],
  [0.88, 1.09, 0.4, 0.3], [1.05, 1.17, 0.345, 0.27], [1.2, 1.25, 0.3, 0.25], [1.34, 1.31, 0.26, 0.235], [1.44, 1.34, 0.17, 0.16], [1.48, 1.35, 0.0, 0.0],
];
const HEAD = [
  [-0.3, 0.0, 0.0, 0.0], [-0.27, 0.0, 0.17, 0.2], [-0.17, 0.01, 0.255, 0.305], [-0.04, 0.02, 0.285, 0.34], [0.08, 0.015, 0.27, 0.315],
  [0.17, -0.015, 0.235, 0.25], [0.25, -0.05, 0.195, 0.2], [0.33, -0.075, 0.17, 0.18], [0.41, -0.085, 0.15, 0.165], [0.475, -0.09, 0.115, 0.13],
  [0.505, -0.085, 0.06, 0.07], [0.51, -0.085, 0.0, 0.0],
];
const limb = (sec, seg = 14) => { // a leg part: hangs down from (0,0,0)
  const g = loft(sec, 14, seg);
  g.rotateZ(-Math.PI / 2);
  return g;
};

export function makeTiger(kind = 'bengal', seed = 3) {
  const c = COATS[kind], amur = kind === 'amur', thick = amur ? 1.1 : 1;
  // the body skin bends: uBend curves the spine to the side, uFlex arches it, uBlade lifts each shoulder
  const U = { uBend: { value: 0 }, uFlex: { value: 0 }, uBlade: { value: new THREE.Vector2() }, uBreath: { value: 0 } };
  const furry = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.82, sheen: 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color(c.belly), envMapIntensity: 0.8 });
  const skin = furry(bodyTexture(c, seed));
  skin.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform float uBend, uFlex, uBreath; uniform vec2 uBlade;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float px = position.x;
      transformed.z += uBend * px * px * sign(px) * 0.5;
      transformed.y += uFlex * (0.45 - px * px);
      float mid = exp(-pow((px - 0.1) * 2.2, 2.0));
      transformed.yz += normal.yz * uBreath * mid;
      float top = smoothstep(0.95, 1.35, position.y);
      float sx = exp(-pow((px - 0.66) * 5.5, 2.0)) * top;
      transformed.y += sx * (exp(-pow((position.z - 0.17) * 7.0, 2.0)) * uBlade.x + exp(-pow((position.z + 0.17) * 7.0, 2.0)) * uBlade.y);`)}`;
  };
  const headMat = furry(headTexture(c, seed));
  const plain = new THREE.MeshStandardMaterial({ color: c.side, roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: c.belly, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0f0b09', roughness: 0.35 });
  const nose = new THREE.MeshStandardMaterial({ color: '#b56a5e', roughness: 0.4 });
  const iris = new THREE.MeshPhysicalMaterial({ color: '#e0a21c', roughness: 0.15, clearcoat: 1, emissive: '#6b4500', emissiveIntensity: 0.35 });

  const tiger = new THREE.Group(), root = new THREE.Group();
  tiger.add(root);
  const mesh = (g, m, parent = root) => { const o = new THREE.Mesh(g, m); o.castShadow = true; parent.add(o); return o; };
  const ball = (r, m, parent, pos, scale) => { const o = mesh(new THREE.SphereGeometry(r, r < 0.05 ? 10 : 16, r < 0.05 ? 8 : 12), m, parent); o.position.set(...pos); if (scale) o.scale.set(...scale); o.castShadow = r > 0.095; return o; };

  mesh(loft(BODY.map(([x, y, a, b]) => [x, y, a * thick, b * thick]), 60, 32), skin).receiveShadow = true;

  /* head */
  const head = new THREE.Group(); head.position.set(1.46, 1.41, 0); head.scale.setScalar(1.04); root.add(head);
  const ruff = (t, co, h) => 1 + (c.ruff - 0.93) * Math.exp(-(((t - 0.27) * 6) ** 2)) * Math.max(0, 0.75 - h) * Math.abs(co);
  mesh(loft(HEAD, 40, 32, ruff), headMat, head);
  ball(0.05, nose, head, [0.492, -0.02, 0], [0.7, 0.62, 1.25]);
  for (const s of [-1, 1]) {
    ball(0.095, white, head, [0.4, -0.115, s * 0.075], [1.05, 0.72, 0.95]); // whisker pads
    const eye = new THREE.Group(); eye.position.set(0.2, 0.085, s * 0.145); eye.rotation.y = -s * 0.62; head.add(eye);
    ball(0.047, dark, eye, [0, 0, 0], [0.7, 0.85, 1.2]);
    ball(0.036, iris, eye, [0.016, 0, 0], [0.75, 0.95, 1]);
    ball(0.016, dark, eye, [0.04, 0.001, 0], [0.5, 1, 1]);
    ball(0.006, new THREE.MeshBasicMaterial({ color: '#ffffff' }), eye, [0.048, 0.012, 0.008]);
    const ear = new THREE.Group(); ear.position.set(-0.1, 0.235, s * 0.2); ear.rotation.set(s * 0.42, -s * 0.35, 0); head.add(ear);
    ball(0.088, dark, ear, [-0.004, 0.005, 0], [0.4, 1, 0.95]);
    ball(0.09, plain, ear, [0.008, -0.012, 0], [0.4, 1, 0.98]);
    ball(0.07, white, ear, [0.024, -0.012, 0], [0.35, 0.95, 0.82]);
    ball(0.028, white, ear, [-0.034, 0.02, 0], [0.35, 1, 1.1]); // the white spot on the back of the ear
    ear.userData.s = s; head.userData[s > 0 ? 'earL' : 'earR'] = ear;
    for (let k = 0; k < 4; k++) {
      const w = mesh(new THREE.CylinderGeometry(0.0015, 0.004, 0.4, 3), white, head);
      w.castShadow = false; w.position.set(0.37 - k * 0.012, -0.1 + k * 0.018, s * 0.27); w.rotation.set(s * (1.72 - k * 0.12), 0, s * 0 + 0.25);
    }
  }
  const jaw = ball(0.12, white, head, [0.33, -0.2, 0], [1.15, 0.5, 0.95]);

  /* legs. Front: elbow, wrist, paw. Hind: knee, hock (heel, off the ground), paw.
     The feet are placed by the gait; the joints are solved for each foot, so a planted foot never slides. */
  const PAW = 0.06, HIP_Y = 1.0;
  const PHASE = { // walk: a foot at a time. trot: diagonal pairs. run: hind feet, then front feet
    walk: { hl: 0, fl: 0.25, hr: 0.5, fr: 0.75 },
    trot: { hl: 0.5, fl: 0, hr: 0, fr: 0.5 },
    run: { hl: 0, fl: 0.46, hr: 0.1, fr: 0.58 },
  };
  const texF = furry(legTexture(c, seed, 1)), texH = furry(legTexture(c, seed, 0));
  const legs = [];
  for (const [x, z, front] of [[0.68, 0.2, 1], [0.68, -0.2, 1], [-0.72, 0.2, 0], [-0.72, -0.2, 0]]) {
    const L1 = front ? 0.5 : 0.5, L2 = front ? 0.53 : 0.48, m = front ? texF : texH;
    const hip = new THREE.Group(); hip.position.set(x, HIP_Y, z * thick); root.add(hip);
    const flip = z > 0 ? 0 : Math.PI; // the pale side of each leg faces in
    const up = mesh(limb(front
      ? [[-0.16, 0, 0, 0], [-0.1, 0, 0.13, 0.08], [0.06, 0, 0.185, 0.12], [0.25, 0, 0.145, 0.108], [L1, 0, 0.1, 0.088], [L1 + 0.05, 0, 0.07, 0.07], [L1 + 0.09, 0, 0, 0]]
      : [[-0.2, 0, 0, 0], [-0.13, 0, 0.17, 0.08], [0.05, 0, 0.255, 0.135], [0.24, 0, 0.2, 0.125], [L1, 0, 0.115, 0.09], [L1 + 0.05, 0, 0.08, 0.07], [L1 + 0.1, 0, 0, 0]]), m, hip);
    up.rotation.y = flip;
    const knee = new THREE.Group(); knee.position.y = -L1; hip.add(knee);
    const low = mesh(limb([[-0.07, 0, 0, 0], [-0.03, 0, 0.09, 0.078], [0.1, 0, front ? 0.095 : 0.1, 0.08], [0.3, 0, 0.07, 0.066], [L2, 0, 0.06, 0.06], [L2 + 0.05, 0, 0, 0]]), m, knee);
    low.rotation.y = flip;
    const paw = new THREE.Group(); paw.position.y = -L2; knee.add(paw);
    let foot = paw;
    if (!front) { // the long foot bone, from the heel down to the toes
      mesh(limb([[-0.05, 0, 0, 0], [-0.02, 0, 0.06, 0.055], [0.12, 0, 0.055, 0.052], [0.24, 0, 0.06, 0.06], [0.28, 0, 0, 0]]), m, paw);
      foot = new THREE.Group(); foot.position.y = -0.25; paw.add(foot);
    }
    ball(0.1, plain, foot, [0.035, 0.0, 0], [1.25, 0.62, 1]);
    for (const [tx, tz] of [[0.125, -0.06], [0.15, -0.021], [0.15, 0.021], [0.125, 0.06]]) ball(0.036, plain, foot, [tx, -0.018, tz], [1.2, 0.95, 0.9]);
    const key = (front ? 'f' : 'h') + (z > 0 ? 'l' : 'r');
    legs.push({ hip, knee, paw, foot, front, L1, L2, z: z > 0 ? 1 : -1, w: PHASE.walk[key], t: PHASE.trot[key], r: PHASE.run[key], down: true });
  }

  /* tail: a chain of joints that trail behind each other */
  const tailMat = furry(tailTexture(c)), tail = [];
  {
    let parent = new THREE.Group(); parent.position.set(-1.07, 1.2, 0); root.add(parent);
    const J = 9, step = 0.145;
    for (let j = 0; j < J; j++) {
      const g = loft([[-0.02, 0, 0.066 - j * 0.0028, 0.066 - j * 0.0028], [step * 0.5, 0, 0.064 - j * 0.0028, 0.064 - j * 0.0028], [step + 0.02, 0, 0.061 - j * 0.0028, 0.061 - j * 0.0028]], 4, 10);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (j + uv.getY(i)) / J, uv.getX(i));
      g.rotateY(Math.PI);
      mesh(g, tailMat, parent);
      tail.push(parent);
      const next = new THREE.Group(); next.position.x = -step; parent.add(next);
      if (j === J - 1) ball(0.042, dark, next, [0.012, 0, 0], [1.4, 1, 1]);
      parent = next;
    }
  }
  const CURL = [0.75, 0.25, 0.12, 0, -0.1, -0.2, -0.25, -0.3, -0.3]; // droop, then a small hook at the end

  // two-bone IK in the leg's plane (x forward, y up), from the hip to a target
  function solve(L, fx, fy) {
    const { L1, L2 } = L, d = clamp(Math.hypot(fx, fy), Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.001);
    const aim = Math.atan2(fx, -fy);
    const a = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)), b = Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2));
    const s = L.front ? -1 : 1; // elbows point back, knees point forward
    L.hip.rotation.z = aim + s * a;
    L.knee.rotation.z = -s * (Math.PI - b);
    return L.hip.rotation.z + L.knee.rotation.z;
  }

  const inv = new THREE.Matrix4(), tv = new THREE.Vector3();
  const st = { phase: 0, amp: 0, trot: 0, run: 0, yaw: 0, yawV: 0, lean: 0, bend: 0, sniff: 0, swim: 0, t: seed * 3.1, look: 0, onStep: null };
  // dt in seconds; speed in world units a second; turn: turning rate (rad/s, + = left); pitch: slope (rad)
  tiger.userData.update = (dt, speed = 0, turn = 0, swim = false, pitch = 0, opts = {}) => {
    st.t += dt;
    const E = (rate) => 1 - Math.exp(-rate * dt), v = speed / tiger.scale.x;
    // gait by speed, blended: walk, trot, run
    st.trot += (smooth((v - 1.8) / 0.8) - st.trot) * E(3);
    st.run += (smooth((v - 3.1) / 0.8) - st.run) * E(3);
    st.swim += ((swim ? 1 : 0) - st.swim) * E(4);
    const T = st.trot * (1 - st.run), Rn = st.run, Wk = 1 - T - Rn;
    const cycle = Wk * Math.min(1.3, 0.95 + 0.12 * v) + T * Math.min(1.5, 1.2 + 0.08 * v) + Rn * Math.min(2.4, 1.6 + 0.16 * v);
    st.phase = (st.phase + (v * dt) / cycle) % 1;
    st.amp += (Math.min(1, v / 0.5) - st.amp) * E(6);
    const P2 = Math.PI * 2, ph = st.phase, A = st.amp;
    const duty = Wk * 0.62 + T * 0.45 + Rn * 0.3 - 0.1 * st.swim * Wk;
    const stride = duty * cycle * A, lift = (0.13 + 0.05 * T + 0.1 * Rn) * A;

    /* body */
    st.sniff += ((opts.sniff ? 1 : 0) - st.sniff) * E(3);
    st.lean += (clamp(-turn * v * 0.05, -0.18, 0.18) - st.lean) * E(4);
    st.bend += (clamp(-turn * 0.2, -0.22, 0.22) - st.bend) * E(4);
    const bob = A * (-0.022 * (Wk + T) * Math.cos(ph * P2 * 2) + 0.055 * Rn * Math.sin(ph * P2 + 0.6));
    const rock = 0.075 * Rn * A * Math.sin(ph * P2 - 1.1);
    st.pitch = (st.pitch || 0) + (pitch - (st.pitch || 0)) * E(5);
    root.rotation.z = st.pitch + rock - 0.05 * st.sniff;
    root.position.y = -0.045 + bob - 0.03 * st.sniff;
    root.rotation.x = st.lean + 0.02 * A * Wk * Math.sin(ph * P2);
    U.uBend.value = st.bend + 0.02 * A * Wk * Math.sin(ph * P2);
    U.uFlex.value = 0.12 * Rn * A * Math.sin(ph * P2 - 2.2);
    U.uBreath.value = 0.006 * (1 + Math.sin(st.t * (1.6 + v * 0.8)));

    /* feet: placed on the ground in the tiger's own frame, then solved in the moving hip frame */
    root.updateMatrix(); inv.copy(root.matrix).invert();
    const slope = Math.tan(st.pitch);
    for (const L of legs) {
      const p = (ph + L.w * Wk + L.t * T + L.r * Rn) % 1;
      let fx, fy = 0, curl = 0;
      const down = p < duty;
      if (down) fx = stride / 2 - (p / duty) * stride; // on the ground: moves back at ground speed
      else {
        const q = (p - duty) / (1 - duty);
        fx = -stride / 2 + (stride * (1 - Math.cos(Math.PI * q))) / 2;
        fy = lift * Math.sin(Math.PI * q) ** 0.85; curl = Math.sin(Math.PI * Math.min(1, q * 1.25)) * A;
      }
      if (down && !L.down && A > 0.3 && st.onStep && !swim) st.onStep(L.front, v);
      L.down = down;
      const bx = L.hip.position.x + fx + (L.front ? 0.05 : -0.08);
      tv.set(bx, bx * slope + PAW + fy - 0.25 * st.swim, L.hip.position.z);
      if (!L.front) { // aim for the heel: up and behind the toes; it folds in the swing
        const h = 0.42 + 0.55 * curl + (down ? 0.5 * Math.max(0, p / duty - 0.6) * A : 0);
        tv.x -= Math.sin(h) * 0.25; tv.y += Math.cos(h) * 0.25;
        tv.applyMatrix4(inv);
        const s = solve(L, tv.x - L.hip.position.x, tv.y - L.hip.position.y);
        L.paw.rotation.z = h - s - root.rotation.z;
        L.foot.rotation.z = -h + st.pitch - curl * 0.5;
      } else {
        tv.applyMatrix4(inv);
        const s = solve(L, tv.x - L.hip.position.x, tv.y - L.hip.position.y);
        L.paw.rotation.z = -s - root.rotation.z + st.pitch - curl * 0.9;
        // the shoulder blade rises when the leg is under the body
        U.uBlade.value[L.z > 0 ? 'x' : 'y'] = 0.02 + 0.07 * A * (down ? Math.sin(Math.PI * (p / duty)) : 0) + 0.05 * st.sniff;
      }
    }

    /* head: steady against the bob, looks into turns or at something */
    const low = 0.3 * st.sniff + 0.09 * A * Wk + 0.05 * Rn; // cats carry the head low when they walk
    head.position.set(1.46 - low * 0.1, 1.41 - bob * 0.8 - low + U.uFlex.value * -1.2, st.bend * 1.0);
    head.rotation.z = -root.rotation.z * 0.8 - 0.7 * st.sniff + 0.2 * st.swim + 0.02 * Math.sin(st.t * 1.6);
    const idle = 0.35 * Math.sin(st.t * 0.37) * Math.sin(st.t * 0.23) * (1 - A), want = opts.look ?? clamp(turn * 0.35, -0.5, 0.5) + idle;
    st.look += (clamp(want, -0.9, 0.9) - st.look) * E(3);
    head.rotation.y = st.look;
    head.rotation.x = -root.rotation.x * 0.8;
    jaw.position.y = -0.2 - 0.02 * Rn * A * (1 + Math.sin(ph * P2));
    for (const [k, s] of [['earL', 1], ['earR', -1]]) { // ears flick now and then
      const f = Math.max(0, Math.sin(st.t * 0.9 + s * 1.3) - 0.96) * 25;
      head.userData[k].rotation.z = 0.35 * Rn + f * 0.3 * Math.sin(st.t * 30);
    }

    /* tail: the base swings like a spring, each joint follows a little later */
    const aim = turn * 0.22 + 0.05 * A * Math.sin(ph * P2 + 1.2);
    st.yawV += ((aim - st.yaw) * 30 - st.yawV * 7) * dt; st.yaw += st.yawV * dt;
    const up = 0.75 * Rn + 0.55 * st.swim + 0.35 * T;
    tail.forEach((j, i) => {
      const w = Math.sin(st.t * 1.1 - i * 0.55) * (0.05 + 0.06 * (1 - A)) * (0.4 + i * 0.12);
      j.rotation.y = st.yaw * (i ? 0.55 : 1) + w;
      j.rotation.z = CURL[i] * (1 - up * (i < 3 ? 0.95 : 0.4)) + (i === 0 ? -root.rotation.z * 0.5 : 0.02 * Math.sin(ph * P2 * 2 - i * 0.6) * A);
    });
  };
  tiger.userData.legs = legs; tiger.userData.st = st;
  tiger.scale.setScalar(c.size);
  tiger.userData.update(0.016);
  return tiger;
}
