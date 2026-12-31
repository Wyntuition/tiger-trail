// Things to hold on to and swing from: a lamp, a rope, a vine, the hook of a crane. A body (body.js) that jumps at the end of
// one holds on to it and swings with it, and a press lets it fly. Rules only, no pictures.
//
//   st.ropes = map.find('T').map(({ x, r }) => newSwing(x, r * map.tile, 96)); st.hang = -1;       // in start(): where it hangs, and how long
//   // each step, in rules():
//   st.ropes.forEach((o, i) => swing(o, { held: st.hang === i, dir }));
//   if (st.hang >= 0) {
//     const o = st.ropes[st.hang];
//     carry(o, st.hero);
//     if (hand.hit) { const good = fling(o, st.hero, feel, dir); st.hang = -1; }                       // good: 0..1, how well the moment was
//   } else {
//     did = move(st.hero, map, feel, ...);
//     const i = reach(st.ropes, st.hero);
//     if (i >= 0) { take(st.ropes[i], st.hero); st.hang = i; }
//   }
// In course() (way.js) say  swings: map.find('T').map(...)  and the level check and the bots use them too.
// feel.fling (1.25): how much faster than its swing the body flies on. Lengths are px, times are steps.
import { leap } from './body.js';

export const HANG = 24; // from the end of the rope down to the feet
const NEAR = 36, AGAIN = 26, LEAST = 0.62, MOST = 1.12; // how near is a catch; steps until the same one can be taken again; the smallest and the largest swing, in radians
const pull = (o) => 0.56 + o.long * 0.0036; // a long rope swings slower, but not as slow as a real one

//   a = its angle (0 = it hangs down, more = to the right), w = how fast that changes, free = steps until it can be taken again
export const newSwing = (x, y, long = 100, a = 0) => ({ x, y, long, a, w: 0, free: 0 });
export const end = (o, a = o.a) => [o.x + Math.sin(a) * o.long, o.y + Math.cos(a) * o.long];

// one step. dir: the hero pushes with its legs. tilt: the angle where it hangs still, for a ship or a train that leans. shake: a small push from outside
export function swing(o, { held = false, dir = 0, tilt = 0, shake = 0 } = {}) {
  const g = pull(o) / o.long;
  if (o.free > 0) o.free--;
  o.w -= g * Math.sin(o.a - tilt);
  if (held) {
    if (dir * o.w > 0) o.w += dir * 0.0011;
    if (o.w * o.w / 2 + g * (1 - Math.cos(o.a)) > g * (1 - Math.cos(MOST))) o.w *= 0.985;
  } else o.w = (o.w + shake) * 0.994;
  o.a = Math.max(-1.35, Math.min(1.35, o.a + o.w));
}

// Is the end of one near enough to hold on to? Its number, or -1
export function reach(list, b) {
  return list.findIndex((o) => { const [x, y] = end(o); return !o.free && Math.abs(x - b.x) < NEAR && Math.hypot(x - b.x, y + 10 - (b.y - b.h)) < NEAR; });
}
// the speed of the body goes into the swing, and there is always enough of it to fly from
export function take(o, b) {
  const to = Math.sign(b.vx) || b.face, w = (b.vx * Math.cos(o.a) - b.vy * Math.sin(o.a)) / o.long, least = Math.sqrt(2 * pull(o) / o.long * (1 - Math.cos(LEAST)));
  o.w = to * Math.max(least, Math.min(least * 1.5, Math.abs(w)));
  Object.assign(b, { vx: 0, vy: 0, floor: 0, air: 99, side: 0, want: 0, near: 99 });
}
export function carry(o, b) {
  const [x, y] = end(o);
  b.x = x; b.y = y + HANG; b.vx = o.w * o.long * Math.cos(o.a); b.vy = -o.w * o.long * Math.sin(o.a);
  if (Math.abs(o.w) > 0.01) b.face = Math.sign(o.w);
}
// It lets go and flies to the side that the player presses, or on with the swing: always up, and never slower than it runs.
// Returns how well: 1 = far out, on the way to that side
export function fling(o, b, feel, dir = 0) {
  const side = Math.sign(dir) || Math.sign(b.vx) || b.face, fast = Math.max(0, side * b.vx), good = Math.max(0, Math.min(1, side * o.a / 0.55));
  o.free = AGAIN; o.w *= 0.4;
  leap(b, feel, feel.high * (0.35 + 0.5 * good), false);
  b.vx = side * Math.min(feel.run * 1.9, Math.max(feel.run, fast * (feel.fling || 1.25)));
  b.face = side; b.lock = 12 + Math.round(10 * good);
  return good;
}
// The same for the level check, which has no time to swing: the body b flies on to that side from a good moment
export function launch(o, b, feel, side) {
  const [x, y] = end(o, side * 0.45);
  Object.assign(b, { x, y: y + HANG, vx: side * feel.run, floor: 0, air: 99, side: 0, want: 0, near: 99 });
  fling({ ...o, a: side * 0.45 }, b, feel, side);
}
export const SWINGS = 34; // steps that a good player holds on
