// Which bot is the regular of which place, and for how many days. Plain data in and out.
//   data.holds = [{ place, id, by, from, at }]    the regular now. by: 'auto', 'hand' or 'none' (id null: the owner wants nobody).
//                                                 from: the first day that counts for it, null while it is moved out
//                                                 at: the day the owner chose it
//   data.stays = [{ place, id, days, till, run, told, back }]  one for every bot that ever was one there. days: those that are over, up to the day till.
//                                                 run: how many of them were the last in a row
//                                                 told: the stage that was seen on the board. back: { from, days, to }, what
//                                                 it was before the clock went back, for when that day comes again: from: since
//                                                 when it was there, days: those before, to: the last one that was seen, or none
//   data.dealt, data.asOf = 'YYYY-MM-DD'          when the village gave a place to a bot last, and when anybody looked last
//   data.ahead                                    the last day that was seen before the clock went back, until it comes again
//   data.behind                                   the day it went back to
//   resident.spot                                 as in 0.2, only for 'hand': its seat is kept free
// The days are never added up, only worked out from the dates, so nothing is counted twice when it is told again or the clock was wrong.
// Lists and not maps, because renamed() of log.mjs changes ids in values only. place 'empty': a guest beside the empty house.
export const AT = [1, 4, 10, 18, 28]; // on which day each part of a post stands
export const EMPTY = 'empty';

export const stageOf = (days) => AT.filter((day) => days >= day).length;
const apart = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const after = (day) => new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
export const holdOf = (data, place) => (data.holds ?? []).find((one) => one.place === place);
export const stayOf = (data, place, id) => (data.stays ?? []).find((one) => one.place === place && one.id === id);
const living = ({ away, left }) => !away && !left;
// The house is empty only when no window is there, and one that left keeps its window until its notes are read.
const lives = (data, { place, id }) => (place === EMPTY ? data.residents.every(({ away }) => away) : data.residents.some((one) => one.id === id && living(one)));
const counted = ({ from }, day) => (from ? Math.max(0, apart(from, day) + 1) : 0);
export function daysOf(data, place, id, day) {
  const hold = holdOf(data, place);
  return (stayOf(data, place, id)?.days ?? 0) + (hold?.id === id ? counted(hold, day) : 0);
}

// Its days so far are over. day: the last one that counts.
function pause(data, hold, day) {
  const stay = stayOf(data, hold.place, hold.id);
  const n = counted(hold, day);
  if (n) {
    if (data.ahead > day) stay.back ??= { from: hold.from, days: stay.days, to: data.ahead };
    Object.assign(stay, { till: day, days: stay.days + n, run: n });
  } else keepBack(data, stay, hold.from, day);
  hold.from = null;
}
// When day is before what was counted, the clock was ahead then, or it is behind now. Nobody can tell yet, so what it was is
// kept until that day comes, see settle.
function keepBack(data, stay, from, day) {
  const { till, days } = stay;
  if (from > day && !(till && from === after(till))) stay.back ??= { from, days, to: data.ahead > from ? data.ahead : from };
  else if (till > day) stay.back ??= { from: till, days: Math.max(0, days - 1), to: till };
  else if (data.ahead > day) stay.back ??= { from: data.ahead, days };
}
function resume(data, hold, day) {
  const stay = stayOf(data, hold.place, hold.id);
  const { till, days, run = days } = stay;
  if (till === day) { hold.from = after(day); return; } // back on the same day: it was counted
  keepBack(data, stay, hold.from, day);
  delete stay.run;
  if (till > day) Object.assign(stay, { days: days - Math.min(run, days, apart(day, till) + 1), till: null }); // of its last days there, those that did not come yet
  hold.from = day;
}
// The day before the clock went back is here again. When it came day by day the clock was ahead then, and what is counted
// since is right. When it is here at once, the clock was behind: what was then goes on, and never less than was seen since.
// After it was closed for days both look the same. seen: the last look.
function settle(data, stay, day, seen) {
  const { back } = stay;
  if (!back || day < (back.to ?? back.from)) return;
  if (seen > data.behind && apart(seen, day) <= 1) { delete stay.back; return; }
  const hold = data.holds.find(({ place, id, from }) => from && place === stay.place && id === stay.id);
  const days = Math.max(stay.days + (hold ? counted(hold, seen) : 0), back.days + (hold ? apart(back.from, day) + 1 : back.to ? apart(back.from, back.to) + 1 : 0));
  delete stay.back;
  delete stay.run;
  if (hold) { Object.assign(stay, { days: days - 1, till: null }); hold.from = day; } else Object.assign(stay, { days, till: back.to ?? stay.till });
}
function drop(data, hold, day) {
  if (hold.id) pause(data, hold, day);
  data.holds = data.holds.filter((one) => one !== hold);
}
function keepStay(data, { place, id }) {
  if (id && !stayOf(data, place, id)) data.stays = [...(data.stays ?? []), { place, id, days: 0, till: null, told: 0 }];
}
// seen: the last look, for one that began after a choice that is only told now.
function begin(data, place, id, by, day, seen = day) {
  for (const hold of (data.holds ?? []).filter((one) => one.place === place || (id && one.id === id))) drop(data, hold, hold.from > day ? seen : day);
  const hold = { place, id, by, from: null, ...(by !== 'auto' && { at: day }) };
  data.holds = [...(data.holds ?? []), hold];
  keepStay(data, hold);
  if (id && lives(data, hold)) resume(data, hold, day);
}

// On every look, and first. day: today by the owner's clock. open: the places that stand, in the order they were built.
export function agree(data, day, open) {
  const { residents } = data;
  const known = new Set(residents.filter(({ left }) => !left).map(({ id }) => id));
  residents.forEach((one, i) => { if (one.left || (one.spot && residents.slice(i + 1).some(({ spot }) => spot === one.spot))) delete one.spot; }); // it is gone, and only its notes wait
  data.holds = (data.holds ?? []).filter(({ place, id }, i, all) => (place === EMPTY || (open.includes(place) && (!id || known.has(id))))
    && !all.slice(0, i).some((other) => other.place === place || (id && other.id === id)));
  data.stays = (data.stays ?? []).filter(({ place, id }) => place === EMPTY || known.has(id));
  for (const hold of data.holds) keepStay(data, hold);
  if (data.asOf > day) Object.assign(data, { ahead: data.ahead > data.asOf ? data.ahead : data.asOf, behind: day });
  for (const stay of data.stays) settle(data, stay, day, data.asOf ?? day);
  if (data.ahead <= day) { delete data.ahead; delete data.behind; }
  for (const hold of data.holds) if (hold.at > day) hold.at = day;
  const seen = data.asOf && data.asOf < day ? data.asOf : day; // what changed since then changed in 0.2, nobody knows when
  // 0.2 knows only spot. Whoever used it meanwhile changed that, so it is right about what was chosen by hand.
  for (const hold of data.holds.filter(({ place, id, by }) => by === 'hand' && !residents.some((one) => one.id === id && one.spot === place))) drop(data, hold, seen);
  for (const { spot, id } of residents) if (spot && open.includes(spot)) {
    const hold = holdOf(data, spot);
    if (hold?.id === id) { hold.by = 'hand'; continue; }
    for (const old of data.holds.filter((one) => one.place === spot || one.id === id)) drop(data, old, seen);
    begin(data, spot, id, 'hand', day);
  }
  for (const hold of data.holds) if (hold.id) {
    if (!lives(data, hold)) { if (hold.from) pause(data, hold, seen); } else if (!hold.from || hold.from > day) resume(data, hold, day);
  }
  data.asOf = day;
}

// Then this. One place a day, and only when the whole list of homes was read. gifts: the guests that left something, the one that came first ahead.
export function deal(data, day, open, gifts = []) {
  if (!holdOf(data, EMPTY) && gifts.length && lives(data, { place: EMPTY })) begin(data, EMPTY, gifts[0], 'auto', day);
  if (data.dealt === day) return; // a later one came from a clock that was wrong, or is wrong now
  // A regular that moved out loses the place the village gave it, on the day after.
  for (const hold of data.holds.filter(({ place, id, by, from }) => place !== EMPTY && by === 'auto' && !from && !(stayOf(data, place, id).till >= day))) drop(data, hold, day);
  const place = open.find((one) => !holdOf(data, one));
  const next = data.residents.filter((one) => living(one) && !data.holds.some(({ id }) => id === one.id)).sort((a, b) => a.id.slice(1) - b.id.slice(1))[0];
  if (!place || !next) return;
  begin(data, place, next.id, 'auto', day);
  data.dealt = day;
}

// The owner chooses: { id, home }, 'auto' or 'none'. home: where that bot lives, for another panel may have given its number to another one.
// Out: false when nothing was changed, because the bot or the place is not there in the village of another panel, or the owner
// chose something else there since: this one was told late.
export function choose(data, place, what, day, open) {
  const bot = data.residents.find((one) => one.id === what.id && (one.home ?? null) === (what.home ?? null) && living(one));
  if (!open.includes(place) || (what.id && !bot) || (data.holds ?? []).some((one) => one.at > day && (one.place === place || (bot && one.id === bot.id)))) return false;
  for (const one of data.residents) if (one.spot === place) delete one.spot;
  const hold = holdOf(data, place);
  if (what === 'auto') {
    if (hold?.by === 'none' || (hold && !hold.from)) drop(data, hold, day); else if (hold) Object.assign(hold, { by: 'auto', at: day });
    return true;
  }
  if (what === 'none') { begin(data, place, null, 'none', day); return true; }
  bot.spot = place;
  if (hold?.id === bot.id) Object.assign(hold, { by: 'hand', at: day }); else begin(data, place, bot.id, 'hand', day, data.asOf > day ? data.asOf : day);
  return true;
}

// What is new for the board: [{ place, id, stage }], and what was seen there, nothing newer.
export const news = (data, day) => (data.holds ?? []).filter(({ from }) => from).map(({ place, id }) => ({ place, id, stage: stageOf(daysOf(data, place, id, day)) })).filter(({ place, id, stage }) => stage > stayOf(data, place, id).told);
export function seen(data, list) {
  for (const { place, id, stage } of list) {
    const stay = stayOf(data, place, id);
    if (stay) stay.told = Math.max(stay.told, stage);
  }
}
