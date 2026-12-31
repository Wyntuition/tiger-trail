// One finger of a hero that goes forward by itself: a skier, a surfer, a car that jumps. How far the finger slid to a side says where to go,
// and a quick slide is a stroke: one of eight ways, for a trick in the air. The stroke goes on while the finger stays out there.
// hand.js uses this file (touch: { ride: true }). The class knows no page, so a test can play it (factory/selftest/thumbs.mjs).
// x, y are css px, now is ms.
const LEAN = 42; // px of a full lean. Further out the middle comes along, so the way back is always short
const QUICK = [32, 100]; // a stroke is so many px in so many ms. Measured with test thumbs (factory/selftest/thumbs.mjs): it finds 99 of 100 flicks, and no slow slide
const HOME = [0.5, 14]; // so much of the way back ends it: a part of the way, and at least so many px
const PAST = 10; // px past the middle. A thumb that only stops to steer goes back to the middle quickly too, and that is no trick
const RESTED = 60; // ms: a finger that rests sends nothing, so after a gap the way begins where it was
const RETURN = 250; // ms after the end of a stroke: so long the way back is no stroke of its own
const TURN = 4; // px out again on the way back: it turned round, and that can be the next stroke
const eight = (w, h) => { const a = Math.round(Math.atan2(h, w) / (Math.PI / 4)) * Math.PI / 4; return [Math.round(Math.cos(a)), Math.round(Math.sin(a))]; };

export class Stroke {
  constructor(x, y, now) { this.from = x; this.x = x; this.path = [[now, x, y]]; this.out = null; this.home = null; }

  // where to go: -1..1
  get lean() { return Math.max(-1, Math.min(1, (this.x - this.from) / LEAN)); }

  // The finger moved. Gives [x, y], each -1, 0 or 1, in the moment when a stroke begins, or null.
  // One slide is one stroke. The next one begins where the finger waited, or where it turned round
  slide(x, y, now) {
    const way = this.out ? this.back(x, y, now) : this.begin(x, y, now);
    this.x = x;
    this.from = Math.max(x - LEAN, Math.min(x + LEAN, this.from));
    return way;
  }

  begin(x, y, now) {
    if (this.home && this.returns(x, y, now)) { this.path = [[now, x, y]]; return null; }
    const { path } = this, last = path.at(-1);
    if (now - last[0] > RESTED) path.splice(0, path.length, [now - 16, last[1], last[2]]);
    path.push([now, x, y]);
    while (path.length > 2 && now - path[0][0] > QUICK[1]) path.shift();
    const [, X, Y] = path[0], w = x - X, h = y - Y, far = Math.hypot(w, h);
    const past = (x - this.from) * Math.sign(w) >= PAST;
    if ((past ? far : Math.abs(h)) < QUICK[0]) return null;
    this.out = { x: X, y: Y, w: w / far, h: h / far, far };
    return eight(w, h);
  }

  back(x, y, now) {
    const { out } = this, far = (x - out.x) * out.w + (y - out.y) * out.h;
    out.far = Math.max(out.far, far);
    if (far <= out.far - Math.max(HOME[1], out.far * HOME[0])) { this.out = null; this.home = { ...out, far, now }; this.path = [[now, x, y]]; }
    return null;
  }

  // A thumb that ends a long stroke comes back quickly. That is no stroke to the other side, until it goes past the place where it began
  returns(x, y, now) {
    const { home } = this, far = (x - home.x) * home.w + (y - home.y) * home.h;
    if (far <= 0 || far > home.far + TURN || now - home.now > RETURN) this.home = null;
    else home.far = Math.min(home.far, far);
    return !!this.home;
  }
}
