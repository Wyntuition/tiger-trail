// Entry: boot the game with the platform shell.
import { boot } from './platform/shell.js';
import game from './game.js';

// The first version of the game kept only one best score. Put it in the list of best runs, once
try {
  const best = +localStorage.getItem('tiger-trail-best'), runs = 'tiger-trail.scores.trail';
  if (best > 0 && !localStorage.getItem(runs)) localStorage.setItem(runs, JSON.stringify([{ n: best, at: Date.now(), who: 1 }]));
} catch (_) { /* private mode */ }

boot(game);
