# 002: Wait less between two cards

- **Status:** done
- **Priority:** medium
- **Spec:** docs/specs/trail.md
- **Depends on:** 001
- **PR:** https://github.com/Wyntuition/tiger-trail/pull/3

## Why

Between two cards a player waits about 16 seconds (the longest wait is 22 seconds), because all three tigers walk to their
places. It was the same in the first version. The owner was asked on 2026-12-29 if that is too slow, and said "go" on 2026-12-31.

## What

- The cards come back as soon as the player's own tiger is there, or when the player has read a sign. The rivals still walk.
- The tigers run when the way is long.
- Not built: a press on the picture that brings everybody to the end of the walk. The wait is short enough without it.

## Done when

- The middle of the waits is 8 seconds or less, and the walk still looks real (`node qa/feet.mjs`).
- `node qa/waits.mjs` measures it. Before: 12.2 seconds for all waits, 16.2 from card to card. Now, with the faster tigers: 5.3 and 7.5.
