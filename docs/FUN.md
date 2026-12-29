# What makes our games good

What we learned from the owner and from every game so far. Read it before you build a scene, and again before you show one.
The right side says which check looks at it. "You" = no check can: play it on a phone.

| Rule | Who looks |
|---|---|
| **One move that feels good.** Build it first, with plain shapes. Do not add a second one to hide a weak first one. | you |
| **The first touch works.** The hero moves in the same step as the finger. No tap is lost: a little early or late still counts. | `touch.*`, you |
| **One finger is enough.** The finger can be anywhere, so it never covers the hero. A finger that steers stays on the screen, so "hold" is never a move there. | `touch.*` |
| **Nobody reads help text.** Show a short prompt at the moment of need (`run.teach`), until the player did it two times. | you |
| **Skill changes the result.** A careful player wins. Pressing without looking does worse. Doing nothing never wins. | `players.*`, `gameplay.*.idle` |
| **A beginner gets time.** The first level is safe at the start and lets a beginner play 8 s or more. Easy, Normal and Hard for the rest. | `players.*` |
| **No empty seconds.** A good player gets points, a catch or a near miss at least every 8 s. | `players.*` |
| **The safe way and the way that pays meet.** Put the reward on the line of a good move, or next to the danger. | you |
| **Points have a name.** Points come only for what the player does, with a word: "Close!", "Middle!". | you |
| **Playing well changes the world.** A multiplier, more music, more light. A mistake takes it away. | you |
| **Say why you lost,** and let the player go on from half way. The result shows what is new: a star, a badge, a place in the list. | `end.*` |
| **Gold is good, red is bad.** Always. Danger is easy to see before it is near. | you |
| **Few words,** and never over the hero. | you |
| **You feel a hit and a catch:** a sound, sparks, a small shake. You can see that you go fast. | you |
| **A reason to come back:** levels, stars, best runs with names. A run is a little new each time, or a course to learn. | `end.*`, `screens.best` |
| **The player chooses:** this way or that way, near and safe or far and worth more. A game where you only press at the right time is boring. | you |
| **Somebody to beat.** A rival, a clock or your best run next to you makes a race of it, and that is more exciting. | you |
| **It is as good on a computer.** The same game fills a small window, a full screen and half of one. Words grow with the window. Keys and the mouse both play it. | `computer.*`, `mouse.*`, `keys.*` |
| **It moves evenly,** also on a screen with 120 or 144 pictures a second, and it never stops for a moment. | `smooth.*`, `hitch.*` |
| **It is a game you want to look at.** Depth, light and a clear hero. Flat shapes are for the first day. | you |
| **A run is never lost** to a call, a pause or a reload. | `kept.*`, `screens.pause` |

What the owner says about this game goes in [feedback.md](feedback.md). When a line there is true for every game, add it here
in the factory repo too (`template/docs/FUN.md`).
