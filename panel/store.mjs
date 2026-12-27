// Keeps two complete villages in the plugin's storage, sharing the pages that didn't change.
import { checkMigration, checkVillage, migrate } from './migrate.mjs';
import { emptyVillage } from './village.mjs';

const HEAD = 'v2.head';
const BACK = 'v2.previous';
const PARTS = ['town', 'notes', 'log'];
const key = (part, i, revision) => `v2.${part}.${i}.${revision}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MOST_CALLS = 100; // in ten seconds. Orca allows 120 for all panels of a plugin together.
const SPARE = 10000; // ms a page stays when no head tells of it any more: a head another panel is just writing may
// How many such pages at most. Orca keeps five megabytes for a plugin, and a village needs its pages three times while it is saved.
const mostSpare = (pages) => Math.max(0, Math.min(30, 120 - 3 * pages));
const STRAY = 6; // times as long for one found at the start, which another panel may have written for its next head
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
    keys: async () => (storage.keys ? call('keys') : []),
  };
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

function join(parts) {
  const data = { ...JSON.parse(parts.town), ...JSON.parse(parts.log) };
  const notes = JSON.parse(parts.notes);
  if (notes.length !== data.residents.length) throw new Error('missing village notes');
  data.residents.forEach((r, i) => { r.notes = notes[i]; });
  checkVillage(data);
  return data;
}

// Detect torn writes, including a head pointing to the wrong generation.
function checksum(text) {
  let sum = 2166136261;
  for (let i = 0; i < text.length; i += 1) sum = Math.imul(sum ^ text.charCodeAt(i), 16777619);
  return sum >>> 0;
}

// past: the heads this one goes on from, the newest first. Whoever saved one that is not among them was written over.
const checkOf = ({ revision, pages, sums, past }) => checksum(JSON.stringify([revision, pages, sums, past]));

function valid(head) {
  if (head?.version > 2) throw new Error(`village version ${head.version}`);
  return head?.version === 2 && Number.isSafeInteger(head.revision) &&
    PARTS.every((part) => Number.isInteger(head.sums?.[part]) && Array.isArray(head.pages?.[part]) && head.pages[part].length &&
      head.pages[part].every((n) => Number.isSafeInteger(n) && n > 0 && n <= head.revision)) &&
    head.check === checkOf(head);
}

const keys = (head) => PARTS.flatMap((part) => head.pages[part].map((n, i) => key(part, i, n)));

async function read(storage, head) {
  if (!head) return null;
  const pages = {};
  const parts = {};
  for (const part of PARTS) {
    pages[part] = [];
    for (const [i, n] of head.pages[part].entries()) {
      const text = await storage.get(key(part, i, n));
      if (typeof text !== 'string') return null;
      pages[part].push(text);
    }
    parts[part] = pages[part].join('');
    if (checksum(parts[part]) !== head.sums[part]) return null;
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
const isHead = async (storage, head, tries) => JSON.stringify(await getHead(storage, HEAD, tries) ?? null) === JSON.stringify(head ?? null);

const UNREADABLE = new Error('unreadable village');

// at: what stood in the place of the head, whether it could be used or not.
async function load(storage, tries = 4) {
  const head = await getHead(storage, HEAD);
  const previous = await getHead(storage, BACK);
  const backup = valid(previous) ? previous : null;
  const primary = valid(head) ? head : null;
  const current = await read(storage, primary);
  if (current) return { ...current, backup, at: head };
  // Its pages may be gone because another panel saved meanwhile.
  if (primary && tries > 1 && !await isHead(storage, head)) return load(storage, tries - 1);
  const restored = await read(storage, backup);
  if (restored) return { ...restored, backup, at: head, failed: primary?.revision, torn: true };
  // Without a head nothing was ever finished here, and the village of before is still whole.
  if (head != null) throw Object.assign(UNREADABLE, { revision: Math.max(primary?.revision ?? 0, backup?.revision ?? 0), at: head });
  return { at: head };
}

const RACED = new Error('another panel saved meanwhile');

// before: called with the head just before it is written, for the reply may be lost.
async function write(storage, last, parts, retired, jump, before) {
  const revision = Math.max(last.head?.revision ?? 0, last.failed ?? 0) + 1 + jump();
  const pages = {};
  const head = { version: 2, revision, pages: {}, sums: {} };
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
    throw (name === HEAD || name === BACK) && valid(stored) ? RACED : new Error(`incomplete write: ${name}`);
  }
  // Pages that no head tells of go away, those of a write that fails as well.
  for (const name of [...changed.map(([page]) => page), ...(last.backup ? keys(last.backup) : [])]) if (!retired.has(name)) retired.set(name, null);
  for (const [name, text] of changed) await put(name, text);
  // The other one may take away pages this head shares, so this is asked again at the last moment.
  const alone = async (tries) => { if (!await isHead(storage, last.at, tries)) throw RACED; };
  await alone();
  // On the first save the verified pages themselves are the only fallback.
  const backup = last.head ?? head;
  if (JSON.stringify(backup) !== JSON.stringify(last.backup)) await put(BACK, backup);
  before?.(head);
  // Nothing may take long between the last look and the head: it would write over what was saved meanwhile.
  for (let tries = 5; ; tries -= 1) {
    await storage.room(3);
    // A look that was turned away is not asked again on its own, for it would take the room of the head.
    try { await alone(1); await put(HEAD, head); break; } catch (error) {
      if (error?.code !== 'rate_limited' || tries === 1) throw error;
      await wait(2000 + Math.random() * 2000);
    }
  }
  return { head, at: head, backup, pages, parts };
}

// jump: a panel can be open in two places. Revisions that jump by chance keep one from writing into the pages of the other.
// rest: ms between two saves. A save takes about 17 calls, so with less than this many in a row would have to wait for long.
export async function openStore(bridge, jump = () => Math.floor(Math.random() * 1e6), rest = () => 1800, spare = SPARE) {
  const storage = paced(bridge);
  const retired = new Map(); // page to when it was first seen that no head tells of it
  let last = await load(storage);
  let data = last.data;
  if (!data) {
    const saved = await storage.get('village');
    if (saved != null && saved.version !== 1) throw new Error(`village version ${saved.version}`);
    if (saved == null) data = { ...emptyVillage(), version: 2 };
    else {
      data = migrate(saved);
      const parts = split(data);
      checkMigration(saved, join(parts));
      try { last = await write(storage, last, parts, retired, jump); } catch (error) {
        if (error !== RACED) throw error;
        last = await load(storage); // another panel was first
        data = last.data;
      }
    }
  }

  // A panel that was closed left pages behind.
  const known = [last.head, last.backup].filter(Boolean).flatMap(keys);
  for (const name of await storage.keys().catch(() => [])) if (!known.includes(name) && /^v2\.(town|notes|log)\.\d+\.\d+$/.test(name)) retired.set(name, performance.now() + (STRAY - 1) * spare);

  const mine = new Set([last.head?.check]); // heads this panel wrote or began with
  let next = 0;
  let pending;
  let writing;
  const same = (a, b) => PARTS.every((part) => a[part] === b?.[part]);
  // When neither village can be read any more, the one in this panel is written anew and whole.
  // Not at the first look: it may have been a bad moment, and another panel may have saved more than this one knows.
  async function reload(job) {
    for (let tries = 3; ; tries -= 1) {
      try { return await load(storage); } catch (error) {
        if (error !== UNREADABLE || !job.log) throw error;
        if (tries === 1) return { at: error.at, failed: error.revision, torn: true };
        await wait(1000);
      }
    }
  }
  async function keep(job) {
    // As it is now, and not when it was asked for: another village may have been taken over since.
    let mark;
    const take = () => { job.parts = split(job.data); mark = job.log?.mark(); };
    const done = () => { if (last.head) job.log?.wrote(mark, last.head.check); job.log?.kept(mark); };
    take();
    for (let tries = job.log ? 6 : 3; ; tries -= 1) {
      try {
        // A failed call may have reached storage before its reply was lost.
        last ??= await reload(job);
        if (!job.look && same(job.parts, last.parts) && mine.has(last.head?.check)) { done(); return; }
        // Another panel may have saved since. Go on from what is there now.
        if (last.head && !await isHead(storage, last.head)) last = await reload(job);
        if (job.log && last.head && !last.torn && !mine.has(last.head.check)) {
          job.log.adopt(structuredClone(last.data), [last.head.check, ...(last.head.past ?? [])]);
          mine.add(last.head.check);
          take();
        }
        if (same(job.parts, last.parts)) { done(); return; }
        next = performance.now() + rest();
        last = await write(storage, last, job.parts, retired, jump, ({ check }) => { mine.add(check); job.log?.wrote(mark, check); });
        if (!job.log) return;
        // One that asked just before this was written may write over it. Panels hear the same things at the same moment, so
        // each waits for a time of its own.
        await new Promise((done) => setTimeout(done, 80 + Math.random() * 200));
        if (!await isHead(storage, last.head)) throw RACED;
        done();
        return true; // both heads are the ones written here
      } catch (error) {
        if (error !== RACED || tries === 1) throw error;
        last = null;
      }
    }
  }
  // heads: both, when they were looked at just now.
  async function sweep(heads) {
    if (!retired.size) return;
    const used = new Set((heads ?? [await getHead(storage, HEAD), await getHead(storage, BACK)]).filter(valid).flatMap(keys));
    const time = performance.now();
    for (const [name, since] of retired) {
      if (!used.has(name)) {
        if (since === null && spare) retired.set(name, time);
        if (spare && (since === null || time - since < spare)) continue;
        await storage.delete(name);
      }
      retired.delete(name);
    }
    const kept = [...retired].filter(([, since]) => since <= time).sort(([, a], [, b]) => a - b);
    for (const [name] of kept.slice(0, Math.max(0, kept.length - mostSpare(used.size / 2)))) {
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
        await sweep(looked && [last.head, last.backup]);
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
