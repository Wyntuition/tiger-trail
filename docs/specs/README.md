# Specs

A spec says what a scene **does**: its rules, controls, parts and the checks that prove it
works. One file per scene: `docs/specs/<id>.md` (the id is the scene id, the same as
`?mode=<id>` and the file name `js/scenes/<id>.js`). The code is how it works; the spec is what it must do.
QA check `sync.specs` fails when a scene has no spec.

| Scene | Spec |
|---|---|
| Tiger Trail | [trail.md](trail.md) |

Things that all scenes share (menu, styles, packs, phone layout) go in [shared.md](shared.md).

## New work

1. **Ticket first.** Make a ticket in [docs/work/](../work/README.md). It says why and what.
2. **Spec next.** For a new scene, copy the template below to `docs/specs/<id>.md`. For a change,
   edit the spec and add a line under "Changes" with the date and the ticket number. Set **Status** to `draft`.
3. **Agree.** The spec change is the first commit of the PR (`docs(spec): ...`). For a new scene
   or a big rule change, the owner reads the spec before the code is written.
4. **Build and test.** Write the code. Add the checks the spec lists under "Acceptance checks".
   A new scene needs a bot in `qa/bots.js`.
5. **Guide.** Update `guides/guides.json` (and `guides/img/`). A change a player can see is not
   done without it. If no guide change is needed, say so in the PR: `Guide: no change (why)`.
6. **Done.** Set **Status** to `as built`.

## Template

```markdown
# Name (`id`)

- **Status:** draft
- **Ticket:** docs/work/NNN-short-name.md
- **Player guide:** `guides/guides.json`, mode `id`
- **Code:** `js/scenes/id.js`

## What it is

One or two sentences: the kind of game and the goal.

## Controls

- Keyboard:
- Phone:

## Rules

Numbers, not words like "fast": speeds, sizes, times, scores, how to win, how to lose.

## Screen

What the HUD shows and where. The end cards.

## Acceptance checks

- `render.id`, `perf.id`
- `gameplay.id`: what the bot does to win.
- `gameplay.id.idle`: doing nothing does not win.

## Changes

- YYYY-MM-DD (NNN): what changed.
```
