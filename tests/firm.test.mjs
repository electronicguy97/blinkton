// What three models found in 0.2.0. Villages of 0.1.0 and 0.2.0 are made by the code of those versions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { check } from './browser.mjs';
import { logged } from '../panel/log.mjs';
import { openStore, patient } from '../panel/store.mjs';
import { createVillage } from '../panel/village.mjs';

const HOUR = 60 * 60000;
const DAY = 24 * HOUR;
const T = new Date(2026, 0, 5, 12).getTime();
const modules = new Map();
function release(tag, file) {
  const name = `${tag}:${file}`;
  if (!modules.has(name)) {
    const code = execFileSync('git', ['show', name], { encoding: 'utf8', windowsHide: true, cwd: new URL('..', import.meta.url) });
    modules.set(name, 'data:text/javascript;base64,' + Buffer.from(code.replace(/from '(\.\.?\/.+?\.mjs)'/g, (_, other) => `from '${release(tag, posix.join(posix.dirname(file), other))}'`)).toString('base64'));
  }
  return modules.get(name);
}
const of = async (tag) => ({ ...await import(release(tag, 'panel/store.mjs')), ...await import(release(tag, 'panel/village.mjs')) });
const memory = (values = {}) => ({ values, get: async (key) => structuredClone(values[key]), set: async (key, value) => { values[key] = structuredClone(value); }, delete: async (key) => { delete values[key]; }, keys: async () => Object.keys(values) });
const ended = (home, key, at, outcome = 'done') => ({ home, key, pane: `pane-${key}`, state: 'done', outcome, since: at, at });
const outcomes = (village, id = 'r1') => village.notes(id).map(({ outcome, count = 1, pane }) => `${outcome}${count}${pane ?? ''}`).join();

export default (test, openPage) => {
  test('0.1에서 한 장으로 합쳐진 두 대화의 실패는 한 대화를 열어도 남고, 옮겨 저장한 뒤에도 그렇다', async () => {
    const old = await of('v0.1.0');
    const before = old.createVillage();
    before.place({ home: 'a', name: 'a', bot: true });
    for (const [key, more] of [['one', 0], ['two', 60000]]) {
      before.agent({ home: 'a', key, pane: `pane-${key}`, state: 'work', since: T - HOUR, at: T - HOUR });
      before.agent(ended('a', key, T + more, 'failed'));
    }
    const storage = memory();
    await (await old.openStore(storage)).save(before.data);
    check(storage.values.village.residents[0].notes.length === 1 && storage.values.village.residents[0].notes[0].count === 2, '0.1이 한 장으로 합치지 않습니다');
    for (const time of ['처음', '다시']) {
      const store = await openStore(storage, undefined, () => 0);
      const village = createVillage(store.data);
      check(village.readBy('r1', 'pane-two').length === 0 && village.readBy('r1', 'pane-one').length === 0, `${time} 열었을 때 한 대화가 두 실패를 치웁니다`);
      check(outcomes(village) === 'failed2', `${time} 쪽지가 ${outcomes(village)}`);
      await store.save(village.data);
      village.clear('r1', village.notes('r1'));
      check(village.data.cleared === 1 && !village.notes('r1').length, '손으로 치워지지 않습니다');
    }
    // One failure, and works that went well, open their chat as before.
    const plain = createVillage({ version: 2, next: 2, seen: {}, cleared: 0, residents: [{ id: 'r1', home: 'a', name: 'a', notes: [{ outcome: 'failed', at: T, pane: 'p' }, { outcome: 'done', from: T, at: T + 9, count: 3, pane: 'p' }] }] });
    check(plain.readBy('r1', 'p').length === 2, '한 대화의 쪽지가 치워지지 않습니다');
  });

  test('닫힌 사이 끝난 지 오래된 일의 쪽지는 처음 받은 때부터 이틀 동안 남고, 다시 열어도 늘어나거나 두 번 세지 않는다', async () => {
    const storage = memory();
    const now = T + 10 * DAY;
    const open = async () => { const store = await openStore(storage, undefined, () => 0); const village = logged(createVillage(store.data)); return { village, save: () => store.save(village.data, { log: village }) }; };
    const first = await open();
    first.village.place({ home: 'a', name: 'a', bot: true });
    for (const key of ['one', 'two']) first.village.agent({ home: 'a', key, pane: key, state: 'work', since: T, at: T }, false, T);
    await first.save();
    const list = [{ key: 'one', state: 'done', since: T + DAY, at: T + DAY }, { key: 'two', state: 'done', since: now - 10 * 60000, at: now - 10 * 60000 }];
    for (const [later, left] of [[0, 2], [DAY, 2], [2 * DAY - 9 * 60000, 1], [2 * DAY, 0]]) {
      const { village, save } = await open();
      village.roster('a', list, now + later);
      village.collect(now + later);
      check(village.notes('r1').length === left, `${later / HOUR}시간 뒤 쪽지가 ${village.notes('r1').length}장`);
      check(village.data.cleared === 2 - left, `치운 쪽지가 ${village.data.cleared}장`);
      await save();
    }
    // Another panel that hears the same makes no second note.
    const [a, b] = [await open(), await open()];
    for (const { village, save } of [a, b]) { village.roster('a', list, now + 3 * DAY); await save(); }
    check((await open()).village.notes('r1').length === 0 && (await open()).village.data.cleared === 2, '두 번 셉니다');
  });

  test('같은 목록을 되풀이해 들어도 기억하는 변화가 쌓이지 않는다', () => {
    let told = 0;
    const plain = createVillage();
    const { roster } = plain;
    plain.roster = (...args) => { told += 1; return roster.apply(plain, args); };
    const village = logged(plain);
    village.place({ home: 'a', name: 'a', bot: true });
    for (let n = 0; n < 50; n += 1) village.roster('a', [{ key: 'one', state: 'work', since: T, at: T }], T + n);
    told = 0;
    village.adopt({ version: 2, next: 1, seen: {}, cleared: 0, residents: [], visit: { lots: [], asks: 0 } }, []);
    check(told === 1, `${told}번 다시 합니다`);
  });

  test('0.1에서 올린 날 강아지가 거둘 것이 없었으면 첫날 카드는 나중에도 뜨지 않고, 있었으면 그날 뜬다', () => {
    const from = (age) => ({ version: 2, next: 2, seen: {}, cleared: 0, residents: [{ id: 'r1', home: 'a', name: 'a', notes: [{ outcome: 'done', at: T - age }] }] });
    const none = createVillage(from(HOUR));
    none.tick(T);
    none.collect(T);
    check(none.greeting() === null, '거둔 것이 없는데 인사합니다');
    const later = createVillage(structuredClone(none.data));
    later.tick(T + 21 * DAY);
    later.collect(T + 21 * DAY);
    check(!later.notes('r1').length && later.greeting() === null, '몇 주 뒤에 인사합니다');
    // Saved by 0.2.0 with the card still to come.
    const kept = createVillage({ ...from(HOUR), visit: { lots: [], asks: 0 }, greet: true });
    kept.collect(T + 21 * DAY);
    check(kept.greeting() === null, '0.2.0이 저장한 마을에서 몇 주 뒤에 인사합니다');
    const some = createVillage(from(3 * DAY));
    some.tick(T);
    some.collect(T);
    check(some.greeting()?.n === 1, '첫날에 인사하지 않습니다');
    check(createVillage(structuredClone(some.data)).greeting()?.n === 1, '읽기 전에 다시 열면 인사가 사라집니다');
  });

  // As Orca answers: when it cannot read the file it says that there is nothing, and refuses to write.
  test('0.1의 마을을 잠깐 읽지 못해 없다고 들었어도 빈 마을이 그것을 가리지 않는다', async () => {
    const old = { version: 1, next: 2, seen: {}, cleared: 3, residents: [{ id: 'r1', home: 'a', name: 'a', nick: '별명', notes: [{ outcome: 'done', at: T, pane: 'p' }] }] };
    for (const until of ['opened', 'saved once in vain']) {
      const values = { village: structuredClone(old) };
      let shut = true;
      const real = memory(values);
      const storage = { ...real, get: async (key) => (shut ? null : real.get(key)), keys: async () => (shut ? [] : real.keys()), set: async (key, value) => { if (shut) throw new Error('storage could not be read'); return real.set(key, value); } };
      const store = await openStore(storage, undefined, () => 0);
      const village = logged(createVillage(store.data));
      village.place({ home: 'b', name: 'b', bot: true });
      const save = () => store.save(village.data, { log: village });
      if (until !== 'opened') { let failed = false; await save().catch(() => { failed = true; }); check(failed, '저장하지 못한 것을 모릅니다'); }
      shut = false;
      await save();
      for (const data of [village.data, (await openStore(real)).data]) check(data.residents.map(({ home, nick }) => `${home}${nick ?? ''}`).join() === 'a별명,b' && data.cleared === 3 && data.residents[0].notes.length === 1, `${until}: 마을이 ${JSON.stringify(data.residents)}`);
      createVillage((await openStore(real)).data).news();
      village.news();
      check(JSON.stringify(values.village) === JSON.stringify(old), '0.1의 자료가 바뀝니다');
    }
    // A village of 0.2 likewise.
    const real = memory();
    const first = await openStore(real, undefined, () => 0);
    const village = createVillage(first.data);
    village.place({ home: 'a', name: 'a', bot: true });
    await first.save(village.data);
    let shut = true;
    const store = await openStore({ ...real, get: async (key) => (shut ? null : real.get(key)), keys: async () => (shut ? [] : real.keys()) }, undefined, () => 0);
    const other = logged(createVillage(store.data));
    other.place({ home: 'b', name: 'b', bot: true });
    shut = false;
    await store.save(other.data, { log: other });
    check((await openStore(real)).data.residents.map(({ home }) => home).join() === 'a,b', '0.2의 마을을 가립니다');
  });

  // Saved by 0.1 and opened by 0.2, so both villages are there. shut: as Orca answers when it cannot read its file.
  const V1 = { version: 1, next: 2, seen: {}, cleared: 3, residents: [{ id: 'r1', home: 'a', name: 'a', nick: 'old', notes: [] }] };
  const closing = (real) => {
    const it = { shut: true };
    it.storage = { ...real, get: async (key) => (it.shut ? null : real.get(key)), keys: async () => (it.shut ? [] : real.keys()), set: async (key, value) => { if (it.shut) throw new Error('storage could not be read'); return real.set(key, value); } };
    return it;
  };
  const opened = async (storage) => { const store = await openStore(storage, undefined, () => 0); const village = logged(createVillage(store.data)); return { village, save: () => store.save(village.data, { log: village }) }; };
  const homes = (data) => data.residents.map(({ home, nick }) => `${home}${nick ?? ''}`).join();

  for (const when of ['저장하기 전에', '저장에 한 번 실패한 뒤', '두 패널에서']) test(`옮긴 마을을 잠깐 읽지 못했다가 ${when} 다시 읽어도 0.1의 옛 마을이 새 마을을 덮지 않는다`, async () => {
    const real = memory({ village: structuredClone(V1) });
    const first = await opened(real);
    await first.save();
    first.village.call('r1', 'NEW');
    first.village.agent({ home: 'a', key: 'x', state: 'work', since: T, at: T }, false, T);
    first.village.agent(ended('a', 'x', T + 1, 'failed'), false, T + 1);
    await first.save();
    const it = closing(real);
    const panels = [await opened(it.storage), ...(when === '두 패널에서' ? [await opened(it.storage)] : [])];
    if (when === '저장에 한 번 실패한 뒤') { panels[0].village.place({ home: 'b', name: 'b', bot: true }); await panels[0].save().catch(() => {}); }
    it.shut = false;
    for (const home of ['b', 'c', 'd']) for (const { village, save } of panels) {
      village.place({ home, name: home, bot: true });
      await save();
      for (const data of [village.data, (await openStore(real)).data]) check(homes(data).startsWith('aNEW,b') && data.residents[0].notes[0]?.outcome === 'failed', `${home} 뒤 ${JSON.stringify(data.residents)}`);
    }
  });

  test('바뀐 것 없이 새 마을을 찾기만 했어도, 저장본이 모두 깨진 뒤 0.1의 옛 마을로 돌아가지 않는다', async () => {
    const real = memory({ village: structuredClone(V1) });
    const first = await opened(real);
    first.village.place({ home: 'b', name: 'b', bot: true });
    await first.save();
    const it = closing(real);
    const store = await openStore(it.storage, undefined, () => 0);
    const village = logged(createVillage(store.data));
    it.shut = false;
    await store.save(village.data, { log: village, look: true });
    check(homes(village.data) === 'aold,b', homes(village.data));
    for (const key of Object.keys(real.values)) if (key.startsWith('v2.')) real.values[key] = {};
    village.call('r1', 'NEW');
    await store.save(village.data, { log: village });
    for (const data of [village.data, (await openStore(real)).data]) check(homes(data) === 'aNEW,b', homes(data));
  });

  for (const broken of [undefined, {}]) test(`머리가 ${broken ? '깨지고' : '없고'} 잠깐 읽지 못해 빈 마을로 시작했어도, 남은 저장본을 새 마을이 가리지 않는다`, async () => {
    const real = memory();
    const first = await opened(real);
    first.village.place({ home: 'a', name: 'a', bot: true });
    first.village.call('r1', 'NEW');
    first.village.agent({ home: 'a', key: 'x', state: 'work', since: T, at: T }, false, T);
    first.village.agent(ended('a', 'x', T + 1, 'failed'), false, T + 1);
    await first.save();
    if (broken) real.values['v2.head'] = broken; else delete real.values['v2.head'];
    const it = closing(real);
    // The storage is back just before the first page is written.
    const { village, save } = await opened({ ...it.storage, set: (key, value) => { it.shut = false; return it.storage.set(key, value); } });
    village.place({ home: 'b', name: 'b', bot: true });
    await save();
    const { data } = await openStore(real);
    check(homes(data) === 'aNEW,b' && data.residents[0].notes[0]?.outcome === 'failed', homes(data));
  });

  for (const what of ['v2.save.', 'v2.notes.']) test(`머리가 없고 남은 저장본의 ${what} 칸이 있다는데 읽히지 않으면 새 마을을 저장하지 않고, 읽히면 그것을 연다`, async () => {
    const real = memory();
    const first = await opened(real);
    first.village.place({ home: 'a', name: 'a', bot: true });
    await first.save();
    delete real.values['v2.head'];
    const old = Object.keys(real.values);
    const it = closing(real);
    let mute = true;
    const { village, save } = await opened({ ...it.storage, get: async (key) => (mute && key.startsWith(what) && old.includes(key) ? null : it.storage.get(key)) });
    it.shut = false;
    village.place({ home: 'b', name: 'b', bot: true });
    let failed = false;
    await save().catch(() => { failed = true; });
    check(failed && !real.values['v2.head'], '읽지 못한 저장본 위에 새 마을을 저장합니다');
    mute = false;
    await save();
    check(homes((await openStore(real)).data) === 'a,b', homes((await openStore(real)).data));
  });

  test('가장 새 저장본이 깨졌고 그 앞의 온전한 것이 읽히지 않으면 새 마을을 저장하지 않고, 읽히면 그것을 연다', async () => {
    const real = memory();
    const first = await opened(real);
    first.village.place({ home: 'a', name: 'a', bot: true });
    await first.save();
    const page = Object.keys(real.values).find((key) => key.startsWith('v2.town.'));
    const before = new Set(Object.keys(real.values));
    first.village.call('r1', 'NEW');
    await first.save();
    check(page in real.values, '앞의 저장본이 남아 있지 않습니다');
    for (const key of Object.keys(real.values)) if (key.startsWith('v2.town.') && !before.has(key)) real.values[key] = 'broken';
    delete real.values['v2.head'];
    const it = closing(real);
    let mute = true;
    const { village, save } = await opened({ ...it.storage, get: async (key) => (mute && key === page ? null : it.storage.get(key)) });
    it.shut = false;
    village.place({ home: 'b', name: 'b', bot: true });
    let failed = false;
    await save().catch(() => { failed = true; });
    check(failed && !real.values['v2.head'], '읽지 못한 저장본 위에 새 마을을 저장합니다');
    mute = false;
    await save();
    check(homes((await openStore(real)).data) === 'a,b', homes((await openStore(real)).data));
  });

  test('0.1의 마을이 있다는데 읽히지 않으면 새 마을을 저장하지 않고, 읽히면 그것을 연다', async () => {
    const real = memory({ village: structuredClone(V1) });
    const it = closing(real);
    let mute = true;
    const { village, save } = await opened({ ...it.storage, get: async (key) => (key === 'village' && mute ? null : it.storage.get(key)) });
    it.shut = false;
    village.place({ home: 'b', name: 'b', bot: true });
    let failed = false;
    await save().catch(() => { failed = true; });
    check(failed && !real.values['v2.head'], '읽지 못한 마을 위에 새 마을을 저장합니다');
    mute = false;
    await save();
    check(homes((await openStore(real)).data) === 'aold,b', homes((await openStore(real)).data));
  });

  test('연 뒤에 읽는 말에 대답이 없어도 저장이 멈춘 채로 있지 않는다', async () => {
    const real = memory({ village: structuredClone(V1) });
    const it = closing(real);
    let hung = 0;
    const reads = patient({ ...it.storage, get: (key) => (key === 'village' && !it.shut && !hung++ ? new Promise(() => {}) : it.storage.get(key)) }, 300);
    const { village, save } = await opened(reads);
    reads.opened();
    it.shut = false;
    village.place({ home: 'b', name: 'b', bot: true });
    const outcome = await Promise.race([save().then(() => 'saved', () => 'failed'), new Promise((done) => setTimeout(done, 4000, 'nothing'))]);
    check(outcome === 'failed' && hung === 1 && !real.values['v2.head'], `첫 저장이 ${outcome}`);
    await save();
    check(homes((await openStore(real)).data) === 'aold,b', homes((await openStore(real)).data));
  });

  const ORCA = (more) => `{
    const on = {}; window.writes = [];
    window.orca = { on(event, handler) { on[event] = handler; if (event === 'workspace.changed') handler({ context: null }); }, host: { call: async () => ({ agents: [] }) },
      storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), set: async (key, value) => { writes.push(key); localStorage.setItem(key, JSON.stringify(value)); }, delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) } };
    ${more} }`;
  const KEPT = `localStorage.language ??= '"ko"'; localStorage.village ??= JSON.stringify({ version: 1, next: 2, seen: {}, cleared: 3, residents: [{ id: 'r1', home: 'a', name: 'a', nick: '별명', bot: true, notes: [] }] });`;
  for (const [what, key, answer] of [['언어를 읽다 실패해도', 'language', `Promise.reject(Object.assign(new Error('no'), { code: 'unavailable' }))`], ['마을의 머리를 읽다 실패해도', 'v2.head', `Promise.reject(Object.assign(new Error('no'), { code: 'timeout' }))`],
    ['0.1의 마을을 읽다 실패해도', 'village', `Promise.reject(new Error('no'))`], ['언어를 묻는 말에 대답이 없어도', 'language', 'new Promise(() => {})'], ['0.1의 마을을 묻는 말에 대답이 없어도', 'village', 'new Promise(() => {})']]) {
    test(`열 때 ${what} 다시 읽어 옛 마을을 열고, 그 전에는 아무것도 쓰지 않으며, 여는 중이라고 한다`, async () => {
      const page = await openPage('tests/statuses.html', { width: 219, still: true, before: ORCA(`${KEPT} const { get } = orca.storage; window.broken = true;
        orca.storage.get = (key) => (broken && key === '${key}' ? ${answer} : get(key));`) });
      await page.until(`!!document.querySelector('.hello')?.textContent.match(/마을을 여는 중|Opening your village/)`, '여는 중이라고 하지 않습니다', 5000);
      await page.noSideScroll('여는 중');
      check(await page.evaluate('writes.length') === 0, `읽기 전에 씁니다: ${await page.evaluate('writes.join()')}`);
      await page.evaluate('broken = false');
      await page.until(`!!document.querySelector('.home')`, '마을이 열리지 않습니다', 12000);
      check((await page.text('.home .plate')) === '별명' && !(await page.evaluate(`!!document.querySelector('.hello')`)), '옛 마을이 아닙니다');
      check((await page.town()).cleared === 3, '치운 수가 다릅니다');
      return page;
    });
  }

  test('열지 못한 채 오래 지나면 그렇다고 하고, 더 새 판의 마을이면 다시 읽지 않고 바로 그렇다고 한다', async () => {
    const page = await openPage('tests/statuses.html', { still: true, before: ORCA(`${KEPT} orca.storage.get = async (key) => { window.asks = (window.asks ?? 0) + 1; throw new Error('no'); }; { const wait = setTimeout; window.setTimeout = (job, ms, ...more) => wait(job, ms / 10, ...more); }`) });
    await page.until(`(document.querySelector('.hello')?.textContent ?? '').match(/Couldn’t open|열지 못했습니다/) !== null`, '열지 못한다고 하지 않습니다', 5000);
    const asks = await page.evaluate('asks');
    await page.until(`asks > ${asks}`, '더 읽지 않습니다', 3000);
    check(await page.evaluate('writes.length') === 0, '읽지 못했는데 씁니다');
    await page.close();
    const newer = await openPage('demo/index.html', { before: `localStorage.village = JSON.stringify({ version: 3 });` });
    await newer.until(`(document.querySelector('.hello')?.textContent ?? '').match(/Couldn’t open|열지 못했습니다/) !== null`, '새 판의 마을을 열지 못한다고 하지 않습니다', 1500);
    await newer.close();
  });

  test('패널이 아무리 좁아져도 마을 배치가 끝난다', async () => {
    const { village } = await import('../panel/art/road.mjs');
    const lots = [{ id: 'garden', full: true }, { id: 'tree', full: true }, { id: 'market', next: true }];
    const teams = [{ id: 't1', name: '팀', roof: 0, members: ['r1', 'r2', 'r3'] }];
    const slice = Array.prototype.slice;
    let left = 0;
    lots.slice = function limited(...args) { left -= 1; if (left < 0) throw new Error('끝나지 않습니다'); return slice.apply(this, args); };
    for (let width = 1; width <= 175; width += 1) for (const homes of [[[], []], [teams, ['r4', 'r5']]]) {
      left = 10;
      const { rows, height } = village(...homes, width, lots);
      check(rows.filter(({ kind }) => kind === 'places').flatMap((row) => row.lots).length === 3 && Number.isFinite(height), `폭 ${width}: 자리가 빠집니다`);
    }
  });

  const sill = (notes, more = {}) => `localStorage.village ??= JSON.stringify({ version: 1, next: 7, seen: {}, cleared: 0, residents: ${JSON.stringify(['대장', '별이', '망치', '도장이', '까치', '훈장님'].map((name, i) => ({ id: `r${i + 1}`, home: `home-${i}`, name, bot: true, notes: notes[i + 1] ?? [] })))}, ...${JSON.stringify(more)} });`;
  const focused = (page) => page.evaluate(`(() => { const a = document.activeElement; const { top, bottom } = a.getBoundingClientRect(); const main = document.querySelector('.page').getBoundingClientRect(); return [a.className, top < main.bottom && bottom > main.top].join(); })()`);

  test('모두 치우기를 되돌리면 초점이 화면에 보이는 첫 쪽지로 가고, Enter를 또 눌러도 다시 치워지지 않는다', async () => {
    const at = Date.now() - 5 * 60000;
    const page = await openPage('demo/index.html', { width: 219, height: 500, still: true, before: sill(Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [i, [{ outcome: 'failed', at }, { outcome: 'done', at }]]))) });
    await page.press('[data-tab="notes"]');
    await page.evaluate(`document.querySelector('.all .wide').focus()`);
    await page.key('Enter', 13, '\r');
    await page.key('Enter', 13, '\r');
    check(await focused(page) === 'done,true', `초점이 ${await focused(page)}`);
    await page.key('Enter', 13, '\r');
    check((await page.town()).residents.every(({ notes }) => notes.length === 2), '다시 치워집니다');
    return page;
  });

  test('화단 카드를 연 채 게시판을 누르면 카드가 닫히고, 카드가 떠 있으면 Tab이 카드 안에서 돈다', async () => {
    const page = await openPage('demo/index.html', { width: 350, height: 760, still: true, before: sill({}) });
    await page.press('[data-spot="bed"]');
    check(await page.evaluate(`!!document.querySelector('.over section')`), '카드가 없습니다');
    const inside = () => page.evaluate(`!!document.activeElement.closest('.over')`);
    for (const more of [0, 8]) for (let i = 0; i < 14; i += 1) {
      for (const type of ['keyDown', 'keyUp']) await page.cdp('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: more });
      check(await inside(), `Tab ${i + 1}번 뒤 초점이 카드 밖으로 나갑니다${more ? ' (뒤로)' : ''}`);
    }
    await page.evaluate(`document.querySelector('[data-spot="board"]').click()`);
    check(await page.evaluate(`!document.querySelector('.over section') && !!document.querySelector('.back')`), '카드가 게시판 위에 남습니다');
    await page.press('.back');
    check(await page.evaluate(`!!document.querySelector('[data-spot="board"]') && document.activeElement !== document.body`), '돌아오지 않거나 초점을 잃습니다');
    await page.press('[data-spot="bed"]');
    await page.evaluate(`(() => { const board = document.querySelector('[data-spot="board"]'); board.focus(); board.click(); })()`);
    await page.key('Escape', 27);
    check(await page.evaluate('document.activeElement.dataset.spot') === 'board', `게시판에서 돌아온 초점이 ${await page.evaluate('document.activeElement.dataset.spot')}`);
    return page;
  });

  test('"이 글로 바꾸기"는 바꿨다고 하고 되돌릴 수 있다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, before: sill({}) });
    const look = async (i) => JSON.stringify((await page.town()).residents[i].look);
    const open = async (id) => { await page.press('[data-tab="setup"]'); await page.press(`.faces button:nth-child(${id})`); await page.evaluate(`[...document.querySelectorAll('.page button')].find((b) => b.textContent.includes('모습 바꾸기')).click()`); };
    await open(2);
    const card = await page.evaluate(`document.querySelector('textarea').value`);
    await open(1);
    const before = await look(0);
    await page.evaluate(`document.querySelector('textarea').value = ${JSON.stringify(card)}`);
    await page.press('textarea + .foot button:last-child');
    check((await page.text('.undo')).includes('바꿨습니다'), '바꿨다고 하지 않습니다');
    check(await look(0) !== before, '바뀌지 않았습니다');
    await page.noSideScroll('모습 되돌리기');
    await page.shot('look-undo-219');
    await page.press('.undo button');
    check(await look(0) === before && !(await page.evaluate(`!!document.querySelector('.undo')`)), '되돌려지지 않습니다');
    check(await page.evaluate(`document.activeElement !== document.body`), '초점을 잃습니다');
    return page;
  });

  test('"이 글로 바꾸기" 뒤 Enter를 또 눌러도 처음 모습으로 되돌릴 수 있고, 저절로 정한 모습은 되돌린 뒤에도 저절로 정한 것이다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 500, still: true, before: sill({}) });
    const first = async () => (await page.town()).residents[0];
    await page.press('[data-tab="setup"]');
    await page.press('.faces button:nth-child(2)');
    await page.evaluate(`[...document.querySelectorAll('.page button')].find((b) => b.textContent.includes('모습 바꾸기')).click()`);
    const card = await page.evaluate(`document.querySelector('textarea').value`);
    await page.press('[data-tab="setup"]');
    await page.press('.faces button:nth-child(1)');
    await page.evaluate(`[...document.querySelectorAll('.page button')].find((b) => b.textContent.includes('모습 바꾸기')).click()`);
    const before = await first();
    await page.evaluate(`document.querySelector('textarea').value = ${JSON.stringify(card)}`);
    for (let twice = 0; twice < 2; twice += 1) await page.evaluate(`{ const wear = document.querySelector('textarea + .foot button:last-child'); wear.focus(); wear.click(); }`);
    check(JSON.stringify((await first()).look) !== JSON.stringify(before.look), '바뀌지 않았습니다');
    check(await page.evaluate(`!!document.activeElement.closest('.undo')`), '초점이 되돌리기로 가지 않습니다');
    await page.key('Enter', 13, '\r');
    const after = await first();
    check(JSON.stringify(after.look) === JSON.stringify(before.look), '처음 모습으로 돌아가지 않습니다');
    check(before.chosen === undefined && after.chosen === undefined, '저절로 정한 모습이 직접 고른 것이 됩니다');
    return page;
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`쪽지 단추는 누구의 무슨 쪽지인지 읽어 주고, 며칠에 걸친 쪽지는 끝난 날도 적는다 (폭 ${width})`, async () => {
    const day = new Date(); day.setHours(0, 5, 0, 0);
    const midnight = day.getTime();
    const page = await openPage('demo/index.html', { width, language, hour: null, still: true, before: sill({ 1: [{ outcome: 'failed', from: midnight - 10 * 60000, at: midnight, count: 2, n: 1 }], 2: [{ outcome: 'done', at: Date.now() - 60000, with: ['r1'], n: 2 }] }, { note: 2, teams: { t1: { roof: 0, name: '별팀' } } }).replace(/"id":"r([12])"/g, '"id":"r$1","team":"t1"') });
    await page.press('[data-tab="notes"]');
    const [first, second] = await page.evaluate(`['r1', 'r2'].map((id) => { const line = document.querySelector('[data-note="' + id + '"] .line'); return [line.getAttribute('aria-label'), line.querySelector('i').textContent]; })`);
    check(first[0].startsWith('대장') && second[0].startsWith('별이'), `읽는 이름이 ${first[0]} / ${second[0]}`);
    check(second[0].includes(language === 'ko' ? '전구' : 'bulb'), `전구 안내를 읽지 않습니다: ${second[0]}`);
    const dates = first[1].match(language === 'ko' ? /\d+월 \d+일/g : /[A-Z][a-z]+ \d+/g) ?? [];
    check(dates.length === 2 && dates[0] !== dates[1] && first[0].includes(first[1]), `시각이 ${first[1]}`);
    await page.noSideScroll('쪽지 탭');
    await page.shot(`notes-days-${width}`);
    return page;
  });

  const LINKED = (more) => ORCA(`localStorage.language ??= '"ko"'; window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
    orca.plugin = { request: async (name) => (name === 'places' ? window.places() : name === 'letters' ? [] : {}) }; ${more}`);
  test('봇 목록을 기다리는 동안에는 찾는 중이라고 하고, 목록이 비었을 때만 열어 보라고 한다', async () => {
    const page = await openPage('panel/index.html', { width: 219, still: true, before: LINKED('window.places = () => new Promise((done) => { window.answer = done; });') });
    await page.until('!!window.answer', '묻지 않습니다');
    check((await page.text('.hello')).includes('찾는 중'), `기다리는 동안 "${await page.text('.hello')}"`);
    await page.evaluate('answer({ places: [], whole: true })');
    await page.until(`document.querySelector('.hello').textContent.includes('열면')`, '빈 목록을 받고도 찾는 중이라고 합니다');
    return page;
  });

  test('봇 목록을 읽지 못하면 편지를 읽어도 그렇다고 알리고, 읽으면 알림이 사라진다', async () => {
    const page = await openPage('panel/index.html', { width: 219, still: true, before: LINKED(`window.shut = true; window.places = async () => { if (shut) throw new Error('no'); return { places: [{ home: 'a', name: '별이', bot: true, near: true, here: true }], whole: true }; };`) });
    await page.until(`document.querySelector('.troubles').textContent.includes('봇 목록')`, '알리지 않습니다');
    await new Promise((done) => setTimeout(done, 400));
    check((await page.text('.troubles')).includes('봇 목록') && !(await page.text('.troubles')).includes('편지'), `편지를 읽은 뒤 "${await page.text('.troubles')}"`);
    await page.noSideScroll('봇 목록 알림');
    await page.evaluate('shut = false; minutes.forEach((job) => job())');
    await page.until(`!document.querySelector('.trouble') && !!document.querySelector('.home')`, '읽은 뒤에도 알림이 남습니다');
    await page.evaluate('shut = true; minutes.forEach((job) => job())');
    await page.until(`document.querySelector('.troubles').textContent.includes('봇 목록')`, '나중에 읽지 못한 것은 알리지 않습니다');
    return page;
  });

  for (const language of ['ko', 'en']) test(`알림이 여럿이어도 작은 창에 본문이 남고, 알림은 끝까지 넘겨 볼 수 있다 (${language})`, async () => {
    const page = await openPage('panel/index.html', { width: 219, height: 320, language, still: true, before: `localStorage.setItem('v2.head', '"torn"'); window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
      window.orca = { on() {}, host: { call: async () => ({ agents: [] }) }, plugin: { request: async () => { throw new Error('off'); } }, storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), keys: async () => Object.keys(localStorage), set: async () => { throw new Error('no space'); }, delete: async () => {} } };` });
    await page.until(`document.querySelectorAll('.trouble').length === 4`, '넷을 모두 알리지 않습니다', 15000);
    await page.press('[data-tab="setup"]');
    const room = await page.evaluate(`document.querySelector('.page').clientHeight`);
    check(room >= 120, `본문이 ${room}px만 남습니다`);
    const end = `(() => { const box = document.querySelector('.troubles').getBoundingClientRect(), last = [...document.querySelectorAll('.trouble')].at(-1).getBoundingClientRect(); return Math.abs(last.bottom - box.bottom) < 2; })()`;
    check(await page.evaluate(`document.querySelector('.troubles').scrollTop = 999, ${end}`), '마지막 알림까지 넘어가지 않습니다');
    await page.evaluate('window.drawn = document.querySelector(".trouble"); minutes.forEach((job) => job())');
    await page.until('!drawn.isConnected', '다시 그리지 않습니다');
    check(await page.evaluate(end), '다시 그리면 읽던 자리를 잃습니다');
    return page;
  });

  for (const language of ['ko', 'en']) test(`저장 실패 알림은 작은 창에서 넘기지 않아도 다 보이고, 200% 배율에서도 첫 문장이 다 보인다 (${language})`, async () => {
    const page = await openPage('panel/index.html', { width: 219, height: 320, language, still: true, before: `window.orca = { on() {}, host: { call: async () => ({ agents: [] }) }, plugin: { request: async (name) => (name === 'places' ? { places: [], whole: true } : []) },
      storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), keys: async () => Object.keys(localStorage), set: async () => { throw new Error('no space'); }, delete: async () => {} } };` });
    await page.until(`document.querySelectorAll('.trouble').length === 1`, '알리지 않습니다', 15000);
    const box = await page.evaluate(`(({ scrollHeight, clientHeight }) => ({ scrollHeight, clientHeight }))(document.querySelector('.troubles'))`);
    check(box.scrollHeight <= box.clientHeight, `알림 ${box.scrollHeight}px 가운데 ${box.clientHeight}px만 보입니다`);
    await page.size(110, 160); // the same window at 200%
    const first = await page.evaluate(`(() => { const word = document.querySelector('.trouble').firstChild, range = document.createRange(); range.setStart(word, 0); range.setEnd(word, word.data.indexOf('.') + 1);
      return { over: range.getBoundingClientRect().bottom - document.querySelector('.troubles').getBoundingClientRect().bottom, room: document.querySelector('.page').clientHeight }; })()`);
    check(first.over <= 0, `첫 문장이 ${first.over}px 잘립니다`);
    check(first.room > 0, '본문이 사라집니다');
    await page.size(160, 136);
    const room = await page.evaluate(`document.querySelector('.page').clientHeight`);
    check(room >= 20, `160×136에서 본문이 ${room}px만 남습니다`);
    return page;
  });

  for (const language of ['ko', 'en']) test(`알림을 끝까지 넘겨 둔 뒤에 저장이 실패해도 그 알림이 보인다 (${language})`, async () => {
    const page = await openPage('panel/index.html', { width: 219, height: 320, language, still: true, before: `localStorage.setItem('v2.head', '"torn"'); window.fails = [];
      window.orca = { on() {}, host: { call: async () => ({ agents: [] }) }, plugin: { request: async () => { throw new Error('off'); } }, storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), keys: async () => Object.keys(localStorage), set: () => new Promise((_, fail) => { fails.push(fail); }), delete: async () => {} } };` });
    await page.until(`document.querySelectorAll('.trouble').length === 3 && fails.length`, '셋을 알리지 않습니다', 15000);
    await page.evaluate(`document.querySelector('.troubles').scrollTop = 999; window.failing = setInterval(() => fails.splice(0).forEach((fail) => fail(new Error('no space'))), 20)`);
    await page.until(`document.querySelectorAll('.trouble').length === 4`, '저장하지 못한 것을 알리지 않습니다', 15000);
    check(await page.evaluate(`Math.abs(document.querySelector('.trouble').getBoundingClientRect().top - document.querySelector('.troubles').getBoundingClientRect().top) < 2`), '새 알림이 칸 밖에 있습니다');
    await page.evaluate('clearInterval(failing)');
    return page;
  });

  for (const language of ['ko', 'en']) test(`저장이 실패한 뒤에 다른 알림이 더해져도 저장 실패가 맨 위에 보인다 (${language})`, async () => {
    const page = await openPage('panel/index.html', { width: 219, height: 320, language, still: true, before: `window.orca = { on() {}, host: { call: async () => ({ agents: [] }) },
      plugin: { request: (name) => (name === 'letters' ? new Promise((_, fail) => { window.failLetters = () => fail(new Error('off')); }) : Promise.reject(new Error('off'))) },
      storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), keys: async () => Object.keys(localStorage), set: async () => { throw new Error('no space'); }, delete: async () => {} } };` });
    await page.until(`document.querySelectorAll('.trouble').length === 2 && window.failLetters`, '둘을 알리지 않습니다', 15000);
    await page.evaluate('failLetters()');
    await page.until(`document.querySelectorAll('.trouble').length === 3`, '편지를 읽지 못한 것을 알리지 않습니다', 15000);
    check(await page.evaluate(`Math.abs(document.querySelector('.trouble').getBoundingClientRect().top - document.querySelector('.troubles').getBoundingClientRect().top) < 2`), '저장 실패가 칸 밖에 있습니다');
    return page;
  });

  test('이름이 글이 아닌 작업 공간이 있어도 나머지 봇이 모두 나온다', async () => {
    const { default: activate } = await import('../worker/worker.mjs');
    const asks = {};
    const workspaces = [42, null, { a: 1 }, '별이'].map((name, i) => ({ id: `w${i}`, name, path: `C:/u/.orca/bots/bot-${i}`, hostId: 'local' }));
    activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async () => ({ workspaces }) } }, async () => '{}', 'C:/u');
    const { places, whole } = await asks.places();
    check(whole && places.length === 4 && places.every(({ name }) => name === null || typeof name === 'string') && places[3].name === '별이', JSON.stringify(places));
    const traits = await asks.traits({ homes: workspaces.map(({ id }) => id) });
    check(Object.keys(traits).length === 4, `하는 일이 ${JSON.stringify(traits)}`);
    const village = createVillage();
    for (const { home, name, bot } of places) village.place({ home, name, bot });
    check(village.people().length === 4, '창문이 빠집니다');
  });

  test('팀 번호에 따옴표가 있어도 전구 안내를 누르면 그 팀으로 간다', async () => {
    const odd = 't"1';
    const page = await openPage('demo/index.html', { still: true, before: sill({ 1: [{ outcome: 'done', at: Date.now() - 60000, with: ['r2'], n: 1 }] }, { note: 1, teams: { [odd]: { roof: 0, name: '별팀' } } }).replace(/"id":"r([12])"/g, (_, i) => `"id":"r${i}","team":${JSON.stringify(odd)}`) });
    await page.press('[data-tab="notes"]');
    await page.press('.done .keep');
    await page.evaluate(`[...document.querySelectorAll('.told')].find((b) => b.textContent.includes('별팀')).click()`);
    check(await page.evaluate(`document.querySelector('[data-tab="village"]').getAttribute('aria-current')`) === 'page', '마을로 가지 않습니다');
    return page;
  });

  test('겹쳐 저장한 편지 기억은 늦게 끝난 옛 저장이 새것을 덮지 않고, 저장이 대답하지 않아도 편지는 온다', async () => {
    const { createLetters } = await import('../worker/letters.mjs');
    const chat = (id) => `orca_session_id:${id}`;
    const row = (n) => ({ sequence: n, id: `m${n}`, type: 'question', from_handle: chat('a'), to_handle: chat('b'), created_at: new Date(T + n * 1000).toISOString(), payload: null });
    const messages = [row(1)];
    const run = async (args) => JSON.stringify({ result: args[0] === 'agent' ? { agents: [{ orcaSessionId: 'a', worktreeId: 'A' }, { orcaSessionId: 'b', worktreeId: 'B' }] } : { messages: [...messages].reverse() } });
    let saved = null;
    const held = [];
    const letters = createLetters(run, Date.now, { get: async () => null, set: (value) => new Promise((done) => { held.push(() => { saved = structuredClone(value); done(); }); }) });
    const soon = (promise) => Promise.race([promise.then((list) => list.length), new Promise((done) => setTimeout(done, 300, 'late'))]);
    const first = letters();
    await new Promise((done) => setTimeout(done, 20));
    messages.push(row(2));
    const second = letters();
    await new Promise((done) => setTimeout(done, 20));
    for (let i = held.length - 1; i >= 0; i -= 1) held.splice(i, 1)[0](); // the last one first
    for (let i = 0; i < 5; i += 1) { await new Promise((done) => setTimeout(done, 10)); held.shift()?.(); }
    await Promise.all([first, second]);
    await new Promise((done) => setTimeout(done, 20));
    held.shift()?.();
    check(saved.questions.length === 2, `질문이 ${saved.questions.length}개 남습니다`);
    messages.push(row(3));
    check(await soon(letters()) === 3 && await soon(letters()) === 3, '저장을 기다리느라 편지가 오지 않습니다');
  });

  test('0.2.0이 저장한 마을을 그대로 열고, 이 판이 저장한 마을도 0.2.0이 연다', async () => {
    const old = await of('v0.2.0');
    const storage = memory();
    const first = await old.openStore(storage, undefined, () => 0);
    const before = old.createVillage(first.data);
    before.tick(T);
    for (const home of ['a', 'b', 'c']) before.place({ home, name: home, bot: true });
    before.call('r1', '별명');
    before.join('r2', 'new');
    before.plant(0, 'red', T);
    before.agent({ home: 'c', key: 'long', pane: 'long', state: 'work', since: T, at: T });
    before.letters([1, 2].map((n) => ({ n, id: `m${n}`, from: 'a', to: 'b', kind: 'ask', at: T + n })), T + 3);
    for (let n = 0; n < 12; n += 1) before.agent(ended('abc'[n % 3], `k${n}`, T + n * 2 * HOUR, n % 4 ? 'done' : 'failed'));
    before.clear('r1', before.notes('r1').slice(0, 1), T + DAY);
    await first.save(before.data);
    const store = await openStore(storage, undefined, () => 0);
    assert.deepEqual(store.data, JSON.parse(JSON.stringify(before.data)), '0.2.0의 마을이 달라집니다');
    const village = createVillage(store.data);
    village.roster('c', [{ key: 'long', state: 'done', since: T + DAY, at: T + DAY }], T + 9 * DAY); // with the time it was heard
    check(village.notes('r3').some(({ got }) => got === T + 9 * DAY), '받은 때를 적지 않습니다');
    await store.save(village.data);
    const back = await old.openStore(storage, undefined, () => 0);
    assert.deepEqual(back.data, JSON.parse(JSON.stringify(village.data)), '0.2.0이 다르게 엽니다');
    check(old.createVillage(back.data).people().length === 3, '0.2.0이 열지 못합니다');
  });
};
