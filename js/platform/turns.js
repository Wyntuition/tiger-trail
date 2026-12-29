// Turns: for board, card and other games where players go one after the other. Plain data, so it can
// live in a scene's state and a test can copy it.
//
//   st.turn = turns.start(3)                 // player 0 is the person, 1 and 2 are computers
//   each step:
//     const who = turns.ready(st.turn);      // -1 while an animation or a computer "thinks"
//     if (who === 0 && pressed) { play(0); turns.next(st.turn); }
//     if (who > 0) { play(who); turns.next(st.turn); }
//   turns.wait(st.turn, 30)                  // hold the game for 30 steps, for an animation
export function start(players, { think = 45, first = 0 } = {}) {
  return { players, think, now: first, hold: first === 0 ? 0 : think, round: 1, skip: Array(players).fill(0) };
}
export function ready(t) {
  if (t.hold > 0) { t.hold--; return -1; }
  return t.now;
}
export function wait(t, steps) { t.hold = Math.max(t.hold, steps); }
// a player who must miss turns: t.skip[player] = how many
export function next(t) {
  do {
    t.now = (t.now + 1) % t.players;
    if (t.now === 0) t.round++;
    if (!t.skip[t.now]) break;
    t.skip[t.now]--;
  } while (true);
  if (t.now !== 0) t.hold = Math.max(t.hold, t.think);
}
