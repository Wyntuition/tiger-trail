// How the tigers walk between two cards: along the trail, to a sign and back, and the wild ones round their home.
// Rules only, with plain numbers. A job is what a tiger does now: { kind: 'walk' | 'sign' | 'home' | 'read', ... } or null.
import { FPS } from '../platform/core.js';
import { newWalker, seek, turnTo, walk } from '../platform/3d/walker.js';
import { N, SPOTS, groundAt, height, pathZ, pushOut } from './land.js';

const DT = 1 / FPS, QUICK = { start: 2.4, turn: 2.4 }; // how soon a tiger gets to its speed, and how fast it turns
export const WALK = 1.6, TROT = 3, RUN = 4.5, FAST = 6; // m a second
export const CAST = [
  { name: 'You', kind: 'bengal', css: '#ffc94a', lane: 0, seed: 11 },
  { name: 'Asha', kind: 'sumatran', css: '#ff7d6b', lane: 1.25, seed: 5, style: 0.75 },
  { name: 'Kofi', kind: 'amur', css: '#7cc4ff', lane: -1.25, seed: 9, style: 0.25 },
];
export const WILD = [
  { kind: 'bengal', seed: 3, x: -92, side: 1 }, { kind: 'malayan', seed: 6, x: -32, side: -1 }, { kind: 'bengal', seed: 7, x: 24, side: 1 }, { kind: 'amur', seed: 13, x: 86, side: -1 },
];

// what a tiger walks on. The water changes with the weather: call flood(level) at the start of each step
let level = 0;
export const flood = (v) => { level = v; };
const land = { height: groundAt, slope: height, water: () => level, push: pushOut, free: (x, z) => Math.abs(x) < 117 && Math.abs(z) < 56 && height(x, z) < 8 };

// the place of a tiger on a space: each one has its own lane
export function spotOf(i, k) {
  const s = SPOTS[k], { lane } = CAST[i], wide = k === N - 1 && i ? 1.1 : 1;
  return [s.x + s.nx * lane * wide, s.z + s.nz * lane * wide];
}
export const newTiger = (i) => ({ ...newWalker(...spotOf(i, 0), SPOTS[0].dir, land), job: null, sniff: false, points: 0 });
export const newWild = () => WILD.map((w, i) => ({ ...newWalker(w.x + 5, pathZ(w.x) + w.side * 10, i, land), a: 0, pause: 6 + i * 3, rest: 0, met: false, look: null }));

export const stand = (b) => walk(b, land, b.heading, 0);
export const go = (b, heading, speed) => walk(b, land, heading, speed, QUICK);
export const run = (b, x, z, speed = TROT) => seek(b, land, x, z, speed, { stop: true, ...QUICK });
export const farFrom = (b, x, z) => Math.hypot(x - b.x, z - b.z);

export function walkJob(b, i, { from, to, special }) {
  const onWay = b.job && b.job.kind === 'walk'; // still on its way from the last card: it just goes further
  b.job = { kind: 'walk', k: onWay ? b.job.k : Math.min(from + 1, to), to, special, wait: onWay ? 0 : i * 0.35, t: 0 };
}
// A tiger that is still on its way along the trail looks for the sign after that
export function signJob(b, at, points) {
  const job = { kind: 'sign', x: at.x, z: at.z, points, wait: 0, t: 0 };
  if (b.job && b.job.kind === 'walk') b.job.then = job; else b.job = job;
}
// so near the end of its card that you can already choose
export const nearEnd = (b, i) => b.job.k >= b.job.to && farFrom(b, ...spotOf(i, b.job.to)) < 2;
export function homeJob(b) { b.job = { kind: 'home', t: 0 }; }

// One step of a tiger's job. tile: its space now. It says 'there' when it comes to the end of a card, 'sign' when it finds one
export function work(b, i, tile) {
  const j = b.job;
  j.t += DT;
  if (j.kind === 'walk') {
    if (j.t < j.wait) { stand(b); return ''; }
    const last = j.k >= j.to, [x, z] = spotOf(i, j.k), d = farFrom(b, x, z), left = (j.to - j.k) * 3.9 + d;
    const there = seek(b, land, x, z, left > 12 ? FAST : left > 5 ? RUN : TROT, { stop: last, ...QUICK });
    if (last && (there || j.t > 40)) return 'there';
    if (!last && d < 1.5) j.k++;
  } else if (j.kind === 'sign') {
    if (j.wait > 0) {
      stand(b);
      j.wait -= DT;
      if (j.wait <= 0) { b.sniff = false; homeJob(b); }
      return '';
    }
    run(b, j.x, j.z);
    if (farFrom(b, j.x, j.z) < 1.2 || j.t > 14) { j.wait = 1.4; b.sniff = true; return 'sign'; }
  } else if (j.kind === 'home') {
    const [x, z] = spotOf(i, tile);
    if (run(b, x, z, farFrom(b, x, z) > 7 ? RUN : TROT) || j.t > 22) b.job = null;
  } else stand(b);
  return '';
}

// Wild tigers follow a point on a loop, and stop now and then to look round, or at you. met(i): you are near for the first time
export function roam(list, me, met = () => {}) {
  list.forEach((w, i) => {
    const x = WILD[i].x + Math.cos(w.a) * 6, z = pathZ(WILD[i].x) + WILD[i].side * 10 + Math.sin(w.a) * 3;
    if (farFrom(w, x, z) < 2.2) w.a += DT * 0.3;
    w.pause -= DT;
    if (w.pause <= 0) { w.rest = 3 + (i % 3); w.pause = 11 + i * 2.3; }
    w.look = null;
    if (me && farFrom(w, me.x, me.z) < 7) {
      w.rest = Math.max(w.rest, 0.5);
      w.look = Math.max(-0.9, Math.min(0.9, turnTo(w.heading, Math.atan2(-(me.z - w.z), me.x - w.x))));
      if (!w.met) { w.met = true; met(i); }
    }
    if (w.rest > 0) { w.rest -= DT; stand(w); } else seek(w, land, x, z, 1.35, { turn: 0.8 });
  });
}
