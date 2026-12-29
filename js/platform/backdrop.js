// A 2D place with depth: sky, sun or moon, stars, clouds, and hills that get paler with the distance.
//   const place = backdrop({
//     sky: ['#27275c', '#c9688a', '#ffd3a0'],          // top, middle, horizon
//     hills: ['#b9718f', '#7d4f82', '#4a3868', '#2a2549'],   // far to near
//     sun: { x: 0.68, y: 0.5, r: 44, colour: '#fff0c9' },    // x, y: parts of the sky. Leave out for no sun
//     stars: 0.5, clouds: 0.6, trees: true, seed: 3,
//   });
//   place(g, cam, ground)    in draw(), after kit.begin(): everything above y = ground, for a camera at x = cam
// Looks only. It fills every screen shape: the hills grow with the height of the sky.
import * as core from './core.js';
import { mk, rng } from './core.js';
import { place } from './kit.js';

let puff = null; // one soft cloud, made once
function cloud() {
  return puff ??= mk(360, 120, (g) => {
    const r = rng(5);
    for (let i = 0; i < 26; i++) {
      const x = 60 + r() * 240, y = 78 - Math.sin((x - 60) / 240 * Math.PI) * 34 * r(), s = 18 + r() * 30;
      const f = g.createRadialGradient(x, y, 0, x, y, s);
      f.addColorStop(0, 'rgba(255,255,255,.17)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2);
    }
  });
}
// a colour between two: mix('#112233', '#ffffff', 0.5)
export function mix(a, b, k) {
  const n = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), p = n(a), q = n(b);
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

export function backdrop({ sky, hills, sun = null, stars = 0, clouds = 0, trees = false, seed = 1 }) {
  const r = rng(seed * 97 + 5), n = hills.length;
  const dots = Array.from({ length: Math.round(110 * stars) }, () => [r(), r() ** 1.4, 0.6 + r() * 1.3, r() * 6]);
  const puffs = Array.from({ length: Math.round(9 * clouds) }, () => [r(), 0.08 + r() * 0.55, 0.7 + r() * 1.1, 0.4 + r() * 0.6]);
  const waves = hills.map(() => [r() * 9, r() * 9, r() * 9, 0.8 + r() * 0.5]);
  let time = 0, still = {};
  // the sky and the sun stand still, so they are one picture for each size of the screen
  function behind(VW, SC, ground) {
    const key = `${VW} ${SC} ${ground}`, low = ground + 2;
    if (still.key === key) return still.pic;
    return (still = { key, pic: mk(VW * SC, low * SC, (g) => {
      g.scale(SC, SC);
      const s = g.createLinearGradient(0, 0, 0, low);
      s.addColorStop(0, sky[0]); s.addColorStop(0.58, sky[1]); s.addColorStop(1, sky[2]);
      g.fillStyle = s; g.fillRect(0, 0, VW + 2, low + 2);
      if (!sun) return;
      const x = sun.x * VW, y = sun.y * ground, f = g.createRadialGradient(x, y, sun.r * 0.6, x, y, sun.r * 6);
      f.addColorStop(0, sun.colour); f.addColorStop(0.12, sun.colour + '99'); f.addColorStop(0.4, sun.colour + '2e'); f.addColorStop(1, sun.colour + '00');
      g.fillStyle = f; g.fillRect(x - sun.r * 6, y - sun.r * 6, sun.r * 12, sun.r * 12);
      g.fillStyle = sun.colour; g.beginPath(); g.arc(x, y, sun.r, 0, 7); g.fill();
    }) }).pic;
  }
  return (g, cam, foot) => {
    const ground = Math.round(foot), { VW, SC } = core, tall = Math.min(ground, 1000), low = ground + 2;
    time += core.dt;
    place(g, behind(VW, SC, ground), 0, 0);
    g.fillStyle = '#fff';
    for (const [x, y, size, k] of dots) {
      if (sun && Math.hypot((x - sun.x) * VW, y * ground * 0.8 - sun.y * ground) < sun.r + 2) continue; // no star in front of the moon
      g.globalAlpha = (0.45 + 0.4 * Math.sin(time * 1.6 + k)) * (1 - y);
      g.fillRect(x * VW, y * ground * 0.8, size, size);
    }
    for (const [x, y, size, k] of puffs) {
      const w = 360 * size, span = VW + w, at = ((x * span - cam * 0.03 * k - time * 5 * k) % span + span) % span - w;
      g.globalAlpha = k; g.drawImage(cloud(), at, y * ground * 0.8, w, 120 * size);
    }
    g.globalAlpha = 1;
    hills.forEach((colour, i) => {
      const near = (i + 1) / n, wide = 210 + 260 * (1 - near), top = tall * (0.46 - 0.33 * near), [a, b, c, k] = waves[i], move = cam * 0.42 * near ** 1.7;
      const y = (x) => {
        const u = (x + move) / wide;
        return ground - top * (0.62 + k * (0.3 * Math.sin(u + a) + 0.16 * Math.sin(u * 2.3 + b)) + 0.05 * Math.sin(u * 6.1 + c));
      };
      const fill = g.createLinearGradient(0, ground - top * 1.2, 0, low);
      fill.addColorStop(0, colour); fill.addColorStop(1, mix(colour, sky[2], 0.55 * (1 - near) + 0.12));
      g.fillStyle = fill; g.beginPath(); g.moveTo(-20, low);
      for (let x = -20; x <= VW + 20; x += 14) g.lineTo(x, y(x));
      g.lineTo(VW + 20, low); g.closePath(); g.fill();
      // the light on the ridge
      g.strokeStyle = mix(colour, sky[2], 0.45); g.globalAlpha = 0.5; g.lineWidth = 1.5; g.beginPath();
      for (let x = -20; x <= VW + 20; x += 14) if (x < 0) g.moveTo(x, y(x)); else g.lineTo(x, y(x));
      g.stroke(); g.globalAlpha = 1;
      if (!trees || i < n - 2) return;
      // fir trees on the two near ridges
      const step = 26 + 20 * near, first = Math.floor(move / step) - 1;
      g.fillStyle = colour; g.beginPath();
      for (let t = first; t * step - move < VW + 40; t++) {
        const f = Math.abs(Math.sin(t * 127.1 + i * 31) * 43758.5) % 1;
        if (f < 0.45) continue;
        const x = t * step - move + f * 14, h = (16 + 30 * f) * (0.6 + near * 0.7), foot = y(x) + 4;
        g.moveTo(x - h * 0.22, foot); g.lineTo(x, foot - h); g.lineTo(x + h * 0.22, foot);
      }
      g.fill();
    });
  };
}
