// Keeps two complete villages in the plugin's storage, sharing the pages that didn't change.
import { checkMigration, checkVillage, migrate } from './migrate.mjs';
import { emptyVillage } from './village.mjs';

const HEAD = 'v2.head';
const BACK = 'v2.previous';
const PARTS = ['town', 'notes', 'log'];
const key = (part, i, revision) => `v2.${part}.${i}.${revision}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A large save can take many bridge messages even with a second between saves.
function paced(storage) {
  const sent = [];
  async function call(method, ...args) {
    if (sent.length === 120) {
      const delay = sent.shift() + 10000 - performance.now();
      if (delay > 0) await wait(Math.ceil(delay));
    }
    sent.push(performance.now());
    return storage[method](...args);
  }
  return {
    get: (key) => call('get', key),
    set: (key, value) => call('set', key, value),
    delete: (key) => call('delete', key),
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

function valid(head) {
  if (head?.version > 2) throw new Error(`village version ${head.version}`);
  return head?.version === 2 && Number.isSafeInteger(head.revision) &&
    PARTS.every((part) => Number.isInteger(head.sums?.[part]) && Array.isArray(head.pages?.[part]) && head.pages[part].length &&
      head.pages[part].every((n) => Number.isSafeInteger(n) && n > 0 && n <= head.revision)) &&
    head.check === checksum(JSON.stringify([head.revision, head.pages, head.sums]));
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

async function load(storage) {
  // A JSON-backed store can reject a torn head before returning its value.
  // Other read failures must not turn into a rollback.
  async function getHead(name) {
    try { return await storage.get(name); }
    catch (error) {
      if (error instanceof SyntaxError) return {};
      throw error;
    }
  }
  const head = await getHead(HEAD);
  const previous = await getHead(BACK);
  const backup = valid(previous) ? previous : null;
  const primary = valid(head) ? head : null;
  const current = await read(storage, primary);
  if (current) return { ...current, backup };
  const restored = await read(storage, backup);
  if (restored) return { ...restored, backup, failed: primary?.revision };
  if (head != null || previous != null) throw new Error('unreadable village');
  return {};
}

async function write(storage, last, parts, retired, jump) {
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
  head.check = checksum(JSON.stringify([revision, head.pages, head.sums]));
  // The head is ASCII. Orca counts eight bytes per number.
  if (JSON.stringify(head).length > 49152 || keys(head).length * 8 + 256 > 49152) throw new Error('village head too large');

  async function put(name, value) {
    await storage.set(name, value);
    const stored = await storage.get(name);
    if (stored !== value && JSON.stringify(stored) !== JSON.stringify(value)) throw new Error(`incomplete write: ${name}`);
  }
  for (const [name, text] of changed) await put(name, text);
  // On the first save the verified pages themselves are the only fallback.
  const backup = last.head ?? head;
  if (JSON.stringify(backup) !== JSON.stringify(last.backup)) await put(BACK, backup);
  await put(HEAD, head);

  if (last.backup) {
    const keep = new Set([...keys(head), ...keys(backup)]);
    for (const name of keys(last.backup)) if (!keep.has(name)) retired.add(name);
  }
  return { head, backup, pages, parts };
}

// jump: a panel can be open in two places. Revisions that jump by chance keep one from writing into the pages of the other.
export async function openStore(bridge, jump = () => Math.floor(Math.random() * 1e6)) {
  const storage = paced(bridge);
  const retired = new Set();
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
      last = await write(storage, last, parts, retired, jump);
    }
  }

  let next = 0;
  let pending;
  let writing;
  const same = (a, b) => PARTS.every((part) => a[part] === b?.[part]);
  async function drain() {
    while (pending) {
      const delay = next - performance.now();
      if (delay > 0) await wait(Math.ceil(delay));
      writing = pending;
      pending = null;
      try {
        // A failed call may have reached storage before its reply was lost.
        last ??= await load(storage);
        if (!same(writing.parts, last.parts)) {
          next = performance.now() + 1000;
          // Another panel may have saved since. Go on from what is there now.
          if (last.head && JSON.stringify(await storage.get(HEAD)) !== JSON.stringify(last.head)) last = await load(storage);
          last = await write(storage, last, writing.parts, retired, jump);
        }
        for (const name of retired) {
          await storage.delete(name);
          retired.delete(name);
        }
        writing.resolve();
      } catch (error) {
        last = null;
        writing.reject(error);
      } finally { writing = null; }
    }
  }

  return {
    data,
    async save(data) {
      const parts = split(data);
      if (!pending && !writing && same(parts, last?.parts)) return;
      if (!pending && writing && same(parts, writing.parts)) return writing.promise;
      if (pending) {
        pending.parts = parts;
        return pending.promise;
      }
      pending = { ...Promise.withResolvers(), parts };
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
