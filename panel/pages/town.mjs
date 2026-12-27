// What grew from the notes that were put away, what comes next, and the paper about the days before.
import { PAPER } from '../art/icons.mjs';
import { drawLot, LOT_H, LOT_W } from '../art/town.mjs';
import { button, el, icon, paint, title, top } from '../parts.mjs';
import { LANTERNS, plan } from '../rules.mjs';
import { t } from '../words.mjs';
import { grassAt } from './alley.mjs';
import { goal } from './notes.mjs';

const date = (day) => { const [year, month, n] = day.split('-').map(Number); return new Date(year, month - 1, n); };
const dated = ({ from, to }) => (from === to ? t.newsDay(date(to)) : t.newsSpan(t.day(date(from)), t.day(date(to))));

export function town(ui) {
  function next(lot, { hour, grown, people }) {
    const node = el('div', 'next');
    if (lot) {
      const says = el('div');
      const meter = el('div', 'meter');
      const bar = el('i');
      bar.style.width = `${lot.done / lot.need * 100}%`;
      meter.append(bar);
      says.append(el('small', '', t.nextUp), el('h2', '', t.lots[lot.id]), el('p', '', t.toGo(lot.need - lot.done)), meter);
      node.append(paint(drawLot(lot, hour, false, 0), LOT_W, LOT_H), says);
    } else node.append(el('p', '', grown < LANTERNS ? goal(grown) : t.allBuilt));
    if (people.some(({ away, note }) => !away && note)) node.append(button('keep', t.goNotes, () => ui.go('notes')));
    return node;
  }

  function newsRow(paper) {
    const row = button('row news', undefined, () => { ui.on.paperRead(paper); ui.open(news); });
    row.disabled = !paper;
    const what = el('span', 'what', t.news);
    what.append(el('small', '', !paper ? t.newsFirst : paper.fresh ? t.newsNew : dated(paper)));
    row.append(icon(PAPER), what);
    if (paper) row.append(el('span', 'go', '›'));
    return row;
  }

  function lots(built, { hour, grown }) {
    const node = el('div', 'lots');
    node.style.gridTemplateColumns = `repeat(${Math.max(1, Math.min(built.length, Math.floor((ui.width() + 4) / LOT_W)))}, ${LOT_W * 2}px)`;
    node.style.backgroundImage = grassAt(hour);
    node.append(...built.map((lot, i) => {
      const one = button('lot', undefined, () => ui.say(t.lots[lot.id]));
      one.setAttribute('aria-label', t.lots[lot.id]);
      one.append(paint(drawLot(lot, hour, grown >= LANTERNS, i % 2), LOT_W, LOT_H));
      return one;
    }));
    return node;
  }

  return {
    className: 'town',
    blocks(state) {
      const { hour, cleared, grown, people, paper } = state;
      const all = plan(grown);
      const lot = all.find((one) => one.next);
      const built = all.filter(({ step, next: isNext }) => step && !isNext);
      const rest = all.filter(({ step, next: isNext }) => !step && !isNext);
      return [
        ['next', [grown, hour, people.some(({ away, note }) => !away && note)], () => next(lot, state)],
        ['news', paper, () => newsRow(paper)],
        ...(built.length ? [['lots', [grown, hour, ui.width()], () => lots(built, state)]] : []),
        ['later', [cleared, grown], () => {
          const node = el('div', 'later');
          if (rest.length) {
            const list = el('ul');
            list.append(...rest.map(({ id }) => el('li', '', t.lots[id])));
            node.append(title(t.later), list);
          }
          if (cleared) node.append(el('p', 'soft', t.cleared(cleared)));
          return node;
        }],
      ];
    },
  };
}

// The paper: numbers only, and no sentence about nothing.
export function news(ui) {
  function page({ from, to, cleared, built, pair, worked, knocked }, by) {
    const node = el('article', 'gazette');
    const lot = built.at(-1);
    const said = (id) => t.lots[id] ?? t.lanterns;
    node.append(el('h2', '', t.news), el('p', 'date', dated({ from, to })));
    if (t.lots[lot]) {
      const print = el('div', 'print');
      const whole = plan(LANTERNS).find(({ id }) => id === lot);
      print.append(paint(drawLot(whole, 'day'), LOT_W, LOT_H));
      node.append(print);
    }
    if (lot) node.append(el('h3', '', t.newsHead[lot]));
    const lines = [
      cleared && (lot ? t.newsBuilt(cleared, built.map(said).join(', ')) : t.newsCleared(cleared)),
      pair && t.newsPair(pair.asks, `${by.get(pair.a).name} · ${by.get(pair.b).name}`),
      worked && knocked ? t.newsBoth(worked, knocked) : (worked && t.newsWorked(worked)) || (knocked && t.newsKnocked(knocked)),
    ];
    node.append(...lines.filter(Boolean).map((line) => el('p', '', line)));
    return node;
  }
  return {
    className: 'list',
    about: ({ paper }) => Boolean(paper),
    blocks({ paper, people }) {
      const by = new Map(people.map((bot) => [bot.id, bot]));
      return [
        ['top', null, () => top(t.tabs.town, ui.back)],
        ['paper', [paper, paper.pair && [by.get(paper.pair.a).name, by.get(paper.pair.b).name]], () => page(paper, by)],
        ['foot', null, () => el('p', 'soft pad', t.newsFoot)],
      ];
    },
  };
}
