// Choosing the look of one bot by hand, or from a card somebody gave. Only the text of a card changes it at once, and can be undone.
import { pick } from '../art/pick.mjs';
import { RAMP } from '../art/engine.mjs';
import { cardOf, lookOn } from '../card.mjs';
import { button, el, title, top } from '../parts.mjs';
import { t } from '../words.mjs';
import { portrait } from './setup.mjs';

const PARTS = ['colour', 'head', 'face', 'eyes', 'top', 'role'];

export function lookPage(ui, id) {
  const { name, look } = ui.state().people.find((bot) => bot.id === id);
  let now = { ...look };
  let before = null; // what the text of a card took the place of, see dress
  const picture = el('div', 'portrait');
  const paintIt = () => picture.replaceChildren(portrait(now, ui.width()));
  const values = {}; // part to the function that says what it is now
  const card = el('textarea');
  Object.assign(card, { rows: 5, spellcheck: false });

  function show() {
    paintIt();
    for (const say of Object.values(values)) say();
    card.value = cardOf(now);
  }

  function part(key) {
    const row = el('div', 'part');
    const value = el('span', 'value');
    value.setAttribute('aria-live', 'polite');
    const list = Object.keys(t[key]);
    values[key] = () => {
      const text = t[key][now[key]];
      if (value.textContent === text) return;
      value.textContent = text;
      if (key !== 'colour') return;
      const swatch = el('i');
      swatch.style.background = `rgb(${RAMP[now.colour][4]})`;
      value.prepend(swatch);
    };
    const turn = (step) => {
      now[key] = list[(list.indexOf(now[key]) + step + list.length) % list.length];
      if (key === 'top') now.hat = null; // a hat would hide it
      show();
    };
    const less = button('turn', '◀', () => turn(-1));
    const more = button('turn', '▶', () => turn(1));
    less.setAttribute('aria-label', t.before(t.parts[key]));
    more.setAttribute('aria-label', t.after(t.parts[key]));
    row.append(el('span', 'soft', t.parts[key]), less, value, more);
    values[key]();
    return row;
  }

  async function copy() {
    card.value = cardOf(now);
    card.select(); // stays so when the panel may not copy, and Ctrl+C does
    try { await navigator.clipboard.writeText(card.value); } catch { if (!document.execCommand('copy')) return; }
    ui.say(t.copied);
  }
  function wear() {
    const given = lookOn(card.value);
    if (!given) { ui.say(t.badCard, 8000); return; }
    now = given;
    const was = ui.on.dress(id, now);
    if (!before || cardOf(was.look) !== cardOf(now)) before = was; // the same text again changes nothing
    show();
    ui.redraw();
    ui.main.scrollTop = 0;
    ui.main.querySelector('.undo button').focus({ preventScroll: true });
  }
  function worn() {
    const node = el('div', 'undo');
    node.setAttribute('role', 'status');
    node.append(el('span', '', t.worn), button('', t.undo, () => {
      now = { ...before.look };
      ui.on.dress(id, now, before.chosen);
      before = null;
      show();
      ui.redraw();
      ui.main.querySelector('.back').focus({ preventScroll: true });
    }));
    return node;
  }
  function pair(...buttons) {
    const node = el('div', 'foot');
    node.append(...buttons);
    return node;
  }

  return {
    className: 'list looks',
    about: ({ people }) => people.some((bot) => bot.id === id),
    blocks: () => [
      ['top', null, () => top(name, ui.back)],
      ['portrait', ui.width(), () => { paintIt(); return picture; }],
      ...(before ? [['worn', before, worn]] : []),
      ...PARTS.map((key) => [`part ${key}`, null, () => part(key)]),
      ['card', null, () => title(t.card)],
      ['cardSub', null, () => el('p', 'soft pad', t.cardSub)],
      ['text', null, () => { card.value = cardOf(now); card.setAttribute('aria-label', t.card); return card; }],
      ['copy', null, () => pair(button('', t.copy, copy), button('', t.wearIt, wear))],
      ['foot', null, () => {
        const foot = pair(button('', t.shuffle, () => { now = { ...pick(name, '', `${Math.random()}`), role: now.role }; show(); }),
          button('keep', t.keep, () => { ui.on.dress(id, now); ui.back(); }));
        foot.classList.add('stuck');
        return foot;
      }],
    ],
  };
}
