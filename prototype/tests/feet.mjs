// Measures how much a planted foot slides on flat ground, at each gait. Run: node tests/feet.mjs <opener module>
const { open } = await import(process.argv[2]);
const o = await open('?still&seed=1');
const rows = await o.pg.evaluate(() => {
  document.getElementById('play').click();
  const { me, drive } = window.__game, out = [], V = me.t.position.constructor, v = new V();
  for (const want of [0.8, 1.3, 2.3, 3.5]) {
    const m = me.m; me.t.position.set(-64, 0.6, window.__pathZ(-64)); m.speed = want; m.turn = 0; m.heading = window.__dir(-64);
    const last = new Map(), slip = [], hs = [];
    for (let i = 0; i < 420; i++) {
      const x = me.t.position.x; drive(m, 1 / 120, window.__dir(x + 0.6), want);
      if (i < 200) continue;
      me.t.updateMatrixWorld(true);
      me.t.userData.legs.forEach((L, k) => {
        L.foot.getWorldPosition(v); const p = last.get(k);
        if (L.down && p && p.down) slip.push(Math.hypot(v.x - p.x, v.z - p.z) * 120);
        if (L.down) hs.push(v.y - me.t.position.y);
        last.set(k, { x: v.x, z: v.z, down: L.down });
      });
    }
    slip.sort((a, b) => a - b);
    out.push({ want, speed: +m.speed.toFixed(2), slideMedian: +(slip[slip.length >> 1] / m.speed).toFixed(3), slide90: +(slip[Math.floor(slip.length * 0.9)] / m.speed).toFixed(3), low: +Math.min(...hs).toFixed(3), high: +Math.max(...hs).toFixed(3) });
  }
  return out;
});
console.table(rows);
const ok = rows.every((r) => r.slideMedian < 0.06); console.log(o.errs.join('\n') || '', ok ? 'PASS: slide under 6% of body speed' : 'FAIL');
await o.close(); process.exit(ok ? 0 : 1);
