// One step for each old version. Only the store reads or writes anything.
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const count = (value) => Object.keys(value ?? {}).length;

export function checkVillage(data) {
  if (data.version !== 2) throw new Error(`village version ${data.version}`);
  if (!record(data.seen) || !Array.isArray(data.residents) ||
      !data.residents.every((r) => record(r) && Array.isArray(r.notes)) ||
      !Number.isSafeInteger(data.next) || data.next < 1 ||
      !Number.isSafeInteger(data.cleared) || data.cleared < 0) throw new Error('invalid village');
}

function fromOne(data) {
  const village = { seen: {}, residents: [], cleared: 0, ...data, version: 2 };
  if (!('next' in village) && Array.isArray(village.residents)) {
    village.next = 1;
    for (const resident of village.residents) {
      const id = /^r(\d+)$/.exec(resident?.id);
      if (id) village.next = Math.max(village.next, Number(id[1]) + 1);
    }
  }
  return village;
}

function counts({ residents = [], teams, pairs, ties }) {
  return [residents.length, residents.filter((r) => r.look).length,
    residents.reduce((n, r) => n + r.notes.length, 0), count(teams), count(pairs), count(ties)];
}

export function checkMigration(before, after) {
  if (counts(before).join() !== counts(after).join()) throw new Error('incomplete village migration');
}

const steps = { 1: fromOne };

export function migrate(saved) {
  let data = structuredClone(saved);
  while (data.version < 2 && Object.hasOwn(steps, data.version)) data = steps[data.version](data);
  checkVillage(data);
  return data;
}
