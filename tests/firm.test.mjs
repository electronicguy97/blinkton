// What three models found in 0.2.0. Villages of 0.1.0 and 0.2.0 are made by the code of those versions.
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { check } from './browser.mjs';
import { logged } from '../panel/log.mjs';
import { openStore } from '../panel/store.mjs';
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
};
