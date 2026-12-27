// The alley as a village: every team in a house of its own, every bot without a team in a hut, all along a few short streets.
import { BAYER, Canvas, RAMP } from './engine.mjs';
import { HOURS } from './town.mjs';
import { WIN_W, WIN_H } from './windows.mjs';
export const UNIT = 32; export const FLOOR = 44; export const WALL = 2; export const HEAD = 24; export const FOOT = 5; export const PATH = 7;
export const HUT = 35; export const PLATE_H = 9; const GAP = 1; const LANE = 1;
const G = (z, e) => ({ z, e });
const WALLS = ['brick', 'teal', 'purple', 'blue', 'wood', 'wall']; const ROOFS = ['blue', 'red', 'orange', 'purple', 'green', 'pink'];

// teams: [{ id, members: [bot id], roof: which colours, or by its place }] in their own order, alone: [bot id]. width in cells.
// Out: streets: [{ y, h, ground, houses: [{ id | null, x, y, w, h, cols, rows, n }] }], homes: bot id to { x, y, rail, house }, height.
// room: cells of height to fill; a small park closes a short alley.
export function layout(teams, alone, width, room = 0) {
  const most = Math.max(1, Math.min(5, Math.floor((width - WALL * 2) / UNIT)));
  const houses = teams.map((team, n) => {
    const count = team.members.length; const rows = Math.ceil(count / most); const cols = Math.ceil(count / rows);
    return { id: team.id, members: team.members, cols, rows, n: team.roof ?? n, w: cols * UNIT + WALL * 2, h: HEAD + rows * FLOOR + FOOT };
  });
  const huts = alone.map((id, n) => ({ id: null, members: [id], cols: 1, rows: 1, n, w: HUT, h: HEAD + FLOOR + FOOT }));
  // In order; a gap at the end of a street takes the next one that fits and is not taller, so nobody sits beside a tower for nothing.
  const left = [...houses, ...huts]; const streets = []; let y = 0;
  while (left.length) {
    const row = [left.shift()]; let used = row[0].w;
    for (let i = 0; i < left.length;) if (used + GAP + left[i].w <= width && left[i].rows <= row[0].rows) { used += GAP + left[i].w; row.push(left.splice(i, 1)[0]); } else i++;
    const h = Math.max(...row.map((q) => q.h)) + (streets.length ? 2 : 14); const ground = y + h;
    let x = Math.max(0, Math.min(6, (width - used) >> 1)); if (row.length === 1 && row[0].id === null) x = 3;
    for (const q of row) { q.x = x; q.y = ground - q.h; x += q.w + GAP; }
    streets.push({ y, h: h + PATH, ground, end: x, houses: row }); y = ground + PATH;
  }
  if (streets.length && room - y > 40) { const h = Math.min(room - y - PATH, 52); streets.push({ y, h: h + PATH, ground: y + h, end: 0, houses: [] }); y += h + PATH; }
  const homes = new Map();
  for (const s of streets) for (const q of s.houses) q.members.forEach((id, i) => {
    const top = q.y + HEAD + Math.floor(i / q.cols) * FLOOR;
    homes.set(id, { x: q.x + (q.id === null ? 2 : WALL + 1) + (i % q.cols) * UNIT, y: top, rail: top + WIN_H + PLATE_H + 3.5 | 0, house: q });
  });
  return { width, streets, homes, height: y };
}

const tree = (c, x, y, s) => { c.rect(x - 1, y - 12 * s, 3, 12 * s, 'wood', 0.2, G(4)); for (const [a, b, r] of [[-5, -13, 5.5], [5, -13, 5.5], [0, -19, 7]]) c.blob(x + a * s, y + b * s, r * s, r * 0.85 * s, 'green', 0.2, G(6)); };
const lamp = (c, x, y, lit) => { c.rect(x, y - 24, 2, 24, 'metal', 0.2, G(6)); c.rect(x - 2, y - 30, 6, 6, 'yellow', 0, G(7, lit ? 6 : 3)); c.rect(x - 3, y - 31, 8, 1, 'metal', 0.8, G(8)); if (lit) c.light(x, y - 22, 20, 30, 0.7); };
function walls(c, x0, y, w, h, m) {
  c.rect(x0, y, w, h, m, m === 'brick' ? -0.1 : -0.4, G(1));
  for (let j = 0; j < h; j += 4) { c.rect(x0, y + j, w, 1, m, -1.1, G(1)); for (let i = ((j >> 2) % 2) * 4; i < w; i += 8) c.rect(x0 + i, y + j, 1, Math.min(4, h - j), m, -1, G(1)); }
  c.rect(x0, y, 1, h, m, 0.8, G(1)); c.rect(x0 + w - 1, y, 1, h, m, -1.6, G(1));
}

// Bulbs under the eaves of a team: one lit for every note of work it did together and the owner put away.
// Full eaves go on along the ridge; what is beyond that is only told in the card of the team.
const BULB = ['yellow', 'red', 'sky', 'pink', 'green'];
export const bulbs = (w) => { const eave = Math.floor((w - 4) / 8); return { eave, all: eave + Math.floor((w - 20) / 8) }; };
function drawBulbs(c, x, y, w, count, dark) {
  const { eave, all } = bulbs(w); const n = Math.min(count, all);
  const row = (x0, y0, slots, on) => { for (let i = 0; i < slots; i++) {
    const bx = x0 + i * 8; const lit = i < on; const m = lit ? BULB[i % 5] : 'metal';
    c.rect(bx, y0, 3, 1, 'ink', 0, G(10, 0.4)); c.rect(bx, y0 + 1, 3, 2, m, 0, G(11, lit ? 5 : 1.4)); c.put(bx + 1, y0 + 3, m, 0, G(11, lit ? 4.4 : 1.2));
    if (lit) { c.put(bx, y0 + 1, 'white', 0, G(12, 6)); if (dark) c.light(bx + 1, y0 + 3, 12, 8, 0.25); } else c.put(bx, y0 + 1, 'metal', 0, G(12, 2.6));
  } };
  row(x + ((w - eave * 8 + 5) >> 1), y + 19, eave, Math.min(n, eave));
  if (n > eave) { const more = all - eave; const rx = x + ((w - more * 8 + 5) >> 1); c.rect(rx - 2, y + 2, more * 8 - 1, 1, 'ink', 0, G(9, 0.4)); row(rx, y + 2, n - eave, n - eave); }
}

// One street as RGBA bytes, width x h cells, clear where the sky or the hill shows.
// together: team id to the notes of work it did together. No bulbs hang before the first.
export function drawStreet(s, width, hour, together = new Map()) {
  const { ambient, tint } = HOURS[hour]; const c = new Canvas(width, s.h, ambient, true); const lit = hour !== 'day'; const g = s.ground - s.y;
  const free = width - s.end; // what stands where no house fits
  if (free > 34) { tree(c, s.end + 13, g, 1.25); lamp(c, s.end + 28, g, lit); if (free > 64) { tree(c, s.end + 48, g, 1); c.rect(s.end + 54, g - 6, 16, 2, 'wood', 1, G(8)); c.rect(s.end + 54, g - 11, 16, 2, 'wood', 0.8, G(8)); for (const q of [56, 66]) c.rect(s.end + q, g - 6, 2, 6, 'metal', 0.2, G(8)); } } else if (free > 15) tree(c, s.end + (free >> 1), g, Math.min(1, free / 22)); 
  for (const q of s.houses) {
    const y = q.y - s.y; const { x, w } = q; const wallTop = y + 16;
    if (q.id === null) { // a hut under a steep roof
      walls(c, x + 1, wallTop, w - 2, g - wallTop, 'wood'); for (let j = wallTop + 3; j < g; j += 4) c.rect(x + 1, j, w - 2, 1, 'wood', -1, G(1));
      c.rect(x + w - 11, y + 1, 5, 11, 'brick', 0.4, { z: 4, edge: 0.7 });
      c.poly([[x - 1, wallTop + 3], [x + w / 2, y], [x + w, wallTop + 3]], 'green', -0.2, G(5)); for (let j = 5; j < 20; j += 4) c.rect(Math.round(x + w / 2 - j * 0.87), y + j, Math.round(j * 1.74), 1, 'green', -1.2, G(6)); c.rect(x - 1, wallTop + 3, w + 2, 2, 'wood', 0.8, G(7));
      c.blob(x + w / 2, y + 12, 2.6, 2.6, 'wood', 0.6, G(7)); c.blob(x + w / 2, y + 12, 1.6, 1.6, 'yellow', 0, G(8, lit ? 5 : 3));
    } else {
      const roof = ROOFS[q.n % 6]; const m = WALLS[q.n % 6];
      walls(c, x, wallTop, w, g - wallTop, m);
      c.rect(x + w - 15, y, 6, 10, 'brick', 0.4, { z: 3, edge: 0.7 }); c.rect(x + w - 16, y - 1, 8, 2, 'metal', 0.6, G(4));
      for (let j = 0; j < 13; j++) { const d = Math.round((12 - j) * 0.5); c.rect(x + d - 1, y + 4 + j, w - d * 2 + 2, 1, roof, j % 4 === 3 ? -1.2 : 0.3 - j * 0.04, G(5)); if (j % 4 !== 3) for (let i = (j >> 2) % 2 * 3; i < w - d * 2; i += 6) c.put(x + d + i, y + 4 + j, roof, -0.8, G(5)); }
      c.rect(x + 6, y + 3, w - 12, 1, 'metal', 0.9, G(6)); c.rect(x - 1, y + 17, w + 2, 2, 'metal', 0.6, { z: 8, edge: 0.4 });
    }
    // windows, and what is where nobody lives yet
    for (let r = 0; r < q.rows; r++) for (let i = 0; i < q.cols; i++) {
      const wx = x + (q.id === null ? 2 : WALL + 1) + i * UNIT; const wy = y + HEAD + r * FLOOR;
      if (r * q.cols + i < q.members.length) { c.rect(wx - 1, wy - 1, WIN_W + 2, WIN_H + 2, 'wood', 0.3, { z: 5, edge: 0.9 }); c.rect(wx - 1, wy + WIN_H, WIN_W + 2, 2, 'metal', 0.9, G(9)); }
      else { c.rect(wx + 6, wy + 2, 18, 22, 'wood', 0.2, { z: 5, edge: 0.8 }); c.rect(wx + 8, wy + 4, 14, 18, 'ink', 0, G(5, lit ? 0.8 : 1.6)); for (let j = 5; j < 22; j += 2) c.rect(wx + 8, wy + j, 14, 1, 'wood', -0.3, G(5)); c.rect(wx + 4, wy + 25, 22, 4, 'wood', 0.5, { z: 9, edge: 0.7 }); for (const a of [6, 11, 16, 21]) { c.blob(wx + a + 1, wy + 23, 2.8, 2.4, 'green', 0.5, G(10)); c.put(wx + a + 1, wy + 21, ['red', 'yellow', 'pink'][a % 3], 1.2, G(11)); } }
    }
    if (q.id !== null && together.get(q.id)) drawBulbs(c, x, y, w, together.get(q.id), lit);
    c.rect(x - (q.id === null ? 0 : 1), g - 3, w + (q.id === null ? 0 : 2), 3, 'metal', 0.3, { z: 8, edge: 0.6 });
    if (lit) c.light(x + w / 2, y + q.h / 2, 60, 60, 0.12);
  }
  // the pavement
  c.rect(0, g, width, PATH, 'metal', -0.4, G(0)); c.rect(0, g, width, 5, 'metal', 0.4, G(0)); c.rect(0, g, width, 1, 'metal', 1.2, G(0)); c.rect(0, g + 5, width, 1, 'metal', -1.5, G(0)); for (let x = 5; x < width; x += 16) c.rect(x, g + 1, 1, 4, 'metal', -0.3, G(0));
  c.light(width * 0.3, 0, 90, 160, hour === 'day' ? 0.2 : 0.1);
  return c.render(tint);
}

/* ---- Ropes: from under a window along its floor, and to another floor by the lane at the left edge. */
export function path(l, from, to, track = 0) {
  const a = l.homes.get(from); const b = l.homes.get(to); const ya = a.rail + track; const yb = b.rail + track;
  const start = [[a.x - 1, a.y + WIN_H + 2], [a.x - 1, ya]]; const end = [[b.x - 1, yb], [b.x - 1, b.y + WIN_H + 2]];
  return ya === yb ? [...start, ...end] : [...start, [LANE + track, ya], [LANE + track, yb], ...end];
}
const steps = (points) => { const out = []; for (let i = 1; i < points.length; i++) { const [ax, ay] = points[i - 1]; const [bx, by] = points[i]; const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)); for (let q = i > 1 ? 1 : 0; q <= n; q++) out.push([ax + Math.sign(bx - ax) * q, ay + Math.sign(by - ay) * q]); } return out; };
export const ropeColour = (m) => (m === 'ink' ? 'white' : m);
export function drawRopes(l, talks, colourOf) {
  if (!talks.length) return { px: null, talks: [] };
  const track = new Map(); for (const t of talks) if (!track.has(t.from)) track.set(t.from, track.size % 3);
  const used = talks.map((t) => ({ ...t, points: path(l, t.from, t.to, track.get(t.from)) }));
  const runs = used.map((t) => steps(t.points));
  const { width: w, height: h } = l; const px = new Uint8Array(w * h * 4);
  const dot = (x, y, mat, e) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const c = RAMP[mat][Math.max(0, Math.min(6, Math.round(e + BAYER[y & 3][x & 3] * 0.5)))];
    const o = (y * w + x) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
  };
  for (const run of runs) for (const [x, y] of run) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) dot(x + a, y + b, 'ink', 0);
  used.forEach((t, i) => { const m = ropeColour(colourOf(t.from)); const e = t.phase === 'wait' ? 4.6 : 5; for (const [x, y] of runs[i]) dot(x, y, m, e); });
  for (const t of used) { const m = ropeColour(colourOf(t.from)); const [x, y] = t.phase === 'reply' ? t.points[0] : t.points.at(-1); for (const [a, b] of [[0, 0], [-1, 1], [0, 1], [1, 1], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2]]) dot(x + a, y + b, m, 6); }
  return { px, talks: used };
}
