// What needs the owner: who waits for an answer, the longest first, and then what is done.
import { CALM_H, CALM_W, drawCalm } from '../art/icons.mjs';
import { drawCovered, drawPlace, PLACE_H, PLACE_W } from '../art/road.mjs';
import { BOT_H, BOT_W, DOG_H, DOG_W, drawBot, drawDog } from '../art/villager.mjs';
import { button, el, face, icon, paint, title, told } from '../parts.mjs';
import { goalAt } from '../rules.mjs';
import { t } from '../words.mjs';
import { taken } from './square.mjs';

const BULB = ['.kkk.', '.yyy.', 'ywyyy', 'yyyyy', '.yyy.', '..y..'];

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
export function goal({ grown, cleared, order }) {
  const next = goalAt(grown, order);
  if (next && cleared - grown >= next.left) return t.opensNextNamed(t.places[next.id] ?? t.lanterns);
  return next ? t.next(next.left, t.lots[next.id] ?? t.lanterns) : t.stars;
}

const bad = ({ note }) => note === 'failed' || note === 'stopped';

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

  // helped: note to whom its work was for, in the same team.
  function doneCard({ id, name, look, linked, notes: mine }, helped) {
    const read = [...mine]; // what comes later stays
    const node = el('div', 'done');
    node.dataset.note = id;
    node.tabIndex = -1;
    const clear = button('keep', t.clearOne, () => { ui.hush(); ui.on.clear([[id, read]]); });
    clear.setAttribute('aria-label', `${t.clearOne}: ${name}`);
    node.append(face(look), el('span', 'what', name), clear);
    node.children[1].title = name;
    for (const { n, outcome: told, at, from, count = 1, pane } of [...read].reverse()) {
      const outcome = told && !Object.hasOwn(t.outcome, told) ? 'done' : told || null; // it has ended, whatever the word for it
      const said = t.outcome[outcome ?? 'done'];
      const line = button(`line is-${outcome ?? 'unknown'}`, count > 1 ? t.times(count, said) : said, () => ui.on.visit(id, pane ?? null));
      const until = from && new Date(from).toDateString() !== new Date(at).toDateString() ? `${t.day(new Date(at))} ${hour(at)}` : hour(at);
      line.append(el('i', '', from ? `${when(from)}~${until}` : when(at)));
      const bulb = helped.has(n) && t.madeBulb(...helped.get(n));
      line.setAttribute('aria-label', [name, ...[...line.childNodes].map(({ textContent }) => textContent), !outcome && t.unsure, bulb, linked && t.openChat].filter(Boolean).join(', '));
      if (linked) line.append(el('span', 'go', '›'));
      line.disabled = !linked; // its workspace is gone
      if (!outcome) line.append(el('small', '', t.unsure));
      if (bulb) line.append(el('small', '', bulb));
      node.append(line);
    }
    return node;
  }

  // What came of the notes that were put away, and the way there.
  function results({ just, lots, out, people, teams, hour: sky }) {
    if (!just) return [];
    const place = (id) => `[data-place="${id}"]`;
    const rows = [
      ...just.lots.map((id) => lots.find((lot) => lot.id === id)).filter((lot) => lot.full || lot.covered).map((lot) => [`just ${lot.id}`, lot.covered, () => told(
        paint(lot.covered ? drawCovered('day') : drawPlace(lot, 'day', false, 0), PLACE_W, PLACE_H, 1), t.places[lot.id], lot.covered ? t.opensNext : t.opened, () => ui.go('village', place(lot.id)))]),
      ...just.teams.map((id) => teams.find((team) => team.id === id)).filter(Boolean).map((team) => [`just ${team.id}`, team.name, () => told(icon(BULB), t.bulbLit(team.name), null, () => ui.go('village', `[data-team="${CSS.escape(team.id)}"]`))]),
      ...just.bots.map((id) => people.find((bot) => bot.id === id)).filter((bot) => bot && out.has(bot.id)).map((bot) => [`just ${bot.id}`, [bot.name, bot.look, out.get(bot.id)], () => told(
        paint(drawBot(bot.look, 'day'), BOT_W, BOT_H, 1), bot.name, t.goesOut(t.short[out.get(bot.id).place]), () => ui.go('village', `[data-bot="${bot.id}"]`))]),
    ];
    // At night they go to bed first.
    const later = sky === 'night' ? just.bots.map((id) => people.find((bot) => bot.id === id)).filter((bot) => bot && !bot.away && !bot.note && bot.status === 'rest') : [];
    if (later.length) rows.push(['morning', later.map(({ name, look }) => [name, look]), () => told(face(later[0].look, 1), `${later.slice(0, 2).map(({ name }) => name).join(', ')}${later.length > 2 ? ` +${later.length - 2}` : ''}`, t.goesMorning, () => ui.go('village', `[data-bot="${later[0].id}"]`))]);
    return [['just', null, () => title(t.justCleared)], ...rows];
  }
  // The keyboard goes on where the next step is, once that is drawn.
  const then = (selector, preventScroll = true) => queueMicrotask(() => ui.main.querySelector(selector)?.focus({ preventScroll }));
  function undo({ n }) {
    const node = el('div', 'undo');
    node.setAttribute('role', 'status');
    node.append(el('span', '', t.clearedAll(n)), button('', t.undo, () => { ui.on.undoClear(); ui.say(t.undone); then('.done', false); })); // the first note, and not the button that would put them away again
    return node;
  }

  return {
    className: 'list',
    leave() { ui.on.notesLeft(); },
    blocks(state) {
      const { people, back, taken: dog } = state;
      const here = people.filter(({ away }) => !away);
      const waits = here.filter(({ status }) => status === 'wait').sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || 0);
      const done = here.filter(({ note }) => note).sort((a, b) => bad(b) - bad(a) || b.notes.at(-1).at - a.notes.at(-1).at);
      const by = new Map(people.map((bot) => [bot.id, bot]));
      const helped = (bot) => new Map(bot.notes.flatMap(({ n, with: others = [], counted }) => {
        const other = !counted && bot.team && others.map((id) => by.get(id)).find((one) => one?.team === bot.team);
        return other ? [[n, [other.name, state.teams.find(({ id }) => id === bot.team).name]]] : [];
      }));
      const all = done.map(({ id, notes: mine }) => [id, mine]);
      const count = all.reduce((sum, [, mine]) => sum + mine.length, 0);
      const spoiled = all.flatMap(([, mine]) => mine).filter(({ outcome }) => outcome === 'failed' || outcome === 'stopped').reduce((sum, { count: works = 1 }) => sum + works, 0);
      // Those that were had back are counted already, and nothing grows from them.
      const old = all.flatMap(([, mine]) => mine).filter(({ counted }) => counted).length;
      const further = ['goal', goal(state), () => button('goal', goal(state), () => ui.go('village', `[data-place="${goalAt(state.grown, state.order)?.id}"]`))];
      const before = results(state);
      const after = [
        ...(dog ? [['dog', dog.all, () => { const row = told(paint(drawDog('day', { kind: 'notes' }), DOG_W, DOG_H), t.dogTook(dog.all), null, () => ui.open(taken)); row.classList.add('is-quiet'); return row; }]] : []),
        ...(back ? [['undo', back, () => undo(back)]] : []),
      ];
      const next = () => {
        const now = waits.findIndex(({ id }) => id === door);
        door = waits[(now + 1) % waits.length].id;
        ui.on.visit(door);
        ui.redraw();
      };
      if (!waits.length && !done.length) return [...before, ...(before.length ? [further] : []), ['calm', null, () => calm('notes', t.calmNotes, t.calmNotesSub)], ...after];
      return [
        ...before,
        ...(before.length && !done.length ? [further] : []),
        ...(waits.length ? [['waiting', waits.map(({ id }) => id), () => {
          const head = title(t.waitHead, waits.length);
          if (waits.length > 1) head.append(button('next-door', `${t.nextDoor} ›`, next));
          return head;
        }]] : []),
        ...waits.map((bot) => [`wait ${bot.id}`, [bot.name, bot.look, bot.since && minutes(bot.since), door === bot.id], () => waitRow(bot)]),
        ...(done.length ? [
          ['finished', done.length, () => title(t.doneHead, done.length)],
          ...(old < count ? [further] : []),
          ...(old ? [['old', old, () => el('p', 'soft pad', t.countedBefore(old))]] : []),
        ] : []),
        ...done.map((bot) => [`done ${bot.id}`, [bot.name, bot.look, bot.linked, bot.notes, new Date().toDateString(), [...helped(bot)]], () => doneCard(bot, helped(bot))]),
        ...(count > 1 ? [['all', [all, count], () => {
          const node = el('div', 'all');
          node.append(button('wide', t.clearAll(count), () => { ui.hush(); ui.on.clearAll(all.map(([id, mine]) => [id, [...mine]])); then('.undo button'); }), ...(spoiled ? [el('p', 'soft pad', t.withBad(spoiled))] : []));
          return node;
        }]] : []),
        ...(done.length ? [['reads', null, () => el('p', 'soft pad', t.readClears)]] : []),
        ...(done.some(({ linked, notes: mine }) => mine.some(({ outcome, pane }) => (outcome === 'failed' || outcome === 'stopped') && !(linked && pane))) ? [['no-chat', null, () => el('p', 'soft pad', t.noChatClears)]] : []),
        ...after,
      ];
    },
  };
}
