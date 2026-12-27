// The animals that drop by. Who comes follows from what stands where, from the sky and from everybody being at rest,
// never from how much was done, and nothing is drawn by lot. A guest that nobody has ever seen stays until somebody does.
//   data.guests = { here: [{ id, at: place, since, seen }], met: { id: { n: which guest it was, day, last, at, new, gift, left } }, came, checked }
//   new: its page was not opened yet. gift: it left something behind, left: and nobody has looked at that yet.
import { dayOf } from './rules.mjs';

const MOST = 2; // at once
const STAY = 2 * 60 * 60000; // after it was seen
const EVERY = 60 * 60000; // between two that come
const LOOKED = 10 * 60000; // so exactly it is kept when somebody looked last
export const FLOWER = { red: 'hedgehog', yellow: 'bee', sky: 'snail', pink: 'rabbit', white: 'mouse' };
const SKY = { day: 'lizard', dusk: 'deer', night: 'bat' };
const LOT = { squirrel: ['garden', 'tree', 'glasshouse'], crab: ['pond', 'umbrella'], beetle: ['market', 'clock', 'returns', 'gossip'] };
export const GUEST_IDS = [...Object.values(FLOWER), ...Object.values(SKY), 'sheep', ...Object.keys(LOT)];

// Everybody who would come now, the one with the best reason first: [{ id, at: [places it likes] }]
function willing({ things = {}, guests: { met } }, { open, resting, skies }) {
  const newest = Object.entries(things).reverse();
  const own = (id) => newest.filter(([, what]) => what === id).map(([place]) => place); // beside what it left itself
  const list = newest.filter(([, what]) => FLOWER[what]).map(([place, what]) => ({ id: FLOWER[what], at: [place] }));
  for (const lot of [...open].reverse()) list.push({ id: Object.keys(LOT).find((id) => LOT[id].includes(lot)), at: [lot] });
  // Where somebody always works it comes too, after the flowers and all skies.
  if (resting || [...Object.values(FLOWER), ...Object.values(SKY)].every((id) => met[id])) list.push({ id: 'sheep', at: [] });
  for (const sky of skies) list.push({ id: SKY[sky], at: [] });
  // Without bots there are no lots. Then those who like one come to the square, after everybody else was here.
  if (GUEST_IDS.every((id) => met[id] || LOT[id])) for (const id of Object.keys(LOT)) list.push({ id, at: [] });
  for (const [, what] of newest) if (GUEST_IDS.includes(what)) list.push({ id: what, at: [] });
  const all = new Map();
  for (const { id, at } of list) all.set(id, [...(all.get(id) ?? own(id)), ...at]);
  return [...all].map(([id, at]) => ({ id, at }));
}

// Lets guests go and come. now: { time, skies: the one now and those since the last look, open: lots in their order,
// resting: no bot works or waits }. Out: who came, [{ id, at }].
export function drop(data, now) {
  const { time } = now;
  const guests = data.guests ??= { here: [], met: {} };
  const { met } = guests;
  for (const guest of guests.here) if (guest.seen > time) guest.seen = time; // the clock was put back
  if (guests.came > time) guests.came = time;
  const leave = (guest) => {
    if (!met[guest.id].gift) Object.assign(met[guest.id], { gift: true, left: true });
    guests.here = guests.here.filter((other) => other !== guest);
  };
  for (const guest of guests.here.filter(({ seen }) => seen !== undefined && time - seen >= STAY)) leave(guest);
  const closed = guests.checked !== undefined && time - guests.checked >= EVERY;
  // Not every minute: each change is a save. Closed for a little less than an hour counts as an hour, then.
  if (guests.checked === undefined || Math.abs(time - guests.checked) >= LOOKED) guests.checked = time;
  const came = [];
  const isHere = (id) => guests.here.some((guest) => guest.id === id);
  const isCalled = ({ id }) => !met[id] && Object.values(FLOWER).includes(id); // a flower was put somewhere for it, and it was never here
  // It does not keep the owner waiting: one that was seen makes room for it.
  const full = guests.here.length === MOST && guests.here.filter(({ seen }) => seen !== undefined).sort((a, b) => a.seen - b.seen)[0];
  if (full && willing(data, now).some(isCalled)) leave(full);
  while (guests.here.length < MOST) {
    const may = willing(data, now).filter(({ id }) => !isHere(id));
    const next = may.find(({ id }) => !met[id]) ?? may.sort((a, b) => met[a.id].last - met[b.id].last)[0];
    if (!next) break;
    if (!isCalled(next) && !closed && guests.came !== undefined && time - guests.came < EVERY) break;
    const { id } = next;
    const at = next.at.find((place) => !guests.here.some((guest) => guest.at === place)) ?? 'square';
    guests.here.push({ id, at, since: time, ...(met[id] && { seen: time }) }); // one that was here before goes on by itself
    met[id] = { ...(met[id] ?? { n: Object.keys(met).length + 1, day: dayOf(time), new: true }), last: time, at };
    guests.came = time;
    came.push({ id, at });
  }
  return came;
}
