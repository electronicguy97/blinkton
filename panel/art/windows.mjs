// One window, 30x28 cells: narrower than before, so three fit in 219px. Asleep is now a dim room with a face in it, not a dark curtain.
import { Canvas } from './engine.mjs';
import { wall, figure } from './draw.mjs';
export const WIN_W = 30; export const WIN_H = 28; const X0 = 10; const Y0 = 5;
export const FRAMES = { work: 4, wait: 4, rest: 2, idle: 1 };
const SLEEP_TINT = [[0.72, 0.78, 0.96], [4, 6, 18]];

// Reuses the shared room and figure across consecutive frames (f = 0..n-1) of the same window.
let last = null;
function baseOf(k, state) {
  const off = state === 'rest'; const c = new Canvas(WIN_W, WIN_H, off ? 0.25 : state === 'idle' ? 0.26 : 0.24, false, X0, Y0);
  wall(c, k);
  const me = off ? { ...k, eyes: 'sleepy', mouth: 'none', face: k.face === 'lens' ? 'panel' : k.face } : state === 'wait' ? { ...k, eyes: k.face === 'lens' ? 'round' : 'wide', mouth: 'open' } : k;
  const hand = figure(c, me, { arms: false });
  if (state === 'work') { // computer and forearms stay still across all four frames
    c.rect(17, 26, 17, 8, 'ink', 0, { z: 24, e: 2 }); c.rect(17, 26, 17, 1, 'sky', 0, { z: 24, e: 5 }); c.blob(25, 30, 1.6, 1.6, 'sky', 0, { z: 25, e: 5 });
    for (const s of [0, 1]) c.line(s ? 34 : 16, 31, s ? 37 : 13, 32, 'metal', 0.4, 3, { z: 20 });
  }
  if (state === 'wait') { c.line(32, 31, 35, 26, 'metal', 0.6, 4, { z: 24 }); c.solid(14, 31, 3, 2.4, hand, 0.9, { p: 3, z: 26 }); }
  if (state === 'idle') for (const x of [15, 35]) c.solid(x, 31.5, 3, 2.2, hand, 0.9, { p: 3, z: 26 });
  if (off) c.light(16, 2, 28, 38, 0.48); else { c.light(19, 0, 34, 50, state === 'idle' ? 0.5 : 0.9); c.light(38, 12, 34, 30, 0.3); }
  return { base: c, hand, wait: [null, null] };
}

export function drawWindow(k, state, f = 0) {
  const off = state === 'rest'; const key = `${state}\0${JSON.stringify(k)}`;
  if (f === 0 || last?.key !== key) last = { key, ...baseOf(k, state) };
  if (state === 'wait') {
    const hit = f === 1 || f === 3 ? 1 : 0;
    if (last.wait[hit]) return last.wait[hit].slice();
  }
  const c = FRAMES[state] > 1 ? last.base.clone() : last.base; const { hand } = last;
  if (state === 'work') { // typing behind a small computer
    const up = [[0, 2], [2, 0], [0, 2], [1, 1]][f]; for (const s of [0, 1]) c.solid(s ? 37 : 13, 30 - up[s], 3, 2.5, hand, 1.1, { p: 3, z: 26 });
    c.dots([[13 + (f % 2), 9 + f % 3], [37, 10 - (f % 2)]], 'yellow', 0, { z: 27, e: 6 });
  }
  if (state === 'wait') { // a fist at the glass
    const hit = f === 1 || f === 3; const x = hit ? 36 : 35; const y = hit ? 17 : 20;
    c.line(35, 26, x, y + 3, 'metal', 0.7, 4, { z: 25 }); c.solid(x, y, 3.6, 3.4, hand, 1.4, { p: 3, z: 28 }); for (const d of [-2, 0, 2]) c.put(x + d, y - 2, hand, -1, { z: 29 });
    if (hit) for (const [a, b, d, e] of [[31, 11, 32, 13], [35, 8, 35, 11], [38, 11, 37, 13]]) c.line(a, b, d, e, 'white', 0, 1, { z: 30, e: 6 });
  }
  if (off) { // under a knitted blanket, breathing
    const top = 27 - f; const m = k.second ?? 'blue';
    for (let x = X0; x < X0 + WIN_W; x++) { const y0 = Math.round(top + ((x - 25) / 15) ** 2 * 3); for (let y = y0; y < 34; y++) c.put(x, y, (y - y0) % 4 === 3 ? 'paper' : m, y === y0 ? 1 : ((x + y) % 4 === 0 ? -0.5 : 0) - Math.abs(x - 25) * 0.03, { z: 26 }); }
    const z = (x, y, s) => { for (let i = 0; i < s; i++) { c.put(x + i, y, 'white', 0, { z: 33, e: 5 }); c.put(x + i, y + s - 1, 'white', 0, { z: 33, e: 5 }); c.put(x + s - 1 - i, y + i, 'white', 0, { z: 33, e: 5 }); } };
    z(33, 9 - f, 4); z(31 - f, 15 - f, 3);
  }
  const drape = (x, w) => { for (let i = 0; i < w; i++) for (let y = Y0; y < 33; y++) c.put(x + i, y, k.lamp, [-0.6, 0.2, 0.7, 0][(x + i) % 4], { z: 32 }); };
  const w = off ? 4 : 2; drape(X0, w); drape(X0 + WIN_W - w, w);
  // the light of a sleeping room is blue, so a lit one is found at once
  const out = c.render(off ? SLEEP_TINT : undefined);
  if (state === 'wait') last.wait[f === 1 || f === 3 ? 1 : 0] = out;
  return out;
}

// The head alone, 26x24 cells.
export function drawHead(k) {
  const c = new Canvas(26, 24, 0.32, false, 12, 3); c.rect(12, 3, 26, 24, k.wall, -0.6, { z: 0 }); figure(c, k, { arms: false }); c.light(18, 0, 34, 50, 0.9);
  return c.render();
}
