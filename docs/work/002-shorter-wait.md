# 002: Wait less between two cards

- **Status:** needs justification
- **Priority:** medium
- **Spec:** docs/specs/trail.md
- **Depends on:** 001
- **PR:**

## Why

Between two cards a player waits about 16 seconds (the longest wait is 22 seconds), because all three tigers walk to their
places. It was the same in the first version. The owner was asked on 2026-12-29 if that is too slow.

## What

One of these, or two:

- The tigers trot when the way is long.
- The cards come back as soon as the player's own tiger is there. The rivals still walk.
- A press on the picture brings everybody to the end of the walk.

## Done when

- The middle of the waits is 8 seconds or less, and the walk still looks real (`node qa/feet.mjs`).
