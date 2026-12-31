// Effects that make a hit or a catch feel real: sparks, shake, a flash, a buzz. Looks only: the rules call them, and
// they never change the state, so a test run is the same with and without them.
//   burst([x, y], { colour, n, push, up, size, life })   2D, in the scene's own px. The scene draws them: drawBursts(g)
//   burst([x, y, z], { ... })                      3D, in the world's units. The 3D view draws them by itself
//   burst('.me', { ... })                          page: at this element. The page view draws them by itself
//   shake(1)     1 = a bump, 3 = a crash
//   flash('#fff', 0.5)                             the whole screen, for a moment
//   buzz(40)                                       the phone (not on iPhone: Safari cannot do it)
import * as core from './core.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = core.rng(7); // its own random numbers, so that test pictures are the same each time

/* ---------- sparks ---------- */
const queue = [];
const bits = []; // the 2D ones
export function burst(at, opt = {}) {
  if (queue.length < 60) queue.push({ at, colour: '#ffd257', n: 14, push: 1, up: 0, size: 1, life: 1, ...opt });
}
// the 3D view takes the new ones here
export const take = () => queue.splice(0).slice(-14);

function sparks2d() {
  for (const b of take()) {
    if (b.at.length > 2) continue;
    for (let i = 0; i < (calm ? b.n / 3 : b.n) && bits.length < 400; i++) {
      const a = rand() * 6.283, v = (0.3 + rand() * 0.7) * 330 * b.push;
      bits.push({ x: b.at[0], y: b.at[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - b.up * 330, life: (0.35 + rand() * 0.45) * b.life, r: (2 + rand() * 4) * b.size, colour: b.colour });
    }
  }
}
// Draw the sparks in the world, with the scene's own camera already set on g.
export function drawBursts(g) {
  sparks2d();
  g.save();
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.life -= core.dt;
    if (b.life <= 0) { bits.splice(i, 1); continue; }
    b.x += b.vx * core.dt; b.y += b.vy * core.dt;
    b.vx *= 1 - 2.2 * core.dt; b.vy = b.vy * (1 - 2.2 * core.dt) + 620 * core.dt;
    g.globalAlpha = Math.min(1, b.life * 4); g.fillStyle = b.colour;
    g.beginPath(); g.arc(b.x, b.y, b.r * Math.min(1, b.life * 3), 0, 7); g.fill();
  }
  g.restore();
}
export function clear() { queue.length = 0; bits.length = 0; hit = 0; }

/* ---------- shake ---------- */
let hit = 0;
export function shake(v = 1) { if (!calm) hit = Math.max(hit, v); }
// how far the picture is moved now: [x, y] in -1..1 times the force. kit.js and the 3D view use it once in each frame.
export function jolt() {
  if (hit < 0.02) { hit = 0; return [0, 0]; }
  const at = [(rand() * 2 - 1) * hit, (rand() * 2 - 1) * hit];
  hit *= Math.exp(-8 * core.dt);
  return at;
}

/* ---------- flash and buzz ---------- */
let sheet = null;
export function flash(colour = '#fff', strength = 0.5) {
  if (calm || core.isManual()) return;
  if (!sheet) { sheet = document.createElement('div'); sheet.id = 'flash'; core.cv.parentElement.append(sheet); }
  sheet.style.background = colour;
  sheet.animate([{ opacity: strength }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
}
export function buzz(pattern = 40) {
  if (!core.isManual() && core.store.get('buzz', true) && navigator.vibrate) try { navigator.vibrate(pattern); } catch (_) { /* not allowed */ }
}
