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
// touch: { run: true } is for a game that runs left and right (a platformer). dir is then -1, 0 or 1. The left thumb comes down
// anywhere on its side: hold = run, a small slide = turn round (slide.js). A tap anywhere is hit: there is no button to find.
// On a computer it is the same as one stick.
// Say in rules() where the hero looks:  hand.face = st.hero.face.
//
// touch: { ride: true } is for a hero that goes forward by itself: a skier, a surfer, a car that jumps. The first finger comes down
// anywhere, and how far it slides to a side is dir, -1..1. A mouse: how far it is beside the hero. A tap anywhere and a flick up are
// hit, and a second finger (the button of a mouse) that stays is down.
//   stroke      [x, y]: a quick slide of any finger, each -1, 0 or 1, so there are eight ways. For a trick in the air
//               (keys: the arrow keys and WASD, two at the same time for the ways between)
//   kept        the finger or the key of the last stroke is still out there. False = it came back, or it was let go
//
// A steering finger stays on the screen. So never make "hold" a move of its own in a game where you steer.
import * as core from './core.js';
import { buzz } from './fx.js';
import { Slide, show, ripple } from './slide.js';
import { Stroke } from './stroke.js';

const TAP = 14, STILL = 0.045, FAR = 0.1, REACH = 56, PINCH = 9; // steps, parts of the short side, css px; steps between two fingers that pinch
const SIDE = 340, HOP = 7; // css px from the left edge where the thumb that runs can come down, at most half of the picture; steps that a jump by a short tap there is held
export const hand = {
  dx: 0, dy: 0, dir: 0, dirY: 0, hit: false, side: 0, tap: false, down: false, held: 0, up: false, swipe: '', flick: '', x: 0.5, y: 0.5, aim: null, aimed: false,
  place: null, zoom: 1, mouse: false, hero: null, face: 1, stroke: null, kept: false,
};

const fingers = new Map(); // id -> { from, at, steps, role }
let main = null, now = fresh(), carry = null, path = [], rest = 0;
function fresh() { return { dx: 0, dy: 0, hit: false, side: 0, tap: false, spot: null, zoom: 1, swipe: '', flick: '', stroke: null }; }
const runner = new Slide(); // the left thumb of a game that runs left and right
let felt = 0, hop = 0; // the last way of that thumb; a jump by a short tap of it, in steps
// When a finger moved, also when the page was busy for some seconds and hears it late. Old iPhones give a time of another clock,
// which is hours or years away: then it is now.
// A test has a time of its own
const clock = (e) => {
  if (core.isManual()) return core.steps * 1000 / 60;
  const t = performance.now();
  return e && Math.abs(t - e.timeStamp) < 9000 ? e.timeStamp : t;
};
let area = null; // the picture on the page, read again for each touch
const box = () => (area = core.cv.parentElement.getBoundingClientRect());
const wants = () => { const s = core.current(); return s && s.hand && !core.isPaused() ? s : null; };
const runs = (s) => !!(s && s.touch && s.touch.run);
const rides = (s) => !!(s && s.touch && s.touch.ride);
const sticks = (s) => (s && s.touch && +s.touch.stick) || +runs(s) || +rides(s);
const looks = (s) => !!(s && s.touch && s.touch.look);
const at = (x, y, r) => { hand.x = (x - r.left) / r.width; hand.y = (y - r.top) / r.height; };
const way = (w, h) => (Math.abs(w) > Math.abs(h) ? (w < 0 ? 'left' : 'right') : h < 0 ? 'up' : 'down');

/* ---------- fingers ---------- */
// x, y in css px. The test hook calls these too, so a test finger takes the same way as a real one.
export function down(id, x, y, byMouse = false, time = clock()) {
  const s = wants(), r = box(), stick = sticks(s), look = looks(s);
  if (!s) return;
  if (stick || look) { hand.mouse = byMouse; if (byMouse) at(x, y, r); }
  const left = !(stick && byMouse) && x < r.left + Math.min(r.width / 2, runs(s) ? SIDE : Infinity);
  const taken = (role) => [...fingers.values()].some((f) => f.role === role);
  let role = 'second';
  const [other] = look && fingers.size === 1 ? fingers.values() : [];
  if (other && other.steps < PINCH && (other.role === 'move' || other.role === 'main')) {
    role = other.role = 'pinch';
    main = null;
    ring('move');
  } else if (rides(s)) role = byMouse || taken('move') ? 'second' : 'move';
  else if (stick && left && !taken('move')) role = 'move';
  else if (stick > 1 && !left && !taken('aim')) role = byMouse ? 'mouse' : 'aim';
  else if ((!stick || look) && main === null) { role = 'main'; main = id; path = []; }
  fingers.set(id, { from: [x, y], at: [x, y], steps: 0, role, swiped: false, ride: rides(s) ? new Stroke(x, y, time) : null });
  if (role === 'pinch') return;
  if (role === 'move' && runs(s)) { runner.press(x, y, time, r, low()); return; }
  if (role === 'move' || role === 'aim') { ring(role, x, y); return; }
  now.hit = true;
  now.side = left ? -1 : 1;
  if (role === 'second') now.tap = true;
  if (runs(s) && !byMouse) ripple(x, y);
}
const apart = () => { const [a, b] = [...fingers.values()].filter((f) => f.role === 'pinch'); return a && b ? Math.max(20, Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])) : 0; };
function steer(w, h) { const r = area || box(), short = Math.min(r.width, r.height); now.dx += w / short; now.dy += h / short; }
export function move(id, x, y, time = clock()) {
  const f = fingers.get(id);
  if (!f) return;
  if (id === main) steer(x - f.at[0], y - f.at[1]);
  const was = f.role === 'pinch' && apart();
  f.at = [x, y];
  if (f.role === 'move' && runner.o) { runner.slide(x, y, time); return; }
  if (f.ride) {
    now.stroke = f.ride.slide(x, y, time) || now.stroke;
    f.from[0] = f.ride.from;
    if (now.stroke && now.stroke[1] < 0 && !now.stroke[0] && f.role === 'move') { now.hit = true; hop = HOP; }
    return;
  }
  if (was) now.zoom *= was / apart();
  // a stick comes along with a thumb that goes far, so the way back is always short
  const w = x - f.from[0], h = y - f.from[1], far = 1 - REACH / Math.hypot(w, h);
  if ((f.role === 'move' || f.role === 'aim') && far > 0) f.from = [f.from[0] + w * far, f.from[1] + h * far];
}
export function up(id, lost = false, time = clock()) {
  const f = fingers.get(id);
  if (!f) return;
  fingers.delete(id);
  const r = area, short = Math.min(r.width, r.height), w = (f.at[0] - f.from[0]) / short, h = (f.at[1] - f.from[1]) / short, far = Math.hypot(w, h);
  const quick = !lost && f.steps <= TAP, tap = () => { now.tap = true; now.spot = [(f.at[0] - r.left) / r.width, (f.at[1] - r.top) / r.height]; };
  if (f.role === 'move' && runner.o) { runner.release(lost ? null : time); if (runner.jump) hop = HOP; return; }
  if (f.role === 'move' && f.ride) { ring('move'); if (quick && far < STILL && !f.ride.out) { now.hit = true; hop = HOP; } return; }
  if (f.role === 'move' || f.role === 'aim') { ring(f.role); if (quick && far < STILL && looks(core.current())) tap(); return; }
  if (id !== main) return;
  main = null;
  if (!quick) return;
  if (far < STILL) tap(); else if (far > FAR) now.flick = way(w, h);
}
export function drop() { for (const id of [...fingers.keys()]) up(id, true); now = fresh(); carry = null; path = []; }

const low = () => core.safe.b * (area ? area.height / core.VH : 1); // css px at the bottom that belong to the phone
const onControl = (e) => e.target.closest && e.target.closest('button,a,select,input,textarea,label,[data-hold],[data-pad],[data-free]');
// The fingers that are on the glass now, also when no game wants them. A thumb that waits there for the start, or stays from the run
// before, counts from the first step, but it is no tap: see sample()
const glass = new Map(); // id -> [x, y]
addEventListener('pointerdown', (e) => {
  if (onControl(e) || (e.pointerType === 'mouse' && e.button)) return;
  if (e.pointerType !== 'mouse') glass.set(e.pointerId, [e.clientX, e.clientY]);
  if (!wants()) return;
  core.noDefault(e);
  down(e.pointerId, e.clientX, e.clientY, e.pointerType === 'mouse', clock(e));
}, { passive: false });
// Chrome on Android may keep the first 15 px of a touch for itself, but not when the page says no here
addEventListener('touchstart', (e) => { if (wants() && !onControl(e)) e.preventDefault(); }, { passive: false });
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
  if (glass.has(e.pointerId)) glass.set(e.pointerId, [e.clientX, e.clientY]);
  // a phone feels the thumb more often than it draws
  const f = fingers.get(e.pointerId), all = f && f.role === 'move' && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const o of all.length ? all : [e]) move(e.pointerId, o.clientX, o.clientY, clock(o));
});
document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
addEventListener('wheel', (e) => { if (looks(wants()) && !onControl(e)) now.zoom *= Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0012); }, { passive: true });
addEventListener('pointerup', (e) => { glass.delete(e.pointerId); move(e.pointerId, e.clientX, e.clientY, clock(e)); up(e.pointerId, false, clock(e)); });
addEventListener('pointercancel', (e) => { glass.delete(e.pointerId); up(e.pointerId, true); });
addEventListener('blur', () => { glass.clear(); drop(); });
core.onChange((what) => { if (what === 'scene') drop(); });

/* ---------- one new hand for each step ---------- */
const on = (...k) => k.some((c) => core.K[c]), hit = (...k) => k.some((c) => core.PRESSED.has(c));
const MOVES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'];
const lean = (f) => { const w = (f.at[0] - f.from[0]) / REACH, h = (f.at[1] - f.from[1]) / REACH, n = Math.max(1, Math.hypot(w, h)); return [w / n, h / n]; };
function waited(id, [x, y]) {
  const { hit, side, tap } = now;
  down(id, x, y, false, clock() - 1000);
  Object.assign(now, { hit, side, tap });
  if (fingers.has(id)) fingers.get(id).steps = 99;
}
function sample(scene) {
  if (!scene.hand) return;
  for (const [id, at] of glass) if (!fingers.has(id)) waited(id, at);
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
  const point = hand.mouse && sticks(scene) && !looks(scene) ? toMouse() : null, run = runs(scene) && by.move && runner.o;
  if (run) {
    runner.tick(clock(), hand.face);
    if (runner.dir && runner.dir === -felt) buzz(12); // the thumb feels the turn
    felt = runner.dir || felt;
  }
  const rider = rides(scene), side = () => (by.move ? by.move.ride.lean : point ? aside(r) : 0);
  const stick = run ? [runner.dir, +runner.low] : rider ? [side(), 0] : by.move ? lean(by.move) : (!two && point) || [0, 0];
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  hand.dir = clamp((on('ArrowRight', 'KeyD', 'TR') ? 1 : 0) - (on('ArrowLeft', 'KeyA', 'TL') ? 1 : 0) + stick[0]);
  hand.dirY = clamp((on('ArrowDown', 'KeyS') ? 1 : 0) - (on('ArrowUp', 'KeyW') ? 1 : 0) + stick[1]);
  hand.aim = by.aim ? lean(by.aim) : two ? point : null;
  hand.aimed = !!(by.aim || by.mouse);
  hand.down = !!f || !!by.second || on('Space') || !!(run && runner.high) || hop > 0;
  if (hop > 0) hop--;
  hand.hit = n.hit || hit('Space', 'TAP') || runner.jump;
  runner.jump = false;
  hand.up = !hand.down && (hand.held > 0 || hand.hit);
  hand.held = hand.down ? hand.held + 1 : 0;
  hand.side = n.side || (hit('ArrowRight', 'KeyD') ? 1 : hit('ArrowLeft', 'KeyA') ? -1 : 0);
  hand.tap = n.tap || hit('Space', 'TAP');
  hand.place = n.spot && scene.land ? core.viewOf(scene).place(scene, ...n.spot) : null;
  hand.swipe = n.swipe || (hit('ArrowUp', 'KeyW') ? 'up' : hit('ArrowDown', 'KeyS') ? 'down' : hit('ArrowLeft', 'KeyA') ? 'left' : hit('ArrowRight', 'KeyD') ? 'right' : '');
  hand.flick = n.flick || (hit('KeyQ') ? 'left' : hit('KeyE') ? 'right' : '');
  hand.dx = n.dx; hand.dy = n.dy; hand.zoom = n.zoom;
  if (rider) strokes(n);
  if (carry) {
    for (const k of ['hit', 'side', 'tap', 'place', 'up', 'swipe', 'flick', 'stroke']) hand[k] = hand[k] || carry[k];
    hand.dx += carry.dx; hand.dy += carry.dy; hand.zoom *= carry.zoom;
    carry = null;
  }
}
// strokes with keys: it waits 3 steps, because two keys never come down at the same moment
const WAYS = [['ArrowRight', 'KeyD', 1, 0], ['ArrowLeft', 'KeyA', -1, 0], ['ArrowDown', 'KeyS', 0, 1], ['ArrowUp', 'KeyW', 0, -1]];
let press = null;
function strokes(n) {
  const keys = (test) => WAYS.filter(([a, b]) => test(a, b)).reduce(([x, y], w) => [Math.max(-1, Math.min(1, x + w[2])), Math.max(-1, Math.min(1, y + w[3]))], [0, 0]);
  if (keys(hit).some((v) => v)) press = { wait: 3, way: null };
  hand.stroke = n.stroke;
  if (press && press.wait > 0 && --press.wait === 0) { const way = keys(on); if (way[0] || way[1]) { hand.stroke = press.way = way; } else press = null; }
  hand.kept = [...fingers.values()].some((f) => f.ride && f.ride.out) || !!(press && press.way && keys(on).every((v, i) => !press.way[i] || v === press.way[i]));
  if (press && press.way && !hand.kept) press = null;
}
// how far the mouse is beside the hero: a fifth of the picture is a full lean
const aside = (r) => { const [x] = hand.hero || [core.VW / 2, 0]; return (hand.x - x / core.VW) * r.width / Math.min(r.width, 1100) * 5; };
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
  show(runs(scene) && core.isTouch() && !core.isPaused() && !(scene.state && scene.state.over), runner, area || box(), low(), hand.down);
  for (const f of fingers.values()) {
    if (!rings[f.role] || (f.role === 'move' && runner.o)) continue;
    if (scene.state && scene.state.over) { ring(f.role); continue; } // the result is open, and the thumb is still there
    const [w, h] = lean(f);
    ring(f.role, ...f.from);
    rings[f.role].firstChild.style.transform = `translate(${w * REACH * 0.7}px,${h * REACH * 0.7}px)`;
  }
});
