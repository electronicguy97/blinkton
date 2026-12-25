// Draws one character at its desk, 62x42 cells, from the parts chosen in pick.mjs.
import { Canvas } from './engine.mjs';
export const W = 62; export const H = 42;
let CX = 25; const DESK = 36; // CX moves while a leaning head is drawn
const G = (z, e) => ({ z, e });

const SHAPE = { box: [11.5, 8.5, 7, 0], round: [11, 9.5, 2.3, 0], tall: [8.8, 10.5, 4, 0], wide: [14.5, 7.6, 5, 0], bucket: [11.5, 9, 7, -0.16], pear: [10.8, 9.5, 2.8, 0.2], dome: [11.5, 11.5, 2.4, 0] };

export function wall(c, k) {
  c.rect(0, 0, W, H, k.wall, -0.7, G(0));
  for (let y = 0; y < 26; y++) for (let x = 0; x < W; x++) {
    const on = k.pattern === 'stripe' ? x % 8 < 4 : k.pattern === 'dots' ? (x % 8 === 2 && y % 8 === 3) || (x % 8 === 6 && y % 8 === 7)
      : k.pattern === 'brick' ? y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 5) % 10 === 0 : x % 12 === 0;
    if (on) c.put(x, y, k.wall, k.pattern === 'dots' ? 0.3 : k.pattern === 'stripe' ? -1.1 : -1.4, G(0));
  }
  c.rect(0, 26, W, 1, 'wood', 1.2, G(2)); c.rect(0, 27, W, 1, 'wood', -0.6, G(2)); c.rect(0, 28, W, 14, 'dkwood', 0.6, G(1));
  for (let x = 3; x < W; x += 11) c.rect(x, 30, 8, 12, 'dkwood', 0, { ...G(1), edge: -0.8 });
}

/* ---- Things on the wall. Right part x 43-60, left part x 0-10. */
const paper = (c, x, y, w, h, m = 'paper', lines = 2) => { c.rect(x + 1, y + 1, w, h, 'dkwood', -1, G(2)); c.rect(x, y, w, h, m, 0.5, G(3)); for (let i = 0; i < lines; i++) c.rect(x + 1, y + 2 + i * 2, w - 2 - (i % 2) * 2, 1, 'dkwood', 0.6, G(3)); };
const shelf = (c, x, y, w) => { c.rect(x, y, w, 2, 'wood', 0.9, { z: 7, edge: 0.6 }); c.shade((a, b) => b > y + 1 && b < y + 4 && a >= x && a < x + w, 0.6); };
const books = (c, x, y, w, s) => { for (let i = 0, q = x; q < x + w - 1; i++) { const t = 2 + ((s >> i) & 1); const h = 6 + ((s >> (i + 3)) % 3); c.rect(q, y - h, t, h, ['red', 'blue', 'green', 'yellow', 'purple', 'teal', 'orange'][(s + i * 3) % 7], -0.1, { z: 6, edge: 0.5 }); q += t; } };
const windowAt = (c, x, y, w, h) => { c.rect(x - 1, y - 1, w + 2, h + 2, 'wood', 0.5, { z: 3, edge: 0.8 }); for (let j = 0; j < h; j++) c.rect(x, y + j, w, 1, 'blue', 0, G(1, 1 + j / h)); c.dots([[x + 2, y + 2], [x + w - 3, y + 3], [x + 5, y + 5]], 'white', 0, G(1, 5)); c.rect(x + 1, y + h - 4, 4, 4, 'ink', 0, G(1, 0)); c.rect(x + 6, y + h - 6, 5, 6, 'ink', 0, G(1, 0)); c.dots([[x + 2, y + h - 2], [x + 8, y + h - 4]], 'yellow', 0, G(1, 5)); c.rect(x + (w >> 1), y, 1, h, 'wood', 0.4, G(3)); c.rect(x, y + (h >> 1), w, 1, 'wood', 0.4, G(3)); };
const clock = (c, x, y, r) => { c.blob(x, y, r + 1, r + 1, 'dkwood', 0.9, G(4)); c.blob(x, y, r, r, 'paper', 1, { z: 5, flat: 2 }); c.line(x, y, x, y - r + 1, 'ink', 0, 1, G(5, 0)); c.line(x, y, x + r - 2, y + 1, 'ink', 0, 1, G(5, 0)); };
const plant = (c, x, y, s = 1) => { for (let i = 0; i < 7; i++) { const a = -Math.PI * (i + 0.5) / 7; const l = (5 + (i % 3)) * s; c.line(x, y - 4 * s, x + Math.cos(a) * l, y - 5 * s + Math.sin(a) * l, 'green', -0.6, 1, G(6)); c.blob(x + Math.cos(a) * l, y - 5 * s + Math.sin(a) * l, 2 * s, 1.5 * s, 'green', [0.2, 0.9, 0.5][i % 3], G(7)); } c.solid(x, y - 2 * s, 3 * s, 2.6 * s, 'brick', 0.9, { p: 6, taper: -0.2, z: 8 }); };
const screen = (c, x, y, w, h, m, draw) => { c.rect(x - 1, y - 1, w + 2, h + 2, 'metal', 0.2, { z: 4, edge: 0.9 }); c.rect(x, y, w, h, m, 0, G(4, 1)); draw(); };

const ROOM = {
  schedule(c, k) { paper(c, 43, 3, 16, 17, 'paper', 0); c.rect(43, 3, 16, 4, 'red', 0.8, G(4)); for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) c.rect(44 + i * 3, 9 + j * 3, 2, 2, (i * 3 + j * 5 + k.seed) % 6 === 0 ? 'red' : 'paper', (i * 3 + j * 5 + k.seed) % 6 === 0 ? 0.9 : -1.3, G(4)); clock(c, 5, 9, 4); },
  research(c) { paper(c, 42, 3, 18, 14, 'paper', 0); c.poly([[44, 7], [49, 5], [52, 9], [49, 14], [45, 12]], 'green', 0.5, G(4)); c.poly([[54, 6], [58, 7], [58, 12], [55, 14]], 'green', 0.3, G(4)); c.line(46, 9, 56, 8, 'red', 0.4, 1, G(5)); c.line(56, 8, 50, 14, 'red', 0.4, 1, G(5)); for (const [x, y] of [[46, 9], [56, 8], [50, 14]]) c.blob(x, y, 1.2, 1.2, 'red', 1.3, G(6)); paper(c, 1, 5, 8, 7, 'yellow'); paper(c, 2, 15, 8, 7, 'sky'); },
  writing(c, k) { shelf(c, 42, 12, 19); books(c, 43, 12, 17, k.seed % 997); shelf(c, 42, 23, 19); books(c, 43, 23, 17, k.seed % 613); paper(c, 1, 6, 8, 11, 'paper', 4); },
  design(c, k) { paper(c, 43, 2, 17, 18, 'white', 0); const m = ['red', 'orange', 'yellow', 'green', 'teal', 'sky', 'purple', 'pink']; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) c.rect(44 + i * 4, 3 + j * 4, 3, 3, m[(i + j * 3 + k.seed) % 8], [0.6, 0, -0.6, 1][j], G(4)); c.rect(0, 5, 9, 11, 'wood', 0.6, { z: 3, edge: 0.7 }); c.rect(1, 6, 7, 9, 'sky', 0.5, G(3)); c.poly([[1, 14], [4, 9], [7, 14]], 'green', 0.4, G(3)); },
  security(c) { for (const [x, y, m] of [[43, 3, 'teal'], [53, 3, 'blue'], [43, 12, 'blue'], [53, 12, 'teal']]) screen(c, x, y, 8, 6, m, () => { c.line(x + 1, y + 4, x + 3, y + 2, m, 0, 1, G(4, 5)); c.line(x + 3, y + 2, x + 6, y + 4, m, 0, 1, G(4, 5)); }); c.dots([[45, 21], [49, 21]], 'green', 0, G(4, 5)); c.dots([[55, 21]], 'red', 0, G(4, 4)); c.rect(1, 6, 8, 9, 'dkwood', 0.5, { z: 3, edge: 0.7 }); for (const x of [2, 5]) { c.blob(x + 1, 8, 1.2, 1.2, 'yellow', 1, G(5)); c.rect(x + 1, 9, 1, 4, 'yellow', 0.6, G(5)); } },
  cook(c) { c.rect(42, 5, 19, 1, 'metal', 1, G(4)); for (const [x, m, r] of [[45, 'metal', 2.8], [52, 'orange', 3.2], [58, 'metal', 2.2]]) { c.rect(x, 6, 1, 4, 'dkwood', 0.6, G(5)); c.blob(x, 11 + r / 2, r, r, m, 0.3, G(6)); } shelf(c, 42, 22, 19); for (const [x, m] of [[44, 'red'], [49, 'yellow'], [54, 'green']]) { c.rect(x, 18, 4, 4, m, 0.3, { z: 6, edge: 0.6 }); c.rect(x, 17, 4, 1, 'white', 0.6, G(6)); } paper(c, 1, 7, 8, 8, 'yellow'); },
  money(c) { c.rect(42, 4, 18, 18, 'metal', -0.4, { z: 4, edge: 1 }); c.rect(44, 6, 14, 14, 'metal', -0.9, { z: 4, edge: -0.6 }); c.blob(51, 13, 4.4, 4.4, 'metal', 0.9, G(6)); c.blob(51, 13, 1.5, 1.5, 'yellow', 0.8, G(8)); for (const a of [0, 1, 2]) c.line(51 - 4 * Math.cos(a * 1.05), 13 - 4 * Math.sin(a * 1.05), 51 + 4 * Math.cos(a * 1.05), 13 + 4 * Math.sin(a * 1.05), 'metal', 1.6, 1, G(7)); paper(c, 2, 3, 5, 20, 'paper', 8); },
  code(c, k) { c.rect(42, 3, 19, 19, 'wood', -0.3, { z: 2, edge: 0.6 }); for (let j = 5; j < 21; j += 3) for (let i = 44; i < 60; i += 3) c.put(i, j, 'dkwood', -0.8, G(2)); c.rect(45, 6, 2, 8, 'wood', 1.2, G(5)); c.rect(43, 5, 6, 3, 'metal', 0.6, { z: 6, edge: 0.6 }); c.rect(52, 5, 1, 7, 'metal', 1.2, G(5)); c.rect(51, 12, 3, 5, 'red', 0.6, { z: 5, edge: 0.6 }); c.line(57, 6, 57, 16, 'metal', 0.9, 2, G(5)); c.blob(57, 6, 2, 2, 'metal', 1, G(6)); c.rect(0, 5, 9, 9, 'ink', 0, G(3, 1)); for (let i = 0; i < 3; i++) c.rect(1 + (i % 2), 7 + i * 2, 4 + ((k.seed >> i) % 3), 1, 'green', 0, G(3, 5)); },
  support(c) { for (const [x, y, w, m] of [[43, 4, 13, 'white'], [47, 13, 13, 'sky']]) { c.rect(x + 1, y + 1, w, 7, 'dkwood', -1, G(2)); c.rect(x, y, w, 7, m, 0.6, { z: 4, edge: 0.4 }); c.poly([[x + 3, y + 6], [x + 6, y + 6], [x + 3, y + 9]], m, 0.4, G(4)); for (let i = 0; i < 3; i++) c.rect(x + 3 + i * 3, y + 3, 2, 1, 'ink', 0.4, G(4, 2)); } c.solid(5, 11, 4.2, 4, 'red', 0.9, { z: 5, clip: (x, y) => y > 8 || Math.abs(x - 5) > 0.6 }); },
  garden(c) { windowAt(c, 44, 3, 14, 13); shelf(c, 42, 24, 19); plant(c, 46, 24, 0.8); plant(c, 55, 24, 0.9); plant(c, 5, 27, 1.2); c.rect(4, 0, 1, 7, 'dkwood', 1, G(3)); },
  data(c, k) { paper(c, 42, 3, 18, 18, 'white', 0); for (let i = 0; i < 5; i++) { const h = 3 + i * 2 + ((k.seed >> i) % 3); c.rect(44 + i * 3, 19 - h, 2, h, ['blue', 'teal', 'green', 'orange', 'red'][i], 0.4, { z: 4, edge: 0.3 }); } c.line(44, 13, 50, 9, 'red', 0.5, 1, G(5)); c.line(50, 9, 58, 5, 'red', 0.5, 1, G(5)); c.blob(5, 11, 4.4, 4.4, 'sky', 0.4, { z: 4, flat: 2 }); c.poly([[5, 11], [5, 6], [9, 9], [9, 12]], 'orange', 0.6, G(5)); },
  review(c, k) { shelf(c, 42, 22, 19); for (let i = 0; i < 4; i++) { c.rect(43 + i * 4, 11, 4, 11, ['blue', 'red', 'blue', 'green'][i], -0.2, { z: 6, edge: 0.7 }); c.rect(44 + i * 4, 13, 2, 3, 'paper', 0.6, G(6)); } paper(c, 44, 2, 9, 7); paper(c, 1, 5, 8, 11, 'paper', 4); c.blob(6, 14, 1.8, 1.8, 'red', 0.8, G(4)); },
  travel(c) { windowAt(c, 43, 3, 16, 13); c.line(47, 11, 55, 6, 'white', 0.8, 2, G(5)); c.line(50, 9, 48, 6, 'white', 0.4, 1, G(5)); c.line(51, 8, 54, 11, 'white', 0.4, 1, G(5)); paper(c, 1, 4, 8, 6, 'sky', 0); c.blob(4, 7, 1.6, 1.6, 'yellow', 1, G(4)); paper(c, 2, 13, 8, 6, 'orange', 0); c.poly([[3, 18], [6, 14], [9, 18]], 'teal', 0.3, G(4)); },
  teach(c) { c.rect(40, 3, 21, 18, 'wood', 0.6, { z: 3, edge: 0.7 }); c.rect(41, 4, 19, 15, 'teal', -1, G(3)); c.line(44, 8, 44, 14, 'white', 0.6, 1, G(3)); c.line(41, 11, 47, 11, 'white', 0.6, 1, G(3)); c.poly([[50, 15], [57, 15], [57, 8]], 'teal', -0.2, G(3)); c.line(50, 15, 57, 15, 'white', 0.8, 1, G(3)); c.line(57, 15, 57, 8, 'white', 0.8, 1, G(3)); c.line(50, 15, 57, 8, 'white', 0.8, 1, G(3)); c.rect(52, 19, 3, 1, 'white', 1, G(5)); clock(c, 5, 9, 4); },
  mail(c, k) { c.rect(41, 3, 20, 19, 'wood', -0.2, { z: 4, edge: 0.9 }); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = 43 + i * 6; const y = 5 + j * 6; c.rect(x, y, 5, 4, 'dkwood', -1.2, G(1)); if ((k.seed >> (i + j * 3)) & 1) c.rect(x + 1, y + 1, 3, 3, ['paper', 'sky', 'yellow'][(i + j) % 3], 0.4, G(2)); } c.rect(1, 6, 8, 12, 'red', 0.3, { z: 5, edge: 0.9 }); c.rect(2, 9, 6, 1, 'ink', 0, G(5, 0)); },
  test(c, k) { screen(c, 43, 3, 16, 11, 'ink', () => { for (let i = 0; i < 3; i++) { const ok = i !== k.seed % 3; c.rect(45, 5 + i * 3, 2, 2, ok ? 'green' : 'red', 0, G(4, ok ? 5 : 4)); c.rect(49, 5 + i * 3, 8 - i, 1, 'metal', 0, G(4, 4)); } }); shelf(c, 42, 23, 19); for (const [x, m] of [[44, 'green'], [49, 'pink'], [54, 'sky']]) { c.solid(x + 1, 20.5, 2, 2.6, m, 0.6, { p: 3, taper: 0.4, z: 6 }); c.rect(x + 1, 16, 1, 3, 'white', 0.7, G(6)); } paper(c, 1, 5, 8, 10, 'yellow', 3); },
  lead(c, k) { c.rect(41, 3, 20, 19, 'wood', 0.1, { z: 2, edge: 0.8 }); const m = ['yellow', 'pink', 'green', 'sky', 'orange']; for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { c.rect(43 + i * 4 + j % 2, 5 + j * 5, 3, 4, m[(i * 2 + j + k.seed) % 5], 0.6, G(4)); c.put(44 + i * 4 + j % 2, 5 + j * 5, 'red', 1, G(5)); } c.poly([[2, 4], [9, 6], [2, 9]], 'red', 0.8, G(4)); c.rect(1, 3, 1, 18, 'wood', 1, G(4)); },
  music(c) { for (const [x, y, m] of [[48, 9, 'red'], [56, 15, 'yellow']]) { c.blob(x, y, 5, 5, 'ink', 0.8, { z: 3, flat: 1.4 }); c.blob(x, y, 3.2, 3.2, 'ink', 0.2, { z: 3, flat: 2 }); c.blob(x, y, 1.7, 1.7, m, 0.9, G(4)); } c.rect(0, 8, 9, 18, 'dkwood', 0.6, { z: 5, edge: 0.8 }); c.blob(4.5, 13, 2.2, 2.2, 'ink', 0.8, G(6)); c.blob(4.5, 20, 3.2, 3.2, 'ink', 0.8, G(6)); c.blob(4.5, 20, 1.2, 1.2, 'metal', 1, G(7)); },
  fitness(c) { c.rect(43, 6, 17, 1, 'metal', 1, G(5)); for (const [x, h] of [[44, 9], [46, 7], [55, 7], [57, 9]]) c.rect(x, 6 - (h >> 1), 2, h, 'ink', 0.8, { z: 6, edge: 0.7 }); c.solid(51, 19, 5, 5, 'red', 0.5, G(5)); c.line(51, 12, 51, 15, 'dkwood', 1, 1, G(4)); paper(c, 1, 5, 8, 11, 'sky', 0); c.blob(5, 7.5, 1.3, 1.3, 'red', 0.6, G(4)); c.line(5, 9, 5, 12, 'red', 0.4, 1, G(4)); c.line(3, 8, 7, 11, 'red', 0.4, 1, G(4)); },
  idea(c, k) { c.rect(42, 3, 18, 17, 'white', 0.3, { z: 3, edge: 0.7 }); c.blob(51, 9, 3, 3, 'yellow', 0.9, G(4)); c.rect(50, 12, 3, 2, 'metal', 0.4, G(4)); for (const [x, y] of [[45, 6], [57, 6], [45, 14], [57, 14]]) { c.line(51, 10, x, y, 'ink', 0.8, 1, G(3)); c.rect(x - 1, y - 1, 3, 3, ['pink', 'sky', 'green', 'orange'][(x + y + k.seed) % 4], 0.6, G(4)); } paper(c, 1, 5, 8, 8, 'pink'); paper(c, 2, 15, 7, 7, 'yellow'); },
  none(c, k) { windowAt(c, 44, 3, 14, 13); for (const x of [42, 57]) for (let i = 0; i < 4; i++) c.rect(x + i, 1, 1, 18, k.lamp, [0.7, -0.4, 0.3, -0.6][i], G(5)); if (k.seed % 2) plant(c, 5, 27, 1.2); else { c.rect(0, 5, 9, 9, 'wood', 0.6, { z: 3, edge: 0.7 }); c.rect(1, 6, 7, 7, 'sky', 0.4, G(3)); c.blob(5, 10, 2, 2, 'orange', 0.6, G(4)); } },
};

/* ---- What it works with, on the desk or in its hand. Hand at (43, 29). */
const T = DESK;
const mug = (c, x, m = 'red') => { c.rect(x, T - 6, 6, 6, m, 0.4, { z: 22, edge: 0.8 }); c.rect(x + 6, T - 5, 2, 4, m, 0.2, G(22)); c.put(x + 6, T - 4, 'ink', 0, G(22, 0)); c.dots([[x + 1, T - 9], [x + 2, T - 10], [x + 2, T - 11], [x + 4, T - 8], [x + 5, T - 9], [x + 4, T - 10]], 'white', 0, G(22, 5)); };
const THING = {
  schedule(c) { c.blob(50, T - 6, 6, 6, 'yellow', 0.6, G(22)); c.blob(50, T - 6, 4.4, 4.4, 'paper', 1, { z: 24, flat: 2 }); c.line(50, T - 6, 50, T - 9, 'ink', 0, 1, G(25, 0)); c.line(50, T - 6, 52, T - 5, 'ink', 0, 1, G(25, 0)); for (const s of [-1, 1]) { c.blob(50 + s * 4, T - 12, 2.4, 2, 'yellow', 0.9, G(23)); c.line(50 + s * 4, T - 2, 50 + s * 5, T, 'metal', 0.8, 2, G(22)); } },
  research(c) { c.line(44, 31, 48, 26, 'wood', 0.6, 3, G(26)); c.blob(51, 21, 6.6, 6.6, 'yellow', 0.6, G(26)); c.blob(51, 21, 5, 5, 'sky', 0.4, { z: 27, flat: 2 }); c.line(48, 22, 51, 18, 'white', 0, 1, G(28, 6)); c.rect(47, T - 3, 12, 3, 'red', 0.3, { z: 20, edge: 0.7 }); },
  writing(c) { c.line(45, 33, 53, 18, 'yellow', 0.5, 4, G(26)); c.line(53, 18, 54, 16, 'pink', 0.6, 4, G(26)); c.line(44, 34, 45, 33, 'paper', 0.8, 3, G(26)); c.put(43, 35, 'ink', 0, G(27, 0)); c.poly([[46, T], [59, T], [57, T - 3], [49, T - 3]], 'paper', 0.8, { z: 21, n: [0, -0.6, 0.8] }); },
  design(c) { c.blob(52, 29, 7, 5, 'white', 0.8, { z: 18, flat: 4 }); c.blob(55, 31, 1.3, 1.1, 'dkwood', 0, G(25)); for (const [x, y, m] of [[48, 28, 'red'], [51, 26, 'yellow'], [55, 27, 'sky'], [50, 31, 'green']]) c.blob(x, y, 1.4, 1.2, m, 0.9, G(26)); c.line(45, 30, 50, 17, 'dkwood', 1.4, 1, G(27)); c.line(50, 17, 51, 14, 'pink', 0.9, 3, G(28)); },
  security(c) { c.rect(47, T - 11, 8, 9, 'yellow', 0, { ...G(24, 5) }); c.rect(50, T - 9, 2, 5, 'white', 0, G(24, 6)); for (const x of [46, 55]) c.rect(x, T - 12, 1, 11, 'red', 0.4, G(25)); c.rect(45, T - 2, 12, 2, 'red', 0.4, { z: 25, edge: 0.6 }); c.poly([[45, T - 12], [57, T - 12], [54, T - 15], [48, T - 15]], 'red', 0.6, G(25)); c.line(48, T - 16, 51, T - 19, 'metal', 0.8, 1, G(24)); c.line(51, T - 19, 54, T - 16, 'metal', 0.8, 1, G(24)); c.light(51, T - 7, 34, 26, 0.5); },
  cook(c) { c.solid(51, T - 4, 7, 4.6, 'red', 0.4, { p: 5, z: 23 }); c.rect(44, T - 9, 15, 1, 'red', 1.4, G(24)); c.rect(45, T - 10, 13, 1, 'orange', 0.8, G(23)); for (const x of [42, 59]) c.rect(x, T - 6, 2, 2, 'ink', 1, G(23)); c.line(46, T - 9, 43, T - 18, 'metal', 1, 1, G(22)); c.dots([[49, T - 13], [50, T - 14], [50, T - 15], [54, T - 12], [55, T - 13], [54, T - 14], [55, T - 15]], 'white', 0, G(22, 5)); },
  money(c) { for (const [x, n] of [[45, 3], [51, 6], [57, 2]]) for (let i = 0; i < n; i++) { c.rect(x - (i % 2), T - 2 - i * 2, 6, 2, 'yellow', 0.3, { z: 22 + i, edge: 0.9 }); } c.blob(48, T - 11, 3, 3, 'yellow', 0.9, G(26)); c.rect(48, T - 12, 1, 3, 'orange', -0.4, G(27)); },
  code(c) { c.line(44, 32, 51, 21, 'metal', 0.7, 4, G(26)); c.blob(52, 19, 4.4, 4.4, 'metal', 0.8, G(26)); c.poly([[51, 18], [54, 13], [58, 16], [54, 20]], 'dkwood', -1, G(27)); c.rect(49, T - 3, 4, 3, 'yellow', 0.4, { z: 22, edge: 0.7 }); c.blob(57, T - 2, 2, 2, 'metal', 0.8, G(22)); },
  support(c) { c.solid(51, T - 3, 7, 3.6, 'red', 0.4, { p: 5, taper: 0.15, z: 22 }); c.blob(51, T - 3, 2.6, 2.4, 'paper', 0.8, G(24)); for (const x of [45, 57]) c.solid(x, T - 9, 2.8, 2.4, 'red', 0.7, { p: 3, z: 25 }); c.rect(45, T - 12, 13, 3, 'red', 0.7, { z: 25, edge: 0.6 }); },
  garden(c) { c.solid(51, T - 5, 5, 5, 'sky', 0, { p: 5, taper: 0.1, z: 23 }); c.line(47, T - 4, 43, T - 10, 'sky', 0, 2, G(23)); c.line(42, T - 12, 44, T - 9, 'sky', 0.6, 2, G(24)); c.line(56, T - 8, 58, T - 5, 'sky', -0.3, 1, G(22)); c.line(58, T - 5, 56, T - 2, 'sky', -0.3, 1, G(22)); c.line(49, T - 11, 54, T - 11, 'sky', 0.8, 2, G(23)); c.dots([[41, T - 8], [42, T - 6], [40, T - 5]], 'sky', 0, G(24, 5)); },
  data(c) { c.rect(43, T - 13, 17, 13, 'wood', 0.7, { z: 22, edge: 0.8 }); c.rect(45, T - 11, 13, 9, 'dkwood', -0.8, G(21)); for (let j = 0; j < 3; j++) { c.rect(45, T - 10 + j * 3, 13, 1, 'metal', 1, G(22)); for (let i = 0; i < 4; i++) c.rect(45 + i * 2 + (i > 1 - j + 1 ? 4 : 0) + (j === 2), T - 11 + j * 3, 2, 3, ['red', 'yellow', 'sky'][j], 0.7, { z: 24, edge: 0.6 }); } },
  review(c) { c.rect(44, T - 2, 16, 2, 'paper', 1.6, G(20)); c.rect(45, T - 5, 12, 4, 'yellow', 0.4, { z: 24, edge: 0.8 }); c.rect(46, T - 1, 10, 1, 'red', 1.4, G(25)); c.rect(49, T - 11, 4, 6, 'red', 0.9, { z: 24, edge: 0.7 }); c.blob(51, T - 13, 4.4, 4, 'red', 1.3, G(25)); },
  travel(c, k) { c.rect(43, T - 11, 16, 11, k.colour === 'orange' ? 'teal' : 'orange', -0.4, { z: 23, edge: 0.8 }); for (const x of [46, 55]) c.rect(x, T - 11, 1, 11, 'dkwood', 0.4, G(24)); c.line(48, T - 13, 54, T - 13, 'dkwood', 1.2, 2, G(23)); c.blob(50, T - 6, 2, 2, 'sky', 0.8, G(24)); c.rect(51, T - 5, 3, 2, 'yellow', 0.7, G(24)); },
  teach(c) { c.poly([[42, T - 1], [50, T], [50, T - 9], [42, T - 10]], 'paper', 0.4, { z: 23, n: [0.3, 0, 0.95] }); c.poly([[51, T], [59, T - 1], [59, T - 10], [51, T - 9]], 'paper', 0.8, { z: 23, n: [-0.3, 0, 0.95] }); for (let i = 0; i < 3; i++) { c.rect(44, T - 8 + i * 2, 5, 1, 'ink', 1.6, G(24)); c.rect(52, T - 8 + i * 2, 5, 1, 'ink', 1.6, G(24)); } c.rect(42, T - 1, 18, 1, 'red', 0.6, G(24)); c.line(43, 27, 56, 17, 'wood', 1.6, 1, G(26)); c.put(56, 17, 'red', 1, G(26)); },
  mail(c) { for (const [x, y, m] of [[46, T - 8, 'sky'], [43, T - 9, 'paper']]) { c.rect(x, y, 14, 9, m, 0.5, { z: 24, edge: 0.4 }); c.line(x + 1, y + 1, x + 7, y + 5, 'dkwood', 0.8, 1, G(25)); c.line(x + 7, y + 5, x + 12, y + 1, 'dkwood', 0.8, 1, G(25)); } c.blob(50, T - 4, 1.7, 1.7, 'red', 0.9, G(26)); },
  test(c) { c.rect(43, T - 16, 13, 16, 'wood', 0.5, { z: 23, edge: 0.8 }); c.rect(44, T - 14, 11, 13, 'paper', 0.8, G(24)); c.rect(47, T - 17, 5, 3, 'metal', 0.8, { z: 25, edge: 0.6 }); for (let i = 0; i < 3; i++) { c.rect(49, T - 11 + i * 4, 5, 1, 'ink', 1.4, G(24)); if (i < 2) c.dots([[45, T - 11 + i * 4], [46, T - 10 + i * 4], [47, T - 12 + i * 4], [48, T - 13 + i * 4]], 'green', 0.8, G(25)); else c.dots([[45, T - 4], [47, T - 4], [46, T - 3], [45, T - 2], [47, T - 2]], 'red', 0.8, G(25)); } },
  lead(c) { for (let i = 0; i < 12; i++) c.blob(43 + i, 27 - i * 0.6, 1.2, 1.5 + i * 0.42, 'orange', 0.5, G(25)); c.blob(55, 20, 1.8, 6.4, 'dkwood', 0.4, G(26)); c.rect(43, 28, 2, 5, 'dkwood', 1, G(24)); for (const [a, b, d, e] of [[58, 15, 60, 13], [58, 20, 61, 20], [58, 25, 60, 27]]) c.line(a, b, d, e, 'white', 0, 1, G(24, 5)); },
  music(c, k) { const m = k.colour === 'red' ? 'sky' : 'red'; c.rect(43, T - 10, 17, 10, m, 0.2, { z: 23, edge: 0.9 }); for (const x of [47, 56]) { c.blob(x, T - 5, 3, 3, 'metal', 0, { z: 24, flat: 1 }); c.blob(x, T - 5, 1.2, 1.2, 'ink', 0.8, G(25)); } c.rect(49, T - 9, 5, 3, 'yellow', 0, G(24, 5)); c.rect(45, T - 13, 13, 1, m, 1, G(23)); c.rect(45, T - 12, 1, 2, m, 0.6, G(23)); c.rect(57, T - 12, 1, 2, m, 0.6, G(23)); c.dots([[49, 18], [49, 17], [49, 16], [50, 16], [51, 16], [51, 17], [51, 18], [48, 19], [50, 19]], 'yellow', 0, G(24, 6)); },
  fitness(c) { c.rect(45, 23, 12, 2, 'metal', 1, { z: 25, edge: 0.4 }); for (const x of [43, 56]) { c.rect(x, 19, 3, 10, 'ink', 0.8, { z: 26, edge: 0.9 }); c.rect(x + (x > 50 ? 3 : -2), 21, 2, 6, 'ink', 0.6, { z: 25, edge: 0.8 }); } c.solid(52, T - 3, 2.4, 3.4, 'sky', 0.4, { p: 4, z: 22 }); c.rect(51, T - 8, 3, 2, 'white', 0.8, G(22)); },
  idea(c) { c.blob(51, 22, 5.6, 5.6, 'yellow', 0, G(25, 5)); c.blob(49.5, 20.5, 2, 2, 'white', 0, G(26, 6)); c.dots([[49, 25], [50, 24], [51, 25], [52, 24], [53, 25]], 'orange', 0, G(26, 3)); c.rect(49, 28, 5, 4, 'metal', 0.6, { z: 25, edge: 0.8 }); c.rect(46, T - 4, 11, 4, 'wood', 0.8, { z: 24, edge: 0.7 }); for (const [a, b, d, e] of [[43, 16, 44, 17], [51, 13, 51, 14], [59, 16, 58, 17]]) c.line(a, b, d, e, 'yellow', 0, 1, G(24, 6)); c.light(51, 22, 36, 22, 0.4); },
  none(c, k) {
    const x = 51;
    if (k.pastime === 'mug') mug(c, 48, k.colour === 'red' ? 'sky' : 'red');
    if (k.pastime === 'cactus') { c.solid(x, T - 9, 3, 6, 'green', 0.5, { p: 3, z: 23 }); c.line(x + 3, T - 8, x + 6, T - 8, 'green', 0.4, 2, G(23)); c.line(x + 6, T - 8, x + 6, T - 12, 'green', 0.6, 2, G(23)); c.dots([[x - 1, T - 12], [x + 1, T - 9], [x - 1, T - 7]], 'paper', 0.8, G(24)); c.blob(x, T - 16, 2, 1.5, 'pink', 0.8, G(24)); c.solid(x, T - 2, 4.5, 2.8, 'brick', 1, { p: 6, taper: -0.15, z: 24 }); }
    if (k.pastime === 'fishbowl') { c.blob(x, T - 6, 7, 6.4, 'sky', 0, { z: 23, flat: 0.8, clip: (a, b) => b > T - 11 && b < T }); c.rect(x - 5, T - 11, 11, 1, 'white', 1, G(24)); c.blob(x, T - 5, 2.6, 1.7, 'orange', 0.8, G(25)); c.poly([[x + 2, T - 5], [x + 5, T - 7], [x + 5, T - 3]], 'orange', 0.4, G(25)); c.put(x - 1, T - 6, 'ink', 0, G(26, 0)); c.dots([[x - 4, T - 7], [x - 4, T - 9]], 'white', 0, G(25, 6)); }
    if (k.pastime === 'yarn') { c.blob(x, T - 5, 5.4, 5.4, 'pink', 0.3, G(23)); for (const d of [-3, 0, 3]) c.line(x - 4 + Math.abs(d) * 0.4, T - 5 + d, x + 3, T - 8 + d, 'pink', -0.8, 1, G(24)); c.line(x - 5, T - 9, x + 6, T - 15, 'wood', 1.6, 1, G(22)); c.line(x + 5, T - 9, x - 5, T - 15, 'wood', 1.6, 1, G(22)); c.line(x + 4, T - 1, x + 9, T - 1, 'pink', 0.4, 1, G(24)); }
    if (k.pastime === 'snowglobe') { c.blob(x, T - 8, 6, 6, 'sky', -0.4, { z: 23, flat: 0.8 }); c.poly([[x - 3, T - 5], [x, T - 12], [x + 3, T - 5]], 'green', 0.5, G(24)); c.dots([[x - 4, T - 9], [x + 3, T - 11], [x - 1, T - 13], [x + 4, T - 7]], 'white', 0, G(25, 6)); c.rect(x - 4, T - 5, 9, 1, 'white', 0.8, G(24)); c.rect(x - 5, T - 3, 11, 3, 'dkwood', 1, { z: 24, edge: 0.8 }); }
    if (k.pastime === 'cat') { c.blob(x, T - 5, 6, 5, 'orange', 0, { z: 22, clip: (a, b) => b < T }); c.blob(x - 1, T - 10, 5, 4.2, 'orange', 0.6, G(24)); for (const s of [-1, 1]) c.poly([[x - 1 + s * 4, T - 11], [x - 1 + s * 4, T - 16], [x - 1 + s, T - 13]], 'orange', 0.3, G(24)); c.blob(x - 1, T - 8.6, 2.6, 1.8, 'white', 0.9, G(25)); c.dots([[x - 3, T - 10], [x + 1, T - 10], [x - 3, T - 11], [x + 1, T - 11]], 'ink', 0, G(26, 0)); c.put(x - 1, T - 9, 'red', 0, G(26, 4)); c.blob(x, T - 3, 2.6, 2.6, 'white', 0.5, G(23)); c.line(x + 6, T - 2, x + 8, T - 8, 'orange', 0.2, 2, G(22)); }
  },
};
const HELD = new Set(['research', 'writing', 'design', 'code', 'teach', 'lead', 'fitness']);

/* ---- The character */
function head(c, k, cy, rx, ry, p, taper) {
  const m = k.colour; const top = cy - ry; const clip = k.head === 'dome' ? (x, y) => y <= cy + 7 : undefined;
  if (k.ears !== 'none' && !['headset', 'headphones'].includes(k.hat)) for (const s of [-1, 1]) {
    if (k.ears === 'disc') c.solid(CX + s * (rx + 0.5), cy + 1, 1.8, 3.2, k.second, 0.3, { p: 3, z: 10 }); else { c.rect(CX + s * (rx + 1) - 1, cy, 3, 2, 'metal', 0.6, G(10)); c.rect(CX + s * (rx + 2.4) - 0.5, cy - 1, 1, 4, 'metal', 1, G(10)); }
  }
  c.solid(CX, cy, rx, ry, m, 0.35, { p, taper, clip, z: 14 });
  if (k.head === 'dome') { c.rect(CX - 11, cy + 6, 23, 2, k.second, 0.5, { z: 15, edge: 0.6 }); }
  if (k.head === 'bucket') c.rect(CX - 13, cy - 8, 27, 2, m, 0.9, { z: 16, edge: 0.7 });
  if (k.head === 'box' || k.head === 'wide') { const q = Math.round(rx) - 2; c.dots([[CX - q, cy - ry + 2], [CX + q, cy - ry + 2], [CX - q, cy + ry - 2], [CX + q, cy + ry - 2]], m, -1.2, G(16)); }
  if (k.head === 'tall') for (const y of [cy + 7, cy + 8.6]) c.rect(CX - 5, Math.round(y), 11, 1, m, -0.9, G(16));
  return top;
}
function eyesAt(c, k, x, y, s, dark) {
  const m = dark ? 'ink' : k.eyeColour; const o = dark ? G(20, 0) : G(20, 5.6); const D = (pts) => c.dots(pts.map(([a, b]) => [x + a * s, y + b]), m, 0, o);
  if (k.eyes === 'dot') D([[0, 0], [1, 0], [0, 1], [1, 1]]);
  if (k.eyes === 'round') { D([[0, -1], [1, -1], [0, 0], [1, 0], [0, 1], [1, 1]]); if (dark) c.put(x, y - 1, 'white', 0, G(21, 6)); }
  if (k.eyes === 'wide') { D([[-1, 0], [0, -1], [1, -1], [0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [-1, 1], [0, 2], [1, 2]]); c.put(x + (s > 0 ? 1 : 0), y + 1, dark ? 'white' : 'ink', 0, G(21, dark ? 6 : 0)); }
  if (k.eyes === 'smile') D([[-1, 1], [0, 0], [1, 0], [2, 1]]);
  if (k.eyes === 'sleepy') D([[-1, 0], [0, 1], [1, 1], [2, 0]]);
  if (k.eyes === 'flat') D([[-1, 0], [0, 0], [1, 0], [2, 0]]);
  if (k.eyes === 'angled') D([[-1, 0], [0, 0], [0, 1], [1, 0], [1, 1], [1, -1], [2, -1], [2, 0]]);
  if (k.eyes === 'wink') { if (s < 0) D([[0, -1], [1, -1], [0, 0], [1, 0], [0, 1], [1, 1]]); else D([[-1, 1], [0, 0], [1, 0], [2, 1]]); }
  if (k.eyes === 'glasses') { D([[0, 0], [1, 0], [0, 1], [1, 1]]); for (const [a, b] of [[-2, -1], [-2, 0], [-2, 1], [-2, 2], [3, -1], [3, 0], [3, 1], [3, 2], [-1, -2], [0, -2], [1, -2], [2, -2], [-1, 3], [0, 3], [1, 3], [2, 3]]) c.put(x + a * s, y + b, 'yellow', 0.8, G(21)); }
}
function mouthAt(c, k, y, dark) {
  const m = dark ? 'ink' : k.eyeColour; const o = dark ? G(20, 0) : G(20, 5);
  if (k.mouth === 'line') c.rect(CX - 2, y, 5, 1, m, 0, o); if (k.mouth === 'small') c.rect(CX, y, 2, 1, m, 0, o);
  if (k.mouth === 'grin') { c.rect(CX - 2, y + 1, 5, 1, m, 0, o); c.dots([[CX - 3, y], [CX + 3, y]], m, 0, o); }
  if (k.mouth === 'open') { c.rect(CX - 2, y, 5, 1, m, 0, o); c.rect(CX - 1, y + 1, 3, 1, 'red', 0, G(20, 4)); }
}
function face(c, k, cy, rx) {
  const w = Math.round(Math.min(rx - 2.4, 11)); const gap = Math.max(3, Math.round(w * 0.48)); let dark = false; let y = cy; let my = cy + 4;
  if (k.face === 'panel') c.solid(CX, cy + 0.5, w, 5.4, 'ink', 0, { p: 6, ...G(17, 0.4) });
  if (k.face === 'crt') { c.solid(CX, cy + 0.5, w + 0.8, 6, k.second, 0.5, { p: 5, z: 16 }); c.solid(CX, cy + 0.5, w - 0.8, 4.6, 'blue', 0, { p: 4, ...G(17, 1) }); for (let j = -3; j < 5; j += 2) c.rect(CX - w + 3, cy + j, w * 2 - 5, 1, 'blue', 0, G(17, 1.5)); }
  if (k.face === 'visor') { c.rect(CX - Math.round(rx) + 1, cy - 3, Math.round(rx) * 2 - 1, 6, 'ink', 0, G(17, 0.4)); c.rect(CX - Math.round(rx) + 1, cy - 4, Math.round(rx) * 2 - 1, 1, k.second, 1, G(17)); my = cy + 5; dark = 'mouth'; }
  if (k.face === 'goggles') { const g = Math.max(4, gap); for (const s of [-1, 1]) { c.blob(CX + 0.5 + s * g, cy, 4.4, 4.4, k.second === 'ink' ? 'metal' : k.second, 0.8, G(18)); c.blob(CX + 0.5 + s * g, cy, 3.2, 3.2, 'ink', 0, G(19, 0.4)); } my = cy + 6; dark = 'mouth'; }
  if (k.face === 'lens') { c.blob(CX, cy, 6, 6, 'metal', 0.6, G(18)); c.blob(CX, cy, 4.8, 4.8, 'ink', 0, G(18, 0.4)); c.blob(CX, cy, 3, 3, k.eyeColour, 0, G(19, 3.4)); c.blob(CX, cy, 1.5, 1.5, 'ink', 0, G(20, 0)); c.rect(CX - 2, cy - 2, 2, 2, 'white', 0, G(21, 6)); if (['sleepy', 'flat', 'angled'].includes(k.eyes)) c.solid(CX, cy, 6, 6, k.colour, -0.2, { z: 20, clip: (a, b) => b < cy - 1 }); if (k.eyes === 'smile') c.solid(CX, cy, 6, 6, k.colour, -0.2, { z: 20, clip: (a, b) => b > cy + 2 }); return; }
  if (k.face === 'bare') { dark = true; for (const s of [-1, 1]) c.blob(CX + s * (gap + 2.5), cy + 3, 1.8, 1.2, k.colour === 'red' || k.colour === 'pink' ? 'orange' : 'pink', 0.7, G(17)); }
  const g = k.face === 'goggles' ? Math.max(4, gap) : gap;
  for (const s of [-1, 1]) eyesAt(c, k, s > 0 ? CX + g : CX - g + (k.face === 'goggles' ? 1 : 0), y - (k.face === 'panel' || k.face === 'crt' ? 1 : 0), s, dark === true);
  mouthAt(c, k, my - (k.face === 'panel' || k.face === 'crt' ? 1 : 0), Boolean(dark));
}
function topping(c, k, top, rx) {
  const t = Math.round(top); const m = k.second;
  const kind = k.hat ?? k.top;
  if (kind === 'ball') { c.rect(CX, t - 4, 1, 5, 'metal', 0.6, G(12)); c.blob(CX, t - 5, 1.9, 1.9, 'red', 0.9, G(13)); }
  if (kind === 'twin') for (const s of [-1, 1]) { c.line(CX + s * 3, t + 1, CX + s * 6, t - 4, 'metal', 0.6, 1, G(12)); c.blob(CX + s * 6, t - 5, 1.6, 1.6, m, 0.9, G(13)); }
  if (kind === 'propeller') { c.solid(CX, t + 1, 5, 3, m, 0.7, { z: 15, clip: (x, y) => y <= t + 1 }); c.rect(CX, t - 4, 1, 3, 'metal', 0.8, G(12)); c.blob(CX - 4, t - 4, 4, 1.3, 'red', 0.8, G(13)); c.blob(CX + 4, t - 4, 4, 1.3, 'yellow', 0.6, G(13)); }
  if (kind === 'sprout') { c.rect(CX, t - 3, 1, 4, 'green', 0.4, G(12)); c.blob(CX - 2.6, t - 4, 2.8, 1.8, 'green', 0.9, G(13)); c.blob(CX + 2.8, t - 5, 2.8, 1.8, 'green', 0.5, G(13)); }
  if (kind === 'bulb') { c.rect(CX - 2, t - 1, 5, 2, 'metal', 0.6, G(15)); c.blob(CX, t - 4, 3, 3.2, 'yellow', 0, G(15, 4.6)); c.put(CX - 1, t - 5, 'white', 0, G(16, 6)); }
  if (kind === 'cat') for (const s of [-1, 1]) { const x = CX + s * Math.min(rx - 3, 8); c.poly([[x - 4, t + 5], [x + s, t - 4], [x + 4, t + 5]], k.colour, -0.5, G(13)); c.poly([[x - 1, t + 2], [x + s, t - 1], [x + 1, t + 2]], k.colour === 'pink' ? 'red' : 'pink', -0.2, G(14)); }
  if (kind === 'bolt') { c.solid(CX, t - 1, 4, 1.6, 'metal', 0.8, { p: 6, z: 14 }); c.rect(CX - 1, t - 4, 3, 3, 'metal', 0.4, { z: 13, edge: 0.6 }); }
  if (kind === 'fin') for (let i = 0; i < 9; i++) c.rect(CX - 4 + i, t - Math.round(4.5 * Math.sin((i + 1) / 10 * Math.PI)), 1, 6, m, 0.9 - i * 0.12, G(13));
  if (kind === 'bun') { c.blob(CX, t - 2, 4, 3.2, m, 0.6, G(13)); c.rect(CX - 3, t, 7, 1, 'yellow', 0.8, G(14)); }
  if (kind === 'chef') { c.rect(CX - 7, t - 2, 15, 4, 'white', 0.5, { z: 18, edge: 0.4 }); for (const [x, y, r] of [[-5, -4, 4], [5, -4, 4], [0, -5, 4.6]]) c.blob(CX + x, t + y, r, r * 0.8, 'white', 0.6, G(18)); }
  if (kind === 'beret') { c.blob(CX - 2, t, 10, 3.6, k.colour === 'red' ? 'sky' : 'red', 0.5, G(18)); c.rect(CX - 1, t - 5, 1, 2, 'red', 0.8, G(18)); }
  if (kind === 'hardhat') { c.solid(CX, t + 2, 9.5, 6.5, k.colour === 'yellow' ? 'white' : 'yellow', 0.4, { z: 18, clip: (x, y) => y <= t + 1 }); c.rect(CX - 12, t + 1, 25, 2, k.colour === 'yellow' ? 'white' : 'yellow', 0.8, { z: 19, edge: 0.6 }); c.rect(CX - 1, t - 5, 3, 6, k.colour === 'yellow' ? 'white' : 'yellow', 1.4, G(19)); }
  if (kind === 'police' || kind === 'postcap') { const h = kind === 'police' ? 'ink' : k.colour === 'blue' ? 'red' : 'blue'; c.solid(CX, t - 2, 10, 3.6, h, 0.7, { p: 3, z: 18 }); c.rect(CX - 8, t, 17, 2, h, 1.4, G(19)); c.rect(CX - 7, t + 2, 15, 1, 'ink', 0, G(19, 0.6)); c.blob(CX, t - 2, 1.8, 1.8, 'yellow', 1, G(20)); }
  if (kind === 'scholar') { c.rect(CX - 6, t - 1, 13, 3, 'ink', 0.9, G(18)); c.poly([[CX - 12, t - 2], [CX, t - 6], [CX + 12, t - 2], [CX, t + 1]], 'ink', 1.3, G(19)); c.line(CX, t - 2, CX + 10, t - 1, 'yellow', 0.8, 1, G(20)); c.rect(CX + 10, t - 1, 1, 5, 'yellow', 0.8, G(20)); }
  if (kind === 'straw' || kind === 'sunhat') { const h = kind === 'straw' ? 'yellow' : 'white'; c.solid(CX, t - 1, 7, 5, h, 0, { z: 18, clip: (x, y) => y < t }); c.solid(CX, t + 0.6, 15, 2, h, 0.2, G(19)); c.rect(CX - 7, t - 2, 15, 1, kind === 'straw' ? 'red' : 'sky', 0.6, G(20)); }
  if (kind === 'explorer') { c.solid(CX, t, 8.5, 6, 'wood', 1, { z: 18, clip: (x, y) => y < t + 1 }); c.solid(CX, t + 1, 13, 1.6, 'wood', 1.4, { p: 4, z: 19 }); c.rect(CX - 8, t - 1, 17, 1, 'dkwood', 0.8, G(20)); }
  if (kind === 'visorcap') { c.rect(CX - Math.round(rx), t + 2, Math.round(rx) * 2 + 1, 2, 'green', 0.2, G(18)); c.solid(CX, t + 4, rx + 2, 1.8, 'green', 0.9, { p: 4, z: 19 }); }
  if (kind === 'sweatband') { c.rect(CX - Math.round(rx) + 1, t + 2, Math.round(rx) * 2 - 1, 3, k.colour === 'red' ? 'white' : 'red', 0.8, { z: 18, edge: 0.4 }); c.rect(CX - Math.round(rx) + 1, t + 3, Math.round(rx) * 2 - 1, 1, 'white', 0.8, G(18)); }
  if (kind === 'headset' || kind === 'headphones') { const q = Math.round(rx) + 1; const hm = kind === 'headset' ? 'ink' : k.colour === 'yellow' ? 'red' : 'yellow'; for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40; c.blob(CX + q * Math.cos(a), t + 8 - (10) * Math.sin(a), 1.2, 1.2, hm, 1, G(13)); } for (const s of [-1, 1]) c.solid(CX + s * q, t + 10, kind === 'headset' ? 2 : 2.8, 3.8, hm, 0.9, { p: 3, z: 20 }); if (kind === 'headset') { c.line(CX - q, t + 13, CX - 5, t + 17, 'ink', 1.6, 1, G(22)); c.blob(CX - 5, t + 17, 1.4, 1.2, 'ink', 1.8, G(22)); } }
}
const BUILD = { plain: [10.5, 3.4], broad: [12.5, 3.4], slim: [8.4, 3.6], round: [11.6, 2.3], square: [10.5, 8] };
function body(c, k, y0, arms) {
  const [w, bp] = BUILD[k.build ?? 'plain'];
  const m = k.sameBody ? k.colour : k.second; const y = 36; const arm = k.sameBody ? k.second : k.colour;
  c.rect(CX - 2, y0 - 1, 5, 4, 'metal', -0.4, { z: 9, edge: 0.5 });
  c.solid(CX, y, w, y - y0 - 1, m, 0, { p: bp, z: 12, taper: 0.06 });
  const b = Math.round(y0) + 3;
  if (k.wear === 'buttons') c.dots([[CX, b + 1], [CX, b + 3], [CX, b + 5]], 'yellow', 0.9, G(14)); if (k.wear === 'gauge') { c.blob(CX - 3, b + 3, 2.6, 2.6, 'paper', 0.8, { z: 14, flat: 2 }); c.line(CX - 3, b + 3, CX - 2, b + 1, 'red', 0, 1, G(15, 4)); c.dots([[CX + 3, b + 1], [CX + 5, b + 1]], 'green', 0, G(14, 5)); c.put(CX + 3, b + 3, 'red', 0, G(14, 4)); }
  if (k.wear === 'scarf') { const s = m === 'red' ? 'sky' : 'red'; c.solid(CX, b - 2, 8, 2, s, 0.5, { p: 3, z: 15 }); c.rect(CX + 3, b, 4, 6, s, 0.2, { z: 15, edge: 0.5 }); }
  if (k.wear === 'bowtie') { const s = m === 'red' ? 'yellow' : 'red'; for (const q of [-1, 1]) c.poly([[CX, b], [CX + q * 4, b - 2], [CX + q * 4, b + 2]], s, 0.7, G(15)); c.put(CX, b, s, -0.6, G(16)); }
  if (k.wear === 'apron') { c.rect(CX - 6, b + 1, 13, 10, m === 'white' ? 'sky' : 'white', 0.4, { z: 15, edge: 0.4 }); c.line(CX - 6, b + 1, CX - 4, b - 3, 'white', 0.3, 1, G(15)); c.line(CX + 6, b + 1, CX + 4, b - 3, 'white', 0.3, 1, G(15)); }
  if (k.wear === 'heart') { const s = ['red', 'pink'].includes(m) ? 'white' : 'red'; c.dots([[-2, 0], [-1, 0], [1, 0], [2, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [0, 3]].map(([a, q]) => [CX + a - 3, b + q]), s, 1, G(14)); }
  if (k.wear === 'stripe') c.solid(CX, y, w, y - y0 - 1, k.second === m ? 'white' : k.second, 0.3, { p: bp, z: 12, taper: 0.06, clip: (x, q) => q >= b + 1 && q < b + 4 });
  if (k.wear === 'pocket') { c.rect(CX + 2, b + 1, 5, 5, m, -0.8, { z: 14, edge: 0.6 }); c.rect(CX + 3, b - 1, 1, 3, 'yellow', 0.8, G(15)); c.rect(CX + 5, b, 1, 2, 'sky', 0.8, G(15)); }
  if (k.wear === 'tie') { c.poly([[CX - 1, b - 2], [CX + 1, b - 2], [CX + 2, b + 5], [CX, b + 7], [CX - 2, b + 5]], m === 'red' ? 'yellow' : 'red', 0.7, G(15)); }
  if (!arms) return arm;
  // arms: the left one shows the pose, the right one holds the tool or rests on the desk
  const L = CX - w + 0.5; const R = CX + w - 0.5; const hand = (x, q, z = 24) => c.solid(x, q, 3, 2.4, arm, 0.8, { p: 3, z });
  const pose = k.pose ?? 'desk';
  if (pose === 'wave') { c.line(L, y0 + 5, L - 5, y0 + 2, 'metal', 0.4, 3, G(16)); c.line(L - 5, y0 + 2, L - 5, y0 - 6, 'metal', 0.5, 3, G(17)); c.solid(L - 5, y0 - 8, 3, 3, arm, 0.9, { p: 3, z: 24 }); }
  else if (pose === 'fold') { c.line(L, y0 + 5, L - 1, T - 3, 'metal', 0.4, 3, G(16)); hand(CX - 4, T - 1.6); }
  else if (pose === 'chin') { c.line(L, y0 + 5, L - 3, T - 3, 'metal', 0.4, 3, G(16)); c.line(L - 3, T - 3, CX - 7, y0 + 2, 'metal', 0.6, 3, G(22)); hand(CX - 6, y0); }
  else { c.line(L, y0 + 5, CX - 14, T - 3, 'metal', 0.4, 3, G(16)); hand(CX - 14, T - 1.6); }
  if (HELD.has(k.role)) { c.line(R, y0 + 5, CX + 14, y0 + 8, 'metal', 0.4, 3, G(16)); c.line(CX + 14, y0 + 8, 43, 30, 'metal', 0.5, 3, G(24)); }
  else if (pose === 'fold') { c.line(R, y0 + 5, R + 1, T - 3, 'metal', 0.4, 3, G(16)); hand(CX + 4, T - 1.6); }
  else { c.line(R, y0 + 5, CX + 14, T - 3, 'metal', 0.4, 3, G(16)); hand(CX + 14, T - 1.6); }
  return arm;
}

// The bot itself, for the room and for its window. Returns the colour of its hands.
export function figure(c, k, { arms = true } = {}) {
  const [rx, ry, p, taper] = SHAPE[k.head]; const chin = 25.5; const cy = Math.round(chin - (k.head === 'dome' ? 7 : ry));
  c.shade((x, y) => ((x - CX - 3) / (rx + 1.5)) ** 2 + ((y - cy - 3) / (ry + 1)) ** 2 < 1 || (y > 26 && Math.abs(x - CX - 3) < 12), 0.6); // cast on the wall
  const arm = body(c, k, 26, arms); const lean = arms && k.pose === 'lean' ? 2 : 0; CX += lean;
  const top = head(c, k, cy, rx, ry, p, taper); topping(c, k, top, rx); face(c, k, k.head === 'dome' ? cy : cy + (k.hat && k.hat !== 'headset' && k.hat !== 'headphones' ? 1 : 0), k.head === 'pear' ? rx - 1 : rx);
  CX -= lean; return arm;
}

export function draw(k) {
  const c = new Canvas(W, H, 0.24);
  wall(c, k); ROOM[k.role](c, k);
  const arm = figure(c, k);
  c.rect(0, T, W, 1, 'wood', 1.5, G(20)); c.rect(0, T + 1, W, 3, 'wood', 0.3, G(20)); c.rect(0, T + 4, W, 2, 'wood', -0.9, G(18));
  c.shade((x, y) => y === T && ((x > CX - 17 && x < CX + 17) || x > 44), 0.75);
  THING[k.role](c, k);
  if (HELD.has(k.role)) c.solid(43, 30, 2.8, 2.8, arm, 0.9, { p: 3, z: 30 });
  c.light(18, -2, 34, 50, 0.95); c.light(54, 10, 36, 32, 0.4);
  const px = c.render(); if (!k.flip) return px;
  const out = new Uint8Array(px.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out.set(px.subarray((y * W + x) * 4, (y * W + x) * 4 + 4), (y * W + W - 1 - x) * 4);
  return out;
}
