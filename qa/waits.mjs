// Measures how long the player waits between two things to press, when they press at once. Run: node qa/waits.mjs [games]
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blindfold, launch } from '../scripts/qa/lib/browser.mjs';
import { serve } from '../scripts/qa/lib/server.mjs';

const MIDDLE = 8; // seconds
const games = Number(process.argv[2] || 6), srv = await serve(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const browser = await launch(), page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.addInitScript(blindfold, true);
await page.goto(`${srv.url}?test=1`);
await page.waitForFunction(() => window.game && window.game.extra, null, { timeout: 60000 });
const list = await page.evaluate((count) => {
  const g = window.game, { right, card } = g.extra, out = [];
  for (let n = 0; n < count; n++) {
    let from = '', since = 0;
    const press = (name, id) => { if (from) out.push([`${from} -> ${name}`, (g.state.t - since) / 60]); g.ui(id); from = name; since = g.state.t; };
    g.reset(n + 1);
    g.step(2);
    while (!g.state.over && g.state.t < 60 * 900) {
      const st = g.state;
      if (st.card && st.t - st.card.at > 12) {
        if (!st.card.main) press('question', right(st)); else if (st.card.main.id === 'read') press('sign', 'read'); else g.ui('go');
      } else if (st.phase === 'track' && st.goal && !st.auto) g.ui('auto');
      else if (st.phase === 'choose' && !st.card) { if (st.sky.kind === 'track' && st.goal) press('track', 'track'); else press('card', card(st)); }
      g.step(1);
    }
    if (!g.state.over) out.push(['a game that does not end', 900]);
  }
  return out;
}, games);
await browser.close();
srv.close();
const by = { all: [] };
for (const [name, s] of list) { by.all.push(s); (by[name] ||= []).push(s); }
const middle = (v) => v[Math.floor(v.length / 2)], rows = {};
for (const [name, v] of Object.entries(by)) { v.sort((a, b) => a - b); rows[name] = { times: v.length, middle: +middle(v).toFixed(1), longest: +v.at(-1).toFixed(1) }; }
console.table(rows);
const stuck = list.some(([name]) => name.startsWith('a game')), ok = !stuck && rows.all.middle <= MIDDLE;
console.log(stuck ? 'FAIL: a game does not end' : ok ? `PASS: the middle of the waits is ${MIDDLE} seconds or less` : `FAIL: the middle of the waits is more than ${MIDDLE} seconds`);
process.exit(ok ? 0 : 1);
