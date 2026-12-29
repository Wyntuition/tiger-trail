# 001: Put the game on the platform

- **Status:** done
- **Priority:** high
- **Spec:** new: docs/specs/trail.md
- **Depends on:** none
- **PR:** https://github.com/Wyntuition/tiger-trail/pull/1

## Why

The first version (`prototype/` on the branch `claude/vision-prototype`) looks right, but it draws four times more than a phone
should, it loads Three.js from another site, and it has no pause, no saved game and few tests.

## What

- The same rules, facts, tigers and world, on platform 0.6.0 of the game factory.
- New for the player: a pause screen, stars, badges, best runs with names, a game that is still there when the page closes,
  keys and mouse everywhere, and a sound that stops when the player looks at another page.
- Lighter with the same look: 0.21 to 0.42 million triangles on a phone (before: 1.2 to 1.6), 0.52 to 0.96 million on a
  computer (before: 1.9 to 3.3).
- The best score of the first version becomes the first best run.

## Done when

- 20,000 games with the same cards end in the same way in both versions. (Yes.)
- The pictures of all four climates look the same side by side. (Yes.)
- The full QA has no FAIL. (Yes: 35 of 35.)
