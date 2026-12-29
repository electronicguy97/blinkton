// Small things that stand in the open: drawn from rows of letters, and lit by the hour like the ground they stand on.
import { Canvas } from './engine.mjs';
import { HOURS } from './town.mjs';
const LIGHT = { day: 0.62, dusk: 0.5, night: 0.43 }; // a little brighter than the ground, so nobody is lost in the dark
// A letter is a material and how much lighter or darker it is than plain.
export const INKS = {
  o: ['ink', -4], k: ['ink', -1.5], w: ['white', 1], W: ['white', -0.4], r: ['red', 0.6], R: ['red', -0.8], y: ['yellow', 0.8], Y: ['yellow', -0.8], g: ['green', 0.8], G: ['green', -0.7],
  s: ['sky', 0.8], q: ['sky', -0.4], S: ['sky', -0.7], p: ['pink', 0.7], P: ['pink', -0.8], a: ['orange', 0.6], A: ['orange', -0.8], b: ['wood', 0.7], B: ['wood', -0.7], d: ['dkwood', 0.2], D: ['dkwood', -1], m: ['metal', 0.7], M: ['metal', -0.8],
  t: ['teal', 0.6], T: ['teal', -0.8], v: ['purple', 0.6], V: ['purple', -0.8], c: ['brick', 0.9], C: ['brick', -0.4], u: ['blue', 0.6], L: ['blue', -0.1], n: ['dkwood', -0.4], U: ['blue', -0.7], e: ['paper', 0.8], E: ['paper', -0.6],
};
export const outdoors = (w, h, hour) => { const c = new Canvas(w, h, LIGHT[hour], true); c.light(w * 0.2, -h * 0.4, 30, 46, hour === 'day' ? 0.24 : 0.16); return c; };
export function stamp(c, rows, x = 0, y = 0, z = 6, b = 0) {
  rows.forEach((row, j) => [...row].forEach((q, i) => { if (INKS[q]) c.put(x + i, y + j, INKS[q][0], INKS[q][1] + b, { z }); }));
}
export const done = (c, hour) => c.render(HOURS[hour].tint);
export function drawRows(rows, hour) { const w = Math.max(...rows.map((r) => r.length)); const c = outdoors(w, rows.length, hour); stamp(c, rows); return done(c, hour); }
// The same shape in one flat colour: an empty place in the album.
export function drawShadow(rows, mat = 'ink', e = 2.2) { const w = Math.max(...rows.map((r) => r.length)); const c = new Canvas(w, rows.length, 1, true); rows.forEach((row, y) => [...row].forEach((q, x) => { if (INKS[q]) c.put(x, y, mat, 0, { e }); })); return c.render(); }
