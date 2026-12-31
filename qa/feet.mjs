// Measures how far a foot slides while it stands on the ground: a tiger walks, trots and runs.
// The tigers in the game are smaller than this one (0.82), so 7.3 m a second here is 6 there. Run: node qa/feet.mjs
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../scripts/qa/lib/browser.mjs';
import { serve } from '../scripts/qa/lib/server.mjs';

const MOST = 0.06; // of the speed of the body, in the middle of all steps
const srv = await serve(resolve(dirname(fileURLToPath(import.meta.url)), '..')), browser = await launch(), page = await browser.newPage();
await page.goto(`${srv.url}?test=1`);
const rows = await page.evaluate(async () => {
  const { makeTiger } = await import('./js/trail/tiger.js');
  const { newWalker, walk } = await import('./js/platform/3d/walker.js');
  const flat = { height: () => 0 }, FPS = 60, out = [];
  for (const want of [1, 1.95, 3.7, 5.5, 7.3]) {
    const tiger = makeTiger('bengal', 3, 4), b = newWalker(0, 0, 0, flat), last = new Map(), slides = [], high = [], v = tiger.position.clone();
    for (let i = 0; i < FPS * 7; i++) {
      walk(b, flat, 0, want);
      tiger.position.set(b.x, b.y, b.z);
      tiger.rotation.y = b.heading;
      tiger.userData.update(1 / FPS, b.speed, b.turn);
      tiger.updateMatrixWorld(true);
      for (const leg of tiger.userData.legs) {
        leg.foot.getWorldPosition(v);
        const was = last.get(leg.k);
        if (i > FPS * 4 && leg.down && was.down) slides.push(Math.hypot(v.x - was.x, v.z - was.z) * FPS / b.speed);
        if (i > FPS * 4 && leg.down) high.push(v.y);
        last.set(leg.k, { x: v.x, z: v.z, down: leg.down });
      }
    }
    slides.sort((p, q) => p - q);
    const at = (part) => +slides[Math.floor(slides.length * part)].toFixed(3);
    out.push({ speed: +b.speed.toFixed(2), middle: at(0.5), 'nine of ten': at(0.9), low: +Math.min(...high).toFixed(3), high: +Math.max(...high).toFixed(3) });
  }
  return out;
});
console.table(rows);
await browser.close();
srv.close();
const ok = rows.every((r) => r.middle < MOST);
console.log(ok ? 'PASS: a foot on the ground slides less than 6% of the speed' : 'FAIL: the feet slide');
process.exit(ok ? 0 : 1);
