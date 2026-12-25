// Keeps the village in the plugin's own storage. storage = { get(key), set(key, value) }, like orca.storage.
import { emptyVillage } from './village.mjs';

const KEY = 'village';

export async function openStore(storage) {
  const saved = await storage.get(KEY);
  // Never write over a village this version cannot read.
  if (saved && saved.version !== 1) throw new Error(`village version ${saved.version}`);
  let last = JSON.stringify(saved);
  let wanted = null;
  let writing = false;
  return {
    data: saved ?? emptyVillage(),
    // Writes only what changed, one after another, so an older state never lands on a newer one.
    async save(data) {
      wanted = JSON.stringify(data);
      if (writing) return;
      writing = true;
      try {
        while (wanted !== last) {
          const text = wanted;
          await storage.set(KEY, JSON.parse(text));
          last = text;
        }
      } finally { writing = false; }
    },
  };
}
