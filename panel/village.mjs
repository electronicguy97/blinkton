// The people of the alley and what they are doing. No drawing, no storage, no Orca: plain data in, plain data out.
// A source of statuses (see sources/) calls agent, roster, place and gone, and letters if it knows what bots send each other.
import { pickAmong, traits } from './art/pick.mjs';
import { LANTERNS, plan } from './art/town.mjs';
import { groupsOf, heard as addTalk, pairOf } from './teams.mjs';
import { t } from './words.mjs';

const FRESH = 60000; // an agent first met when done has only just finished if it ended within this
const SLACK = 2000; // the clocks of a list and of an event differ a little
const STRETCH = 60 * 60000; // works that end within this of the first share a note
const ON_ITS_WAY = 20000; // a letter is shown moving for this long
const GIVEN_UP = 3 * 60 * 60000; // a question without an answer for this long is no longer waited for
const SETTLE = 24 * 60 * 60000; // a bot changes from one team to another only when it belongs there for this long
const DAYS = 14; // so many days are counted for the paper of the town
const REMEMBER = 500; // agents whose last finished work is remembered

// A day by the owner's clock, 'YYYY-MM-DD'. ago: so many days earlier.
export function dayOf(time, ago = 0) {
  const date = new Date(time);
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ago);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

const spoiled = (outcome) => outcome === 'failed' || outcome === 'stopped';
const both = (...lists) => [...new Set(lists.flatMap((list) => list ?? []))];

export const emptyVillage = () => ({ version: 1, next: 1, residents: [], seen: {}, cleared: 0 });

export function createVillage(data = emptyVillage()) {
  const now = new Map(); // agent key to { home, state }: what runs at this moment, never saved
  let asked = []; // what bots asked each other lately, never saved: [{ id, from, to, kind, at, answered }]
  const at = (home) => data.residents.find((resident) => resident.home === home);
  const who = (id) => data.residents.find((resident) => resident.id === id);
  const looksBeside = (resident) => data.residents.filter((other) => other !== resident).map(({ look }) => look);

  // The first look of a bot. what: { traits: what its guide says, if somebody read it, kind: which agent it is, if it is no bot }
  const firstLook = (name, { traits: said, kind } = {}, others) => pickAmong(kind ? `${name} ${kind}` : name, said ?? traits(name), others);
  function moveIn(home, name = null, what = {}) {
    const id = `r${data.next}`;
    data.next += 1;
    const resident = { id, home, name, look: firstLook(name ?? id, what, looksBeside()), notes: [] };
    data.residents.push(resident);
    return resident;
  }

  // The team of a bot: chosen by hand ('none': on its own), or else the one that came from its talk.
  const teamOf = ({ team, auto }) => (team === 'none' ? null : team ?? auto ?? null);
  const membersOf = (team) => data.residents.filter((resident) => teamOf(resident) === team);
  // roof: the place of a team in the alley and its colours, the same as long as it exists.
  function known(team) {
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
    known(`t${n}`);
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
        // Told once in the alley. A team that has only just begun is no news.
        if (before.has(team) && team) data.moves = [resident.id, ...(data.moves ?? []).filter((id) => id !== resident.id)];
      } else if (resident.leaning?.team !== team) resident.leaning = { team, at: time };
    }
    for (const [team, { name }] of Object.entries(data.teams ?? {})) if (!name && !data.residents.some((one) => one.auto === team || one.team === team)) delete data.teams[team];
  }

  const shown = ({ nick, name }) => nick ?? name ?? t.newBot;
  const talkWith = (id, other) => data.pairs?.[pairOf(id, other)];
  // A team is called after whoever talks most in it, and keeps that name while that bot stays.
  function nameOfTeam(team) {
    const kept = known(team);
    if (kept.name) return kept.name;
    const members = membersOf(team);
    const talk = ({ id }) => members.reduce((sum, other) => sum + (talkWith(id, other.id)?.asks ?? 0), 0);
    if (members.length && !members.some(({ id }) => id === kept.after)) kept.after = members.reduce((a, b) => (talk(b) > talk(a) ? b : a)).id;
    return t.crew(shown(who(kept.after) ?? {}));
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
  function doing(home) {
    const here = [...now.values()].filter((agent) => agent.home === home);
    const status = ['wait', 'work'].find((one) => here.some(({ state }) => state === one)) ?? 'rest';
    const [first] = here.filter(({ state }) => state === status).sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity));
    return { status, since: first?.since ?? null, pane: first?.pane ?? null };
  }

  // A bot can end a hundred works in a day. Those that end alike within an hour are one note.
  // A note is never changed, only replaced: the owner may be reading it.
  function write(resident, outcome, reported, pane) {
    const { notes } = resident;
    const last = notes.at(-1);
    if (last?.outcome === outcome && reported - (last.from ?? last.at) < STRETCH) {
      notes[notes.length - 1] = { ...last, from: last.from ?? last.at, at: Math.max(reported, last.at), count: (last.count ?? 1) + 1, ...(pane && { pane }) };
    } else notes.push({ outcome, at: reported, ...(pane && { pane }) });
    if (!resident.helped || spoiled(outcome)) return;
    share(resident, resident.helped);
    delete resident.helped;
  }

  // Writes on the last note for whom its work was.
  function share({ notes }, ids) {
    notes[notes.length - 1] = { ...notes.at(-1), with: both(notes.at(-1).with, ids) };
  }

  // A bot answered another one. The note about that work may be there already, or come when the bot is done.
  function answered(resident, id, sent) {
    const last = resident.notes.at(-1);
    if (last && last.at >= sent && !spoiled(last.outcome)) share(resident, [id]);
    else resident.helped = both(resident.helped, [id]);
  }

  // Numbers of one day: works: { bot: { done, failed, stopped, unknown } }, asks: { pair: n }, cleared: n,
  // knocked: [bot], built: [lot].
  function count(time, kind, key, what) {
    const day = dayOf(time);
    const days = data.days ??= {};
    const numbers = days[day] ??= {};
    if (kind === 'cleared') numbers.cleared = (numbers.cleared ?? 0) + what;
    else if (kind === 'knocked' || kind === 'built') numbers[kind] = both(numbers[kind], [key]);
    else {
      const place = kind === 'works' ? (numbers.works ??= {})[key] ??= {} : numbers.asks ??= {};
      const name = kind === 'works' ? what : key;
      place[name] = (place[name] ?? 0) + 1;
    }
    for (const old of Object.keys(days).sort().slice(0, -DAYS)) delete days[old];
  }

  // One finished work counts once, however often it is reported and even when the alley was closed meanwhile.
  // since: when the agent entered this state, null when not told. at: when that was reported.
  function finish({ home, key, state, since, at: reported, outcome = null, pane }, listed) {
    const before = data.seen[key];
    const done = state === 'done';
    const isNew = before
      ? !before.done || (since !== null && since > before.at + SLACK)
      : !listed && since !== null && reported - since < FRESH;
    data.seen[key] = { done, at: Math.max(reported, before?.at ?? 0) };
    const keys = Object.keys(data.seen);
    if (keys.length > REMEMBER) delete data.seen[keys.reduce((a, b) => (data.seen[a].at <= data.seen[b].at ? a : b))];
    if (!done || !isNew || outcome === 'superseded') return;
    write(at(home), outcome, reported, pane);
    count(reported, 'works', at(home).id, outcome ?? 'unknown');
  }

  const sweep = () => { data.residents = data.residents.filter(({ left, notes }) => !left || notes.length); };

  return {
    data,
    // An agent changed: { home, key, state: 'work' | 'wait' | 'done', since, at,
    //   pane: where the agent is in Orca, if told,
    //   outcome: 'done' | 'failed' | 'stopped' | 'superseded' (the owner went on in the same work) | null (not known) }
    agent(event, listed = false) {
      if (!at(event.home)) moveIn(event.home);
      if (event.state === 'wait' && now.get(event.key)?.state !== 'wait') count(event.since ?? event.at, 'knocked', at(event.home).id);
      now.set(event.key, { home: event.home, state: event.state, since: event.since, pane: event.pane ?? now.get(event.key)?.pane });
      finish(event, listed);
    },
    // Everything that runs in a home right now, in the same shape. Whatever is not in it has ended.
    roster(home, agents) {
      const before = new Map(now);
      for (const [key, agent] of now) if (agent.home === home) now.delete(key);
      for (const agent of agents) this.agent({ ...agent, home, pane: before.get(agent.key)?.pane }, true);
    },
    // Everything bots sent each other lately, oldest first, the same ones again each time:
    // [{ n, id, from, to, kind: 'ask' | 'hand' (nothing comes back) | 'answer', at, of }]
    // n only grows. from and to are homes. of: the id of what an answer answers.
    letters(list, time = Date.now()) {
      const heard = data.heard ?? Infinity; // whatever was sent before the first look is no work of this alley
      asked = [];
      const counted = data.counted ?? 0; // unlike the work of this alley, talk from before it counts for the teams
      for (const { n, id, from, to, kind, at: sent, of } of list) {
        if (n > counted && from !== to && at(from) && at(to)) {
          const pair = pairOf(at(from).id, at(to).id);
          data.pairs = { ...data.pairs, [pair]: addTalk(data.pairs?.[pair], kind !== 'answer', sent) };
          if (kind !== 'answer') count(sent, 'asks', pair);
        }
        if (kind !== 'answer') asked.push({ id, from, to, kind, at: sent });
        else {
          const ask = asked.find((other) => other.id === of);
          if (ask) ask.answered = sent;
          if (n > heard && from !== to && at(from) && at(to)) answered(at(from), at(to).id, sent);
        }
      }
      data.heard = Math.max(data.heard ?? 0, list.at(-1)?.n ?? 0);
      data.counted = Math.max(counted, list.at(-1)?.n ?? 0);
      if (data.pairs) gather(time);
    },
    // The name of a home became known.
    // bot: it is a bot of Orca, and not an agent in some project. traits, kind: see firstLook.
    place({ home, name, bot = false, ...what }) {
      const here = at(home);
      if (!here) moveIn(home, name, what);
      else {
        // A guide that was found later still makes the first look. Sources tell traits of new bots only.
        if (!here.chosen && (!here.name || what.traits?.guide)) here.look = firstLook(name, what, looksBeside(here));
        here.name = name;
      }
      if (bot) at(home).bot = true;
    },
    // A name for the plate only. The bot keeps its own in Orca.
    call(id, nick) {
      if (nick) who(id).nick = nick;
      else delete who(id).nick;
    },
    dress(id, look) { if (who(id)) Object.assign(who(id), { look: { ...look }, chosen: true }); },
    away(id, away) { who(id).away = away; },
    // By hand: a team, 'new', 'none' for on its own, or null to follow the talk again.
    join(id, team) {
      if (team) who(id).team = team === 'new' ? newTeam() : team;
      else delete who(id).team;
    },
    rename(team, name) {
      if (name) known(team).name = name;
      else delete known(team).name;
    },
    // Forgets what was done by hand to a team that came from talk.
    undo(team) {
      delete known(team).name;
      for (const resident of data.residents) if (resident.team === team || (resident.team && resident.auto === team)) delete resident.team;
    },
    // In the order they stand in the alley. hand: the owner changed it, back: there is something automatic to go back to.
    teams: () => [...new Set(data.residents.map(teamOf).filter(Boolean))].map((team) => {
      const { roof, name } = known(team);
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
    // Everybody, with what they do now and the notes on their sill.
    people: () => data.residents.map((resident) => ({
      id: resident.id, name: shown(resident), given: resident.name ?? null, nick: resident.nick ?? null, look: resident.look,
      team: teamOf(resident), autoName: resident.auto ? nameOfTeam(resident.auto) : null, why: whyThere(resident), chosen: resident.team ?? null, away: resident.away ?? false, linked: Boolean(resident.home), bot: resident.bot ?? false,
      ...doing(resident.home), notes: resident.notes,
      note: ['failed', 'stopped'].find((outcome) => resident.notes.some((note) => note.outcome === outcome)) ?? (resident.notes.length ? 'done' : null),
    })),
    bots() { return this.people().filter(({ away }) => !away); },
    // A home was removed. Its window stays until its notes are read.
    gone(home) {
      const resident = at(home);
      if (resident) Object.assign(resident, { home: null, left: true });
      sweep();
      for (const [key, agent] of now) if (agent.home === home) now.delete(key);
    },
    // Puts away the notes that were read. The alley grows by one for each.
    // What was added to the last one meanwhile stays, as a note of its own.
    clear(id, read) {
      const { notes } = who(id);
      const put = read.length;
      const now = notes[put - 1];
      const last = read.at(-1);
      const more = (now.count ?? 1) - (last.count ?? 1);
      const others = (now.with ?? []).filter((other) => !last.with?.includes(other));
      const withWhom = others.length ? { with: others } : {};
      for (const other of read.flatMap((note) => note.with ?? [])) {
        const pair = [id, other].sort().join(' ');
        data.ties = { ...data.ties, [pair]: (data.ties?.[pair] ?? 0) + 1 };
      }
      notes.splice(0, put, ...(more ? [{ outcome: now.outcome, at: now.at, ...(more > 1 && { from: last.at, count: more }), ...withWhom }] : []));
      const grown = (n) => [...plan(n).filter(({ full }) => full).map((lot) => lot.id), ...(n >= LANTERNS ? ['lanterns'] : [])];
      const had = grown(data.cleared);
      data.cleared += put;
      count(Date.now(), 'cleared', null, put);
      for (const lot of grown(data.cleared)) if (!had.includes(lot)) count(Date.now(), 'built', lot);
      sweep();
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
    // The paper of the town: numbers of all days since the last one was read, up to yesterday. null before the first one.
    // { from, to: days, fresh: not read yet, cleared, built: [lot], pair: { a, b, asks } | null, worked, knocked: how many bots }
    paper(time = Date.now()) {
      const yesterday = dayOf(time, 1);
      data.paper ??= { to: yesterday }; // today is the first day it tells about
      const days = Object.keys(data.days ?? {}).sort();
      const next = days.filter((day) => day > data.paper.to && day <= yesterday);
      const { from, to } = next.length ? { from: next[0], to: yesterday } : data.paper;
      const told = days.filter((day) => day >= from && day <= to).map((day) => data.days[day]);
      if (!told.length) return null;
      const asks = {};
      for (const day of told) for (const [pair, n] of Object.entries(day.asks ?? {})) if (pair.split(' ').every(who)) asks[pair] = (asks[pair] ?? 0) + n;
      const [most] = Object.entries(asks).sort((a, b) => b[1] - a[1]);
      return {
        from, to, fresh: next.length > 0,
        cleared: told.reduce((sum, day) => sum + (day.cleared ?? 0), 0), built: both(...told.map(({ built }) => built)),
        pair: most ? { a: most[0].split(' ')[0], b: most[0].split(' ')[1], asks: most[1] } : null,
        worked: both(...told.map(({ works }) => Object.keys(works ?? {}))).length, knocked: both(...told.map(({ knocked }) => knocked)).length,
      };
    },
    paperRead({ from, to }) { data.paper = { from, to }; },
  };
}
