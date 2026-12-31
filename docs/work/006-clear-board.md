# 006: A clear board game, and a clear view in plants

- **Status:** doing
- **Priority:** high
- **Spec:** docs/specs/trail.md
- **PR:** https://github.com/Wyntuition/tiger-trail/pull/4

## Why

The owner (2026-12-31): "can you fix the weird graphics overlap when walking into foliage etc?" and "it is unclear how to play the
board game part, enhance".

## What

- Plants: the hole in front of the tiger was made of random dots. Tall grass now lies down. Trees, bushes and rocks in the way are
  drawn as glass (`js/world/look.js`, `js/world/field.js`).
- Board: a strip with all spaces and three pawns, a line for each turn, and cards that say where they go and why.
- The stones with a paw were orange, close to gold, but no card has that colour. They are light now.

## Done when

- No dots in the picture when the tiger is in grass, in a bush or behind a tree.
- `perf.trail` stays under its limits, `hitch.trail` and `inside.trail` pass.
- A new player reads on the screen: whose turn it is, where each card goes, and what the others did.
