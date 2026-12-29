// A ground of several photos that are mixed at each place, in tiles: near ones have many triangles, far ones few, and the
// ones behind the camera cost nothing. It knows nothing about a game: the game says how high the land is and what lies there.
//   makeGround(scene, { x: [-130, 130], z: [-70, 70], cells: [400, 216], layers: ['ground-grass', ...], mean: [[92, 104, 46], ...], size: 1024,
//     at(x, z, h, out) { out.colour, out.mix[0..3] },   what lies at a place: a colour, and how much of the first four layers
//     height(x, z), rest })                             the fifth layer is rock: it comes by itself where the land is steep
//   -> { look(camera), wet: { value }, water: { value } }
import { THREE } from '../platform/3d/view3d.js';
import { layered } from './pictures.js';
import { NOISE } from './look.js';

const TILE = [40, 36], STEPS = [1, 2, 4], NEAR = [24, 56]; // cells in a tile; how coarse; from how far it is coarser, m
const SKIRT = 0.5; // m: each tile has an edge that goes down, so that nobody sees a gap between a fine tile and a coarse one
const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

export async function makeGround(scene, { x: [x0, x1], z: [z0, z1], cells: [W, H], layers, mean, size, at, height, rest = () => {}, sharp = 1 }) {
  const cw = (x1 - x0) / W, ch = (z1 - z0) / H, [tw, th] = TILE, row = W + 3;
  // one more line on each side, for the slopes at the edges
  const high = new Float32Array(row * (H + 3)), h = (i, j) => high[(j + 1) * row + i + 1];
  for (let j = -1; j <= H + 1; j++) {
    for (let i = -1; i <= W + 1; i++) high[(j + 1) * row + i + 1] = height(x0 + i * cw, z0 + j * ch);
    if (j % 24 === 0) await rest();
  }
  // the triangles of a tile, for each step. All tiles use the same ones
  const wide = tw + 3, index = STEPS.map((s) => {
    const line = (n) => [0, ...Array.from({ length: n / s + 1 }, (_, i) => i * s + 1), n + 2], us = line(tw), vs = line(th), out = [];
    for (let v = 0; v + 1 < vs.length; v++) for (let u = 0; u + 1 < us.length; u++) {
      const a = vs[v] * wide + us[u], b = vs[v] * wide + us[u + 1], c = vs[v + 1] * wide + us[u], d = vs[v + 1] * wide + us[u + 1];
      out.push(a, c, b, b, c, d);
    }
    return new THREE.BufferAttribute(new Uint16Array(out), 1);
  });
  const wet = { value: 0 }, water = { value: 0 }, material = blend({ layers, mean, size, wet, water });
  const tiles = [], out = { colour: new THREE.Color(), mix: [0, 0, 0, 0] }, n = wide * (th + 3);
  for (let tj = 0; tj < H; tj += th) {
    for (let ti = 0; ti < W; ti += tw) {
      const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), mix = new Float32Array(n * 4);
      let k = 0;
      for (let v = -1; v <= th + 1; v++) for (let u = -1; u <= tw + 1; u++, k++) {
        const i = ti + Math.max(0, Math.min(tw, u)), j = tj + Math.max(0, Math.min(th, v)), edge = u < 0 || v < 0 || u > tw || v > th;
        const x = x0 + i * cw, z = z0 + j * ch, y = h(i, j);
        const sx = (h(i + 1, j) - h(i - 1, j)) / (2 * cw), sz = (h(i, j + 1) - h(i, j - 1)) / (2 * ch), l = Math.hypot(sx, 1, sz);
        at(x, z, y, out);
        pos.set([x, edge ? y - SKIRT : y, z], k * 3);
        nor.set([-sx / l * 127, 127 / l, -sz / l * 127], k * 4);
        col.set([...['r', 'g', 'b'].map((c) => Math.sqrt(out.colour[c]) * 255), 255 * smooth((Math.hypot(sx, sz) - 0.62) / 0.4)], k * 4);
        mix.set(out.mix, k * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4));
      g.setIndex(index[0]);
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.receiveShadow = true;
      scene.add(m); tiles.push(m);
    }
    await rest();
  }
  return {
    wet, water,
    look(camera) {
      for (const m of tiles) {
        const d = m.geometry.boundingBox.distanceToPoint(camera.position) / sharp, i = d < NEAR[0] ? 0 : d < NEAR[1] ? 1 : 2;
        if (m.geometry.index !== index[i]) m.geometry.setIndex(index[i]);
      }
    },
  };
}

// the photos: each place knows how much of each one it has. It turns dark and shiny in the rain, and at the edge of the water
function blend({ layers, mean, size, wet, water }) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const u = { uWet: wet, gCol: { value: layered(layers, size, true) }, gNor: { value: layered(layers.map((n) => `${n}-n`), 512, false) }, gWater: water };
  const lin = ([r, g, b]) => { const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`; };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `attribute vec4 aMix, aCol; varying vec4 vMix, vCol; varying vec3 vW;\n${sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vW = position; vMix = aMix; vCol = vec4(aCol.rgb * aCol.rgb, aCol.a);')}`;
    sh.fragmentShader = `varying vec3 vW; varying vec4 vMix, vCol; uniform float uWet, gWater; uniform mediump sampler2DArray gCol, gNor;
      ${NOISE}
      ${sh.fragmentShader.replace('#include <color_fragment>', `
        vec2 u1 = vW.xz * 0.36, u2 = mat2(0.8, -0.6, 0.6, 0.8) * vW.xz * 0.115 + 0.3, ax = dFdx(u1), ay = dFdy(u1), bx = dFdx(u2), by = dFdy(u2);
        float w[5]; w[0] = vMix.x; w[1] = vMix.y; w[2] = vMix.z; w[3] = vMix.w; w[4] = vCol.a * 1.6;
        vec3 mean[5]; ${mean.map((m, i) => `mean[${i}] = ${lin(m)};`).join(' ')}
        float pat = ns(vW.xz * 0.23), sum = 0.0; vec3 gc = vec3(0.0), gm = vec3(0.0); vec2 gn = vec2(0.0);
        for (int i = 0; i < 5; i++) if (w[i] > 0.02) {
          vec3 q = vec3(u1, float(i)), r = vec3(u2, float(i));
          vec3 c = mix(textureGrad(gCol, q, ax, ay).rgb, textureGrad(gCol, r, bx, by).rgb, 0.25 + 0.4 * pat);
          float k = pow(w[i] * (0.35 + dot(c, vec3(0.6)) / dot(mean[i], vec3(0.9)) * 0.9), 2.5);
          gc += c * k; gm += mean[i] * k; sum += k;
          gn += ((textureGrad(gNor, q, ax, ay).xy + 0.6 * textureGrad(gNor, r, bx, by).xy) * 2.0 - 1.6) * k;
        }
        gc /= sum; gm /= sum; gn /= sum;
        diffuseColor.rgb = gc * mix(vec3(1.0), clamp(vCol.rgb / gm, 0.3, 2.2), 0.75) * (0.82 + 0.36 * ns(vW.xz * 0.9));
        float shore = 1.0 - smoothstep(0.02, 0.30, vW.y - gWater), soak = max(shore, uWet * smoothstep(66.0, 54.0, vW.x));
        diffuseColor.rgb *= 1.0 - 0.42 * soak;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.95, 0.36 + 0.3 * ns(vW.xz * 2.0), soak), 0.62, clamp(vMix.z, 0.0, 1.0));`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix[0].xyz * gn.x - viewMatrix[2].xyz * gn.y) * 0.85);')}`;
  };
  return mat;
}
