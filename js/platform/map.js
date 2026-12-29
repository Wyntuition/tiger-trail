// A map of tiles, made from text, for a game that is seen from the side. From Reef Run, the crab game.
//
//   const map = makeMap([
//     '....o......',
//     'S...==...G.',
//     '####..#####',
//   ], { tile: 40 });
//
// What a letter is for a body (body.js). Change or add some with  kinds: { 'B': 'solid' }.
//   #  solid    a wall and a floor
//   =  thin     you can stand on it, and jump through it from below
//   ^  hurt     it hurts
//   w  spring   a floor that throws you up
//   x  weak     a floor that falls away under you. The scene says when it is gone: see `gone` in body.js
// All other letters are air for a body, and things for the scene: map.find('o') gives their places.
// The map has a wall on its left and right. Above it is air (a wall that touches the top row goes on up). Below it is
// nothing: there you fall.
export const AIR = 0, SOLID = 1, THIN = 2, HURT = 3, SPRING = 4, WEAK = 5;
const KIND = { solid: SOLID, thin: THIN, hurt: HURT, spring: SPRING, weak: WEAK };
const LETTERS = { '#': 'solid', '=': 'thin', '^': 'hurt', w: 'spring', x: 'weak' };

export function makeMap(text, { tile = 40, kinds = {} } = {}) {
  const rows = (Array.isArray(text) ? text : text.split('\n').map((s) => s.trim())).filter(Boolean);
  const wide = Math.max(...rows.map((r) => r.length)), tall = rows.length, of = { ...LETTERS, ...kinds };
  const code = new Uint8Array(wide * tall);
  rows.forEach((row, r) => { for (let c = 0; c < wide; c++) code[r * wide + c] = KIND[of[row[c]]] || AIR; });
  const letter = (c, r) => (rows[r] && rows[r][c]) || '.';
  return {
    tile, wide, tall, w: wide * tile, h: tall * tile, rows, letter,
    // what is there for a body
    at(c, r) {
      if (c < 0 || c >= wide) return SOLID;
      if (r >= tall) return AIR;
      if (r < 0) return code[c] === SOLID ? SOLID : AIR;
      return code[r * wide + c];
    },
    // all places with one of these letters, from left to right: x, y = the middle of the tile, foot = where feet stand
    find(letters) {
      const out = [];
      for (let c = 0; c < wide; c++) for (let r = 0; r < tall; r++) {
        const as = letter(c, r);
        if (letters.includes(as)) out.push({ as, c, r, x: (c + 0.5) * tile, y: (r + 0.5) * tile, foot: (r + 1) * tile });
      }
      return out;
    },
    // equal letters beside each other as one piece, for drawing: { as, c, r, n, x, y, w }
    runs(letters) {
      const out = [];
      for (let r = 0; r < tall; r++) for (let c = 0; c < wide; c++) {
        const as = letter(c, r);
        if (!letters.includes(as)) continue;
        let n = 1;
        while (c + n < wide && letter(c + n, r) === as) n++;
        out.push({ as, c, r, n, x: c * tile, y: r * tile, w: n * tile });
        c += n;
      }
      return out;
    },
  };
}
