// The 3D view: Three.js under the 2D canvas, which stays on top for the HUD.
// From Nightswell (view.js), with the game taken out. Load it only in a game with a 3D scene:
//   js/game.js:  import { view3d } from './platform/3d/view3d.js';  ... views: [view3d]
//
// A scene with view: '3d' has:
//   build(world)        once: put meshes and lights in world.scene. May be async (models). What comes later in the run must be
//                       here too, hidden or in a Pool (many.js): the view prepares it now, so the run never stops for it
//   pose(world, state)  each frame: move the meshes and world.camera to match the state. No rules here.
//   draw()              each frame: the HUD, with kit.js, on the clear canvas on top
//   land(x, z)          for a game on land: how high the ground is there. Then hand.place (hand.js) is the place that a finger tapped
//   mount(root), show(root)   for buttons and cards on top of the picture (page.js)
//   world = { THREE, scene, camera, renderer, post, sun, fill (the light from everywhere), sky(top, horizon, ground),
//             dome (dome.visible = false: no sky), data: {}, fov (degrees up and down), side and most (an upright phone: see
//             `side` degrees from left to right, but never open the camera more than `most`), shift ([0, 0.1] = the picture glides a
//             tenth of the screen up, so that the hero stands above the cards; hud.aside() says it for a low card),
//             pixels (at most, 2.2e6; less for a rich world on a phone), dt (seconds since the last frame), spot([x, y, z]), skyColours }
//   world.post = { speed, white, hurt, bloom }  screen effects, 0..1 (post.js)
//   film: false   no screen effects: the picture goes straight to the screen, with natural colours, as in a photo. It is less
//             work for a phone, so it is for a rich world with many plants. world.light says how much light comes in (1).
//             The first 3D scene of a game decides this for all of them
//   world.spot([x, y, z])  where a point of the world is on the screen, in logical px (null = behind the camera)
//   world.shadows(30, 2048)   the sun throws shadows, in a square of 60 m around world.shadeAt(x, y, z), which pose() calls.
//             A mesh with  layers.set(SHADE)  is not in the picture and only throws a shadow: give a rich shape a cheap one
// run.burst([x, y, z], ...), run.gain('Ring', 10, { at: [x, y, z] }) and run.shake() work without any code in the scene.
import * as THREE from './lib/three.module.js';
import * as core from '../core.js';
import { jolt, take } from '../fx.js';
import { Post } from './post.js';
import { Sparks } from './sparks.js';

export const SHADE = 1; // the layer of a mesh that only throws a shadow
const gl = document.createElement('canvas');
gl.id = 'gl';
gl.setAttribute('aria-hidden', 'true');
const worlds = new Map();
// An upright phone is narrow: open the camera so that it still sees world.side degrees from left to right.
const DEG = Math.PI / 180;
function lens(world) {
  const c = world.camera, aspect = core.VW / core.VH, { classList, dataset } = document.body;
  const title = aspect > 1.1 && dataset.screen === 'home' && classList.contains('poster') ? 0.21 : 0; // poster: the words are on the left side
  const to = [world.shift[0] - title, world.shift[1]], v = c.view || { offsetX: to[0], offsetY: to[1] };
  const glide = (at, to) => (Math.abs(to - at) < 0.001 ? to : at + (to - at) * (1 - Math.exp(-3 * world.dt)));
  const left = glide(v.offsetX, to[0]), up = glide(v.offsetY, to[1]);
  const fov = Math.min(world.most, Math.max(world.fov, 2 * Math.atan(Math.tan(world.side * DEG / 2) / aspect) / DEG));
  if (c.view && c.aspect === aspect && c.fov === fov && v.offsetX === left && v.offsetY === up) return;
  c.setViewOffset(1, 1, left, up, 1, 1); // it changes the aspect too
  c.aspect = aspect; c.fov = fov; c.updateProjectionMatrix();
}
const FAR = 90; // m: a tap further away is a tap on nothing
let renderer = null, post = null, size = '', problem = '';

function start({ film = true }) {
  if (renderer || problem) return;
  core.cv.before(gl);
  try {
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: !film, powerPreference: 'high-performance', stencil: false });
  } catch (_) {
    problem = 'This browser cannot draw 3D (it needs WebGL 2). Try a new Chrome, Safari or Firefox.';
    return;
  }
  renderer.toneMapping = film ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; // post.js has a curve of its own
  renderer.info.autoReset = false;
  if (film) post = new Post(renderer, core.isTouch() ? 2 : 4);
}

// The colour of the sky at a height of -1..1, for the dome and for every shader with uniforms top, mid and low.
export const SKY = `uniform vec3 mid; vec3 skyAt(float y){ float h = clamp(y, 0.0, 1.0);
 return h < 0.25 ? mix(low, mid, smoothstep(0.0, 0.25, h)) : mix(mid, top, smoothstep(0.2, 0.95, h)); }`;
// A sky dome with a sun, plus the light that goes with it:
//   world.sky('#3b6fd0', '#ffd9b0', '#4a6a50', { mid: '#8cc4f0', sun: [0.2, 0.35, -1], light: '#fff2d8', fog: 0.006 })
// top, horizon, the light from below. mid (may be left out) is the colour between horizon and top.
function makeSky(world) {
  const colour = () => ({ value: new THREE.Color() });
  const u = { top: colour(), mid: colour(), low: colour(), sun: { value: new THREE.Vector3(0, 0.3, -1).normalize() }, glow: colour() };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 top, low, sun, glow; varying vec3 d; ${SKY}
void main(){ vec3 n = normalize(d); float s = max(dot(n, sun), 0.0); gl_FragColor = vec4(skyAt(n.y) + glow * (pow(s, 6.0) * 0.35 + pow(s, 900.0) * 9.0), 1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  world.dome = dome;
  const fill = world.fill = new THREE.HemisphereLight(0xffffff, 0x334455, 1.2);
  world.sun = new THREE.DirectionalLight(0xffffff, 2.4);
  world.scene.add(dome, fill, world.sun, world.sun.target);
  world.sky = (top, horizon, ground, { mid = null, sun = [0.2, 0.35, -1], light = '#fff2d8', fog = 0.006 } = {}) => {
    u.top.value.set(top);
    u.low.value.set(horizon);
    if (mid) u.mid.value.set(mid); else u.mid.value.copy(u.low.value).lerp(u.top.value, 0.45);
    u.glow.value.set(light);
    u.sun.value.set(...sun).normalize();
    world.sun.color.set(light);
    world.sun.position.copy(u.sun.value).multiplyScalar(50);
    fill.color.set(top).lerp(new THREE.Color('#fff'), 0.5);
    fill.groundColor.set(ground);
    world.scene.fog = new THREE.FogExp2(horizon, fog);
  };
  world.shadows = (reach = 30, size = 2048) => {
    const { shadow } = world.sun;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    world.sun.castShadow = true;
    shadow.mapSize.setScalar(size);
    shadow.camera.layers.enable(SHADE);
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 220 });
    shadow.bias = -0.0004; shadow.normalBias = 0.035; shadow.radius = 2.5;
  };
  // it moves in whole steps, or the edges of all shadows would tremble
  world.shadeAt = (x, y, z) => {
    world.sun.target.position.set(Math.round(x), y, Math.round(z));
    world.sun.position.copy(world.sun.target.position).addScaledVector(u.sun.value, 90);
  };
  world.skyColours = { top: u.top, mid: u.mid, low: u.low, sun: u.sun, light: u.glow }; // for a shader that shows the sky, such as water
  world.sky('#3b6fd0', '#ffd9b0', '#4a6a50');
}

function worldOf(scene) {
  if (worlds.has(scene.id)) return worlds.get(scene.id);
  const world = {
    THREE, renderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 3000), fov: 60, side: 54, most: 92, shift: [0, 0], pixels: 2.2e6, dt: 0, light: 1,
    post: { speed: 0, white: 0, hurt: 0, bloom: 0.32 }, data: {}, ready: false, sparks: new Sparks(),
  };
  const p = new THREE.Vector3();
  // a point behind the camera has no place on the screen
  world.spot = (at) => { world.camera.updateMatrixWorld(); p.set(...at).project(world.camera); return p.z > 1 ? null : [(p.x + 1) / 2 * core.VW, (1 - p.y) / 2 * core.VH]; };
  // the other way: from a place on the picture (0..1) along the look of the camera, to where it meets the land
  world.place = (x, y) => {
    const { camera } = world, from = camera.position, way = p.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(from).normalize();
    const over = (d) => from.y + way.y * d - scene.land(from.x + way.x * d, from.z + way.z * d);
    for (let d = 0.5; d < FAR; d += 0.5) {
      if (over(d) > 0) continue;
      let near = d - 0.5;
      for (let i = 0; i < 6; i++) { const mid = (near + d) / 2; if (over(mid) > 0) near = mid; else d = mid; }
      return [from.x + way.x * d, from.y + way.y * d, from.z + way.z * d];
    }
    return null;
  };
  makeSky(world);
  world.scene.add(world.sparks.points);
  worlds.set(scene.id, world);
  Promise.resolve(scene.build(world)).then(() => prepare(scene, world)).then(() => { world.ready = true; }, (e) => {
    problem = 'The game did not load. Check your connection, then open the page again.';
    console.error(e);
  });
  return world;
}

// A graphics card needs a moment for each new material, picture and shape. So everything is drawn once before the run, also
// what is hidden now and what waits in a Pool, or the game would stop for that moment in the middle of the run.
// Never hide a light later: then the card prepares every material again. Set its intensity to 0.
async function prepare(scene, world) {
  const all = world.scene, was = [];
  lens(world);
  if (scene.state) scene.pose(world, scene.state); // some things get their colours, or are made, in the first picture
  const later = (all.userData.pools || []).flatMap((pool) => pool.waiting());
  if (later.length) all.add(...later);
  const film = post ? post.main : null;
  renderer.setRenderTarget(film);
  const known = renderer.compileAsync(all, world.camera);
  renderer.setRenderTarget(null);
  await known;
  all.traverse((n) => {
    if (n.isLight) return;
    was.push([n, n.visible, n.frustumCulled]);
    n.visible = true; n.frustumCulled = false;
  });
  renderer.setRenderTarget(film);
  renderer.render(all, world.camera);
  renderer.setRenderTarget(null);
  if (!film) renderer.clear(); // nobody sees this picture, where everything is there at once
  for (const [n, visible, culled] of was) { n.visible = visible; n.frustumCulled = culled; }
  if (later.length) all.remove(...later);
}

// The low-res styles draw few pixels and scale them up with hard edges.
// world.pixels: a big or very sharp screen must not wait for a slow graphics card
function fit(style, most) {
  const hard = style.draw === 'lowres', sharp = Math.min(core.cv.width, Math.sqrt(most * core.VW / core.VH));
  const w = Math.round(hard ? core.VW / 3 : sharp * core.pixels), h = Math.round(w * core.VH / core.VW), now = `${w}x${h}${hard}`;
  if (size === now) return;
  size = now;
  gl.classList.toggle('hard', hard);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  if (post) post.size(w, h);
}
// everything that a picture needs before it is drawn: the camera, the meshes, the sparks
function aim(scene, world, dt) {
  world.dt = dt;
  lens(world);
  world.sparks.move(take(), dt);
  scene.pose(world, scene.state);
  // a shake turns the camera a little: it looks the same near and far
  const c = world.camera, [x, y] = jolt();
  c.rotateX(y * 0.012); c.rotateY(x * 0.012); c.rotateZ(x * 0.008);
}
export const view3d = {
  name: '3d',
  enter(scene) { start(scene); if (renderer) worldOf(scene); },
  draw(scene, style) {
    if (!renderer) return;
    const world = worldOf(scene), c = world.camera;
    fit(style, world.pixels);
    renderer.info.reset();
    if (world.ready) {
      aim(scene, world, core.dt);
      if (post) post.render(world.scene, c, world.post); else { renderer.toneMappingExposure = world.light; renderer.render(world.scene, c); }
    }
    core.drawHud(style);
  },
  // a picture that is not drawn, dt seconds after the last one. For tests that look at each moment of a run
  glance(scene, dt) { if (renderer && worldOf(scene).ready) aim(scene, worldOf(scene), dt); },
  look() {
    // the picture must be read in the same task as the drawing, which look() in test.js makes sure of
    const c = core.mk(320, 320, (g) => g.drawImage(gl, 0, 0, 320, 320));
    return { colours: core.countColours(c.getContext('2d')) };
  },
  cost: () => ({ triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }),
  spot: (scene, at) => (renderer ? worldOf(scene).spot(at) : null),
  place: (scene, x, y) => (renderer ? worldOf(scene).place(x, y) : null),
  // true when the scene's models are loaded
  ready: (scene) => !!renderer && worldOf(scene).ready,
  problem: () => problem,
};
export { THREE };
