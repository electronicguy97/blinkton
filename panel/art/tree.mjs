// The tree of the village. It stands behind the bed on the square and grows with the days, never with what was done.
import { BAYER, Canvas } from './engine.mjs';
import { stamp } from './sprite.mjs';
import { HOURS } from './town.mjs';
const G = (z, e) => ({ z, e });
export const TREE_X = 64; const FOOT = 48; // the middle of its trunk and where it stands, in cells of the square
export const TREE = [42, 1, 40, 33]; // where to press: between the board, the bed and the box, which comes nearer in a narrow panel
export const SWING = { x: 75, y: 40, from: 3 }; // the middle of the seat, and the stage it comes with
const DOOR = [53, 20]; // the upper left corner of the bird house

// A clump of leaves: lit from the upper left, dark below, with an edge of single leaves. seed: no two are alike.
function clump(c, cx, cy, rx, ry, seed, b = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y += 1) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
    const u = (x - cx) / rx; const v = (y - cy) / ry; const a = Math.atan2(v, u);
    const edge = 1 + 0.11 * Math.sin(a * 5 + seed) + 0.07 * Math.sin(a * 11 + seed * 2.3);
    const r = Math.hypot(u, v); if (r > edge) continue;
    const light = -u * 0.75 - v * 1.35; // -2 to 2
    const leaf = [0.55, 0, -0.35, 0, 0.2, -0.5, 0][(x * 3 + y * 5 + ((x * y + seed) % 3)) % 7];
    c.put(x, y, 'green', b + light + leaf - (r > edge - 0.13 && light < 0.3 ? 0.9 : 0), G(3));
  }
}
// The trunk and a branch are thicker at the root. from, to: [x, y, half the width].
function limb(c, [x0, y0, w0], [x1, y1, w1], bend = 0) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
  for (let i = 0; i <= n; i += 1) {
    const k = i / n; const x = x0 + (x1 - x0) * k + Math.sin(k * Math.PI) * bend; const y = y0 + (y1 - y0) * k; const w = w0 + (w1 - w0) * k;
    for (let q = -Math.floor(w); q <= Math.floor(w); q += 1) c.put(x + q, y, 'wood', (q < 0 ? 0.9 : q > 0 ? -1 : 0) + (Math.round(y) % 5 === 0 && q === 0 ? -0.8 : 0), G(2));
  }
}
const BLOSSOM = [['.p.', 'pwp', '.P.'], ['pp', 'Pp'], ['wp', 'pP']];
// What each stage is made of: the limbs, the clumps from back to front, and the blossoms.
const SHAPE = [
  { limbs: [[[64, 48, 0], [64, 35, 0], 1]], clumps: [] },
  { limbs: [[[64, 48, 1], [64, 30, 0], 1], [[64, 36, 0], [68, 31, 0]], [[64, 38, 0], [60, 33, 0]]], clumps: [[68, 30, 5, 4], [60, 31, 5, 4], [64, 26, 6.5, 6]] },
  { limbs: [[[64, 48, 1], [63, 28, 1], 1], [[64, 36, 0], [72, 28, 0]], [[64, 37, 0], [55, 29, 0]]], clumps: [[72, 27, 7, 5.5], [55, 28, 7, 5.5], [67, 20, 8, 7], [59, 21, 8, 6.5], [64, 26, 6, 4]], blossoms: [[53, 25], [58, 18], [63, 23], [67, 15], [70, 21], [75, 26], [57, 28], [69, 28], [62, 16], [51, 29]] },
  { limbs: [[[64, 48, 2], [63, 27, 1], 1], [[64, 34, 1], [81, 25, 0], -1], [[64, 37, 1], [51, 26, 0], 1]], clumps: [[77, 22, 8, 6.5], [51, 24, 8, 6], [71, 14, 9, 8], [57, 15, 9, 8], [64, 21, 8, 5.5], [64, 10, 7, 5]], blossoms: [[47, 22], [53, 12], [57, 20], [63, 8], [66, 19], [72, 11], [76, 19], [82, 22], [60, 14], [70, 22], [51, 27]] },
  { limbs: [[[64, 48, 3], [64, 25, 2], 1], [[64, 33, 1], [82, 24, 0], -1], [[64, 36, 1], [48, 25, 0], 1]], clumps: [[80, 20, 8, 7], [48, 21, 9, 7], [75, 12, 9, 8], [53, 12, 9, 8], [64, 17, 10, 6.5], [64, 8, 10, 6]], blossoms: [[43, 19], [50, 9], [55, 17], [61, 5], [66, 15], [73, 8], [79, 17], [85, 20], [59, 11], [70, 18], [48, 25], [69, 4]] },
  { limbs: [[[64, 48, 3], [64, 24, 2], 1], [[64, 33, 1], [83, 24, 0], -1], [[64, 36, 1], [45, 24, 0], 1]], clumps: [[84, 19, 8, 7], [46, 19, 9, 7.5], [78, 12, 10, 8], [50, 12, 10, 8], [64, 18, 14, 7.5], [64, 9, 13, 6.5]], blossoms: [[40, 18], [46, 8], [54, 16], [59, 5], [68, 14], [75, 7], [83, 15], [89, 20], [56, 11], [72, 20], [44, 23], [69, 4], [43, 13]] },
];
const HOUSE = ['.....k.....', '.....r.....', '....rrr....', '...rrrrr...', '..rrRrRrr..', '.rrrRrRrrr.', 'RRRRRRRRRRR', '.uuuoooLLL.', '.uuoooooLL.', '.uoooooooL.', '.uoooooooL.', '.uoooooooL.', '.uuoooooLL.', '.nnnnnnnnn.'];
const PEEK = ['..www..', '.wkwkw.', '.wwaww.', '.wwwww.', '..www..'];
const LAMPS = [[46, 22, 5], [53, 12, 2], [64, 10, 2], [76, 12, 2], [85, 21, 5]]; // the last: how long its string is

// stage: 0 to 5. home: whether the bird sits in its house.
export function drawTree(c, stage, lit, home = true) {
  const { limbs, clumps, blossoms = [] } = SHAPE[stage];
  const wide = [3, 7, 11, 14, 17, 21][stage];
  c.shade((x, y) => ((x - TREE_X) / wide) ** 2 + ((y - FOOT) / 2.6) ** 2 < 1 && y >= 43, 0.6);
  for (const one of limbs) limb(c, ...one);
  if (!stage) { // a sapling at its stick
    c.rect(69, 33, 1, 15, 'paper', 0.4, G(2)); c.rect(64, 40, 6, 1, 'red', 1, G(4));
    stamp(c, ['......gg....', '.....gggG...', '.....gGG....', '.ggg.gb.....', 'ggyggGb.ggg.', 'GggggGbggygg', '.GGGG.bGgggG', '......bGGG..', '......b.....', '......b.....', '......b.....'], 58, 31, 4);
    return;
  }
  clumps.forEach(([x, y, rx, ry], i) => clump(c, x, y, rx, ry, i * 3 + stage, (i > 2 ? 0.25 : -0.15) - (lit ? 0.55 : 0)));
  blossoms.forEach(([x, y], i) => stamp(c, BLOSSOM[i % 3], x - 1, y - 1, 5));
  if (stage >= SWING.from) {
    const { x, y } = SWING; for (const q of [x - 7, x + 7]) c.rect(q, 25, 1, y - 25, 'paper', 0, G(4)); c.rect(x - 7, y, 15, 1, 'wood', 2.2, G(5)); c.rect(x - 7, y + 1, 15, 1, 'wood', 0.6, G(5)); c.rect(x - 7, y + 2, 15, 1, 'dkwood', -0.6, G(5));
  }
  if (stage >= 4) { const [x, y] = DOOR; stamp(c, HOUSE, x, y, 6, lit ? -0.9 : 0); if (home) stamp(c, PEEK, x + 2, y + 8, 7, lit ? -0.5 : 0); }
  if (stage >= 5) for (const [x, y, string] of LAMPS) {
    c.rect(x, y - string, 1, string, 'dkwood', 0, G(5)); c.rect(x - 1, y, 3, 4, 'yellow', 0, G(7, lit ? 6 : 4)); c.rect(x - 1, y, 3, 1, 'red', 0.8, G(7)); c.rect(x - 1, y + 4, 3, 1, 'red', 0, G(7));
    if (lit) c.light(x, y + 2, 6, 6, 0.16);
  }
}
// The tree alone in front of the sky, to see it beside another day.
export const VIEW_W = 48; export const VIEW_H = 52;
export function drawView(stage, hour) {
  const { ambient, tint, sky } = HOURS[hour]; const c = new Canvas(VIEW_W, VIEW_H, ambient + 0.06, true, TREE_X - VIEW_W / 2, 0);
  for (let y = 44; y < VIEW_H; y += 1) for (let x = c.ox; x < c.ox + VIEW_W; x += 1) c.put(x, y, 'green', -0.7 + ((x * 7 + y * 13) % 23 === 0 ? 0.9 : 0), G(0));
  drawTree(c, stage, hour !== 'day');
  const px = c.render(tint);
  for (let i = 0; i < px.length; i += 4) if (!px[i + 3]) px.set([...sky[Math.max(0, Math.min(4, Math.round(Math.floor(i / 4 / VIEW_W) / 11 + BAYER[Math.floor(i / 4 / VIEW_W) % 4][(i / 4) % 4] * 0.7)))], 255], i);
  return px;
}
// For its line on the board.
export const LITTLE = ['....ggg....', '..gggggGg..', '.gggpgggGg.', '.ggggggGGG.', 'ggpgggGgpGG', 'gggggGGgGGG', '.gGGgbGGGG.', '...G.b.G...', '.....bB....', '.....bB....', '....bbBB...'];
