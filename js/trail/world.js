// The world of the trail: four climates from west to east, and the weather of each. It puts the parts of js/world/ on the
// land (land.js). Looks only: the rules never read anything here.
import { THREE } from '../platform/3d/view3d.js';
import { TREES } from '../assets/trees.js';
import * as L from './land.js';
import { haze, lookAt, see, time, water as surface } from '../world/look.js';
import { makeSky } from '../world/sky.js';
import { makeGround } from '../world/ground.js';
import { makeWater } from '../world/water.js';
import { makeFall } from '../world/rain.js';
import { makeField } from '../world/field.js';
import { bush, cards, copies, fewer, fronds, rock, several, tuft } from '../world/plants.js';
import { picture, unpack } from '../world/pictures.js';

const { smooth, vnoise, zoneAt, trailDist, PLANTS } = L;
const MOOD = [
  {
    travel: { sun: 3.0, sunC: '#ffe8c2', fog: '#a9cbbd', fogD: 0.0085, cloud: 0.12 },
    track: { sun: 3.1, sunC: '#fff0d6', fog: '#b9cbb0', fogD: 0.0075, cloud: 0.1 },
  },
  {
    travel: { sun: 3.9, sunC: '#fff2c8', fog: '#bcd6a8', fogD: 0.011, cloud: 0.1 },
    track: { sun: 0.9, sunC: '#cfe0dc', fog: '#7f978e', fogD: 0.021, cloud: 0.95, rain: 1 },
  },
  {
    travel: { sun: 3.7, sunC: '#ffd79a', fog: '#e3cd9e', fogD: 0.0075, cloud: 0.05 },
    track: { sun: 1.1, sunC: '#d2dcd8', fog: '#8b9c93', fogD: 0.017, cloud: 0.92, rain: 0.85 },
  },
  {
    travel: { sun: 3.0, sunC: '#ffdcc0', fog: '#c0dcf6', fogD: 0.0065, cloud: 0.05, snow: 0.12 },
    track: { sun: 1.3, sunC: '#dfe8f2', fog: '#c3ced9', fogD: 0.019, cloud: 0.95, snow: 1 },
  },
];
export const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(56), THREE.MathUtils.degToRad(215));

/* ---------- what lies on the ground ---------- */
const col = (c) => new THREE.Color(c), a1 = new THREE.Color();
const LAND = ['#66723a', '#566833', '#8f8a48', '#e4ecf4'].map(col), PATH = ['#5c4c36', '#5c4530', '#94784f', '#cfdce8'].map(col), MUD = col('#4a4032');
// how much grass, dead leaves, snow and cracked earth: beside the trail, and on it
const SIDE = [[0.55, 0.45, 0, 0.15], [0.45, 0.75, 0, 0], [0.75, 0.1, 0, 0.3], [0, 0.05, 1, 0]], WAY = [[0, 0.75, 0, 0.4], [0.05, 1, 0, 0], [0, 0.15, 0, 1], [0, 0.3, 0.75, 0]];
function floor(x, z, h, out) {
  const n = vnoise(x * 0.3, z * 0.3), n2 = vnoise(x * 1.1 + 40, z * 1.1), n3 = vnoise(x * 0.13 + 9, z * 0.13);
  // the climates change into each other over a few metres
  const zf = (x + 120) / 60 - 0.5 + (n - 0.5) * 0.25, a = Math.max(0, Math.min(3, Math.floor(zf))), b = Math.min(3, a + 1), k = smooth((zf - a - 0.38) / 0.24);
  const mud = zoneAt(x) === 0 ? smooth((0.75 - h) / 0.35) * 0.9 : 0, on = 1 - smooth((trailDist(x, z) + (n2 - 0.5) * 1.8 - 1.5) / 1.5);
  out.colour.copy(LAND[a]).lerp(LAND[b], k).lerp(MUD, mud).lerp(a1.copy(PATH[a]).lerp(PATH[b], k), on * 0.92);
  out.colour.offsetHSL((n2 - 0.5) * 0.02, 0, (n - 0.5) * 0.07 + (n2 - 0.5) * 0.04);
  for (let q = 0; q < 4; q++) { const s = SIDE[a][q] + (SIDE[b][q] - SIDE[a][q]) * k, p = WAY[a][q] + (WAY[b][q] - WAY[a][q]) * k; out.mix[q] = s + (p - s) * on; }
  out.mix[0] *= (1 - mud) * (0.35 + 1.3 * n3); out.mix[1] *= 1.3 - 0.6 * n3; out.mix[3] += mud * 0.4;
}

/* ---------- plants ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const leaves = (name, look, more) => see(new THREE.MeshStandardMaterial({
  map: picture(name), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62, vertexColors: true, envMapIntensity: 0.7, ...more,
}), { sway: '0.07', glow: 0.5, ...look });
const bark = (name, repeat, more) => see(new THREE.MeshStandardMaterial({
  map: picture(name, { repeat }), normalMap: picture(`${name}-n`, { colour: false, repeat }), roughness: 0.95, ...more,
}), { snow: 0.9 });

// One kind of tree, in several models. fine: m, so near it has all its leaves. far: m, behind this there is only haze
function wood(field, models, mats, list, { fine, far, tints, sink = 0.15, size = [0.85, 0.35] }) {
  models.forEach(({ near, far: light }, v) => {
    const model = [unpack(light.wood), unpack(light.leaf)], few = [unpack({ ...light.wood, i: light.wood.few }), fewer(model[1])];
    field.add({
      list: list.filter((_, i) => i % models.length === v), mats, tints, vary: 0.06, tall: 7, round: 12,
      place(o, [x, h, z, q, lean], i) { o.position.set(x, h - sink, z); o.rotation.set((q - 0.5) * 0.08, i * 2.4, lean); o.scale.setScalar(size[0] + q * size[1]); },
      steps: [[fine, [unpack(near.wood), unpack(near.leaf)]], [fine + 20, model], [far, few]], shade: [few[0], model[1]],
    });
  });
}

function plant(world, light) {
  const { scene } = world, field = makeField(world, light ? 24 : 34), reach = light ? { fine: 8, far: 105 } : { fine: 21, far: 125 };
  const trunk = bark('bark', [1, 0.6], { vertexColors: true }), white = bark('birch', [1, 1], { vertexColors: true }), root = bark('bark', [1, 0.6]);
  const oak = leaves('leaf-oak'), ash = leaves('leaf-ash'), aspen = leaves('leaf-aspen', { snow: 0.75, glow: 0.4 });
  const pine = leaves('leaf-pine', { sway: '0.04', snow: 0.92, glow: 0.15 }, { roughness: 0.8 });
  const small = light ? [30, 44] : [55, 75], most = small[1] + 1; // m: a small plant gets smaller, and then it is gone
  const fern = leaves('fern', { sway: '0.05 * uv.y' }), palm = leaves('palm', { sway: '0.08 * uv.y' });
  const green = leaves('grass', { sway: '0.09 * uv.y * uv.y', glow: 0.35, small }), dry = leaves('dry', { sway: '0.2 * uv.y * uv.y', glow: 0.45, small });
  const tall = leaves('dry', { sway: '0.2 * uv.y * uv.y', glow: 0.45, part: true }), flower = leaves('flower', { sway: '0.05 * uv.y', glow: 0.1, small });
  const thin = light ? (list) => list.filter((_, i) => i % 5 < 3) : (list) => list; // a phone draws 3 of 5 small plants
  const put = (geo, mat, list, place, tints, opt) => copies(scene, geo, mat, list, place, tints, { wide: light ? 20 : 15, shadow: false, ...opt });
  // things with one material: the shape up to 14 m on a phone, or 18 m, and one for further away, which also throws the shadow.
  // most: m, a phone does not draw it further away than this
  const shrub = (mat, list, place, tints, near, far, { shadow = true, most: end = Infinity, ...more } = {}) => field.add({
    list, place, mats: [mat], tints, steps: [[light ? 14 : 18, [near]], [light ? end : Infinity, [far]]], shade: shadow ? [far] : null, ...more,
  });

  // mangroves: roots that stand in an arch, and roots that breathe above the mud
  wood(field, TREES.mangrove, [trunk, ash], PLANTS.mangrove, { ...reach, sink: -0.9, tints: ['#d9cf8a', '#e6da96', '#c2bd74'] });
  const bow = new THREE.CubicBezierCurve3(V(0, 1.9, 0), V(0.55, 1.75, 0.05), V(1.0, 1.0, -0.05), V(1.35, -0.7, 0.05));
  const arches = (parts, sides) => several(new THREE.TubeGeometry(bow, parts, 0.055, sides), 9, (o, k) => {
    o.position.y = 0.07 * ((k * 5) % 7) - 0.1; o.rotation.y = k * 0.7 + ((k * 3) % 4) * 0.12; o.scale.set(0.65 + ((k * 3) % 5) * 0.14, 0.8 + ((k * 7) % 4) * 0.14, 1);
  });
  const foot = (o, [x, h, z], i) => { o.position.set(x, h, z); o.rotation.set(0, i, 0); };
  shrub(root, PLANTS.mangrove, foot, ['#a89a88', '#8f8270'], light ? arches(6, 4) : arches(12, 6), arches(4, 3), { tall: 0.8, round: 2.2 });
  const spike = new THREE.CylinderGeometry(0.008, 0.026, 0.42, light ? 3 : 5, 1, true);
  put(spike, root, thin(PLANTS.spikes), (o, [x, h, z, q]) => {
    o.position.set(x, h + 0.14, z); o.rotation.set((q - 0.5) * 0.4, q * 9, 0.1); o.scale.setScalar(0.6 + q * 0.8);
  }, ['#9a8b78'], { most: light ? 40 : 80 });

  // rainforest: tall trees with walls of root, bushes, palms and ferns
  wood(field, TREES.jungle, [trunk, oak], PLANTS.jungle, { ...reach, tints: ['#dcd68c', '#efe29a', '#c6c878', '#e4dca0'], size: [0.8, 0.45] });
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 3.2); s.quadraticCurveTo(0.25, 0.8, 1.7, -0.3); s.lineTo(0, -0.4);
  const walls = (opt) => several(new THREE.ExtrudeGeometry(s, opt).translate(0.18, 0, -opt.depth / 2), 5, (o, k) => {
    o.rotation.y = k * 1.257 + ((k * 3) % 4) * 0.15; o.scale.setScalar(0.7 + ((k * 3) % 4) * 0.12);
  });
  const wall = walls({ depth: 0.05, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1, curveSegments: light ? 4 : 8 });
  const by = (o, [x, h, z, q]) => { o.position.set(x, h - 0.1, z); o.scale.setScalar(0.8 + q * 0.4); };
  shrub(root, PLANTS.jungle, by, ['#b0a595', '#9a8f80'], wall, walls({ depth: 0.16, bevelEnabled: false, curveSegments: 3 }), { tall: 1.5, round: 3, most: 55 });
  const hedge = (n, size) => bush(n, 1.15, 1.2, size, 22), sit = (o, [x, h, z, q]) => { o.position.set(x, h - 0.1, z); o.scale.setScalar(0.7 + q * 0.9); };
  shrub(ash, thin(PLANTS.bush), sit, ['#dcd487', '#bfc06c', '#ecdf98'], light ? hedge(30, 1.15) : hedge(46, 0.95), light ? hedge(20, 1.4) : hedge(30, 1.15),
    { shadow: !light, tall: 0.8, round: 3 });
  const leaf = (parts) => fronds(9, 1.35, 0.42, 31, { parts }), fan = (parts) => fronds(8, 1.7, 0.75, 35, { lift: 1.3, parts }), crown = (parts) => fronds(13, 2.7, 0.95, 33, { lift: 1.25, parts });
  const low = (o, [x, h, z, q]) => { o.position.set(x, h - 0.04, z); o.scale.setScalar((0.55 + q * 0.7) * Math.min(1.1, 0.5 + trailDist(x, z) * 0.09)); };
  shrub(fern, thin(PLANTS.fern), low, ['#d8e6b0', '#c2d890', '#e6eec0'], leaf(light ? 3 : 5), leaf(2), { shadow: !light, tall: 0.5, round: 2, most: 60 });
  const stem = (sides, parts) => new THREE.CylinderGeometry(0.075, 0.12, 3, sides, parts, true);
  shrub(root, PLANTS.palm, (o, [x, h, z]) => { o.position.set(x, h + 1.4, z); }, ['#a59a86'], stem(light ? 6 : 10, light ? 1 : 4), stem(5, 1), { tall: 1.4, round: 2 });
  shrub(palm, PLANTS.palm, (o, [x, h, z, q]) => { o.position.set(x, h + 2.85, z); o.scale.setScalar(0.8 + q * 0.4); }, ['#d6e4ae', '#c2d696'], crown(5), crown(3), { tall: 2.6, round: 3.5 });
  shrub(palm, thin(PLANTS.fan), (o, [x, h, z, q]) => { o.position.set(x, h - 0.1, z); o.scale.setScalar(0.6 + q * 0.7); }, ['#d6e4ae', '#b4cc88'],
    fan(light ? 3 : 5), fan(3), { shadow: !light, tall: 0.7, round: 2.6 });

  // grass: short by the trail, and very tall in the terai
  const rise = ([x, , z]) => Math.min(1.25, 0.5 + (trailDist(x, z) - 4.7) * 0.14);
  const inGrass = (o, p) => { o.position.set(p[0], p[1] - 0.12, p[2]); o.scale.setScalar((0.6 + p[3] * 0.6) * rise(p)); };
  put(tuft(4, 1.5, 2.3), tall, thin(PLANTS.tall), inGrass, ['#fff2cc', '#eef0c0', '#fff6de', '#d9e2ac']);
  const lawn = tuft(3, 0.6, 0.36), blade = (o, [x, h, z, q]) => { o.position.set(x, h - 0.04, z); o.scale.set(0.75 + q * 0.6, 0.4 + q * q, 0.75 + q * 0.6); };
  const GRASS = [
    [green, ['#ece49a', '#d4d084', '#f4ebae']], [green, ['#dcd98a', '#c6c878', '#eee6a2']], [dry, ['#fff0c4', '#f0eec0', '#fff8e0']], [green, ['#e6e6a0', '#d0d88c']], [dry, ['#f4ead4', '#fff8ea']],
  ];
  GRASS.forEach(([mat, tints], k) => put(lawn, mat, thin(PLANTS.grass[k]), blade, tints, { most }));
  const petal = cards(2, 5, (i) => ({ p: V(0, 0.28, 0), rot: new THREE.Euler(0, i * 1.6, 0), out: V(0, 1, 0), size: 0.55, up: 0.56, shade: 0.95 }));
  put(petal, flower, PLANTS.flower, (o, [x, h, z, q]) => { o.position.set(x, h - 0.03, z); o.scale.setScalar(0.6 + q * 0.6); }, ['#ffffff', '#fff2c0', '#ffe0ec'], { most });
  wood(field, TREES.sal, [trunk, ash], PLANTS.sal, { ...reach, tints: ['#d2d08a', '#bcc67c', '#dcd69a'], size: [0.75, 0.35] });

  // snow forest: spruces under snow, and birches that still have some gold leaves
  wood(field, TREES.spruce, [trunk, pine], PLANTS.spruce, { ...reach, tints: ['#8fae94', '#9dbaa0', '#7f9f8a'], size: [0.7, 0.5] });
  wood(field, TREES.birch, [white, aspen], PLANTS.birch, { ...reach, tints: ['#f0d8a8', '#e8c890', '#f6e6c4'], size: [0.75, 0.35] });

  // rocks with moss, and trunks that fell
  const stone = see(new THREE.MeshStandardMaterial({
    map: picture('ground-rock', { repeat: [1, 1] }), normalMap: picture('ground-rock-n', { colour: false, repeat: [1, 1] }), roughness: 0.92,
  }), { box: 0.55, snow: 1 });
  const lie = (o, [x, h, z, q], i) => { o.position.set(x, h + 0.05, z); o.scale.set(0.8 + (i % 3) * 0.3, 0.5 + q * 0.4, 0.8 + (i % 2) * 0.25); };
  [1, 2.3, 4.1].forEach((seed, v) => {
    const [full, half, few, least] = (light ? [4, 2, 1, 0] : [9, 4, 2, 1]).map((n) => [rock(seed, n, vnoise)]);
    field.add({
      list: PLANTS.rock.filter((_, i) => i % 3 === v), place: lie, mats: [stone], tints: ['#ffffff', '#d8d2c8', '#efe8dc'],
      steps: [[light ? 10 : 14, full], [light ? 24 : 34, half], [light ? 45 : 70, few], [Infinity, least]], shade: light ? few : half, round: 2,
    });
  });
  put(rock(3, light ? 1 : 2, vnoise), stone, PLANTS.pebble, (o, [x, h, z, q]) => {
    o.position.set(x, h, z); o.scale.set(0.12 + q * 0.16, 0.08 + q * 0.1, 0.12 + q * 0.12);
  }, ['#e6e0d4', '#cfc8bc'], { most: light ? 40 : 80 });
  const log = (sides, parts) => new THREE.CylinderGeometry(0.24, 0.34, 5, sides, parts);
  shrub(root, PLANTS.log, (o, [x, h, z, q], i) => { o.position.set(x, h + 0.16, z); o.rotation.set(Math.PI / 2, 0, i * 1.7); o.scale.setScalar(0.7 + q * 0.5); }, ['#b8ac9a', '#94a07c'],
    log(light ? 9 : 14, light ? 2 : 6), log(7, 1), { round: 3.4 });
  return field;
}

// light: true on a phone. The world has the same places on every screen, and a phone draws fewer of the small things
export async function makeWorld(world, light, rest) {
  const { scene, sun, fill } = world;
  haze(SUN);
  world.sky('#7fb4e0', '#a9c4c0', '#6e6640', { sun: SUN.toArray() });
  world.shadows(light ? 24 : 30, light ? 2048 : 4096);
  const sky = makeSky(world, SUN);
  await rest();
  const ground = await makeGround(scene, {
    x: [-130, 130], z: [-70, 70], cells: [400, 216], layers: ['ground-grass', 'ground-litter', 'ground-snow', 'ground-cracks', 'ground-rock'],
    mean: [[92, 104, 46], [112, 86, 60], [232, 239, 247], [150, 116, 78], [108, 108, 88]], size: light ? 512 : 1024, at: floor, height: L.height, rest, sharp: light ? 0.7 : 1.4,
  });
  const water = makeWater(scene, { x: [-130, 130], z: [-70, 70], cells: [260, 140], height: L.height, most: 0.46 });
  await rest();
  const field = plant(world, light), groups = scene.children.filter((n) => n.userData.most < Infinity);
  await rest();
  const rain = makeFall(scene, 4600, 'rain'), snow = makeFall(scene, 2600, 'snow'), dust = makeFall(scene, 420, 'dust');
  scene.fog = new THREE.FogExp2('#a9c4c0', 0.008);
  fill.color.set('#eef0e2'); fill.groundColor.set('#6e6640');

  // the weather goes slowly from one kind to the next
  const now = { sun: 3, fogD: 0.008, cloud: 0.1, rain: 0, snow: 0, sunC: col('#fff2dc'), fog: col('#a9c4c0') }, c = new THREE.Color(), hero = new THREE.Vector3();
  return {
    // at: [x, y, z] of the hero. jump: true = the weather is there at once
    show(dt, at, zone, kind, level, jump) {
      const want = MOOD[zone][kind], k = jump ? 1 : 1 - Math.exp(-dt * 0.9), { camera } = world;
      for (const f of ['sun', 'fogD', 'cloud', 'rain', 'snow']) now[f] += ((want[f] || 0) - now[f]) * k;
      now.sunC.lerp(c.set(want.sunC), k); now.fog.lerp(c.set(want.fog), k);
      time.value += dt;
      field.look(camera, hero.set(...at));
      for (const g of groups) g.visible = g.boundingSphere.distanceToPoint(camera.position) < g.userData.most;
      ground.look(camera); ground.wet.value = now.rain;
      water.position.y = ground.water.value = surface.value = level + 0.02 * Math.sin(time.value * 0.7);
      sun.intensity = now.sun; sun.color.copy(now.sunC);
      fill.intensity = 1.15 + now.cloud * 0.8;
      scene.environmentIntensity = 0.36 - now.cloud * 0.08;
      scene.fog.color.copy(now.fog); scene.fog.density = now.fogD;
      sky(camera, now.fog, now.cloud);
      rain(camera, now.rain); snow(camera, now.snow); dust(camera, (1 - now.cloud) * (1 - Math.min(1, now.snow * 8)));
      world.shadeAt(...at);
      lookAt(hero, camera);
    },
  };
}
