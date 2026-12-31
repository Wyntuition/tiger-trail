# 005: Say how to play before the game starts

- **Status:** done
- **Priority:** high
- **Spec:** docs/specs/trail.md

## Why

The owner (2026-12-31): "all the games need a pop up with the core instructions before gameplay starts. Now it is starting as i am
trying to read how to play".

## What

Take platform 0.11.0 (from 0.6.0). It shows a card "How to play" after Play, and the game waits for Start. The words are `aim()` and `how()`
in `js/scenes/trail.js`.

## Done when

`screens.intro` and all other checks pass.
