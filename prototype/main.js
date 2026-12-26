// Tiger Trail vision prototype: a lush 3D world in 4 climates, a bright board path, real-looking tigers.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeTiger } from './tiger.js';

/* ---------- climates (facts: see the notes in the page) ---------- */
const ZONES = [
  { id: 'mangrove', name: 'Sundarbans mangroves', where: 'Bangladesh and India', tiger: 'Bengal tiger', climate: 'Tropical monsoon, tidal',
    temp: 'About 20 to 35 °C', rain: 'About 1,600 to 2,000 mm a year, most in the June to September monsoon',
    life: 'Tides flood the forest twice a day. Tigers here swim between islands in salty rivers.' },
  { id: 'rainforest', name: 'Malayan rainforest', where: 'Peninsular Malaysia', tiger: 'Malayan tiger', climate: 'Tropical rainforest',
    temp: 'About 23 to 33 °C all year', rain: 'About 2,500 mm a year, no dry season',
    life: 'No winter at all. Thick forest gives shade and cover for hunting.' },
  { id: 'grass', name: 'Terai grassland', where: 'Nepal and northern India', tiger: 'Bengal tiger', climate: 'Subtropical monsoon',
    temp: 'Hot summers, often over 35 °C; cool winters', rain: 'About 2,000 mm a year, most in the summer monsoon',
    life: 'Grass grows taller than a person. Tigers hide in it to hunt deer.' },
  { id: 'taiga', name: 'Amur snowy forest', where: 'Russian Far East and north-east China', tiger: 'Amur tiger', climate: 'Cold temperate (snowy winters)',
    temp: 'Winter often below -20 °C; warm summers', rain: 'About 600 to 900 mm of rain and snow a year',
    life: 'Amur tigers grow long, thick winter fur and a layer of fat.' },
];
const zoneAt = (x) => Math.max(0, Math.min(3, Math.floor((x + 120) / 60)));
const zoneBlend = (x) => { const f = (x + 120) / 60; return f - Math.floor(f); };

/* ---------- renderer, scene, sky ---------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 900);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.maxPolarAngle = 1.42; controls.minDistance = 8; controls.maxDistance = 90;

const sky = new Sky(); sky.scale.setScalar(4000); scene.add(sky);
const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(62), THREE.MathUtils.degToRad(150));
Object.assign(sky.material.uniforms, {});
sky.material.uniforms.turbidity.value = 6; sky.material.uniforms.rayleigh.value = 1.6;
sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.85;
sky.material.uniforms.sunPosition.value.copy(sun);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(4000); sky2.material.uniforms.sunPosition.value.copy(sun);
sky2.material.uniforms.turbidity.value = 6; sky2.material.uniforms.rayleigh.value = 1.6; envScene.add(sky2);
scene.environment = pmrem.fromScene(envScene).texture;
scene.environmentIntensity = 0.45;
scene.fog = new THREE.FogExp2('#a9c4c0', 0.0042);

const light = new THREE.DirectionalLight('#fff2dc', 3.2);
light.castShadow = true; light.shadow.mapSize.set(2048, 2048);
light.shadow.camera.left = -40; light.shadow.camera.right = 40; light.shadow.camera.top = 40; light.shadow.camera.bottom = -40;
light.shadow.camera.far = 300; light.shadow.bias = -0.0005; light.shadow.normalBias = 0.04;
scene.add(light, light.target);
scene.add(new THREE.HemisphereLight('#cfe6ff', '#3a4a1a', 0.5));

/* ---------- noise and heights ---------- */
function rng(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const R = rng(42);
const perm = Array.from({ length: 512 }, () => R());
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const h = (a, b) => perm[((a * 73 + b * 151) & 511 + 512) % 512];
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * sx, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * sx;
  return a + (b - a) * sz;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;

// the trail: a winding line from west (mangrove) to east (snow)
const pathZ = (x) => 14 * Math.sin(x / 22) + 5 * Math.sin(x / 9 + 1);
const AMP = [1.0, 7, 2.2, 10], BASE = [0.2, 1.2, 0.8, 1.4];
function height(x, z) {
  const zi = zoneAt(x), f = zoneBlend(x), nz = Math.min(3, zi + 1), k = f > 0.85 ? (f - 0.85) / 0.15 : 0;
  const n = fbm(x * 0.045, z * 0.045);
  const raw = (q) => {
    let h = BASE[q] + AMP[q] * n * n * 2;
    if (q === 0) h = 0.5 + 1.4 * n - (Math.sin(x * 0.21 + n * 4) * Math.cos(z * 0.17) > 0.15 ? 2.2 : 0);
    return h;
  };
  let h = raw(zi) * (1 - k) + raw(nz) * k;
  // hills rise at the far edges
  const e = Math.max(0, Math.abs(z) - 45);
  h += e * e * 0.05 * (0.6 + n);
  const d = Math.abs(z - pathZ(x));
  if (d < 5.5) { const t = Math.max(0, (d - 3.2) / 2.3); h = 0.55 + (h - 0.55) * t * t; }
  return h;
}

/* ---------- terrain ---------- */
const SIZE = 260, SEG = 260;
const geo = new THREE.PlaneGeometry(SIZE, 140, SEG, 140);
geo.rotateX(-Math.PI / 2);
const pos = geo.attributes.position, cols = [];
const C = {
  mud: new THREE.Color('#4a3f26'), mangrove: new THREE.Color('#36621f'), forest: new THREE.Color('#1f4a14'),
  grass: new THREE.Color('#7a8a2a'), snow: new THREE.Color('#eef3f8'), rock: new THREE.Color('#6d655c'), sand: new THREE.Color('#c8b07a'),
};
const tmp = new THREE.Color();
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), z = pos.getZ(i), h = height(x, z);
  pos.setY(i, h);
  const zi = zoneAt(x), n = vnoise(x * 0.3, z * 0.3);
  const base = [C.mangrove, C.forest, C.grass, C.snow][zi];
  tmp.copy(base);
  if (zi === 0 && h < 0.4) tmp.copy(C.mud);
  if (zi !== 3 && h > 6) tmp.lerp(C.rock, Math.min(1, (h - 6) / 4));
  if (zi === 3 && n < 0.3) tmp.lerp(C.rock, 0.25);
  tmp.offsetHSL(0, 0, (n - 0.5) * 0.08);
  cols.push(tmp.r, tmp.g, tmp.b);
}
geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
geo.computeVertexNormals();
const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);

/* ---------- water ---------- */
const waterGeo = new THREE.PlaneGeometry(SIZE, 140, 120, 60); waterGeo.rotateX(-Math.PI / 2);
const waterMat = new THREE.MeshPhysicalMaterial({ color: '#24443a', roughness: 0.3, metalness: 0.0, transparent: true, opacity: 0.93, clearcoat: 0, envMapIntensity: 0.3 });
const water = new THREE.Mesh(waterGeo, waterMat); water.position.y = 0.05; water.receiveShadow = true; scene.add(water);
const wpos = waterGeo.attributes.position, wbase = Float32Array.from(wpos.array);

/* ---------- vegetation (instanced) ---------- */
const dummy = new THREE.Object3D();
function scatter(count, zone, test = () => true) {
  const out = [];
  let tries = 0;
  while (out.length < count && tries++ < count * 40) {
    const x = -120 + zone * 60 + R() * 60, z = -60 + R() * 120, h = height(x, z);
    if (Math.abs(z - pathZ(x)) < 9 || !test(h, x, z)) continue;
    out.push([x, h, z]);
  }
  return out;
}
function lumpy(r, detail = 1, amt = 0.25) {
  const g = new THREE.SphereGeometry(r, 10 + detail * 6, 8 + detail * 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(1 + (vnoise(v.x * 1.4 + 9 + v.y * 0.7, v.z * 1.4 + v.y) - 0.5) * amt * 2.4); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}
function inst(geom, mat, list, place) {
  const m = new THREE.InstancedMesh(geom, mat, list.length);
  m.castShadow = true; m.receiveShadow = true;
  list.forEach((p, i) => { place(dummy, p, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  if (mat.vertexColors === false && m.instanceColor === null) { /* fine */ }
  scene.add(m);
  return m;
}
function tint(m, list, cols) { list.forEach((_, i) => m.setColorAt(i, new THREE.Color(cols[Math.floor(R() * cols.length)]))); m.instanceColor.needsUpdate = true; }
const bark = new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: 1 });
const leaf = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });

// mangroves: trunks on stilt roots, round dark crowns, by the water
const mang = scatter(170, 0, (h) => h > 0.05 && h < 2.4);
inst(new THREE.CylinderGeometry(0.18, 0.3, 3, 6), bark, mang, (d, [x, h, z]) => { d.position.set(x, h + 1.3, z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); });
for (let k = 0; k < 4; k++) {
  inst(new THREE.CylinderGeometry(0.05, 0.08, 1.8, 4), bark, mang, (d, [x, h, z], i) => {
    const a = k * 1.57 + i; d.position.set(x + Math.cos(a) * 0.5, h + 0.4, z + Math.sin(a) * 0.5); d.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
  });
}
tint(inst(lumpy(2.0), leaf, mang, (d, [x, h, z], i) => { d.position.set(x, h + 3.4, z); d.rotation.set(0, i, 0); d.scale.set(1.3, 0.75, 1.3); }), mang, ['#2f5a24', '#3a6a2a', '#2a4f22']);

// rainforest: tall trunks, layered crowns, ferns and palms below
const rf = scatter(420, 1, (h) => h > 0.4);
inst(new THREE.CylinderGeometry(0.25, 0.45, 12, 7), bark, rf, (d, [x, h, z], i) => { const s = 0.7 + (i % 5) * 0.12; d.position.set(x, h + 6 * s, z); d.scale.set(1, s, 1); d.rotation.set(0, 0, 0); });
tint(inst(lumpy(3.2, 1, 0.3), leaf, rf, (d, [x, h, z], i) => { const s = 0.7 + (i % 5) * 0.12; d.position.set(x, h + 12 * s, z); d.scale.set(1.2, 0.6, 1.2); d.rotation.set(0, i, 0); }), rf, ['#1f5a1c', '#2b6b22', '#356f1e', '#20501c']);
tint(inst(lumpy(2.2, 1, 0.3), leaf, rf, (d, [x, h, z], i) => { d.position.set(x + 1.5, h + 7, z - 1); d.scale.set(1, 0.6, 1); d.rotation.set(0, i * 2, 0); }), rf, ['#2e7a2a', '#3d8a2e', '#24602a']);
const ferns = scatter(900, 1, (h) => h > 0.3);
tint(inst(lumpy(0.9, 0, 0.4), leaf, ferns, (d, [x, h, z], i) => { d.position.set(x, h + 0.3, z); d.scale.set(1.3, 0.6, 1.3); d.rotation.set(0, i, 0); }), ferns, ['#3f8a2e', '#4f9a36', '#2f7026']);

// terai: very tall grass that sways, a few sal trees, flowers
const grassMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide });
const wind = { value: 0 };
grassMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = wind;
  sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n float sway = sin(uTime * 1.6 + instanceMatrix[3].x * 0.25 + instanceMatrix[3].z * 0.2) * 0.35 * uv.y;\n transformed.x += sway; transformed.z += sway * 0.4;');
};
const blade = new THREE.PlaneGeometry(0.35, 3.2, 1, 4); blade.translate(0, 1.6, 0);
{ const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y / 3.4)); } }
const grass = scatter(14000, 2, (h) => h > 0.4 && h < 5);
tint(inst(blade, grassMat, grass, (d, [x, h, z], i) => { d.position.set(x, h - 0.1, z); d.rotation.set((R() - 0.5) * 0.3, R() * 6.3, (R() - 0.5) * 0.3); d.scale.setScalar(0.7 + R() * 0.8); }), grass, ['#9aa845', '#b4b552', '#7f9a3a', '#c2b45e']);
const sal = scatter(70, 2, (h) => h > 0.6);
inst(new THREE.CylinderGeometry(0.22, 0.35, 8, 7), bark, sal, (d, [x, h, z]) => { d.position.set(x, h + 4, z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); });
tint(inst(lumpy(2.6, 1, 0.3), leaf, sal, (d, [x, h, z], i) => { d.position.set(x, h + 8.5, z); d.scale.set(1.2, 0.8, 1.2); d.rotation.set(0, i, 0); }), sal, ['#4f7a2a', '#5d8a30']);

// taiga: tall pines with snow, falling snow
const pines = scatter(520, 3, (h) => h > 0.4 && h < 14);
inst(new THREE.CylinderGeometry(0.15, 0.3, 3, 6), bark, pines, (d, [x, h, z], i) => { const s = 0.8 + (i % 4) * 0.15; d.position.set(x, h + 1.5 * s, z); d.scale.setScalar(s); d.rotation.set(0, 0, 0); });
for (let k = 0; k < 3; k++) {
  const cone = new THREE.ConeGeometry(2.3 - k * 0.6, 3.4, 9); cone.translate(0, 1.7, 0);
  tint(inst(cone, leaf, pines, (d, [x, h, z], i) => { const s = 0.8 + (i % 4) * 0.15; d.position.set(x, h + (2 + k * 2.2) * s, z); d.scale.setScalar(s); d.rotation.set(0, i, 0); }), pines, ['#1f3f30', '#244a35', '#2a4a3a']);
  const cap = new THREE.ConeGeometry(2.0 - k * 0.55, 1.3, 9); cap.translate(0, 2.8, 0);
  inst(cap, new THREE.MeshStandardMaterial({ color: '#f4f8fc', roughness: 0.7 }), pines, (d, [x, h, z], i) => { const s = 0.8 + (i % 4) * 0.15; d.position.set(x, h + (2 + k * 2.2) * s, z); d.scale.setScalar(s); d.rotation.set(0, i, 0); });
}
const flakes = new THREE.BufferGeometry(), fl = [];
for (let i = 0; i < 4000; i++) fl.push(60 + R() * 70, R() * 30, -50 + R() * 100);
flakes.setAttribute('position', new THREE.Float32BufferAttribute(fl, 3));
const snow = new THREE.Points(flakes, new THREE.PointsMaterial({ color: '#ffffff', size: 0.18, transparent: true, opacity: 0.9 }));
scene.add(snow);

// rocks everywhere
const rocks = [0, 1, 2, 3].flatMap((zn) => scatter(40, zn, (h) => h > 0.3));
tint(inst(lumpy(1, 1, 0.35), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), rocks, (d, [x, h, z], i) => { d.position.set(x, h, z); d.scale.set(1 + (i % 3) * 0.5, 0.6, 1 + (i % 2) * 0.4); d.rotation.set(0, i, 0); }), rocks, ['#77706a', '#8a837a', '#6a645e']);

/* ---------- the board: a bright trail of glossy spaces ---------- */
const COLORS = [
  { name: 'Red', css: '#e8344a' }, { name: 'Yellow', css: '#ffc22e' }, { name: 'Green', css: '#2fc46a' }, { name: 'Blue', css: '#2f86f5' }, { name: 'Purple', css: '#9a5cf0' },
];
const tiles = [];
{
  const pts = [];
  for (let x = -110; x <= 110; x += 0.5) pts.push(new THREE.Vector3(x, 0.6, pathZ(x)));
  const curve = new THREE.CatmullRomCurve3(pts), N = 64;
  for (let i = 0; i < N; i++) {
    const p = curve.getPointAt(i / (N - 1));
    const special = i % 8 === 4 ? 'tiger' : i === 0 ? 'start' : i === N - 1 ? 'end' : null;
    const col = special === 'tiger' ? '#ff8a1e' : special ? '#ffffff' : COLORS[i % 5].css;
    const mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.4 });
    const t = new THREE.Mesh(new THREE.CylinderGeometry(special === 'end' || special === 'start' ? 2.6 : 1.55, 1.7, 0.45, 32), mat);
    t.position.set(p.x, 0.75, p.z); t.castShadow = true; t.receiveShadow = true; scene.add(t);
    if (special === 'tiger') {
      for (const o of [-0.6, 0, 0.6]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 1.8 - Math.abs(o)), new THREE.MeshStandardMaterial({ color: '#1a120c' }));
        st.position.set(p.x + o, 1.0, p.z); scene.add(st);
      }
    }
    tiles.push({ x: p.x, z: p.z, color: special ? -1 : i % 5, special });
  }
  // a sanctuary gate at the end
  const end = tiles[tiles.length - 1], wood = new THREE.MeshStandardMaterial({ color: '#7a4a24', roughness: 0.8 });
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 6, 10), wood); post.position.set(end.x + s * 2.6, 3.6, end.z); post.castShadow = true; scene.add(post); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.7, 0.7), new THREE.MeshPhysicalMaterial({ color: '#ff8a1e', clearcoat: 1 })); beam.position.set(end.x, 6.6, end.z); beam.castShadow = true; scene.add(beam);
}

/* ---------- player pieces: you are a tiger; the rivals are glossy pieces ---------- */
function piece(css) {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: css, roughness: 0.2, clearcoat: 1 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.25, 24), m); base.position.y = 0.12;
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.4, 24), m); body.position.y = 0.9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), m); head.position.y = 1.75;
  for (const p of [base, body, head]) { p.castShadow = true; g.add(p); }
  return g;
}
const TILE_Y = 0.98;
const players = [
  { name: 'You', css: '#ff3355', tiger: true }, { name: 'Asha', css: '#2f86f5' }, { name: 'Kofi', css: '#f2f2f2' },
].map((p, i) => {
  const mesh = p.tiger ? makeTiger('bengal', 11) : piece(p.css);
  if (p.tiger) mesh.scale.setScalar(0.62);
  scene.add(mesh);
  return { ...p, mesh, off: i, tile: 0, walkT: 0 };
});
const me = players[0];
const spot = (p, k) => { const a = p.off * 2.1, r = p.tiger ? 0 : 0.9; return [tiles[k].x + Math.cos(a) * r, tiles[k].z + Math.sin(a) * r]; };
function placePiece(p, x, z, y = TILE_Y) { p.mesh.position.set(x, y, z); }
players.forEach((p) => { const [x, z] = spot(p, 0); placePiece(p, x, z); });
me.mesh.rotation.y = 0;

/* ---------- wild tigers, each in its own habitat, close to the trail ---------- */
const tigers = [
  { t: makeTiger('bengal', 3), cx: -96, r: 4.5, speed: 0.06, zone: 0 },
  { t: makeTiger('sumatran', 5), cx: -62, r: 5, speed: 0.05, zone: 1 },
  { t: makeTiger('bengal', 7), cx: -8, r: 5, speed: 0.05, zone: 2 },
  { t: makeTiger('amur', 9), cx: 78, r: 5, speed: 0.05, zone: 3 },
];
tigers.forEach((T, i) => { T.cz = pathZ(T.cx) + (i % 2 ? -8.5 : 8.5); scene.add(T.t); });
const MEET = [
  'A Bengal tiger in the Sundarbans. These tigers swim well and cross tidal rivers.',
  'A Sumatran tiger: the smallest living tiger, with close, dark stripes.',
  'A Bengal tiger in tall grass. Its stripes hide it in the grass.',
  'An Amur tiger: paler, with long, thick winter fur.',
];

/* ---------- UI ---------- */
const $ = (id) => document.getElementById(id);
let mode = 'play', tourT = 0, current = -1, moving = null, turn = 0, aiWait = 0, met = -1, toastT = 0;
function showZone(i) {
  if (i === current) return;
  current = i;
  const Z = ZONES[i];
  $('zname').textContent = Z.name; $('zwhere').textContent = Z.where;
  $('ztiger').textContent = Z.tiger; $('zclimate').textContent = Z.climate;
  $('ztemp').textContent = Z.temp; $('zrain').textContent = Z.rain; $('zlife').textContent = Z.life;
  $('zone').dataset.z = Z.id;
}
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; toastT = 4.5; }
function nextTileOfColor(from, c) { for (let k = from + 1; k < tiles.length; k++) if (tiles[k].color === c) return k; return tiles.length - 1; }
function drawCard() {
  if (moving) return;
  const p = players[turn];
  // walking away from the trail: go back to your space first, then play the card
  if (p.tiger && (mode === 'walk' || home)) { if (mode === 'walk') setMode('play'); pending = true; return; }
  const c = Math.floor(R() * 5), dbl = R() < 0.25;
  let to = nextTileOfColor(p.tile, c); if (dbl) to = nextTileOfColor(to, c);
  $('card').style.setProperty('--c', COLORS[c].css);
  $('card').dataset.dbl = dbl ? '1' : '0';
  $('cardname').textContent = (dbl ? 'Double ' : '') + COLORS[c].name;
  $('card').hidden = false;
  $('who').textContent = `${p.name}: walk to the next ${dbl ? 'two ' : ''}${COLORS[c].name.toLowerCase()} space${dbl ? 's' : ''}`;
  moving = { p, from: p.tile, to, t: 0 };
}
// walk mode: you steer your tiger anywhere; it walks back to its space for the next card
let home = null, pending = false;
function setMode(m) {
  if (m === 'play' && mode === 'walk') home = true;
  mode = m;
  document.body.dataset.mode = m;
  $('walk').textContent = m === 'walk' ? 'Back to the trail' : 'Walk the tiger';
  $('help').textContent = m === 'walk' ? (matchMedia('(pointer:coarse)').matches ? 'Use the stick to walk. Drag the world to look around.' : 'WASD or arrow keys walk. Drag to look around.') : 'Drag to look around. Scroll or pinch to zoom.';
}
$('draw').onclick = () => { if (turn === 0) drawCard(); };
$('walk').onclick = () => setMode(mode === 'walk' ? 'play' : 'walk');
$('tour').onclick = () => setMode(mode === 'tour' ? 'play' : 'tour');
$('zone').onclick = () => $('zone').classList.toggle('open');
const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); $('draw').click(); }
  if (/^(Arrow|Key[WASD])/.test(e.code) && mode !== 'walk' && !moving) setMode('walk');
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
// touch stick
const stick = { x: 0, y: 0, id: null };
{
  const el = $('stick'), knob = el.firstElementChild;
  const set = (e) => {
    const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = r.width / 2;
    const l = Math.min(1, Math.hypot(dx, dy) / m), a = Math.atan2(dy, dx);
    stick.x = Math.cos(a) * l; stick.y = Math.sin(a) * l;
    knob.style.transform = `translate(${stick.x * m * 0.6}px,${stick.y * m * 0.6}px)`;
  };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); stick.id = e.pointerId; el.setPointerCapture(e.pointerId); set(e); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) set(e); });
  const end = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

/* ---------- loop ---------- */
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const clock = new THREE.Clock();
camera.position.set(tiles[0].x - 9, 9, tiles[0].z + 6); controls.target.set(tiles[0].x, 1, tiles[0].z);
const Q = new URLSearchParams(location.search);
if (Q.get('look')) { mode = 'look'; window.__lookAt = +Q.get('look'); }
setMode(mode);
const tv = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), lastTarget = new THREE.Vector3().copy(controls.target);
const wrapA = (x) => { while (x > Math.PI) x -= Math.PI * 2; while (x < -Math.PI) x += Math.PI * 2; return x; };
const ease = (rate, dt) => 1 - Math.exp(-rate * dt); // frame-rate independent smoothing

/* ---------- locomotion: one controller for every tiger ----------
   A tiger turns at a limited rate, slows down for sharp turns, speeds up and slows down
   smoothly, and only moves forward (never sideways). Its legs are driven by the distance it
   really moves, so the feet stay planted. */
const WALK = 1.05, TROT = 1.8; // world units a second (your tiger is 0.62 size)
function mover(mesh, heading = 0) { return { mesh, heading, speed: 0, turn: 0, y: mesh.position.y, pitch: 0, swim: false }; }
function drive(m, dt, wantHeading, wantSpeed, opts = {}) {
  const err = wrapA(wantHeading - m.heading);
  const maxTurn = opts.maxTurn || 1.8;
  const wantTurn = Math.max(-maxTurn, Math.min(maxTurn, err * 2.6));
  m.turn += (wantTurn - m.turn) * ease(5, dt);
  m.heading = wrapA(m.heading + m.turn * dt);
  // sharp turn: slow down and turn on the spot, like a big cat
  const align = Math.max(0, Math.cos(Math.min(Math.PI, Math.abs(err) * 1.3)));
  const target = wantSpeed * (0.15 + 0.85 * align) * (m.swim ? 0.55 : 1);
  m.speed += (target - m.speed) * ease(target > m.speed ? 1.8 : 3.2, dt);
  if (m.speed < 0.003) m.speed = 0;
  const P = m.mesh.position, fx = Math.cos(m.heading), fz = -Math.sin(m.heading);
  const nx = Math.max(-118, Math.min(118, P.x + fx * m.speed * dt)), nz = Math.max(-58, Math.min(58, P.z + fz * m.speed * dt));
  if (height(nx, nz) < 9 || opts.trail) { P.x = nx; P.z = nz; } else m.speed *= 0.5;
  m.mesh.rotation.y = m.heading;
  // ground: on the trail spaces, on land following the slope, or swimming
  let gy, pitch = 0;
  if (opts.trail) { gy = TILE_Y; m.swim = false; }
  else {
    const h = height(P.x, P.z);
    m.swim = h < 0.05;
    if (m.swim) gy = -0.5;
    else { gy = h; pitch = Math.atan2(height(P.x + fx, P.z + fz) - height(P.x - fx, P.z - fz), 2); }
  }
  m.y += (gy - m.y) * ease(8, dt);
  P.y = m.y;
  m.mesh.userData.update(dt, m.speed, m.turn, m.swim, Math.max(-0.4, Math.min(0.4, pitch)));
}
// steer toward a point: arrive gently at the last one; returns true when stopped there
function seek(m, dt, x, z, speed, last, opts) {
  const P = m.mesh.position, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
  const want = last ? Math.min(speed, d * 1.4) : speed;
  drive(m, dt, d > 0.05 ? Math.atan2(-dz, dx) : m.heading, d > 0.05 ? want : 0, opts);
  return last && d < 0.12;
}
const myMove = mover(me.mesh, 0);
function arrive(p) {
  p.tile = moving.to;
  if (!p.tiger) { const [x, z] = spot(p, moving.to); placePiece(p, x, z); }
  const sp2 = tiles[moving.to].special;
  if (sp2 === 'tiger') toast(`${p.name} landed on a tiger space: a ${ZONES[zoneAt(tiles[moving.to].x)].tiger} card!`);
  if (sp2 === 'end') toast(`${p.name} reached the tiger sanctuary!`);
  moving = null; turn = (turn + 1) % players.length; aiWait = 1.1;
  $('turn').textContent = turn === 0 ? 'Your turn' : `${players[turn].name}'s turn`;
  $('draw').disabled = turn !== 0;
}
const onTrailAt = (x, z) => Math.abs(z - pathZ(x)) < 2.2;
window.__step = (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) tick(dt); renderer.render(scene, camera); };

// wild tigers: each walks a loop by following a point ahead of it, and stops now and then to look around
tigers.forEach((T, i) => {
  T.a = i; T.pause = 6 + i * 3; T.rest = 0;
  T.m = mover(T.t, 0);
  T.t.position.set(T.cx + T.r, height(T.cx + T.r, T.cz), T.cz); T.m.y = T.t.position.y;
});
function tick(dt) {
  const t = (window.__t = (window.__t || 0) + dt);
  wind.value = t;
  for (let i = 0; i < wpos.count; i++) { const x = wbase[i * 3], z = wbase[i * 3 + 2]; wpos.setY(i, Math.sin(x * 0.4 + t * 1.2) * 0.05 + Math.cos(z * 0.5 + t) * 0.05); }
  wpos.needsUpdate = true; waterGeo.computeVertexNormals();
  const sp = flakes.attributes.position;
  for (let i = 0; i < sp.count; i++) { let y = sp.getY(i) - dt * 1.6; if (y < 0) y += 30; sp.setY(i, y); sp.setX(i, sp.getX(i) + Math.sin(t + i) * dt * 0.3); }
  sp.needsUpdate = true;
  tigers.forEach((T, i) => {
    const P = T.t.position, cx = T.cx + Math.cos(T.a) * T.r, cz = T.cz + Math.sin(T.a) * T.r * 0.6;
    if (Math.hypot(cx - P.x, cz - P.z) < 1.8) T.a += dt * 0.25; // move the point on when the tiger is close
    if ((T.pause -= dt) <= 0) { T.rest = 2.5 + (i % 3); T.pause = 10 + i * 2.3; }
    if (T.rest > 0) { T.rest -= dt; drive(T.m, dt, T.m.heading, 0); }
    else seek(T.m, dt, cx, cz, 1.25, false, { maxTurn: 0.7 });
    // meet a wild tiger when your tiger walks near it
    if (i !== met && me.mesh.position.distanceTo(P) < 6) { met = i; toast(MEET[i]); }
  });
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;

  // your tiger
  if (moving && moving.p.tiger) {
    // walk the trail from space to space, and stop gently on the last one
    const k = moving.k ?? (moving.k = moving.from + 1);
    const [x, z] = spot(me, k), last = k >= moving.to;
    if (seek(myMove, dt, x, z, TROT, last, { trail: true }) || (!last && Math.hypot(x - me.mesh.position.x, z - me.mesh.position.z) < 0.9)) {
      if (last) arrive(me); else moving.k = k + 1;
    }
  } else if (home) {
    const [x, z] = spot(me, me.tile);
    if (seek(myMove, dt, x, z, TROT, true, { trail: onTrailAt(me.mesh.position.x, me.mesh.position.z) && Math.hypot(x - me.mesh.position.x, z - me.mesh.position.z) < 3 })) {
      home = null; if (pending) { pending = false; drawCard(); }
    }
  } else if (mode === 'walk') {
    const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x;
    const iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y;
    const l = Math.hypot(ix, iz);
    const onTrail = onTrailAt(me.mesh.position.x, me.mesh.position.z) && Math.abs(me.mesh.position.z - pathZ(me.mesh.position.x)) < 1.6;
    if (l > 0.12) {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); side.crossVectors(fwd, camera.up).normalize();
      const mx = side.x * ix - fwd.x * iz, mz = side.z * ix - fwd.z * iz;
      drive(myMove, dt, Math.atan2(-mz, mx), (keys.ShiftLeft ? TROT : WALK) * Math.min(1, l), { trail: onTrail });
    } else drive(myMove, dt, myMove.heading, 0, { trail: onTrail });
  } else drive(myMove, dt, myMove.heading, 0, { trail: true });

  // the rivals' pieces hop from space to space
  if (moving && !moving.p.tiger) {
    const p = moving.p;
    moving.t += dt * 3.2;
    const k = Math.floor(moving.t), from = moving.from + k;
    if (from >= moving.to) arrive(p);
    else {
      const f = moving.t - k, [ax, az] = spot(p, from), [bx, bz] = spot(p, from + 1);
      placePiece(p, ax + (bx - ax) * f, az + (bz - az) * f, TILE_Y + Math.sin(f * Math.PI) * 1.2);
    }
  } else if (!moving && !home && turn !== 0 && (aiWait -= dt) <= 0) drawCard();

  // camera
  if (mode === 'look') {
    const T = tigers[window.__lookAt].t.position;
    controls.target.copy(T).add(new THREE.Vector3(0, 1, 0));
    camera.position.copy(T).add(new THREE.Vector3(3.2, 2.2, 4.2));
  } else if (mode === 'tour') {
    tourT += dt * 4;
    const x = -105 + (tourT % 215);
    tv.set(x, 1.5, pathZ(x));
    controls.target.lerp(tv, 0.05);
    camera.position.lerp(tv.clone().add(new THREE.Vector3(-10, 18, 18)), 0.03);
  } else {
    const focus = moving ? moving.p.mesh.position : me.mesh.position;
    tv.copy(focus); tv.y += 1;
    // move the camera with the target, so the view follows like a chase camera
    const d = tv.clone().sub(controls.target).multiplyScalar(ease(4, dt));
    controls.target.add(d); camera.position.add(d);
    const dist = camera.position.distanceTo(controls.target);
    if (dist > 30) camera.position.lerp(controls.target, ease(1, dt));
  }
  controls.update();
  showZone(zoneAt(mode === 'walk' ? me.mesh.position.x : controls.target.x));
  light.position.copy(controls.target).addScaledVector(sun, 120); light.target.position.copy(controls.target);
  scene.fog.color.set(current === 3 ? '#c8d6e2' : current === 0 ? '#9fb8ac' : '#a9c4c0');
}
let stopped = Q.has('still');
function frame() {
  if (!stopped) { tick(Math.min(0.05, clock.getDelta())); renderer.render(scene, camera); }
  requestAnimationFrame(frame);
}
showZone(0);
requestAnimationFrame(frame);
window.__ready = true;
window.__me = me.mesh; window.__myMove = myMove; window.__drive = drive; window.__camera = camera; window.__render = () => renderer.render(scene, camera); window.__pathZ = pathZ; window.__height = height;
