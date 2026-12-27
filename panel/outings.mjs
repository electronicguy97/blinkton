// Who of those that rest sits outside, and where. Nothing of it is saved: it follows from what is true right now.
const OUT = 8; // no more than this at once
const SOON = 30 * 60000; // with a note on its sill a bot stays in for so long, and is easy to find

// Remembers who sits where, so nobody moves before its own state changes.
export function createOutings() {
  let seats = new Map(); // bot id to { place, seat }
  // people: see village.people. places: [{ id, seats: how many }], where to sit first. Out: the seats of all that are outside.
  return (people, places, hour, time = Date.now()) => {
    const goes = ({ status, away, note, since }) => status === 'rest' && !away && (!note || !since || time - since >= SOON);
    const out = hour === 'night' ? [] : people.filter(goes); // at night everybody sleeps at home
    const may = new Set(out.map(({ id }) => id));
    const there = new Set(places.map(({ id }) => id));
    seats = new Map([...seats].filter(([id, { place }]) => may.has(id) && there.has(place)));
    const taken = new Set([...seats.values()].map(({ place, seat }) => `${place} ${seat}`));
    const free = places.flatMap(({ id, seats: n }) => Array.from({ length: n }, (_, seat) => ({ place: id, seat }))).filter(({ place, seat }) => !taken.has(`${place} ${seat}`));
    // Who began to rest last goes first.
    for (const { id } of out.filter((bot) => !seats.has(bot.id)).sort((a, b) => (b.since ?? 0) - (a.since ?? 0))) {
      if (seats.size >= OUT || !free.length) break;
      seats.set(id, free.shift());
    }
    return seats;
  };
}
