// The picture of the trail: it puts the world, the stones and the tigers in the scene once (build), and then moves them to
// match the state (pose). No rules here. On the home screen the camera flies along the trail, through all four climates.
import * as core from '../platform/core.js';
import { THREE } from '../platform/3d/view3d.js';
import { show as place } from '../platform/3d/follow.js';
import { hand } from '../platform/hand.js';
import { sound } from '../platform/sound.js';
import { aside } from '../platform/hud.js';
import { pictures } from '../world/pictures.js';
import { WATER } from './climate.js';
import { height, pathZ, zoneAt } from './land.js';
import { makeMarks, makeSign, makeTrail } from './stones.js';
import { makeTiger } from './tiger.js';
import { makeWorld } from './world.js';
import * as sounds from './sound.js';
import * as R from './rules.js';
import * as W from './walks.js';

const LIFT = 0.07; // of the height of the screen: the tiger stands so much higher than the middle, above the cards
const SIZE = 0.82, BIG = { amur: 1.08, sumatran: 0.92 }, SEEN = 70; // m: a wild tiger further away is not drawn
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const hidden = [false, false, false]; // a tiger that is in the way of the camera is not drawn, and neither is its name

function add(scene, kind, seed, hair, size) {
  const t = makeTiger(kind, seed, hair);
  if (size) t.scale.setScalar(size);
  t.userData.was = null;
  scene.add(t);
  return t;
}
export async function build(w) {
  const { scene, camera, data } = w, light = core.isTouch(), rest = () => new Promise((r) => { setTimeout(r); });
  Object.assign(w, { fov: 46, side: 27.5, most: 56, shift: [0, LIFT], light: 0.72, pixels: light ? 1e6 : 2.2e6 });
  Object.assign(camera, { near: 0.3, far: 900 });
  data.land = await makeWorld(w, light, rest);
  makeTrail(scene, light);
  data.sign = makeSign(scene);
  data.marks = makeMarks(scene);
  await rest();
  data.tigers = W.CAST.map(({ kind, seed }, i) => add(scene, kind, seed, light ? 7 : i ? 14 : 20, SIZE * (BIG[kind] || 1)));
  data.tigers[0].userData.st.onStep = (_, v) => { if (!core.isPaused()) sound.play('step', v); };
  await rest();
  data.wild = W.WILD.map(({ kind, seed }) => add(scene, kind, seed, light ? 5 : 12));
  const ring = new THREE.RingGeometry(0.72, 0.86, 48).rotateX(-Math.PI / 2);
  data.rings = W.CAST.map(({ css }) => {
    const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: css, transparent: true, opacity: 0.75, depthWrite: false }));
    m.renderOrder = 2;
    scene.add(m);
    return m;
  });
  await pictures();
}

// its legs go as fast as it really moves
function walk(t, b, dt, look) {
  const at = t.position, { was } = t.userData, far = was ? Math.hypot(b.x - was[0], b.z - was[1]) : 0;
  at.set(b.x, b.y, b.z);
  t.rotation.y = b.heading;
  t.userData.was = [b.x, b.z];
  t.userData.update(dt, dt > 0 ? Math.min(b.speed, far / dt + 0.001) : 0, b.turn, b.swim, clamp(b.slope, -0.45, 0.45), { sniff: b.sniff, look });
}
// is this tiger between the camera and yours?
const mine = new THREE.Vector3(), way = new THREE.Vector3();
function blocks(camera, me, at) {
  mine.copy(me).sub(camera.position); way.copy(at).sub(camera.position);
  const k = way.dot(mine) / mine.lengthSq();
  return k > 0 && k < 0.95 && way.addScaledVector(mine, -k).length() < 1.5;
}

/* ---------- the home screen ---------- */
const eye = new THREE.Vector3(), aim = new THREE.Vector3();
let touring = false;
// a page of the game's own can lie on top of the home screen, or of the game
function onTour() {
  const { screen = '' } = document.body.dataset;
  if (['home', 'best', 'intro'].includes(screen)) touring = true; else if (screen === '' || screen === 'pause') touring = false;
  return touring;
}
function tour(w, dt) {
  const { data, camera } = w, t = data.tour ??= { t: 0, zone: -1, wild: W.newWild(), rest: 0, aim: new THREE.Vector3(), new: true };
  t.t += dt; t.rest += dt;
  const x = -100 + ((t.t * 2.4 + 25) % 200), zone = zoneAt(x + 8), k = ease(1.2, dt);
  W.flood(WATER[zone].travel);
  for (; t.rest >= 1 / core.FPS; t.rest -= 1 / core.FPS) W.roam(t.wild, null);
  aim.set(x + 12, 2.2, pathZ(x + 12)); eye.set(x, Math.max(3.2, height(x, pathZ(x) + 3) + 2.6), pathZ(x) + 2.5);
  if (t.new || camera.position.distanceTo(eye) > 30) { camera.position.copy(eye); t.aim.copy(aim); }
  camera.position.lerp(eye, k); t.aim.lerp(aim, k);
  camera.lookAt(t.aim);
  camera.updateMatrixWorld();
  data.land.show(dt, t.aim.toArray(), zone, 'travel', WATER[zone].travel, t.new);
  t.new = false;
  return t.wild;
}

export function pose(w, st) {
  const { camera, data, dt } = w, away = onTour(), { g, cam, sky, tigers } = st, [me] = tigers, time = st.t / core.FPS, tracks = st.phase === 'track' && !st.over;
  if (away) data.back = true;
  const wild = away ? tour(w, dt) : st.wild;
  if (!away) {
    if (data.tour) data.tour.new = true;
    const far = cam.far * (core.VH > core.VW ? 1.3 : 1); // an upright phone sees less from left to right
    const [left, up] = aside();
    w.shift = [left, Math.max(LIFT, up)];
    place(camera, { ...cam, far }, (x, z) => Math.max(height(x, z), st.water) + 0.8);
    camera.updateMatrixWorld();
    hand.hero = w.spot([me.x, me.y + 0.8, me.z]);
    data.land.show(dt, [me.x, me.y + 0.6, me.z], sky.zone, sky.kind, st.water, data.back !== false || data.run !== g);
    data.back = false; data.run = g;
  }
  const sharp = w.renderer.domElement.height / 2 / Math.tan(camera.fov * Math.PI / 360); // pixels of one metre that is one metre away
  const heard = `${sky.zone} ${sky.kind}`;
  if (data.heard !== heard) { data.heard = heard; sounds.hear(sky.zone, sky.kind); }
  sounds.update(dt);

  tigers.forEach((b, i) => {
    const t = data.tigers[i], ring = data.rings[i];
    walk(t, b, dt);
    const near = camera.position.distanceTo(t.position);
    hidden[i] = i > 0 && !away && (near < (tracks ? 5.5 : 4) || (tracks && blocks(camera, data.tigers[0].position, t.position)));
    t.visible = !hidden[i];
    ring.visible = i > 0 && !hidden[i] && !b.swim && !away;
    ring.position.set(b.x, b.y + 0.04, b.z);
    t.userData.detail(sharp / near);
  });
  wild.forEach((b, i) => {
    const t = data.wild[i];
    walk(t, b, dt, b.look ?? undefined);
    const near = camera.position.distanceTo(t.position);
    t.visible = near < SEEN;
    t.userData.detail(sharp / near);
  });
  const choosing = st.phase === 'choose' && !st.over && !away, strong = tracks ? 0.95 : choosing ? 0.4 : 0;
  // a sign that stands before the camera must not hide the board while you choose
  const { goal } = st, close = choosing && goal && Math.hypot(goal.x - camera.position.x, goal.z - camera.position.z) < 9;
  data.sign(close ? null : goal, [me.x, me.y, me.z], time, st.water, away ? 0 : strong);
  data.marks(choosing ? g.players[0].hand.map((c) => ({ tile: R.target(g, g.players[0], c), colour: c.c })) : [], time);
}
