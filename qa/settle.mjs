// A rival that is still on its way when you play again gets its points at that moment. This plays as fast as it can and
// checks after each step that every sign and every question counts exactly once. Run: node qa/settle.mjs [games]
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blindfold, launch } from '../scripts/qa/lib/browser.mjs';
import { serve } from '../scripts/qa/lib/server.mjs';

const games = Number(process.argv[2] || 12), srv = await serve(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const browser = await launch(), page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.addInitScript(blindfold, true);
await page.goto(`${srv.url}?test=1`);
await page.waitForFunction(() => window.game && window.game.extra, null, { timeout: 60000 });
const { bad, seen } = await page.evaluate(async (count) => {
  const { TILES } = await import(new URL('js/trail/rules.js', document.baseURI).href);
  const g = window.game, { right, card } = g.extra, bad = [];
  const seen = { 'question not reached': 0, 'sign on its way': 0, 'sign after a walk': 0, 'sign already counted': 0 };
  const toFind = (job) => (job && job.kind === 'sign' && !(job.wait > 0) ? job.points : 0);
  const toAsk = (job) => (job && job.kind === 'walk' && job.special === 'tiger' ? 1 : 0);
  for (let n = 1; n <= count; n++) {
    g.reset(n);
    g.step(2);
    const tile = [0, 0, 0], cards = [0, 0, 0];
    const play = (id) => {
      for (const { job } of g.state.tigers.slice(1)) {
        if (!job) continue;
        if (toAsk(job)) seen['question not reached']++;
        if (toFind(job)) seen['sign on its way']++;
        if (toFind(job.then)) seen['sign after a walk']++;
        if (job.kind === 'sign' && job.wait > 0) seen['sign already counted']++;
      }
      g.ui(id);
    };
    while (!g.state.over && g.state.t < 60 * 900 && bad.length < 5) {
      const st = g.state;
      if (st.card && st.t - st.card.at > 12) {
        if (!st.card.main) g.ui(right(st)); else g.ui(st.card.main.id);
      } else if (st.phase === 'track' && st.goal && !st.auto) g.ui('auto');
      else if (st.phase === 'choose' && !st.card) play(st.sky.kind === 'track' && st.goal ? 'track' : card(st));
      g.step(1);
      const now = g.state;
      if (now.over || now.phase === 'over') continue;
      for (const i of [1, 2]) {
        const b = now.tigers[i], p = now.g.players[i], { job } = b;
        if (p.tile !== tile[i]) { tile[i] = p.tile; if (TILES[p.tile].special === 'tiger') cards[i]++; }
        const points = b.points + toFind(job) + toFind(job && job.then), asked = p.asked + toAsk(job), at = `game ${n}, step ${now.t}, ${p.name}`;
        if (points !== p.score) bad.push(`${at}: ${points} points shown or on the way, the rules say ${p.score}`);
        if (asked !== cards[i]) bad.push(`${at}: ${asked} questions asked or on the way, but ${cards[i]} spaces with a paw`);
      }
    }
    if (!g.state.over) bad.push(`game ${n} does not end`);
  }
  return { bad, seen };
}, games);
await browser.close();
srv.close();
console.table(seen);
for (const [name, times] of Object.entries(seen)) if (!times) bad.push(`no game had this case: ${name}`);
console.log(bad.length ? `FAIL: ${bad.slice(0, 5).join('\n')}` : 'PASS: each sign and each question of a rival counts exactly once');
process.exit(bad.length ? 1 : 0);
