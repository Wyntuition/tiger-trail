// The world: four climates from west to east, real leaves, weather you can see, and the trail's shape.
// It knows nothing about rules. main.js tells it which weather to show with setMood().
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREES } from './assets/trees.js';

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

/* ---------- pictures and models made in studio/ ---------- */
const loader = new THREE.TextureLoader(), waiting = [], pics = {};
const url = (name) => new URL(`./assets/${name}.webp`, import.meta.url).href;
export function picture(name, { colour = true, repeat } = {}) {
  if (pics[name]) return pics[name];
  let done; waiting.push(new Promise((r) => { done = r; }));
  const t = loader.load(url(name), done, undefined, done);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 8;
  return (pics[name] = t);
}
export const worldReady = () => Promise.all(waiting);
// several ground photos in one texture, so the ground can blend them
function layered(names, size, colour) {
  const t = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * names.length).fill(colour ? 110 : 128), size, size, names.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  waiting.push(Promise.all(names.map((n, i) => new Promise((ok) => {
    const im = new Image(); im.onerror = ok; im.crossOrigin = 'anonymous';
    im.onload = () => { try {
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, size, size);
      t.image.data.set(g.getImageData(0, 0, size, size).data, size * size * 4 * i);
    } catch (e) { console.warn('ground picture', n, e); } ok();
    };
    im.src = url(n);
  }))).then(() => { t.needsUpdate = true; }));
  return t;
}
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function model(m) {
  const q = new Uint16Array(bytes(m.p)), p = new Float32Array(q.length), g = new THREE.BufferGeometry(), c = new Uint8Array(bytes(m.c)), c3 = new Uint8Array(c.length * 3);
  for (let i = 0; i < q.length; i++) p[i] = m.lo[i % 3] + (q[i] / 65535) * (m.hi[i % 3] - m.lo[i % 3]);
  for (let i = 0; i < c3.length; i++) c3[i] = c[Math.floor(i / 3)];
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(m.n)), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint8Array(bytes(m.uv)), 2, true)); g.setAttribute('color', new THREE.BufferAttribute(c3, 3, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.i)), 1));
  return g;
}

const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(56), THREE.MathUtils.degToRad(215));
{ // haze: it glows towards the sun, and it is thicker in the low places
  const C = THREE.ShaderChunk, v = (n) => n.toFixed(4);
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
    float fogD = length(vFogDir), fogUp = vFogDir.y / max(fogD, 0.001);
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fogD * fogD * mix(1.35, 0.7, smoothstep(-0.12, 0.25, fogUp)));
    float fogSun = pow(max(dot(vFogDir / max(fogD, 0.001), vec3(${v(SUN.x)}, ${v(SUN.y)}, ${v(SUN.z)})), 0.0), 5.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(1.0), vec3(1.45, 1.25, 0.95), fogSun), fogFactor);
  #endif`;
}

export function makeWorld(renderer, scene, camera, { lite = false } = {}) {
  /* sky and light */
  const sunDir = SUN.clone();
  const makeSky = () => {
    const s = new Sky(), u = s.material.uniforms;
    s.scale.setScalar(4000); u.turbidity.value = 3.2; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
    if (u.cloudCoverage) u.cloudCoverage.value = 0;
    u.sunPosition.value.copy(sunDir);
    return s;
  };
  const sky = makeSky(); scene.add(sky);
  // what shiny things mirror: the sky, a dark line of trees, and the ground
  const envScene = new THREE.Scene(); envScene.add(makeSky());
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; void main(){ float a = atan(d.z, d.x), t = 0.16 + 0.07 * sin(a * 9.0) + 0.04 * sin(a * 23.0 + 1.0) + 0.02 * sin(a * 61.0);
      float k = 1.0 - smoothstep(t - 0.03, t + 0.03, d.y); gl_FragColor = vec4(mix(vec3(0.16, 0.14, 0.08), vec3(0.05, 0.085, 0.035), smoothstep(-0.12, 0.03, d.y)), k); }`,
  })));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.01).texture;
  scene.environmentIntensity = 0.4;
  scene.fog = new THREE.FogExp2('#a9c4c0', 0.008);
  const light = new THREE.DirectionalLight('#fff2dc', 3.2), reach = lite ? 24 : 30;
  light.castShadow = true; light.shadow.mapSize.setScalar(lite ? 2048 : 4096);
  Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 220 });
  light.shadow.bias = -0.0004; light.shadow.normalBias = 0.035; light.shadow.radius = 2.5;
  const hemi = new THREE.HemisphereLight('#eef0e2', '#6e6640', 0.75);
  scene.add(light, light.target, hemi);
  const wind = { value: 0 }, focus = { value: new THREE.Vector3(0, 0, -10) };
  // clouds that drift, and haze that blends the sky into the fog at the horizon
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { c: { value: new THREE.Color() }, cloud: { value: 0 }, t: wind, sun: { value: sunDir } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 c, sun; uniform float cloud, t; varying vec3 d;
      float hs(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * ns(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return s; }
      void main(){ vec3 v = normalize(d); float h = 1.0 - smoothstep(0.0, 0.26, v.y);
        vec2 p = v.xz / (v.y + 0.22) * 1.5 + t * 0.006; float a = fb(p), b = fb(p + sun.xz * 0.16);
        float cover = smoothstep(0.50 - 0.28 * cloud, 0.74 - 0.2 * cloud, a) * smoothstep(0.03, 0.22, v.y);
        float lit = clamp(0.62 + (a - b) * 3.2, 0.25, 1.15), near = pow(max(dot(v, sun), 0.0), 10.0);
        vec3 cl = mix(vec3(0.66, 0.72, 0.80), vec3(1.5, 1.42, 1.32), lit) * (1.0 + near * 0.5);
        cl = mix(cl, c * (0.75 + 0.45 * a), cloud);
        float k = max(cover, cloud); vec3 f = mix(cl, c, h); 
        gl_FragColor = vec4(f, max(h, k));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = 1; scene.add(dome);

  /* shared shader parts: wind, light that shines through leaves, snow that lies on top,
     and a window through leaves between the camera and the tiger */
  const NOISE = `float hs(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
    float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }`;
  const see = (mat, { sway, snow = 0, glow = 0, box = 0, window = true } = {}) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = wind; sh.uniforms.uFocus = focus;
      sh.vertexShader = `uniform float uTime; varying vec3 vWp; varying vec3 vOp; varying vec3 vOn;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vOp = position; vOn = normal;
          ${sway ? `float ph = uTime * 1.3 + instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.24;
          float gust = 0.55 + 0.45 * sin(uTime * 0.31 + instanceMatrix[3].x * 0.05);
          float sw = (sin(ph + position.y * 0.3) + 0.4 * sin(ph * 2.3 + position.x * 2.0) + 0.25 * sin(uTime * 5.0 + position.z * 4.0 + position.x * 3.0)) * gust * (${sway});
          transformed.x += sw; transformed.z += sw * 0.5;` : ''}
          vWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)}`;
      let f = sh.fragmentShader;
      if (window) {
        f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 vp = -vViewPosition; float k = clamp(dot(vp, uFocus) / dot(uFocus, uFocus), 0.0, 1.0);
        float gap = length(vp - uFocus * k) - mix(0.7, 1.5, k);
        if (k < 0.93 && gap < fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) * 0.6) discard;
        if (length(vp) < 2.0 + 1.6 * fract(sin(dot(floor(gl_FragCoord.xy), vec2(39.3468, 11.135))) * 24634.6345)) discard;`);
      }
      if (mat.alphaTest) { // leaves: light them by the crown's shape, not by each flat card; keep them full when they are far away
        f = f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
          .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 mp = vMapUv * vec2(textureSize(map, 0)); diffuseColor.a *= 1.0 + 0.32 * max(0.0, 0.5 * log2(max(dot(dFdx(mp), dFdx(mp)), dot(dFdy(mp), dFdy(mp)))));`);
      }
      if (box) { // a photo laid on from three sides, so that no seam shows
        f = f.replace('#include <map_fragment>', `
          vec3 bw = pow(abs(vOn), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 bp = vOp * ${box.toFixed(2)};
          diffuseColor *= texture2D(map, bp.zy) * bw.x + texture2D(map, bp.xz) * bw.y + texture2D(map, bp.xy) * bw.z;`)
          .replace('#include <normal_fragment_maps>', `
          vec3 bn = (texture2D(normalMap, bp.zy).xyz * bw.x + texture2D(normalMap, bp.xz).xyz * bw.y + texture2D(normalMap, bp.xy).xyz * bw.z) * 2.0 - 1.0;
          normal = normalize(normal + normalize(cross(normal, vec3(0.0, 1.0, 0.01))) * bn.x * 0.9 + vec3(0.0, 1.0, 0.0) * bn.y * 0.6);`);
      }
      if (snow) {
        f = f.replace('#include <color_fragment>', `#include <color_fragment>
          vec3 wn = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
          float lies = smoothstep(${mat.alphaTest ? '0.50, 0.66' : '0.42, 0.62'}, ${mat.alphaTest ? '0.62 * ns(vWp.xz * 2.6 + vWp.y * 1.7) + 0.38 * vMapUv.y' : 'wn.y + 0.35 * (ns(vWp.xz * 3.0) - 0.5)'}) * smoothstep(56.0, 66.0, vWp.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.96) ${mat.alphaTest ? '* (0.45 + 0.55 * vColor.r)' : ''}, lies * ${snow.toFixed(2)});`);
      }
      if (glow) {
        f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * vColor.r * ${glow.toFixed(2)} * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction) * 0.5 + 0.5, 0.0), 3.0);
          #endif`);
      }
      sh.fragmentShader = `uniform vec3 uFocus; varying vec3 vWp, vOp, vOn;\n${NOISE}\n${f}`;
    };
    mat.customProgramCacheKey = () => JSON.stringify([sway, snow, glow, box, window, !!mat.alphaTest]);
    return mat;
  };

  /* ground: five photo layers. Each point knows how much of each layer it has */
  const SIZE = 260, geo = new THREE.PlaneGeometry(SIZE, 140, 400, 216);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], mix = [], rk = [], col = (c) => new THREE.Color(c), tmp = new THREE.Color(), tm2 = new THREE.Color();
  const BASEC = [col('#66723a'), col('#566833'), col('#8f8a48'), col('#e4ecf4')], EARTH = [col('#5c4c36'), col('#5c4530'), col('#94784f'), col('#cfdce8')];
  const MUD = col('#4a4032');
  // grass, leaf litter, snow, cracked earth: beside the trail, and on it
  const SIDE = [[0.55, 0.45, 0, 0.15], [0.45, 0.75, 0, 0], [0.75, 0.1, 0, 0.3], [0, 0.05, 1, 0]], PATH = [[0, 0.75, 0, 0.4], [0.05, 1, 0, 0], [0, 0.15, 0, 1], [0, 0.3, 0.75, 0]];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = height(x, z), n = vnoise(x * 0.3, z * 0.3), n2 = vnoise(x * 1.1 + 40, z * 1.1), n3 = vnoise(x * 0.13 + 9, z * 0.13);
    pos.setY(i, h);
    const zf = (x + 120) / 60 - 0.5 + (n - 0.5) * 0.25, a = Math.max(0, Math.min(3, Math.floor(zf))), b = Math.min(3, a + 1), k = smooth((zf - a - 0.38) / 0.24);
    const mud = zoneAt(x) === 0 ? smooth((0.75 - h) / 0.35) * 0.9 : 0, on = 1 - smooth((trailDist(x, z) + (n2 - 0.5) * 1.8 - 1.5) / 1.5);
    tmp.copy(BASEC[a]).lerp(BASEC[b], k).lerp(MUD, mud); tm2.copy(EARTH[a]).lerp(EARTH[b], k); tmp.lerp(tm2, on * 0.92);
    tmp.offsetHSL((n2 - 0.5) * 0.02, 0, (n - 0.5) * 0.07 + (n2 - 0.5) * 0.04);
    cols.push(tmp.r, tmp.g, tmp.b);
    const w = [0, 1, 2, 3].map((q) => { const s = SIDE[a][q] + (SIDE[b][q] - SIDE[a][q]) * k, p = PATH[a][q] + (PATH[b][q] - PATH[a][q]) * k; return s + (p - s) * on; });
    w[0] *= (1 - mud) * (0.35 + 1.3 * n3); w[1] *= 1.3 - 0.6 * n3; w[3] += mud * 0.4; mix.push(...w);
    rk.push(smooth((Math.hypot(height(x + 0.7, z) - height(x - 0.7, z), height(x, z + 0.7) - height(x, z - 0.7)) / 1.4 - 0.62) / 0.4));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 4)); geo.setAttribute('aRock', new THREE.Float32BufferAttribute(rk, 1));
  geo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), wet = { value: 0 }, GS = lite ? 512 : 1024;
  const L = ['ground-grass', 'ground-litter', 'ground-snow', 'ground-cracks', 'ground-rock'], gCol = { value: layered(L, GS, true) }, gNor = { value: layered(L.map((n) => `${n}-n`), 512, false) }, gWater = { value: 0 };
  const lin = (r, g, b) => { const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`; };
  groundMat.onBeforeCompile = (sh) => { // it turns dark and shiny in the rain, and at the edge of the water
    Object.assign(sh.uniforms, { uWet: wet, gCol, gNor, gWater });
    sh.vertexShader = `attribute vec4 aMix; attribute float aRock; varying vec4 vMix; varying float vRock; varying vec3 vW;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vMix = aMix; vRock = aRock;')}`;
    sh.fragmentShader = `varying vec3 vW; varying vec4 vMix; varying float vRock; uniform float uWet, gWater; uniform mediump sampler2DArray gCol, gNor;
      ${NOISE}
      ${sh.fragmentShader.replace('#include <color_fragment>', `
        vec2 u1 = vW.xz * 0.36, u2 = mat2(0.8, -0.6, 0.6, 0.8) * vW.xz * 0.115 + 0.3, ax = dFdx(u1), ay = dFdy(u1), bx = dFdx(u2), by = dFdy(u2);
        float w[5]; w[0] = vMix.x; w[1] = vMix.y; w[2] = vMix.z; w[3] = vMix.w; w[4] = vRock * 1.6;
        vec3 mean[5]; mean[0] = ${lin(92, 104, 46)}; mean[1] = ${lin(112, 86, 60)}; mean[2] = ${lin(232, 239, 247)}; mean[3] = ${lin(150, 116, 78)}; mean[4] = ${lin(108, 108, 88)};
        float pat = ns(vW.xz * 0.23), sum = 0.0; vec3 gc = vec3(0.0), gm = vec3(0.0); vec2 gn = vec2(0.0);
        for (int i = 0; i < 5; i++) if (w[i] > 0.02) {
          vec3 q = vec3(u1, float(i)), r = vec3(u2, float(i));
          vec3 c = mix(textureGrad(gCol, q, ax, ay).rgb, textureGrad(gCol, r, bx, by).rgb, 0.25 + 0.4 * pat);
          float k = pow(w[i] * (0.35 + dot(c, vec3(0.6)) / dot(mean[i], vec3(0.9)) * 0.9), 2.5);
          gc += c * k; gm += mean[i] * k; sum += k;
          gn += ((textureGrad(gNor, q, ax, ay).xy + 0.6 * textureGrad(gNor, r, bx, by).xy) * 2.0 - 1.6) * k;
        }
        gc /= sum; gm /= sum; gn /= sum;
        diffuseColor.rgb = gc * mix(vec3(1.0), clamp(vColor.rgb / gm, 0.3, 2.2), 0.75) * (0.82 + 0.36 * ns(vW.xz * 0.9));
        float shore = 1.0 - smoothstep(0.02, 0.30, vW.y - gWater), soak = max(shore, uWet * smoothstep(66.0, 54.0, vW.x));
        diffuseColor.rgb *= 1.0 - 0.42 * soak;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.95, 0.36 + 0.3 * ns(vW.xz * 2.0), soak); roughnessFactor = mix(roughnessFactor, 0.62, clamp(vMix.z, 0.0, 1.0));')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix[0].xyz * gn.x - viewMatrix[2].xyz * gn.y) * 0.85);')}`;
  };
  const ground = new THREE.Mesh(geo, groundMat); ground.receiveShadow = true; scene.add(ground);

  /* water: small waves in the shader, clear at the edge and dark where it is deep */
  const waterGeo = new THREE.PlaneGeometry(SIZE, 140, 260, 140); waterGeo.rotateX(-Math.PI / 2);
  { const p = waterGeo.attributes.position, b = new Float32Array(p.count); for (let i = 0; i < p.count; i++) b[i] = height(p.getX(i), p.getZ(i)); waterGeo.setAttribute('bed', new THREE.BufferAttribute(b, 1)); }
  const waterMat = new THREE.MeshPhysicalMaterial({ color: '#22463c', roughness: 0.07, transparent: true, envMapIntensity: 0.6, specularIntensity: 0.9 });
  waterMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind;
    sh.vertexShader = `attribute float bed; varying float vDeep; varying vec3 vW;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz; vDeep = vW.y - bed;')}`;
    sh.fragmentShader = `uniform float uTime; varying float vDeep; varying vec3 vW;\n${NOISE}
      float wv(vec2 p){ float t = uTime; return ns(p * 0.9 + vec2(t * 0.35, t * 0.2)) * 0.6 + ns(p * 2.3 - vec2(t * 0.5, -t * 0.3)) * 0.28 + ns(p * 6.1 + vec2(-t * 0.6, t * 0.8)) * 0.12; }
      ${sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float edge = 1.0 - smoothstep(0.0, 0.10, vDeep + 0.06 * (wv(vW.xz * 1.5) - 0.5));
        diffuseColor.rgb = mix(vec3(0.11, 0.14, 0.075), vec3(0.018, 0.05, 0.042), smoothstep(0.05, 1.3, vDeep));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.6), edge * 0.35);
        diffuseColor.a = smoothstep(-0.02, 0.07, vDeep) * mix(0.42, 0.95, smoothstep(0.0, 0.85, vDeep));`)
        .replace('#include <normal_fragment_maps>', `float e = 0.06, w0 = wv(vW.xz), far = 1.0 / (1.0 + 0.03 * length(vViewPosition));
        vec2 sl = vec2(wv(vW.xz + vec2(e, 0.0)) - w0, wv(vW.xz + vec2(0.0, e)) - w0) / e * 0.075 * far;
        normal = normalize((viewMatrix * vec4(-sl.x, 1.0, -sl.y, 0.0)).xyz);`)}`;
  };
  const water = new THREE.Mesh(waterGeo, waterMat); water.receiveShadow = true; scene.add(water);

  /* plants */
  const dummy = new THREE.Object3D(), solid = [], thin = lite ? 0.6 : 1; // solid: trunks and rocks that a tiger walks around
  function scatter(count, zone, clear, test = () => true, reachZ = 60) {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 40; tries++) {
      const x = -120 + zone * 60 + R() * 60, z = reachZ === 60 ? -60 + R() * 120 : pathZ(x) + (R() * 2 - 1) * reachZ, h = height(x, z);
      if (trailDist(x, z) < clear || !test(h, x, z)) continue;
      out.push([x, h, z, R()]);
    }
    return out;
  }
  // many copies, in groups of 15 m, so the ones that the camera cannot see cost nothing
  function inst(geom, mat, list, place, tints, shadow = true) {
    const groups = new Map(); list.forEach((p, i) => { const k = Math.floor(p[0] / 15); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([p, i]); });
    for (const g of groups.values()) {
      const m = new THREE.InstancedMesh(geom, mat, g.length), c = new THREE.Color();
      m.castShadow = shadow; m.receiveShadow = true;
      g.forEach(([p, i], n) => {
        dummy.rotation.set(0, i * 2.4, 0); dummy.scale.setScalar(1);
        place(dummy, p, i); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix);
        if (tints) { c.set(tints[i % tints.length]).offsetHSL(0, 0, (p[3] - 0.5) * 0.08); m.setColorAt(n, c); }
      });
      m.computeBoundingSphere(); scene.add(m);
    }
  }
  const block = (list, r) => list.forEach(([x, , z]) => solid.push([x, z, r]));
  const leafMat = (name, o, extra) => see(new THREE.MeshStandardMaterial({ map: picture(name), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62, vertexColors: true, envMapIntensity: 0.7, ...extra }), { sway: '0.07', glow: 0.5, ...o });
  const barkMat = (name, repeat, extra, o) => see(new THREE.MeshStandardMaterial({ map: picture(name, { repeat }), normalMap: picture(`${name}-n`, { colour: false, repeat }), roughness: 0.95, ...extra }), { snow: 0.9, ...o });
  const bark = barkMat('bark', [1, 0.6], { vertexColors: true }), white = barkMat('birch', [1, 1], { vertexColors: true }), root = barkMat('bark', [1, 0.6]);

  // trees: the full model close to the player, a light one far away
  const groves = [], level = { k: 1 };
  function grove(kind, wood, leaf, spots2, r, { sink = 0.15, tints, size = [0.85, 0.35] } = {}) {
    block(spots2, r);
    TREES[kind].forEach((M, v) => {
      const list = spots2.filter((_, i) => i % TREES[kind].length === v), mats = list.map(([x, h, z, q], i) => {
        dummy.position.set(x, h - sink, z); dummy.rotation.set((q - 0.5) * 0.08, i * 2.4, (R() - 0.5) * 0.08); dummy.scale.setScalar(size[0] + q * size[1]); dummy.updateMatrix(); return dummy.matrix.clone();
      }), tint = list.map((p, i) => new THREE.Color(tints[i % tints.length]).offsetHSL(0, 0, (p[3] - 0.5) * 0.06));
      const lod = {};
      for (const k of ['near', 'mid', 'far']) { // mid: the light model with a shadow. far: no shadow
        const S = M[k === 'near' ? 'near' : 'far'];
        lod[k] = [[model(S.wood), wood], [model(S.leaf), leaf]].map(([g, m], j) => {
          const o = new THREE.InstancedMesh(g, m, list.length); o.castShadow = k !== 'far'; o.receiveShadow = true; o.frustumCulled = false; o.count = 0;
          if (j) o.setColorAt(0, tint[0]);
          scene.add(o); return o;
        });
      }
      groves.push({ list, mats, tint, lod });
    });
  }
  const fr = new THREE.Frustum(), fm = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 12);
  function pickTrees(look) {
    fr.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const nearD = (lite ? 11 : 21) * level.k;
    for (const g of groves) {
      const n = { near: 0, mid: 0, far: 0 };
      g.list.forEach(([x, h, z], i) => {
        const d = Math.hypot(x - look.x, z - look.z), c = Math.hypot(x - camera.position.x, z - camera.position.z); ball.center.set(x, h + 7, z);
        if (d > 32 && (c > 125 || !fr.intersectsSphere(ball))) return; // a tree near the player still throws its shadow
        const k = Math.min(d, c) < nearD ? 'near' : d < 34 ? 'mid' : 'far';
        for (const o of g.lod[k]) o.setMatrixAt(n[k], g.mats[i]);
        g.lod[k][1].setColorAt(n[k], g.tint[i]); n[k]++;
      });
      for (const k of ['near', 'mid', 'far']) for (const o of g.lod[k]) { o.count = n[k]; o.visible = n[k] > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    }
  }

  // small plants made of picture cards. at(i, r) gives a card's place, the way it faces, and its size
  function cards(n, seed, at) {
    const P = [], N = [], T = [], C = [], I = [], r = rng(seed), o = new THREE.Object3D(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const { p, out, size, up = size, shade = 1, rot } = at(i, r);
      o.position.copy(p);
      if (rot) o.rotation.copy(rot); else { o.lookAt(v.copy(p).add(out)); o.rotateX((r() - 0.5) * 1.3); o.rotateY((r() - 0.5) * 1.3); o.rotateZ(r() * 6.3); }
      o.updateMatrix();
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.set(a * size * 0.5, b * up * 0.5, 0).applyMatrix4(o.matrix);
        const s = Array.isArray(shade) ? shade[b > 0 ? 1 : 0] : shade;
        P.push(v.x, v.y, v.z); N.push(out.x, out.y, out.z); T.push((a + 1) / 2, (b + 1) / 2); C.push(s, s, s);
      }
      const k = i * 4; I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    return geom(P, N, T, C, I);
  }
  function geom(P, N, T, C, I) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    return g;
  }
  const bush = (n, rx, ry, size, seed) => cards(n, seed, (i, r) => {
    const y = 1 - 1.25 * ((i + 0.5) / n), a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)), d = 0.55 + 0.45 * Math.sqrt(r());
    return { p: new THREE.Vector3(Math.cos(a) * q * rx * d, ry * (0.35 + y * d * 0.8), Math.sin(a) * q * rx * d), out: new THREE.Vector3(Math.cos(a) * q, y * 0.9 + 0.35, Math.sin(a) * q).normalize(), size: size * (0.8 + r() * 0.5), shade: (0.35 + 0.65 * smooth(y * 0.6 + 0.6)) * d };
  });
  // a plant with fronds that bend in an arch
  const fronds = (n, len, wide, seed, lift = 1.15) => {
    const P = [], N = [], T = [], C = [], I = [], r = rng(seed), S = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r() * 0.5, Ln = len * (0.75 + r() * 0.4), bend = 1.5 + r() * 0.6, ca = Math.cos(a), sa = Math.sin(a), k0 = P.length / 3; let x = 0, y = 0, t = lift - r() * 0.35;
      for (let s = 0; s <= S; s++) {
        const nx = -Math.sin(t) * ca, ny = Math.cos(t), nz = -Math.sin(t) * sa;
        for (const e of [-1, 1]) { P.push(ca * x - sa * e * wide * 0.5, y, sa * x + ca * e * wide * 0.5); N.push(nx * 0.5, Math.abs(ny) * 0.5 + 0.6, nz * 0.5); T.push((e + 1) / 2, s / S); const c = 0.42 + 0.58 * (s / S); C.push(c, c, c); }
        x += Math.cos(t) * Ln / S; y += Math.sin(t) * Ln / S; t -= bend / S;
      }
      for (let s = 0; s < S; s++) { const k = k0 + s * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    return geom(P, N, T, C, I);
  };
  // a tuft: three crossed pictures, lit from above
  const tuft = (n, w, h) => cards(n, 7, (i, r) => ({ p: new THREE.Vector3((r() - 0.5) * w * 0.5, h * 0.5, (r() - 0.5) * w * 0.5), rot: new THREE.Euler((r() - 0.5) * 0.3, (i / n) * Math.PI + r() * 0.4, 0, 'YXZ'), out: new THREE.Vector3(0, 1, 0), size: w, up: h, shade: [0.5, 1.05] }));

  const oak = leafMat('leaf-oak', {}), ash = leafMat('leaf-ash', {}), aspen = leafMat('leaf-aspen', { snow: 0.75, glow: 0.4 }), pine = leafMat('leaf-pine', { sway: '0.04', snow: 0.92, glow: 0.15 }, { roughness: 0.8 });
  const fern = leafMat('fern', { sway: '0.05 * uv.y' }), palm = leafMat('palm', { sway: '0.08 * uv.y' }), green = leafMat('grass', { sway: '0.09 * uv.y * uv.y', glow: 0.35 }), dry = leafMat('dry', { sway: '0.2 * uv.y * uv.y', glow: 0.45 }), flower = leafMat('flower', { sway: '0.05 * uv.y', glow: 0.1 });

  // mangroves: arching stilt roots, and breathing roots in the mud
  const mang = scatter(130, 0, 7.5, (h) => h > -0.9 && h < 2.4);
  grove('mangrove', bark, ash, mang, 0.75, { sink: -0.9, tints: ['#d9cf8a', '#e6da96', '#c2bd74'] });
  {
    const g = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(0.55, 1.75, 0.05), new THREE.Vector3(1.0, 1.0, -0.05), new THREE.Vector3(1.35, -0.7, 0.05)), lite ? 7 : 12, 0.055, lite ? 4 : 6);
    for (let k = 0; k < 9; k++) inst(g, root, mang, (d, [x, h, z], i) => { d.position.set(x, h + 0.07 * ((k * 5) % 7) - 0.1, z); d.rotation.set(0, k * 0.7 + i + ((k * 3) % 4) * 0.12, 0); d.scale.set(0.65 + ((i + k * 3) % 5) * 0.14, 0.8 + ((k * 7) % 4) * 0.14, 1); }, ['#a89a88', '#8f8270']);
  }
  const spikes = scatter(2400 * thin, 0, 3.6, (h) => h > -0.7 && h < 0.62, 26);
  inst(new THREE.CylinderGeometry(0.008, 0.026, 0.42, 5), root, spikes, (d, [x, h, z, q]) => { d.position.set(x, h + 0.14, z); d.rotation.set((q - 0.5) * 0.4, q * 9, 0.1); d.scale.setScalar(0.6 + q * 0.8); }, ['#9a8b78'], false);

  // rainforest: tall trees with buttress roots, an understorey, palms and ferns
  const rf = scatter(150, 1, 8.5, (h) => h > 0.4);
  grove('jungle', bark, oak, rf, 0.95, { tints: ['#dcd68c', '#efe29a', '#c6c878', '#e4dca0'], size: [0.8, 0.45] });
  {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 3.2); s.quadraticCurveTo(0.25, 0.8, 1.7, -0.3); s.lineTo(0, -0.4);
    const fin = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1, curveSegments: lite ? 4 : 8 }); fin.translate(0.18, 0, -0.025);
    for (let k = 0; k < 5; k++) inst(fin, root, rf, (d, [x, h, z, q], i) => { d.position.set(x, h - 0.1, z); d.rotation.set(0, k * 1.257 + i * 2.4 + ((k * 3) % 4) * 0.15, 0); d.scale.setScalar((0.7 + ((k * 3 + i) % 4) * 0.12) * (0.8 + q * 0.4)); }, ['#b0a595', '#9a8f80']);
  }
  const under = [...scatter(230 * thin, 1, 5.5, (h) => h > 0.4, 26), ...scatter(60, 0, 6, (h) => h > 0.6, 24), ...scatter(50, 2, 6, (h) => h > 0.5, 24)];
  inst(bush(46, 1.15, 1.2, 0.95, 22), ash, under, (d, [x, h, z, q]) => { d.position.set(x, h - 0.1, z); d.scale.setScalar(0.7 + q * 0.9); }, ['#dcd487', '#bfc06c', '#ecdf98']);
  const fernSpots = [...scatter(620 * thin, 1, 3.3, (h) => h > 0.3, 24), ...scatter(80, 0, 4, (h) => h > 0.7, 20), ...scatter(60, 2, 4, (h) => h > 0.5, 20)];
  inst(fronds(9, 1.35, 0.42, 31), fern, fernSpots, (d, [x, h, z, q]) => { d.position.set(x, h - 0.04, z); d.scale.setScalar((0.55 + q * 0.7) * Math.min(1.1, 0.5 + trailDist(x, z) * 0.09)); }, ['#d8e6b0', '#c2d890', '#e6eec0'], !lite);
  const palms = scatter(80, 1, 6, (h) => h > 0.4, 26); block(palms, 0.5);
  inst(new THREE.CylinderGeometry(0.075, 0.12, 3, 10, 4), root, palms, (d, [x, h, z]) => { d.position.set(x, h + 1.4, z); }, ['#a59a86']);
  inst(fronds(13, 2.7, 0.95, 33, 1.25), palm, palms, (d, [x, h, z, q]) => { d.position.set(x, h + 2.85, z); d.scale.setScalar(0.8 + q * 0.4); }, ['#d6e4ae', '#c2d696']);
  inst(fronds(8, 1.7, 0.75, 35, 1.3), palm, scatter(130 * thin, 1, 4.6, (h) => h > 0.4, 22), (d, [x, h, z, q]) => { d.position.set(x, h - 0.1, z); d.scale.setScalar(0.6 + q * 0.7); }, ['#d6e4ae', '#b4cc88'], !lite);

  // grass: short by the trail, and very tall in the terai
  const near = (h) => h > 0.42;
  inst(tuft(4, 1.5, 2.3), dry, scatter(3300 * thin, 2, 4.7, (h) => h > 0.3 && h < 6), (d, [x, h, z, q]) => { d.position.set(x, h - 0.12, z); d.scale.setScalar((0.6 + q * 0.6) * Math.min(1.25, 0.5 + (trailDist(x, z) - 4.7) * 0.14)); }, ['#fff2cc', '#eef0c0', '#fff6de', '#d9e2ac'], false);
  const small = tuft(3, 0.6, 0.36), put = (d, [x, h, z, q]) => { d.position.set(x, h - 0.04, z); d.scale.set(0.75 + q * 0.6, 0.4 + q * q * 1.0, 0.75 + q * 0.6); };
  inst(small, green, scatter(4600 * thin, 0, 2.3, near, 15), put, ['#ece49a', '#d4d084', '#f4ebae'], false);
  inst(small, green, scatter(5200 * thin, 1, 2.3, near, 13), put, ['#dcd98a', '#c6c878', '#eee6a2'], false);
  inst(small, dry, scatter(2400 * thin, 2, 2.2, near, 13), put, ['#fff0c4', '#f0eec0', '#fff8e0'], false);
  inst(small, green, scatter(1700 * thin, 2, 2.4, near, 14), put, ['#e6e6a0', '#d0d88c'], false);
  inst(small, dry, scatter(520, 3, 2.8, near, 18), put, ['#f4ead4', '#fff8ea'], false);
  const petal = (n) => cards(2, 5, (i) => ({ p: new THREE.Vector3(0, 0.28, 0), rot: new THREE.Euler(0, i * 1.6 + n, 0), out: new THREE.Vector3(0, 1, 0), size: 0.55, up: 0.56, shade: 0.95 }));
  inst(petal(0), flower, [0, 1, 2].flatMap((q) => scatter(130, q, 2.7, near, 12)), (d, [x, h, z, q]) => { d.position.set(x, h - 0.03, z); d.scale.setScalar(0.6 + q * 0.6); }, ['#ffffff', '#fff2c0', '#ffe0ec'], false);

  grove('sal', bark, ash, scatter(75, 2, 8, (h) => h > 0.6), 0.75, { tints: ['#d2d08a', '#bcc67c', '#dcd69a'], size: [0.75, 0.35] });

  // taiga: spruces under snow, and birches that still have some gold leaves
  grove('spruce', bark, pine, scatter(230, 3, 7, (h) => h > 0.4 && h < 14), 0.7, { tints: ['#8fae94', '#9dbaa0', '#7f9f8a'], size: [0.7, 0.5] });
  grove('birch', white, aspen, scatter(70, 3, 6.5, (h) => h > 0.4 && h < 9), 0.5, { tints: ['#f0d8a8', '#e8c890', '#f6e6c4'], size: [0.75, 0.35] });

  // rocks with moss, and fallen trunks
  const rockShape = (s, fine = lite ? 5 : 9) => {
    const ico = new THREE.IcosahedronGeometry(1, fine); ico.deleteAttribute('normal'); ico.deleteAttribute('uv'); const g = mergeVertices(ico), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); let k = 0.78 + 0.42 * vnoise(v.x * 1.4 + s + v.y, v.z * 1.4 + v.y * 0.7);
      for (const [a, b, c, d] of [[0.8, 0.5, 0.2, 0.74], [-0.5, 0.75, 0.4, 0.70], [0.1, 0.4, -0.9, 0.76], [-0.85, 0.1, -0.4, 0.78], [0.3, 0.2, 0.95, 0.75]]) { const q = v.x * Math.cos(s) * a - v.z * Math.sin(s) * a + v.y * b + (v.z * Math.cos(s) + v.x * Math.sin(s)) * c; if (q * k > d) k = d / q + (k - d / q) * 0.12; } // flat broken sides
      k += 0.05 * (vnoise(v.x * 5 + s, v.z * 5 + v.y * 4) - 0.5) + 0.022 * (vnoise(v.x * 13, v.z * 13 + v.y * 11) - 0.5); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
    return g;
  };
  const rocks = [0, 1, 2, 3].flatMap((q) => scatter(45, q, 5, (h) => h > 0.3)); block(rocks, 1.05);
  const rockMat = see(new THREE.MeshStandardMaterial({ map: picture('ground-rock', { repeat: [1, 1] }), normalMap: picture('ground-rock-n', { colour: false, repeat: [1, 1] }), roughness: 0.92 }), { box: 0.55, snow: 1 });
  [1, 2.3, 4.1].forEach((s, v) => inst(rockShape(s), rockMat, rocks.filter((_, i) => i % 3 === v), (d, [x, h, z, q], i) => { d.position.set(x, h + 0.05, z); d.scale.set(0.8 + (i % 3) * 0.3, 0.5 + q * 0.4, 0.8 + (i % 2) * 0.25); }, ['#ffffff', '#d8d2c8', '#efe8dc']));
  inst(rockShape(3, 2), rockMat, [0, 1, 2, 3].flatMap((q) => scatter(110, q, 2.5, (h) => h > 0.3, 14)), (d, [x, h, z, q]) => { d.position.set(x, h, z); d.scale.set(0.12 + q * 0.16, 0.08 + q * 0.1, 0.12 + q * 0.12); }, ['#e6e0d4', '#cfc8bc'], false);
  const logs = [1, 3, 1].flatMap((q) => scatter(9, q, 6.5, (h) => h > 0.4 && h < 6, 22));
  inst(new THREE.CylinderGeometry(0.24, 0.34, 5, 14, 6), root, logs, (d, [x, h, z, q], i) => { d.position.set(x, h + 0.16, z); d.rotation.set(Math.PI / 2, 0, i * 1.7); d.scale.setScalar(0.7 + q * 0.5); }, ['#b8ac9a', '#94a07c']);
  block(logs, 1.1);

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
    if ((wt = (wt + 1) % 6) === 1) pickTrees(look);
    water.position.y = gWater.value = now.water + 0.02 * Math.sin(wind.value * 0.7);
    light.intensity = now.sun; light.color.copy(now.sunC);
    hemi.intensity = 1.15 + now.cloud * 0.8;
    scene.environmentIntensity = 0.36 - now.cloud * 0.08;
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

  return { level, update, setMood, pushOut, isClear, light, waterY: () => now.water, sunDir, now };
}
