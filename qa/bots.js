// QA bots: one per scene (scripts/qa/qa.mjs runs them). Each function runs INSIDE the page,
// so it can use only g (window.game, see js/platform/test.js) and its own variables.
//   act(g): called every step. Look at g.state and play, as a good player would.
//           The QA run also plays it late and with missed presses, as a beginner would (players.js).
//   keys:   what a player presses who does not look
//   fair:   (optional) limits for the player test, see scripts/qa/README.md
// g.extra comes from js/game.js: it knows the right answers, and which of the two cards goes further.
export default {
  trail: {
    keys: ['UI:c0', 'UI:c1', 'UI:track', 'UI:auto', 'UI:a0', 'UI:a1', 'UI:a2', 'UI:go', 'UI:read'],
    // A board game with luck: a good player wins most games, not all. Points come once in a few cards
    fair: { careful: 0.6, quiet: 75, seconds: 400, runs: 10 },
    act(g) {
      const st = g.state, { right, card } = g.extra;
      if (st.t % 40) return; // a person reads first
      if (st.card) { g.ui(st.card.main ? st.card.main.id : right(st)); return; }
      if (st.phase === 'track' && st.goal && !st.auto) g.ui('auto');
      if (st.phase === 'choose') g.ui(st.sky.kind === 'track' && st.goal ? 'track' : card(st));
    },
  },
};
