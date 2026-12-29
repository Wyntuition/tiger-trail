#!/usr/bin/env node
// Pictures for the player guide. The bot of each scene (qa/bots.js) plays the real game, and this takes one picture of
// each level. Usage: node scripts/shots.mjs [scene ...] [--at 14]
//   --at  how many seconds into the run (default 14). When a picture shows a dull moment, try another number.
// It writes guides/img/<scene>-<level>.webp and the "shots" of the scene in guides/guides.json. Then look at them.
// It also writes guides/img/<scene>-card.webp, with no words on it. In a game with several scenes the home screen can
// show it:  pic: 'guides/img/<scene>-card.webp'  in the scene.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blindfold, launch } from './qa/lib/browser.mjs';
import { serve } from './qa/lib/server.mjs';
import { sceneFiles } from './qa/select.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), GUIDE = join(ROOT, 'guides/guides.json'), IMG = join(ROOT, 'guides/img');
const args = process.argv.slice(2), i = args.indexOf('--at'), at = i >= 0 ? Number(args.splice(i, 2)[1]) : 14;
const bots = existsSync(join(ROOT, 'qa/bots.js')) ? (await import(pathToFileURL(join(ROOT, 'qa/bots.js')).href)).default : {};
const scenes = args.length ? args : Object.keys(sceneFiles(ROOT));

// in the page: play the level, let the old words go, then go on for a moment, so that the picture shows real play
async function ride([id, level, at]) {
  const g = window.game, act = (await import('./qa/bots.js')).default[id]?.act || (() => {});
  const on = (n) => { for (let k = 0; k < n && !g.state.over; k++) { act(g); g.step(1); } };
  window.blind = true; // draw only the last one
  g.setLevel(level); g.reset(5); on(at * 60); g.render();
  await new Promise((ok) => setTimeout(ok, 2600));
  const buttons = () => document.querySelector('#page button:not(:disabled)');
  if (g.current.view === 'page') for (let k = 0; k < 900 && !buttons(); k++) { g.step(1); g.render(); }
  else for (let k = 0; k < 24; k++) { on(1); g.render(); await new Promise(requestAnimationFrame); }
  window.blind = false;
  g.render();
}
async function webp(png) {
  const img = new Image();
  img.src = 'data:image/png;base64,' + png;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return c.toDataURL('image/webp', 0.78).split(',')[1];
}
// change only the "shots" of one game in the text, so the rest of the file stays as somebody wrote it
function put(text, id, shots) {
  const mode = text.indexOf(`"id": "${id}"`), from = text.indexOf('"shots":', mode);
  if (mode < 0 || from < 0) { console.log(`guides.json has no "shots" for ${id}: add ${JSON.stringify(shots)}`); return text; }
  let end = text.indexOf('[', from), depth = 0, quoted = false;
  for (; end < text.length; end++) {
    const c = text[end];
    if (c === '"' && text[end - 1] !== '\\') quoted = !quoted;
    if (!quoted && c === '[') depth++;
    if (!quoted && c === ']' && --depth === 0) break;
  }
  return `${text.slice(0, from)}"shots": [\n${shots.map((s) => `    ${JSON.stringify(s)}`).join(',\n')}\n   ]${text.slice(end + 1)}`;
}

const srv = await serve(ROOT), browser = await launch();
const WORDS = '#hud, #bPause, body:not([data-view=page]) #page'; // what lies on top of a picture
async function save(page, file) {
  const png = await page.screenshot();
  writeFileSync(join(IMG, file), Buffer.from(await page.evaluate(webp, png.toString('base64')), 'base64'));
  console.log(`guides/img/${file}`);
}
mkdirSync(IMG, { recursive: true });
let text = readFileSync(GUIDE, 'utf8');
for (const id of scenes) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await page.addInitScript(blindfold, true);
  await page.goto(`${srv.url}?test=1&mode=${id}`);
  await page.waitForFunction(() => window.game?.ready, null, { timeout: 40000 });
  if (!bots[id]?.act) console.log(`${id}: the bot has no act(g), so nobody plays`);
  const names = await page.evaluate(() => (window.game.current.levels || [{}]).map((l) => l.name)), shots = [];
  for (const [n, name] of names.entries()) {
    await page.evaluate(ride, [id, n, at]);
    const file = `${id}-${n + 1}.webp`;
    await save(page, file);
    shots.push([file, name ? `Level ${n + 1}: ${name}` : 'The game']);
    if (n !== Math.min(1, names.length - 1)) continue;
    // the card: the second level, because it shows more of the game than the first one
    await page.evaluate((q) => { for (const e of document.querySelectorAll(q)) e.style.visibility = 'hidden'; }, WORDS);
    await save(page, `${id}-card.webp`);
    await page.evaluate((q) => { for (const e of document.querySelectorAll(q)) e.style.visibility = ''; }, WORDS);
  }
  text = put(text, id, shots);
  await page.close();
}
writeFileSync(GUIDE, text);
await browser.close();
srv.close();
