// What the owner puts somewhere: flowers from the three plots on the square, and what guests left behind.
// A place holds one thing: a lot by its id, 'sill:<bot>' for a flower in a window, 'home:<bot>' or 'team:<team>' in front
// of a house, and 'empty' in front of the empty house while no bot lives here. things: { place: colour or guest }, the
// newest last. flowers: { colour: how many were picked and stand nowhere }.
import { COLOURS } from './art/flowers.mjs';

export const PLOTS = 3;
const BLOOMS = 2; // so many times the date changes until a flower opens
const apart = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export const isFlower = (what) => COLOURS.includes(what);

// The plots: null for an empty one, or { colour, left: days until it is open }.
export const plotsOf = ({ beds = [] }, day) => Array.from({ length: PLOTS }, (_, i) => {
  const bed = beds[i];
  return bed ? { colour: bed.colour, left: bed.open ? 0 : Math.max(1, Math.min(BLOOMS, BLOOMS - apart(bed.day, day))) } : null;
});

export function plant(data, i, colour, day) {
  data.beds = Array.from({ length: PLOTS }, (_, n) => data.beds?.[n] ?? null);
  data.beds[i] ??= { colour, day };
}
// On a new day. An open flower stays open, also when the clock is put back.
export function bloom({ beds = [] }, day) {
  for (const bed of beds) if (bed && apart(bed.day, day) >= BLOOMS) bed.open = true;
}

// A flower goes back to those in hand. What a guest left is in the album anyway.
export function take(data, place) {
  const what = data.things?.[place];
  if (!what) return;
  if (isFlower(what)) data.flowers = { ...data.flowers, [what]: (data.flowers?.[what] ?? 0) + 1 };
  delete data.things[place];
}

// from: the plot a flower is picked from, or nothing for one in hand. Out: whether it was there to be put.
export function put(data, what, place, from) {
  if (isFlower(what)) {
    if (from === undefined ? !data.flowers?.[what] : data.beds?.[from]?.colour !== what || !data.beds[from].open) return false;
    if (from === undefined) data.flowers[what] -= 1; else data.beds[from] = null;
  } else for (const [other, thing] of Object.entries(data.things ?? {})) if (thing === what) delete data.things[other];
  take(data, place);
  data.things = { ...data.things, [place]: what };
  return true;
}
