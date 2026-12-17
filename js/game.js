// The game manifest: what the platform shell needs to know about this game.
// Add a scene: write js/scenes/<id>.js, add it to scenes, add a spec (docs/specs/<id>.md),
// a bot (qa/bots.js) and a guide entry (guides/guides.json).
import { makePlay } from './scenes/play.js';

export default {
  id: 'tiger-trail',
  title: 'Tiger Trail',
  scenes: [makePlay()],
  start: 'play',
  // Packs: colours and words. The Pack button and the P key switch them.
  packs: {
    meadow: { label: 'Meadow', sky: ['#8fd3ff', '#d8f3ff'], far: '#9bd48a', ground: '#5aa04a', rock: '#7a6a5a', coin: '#ffd23f', hero: '#ff6b4a',
      words: { play: 'Hop', rock: 'rocks', coin: 'Coins' } },
    night: { label: 'Night', sky: ['#0b1030', '#2a2060'], far: '#1c2a50', ground: '#2a3a5a', rock: '#8a8aa8', coin: '#ffe680', hero: '#7af0c0',
      words: { play: 'Night Hop', rock: 'stones', coin: 'Stars' } },
  },
  style: 'cartoon',
};
