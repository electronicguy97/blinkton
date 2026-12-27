// A bot out in the village, 24x32 cells: the same head, face, eyes, hat and colours as in its window, made small.
import { Canvas } from './engine.mjs';
import { done, outdoors, stamp } from './sprite.mjs';
import { FLOWERS } from './flowers.mjs';
export const BOT_W = 24; export const BOT_H = 32;
const G = (z, e) => ({ z, e });
const SHAPE = { box: [7, 5.4, 7], round: [6.8, 6, 2.3], tall: [5.4, 6.6, 4], wide: [8.8, 5, 5], bucket: [7, 5.6, 7], pear: [6.6, 6, 2.8], dome: [7, 6, 2.4] };
const OTHER = (m, a, b) => (m === a ? b : a);

function hat(c, k, x, t, rx) {
  const kind = k.hat ?? k.top; const m = k.second; const w = Math.round(rx);
  if (kind === 'ball') { c.rect(x, t - 3, 1, 4, 'metal', 0.8, G(12)); c.rect(x - 1, t - 5, 3, 2, 'red', 1, G(13)); }
  if (kind === 'twin') for (const s of [-1, 1]) { c.line(x + s * 2, t, x + s * 4, t - 3, 'metal', 0.8, 1, G(12)); c.rect(x + s * 4 - (s < 0 ? 1 : 0), t - 5, 2, 2, m, 1, G(13)); }
  if (kind === 'propeller') { c.rect(x - 2, t - 1, 5, 2, m, 0.8, G(14)); c.rect(x, t - 3, 1, 2, 'metal', 0.8, G(13)); c.rect(x - 5, t - 4, 5, 1, 'red', 1, G(14)); c.rect(x + 1, t - 4, 5, 1, 'yellow', 0.8, G(14)); }
  if (kind === 'sprout') { c.rect(x, t - 3, 1, 4, 'green', 0.6, G(13)); c.dots([[x - 1, t - 3], [x - 2, t - 4], [x - 3, t - 4], [x - 2, t - 3], [x + 1, t - 4], [x + 2, t - 5], [x + 3, t - 5], [x + 2, t - 4]], 'green', 1.4, G(13)); }
  if (kind === 'bulb') { c.rect(x - 1, t - 1, 3, 1, 'metal', 0.8, G(14)); c.blob(x, t - 3, 2, 2.2, 'yellow', 0, G(14, 5)); }
  if (kind === 'cat') for (const s of [-1, 1]) { const q = x + s * (w - 3); for (let j = 0; j < 4; j += 1) c.rect(q - (3 - j) + (s > 0 ? 1 : 0) * 0, t + 1 - j + 0, (3 - j) * 2 - 0 || 1, 1, k.colour, 0.2, G(11)); c.put(q, t, 'pink', 0.6, G(12)); }
  if (kind === 'bolt') { c.rect(x - 2, t - 1, 5, 2, 'metal', 1, G(14)); c.rect(x - 1, t - 3, 3, 2, 'metal', 0.4, G(13)); }
  if (kind === 'fin') for (let i = 0; i < 6; i += 1) c.rect(x - 3 + i, t - [1, 3, 4, 4, 3, 1][i], 1, 5, m, 0.9 - i * 0.2, G(13));
  if (kind === 'bun') { c.blob(x, t - 2, 2.8, 2.4, m, 0.7, G(13)); c.rect(x - 2, t, 5, 1, 'yellow', 0.8, G(14)); }
  if (kind === 'chef') { c.rect(x - 4, t - 2, 9, 3, 'white', 0.4, G(18)); c.rect(x - 5, t - 5, 11, 3, 'white', 1, G(18)); c.dots([[x - 2, t - 5], [x + 2, t - 5]], 'white', -0.8, G(19)); }
  if (kind === 'beret') { const h = OTHER(k.colour, 'red', 'sky'); c.rect(x - w, t - 1, w * 2 - 1, 2, h, 0.4, G(18)); c.rect(x - w + 1, t - 3, w * 2 - 4, 2, h, 0.9, G(18)); c.put(x - 1, t - 4, h, 0.9, G(18)); }
  if (kind === 'hardhat') { const h = OTHER(k.colour, 'yellow', 'white'); c.rect(x - w + 1, t - 2, w * 2 - 1, 3, h, 0.6, G(18)); c.rect(x - w + 3, t - 4, w * 2 - 5, 2, h, 1, G(18)); c.rect(x - w - 1, t + 1, w * 2 + 3, 1, h, 0, G(19)); }
  if (kind === 'police' || kind === 'postcap') { const h = kind === 'police' ? 'ink' : OTHER(k.colour, 'blue', 'red'); const up = kind === 'police' ? 1.6 : 0.4; c.rect(x - w, t - 3, w * 2 + 1, 2, h, up + 0.5, G(18)); c.rect(x - w + 1, t - 1, w * 2 - 1, 2, h, up, G(18)); c.rect(x - w + 2, t + 1, w * 2 - 3, 1, 'ink', 0, G(19)); c.rect(x, t - 2, 1, 2, 'yellow', 1.4, G(20)); }
  if (kind === 'scholar') { c.rect(x - 3, t - 1, 7, 2, 'ink', 1, G(18)); c.rect(x - w - 1, t - 3, w * 2 + 3, 1, 'ink', 2, G(19)); c.rect(x - 4, t - 4, 9, 1, 'ink', 2.4, G(19)); c.rect(x - 4, t - 2, 9, 1, 'ink', 1.4, G(19)); c.rect(x + w, t - 2, 1, 4, 'yellow', 1, G(20)); }
  if (kind === 'straw' || kind === 'sunhat') { const h = kind === 'straw' ? 'yellow' : 'white'; c.rect(x - 4, t - 4, 9, 3, h, 0.8, G(18)); c.rect(x - 4, t - 1, 9, 1, kind === 'straw' ? 'red' : 'sky', 0.6, G(20)); c.rect(x - w - 2, t, w * 2 + 5, 1, h, 0.4, G(19)); c.rect(x - w, t + 1, w * 2 + 1, 1, h, -0.8, G(19)); }
  if (kind === 'explorer') { c.rect(x - 4, t - 4, 9, 3, 'wood', 1.2, G(18)); c.rect(x - 4, t - 1, 9, 1, 'dkwood', 0.6, G(20)); c.rect(x - w - 1, t, w * 2 + 3, 1, 'wood', 1.4, G(19)); }
  if (kind === 'visorcap') { c.rect(x - w + 1, t + 1, w * 2 - 1, 1, 'green', 0.2, G(18)); c.rect(x - w - 1, t + 2, w * 2 + 3, 1, 'green', 1.2, G(19)); }
  if (kind === 'sweatband') { const h = OTHER(k.colour, 'red', 'white'); c.rect(x - w + 1, t + 1, w * 2 - 1, 2, h, 0.8, G(18)); }
  if (kind === 'headset' || kind === 'headphones') { const h = kind === 'headset' ? 'ink' : OTHER(k.colour, 'yellow', 'red'); const up = kind === 'headset' ? 1.4 : 0.6; c.rect(x - w + 1, t - 2, w * 2 - 1, 1, h, up, G(13)); for (const s of [-1, 1]) { c.rect(x + s * w, t - 1, 1, 5, h, up, G(13)); c.rect(x + s * (w + 1) - (s < 0 ? 1 : 0) + (s < 0 ? 0 : -1), t + 4, 3, 4, h, up, G(20)); } if (kind === 'headset') c.rect(x - w, t + 8, 4, 1, 'ink', 2, G(20)); }
}
function eyes(c, k, x, y, gap, dark) {
  const m = dark ? 'ink' : k.eyeColour ?? 'white'; const o = dark ? G(20, 0) : G(20, 5.6); const D = (s, pts) => c.dots(pts.map(([a, b]) => [x + s * (gap + a), y + b]), m, 0, o);
  for (const s of [-1, 1]) {
    if (k.eyes === 'dot') D(s, [[0, 0]]);
    if (k.eyes === 'round') D(s, [[0, 0], [0, 1]]);
    if (k.eyes === 'wide') D(s, [[0, 0], [1, 0], [0, 1], [1, 1]]);
    if (k.eyes === 'smile') D(s, [[-1, 1], [0, 0], [1, 1]]);
    if (k.eyes === 'sleepy') D(s, [[-1, 0], [0, 1], [1, 0]]);
    if (k.eyes === 'flat') D(s, [[0, 0], [1, 0]]);
    if (k.eyes === 'angled') D(s, [[0, 1], [0, 0], [1, 0], [1, -1]]);
    if (k.eyes === 'wink') D(s, s < 0 ? [[0, 0], [0, 1]] : [[-1, 1], [0, 0], [1, 1]]);
    if (k.eyes === 'glasses') { D(s, [[0, 0]]); c.dots([[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([a, b]) => [x + s * (gap + a), y + b]), 'yellow', 0.8, G(19)); }
  }
}
// pose: 'stand', 'sit' (its seat is at BOT_H - 8), 'walk' with step 0 or 1. flower: the one from its sill, in its hand.
export function drawBot(k, hour, { pose = 'stand', step = 0, flower = null } = {}) {
  const c = outdoors(BOT_W, BOT_H, hour); const x = 11; const f = BOT_H - 1; const sit = pose === 'sit'; const bob = pose === 'walk' ? step : 0;
  const skin = k.sameBody ? k.colour : k.second; const hand = k.sameBody ? k.second : k.colour; const y = f - 9 + (sit ? 1 : 0) - bob; // top of the body
  const broad = { broad: 5, slim: 3, round: 5 }[k.build] ?? 4;
  if (sit) for (const s of [-1, 1]) { c.rect(x + s * 3 - 1, f - 3, 2, 2, 'metal', 0, G(9)); c.rect(x + s * 3 - 1, f - 1, 3, 2, 'ink', 1.6, G(9)); }
  else for (const s of [-1, 1]) { const lift = pose === 'walk' && (s > 0) === Boolean(step) ? 1 : 0; c.rect(x + s * 2 - (s < 0 ? 1 : 0), f - 3, 2, 3 - lift, 'metal', 0, G(5)); c.rect(x + s * 2 - (s < 0 ? 1 : 0), f - lift, 3, 1, 'ink', 1.6, G(6)); }
  c.rect(x - broad, y, broad * 2 + 1, 7, skin, 0.1, { z: 8, edge: 0.7 }); c.put(x - broad, y, null); c.put(x + broad, y, null);
  if (k.wear === 'stripe') c.rect(x - broad, y + 3, broad * 2 + 1, 2, k.second === skin ? 'white' : k.second, 0.4, G(9));
  if (k.wear === 'apron') c.rect(x - 2, y + 2, 5, 5, OTHER(skin, 'white', 'sky'), 0.6, G(9));
  if (k.wear === 'scarf') { const s = OTHER(skin, 'red', 'sky'); c.rect(x - 4, y, 9, 2, s, 0.6, G(10)); c.rect(x + 2, y + 2, 2, 3, s, 0.2, G(10)); }
  if (k.wear === 'tie') c.rect(x, y + 1, 1, 5, OTHER(skin, 'red', 'yellow'), 0.8, G(9));
  if (k.wear === 'bowtie') { const s = OTHER(skin, 'red', 'yellow'); c.dots([[x - 2, y + 1], [x - 2, y + 2], [x - 1, y + 1], [x + 1, y + 1], [x + 2, y + 1], [x + 2, y + 2], [x, y + 1]], s, 0.8, G(9)); }
  if (k.wear === 'buttons') c.dots([[x, y + 2], [x, y + 4]], 'yellow', 1, G(9)); if (k.wear === 'heart') c.dots([[x - 3, y + 2], [x - 1, y + 2], [x - 3, y + 3], [x - 2, y + 3], [x - 1, y + 3], [x - 2, y + 4]], ['red', 'pink'].includes(skin) ? 'white' : 'red', 1, G(9));
  if (k.wear === 'pocket') { c.rect(x + 1, y + 3, 3, 3, skin, -0.9, G(9)); c.put(x + 2, y + 2, 'yellow', 1, G(9)); } if (k.wear === 'gauge') { c.rect(x - 3, y + 2, 3, 3, 'paper', 0.8, G(9)); c.put(x - 2, y + 3, 'red', 0, G(10)); }
  for (const s of [-1, 1]) { const ax = x + s * (broad + 1); const up = s > 0 && flower; c.rect(ax, y + (up ? 0 : 1), 1, up ? 3 : 4, 'metal', 0.4, G(7)); c.rect(ax - (s < 0 ? 1 : 0), y + (up ? 0 : 5), 2, 2, hand, 0.8, G(12)); }
  const [rx, ry, p] = SHAPE[k.head]; const cy = y - ry + 0.5; const t = Math.round(cy - ry); const taper = { bucket: -0.16, pear: 0.2 }[k.head] ?? 0;
  for (const s of k.ears && k.ears !== 'none' ? [-1, 1] : []) c.rect(x + s * Math.round(rx + 0.5) - (s < 0 ? 1 : 0), Math.round(cy) - 1, 2, 3, k.second, 0.4, G(11));
  c.solid(x, cy, rx, ry, k.colour, 0.45, { p, taper, z: 12, ...(k.head === 'dome' ? { clip: (a, b) => b < y } : {}) });
  const w = Math.round(Math.min(rx - 1.6, 6.4)); const ey = Math.round(cy); let gap = Math.max(2, Math.round(w * 0.5)); let dark = false; let my = ey + 3;
  if (k.face === 'panel') c.solid(x, cy + 0.4, w, 3.6, 'ink', 0, { p: 6, z: 17, e: 0.4 });
  if (k.face === 'crt') { c.solid(x, cy + 0.4, w + 0.6, 4.2, k.second, 0.6, { p: 6, z: 16 }); c.solid(x, cy + 0.4, w - 0.6, 3, 'blue', 0, { p: 6, z: 17, e: 1 }); }
  if (k.face === 'visor') { c.rect(x - Math.round(rx) + 1, ey - 2, Math.round(rx) * 2 - 1, 4, 'ink', 0, G(17, 0.4)); c.rect(x - Math.round(rx) + 1, ey - 3, Math.round(rx) * 2 - 1, 1, k.second, 1, G(17)); my = ey + 3; }
  if (k.face === 'goggles') { gap = 3; const r = k.second === 'ink' ? 'metal' : k.second; for (const s of [-1, 1]) { c.rect(x + s * 3 - 2, ey - 2, 5, 5, r, 0.9, G(18)); c.rect(x + s * 3 - 1, ey - 1, 3, 3, 'ink', 0, G(19, 0.4)); } c.rect(x, ey, 1, 1, r, 0.9, G(18)); my = ey + 4; }
  if (k.face === 'lens') { c.blob(x, cy, 3.8, 3.8, 'metal', 0.8, G(18)); c.blob(x, cy, 2.8, 2.8, 'ink', 0, G(18, 0.4)); c.rect(x - 1, ey - 1, 3, 3, k.eyeColour ?? 'sky', 0, G(19, 4)); c.put(x, ey, 'ink', 0, G(20, 0)); c.put(x - 1, ey - 1, 'white', 0, G(21, 6)); }
  if (k.face === 'bare') { dark = true; for (const s of [-1, 1]) c.put(x + s * (gap + 2), ey + 2, ['red', 'pink'].includes(k.colour) ? 'orange' : 'pink', 0.9, G(17)); }
  if (k.face !== 'lens') { const kk = { ...k, eyes: k.face === 'goggles' && !['dot', 'flat', 'sleepy', 'smile'].includes(k.eyes) ? 'dot' : k.eyes }; eyes(c, kk, x, ey - (k.face === 'panel' || k.face === 'crt' || k.face === 'visor' ? 1 : 0), gap, dark);
    if (k.mouth && k.mouth !== 'none' && k.head !== 'wide') { const onSkin = ['visor', 'goggles', 'bare'].includes(k.face); const m = onSkin ? 'ink' : k.eyeColour ?? 'white'; const n = k.mouth === 'small' ? 1 : 3; c.rect(x - (n >> 1), my - (onSkin ? 0 : 1), n, 1, m, 0, onSkin ? G(20, 0) : G(20, 4.6)); } }
  hat(c, k, x, t, rx);
  if (flower) stamp(c, FLOWERS[flower].bloom, x + broad + 0, y - FLOWERS[flower].bloom.length + 2, 22);
  return done(c, hour);
}
// The dog that carries the mail, 20x15 cells, looking right. kind: 'ask' a white letter with a red seal, 'answer' one with a green mark,
// 'notes' a pile of old notes it takes along from the sills.
const DOG = ['.............uu.....', '...........uuuuu....', '..........Bkkkkkk...', '..........Baaaaa....', '.a........Baakaaa...', '.a........Baaaaako..', '..a..aaaaaaaaaaaa...', '..aaaaaaaaaaaArr....', '...aaaaaaaaaaA......', '...aaaaaaaaaaa......', '...aAaaaaaaAaa......', '....aaaaaaaaa.......'];
const LEGS = [['....aa.aa..aa.aa....', '....aa.aa..aa.aa....', '....A..A...A..A.....'], ['....aa.aa..aa.aa....', '...aa..aa.aa..aa....', '...A....A.A....A....']];
const MAIL = { ask: ['wwwwwww', 'WwwwwwW', 'wWwrwWw', 'wwWrWww', 'wwwwwww'], notes: ['..r..r.....', '.wwrwwrww..', '.wkkkwkkw..', 'wwwwwwwwww.', 'wkkkkkwkkww', 'wwwwwwwwwww', 'WwWwWwWwWwW'], answer: ['wwwwwww', 'wwwwwgw', 'wgwwgww', 'wwggwww', 'wwwwwww'] };
export const DOG_W = 20; export const DOG_H = 15;
export function drawDog(hour, { kind = 'ask', step = 0 } = {}) { const c = outdoors(DOG_W, DOG_H, hour); stamp(c, [...DOG, ...LEGS[step]]); stamp(c, MAIL[kind], kind === 'notes' ? 1 : 4, kind === 'notes' ? 2 : 5, 8); return done(c, hour); }

// The window of a bot that is out, 30x28 cells: the light is off, the chair is empty and a faded photo of it hangs on the wall.
// The upper 9 cells stay free for the name of the place.
export function drawAway(k, w = 30, h = 28) {
  const c = new Canvas(w, h, 0.2); c.rect(0, 0, w, h, k.wall, -0.7, G(0)); c.rect(0, 22, w, 6, 'dkwood', 0, G(1));
  for (const x of [0, w - 2]) for (let y = 0; y < h; y += 1) { c.put(x, y, k.lamp, 0.8, G(9)); c.put(x + 1, y, k.lamp, 0, G(9)); }
  c.rect(17, 13, 8, 9, 'wood', 1, { z: 5, edge: 0.6 }); c.rect(19, 15, 4, 5, k.wall, -1, G(5)); c.rect(16, 21, 10, 2, 'wood', 1.8, G(6)); for (const x of [16, 24]) c.rect(x, 23, 2, 5, 'wood', 0.6, G(6)); // the chair
  c.rect(3, 10, 13, 12, 'paper', 0, G(7, 5)); c.rect(4, 11, 11, 10, 'paper', 0, G(8, 2.4)); c.light(10, -4, 30, 40, 0.3);
  const px = c.render([[0.78, 0.84, 1], [2, 5, 14]]); const me = drawBot(k, 'day'); const brown = [168, 130, 92];
  for (let y = 0; y < 10; y += 1) for (let x = 0; x < 11; x += 1) { const sum = [0, 0, 0]; let n = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((9 + Math.floor(y * 1.5) + b) * BOT_W + 3 + Math.floor(x * 1.5) + a) * 4; if (me[i + 3]) { for (let q = 0; q < 3; q += 1) sum[q] += me[i + q]; n += 1; } }
    if (n > 1) { const grey = (sum[0] * 0.4 + sum[1] * 0.45 + sum[2] * 0.15) / n / 150; px.set(sum.map((v, q) => Math.min(235, 0.6 * v / n + 0.4 * brown[q] * grey)), ((11 + y) * w + 4 + x) * 4); } } // faded, and still in its colours
  return px;
}
