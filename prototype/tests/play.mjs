// Plays whole games in a real browser with no drawing, and checks that nothing sticks.
// Run: node tests/play.mjs <module that opens the page> [games]
const { open } = await import(process.argv[2]);
const o = await open('?still&seed=1'), { pg } = o, N = +(process.argv[3] || 4);
const res = await pg.evaluate((games) => {
  const out = [], G = window.__game, $ = (id) => document.getElementById(id);
  $('play').click();
  for (let n = 0; n < games; n++) {
    let t = 0, wait = 0, worst = 0, last = '', tracked = 0, asked = 0;
    while (G.phase !== 'over' && wait < 60) {
      if ($('ask').open) { asked++; $('answers').children[n % 3].click(); $('askok').click(); }
      if ($('fact').open) { tracked++; $('factok').click(); }
      if (G.phase === 'choose') {
        const good = $('weather').dataset.kind === 'track', can = !$('track').disabled;
        if (can && (good || n % 2)) { $('track').click(); $('auto').click(); } else (document.getElementById('hand').children[1].textContent.includes('question') ? document.querySelector('.card[data-i="1"]') : document.querySelector('.card[data-i="0"]')).click();
      }
      window.__step(1); t += 1 / 30;
      const k = `${G.phase}${G.G.round}`; if (k === last) wait += 1 / 30; else { wait = 0; last = k; }
      if (wait > worst) worst = wait;
    }
    window.__step(80);
    out.push({ over: G.phase === 'over', seconds: Math.round(t), rounds: G.G.round + 1, longestStep: +worst.toFixed(1), tracked, asked, scores: G.G.players.map((p) => p.score).join('/'), journal: $('journal').open });
    $('again').click();
  }
  return out;
}, N);
console.table(res);
const ok = res.every((r) => r.over && r.journal && r.longestStep < 45) && !o.errs.length;
console.log(o.errs.join('\n')); console.log(ok ? 'PASS' : 'FAIL');
await o.close(); process.exit(ok ? 0 : 1);
