// The browser for the tools: Playwright from the game, from here, or from the computer. 3D is drawn without a graphics card.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
async function playwright() {
  try { return await import('playwright'); } catch (_) { /* try the others */ }
  for (const p of [HERE, process.cwd(), '/usr/lib/node_modules', '/usr/local/lib/node_modules']) { try { return createRequire(join(p, 'x.js'))('playwright'); } catch (_) { /* next */ } }
  throw new Error('Playwright not found. Run: cd scripts/qa && npm i && npx playwright install chromium');
}
// 3D is slow without a graphics card, and most tests look only at the state and at the page. For addInitScript: as long as
// window.blind is true, nothing is drawn, but every other call to the graphics card still happens.
export function blindfold(blind) {
  window.blind = blind;
  const card = WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const real = card[name];
    card[name] = function draw(...a) { if (!window.blind) real.apply(this, a); };
  }
}
export async function launch() {
  const { chromium } = await playwright();
  return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}
