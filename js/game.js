// The game manifest: what the platform shell needs to know about this game.
import { makeTrail } from './scenes/trail.js';

export default {
  id: 'tiger-trail',
  title: 'Tiger Trail',
  scenes: [makeTrail()],
  start: 'trail',
  helpKeys: 'Q and E turn the world',
  // Packs: colours and words. The Pack button and the P key switch them.
  packs: {
    day: { label: 'Day', sky: ['#5fb4f0', '#d6efff'], fogCss: '#d6eaf8', fog: [214, 234, 248], sun: '#fff6c8', title: '#ffd23f',
      words: { trail: 'Tiger Trail' } },
    dusk: { label: 'Dusk', sky: ['#2b2a5e', '#f59e6b'], fogCss: '#eba078', fog: [235, 160, 120], sun: '#ffd38a', title: '#ffe0a0',
      words: { trail: 'Tiger Trail at Dusk' } },
  },
  style: 'cartoon',
};
