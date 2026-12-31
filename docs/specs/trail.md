# Tiger Trail (`trail`)

- **Status:** as built
- **Ticket:** [001](../work/001-on-the-platform.md), [006](../work/006-clear-board.md)
- **Player guide:** `guides/guides.json`, mode `trail`
- **Code:** `js/scenes/trail.js` (a round), `js/trail/rules.js` (the board game), `js/trail/walks.js` (how tigers walk),
  `js/trail/picture.js`, `world.js`, `stones.js`, `tiger.js` (what you see), `js/trail/table.js` (cards and points),
  `js/trail/facts.js` (all facts, with their sources), `js/world/` (parts of an outdoor world that know nothing about tigers)

## What it is

A board game on a real trail in 3D. You and two rivals are tigers. You walk home through four climates, and the weather of
each climate decides what is better today: to walk, or to look for a sign of tiger life.

## Controls

- Phone: tap a card. In the wild: a stick comes up under the left thumb, or tap the ground. Drag on the right side to look
  round. Two fingers come nearer.
- Computer: click a card, or 1, 2, 3. In the wild: arrow keys or WASD (Shift runs), or click the ground. Drag to look round,
  the wheel comes nearer.

## Rules

- The trail has 64 spaces in 5 colours. Every sixth space has a paw: there you get a question.
- In each round all three tigers do one thing at the same time: play a card, or look for a sign ("track" in the code).
- You hold 2 cards. A card walks to the next space of its colour, a card with two fields (22%, "Second red") to the second one. Then you get a new card.
- Find a sign: you leave the trail and look for the next sign of this climate. Each tiger can find 3 signs in each climate.
  A sign gives 1 point and 2 new cards. "Follow the scent for me" walks there without you.
- The weather changes after 2 rounds. Weather for walking: a card goes 2 spaces more. Weather for tracking: a sign gives 2 points.
- A question has 3 answers. The right one gives 2 points. The card always says why. A rival is right in 40% of the cases.
- Your cards come back when your own tiger is there, or as soon as you have read a sign. The rivals finish their walk while
  you choose, and run when they are far behind. A tiger runs when the way is
  long (6 m a second), and trots for the last few metres. Only the last round waits for all three. If a rival has not yet come to its
  question or its sign when you play again, it gets the points at that moment.
- The game ends after the round in which the first tiger gets home: 9, 6 and 4 points for the places. Most points win.
- Stars: win; find 6 signs; answer 2 questions right. Badges: First one home, Four climates, A very good nose (9 signs),
  Climate expert (3 right answers, none wrong).

`node qa/balance.mjs` plays 20,000 games: to read the weather must be the best plan, and no plan may be hopeless.
`node qa/waits.mjs` measures the time between two things to press: 8 seconds or less in the middle of all waits.
`node qa/settle.mjs` checks that each sign and each question of a rival that is still on its way counts exactly once.
`node qa/feet.mjs` measures a tiger that walks, trots and runs: a foot on the ground must not slide.

## Screen

Points of the three tigers and the weather top left, Journal and pause top right, the cards at the bottom.
Top middle is the whole board as a strip: 64 spaces in their colours, a dot on a space with a question, a pawn for each tiger, and a
white edge round the two spaces that your cards reach. In the world a light and the name of the card stand over them.

- A space with a paw is light, because no card has its colour.
- One line over the cards says whose turn it is. For a new player it says what a card does, and what the weather changes.
- In good weather for walking a card says "4 + 2 spaces", so that you see why you do not stop on its colour. The cards that the
  weather helps say "Good now".
- Only the card that you played is replaced: it goes away, the others stay in place, and the new one comes in with "New" on it.
  After a sign both colour cards are new.
- After you play, the line says what all three tigers do: "You walk 6 spaces. Kofi walks 4. Asha looks for a sign."
- When you come back from a sign, the camera shows the board while your tiger walks back.

Nothing covers your tiger. Tall grass lies down around it, and between it and the camera. A tree, a bush or a rock there gets clear
like glass, with a soft edge. Never draw this with dots.
 A card with a question or a sign
never covers your tiger: the picture moves up, or to the side on a phone held sideways.

What is far away has simpler shapes. A phone draws 400,000 triangles or fewer, a computer 1,000,000 or fewer.

## Acceptance checks

- `gameplay.trail`: the bot reads the weather and wins. `gameplay.trail.idle`: doing nothing does not win.
- `players.trail`: a careful player wins 60% or more; pressing without looking does worse.
- `render.trail`, `perf.trail`, `smooth.trail`, `hitch.trail`, `touch.trail`, `mouse.trail`, `keys.trail`, `kept.trail`, `end.trail`

## Changes

- Ticket 006: a board as a strip, a line for each turn, and cards that say what they do. Before, new players did not see the board game.
- Ticket 006: plants in the way lie down or get clear. Before, they broke up into dots.
- All tigers of the players are about 25% faster: walk 1.6, trot 3, run 4.5 and 6 m a second.
- The card "How to play" starts with how you win, and says what gives points.
- Ticket 002: a shorter wait between two cards. Before, each round waited until all three tigers stood still.
- The first version on the platform. The rules, the facts and the look are the same as before. New: stars, badges, best runs,
  a pause screen, a game that stays when you close the page, and lighter shapes for what is far away. The best score of the
  version before it is the first run in the list.
