// The game manifest: what the platform needs to know about this game (js/platform/shell.js says what may be here).
import { view3d } from './platform/3d/view3d.js';
import { makeScene } from './scenes/trail.js';
import * as journal from './trail/journal.js';
import { QUESTIONS } from './trail/facts.js';
import { TILES, target } from './trail/rules.js';

export default {
  id: 'tiger-trail',
  title: 'Tiger Trail',
  tagline: 'Four climates. Three tigers. One trail home.',
  fit: 'fill', // the shape of the screen, also on an upright phone
  views: [view3d],
  scenes: [makeScene()],
  start: 'trail',
  packs: { default: { label: 'Tiger Trail', words: {} } },
  styles: ['cartoon'], // the trail has one look: it looks real
  pages: [{ id: 'journal', label: 'Journal', build: journal.build, fill: journal.fill }],
  // for the test bots: the answer that is right, and the card that gives more: a question, or more spaces
  test: {
    right: ({ quiz }) => (quiz ? `a${QUESTIONS[quiz.zone][quiz.i].ok}` : ''),
    card({ g }) {
      const [p] = g.players, to = p.hand.map((c) => target(g, p, c)), asks = to.findIndex((k) => TILES[k].special === 'tiger');
      return `c${asks >= 0 ? asks : Number(to[1] > to[0])}`;
    },
  },
};
