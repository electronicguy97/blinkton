// Small things every page is made of.
import { Canvas } from './art/engine.mjs';
import { INK } from './art/notes.mjs';
import { drawHead, drawWindow, FRAMES, WIN_H, WIN_W } from './art/windows.mjs';
import { language, t } from './words.mjs';

export const K = 2; // one cell is two pixels, in every width

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(className, text, onClick) {
  const node = el('button', className, text);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function paint(px, w, h, k = K, frames = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = w * frames;
  canvas.height = h;
  canvas.style.width = `${w * frames * k}px`;
  canvas.style.height = `${h * k}px`;
  [].concat(px).forEach((p, i) => canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.buffer), w, h), i * w, 0));
  return canvas;
}

export function icon(rows) {
  const canvas = new Canvas(rows[0].length, rows.length, 1, true);
  rows.forEach((row, y) => [...row].forEach((q, x) => { if (INK[q]) canvas.put(x, y, INK[q][0], 0, { e: INK[q][1] }); }));
  return paint(canvas.render(), rows[0].length, rows.length);
}

// Keeps up to limit entries by most recent use; pixels are shared, each call paints a fresh canvas.
export const CACHE_LIMIT = 120;
function remember(limit) {
  const kept = new Map();
  return (key, make) => {
    if (kept.has(key)) {
      const value = kept.get(key);
      kept.delete(key);
      kept.set(key, value);
      return value;
    }
    const value = make();
    kept.set(key, value);
    if (kept.size > limit) kept.delete(kept.keys().next().value);
    return value;
  };
}

const faces = remember(CACHE_LIMIT); // look to its picture: the same face is on many pages
export function face(look, k = 2) {
  return paint(faces(JSON.stringify(look), () => drawHead(look)), 26, 24, k);
}

const strips = remember(CACHE_LIMIT); // [look, pose] to its frames
export function strip(look, pose, k = K) {
  const n = FRAMES[pose];
  const frames = strips(JSON.stringify([look, pose]), () => Array.from({ length: n }, (_, f) => drawWindow(look, pose, f)));
  return paint(frames, WIN_W, WIN_H, k, n);
}

export const at = (node, x, y, w, h) => {
  Object.assign(node.style, { left: `${x * K}px`, top: `${y * K}px`, ...(w ? { width: `${w * K}px`, height: `${h * K}px` } : {}) });
  return node;
};

export const calmly = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function title(text, small) {
  const node = el('h2', 'title', text);
  if (small) node.append(el('small', '', small));
  return node;
}

// How many Korean letters wide a name is.
export const broad = (name) => [...name].reduce((sum, letter) => sum + (letter > '\u2e80' ? 1 : 0.6), 0);

// A name that doesn't fit shows how it begins and how it ends: bots of one kind often differ only there.
// most: how wide it may be. Four letters fit a plate, and five when they stand close.
export function brief(name, most = 5) {
  if (broad(name) <= most) return name;
  const letters = [...name];
  let [head, tail] = [0, 0];
  const text = () => `${letters.slice(0, head).join('')}…${letters.slice(letters.length - tail).join('')}`;
  while (broad(text()) <= Math.min(most, 4.4)) if (head <= tail) head += 1; else tail += 1;
  if (head > tail) head -= 1; else tail -= 1;
  return text();
}

// The date of a day as rules.mjs writes it.
export const dateOf = (day) => { const [year, month, n] = day.split('-').map(Number); return new Date(year, month - 1, n); };

// A row that tells one thing, and the way there. more: a line under it, if there is one.
export function told(picture, says, more, go) {
  const row = button('told', undefined, go);
  const what = el('span', 'what', says);
  if (more) what.append(el('small', '', more));
  row.append(picture, what, el('span', 'go', '›'));
  return row;
}

// The top of a page that was opened over a tab.
export function top(text, back) {
  const node = el('div', 'head');
  node.append(button('back', t.back, back), el('h1', '', text));
  return node;
}

// Two or more choices beside each other, one of them taken: [[id, text]].
export function choice(list, now, press) {
  const node = el('div', 'speech');
  node.setAttribute('role', 'group');
  for (const [id, text] of list) {
    const one = button('', text, () => press(id));
    one.dataset.choice = id;
    one.setAttribute('aria-pressed', id === now);
    node.append(one);
  }
  return node;
}

// A field with a button to save it. save(text) gets it without spaces around.
export function field(label, value, { most, placeholder = '', className = '' }, save) {
  const form = el('form', 'rename');
  const input = el('input');
  Object.assign(input, { value, maxLength: most, placeholder });
  input.setAttribute('aria-label', label);
  const keep = button(className, t.save);
  keep.type = 'submit';
  form.append(input, keep);
  form.addEventListener('submit', (event) => { event.preventDefault(); save(input.value.trim()); });
  return form;
}

const firstStop = (node) => (node.tabIndex === -1 && node.hasAttribute('tabindex') ? node : stops(node)[0]);
const stops = (node) => [...(node.matches('button, input, select, textarea') ? [node] : []), ...node.querySelectorAll('button, input, select, textarea')].filter((one) => !one.disabled);

// Fills a place with blocks [key, from, make] and makes again only those whose from has changed, so whatever is typed,
// chosen or focused elsewhere stays. The focus in a block that is made again goes to the same place in it, and from one
// that is gone to the next.
export function filler(place) {
  const made = new Map(); // key to { text, node }
  const mark = (node) => JSON.stringify([node.className, { ...node.dataset }]);
  return (blocks) => {
    const focused = place.contains(document.activeElement) ? document.activeElement : null;
    const held = focused && [...made].find(([, { node }]) => node.contains(focused));
    const nth = held ? stops(held[1].node).indexOf(focused) : -1;
    const order = [...made.keys()];
    const keys = new Set(blocks.map(([key]) => key));
    for (const [key, { node }] of made) if (!keys.has(key)) { node.remove(); made.delete(key); }
    let before = null;
    for (const [key, from, make] of blocks) {
      const text = JSON.stringify([from, language]);
      const old = made.get(key);
      if (old?.text !== text) {
        const node = make();
        old?.node.replaceWith(node);
        made.set(key, { text, node });
      }
      const { node } = made.get(key);
      const here = before ? before.nextSibling : place.firstChild;
      if (here !== node) place.insertBefore(node, here);
      before = node;
    }
    if (!focused || document.activeElement === focused) return;
    if (focused.isConnected) { focused.focus({ preventScroll: true }); return; }
    if (!held) return;
    const [key] = held;
    if (made.has(key)) {
      const { node } = made.get(key);
      const like = stops(node).filter((one) => mark(one) === mark(focused)); // others may have come before it
      ((like.length === 1 ? like[0] : stops(node)[nth]) ?? firstStop(node))?.focus({ preventScroll: true });
      return;
    }
    const i = order.indexOf(key);
    const next = [...order.slice(i + 1), ...order.slice(0, i).reverse()].find((other) => made.has(other) && firstStop(made.get(other).node));
    if (next) firstStop(made.get(next).node).focus({ preventScroll: true });
  };
}
