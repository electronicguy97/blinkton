// Who of those that rest sits outside, and where. Nothing of it is saved: it follows from what is true right now.
const OUT = 8; // no more than this at once
const SOON = 30 * 60000; // with a note on its sill a bot stays in for so long, and is easy to find

// Remembers who sits where, so nobody moves before its own state changes or the owner gives its place to another one.
export function createOutings() {
  let seats = new Map(); // bot id to { place, seat }
  // people: see village.people. places: [{ id, seats: how many, row }], where to sit first; the seats of one place, and
  // places with neighbouring numbers in one row, [row, number], are side by side. ties: see village.ties, the bots that
  // did work together sit side by side. first: bots that go before others. own: bot id to the place the village gave it. Out: the seats of all that are outside.
  return (people, places, hour, { ties = [], first = [], own = new Map(), time = Date.now() } = {}) => {
    const goes = ({ status, away, linked, note, since }) => status === 'rest' && !away && linked !== false && // a bot that is gone only waits until its notes are read
      (!note || !since || time - since >= SOON);
    const out = hour === 'night' ? [] : people.filter(goes); // at night everybody sleeps at home
    const may = new Map(out.map((bot) => [bot.id, bot]));
    const all = places.flatMap(({ id, seats: n, row }) => Array.from({ length: n }, (_, seat) => ({ place: id, seat, row })));
    const regular = new Map(people.filter(({ spot, away }) => spot && !away).map(({ id, spot }) => [spot, id])); // its place is kept for it
    const suits = (id, { place }) => (regular.has(place) ? regular.get(place) === id : !places.some((one) => one.id === may.get(id).spot));
    seats = new Map([...seats].filter(([id, seat]) => may.has(id) && all.some(({ place }) => place === seat.place) && suits(id, seat)));
    const free = (id) => all.filter((one) => suits(id, one) && ![...seats.values()].some(({ place, seat }) => place === one.place && seat === one.seat));
    const sit = (id, { place, seat }) => seats.set(id, { place, seat });
    const waits = (id) => may.has(id) && !seats.has(id) && seats.size < OUT;
    for (const [place, id] of regular) if (may.has(id) && !seats.has(id)) { // its place is empty for nobody else
      const [seat] = free(id).filter((one) => one.place === place); if (seat) sit(id, seat); }
    for (const [id, place] of own) if (waits(id)) { // no seat is kept for it, but it looks there first
      const seat = free(id).find((one) => one.place === place);
      if (seat) sit(id, seat);
    }

    const beside = (a, b) => (a.place === b.place ? a.seat !== b.seat : Boolean(a.row && b.row) && a.row[0] === b.row[0] && Math.abs(a.row[1] - b.row[1]) === 1);
    const taken = new Set();
    // Everybody gets a turn: in the order of the bots, beginning with another pair every day.
    const pairs = [...ties].sort((x, y) => `${x.a} ${x.b}`.localeCompare(`${y.a} ${y.b}`, 'en', { numeric: true }));
    const turn = Math.floor(time / 86400000) % (pairs.length || 1);
    for (const { a, b } of [...pairs.slice(turn), ...pairs.slice(0, turn)]) {
      if (!may.has(a) || !may.has(b) || taken.has(a) || taken.has(b)) continue;
      taken.add(a).add(b);
      if (waits(a) && waits(b) && seats.size + 2 <= OUT) {
        const two = free(a).flatMap((one) => free(b).filter((other) => beside(one, other)).map((other) => [one, other]))[0];
        if (two) { sit(a, two[0]); sit(b, two[1]); }
      } else if (waits(a) !== waits(b)) {
        const [comes, sits] = waits(a) ? [a, b] : [b, a];
        const there = all.find(({ place, seat }) => place === seats.get(sits)?.place && seat === seats.get(sits).seat);
        const seat = there && free(comes).find((one) => beside(one, there));
        if (seat) sit(comes, seat);
      }
    }
    // Then whoever comes first, and who began to rest last.
    const early = (id) => first.includes(id);
    for (const { id } of out.filter((bot) => waits(bot.id)).sort((x, y) => early(y.id) - early(x.id) || (y.since ?? 0) - (x.since ?? 0))) {
      const [seat] = free(id);
      if (seat && waits(id)) sit(id, seat);
    }
    return seats;
  };
}

// Which of the ties sit side by side right now: [[a, b]].
export function sideBySide(seats, places, ties) {
  const at = (id) => { const { place, seat } = seats.get(id) ?? {}; return place && { place, seat, row: places.find((one) => one.id === place)?.row }; };
  return ties.map(({ a, b }) => [a, b]).filter(([a, b]) => {
    const [one, other] = [at(a), at(b)];
    return one && other && (one.place === other.place || (Boolean(one.row && other.row) && one.row[0] === other.row[0] && Math.abs(one.row[1] - other.row[1]) === 1));
  });
}
