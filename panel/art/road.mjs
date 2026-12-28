// Where everything of the village stands, one road through it, and the letters on that road.
import { Canvas } from './engine.mjs';
import { drawStreet, layout, PATH } from './street.mjs';
import { drawLot, HOURS, LOT_H, LOT_W } from './town.mjs';
export const STEP = 5; export const PLACE_W = 52; export const PLACE_H = LOT_H - 4; const SQUARE = 66; const EMPTY = 74;
const G = (z, e) => ({ z, e });

// lots: what is built and what comes next, in their order (see lotsOf in rules.mjs). Out: rows from the top, each
//   { kind: 'square' | 'street' | 'places' | 'empty', y, h, pave: y of its pavement, side: where the steps from above come down }
//   street: houses, places: at: [x of each place], lots. homes: bot id to { x, y, row, house }
export function village(teams, alone, width, lots) {
  const old = layout(teams, alone, width); const per = Math.max(1, Math.floor((width - STEP) / PLACE_W)); // two places in a row at 219px, three at 350px
  const waiting = []; for (let i = 0; i < lots.length; i += per) waiting.push(lots.slice(i, i + per));
  const rows = [{ kind: 'square', h: SQUARE }]; const places = () => { if (waiting.length) rows.push({ kind: 'places', lots: waiting.shift(), h: PLACE_H }); };
  old.streets.forEach((street, i) => { rows.push({ kind: 'street', street, h: i ? street.h : street.h - 10 }); places(); });
  if (!old.streets.length) rows.push({ kind: 'empty', h: EMPTY }); while (waiting.length) places();
  let y = 0; const homes = new Map();
  rows.forEach((r, i) => {
    Object.assign(r, { y, pave: y + r.h - PATH, side: i % 2 ? 'right' : 'left' }); y += r.h;
    if (r.kind === 'places') r.at = Array.from({ length: per }, (_, n) => (r.side === 'left' ? STEP : 0) + n * PLACE_W);
    if (r.kind !== 'street') return;
    const first = r.street.houses[0].x; const last = r.street.houses.at(-1); const used = last.x + last.w - first; const free = width - used; // steps on the right: the houses start at the left edge. A full street covers a part of its steps, so draw steps first
    const dx = (r.side === 'left' ? Math.min(STEP + 1, free) : 0) - first; const dy = r.pave - r.street.ground;
    r.houses = r.street.houses.map((q) => ({ ...q, x: q.x + dx, y: q.y + dy })); r.end = r.street.end + dx;
    for (const q of r.houses) for (const id of q.members) { const p = old.homes.get(id); homes.set(id, { x: p.x + dx, y: p.y + dy, row: i, house: q }); }
  });
  return { width, height: y, rows, homes };
}
export const stepsAt = (row, width) => (row.side === 'left' ? 0 : width - STEP);
export function pave(c, g, width, hour) { c.rect(0, g, width, PATH, 'metal', -0.4, G(0)); c.rect(0, g, width, 5, 'metal', 0.4, G(0)); c.rect(0, g, width, 1, 'metal', 1.2, G(0)); c.rect(0, g + 5, width, 1, 'metal', -1.5, G(0)); for (let x = 5; x < width; x += 16) c.rect(x, g + 1, 1, 4, 'metal', -0.3, G(0)); c.light(width * 0.3, 0, 90, 160, hour === 'day' ? 0.2 : 0.1); }
export function drawPavement(width, hour) { const c = new Canvas(width, PATH, HOURS[hour].ambient, true); pave(c, 0, width, hour); return c.render(HOURS[hour].tint); }
// The steps beside a row, from the pavement above down to its own.
export function drawSteps(row, hour) {
  const h = row.h - PATH; const c = new Canvas(STEP, h, HOURS[hour].ambient, true); const out = row.side === 'left' ? STEP - 1 : 0;
  for (let y = 0; y < h; y += 1) { const q = y % 6; c.rect(0, y, STEP, 1, 'metal', q < 2 ? 1.6 - q * 0.5 : q === 2 ? 0.2 : q === 5 ? -2 : -1.1, G(1)); } // a tread, and the shadow of its edge
  for (let y = 0; y < h; y += 1) if (y % 12 < 2 || y % 12 === 6) c.put(out, y, 'wood', y % 12 === 0 ? 1.8 : 0.6, G(3)); else c.put(out, y, 'wood', -0.6, G(2));
  c.light(2, 0, 60, 160, hour === 'day' ? 0.2 : 0.1); return c.render(HOURS[hour].tint);
}
export const drawHouses = (row, width, hour, lit) => drawStreet({ ...row.street, y: row.street.ground - (row.pave - row.y), h: row.h, end: row.end, houses: row.street.houses.map((q, i) => ({ ...q, x: row.houses[i].x })) }, width, hour, lit);
// One place without the two cells of grass at each side.
export function drawPlace(lot, hour, lanterns, odd) { const px = drawLot(lot, hour, lanterns, odd); const cut = (LOT_W - PLACE_W) / 2; const out = new Uint8Array(PLACE_W * PLACE_H * 4); for (let y = 0; y < PLACE_H; y += 1) out.set(px.subarray((y * LOT_W + cut) * 4, (y * LOT_W + cut + PLACE_W) * 4), y * PLACE_W * 4); return out; }

// The way of a letter: from the pavement under one window, by the steps, to the pavement under another. track 0 to 2 keeps letters apart.
export function way(l, from, to, track = 0) {
  const a = l.homes.get(from); const b = l.homes.get(to); const y = (row) => l.rows[row].pave + 1 + track; const down = Math.sign(b.row - a.row); const out = [[a.x + 14, y(a.row)]];
  for (let i = a.row; i !== b.row; i += down) { const x = stepsAt(l.rows[down > 0 ? i + 1 : i], l.width) + 1 + track; out.push([x, y(i)], [x, y(i + down)]); }
  out.push([b.x + 14, y(b.row)]); return out;
}
// The stones of that way, lit in the colour of who asked. A part of it: from and to are y of the picture, so a tall village needs no tall canvas.
export function drawStones(points, colour, width, from, to) {
  const c = new Canvas(width, to - from, 1, true); let n = 0;
  for (let i = 1; i < points.length; i += 1) { const [ax, ay] = points[i - 1]; const [bx, by] = points[i]; const long = Math.max(Math.abs(bx - ax), Math.abs(by - ay)); for (let q = 0; q < long; q += 1, n += 1) if (n % 6 < 4) { const x = ax + Math.sign(bx - ax) * q; const y = ay + Math.sign(by - ay) * q - from; const flat = ax !== bx; c.put(x, y, colour, 0, G(5, n % 6 === 0 ? 6 : 5)); c.put(x + (flat ? 0 : 1), y + (flat ? 1 : 0), colour, 0, G(5, 3.4)); } }
  return c.render();
}

// Who stands where on a place, in cells from its left edge: a bot, one thing (a flower in a pot or what a guest left) and a guest.
// Everything stands on the front edge of the grass, 'low' cells above the lower end of the pavement. sit: the bot sits this much higher.
const SPOT = { bot: 0, thing: 21, guest: 33 };
export const SPOTS = { garden: SPOT, tree: { bot: 27, sit: 5, thing: 19, guest: 0 }, market: SPOT, pond: SPOT, umbrella: SPOT, clock: SPOT, returns: { bot: 0, thing: 22, guest: 33 }, glasshouse: SPOT, gossip: SPOT };
export const LOW = 4;
// On the square: two bots, two guests, the dog with the notes it took along. x in cells; the last ones count from the right edge.
export const squareSpots = (width) => ({ bots: width < 150 ? [18, 39] : [20, 88], guests: width < 150 ? [60, 80] : [112, 132], dog: 0 });
// A place that is ready and waits for its day: a sheet over a frame, a ladder and a barrier. Its sign, SIGN in cells, is free for a word.
export const SIGN = [13, 21, 16, 11];
export function drawCovered(hour) {
  const { ambient, tint } = HOURS[hour]; const w = PLACE_W; const g = PLACE_H - 6;
  const px = drawLot({ id: 'garden', at: [1], step: 0, next: false }, hour); const cut = (LOT_W - PLACE_W) / 2;
  const o = new Canvas(w, PLACE_H, ambient + 0.12, true); for (const x of [6, 25, 44]) o.rect(x, 8, 2, g - 8, 'wood', 0.4, { z: 4, edge: 0.6 }); o.rect(3, 12, 46, 2, 'wood', 0.8, { z: 5, edge: 0.4 });
  // the sheet hides the upper part; below it the braces, a ladder and a striped barrier show that somebody builds here
  o.line(8, g - 1, 25, 34, 'wood', -0.4, 1, G(3)); o.line(8, 34, 25, g - 1, 'wood', -0.4, 1, G(3)); o.rect(3, 34, 46, 2, 'wood', 0.8, { z: 5, edge: 0.4 });
  for (let x = 5; x < 47; x += 1) { const hang = Math.round(2 * Math.abs(Math.sin((x - 5) / 6.7 * Math.PI / 2))); for (let y = 14; y < 37 + hang; y += 1) o.put(x, y, 'sky', ((x - 5) % 7 === 0 ? -1.4 : -0.5) - (y - 14) * 0.02, G(8)); }
  for (const x of [37, 43]) o.rect(x, 5, 1, g - 5, 'yellow', 0.4, G(11)); for (let y = 8; y < g; y += 4) o.rect(38, y, 5, 1, 'yellow', 0, G(11));
  for (const x of [6, 30]) o.rect(x, g - 10, 2, 10, 'metal', 0.4, G(13)); for (let y = g - 10; y < g - 5; y += 1) for (let x = 3; x < 35; x += 1) o.put(x, y, (x + y) % 8 < 4 ? 'red' : 'white', 0.7, G(14));
  o.rect(12, 20, 18, 13, 'wood', 0.8, { z: 12, edge: 0.9 }); o.rect(15, 14, 1, 6, 'ink', 1, G(11)); o.rect(26, 14, 1, 6, 'ink', 1, G(11));
  if (hour !== 'day') o.light(26, 20, 24, 40, 0.4); else o.light(10, -10, 40, 60, 0.3); const top = o.render(tint); const out = new Uint8Array(w * PLACE_H * 4);
  for (let y = 0; y < PLACE_H; y += 1) for (let x = 0; x < w; x += 1) { const i = (y * w + x) * 4; const from = top[i + 3] ? top.subarray(i, i + 4) : px.subarray((y * LOT_W + x + cut) * 4, (y * LOT_W + x + cut) * 4 + 4); out.set(from, i); } return out;
}
