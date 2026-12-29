// The tiger: a body sculpted in Blender (studio/), 27 bones, painted coats, and real fur made of thin layers.
// It faces +x. Each foot is planted on the ground by the gait, and the joints are solved for it.
import * as THREE from 'three';
import { RIG, BONES, MESH } from './assets/tiger-mesh.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
// size, how long the fur is, how thick the body is
export const COATS = {
  bengal: { size: 1, fur: 1, thick: 1 }, malayan: { size: 0.92, fur: 0.9, thick: 0.98 },
  sumatran: { size: 0.85, fur: 1.05, thick: 0.97 }, amur: { size: 1.1, fur: 1.75, thick: 1.06 },
};

/* ---------- the shared model ---------- */
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function readMesh(m) {
  const q = new Uint16Array(bytes(m.p)), p = new Float32Array(q.length), g = new THREE.BufferGeometry();
  for (let i = 0; i < q.length; i++) p[i] = m.lo[i % 3] + (q[i] / 65535) * (m.hi[i % 3] - m.lo[i % 3]);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(m.n)), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(m.uv)), 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bytes(m.si)), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bytes(m.sw)), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.i)), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.6);
  return g;
}
const GEO = { low: readMesh(MESH.low), far: readMesh(MESH.far) };
function layers(g, n) { // the same skin many times; the shader lifts each copy a little more
  const s = new THREE.InstancedBufferGeometry();
  for (const k of Object.keys(g.attributes)) s.setAttribute(k, g.attributes[k]);
  s.setIndex(g.index); s.instanceCount = n; s.boundingSphere = g.boundingSphere;
  return s;
}
const loader = new THREE.TextureLoader(), tex = {}, waiting = [];
function picture(name, colour) {
  if (tex[name]) return tex[name];
  let done; waiting.push(new Promise((r) => { done = r; }));
  const t = loader.load(new URL(`./assets/${name}.webp`, import.meta.url).href, done, undefined, done);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return (tex[name] = t);
}
export const tigersReady = () => Promise.all(waiting);

// hair seen from above: thousands of dots, each with its own height
const hairMap = (() => {
  const S = 512, C = 128, w = S / C, d = new Uint8Array(S * S * 4); let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const cell = Array.from({ length: C * C }, () => [0.25 + r() * 0.5, 0.25 + r() * 0.5, 0.35 + 0.65 * r()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0; const cx = Math.floor(x / w), cy = Math.floor(y / w);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const c = cell[((cy + j + C) % C) * C + ((cx + i + C) % C)], e = Math.hypot((x + 0.5) / w - (cx + i + c[0]), (y + 0.5) / w - (cy + j + c[1]));
      v = Math.max(v, c[2] * clamp(1.25 - e * 1.35, 0, 1));
    }
    const k = (y * S + x) * 4; d[k] = d[k + 1] = d[k + 2] = v * 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
})();

// the skin moves on its own a little: breath, and the shoulder blades that rise under the coat
const LIVE = `
  float px = position.x;
  transformed += objectNormal * uBreath * exp(-pow((px - 0.1) * 2.2, 2.0));
  float top = smoothstep(1.05, 1.40, position.y) * exp(-pow((px - 0.64) * 5.0, 2.0));
  transformed.y += top * (exp(-pow((position.z - 0.10) * 9.0, 2.0)) * uBlade.x + exp(-pow((position.z + 0.10) * 9.0, 2.0)) * uBlade.y);
`;

/* ---------- eyes and whiskers ---------- */
const eyeMap = (() => {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = '#1b120c'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2);
  const q = g.createRadialGradient(0, 0, 20, 0, 0, 92); q.addColorStop(0, '#6f5312'); q.addColorStop(0.35, '#c99a2e'); q.addColorStop(0.8, '#b98a2a'); q.addColorStop(1, '#4a3510');
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.fill();
  for (let i = 0; i < 150; i++) { const a = i * 2.4; g.strokeStyle = i % 2 ? 'rgba(255,225,130,.25)' : 'rgba(70,45,10,.3)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(Math.cos(a) * 36, Math.sin(a) * 36); g.lineTo(Math.cos(a) * (66 + (i % 7) * 4), Math.sin(a) * (66 + (i % 7) * 4)); g.stroke(); }
  g.fillStyle = '#050302'; g.beginPath(); g.arc(0, 0, 33, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeMap, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 });
const eyeGeo = (() => { // the front of the ball looks along +x
  const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) * 0.5 * 0.86, 0.5 + p.getY(i) * 0.5 * 0.86);
  return g;
})();
const whiskerMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.5 });
const whiskers = (() => {
  const all = { p: [], n: [], i: [] };
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) {
    const x = 0.255 - k * 0.026, y = -0.030 - row * 0.016, L = 0.17 + ((k * 7 + row * 3) % 5) * 0.022, up = 0.10 - row * 0.12;
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y, s * 0.078), new THREE.Vector3(x - 0.01, y + up * L * 0.6 + 0.01, s * (0.078 + L * 0.6)), new THREE.Vector3(x - 0.05 - k * 0.012, y + up * L - 0.045, s * (0.078 + L)));
    const t = new THREE.TubeGeometry(c, 8, 0.0006, 3), a = t.attributes.position, b = all.p.length / 3;
    for (let i = 0; i < a.count; i++) { all.p.push(a.getX(i), a.getY(i), a.getZ(i)); all.n.push(t.attributes.normal.getX(i), t.attributes.normal.getY(i), t.attributes.normal.getZ(i)); }
    for (const i of t.index.array) all.i.push(i + b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(all.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(all.n, 3)); g.setIndex(all.i);
  return g;
})();

/* ---------- one tiger ---------- */
export function makeTiger(kind = 'bengal', seed = 3, hair = 16) {
  const c = COATS[kind], coat = picture(`coat-${kind}`, true), furMap = picture('fur'), normalMap = picture('tiger-normal');
  const U = { uBreath: { value: 0 }, uBlade: { value: new THREE.Vector2() }, uFur: { value: furMap }, uHair: { value: hairMap }, uLen: { value: 0.066 * c.fur }, uN: { value: hair } };
  const skin = new THREE.MeshStandardMaterial({ map: coat, normalMap, roughness: 0.85, envMapIntensity: 0.9 });
  skin.normalScale.set(0.8, 0.8);
  skin.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform float uBreath; uniform vec2 uBlade;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIVE}`)}`;
    sh.fragmentShader = `uniform sampler2D uFur;\n${sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 fu = texture2D(uFur, vMapUv).rgb; diffuseColor.rgb *= mix(0.45, 1.0, fu.g) * mix(0.62, 1.0, max(fu.b, 1.0 - smoothstep(0.02, 0.3, fu.r)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.32, fu.b);')}`;
  };
  const furry = new THREE.MeshStandardMaterial({ map: coat, roughness: 0.78, envMapIntensity: 0.95 });
  furry.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform float uBreath, uLen, uN; uniform vec2 uBlade; uniform sampler2D uFur; varying float vH;\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${LIVE}
      vH = (float(gl_InstanceID) + 1.0) / uN;
      float len = texture2D(uFur, uv).r * uLen;
      vec3 lie = mix(vec3(-0.25, -1.0, 0.0), vec3(-1.0, -0.22, 0.0), smoothstep(0.55, 0.85, position.y)); // legs: down; body: back
      lie -= objectNormal * dot(lie, objectNormal);
      transformed += (objectNormal * vH * (1.0 - 0.35 * vH) + lie * vH * vH * 0.85 + vec3(0.0, -0.18, 0.0) * vH * vH) * len;`)}`;
    sh.fragmentShader = `uniform sampler2D uFur, uHair; varying float vH;\n${sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 fu = texture2D(uFur, vMapUv).rgb;
      if (fu.r < 0.03) discard;
      float hr = texture2D(uHair, vMapUv * 6.5).r;
      if (hr < vH * 0.86 + 0.06) discard;
      diffuseColor.rgb *= mix(0.52, 1.16, vH) * mix(0.5, 1.0, fu.g) * (0.86 + 0.28 * hr);`)}`;
  };

  const tiger = new THREE.Group(), root = new THREE.Bone(); tiger.add(root);
  // the bones stand still in the sculpted pose, so every turn below is measured from that pose
  const bone = {}, at = {}, parentOf = (n) => (n === 'pelvis' ? null : n === 'chest' ? 'pelvis' : n === 'neck' ? 'chest' : n === 'head' ? 'neck' : n === 'tail0' ? 'pelvis' : n.startsWith('tail') ? `tail${n.slice(4) - 1}` : n[2] === '0' ? (n[0] === 'f' ? 'chest' : 'pelvis') : n.slice(0, 2) + (n[2] - 1));
  const list = BONES.map(({ name, head }) => {
    const b = new THREE.Bone(), p = parentOf(name); at[name] = head; bone[name] = b;
    b.position.set(...head); if (p) b.position.sub(new THREE.Vector3(...at[p]));
    (p ? bone[p] : root).add(b);
    return b;
  });
  const skeleton = new THREE.Skeleton(list, BONES.map(({ head }) => new THREE.Matrix4().makeTranslation(-head[0], -head[1], -head[2])));
  const body = new THREE.SkinnedMesh(GEO.low, skin); body.castShadow = body.receiveShadow = true;
  const fur = new THREE.SkinnedMesh(layers(GEO.low, hair), furry); fur.receiveShadow = true;
  for (const m of [body, fur]) { m.bind(skeleton, new THREE.Matrix4()); m.boundingSphere = GEO.low.boundingSphere; tiger.add(m); }

  bone.head.scale.setScalar(1.12);
  // eyes and whiskers ride on the head bone
  const face = new THREE.Group(), [hx, hy] = RIG.headAt, H0 = at.head;
  face.position.set(hx - H0[0], hy - H0[1], 0); face.rotation.z = RIG.headPitch; bone.head.add(face);
  const eyes = [1, -1].map((s) => {
    const [e, r] = RIG.eye, o = new THREE.Vector3(e[0] - hx, e[1] - hy, e[2] * s).applyAxisAngle(new THREE.Vector3(0, 0, 1), -RIG.headPitch);
    const m = new THREE.Mesh(eyeGeo, eyeMat); m.position.copy(o); m.scale.setScalar(r); m.rotation.y = -s * 0.42; face.add(m);
    return m;
  });
  const wsk = new THREE.Mesh(whiskers, whiskerMat); wsk.scale.setScalar(RIG.headScale); face.add(wsk);

  /* legs: the feet are placed by the gait, and the joints are solved for each foot, so a planted foot never slides */
  const PHASE = { // walk: a foot at a time. trot: diagonal pairs. run: hind feet, then front feet
    walk: { hl: 0, fl: 0.25, hr: 0.5, fr: 0.75 }, trot: { hl: 0.5, fl: 0, hr: 0, fr: 0.5 }, run: { hl: 0, fl: 0.46, hr: 0.1, fr: 0.58 },
  };
  const B = RIG.bind, legs = ['fl', 'fr', 'hl', 'hr'].map((k) => {
    const front = k[0] === 'f', R = front ? RIG.front : RIG.hind, [b0, b1] = front ? B.front : B.hind;
    const foot = bone[front ? `${k}2` : `${k}3`];
    return { k, front, L1: R.L1, L2: R.L2, b0, b1, hip: bone[`${k}0`], knee: bone[`${k}1`], paw: bone[`${k}2`], foot, at: at[`${k}0`], rest: at[front ? `${k}2` : `${k}3`], w: PHASE.walk[k], t: PHASE.trot[k], r: PHASE.run[k], z: k[1] === 'l' ? 1 : -1, down: true };
  });
  function solve(L, fx, fy, fz) {
    const dy = Math.hypot(fy, fz), { L1, L2 } = L, d = clamp(Math.hypot(fx, dy), Math.abs(L1 - L2) + 0.03, L1 + L2 - 0.002), aim = Math.atan2(fx, dy);
    const a = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)), b = Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)), s = L.front ? -1 : 1;
    const h = aim + s * a - L.b0, k = -s * (Math.PI - b) - L.b1;
    L.hip.rotation.set(Math.atan2(-fz, -fy), 0, h); L.knee.rotation.z = k;
    return h + k;
  }

  const tail = Array.from({ length: RIG.tailJoints }, (_, j) => bone[`tail${j}`]);
  const CURL = [0.62, 0.36, 0.14, 0, -0.1, -0.2, -0.26, -0.3, -0.3]; // droop, then a small hook at the end
  const front = new THREE.Matrix4(), hind = new THREE.Matrix4(), mt = new THREE.Matrix4(), tv = new THREE.Vector3();
  const st = { phase: 0, amp: 0, trot: 0, run: 0, yaw: 0, yawV: 0, lean: 0, bend: 0, sniff: 0, swim: 0, pitch: 0, t: seed * 3.1, look: 0, onStep: null };
  // dt in seconds; speed in world units a second; turn: turning rate (rad/s, + = left); pitch: slope (rad)
  tiger.userData.update = (dt, speed = 0, turn = 0, swim = false, pitch = 0, opts = {}) => {
    st.t += dt;
    const E = (rate) => 1 - Math.exp(-rate * dt), v = speed / tiger.scale.x;
    st.trot += (smooth((v - 1.8) / 0.8) - st.trot) * E(3); st.run += (smooth((v - 3.1) / 0.8) - st.run) * E(3); st.swim += ((swim ? 1 : 0) - st.swim) * E(4);
    const T = st.trot * (1 - st.run), Rn = st.run, Wk = 1 - T - Rn;
    const cycle = Wk * Math.min(1.3, 0.95 + 0.12 * v) + T * Math.min(1.5, 1.2 + 0.08 * v) + Rn * Math.min(2.4, 1.6 + 0.16 * v);
    st.phase = (st.phase + (v * dt) / cycle) % 1; st.amp += (Math.min(1, v / 0.5) - st.amp) * E(6);
    const P2 = Math.PI * 2, ph = st.phase, A = st.amp, duty = Wk * 0.62 + T * 0.45 + Rn * 0.3 - 0.1 * st.swim * Wk, stride = duty * cycle * A, lift = (0.12 + 0.05 * T + 0.1 * Rn) * A;

    /* body: a bending spine; the hips and the shoulders sway against each other */
    st.sniff += ((opts.sniff ? 1 : 0) - st.sniff) * E(3);
    st.lean += (clamp(-turn * v * 0.05, -0.18, 0.18) - st.lean) * E(4); st.bend += (clamp(turn * 0.24, -0.3, 0.3) - st.bend) * E(4); st.pitch += (pitch - st.pitch) * E(5);
    const bob = A * (-0.02 * (Wk + T) * Math.cos(ph * P2 * 2) + 0.055 * Rn * Math.sin(ph * P2 + 0.6)), rock = 0.075 * Rn * A * Math.sin(ph * P2 - 1.1);
    root.rotation.z = st.pitch + rock - 0.04 * st.sniff; root.rotation.x = st.lean + 0.022 * A * Wk * Math.sin(ph * P2);
    root.position.y = 0.0 + bob - 0.03 * A - 0.03 * st.sniff;
    bone.chest.rotation.set(-0.035 * A * Wk * Math.sin(ph * P2), st.bend + 0.035 * A * Wk * Math.sin(ph * P2 + 0.7), 0.16 * Rn * A * Math.sin(ph * P2 - 2.2) - 0.02 * st.sniff);
    U.uBreath.value = 0.006 * (1 + Math.sin(st.t * (1.6 + v * 0.8)));

    root.updateMatrix(); bone.pelvis.updateMatrix(); bone.chest.updateMatrix();
    hind.copy(root.matrix).multiply(bone.pelvis.matrix); front.copy(hind).multiply(bone.chest.matrix); hind.invert(); front.invert();
    const slope = Math.tan(st.pitch), backTurn = root.rotation.z, frontTurn = root.rotation.z + bone.chest.rotation.z;
    for (const L of legs) {
      const p = (ph + L.w * Wk + L.t * T + L.r * Rn) % 1, down = p < duty;
      let fx, fy = 0, curl = 0;
      if (down) fx = stride / 2 - (p / duty) * stride; // on the ground: moves back at ground speed
      else {
        const q = (p - duty) / (1 - duty);
        fx = -stride / 2 + (stride * (1 - Math.cos(Math.PI * q))) / 2; fy = lift * Math.sin(Math.PI * q) ** 0.85; curl = Math.sin(Math.PI * Math.min(1, q * 1.25)) * A;
      }
      if (down && !L.down && A > 0.3 && st.onStep && !swim) st.onStep(L.front, v);
      L.down = down;
      const bx = L.rest[0] - (L.front ? 0.09 : 0) + fx, narrow = 1 - 0.25 * A * Wk; // walking cats put their feet close to one line
      tv.set(bx, bx * slope + L.rest[1] + fy - 0.25 * st.swim, L.rest[2] * narrow);
      const o = L.hip.position;
      if (!L.front) { // aim for the heel: up and behind the toes; it folds in the swing
        const h = B.hock + 0.55 * curl + (down ? 0.55 * Math.max(0, p / duty - 0.55) * A : 0);
        tv.x -= Math.sin(h) * RIG.hind.L3; tv.y += Math.cos(h) * RIG.hind.L3; tv.applyMatrix4(hind);
        const s = solve(L, tv.x - o.x, tv.y - o.y, tv.z - o.z);
        L.paw.rotation.z = h - B.hock - s - backTurn; L.foot.rotation.z = B.hock - h + st.pitch - curl * 0.5;
      } else {
        tv.applyMatrix4(front);
        const s = solve(L, tv.x - o.x, tv.y - o.y, tv.z - o.z);
        L.paw.rotation.z = -s - frontTurn + st.pitch - curl * 0.95;
        U.uBlade.value[L.z > 0 ? 'x' : 'y'] = 0.01 + 0.055 * A * (down ? Math.sin(Math.PI * (p / duty)) : 0) + 0.04 * st.sniff;
      }
    }

    /* head: steady against the bob, looks into turns or at something. The neck does half of the work */
    const low = 0.62 * st.sniff + 0.16 * A * Wk + 0.05 * Rn - 0.25 * st.swim, idle = 0.35 * Math.sin(st.t * 0.37) * Math.sin(st.t * 0.23) * (1 - A), want = opts.look ?? clamp(turn * 0.35, -0.5, 0.5) + idle;
    st.look += (clamp(want, -0.95, 0.95) - st.look) * E(3);
    const steady = -(frontTurn - st.pitch * 0.4) + bob * 0.5;
    bone.neck.rotation.set(0, st.look * 0.5, -low + steady * 0.6 + 0.012 * Math.sin(st.t * 1.6));
    bone.head.rotation.set(-root.rotation.x * 0.8, st.look * 0.5, low * 0.72 + steady * 0.4 - 0.25 * st.sniff);
    const glance = clamp(want - st.look, -0.3, 0.3) + 0.12 * Math.sin(st.t * 0.7) * Math.sin(st.t * 1.9);
    eyes[0].rotation.y = -0.42 + glance; eyes[1].rotation.y = 0.42 + glance;

    /* tail: the base swings like a spring, each joint follows a little later */
    const aim = turn * 0.22 + 0.05 * A * Math.sin(ph * P2 + 1.2);
    st.yawV += ((aim - st.yaw) * 30 - st.yawV * 7) * dt; st.yaw += st.yawV * dt;
    const up = 0.75 * Rn + 0.55 * st.swim + 0.35 * T;
    tail.forEach((j, i) => {
      const w = Math.sin(st.t * 1.1 - i * 0.55) * (0.05 + 0.06 * (1 - A)) * (0.4 + i * 0.12);
      j.rotation.y = -(st.yaw * (i ? 0.55 : 1) + w);
      j.rotation.z = CURL[i] * (1 - up * (i < 3 ? 0.95 : 0.4)) + (i === 0 ? -root.rotation.z * 0.5 : 0.02 * Math.sin(ph * P2 * 2 - i * 0.6) * A);
    });
  };
  // fewer hair layers far away
  let level = -1;
  tiger.userData.detail = (dist, most = hair) => {
    const n = dist < 9 ? most : dist < 18 ? Math.ceil(most * 0.6) : dist < 34 ? 5 : 0, far = dist > 26;
    if (n === level) return;
    level = n; U.uN.value = Math.max(1, n); fur.geometry.instanceCount = n; fur.visible = n > 0; body.geometry = far ? GEO.far : GEO.low; wsk.visible = dist < 12;
  };
  Object.assign(tiger.userData, { legs, st, body, fur });
  tiger.scale.setScalar(c.size);
  tiger.userData.update(0.016);
  return tiger;
}
