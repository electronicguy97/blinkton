import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { migrate } from '../panel/migrate.mjs';
import { openStore as openAnywhere } from '../panel/store.mjs';
import { createVillage as villageOf } from '../panel/village.mjs';

const openStore = (storage) => openAnywhere(storage, () => 0); // revisions that can be told in advance

// Load the release, including its imports, without a second checkout.
const modules = new Map();
function release(file) {
  if (modules.has(file)) return modules.get(file);
  const code = execFileSync('git', ['show', `v0.1.0:${file}`], { encoding: 'utf8', windowsHide: true, cwd: new URL('..', import.meta.url) });
  const source = code.replace(/from '(\.\/.+?\.mjs)'/g, (_, name) => `from '${release(posix.join(posix.dirname(file), name))}'`);
  modules.set(file, 'data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  return modules.get(file);
}
const old = await import(release('panel/store.mjs'));
const { createVillage } = await import(release('panel/village.mjs'));

function town(bots, days = 1) {
  const village = createVillage();
  for (let i = 0; i < bots; i += 1) village.place({ home: 'home-' + i, name: '봇 ' + i, bot: true });
  for (let work = 0; work < days * 3; work += 1) {
    const at = Date.UTC(2026, 0, 1) + work * 8 * 3600000;
    for (let i = 0; i < bots; i += 1) {
      const key = `session-${i}-${work}`.padEnd(36, 'a');
      village.agent({ home: 'home-' + i, key, pane: `structured-agent-session-${key}:${key}`, state: 'done', at, since: at, outcome: work % 2 ? 'done' : 'failed' });
    }
  }
  if (bots) {
    village.join('r1', 'new');
    village.rename('t1', '별');
  }
  if (bots > 1) village.letters([{ n: 1, from: 'home-0', to: 'home-1', kind: 'ask', at: 1000 }], 1000);
  return JSON.parse(JSON.stringify(village.data));
}

// Same accounting as Orca 1.4.321.
function size(value) {
  if (value == null || typeof value === 'boolean') return 1;
  if (typeof value === 'number') return 8;
  if (typeof value === 'string') return Buffer.byteLength(value);
  if (Array.isArray(value)) return value.reduce((n, item) => n + size(item), 8);
  return Object.entries(value).reduce((n, [k, v]) => n + k.length + size(v), 8);
}

function memory(seed = {}, stop = 0, after = false) {
  const values = structuredClone(seed);
  const changes = [];
  const calls = [];
  function change(key, value) {
    assert.ok(key.startsWith('v2.'));
    calls.push(key);
    changes.push(key);
    if (!after && changes.length === stop) throw new Error('cut');
    if (value === undefined) delete values[key];
    else {
      assert.ok(size(value) <= 49152 && Buffer.byteLength(JSON.stringify(value)) <= 49152);
      values[key] = structuredClone(value);
    }
    if (after && changes.length === stop) throw new Error('cut');
  }
  return {
    values, changes, calls,
    async get(key) { calls.push(key); return structuredClone(values[key]); },
    async set(key, value) { change(key, value); },
    async delete(key) { change(key); },
    async keys() { return Object.keys(values); },
  };
}

const read = async (storage) => (await openStore(storage)).data;
const atOnce = (storage, jump = () => 0) => openAnywhere(storage, jump, undefined, 0); // takes pages away as soon as no head tells of them

export default (test) => {
  for (const n of [0, 1, 40]) test(`0.1.0의 봇 ${n}개를 옮겨도 두 판 모두 다시 열린다`, async () => {
    const village = town(n, n === 40 ? 30 : 1);
    village.moved = ['r1'];
    village.runsCounted = { moved: [3] };
    if (n) {
      const one = village.residents[0];
      one.moved = { runsCounted: 4 };
      one.look.runsCounted = 5;
      one.notes[0].moved = { runsCounted: 6 };
      village.teams.t1.moved = true;
    }
    const storage = memory({ language: 'ko', sky: 'now' });
    await (await old.openStore({ get: storage.get, set: (k, v) => { storage.values[k] = v; } })).save(village);
    const expected = { ...village, version: 2 };
    assert.deepEqual(await read(storage), expected);
    assert.equal(storage.changes.at(-1), 'v2.head');
    if (n === 40) assert.ok(storage.values['v2.head'].pages.notes.length > 1);
    const again = await openStore(storage);
    assert.deepEqual(again.data, expected);
    storage.changes.length = 0;
    await again.save(again.data);
    assert.deepEqual(storage.changes, []);
    assert.deepEqual((await old.openStore(storage)).data, village);
    storage.values.village.cleared += 1;
    assert.deepEqual(await read(storage), expected);
  });

  test('한 봇의 쪽지와 새 칸, 기록도 나누고 끝의 한 쪽만 바뀌면 그 쪽만 쓴다', async () => {
    const village = town(1);
    const text = '🌙가"\\'.repeat(15000);
    village.places = { beds: text };
    village.residents[0].notes[0].moved = text;
    village.links = [text];
    const storage = memory({ village });
    const store = await openStore(storage);
    const { pages } = storage.values['v2.head'];
    for (const part of ['town', 'notes', 'log']) assert.ok(pages[part].length > 1);
    assert.deepEqual(await read(storage), { ...village, version: 2 });
    storage.changes.length = 0;
    store.data.residents[0].notes.push({ at: 8 });
    await store.save(store.data);
    const changed = storage.changes.filter((k) => !/^v2\.(save|head)/.test(k));
    assert.deepEqual(changed, [`v2.notes.${pages.notes.length - 1}.2`]);
    assert.deepEqual(await read(storage), store.data);
  });

  test('빠진 칸은 채우고 같은 봇 번호를 또 쓰지 않는다', async () => {
    const saved = Object.freeze({ version: 1, residents: [{ id: 'r7', notes: [] }] });
    assert.deepEqual(migrate(saved), { ...saved, version: 2, next: 8, cleared: 0, seen: {} });
    assert.deepEqual(await read(memory({ village: { version: 1 } })), { version: 2, next: 1, cleared: 0, seen: {}, residents: [] });
  });

  test('0.1의 자료에서 틀린 칸을 빼고 옮겼으면 일부를 읽지 못했다고 하고, 멀쩡하면 아무 말도 하지 않는다', async () => {
    const whole = () => ({ ...town(2), version: 1 });
    const spoil = {
      'a field of a bot': (village) => { village.residents[0].nick = 5; },
      'a look': (village) => { village.residents[0].look = 'red'; },
      'a bot': (village) => { village.residents.push({ name: 'x', notes: [] }); },
      'a bot twice': (village) => { village.residents.push({ ...village.residents[0] }); },
      'the notes of a bot': (village) => { village.residents[0].notes = 'torn'; },
      'a note': (village) => { village.residents[0].notes.push('torn'); },
      'the time of a note': (village) => { village.residents[0].notes.push({ outcome: 'done', at: 'noon' }); },
      'the number of cleared notes': (village) => { village.cleared = '7'; },
      'a pair': (village) => { village.pairs = { 'r1 r2': { asks: 'x' } }; },
      'the talk of a pair': (village) => { village.pairs = { 'r1 r2': { asks: 1, talk: 'x', at: 1 } }; },
      'the teams': (village) => { village.teams = []; },
      'all bots': (village) => { village.residents = 'torn'; },
    };
    for (const [what, change] of Object.entries(spoil)) {
      const village = whole();
      change(village);
      const storage = memory({ village });
      const { mended } = await read(storage);
      assert.equal(mended?.how, 'some', what);
      assert.deepEqual((await read(storage)).mended, mended, what); // told once, and kept with the village
      assert.deepEqual(storage.values.village, village);
    }
    const plain = {
      'nothing special': () => {},
      'no time': (village) => { village.residents[0].notes.push({ outcome: null, at: null }, { outcome: 'done' }); },
      'fields without a value': (village) => { Object.assign(village.residents[0], { auto: null, team: null, nick: null, look: null, home: null }); },
      'missing fields': (village) => { for (const name of ['next', 'cleared', 'seen']) delete village[name]; },
      'a number that is too low': (village) => { village.next = 1; },
      'unknown fields': (village) => { village.later = { a: [1] }; },
    };
    for (const [what, change] of Object.entries(plain)) {
      const village = whole();
      change(village);
      assert.equal((await read(memory({ village }))).mended, undefined, what);
    }
  });

  // saved-0.2.json is what 0.2 saved, of bots that never were. It stays as it is: every later version has to open it.
  // values: the storage, village: what was in it, before: the same one save earlier.
  test('0.2가 저장한 견본을 그대로 열고, 머리나 마지막 저장본이 깨졌어도 열며, 이어서 저장한다', async () => {
    const sample = async () => JSON.parse(await readFile(new URL('./saved-0.2.json', import.meta.url), 'utf8'));
    const { values, village, before } = await sample();
    const head = values['v2.head'];
    assert.ok(head.pages.log.length > 1 && head.past.length > 1 && values[`v2.save.${head.revision}`]);
    const storage = memory(values);
    const store = await openStore(storage);
    assert.deepEqual(store.data, village);
    assert.deepEqual(storage.changes, []);
    const opened = villageOf(store.data);
    assert.deepEqual(opened.people().map(({ name, team, notes }) => [name, team, notes.length]), [['Hazel', 't3', 4], ['토리', 't3', 6], ['Pebble', 't2', 6], ['구름이', null, 4]]);
    opened.agent({ home: 'home-1', key: 'later', pane: 'later', state: 'done', outcome: 'failed', at: village.countedAt + 9e8, since: village.countedAt + 9e8 });
    await store.save(opened.data);
    const { mended, ...again } = await read(storage);
    assert.deepEqual([again, mended], [JSON.parse(JSON.stringify(opened.data)), undefined]);
    assert.deepEqual(storage.values.village, values.village);
    for (const name of values['v2.lost'].names) assert.deepEqual(storage.values[name], values[name]);
    // Without its head, and without the last save.
    const torn = memory({ ...values, 'v2.head': 'torn' });
    assert.deepEqual(await read(torn), village);
    const { [`v2.notes.0.${head.pages.notes[0]}`]: _, ...rest } = values;
    const { mended: told, ...older } = await read(memory(rest));
    assert.deepEqual([older, told.how], [before, 'some']);
  });

  test('더 새 판이면 아무것도 쓰지 않는다', async () => {
    for (const version of [3, 2]) {
      const storage = memory({ village: { version } });
      await assert.rejects(openStore(storage), /version/);
      assert.deepEqual(storage.changes, []);
    }
    const storage = memory({ village: town(1) });
    await openStore(storage);
    storage.values['v2.head'].version = 3;
    storage.changes.length = 0;
    await assert.rejects(openStore(storage), /version 3/);
    assert.deepEqual(storage.changes, []);
  });

  test('처음 옮길 때 쓰기마다 끊기거나 실패해도 원본과 다시 연 마을이 온전하다', async () => {
    const seed = { village: town(2) };
    const full = memory(seed);
    const expected = await read(full);
    for (let i = 1; i <= full.changes.length; i += 1) for (const after of [false, true]) {
      const storage = memory(seed, i, after);
      assert.deepEqual(await read(storage), expected); // it opens, and the next save writes it
      assert.deepEqual(await read(memory(storage.values)), expected);
      assert.deepEqual((await old.openStore(storage)).data, seed.village);
    }
  });

  test('쓰기와 지우기마다 끊기거나 실패해도 앞뒤 마을 중 하나만 열린다', async () => {
    const seed = memory({ village: town(2) });
    const change = (n) => {
      const village = town(2);
      village.cleared = n;
      village.residents[0].notes.push({ at: n });
      village.seen.extra = { at: n };
      return { ...village, version: 2 };
    };
    const before = change(1);
    const after = change(2);
    await (await atOnce(seed)).save(before);
    const full = memory(seed.values);
    await (await atOnce(full)).save(after);
    const at = full.changes.indexOf('v2.head') + 1;
    assert.ok(at > 1 && at < full.changes.length);
    assert.deepEqual(await read(full), after);
    for (const key of full.changes.slice(at)) assert.ok(!(key in full.values));
    for (let i = 1; i <= full.changes.length; i += 1) for (const cut of [false, true]) {
      const storage = memory(seed.values, i, cut);
      await assert.rejects((await atOnce(storage)).save(after), /cut/);
      assert.deepEqual(await read(memory(storage.values)), i > at || (i === at && cut) ? after : before);
    }
    for (const key of ['v2.head', 'v2.notes.0.3']) {
      const broken = memory(full.values);
      broken.values[key] = key === 'v2.head' ? { ...broken.values[key], check: -1 } : '[]';
      const { mended, ...found } = await read(broken);
      assert.deepEqual([found, mended?.how], key === 'v2.head' ? [after, undefined] : [before, 'some']); // of a torn head the list is still there
    }
  });

  test('지우다 실패하면 다음 저장에서 남은 옛 쪽만 지운다', async () => {
    const storage = memory({ village: town(1) });
    const one = await atOnce(storage);
    await one.save({ ...one.data, cleared: 1 });
    const two = await atOnce(storage);
    const next = { ...two.data, cleared: 2 };
    const remove = storage.delete;
    storage.delete = () => { throw new Error('full'); };
    await assert.rejects(two.save(next), /full/);
    storage.changes.length = 0;
    storage.delete = remove;
    await two.save(next);
    assert.deepEqual(storage.changes, ['v2.save.1', 'v2.town.0.1']);
    assert.deepEqual(await read(storage), next);
  });

  test('쓰다 깨진 쪽은 공개하지 않고, 머리만 깨지면 방금 쓴 마을이 열린다', async () => {
    const seed = memory({ village: town(1) });
    const before = await read(seed);
    for (const name of ['v2.town.0.2', 'v2.head']) {
      const storage = memory(seed.values);
      const store = await openStore(storage);
      const set = storage.set;
      storage.set = (k, v) => set(k, k === name ? 'broken' : v);
      await assert.rejects(store.save({ ...before, cleared: 1 }), /incomplete/);
      if (name !== 'v2.head') assert.ok(!storage.changes.includes('v2.head'));
      assert.deepEqual(await read(storage), name === 'v2.head' ? { ...before, cleared: 1 } : before);
    }
  });

  test('머리의 JSON이 깨지면 마지막 판을 목록에서 찾아 읽고, 읽기 자체가 실패하면 되돌리지 않는다', async () => {
    const storage = memory({ village: town(1) });
    const store = await openStore(storage);
    await store.save({ ...store.data, cleared: 7 });
    const get = storage.get;
    storage.changes.length = 0;
    storage.get = (key) => key === 'v2.head' ? JSON.parse('{') : get(key);
    assert.deepEqual(await read(storage), { ...store.data, cleared: 7 });
    storage.get = (key) => key === 'v2.head' ? Promise.reject(new Error('timeout')) : get(key);
    await assert.rejects(openStore(storage), /timeout/);
    assert.deepEqual(storage.changes, []);
  });

  test('앞선 저장이 막혀도 성공이라 하지 않고 다음 저장에서 다시 쓴다', async () => {
    const storage = memory({}, 1);
    const store = await openStore(storage);
    const first = store.save(store.data);
    const same = store.save(store.data);
    store.data.cleared = 2;
    const second = store.save(store.data);
    await Promise.all([assert.rejects(first, /cut/), assert.rejects(same, /cut/)]);
    await second;
    assert.deepEqual(await read(storage), store.data);
  });

  test('몰아친 저장은 첫 것과 마지막 것만 쓰고 실제로 쓸 때까지 기다린다', async () => {
    const storage = memory();
    const store = await openStore(storage);
    const saved = [];
    const times = [];
    const set = storage.set;
    storage.set = async (k, v) => {
      if (k.startsWith('v2.town.')) {
        times.push(performance.now());
        saved.push(JSON.parse(v).cleared);
      }
      await set(k, v);
    };
    const waiting = [];
    for (let n = 1; n <= 500; n += 1) {
      store.data.cleared = n;
      waiting.push(store.save(store.data).then(() => assert.equal(saved.length, n === 1 ? 1 : 2)));
    }
    store.data.cleared = 501;
    await Promise.all(waiting);
    assert.deepEqual(saved, [1, 501]); // the village as it is when it is written
    assert.ok(times[1] - times[0] >= 990);
    assert.ok(storage.calls.length <= 26, `${storage.calls.length}번 불렀습니다`);
    assert.equal((await read(storage)).cleared, 501);
  });

  test('패널이 두 곳에 열려 함께 저장해도 둘 중 하나가 온전히 남는다', async () => {
    let seed = 1;
    const some = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    const slow = (storage) => Object.fromEntries(['get', 'set', 'delete', 'keys'].map((name) => [name, async (...args) => {
      for (let i = some(14); i > 0; i -= 1) await new Promise(setImmediate);
      return storage[name](...args);
    }]));
    for (let n = 1; n <= 400; n += 1) {
      const storage = memory();
      const first = await openStore(storage);
      await first.save(first.data);
      const stores = [await openAnywhere(slow(storage)), await openAnywhere(slow(storage))];
      await Promise.allSettled(stores.map((store, i) => {
        store.data.cleared = i + 1;
        store.data.seen = { [`chat ${i + 1}`]: { done: true, at: 1 } };
        return store.save(store.data);
      }));
      const { cleared, seen } = await read(storage).catch((error) => assert.fail(`${n}번째에 ${error.message}`));
      assert.ok(cleared > 0 && seen[`chat ${cleared}`], `${n}번째에 ${cleared}, ${JSON.stringify(seen)}`);
    }
  });

  test('한 패널이 저장하다 쉬는 사이 다른 패널이 여러 번 저장해도 마을은 열린다', async () => {
    const storage = memory({ village: town(2) });
    await openAnywhere(storage);
    const a = await openAnywhere(storage);
    a.data.seen.first = { done: true, at: 1 };
    await a.save(a.data);
    const b = await openAnywhere(storage);
    let go = null;
    const set = storage.set;
    storage.set = async (key, value) => {
      if (key.startsWith('v2.save.') && !go) await new Promise((done) => { go = done; }); // b stops just before it tells of its pages
      return set(key, value);
    };
    b.data.cleared = 50;
    const slow = b.save(b.data);
    for (let i = 0; i < 200 && !go; i += 1) await new Promise(setImmediate);
    assert.ok(go, '멈추지 않습니다');
    for (const n of [1, 2, 3]) { a.data.seen[`chat ${n}`] = { done: true, at: n }; await a.save(a.data); }
    go();
    await slow.catch(() => {});
    assert.ok([0, 50].includes((await read(storage)).cleared));
    await b.save(b.data);
    assert.equal((await read(storage)).cleared, 50);
  });

  test('첫 옮기기에서 앞 판의 자리만 깨져도 0.1의 마을에서 다시 옮긴다', async () => {
    const village = town(1);
    const storage = memory({ village, 'v2.previous': 'torn' });
    assert.deepEqual(await read(storage), { ...village, version: 2 });
  });

  test('머리의 JSON이 깨진 뒤에도 앞 판에서 이어 저장한다', async () => {
    const storage = memory({ village: town(1) });
    await openStore(storage);
    const { get, set } = storage;
    let torn = true;
    storage.get = (key) => (torn && key === 'v2.head' ? JSON.parse('{') : get(key));
    storage.set = (key, value) => { if (key === 'v2.head') torn = false; return set(key, value); };
    const store = await openStore(storage);
    store.data.cleared = 9;
    await store.save(store.data);
    assert.equal((await read(storage)).cleared, 9);
  });

  test('답을 잃거나 자리가 모자라 실패한 저장은 쓰지 않는 쪽을 남기지 않는다', async () => {
    const seed = memory({ village: town(2) });
    await atOnce(seed);
    await Promise.all([false, true].flatMap((after) => [1, 2, 3, 4, 5, 6].map(async (stop) => {
      const storage = memory(seed.values, stop, after);
      const store = await atOnce(storage, () => Math.floor(Math.random() * 1e6));
      store.data.cleared = 5;
      store.data.seen.extra = { done: true, at: 1 };
      await store.save(store.data).catch(() => {});
      store.data.cleared = 6;
      await store.save(store.data).catch(() => store.save(store.data)); // the cut may come only now
      const { 'v2.head': head } = storage.values;
      const back = Object.values(storage.values).find(({ check }) => check === head.past[0]);
      const used = new Set([head, back].flatMap(({ revision }) => `v2.save.${revision}`).concat([head, back].flatMap(({ pages }) => Object.entries(pages).flatMap(([part, list]) => list.map((n, i) => `v2.${part}.${i}.${n}`)))));
      const left = Object.keys(storage.values).filter((key) => /^v2\..*\d$/.test(key) && !used.has(key));
      assert.deepEqual(left, [], `${stop}번째에서 끊긴 뒤`);
      assert.equal((await read(storage)).cleared, 6);
    })));
  });

  test('저장된 것 가운데 아무거나 하나나 둘이 없어지거나 깨져도 마을은 열리고, 온전한 판이 있으면 그것이 열린다', async () => {
    const seed = memory({ village: town(3) });
    const store = await openStore(seed);
    for (const n of [5, 6, 7]) {
      store.data.cleared = n;
      store.data.residents[0].notes.push({ at: n });
      await store.save(store.data);
    }
    const names = Object.keys(seed.values).filter((name) => name.startsWith('v2.'));
    const cases = names.flatMap((one, i) => names.slice(i).flatMap((other) => [undefined, 'torn', { version: 2 }].map((wrong) => [one, other, wrong])));
    await Promise.all(cases.map(async ([one, other, wrong]) => {
      const values = structuredClone(seed.values);
      for (const name of [one, other]) if (wrong === undefined) delete values[name]; else values[name] = wrong;
      const storage = memory(values);
      const data = await read(storage).catch((error) => assert.fail(`${one}, ${other}, ${JSON.stringify(wrong)}: ${error.stack}`));
      assert.equal(data.residents.length, 3, `${one}, ${other}`);
      const isWhole = ({ pages }) => Object.entries(pages).every(([part, list]) => list.every((n, i) => ![one, other].includes(`v2.${part}.${i}.${n}`)));
      const best = Object.entries(seed.values).filter(([name, list]) => /^v2\.(save|head)/.test(name) && ![one, other].includes(name) && isWhole(list)).sort(([, a], [, b]) => b.revision - a.revision)[0];
      if (best && (wrong !== undefined || other !== 'v2.head' || best[1].past.length)) assert.equal(data.residents[0].notes.length, 3 + best[1].revision - 1, `${one}, ${other}, ${JSON.stringify(wrong)}`);
    }));
  });

  test('첫 저장의 머리만 없어져도, 쪽 하나를 읽을 때 오류가 나도 온전한 판이 열린다', async () => {
    const storage = memory();
    const store = await openStore(storage);
    await store.save({ ...town(1), version: 2 });
    delete storage.values['v2.head'];
    assert.equal((await read(storage)).residents[0].notes.length, 3);
    await store.save({ ...town(2), version: 2 });
    const { pages } = storage.values['v2.head'];
    const { get } = storage;
    storage.get = (key) => (key === `v2.notes.0.${pages.notes[0]}` ? JSON.parse('{') : get(key));
    const { residents, mended } = await read(storage);
    assert.deepEqual([residents.length, mended.how], [1, 'some']);
  });

  test('0.1의 자료를 읽지 못하거나 지금은 쓸 수 없어도 마을은 열리고, 읽지 못했으면 그렇다고 하며, 0.1의 자료는 그대로다', async () => {
    for (const village of ['torn', 5, [1], {}]) {
      const storage = memory({ village });
      const { residents, mended } = await read(storage);
      assert.deepEqual([residents.length, mended.how, storage.values.village], [0, 'all', village]);
    }
    const storage = memory({ village: town(2) });
    const { set } = storage;
    storage.set = async () => { throw new Error('disk full'); };
    const store = await openStore(storage);
    assert.equal(store.data.residents.length, 2);
    await assert.rejects(store.save(store.data), /disk full/);
    storage.set = set;
    await store.save(store.data);
    assert.equal((await read(storage)).residents.length, 2);
    assert.ok(storage.values['v2.head']);
  });
};
