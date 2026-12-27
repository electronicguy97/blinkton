// Keeps the village in the plugin's own storage. storage = { get(key), set(key, value) }, like orca.storage.
import { emptyVillage } from './village.mjs';

const KEY = 'village';

export async function openStore(storage) {
  const saved = await storage.get(KEY);
  // Never write over a village this version cannot read.
  if (saved && saved.version !== 1) throw new Error(`village version ${saved.version}`);
  let last = JSON.stringify(saved);
  let wanted = null;
  let writing = null; // the promise of the writes that go on
  async function write() {
    try {
      while (wanted !== last) {
        const text = wanted;
        await storage.set(KEY, JSON.parse(text));
        last = text;
      }
    } finally { writing = null; }
  }
  return {
    data: saved ?? emptyVillage(),
    // Writes only what changed, one after another, so an older state never lands on a newer one. Done when this one is saved.
    async save(data) {
      wanted = JSON.stringify(data);
      if (writing || wanted !== last) await (writing ??= write());
    },
  };
}

// Keeps single values. The last wish for a key is the one that stays, however slow or in vain the writes before it were.
export function keeper(storage) {
  const wishes = new Map(); // key to a value that is not saved yet
  const busy = new Set();
  const keep = async (key) => {
    if (busy.has(key)) return;
    busy.add(key);
    try {
      while (wishes.has(key)) {
        const value = wishes.get(key);
        await storage.set(key, value);
        if (wishes.get(key) === value) wishes.delete(key);
      }
    } finally { busy.delete(key); }
  };
  return {
    keep(key, value) { wishes.set(key, value); return keep(key); },
    again: () => Promise.all([...wishes.keys()].map(keep)), // whatever could not be saved
    waits: () => wishes.size > 0,
  };
}
