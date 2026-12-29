// A body that walks on land: an animal, a person. Rules only, with plain numbers: it can live in the state of a scene, and a
// test gives the same walk each time. From Tiger Trail.
//
// It turns at a limited rate, slows down for a sharp turn, speeds up and stops smoothly, and only goes forward. So the
// legs of a figure look right when they follow the way that the body really goes (`speed` and `turn`).
//
//   st.cat = newWalker(x, z, heading, land)                     // in start(). heading: like rotation.y, 0 = to +x
//   walk(st.cat, land, heading, 2.3)                            // one step to this heading, at 2.3 m a second
//   if (seek(st.cat, land, x, z, 2.3, { stop: true })) ...      // one step to a place; true when it is there. It walks round
//                                                               // what is in its way
//   moves: (st) => [[st.cat, 'x', 'y', 'z', 'heading']]         // for an even picture (run.js)
//   land = { height: (x, z) => 1.2,        how high the ground is under a foot
//            slope: (x, z) => 1.1,         may be left out: the same without steps and stones, for how steep it is
//            water: () => 0.3,             may be left out: where the ground is `deep` m lower, the body swims
//            push: (p) => {},              may be left out: moves p (x, z) out of a tree or a rock
//            free: (x, z) => true }        may be left out: false = nobody can go there
import { FPS } from '../core.js';

const DT = 1 / FPS;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate) => 1 - Math.exp(-rate * DT);
// the short way from one angle to another. The angles themselves are never cut at a half turn, so a picture between two steps is right
export const turnTo = (from, to) => { const d = (to - from) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };
// how it moves. turn: rad a second. start, stop: how fast it gets to its speed. deep: m of water. paddle: how fast it swims, in parts of its walk
const FEEL = { turn: 2, start: 1.7, stop: 3.2, settle: 9, deep: 0.42, float: 0.62, paddle: 0.6 };

export function newWalker(x, z, heading = 0, land = null) {
  return { x, y: land ? land.height(x, z) : 0, z, heading, speed: 0, turn: 0, slope: 0, swim: false, goal: null };
}

export function walk(b, land, heading, speed, opt = {}) {
  const f = { ...FEEL, ...opt }, off = turnTo(b.heading, heading);
  b.turn += (clamp(off * 2.8, -f.turn, f.turn) - b.turn) * ease(5);
  b.heading += b.turn * DT;
  const straight = Math.max(0, Math.cos(Math.min(Math.PI, Math.abs(off) * 1.3)));
  const want = speed * (0.15 + 0.85 * straight) * (b.swim ? f.paddle : 1);
  b.speed += (want - b.speed) * ease(want > b.speed ? f.start : f.stop);
  if (b.speed < 0.004) b.speed = 0;
  const ax = Math.cos(b.heading), az = -Math.sin(b.heading);
  if (b.speed > 0) {
    const x = b.x + ax * b.speed * DT, z = b.z + az * b.speed * DT;
    if (!land.free || land.free(x, z)) { b.x = x; b.z = z; } else b.speed *= 0.5;
    if (land.push) land.push(b);
  }
  const ground = land.height(b.x, b.z), water = land.water ? land.water() : -Infinity;
  b.swim = ground < water - f.deep;
  b.y += ((b.swim ? water - f.float : ground) - b.y) * ease(f.settle);
  // how steep it is under the body, from its back to its front
  const hill = land.slope || land.height;
  b.slope = b.swim ? 0 : Math.atan2(hill(b.x + ax * 0.8, b.z + az * 0.8) - hill(b.x - ax * 0.8, b.z - az * 0.8), 1.6);
}

// near: so close is there    stop: it stops there, or it runs through
export function seek(b, land, x, z, speed, { stop = false, near = 0.14, ...opt } = {}) {
  const dx = x - b.x, dz = z - b.z, far = Math.hypot(dx, dz), there = far < near;
  // no way forward for a second: something is in the way. Walk round it, first on one side, then on the other
  if (!b.goal || b.goal.x !== x || b.goal.z !== z) b.goal = { x, z, best: far, still: 0, round: 0, side: 1 };
  const g = b.goal;
  if (far < g.best - 0.15) { g.best = far; g.still = 0; } else g.still += DT;
  if (g.still > 1.2 && !there && g.round <= 0) { g.round = 1.6; g.side = -g.side; g.still = -1.2; }
  g.round -= DT;
  const to = there ? b.heading : Math.atan2(-dz, dx) + (g.round > 0 ? 1.15 * g.side : 0);
  walk(b, land, to, there ? 0 : stop ? Math.min(speed, far * 1.5 + 0.1) : speed, opt);
  return there;
}
