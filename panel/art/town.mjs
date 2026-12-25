// The lots below the building. Every note put away builds something; nothing is ever taken back.
import { Canvas, RAMP } from './engine.mjs';
export const LOT_W = 56; export const LOT_H = 62; const B = 49; // B: where things stand

// at: how many notes put away until each step of a lot. The last one opens it.
export const LOTS = [
  { id: 'garden', at: [1, 2, 3] },
  { id: 'tree', at: [5, 8] },
  { id: 'market', at: [14], shop: true },
  { id: 'pond', at: [18, 22] },
  { id: 'umbrella', at: [32], shop: true },
  { id: 'clock', at: [44] },
  { id: 'returns', at: [58], shop: true },
  { id: 'glasshouse', at: [74] },
  { id: 'gossip', at: [92], shop: true },
];
export const LANTERNS = 100; // strings of lights over everything; from here every note adds a star

// What the lots look like after n notes: step 0 is still empty, need/done count the fence of the next one, until it is whole.
export function plan(n) {
  let before = 0; let next = true;
  return LOTS.map((lot) => {
    const step = lot.at.filter((a) => n >= a).length; const goal = lot.at.at(-1);
    const out = { ...lot, step, full: step === lot.at.length, next: false, need: 0, done: 0 };
    if (n < goal && next) { Object.assign(out, { next: true, need: goal - before, done: n - before }); next = false; }
    before = lot.at.at(-1); return out;
  });
}

const G = (z, e) => ({ z, e });
const pane = (c, x, y, w, h, m = 'wood') => { c.rect(x - 1, y - 1, w + 2, h + 2, m, 0.6, { z: 6, edge: 0.8 }); c.rect(x, y, w, h, 'yellow', 0, G(5, 4)); };
const door = (c, x, y, h, m) => { c.rect(x, y, 9, h, m, 0, { z: 6, edge: 0.9 }); c.rect(x + 2, y + 2, 5, 6, 'yellow', 0, G(6, 4)); c.put(x + 7, y + (h >> 1) + 2, 'yellow', 1, G(7)); };
const siding = (c, x, y, w, h, m) => { c.rect(x, y, w, h, m, 0, { z: 4, edge: 0.7 }); for (let j = y + 4; j < y + h; j += 4) c.rect(x, j, w, 1, m, -0.8, G(4)); };
const bush = (c, x, y, s = 1) => { for (const [a, b, r] of [[-3, -2, 3], [3, -2, 3], [0, -4, 3.6]]) c.blob(x + a * s, y + b * s, r * s, r * 0.8 * s, 'green', 0.4, G(8)); };
const flower = (c, x, y, m) => { c.rect(x, y - 4, 1, 5, 'green', 0.2, G(8)); c.dots([[x - 1, y - 5], [x + 1, y - 5], [x, y - 6], [x, y - 4]], m, 1.2, G(9)); c.put(x, y - 5, 'yellow', 1.4, G(9)); };

const DRAW = {
  garden(c, s) {
    c.solid(28, B - 1, 23, 4, 'dkwood', 0.2, { p: 4, z: 3 });
    if (s === 1) { c.rect(28, B - 7, 1, 6, 'green', 0.8, G(8)); c.blob(25.5, B - 8, 2.8, 1.6, 'green', 1.4, G(9)); c.blob(31, B - 9, 2.8, 1.6, 'green', 1, G(9)); }
    if (s >= 2) for (const [x, m] of [[12, 'red'], [20, 'yellow'], [28, 'pink'], [36, 'sky'], [44, 'red']]) flower(c, x, B - 1, m);
    if (s >= 3) { for (const [x, m] of [[8, 'pink'], [16, 'white'], [24, 'red'], [32, 'yellow'], [40, 'purple'], [48, 'pink']]) flower(c, x, B - 4, m); c.rect(6, B + 2, 45, 1, 'white', 0.4, G(9)); for (let x = 6; x < 51; x += 4) c.rect(x, B - 1, 2, 5, 'white', 0.6, G(9)); for (const [x, y] of [[18, B - 17], [37, B - 21]]) { c.dots([[x - 1, y - 1], [x - 2, y - 2], [x - 2, y], [x + 1, y - 1], [x + 2, y - 2], [x + 2, y]], 'orange', 1.4, G(10)); c.put(x, y, 'ink', 0.6, G(10)); } }
  },
  tree(c, s) {
    if (s === 1) { c.rect(27, B - 12, 2, 12, 'wood', 0.2, G(5)); c.blob(28, B - 15, 6, 5.5, 'green', 0.4, G(7)); return; }
    c.rect(17, B - 19, 5, 19, 'wood', 0, { z: 5, edge: 0.7 }); for (const [x, y, r] of [[12, 25, 8], [27, 25, 8], [19, 17, 10], [20, 27, 9]]) c.blob(x, y, r, r * 0.8, 'green', 0.3, G(7));
    for (const [x, y] of [[13, 22], [24, 15], [27, 27], [18, 28]]) c.blob(x, y, 1.5, 1.5, 'red', 0.8, G(9));
    c.rect(31, B - 9, 20, 2, 'wood', 1, { z: 9, edge: 0.4 }); c.rect(31, B - 5, 20, 2, 'wood', 1.2, { z: 9, edge: 0.4 }); for (const x of [32, 48]) c.rect(x, B - 9, 2, 10, 'metal', 0.2, G(8));
    c.blob(41, B - 9, 4.4, 3.4, 'orange', 0.4, G(11)); c.blob(37, B - 12, 3.2, 2.8, 'orange', 0.9, G(12)); c.dots([[35, B - 15], [35, B - 14], [39, B - 15], [39, B - 14]], 'orange', 0.4, G(12)); c.dots([[36, B - 12], [38, B - 12]], 'ink', 0, G(13, 0)); c.line(45, B - 8, 48, B - 12, 'orange', 0.3, 2, G(10));
  },
  market(c) {
    siding(c, 5, 20, 46, B - 20, 'green'); c.rect(3, 17, 50, 4, 'metal', 0.4, { z: 7, edge: 0.7 }); c.rect(10, 8, 36, 9, 'paper', 0.4, { z: 7, edge: 0.6 }); c.blob(20, 12.5, 2.6, 2.6, 'yellow', 0.6, G(8)); c.dots([[20, 9], [20, 16], [16, 12], [24, 12]], 'orange', 0.6, G(8)); for (const [a, b] of [[32, 0], [36, 0]]) c.line(a, 10, a + 3, 15, 'sky', 0.2, 1, G(8)); c.line(35, 10, 32, 15, 'sky', 0.2, 1, G(8)); c.line(39, 10, 36, 15, 'sky', 0.2, 1, G(8));
    for (let x = 4; x < 52; x += 6) { c.rect(x, 21, 6, 6, (x - 4) % 12 ? 'white' : 'red', 0.4, G(9)); c.rect(x + 1, 27, 4, 1, (x - 4) % 12 ? 'white' : 'red', -0.3, G(9)); }
    pane(c, 9, 30, 24, 13); c.blob(24, 41, 7, 5, 'green', -0.3, { z: 8, clip: (x, y) => y < 43 }); c.blob(15, 39, 3.6, 3.2, 'teal', 0.6, { z: 9, clip: (x, y) => y < 43 }); c.dots([[13, 38], [16, 38]], 'ink', 0, G(10, 0)); c.solid(15, 35.5, 6, 1.4, 'yellow', 0.4, G(10)); c.solid(15, 34, 3, 2, 'yellow', 0.6, G(10)); door(c, 38, 30, B - 30, 'wood');
    for (const x of [6, 18, 30]) { c.rect(x, B - 3, 1, 6, 'yellow', 0.8, G(12)); c.put(x, B - 4, 'yellow', 1.4, G(12)); } for (const x of [6, 18]) c.dots([[x + 1, B - 2], [x + 2, B - 1], [x + 4, B], [x + 6, B], [x + 8, B], [x + 10, B - 1], [x + 11, B - 2], [x + 3, B], [x + 5, B], [x + 7, B], [x + 9, B]], 'red', 0.8, G(12));
  },
  umbrella(c) {
    siding(c, 9, 24, 38, B - 24, 'purple'); for (let x = 2; x <= 54; x++) { const u = (x - 28) / 26.5; const h = Math.round(Math.sqrt(Math.max(0, 1 - u * u)) * 17); const s = Math.floor((x - 2) / 7.6); c.rect(x, 25 - h - ((x - 2) % 7.6 < 1.5 ? 1 : 0), 1, h + 1, s % 2 ? 'orange' : 'red', 0.7 - u * 0.9, G(9)); } c.rect(28, 4, 1, 4, 'yellow', 1, G(9));
    pane(c, 13, 30, 18, 13); c.blob(22, 38, 6, 4.6, 'green', 0.7, { z: 8, clip: (x, y) => y < 43 }); for (const x of [19, 25]) { c.blob(x, 34, 2, 2, 'yellow', 1, G(9)); c.put(x, 34, 'ink', 0, G(10, 0)); } c.rect(18, 39, 9, 1, 'ink', 0, G(10, 1)); c.rect(16, 41, 13, 2, 'yellow', 0, G(9)); door(c, 36, 30, B - 30, 'yellow');
    c.rect(3, B - 8, 6, 9, 'metal', 0.4, { z: 10, edge: 0.7 }); for (const [i, m] of [[0, 'red'], [2, 'sky'], [4, 'green']]) { c.rect(4 + i, B - 15 + (i % 4), 1, 8, m, 0.8, G(9)); c.put(3 + i, B - 15 + (i % 4), 'wood', 1, G(9)); }
    for (const [x, y] of [[15, 31], [28, 33], [17, 36], [29, 39]]) c.rect(x, y, 1, 2, 'sky', 0, G(11, 4));
  },
  returns(c) {
    siding(c, 6, 18, 42, B - 18, 'blue'); c.rect(4, 14, 46, 5, 'metal', 0.4, { z: 7, edge: 0.7 }); c.rect(17, 5, 20, 9, 'sky', 0, { z: 7, edge: 0.6 }); c.line(21, 9, 32, 9, 'red', 0.8, 1, G(8)); c.line(21, 9, 24, 6, 'red', 0.8, 1, G(8)); c.line(21, 9, 24, 12, 'red', 0.8, 1, G(8));
    pane(c, 10, 23, 18, 14); c.blob(19, 33, 5.4, 5, 'brick', 0.6, { z: 8, clip: (x, y) => y < 37 }); c.blob(19, 28, 5.4, 4.2, 'brick', 1, G(9)); c.poly([[14, 26], [14, 23], [17, 25]], 'brick', 0.8, G(9)); c.poly([[24, 26], [24, 23], [21, 25]], 'brick', 0.8, G(9)); for (const x of [17, 21]) { c.blob(x, 28, 2, 2, 'white', 1, G(10)); c.put(x, 28, 'ink', 0, G(11, 0)); } c.put(19, 30, 'yellow', 1, G(11));
    c.rect(10, 41, 18, 3, 'metal', 0.8, { z: 8, edge: 0.6 }); c.rect(11, 42, 16, 1, 'ink', 0, G(9, 0)); door(c, 36, 28, B - 28, 'red');
    for (const [x, y, w, h] of [[1, B - 8, 11, 9], [3, B - 14, 7, 6], [13, B - 5, 9, 6]]) { c.rect(x, y, w, h, 'orange', -0.5, { z: 12, edge: 0.8 }); c.rect(x + (w >> 1), y, 1, h, 'red', 0.4, G(13)); }
  },
  gossip(c) {
    siding(c, 12, 23, 32, B - 23, 'red'); c.rect(10, 20, 36, 4, 'metal', 0.4, { z: 7, edge: 0.7 }); c.rect(34, 13, 3, 8, 'metal', 0.3, G(6)); for (let i = 0; i < 26; i++) c.blob(36 - i, 14 - i * 0.18, 1, 1 + (i / 25) ** 2 * 9, 'yellow', 0.4, G(8)); c.blob(10.5, 9.5, 2, 9, 'dkwood', 0.6, G(9));
    pane(c, 16, 28, 13, 14); c.blob(22, 35, 4, 4.4, 'orange', 1, G(8)); c.blob(22, 31.5, 4.2, 1.8, 'white', 0.6, G(9)); c.dots([[20, 35], [24, 35]], 'ink', 0, G(10, 0)); c.rect(18, 39, 9, 3, 'green', 0.4, G(8)); door(c, 32, 28, B - 28, 'green');
    for (const [x, y, w] of [[2, 26, 7], [47, 16, 7]]) { c.rect(x, y, w, 5, 'white', 0.8, { z: 11, edge: 0.3 }); c.put(x + 2, y + 5, 'white', 0.4, G(11)); c.dots([[x + 1, y + 2], [x + 3, y + 2], [x + 5, y + 2]], 'ink', 1, G(12)); } bush(c, 6, B + 1); bush(c, 50, B + 1);
  },
  clock(c) {
    siding(c, 18, 18, 20, B - 18, 'brick'); c.rect(15, B - 5, 26, 6, 'metal', 0, { z: 6, edge: 0.7 }); c.rect(15, 16, 26, 3, 'metal', 0.5, { z: 7, edge: 0.7 }); c.poly([[14, 15], [28, 2], [42, 15]], 'teal', 0.2, G(7)); c.rect(28, 0, 1, 4, 'yellow', 1, G(8));
    c.blob(28, 26, 7.4, 7.4, 'dkwood', 0.8, G(8)); c.blob(28, 26, 6, 6, 'yellow', 0, G(9, 5.4)); c.line(28, 26, 28, 22, 'ink', 0, 1, G(10, 0)); c.line(28, 26, 31, 27, 'ink', 0, 1, G(10, 0)); door(c, 24, 36, B - 41, 'wood'); bush(c, 8, B + 1); bush(c, 48, B + 1);
  },
  pond(c, s) {
    c.solid(28, B - 5, 24, 6.4, 'metal', 0.3, { p: 2.4, z: 3 }); c.solid(28, B - 5, 22, 5, 'sky', -0.8, { p: 2.4, z: 3, flat: 3 }); for (const [x, y, w] of [[14, B - 6, 6], [32, B - 3, 8], [36, B - 8, 5]]) c.rect(x, y, w, 1, 'white', 0, G(4, 5));
    if (s < 2) return; c.blob(25, B - 8, 4.6, 2.8, 'yellow', 0.6, G(8)); c.blob(21, B - 12, 2.6, 2.6, 'yellow', 0.9, G(9)); c.rect(17, B - 12, 2, 1, 'orange', 0.8, G(10)); c.put(20, B - 13, 'ink', 0, G(10, 0)); for (const x of [45, 48, 51]) { c.rect(x, B - 18 + (x % 3) * 2, 1, 15, 'green', 0.4, G(7)); c.rect(x, B - 19 + (x % 3) * 2, 1, 4, 'wood', 1, G(8)); } for (const [x, y] of [[38, B - 6], [12, B - 3]]) { c.blob(x, y, 3, 1.3, 'green', 0.8, G(5)); } c.blob(38, B - 7, 1.2, 1.2, 'pink', 1.2, G(6));
  },
  glasshouse(c) {
    c.rect(6, 22, 44, B - 22, 'teal', -0.4, G(3)); for (const [x, m] of [[12, 'red'], [20, 'yellow'], [36, 'pink'], [44, 'orange']]) { bush(c, x, B - 3, 0.9); c.blob(x, B - 8, 1.4, 1.4, m, 1, G(9)); } c.blob(28, 32, 5, 6, 'green', 0.6, G(8)); c.rect(27, 36, 2, 10, 'wood', 0.4, G(7));
    c.poly([[4, 22], [28, 8], [52, 22]], 'teal', 0.2, G(3)); for (const x of [6, 17, 28, 39, 49]) c.rect(x, 22, 1, B - 22, 'white', 0.8, G(10)); c.rect(5, 22, 46, 1, 'white', 1, G(10)); c.rect(5, 34, 46, 1, 'white', 0.4, G(10)); c.line(4, 22, 28, 8, 'white', 1, 1, G(10)); c.line(52, 22, 28, 8, 'white', 1, 1, G(10)); c.line(17, 22, 28, 8, 'white', 0.3, 1, G(10)); c.line(39, 22, 28, 8, 'white', 0.3, 1, G(10)); c.rect(5, B - 3, 46, 4, 'brick', 0.4, { z: 11, edge: 0.6 }); for (const [x, y] of [[9, 25], [31, 25]]) c.line(x, y + 5, x + 5, y, 'white', 0, 1, G(12, 6));
  },
};

export const HOURS = {
  day: { ambient: 0.6, tint: [[1.02, 1.03, 1], [6, 8, 10]], sky: [[74, 140, 196], [98, 164, 210], [128, 188, 220], [164, 210, 226], [202, 228, 226]] },
  dusk: { ambient: 0.36, tint: [[1.1, 0.92, 0.88], [16, 6, 10]], sky: [[44, 42, 98], [86, 60, 124], [146, 76, 128], [210, 98, 104], [242, 142, 84]] },
  night: { ambient: 0.27, tint: [[1, 1, 1], [0, 0, 0]], sky: [[13, 16, 36], [16, 20, 46], [22, 27, 62], [31, 36, 78], [46, 48, 96]] },
};

const ground = (c, x0) => { // grass, a path along the front, a stone edge towards the row below
  for (let y = 0; y < LOT_H; y++) for (let x = 0; x < LOT_W; x++) { const s = (x * 7 + y * 13 + ((x * y) % 5) * 3) % 23; c.put(x, y, 'green', y < B + 3 ? -0.9 + (s === 0 ? 0.9 : 0) + (y > 34 ? 0.3 : 0) : 0, G(0)); }
  c.rect(0, B + 3, LOT_W, 6, 'metal', 0.1, G(0)); c.rect(0, B + 3, LOT_W, 1, 'metal', 0.9, G(0)); for (let x = 6; x < LOT_W; x += 14) c.rect(x, B + 4, 1, 5, 'metal', -0.6, G(0)); c.rect(0, B + 9, LOT_W, 4, 'metal', -1.3, G(0)); for (let x = x0 ? 3 : 10; x < LOT_W; x += 14) c.rect(x, B + 9, 1, 4, 'metal', -2, G(0));
};

const LIT = { day: 0.6, dusk: 0.46, night: 0.4 }; // the lots are a little brighter than the hour, so they are never overlooked

// One lot as it stands. ghost: an empty lot shows the outline of what may come.
export function drawLot(lot, hour = 'night', lanterns = false, odd = 0) {
  const { tint } = HOURS[hour]; const c = new Canvas(LOT_W, LOT_H, LIT[hour]); ground(c, odd);
  if (lot.step) { c.shade((x, y) => ((x - 30) / 25) ** 2 + ((y - B - 1) / 3) ** 2 < 1, 0.55); DRAW[lot.id](c, lot.step); if (hour !== 'day') c.light(28, 26, 16, 18, lot.shop ? 0.6 : 0.3); }
  else {
    if (lot.next || lot.shop) { // the outline, dotted into the grass
      const g = new Canvas(LOT_W, LOT_H, 1, true); DRAW[lot.id](g, lot.at.length); const on = (x, y) => x >= 0 && y >= 0 && x < LOT_W && y < B + 1 && g.mat[y * LOT_W + x] !== null;
      for (let y = 0; y < B + 1; y++) for (let x = 0; x < LOT_W; x++) if (on(x, y)) { const edge = !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1); if (edge ? (x + y) % 4 < 3 : (x + y) % 2 === 0) c.put(x, y, edge ? 'paper' : 'teal', 0, G(0, edge ? (lot.next ? 5 : 3.4) : lot.next ? 3 : 2.4)); }
    } else { c.rect(26, B - 9, 1, 10, 'wood', 0.4, G(3)); c.rect(21, B - 13, 11, 6, 'wood', 0.8, { z: 4, edge: 0.5 }); c.blob(12, B, 3, 1.6, 'metal', 0.4, G(3)); c.blob(43, B - 1, 2.2, 1.4, 'metal', 0.2, G(3)); }
  }
  if (lot.next && lot.need) { // the fence: one picket for every note, painted as they come
    const w = Math.min(4, Math.floor(52 / lot.need)); const x0 = (LOT_W - w * lot.need) >> 1; const y = B + 2;
    for (let i = 0; i < lot.need; i++) if (i < lot.done) { c.rect(x0 + i * w, y - 6, Math.max(1, w - 1), 7, 'yellow', 0.9, { z: 20, edge: 0.4 }); c.put(x0 + i * w, y - 7, 'yellow', 1.4, G(20)); } else c.rect(x0 + i * w, y - 1, Math.max(1, w - 1), 2, 'wood', 0.8, G(20));
  }
  if (lanterns) for (let x = 0; x < LOT_W; x++) { const y = 3 + Math.round(4 * Math.sin(x / LOT_W * Math.PI)); c.put(x, y, 'ink', 0.4, G(30)); if (x % 8 === 4) { c.rect(x - 1, y + 1, 3, 3, ['yellow', 'orange', 'pink'][(x >> 3) % 3], 0, G(31, 5)); } }
  c.light(28, -60, 90, 200, hour === 'day' ? 0.2 : 0.1);
  return c.render(tint);
}
// The same ground without anything on it, for the sides of a wide panel.
export function drawGround(hour) { const c = new Canvas(LOT_W, LOT_H, LIT[hour]); ground(c, 0); return c.render(HOURS[hour].tint); }
export const skyColour = (hour, i) => HOURS[hour].sky[i];
export { RAMP };
