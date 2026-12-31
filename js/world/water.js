// Water with small waves, clear at the edge and dark where it is deep. Only where the land is low enough to be under it.
//   const water = makeWater(scene, { x: [-130, 130], z: [-70, 70], cells: [260, 140], height, most: 0.46 });
//   water.position.y = 0.2;      most: the highest that the water ever gets
import { THREE } from '../platform/3d/view3d.js';
import { NOISE, time } from './look.js';

export function makeWater(scene, { x: [x0, x1], z: [z0, z1], cells: [W, H], height, most }) {
  const bed = (i, j) => height(x0 + (x1 - x0) * i / W, z0 + (z1 - z0) * j / H), known = new Map(), P = [], B = [], I = [];
  const point = (i, j) => {
    const key = j * (W + 1) + i;
    if (!known.has(key)) { known.set(key, B.length); P.push(x0 + (x1 - x0) * i / W, 0, z0 + (z1 - z0) * j / H); B.push(bed(i, j)); }
    return known.get(key);
  };
  const low = new Uint8Array((W + 1) * (H + 1));
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) low[j * (W + 1) + i] = bed(i, j) < most ? 1 : 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * (W + 1) + i;
    if (!(low[k] || low[k + 1] || low[k + W + 1] || low[k + W + 2])) continue;
    const a = point(i, j), b = point(i + 1, j), c = point(i, j + 1), d = point(i + 1, j + 1);
    I.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('bed', new THREE.Float32BufferAttribute(B, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(I);
  const mat = new THREE.MeshPhysicalMaterial({ color: '#22463c', roughness: 0.07, transparent: true, depthWrite: false, envMapIntensity: 0.6, specularIntensity: 0.9 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = `attribute float bed; varying float vDeep; varying vec3 vW;\n${sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz; vDeep = vW.y - bed;')}`;
    sh.fragmentShader = `uniform float uTime; varying float vDeep; varying vec3 vW;\n${NOISE}
      float wv(vec2 p){ float t = uTime;
        return ns(p * 0.9 + vec2(t * 0.35, t * 0.2)) * 0.6 + ns(p * 2.3 - vec2(t * 0.5, -t * 0.3)) * 0.28 + ns(p * 6.1 + vec2(-t * 0.6, t * 0.8)) * 0.12; }
      ${sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float edge = 1.0 - smoothstep(0.0, 0.10, vDeep + 0.06 * (wv(vW.xz * 1.5) - 0.5));
        diffuseColor.rgb = mix(vec3(0.11, 0.14, 0.075), vec3(0.018, 0.05, 0.042), smoothstep(0.05, 1.3, vDeep));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.6), edge * 0.35);
        diffuseColor.a = smoothstep(-0.02, 0.07, vDeep) * mix(0.42, 0.95, smoothstep(0.0, 0.85, vDeep));`)
        .replace('#include <normal_fragment_maps>', `float e = 0.06, w0 = wv(vW.xz), far = 1.0 / (1.0 + 0.03 * length(vViewPosition));
        vec2 sl = vec2(wv(vW.xz + vec2(e, 0.0)) - w0, wv(vW.xz + vec2(0.0, e)) - w0) / e * 0.075 * far;
        normal = normalize((viewMatrix * vec4(-sl.x, 1.0, -sl.y, 0.0)).xyz);`)}`;
  };
  const water = new THREE.Mesh(g, mat);
  water.receiveShadow = true;
  scene.add(water);
  return water;
}
