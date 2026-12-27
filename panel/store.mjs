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
        try {
          await storage.set(KEY, JSON.parse(text));
          last = text;
        } catch (error) { if (wanted === text) throw error; } // a newer state is tried at once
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
