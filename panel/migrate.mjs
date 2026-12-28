// One step for each old version. Only the store reads or writes anything.
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const count = (value) => Object.keys(value ?? {}).length;

export function checkVillage(data) {
  if (data.version !== 2) throw new Error(`village version ${data.version}`);
  if (!record(data.seen) || !Array.isArray(data.residents) ||
      !data.residents.every((r) => record(r) && Array.isArray(r.notes)) ||
      !Number.isSafeInteger(data.next) || data.next < 1 ||
      !Number.isSafeInteger(data.cleared) || data.cleared < 0) throw new Error('invalid village');
}

function fromOne(data) {
  return { ...mend(data), version: 2 };
}

function counts({ residents = [], teams, pairs, ties }) {
  return [residents.length, residents.filter((r) => r.look).length,
    residents.reduce((n, r) => n + r.notes.length, 0), count(teams), count(pairs), count(ties)];
}

// Whether all that was saved is still there. Nothing said, and numbers that begin where they have to, are no loss.
export function isWhole(before, after) {
  if (before == null || before === false) return true;
  if (typeof before !== 'object') return before === after;
  if (Array.isArray(before)) return Array.isArray(after) && before.length === after.length && before.every((one, i) => isWhole(one, after[i]));
  return Boolean(record(after)) && Object.entries(before).every(([name, one]) => (name === 'version' || name === 'next' ? number(one) || one == null : isWhole(one, after[name])));
}

export function checkMigration(before, after) {
  if (counts(mend(before)).join() !== counts(after).join()) throw new Error('incomplete village migration');
}

const text = (value) => typeof value === 'string';
const number = Number.isFinite;
const whole = (value) => Number.isSafeInteger(value) && value >= 0;
const maybe = (is) => (value) => value == null || is(value);
const ownName = (value) => text(value) && !(value in {}); // and not one that every object answers to, like __proto__
// A day of the calendar. Far beyond this century the next day has no such name any more.
const isDay = (value) => text(value) && /^\d{4}-\d\d-\d\d$/.test(value) && ['19', '20'].includes(value.slice(0, 2)) && number(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const listOf = (is) => (value) => (Array.isArray(value) ? value.filter(is) : undefined);
const mapOf = (is) => (value) => (record(value) ? Object.fromEntries(Object.entries(value).filter(([, one]) => is(one))) : undefined);
const only = (is) => (value) => (is(value) ? value : undefined);
// Looks at some fields of a record, and leaves all others.
const fields = (shape) => (value) => {
  if (!record(value)) return undefined;
  const mended = { ...value };
  for (const [name, mend] of Object.entries(shape)) if (name in value) {
    mended[name] = mend(value[name]);
    if (mended[name] === undefined) delete mended[name];
  }
  return mended;
};
const each = (mend, needs = []) => (value) => (Array.isArray(value) ? value.map(mend).filter((one) => one && needs.every((name) => name in one)) : undefined);
const eachOf = (mend, needs = []) => (value) => (record(value) ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, mend(one)]).filter(([, one]) => one && needs.every((need) => need in one))) : undefined);
const texts = listOf(text);
const work = (value) => Array.isArray(value) && text(value[0]) && number(value[1]) && maybe(text)(value[2]);

const NOTE = fields({
  at: only(number), from: only(number), got: only(number), n: only(whole), count: only((n) => whole(n) && n > 1), pane: only(text), outcome: only(maybe(text)), with: texts,
  works: only((list) => Array.isArray(list) && list.length > 0 && list.every(work)), mixed: only((is) => is === true), counted: only((is) => is === true),
});
// 0.1 could keep one without its time.
const notes = each((value) => { const note = NOTE(value); return note && !('at' in note) && 'outcome' in note ? { ...note, at: note.from ?? Date.now() } : note; }, ['at']);
const RESIDENT = {
  id: only((id) => /^r\d+$/.test(id)), home: only(maybe(text)), name: only(maybe(text)), nick: only(text), team: only(ownName), auto: only(ownName), spot: only(text), look: only(record), helped: texts, notes,
  leaning: only((one) => record(one) && maybe(ownName)(one.team) && number(one.at)), away: only((is) => typeof is === 'boolean'), left: only((is) => is === true), bot: only((is) => is === true), near: only((is) => is === true), chosen: only((is) => is === true), came: only(isDay),
};
const numbers = mapOf(number);
const VILLAGE = fields({
  next: only((n) => whole(n) && n > 0), cleared: only(whole), shown: only(whole), note: only(whole), heard: only(number), counted: only(number), countedAt: only(number), firstHeard: only(number), day: only(text), opened: only(text),
  seen: eachOf(fields({ at: only(number), since: only(number), began: only(number), mark: only(text), open: only((is) => is === true), vague: only((is) => is === true), listed: only((is) => is === true), unknown: only((is) => is === true) }), ['at']), residents: each(fields(RESIDENT), ['id']), put: texts, moves: texts, lots: texts, missed: listOf(number), ties: numbers, flowers: numbers, things: mapOf(text),
  teams: (value) => eachOf(fields({ roof: only(whole), name: only(text), after: only(text) }))(record(value) ? Object.fromEntries(Object.entries(value).filter(([id]) => ownName(id))) : value), pairs: eachOf((pair) => (record(pair) && number(pair.asks) ? { ...pair, talk: number(pair.talk) ? pair.talk : 0, at: number(pair.at) ? pair.at : 0 } : undefined)),
  beds: (value) => (Array.isArray(value) ? value.map((bed) => (record(bed) && text(bed.colour) && text(bed.day) ? bed : null)) : undefined),
  guests: (value) => (record(value) ? { ...fields({ came: only(number), checked: only(number) })(value), here: each(fields({ id: only(text), at: only(text), since: only(number), seen: only(number) }), ['id', 'at'])(value.here) ?? [], met: eachOf(fields({ n: only(number), last: only(number), at: only(text), day: only(text) }), ['n', 'last', 'at', 'day'])(value.met) ?? {} } : undefined),
  visit: (value) => (record(value) && Array.isArray(value.lots) && number(value.asks) ? { ...fields({ guests: only(number), paper: only(text) })(value), lots: texts(value.lots) } : undefined),
  greet: only((value) => value === true || (record(value) && number(value.n) && number(value.places))), paper: only((value) => record(value) && text(value.to)),
  taken: (value) => (record(value) && number(value.at) && Array.isArray(value.notes) ? { ...value, notes: value.notes.filter((one) => Array.isArray(one) && /^r\d+$/.test(one[0]) && (!record(one[2]) || one[2].id === one[0])).map(([id, list, person]) => [id, notes(list) ?? [], ...(record(person) ? [fields(RESIDENT)(person)] : [])]) } : undefined),
  days: eachOf(fields({ works: eachOf(numbers), asks: numbers, cleared: only(number), taken: only(number), knocked: texts, built: texts, guests: texts, placed: only((one) => record(one) && text(one.what) && text(one.place)) })),
  mended: only((value) => record(value) && number(value.at)),
  // See stays.mjs.
  holds: listOf((one) => record(one) && text(one.place) && (one.by === 'none' ? one.id === null && !one.from : ['auto', 'hand'].includes(one.by) && text(one.id) && one.id) && maybe(isDay)(one.from) && maybe(isDay)(one.at)),
  stays: listOf((one) => record(one) && text(one.place) && text(one.id) && whole(one.days) && maybe(isDay)(one.till) && whole(one.told) && maybe(whole)(one.run) && maybe((back) => record(back) && isDay(back.from) && whole(back.days) && maybe(isDay)(back.to))(one.back)),
  dealt: only(isDay), asOf: only(isDay), ahead: only(isDay), behind: only(isDay), quiet: only(isDay),
});

// What has a wrong type is left out or begins anew, and all the rest stays. A newer version is not touched.
export function mend(data) {
  if (number(data?.version) && data.version > 2) throw new Error(`village version ${data.version}`);
  const village = VILLAGE(data) ?? {};
  const known = new Set();
  village.residents = (village.residents ?? []).filter(({ id }) => !known.has(id) && known.add(id)).map((one) => ({ ...one, notes: one.notes ?? [] }));
  village.seen ??= {};
  village.cleared ??= 0;
  const after = Math.max(0, ...village.residents.map(({ id }) => Number(id.slice(1)))) + 1;
  if (!(village.next >= after)) village.next = after;
  return village;
}

const steps = { 1: fromOne };

export function migrate(saved) {
  let data = structuredClone(saved);
  if (!number(data.version)) data.version = 1;
  while (data.version < 2 && Object.hasOwn(steps, data.version)) data = steps[data.version](data);
  checkVillage(data);
  return data;
}
