// Drawing kit: one call draws in both renderers. From crab-adventures-site js/scenes/modekit.js,
// with the crab art taken out.
//   'smooth'  draws on the main canvas, scaled to the screen (the Cartoon style)
//   'lowres'  draws on a 320x180 buffer, then scales it up with hard edges (HD low-fi and Pixel)
// Coordinates are always logical px (960x540).
//
//   const g = kit.begin(renderer)   // a 2D context in logical px
//   ... draw the world with g ...
//   kit.end()                       // lowres: copy the buffer to the screen
//   kit.text('Score 10', 20, 40)    // HUD text after end(), so it stays sharp
import { VW, VH, SC, ctx, mk, onChange } from './core.js';

export const LW = 320, LH = 180;           // low-res buffer
const low = mk(LW, LH, () => {});
const lx = low.getContext('2d');
let lowOn = false;

export function begin(renderer) {
  lowOn = renderer === 'lowres';
  if (lowOn) { lx.setTransform(LW / VW, 0, 0, LH / VH, 0, 0); lx.imageSmoothingEnabled = false; return lx; }
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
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
// A dimmed card with a title and lines, for pause, win and lose screens
export function card(title, lines = [], fill = '#ffe066') {
  ctx.fillStyle = 'rgba(6,12,30,0.55)'; ctx.fillRect(0, 0, VW, VH);
  text(title, VW / 2, VH / 2 - 30, 56, fill, 'center');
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
// draw a cached sprite centred on (x, y) in logical px
export function put(g, spr, x, y, flip = false) {
  const w = spr.width / 2, h = spr.height / 2;
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.drawImage(spr, -w / 2, -h / 2, w, h); g.restore();
}
