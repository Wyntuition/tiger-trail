# Hop (`play`)

- **Status:** as built
- **Ticket:** none (starter scene from the game factory)
- **Player guide:** `guides/guides.json`, mode `play`
- **Code:** `js/scenes/play.js`

## What it is

A one-button side scroller. The hero runs right by itself; the player only jumps.

## Controls

- Keyboard: Space, Up or W jumps. After the end card, Space plays again.
- Phone: tap anywhere jumps (tap mode).

## Rules

- Speed 6 px per step. Jump speed -15.5, gravity 0.9 per step. Jump only from the ground.
- Rocks and coins come from `rng(seed)`: the same seed gives the same course.
- A rock hit takes one heart, then 1 s of no hits. 3 hearts. 0 hearts: `over = 'lost'`.
- A coin is 10 points. At the flag (x = 6000): `over = 'won'`, plus 50 points per heart left.

## Screen

Score top left with a distance bar under it, hearts top right. A card on win and on lose.

## Acceptance checks

- `render.play`, `perf.play`
- `gameplay.play`: the bot jumps each rock and reaches the flag.
- `gameplay.play.idle`: doing nothing loses (3 rock hits) and never wins.

## Changes

- Starter scene from the game factory.
