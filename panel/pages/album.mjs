// Every animal that was here, in the order they came, and an outline with what it likes for those that were not yet.
import { drawGuest, drawOutline, GUESTS, KEEPSAKES, drawKeepsake, sizeOf } from '../art/guests.mjs';
import { button, el, paint, top } from '../parts.mjs';
import { GUEST_IDS } from '../guests.mjs';
import { t } from '../words.mjs';
import { goThere, placeName, whereTo } from './garden.mjs';

export const guestPicture = (id, k, hour = 'day') => paint(drawGuest(id, hour), ...sizeOf(GUESTS[id]), k);
const inOrder = (met) => Object.keys(met).sort((a, b) => met[a].n - met[b].n);

export function album(ui) {
  return {
    className: 'list',
    blocks({ guests: { met } }) {
      const come = inOrder(met);
      const all = GUEST_IDS.length;
      return [
        ['top', null, () => top(t.album, ui.back)],
        ['count', come.length, () => el('p', 'soft pad', come.length === all ? t.allMet : t.albumCount(come.length, all))],
        ['album', [come, come.map((id) => Boolean(met[id].new))], () => {
          const grid = el('div', 'album');
          grid.append(...[...come, ...GUEST_IDS.filter((id) => !met[id])].map((id) => {
            const is = Boolean(met[id]);
            const node = button(is ? '' : 'is-blank', undefined, () => ui.open(guest, id));
            node.dataset.guest = id;
            const picture = is ? guestPicture(id) : paint(drawOutline(id), ...sizeOf(GUESTS[id]));
            node.append(picture, el('span', '', is ? t.guests[id] : t.hints[id]));
            if (!is) node.setAttribute('aria-label', `${t.likes}: ${t.hints[id]}`);
            if (met[id]?.new) node.append(el('i', '', t.newGuest));
            return node;
          }));
          return grid;
        }],
      ];
    },
  };
}

export function guest(ui, id) {
  return {
    className: 'list',
    blocks(state) {
      const one = state.guests.met[id];
      const stands = Object.keys(state.things).find((place) => state.things[place] === id);
      const likes = ['likes', null, () => el('p', 'soft pad', `${t.likes}: ${t.hints[id]}`)];
      const big = ['big', Boolean(one), () => { const node = el('div', 'big'); node.append(one ? guestPicture(id, 5) : paint(drawOutline(id), ...sizeOf(GUESTS[id]), 5)); return node; }];
      if (!one) return [['top', null, () => top(t.album, ui.back)], big, likes];
      if (one.new || one.left) queueMicrotask(() => ui.on.guestMet(id));
      const [year, month, day] = one.day.split('-').map(Number);
      const where = placeName(one.at, state);
      return [
        ['top', null, () => top(t.album, ui.back)],
        big,
        ['name', null, () => { const node = el('div', 'pad'); node.append(el('h2', 'title', t.guests[id]), el('p', '', t.first(one.n)), el('p', 'soft', t.metOn(t.day(new Date(year, month - 1, day))))); return node; }],
        ['where', where, () => el('p', 'soft pad', t.lastAt(where))],
        likes,
        ...(one.gift ? [
          ['gift', null, () => {
            const node = el('div', 'next');
            const says = el('p', '', t.leftBehind(t.things[id]));
            says.append(el('small', '', t.putSub(t.guests[id])));
            node.append(paint(drawKeepsake(id, 'day'), ...sizeOf(KEEPSAKES[id]), 3), says);
            return node;
          }],
          ['put', stands, () => (stands ? button('wide', `${placeName(stands, state)} ›`, () => goThere(ui, stands)) : button('keep wide', t.putOut, () => ui.open(whereTo, id)))],
          ...(stands ? [['away', null, () => button('wide', t.putAway, () => ui.on.take(stands))]] : []),
        ] : []),
      ];
    },
  };
}
