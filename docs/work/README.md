# Work tracking

Tickets for this game live here, one Markdown file per ticket.

## How to add a ticket

1. Copy the template below into `docs/work/NNN-short-name.md`. Use the next free number.
2. Fill in the fields. Keep it short. Name the spec it changes (`docs/specs/<scene>.md`).
3. Add one line to the table at the end of this file.
4. The branch, the worktree and the PR use the number: `feat/NNN-short-name`.

## Fields

- **Status:** `idea`, `needs justification`, `todo`, `doing`, `done` or `dropped`.
  - `needs justification`: do no part of it until someone writes down why it is needed and the owner agrees.
- **Priority:** `high`, `medium` or `low`.
- **Spec:** the spec file(s) this ticket changes, or `new: docs/specs/<id>.md`.
- **Depends on:** what must be finished first, or "none".
- **PR:** the PR link, once there is one.

## Template

```markdown
# NNN: Title

- **Status:** idea
- **Priority:** low
- **Spec:** docs/specs/<scene>.md
- **Depends on:** none
- **PR:**

## Why

What problem this solves.

## What

What to do. A short list is fine.

## Done when

- The spec says the new rules, and its Status is `as built`.
- The player guide (`guides/guides.json`) says what a player sees, or the PR says why not.
- `node scripts/qa/qa.mjs --tier changed` has 0 FAIL, with new checks for new rules.
- (add the things specific to this ticket)
```

## Tickets

| # | Title | Status | Priority |
|---|---|---|---|
| [001](001-on-the-platform.md) | Put the game on the platform | done | high |
| [002](002-shorter-wait.md) | Wait less between two cards | done | medium |
| [003](003-all-nine-tigers.md) | All nine tigers | idea | low |
| [004](004-real-phone.md) | Play it on a real phone | todo | high |
| [005](005-how-to-play-first.md) | Say how to play before the game starts | done | high |
| [006](006-clear-board.md) | A clear board game, and a clear view in plants | doing | high |
