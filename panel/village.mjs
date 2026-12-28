// The people of the village and what they are doing. No drawing, no storage, no Orca: plain data in, plain data out.
// A source of statuses (see sources/) calls agent, roster, place and gone, and letters if it knows what bots send each other.
// This finds out what is new and tells every new thing once as a fact. What the town makes of it is in rules.mjs.
// Whatever only answers a question changes nothing in data, so a page may ask as often as it likes.
import { CHOICES, pickAmong, traits } from './art/pick.mjs';
import { isFlower, plant, plotsOf, put, take } from './garden.mjs';
import { drop, FLOWER, GUEST_IDS } from './guests.mjs';
import { choicesOf, choose, dayOf, finished, fortnight, happen, lotsOf, orderOf, paperOf, shownOf } from './rules.mjs';
import { agree, AT, choose as appoint, daysOf, deal, EMPTY, news as risen, seen as postsSeen, stageOf } from './stays.mjs';
import { groupsOf, pairOf } from './teams.mjs';
import { t } from './words.mjs';

const NEEDED = ['colour', 'second', 'head', 'eyeColour', 'wall', 'lamp', 'role']; // nobody can be drawn without these
const FRESH = 60000; // an agent first met when done has only just finished if it ended within this
const SLACK = 2000; // the clocks of a list and of an event differ a little
const STRETCH = 60 * 60000; // works that end within this of the first share a note
const ON_ITS_WAY = 20000; // a letter is shown moving for this long
const GIVEN_UP = 3 * 60 * 60000; // a question without an answer for this long is no longer waited for
const SETTLE = 24 * 60 * 60000; // a bot changes from one team to another only when it belongs there for this long
const REMEMBER = 500; // agents whose last finished work is remembered
const SILL = 20; // with more notes than this the oldest ones share one
const OLD = 48 * 60 * 60000; // after so long the dog takes a note along
const MISSED = 200; // so many messages are kept in mind whose bots are not known yet: Orca lists no more

const spoiled = (outcome) => outcome === 'failed' || outcome === 'stopped';
// Every work has a mark, the same in all panels, and a note tells which it is about: works = [[mark, at, pane]], the last ones
// of many. So a note can be put away or given back where another panel made it out of other works.
const WORKS = 40;
const PUT = 400; // works that were put away and counted are kept in mind, so none counts twice: mark, or mark? when nobody knew how it ended
function markOf(...words) {
  let sum = 2166136261;
  for (const char of words.join(' ')) sum = Math.imul(sum ^ char.codePointAt(0), 16777619);
  return (sum >>> 0).toString(36);
}
const marksOf = ({ works }) => (works ?? []).map(([mark]) => mark);
// A note about the works that are not among these marks, or null when none is left.
function without(note, marks) {
  if (!isWhole(note)) { // of so many only the last ones are known
    const works = (note.works ?? []).filter(([mark]) => !marks.has(mark));
    const gone = (note.works ?? []).length - works.length;
    return gone ? { ...note, at: works.at(-1)?.[1] ?? note.at, count: note.count - gone, works } : note;
  }
  const works = note.works.filter(([mark]) => !marks.has(mark));
  if (works.length === note.works.length) return note;
  if (!works.length) return null;
  const { from, count, pane: _, mixed, works: __, ...rest } = note;
  const [, at, pane] = works.at(-1);
  return { ...rest, at, ...chatOf(note.outcome, works, pane), ...(mixed && !spoiled(note.outcome) && { mixed }), ...(works.length > 1 && { from: works[0][1], count: works.length }), works };
}
// The chat a note opens. What failed belongs to one only when all of its works do, otherwise to nobody's.
function chatOf(outcome, works, last) {
  const panes = new Set(works.map(([, , pane]) => pane));
  if (!spoiled(outcome) || panes.size < 2) return last ? { pane: last } : {};
  return { mixed: true };
}
const isWhole = ({ works, count }) => works?.length === (count ?? 1);
const isSame = (a, b) => (isWhole(a) && isWhole(b) ? marksOf(a).some((mark) => marksOf(b).includes(mark)) : a.n === b.n && a.outcome === b.outcome && (a.from ?? a.at) === (b.from ?? b.at));
const both = (...lists) => [...new Set(lists.flatMap((list) => list ?? []))];

export const emptyVillage = () => ({ version: 2, next: 1, residents: [], seen: {}, cleared: 0 });

export function createVillage(data = emptyVillage()) {
  const now = new Map(); // agent key to { home, state }: what runs at this moment, never saved
  const heard = new Set(); // homes that said what runs in them, never saved
  let again = false; // whether changes are made once more in the village of another panel
  let asked = []; // what bots asked each other lately, never saved: [{ id, from, to, kind, at, answered }]
  const isPut = (mark) => Boolean(data.put?.includes(mark) || data.put?.includes(`${mark}?`));
  const at = (home) => data.residents.find((resident) => resident.home === home);
  const who = (id) => data.residents.find((resident) => resident.id === id);
  const looksBeside = (resident) => data.residents.filter((other) => other !== resident).map(({ look }) => look);

  // The first look of a bot. what: { traits: what its guide says, if somebody read it, kind: which agent it is, if it is no bot }
  const firstLook = (name, { traits: said, kind } = {}, others) => pickAmong(kind ? `${name} ${kind}` : name, said ?? traits(name), others);
  function moveIn(home, name = null, what = {}) {
    const id = `r${data.next}`;
    data.next += 1;
    const resident = { id, home, name, look: firstLook(name ?? id, what, looksBeside()), notes: [], came: dayOf(Date.now()) };
    data.residents.push(resident);
    tidy(); // the empty house is gone
    return resident;
  }

  // The team of a bot: chosen by hand ('none': on its own), or else the one that came from its talk.
  const teamOf = ({ team, auto }) => (team === 'none' ? null : team ?? auto ?? null);
  const membersOf = (team) => data.residents.filter((resident) => teamOf(resident) === team);
  // A team as it is kept. roof: its place in the village and its colours, the same as long as it exists.
  function keepTeam(team) {
    const kept = (data.teams ??= {})[team] ??= {};
    if (kept.roof === undefined) {
      const taken = Object.values(data.teams).map(({ roof }) => roof);
      kept.roof = 0;
      while (taken.includes(kept.roof)) kept.roof += 1;
    }
    return kept;
  }
  function newTeam() {
    let n = 1;
    while (data.teams?.[`t${n}`]) n += 1;
    keepTeam(`t${n}`);
    return `t${n}`;
  }

  // Follows the talk. Who had no team gets one at once. Who has one stays until the talk says otherwise for a day.
  function gather(time) {
    const before = new Set(data.residents.map(({ auto }) => auto));
    const taken = new Set();
    const wanted = new Map();
    const groups = groupsOf(data.pairs, data.residents.map(({ id }) => id), time).sort((a, b) => b.length - a.length);
    for (const group of groups) {
      const count = new Map(); // the group keeps the team most of it had
      for (const id of group) {
        const { auto } = who(id);
        if (auto && !taken.has(auto)) count.set(auto, (count.get(auto) ?? 0) + 1);
      }
      const team = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? newTeam();
      taken.add(team);
      for (const id of group) wanted.set(id, team);
    }
    for (const resident of data.residents) {
      const team = wanted.get(resident.id) ?? null;
      const now = resident.auto ?? null;
      if (team === now) delete resident.leaning;
      else if (!now || (resident.leaning?.team === team && time - resident.leaning.at >= SETTLE)) {
        resident.auto = team;
        delete resident.leaning;
        // Told once in the village. A team that has only just begun is no news.
        if (before.has(team) && team) data.moves = [resident.id, ...(data.moves ?? []).filter((id) => id !== resident.id)];
      } else if (resident.leaning?.team !== team) resident.leaning = { team, at: time };
    }
    for (const [team, { name }] of Object.entries(data.teams ?? {})) if (!name && !data.residents.some((one) => one.auto === team || one.team === team)) delete data.teams[team];
  }

  const shown = ({ nick, name }) => nick ?? name ?? t.newBot;
  const talkWith = (id, other) => data.pairs?.[pairOf(id, other)];
  // A team is called after whoever talks most in it, and keeps that name while that bot stays.
  function namesake(team) {
    const members = membersOf(team);
    const { after } = data.teams?.[team] ?? {};
    if (!members.length || members.some(({ id }) => id === after)) return after;
    const talk = ({ id }) => members.reduce((sum, other) => sum + (talkWith(id, other.id)?.asks ?? 0), 0);
    return members.reduce((a, b) => (talk(b) > talk(a) ? b : a)).id;
  }
  const nameOfTeam = (team) => data.teams?.[team]?.name ?? t.crew(shown(who(namesake(team)) ?? {}));
  // Puts down which teams there are and after whom they are called, whenever somebody came, went or moved.
  function settle() {
    for (const team of new Set(data.residents.map(teamOf).filter(Boolean))) {
      const kept = keepTeam(team);
      const after = namesake(team);
      if (after && after !== kept.after) kept.after = after;
    }
    tidy();
  }
  // A house that is gone gives back what stood there, and a guest beside it goes over to the square.
  function tidy() {
    const there = (place) => {
      const [kind, id] = place.split(':');
      const lives = (one) => Boolean(one) && !one.away;
      if (kind === 'sill') return lives(who(id));
      if (kind === 'home') return lives(who(id)) && !teamOf(who(id));
      if (kind === 'team') return membersOf(id).some(lives);
      return kind !== 'empty' || data.residents.every(({ away }) => away);
    };
    for (const place of Object.keys(data.things ?? {})) if (!there(place)) take(data, place);
    for (const guest of data.guests?.here ?? []) if (!there(guest.at)) guest.at = 'square';
  }

  // Whom a bot talks to most in the team it got from its talk, or null.
  function whyThere(resident) {
    if (!resident.auto) return null;
    const asks = ({ id }) => talkWith(resident.id, id)?.asks ?? 0;
    const [most] = membersOf(resident.auto).filter((other) => other !== resident && asks(other)).sort((a, b) => asks(b) - asks(a));
    return most ? { name: shown(most), asks: asks(most) } : null;
  }

  // One home can hold several agents: one that waits is enough to knock, one that works is enough for a light.
  // since: when the first of those began, null when not told. pane: where that one is, to open its chat.
  // At rest since is when the last one ended.
  function doing(home) {
    const here = [...now.values()].filter((agent) => agent.home === home);
    const status = ['wait', 'work'].find((one) => here.some(({ state }) => state === one)) ?? 'rest';
    const [first] = here.filter(({ state }) => state === status).sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity));
    const rested = status === 'rest' ? Math.max(...here.map((agent) => agent.since ?? 0), 0) || null : null;
    return { status, since: first?.since ?? rested, pane: first?.pane ?? null };
  }

  // A bot can end a hundred works in a day. Those that end alike within an hour are one note.
  // A note is never changed, only replaced: the owner may be reading it. n: its number, the same as long as it is there.
  function write(resident, outcome, reported, pane, mark, time) {
    const { notes } = resident;
    const work = [mark, reported, ...(pane ? [pane] : [])];
    const got = time - reported > STRETCH && { got: time }; // it ended while nobody looked: the dog waits from now on
    const last = notes.at(-1);
    const from = last?.from ?? last?.at;
    let written;
    if (last?.outcome === outcome && !last.counted && (!spoiled(outcome) || (last.pane ?? null) === (pane ?? null)) && // what failed is looked at chat by chat
      reported >= from && reported - from < STRETCH) {
      const later = reported >= last.at ? { at: reported, ...(pane && { pane }) } : {}; // the chat is the one that ended last
      written = { ...last, ...got, from, count: (last.count ?? 1) + 1, ...later, works: [...(last.works ?? []), work].slice(-WORKS) };
      notes[notes.length - 1] = written;
    } else {
      written = numbered({ outcome, at: reported, ...(pane && { pane }), ...got, works: [work] });
      notes.push(written);
      notes.sort((a, b) => a.at - b.at); // one can be told late
    }
    if (resident.helped && !spoiled(outcome)) {
      share(resident, written, resident.helped);
      delete resident.helped;
    }
    while (notes.length > SILL) crowd(resident);
  }

  function numbered(note) {
    data.note = (data.note ?? 0) + 1;
    return { n: data.note, ...note };
  }
  // Two of the oldest notes that ended alike become one, so nothing is forgotten and the sill has an end. It is a new one:
  // whoever is reading the two has not read this.
  function crowd({ notes }) {
    const alike = ({ outcome, counted }) => `${outcome} ${counted}`; // see giveBack
    const kind = [...new Set(notes.map(alike))].map((one) => notes.filter((note) => alike(note) === one)).filter(({ length }) => length > 2).sort(([, a], [, b]) => a.at - b.at)[0];
    const [a, b] = kind;
    const { with: _, n, pane, ...rest } = b;
    const helped = both(a.with, b.with);
    const same = pane && pane === a.pane ? { pane } : (a.pane || pane || a.mixed) && { mixed: true }; // of two chats: none
    const works = [...(a.works ?? []), ...(b.works ?? [])].slice(-WORKS);
    notes[notes.indexOf(b)] = numbered({ ...rest, ...((a.got || b.got) && { got: Math.max(a.got ?? 0, b.got ?? 0) }), ...same, from: a.from ?? a.at, count: (a.count ?? 1) + (b.count ?? 1), works, ...(helped.length && { with: helped }) });
    notes.splice(notes.indexOf(a), 1);
  }

  // Writes on a note for whom its work was.
  function share({ notes }, note, ids) {
    notes[notes.indexOf(note)] = { ...note, with: both(note.with, ids) };
  }

  // A bot answered another one. The note about that work may be there already, or come when the bot is done.
  function answered(resident, id, sent) {
    const last = resident.notes.at(-1);
    if (last && last.at >= sent && !spoiled(last.outcome)) share(resident, last, [id]);
    else resident.helped = both(resident.helped, [id]);
  }

  // In data.seen, beside that: began: when the work it is at began, or the last one, open: one began before that and nobody told its end.
  // What is known of the last work of an agent that ended, or null: { since: when, mark, vague: only when that was heard,
  // began: when it began, listed: a list told it first and there is no note, unknown: nobody told how it ended }.
  function endOf(before, key, blank) {
    if (!before) return null;
    const { since, mark, vague, listed, unknown, began } = before;
    if (since !== undefined) return { since, mark: mark ?? markOf(key, since), vague, listed, unknown, ...(before.done && { began }) };
    if (!before.done) return null;
    // A village of 0.1 kept no more than the time, and its notes have marks of their own.
    const own = blank.flatMap(({ works }) => works).find(([, time]) => time === before.at)?.[0];
    return { since: before.at, mark: own ?? markOf(key, before.at), unknown: Boolean(own) };
  }
  // Whether what is told now is about that work. since: null when no time is told.
  function isAbout(end, since, reported) {
    if (!end) return false;
    if (since == null) return reported - end.since < FRESH && reported >= end.since - SLACK;
    if (since < end.began) return false;
    if (end.vague) return since <= end.since + SLACK && end.since - since < FRESH; // it had ended when it was heard of
    return Math.abs(since - end.since) <= SLACK;
  }

  // One finished work counts once, however often it is reported and even when the village was closed meanwhile.
  // since: when the agent entered this state, null when not told. at: when that was reported.
  function finish({ home, key, state, since, at: reported, outcome = null, pane }, listed, time) {
    const before = data.seen[key];
    const { notes } = at(home);
    const blank = notes.filter((note) => !note.outcome);
    const end = endOf(before, key, blank);
    const keep = (seen, { since, mark, vague, listed, unknown } = {}) => {
      data.seen[key] = { ...seen, at: Math.max(reported, before?.at ?? 0), ...(since != null && { since, ...(mark !== markOf(key, since) && { mark }), ...(vague && { vague }), ...(listed && { listed }), ...(unknown && { unknown }) }) };
      const keys = Object.keys(data.seen);
      if (keys.length > REMEMBER) delete data.seen[keys.reduce((a, b) => (data.seen[a].at <= data.seen[b].at ? a : b))];
    };
    if (state !== 'done') {
      if (!(again && before?.at > reported)) keep({ done: false, ...(since != null && { began: since }), ...((before?.open || (before && !before.done && since !== before.began)) && { open: true }) }, end ?? {});
      return;
    }
    const isLate = Boolean(before) && !before.done && since != null && since < before.began; // the next work of the agent began already
    const isSame = (before?.done || isLate) && isAbout(end, since, reported); // otherwise it is the work the agent is at
    const mark = isSame ? end.mark : markOf(key, since ?? (listed && before ? `after ${before.at}` : reported));
    const run = { done: isLate ? before.done : true, ...(before?.began !== undefined && { began: before.began }), ...(before?.open && { open: true }) };
    const told = { since: isSame && (since == null || !end.vague) ? end.since : since ?? reported, mark, vague: since == null && (!isSame || end.vague) };

    // A list told that it ended, and now it is known how.
    if (outcome && outcome !== 'superseded') {
      const unsure = blank.find((note) => marksOf(note).includes(mark)) ??
        (isSame && end.unknown && blank.find((note) => !isWhole(note) && note.from <= end.since && end.since <= note.at)); // one of so many that its mark is gone
      const unread = data.put?.includes(`${mark}?`);
      if (unsure || unread) {
        const when = unsure?.works.find(([one]) => one === mark)?.[1] ?? end?.since;
        if (isSame) keep(run, told);
        if (unsure) {
          const left = marksOf(unsure).includes(mark) ? without(unsure, new Set([mark])) : { ...unsure, count: unsure.count - 1 };
          notes.splice(notes.indexOf(unsure), 1, ...(left ? [{ ...left, ...numbered({}) }] : []));
        }
        if (unread) data.put = data.put.map((one) => (one === `${mark}?` ? mark : one));
        if (!unread && !unsure.counted) write(at(home), outcome, reported, pane, mark, time);
        else if (unsure || spoiled(outcome)) { // put away and counted already, but nobody has read what went wrong
          notes.push(numbered({ outcome, at: reported, ...(pane && { pane }), counted: true, works: [[mark, reported, ...(pane ? [pane] : [])]] }));
          notes.sort((a, b) => a.at - b.at);
          while (notes.length > SILL) crowd(at(home));
        }
        happen(data, { type: 'work.known', bot: at(home).id, outcome, at: [when, since, reported].filter(Boolean) });
        return;
      }
    }
    if (again && (isPut(mark) || notes.some((note) => marksOf(note).includes(mark)))) return; // the other panel heard it too
    const isFresh = !listed && reported - (since ?? end?.since ?? -Infinity) < FRESH;
    // Told only after the next one ended, or by another panel. It counts when nothing is known of it.
    const isOlder = !isSame && before?.done && (since ?? reported) < end.since;
    let isNew;
    if (isSame) isNew = Boolean(end.listed) && isFresh; // at the start a list can come before the event, and nothing was made of it yet
    else if (!before) isNew = since != null && isFresh;
    else if (isLate || isOlder) isNew = (isFresh || Boolean(before.open)) && !isPut(mark) && !notes.some((note) => marksOf(note).includes(mark));
    else isNew = !before.done || (since != null && since > end.since);
    // An older one that is told once more changes nothing.
    if (!isOlder && (isSame || isNew || !before)) keep(run, { ...told, listed: listed && (!before || (isSame && end.listed)), unknown: !outcome && (isNew || (isSame && end.unknown)) });
    if (!isNew || outcome === 'superseded') return;
    write(at(home), outcome, reported, pane, mark, time);
    happen(data, { type: 'work.ended', bot: at(home).id, outcome: outcome ?? 'unknown', at: reported });
  }

  function sweep() {
    data.residents = data.residents.filter(({ left, notes }) => !left || notes.length);
    settle();
  }

  // From a village of an earlier version.
  function complete() {
    // Nothing can be drawn that nobody knows.
    const isGuest = (id) => GUEST_IDS.includes(id);
    for (const [place, what] of Object.entries(data.things ?? {})) if (!isFlower(what) && !isGuest(what)) delete data.things[place];
    for (const colour of Object.keys(data.flowers ?? {})) if (!isFlower(colour)) delete data.flowers[colour];
    if (data.beds) data.beds = data.beds.map((bed) => (bed && isFlower(bed.colour) ? bed : null));
    if (data.guests) {
      for (const id of Object.keys(data.guests.met)) if (!isGuest(id)) delete data.guests.met[id];
      data.guests.here = data.guests.here.filter(({ id }) => data.guests.met[id]);
    }
    for (const list of ['holds', 'stays']) if (data[list]) data[list] = data[list].filter(({ place, id }) => place !== EMPTY || isGuest(id));
    for (const one of [...data.residents, ...(data.taken?.notes ?? []).map(([, , person]) => person).filter(Boolean)]) {
      const wrong = one.look ? Object.keys(CHOICES).filter((part) => (one.look[part] !== undefined ? !CHOICES[part].includes(one.look[part]) : NEEDED.includes(part))).concat(Number.isSafeInteger(one.look.seed) ? [] : 'seed') : null;
      if (wrong?.length === 0) continue;
      const look = firstLook(one.name ?? one.id, {}, looksBeside(one).filter(Boolean));
      if (!wrong) one.look = look; else for (const part of wrong) one.look[part] = look[part];
    }
    for (const { id, notes } of data.residents) for (const [i, note] of notes.entries()) {
      if (note.works) continue;
      const one = note.n ? note : numbered(note);
      const all = Math.min(one.count ?? 1, WORKS);
      const mixed = all > 1 && one.pane && spoiled(one.outcome); // 0.1 kept only the chat of the last one, and others may have failed too
      const works = Array.from({ length: all }, (_, k) => [markOf(id, one.n, one.at, one.outcome, k), k ? one.at : one.from ?? one.at, ...(one.pane && (!mixed || k === all - 1) ? [one.pane] : [])]);
      const { pane, ...rest } = one;
      notes[i] = { ...rest, ...(mixed ? { mixed } : pane && { pane }), works };
    }
    settle();
    // What there was at the last look at the board. Whoever comes from an earlier version is told once what is new here.
    if (!data.visit) {
      if (data.residents.length) data.greet = true;
      data.visit = { lots: standing(), asks: askedOften() };
    }
  }
  // Whether there is no record of a bot for as long as days are counted, and none of it is only missing: it lives here for
  // that long, rests, and said so. days: see fortnight.
  function isQuiet({ id, home, came, notes }, days, time) {
    const since = came ?? data.quiet;
    const wrote = Object.entries(data.pairs ?? {}).some(([pair, { at: last }]) => pair.split(' ').includes(id) && dayOf(last) >= days[0].day);
    return Boolean(since) && since < days[0].day && days.every(({ kind, knocked }) => !kind && !knocked) && !wrote && !notes.length && (!home || heard.has(home)) && doing(home).status === 'rest' && !(dayOf(doing(home).since ?? 0) >= days[0].day);
  }
  const askedOften = () => Object.values(data.pairs ?? {}).reduce((sum, { asks }) => sum + asks, 0);
  const standing = () => lotsOf(data).filter(({ full }) => full).map(({ id }) => id);
  if (data.visit && data.greet === true) delete data.greet; // that day is over
  complete();
  const giftsMet = () => Object.entries(data.guests?.met ?? {}).filter(([, { gift }]) => gift).sort(([, a], [, b]) => a.n - b.n).map(([id]) => id);
  // As the places were built, and the empty house at the end.
  const inOrder = (list) => { const order = [...orderOf(data), EMPTY]; return list.sort((a, b) => order.indexOf(a.place) - order.indexOf(b.place)); };
  const postsSaved = () => JSON.stringify([data.holds, data.stays, data.dealt, data.asOf, data.quiet, data.residents.map(({ spot }) => spot)]);
  const isMet = () => Object.keys(data.guests?.met ?? {}).length;

  return {
    data,
    // Looks at the clock: a new day begins once, at the first look on it.
    tick(time = Date.now()) {
      const day = dayOf(time);
      if (data.day === day) return;
      const back = data.day > day; // the clock was put back: that day began before
      data.day = day;
      if (!back) happen(data, { type: 'day.began', at: time });
    },
    // An agent changed: { home, key, state: 'work' | 'wait' | 'done', since, at,
    //   pane: where the agent is in Orca, if told,
    //   outcome: 'done' | 'failed' | 'stopped' | 'superseded' (the owner went on in the same work) | null (not known) }
    // time: when this is heard, which can be long after.
    agent(event, listed = false, time = undefined) {
      if (!at(event.home)) moveIn(event.home);
      heard.add(event.home);
      if (event.state === 'wait' && now.get(event.key)?.state !== 'wait') happen(data, { type: 'bot.waits', bot: at(event.home).id, at: event.since ?? event.at });
      now.set(event.key, { home: event.home, state: event.state, since: event.since, pane: event.pane ?? now.get(event.key)?.pane });
      finish(event, listed, time);
    },
    // Everything that runs in a home right now, in the same shape. Whatever is not in it has ended.
    roster(home, agents, time) {
      heard.add(home);
      const before = new Map(now);
      const listed = new Set(agents.map(({ key }) => key));
      for (const [key, agent] of now) if (agent.home === home && !listed.has(key)) now.delete(key);
      for (const agent of agents) this.agent({ ...agent, home, pane: before.get(agent.key)?.pane }, true, time);
    },
    // Everything bots sent each other lately, oldest first, the same ones again each time:
    // [{ n, id, from, to, kind: 'ask' | 'hand' (nothing comes back) | 'answer', at, of }]
    // n only grows. from and to are homes. of: the id of what an answer answers.
    letters(list, time = Date.now()) {
      const heard = data.heard ?? Infinity; // whatever was sent before the first look is no work of this village
      data.firstHeard ??= data.heard ?? list.at(-1)?.n ?? 0;
      const last = list.at(-1);
      // Orca began to number from the start anew: everything newer than the last look is new.
      const anew = last && last.n < (data.counted ?? 0) && last.at > (data.countedAt ?? Infinity);
      const counted = anew ? -1 : data.counted ?? 0; // unlike the work of this village, talk from before it counts for the teams
      const twice = new Set(); // numbers in this very list
      const missed = new Set(anew ? [] : data.missed); // numbers of messages that came before both bots were known
      const isNew = ({ n, at: sent }) => (anew ? sent > data.countedAt : n > counted || missed.has(n));
      asked = [];
      for (const letter of list) {
        const { n, id, from, to, kind, at: sent, of } = letter;
        const [a, b] = [at(from), at(to)];
        const fresh = from !== to && isNew(letter) && !twice.has(n);
        twice.add(n);
        if (kind !== 'answer') asked.push({ id, from, to, kind, at: sent });
        else {
          const ask = asked.find((other) => other.id === of);
          if (ask) ask.answered = sent;
        }
        if (!fresh) continue;
        if (!a || !b) { missed.add(n); continue; }
        happen(data, { type: kind === 'answer' ? 'mail.answered' : 'mail.asked', pair: pairOf(a.id, b.id), at: sent });
        if (kind === 'answer' && (anew || n > heard || (missed.has(n) && n > data.firstHeard))) answered(a, b.id, sent);
        missed.delete(n);
      }
      if (last) {
        data.heard = anew ? last.n : Math.max(data.heard ?? 0, last.n);
        data.counted = anew ? last.n : Math.max(counted, last.n);
        data.countedAt = Math.max(data.countedAt ?? 0, ...list.map(({ at: sent }) => sent)); // clocks differ
        if (anew) data.firstHeard = 0;
      } else data.heard ??= 0;
      if (missed.size) data.missed = [...missed].slice(-MISSED); else delete data.missed;
      if (heard === Infinity) data.visit = { ...data.visit, asks: askedOften() }; // talk from before is no news
      if (data.pairs) gather(time);
      settle();
    },
    // The name of a home became known.
    // bot: it is a bot of Orca, and not an agent in some project. near: it lives on this computer. traits, kind: see firstLook.
    place({ home, name, bot = false, near = false, ...what }) {
      const here = at(home);
      if (!here) moveIn(home, name, what);
      else {
        // A guide that was found later still makes the first look. Sources tell traits of new bots only.
        if (!here.chosen && (!here.name || what.traits?.guide)) here.look = firstLook(name, what, looksBeside(here));
        here.name = name;
      }
      if (bot) at(home).bot = true;
      if (near) at(home).near = true;
    },
    // All homes there are. A bot of this computer that is not among them was removed while nobody listened. One that lives
    // somewhere else may only be out of reach. Out: those that left.
    only(homes) {
      const all = new Set(homes);
      const left = data.residents.filter(({ home, bot, near }) => home && bot && near && !all.has(home)).map(({ home }) => home);
      for (const home of left) this.gone(home);
      return left;
    },
    // A name for the plate only. The bot keeps its own in Orca.
    call(id, nick) {
      if (nick) who(id).nick = nick;
      else delete who(id).nick;
    },
    // Out: { look, chosen } as they were, which undo it. chosen: false when the look is again the one the village gave.
    dress(id, look, chosen = true) {
      const bot = who(id);
      if (!bot) return null;
      const before = { look: bot.look, chosen: bot.chosen ?? false };
      bot.look = { ...look };
      if (chosen) bot.chosen = true;
      else delete bot.chosen;
      return before;
    },
    away(id, away) { who(id).away = away; tidy(); },
    // By hand: a team, 'new', 'none' for on its own, or null to follow the talk again.
    join(id, team) {
      if (team) who(id).team = team === 'new' ? newTeam() : team;
      else delete who(id).team;
      const now = who(id).team;
      settle();
      return now;
    },
    rename(team, name) {
      if (name) keepTeam(team).name = name;
      else delete keepTeam(team).name;
    },
    // Forgets what was done by hand to a team that came from talk.
    undo(team) {
      delete keepTeam(team).name;
      for (const resident of data.residents) if (resident.team === team || (resident.team && resident.auto === team)) delete resident.team;
      settle();
    },
    // In the order they stand in the village. hand: the owner changed it, back: there is something automatic to go back to.
    teams: () => [...new Set(data.residents.map(teamOf).filter(Boolean))].map((team) => {
      const { roof, name } = data.teams[team];
      return {
        id: team, roof, name: nameOfTeam(team), members: membersOf(team).filter(({ away }) => !away).map(({ id }) => id),
        hand: Boolean(name) || data.residents.some((one) => one.team && (one.team === team || one.auto === team)),
        back: data.residents.some(({ auto }) => auto === team),
      };
    }).sort((a, b) => a.roof - b.roof),
    // Who was moved into another team by its talk, the last one first, until the owner has seen it.
    moves: () => (data.moves ?? []).filter((id) => who(id)?.auto && !who(id).team && !who(id).away),
    moveSeen(id) { data.moves = data.moves.filter((other) => other !== id); },
    // Why a bot is in its team: { by: 'hand' }, { by: 'talk', name, asks } for the one it talks to most there, or null.
    reason(id) {
      const why = whyThere(who(id));
      return who(id).team ? { by: 'hand' } : why && { by: 'talk', ...why };
    },
    // A new look from the guide, because the owner asked for it.
    remake(id, said) {
      const resident = who(id);
      resident.look = firstLook(resident.name, { traits: said }, looksBeside(resident));
      delete resident.chosen;
    },
    unnamed: () => data.residents.filter(({ home, name }) => home && !name).map(({ home }) => home),
    homes: () => data.residents.filter(({ home }) => home).map(({ home }) => home),
    looksBeside: (id) => looksBeside(who(id)),
    // Everybody, with what they do now, the notes on their sill and what is known of their last 14 days.
    people: (time = Date.now()) => data.residents.map((resident) => {
      const days = fortnight(data, resident.id, time);
      return {
        id: resident.id, name: shown(resident), given: resident.name ?? null, nick: resident.nick ?? null, look: resident.look,
        team: teamOf(resident), spot: resident.spot ?? null, autoName: resident.auto ? nameOfTeam(resident.auto) : null, why: whyThere(resident), chosen: resident.team ?? null, away: resident.away ?? false, linked: Boolean(resident.home), bot: resident.bot ?? false, left: resident.left ?? false,
        ...doing(resident.home), notes: resident.notes, days, quiet: isQuiet(resident, days, time),
        note: ['failed', 'stopped'].find((outcome) => resident.notes.some((note) => note.outcome === outcome)) ?? (resident.notes.length ? 'done' : null),
      };
    }),
    bots() { return this.people().filter(({ away }) => !away); },
    // A home was removed. Its window stays until its notes are read.
    gone(home) {
      const resident = at(home);
      for (const [key, agent] of now) if (agent.home === home) now.delete(key);
      if (resident) Object.assign(resident, { home: null, left: true });
      sweep();
    },
    // Puts away the notes that were read, as they were then. What was added to one meanwhile stays, as a note of its own.
    clear(id, read, time = Date.now()) {
      const resident = who(id);
      if (!resident || !read.length) return;
      let put = 0;
      let done = 0;
      const pairs = [];
      let parted = false;
      for (const seen of [...read]) {
        const marks = new Set(isWhole(seen) ? marksOf(seen) : []);
        const gone = []; // marks of works that are put away now
        let some = false;
        for (const now of resident.notes.filter((note) => isSame(note, seen) && (seen.outcome || !spoiled(note.outcome)))) { // not what is known since to have failed
          some = true;
          const whole = isWhole(now) && marks.size;
          const works = whole ? now.works.filter(([mark]) => !marks.has(mark)) : (now.works ?? []).slice(-Math.max(0, (now.count ?? 1) - (seen.count ?? 1)) || Infinity);
          const more = whole ? works.length : Math.max(0, (now.count ?? 1) - (seen.count ?? 1));
          const later = (now.with ?? []).filter((other) => !seen.with?.includes(other));
          if (!seen.counted && !now.counted) pairs.push(...both(seen.with, more ? [] : later).map((other) => pairOf(id, other)));
          parted ||= more > 0;
          gone.push(...marksOf(now).filter((mark) => !more || (whole ? marks.has(mark) : !works.some(([one]) => one === mark))));
          const [, ended = now.at, pane = null] = works.at(-1) ?? [];
          resident.notes.splice(resident.notes.indexOf(now), 1, ...(more ? [numbered({
            outcome: now.outcome, at: whole ? ended : now.at, ...(whole ? chatOf(now.outcome, works, pane) : now.pane && { pane: now.pane }), ...(now.mixed && !(whole && spoiled(now.outcome)) && { mixed: true }), ...(now.counted && { counted: true }), ...(now.got && { got: now.got }),
            ...(more > 1 && { from: whole ? works[0][1] : seen.at, count: more }), ...(later.length && { with: later }), works,
          })] : []));
        }
        if (!some) continue; // put away already
        done += 1;
        if (!seen.counted && (!gone.length || !gone.every(isPut))) put += 1;
        const known = gone.map((mark) => (seen.outcome || data.put?.includes(mark) ? mark : `${mark}?`));
        data.put = both(data.put?.filter((one) => !gone.includes(one.replace('?', ''))), known).slice(-PUT);
      }
      if (parted) resident.notes.sort((a, b) => a.at - b.at);
      if (put) happen(data, { type: 'note.cleared', n: put, pairs, at: time });
      sweep();
      return done;
    },
    // The dog takes along what went well, or nobody knows how, and is old. The village grows as if the owner had put it away.
    // What failed stays until somebody looks at it.
    collect(time = Date.now()) {
      const list = this.keepsake(data.residents.map(({ id, notes }) => [id, notes.filter(({ outcome, at: ended, got = 0, counted }) => !spoiled(outcome) && !counted && time - Math.max(ended, got) >= OLD)]).filter(([, notes]) => notes.length));
      if (!list.length) {
        if (data.greet === true) delete data.greet; // there is nothing to tell about, and later it would be no news
        return;
      }
      const n = list.reduce((sum, [, notes]) => sum + notes.length, 0);
      const before = shownOf(data);
      for (const [id, notes] of list) this.clear(id, notes, time);
      happen(data, { type: 'dog.took', n, at: time });
      const today = data.taken && dayOf(data.taken.at) === dayOf(time) ? data.taken.notes : [];
      data.taken = { at: time, notes: [...today, ...list] };
      if (data.greet === true) data.greet = { n, places: finished(before, data.cleared), day: dayOf(time) };
    },
    // Puts notes back on their sills. They were counted already, so they make nothing grow again, and the dog leaves them.
    giveBack(list) {
      for (const [id, notes, person] of list) {
        if (!who(id) && person) data.residents.push({ ...person, notes: [], home: null, left: true });
        const resident = who(id);
        if (!resident) continue;
        const taken = new Set(resident.notes.map(({ n }) => n));
        const marks = new Set(resident.notes.flatMap(marksOf));
        for (const note of notes.map((one) => (isWhole(one) ? without(one, marks) : one)).filter(Boolean)) if (!resident.notes.some((other) => isSame(other, note))) resident.notes.push({ ...(taken.has(note.n) ? { ...note, ...numbered({}) } : note), counted: true });
        resident.notes.sort((a, b) => a.at - b.at);
        while (resident.notes.length > SILL) crowd(resident);
      }
    },
    // Notes that are put away, with whom they are about: it may be gone by the time somebody wants them back.
    keepsake: (list) => list.map(([id, notes]) => { const one = who(id); if (!one) return [id, [...notes]]; const { notes: _, ...person } = one; return [id, [...notes], person]; }),
    // Another panel saved this village.
    adopt(theirs) {
      for (const key of Object.keys(data)) delete data[key];
      Object.assign(data, theirs);
      complete();
    },
    // Somebody who was removed while a work of it ended that nobody has read about. Then it is said once more that it is gone.
    recall(person) {
      if (at(person.home)) return;
      const one = who(person.id);
      if (one?.left && one.name === person.name) { one.home = person.home; delete one.left; return; } // its window is still there
      data.residents.push({ ...person, id: who(person.id) ? `r${data.next++}` : person.id, notes: [] });
    },
    // Makes changes that may have been made there already.
    repeat(change) {
      again = true;
      try { change(); } finally { again = false; }
    },
    // list: the notes that were shown. The dog may have taken others meanwhile.
    dogGivesBack(list = data.taken?.notes ?? []) {
      this.giveBack(list);
      const back = list.flatMap(([, notes]) => notes);
      const marks = new Set(back.flatMap(marksOf));
      const left = (data.taken?.notes ?? []).map(([id, notes, ...who]) => [id, notes.map((note) => (isWhole(note) ? without(note, marks) : back.some((other) => isSame(note, other)) ? null : note)).filter(Boolean), ...who]).filter(([, notes]) => notes.length);
      if (left.length) data.taken.notes = left; else delete data.taken;
    },
    // What the dog took last: [{ id, name, look, n }], and whether that was today.
    taken(time = Date.now()) {
      if (!data.taken) return null;
      const count = new Map();
      const about = new Map();
      for (const [id, notes, person] of data.taken.notes) if (who(id) ?? person) {
        about.set(id, who(id) ?? person);
        count.set(id, (count.get(id) ?? 0) + notes.length);
      }
      return { today: dayOf(data.taken.at) === dayOf(time), all: data.taken.notes.reduce((sum, [, notes]) => sum + notes.length, 0), bots: [...count].map(([id, n]) => ({ id, name: shown(about.get(id)), look: about.get(id).look, n })) };
    },
    // How many places come is only said on that day: later some of them are there.
    greeting: () => (data.greet?.n ? { n: data.greet.n, places: data.greet.day === data.day ? data.greet.places : 0 } : null),
    greeted() { delete data.greet; },
    // The notes that are read when a chat is opened. pane: as for the press, undefined when a window was pressed.
    readBy(id, pane) {
      const opened = pane === undefined ? this.doorOf(id).pane : pane;
      // What failed is only read in its own chat. When nobody knows which one that was, the owner puts the note away.
      return who(id).notes.filter((note) => (note.pane ? note.pane === opened && !(spoiled(note.outcome) && note.works?.some(([, , where]) => where !== opened)) : !spoiled(note.outcome) && (pane === undefined || opened === null)));
    },
    // What is new since the last look at the board.
    news: (time = Date.now()) => ({
      paper: Boolean(paperOf(data, time, who)?.fresh) && data.visit.paper !== paperOf(data, time, who).to,
      guests: Object.entries(data.guests?.met ?? {}).filter(([, { n }]) => n > (data.visit.guests ?? 0)).sort(([, a], [, b]) => b.n - a.n).map(([id, { at: place }]) => ({ id, at: place })),
      flowers: (data.beds ?? []).filter((bed) => bed?.open && !bed.told).map(({ colour }) => colour),
      lots: standing().filter((id) => !data.visit.lots.includes(id)), posts: inOrder(risen(data, dayOf(time))), asks: Math.max(0, askedOften() - data.visit.asks),
    }),
    // posts: those of the news that were shown, asks: whether the mail was. The others are told the next time.
    boardSeen(time = Date.now(), posts = [], asks = true) {
      postsSeen(data, posts);
      data.visit = { lots: standing(), asks: asks ? askedOften() : data.visit.asks, guests: isMet(), paper: paperOf(data, time, who)?.to };
      for (const bed of data.beds ?? []) if (bed?.open) bed.told = true;
    },
    // The lots the owner can choose from, see rules.mjs, and the order they are built in.
    choices: () => choicesOf(data),
    order: () => orderOf(data),
    choose(id) { choose(data, id); },
    // Flowers, and what guests left: see garden.mjs. inHand: [colour or guest] that can be put somewhere, gifts also when they stand already.
    plots: (time = Date.now()) => plotsOf(data, dayOf(time)),
    plant(i, colour, time = Date.now()) { plant(data, i, colour, dayOf(time)); },
    put(what, place, from, time = Date.now()) {
      if ((isFlower(what) || data.guests?.met[what]?.gift) && put(data, what, place, from)) happen(data, { type: 'thing.placed', what, place, at: time });
    },
    take(place) { take(data, place); },
    things: () => data.things ?? {},
    inHand: () => ({ flowers: Object.entries(data.flowers ?? {}).filter(([, n]) => n > 0), gifts: giftsMet() }),
    // Who is the regular of a place: { id, home }, 'auto' or 'none', see stays.mjs. time: when it was chosen, which another panel can hear late.
    regular: (place, what, time = Date.now()) => appoint(data, place, what, dayOf(time), standing()),
    // Before every look at the village: who is the regular of what today. listed: whether all bots there are were told.
    // Out: whether anything changed.
    tendPosts(listed, time = Date.now()) {
      const before = postsSaved();
      const day = dayOf(time);
      data.quiet ??= day;
      agree(data, day, standing());
      if (listed) deal(data, day, standing(), giftsMet());
      return postsSaved() !== before;
    },
    // The regulars: [{ place, id, by, up, days, stage }]. up: its post stands, and the bot is not moved out. id is null where nobody is wanted.
    posts: (time = Date.now()) => inOrder((data.holds ?? []).map(({ place, id, by, from }) => {
      const days = id ? daysOf(data, place, id, dayOf(time)) : 0;
      return { place, id, by, up: Boolean(from), days, stage: stageOf(days) };
    })),
    // Those that were regulars before: [{ place, id, days }].
    formerly: () => (data.stays ?? []).filter((one) => one.days && !data.holds?.some((hold) => hold.place === one.place && hold.id === one.id)).map(({ place, id, days }) => ({ place, id, days })),
    // See guests.mjs. skies: the one now, and those since the last look.
    drop(skies, time = Date.now()) {
      const resting = data.residents.every(({ home, away }) => away || doing(home).status === 'rest');
      for (const { id } of drop(data, { time, skies, open: standing(), resting })) happen(data, { type: 'guest.came', guest: id, at: time });
    },
    guests: () => data.guests ?? { here: [], met: {} },
    lastDrop: () => data.guests?.checked,
    guestSeen(id, time = Date.now()) {
      const guest = data.guests.here.find((one) => one.id === id);
      if (guest) guest.seen ??= time;
    },
    guestMet(id) {
      delete data.guests.met[id].new;
      delete data.guests.met[id].left;
    },
    // What the owner can look forward to or do, and nothing that is only guessed: the last thing a guest left that nobody
    // looked at, what comes to a post tomorrow, and one flower. wanted: a guest that likes it was never here. left: days until it blooms, 0 when it did.
    soon(time = Date.now()) {
      const met = data.guests?.met ?? {};
      const [gift] = Object.keys(met).filter((id) => met[id].left).sort((a, b) => met[b].last - met[a].last);
      const stands = Object.values(data.things ?? {});
      const flowers = [
        ...Object.entries(data.flowers ?? {}).filter(([, n]) => n > 0).map(([colour]) => ({ colour, left: 0, inHand: true })),
        ...plotsOf(data, dayOf(time)).filter(Boolean),
      ].map((flower) => ({ ...flower, wanted: !met[FLOWER[flower.colour]] && !stands.includes(flower.colour) }));
      const flower = flowers.find(({ left, wanted }) => left === 1 && wanted) ?? flowers.find(({ left, wanted }) => !left && wanted) ?? flowers.find(({ left }) => left === 1) ?? flowers.find(({ left }) => left);
      const post = this.posts(time).find(({ up, days }) => up && AT.includes(days + 1));
      return { gift: gift ?? null, flower: flower ?? null, post: post ? { place: post.place, id: post.id, stage: post.stage + 1 } : null };
    },
    notes: (id) => who(id).notes,
    // Where a press on a window leads: the chat that waits or works, null when nobody told where it is, and at rest the one that ended last.
    doorOf(id) {
      const { home, notes } = who(id);
      const { status, pane } = doing(home);
      return { home, pane: status === 'rest' ? notes.at(-1)?.pane ?? null : pane };
    },
    // What is on the ropes at this moment, one for each pair and direction.
    talks(time = Date.now()) {
      const ropes = new Map();
      for (const { from, to, kind, at: sent, answered: back } of asked) {
        const [a, b] = [at(from), at(to)];
        if (!a || !b || a === b || a.away || b.away) continue;
        const moving = time - (back ?? sent) < ON_ITS_WAY;
        const waits = !back && kind === 'ask' && time - sent < GIVEN_UP;
        const pair = `${a.id} ${b.id}`;
        if (moving) ropes.set(pair, { from: a.id, to: b.id, phase: back ? 'reply' : 'send', at: back ?? sent });
        else if (waits && !ropes.has(pair)) ropes.set(pair, { from: a.id, to: b.id, phase: 'wait', at: sent });
      }
      return [...ropes.values()];
    },
    // Which homes finished work together, and how many notes about it were put away.
    ties() {
      const here = (id) => who(id) && !who(id).away;
      return Object.entries(data.ties ?? {}).map(([pair, count]) => ({ a: pair.split(' ')[0], b: pair.split(' ')[1], count })).filter(({ a, b }) => here(a) && here(b));
    },
    // Who asked whom how often, the most first.
    pairs() {
      const here = (id) => who(id) && !who(id).away;
      return Object.entries(data.pairs ?? {}).map(([pair, { asks }]) => ({ a: pair.split(' ')[0], b: pair.split(' ')[1], asks }))
        .filter(({ a, b, asks }) => asks && here(a) && here(b)).sort((a, b) => b.asks - a.asks);
    },
    // See paperOf in rules.mjs.
    paper: (time = Date.now()) => paperOf(data, time, who),
    paperRead({ from, to }) { data.paper = { from, to }; },
  };
}
