// The notes pinned to a window sill, one shape for each way a job can end, and the house nobody lives in yet.
import { Canvas } from './engine.mjs';
import { HOURS } from './town.mjs';

export const INK = { o: ['ink', 0], w: ['paper', 6], g: ['paper', 4], r: ['red', 4], k: ['ink', 1], y: ['yellow', 5], n: ['green', 3], b: ['yellow', 3] };
export const NOTES = {
  done: ['.....rr......', 'ooooorrooooo.', 'owwwwrrwwwwoo', 'owkkkkkkkwwgo', 'owwwwwwwwwwgo', 'owkkkkkwwwwgo', 'owwwwwwwwwwgo', 'owkkkkkkkwggo', 'owggggggggooo', 'ooooooooooo..'],
  // torn along the bottom, with a cross
  failed: ['.....rr......', 'oooooroooooo.', 'owwkkwwwkkwo.', 'owwwkkwkkwwo.', 'owwwwkkkwwwo.', 'owwwkkwkkwwo.', 'owwkkwwwkkwo.', 'ogwoggwoggwo.', 'ooo.ooo.ooo..', '.o...o...o...'],
  // half a sheet, wide and low, with the two bars of a pause
  stopped: ['.....rr......', '.....rr......', 'ooooooooooooo', 'owwwkkwkkwwwo', 'owwwkkwkkwwwo', 'owwwkkwkkwwwo', 'owwwkkwkkwwwo', 'ogggggggggggo', 'ooooooooooooo', '.............'],
};

export const EMPTY_W = 96; export const EMPTY_H = 74;
const G = (z, e) => ({ z, e });

// A shut little house: boards over the window, a blank sign in the yard, a cold chimney. RGBA bytes, clear around it.
export function drawEmpty(hour = 'night') {
  const { ambient, tint } = HOURS[hour]; const c = new Canvas(EMPTY_W, EMPTY_H, ambient + (hour === 'day' ? 0 : 0.1), true); const g = EMPTY_H - 6; const x = 14; const w = 50;
  c.rect(0, g, EMPTY_W, 6, 'metal', 0.2, G(0)); c.rect(0, g, EMPTY_W, 1, 'metal', 1, G(0)); for (let i = 7; i < EMPTY_W; i += 14) c.rect(i, g + 1, 1, 5, 'metal', -0.5, G(0));
  c.rect(x, 30, w, g - 30, 'brick', -0.1, G(2)); for (let j = 30; j < g; j += 4) { c.rect(x, j, w, 1, 'brick', -1, G(2)); for (let i = ((j >> 2) % 2) * 4; i < w; i += 8) c.rect(x + i, j, 1, Math.min(4, g - j), 'brick', -0.9, G(2)); } c.rect(x, 30, 1, g - 30, 'brick', 0.8, G(2)); c.rect(x + w - 1, 30, 1, g - 30, 'brick', -1.4, G(2));
  c.rect(x + w - 14, 6, 7, 16, 'brick', 0.3, { z: 3, edge: 0.7 }); c.rect(x + w - 15, 5, 9, 2, 'metal', 0.4, G(4));
  c.poly([[x - 5, 30], [x + w / 2, 8], [x + w + 4, 30]], 'red', -0.6, G(5)); for (let j = 4; j < 22; j += 4) c.rect(Math.round(x + w / 2 - j * 1.34), 8 + j, Math.round(j * 2.68), 1, 'red', -1.4, G(6)); c.rect(x - 5, 30, w + 10, 2, 'wood', 0.6, G(7));
  c.shade((a, b) => b > 31 && b < 35 && a >= x && a < x + w, 0.6);
  // the door, shut, with leaves blown against it
  c.rect(x + 5, g - 26, 17, 26, 'metal', 0, { z: 6, edge: 0.7 }); c.rect(x + 7, g - 24, 13, 24, 'teal', -0.6, { z: 6, edge: 0.8 }); for (const j of [g - 21, g - 11]) c.rect(x + 9, j, 9, 7, 'teal', -1.3, { z: 6, edge: -0.6 }); c.blob(x + 18, g - 12, 1.1, 1.1, 'yellow', 0.4, G(8)); c.rect(x + 3, g - 2, 21, 2, 'metal', 0.6, G(8));
  // the window, dark behind two boards
  c.rect(x + 28, 38, 18, 17, 'wood', 0, { z: 5, edge: 0.7 }); c.rect(x + 30, 40, 14, 13, 'ink', 0, G(5, 0.6)); c.rect(x + 36, 40, 1, 13, 'wood', -0.4, G(5)); c.line(x + 28, 51, x + 45, 42, 'wood', 1.2, 4, G(9)); c.line(x + 28, 42, x + 45, 50, 'wood', 0.7, 4, G(10)); for (const [a, b] of [[29, 51], [44, 43], [29, 43], [44, 50]]) c.put(x + a, b, 'metal', 1.4, G(12));
  // a sign with a little house on it instead of words
  c.rect(76, g - 23, 2, 23, 'wood', 0.2, G(6)); c.rect(68, g - 25, 18, 11, 'wood', 1, { z: 7, edge: 0.8 }); c.rect(70, g - 23, 14, 7, 'paper', 0, { z: 8, edge: 0.4 }); for (const [a, b, n] of [[77, 23, 1], [76, 22, 3], [75, 21, 5], [74, 20, 7]]) c.rect(a, g - b, n, 1, 'red', 0.4, G(9)); c.rect(75, g - 19, 5, 3, 'blue', -0.4, G(9)); c.rect(77, g - 18, 1, 2, 'paper', 0.8, G(9));
  for (const [a, b, m] of [[2, 1, 'orange'], [8, 1, 'yellow'], [24, 1, 'orange'], [28, 0, 'red'], [58, 1, 'yellow'], [70, 1, 'orange']]) { c.rect(x + a - 2, g - b, 3, 1, m, -0.2, G(11)); c.put(x + a - 1, g - b - 1, m, 0.4, G(11)); }
  for (const a of [4, 90]) for (const [d, h] of [[-3, 4], [-1, 7], [1, 5], [3, 3]]) c.line(a, g, a + d, g - h, 'green', 0.2, 1, G(8));
  c.light(20, 0, 60, 90, hour === 'day' ? 0.25 : 0.4);
  return c.render(tint);
}
