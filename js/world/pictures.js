// Pictures and models that were made in studio/ and come with the game. Each picture loads once.
import { THREE } from '../platform/3d/view3d.js';

const loader = new THREE.TextureLoader(), waiting = [], known = {};
const url = (name) => new URL(`../assets/${name}.webp`, import.meta.url).href;
// all pictures that were asked for are here, or could not be loaded
export const pictures = () => Promise.all(waiting);

// colour: false for a normal map or another map of numbers. repeat: [x, y] = it goes on after its edge
export function picture(name, { colour = true, repeat } = {}) {
  if (known[name]) return known[name];
  let done; waiting.push(new Promise((r) => { done = r; }));
  const t = loader.load(url(name), done, undefined, done);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 8; t.name = name;
  return (known[name] = t);
}
// several pictures in one, so that one material can mix them. size: px of each side
export function layered(names, size, colour) {
  const t = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * names.length).fill(colour ? 110 : 128), size, size, names.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  waiting.push(Promise.all(names.map((n, i) => new Promise((ok) => {
    const im = new Image(); im.onerror = ok;
    im.onload = () => {
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      cv.width = cv.height = size;
      g.drawImage(im, 0, 0, size, size);
      t.image.data.set(g.getImageData(0, 0, size, size).data, size * size * 4 * i);
      ok();
    };
    im.src = url(n);
  }))).then(() => { t.needsUpdate = true; }));
  return t;
}

export const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
// A model of studio/pack: text with small numbers inside. p: places in a box from lo to hi, n: normals, uv, c: how much
// light gets there, i: triangles, si and sw: bones and how strongly they pull
export function unpack(m) {
  const g = new THREE.BufferGeometry(), q = new Uint16Array(bytes(m.p)), p = new Float32Array(q.length);
  const at = (name, a, n, whole = true) => g.setAttribute(name, new THREE.BufferAttribute(a, n, whole));
  for (let i = 0; i < q.length; i++) p[i] = m.lo[i % 3] + (q[i] / 65535) * (m.hi[i % 3] - m.lo[i % 3]);
  at('position', p, 3, false);
  at('normal', new Int8Array(bytes(m.n)), 3);
  if (m.si) {
    at('uv', new Uint16Array(bytes(m.uv)), 2);
    at('skinIndex', new Uint8Array(bytes(m.si)), 4, false);
    at('skinWeight', new Uint8Array(bytes(m.sw)), 4);
  } else {
    const c = new Uint8Array(bytes(m.c)), c3 = new Uint8Array(c.length * 3);
    for (let i = 0; i < c3.length; i++) c3[i] = c[Math.floor(i / 3)];
    at('uv', new Uint8Array(bytes(m.uv)), 2);
    at('color', c3, 3);
  }
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.i)), 1));
  return g;
}
