// The card of a team, over the alley: why these bots live together, who they are, and what the owner calls them.
import { PIN } from '../art/icons.mjs';
import { button, el, face, field, icon } from '../parts.mjs';
import { t } from '../words.mjs';

const MOST = 3; // pairs that say why

// How many notes about work of two bots that are in this team now were put away.
export function together({ people, ties }, id) {
  const team = new Map(people.map((bot) => [bot.id, bot.team]));
  return ties.filter(({ a, b }) => team.get(a) === id && team.get(b) === id).reduce((sum, { count }) => sum + count, 0);
}

export function pair(by, { a, b }, says, extra = []) {
  const row = el('li');
  row.append(face(by.get(a).look, 1), face(by.get(b).look, 1), el('span', '', `${by.get(a).name} · ${by.get(b).name}`), el('b', '', says), ...extra);
  return row;
}

export function teamCard(ui, id) {
  let renaming = false;
  const find = (state) => state.teams.find((team) => team.id === id && team.members.length);

  function feet(name) {
    if (renaming) {
      const form = field(t.teamName, name, { most: 16, className: 'keep' }, (text) => {
        renaming = false;
        if (text === name) ui.redraw(); else ui.on.rename(id, text);
      });
      requestAnimationFrame(() => form.firstChild.select());
      return form;
    }
    const foot = el('div', 'foot');
    foot.append(button('', t.rename, () => { renaming = true; ui.redraw(); }), button('', t.close, ui.closeCard));
    return foot;
  }

  return {
    className: 'card',
    about: (state) => Boolean(find(state)),
    blocks(state) {
      const { name, members, hand, back } = find(state);
      const by = new Map(state.people.map((bot) => [bot.id, bot]));
      const pairs = state.pairs.filter(({ a, b }) => members.includes(a) && members.includes(b)).slice(0, MOST);
      const bulbs = together(state, id);
      const bots = members.map((one) => by.get(one));
      return [
        ['name', name, () => el('h2', '', name)],
        ['why', hand, () => { const why = el('p', 'soft', hand ? t.byYou : t.byTalk); if (hand) why.prepend(icon(PIN)); return why; }],
        ...(pairs.length ? [['pairs', pairs.map((one) => [one, by.get(one.a).name, by.get(one.a).look, by.get(one.b).name, by.get(one.b).look]), () => {
          const list = el('ul', 'whys');
          list.append(...pairs.map((one) => pair(by, one, t.between(one.asks))));
          return list;
        }]] : []),
        ...(bulbs ? [['bulbs', bulbs, () => el('p', 'soft', t.together(bulbs))]] : []),
        ['bots', bots.map((bot) => [bot.id, bot.name, bot.look, bot.chosen]), () => {
          const list = el('div', 'faces');
          list.append(...bots.map((bot) => botFace(bot, () => ui.bot(bot.id))));
          return list;
        }],
        ['change', null, () => el('p', 'soft', t.change)],
        ...(hand && back ? [['back', null, () => button('wide', t.undoAll, () => ui.on.undo(id))]] : []),
        ['foot', renaming, () => feet(name)],
      ];
    },
    after(state) { ui.root.querySelector('.card').setAttribute('aria-label', find(state).name); },
  };
}

// A bot to press, with a pin when the owner chose its team.
export function botFace({ id, name, look, chosen, away }, press) {
  const node = button(`face${away ? ' is-away' : ''}`, undefined, press);
  node.dataset.person = id;
  node.append(face(look), el('span', '', name));
  if (chosen) {
    node.append(icon(PIN));
    node.title = t.pinned;
  }
  node.setAttribute('aria-label', [name, chosen && t.pinned, away && t.gone].filter(Boolean).join(', '));
  return node;
}
