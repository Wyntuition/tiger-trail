// QA bots: one per scene (scripts/qa/qa.mjs runs them). Each function runs INSIDE the page,
// so it can use only window.game (see js/platform/test.js) and must not use outside variables.
//   win(): play the scene to a win. Return { ok, detail }.
//   idle() (optional): the default checks that 120 s of doing nothing does not win.
// Keep bots simple: they prove the scene can be won, not that they play well.
export default {
  play: {
    win() {
      const g = window.game;
      g.reset();
      for (let i = 0; i < 60 * 90 && !g.state.over; i++) {
        const s = g.state, px = s.x + 160;
        const near = s.rocks.some((r) => r.x - px > 20 && r.x - px < 60);
        if (near && s.onGround) g.tap();
        g.step(1);
      }
      const s = g.state;
      return { ok: s.over === 'won', detail: `${s.over || 'still playing'} after ${g.time.toFixed(1)} s, score ${s.score}, hearts ${s.hearts}` };
    },
  },
};
