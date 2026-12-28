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
};
