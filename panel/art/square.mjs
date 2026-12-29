// The square on top of the village, as wide as the panel and 66 cells high: the board, the bed with three plots and the letter box.
import { Canvas } from './engine.mjs';
import { HOURS } from './town.mjs';
import { pave } from './road.mjs';
import { plant } from './flowers.mjs';
import { drawRows } from './sprite.mjs';
import { drawTree, TREE } from './tree.mjs';
export const SQUARE_H = 66; const PATH = 7; const G = (z, e) => ({ z, e });
// Where to press, in cells: [x, y, w, h]. The box stands at the right edge.
export const spots = (width) => ({ board: [5, 16, 33, 43], bed: [42, 34, 37, 25], box: [width - 27, 24, 27, 35], tree: [TREE[0], TREE[1], Math.min(TREE[2], width - 27 - TREE[0]), TREE[3]] });
const tree = (c, x, y, s) => { c.rect(x - 1, y - 14 * s, 2, 14 * s, 'wood', -0.3, G(1)); for (const [a, b, r] of [[-4, -15, 5], [4, -15, 5], [0, -20, 6]]) c.blob(x + a * s, y + b * s, r * s, r * 0.85 * s, 'green', -0.3, G(2)); };
// bed: three of null, 'seed', 'sprout', 'bud' or a colour in bloom. mail: letters are on their way.
export function drawSquare(width, hour, { bed = [null, null, null], mail = false, tree: grown = 0, home = true } = {}) {
  const { ambient, tint } = HOURS[hour]; const c = new Canvas(width, SQUARE_H, ambient + 0.06, true); const g = SQUARE_H - PATH; const lit = hour !== 'day';
  for (let x = 0; x < width; x += 1) { const top = Math.round(27 + 5 * Math.sin(x / 17 + 1) + 3 * Math.sin(x / 7)); for (let y = top; y < 46; y += 1) c.put(x, y, 'teal', -1.2 + (y === top ? 1 : 0) + ((x * 5 + y * 3) % 11 === 0 ? 0.5 : 0), G(0)); }
  for (let x = 90; x < width - 8; x += 46) tree(c, x, 44, 0.7); tree(c, 6, 44, 1); tree(c, width - 8, 44, 1.1); tree(c, width - 22, 44, 0.7);
  for (let y = 43; y < g; y += 1) for (let x = 0; x < width; x += 1) c.put(x, y, 'green', -0.7 + ((x * 7 + y * 13) % 23 === 0 ? 0.9 : 0), G(0));
  for (let y = 48; y < g; y += 1) for (let x = 0; x < width; x += 1) if (((x - width / 2) / (width * 0.47)) ** 2 + ((y - g) / 9) ** 2 < 1) c.put(x, y, 'metal', (x + (y >> 2) * 5) % 10 === 0 || y % 4 === 0 ? -0.5 : 0.35, G(1));
  drawTree(c, grown, lit, home);
  // the board under a little roof, with the paper, a picture of the village and a note
  const b = 8; c.shade((x, y) => y > g - 3 && y < g && x > b - 1 && x < b + 28, 0.6);
  for (const x of [b + 2, b + 23]) c.rect(x, 26, 2, g - 26, 'wood', 0.2, { z: 5, edge: 0.6 });
  c.rect(b, 27, 27, 20, 'wood', 0.8, { z: 6, edge: 0.9 }); c.rect(b + 2, 29, 23, 16, 'dkwood', 0.2, G(6)); c.poly([[b - 3, 26], [b + 13, 18], [b + 29, 26]], 'red', 0.3, G(8)); for (const y of [21, 24]) c.rect(b + 13 - (y - 18) * 2 + 1, y, (y - 18) * 4 - 1, 1, 'red', -0.9, G(8)); c.rect(b - 3, 26, 33, 1, 'metal', 0.8, G(9));
  c.rect(b + 4, 30, 9, 13, 'paper', 0.8, { z: 8, edge: 0.3 }); c.rect(b + 5, 32, 7, 2, 'ink', 0.6, G(9)); for (const y of [36, 38, 40]) c.rect(b + 5, y, y === 40 ? 4 : 7, 1, 'ink', 1.6, G(9));
  c.rect(b + 15, 30, 9, 7, 'sky', 0.9, { z: 8, edge: 0.3 }); c.rect(b + 15, 35, 9, 2, 'green', 0.8, G(9)); c.rect(b + 18, 33, 3, 3, 'red', 0.6, G(9)); c.rect(b + 16, 39, 7, 5, 'yellow', 0.6, { z: 8, edge: 0.3 }); c.rect(b + 17, 41, 5, 1, 'ink', 1.6, G(9)); for (const [x, y] of [[8, 30], [19, 30], [19, 39]]) c.put(b + x, y, 'red', 1.4, G(10));
  // the lamp
  c.rect(39, g - 29, 1, 28, 'metal', 0.4, G(6)); c.rect(37, g - 34, 5, 5, 'yellow', 0, G(7, lit ? 6 : 3)); c.rect(36, g - 35, 7, 1, 'metal', 0.8, G(8)); c.rect(38, g - 36, 3, 1, 'metal', 0.8, G(8));
  // the bed
  const x0 = 43; c.shade((x, y) => y > g - 3 && y < g && x > x0 && x < x0 + 36, 0.6); c.rect(x0, g - 10, 36, 8, 'brick', 0.7, { z: 9, edge: 0.9 }); c.rect(x0 + 1, g - 10, 34, 4, 'dkwood', -0.3, G(10)); for (const x of [x0 + 12, x0 + 23]) c.rect(x, g - 10, 1, 8, 'brick', 1, G(11));
  bed.forEach((what, i) => { const x = x0 + 6 + i * 11 + (i ? 1 : 0); if (what) plant(c, what, x, g - 7); else c.rect(x - 3, g - 8, 7, 1, 'dkwood', 1.2, G(11)); });
  // the letter box
  const m = width - 24; c.shade((x, y) => y > g - 3 && y < g && x > m && x < m + 18, 0.6); c.rect(m + 7, g - 14, 4, 14, 'wood', 0.2, { z: 6, edge: 0.7 }); c.rect(m, g - 26, 18, 13, 'red', 0.5, { z: 9, edge: 1 }); c.blob(m + 8.5, g - 26, 9, 5, 'red', 0.9, { z: 9, clip: (x, y) => y < g - 25 }); c.rect(m + 3, g - 23, 12, 2, 'ink', 0, G(12, 0));
  c.rect(m + 5, g - 19, 8, 5, 'paper', 0.8, { z: 11, edge: 0.3 }); c.dots([[m + 5, g - 19], [m + 6, g - 18], [m + 7, g - 17], [m + 8, g - 16], [m + 9, g - 16], [m + 10, g - 17], [m + 11, g - 18], [m + 12, g - 19]], 'red', 0.2, G(12));
  c.rect(m + 18, g - 24, 1, 2, 'metal', 0.8, G(10)); if (mail) { c.rect(m + 19, g - 33, 1, 11, 'metal', 0.8, G(8)); c.rect(m + 18, g - 34, 5, 5, 'yellow', 0, G(9, 5)); c.rect(m + 4, g - 26, 10, 4, 'paper', 1.2, { z: 13, edge: 0.3 }); } else { c.rect(m + 18, g - 22, 6, 1, 'metal', 0.6, G(8)); c.rect(m + 20, g - 22, 3, 4, 'yellow', -0.2, G(9)); }
  if (lit) { c.light(39, g - 26, 18, 34, 0.7); c.light(m + 8, 20, 30, 26, 0.35); c.light(b + 13, 30, 24, 24, 0.35); }
  pave(c, g, width, hour); return c.render(tint);
}
// The bird on the board: something is new. 17x11 cells, its feet at the lower edge.
export const BIRD = ['..........sss....', '.........sssss...', '.........skssaa..', '........ssssa....', '.....ssssssss....', '...SSsUUsswws....', '.SSSSUUUUwwws....', 'SSS..SUUwwww.....', '......wwww.......', '......a.a........', '......a.a........'];
export const BIRD_W = 17; export const BIRD_H = 11; export const PERCH = [14, 8]; // where its upper left corner goes on the square
export const drawBird = (hour) => drawRows(BIRD, hour);
