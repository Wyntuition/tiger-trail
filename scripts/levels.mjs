#!/usr/bin/env node
// Shows the levels of a platformer: each map with the way of a good player on it, how long it takes, the hardest jumps,
// and what is wrong. Use it while you make a level. It asks js/platform/way.js, as the QA check way.* does.
// Usage: node scripts/levels.mjs [scene] [--level 2] [--wide 110]
//   ,  the way of a good player     !  a place with no way to the goal     ?  a thing that nobody can reach
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './qa/lib/browser.mjs';
import { serve } from './qa/lib/server.mjs';
import { sceneFiles } from './qa/select.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2);
const opt = (name, or) => { const i = args.indexOf(name); return i >= 0 ? Number(args.splice(i, 2)[1]) : or; };
const one = opt('--level', 0), wide = opt('--wide', 110), scenes = args.length ? args : Object.keys(sceneFiles(ROOT));

// in the page: what way.js knows about a level, and one run of its player (with no foes)
async function look(level) {
  const s = window.game.current, { newBody, move } = await import('./js/platform/body.js');
  const { map, feel, size, start, goal, things = [] } = s.course(level), way = window.game.way(level), report = way.report(), path = [];
  const hero = newBody(...start, ...(size || []));
  let held = false, sec = null;
  for (let i = 0; i < 60 * 300 && report.ok && sec === null; i++) {
    const p = way.play(hero);
    move(hero, map, feel, { dir: p.dir, hit: p.jump && !held, hold: p.jump, down: p.down });
    held = p.jump;
    path.push([Math.floor(hero.x / map.tile), Math.floor((hero.y - hero.h / 2) / map.tile)]);
    if (hero.floor && Math.hypot(hero.x - goal[0], hero.y - goal[1]) < map.tile) sec = i / 60;
  }
  const missed = report.missed.map((o) => [Math.floor(o.x / map.tile), Math.floor(o.y / map.tile)]);
  return { ...report, name: ((s.levels || [])[level] || {}).name || 'the level', rows: map.rows, path, things: things.length, missed };
}
function show(level, w) {
  const text = w.rows.map((r) => [...r.padEnd(w.rows[0].length, '.')]);
  const put = (list, letter, on = '.') => { for (const [c, r] of list) if (text[r] && on.includes(text[r][c])) text[r][c] = letter; };
  put(w.path, ',');
  const home = w.sec < 1e6;
  put([...(home ? w.stuck : [w.far]), ...w.traps].map(([c, r]) => [c, r - 1]), '!', '.,');
  for (const [c, r] of w.missed) if (text[r]) text[r][c] = '?';
  console.log(`\nLevel ${level + 1}, ${w.name}: ${text[0].length} x ${text.length} tiles`);
  for (let from = 0; from < text[0].length; from += wide) {
    let marks = '';
    for (let c = from; c < Math.min(from + wide, text[0].length); c += 10) marks += String(c).padEnd(10);
    console.log(`\n   ${marks}\n${text.map((r, y) => `${String(y).padStart(2)} ${r.slice(from, from + wide).join('')}`).join('\n')}`);
  }
  const at = (list) => list.map(([c, r]) => `${c},${r}`).join('  '), hard = [...w.jumps].sort((a, b) => a.steps - b.steps).slice(0, 6);
  console.log(home ? `\nA good player needs ${w.sec.toFixed(1)} s. The way has ${w.jumps.length} jumps.` : `\nNOBODY CAN GET TO THE GOAL, only to ${at([w.far])} (the ! on the map).`);
  if (hard.length) console.log(`The hardest jumps (column,row: how many steps the right moment is long, 60 = 1 s): ${hard.map((j) => `${j.c},${j.r}: ${j.steps}`).join('  ')}`);
  if (home && w.stuck.length) console.log(`NO WAY TO THE GOAL from: ${at(w.stuck)}`);
  if (w.traps.length) console.log(`NO WAY OUT (none of our jumps comes there, but a player can): ${at(w.traps)}`);
  if (home && w.missed.length) console.log(`OUT OF REACH: ${at(w.missed)}`);
  if (w.ok && !w.traps.length) console.log(`Nobody gets stuck, and all ${w.things} things can be reached.`);
}

const srv = await serve(ROOT), browser = await launch();
let bad = 0, any = false;
for (const id of scenes) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto(`${srv.url}?test=1&mode=${id}`);
  await page.waitForFunction(() => window.game?.ready, null, { timeout: 40000 });
  const count = await page.evaluate(() => (window.game.current.course ? (window.game.current.levels || [0]).length : 0));
  for (let i = 0; i < count; i++) {
    if (one && one !== i + 1) continue;
    const w = await page.evaluate(look, i);
    any = true;
    show(i, w);
    if (!w.ok || w.traps.length) bad++;
  }
  await page.close();
}
if (!any) console.log('No scene here has course(level), so there is no map to show: see js/platform/way.js');
await browser.close();
srv.close();
process.exitCode = bad ? 1 : 0;
