// What needs the owner: who waits for an answer, the longest first, and then what is done.
import { CALM_H, CALM_W, drawCalm } from '../art/icons.mjs';
import { button, el, face, paint, title } from '../parts.mjs';
import { goalAt } from '../rules.mjs';
import { t } from '../words.mjs';

const hour = (at) => new Date(at).toTimeString().slice(0, 5).replace(/^0/, '');
function when(at) {
  const date = new Date(at);
  return date.toDateString() === new Date().toDateString() ? hour(at) : `${t.day(date)} ${hour(at)}`;
}

export const minutes = (since) => Math.max(0, Math.floor((Date.now() - since) / 60000));

// A page with nothing on it.
export function calm(kind, says, more) {
  const node = el('div', 'calm');
  node.append(paint(drawCalm(kind), CALM_W, CALM_H), el('h2', '', says), el('p', 'soft', more));
  return node;
}

// What the town gets next.
export function goal({ grown, cleared }) {
  const next = goalAt(grown);
  if (next && cleared - grown >= next.left) return t.opensNext;
  return next ? t.next(next.left, t.lots[next.id] ?? t.lanterns) : t.stars;
}

const bad = ({ note }) => note === 'failed' || note === 'stopped';
const well = ({ notes }) => notes.length && notes.every(({ outcome }) => outcome === 'done'); // and not only not known

export function notes(ui) {
  let door = null; // the bot whose chat the last press on the next door opened

  function waitRow({ id, name, look, since }) {
    const row = button(`row is-wait${door === id ? ' is-now' : ''}`, undefined, () => ui.on.visit(id));
    row.dataset.wait = id;
    const what = el('span', 'what', name);
    if (since) what.append(el('small', '', t.since(minutes(since))));
    row.append(face(look), what, el('span', 'go', '›'));
    row.setAttribute('aria-label', [name, since && t.since(minutes(since)), t.openChat].filter(Boolean).join(', '));
    return row;
  }

  function doneCard({ id, name, look, linked, notes: mine }) {
    const read = [...mine]; // what comes later stays
    const node = el('div', 'done');
    node.dataset.note = id;
    node.tabIndex = -1;
    const clear = button('keep', t.clearOne, () => ui.on.clear([[id, read]]));
    clear.setAttribute('aria-label', `${t.clearOne}: ${name}`);
    node.append(face(look), el('span', 'what', name), clear);
    node.children[1].title = name;
    for (const { outcome, at, from, count = 1, pane } of [...read].reverse()) {
      const said = t.outcome[outcome] ?? t.outcome.done;
      const line = button(`line is-${outcome ?? 'unknown'}`, count > 1 ? t.times(count, said) : said, () => ui.on.visit(id, pane ?? null));
      line.append(el('i', '', from ? `${when(from)}~${hour(at)}` : when(at)));
      line.setAttribute('aria-label', [...[...line.childNodes].map(({ textContent }) => textContent), !outcome && t.unsure, linked && t.openChat].filter(Boolean).join(', '));
      if (linked) line.append(el('span', 'go', '›'));
      line.disabled = !linked; // its workspace is gone
      if (!outcome) line.append(el('small', '', t.unsure));
      node.append(line);
    }
    return node;
  }

  return {
    className: 'list',
    blocks(state) {
      const { people } = state;
      const here = people.filter(({ away }) => !away);
      const waits = here.filter(({ status }) => status === 'wait').sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || 0);
      const done = here.filter(({ note }) => note).sort((a, b) => bad(b) - bad(a) || b.notes.at(-1).at - a.notes.at(-1).at);
      const fine = done.filter(well);
      const next = () => {
        const now = waits.findIndex(({ id }) => id === door);
        door = waits[(now + 1) % waits.length].id;
        ui.on.visit(door);
        ui.redraw();
      };
      if (!waits.length && !done.length) return [['calm', null, () => calm('notes', t.calmNotes, t.calmNotesSub)]];
      return [
        ...(waits.length ? [['waiting', waits.map(({ id }) => id), () => {
          const head = title(t.waitHead, waits.length);
          if (waits.length > 1) head.append(button('next-door', `${t.nextDoor} ›`, next));
          return head;
        }]] : []),
        ...waits.map((bot) => [`wait ${bot.id}`, [bot.name, bot.look, bot.since && minutes(bot.since), door === bot.id], () => waitRow(bot)]),
        ...(done.length ? [
          ['finished', done.length, () => title(t.doneHead, done.length)],
          ['goal', goal(state), () => button('goal', goal(state), () => ui.go('village', `[data-place="${goalAt(state.grown)?.id}"]`))],
        ] : []),
        ...done.map((bot) => [`done ${bot.id}`, [bot.name, bot.look, bot.linked, bot.notes, new Date().toDateString()], () => doneCard(bot)]),
        ...(fine.length > 1 ? [['all', fine.map(({ id, notes: mine }) => [id, mine]), () => button('wide', t.clearAll, () => ui.on.clear(fine.map(({ id, notes: mine }) => [id, [...mine]])))]] : []),
      ];
    },
  };
}
