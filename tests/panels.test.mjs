// One village open in several panels. Orca keeps a panel for each workspace, so this is how it is used.
import assert from 'node:assert/strict';
import { logged } from '../panel/log.mjs';
import { openStore } from '../panel/store.mjs';
import { createVillage } from '../panel/village.mjs';

const T = new Date(2026, 0, 5, 12).getTime();
function memory(slow = () => 0) {
  const values = {};
  const late = async () => { for (let i = slow(); i > 0; i -= 1) await new Promise(setImmediate); };
  return {
    values,
    async get(key) { await late(); return structuredClone(values[key]); },
    async set(key, value) { await late(); values[key] = structuredClone(value); },
    async delete(key) { await late(); delete values[key]; },
  };
}
// As app.mjs saves.
async function panel(storage) {
  const store = await openStore(storage);
  const village = logged(createVillage(store.data));
  return { village, save: async (look = false) => {
    let mark = village.mark();
    await store.save(village.data, { look, merge(theirs) { village.adopt(theirs); mark = Math.max(mark, village.mark()); } });
    village.saved(mark);
  } };
}
const read = async (storage) => (await openStore(storage)).data;
const HOUR = 3600000; // works further apart than this are a note each
const work = (home, n) => ({ home, key: `${home} ${n}`, pane: `p${n}`, state: 'done', outcome: 'done', at: T + 2 * n * HOUR, since: T + 2 * n * HOUR });
async function two(slow) {
  const storage = memory(slow);
  const a = await panel(storage);
  a.village.tick(T);
  for (const home of ['x', 'y']) a.village.place({ home, name: home, bot: true, near: true });
  await a.save();
  return [storage, a, await panel(storage)];
}

export default (test) => {
  test('두 패널에서 차례로 한 일이 모두 남는다', async () => {
    const [storage, a, b] = await two();
    a.village.plant(0, 'red', T);
    a.village.agent(work('x', 1));
    await a.save();
    b.village.agent(work('y', 2));
    b.village.call('r2', '둘째');
    b.village.drop(['day'], T);
    await b.save();
    a.village.clear('r1', a.village.notes('r1'), T);
    a.village.regular('garden', 'r1');
    await a.save();
    const { beds, residents: [x, y], cleared, guests } = await read(storage);
    assert.deepEqual([beds[0]?.colour, x.notes.length, x.spot, y.notes.length, y.nick, cleared, guests?.here.length > 0], ['red', 0, 'garden', 1, '둘째', 1, true]);
  });

  test('두 패널이 같은 알림을 듣고 같은 쪽지를 치워도 한 번만 세고, 치운 쪽지가 되살아나지 않는다', async () => {
    const [storage, a, b] = await two();
    for (const one of [a, b]) one.village.agent(work('x', 1));
    await Promise.all([a.save(), b.save()]);
    await b.save(true);
    await a.save(true);
    assert.equal((await read(storage)).residents[0].notes.length, 1);
    const [first, second] = [a, b].map(({ village }) => structuredClone(village.notes('r1')));
    assert.deepEqual(first, second);
    a.village.clear('r1', first, T);
    b.village.clear('r1', second, T);
    await a.save();
    await b.save();
    await a.save(true);
    for (const { cleared, residents: [x] } of [await read(storage), a.village.data, b.village.data]) assert.deepEqual([cleared, x.notes.length], [1, 0]);
  });

  test('아무것도 바뀌지 않은 패널은 저장하지 않고 다른 패널의 마을을 보여 주며, 지운 집은 되살리지 않는다', async () => {
    const [storage, a, b] = await two();
    a.village.only(['x']);
    a.village.call('r1', '하나');
    await a.save();
    const { check } = storage.values['v2.head'];
    await b.save(true);
    assert.equal(storage.values['v2.head'].check, check);
    assert.deepEqual(b.village.people().map(({ name }) => name), ['하나']);
    b.village.only(['x']);
    b.village.plant(1, 'white', T);
    await b.save();
    await a.save(true);
    assert.equal(a.village.data.beds[1].colour, 'white');
    assert.equal(a.village.data.residents.length, 1);
  });

  test('두 패널이 함께, 느리게, 마구 저장해도 한 일을 하나도 잃지 않는다', async () => {
    let seed = 11;
    const some = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    await Promise.all(Array.from({ length: 40 }, async (_, round) => {
      const [storage, ...panels] = await two(() => some(6));
      const saves = [];
      let works = 0;
      for (let n = 1; n <= 14; n += 1) {
        const { village, save } = panels[some(2)];
        const [home, id] = [['x', 'r1'], ['y', 'r2']][some(2)];
        if (some(3)) { village.agent(work(home, n)); works += 1; } else village.clear(id, structuredClone(village.notes(id)), T);
        saves.push(save());
        await new Promise((done) => setTimeout(done, some(4) * 150));
      }
      await Promise.allSettled(saves); // one that failed is saved with the next look
      for (const one of [...panels, ...panels]) await one.save(true);
      const { residents, cleared } = await read(storage);
      const left = residents.flatMap(({ notes }) => notes).reduce((sum, { count }) => sum + (count ?? 1), 0);
      assert.equal(left + cleared, works, `${round}번째에 일 ${works}, 남은 쪽지 ${left}, 치운 쪽지 ${cleared}`);
      assert.deepEqual(panels[0].village.data, panels[1].village.data, `${round}번째에 두 패널이 다릅니다`);
    }));
  });
};
