// Who asked whom: what is on the way now, and who does it often. Nobody here knows what they wrote.
import { button, el, face, icon, title } from '../parts.mjs';
import { t } from '../words.mjs';
import { LETTER, REPLY } from './village.mjs';
import { calm, minutes } from './notes.mjs';
import { pair } from './team.mjs';

const MOST = 8; // pairs in the list
const DOTS = ['...........', '...........', '...........', '.yy..yy..yy', '.yy..yy..yy', '...........', '...........', '...........'];
const PICTURE = { send: LETTER, wait: DOTS, reply: REPLY };

export function mail(ui) {
  function talk({ from, to, phase, at }, by) {
    const node = el('div', `talk is-${phase}`);
    const way = el('div', 'way');
    const end = ({ id, name, look }) => {
      const one = button('end', undefined, () => ui.on.visit(id));
      one.append(face(look), el('span', '', name));
      one.setAttribute('aria-label', `${name}, ${t.openChat}`);
      return one;
    };
    const mid = el('span', 'mid');
    mid.append(icon(PICTURE[phase]), el('i', 'arrow', phase === 'reply' ? '◀' : '▶'));
    way.append(end(by.get(from)), mid, end(by.get(to)));
    const waited = phase === 'wait' && minutes(at) ? t.since(minutes(at)) : '';
    const says = button('line', undefined, () => ui.go('village', `[data-bot="${phase === 'reply' ? to : from}"]`, `${from} ${to}`));
    says.append(el('span', '', t.phase[phase]));
    says.setAttribute('aria-label', [t.phase[phase], waited, t.onRoad].filter(Boolean).join(', '));
    if (waited) says.append(el('i', '', waited));
    says.append(el('span', 'go', '›'));
    node.append(way, says);
    return node;
  }

  return {
    className: 'list',
    blocks({ people, talks, pairs, ties, beside, told, troubles }) {
      const by = new Map(people.map((bot) => [bot.id, bot]));
      const known = (id) => [by.get(id).name, by.get(id).look];
      const words = ['words', null, () => el('p', 'soft pad', t.words)];
      if (told && !pairs.length && !talks.length) return [['calm', null, () => calm('mail', t.calmMail, t.calmMailSub)], words];
      // Two of one team live in one house, and every work they did together and that was put away is a bulb on it.
      const often = pairs.filter(({ asks }) => asks > 1).slice(0, MOST).map((one) => ({ ...one, house: Boolean(by.get(one.a).team) && by.get(one.a).team === by.get(one.b).team, bulbs: ties.find(({ a, b }) => a === one.a && b === one.b)?.count ?? 0, beside: beside.includes(`${one.a} ${one.b}`) }));
      return [
        // Could not look yet: the line on top says so, and nothing here claims to know.
        ...(told || !troubles.includes('lost') ? [['now', talks.length, () => title(t.nowHead, talks.length || undefined)]] : []),
        ...(talks.length || (!told && troubles.includes('lost')) ? [] : [['quiet', told, () => el('p', 'soft pad', told ? t.quiet : t.asking)]]),
        ...[...talks].sort((a, b) => a.at - b.at).map((one) => [`${one.from} ${one.to}`, [one, known(one.from), known(one.to), one.phase === 'wait' && minutes(one.at)], () => talk(one, by)]),
        ...(often.length ? [['head', null, () => title(t.oftenHead)], ['often', often.map((one) => [one, known(one.a), known(one.b)]), () => {
          const list = el('ul', 'often');
          list.append(...often.map((one) => {
            const row = pair(by, one, one.asks);
            const more = [one.house && [t.sameHouse, one.bulbs && t.bulbs(one.bulbs)].filter(Boolean).join(' · '), one.beside && t.restTogether].filter(Boolean);
            row.querySelector('span').append(...more.map((line) => el('small', '', line)));
            return row;
          }));
          return list;
        }]] : []),
        words,
      ];
    },
  };
}
