// A panel can be open in several places, and all of them save one village. Each keeps what it changed a while longer than its
// save takes. When another one saved meanwhile it takes over that village and makes the changes there that are missing.
// A head tells which ones it goes on from (see store.mjs), so it is known what is missing: also what was saved, but written
// over at the same moment.
const CHANGES = ['tick', 'agent', 'roster', 'letters', 'place', 'call', 'dress', 'away', 'join', 'rename', 'undo', 'moveSeen', 'remake', 'gone', 'clear', 'collect', 'giveBack', 'dogGivesBack',
  'greeted', 'boardSeen', 'choose', 'plant', 'put', 'take', 'regular', 'drop', 'guestSeen', 'guestMet', 'paperRead'];
const OVER = ['tick', 'roster', 'letters', 'place', 'collect', 'drop']; // told again and again: the last one of the same is enough
const HOMES = ['agent', 'roster', 'place']; // about a home that is made when it is not there
const MOST = 5000; // when nothing can be saved for a long time, the oldest changes are not kept for another village
const SAVES = 10; // so many saves of this panel, and no longer than this, a saved change is kept
const LONGEST = 2 * 60000;

const homeOf = ([one]) => one?.home ?? one;
// The same with other ids of residents and teams: two panels may give one number to two new ones.
function renamed(value, name) {
  if (typeof value === 'string') return value.replace(/^((?:sill:|home:|team:)?)([rt]\d+)$/, (_, kind, id) => kind + name(id));
  if (Array.isArray(value)) return value.map((one) => renamed(one, name));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, key === 'name' || key === 'nick' ? one : renamed(one, name)]));
  return value;
}

export function logged(village) {
  let next = 0;
  let saves = 0;
  let changes = []; // [{ n, name, args, same, known: its home was there before, heads: those that hold it, kept: [save, time] }]
  const has = (home) => village.data.residents.some((resident) => resident.home === home);
  function note(name, args) {
    const { notes: _, ...person } = (name === 'agent' && args[0].state === 'done' && village.data.residents.find(({ home }) => home === args[0].home)) || {};
    const same = OVER.includes(name) ? JSON.stringify(name === 'letters' ? [name] : [name, name === 'roster' ? args.slice(0, 2) : args]) : null;
    let known = !HOMES.includes(name) || has(homeOf(args));
    if (same) changes = changes.filter((other) => { if (other.same === same && !other.kept) known &&= other.known; return other.same !== same; });
    changes.push({ n: next, name, args: structuredClone(args), same, known, person: person.id ? structuredClone(person) : null, heads: new Set() }); // the notes that were read change when they are put away
    next += 1;
    if (changes.length > MOST) changes.shift();
  }
  const all = Object.fromEntries(CHANGES.map((name) => [name, (...args) => {
    note(name, args);
    const change = changes.at(-1);
    const result = village[name](...args);
    if (name === 'join' && args[1] === 'new') change.made = result;
    return result;
  }]));
  return {
    ...village,
    ...all,
    dogGivesBack: (list = village.data.taken?.notes ?? []) => all.dogGivesBack(list),
    // A list of homes is only true at its moment, so what is kept is who left.
    only(homes) {
      const left = village.only(homes);
      for (const home of left) note('gone', [home]);
      return left;
    },
    mark: () => next,
    // The changes before a mark are in this head, if it was written: the reply may be lost.
    wrote(mark, head) { for (const change of changes) if (change.n < mark) change.heads.add(head); },
    // They are saved.
    kept(mark) {
      saves += 1;
      const time = performance.now();
      for (const change of changes) if (change.n < mark) change.kept ??= [saves, time];
      changes = changes.filter(({ kept }) => !kept || (saves - kept[0] < SAVES && time - kept[1] < LONGEST));
    },
    // theirs: the village another panel saved. heads: that one and those it goes on from.
    adopt(theirs, heads) {
      const homes = new Map(village.data.residents.map(({ id, home }) => [id, home]));
      village.adopt(theirs);
      const missing = changes.filter((change) => !heads.some((head) => change.heads.has(head)));
      const teams = new Map(); // team made here to the one it is there
      const name = (id) => teams.get(id) ?? (homes.get(id) && village.data.residents.find(({ home }) => home === homes.get(id))?.id) ?? id;
      const recalled = new Set();
      village.repeat(() => {
        for (const change of missing) {
          delete change.kept;
          const removed = change.known && HOMES.includes(change.name) && !has(homeOf(change.args)) && !recalled.has(homeOf(change.args));
          if (removed && !change.person) continue;
          if (removed) { // only its notes come back, until they are read
            village.recall(change.person);
            recalled.add(change.person.home);
          }
          const args = ['call', 'rename'].includes(change.name) ? [name(change.args[0]), change.args[1]] : renamed(change.args, name); // a name may look like a number
          try {
            const result = village[change.name](...args);
            if (change.made) teams.set(change.made, result);
          } catch { /* about somebody who is not there any more */ }
        }
        for (const home of recalled) if (has(home)) village.gone(home);
      });
    },
  };
}
