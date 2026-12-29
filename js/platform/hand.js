// One hand: what the player does with a finger, a mouse or keys, the same for all three. From Nightswell and its boards.
// A scene asks for it with  hand: true  and reads `hand` in step(). The values are new in each step.
//
//   dx, dy      how far the finger moved, in parts of the short side of the screen. For steering: the finger can be
//               anywhere, so it never covers the hero. A mouse steers without a press
//   dir, dirY   -1..1 from the arrow keys, WASD, the pad or the stick
//   hit         a finger came down now, with no delay (or Space). For a jump, or a beat
//   side        where it came down: -1 = left half, 1 = right half (or the arrow keys), 0 = nothing
//   tap         a short touch, a tap with a second finger while the first one steers, or Space
//   down        a finger is on the screen (or Space is held); held = for how many steps
//   up          it was let go now, also after a very short tap. For a move that you load: hold, and let go
//   swipe       'left' 'right' 'up' 'down': as soon as the finger moved far enough, once for each touch.
//               'up' also comes while the finger steers, so nobody has to lift it
//   flick       the same four, but only when the finger left the screen fast (keys: Q left, E right)
//   x, y        where the finger is, 0..1 from the left and the top of the picture. For drawing and aiming
//   aim         [x, y] of the second stick, or null (touch: { stick: 2 }); aimed = it is in use
//   place       [x, y, z] of the land under the finger that tapped, or null. For a 3D scene with  land: (x, z) => height
//   zoom        1, or how much further away the player wants to be: 1.1 = a tenth. The wheel of a mouse, or two fingers that pinch
//   mouse       true when the player used the mouse last, false after a key: so a prompt can name the right one
//               In a scene with a stick, a click makes the mouse play: dir and dirY (with two sticks: aim) point from the
//               hero to the mouse, and its button is the other thumb. The arrow keys end it.
//               Say in draw() where the hero is:  hand.hero = [x, y]  (px of the picture, in 3D: world.spot([x, y, z]) in pose()).
//               The tests use it too: no card may cover the hero
//
// touch: { stick: true, look: true } is for a world to walk in: the left thumb walks, and the other one looks round (dx, dy).
// The arrow keys and WASD walk too. A mouse looks round while its button is down, and a click is a tap on a place. Two fingers
// that come down together, or the wheel of the mouse, bring the camera nearer (zoom).
//
// A steering finger stays on the screen. So never make "hold" a move of its own in a game where you steer.
import * as core from './core.js';

const TAP = 14, STILL = 0.045, FAR = 0.1, REACH = 56, PINCH = 9; // steps, parts of the short side, css px; steps between two fingers that pinch
export const hand = {
  dx: 0, dy: 0, dir: 0, dirY: 0, hit: false, side: 0, tap: false, down: false, held: 0, up: false, swipe: '', flick: '', x: 0.5, y: 0.5, aim: null, aimed: false,
  place: null, zoom: 1, mouse: false, hero: null,
};

const fingers = new Map(); // id -> { from, at, steps, role }
let main = null, now = fresh(), carry = null, path = [], rest = 0;
function fresh() { return { dx: 0, dy: 0, hit: false, side: 0, tap: false, spot: null, zoom: 1, swipe: '', flick: '' }; }
let area = null; // the picture on the page, read again for each touch
const box = () => (area = core.cv.parentElement.getBoundingClientRect());
const wants = () => { const s = core.current(); return s && s.hand && !core.isPaused() ? s : null; };
const sticks = (s) => (s && s.touch && +s.touch.stick) || 0;
const looks = (s) => !!(s && s.touch && s.touch.look);
const at = (x, y, r) => { hand.x = (x - r.left) / r.width; hand.y = (y - r.top) / r.height; };
const way = (w, h) => (Math.abs(w) > Math.abs(h) ? (w < 0 ? 'left' : 'right') : h < 0 ? 'up' : 'down');

/* ---------- fingers ---------- */
// x, y in css px. The test hook calls these too, so a test finger takes the same way as a real one.
export function down(id, x, y, byMouse = false) {
  const s = wants(), r = box(), stick = sticks(s), look = looks(s);
  if (!s) return;
  if (stick || look) { hand.mouse = byMouse; if (byMouse) at(x, y, r); }
  const left = x < r.left + r.width / 2 && !(stick && byMouse);
  const taken = (role) => [...fingers.values()].some((f) => f.role === role);
  let role = 'second';
  const [other] = look && fingers.size === 1 ? fingers.values() : [];
  if (other && other.steps < PINCH && (other.role === 'move' || other.role === 'main')) {
    role = other.role = 'pinch';
    main = null;
    ring('move');
  } else if (stick && left && !taken('move')) role = 'move';
  else if (stick > 1 && !left && !taken('aim')) role = byMouse ? 'mouse' : 'aim';
  else if ((!stick || look) && main === null) { role = 'main'; main = id; path = []; }
  fingers.set(id, { from: [x, y], at: [x, y], steps: 0, role, swiped: false });
  if (role === 'pinch') return;
  if (role === 'move' || role === 'aim') { ring(role, x, y); return; }
  now.hit = true;
  now.side = left ? -1 : 1;
  if (role === 'second') now.tap = true;
}
const apart = () => { const [a, b] = [...fingers.values()].filter((f) => f.role === 'pinch'); return a && b ? Math.max(20, Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])) : 0; };
function steer(w, h) { const r = area || box(), short = Math.min(r.width, r.height); now.dx += w / short; now.dy += h / short; }
export function move(id, x, y) {
  const f = fingers.get(id);
  if (!f) return;
  if (id === main) steer(x - f.at[0], y - f.at[1]);
  const was = f.role === 'pinch' && apart();
  f.at = [x, y];
  if (was) now.zoom *= was / apart();
  // a stick comes along with a thumb that goes far, so the way back is always short
  const w = x - f.from[0], h = y - f.from[1], far = 1 - REACH / Math.hypot(w, h);
  if ((f.role === 'move' || f.role === 'aim') && far > 0) f.from = [f.from[0] + w * far, f.from[1] + h * far];
}
export function up(id, lost = false) {
  const f = fingers.get(id);
  if (!f) return;
  fingers.delete(id);
  const r = area, short = Math.min(r.width, r.height), w = (f.at[0] - f.from[0]) / short, h = (f.at[1] - f.from[1]) / short, far = Math.hypot(w, h);
  const quick = !lost && f.steps <= TAP, tap = () => { now.tap = true; now.spot = [(f.at[0] - r.left) / r.width, (f.at[1] - r.top) / r.height]; };
  if (f.role === 'move' || f.role === 'aim') { ring(f.role); if (quick && far < STILL && looks(core.current())) tap(); return; }
  if (id !== main) return;
  main = null;
  if (!quick) return;
  if (far < STILL) tap(); else if (far > FAR) now.flick = way(w, h);
}
export function drop() { for (const id of [...fingers.keys()]) up(id, true); now = fresh(); carry = null; path = []; }

const onControl = (e) => e.target.closest && e.target.closest('button,a,select,input,textarea,label,[data-hold],[data-pad],[data-free]');
addEventListener('pointerdown', (e) => {
  if (!wants() || onControl(e) || (e.pointerType === 'mouse' && e.button)) return;
  core.noDefault(e);
  down(e.pointerId, e.clientX, e.clientY, e.pointerType === 'mouse');
}, { passive: false });
let mouse = null; // where the mouse was, while no button is down
let push = 0, edge = [0, 0]; // at the edge of the picture a mouse cannot go on. So it steers on for half a second after it moved there
const EDGE = 0.03, PUSH = 0.012; // parts of the picture; parts of the short side in a step
const rim = (v) => (v < EDGE ? -1 : v > 1 - EDGE ? 1 : 0);
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    const s = wants(), to = [e.clientX, e.clientY], moved = mouse && (to[0] !== mouse[0] || to[1] !== mouse[1]);
    if (s) at(...to, area || box());
    if (moved && s && !sticks(s) && !looks(s)) {
      hand.mouse = true;
      if (main === null) steer(to[0] - mouse[0], to[1] - mouse[1]);
      edge = [rim(hand.x), rim(hand.y)];
      push = onControl(e) ? 0 : 30;
    }
    mouse = to;
  }
  move(e.pointerId, e.clientX, e.clientY);
});
document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
addEventListener('wheel', (e) => { if (looks(wants()) && !onControl(e)) now.zoom *= Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0012); }, { passive: true });
addEventListener('pointerup', (e) => { move(e.pointerId, e.clientX, e.clientY); up(e.pointerId); });
addEventListener('pointercancel', (e) => up(e.pointerId, true));
addEventListener('blur', drop);
core.onChange((what) => { if (what === 'scene') drop(); });

/* ---------- one new hand for each step ---------- */
const on = (...k) => k.some((c) => core.K[c]), hit = (...k) => k.some((c) => core.PRESSED.has(c));
const MOVES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'];
const lean = (f) => { const w = (f.at[0] - f.from[0]) / REACH, h = (f.at[1] - f.from[1]) / REACH, n = Math.max(1, Math.hypot(w, h)); return [w / n, h / n]; };
function sample(scene) {
  if (!scene.hand) return;
  const n = now, r = area || box(), short = Math.min(r.width, r.height), f = fingers.get(main);
  now = fresh();
  for (const o of fingers.values()) o.steps++;
  if (rest > 0) rest--;
  if (f) {
    path.push([n.dx, n.dy]);
    if (path.length > 6) path.shift();
    const w = (f.at[0] - f.from[0]) / short, h = (f.at[1] - f.from[1]) / short;
    const rise = -path.reduce((a, d) => a + d[1], 0), drift = Math.abs(path.reduce((a, d) => a + d[0], 0));
    const first = !f.swiped && f.steps <= TAP && Math.hypot(w, h) > FAR, later = f.steps > TAP && !rest && rise > 0.09 && rise > drift * 1.3;
    if (first) f.swiped = true;
    if (first || later) { n.swipe = later ? 'up' : way(w, h); rest = 20; }
    at(...f.at, r);
  }
  const by = Object.fromEntries([...fingers.values()].map((o) => [o.role, o])), two = sticks(scene) > 1;
  if (!two && on(...MOVES)) { hand.mouse = false; push = 0; }
  if (push > 0 && !f) { push--; n.dx += edge[0] * PUSH; n.dy += edge[1] * PUSH; }
  const point = hand.mouse && sticks(scene) && !looks(scene) ? toMouse() : null, stick = by.move ? lean(by.move) : (!two && point) || [0, 0];
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  hand.dir = clamp((on('ArrowRight', 'KeyD', 'TR') ? 1 : 0) - (on('ArrowLeft', 'KeyA', 'TL') ? 1 : 0) + stick[0]);
  hand.dirY = clamp((on('ArrowDown', 'KeyS') ? 1 : 0) - (on('ArrowUp', 'KeyW') ? 1 : 0) + stick[1]);
  hand.aim = by.aim ? lean(by.aim) : two ? point : null;
  hand.aimed = !!(by.aim || by.mouse);
  hand.down = !!f || !!by.second || on('Space');
  hand.hit = n.hit || hit('Space', 'TAP');
  hand.up = !hand.down && (hand.held > 0 || hand.hit);
  hand.held = hand.down ? hand.held + 1 : 0;
  hand.side = n.side || (hit('ArrowRight', 'KeyD') ? 1 : hit('ArrowLeft', 'KeyA') ? -1 : 0);
  hand.tap = n.tap || hit('Space', 'TAP');
  hand.place = n.spot && scene.land ? core.viewOf(scene).place(scene, ...n.spot) : null;
  hand.swipe = n.swipe || (hit('ArrowUp', 'KeyW') ? 'up' : hit('ArrowDown', 'KeyS') ? 'down' : hit('ArrowLeft', 'KeyA') ? 'left' : hit('ArrowRight', 'KeyD') ? 'right' : '');
  hand.flick = n.flick || (hit('KeyQ') ? 'left' : hit('KeyE') ? 'right' : '');
  hand.dx = n.dx; hand.dy = n.dy; hand.zoom = n.zoom;
  if (carry) {
    for (const k of ['hit', 'side', 'tap', 'place', 'up', 'swipe', 'flick']) hand[k] = hand[k] || carry[k];
    hand.dx += carry.dx; hand.dy += carry.dy; hand.zoom *= carry.zoom;
    carry = null;
  }
}
// from the hero to the mouse, as long as a stick would be: 0..1
function toMouse() {
  const r = box(), [x, y] = hand.hero || [core.VW / 2, core.VH / 2];
  return lean({ from: [x / core.VW * r.width, y / core.VH * r.height], at: [hand.x * r.width, hand.y * r.height] });
}
core.onStep(sample);
// The rules did not run in this step (a hit stands still, a card is open): give the same presses again in the next one.
export function keep() { carry = { ...hand }; }

/* ---------- the ring that shows a stick ---------- */
const rings = {};
function ring(role, x, y) {
  let n = rings[role];
  if (x === undefined) { if (n) n.hidden = true; return; }
  if (!n) { n = rings[role] = document.createElement('div'); n.className = 'stick'; n.append(document.createElement('i')); document.body.append(n); }
  n.hidden = false;
  n.style.left = x + 'px'; n.style.top = y + 'px';
}
core.onFrame((scene) => {
  for (const f of fingers.values()) {
    if (!rings[f.role]) continue;
    if (scene.state && scene.state.over) { ring(f.role); continue; } // the result is open, and the thumb is still there
    const [w, h] = lean(f);
    ring(f.role, ...f.from);
    rings[f.role].firstChild.style.transform = `translate(${w * REACH * 0.7}px,${h * REACH * 0.7}px)`;
  }
});
