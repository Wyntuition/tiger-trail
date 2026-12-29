// Tiger Trail: connects the rules (rules.js), the words (facts.js), the world and the tigers.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTiger, tigersReady } from './tiger.js';
import { makeWorld, worldReady, picture, height, pathZ, trailDist, zoneAt, vnoise, FLAT } from './world.js';
import { ZONES, SIGNS, QUESTIONS, MEET, SOURCES } from './facts.js';
import * as R from './rules.js';
import * as snd from './sound.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt); // the same at every frame rate
const wrapA = (x) => { while (x > Math.PI) x -= Math.PI * 2; while (x < -Math.PI) x += Math.PI * 2; return x; };

/* ---------- renderer ---------- */
const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let quality = Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.6 : 2);
renderer.setPixelRatio(quality);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.72;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.3, 900);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.5, minPolarAngle: 0.35, minDistance: 3, maxDistance: 34 });
const phone = matchMedia('(pointer:coarse)').matches, world = makeWorld(renderer, scene, camera, { lite: phone });

/* ---------- the trail ---------- */
const COLOURS = [{ name: 'Red', css: '#e0483e' }, { name: 'Gold', css: '#efb32c' }, { name: 'Green', css: '#3fae62' }, { name: 'Blue', css: '#3b86d8' }, { name: 'Violet', css: '#9466d6' }];
const curve = new THREE.CatmullRomCurve3(Array.from({ length: 441 }, (_, i) => new THREE.Vector3(-110 + i * 0.5, 0, pathZ(-110 + i * 0.5))));
curve.arcLengthDivisions = 1200;
const spots = Array.from({ length: R.N }, (_, i) => {
  const p = curve.getPointAt(i / (R.N - 1)), t = curve.getTangentAt(i / (R.N - 1));
  return { x: p.x, z: p.z, dir: Math.atan2(-t.z, t.x), nx: -t.z, nz: t.x };
});
const tiles = R.makeTiles((i) => zoneAt(spots[i].x)), TOP = 0.1;
{
  // round stones set in the path: a coloured face with a worn rim
  const rep = { repeat: [1, 1] }, stone = new THREE.MeshStandardMaterial({ color: '#e8dfcf', map: picture('ground-rock', rep), normalMap: picture('ground-rock-n', { ...rep, colour: false }), roughness: 0.92 });
  // a flat stone with a round, uneven edge
  const slab = (r, s) => {
    const g = new THREE.LatheGeometry([[1.03, -0.3], [1.02, -0.06], [1, 0.02], [0.965, 0.075], [0.9, 0.095], [0.55, 0.1], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x * r, y)), 56), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), d = Math.hypot(x, z) / r, k = 1 + 0.035 * smoothEdge(d) * (Math.sin(a * 3 + s) + 0.6 * Math.sin(a * 7 + s * 2) + 0.4 * Math.sin(a * 13 + s * 5));
      p.setX(i, x * k); p.setZ(i, z * k); uv.setXY(i, (x + s) * 0.4, (z + p.getY(i) * 1.5) * 0.4);
    }
    g.computeVertexNormals(); return g;
  };
  const smoothEdge = (d) => clamp((d - 0.6) / 0.4, 0, 1);
  // old paint: thick in the middle, chipped at the edge
  const paint = (() => {
    const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, d = Math.hypot(u - 0.5, v - 0.5) * 2, n = vnoise(u * 26, v * 26) * 0.5 + vnoise(u * 61 + 7, v * 61) * 0.3 + vnoise(u * 9 + 3, v * 9) * 0.35, ring = Math.abs(d - 0.80) < 0.022 ? 0.75 : 0, k = (y * S + x) * 4;
      const c = 205 + 50 * vnoise(u * 40, v * 40 + 9); im.data[k] = im.data[k + 1] = im.data[k + 2] = c;
      im.data[k + 3] = 255 * clamp((1.18 - n * 0.62 - ring - Math.max(0, d - 0.86) * 9) * 3.2 - 1.2, 0, 1) * 0.93;
    }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const print = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'); g.fillStyle = '#2a1608';
    for (const [x, y, a, b] of [[64, 82, 27, 21], [30, 56, 10, 14], [51, 36, 10, 15], [77, 36, 10, 15], [98, 56, 10, 14]]) { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  tiles.forEach((T, i) => {
    const big = T.special === 'start' || T.special === 'end', r = big ? 2.5 : 1.45, s = spots[i];
    const colour = T.special === 'tiger' ? '#f08a2a' : big ? '#f3ead6' : COLOURS[T.color].css;
    const rim = new THREE.Mesh(slab(r, i * 1.7), stone); rim.position.set(s.x, FLAT, s.z);
    const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.93, 48), new THREE.MeshStandardMaterial({ color: colour, map: paint, transparent: true, normalMap: stone.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -1 }));
    face.rotation.set(-Math.PI / 2, 0, i * 2.1); face.position.set(s.x, FLAT + TOP + 0.004, s.z);
    for (const m of [rim, face]) { m.castShadow = m === rim; m.receiveShadow = true; scene.add(m); }
    if (T.special === 'tiger') {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshStandardMaterial({ map: print, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 }));
      d.rotation.set(-Math.PI / 2, 0, s.dir - Math.PI / 2); d.position.set(s.x, FLAT + TOP + 0.012, s.z); d.receiveShadow = true; scene.add(d);
    }
    T.r = r;
  });
  // home: a wooden gate with a warm light behind it
  const e = spots[R.N - 1], wood = new THREE.MeshStandardMaterial({ color: '#c9a98a', map: picture('bark'), normalMap: picture('bark-n', { colour: false }), roughness: 0.9 }), gate = new THREE.Group();
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 5.2, 10), wood); p.position.set(0, 2.6, s * 2.9); gate.add(p); }
  for (const [y, w] of [[5.1, 7.6], [4.3, 6.4]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, w), wood); b.position.y = y; gate.add(b); }
  gate.position.set(e.x + Math.cos(e.dir) * 2.4, FLAT, e.z - Math.sin(e.dir) * 2.4); gate.rotation.y = e.dir;
  gate.traverse((o) => { o.castShadow = true; }); scene.add(gate);
  const lamp = new THREE.PointLight('#ffb45a', 30, 14); lamp.position.set(0, 3.6, 0); gate.add(lamp);
}
function groundAt(x, z) {
  const h = height(x, z);
  if (trailDist(x, z) > 3) return h;
  const i = nearestSpot(x, z), s = spots[i];
  return Math.hypot(x - s.x, z - s.z) < tiles[i].r - 0.05 ? FLAT + TOP : h;
}
function nearestSpot(x, z) {
  let b = 0, bd = 1e9;
  for (let i = 0; i < R.N; i++) { const d = (spots[i].x - x) ** 2 + (spots[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } }
  return b;
}

/* ---------- moving: one controller for every tiger ----------
   A tiger turns at a limited rate, slows for sharp turns, speeds up and slows down smoothly,
   and only moves forward. Its legs are driven by the distance it really moves. */
const WALK = 1.3, TROT = 2.3, RUN = 3.5;
function mover(t, heading = 0) { return { mesh: t, heading, speed: 0, turn: 0, y: t.position.y, swim: false, sniff: false, look: undefined }; }
function drive(m, dt, wantHeading, wantSpeed, maxTurn = 2) {
  const err = wrapA(wantHeading - m.heading);
  m.turn += (clamp(err * 2.8, -maxTurn, maxTurn) - m.turn) * ease(5, dt);
  m.heading = wrapA(m.heading + m.turn * dt);
  const align = Math.max(0, Math.cos(Math.min(Math.PI, Math.abs(err) * 1.3)));
  const target = wantSpeed * (0.15 + 0.85 * align) * (m.swim ? 0.6 : 1);
  m.speed += (target - m.speed) * ease(target > m.speed ? 1.7 : 3.2, dt);
  if (m.speed < 0.004) m.speed = 0;
  const P = m.mesh.position, fx = Math.cos(m.heading), fz = -Math.sin(m.heading), ox = P.x, oz = P.z;
  if (m.speed > 0) {
    const nx = clamp(P.x + fx * m.speed * dt, -117, 117), nz = clamp(P.z + fz * m.speed * dt, -56, 56);
    if (height(nx, nz) < 8) { P.x = nx; P.z = nz; } else m.speed *= 0.5;
    world.pushOut(P);
  }
  const h = groundAt(P.x, P.z), wl = world.waterY();
  m.swim = h < wl - 0.42;
  const pitch = m.swim ? 0 : Math.atan2(height(P.x + fx * 0.8, P.z + fz * 0.8) - height(P.x - fx * 0.8, P.z - fz * 0.8), 1.6);
  m.y += ((m.swim ? wl - 0.62 : h) - m.y) * ease(9, dt);
  P.y = m.y; m.mesh.rotation.y = m.heading;
  m.mesh.userData.update(dt, Math.min(m.speed, dt > 0 ? Math.hypot(P.x - ox, P.z - oz) / dt + 0.001 : 0), m.turn, m.swim, clamp(pitch, -0.45, 0.45), { sniff: m.sniff, look: m.look });
}
// steer to a point; with last = true it stops there gently and returns true
function seek(m, dt, x, z, speed, last, maxTurn) {
  const P = m.mesh.position, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz), near = d < 0.14;
  // no progress for a second: something is in the way, so walk around it, first on one side, then on the other
  if (m.goalX !== x || m.goalZ !== z) Object.assign(m, { goalX: x, goalZ: z, best: d, still: 0, around: 0, way: 1 });
  if (d < m.best - 0.15) { m.best = d; m.still = 0; } else m.still += dt;
  if (m.still > 1.2 && !near && m.around <= 0) { m.around = 1.6; m.way = -m.way; m.still = -1.2; }
  m.around -= dt;
  drive(m, dt, near ? m.heading : Math.atan2(-dz, dx) + (m.around > 0 ? 1.15 * m.way : 0), near ? 0 : last ? Math.min(speed, d * 1.5 + 0.1) : speed, maxTurn);
  return last && near;
}

/* ---------- the three players: all tigers ---------- */
const SIZE = 0.82, CAST = [
  { name: 'You', kind: 'bengal', css: '#ffc94a', lane: 0, seed: 11 },
  { name: 'Asha', kind: 'sumatran', css: '#ff7d6b', lane: 1.25, seed: 5, style: 0.75 },
  { name: 'Kofi', kind: 'amur', css: '#7cc4ff', lane: -1.25, seed: 9, style: 0.25 },
];
const ringG = new THREE.RingGeometry(0.72, 0.86, 48); ringG.rotateX(-Math.PI / 2);
const actors = CAST.map((c, i) => {
  const t = makeTiger(c.kind, c.seed, phone ? 9 : i ? 14 : 20); t.scale.setScalar(SIZE * (c.kind === 'amur' ? 1.08 : c.kind === 'sumatran' ? 0.92 : 1)); scene.add(t);
  const ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: c.css, transparent: true, opacity: 0.75, depthWrite: false })); ring.renderOrder = 2; scene.add(ring);
  return { ...c, i, t, ring, m: mover(t), job: null };
});
const me = actors[0];
const spotOf = (a, k) => {
  const s = spots[k], end = k === R.N - 1 ? (a.i ? 1.1 : 1) : 1;
  return [s.x + s.nx * a.lane * end, s.z + s.nz * a.lane * end];
};
me.t.userData.st.onStep = (front, v) => snd.step(v);

/* ---------- wild tigers, each in its own habitat ---------- */
const wild = [['bengal', 3, -92, 1], ['malayan', 6, -32, -1], ['bengal', 7, 24, 1], ['amur', 13, 86, -1]].map(([kind, seed, cx, side], i) => {
  const t = makeTiger(kind, seed, phone ? 7 : 12), cz = pathZ(cx) + side * 10; scene.add(t);
  t.position.set(cx + 5, height(cx + 5, cz), cz);
  return { t, cx, cz, a: 0, pause: 6 + i * 3, rest: 0, m: mover(t, i), met: false };
});

/* ---------- a sign to find: a mark in the world, a glow, and a scent on the air ---------- */
const sign = new THREE.Group(); sign.visible = false; scene.add(sign);
const props = {};
{
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 1 }), trunk = new THREE.MeshStandardMaterial({ color: '#75604c', roughness: 1 }), raw = new THREE.MeshStandardMaterial({ color: '#e0bd8c', roughness: 0.9 });
  const padG = new THREE.CircleGeometry(1, 14); padG.rotateX(-Math.PI / 2);
  const prints = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Group();
    for (const [x, z, a, b] of [[0, 0, 0.115, 0.14], [0.16, -0.12, 0.05, 0.042], [0.21, -0.042, 0.055, 0.042], [0.21, 0.042, 0.055, 0.042], [0.16, 0.12, 0.05, 0.042]]) { const c = new THREE.Mesh(padG, dark); c.position.set(x, 0, z); c.scale.set(a, 1, b); p.add(c); }
    p.position.set(-1.3 + i * 0.52, 0.035, i % 2 ? 0.2 : -0.2); prints.add(p);
  }
  const scratch = new THREE.Group(), tr = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 6, 12), trunk); tr.position.y = 2.8; scratch.add(tr);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.95 - (i % 2) * 0.2, 0.05), raw); const a = -0.42 + i * 0.28; m.position.set(-Math.cos(a) * 0.4, 1.75 + (i % 2) * 0.08, Math.sin(a) * 0.4); m.rotation.set(0.1, a, 0.03); scratch.add(m); }
  const rest = new THREE.Group();
  for (let i = 0; i < 60; i++) { const a = i * 2.4, d = 0.75 + (i % 5) * 0.09, b = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.7, 4), i % 3 ? raw : trunk); b.position.set(Math.cos(a) * d, 0.09, Math.sin(a) * d * 0.8); b.rotation.set(0, -a, -1.25 - (i % 4) * 0.08); rest.add(b); }
  const bed = new THREE.Mesh(padG, dark); bed.scale.set(0.8, 1, 0.62); bed.position.y = 0.04; rest.add(bed);
  Object.assign(props, { prints, scratch, rest });
  for (const p of Object.values(props)) { p.traverse((o) => { o.castShadow = o.receiveShadow = true; }); sign.add(p); }
}
const dot = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();
const SC = 46, scentG = new THREE.BufferGeometry(); scentG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SC * 3), 3));
const scent = new THREE.Points(scentG, new THREE.PointsMaterial({ map: dot, color: '#ffcf5a', size: 0.42, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
scent.frustumCulled = false; scent.visible = false; scene.add(scent);
const halo = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.55, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
halo.position.y = 0.1; sign.add(halo);

// a free place near the trail: not in water, not on a hill, not in a tree
function findPlace(k, side, spin = 0) {
  const s = spots[k];
  for (let i = 0; i < 90; i++) {
    const sd = i % 2 ? -side : side, d = 9 + ((i * 7 + spin * 5) % 6), f = 2 + ((i * 5 + spin * 3) % 9) - (i > 40 ? 6 : 0);
    const x = clamp(s.x + s.nx * sd * d + Math.cos(s.dir) * f, -115, 115), z = clamp(s.z + s.nz * sd * d - Math.sin(s.dir) * f, -40, 40), h = height(x, z);
    if (h > 0.45 && h < 6.5 && trailDist(x, z) > 5.5 && world.isClear(x, z, i > 60 ? 0.8 : 1.4)) return { x, z, h };
  }
  return { x: s.x + s.nx * 3.4, z: s.z + s.nz * 3.4, h: FLAT };
}

/* ---------- markers for the two cards ---------- */
const marks = [0, 1].map(() => {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const beam = new THREE.CylinderGeometry(1.3, 1.34, 2.2, 32, 1, true), n = beam.attributes.position, c = [];
  for (let i = 0; i < n.count; i++) { const v = n.getY(i) > 0 ? 0 : 1; c.push(v, v, v); }
  beam.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); mat.vertexColors = true;
  const b = new THREE.Mesh(beam, mat); b.position.y = 1.1; g.add(b); g.visible = false; scene.add(g);
  return { g, mat };
});

/* ---------- labels in the world ---------- */
const tags = [], pv = new THREE.Vector3();
function tag(cls, text, at, life = Infinity, css) {
  const el = document.createElement('div'); el.className = `tagx ${cls}`; el.textContent = text; if (css) el.style.setProperty('--c', css);
  $('tags').append(el);
  const t = { el, at, life, age: 0, on: true }; tags.push(t);
  return t;
}
function drawTags(dt) {
  const w = canvas.clientWidth, h = canvas.clientHeight, box = $('weather').getBoundingClientRect();
  for (let i = tags.length - 1; i >= 0; i--) {
    const t = tags[i]; t.age += dt;
    if (t.age > t.life) { t.el.remove(); tags.splice(i, 1); continue; }
    pv.copy(t.at()); if (t.life < 99) pv.y += t.age * 0.7;
    pv.project(camera);
    const show = t.on && pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05;
    t.el.style.display = show ? '' : 'none';
    if (!show) continue;
    let x = (pv.x * 0.5 + 0.5) * w; const y = (-pv.y * 0.5 + 0.5) * h;
    if (goTags.includes(t) && y < box.bottom + 40 && x < box.right + 70) x = box.right + 70; // never behind the weather box
    t.el.style.transform = `translate(${Math.min(x, w - 40)}px,${y}px) translate(-50%,-100%)`;
  }
}
const over = (a, y = 1.75) => () => pv.set(a.t.position.x, a.t.position.y + y, a.t.position.z);
actors.slice(1).forEach((a) => tag('', a.name, over(a)));
const goTags = [0, 1].map((i) => { const t = tag('go', '', () => { const p = marks[i].g.position; return pv.set(p.x, p.y + 1.5, p.z); }); t.on = false; return t; });

/* ---------- the game ---------- */
let G, phase = 'title', goal = null, factOpen = false, seenZone = -1, autoWalk = false, clickTo = null, toastT = 0, placeT = 0, asked = new Set(), sayT = '';
const setPhase = (p) => { phase = p; document.body.dataset.phase = p; };
const say = (t) => { if (t !== sayT) { sayT = t; $('say').textContent = t; } };
function toast(text, s = 4.5) { $('toast').textContent = text; $('toast').hidden = false; toastT = s; }
const zoneOf = (p) => tiles[p.tile].zone;

function drawScores() {
  $('scores').replaceChildren(...actors.map((a, i) => {
    const d = document.createElement('div'), b = document.createElement('b'), old = a.shown ?? 0; d.className = 'score'; d.style.setProperty('--c', a.css);
    b.textContent = G.players[i].score; d.append(a.name, b); if (G.players[i].score > old) d.classList.add('up'); a.shown = G.players[i].score;
    return d;
  }));
}
function gain(a, n) { if (n) tag('pop', `+${n}`, over(a, 1.9), 1.7); drawScores(); }

function start() {
  const names = CAST.map((c) => c.name);
  G = R.newGame(tiles, Q.has('seed') ? +Q.get('seed') + games++ : Date.now() % 1e9, names); asked = new Set(); seenZone = -1; goal = null; wild.forEach((w) => { w.met = false; });
  actors.forEach((a) => {
    const [x, z] = spotOf(a, 0); a.shown = 0; a.job = null;
    a.t.position.set(x, groundAt(x, z), z); Object.assign(a.m, { y: a.t.position.y, heading: spots[0].dir, speed: 0, turn: 0, sniff: false, look: undefined });
  });
  camYaw = spots[0].dir + Math.PI; drawScores(); beginRound(true);
}
const RULE = { travel: 'Good for walking: cards go 2 spaces more', track: 'Good for tracking: a sign is worth 2 points' };
function showWeather(jump) {
  const z = zoneOf(G.players[0]), kind = R.weather(G, z), Z = ZONES[z], next = R.weather(G, z, G.round + 1);
  $('weather').dataset.kind = kind; $('wname').textContent = Z[kind].name; $('wrule').textContent = RULE[kind];
  $('wnext').textContent = next === kind ? 'Next round: the same' : `Next round: ${Z[next].name.toLowerCase()}`;
  world.setMood(z, kind, jump);
  const wetNow = kind === 'track' && (z === 1 || z === 2);
  snd.setPlace({ zone: z, wind: [0.4, 0.15, 0.6, 1][z], rain: wetNow ? 1 : 0, bugs: wetNow || z === 3 ? 0 : [0.5, 1, 0.6][z], water: z === 0 ? (kind === 'travel' ? 1 : 0.35) : 0, birds: wetNow ? 0.1 : [0.6, 1, 0.7, 0.12][z] });
}
function enterZone(z) {
  if (z === seenZone) return;
  seenZone = z;
  $('place').firstElementChild.textContent = ZONES[z].name; $('place').lastElementChild.textContent = `${ZONES[z].climate}. Home of the ${ZONES[z].tiger}.`;
  $('place').classList.add('on'); placeT = 3.6;
}
function beginRound(first) {
  const p = G.players[0], z = zoneOf(p);
  setPhase('choose'); autoWalk = false; clickTo = null; $('toast').hidden = true;
  showWeather(first); enterZone(z);
  // the next sign for this climate waits near your space
  if (R.canTrack(G, p)) {
    if (!goal || goal.zone !== z || goal.sign !== p.found[z]) {
      const S = SIGNS[z][p.found[z]], at = findPlace(p.tile, (p.tile + p.found[z]) % 2 ? 1 : -1, p.tile);
      goal = { ...at, zone: z, sign: p.found[z], near: p.tile };
      for (const [k, o] of Object.entries(props)) o.visible = k === S.prop;
      sign.position.set(at.x, at.h, at.z); sign.rotation.set(0, S.prop === 'scratch' ? Math.atan2(-(at.z - spots[p.tile].z), at.x - spots[p.tile].x) : p.tile, 0);
      if (S.prop === 'scratch') halo.scale.setScalar(1.1); else halo.scale.setScalar(1);
    } else if (Math.hypot(goal.x - spots[p.tile].x, goal.z - spots[p.tile].z) > 20) { goal = null; beginRound(false); return; }
  } else goal = null;
  sign.visible = !!goal;
  drawHand();
}
function drawHand() {
  const p = G.players[0], kind = R.weather(G, zoneOf(p));
  p.hand.forEach((c, i) => {
    const to = R.target(G, p, c), el = document.querySelector(`.card[data-i="${i}"]`), sp = tiles[to].special, steps = to - p.tile;
    el.style.setProperty('--c', COLOURS[c.c].css); el.dataset.dbl = c.dbl ? 1 : 0;
    el.innerHTML = '<span class="sw"></span><strong></strong><small></small>';
    el.children[1].textContent = (c.dbl ? 'Double ' : '') + COLOURS[c.c].name.toLowerCase().replace(/^./, (s) => (c.dbl ? s : s.toUpperCase()));
    el.children[2].textContent = sp === 'end' ? 'Home!' : `${steps} space${steps > 1 ? 's' : ''}${sp === 'tiger' ? ', question' : ''}`;
    el.classList.toggle('good', kind === 'travel');
    const s = spots[to]; marks[i].g.position.set(s.x, FLAT + TOP, s.z); marks[i].g.visible = true; marks[i].mat.color.set(COLOURS[c.c].css);
    goTags[i].on = true; goTags[i].el.textContent = sp === 'tiger' ? `${steps}, question` : sp === 'end' ? 'Home' : steps; goTags[i].el.style.setProperty('--c', COLOURS[c.c].css);
  });
  const left = R.signsLeft(G, p), can = R.canTrack(G, p), tr = $('track');
  tr.innerHTML = '<span class="sw"><i></i><i></i><i></i></span><strong></strong><small></small>';
  [...tr.querySelectorAll('i')].forEach((d, i) => d.classList.toggle('no', i >= left));
  tr.children[1].textContent = 'Track'; tr.children[2].textContent = can ? `+${kind === 'track' ? 2 : 1} point${kind === 'track' ? 's' : ''}, 2 new cards` : 'All signs found here';
  tr.disabled = !can; tr.classList.toggle('good', can && kind === 'track');
  say(G.round === 0 ? 'The gold edge shows what this weather helps.' : '');
}
function hideMarks() { marks.forEach((m) => { m.g.visible = false; }); goTags.forEach((t) => { t.on = false; }); }

function rivalsAct() {
  actors.slice(1).forEach((a) => {
    const p = G.players[a.i], c = R.rivalChoice(G, p, a.style);
    if (c.track) { const at = findPlace(p.tile, a.lane > 0 ? 1 : -1, p.tile + 3), res = R.track(G, p); a.job = { kind: 'sign', at, res, t: 0, wait: 0 }; } else walkJob(a, R.play(G, p, c.card));
  });
}
function walkJob(a, res) {
  const P = a.t.position, [x, z] = spotOf(a, res.from), far = Math.hypot(P.x - x, P.z - z) > 2.2;
  a.job = { kind: 'walk', k: far ? res.from : Math.min(res.from + 1, res.to), res, delay: a.i * 0.35, t: 0 };
}
function playCard(i) {
  if (phase !== 'choose') return;
  snd.cardFlick(); hideMarks(); setPhase('resolve'); sign.visible = false;
  const res = R.play(G, G.players[0], i); walkJob(me, res); rivalsAct();
  say(res.to === R.N - 1 ? 'You run for home!' : '');
}
function startTrack() {
  if ((phase !== 'choose' && phase !== 'track') || !goal) return;
  if (phase === 'choose') { hideMarks(); setPhase('track'); snd.chuff(0.12); }
  say(matchMedia('(pointer:coarse)').matches ? 'Follow the gold scent: use the stick, or tap the ground.' : 'Follow the gold scent: arrow keys, WASD, or click the ground. Shift runs.');
}
function backToTrail() { if (phase !== 'track') return; setPhase('choose'); me.job = { kind: 'home' }; autoWalk = false; clickTo = null; drawHand(); }
function foundSign() {
  const g = goal, S = SIGNS[g.zone][g.sign], res = R.track(G, G.players[0]);
  goal = null; scent.visible = false; autoWalk = false; clickTo = null; say('');
  setPhase('resolve'); me.m.sniff = true; me.job = { kind: 'read' }; factOpen = true; snd.found(); gain(me, res.points); rivalsAct();
  $('facttag').textContent = `Sign ${g.sign + 1} of 3 in the ${ZONES[g.zone].name}: +${res.points}`;
  $('facth').textContent = S.title; $('factp').textContent = S.text; $('factsrc').textContent = `Source: ${SOURCES[S.src].name}`;
  later(1.1, () => $('fact').showModal());
}
const timers = [];
const later = (s, fn) => timers.push({ s, fn });

function askQuestion(z) {
  const pool = QUESTIONS[z].map((_, i) => i).filter((i) => !asked.has(z * 10 + i)), i = pool[Math.floor(G.r() * pool.length)] ?? 0, q = QUESTIONS[z][i];
  asked.add(z * 10 + i); factOpen = true;
  $('asktag').textContent = `Climate question: +${R.ANSWER} points`; $('askq').textContent = q.q; $('askwhy').hidden = $('askok').hidden = true;
  $('answers').replaceChildren(...q.a.map((t, k) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t;
    b.onclick = () => {
      const ok = k === q.ok; R.answer(G.players[0], ok);
      [...$('answers').children].forEach((o, j) => { o.disabled = true; if (j === q.ok) o.className = 'ok'; else if (j === k) o.className = 'no'; });
      if (ok) { snd.right(); gain(me, R.ANSWER); } else snd.wrong();
      $('askwhy').textContent = (ok ? 'Yes. ' : 'Not this time. ') + q.why; $('askwhy').hidden = $('askok').hidden = false; $('askok').focus();
    };
    return b;
  }));
  $('ask').showModal();
}

function arrive(a) {
  const { res } = a.job, p = G.players[a.i]; a.job = null;
  if (res.special === 'end') { snd.chuff(a.i ? 0.12 : 0.35); if (a.i) toast(`${a.name} is home!`); return; }
  if (res.special !== 'tiger') return;
  if (!a.i) { askQuestion(tiles[res.to].zone); return; }
  const ok = G.r() < R.RIVAL_RIGHT; R.answer(p, ok); gain(a, ok ? R.ANSWER : 0);
}
function endRound() {
  R.endRound(G);
  if (!G.over) { beginRound(); return; }
  setPhase('over'); drawScores(); say(''); snd.win();
  const mine = G.players[0].score; let best = 0;
  try { best = +localStorage.getItem('tiger-trail-best') || 0; if (mine > best) localStorage.setItem('tiger-trail-best', mine); } catch { /* storage can be off */ }
  later(1.6, () => openJournal(best));
}

/* ---------- journal and results ---------- */
function openJournal(best) {
  const over_ = G.over, p = G.players[0], top = Math.max(...G.players.map((q) => q.score));
  const signs = p.found.reduce((a, b) => a + b, 0);
  $('jh').textContent = !over_ ? `${signs} of 12 signs found` : p.score === top ? (G.players.filter((q) => q.score === top).length > 1 ? 'A shared win!' : 'You win!') : `${G.players.find((q) => q.score === top).name} wins this time`;
  $('result').innerHTML = '';
  if (over_) {
    const t = document.createElement('table'); t.innerHTML = '<tr><th>Tiger</th><th>Place</th><th>Signs</th><th>Answers</th><th>Points</th></tr>';
    [...G.players].sort((a, b) => b.score - a.score).forEach((q) => {
      const r = t.insertRow(); if (q === p) r.className = 'me';
      for (const v of [q.name, `${q.place}${['', 'st', 'nd', 'rd'][q.place]}, +${R.HOME[q.place - 1]}`, q.found.reduce((a, b) => a + b, 0), `${q.right} of ${q.asked}`, q.score]) r.insertCell().textContent = v;
    });
    const n = document.createElement('p'); n.textContent = p.score > best ? (best ? `A new best score! Before: ${best}.` : 'This is your first score to beat.') : `Your best score is ${best}.`;
    $('result').append(t, n);
  }
  $('zones').replaceChildren(...ZONES.map((Z, z) => {
    const d = document.createElement('div'), bar = (name, cls, l, w, text) => `<div class="bar"><span>${name}</span><div><i class="${cls}" style="left:${l}%;width:${w}%"></i></div><span>${text}</span></div>`;
    d.innerHTML = `<h3></h3><p></p>${bar('Rain', '', 0, Z.rain / 28, `${Z.rain.toLocaleString('en')} mm a year`)}${bar('Heat', 't', (Z.cold + 30) / 0.75, (Z.hot - Z.cold) / 0.75, `${Z.cold} to ${Z.hot} °C`)}<ul></ul>`;
    d.children[0].textContent = Z.name; d.children[1].textContent = `${Z.where}. ${Z.climate}.`;
    SIGNS[z].forEach((s, i) => { const li = document.createElement('li'), got = i < p.found[z]; li.className = got ? '' : 'no'; li.textContent = got ? s.text : 'Not found yet'; d.lastElementChild.append(li); });
    return d;
  }));
  const S = Object.values(SOURCES); $('srcs').textContent = 'Sources: ';
  S.forEach((s, i) => { const a = document.createElement('a'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = s.name; $('srcs').append(a, i < S.length - 1 ? '; ' : '.'); });
  $('again').hidden = !over_; $('jclose').textContent = over_ ? 'Look around' : 'Close';
  if (!$('journal').open) $('journal').showModal();
  $('journal').scrollTop = 0;
}

/* ---------- controls ---------- */
$('play').onclick = () => { snd.start(); snd.chuff(0.35); start(); };
document.querySelectorAll('.card[data-i]').forEach((el) => { el.onclick = () => playCard(+el.dataset.i); });
$('track').onclick = startTrack; $('back').onclick = backToTrail; $('auto').onclick = () => { autoWalk = true; };
function closeAsk() { if ($('ask').open) $('ask').close(); factOpen = false; }
function closeFact() {
  if ($('fact').open) $('fact').close();
  if (me.job?.kind === 'read') { factOpen = false; me.m.sniff = false; me.job = { kind: 'home' }; }
}
$('askok').onclick = closeAsk; $('ask').onclose = closeAsk;
$('factok').onclick = closeFact; $('fact').onclose = closeFact;
$('ask').oncancel = (e) => { if ($('askok').hidden) e.preventDefault(); }; // answer first
$('weather').onclick = () => { const z = zoneOf(G.players[0]), Z = ZONES[z]; toast(Z[R.weather(G, z)].why, 5); };
$('book').onclick = () => openJournal(0); $('jclose').onclick = () => $('journal').close();
$('again').onclick = () => { $('journal').close(); start(); };
let muted = false;
$('mute').onclick = () => { muted = !muted; snd.setMuted(muted); $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted); };

const keys = {}, dialogOpen = () => !!document.querySelector('dialog[open]');
addEventListener('keydown', (e) => {
  if (dialogOpen() || phase === 'title') return;
  keys[e.code] = true;
  if (e.code === 'Digit1' || e.code === 'Digit2') playCard(+e.code.slice(-1) - 1);
  if (e.code === 'Digit3') startTrack();
  if (e.code === 'Escape') backToTrail();
  if (/^(Arrow|Key[WASD])/.test(e.code) && phase === 'choose') freeWalk();
});
addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
// you can walk at any time in your turn; with no signs left here it is just a walk
function freeWalk() { if (goal) startTrack(); else if (phase === 'choose') { hideMarks(); setPhase('track'); say('A free walk. Go back to the trail to play a card.'); } me.job = null; }
const stick = { x: 0, y: 0, id: null };
{
  const el = $('stick'), knob = el.firstElementChild;
  const set = (e) => {
    const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = r.width / 2, l = Math.min(1, Math.hypot(dx, dy) / m), a = Math.atan2(dy, dx);
    stick.x = Math.cos(a) * l; stick.y = Math.sin(a) * l; knob.style.transform = `translate(${stick.x * m * 0.6}px,${stick.y * m * 0.6}px)`;
  };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); stick.id = e.pointerId; el.setPointerCapture(e.pointerId); set(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) set(e); });
  const end = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
// tap or click the ground to walk there; a drag looks around
let press = null, lookT = 0;
const ray = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; lookT = 3; });
canvas.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) lookT = 3; });
canvas.addEventListener('wheel', () => { lookT = 3; }, { passive: true });
canvas.addEventListener('pointerup', (e) => {
  const tap = press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8 && performance.now() - press.t < 400; press = null;
  if (!tap || (phase !== 'choose' && phase !== 'track')) return;
  ray.setFromCamera({ x: (e.clientX / canvas.clientWidth) * 2 - 1, y: 1 - (e.clientY / canvas.clientHeight) * 2 }, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  for (let s = 1; s < 70; s += 0.4) {
    const x = o.x + d.x * s, z = o.z + d.z * s;
    if (o.y + d.y * s <= height(x, z)) { if (phase === 'choose') freeWalk(); clickTo = { x, z }; autoWalk = false; lookT = 0; return; }
  }
});

/* ---------- each frame ---------- */
const fwd = new THREE.Vector3(), side = new THREE.Vector3(), aim = new THREE.Vector3(), sph = new THREE.Spherical(), off = new THREE.Vector3();
let camYaw = 0, tourT = 0;
function moveMe(dt) {
  const j = me.job;
  if (phase === 'track') {
    const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y, l = Math.hypot(ix, iz);
    if (l > 0.12) {
      autoWalk = false; clickTo = null;
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); side.crossVectors(fwd, camera.up).normalize();
      const mx = side.x * ix - fwd.x * iz, mz = side.z * ix - fwd.z * iz, fast = keys.ShiftLeft || keys.ShiftRight ? RUN : TROT;
      drive(me.m, dt, Math.atan2(-mz, mx), l < 0.75 ? WALK * (l / 0.75) : fast);
    } else if (autoWalk && goal) seek(me.m, dt, goal.x, goal.z, TROT, true);
    else if (clickTo) { if (seek(me.m, dt, clickTo.x, clickTo.z, TROT, true)) clickTo = null; } else drive(me.m, dt, me.m.heading, 0);
    if (goal && Math.hypot(goal.x - me.t.position.x, goal.z - me.t.position.z) < 1.5) foundSign();
    return;
  }
  if (!j || j.kind === 'read') drive(me.m, dt, me.m.heading, 0); else runJob(me, dt);
}
function runJob(a, dt) {
  const j = a.job, P = a.t.position, p = G.players[a.i]; j.t = (j.t || 0) + dt;
  if (j.kind === 'walk') {
    if (j.t < j.delay) { drive(a.m, dt, a.m.heading, 0); return; }
    const last = j.k >= j.res.to, [x, z] = spotOf(a, j.k), left = (j.res.to - j.k) * 3.9 + Math.hypot(x - P.x, z - P.z);
    const done = seek(a.m, dt, x, z, left > 9 ? RUN : TROT, last);
    if (done || (last && j.t > 40)) arrive(a); else if (!last && Math.hypot(x - P.x, z - P.z) < 1.5) j.k++;
  } else if (j.kind === 'sign') {
    if (j.wait) { drive(a.m, dt, a.m.heading, 0); if ((j.wait -= dt) <= 0) { a.m.sniff = false; a.job = { kind: 'home' }; } return; }
    seek(a.m, dt, j.at.x, j.at.z, TROT, true);
    if (Math.hypot(j.at.x - P.x, j.at.z - P.z) < 1.2 || j.t > 14) { j.wait = 1.4; a.m.sniff = true; gain(a, j.res.points); }
  } else if (j.kind === 'home') {
    const [x, z] = spotOf(a, p.tile);
    if (seek(a.m, dt, x, z, Math.hypot(x - P.x, z - P.z) > 7 ? RUN : TROT, true) || j.t > 22) a.job = null;
  }
}
// is a rival between the camera and you?
function blocks(p) {
  off.copy(me.t.position).sub(camera.position); fwd.copy(p).sub(camera.position);
  const k = fwd.dot(off) / off.lengthSq();
  return k > 0 && k < 0.95 && fwd.addScaledVector(off, -k).length() < 1.5;
}
function tick(dt) {
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].s -= dt) <= 0) timers.splice(i, 1)[0].fn();
  const t = (window.__t = (window.__t || 0) + dt);
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;
  if (placeT > 0 && (placeT -= dt) <= 0) $('place').classList.remove('on');

  // wild tigers follow a point on a loop, and stop now and then to look around, or at you
  wild.forEach((w, i) => {
    const P = w.t.position, cx = w.cx + Math.cos(w.a) * 6, cz = w.cz + Math.sin(w.a) * 3, d = me.t.position.distanceTo(P);
    if (Math.hypot(cx - P.x, cz - P.z) < 2.2) w.a += dt * 0.3;
    if ((w.pause -= dt) <= 0) { w.rest = 3 + (i % 3); w.pause = 11 + i * 2.3; }
    w.t.visible = camera.position.distanceTo(P) < 70;
    if (d < 7 && phase !== 'title') {
      w.rest = Math.max(w.rest, 0.5); w.m.look = clamp(wrapA(Math.atan2(-(me.t.position.z - P.z), me.t.position.x - P.x) - w.m.heading), -0.9, 0.9);
      if (!w.met) { w.met = true; toast(MEET[i], 6); snd.chuff(0.25); }
    } else w.m.look = undefined;
    if (w.rest > 0) { w.rest -= dt; drive(w.m, dt, w.m.heading, 0); } else seek(w.m, dt, cx, cz, 1.35, false, 0.8);
  });

  if (phase === 'title') { actors.forEach((a) => drive(a.m, dt, a.m.heading, 0)); } else {
    moveMe(dt);
    actors.slice(1).forEach((a) => (a.job ? runJob(a, dt) : drive(a.m, dt, a.m.heading, 0)));
    if (phase === 'resolve') { if (!factOpen && actors.every((a) => !a.job)) { if ((settle += dt) > 0.45) { settle = 0; endRound(); } } else settle = 0; }
  }
  actors.forEach((a) => { a.ring.position.set(a.t.position.x, a.t.position.y + 0.04, a.t.position.z); const close = a.i > 0 && (camera.position.distanceTo(a.t.position) < (phase === 'track' ? 5.5 : 4) || (phase === 'track' && blocks(a.t.position))); a.t.visible = !close; a.ring.visible = !close && !a.m.swim && phase !== 'title' && a.i > 0; });

  // the scent: gold dust that drifts from the tiger to the sign
  sign.visible = !!goal; scent.visible = !!goal && (phase === 'track' || phase === 'choose');
  if (goal) {
    halo.material.opacity = 0.45 + 0.3 * Math.sin(t * 3);
    const p = scentG.attributes.position, a = me.t.position;
    for (let i = 0; i < SC; i++) {
      const f = (i / SC + t * 0.07) % 1, x = a.x + (goal.x - a.x) * f, z = a.z + (goal.z - a.z) * f, w = Math.sin(f * 9 + t) * 0.5 * Math.sin(f * Math.PI);
      p.setXYZ(i, x + w, Math.max(height(x, z), world.waterY()) + 0.35 + 0.3 * Math.sin(i * 1.7 + t * 1.5), z + w);
    }
    p.needsUpdate = true; scent.material.opacity = phase === 'track' ? 0.95 : 0.4;
  }
  marks.forEach((m, i) => { m.mat.opacity = 0.2 + 0.08 * Math.sin(t * 2.5 + i * 2); });

  /* camera */
  const tall = canvas.clientHeight > canvas.clientWidth, P = me.t.position;
  if (Q.has('look')) {
    const T = wild[+Q.get('look')].t.position; controls.target.set(T.x, T.y + 0.8, T.z); camera.position.set(T.x + 4.4, T.y + 1.7, T.z + 3.6); camera.lookAt(controls.target);
  } else if (phase === 'title') {
    tourT += dt; const x = -100 + ((tourT * 2.4 + 25) % 200), z = zoneAt(x + 8);
    aim.set(x + 12, 2.2, pathZ(x + 12)); off.set(x, Math.max(3.2, height(x, pathZ(x) + 3) + 2.6), pathZ(x) + 2.5);
    if (tourT < 0.2 || camera.position.distanceTo(off) > 30) { camera.position.copy(off); controls.target.copy(aim); }
    camera.position.lerp(off, ease(1.2, dt)); controls.target.lerp(aim, ease(1.2, dt)); camera.lookAt(controls.target);
    if (z !== tourZ) { tourZ = z; world.setMood(z, 'travel', tourT < 0.2); }
  } else {
    lookT -= dt;
    const choosing = phase === 'choose' && !me.job, reading = phase === 'over' || (phase === 'resolve' && factOpen), s = spots[G.players[0].tile];
    aim.set(P.x, P.y + 0.9, P.z);
    if (choosing) { aim.x += Math.cos(s.dir) * 4.5; aim.z -= Math.sin(s.dir) * 4.5; }
    controls.target.lerp(aim, ease(4.5, dt)); camera.position.add(off.copy(controls.target).sub(lastT)); 
    controls.update();
    if (lookT <= 0) { // glide back behind the tiger; show its face while you read
      let yaw = choosing ? s.dir + Math.PI + 0.12 : reading ? me.m.heading + (phase === 'over' ? 0.12 : 0.75) : me.m.heading + Math.PI + 0.25;
      if (phase === 'track' && me.m.speed < 0.2) yaw = goal ? Math.atan2(-(goal.z - P.z), goal.x - P.x) + Math.PI + 0.15 : camYaw;
      camYaw = wrapA(camYaw + wrapA(yaw - camYaw) * ease(reading ? 1.6 : 1.3, dt));
      const dist = (choosing ? 11.5 : reading ? 5 : 7.2) * (tall ? 1.3 : 1), pol = choosing ? 1.33 : reading ? 1.38 : 1.3;
      sph.setFromVector3(off.copy(camera.position).sub(controls.target));
      const wantT = Math.atan2(Math.cos(camYaw), -Math.sin(camYaw));
      sph.theta += wrapA(wantT - sph.theta) * ease(2.6, dt); sph.phi += (pol - sph.phi) * ease(1.8, dt); sph.radius += (dist - sph.radius) * ease(1.6, dt);
      camera.position.copy(controls.target).add(off.setFromSpherical(sph));
    } else camYaw = Math.atan2(-(camera.position.z - controls.target.z), camera.position.x - controls.target.x);
    const floor = Math.max(height(camera.position.x, camera.position.z), world.waterY()) + 0.8;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(controls.target);
  }
  lastT.copy(controls.target);
  camera.updateMatrixWorld();
  world.update(dt, phase === 'title' ? controls.target : aim.set(P.x, P.y + 0.6, P.z));
  for (const t of [...actors.map((a) => a.t), ...wild.map((w) => w.t)]) t.userData.detail(camera.position.distanceTo(t.position) / world.level.k);
  drawTags(dt); snd.update(dt);
}
let settle = 0, tourZ = -1, games = 0;
const lastT = new THREE.Vector3();

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = h > w ? 56 : 46;
  camera.setViewOffset(w, h, 0, h * 0.07, w, h); // keep the tiger above the cards
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// keep it smooth: draw fewer pixels when the device is slow
let slow = 0, frames = 0;
function watch(ms) {
  if (++frames < 30 || ms > 250) return;
  slow += ((ms > 26 ? 1 : 0) - slow) * 0.03;
  if (slow > 0.7 && quality <= 1.3 && world.level.k > 0.45) { world.level.k *= 0.75; slow = 0.3; frames = 0; } // then: simpler trees and thinner fur
  if (slow > 0.7 && quality > 0.8) { quality = Math.max(0.8, quality * 0.8); slow = 0; frames = 0; resize(); if (quality < 1.1 && world.light.shadow.mapSize.x > 1024) { world.light.shadow.mapSize.set(1024, 1024); world.light.shadow.map?.dispose(); world.light.shadow.map = null; } }
}
actors.forEach((a) => { const [x, z] = spotOf(a, 0); a.t.position.set(x, FLAT + TOP, z); a.m.y = FLAT + TOP; a.m.heading = spots[0].dir; });
let prev = performance.now();
function frame(now) {
  const ms = now - prev; prev = now;
  if (!Q.has('still')) { watch(ms); tick(Math.min(0.05, ms / 1000)); renderer.render(scene, camera); }
  requestAnimationFrame(frame);
}
// for tests: run time by hand
window.__step = (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) tick(dt); };
window.__pathZ = pathZ; window.__dir = (x) => Math.atan2(-(pathZ(x + 0.1) - pathZ(x - 0.1)), 0.2);
window.__render = () => renderer.render(scene, camera);
window.__game = { get G() { return G; }, get phase() { return phase; }, get goal() { return goal; }, get jobs() { return actors.map((a) => a.job && a.job.kind); }, me, actors, drive, playCard, startTrack, warp(k) { G.players[0].tile = k; actors.forEach((a) => { const [x, z] = spotOf(a, k); a.t.position.set(x, 1, z); a.m.heading = spots[k].dir; a.job = null; }); camYaw = spots[k].dir + Math.PI; beginRound(); }, info: () => renderer.info.render };
tick(0.016);
requestAnimationFrame(frame);
// show the world when the pictures are here, and after 20 seconds in any case
Promise.race([Promise.all([worldReady(), tigersReady()]), new Promise((r) => setTimeout(r, 20000))]).then(() => { document.body.classList.add('loaded'); tick(0.016); window.__ready = true; });
