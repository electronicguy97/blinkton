// What changes in the town when something really happened. This is the only place that ties work to the village: a new
// feature adds a line here, and the pages only show what came of it.
//   happen(data, fact), fact = { type, at, ... }. Every fact is told once; village.mjs sees to that.
// No rule may give more for more work, compare bots, or take something away because nothing happened (tests/rules.test.mjs).
import { bloom } from './garden.mjs';
import { heard } from './teams.mjs';

const DAYS = 14; // so many days are counted, for the paper of the town and for each bot
export const CUP = [30, 60, 120]; // minutes a light is on until each cup

// The lots, in the order they are built unless the owner chooses. at: how many notes put away until each step. The last one
// opens it.
export const LOTS = [
  { id: 'garden', at: [1, 2, 3] },
  { id: 'tree', at: [5, 8] },
  { id: 'market', at: [14], shop: true },
  { id: 'pond', at: [18, 22] },
  { id: 'umbrella', at: [32], shop: true },
  { id: 'clock', at: [44] },
  { id: 'returns', at: [58], shop: true },
  { id: 'glasshouse', at: [74] },
  { id: 'gossip', at: [92], shop: true },
];
export const LANTERNS = 100; // strings of lights over everything; from here every note adds a star
const ENDS = LOTS.map(({ at }) => at.at(-1)); // how many notes finish the first lot, the second and so on, whichever they are

// The order of the lots of a village. lots: those that stood or were chosen when the owner chose last.
export const orderOf = ({ lots = [] }) => {
  const all = LOTS.map(({ id }) => id);
  return [...new Set([...lots.filter((id) => all.includes(id)), ...all])];
};
const doneOf = (order) => [...order.map((id, i) => [id, ENDS[i]]), ['lanterns', LANTERNS]]; // what is finished at how many notes

// What the lots look like after n notes: step 0 is still empty, need/done count the fence of the next one, until it is whole.
export function plan(n, order = orderOf({})) {
  let before = 0;
  let next = true;
  return order.map((id, i) => {
    const like = LOTS.find((lot) => lot.id === id);
    const lot = { ...like, at: like.at.map((a) => ENDS[i] - like.at.at(-1) + a) };
    const step = lot.at.filter((a) => n >= a).length;
    const goal = lot.at.at(-1);
    const out = { ...lot, step, full: step === lot.at.length, next: false, need: 0, done: 0 };
    if (n < goal && next) {
      Object.assign(out, { next: true, need: goal - before, done: n - before });
      next = false;
    }
    before = goal;
    return out;
  });
}

// What is built next and how many notes it still takes, or null when all of it stands.
export function goalAt(n, order = orderOf({})) {
  const [id, at] = doneOf(order).find(([, whole]) => n < whole) ?? [];
  return id ? { id, left: at - n } : null;
}

// How many notes of the ones put away the town shows. Less than all of them while something finished still waits for its day.
export const shownOf = ({ shown, cleared }) => shown ?? cleared;

// The lots as the town shows them. covered: finished, and it opens on another day. Its fence counts every note put away.
export function lotsOf(data) {
  return plan(shownOf(data), orderOf(data)).map((lot) => {
    if (!lot.next) return lot;
    const done = Math.min(lot.need, data.cleared - lot.at.at(-1) + lot.need);
    return { ...lot, done, covered: done === lot.need };
  });
}

// How many things get finished between so many notes and so many.
export const finished = (from, to) => [...ENDS, LANTERNS].filter((whole) => whole > from && whole <= to).length;

// The two lots the owner can choose from: the first ones that do not stand yet. None for the first lot of a village, which
// is always the flower bed, and none when only one is left.
export function choicesOf(data) {
  const open = plan(shownOf(data), orderOf(data)).filter(({ full }) => full).map(({ id }) => id);
  const left = LOTS.map(({ id }) => id).filter((id) => !open.includes(id)).slice(0, 2);
  return open.length && left.length === 2 ? left : [];
}
// How many notes it takes belongs to the turn and not to the lot, so the owner can change it at any time.
export function choose(data, id) {
  if (choicesOf(data).includes(id)) data.lots = [...plan(shownOf(data), orderOf(data)).filter(({ full }) => full).map((lot) => lot.id), id];
}

// A day by the owner's clock, 'YYYY-MM-DD'. ago: so many days earlier.
export function dayOf(time, ago = 0) {
  const date = new Date(time);
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ago);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

const both = (...lists) => [...new Set(lists.flatMap((list) => list ?? []))];

// The numbers of one day: works: { bot: { done, failed, stopped, unknown } }, asks: { pair: n }, cleared: n, taken: n of them by the dog,
// knocked: [bot], built: [lot], guests: [guest], placed: { what, place }: what was put somewhere last.
function today(data, at) {
  const days = data.days ??= {};
  const numbers = days[dayOf(at)] ??= {};
  for (const old of Object.keys(days).sort().slice(0, -DAYS)) delete days[old];
  return numbers;
}
const add = (numbers, name, n = 1) => { numbers[name] = (numbers[name] ?? 0) + n; };

// The town goes on to the notes put away, but no more than one thing gets finished on a day: more of them wait under a
// sheet, so there is something to come back to. opened: the day of the last one.
function grow(data, { at }) {
  const day = dayOf(at);
  // Between two time zones, or with a clock put back, a day can come twice, and opens nothing the second time. A clock that
  // was far ahead is put right, and the next day goes on.
  if (data.opened > dayOf(at, -1)) data.opened = day;
  const [first, second] = doneOf(orderOf(data)).filter(([, whole]) => shownOf(data) < whole);
  const opens = first && data.cleared >= first[1] && (!data.opened || data.opened < day);
  const [, whole] = (opens ? second : first) ?? [null, Infinity];
  const to = Math.min(data.cleared, whole - 1);
  if (to === data.cleared) delete data.shown; else data.shown = to;
  if (!opens) return [];
  data.opened = day;
  return [{ type: 'lot.built', lot: first[0], at }];
}

const RULES = {
  // An agent of a bot ended a work. outcome: done, failed, stopped or unknown
  'work.known': [(data, { bot, outcome, at }) => { const works = at.map((time) => data.days?.[dayOf(time)]?.works?.[bot]).find((one) => one?.unknown); if (works) { works.unknown -= 1; add(works, outcome); } }], // how a work ended that was counted already, on one of these days
  'work.ended': [(data, { bot, outcome, at }) => add((today(data, at).works ??= {})[bot] ??= {}, outcome)],
  // A bot began to wait for the owner.
  'bot.waits': [(data, { bot, at }) => { const day = today(data, at); day.knocked = both(day.knocked, [bot]); }],
  // A bot wrote to another one. pair: see teams.mjs
  'mail.asked': [
    (data, { pair, at }) => { data.pairs = { ...data.pairs, [pair]: heard(data.pairs?.[pair], true, at) }; },
    (data, { pair, at }) => add(today(data, at).asks ??= {}, pair),
  ],
  'mail.answered': [(data, { pair, at }) => { data.pairs = { ...data.pairs, [pair]: heard(data.pairs?.[pair], false, at) }; }],
  // Notes were put away. pairs: the two bots of every work that was done for another one
  'note.cleared': [
    (data, { pairs }) => { for (const pair of pairs) data.ties = { ...data.ties, [pair]: (data.ties?.[pair] ?? 0) + 1 }; },
    (data, { n, at }) => add(today(data, at), 'cleared', n),
    (data, { n }) => { data.shown = shownOf(data); data.cleared += n; },
    grow,
  ],
  // The dog took notes along, that were put away by it.
  'dog.took': [(data, { n, at }) => add(today(data, at), 'taken', n)],
  'lot.built': [(data, { lot, at }) => { const day = today(data, at); day.built = both(day.built, [lot]); }],
  // The first look at the village on a day.
  'day.began': [
    (data, { at }) => { data.paper ??= { to: dayOf(at, 1) }; }, // the first day there is is the first one the paper tells about
    (data, fact) => (shownOf(data) < data.cleared ? grow(data, fact) : []),
    (data, { at }) => bloom(data, dayOf(at)),
  ],
  // An animal dropped by.
  'guest.came': [(data, { guest, at }) => { const day = today(data, at); day.guests = both(day.guests, [guest]); }],
  // The owner put a flower, or what a guest left, somewhere.
  'thing.placed': [(data, { what, place, at }) => { today(data, at).placed = { what, place }; }],
};

export function happen(data, fact) {
  for (const rule of RULES[fact.type]) for (const next of rule(data, fact) ?? []) happen(data, next);
}

// The last days of one bot, today at the end: [{ day, kind, done, failed, stopped, unknown, knocked }]. kind: 'bad' when a work
// failed or was stopped, 'done' when one ended well, 'unknown' when nobody knows how any of them ended, null without a record.
export function fortnight({ days = {} }, id, time) {
  return Array.from({ length: DAYS }, (_, i) => {
    const day = dayOf(time, DAYS - 1 - i);
    const { works, knocked } = days[day] ?? {};
    const { done = 0, failed = 0, stopped = 0, unknown = 0 } = works?.[id] ?? {};
    const kind = failed || stopped ? 'bad' : done ? 'done' : unknown ? 'unknown' : null;
    return { day, kind, done, failed, stopped, unknown, knocked: Boolean(knocked?.includes(id)) };
  });
}

// The paper of the town: numbers of all days since the last one was read, up to yesterday. null before the first one.
// { from, to: days, fresh: not read yet, cleared, taken, built: [lot], guests, placed, pair: { a, b, asks } | null, worked, knocked: how many bots }
export function paperOf({ days: all = {}, paper }, time, lives) {
  const yesterday = dayOf(time, 1);
  if (!paper) return null;
  const days = Object.keys(all).sort();
  const next = days.filter((day) => day > paper.to && day <= yesterday);
  const { from, to } = next.length ? { from: next[0], to: yesterday } : paper;
  const told = days.filter((day) => day >= from && day <= to).map((day) => all[day]);
  if (!told.length) return null;
  const asks = {};
  for (const day of told) for (const [pair, n] of Object.entries(day.asks ?? {})) if (pair.split(' ').every(lives)) add(asks, pair, n);
  const [most] = Object.entries(asks).sort((a, b) => b[1] - a[1]);
  return {
    from, to, fresh: next.length > 0,
    cleared: told.reduce((sum, day) => sum + (day.cleared ?? 0), 0), taken: told.reduce((sum, day) => sum + (day.taken ?? 0), 0), built: both(...told.map(({ built }) => built)),
    guests: both(...told.map(({ guests }) => guests)), placed: told.findLast(({ placed }) => placed)?.placed ?? null,
    pair: most ? { a: most[0].split(' ')[0], b: most[0].split(' ')[1], asks: most[1] } : null,
    worked: both(...told.map(({ works }) => Object.keys(works ?? {}))).length, knocked: both(...told.map(({ knocked }) => knocked)).length,
  };
}

// How many notes about work of two bots that are in this team now were put away: the bulbs under its roof.
export function together({ people, ties }, id) {
  const team = new Map(people.map((bot) => [bot.id, bot.team]));
  return ties.filter(({ a, b }) => team.get(a) === id && team.get(b) === id).reduce((sum, { count }) => sum + count, 0);
}

// The tree on the square, by the days since the village was first opened in 0.3 or later, the closed ones too. quiet: that day.
// While the clock is before it, it is the first day again. Nothing is saved, so the tree is back once the clock is right.
export const TREE_AT = [1, 14, 45, 90, 180, 365];
export function treeOf(quiet, day) {
  const count = Math.round((Date.parse(day) - Date.parse(quiet)) / 86400000) + 1; // both at midnight UTC, so no hour of a clock change counts
  const days = count > 1 ? count : 1; // also without a day to begin with
  const stage = TREE_AT.filter((from) => days >= from).length - 1;
  return { days, stage, since: days - TREE_AT[stage], left: stage + 1 < TREE_AT.length ? TREE_AT[stage + 1] - days : null };
}
