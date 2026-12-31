// The left thumb runs, for a game that goes left and right. No button to find: the thumb comes down anywhere on the left side.
//   - hold: the hero runs, the way it looks. A press on one end of the picture means that side
//   - slide: it runs that way at once. A slide back of 2 mm turns it round, also a slow one, and the thumb stays on the glass
//   - let go: it stops
//   - a flick up jumps, and the run goes on. A pull down is low = true
//   - a short tap jumps. Every other touch jumps too (hand.js), so the player taps anywhere and looks at the game
// hand.js uses this file. The class knows no page, so a test can play it (factory/selftest/thumbs.mjs). x, y are css px, now is ms.
const START = [7, 11], TURN = [10, 16], ROLL = 90; // px of a slide, and of a slide back. The second one is for the first ms, when a thumb gets flat
const LONG = 300, SLOW = [24, 900], KNOCK = 45; // ms: what takes longer is a thumb that drifts, but a long slow way back counts (px, ms); after a turn it stays so long
const GO = 50, TAP = 170, STILL = 20; // ms that a thumb rests before the hero runs, because it may start to slide; a tap is shorter than so many ms, and px
const KNOB = 28, PUSH = 24; // px from the middle of the picture to the end of the knob; how far the thumb pushes the knob
const UP = [22, 130], STEEP = 1.5, DOWN = [30, 260], PULL = [36, 800]; // a flick up: px in ms, and so much more up than sideways. A pull down, and a slow one
const PAST = [8, 450]; // the way back up from a pull is no jump, only what goes so many px past the place where it began. So many ms after the pull
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Slide {
  constructor() {
    this.off = [{ x: 0, y: 0 }, { x: 0, y: 0 }]; // sideways and upright: where this player's thumb likes to be
    this.dir = 0; this.o = null; this.low = this.high = this.jump = false;
  }

  // the middle of the picture, in css px. r: the picture of the game on the page, low: how much of its bottom belongs to the phone
  at(r, low = 0) { return this.o ? { x: this.o.x - this.dir * PUSH, y: this.o.y } : this.rest(r, low); }

  rest(r, low = 0) {
    const tall = r.height > r.width, off = this.off[+tall];
    return { x: r.left + clamp((tall ? 106 : 124) + off.x, 92, r.width / 2 - 60), y: r.top + clamp(this.home(r, low) - r.top + off.y, 80, r.height - low - 40) };
  }

  // how high the controls stand for a thumb that nobody knows yet
  home(r, low = 0) {
    const up = Math.min(r.width, r.height) > 600 ? 170 : r.height > r.width ? clamp(r.height * 0.16, 96, 136) : 92;
    return r.top + r.height - low - up;
  }

  press(x, y, now, r, low) {
    const p = this.rest(r, low), d = x - p.x, side = Math.abs(d) > KNOB && Math.abs(d) < 100 && Math.abs(y - p.y) < 60 ? Math.sign(d) : 0;
    this.o = { x, y, start: [x, y], from: [d, y - p.y], off: this.off[+(r.height > r.width)], at: now, side, path: [[now, x, y]], moved: false,
      armed: true, top: y, deep: y, base: y, line: x, jumped: -1e9, turned: -1e9, pulled: -1e9 };
    this.dir = 0;
  }

  slide(x, y, now) {
    const { o } = this;
    if (!o) return;
    // a thumb that rests sends nothing, so its last place counts as "a moment ago"
    if (now - o.path.at(-1)[0] > 20) o.path.push([now - 16, o.x, o.y]);
    o.x = x; o.y = y;
    o.path.push([now, x, y]);
    while (o.path.length > 2 && now - o.path[1][0] > SLOW[1]) o.path.shift();
    this.upward(o, now);
    this.sides(o, now);
    this.down(o, now);
  }

  // Each step, because a thumb that rests sends nothing. face: the way the hero looks
  tick(now, face = 1) {
    const { o } = this;
    if (!o) return;
    // the first ms ask for a longer slide. They are over: does the slide count now? A thumb that slid quickly and rests does not ask again
    if (!o.flat && now - o.at >= ROLL) { o.flat = true; this.sides(o, o.at + ROLL); }
    if (o.moved || now - o.at < (o.side ? 0 : GO)) return; // a press on an end says the side, so it answers at once
    this.dir = o.side || face;
  }

  // now = null: the phone took the touch away, so it was no tap
  release(now = null) {
    const { o } = this;
    if (!o) return;
    const still = Math.hypot(o.x - o.start[0], o.y - o.start[1]) < STILL;
    if (now !== null && now - o.at < TAP && still && !o.moved && !o.side && o.jumped < 0) this.jump = true;
    const [w, h] = o.from; // the picture learns where the thumb comes down
    if (o.moved && !o.side) o.off.x = clamp(o.off.x + w * 0.5, -14, 60);
    o.off.y = clamp(o.off.y + h * 0.4, -300, 60);
    this.o = null; this.dir = 0; this.low = false; this.high = false;
  }

  sides(o, now) {
    const early = +(now - o.at < ROLL), d = this.dir;
    if (now - o.jumped < 160) return; // a flick up that goes askew does not turn round
    if (!o.moved) {
      const [, X, Y] = o.path.find((q) => now - q[0] <= LONG), w = o.x - X, h = o.y - Y, way = Math.sign(w);
      if (Math.abs(w) < (d === -way ? TURN : START)[early] || Math.abs(w) < Math.abs(h) * 0.5) return;
      this.dir = way; o.moved = true; o.turned = now; o.path = [[now, o.x, o.y]];
      return;
    }
    if (now - o.turned < KNOCK) return;
    // from the furthest place of the last moment back
    const back = (px, ms) => {
      let far = null;
      for (const q of o.path) if (now - q[0] <= ms && (!far || d * q[1] >= d * far[1])) far = q;
      const w = d * (far[1] - o.x);
      return w >= px && w >= Math.abs(o.y - far[2]) * 0.5 ? far : null;
    };
    const far = back(TURN[early], LONG) || back(...SLOW);
    if (!far) return;
    this.dir = -d; o.turned = now; o.path = [[now, o.x, o.y]];
  }

  // Up = jump, and it stays "held" until the thumb comes down again
  upward(o, now) {
    if (!o.armed) {
      o.top = Math.min(o.top, o.y);
      if (o.y > o.top + 8) { o.armed = true; this.high = false; o.path = [[now, o.x, o.y]]; }
      return;
    }
    const back = this.low || now - o.pulled < PAST[1] ? o.base + UP[0] - PAST[0] : Infinity;
    const a = o.path.find((q) => now - q[0] <= UP[1]) || o.path.at(-1), w = o.x - a[1], h = Math.min(a[2], back) - o.y;
    if (h < UP[0] || h < Math.abs(w) * STEEP) return;
    this.jump = this.high = true;
    o.armed = false; o.top = o.y; o.jumped = now;
  }

  down(o, now) {
    if (this.low) {
      o.deep = Math.max(o.deep, o.y);
      if (o.y < o.deep - 12 || Math.abs(o.x - o.line) > 28) { this.low = false; o.pulled = now; }
      return;
    }
    if (now - o.jumped < 400) return;
    const pull = ([px, ms]) => {
      const a = o.path.find((q) => now - q[0] <= ms) || o.path.at(-1), h = o.y - a[2];
      return h > px && h > Math.abs(o.x - a[1]) * 1.5 ? a : null;
    };
    const from = pull(DOWN) || pull(PULL);
    if (from) { this.low = true; o.deep = o.y; o.line = o.x; o.base = from[2]; }
  }
}

/* ---------- the picture: a knob between two ends. Page elements, so it is sharp and never in the way of the game's own drawing ---------- */
let pad = null, sign = null, ring = null, seen = null, used = false, taps = 0, was = false;
const ENOUGH = 2; // so many jumps, and the sign that says "tap" is gone
function make(name, inside = '') {
  const n = document.createElement('div');
  n.className = name; n.setAttribute('aria-hidden', 'true'); n.innerHTML = inside;
  document.body.append(n);
  return n;
}
// pressed: the player holds a jump
export function show(on, way, r, low = 0, pressed = false) {
  document.body.classList.toggle('t-run', on);
  if (!on && !pad) return;
  pad ||= make('runner', '<i></i><b></b><i></i>');
  sign ||= make('tapper', '<i></i><i></i>');
  if (on && pressed && !was) taps++;
  was = pressed;
  pad.hidden = !on; sign.hidden = !on || taps >= ENOUGH;
  if (!on) { seen = null; return; }
  const p = way.at(r, low), push = way.o ? way.o.x - p.x : 0;
  used ||= !!way.o;
  const k = seen && Math.hypot(seen.x - p.x, seen.y - p.y) < 300 ? 0.3 : 1; // it glides to the thumb
  seen = k < 1 ? { x: seen.x + (p.x - seen.x) * k, y: seen.y + (p.y - seen.y) * k, push: seen.push + (push - seen.push) * 0.4 } : { ...p, push };
  pad.classList.toggle('try', !used); // it shows what to do, until somebody does it
  pad.style.left = seen.x + 'px'; pad.style.top = seen.y + 'px';
  pad.children[1].style.transform = used ? `translateX(${seen.push}px)` : '';
  pad.children[0].classList.toggle('on', way.dir < 0); pad.children[2].classList.toggle('on', way.dir > 0);
  sign.style.left = r.left + r.width * 0.77 + 'px'; sign.style.top = way.home(r, low) + 'px';
}
// a small ring where a tap came down, so the player sees that the game felt it
export function ripple(x, y) {
  ring ||= make('ripple');
  if (!ring.animate) return;
  ring.style.left = x + 'px'; ring.style.top = y + 'px';
  ring.animate([{ transform: 'scale(.35)', opacity: 0.75 }, { transform: 'scale(1)', opacity: 0 }], { duration: 300, easing: 'ease-out' });
}
