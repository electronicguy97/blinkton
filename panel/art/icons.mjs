// The five pictures on the tabs, 18x15 cells, and the picture for a page with nothing on it.
import { Canvas } from './engine.mjs';
export const TAB_W = 18; export const TAB_H = 15; const G = (z, e) => ({ z, e });
const D = {
  alley(c) { c.rect(3, 6, 12, 9, 'brick', 0.6, { z: 3, edge: 0.7 }); c.poly([[1, 7], [9, 0], [17, 7]], 'red', 0.5, G(5)); c.rect(1, 7, 16, 1, 'metal', 0.8, G(6)); c.rect(5, 9, 5, 4, 'yellow', 0, G(6, 5)); c.rect(7, 9, 1, 4, 'wood', 0.4, G(7)); c.rect(12, 10, 2, 5, 'green', 0.8, G(6)); },
  notes(c) { c.rect(3, 2, 12, 12, 'dkwood', -0.6, G(1)); c.rect(2, 1, 12, 12, 'paper', 0.7, { z: 3, edge: 0.4 }); for (const [y, w] of [[5, 8], [7, 6], [9, 8]]) c.rect(4, y, w, 1, 'ink', 0.8, G(4)); c.blob(8, 1.5, 1.8, 1.8, 'red', 1, G(8)); },
  mail(c) { c.rect(1, 3, 16, 11, 'paper', 0.5, { z: 3, edge: 0.6 }); c.line(1, 3, 8, 9, 'red', 0.6, 1, G(5)); c.line(16, 3, 9, 9, 'red', 0.6, 1, G(5)); c.line(1, 13, 6, 8, 'paper', -1.4, 1, G(4)); c.line(16, 13, 11, 8, 'paper', -1.4, 1, G(4)); },
  town(c) { c.rect(0, 13, 18, 2, 'green', 0.4, G(2)); c.rect(8, 4, 7, 10, 'teal', 0.6, { z: 4, edge: 0.7 }); c.poly([[7, 4], [11.5, 0], [16, 4]], 'orange', 0.6, G(6)); c.blob(11.5, 7, 2, 2, 'paper', 1.2, G(7)); c.put(11, 7, 'ink', 0, G(8, 0)); c.put(11, 6, 'ink', 0, G(8, 0)); c.rect(10, 11, 3, 3, 'wood', 0.2, G(6)); c.rect(3, 9, 1, 5, 'wood', 0.6, G(3)); c.blob(3.5, 7, 3.2, 3.2, 'green', 0.7, G(5)); },
  setup(c) { c.line(4, 13, 13, 3, 'wood', 1, 2, G(5)); c.blob(4, 12.5, 2.2, 2.2, 'pink', 0.8, G(7)); c.blob(3, 13.5, 1.4, 1.2, 'pink', 0.6, G(7)); c.rect(4, 1, 5, 5, 'sky', 0.4, { z: 4, edge: 0.6 }); c.dots([[5, 3], [7, 3]], 'ink', 0, G(6, 0)); c.rect(5, 0, 3, 1, 'yellow', 0.8, G(5)); c.rect(11, 9, 6, 5, 'yellow', 0.5, { z: 4, edge: 0.7 }); c.rect(12, 8, 4, 1, 'metal', 0.9, G(5)); },
};
export function drawTab(id) { const c = new Canvas(TAB_W, TAB_H, 0.55, true); D[id](c); c.light(4, -4, 20, 30, 0.35); return c.render(); }

// 80x44: a tidy desk by a window at dusk. For Notes and Mail when nothing is there.
export const CALM_W = 80; export const CALM_H = 44;
export function drawCalm(kind) {
  const c = new Canvas(CALM_W, CALM_H, 0.24); c.rect(0, 0, 80, 34, 'teal', -0.8, G(0)); for (let x = 0; x < 80; x += 8) c.rect(x, 0, 1, 34, 'teal', -1.4, G(0));
  c.rect(24, 3, 32, 25, 'wood', 0.5, { z: 4, edge: 0.8 }); for (let j = 0; j < 21; j++) c.rect(26, 5 + j, 28, 1, ['purple', 'pink', 'orange', 'yellow'][Math.min(3, j / 5.3 | 0)], 0, G(1, 2.6 + (j % 5) * 0.3)); c.blob(44, 19, 4, 4, 'yellow', 0, G(2, 6)); c.poly([[26, 26], [26, 21], [33, 18], [41, 24], [48, 21], [54, 24], [54, 26]], 'ink', 0, G(3, 1.4)); c.rect(39, 5, 2, 21, 'wood', 0.6, G(5)); c.rect(26, 15, 28, 1, 'wood', 0.4, G(5));
  c.rect(0, 33, 80, 2, 'wood', 1.4, G(9)); c.rect(0, 35, 80, 9, 'wood', 0.1, G(8)); for (let x = 9; x < 80; x += 20) c.rect(x, 36, 1, 8, 'wood', -0.9, G(8));
  c.solid(12, 29, 4.4, 4, 'brick', 0.7, { p: 5, taper: -0.2, z: 12 }); for (const [a, b] of [[-4, -8], [0, -11], [4, -8], [-2, -6], [3, -5]]) { c.line(12, 26, 12 + a, 26 + b, 'green', -0.4, 1, G(11)); c.blob(12 + a, 26 + b, 2.4, 1.7, 'green', 0.6, G(12)); }
  if (kind === 'notes') { c.rect(60, 27, 9, 6, 'red', 0.4, { z: 14, edge: 0.8 }); c.rect(69, 28, 2, 4, 'red', 0.1, G(13)); c.put(69, 29, 'ink', 0, G(14, 0)); c.dots([[62, 23], [63, 22], [63, 21], [66, 24], [67, 23], [66, 22]], 'white', 0, G(15, 5)); }
  else { c.rect(56, 24, 16, 9, 'red', 0.3, { z: 13, edge: 0.9 }); c.blob(64, 24, 8, 4, 'red', 0.6, { z: 13, clip: (x, y) => y < 25 }); c.rect(60, 27, 8, 1, 'ink', 0, G(15, 0)); c.rect(72, 21, 1, 8, 'yellow', 0.6, G(14)); c.rect(72, 21, 4, 3, 'yellow', 0.8, G(14)); }
  c.light(42, 12, 30, 44, 0.75); c.light(10, 0, 30, 36, 0.35); return c.render();
}
export const PIN = ['.rrrrr.', '..rrr..', '..rrr..', '.rrrrr.', 'rrrrrrr', '...w...', '...w...'];

// A cup on the sill while a light is on: warm, half warm, cold. The steam goes, the cup stays.
export const CUPS = [
  ['...w..w....', '..w..w.....', '...w..w....', '...........', 'ooooooooo..', 'orrrrrrrooo', 'owwwwwwwo.o', 'orrrrrrrooo', '.orrrrro...', '..ooooo....'],
  ['...........', '...........', '....w......', '...........', 'ooooooooo..', 'orrrrrrrooo', 'owwwwwwwo.o', 'orrrrrrrooo', '.orrrrro...', '..ooooo....'],
  ['...........', '...........', '...........', '...........', 'ooooooooo..', 'okkkkkkkooo', 'obbbbbbbo.o', 'obbbbbbbooo', '.obbbbbo...', '..ooooo....'],
];
export const GLASS = ['..oooo....', '.owwwwo...', 'owoooowo..', 'owo..owo..', 'owo..owo..', 'owoooowo..', '.owwwwwo..', '..oooowwo.', '.....owwwo', '......owwo'];
export const PAPER = ['ooooooooooooo', 'owwwwwwwwwwwo', 'owkkkkkkkkkwo', 'owwwwwwwwwwwo', 'owkkkkwnnnnwo', 'owwwwwwnnnnwo', 'owkkkkwnnnnwo', 'owwwwwwwwwwwo', 'owkkkkwkkkkwo', 'ooooooooooooo'];
