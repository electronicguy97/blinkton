// Keeps the village in the plugin's storage, in pages that saves share as long as they don't change.
// Every save leaves a list of its pages under a name of its own, and the head is the list of the last one. When something
// cannot be read, the newest save that is whole opens. What could not be read is not taken away then.
// This is how 0.2 saves, and every later version has to read it: see tests/saved-0.2.json.
import { checkMigration, checkVillage, isWhole, mend, migrate } from './migrate.mjs';
import { emptyVillage } from './village.mjs';

const HEAD = 'v2.head';
const LOST = 'v2.lost'; // { names }: what could not be read, the last first, see openStore
const PARTS = ['town', 'notes', 'log'];
const key = (part, i, revision) => `v2.${part}.${i}.${revision}`;
const nameOf = ({ revision }) => `v2.save.${revision}`;
const isSave = (name) => /^v2\.save\.\d+$/.test(name);
const isPage = (name) => /^v2\.(town|notes|log)\.\d+\.\d+$/.test(name);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MOST_CALLS = 100; // in ten seconds. Orca allows 120 for all panels of a plugin together.
const SPARE = 10000; // ms a save and its pages stay when newer ones took its place: a head another panel is just writing may need them
const STRAY = 6; // times as long for what belongs to no save, which another panel may be writing just now
// How many such pages at most. Orca keeps five megabytes for a plugin, and a village needs its pages three times while it is saved.
const mostSpare = (pages, lost = 0) => Math.max(0, Math.min(30, 120 - 3 * pages - lost));
const mostLost = (pages) => Math.max(0, 140 - 3 * pages); // and so many that could not be read, or there would be no room to save
const SLOW = 60; // ms. While a head was looked at and written for so long another panel may have saved, and it says so after 80.
const EMPTY = 60000; // ms something that is there has to be null for, until it is believed that null was saved
const PAST = 60; // so many saves before a head are told in it

// A large save can take many bridge messages even with a second between saves. What Orca turned away because there were too
// many was not done, and is asked again a little later.
export function paced(storage) {
  if (storage.paced) return storage;
  const sent = [];
  // Waits until so many calls can follow each other at once.
  async function room(calls) {
    while (sent.length > MOST_CALLS - calls) {
      const delay = sent.shift() + 10000 - performance.now();
      if (delay > 0) await wait(Math.ceil(delay));
    }
  }
  async function call(method, ...args) {
    if (sent.length >= MOST_CALLS) await room(1);
    sent.push(performance.now());
    for (let tries = 5; ; tries -= 1) {
      try { return await storage[method](...args); } catch (error) {
        if (error?.code !== 'rate_limited' || tries === 1 || args[0] === HEAD) throw error; // whoever writes a head has to look again first
        await wait(2000 + Math.random() * 2000);
      }
    }
  }
  return {
    paced: true,
    room,
    get: (key) => call('get', key),
    set: (key, value) => call('set', key, value),
    delete: (key) => call('delete', key),
    keys: () => call('keys'),
  };
}

// Until the village is open, what could not be read is asked again, for as long as it takes: a failed read must never pass for
// nothing being there. Only reads: a write may have been done though its answer was lost. An answer that comes too late is not heard.
// Later a read without an answer fails after most ms, and the save with it: otherwise no save after that one would ever begin.
export function patient(storage, most = 15000) {
  let opening = true;
  async function within(ms, asked) {
    let late;
    try { return await Promise.race([asked, new Promise((_, fail) => { late = setTimeout(() => fail(new Error('no answer')), ms); })]); } finally { clearTimeout(late); }
  }
  const read = (method) => async (...args) => {
    for (let tries = 1; opening; tries += 1) {
      try { return await within(5000, storage[method](...args)); } catch (error) { if (error instanceof SyntaxError) throw error; } // that one is torn, and stays so
      await wait(Math.min(5000, 1000 * tries));
    }
    return within(most, storage[method](...args));
  };
  return { get: read('get'), keys: read('keys'), set: (...args) => storage.set(...args), delete: (...args) => storage.delete(...args), opened() { opening = false; } };
}

// Even one bot's notes can span pages. Count UTF-8 including the extra quotes and
// escapes when the storage bridge sends a JSON string. Orca counts the raw string.
function pagesOf(text) {
  const pages = [];
  let start = 0;
  let end = 0;
  let size = 2;
  for (const char of text) {
    const code = char.codePointAt(0);
    const bytes = code > 65535 ? 4 : code > 2047 ? 3 : code > 127 || char === '"' || char === '\\' ? 2 : 1;
    if (size + bytes > 32768) {
      pages.push(text.slice(start, end));
      start = end;
      size = 2;
    }
    size += bytes;
    end += char.length;
  }
  pages.push(text.slice(start));
  return pages;
}

function split(data) {
  checkVillage(data);
  const { residents, seen, days, pairs, ties, links, ...town } = data;
  town.residents = residents.map(({ notes, ...person }) => person);
  return {
    town: JSON.stringify(town),
    notes: JSON.stringify(residents.map((r) => r.notes)),
    log: JSON.stringify({ seen, days, pairs, ties, links }),
  };
}

// Either is null when it is missing or not what it should be.
const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };
function join({ town, notes, log }) {
  const data = { ...parsed(town), ...parsed(log) };
  const sills = parsed(notes);
  if (Array.isArray(data.residents)) data.residents = data.residents.map((one, i) => (one && typeof one === 'object' ? { ...one, notes: sills?.[i] } : null));
  return { ...mend(data), version: 2 };
}

// Detect torn writes, including a head pointing to the wrong generation.
function checksum(text) {
  let sum = 2166136261;
  for (let i = 0; i < text.length; i += 1) sum = Math.imul(sum ^ text.charCodeAt(i), 16777619);
  return sum >>> 0;
}

// past: the heads this one goes on from, the newest first. Whoever saved one that is not among them was written over.
const checkOf = ({ revision, time, pages, sums, past }) => checksum(JSON.stringify([revision, time, pages, sums, past]));

function valid(head) {
  if (head?.version > 2) throw new Error(`village version ${head.version}`);
  return head?.version === 2 && Number.isSafeInteger(head.revision) && Array.isArray(head.past) &&
    PARTS.every((part) => Number.isInteger(head.sums?.[part]) && Array.isArray(head.pages?.[part]) && head.pages[part].length &&
      head.pages[part].every((n) => Number.isSafeInteger(n) && n > 0 && n <= head.revision)) &&
    head.check === checkOf(head);
}

const keys = (head) => PARTS.flatMap((part) => head.pages[part].map((n, i) => key(part, i, n)));

async function readPart(storage, head, part) {
  const pages = [];
  for (const [i, n] of head.pages[part].entries()) {
    const text = await getHead(storage, key(part, i, n));
    if (typeof text !== 'string') return null;
    pages.push(text);
  }
  return checksum(pages.join('')) === head.sums[part] ? pages : null;
}

async function read(storage, head) {
  const pages = {};
  const parts = {};
  for (const part of PARTS) {
    pages[part] = await readPart(storage, head, part);
    if (!pages[part]) return null;
    parts[part] = pages[part].join('');
  }
  return { head, pages, parts, data: join(parts) };
}

// A JSON-backed store can reject a torn head before returning its value.
// Other read failures must not turn into a rollback.
async function getHead(storage, name, most = 5) {
  for (let tries = most; ; tries -= 1) try { return await storage.get(name); } catch (error) {
    if (error?.code === 'rate_limited' && tries > 1) { await wait(2000 + Math.random() * 2000); continue; }
    if (error instanceof SyntaxError) return {};
    throw error;
  }
}
const namesOf = (lost) => (Array.isArray(lost?.names) ? lost.names.filter((name) => typeof name === 'string') : []);
const isHead = async (storage, head, tries) => JSON.stringify(await getHead(storage, HEAD, tries) ?? null) === JSON.stringify(head ?? null);

// The lists of all saves there are, the newest first. known: save to its list, which never changes.
async function savesIn(storage, known = new Map()) {
  const there = await storage.keys();
  const names = there.filter(isSave);
  for (const name of names) if (!known.has(name)) known.set(name, await getHead(storage, name));
  const all = names.map((name) => known.get(name)).filter(valid);
  all.torn = all.length < names.length;
  all.pages = there.filter(isPage);
  // Whatever the clock said, one is not older than those it goes on from.
  const times = new Map(all.map(({ check, time }) => [check, time]));
  const since = new Map(all.map(({ check, time, past }) => [check, Math.max(time, ...past.map((one) => times.get(one) ?? 0))]));
  return all.sort((a, b) => since.get(b.check) - since.get(a.check) || b.revision - a.revision);
}

// The village the head tells of, or else the newest one that is whole, or else what is left of one. Out: { data, and for a
// whole one head, pages, parts }, at: what stood in the place of the head, whether it could be used or not,
// lost: the lists that could not be read, if something is missing now.
async function load(storage, tries = 3) {
  const at = await getHead(storage, HEAD);
  const first = valid(at) ? at : null;
  const current = first && await read(storage, first);
  if (current) return { ...current, at };
  const all = await savesIn(storage);
  const saves = all.filter(({ check }) => check !== first?.check);
  if (at == null && !saves.length && !all.torn) return { at }; // nothing was ever saved here
  // It may have been a bad moment, or another panel saved meanwhile.
  if (tries > 1) {
    if (await isHead(storage, at)) await wait(1000);
    return load(storage, tries - 1);
  }
  const failed = Math.max(0, first?.revision ?? 0, ...saves.map(({ revision }) => revision), ...all.pages.map((name) => Number(name.split('.')[3])));
  const lost = first ? [first] : [];
  for (const one of saves) {
    const found = await read(storage, one);
    if (found) return { ...found, at, failed, ...((lost.length || all.torn) && { lost }) };
    lost.push(one);
  }
  for (const one of lost) {
    const town = await readPart(storage, one, 'town');
    if (!town) continue;
    const [notes, log] = [await readPart(storage, one, 'notes'), await readPart(storage, one, 'log')];
    return { data: join({ town: town.join(''), notes: notes?.join(''), log: log?.join('') }), at, failed, lost };
  }
  return { at, failed, lost };
}

// What stands in the place of a village of 0.1 or an earlier one.
const isOld = (saved) => typeof saved === 'object' && !Array.isArray(saved) && Object.keys(saved).length > 0;
const RACED = new Error('another panel saved meanwhile');
const OVER = new Error('another panel was written over');
const PARTLY = new Error('a part of the village can be read again');

// What stands under these names, though no village was found. Orca answers null both when it cannot read its file and when null
// was saved. It reads one file as a whole at every call, so when that page can be read the rest was read as well. Out: { found, nulls: whether the rest was null three times, while the page written just now could be read before and after }
async function look(storage, names, witness) {
  const found = new Map();
  const left = () => names.filter((name) => !found.has(name));
  let sure = 0;
  for (let tries = 1; tries <= 3 && left().length; tries += 1) {
    if (tries > 1) await wait(1000);
    const first = await getHead(storage, witness);
    for (const name of left()) {
      const value = await getHead(storage, name);
      if (value != null) found.set(name, value);
    }
    if (first != null && await getHead(storage, witness) != null) sure += 1;
  }
  return { found, nulls: left().length > 0 && sure === 3 };
}

// before: called with the head before it is written, for the reply may be lost.
async function write(storage, last, parts, retire, jump, before) {
  const revision = Math.max(last.head?.revision ?? 0, last.failed ?? 0) + 1 + jump();
  const pages = {};
  const head = { version: 2, revision, time: Date.now(), pages: {}, sums: {} };
  const changed = [];
  for (const part of PARTS) {
    pages[part] = parts[part] === last.parts?.[part] ? last.pages[part] : pagesOf(parts[part]);
    head.pages[part] = pages[part].map((text, i) => {
      if (text === last.pages?.[part][i]) return last.head.pages[part][i];
      changed.push([key(part, i, revision), text]);
      return revision;
    });
    head.sums[part] = pages[part] === last.pages?.[part] ? last.head.sums[part] : checksum(parts[part]);
  }
  head.past = last.head ? [last.head.check, ...(last.head.past ?? [])].slice(0, PAST) : [];
  head.check = checkOf(head);
  // The head is ASCII. Orca counts eight bytes per number.
  if (JSON.stringify(head).length > 49152 || (keys(head).length + PAST) * 8 + 256 > 49152) throw new Error('village head too large');

  async function put(name, value) {
    await storage.set(name, value);
    const stored = await storage.get(name);
    if (stored === value || JSON.stringify(stored) === JSON.stringify(value)) return;
    throw name === HEAD && valid(stored) ? RACED : new Error(`incomplete write: ${name}`);
  }
  let late;
  try {
    for (const [name, text] of changed) await put(name, text);
    await before?.(head);
    await put(nameOf(head), head);
    // Nothing may take long between the last look and the head: it would write over what was saved meanwhile.
    for (let tries = 5; ; tries -= 1) {
      await storage.room(3);
      // A look that was turned away is not asked again on its own, for it would take the room of the head.
      try {
        const asked = performance.now();
        if (!await isHead(storage, last.at, 1)) throw RACED;
        await put(HEAD, head);
        late = performance.now() - asked > SLOW;
        break;
      } catch (error) {
        if (error?.code !== 'rate_limited' || tries === 1) throw error;
        await wait(2000 + Math.random() * 2000);
      }
    }
  } catch (error) {
    retire([nameOf(head), ...changed.map(([name]) => name)]); // of a write that failed, unless the head came through
    throw error;
  }
  if (last.before) retire([nameOf(last.before), ...keys(last.before)]);
  return { head, at: head, before: last.head, pages, parts, late };
}

// jump: a panel can be open in two places. Revisions that jump by chance keep one from writing into the pages of the other.
// rest: ms between two saves. A save takes about 17 calls, so with less than this many in a row would have to wait for long.
export async function openStore(bridge, jump = () => Math.floor(Math.random() * 1e6), rest = () => 1800, spare = SPARE, empty = EMPTY) {
  const storage = paced(bridge);
  const retired = new Map(); // save or page to when it goes away, unless a save that stays needs it
  const retire = (names) => { for (const name of names) if (!retired.has(name)) retired.set(name, performance.now() + spare); };
  let last = await load(storage);
  let data = last.data;
  const told = new Set(); // lists that could not be read, and the owner knows it
  function tell(data, how, heads) {
    data.mended = { at: Date.now(), how };
    for (const { check } of heads) told.add(check);
  }
  // Keeps what there is of the lost ones. When nobody can say any more which pages belong together, these are all that no list names.
  async function keepLost(heads) {
    const saves = await savesIn(storage);
    const named = new Set(saves.flatMap(keys));
    const names = [...heads.flatMap((head) => [nameOf(head), ...keys(head)]), ...(saves.torn || !saves.length ? saves.pages.filter((name) => !named.has(name)) : [])];
    if (names.length) await storage.set(LOST, { names: [...new Set([...names, ...namesOf(await getHead(storage, LOST))])].slice(0, mostLost(0)) });
  }
  if (last.lost) await keepLost(last.lost).catch(() => {}); // the first save tries again
  let unread = last.lost;
  let lost = unread && 'some';
  let unsure = false; // whether no village was found. Orca says the same when it cannot read its file, so that is looked at once more.
  let nulls = null; // since when what is there was null at every look
  if (!data) {
    let saved = await getHead(storage, 'village');
    for (let tries = 2; tries && saved != null && !isOld(saved); tries -= 1) { await wait(1000); saved = await getHead(storage, 'village'); }
    if (saved != null && !isOld(saved)) { // it stays as it is
      saved = null;
      unread ??= [];
      lost = 'some';
    }
    if (Number.isFinite(saved?.version) && saved.version !== 1) throw new Error(`village version ${saved.version}`);
    if (saved == null) {
      data = { ...emptyVillage(), version: 2 };
      lost &&= 'all';
      unsure = true;
    } else {
      data = migrate(saved);
      if (!isWhole(saved, data)) tell(data, 'some', []);
      const parts = split(data);
      checkMigration(saved, join(parts));
      try { last = await write(storage, last, parts, retire, jump); } catch (error) {
        // Another panel was first, or it cannot be written now: then the first save tries again.
        last = error === RACED ? await load(storage) : {};
        data = last.data ?? data;
      }
    }
  }
  if (lost) tell(data, lost, unread);

  const lists = new Map(); // see savesIn
  const mine = new Set([last.head?.check, ...(last.head?.past ?? [])]); // heads whose changes are in this panel
  if (!last.head) last = null;
  let next = 0;
  let pending;
  let writing;
  const same = (a, b) => PARTS.every((part) => a[part] === b?.[part]);
  let current = last?.head?.check; // the save this panel went on from last
  // When no village can be read any more, the one in this panel is written anew and whole. So it is when the head is broken
  // and the newest save does not go on from what this panel knows: then this one knows more.
  async function reload(job) {
    const found = await load(storage);
    if (found.head && found.head.check !== found.at?.check && !mine.has(found.head.check) && current && !found.head.past.includes(current)) {
      found.lost = [...(found.lost ?? []), found.head];
      delete found.head;
    }
    if (job.log && found.lost) {
      const unknown = found.lost.filter(({ check }) => !mine.has(check));
      await keepLost(unknown).catch(() => {});
      if (unknown.some(({ check }) => !told.has(check))) tell(job.data, 'some', unknown);
    }
    return found.head || !found.failed ? found : { at: found.at, failed: found.failed, lost: found.lost };
  }
  // What another panel saved while this one wrote its head: it was written over. began: when this one did, from: what it went on from.
  async function writtenOver(began, from) {
    const at = await getHead(storage, HEAD); // before the look, so what is saved from here on is noticed
    for (const one of await savesIn(storage, lists)) if ((one.time >= began || one.past[0] === from?.check) && !mine.has(one.check)) {
      const found = await read(storage, one);
      if (found) return { ...found, at, failed: one.revision };
    }
    return null;
  }
  async function keep(job) {
    // As it is now, and not when it was asked for: another village may have been taken over since.
    let mark;
    const take = () => { job.parts = split(job.data); mark = job.log?.mark(); };
    const done = () => { current = last.head?.check; if (last.head) job.log?.wrote(mark, last.head.check); job.log?.kept(mark); };
    take();
    let began;
    let from;
    const since = nulls;
    nulls = null; // a save that fails for another reason begins the wait anew
    for (let tries = job.log ? 6 : 3; ; tries -= 1) {
      try {
        // A failed call may have reached storage before its reply was lost.
        last ??= await reload(job);
        if (!job.look && same(job.parts, last.parts) && mine.has(last.head?.check)) { done(); return; }
        // Another panel may have saved since. Go on from what is there now.
        if (last.at != null && !await isHead(storage, last.at)) last = await reload(job);
        if (job.log && last.head && !mine.has(last.head.check)) {
          const { mended } = job.data;
          job.log.adopt(structuredClone(last.data), [last.head.check, ...last.head.past]);
          if (mended && !(job.data.mended?.at > mended.at)) job.data.mended = mended; // the last one is told
          for (const check of [last.head.check, ...last.head.past]) mine.add(check);
          take();
        } else if (last.lost) take();
        if (last.head) unsure = false; // the village of 0.1 is in this one, and older
        const isThere = JSON.stringify(last.at) === JSON.stringify(last.head);
        if (isThere && same(job.parts, last.parts)) { done(); return; }
        next = performance.now() + rest();
        began = Date.now();
        from = last.head;
        last = await write(storage, last, job.parts, retire, jump, async ({ check, pages }) => {
          // Before the head, which would hide that village. A list of keys has the pages written just now, or it could not be read.
          if (unsure) {
            const names = await storage.keys();
            if (!names.length) throw new Error('storage could not be read');
            if (names.some(isSave) && !last.lost) throw RACED; // there was a village of 0.2, and nobody looked at that save yet
            const there = [...new Set([...names.filter(isSave), ...(last.lost ?? []).flatMap(keys), 'village'])].filter((name) => names.includes(name));
            // What is there and has no value could not be read, or nothing is all that was saved. What is broken has one.
            const seen = await look(storage, there, key('town', 0, pages.town[0]));
            if (seen.found.size < there.length) {
              if (seen.nulls) nulls = since ?? performance.now();
              if (nulls === null || performance.now() - nulls < empty) throw new Error('storage could not be read');
            }
            // What the last look at the village missed can be read again: then that village opens, and none is written before it.
            // Told from what was read just now, for asked again it may fail again.
            const known = new Set((last.lost ?? []).map(({ check }) => check));
            if ([...seen.found].some(([name, list]) => isSave(name) && valid(list) && !known.has(list.check))) throw RACED;
            const had = { get: async (name) => seen.found.get(name) ?? null };
            for (const one of last.lost ?? []) if (await readPart(had, one, 'town')) throw await read(had, one) ? RACED : PARTLY;
            const saved = seen.found.get('village');
            if (saved != null && isOld(saved)) throw Object.assign(new Error('there was a village'), { saved });
            unsure = false;
          }
          mine.add(check);
          job.log?.wrote(mark, check);
        });
        if (!job.log) return;
        if (last.late) {
          const over = await writtenOver(began, from);
          if (over) { last = over; throw OVER; }
        }
        // One that asked just before this was written may write over it. Panels hear the same things at the same moment, so
        // each waits for a time of its own.
        await new Promise((done) => setTimeout(done, 80 + Math.random() * 200));
        if (!await isHead(storage, last.head)) throw RACED;
        done();
        return true; // the head is the one written here
      } catch (error) {
        if (error.saved && job.log) {
          const older = migrate(error.saved);
          if (!isWhole(error.saved, older)) tell(older, 'some', []);
          unsure = false;
          job.log.adopt(older, []);
          last = null;
          take();
          continue;
        }
        if (error === PARTLY && job.log && tries > 1) { // as when a panel opens: what is left of it, and the changes made here
          const found = await load(storage);
          if (found.data && !found.head) {
            job.log.adopt(structuredClone(found.data), []);
            tell(job.data, 'some', found.lost);
            unsure = false;
          }
          last = null;
          take();
          continue;
        }
        if ((error !== RACED && error !== OVER) || tries === 1) throw error;
        if (error === RACED) last = null;
      }
    }
  }

  // Takes away saves that newer ones go on from, and pages that no save needs.
  // head: the one in storage, when it was looked at just now.
  let swept = 0;
  let held = 0; // how many are kept that could not be read
  async function sweep(head) {
    const time = performance.now();
    const most = head ? mostSpare(keys(head).length, held) : 0;
    if (time < swept && [...retired.values()].filter((due) => due <= time + spare).length <= most) return;
    swept = time + spare / 2;
    head ??= await getHead(storage, HEAD);
    if (!valid(head)) return; // as long as nobody knows what is needed
    const names = await storage.keys();
    const saves = names.filter(isSave);
    for (const name of [...lists.keys()]) if (!saves.includes(name)) lists.delete(name);
    for (const name of saves) if (!lists.has(name)) lists.set(name, await getHead(storage, name));
    const [parent, ...older] = head.past;
    const needed = new Set([nameOf(head), ...keys(head)]);
    for (const [name, list] of lists) if (valid(list)) {
      if (older.includes(list.check)) retire([name, ...keys(list)]);
      // One that no save goes on from was written over, or is just being written.
      else if (list.check === parent || !(retired.get(name) <= time)) for (const one of [name, ...keys(list)]) needed.add(one);
      if (list.check !== parent && list.check !== head.check && !retired.has(name)) retired.set(name, time + STRAY * spare);
    }
    const lost = names.includes(LOST) ? namesOf(await getHead(storage, LOST)).filter((name) => names.includes(name) && !needed.has(name)).slice(0, mostLost(keys(head).length)) : [];
    for (const name of lost) needed.add(name);
    held = lost.length;
    for (const name of names) if ((isPage(name) || isSave(name)) && !retired.has(name)) retired.set(name, time + STRAY * spare);
    for (const name of [...retired.keys()]) if ((needed.has(name) && isPage(name)) || name === nameOf(head) || !names.includes(name)) retired.delete(name);
    const going = [...retired].filter(([name]) => !needed.has(name)).sort(([, a], [, b]) => a - b);
    const now = performance.now();
    const over = going.filter(([, due]) => due <= now + spare).length - mostSpare(keys(head).length, held);
    // The list before its pages.
    for (const [name] of going.filter(([, due], i) => due <= now || i < over).sort(([a], [b]) => isSave(b) - isSave(a))) {
      await storage.delete(name);
      retired.delete(name);
    }
  }
  async function drain() {
    while (pending) {
      const delay = next - performance.now();
      if (delay > 0) await wait(Math.ceil(delay));
      writing = pending;
      pending = null;
      try {
        const looked = await keep(writing);
        await sweep(looked && last.head);
        writing.resolve();
      } catch (error) {
        last = null;
        await sweep().catch(() => {}); // what was written in vain would only take room
        writing.reject(error);
      } finally { writing = null; }
    }
  }

  return {
    data,
    // log: takes over the village another panel saved, into the same data, see log.mjs. Without it the last one stays.
    // look: asks for that also when nothing changed here.
    async save(data, { log, look = false } = {}) {
      const parts = split(data);
      if (!look && !pending && !writing && same(parts, last?.parts)) return;
      if (!pending && writing && same(parts, writing.parts)) return writing.promise;
      if (pending) {
        Object.assign(pending, { data, log, look: look || pending.look });
        return pending.promise;
      }
      pending = { ...Promise.withResolvers(), data, parts, log, look };
      const { promise } = pending;
      if (!writing) drain();
      return promise;
    },
  };
}

// Keeps single values. The last wish for a key is the one that stays, however slow or in vain the writes before it were.
// changed() is called after every write, so whoever shows failed() can look again.
export function keeper(storage, changed) {
  const wishes = new Map(); // key to a value that is not saved yet
  const failed = new Set(); // keys that could not be saved, until they are
  const busy = new Set();
  const keep = async (key) => {
    if (busy.has(key)) return;
    busy.add(key);
    while (wishes.has(key)) {
      const value = wishes.get(key);
      try {
        await storage.set(key, value);
        failed.delete(key);
        if (wishes.get(key) === value) wishes.delete(key);
      } catch {
        failed.add(key);
        if (wishes.get(key) === value) break; // a newer wish is tried at once
      }
    }
    busy.delete(key);
    changed();
  };
  return {
    keep(key, value) { wishes.set(key, value); keep(key); },
    again() { for (const key of failed) keep(key); },
    failed: () => failed.size > 0,
  };
}
