// A camera for a game that is seen from the side. Looks only: the rules never read it, so a run is the same on every screen.
//
//   const camera = makeCamera();
//   const { x, y } = camera(st.cat, map, [core.VW, core.VH]);    // in draw(): the left and top edge of the picture, in px of the map
//   g.translate(-x, -y);
//
// It looks ahead to where the hero runs. It does not go up and down with each jump: it waits until the hero lands
// somewhere else, or comes near the top or the bottom of the picture. It stops at the edges of the map.
import * as core from './core.js';

// ahead: how far it looks ahead, in parts of the picture    at: how high the hero stands in it (0 = top, 1 = bottom)
// under: px under the map that it may show, for a tall picture
export function makeCamera({ ahead = 0.15, at = 0.62, under = 0 } = {}) {
  let x = 0, y = 0, lead = 0, line = 0, was = null, seen = -1;
  return (hero, map, [wide, tall], opt = {}) => {
    const o = { ahead, at, under, ...opt }, moved = core.steps - seen, sec = core.isManual() ? moved / 60 : core.dt;
    const ease = (k) => 1 - Math.exp(-k * sec);
    const cut = !was || sec > 0.7 || was[2] !== wide || was[3] !== tall; // a new run, a test, or a screen that turned
    const far = was ? Math.hypot(hero.x - was[0], hero.y - was[1]) : 0;
    seen = core.steps;
    lead += ((Math.abs(hero.vx) > 1 ? hero.face * o.ahead : lead / wide) * wide - lead) * (cut ? 1 : ease(1.9));
    if (hero.floor || hero.y > line || cut) line = hero.y;
    else if (hero.y < line - tall * 0.3) line = hero.y + tall * 0.3;
    const toX = map.w <= wide ? (map.w - wide) / 2 : Math.max(0, Math.min(map.w - wide, hero.x + lead - wide / 2));
    const toY = Math.min(map.h + o.under - tall, line - o.at * tall);
    // it goes with the hero. After a jump to another place (a fall, "go on") it flies there
    x = cut ? toX : Math.abs(toX - x) > 60 || far > 60 ? x + (toX - x) * ease(6) : toX;
    y = cut ? toY : y + (toY - y) * ease(toY > y ? 9 : 5);
    was = [hero.x, hero.y, wide, tall];
    return { x, y };
  };
}
