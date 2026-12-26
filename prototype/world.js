// The world: four climates from west to east, real leaves, weather you can see, and the trail's shape.
// It knows nothing about rules. main.js tells it which weather to show with setMood().
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const zoneAt = (x) => Math.max(0, Math.min(3, Math.floor((x + 120) / 60)));
export const pathZ = (x) => 14 * Math.sin(x / 22) + 5 * Math.sin(x / 9 + 1);
const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

function rng(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const R = rng(42), perm = Array.from({ length: 512 }, () => R());
export function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const h = (a, b) => perm[((a * 73 + b * 151) & 511 + 512) % 512];
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * sx, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * sx;
  return a + (b - a) * sz;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;

// distance to the trail's centre line (corrected for its slope, so bends stay as wide as straights)
export function trailDist(x, z) {
  const s = (14 / 22) * Math.cos(x / 22) + (5 / 9) * Math.cos(x / 9 + 1);
  return Math.abs(z - pathZ(x)) / Math.hypot(1, s);
}
export const FLAT = 0.55; // the height of the trail
const AMP = [1.0, 7, 2.2, 10], BASE = [0.2, 1.2, 0.8, 1.4];
export function height(x, z) {
  const zi = zoneAt(x), f0 = (x + 120) / 60, f = f0 - Math.floor(f0), nz = Math.min(3, zi + 1), k = smooth((f - 0.82) / 0.18);
  const n = fbm(x * 0.045, z * 0.045);
  const raw = (q) => {
    if (q === 0) return 0.55 + 1.3 * n - 2.1 * smooth((Math.sin(x * 0.21 + n * 4) * Math.cos(z * 0.17) - 0.02) * 4);
    return BASE[q] + AMP[q] * n * n * 2;
  };
  let h = raw(zi) * (1 - k) + raw(nz) * k;
  const e = Math.max(0, Math.abs(z) - 42);
  h += e * e * 0.05 * (0.6 + n);
  const wide = 3.4 + 12 * smooth((x + 66) / 10); // a tight bank in the mangroves, an open valley everywhere else
  const t = smooth((trailDist(x, z) - 2.9) / wide);
  return FLAT + (h - FLAT) * t;
}

/* ---------- the look of each kind of weather ---------- */
const MOOD = [
  {
    travel: { sun: 3.0, sunC: '#ffe8c2', fog: '#a9cbbd', fogD: 0.0085, cloud: 0.12, water: 0.4 },
    track: { sun: 3.1, sunC: '#fff0d6', fog: '#b9cbb0', fogD: 0.0075, cloud: 0.1, water: -0.6 },
  },
  {
    travel: { sun: 3.9, sunC: '#fff2c8', fog: '#bcd6a8', fogD: 0.011, cloud: 0.1, water: -0.2 },
    track: { sun: 0.9, sunC: '#cfe0dc', fog: '#7f978e', fogD: 0.021, cloud: 0.95, rain: 1, water: -0.1 },
  },
  {
    travel: { sun: 3.7, sunC: '#ffd79a', fog: '#e3cd9e', fogD: 0.0075, cloud: 0.05, water: -0.4 },
    track: { sun: 1.1, sunC: '#d2dcd8', fog: '#8b9c93', fogD: 0.017, cloud: 0.92, rain: 0.85, water: 0.1 },
  },
  {
    travel: { sun: 3.0, sunC: '#ffdcc0', fog: '#c0dcf6', fogD: 0.0065, cloud: 0.05, snow: 0.12, water: -1 },
    track: { sun: 1.3, sunC: '#dfe8f2', fog: '#c3ced9', fogD: 0.019, cloud: 0.95, snow: 1, water: -1 },
  },
];

export function makeWorld(renderer, scene, camera) {
  /* sky and light */
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(56), THREE.MathUtils.degToRad(215));
  const makeSky = () => {
    const s = new Sky(), u = s.material.uniforms;
    s.scale.setScalar(4000); u.turbidity.value = 5; u.rayleigh.value = 1.5; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
    u.sunPosition.value.copy(sunDir);
    return s;
  };
  const sky = makeSky(); scene.add(sky);
  const envScene = new THREE.Scene(); envScene.add(makeSky());
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene).texture;
  scene.environmentIntensity = 0.4;
  scene.fog = new THREE.FogExp2('#a9c4c0', 0.008);
  const light = new THREE.DirectionalLight('#fff2dc', 3.2);
  light.castShadow = true; light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 220 });
  light.shadow.bias = -0.0005; light.shadow.normalBias = 0.05;
  const hemi = new THREE.HemisphereLight('#cfe6ff', '#4a5a2a', 0.75);
  scene.add(light, light.target, hemi);
  // clouds and haze: a dome that blends the sky into the fog at the horizon, and hides it in the rain
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { c: { value: new THREE.Color() }, cloud: { value: 0 } },
    vertexShader: 'varying float vy; void main(){ vy = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 c; uniform float cloud; varying float vy;
      void main(){ float h = 1.0 - smoothstep(0.02, 0.34, vy); gl_FragColor = vec4(c * (1.0 + 0.12 * vy * cloud), max(h, cloud));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = 1; scene.add(dome);

  /* shared shader parts: wind, and a window through leaves between the camera and the tiger */
  const wind = { value: 0 }, focus = { value: new THREE.Vector3(0, 0, -10) };
  const see = (mat, sway) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = wind; sh.uniforms.uFocus = focus;
      if (sway) {
        sh.vertexShader = `uniform float uTime;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = uTime * 1.5 + instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.24;
          float sw = (sin(ph) + 0.4 * sin(ph * 2.3 + position.x * 2.0)) * ${sway};
          transformed.x += sw; transformed.z += sw * 0.5;`)}`;
      }
      sh.fragmentShader = `uniform vec3 uFocus;\n${sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 vp = -vViewPosition; float k = clamp(dot(vp, uFocus) / dot(uFocus, uFocus), 0.0, 1.0);
        float gap = length(vp - uFocus * k) - mix(0.7, 1.5, k);
        if (k < 0.93 && gap < fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) * 1.1) discard;`)}`;
      if (mat.alphaTest) { // leaves: light them by the crown's shape, not by each flat card
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
      }
    };
    return mat;
  };

  /* ground */
  const SIZE = 260, geo = new THREE.PlaneGeometry(SIZE, 140, 320, 172);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], col = (c) => new THREE.Color(c), tmp = new THREE.Color(), tm2 = new THREE.Color();
  const BASEC = [col('#5a7030'), col('#4a6a2a'), col('#98944a'), col('#dbe5ee')], EARTH = [col('#5a4a30'), col('#4f3a22'), col('#97794a'), col('#bfd9ea')];
  const MUD = col('#4d4230'), ROCK = col('#6d655c');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = height(x, z), n = vnoise(x * 0.3, z * 0.3), n2 = vnoise(x * 1.1 + 40, z * 1.1);
    pos.setY(i, h);
    const zf = (x + 120) / 60 - 0.5 + (n - 0.5) * 0.25, a = Math.max(0, Math.min(3, Math.floor(zf))), b = Math.min(3, a + 1), k = smooth((zf - a - 0.38) / 0.24);
    tmp.copy(BASEC[a]).lerp(BASEC[b], k);
    if (zoneAt(x) === 0) tmp.lerp(MUD, smooth((0.75 - h) / 0.35) * 0.9);
    if (zoneAt(x) !== 3 && h > 6) tmp.lerp(ROCK, Math.min(1, (h - 6) / 4));
    tm2.copy(EARTH[a]).lerp(EARTH[b], k);
    tmp.lerp(tm2, (1 - smooth((trailDist(x, z) + (n2 - 0.5) * 1.6 - 1.9) / 1.3)) * 0.92);
    tmp.offsetHSL((n2 - 0.5) * 0.02, 0, (n - 0.5) * 0.07 + (n2 - 0.5) * 0.05);
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), wet = { value: 0 };
  groundMat.onBeforeCompile = (sh) => { // small detail, so the ground is never one flat colour; it turns dark and shiny in the rain
    sh.uniforms.uWet = wet;
    sh.vertexShader = `varying vec3 vW;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;')}`;
    sh.fragmentShader = `varying vec3 vW; uniform float uWet;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
      ${sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float g = ns(vW.xz * 2.3) * 0.5 + ns(vW.xz * 7.0) * 0.3 + ns(vW.xz * 23.0) * 0.2;
        float warm = step(vW.x, 58.0);
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * g, mix(0.35, 1.0, warm)) * (1.0 - 0.3 * uWet * warm);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.45 + 0.4 * g, uWet * warm);')}`;
  };
  const ground = new THREE.Mesh(geo, groundMat); ground.receiveShadow = true; scene.add(ground);

  /* water */
  const waterGeo = new THREE.PlaneGeometry(SIZE, 140, 120, 60); waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, new THREE.MeshPhysicalMaterial({ color: '#2c5148', roughness: 0.22, transparent: true, opacity: 0.88, envMapIntensity: 0.55, specularIntensity: 0.5 }));
  water.receiveShadow = true; scene.add(water);
  const wpos = waterGeo.attributes.position, wbase = Float32Array.from(wpos.array);

  /* plants */
  const dummy = new THREE.Object3D(), solid = []; // solid: trunks and rocks that a tiger walks around
  function scatter(count, zone, clear, test = () => true, reach = 60) {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 40; tries++) {
      const x = -120 + zone * 60 + R() * 60, z = reach === 60 ? -60 + R() * 120 : pathZ(x) + (R() * 2 - 1) * reach, h = height(x, z);
      if (trailDist(x, z) < clear || !test(h, x, z)) continue;
      out.push([x, h, z, R()]);
    }
    return out;
  }
  function inst(geom, mat, list, place, tints, shadow = true) {
    const m = new THREE.InstancedMesh(geom, mat, list.length), c = new THREE.Color();
    m.castShadow = shadow; m.receiveShadow = true;
    list.forEach((p, i) => {
      dummy.rotation.set(0, i * 2.4, 0); dummy.scale.setScalar(1);
      place(dummy, p, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (tints) { c.set(tints[i % tints.length]).offsetHSL(0, 0, (p[3] - 0.5) * 0.05); m.setColorAt(i, c); }
    });
    m.computeBoundingSphere(); scene.add(m);
    return m;
  }
  const block = (list, r) => list.forEach(([x, , z]) => solid.push([x, z, r]));

  // a spray of leaves on a clear card
  const leafCard = (kind) => {
    const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), r = rng(kind.length * 77);
    const leaf = (x, y, a, l, w, shade) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = `rgb(${shade},${shade},${shade})`;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill();
      g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0); g.stroke();
      g.restore();
    };
    if (kind === 'needle') {
      for (let b = 0; b < 5; b++) {
        const y0 = 30 + b * 46;
        for (let i = 0; i < 70; i++) { const f = i / 70, x = 8 + f * 235, y = y0 + Math.sin(f * 3 + b) * 12; leaf(x, y, (i % 2 ? 1 : -1) * (0.75 + r() * 0.4), 22 + r() * 12, 1.8, 150 + r() * 100); }
      }
    } else if (kind === 'fern') {
      for (let i = 0; i < 26; i++) for (const s of [-1, 1]) leaf(128, 250 - i * 9.4, -Math.PI / 2 + s * (1.15 - i * 0.015), (1 - i / 28) * 105 + 8, 5.5, 165 + r() * 90);
    } else {
      for (let i = 0; i < 95; i++) {
        const a = r() * 6.3, d = Math.sqrt(r()) * 96;
        leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (r() - 0.5) * 1.8, 26 + r() * 20, 7 + r() * 5, 120 + r() * 135);
      }
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const leafMat = (kind, sway) => see(new THREE.MeshStandardMaterial({ map: leafCard(kind), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true, envMapIntensity: 0.6 }), sway);
  const broad = leafMat('broad', 0.07), needle = leafMat('needle', 0.04), fern = leafMat('fern', 0.05);
  // many leaf cards, pushed into a shape. at(i, r) gives the card's place, the way it faces, and its size
  function cards(n, seed, at) {
    const P = [], N = [], T = [], C = [], I = [], r = rng(seed), o = new THREE.Object3D(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const { p, out, size, up = size, shade = 1, rot } = at(i, r);
      o.position.copy(p);
      if (rot) o.rotation.copy(rot); else { o.lookAt(v.copy(p).add(out)); o.rotateX((r() - 0.5) * 1.3); o.rotateY((r() - 0.5) * 1.3); o.rotateZ(r() * 6.3); }
      o.updateMatrix();
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.set(a * size * 0.5, b * up * 0.5, 0).applyMatrix4(o.matrix);
        P.push(v.x, v.y, v.z); N.push(out.x, out.y, out.z); T.push((a + 1) / 2, (b + 1) / 2); C.push(shade, shade, shade);
      }
      const k = i * 4; I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    return g;
  }
  const crown = (n, rx, ry, size, seed) => cards(n, seed, (i, r) => {
    const y = 1 - 2 * ((i + 0.5) / n), a = i * 2.4, q = Math.sqrt(1 - y * y), d = 0.62 + 0.38 * Math.sqrt(r()), lump = 0.8 + 0.4 * r();
    const out = new THREE.Vector3(Math.cos(a) * q, y * 0.9 + 0.25, Math.sin(a) * q).normalize();
    return { p: new THREE.Vector3(Math.cos(a) * q * rx * d * lump, y * ry * d * lump, Math.sin(a) * q * rx * d * lump), out, size: size * (0.8 + r() * 0.5), shade: 0.5 + 0.5 * smooth(y * 0.6 + 0.55) * d };
  });
  const bark = see(new THREE.MeshStandardMaterial({ color: '#6a5140', roughness: 1 })), pale = see(new THREE.MeshStandardMaterial({ color: '#8d8272', roughness: 1 }));

  // mangroves: arching stilt roots, dark round crowns, breathing roots in the mud
  const mang = scatter(150, 0, 7.5, (h) => h > -0.9 && h < 2.4); block(mang, 0.75);
  inst(new THREE.CylinderGeometry(0.13, 0.22, 3.2, 7), bark, mang, (d, [x, h, z]) => { d.position.set(x, h + 2.4, z); });
  {
    const root = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 1.35, 0), new THREE.Vector3(0.75, 1.2, 0), new THREE.Vector3(1.15, -0.4, 0)), 7, 0.05, 5);
    for (let k = 0; k < 6; k++) inst(root, bark, mang, (d, [x, h, z], i) => { d.position.set(x, h + 0.05 * k, z); d.rotation.set(0, k * 1.05 + i, 0); d.scale.setScalar(0.8 + ((i + k) % 3) * 0.18); });
  }
  inst(crown(85, 2.3, 1.35, 1.35, 11), broad, mang, (d, [x, h, z, q]) => { d.position.set(x, h + 4.3, z); d.scale.setScalar(0.85 + q * 0.4); }, ['#4c8034', '#5b8f3a', '#42742f']);
  const spikes = scatter(2600, 0, 3.6, (h) => h > -0.7 && h < 0.62, 26);
  inst(new THREE.ConeGeometry(0.035, 0.42, 4), bark, spikes, (d, [x, h, z, q]) => { d.position.set(x, h + 0.14, z); d.scale.setScalar(0.6 + q * 0.8); }, null, false);

  // rainforest: tall pale trunks with buttress roots, three layers of leaves, ferns
  const rf = scatter(300, 1, 7.5, (h) => h > 0.4); block(rf, 0.8);
  inst(new THREE.CylinderGeometry(0.22, 0.42, 14, 8), pale, rf, (d, [x, h, z, q]) => { d.position.set(x, h + 7 * (0.75 + q * 0.4), z); d.scale.set(1, 0.75 + q * 0.4, 1); });
  {
    const fin = new THREE.BufferGeometry();
    fin.setAttribute('position', new THREE.Float32BufferAttribute([0.25, 2.6, 0, 1.35, -0.3, 0.05, 0.1, -0.3, 0, 0.25, 2.6, 0, 0.1, -0.3, 0, 1.35, -0.3, -0.05], 3)); fin.computeVertexNormals();
    for (let k = 0; k < 4; k++) inst(fin, pale, rf, (d, [x, h, z], i) => { d.position.set(x, h, z); d.rotation.set(0, k * 1.57 + i, 0); });
  }
  inst(crown(80, 3.4, 1.7, 2.0, 21), broad, rf, (d, [x, h, z, q]) => { d.position.set(x, h + 14 * (0.75 + q * 0.4), z); d.scale.setScalar(0.9 + q * 0.4); }, ['#4f8a2c', '#639c38', '#3f7a2a', '#79a63c']);
  inst(crown(50, 2.3, 1.3, 1.7, 22), broad, rf.filter((_, i) => i % 3), (d, [x, h, z, q], i) => { d.position.set(x + 1.6, h + 6.5 + q * 2, z - 1); d.scale.setScalar(0.8 + (i % 3) * 0.15); }, ['#3f7d2c', '#56923a', '#356b2c']);
  // a plant with arching fronds
  const fronds = (n, len, seed) => cards(n * 2, seed, (i, r) => {
    const a = (Math.floor(i / 2) / n) * 6.283 + r() * 0.3, seg = i % 2, tilt = seg ? 1.45 : 0.75, L = len * 0.55;
    const base = seg ? L * Math.sin(0.75) : 0, by = seg ? L * Math.cos(0.75) : 0, m = L / 2;
    const p = new THREE.Vector3(Math.cos(a) * (base + Math.sin(tilt) * m), by + Math.cos(tilt) * m, Math.sin(a) * (base + Math.sin(tilt) * m));
    const rot = new THREE.Euler(tilt, Math.PI / 2 - a, 0, 'YXZ');
    return { p, rot, out: new THREE.Vector3(Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4).normalize(), size: len * 0.5, up: L, shade: 0.75 + r() * 0.3 };
  });
  const fernSpots = [...scatter(700, 1, 3.4, (h) => h > 0.3, 24), ...scatter(90, 0, 4, (h) => h > 0.7, 20), ...scatter(70, 2, 4, (h) => h > 0.5, 20)];
  inst(fronds(8, 1.5, 31), fern, fernSpots, (d, [x, h, z, q]) => { d.position.set(x, h - 0.05, z); d.scale.setScalar((0.55 + q * 0.7) * Math.min(1.1, 0.45 + trailDist(x, z) * 0.09)); }, ['#5fa03a', '#74b046', '#4c8c36'], false);
  const palms = scatter(80, 1, 6, (h) => h > 0.4, 26); block(palms, 0.5);
  inst(new THREE.CylinderGeometry(0.07, 0.11, 3, 6), bark, palms, (d, [x, h, z]) => { d.position.set(x, h + 1.4, z); });
  inst(fronds(11, 3.2, 33), fern, palms, (d, [x, h, z, q]) => { d.position.set(x, h + 2.8, z); d.scale.setScalar(0.8 + q * 0.4); }, ['#5d9a38', '#6fae40']);

  // grass: blades that bend, short by the trail and very tall in the terai
  const blades = (n, hgt, w, spread, seed) => {
    const P = [], N = [], C = [], T = [], I = [], r = rng(seed);
    for (let b = 0; b < n; b++) {
      const a = r() * 6.3, x = (r() - 0.5) * spread, z = (r() - 0.5) * spread, H = hgt * (0.65 + r() * 0.5), lean = 0.15 + r() * 0.35, ca = Math.cos(a), sa = Math.sin(a), k0 = P.length / 3;
      [[0, 1], [0.4, 0.8], [0.75, 0.5], [1, 0]].forEach(([f, ww]) => {
        for (const s of f === 1 ? [0] : [-1, 1]) {
          const l = lean * H * f * f; P.push(x + ca * l - sa * s * w * ww, H * f, z + sa * l + ca * s * w * ww);
          N.push(ca * 0.25, 0.95, sa * 0.25); T.push(0, f); const c = 0.42 + 0.62 * f; C.push(c, c, c);
        }
      });
      I.push(k0, k0 + 1, k0 + 2, k0 + 1, k0 + 3, k0 + 2, k0 + 2, k0 + 3, k0 + 4, k0 + 3, k0 + 5, k0 + 4, k0 + 4, k0 + 5, k0 + 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    return g;
  };
  const grassMat = see(new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, vertexColors: true, envMapIntensity: 0.5 }), '0.16 * uv.y * uv.y * (0.4 + position.y)');
  const tall = scatter(6200, 2, 4.9, (h) => h > 0.3 && h < 6);
  inst(blades(6, 2.6, 0.05, 0.8, 41), grassMat, tall, (d, [x, h, z, q]) => { d.position.set(x, h - 0.08, z); d.scale.setScalar((0.6 + q * 0.6) * Math.min(1.3, 0.6 + (trailDist(x, z) - 5) * 0.13)); }, ['#c3b765', '#aebb58', '#d0c07a', '#94ac4c'], false);
  const tuft = blades(7, 0.42, 0.022, 0.5, 42), near = (h) => h > 0.42;
  const place = (d, [x, h, z, q]) => { d.position.set(x, h - 0.03, z); d.scale.setScalar(0.6 + q * 0.9); };
  inst(tuft, grassMat, scatter(3200, 0, 2.3, near, 15), place, ['#7da345', '#6b9540', '#93ad55'], false);
  inst(tuft, grassMat, scatter(3200, 1, 2.3, near, 13), place, ['#5f9a3a', '#4f8a36', '#7aaa48'], false);
  inst(tuft, grassMat, scatter(3600, 2, 2.2, near, 13), place, ['#b9b45c', '#9fb052', '#cbbb74'], false);
  inst(tuft, grassMat, scatter(500, 3, 2.8, near, 18), place, ['#cdbf98', '#d8d2be'], false);
  const petals = new THREE.CircleGeometry(0.075, 6); petals.rotateX(-1.2);
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  inst(petals, flowerMat, [0, 1, 2].flatMap((q) => scatter(260, q, 2.6, near, 12)), (d, [x, h, z, q]) => { d.position.set(x, h + 0.22 + q * 0.18, z); d.scale.setScalar(0.7 + q * 0.7); }, ['#ffffff', '#ffd76a', '#f38bb0', '#ffb04a', '#c8a2f5'], false);

  const sal = scatter(75, 2, 7.5, (h) => h > 0.6); block(sal, 0.7);
  inst(new THREE.CylinderGeometry(0.18, 0.32, 8, 7), bark, sal, (d, [x, h, z]) => { d.position.set(x, h + 4, z); });
  inst(crown(90, 2.9, 2.0, 1.7, 51), broad, sal, (d, [x, h, z, q]) => { d.position.set(x, h + 8.6, z); d.scale.setScalar(0.85 + q * 0.4); }, ['#86a040', '#75963a', '#98a948']);

  // taiga: spruces with drooping, snowy branches, and pale birches
  const pines = scatter(330, 3, 7, (h) => h > 0.4 && h < 14); block(pines, 0.7);
  inst(new THREE.CylinderGeometry(0.06, 0.24, 9, 6), bark, pines, (d, [x, h, z, q]) => { d.position.set(x, h + 4.4 * (0.8 + q * 0.5), z); d.scale.setScalar(0.8 + q * 0.5); });
  const spruce = (snowy, seed) => cards(snowy ? 60 : 96, seed, (i, r) => {
    const n = snowy ? 60 : 96, f = (i + 0.5) / n, a = i * 2.4, w = 2.15 * (1 - f) + 0.16, y = 1.3 + f * 7.6;
    const m = w * 0.5, rot = new THREE.Euler(0, -a, -0.42 + (r() - 0.5) * 0.2, 'YXZ');
    rot.set(Math.PI / 2, 0, 0); const o = new THREE.Object3D(); o.rotation.set(0, -a, 0); o.rotateZ(-0.38 + (r() - 0.5) * 0.2); o.rotateX(-Math.PI / 2 + (r() - 0.5) * 0.7);
    return { p: new THREE.Vector3(Math.cos(a) * m, y + (snowy ? 0.09 : 0), Math.sin(a) * m), rot: o.rotation.clone(), out: new THREE.Vector3(Math.cos(a) * 0.7, 0.75, Math.sin(a) * 0.7).normalize(), size: w * 1.15, up: w * (snowy ? 0.6 : 0.95), shade: 0.6 + 0.4 * r() };
  });
  const onPine = (d, [x, h, z, q]) => { d.position.set(x, h, z); d.scale.setScalar(0.8 + q * 0.5); };
  inst(spruce(false, 61), needle, pines, onPine, ['#3d6650', '#47725a', '#355c4a']);
  inst(spruce(true, 62), needle, pines, onPine, ['#ffffff', '#f2f8ff'], false);
  const birch = scatter(70, 3, 6.5, (h) => h > 0.4 && h < 9); block(birch, 0.5);
  inst(new THREE.CylinderGeometry(0.07, 0.15, 7, 6), see(new THREE.MeshStandardMaterial({ color: '#e6dfd2', roughness: 0.9 })), birch, (d, [x, h, z, q], i) => { d.position.set(x, h + 3.4, z); d.rotation.set((q - 0.5) * 0.15, i, 0.06); });
  inst(crown(34, 1.3, 1.9, 1.1, 63), broad, birch, (d, [x, h, z]) => { d.position.set(x, h + 6.2, z); }, ['#e8ecf0', '#dfd6c0']);

  // rocks
  const rockG = new THREE.IcosahedronGeometry(1, 2);
  { const p = rockG.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.8 + 0.5 * vnoise(v.x * 1.5 + 9 + v.y, v.z * 1.5 + v.y * 0.7)); p.setXYZ(i, v.x, v.y, v.z); } rockG.computeVertexNormals(); }
  const rocks = [0, 1, 2, 3].flatMap((q) => scatter(45, q, 5, (h) => h > 0.3)); block(rocks, 1.05);
  inst(rockG, see(new THREE.MeshStandardMaterial({ roughness: 0.92 })), rocks, (d, [x, h, z, q], i) => { d.position.set(x, h + 0.05, z); d.scale.set(0.7 + (i % 3) * 0.3, 0.45 + q * 0.3, 0.7 + (i % 2) * 0.25); }, ['#7b756c', '#8d867b', '#6b665f']);

  /* rain and snow: always in a box around the camera */
  const fall = (n, line, box, frag) => {
    const base = [], end = [], r = rng(n);
    for (let i = 0; i < n; i++) { const p = [r(), r(), r()]; for (let e = 0; e < (line ? 2 : 1); e++) { base.push(...p); end.push(e); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); g.setAttribute('end', new THREE.Float32BufferAttribute(end, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: wind, cam: { value: new THREE.Vector3() }, k: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute float end; uniform float t, px; uniform vec3 cam; varying float fade;
        void main(){ vec3 b = vec3(${box}); vec3 v = position * b;
          ${line ? 'v.y -= t * (22.0 + position.x * 6.0); v.x -= t * 2.0;' : 'v.y -= t * (1.1 + position.x * 0.9); v.x += sin(t * 0.7 + position.z * 30.0) * 0.8; v.z += cos(t * 0.5 + position.x * 30.0) * 0.6;'}
          vec3 w = mod(v - cam, b) - b * 0.5 + cam; ${line ? 'w.y += end * 0.75; w.x += end * 0.07;' : ''}
          vec4 q = viewMatrix * vec4(w, 1.0); fade = 1.0 - smoothstep(b.x * 0.3, b.x * 0.5, -q.z);
          gl_Position = projectionMatrix * q; gl_PointSize = px * 60.0 * (0.6 + position.y) / max(1.0, -q.z) ; }`,
      fragmentShader: `uniform float k; varying float fade; void main(){ ${frag} }`,
    });
    const o = line ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
    o.frustumCulled = false; o.renderOrder = 3; scene.add(o);
    return o;
  };
  const rain = fall(4600, true, '34.0, 18.0, 34.0', 'gl_FragColor = vec4(0.86, 0.92, 0.95, 0.62 * k * fade);');
  const snow = fall(2600, false, '40.0, 20.0, 40.0', 'float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.15, d) * k * fade);');
  // warm dust and small insects in the sun
  const motes = fall(420, false, '26.0, 9.0, 26.0', 'float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.93, 0.68, smoothstep(0.5, 0.0, d) * 0.5 * k * fade);');
  motes.material.uniforms.px = { value: 0.45 };

  /* mood: everything eases to the weather that was asked for */
  const now = { sun: 3, fogD: 0.008, cloud: 0.1, rain: 0, snow: 0, water: -0.2, sunC: new THREE.Color('#fff2dc'), fog: new THREE.Color('#a9c4c0') };
  let want = MOOD[0].travel;
  const c2 = new THREE.Color();
  function setMood(zone, kind, jump) { want = MOOD[zone][kind]; if (jump) ease(1); }
  function ease(k) {
    for (const f of ['sun', 'fogD', 'cloud', 'rain', 'snow', 'water']) now[f] += ((want[f] || 0) - now[f]) * k;
    now.sunC.lerp(c2.set(want.sunC), k); now.fog.lerp(c2.set(want.fog), k);
  }
  const fv = new THREE.Vector3();
  let wt = 0;
  function update(dt, look) {
    wind.value += dt; ease(1 - Math.exp(-dt * 0.9));
    const t = wind.value;
    if ((wt = (wt + 1) % 2) === 0) {
      for (let i = 0; i < wpos.count; i++) { const x = wbase[i * 3], z = wbase[i * 3 + 2]; wpos.setY(i, Math.sin(x * 0.4 + t * 1.2) * 0.05 + Math.cos(z * 0.5 + t) * 0.05); }
      wpos.needsUpdate = true; waterGeo.computeVertexNormals();
    }
    water.position.y = now.water;
    light.intensity = now.sun; light.color.copy(now.sunC);
    hemi.intensity = 1.05 + now.cloud * 0.8;
    scene.environmentIntensity = 0.42 - now.cloud * 0.12;
    scene.fog.color.copy(now.fog); scene.fog.density = now.fogD;
    dome.material.uniforms.c.value.copy(now.fog); dome.material.uniforms.cloud.value = now.cloud * 0.98;
    dome.position.copy(camera.position);
    wet.value = now.rain;
    for (const [o, k] of [[rain, now.rain], [snow, now.snow], [motes, (1 - now.cloud) * (1 - Math.min(1, now.snow * 8))]]) {
      o.visible = k > 0.02; o.material.uniforms.k.value = k; o.material.uniforms.cam.value.copy(camera.position);
    }
    // keep the shadow map steady: move it in whole steps
    const sx = Math.round(look.x), sz = Math.round(look.z);
    light.target.position.set(sx, look.y, sz); light.position.set(sx, look.y, sz).addScaledVector(sunDir, 90);
    focus.value.copy(fv.copy(look).applyMatrix4(camera.matrixWorldInverse));
  }

  // tigers walk around trunks and rocks
  const grid = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  solid.forEach((s) => { const k = key(s[0], s[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); });
  function near4(x, z, fn) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (grid.get(key(x + i * 4, z + j * 4)) || []).forEach(fn); }
  function pushOut(P) {
    near4(P.x, P.z, ([x, z, r]) => {
      const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz) || 0.01;
      if (d < r) { P.x += (dx / d) * (r - d) + (dz / d) * 0.004; P.z += (dz / d) * (r - d) - (dx / d) * 0.004; }
    });
  }
  function isClear(x, z, gap) { let ok = true; near4(x, z, ([a, b, r]) => { if (Math.hypot(a - x, b - z) < r + gap) ok = false; }); return ok; }

  return { update, setMood, pushOut, isClear, light, waterY: () => now.water, sunDir, now };
}
