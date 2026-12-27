// Five flowers, each with a shape of its own: a tulip, a sunflower, a bellflower, a rose and a daisy. In the bed, in a pot and in a hand.
import { done, outdoors, stamp } from './sprite.mjs';
export const FLOWERS = {
  red: { bloom: ['r.r.r', 'rrrrr', 'rrRrr', '.rRr.', '..g..'], leaf: ['..g.g', 'g.gg.', '.gg..', '..g..'] },
  yellow: { bloom: ['.y.y.y.', 'yyBBByy', '.BdddB.', 'yBdddBy', '.BdddB.', 'yyBBByy', '.y.y.y.'], leaf: ['...g...', '.g.g...', '..gg.g.', '...gg..'] },
  sky: { bloom: ['...gg..', '..g..g.', '.g..qqq', 'qqq.qqq', 'qsqgqsq', 'qSqgq.q', 'q.q.g..'], leaf: ['..g...', '..gg..', 'g.g...', '.gg...'] },
  pink: { bloom: ['.ppp.', 'pPppp', 'ppPpp', 'pPPpp', '.ppp.'], leaf: ['..g..', '.gg..', '..gg.', '..g..'] },
  white: { bloom: ['..w.w..', '.wwWww.', 'wwyyyww', '.WyayW.', 'wwyyyww', '.wwWww.', '..w.w..'], leaf: ['..g..', '..g.g', 'g.gg.', '.gg..'] },
};
export const COLOURS = Object.keys(FLOWERS);
const POT = ['ccccccc', '.CcccC.', '.CcccC.', '..CcC..'];
export const POT_W = 11; export const POT_H = 16;
export const STAGE = { seed: ['.....', '.....', '..D..', '.DDD.'], sprout: ['g...g', '.g.g.', '..g..', '..g..'], bud: ['..g..', '.gGg.', '.gGg.', '..g..', 'g.g.g', '.ggg.', '..g..'] };
// One plant with its foot at (x, y). what: a colour in bloom, or a stage before.
export function plant(c, what, x, y, z = 12) {
  if (STAGE[what]) { stamp(c, STAGE[what], x - 2, y - STAGE[what].length + 1, z); return; }
  const { bloom, leaf } = FLOWERS[what]; const w = bloom[0].length >> 1; stamp(c, leaf, x - (leaf[0].length >> 1), y - 3, z); stamp(c, bloom, x - w, y - 3 - bloom.length, z + 1);
}
export function drawPot(colour, hour = 'day') { const c = outdoors(POT_W, POT_H, hour); stamp(c, POT, 2, POT_H - 4, 14); const { bloom } = FLOWERS[colour]; const top = POT_H - 5; stamp(c, ['..g..', 'g.g.g'], 3, top - 1, 12); stamp(c, bloom, 5 - (bloom[0].length >> 1), top - 1 - bloom.length, 13); return done(c, hour); }
// Three of a colour, for the front of a place: 25x13 cells.
export const PATCH_W = 25; export const PATCH_H = 13;
export function drawPatch(colour, hour) { const c = outdoors(PATCH_W, PATCH_H, hour); plant(c, colour, 3, PATCH_H - 1); plant(c, colour, 21, PATCH_H - 1); plant(c, colour, 12, PATCH_H - 1, 14); return done(c, hour); }
