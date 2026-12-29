// Drawing kit: one call draws in both renderers. From crab-adventures-site js/scenes/modekit.js,
// with the crab art taken out.
//   'smooth'  draws on the main canvas, scaled to the screen (the Cartoon style)
//   'lowres'  draws on a 320x180 buffer, then scales it up with hard edges (HD low-fi and Pixel)
// Coordinates are always logical px (core.VW x core.VH).
//
//   const g = kit.begin(renderer)   // a 2D context in logical px
//   ... draw the world with g ...
//   kit.end()                       // lowres: copy the buffer to the screen
//   kit.text('Score 10', 20, 40)    // HUD text after end(), so it stays sharp
import { VW, VH, SC, ctx, mk, onChange, hot } from './core.js';
import { jolt } from './fx.js';

const low = mk(320, 180, () => {});        // low-res buffer: a third of the logical view
const lx = low.getContext('2d');
let lowOn = false;

export function begin(renderer) {
  lowOn = renderer === 'lowres';
  // a shake moves the picture, and makes it a little larger so that no edge shows
  const [jx, jy] = jolt(), x = jx * 9, y = jy * 9, k = 1 + 2.2 * Math.max(Math.abs(x), Math.abs(y)) / Math.min(VW, VH);
  const to = (g, s) => g.setTransform(s * k, 0, 0, s * k, s * (x + VW / 2 * (1 - k)), s * (y + VH / 2 * (1 - k)));
  if (lowOn) {
    const w = Math.round(VW / 3), h = Math.round(VH / 3);
    if (low.width !== w || low.height !== h) { low.width = w; low.height = h; }
    to(lx, w / VW); lx.imageSmoothingEnabled = false;
    return lx;
  }
  to(ctx, SC);
  return ctx;
}
export function end() {
  if (lowOn) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(low, 0, 0, ctx.canvas.width, ctx.canvas.height); ctx.imageSmoothingEnabled = true; }
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  lowOn = false;
}

// Outlined HUD text (big, readable on any background)
export function text(t, x, y, size = 28, fill = '#ffe066', align = 'left') {
  ctx.font = `bold ${size}px "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size / 5); ctx.strokeStyle = '#1a1030';
  ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y);
}
// Soft text for help lines and banners
export function soft(t, x, y, size = 22, fill = 'rgba(255,255,255,0.92)', align = 'center') {
  ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = 'rgba(6,20,40,0.85)';
  ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y);
}
// Text in lines no wider than w. Returns the y after the last line, so blocks can stack.
export function wrap(t, x, y, w, size = 22, fill = 'rgba(255,255,255,0.92)', align = 'left') {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  let line = '';
  for (const word of String(t).split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > w) { soft(line, x, y, size, fill, align); y += size * 1.35; line = word; } else line = next;
  }
  if (line) { soft(line, x, y, size, fill, align); y += size * 1.35; }
  return y;
}
// A button on the canvas. A tap puts 'UI:<id>' in core.PRESSED; read it in step().
export function button(id, label, x, y, w, h, fill = '#ffd166', ink = '#1a1030') {
  ctx.fillStyle = fill; ctx.strokeStyle = '#1a1030'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
  ctx.font = `bold ${Math.min(26, h * 0.45)}px system-ui, sans-serif`; ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1, w - 16);
  hot(id, x, y, w, h);
}
// A dimmed card with a title and lines, for pause, win and lose screens
export function card(title, lines = [], fill = '#ffe066') {
  ctx.fillStyle = 'rgba(6,12,30,0.55)'; ctx.fillRect(0, 0, VW, VH);
  text(title, VW / 2, VH / 2 - 30, 52, fill, 'center');
  lines.forEach((l, i) => soft(l, VW / 2, VH / 2 + 24 + i * 32));
}
export function heart(g, x, y, s = 1, fill = '#ff4d6d') {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = fill; g.beginPath();
  g.moveTo(0, 6); g.bezierCurveTo(-14, -4, -8, -16, 0, -8); g.bezierCurveTo(8, -16, 14, -4, 0, 6); g.fill(); g.restore();
}
export function bar(x, y, w, h, frac, fill = '#4fd1a5') {
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill; ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, frac)), h - 4);
}

// Sprites made once per pack: sprite('coin', 32, 32, (g) => ...) returns a cached canvas.
// The cache is cleared when the pack changes, so sprites can use pack colours.
const cache = new Map();
onChange((w) => { if (w === 'pack') cache.clear(); });
export function sprite(key, w, h, draw) {
  if (!cache.has(key)) cache.set(key, mk(w * 2, h * 2, (g) => { g.scale(2, 2); draw(g); }));
  return cache.get(key);
}
// A large picture that was made for this screen, core.SC times as large as it looks: mk(w * SC, h * SC, ...). x, y = its
// corner in logical px. It goes on whole px of the screen, and that costs a third of a scaled one. For what fills the screen.
export function place(g, pic, x, y) {
  const m = g.getTransform();
  if (Math.abs(m.a - SC) > 1e-4) { g.drawImage(pic, x, y, pic.width / SC, pic.height / SC); return; } // the picture shakes, or it is low-res
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(pic, Math.round(m.e + x * SC), Math.round(m.f + y * SC));
  g.restore();
}
// draw a cached sprite centred on (x, y) in logical px
export function put(g, spr, x, y, flip = false) {
  const w = spr.width / 2, h = spr.height / 2;
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
}
