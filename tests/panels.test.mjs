// One village open in several panels. Orca keeps a panel for each workspace, so this is how it is used.
import assert from 'node:assert/strict';
import { logged } from '../panel/log.mjs';
import { openStore, paced } from '../panel/store.mjs';
import { createVillage } from '../panel/village.mjs';
import { inOwnTime } from './clock.mjs';

const T = new Date(2026, 0, 5, 12).getTime();
function memory(slow = () => 0) {
  const values = {};
  const late = async () => { for (let i = slow(); i > 0; i -= 1) await new Promise(setImmediate); };
  return {
    values,
    async get(key) { await late(); return structuredClone(values[key]); },
    async set(key, value) { await late(); values[key] = structuredClone(value); },
    async delete(key) { await late(); delete values[key]; },
    async keys() { return Object.keys(values); },
  };
}
// As app.mjs saves.
async function panel(storage, rest) {
  const store = await openStore(storage, undefined, rest);
  const village = logged(createVillage(store.data));
  return { village, save: (look = false) => store.save(village.data, { look, log: village }) };
}
// Holds or breaks one call: gate.on('set', 'v2.head') answers a promise that is done when the call came, and gate.go() lets it go on.
function gated(storage) {
  let wish = null;
  const call = async (method, key, value) => {
    if (wish?.method !== method || wish.key !== key) return storage[method](key, value);
    const { late, came, go } = wish;
    wish = null;
    if (late) await storage[method](key, value);
    came();
    await go;
    if (!late) await storage[method](key, value);
    return undefined;
  };
  const gate = {
    on(method, key, late = false) { let came; let go; const all = { method, key, late, go: new Promise((done, fail) => { go = done; gate.fail = () => fail(new Error('reply lost')); }) }; const here = new Promise((done) => { came = done; }); wish = { ...all, came }; gate.go = go; return here; },
  };
  return [{ get: (key) => call('get', key), set: (key, value) => call('set', key, value), delete: (key) => call('delete', key), keys: storage.keys }, gate];
}
const read = async (storage) => (await openStore(storage)).data;
const HOUR = 3600000; // works further apart than this are a note each
const work = (home, n, outcome = 'done', key = `${home} ${n}`) => ({ home, key, pane: `p${n}`, state: 'done', outcome, at: T + 2 * n * HOUR, since: T + 2 * n * HOUR });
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
    a.village.data.cleared = 2;
    await a.save();
    await b.save(true);
    a.village.plant(0, 'red', T);
    a.village.agent(work('x', 1));
    await a.save();
    b.village.agent(work('y', 2));
    b.village.call('r2', '둘째');
    b.village.drop(['day'], T);
    await b.save();
    a.village.clear('r1', a.village.notes('r1'), T);
    a.village.regular('garden', { id: 'r1', home: 'x' });
    await a.save();
    const { beds, residents: [x, y], cleared, guests } = await read(storage);
    assert.deepEqual([beds[0]?.colour, x.notes.length, x.spot, y.notes.length, y.nick, cleared, guests?.here.length > 0], ['red', 0, 'garden', 1, '둘째', 3, true]);
  });

  test('단골을 바꾸는 사이 새 봇이 사라져도 원래 단골이 남는다', async () => {
    const [storage, a, b] = await two();
    a.village.data.cleared = 3;
    a.village.regular('garden', { id: 'r1', home: 'x' });
    await a.save();
    await b.save(true);
    b.village.regular('garden', { id: 'r2', home: 'y' });
    a.village.gone('y');
    await a.save();
    await b.save();
    await a.save(true);
    for (const { residents } of [await read(storage), a.village.data, b.village.data]) assert.deepEqual(residents.map(({ home, spot }) => [home, spot]), [['x', 'garden']]);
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

  test('빈 마을을 두 곳에서 처음 열고 차례로 저장해도 둘 다 남고, 새 봇의 별명이 바뀌지 않는다', async () => {
    const storage = memory();
    const [a, b] = [await panel(storage), await panel(storage)];
    a.village.place({ home: 'x', name: 'x', bot: true, near: true });
    a.village.agent(work('x', 1, 'failed'));
    a.village.call('r1', '알파');
    await a.save();
    b.village.place({ home: 'y', name: 'y', bot: true, near: true });
    b.village.call('r1', '베타');
    b.village.tick(T + 86400000);
    await b.save();
    await a.save(true);
    const { residents } = await read(storage);
    assert.deepEqual(residents.map(({ id, home, nick, notes }) => [id, home, nick, notes.length]), [['r1', 'x', '알파', 1], ['r2', 'y', '베타', 0]]);
  });

  test('다른 패널의 마지막 쓰기가 늦어 저장한 것을 덮어도 다음에 되살린다', async () => {
    const [storage, a] = await two();
    const [slow, gate] = gated(storage);
    const b = await panel(slow);
    b.village.plant(1, 'yellow', T);
    const here = gate.on('set', 'v2.head');
    const saving = b.save();
    await here;
    a.village.plant(0, 'red', T);
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    gate.go();
    await saving;
    await a.save(true);
    await b.save(true);
    for (const { beds, residents } of [await read(storage), a.village.data, b.village.data]) assert.deepEqual([beds[0]?.colour, beds[1]?.colour, residents[0].notes.length], ['red', 'yellow', 1]);
  });

  test('쓰는 사이에 생긴 일을 저장한 것으로 치지 않고, 대답만 잃은 저장은 다시 세지 않는다', async () => {
    const [storage, first, b] = await two();
    const [slow, gate] = gated(storage);
    const a = await panel(slow);
    a.village.call('r1', '하나');
    let here = gate.on('set', 'v2.head', true);
    const saves = [a.save()];
    await here;
    a.village.agent(work('x', 1, 'failed'));
    saves.push(a.save(true));
    gate.go();
    await Promise.all(saves);
    assert.equal((await read(storage)).residents[0].notes.length, 1);
    a.village.agent({ ...work('y', 2), state: 'work', outcome: undefined });
    a.village.agent(work('y', 3, 'done', `y 2`));
    here = gate.on('set', 'v2.head', true);
    const lost = a.save();
    await here;
    gate.fail();
    await assert.rejects(lost);
    await b.save(true);
    b.village.clear('r2', structuredClone(b.village.notes('r2')), T);
    await b.save();
    await a.save(true);
    await first.save(true);
    for (const { residents, cleared, days } of [await read(storage), first.village.data]) assert.deepEqual([residents[1].notes.length, cleared, Object.values(days).reduce((sum, { works }) => sum + (works?.r2?.done ?? 0), 0)], [0, 1, 1]);
  });

  test('패널마다 다르게 모인 쪽지를 치워도 읽은 일만 치운다', async () => {
    const near = (home, n, outcome) => ({ ...work(home, 0, outcome, `${home} ${n}`), pane: `p${n}`, at: T + n * 5000, since: T + n * 5000 });
    // The same moment, other works.
    let [storage, a, b] = await two();
    a.village.agent({ ...near('x', 1, 'failed') });
    b.village.agent({ ...near('x', 1), key: 'other', pane: 'p2' });
    b.village.clear('r1', structuredClone(b.village.notes('r1')), T);
    await a.save();
    await b.save();
    assert.deepEqual((await read(storage)).residents[0].notes.map(({ outcome, pane }) => [outcome, pane]), [['failed', 'p1']]);
    // Read together here, and apart there.
    [storage, a] = await two();
    a.village.agent(near('x', 1));
    await a.save();
    b = await panel(storage);
    const c = await panel(storage);
    a.village.agent(near('x', 2, 'failed'));
    a.village.agent(near('x', 3));
    b.village.agent(near('x', 3));
    b.village.clear('r1', structuredClone(b.village.notes('r1')), T);
    await a.save();
    await b.save();
    assert.deepEqual((await read(storage)).residents[0].notes.map(({ outcome, pane, count }) => [outcome, pane, count]), [['failed', 'p2', undefined]]);
    c.village.agent(near('x', 4));
    c.village.clear('r1', structuredClone(c.village.notes('r1')), T);
    await c.save();
    assert.deepEqual((await read(storage)).residents[0].notes.map(({ pane }) => pane), ['p2']);
  });

  test('되돌린 쪽지를 다른 패널에서 치워도 다시 세지 않고, 강아지가 새로 가져간 것은 돌려주지 않는다', async () => {
    let [storage, a] = await two();
    a.village.agent(work('x', 1, 'failed'));
    a.village.agent(work('x', 2, 'failed'));
    await a.save();
    let b = await panel(storage);
    const list = a.village.keepsake([['r1', a.village.notes('r1')]]);
    a.village.clear('r1', list[0][1], T);
    await a.save();
    a.village.giveBack(list);
    await a.save();
    b.village.clear('r1', structuredClone(b.village.notes('r1')), T);
    await b.save();
    assert.equal((await read(storage)).cleared, 2);
    [storage, a] = await two();
    a.village.agent(work('x', 1));
    a.village.collect(T + 3 * 86400000);
    await a.save();
    b = await panel(storage);
    a.village.dogGivesBack();
    a.village.clear('r1', structuredClone(a.village.notes('r1')), T);
    a.village.agent(work('x', 2));
    a.village.collect(T + 4 * 86400000);
    await a.save();
    b.village.dogGivesBack();
    await b.save();
    const { taken, residents } = await read(storage);
    assert.deepEqual([taken.notes.flatMap(([, notes]) => notes.map(({ pane }) => pane)), residents[0].notes.filter(({ pane }) => pane === 'p2').length], [['p2'], 0]);
  });

  test('저장하지 못하는 동안 같은 것을 수천 번 들어도 본 적 없는 실패를 잃지 않고, 지운 집을 되살리지 않는다', async () => {
    const [storage, a, b] = await two();
    a.village.agent(work('x', 1, 'failed'));
    for (let i = 0; i < 6000; i += 1) a.village.place({ home: 'xy'[i % 2], name: 'xy'[i % 2], bot: true, near: true });
    b.village.only(['x']);
    b.village.plant(0, 'red', T);
    await b.save();
    await a.save();
    const { residents, beds } = await read(storage);
    assert.deepEqual([residents.map(({ home, notes }) => [home, notes.length]), beds[0].colour], [[['x', 1]], 'red']);
  });

  test('Orca가 너무 많다고 돌려보낸 저장은 조금 뒤 다시 한다', async () => {
    const [storage, a] = await two();
    let refused = 0;
    const full = { ...storage, set: async (key, value) => { if (refused < 2) { refused += 1; throw Object.assign(new Error('too many panel requests'), { code: 'rate_limited' }); } return storage.set(key, value); } };
    const b = await panel(full);
    b.village.plant(0, 'red', T);
    await b.save();
    assert.deepEqual([refused, (await read(storage)).beds[0].colour, a.village.data.beds], [2, 'red', undefined]);
  });

  test('쉬지 않고 바뀌어도 저장이 3초 넘게 밀리지 않는다', async () => {
    const gaps = await inOwnTime(['panel/store.mjs', 'panel/village.mjs', 'panel/log.mjs'], async ({ openStore }, { createVillage }, { logged }) => {
      const values = {};
      const heads = [];
      const store = await openStore({
        get: async (key) => structuredClone(values[key]),
        set: async (key, value) => { values[key] = structuredClone(value); if (key === 'v2.head') heads.push(performance.now()); },
        delete: async (key) => { delete values[key]; },
        keys: async () => Object.keys(values),
      });
      const village = logged(createVillage(store.data));
      for (const home of ['x', 'y']) village.place({ home, name: home, bot: true, near: true });
      heads.push(performance.now());
      for (let n = 1; n <= 600; n += 1) {
        const at = Date.now();
        village.agent({ home: 'xy'[n % 2], key: `${n}`, pane: `p${n}`, state: 'done', outcome: 'done', at, since: at });
        store.save(village.data, { log: village });
        await new Promise((done) => setTimeout(done, 200));
      }
      return heads.slice(1).map((at, i) => at - heads[i]);
    });
    assert.ok(gaps.length > 40 && Math.max(...gaps) < 3000, `저장 사이가 ${gaps.map(Math.round)}`);
  });

  test('마지막 쓰기가 한도에 걸려 기다린 뒤에는 그사이 다른 패널이 저장한 것을 먼저 받는다', async () => {
    const [storage, a] = await two();
    let refuse = true;
    let refused;
    const here = new Promise((done) => { refused = done; });
    const b = await panel({ ...storage, set: async (key, value) => { if (refuse && key === 'v2.head') { refuse = false; refused(); throw Object.assign(new Error('too many panel requests'), { code: 'rate_limited' }); } return storage.set(key, value); } });
    b.village.plant(1, 'yellow', T);
    const saving = b.save();
    await here;
    a.village.plant(0, 'red', T);
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    await saving;
    const { beds, residents } = await read(storage); // the first panel is closed by now
    assert.deepEqual([beds[0]?.colour, beds[1]?.colour, residents[0].notes.length], ['red', 'yellow', 1]);
  });

  test('목록에서 끝난 것만 안 일이 실패였다고 알려지면 실패로 고친다', async () => {
    const [storage, a, b] = await two();
    const start = { ...work('x', 1), state: 'work', outcome: undefined };
    const end = T + 3 * HOUR;
    for (const { village } of [a, b]) village.agent(start);
    a.village.roster('x', [{ key: 'x 1', state: 'done', since: end, at: end + 9000 }]);
    b.village.agent({ ...work('x', 1, 'failed'), at: end, since: end });
    await a.save();
    await b.save();
    await a.save(true);
    for (const { residents, days } of [await read(storage), a.village.data]) {
      assert.deepEqual(residents[0].notes.map(({ outcome, pane, count }) => [outcome, pane, count]), [['failed', 'p1', undefined]]);
      const works = Object.values(days).map((day) => day.works?.r1).filter(Boolean);
      assert.deepEqual(works.map(({ failed = 0, unknown = 0 }) => [failed, unknown]), [[1, 0]]);
    }
  });

  test('강아지가 가져간 묶음의 일부만 돌려받아도 나머지를 잃지 않는다', async () => {
    const [storage, a, b] = await two();
    const near = (n) => ({ ...work('x', 0, 'done', `x ${n}`), pane: `p${n}`, at: T + n * 5000, since: T + n * 5000 });
    for (const { village } of [a, b]) village.agent(near(1));
    a.village.agent(near(2));
    for (const { village } of [a, b]) village.collect(T + 3 * 86400000);
    b.village.dogGivesBack();
    await a.save();
    await b.save();
    const { taken, residents } = await read(storage);
    const panes = (notes) => notes.flatMap(({ works }) => works.map(([, , pane]) => pane));
    assert.deepEqual([panes(residents[0].notes), panes(taken.notes.flatMap(([, notes]) => notes))], [['p1'], ['p2']]);
  });

  test('0.1에서 온 묶음 쪽지도 두 패널에서 한 번만 센다', async () => {
    const storage = memory();
    storage.values.village = { version: 1, next: 2, seen: {}, cleared: 0, residents: [{ id: 'r1', home: 'x', name: 'x', bot: true, look: {}, notes: [{ outcome: 'failed', at: T + 5000, from: T, count: 2, pane: 'p1' }, { outcome: 'stopped', at: T + 9000, pane: 'p3' }] }] };
    const [a, b] = [await panel(storage), await panel(storage)];
    const list = a.village.keepsake([['r1', a.village.notes('r1')]]);
    const old = structuredClone(b.village.notes('r1'));
    a.village.clear('r1', list[0][1], T);
    await a.save();
    a.village.giveBack(list);
    await a.save();
    b.village.clear('r1', old, T);
    await b.save();
    const { cleared, residents } = await read(storage);
    assert.deepEqual([cleared, residents[0].notes.length], [2, 0]);
  });

  test('한 패널만 들은 실패는 다른 패널이 그 집을 먼저 지웠어도 읽을 때까지 남고, 숫자처럼 생긴 별명은 그대로다', async () => {
    const [storage, a, b] = await two();
    b.village.agent(work('x', 1, 'failed'));
    b.village.gone('x');
    a.village.gone('x');
    a.village.place({ home: 'z', name: 'z', bot: true, near: true });
    await a.save();
    b.village.place({ home: 'w', name: 'w', bot: true, near: true });
    b.village.call('r3', 'r2');
    await b.save();
    await a.save(true);
    const { residents } = await read(storage);
    assert.deepEqual(residents.map(({ home, name, nick, left, notes }) => [home, name, nick, left, notes.length]).sort(), [[null, 'x', undefined, true, 1], ['w', 'w', 'r2', undefined, 0], ['y', 'y', undefined, undefined, 0], ['z', 'z', undefined, undefined, 0]].sort());
  });

  test('마지막 조회가 한도에 걸려도 그사이 다른 패널이 저장한 것을 덮지 않고, 마을은 늘 열린다', async () => {
    const [storage] = await two();
    const a = await panel(storage, () => 0);
    let calls = 0;
    let refuse = 0;
    let looked = null;
    const here = new Promise((done) => { looked = done; });
    const bridge = paced({
      ...storage,
      async get(key) {
        calls += 1;
        if (key !== 'v2.head' || refuse === 0) return storage.get(key);
        refuse -= 1;
        if (refuse) throw Object.assign(new Error('too many panel requests'), { code: 'rate_limited' });
        const head = await storage.get(key);
        looked();
        return head;
      },
      async set(key, value) {
        calls += 1;
        await storage.set(key, value);
        if (!key.startsWith('v2.save.')) return;
        while (calls < 96) await bridge.get('x'); // so the look before the head takes the last room this panel has
        refuse = 3;
      },
    });
    const b = await panel(bridge, () => 0);
    b.village.plant(1, 'yellow', T);
    await b.save(); // the next one writes both heads
    b.village.agent(work('y', 2));
    const saving = b.save();
    await here;
    a.village.call('r1', '하나');
    await a.save();
    a.village.plant(0, 'red', T);
    await a.save();
    await saving;
    const { beds, residents: [x, y] } = await read(storage);
    assert.deepEqual([beds[0]?.colour, x.nick, y.notes.length], ['red', '하나', 1]);
  });

  test('다른 패널의 늦은 머리가 가리키는 쪽을 지우지 않는다', async () => {
    const [storage, a] = await two();
    const [slow, gate] = gated(storage);
    const b = await panel(slow);
    b.village.plant(1, 'yellow', T);
    const here = gate.on('set', 'v2.head');
    const saving = b.save();
    await here;
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    a.village.plant(0, 'red', T);
    await a.save();
    a.village.call('r2', '둘째');
    await a.save();
    gate.go();
    await saving;
    await read(storage);
    await a.save(true);
    const { beds, residents: [x, y] } = await read(storage);
    assert.deepEqual([beds[0]?.colour, beds[1]?.colour, x.notes.length, y.nick], ['red', 'yellow', 1, '둘째']);
  });

  test('두 저장본이 다 읽히지 않아도 열려 있는 패널이 온전히 다시 쓴다', async () => {
    const [storage, a, b] = await two();
    a.village.plant(0, 'red', T);
    await a.save();
    b.village.agent(work('y', 2, 'failed'));
    for (const key of Object.keys(storage.values)) if (key.startsWith('v2.town.')) delete storage.values[key];
    assert.equal((await read(storage)).mended.how, 'all'); // a new panel opens nevertheless
    await b.save(true);
    await a.save(true);
    const { beds, residents: [, y] } = await read(storage);
    assert.deepEqual([beds[0]?.colour, y.notes.length], ['red', 1]);
  });

  test('닫힌 패널이 남긴 쪽은 다음에 연 패널이 지운다', async () => {
    const storage = memory();
    const pages = () => Object.keys(storage.values).filter((key) => /\d$/.test(key)).length;
    const store = async () => openStore(storage, undefined, () => 0, 20);
    let one = await store();
    for (const name of ['a', 'b', 'c']) { one.data.seen[name] = { done: true, at: T }; await one.save(one.data); }
    storage.values['v2.log.0.1'] = 'left';
    storage.values['letters.1'] = 'other';
    one = await store();
    await one.save(one.data, { look: true });
    assert.equal(storage.values['v2.log.0.1'], 'left'); // another panel may be about to tell of it
    await new Promise((done) => setTimeout(done, 200));
    await one.save(one.data, { look: true });
    assert.deepEqual([storage.values['v2.log.0.1'], storage.values['letters.1']], [undefined, 'other']);
    assert.ok(pages() <= 7, `남은 쪽 ${pages()}`);
    assert.equal(Object.keys((await read(storage)).seen).length, 3);
  });

  test('어떻게 끝났는지 모르고 치운 일이 실패였다고 알려지면 다시 세지 않고 돌려놓는다', async () => {
    const end = T + 3 * HOUR;
    const start = { ...work('x', 1), state: 'work', outcome: undefined };
    const failed = { ...work('x', 1, 'failed'), at: end, since: end };
    for (const first of ['a', 'b']) {
      const [storage, a, b] = await two();
      for (const { village } of [a, b]) village.agent(start);
      a.village.roster('x', [{ key: 'x 1', state: 'done', since: end, at: end }]);
      const seen = structuredClone(a.village.notes('r1'));
      assert.equal(seen[0].outcome, null);
      b.village.agent(failed);
      if (first === 'b') await b.save();
      a.village.clear('r1', seen, end);
      await a.save();
      await b.save();
      await a.save(true);
      const { residents, days, cleared } = await read(storage);
      assert.deepEqual(residents[0].notes.map(({ outcome, pane }) => [outcome, pane]), [['failed', 'p1']], first);
      assert.equal(Object.values(days).reduce((sum, { works }) => sum + (works?.r1?.failed ?? 0), 0), 1);
      a.village.clear('r1', structuredClone(a.village.notes('r1')), end);
      assert.equal(a.village.data.cleared, 1);
      a.village.agent(failed);
      assert.equal(a.village.notes('r1').length, 0);
      assert.ok(cleared <= 1);
    }
  });

  test('모르고 끝난 일이 실패였다고 알려질 때 집이 이미 지워졌거나 날이 바뀌었어도 고친다', async () => {
    const [storage, a, b] = await two();
    const end = new Date(2026, 0, 5, 23, 59, 59, 700).getTime();
    for (const { village } of [a, b]) village.agent({ ...work('x', 1), state: 'work', outcome: undefined });
    a.village.roster('x', [{ key: 'x 1', state: 'done', since: end, at: end }]);
    b.village.agent({ ...work('x', 1, 'failed'), since: end, at: end + 1000 });
    for (const { village } of [a, b]) village.gone('x');
    await a.save();
    await b.save();
    await a.save(true);
    a.village.collect(end + 4 * 86400000);
    const [x] = a.village.data.residents.filter(({ left }) => left);
    assert.deepEqual([x.home, x.notes.map(({ outcome, pane }) => [outcome, pane])], [null, [['failed', 'p1']]]);
    assert.equal(a.village.data.residents.length, 2);
    assert.deepEqual(Object.values(a.village.data.days).map(({ works }) => works?.r1).filter(Boolean).map(({ failed = 0, unknown = 0 }) => [failed, unknown]), [[1, 0]]);
    assert.deepEqual((await read(storage)).residents.length, 2);
  });

  test('잠깐 읽지 못한 것을 깨진 것으로 보고 다른 패널이 저장한 것을 덮지 않는다', async () => {
    const [storage, a] = await two();
    let blind = 0;
    const b = await panel({ ...storage, get: async (key) => (key.startsWith('v2.town.') && blind-- > 0 ? null : storage.get(key)) });
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    a.village.call('r1', '하나');
    await a.save();
    b.village.plant(1, 'yellow', T);
    blind = 2; // both villages, once
    await b.save();
    const { beds, residents: [x] } = await read(storage); // the first panel is closed by now
    assert.deepEqual([beds[1]?.colour, x.nick, x.notes.length], ['yellow', '하나', 1]);
  });

  test('두 패널이 함께 되살려도 늦은 쪽이 먼저 되살린 마을을 덮지 않는다', async () => {
    const [storage, a] = await two();
    const [slow, gate] = gated(storage);
    const late = await panel(slow);
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    const b = await panel(storage); // knows of what failed, but did not hear it
    a.village.call('r1', '하나');
    await a.save();
    for (const key of Object.keys(storage.values)) if (key.startsWith('v2.town.')) delete storage.values[key];
    const here = gate.on('set', 'v2.head');
    const saving = late.save(true);
    await here;
    await b.save(true);
    gate.go();
    await saving;
    await b.save(true);
    assert.equal((await read(storage)).residents[0].notes.length, 1);
  });

  test('방금 연 패널도 쓰지 않게 된 쪽을 큰 마을에서는 바로 지운다', async () => {
    const storage = memory();
    const first = await openStore({ ...storage, paced: true, room: async () => {} });
    const village = createVillage(first.data);
    for (let i = 0; i < 40; i += 1) village.place({ home: `h${i}`, name: `h${i}`, bot: true, near: true });
    for (let i = 0; i < 40; i += 1) for (let n = 0; n < 20; n += 1) for (let k = 0; k < 11; k += 1) village.agent({ ...work(`h${i}`, n, 'done', `${i} ${n} ${k}`.padEnd(80, 'a')), pane: `${i}`.padEnd(110, 'p') });
    await first.save(village.data);
    village.agent(work('h0', 20));
    await first.save(village.data); // the two villages share few pages now
    const count = () => Object.keys(storage.values).filter((key) => /^v2\.(town|notes|log)/.test(key)).length;
    const one = Object.values(storage.values['v2.head'].pages).flat().length;
    assert.ok(one >= 40, `쪽이 ${one}`);
    const store = await openStore({ ...storage, paced: true, room: async () => {} }, undefined, () => 0);
    const again = createVillage(store.data);
    for (const n of [21, 22, 23]) { again.agent(work('h0', n)); await store.save(again.data); }
    assert.ok(count() <= 2 * one + 2, `한 판이 ${one}쪽인데 ${count()}쪽이 남았습니다`);
  });

  const isKept = (key) => /^v2\.(town|notes|log)/.test(key);
  // A village of so many pages that nothing old can be spared.
  function crowd(village) {
    for (let i = 0; i < 40; i += 1) village.place({ home: `h${i}`, name: `h${i}`, bot: true, near: true });
    for (let i = 0; i < 40; i += 1) for (let n = 0; n < 20; n += 1) for (let k = 0; k < 11; k += 1) village.agent({ ...work(`h${i}`, n, 'done', `${i} ${n} ${k}`.padEnd(80, 'a')), pane: `${i}`.padEnd(110, 'p') });
  }
  for (const big of [false, true]) test(`머리가 아주 늦게 쓰여 옛 쪽을 가리켜도 마을은 열리고 아무것도 잃지 않는다 (${big ? '큰' : '작은'} 마을)`, async () => {
    const storage = memory();
    const fast = (one) => ({ ...one, paced: true, room: async () => {} });
    const [slow, gate] = gated(storage);
    const [first] = [await panel(fast(storage), () => 0)];
    first.village.tick(T);
    for (const home of ['x', 'y']) first.village.place({ home, name: home, bot: true, near: true });
    if (big) crowd(first.village);
    await first.save();
    const open = async (bridge) => {
      const store = await openStore(fast(bridge), undefined, () => 0, 30);
      const village = logged(createVillage(store.data));
      return { village, save: (look = false) => store.save(village.data, { look, log: village }) };
    };
    const [a, b] = [await open(storage), await open(slow)];
    b.village.plant(1, 'yellow', T);
    const here = gate.on('set', 'v2.head');
    const saving = b.save();
    await here;
    const late = new Promise((done) => setTimeout(done, 1200));
    for (const n of [1, 2, 3, 4]) { a.village.agent(work('x', n, 'failed')); await a.save(); await new Promise((done) => setTimeout(done, 60)); }
    await late;
    // Whoever opens it right then sees the newest one that is whole.
    const between = { ...storage.values };
    gate.go();
    await new Promise(setImmediate);
    const seen = memory();
    Object.assign(seen.values, structuredClone(between), { 'v2.head': structuredClone(storage.values['v2.head']) });
    const failed = (data) => data.residents.find(({ home }) => home === 'x').notes.length;
    const opened = await read(seen);
    assert.equal(failed(opened), 4);
    assert.equal(opened.mended.how, 'some');
    // The first panel is closed by now, and the late one finds what it wrote over.
    await saving;
    await b.save(true);
    const data = await read(storage);
    assert.deepEqual([failed(data), data.beds[1].colour, data.mended], [4, 'yellow', undefined]);
  });

  test('머리가 일부만 깨진 채 옛 마을을 든 패널이 저장해도 다른 패널이 저장한 것을 잃지 않는다', async () => {
    const [storage, a, b] = await two();
    b.village.agent(work('x', 1, 'failed'));
    b.village.plant(0, 'red', T);
    await b.save();
    storage.values['v2.head'] = { ...storage.values['v2.head'], sums: { town: 1 } };
    a.village.call('r2', '둘째');
    await a.save();
    await b.save(true);
    for (const { residents: [x, y], beds, mended } of [await read(storage), a.village.data, b.village.data]) assert.deepEqual([x.notes.length, y.nick, beds[0].colour, mended], [1, '둘째', 'red', undefined]);
  });

  test('쪽지를 읽지 못해도 나머지 마을은 열리고, 읽지 못한 것을 지우지 않으며, 그렇다고 알린다', async () => {
    const [storage, a] = await two();
    a.village.plant(0, 'red', T);
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    for (const key of Object.keys(storage.values)) if (key.startsWith('v2.notes.')) delete storage.values[key];
    const left = Object.keys(storage.values).filter(isKept);
    const store = await openStore(storage, undefined, () => 0, 20);
    const village = logged(createVillage(store.data));
    assert.deepEqual([village.data.beds[0].colour, village.people().map(({ name }) => name), village.data.mended.how], ['red', ['x', 'y'], 'some']);
    for (const n of [1, 2, 3, 4]) {
      village.agent(work('y', n));
      await store.save(village.data, { log: village });
      await new Promise((done) => setTimeout(done, 150));
    }
    for (const key of left) assert.ok(key in storage.values, `${key}을 지웠습니다`);
    assert.ok(Object.keys(storage.values).filter(isKept).length <= left.length + 9);
    assert.equal((await read(storage)).residents[1].notes.length, 4);
    // Nothing can be read at all.
    const none = memory();
    none.values['v2.head'] = 'torn';
    assert.equal((await read(none)).mended?.how, 'all');
  });

  test('새로 시작한 마을은 저장한 뒤에도, 다시 열어도 새로 시작했다고 알린다', async () => {
    const [storage, a] = await two();
    a.village.plant(0, 'red', T);
    await a.save();
    // The head is whole, and the pages of every save are gone.
    for (const key of Object.keys(storage.values)) if (/^v2\.(town|save)\./.test(key)) delete storage.values[key];
    const b = await panel(storage);
    const { mended } = b.village.data;
    assert.equal(mended.how, 'all');
    for (const n of [1, 2]) {
      b.village.agent(work('x', n));
      await b.save(true);
      assert.deepEqual([b.village.data.mended, (await read(storage)).mended], [mended, mended]);
    }
  });

  test('읽지 못했다는 새 알림을 다른 패널이 저장한 옛 알림이 덮지 않는다', async () => {
    const [storage, a, b] = await two();
    const old = { at: Date.now() - 30 * HOUR, how: 'all' };
    b.village.data.mended = old;
    b.village.agent(work('x', 1));
    await b.save();
    const whole = structuredClone(storage.values['v2.head']);
    b.village.agent(work('x', 2));
    await b.save();
    const { revision } = storage.values['v2.head'];
    for (const key of Object.keys(storage.values)) if (/^v2\.(town|notes|log)\./.test(key) && key.endsWith(`.${revision}`)) storage.values[key] = 'torn';
    a.village.agent(work('y', 1));
    await a.save();
    assert.ok(storage.values['v2.head'].past.includes(whole.check)); // it went on from the one that is whole
    for (const { mended } of [a.village.data, await read(storage)]) assert.deepEqual([mended.how, mended.at > old.at], ['some', true]);
  });

  for (const [what, lists, more] of [['깨져도', 'torn'], ['없어져도', undefined], ['깨지고 0.1의 마을에서 다시 옮겨도', 'torn', true], ['없어지고 0.1의 마을에서 다시 옮겨도', undefined, true]]) test(`머리와 저장 목록이 모두 ${what} 옛 쪽을 지우거나 덮어쓰지 않는다`, async () => {
    const [storage, a] = await two();
    for (const n of [1, 2]) { a.village.agent(work('x', n, 'failed')); await a.save(); }
    storage.values['v2.head'] = 'torn';
    for (const key of Object.keys(storage.values)) if (key.startsWith('v2.save.')) { if (lists) storage.values[key] = lists; else delete storage.values[key]; }
    if (more) storage.values.village = { version: 1, next: 2, cleared: 0, seen: {}, residents: [{ id: 'r1', home: 'x', name: 'x', notes: [] }] };
    const old = Object.entries(storage.values).filter(([key]) => /^v2\.(town|notes|log)\./.test(key));
    assert.ok(old.length >= 4);
    const store = await openStore(storage, () => 0, () => 0, 20);
    const village = logged(createVillage(store.data));
    assert.equal(village.data.mended.how, more ? 'some' : 'all');
    for (const n of [1, 2, 3, 4, 5]) {
      village.agent(work('y', n));
      await store.save(village.data, { log: village });
      await new Promise((done) => setTimeout(done, 150));
    }
    for (const [key, value] of old) assert.deepEqual(storage.values[key], value, key);
    assert.ok(Object.keys(storage.values).filter(isKept).length <= old.length + 9);
    assert.equal((await read(storage)).residents.find(({ home }) => home === 'y').notes.length, 5);
  });

  test('읽지 못한 쪽이 아주 많으면 저장할 자리를 남기고 나머지만 둔다', async () => {
    const storage = memory();
    storage.values['v2.head'] = 'torn';
    for (let n = 1; n <= 200; n += 1) storage.values[`v2.notes.0.${n}`] = 'old';
    const store = await openStore(storage, () => 0, () => 0, 20);
    const village = logged(createVillage(store.data));
    for (const n of [1, 2, 3, 4]) {
      village.agent(work('y', n));
      await store.save(village.data, { log: village });
      await new Promise((done) => setTimeout(done, 150));
    }
    const left = Object.values(storage.values).filter((value) => value === 'old').length;
    assert.ok(left > 100 && left <= 131, `${left}`);
  });

  test('두 패널에서 동시에 새 팀을 만들고 이름을 지어도 둘 다 남는다', async () => {
    const [storage, a, b] = await two();
    a.village.join('r1', 'new');
    a.village.rename('t1', '알파');
    await a.save();
    b.village.join('r2', 'new');
    b.village.rename('t1', '베타');
    await b.save();
    await a.save(true);
    for (const data of [await read(storage), a.village.data, b.village.data]) assert.deepEqual(data.residents.map(({ team }) => data.teams[team].name), ['알파', '베타']);
  });

  test('두 패널이 조금 다른 시각으로 들은 한 가지 일은 하나다', async () => {
    const [storage, a, b] = await two();
    const end = T + 3 * HOUR;
    for (const { village } of [a, b]) village.agent({ ...work('x', 1), state: 'work', outcome: undefined });
    a.village.roster('x', [{ key: 'x 1', state: 'done', since: end, at: end }]);
    b.village.agent({ ...work('x', 1, 'failed'), since: end + 5, at: end + 9 });
    await a.save();
    await b.save();
    await a.save(true);
    for (const { residents: [x] } of [await read(storage), a.village.data]) assert.deepEqual(x.notes.map(({ outcome, count }) => [outcome, count]), [['failed', undefined]]);
  });

  for (const wait of [130, 1200]) test(`마지막 조회의 대답이 ${wait}ms 늦어 다른 패널이 저장한 것을 덮어도 되살린다`, async () => {
    const [storage] = await two();
    const a = await panel(storage, () => 0);
    let hold = false;
    let came;
    let go;
    const here = new Promise((done) => { came = done; });
    const open = new Promise((done) => { go = done; });
    const b = await panel({
      ...storage,
      async get(key) { const value = await storage.get(key); if (key === 'v2.head' && hold) { hold = false; came(); await open; } return value; },
      async set(key, value) { await storage.set(key, value); if (key.startsWith('v2.save.') && hold === null) hold = true; },
    }, () => 0);
    hold = null;
    b.village.call('r2', '늦은');
    const saving = b.save();
    await here;
    a.village.agent(work('x', 1, 'failed'));
    const started = performance.now();
    await a.save(); // and is closed
    await new Promise((done) => setTimeout(done, Math.max(0, wait - (performance.now() - started))));
    go();
    await saving;
    const { residents: [x, y] } = await read(storage);
    assert.deepEqual([x.notes.length, y.nick], [1, '늦은']);
  });

  test('시계가 뒤로 간 뒤 머리가 깨져도 나중에 저장한 마을이 열린다', async () => {
    const [storage, a] = await two();
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    const { check } = storage.values['v2.head'];
    const last = Object.values(storage.values).find((one) => one.check === check);
    assert.ok(last);
    // As if it had been written with a clock five minutes behind.
    const { revision, pages, sums, past } = last;
    let sum = 2166136261;
    for (const char of JSON.stringify([revision, last.time - 300000, pages, sums, past])) sum = Math.imul(sum ^ char.charCodeAt(0), 16777619);
    storage.values[`v2.save.${revision}`] = { ...last, time: last.time - 300000, check: sum >>> 0 };
    storage.values['v2.head'] = {};
    assert.equal((await read(storage)).residents[0].notes.length, 1);
  });

  test('먼저 저장을 시작한 다른 패널의 것을 덮어도 되살린다', async () => {
    const [storage] = await two();
    const [firstBridge, first] = gated(storage);
    const [lateBridge, late] = gated(storage);
    const a = await panel(firstBridge, () => 0);
    const b = await panel(lateBridge, () => 0);
    a.village.agent(work('x', 1, 'failed'));
    let here = first.on('set', 'v2.head');
    const one = a.save();
    await here;
    await new Promise((done) => setTimeout(done, 20));
    b.village.call('r2', '늦은');
    here = late.on('set', 'v2.head');
    const other = b.save();
    await here;
    first.go();
    await one; // and is closed
    late.go();
    await other;
    const { residents: [x, y] } = await read(storage);
    assert.deepEqual([x.notes.length, y.nick], [1, '늦은']);
  });

  test('덮은 것을 되살리는 사이에 다른 패널이 또 저장해도 둘 다 남는다', async () => {
    const [storage] = await two();
    const a = await panel(storage, () => 0);
    let step = null;
    let came;
    let go;
    const hold = () => { const here = new Promise((done) => { came = done; }); return here; };
    let open = new Promise((done) => { go = done; });
    const b = await panel({
      ...storage,
      async get(key) {
        const value = await storage.get(key);
        if ((step === 'check' && key === 'v2.head' && value.revision !== base) || (step === 'read' && key.startsWith('v2.notes.'))) { step = null; came(); await open; }
        return value;
      },
    }, () => 0);
    const base = storage.values['v2.head'].revision;
    b.village.call('r2', '늦은');
    step = 'check';
    let here = hold();
    const saving = b.save();
    await here;
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    step = 'read';
    here = hold();
    const first = go;
    open = new Promise((done) => { go = done; });
    first();
    await here;
    a.village.agent(work('x', 2, 'failed'));
    await a.save(); // and is closed
    go();
    await saving;
    await b.save(true);
    const { residents: [x, y] } = await read(storage);
    assert.deepEqual([x.notes.length, y.nick], [2, '늦은']);
  });

  test('머리가 된 적 없는 첫 시도보다 나중에 저장한 온전한 판이 먼저 열린다', async () => {
    const [storage] = await two();
    const a = await panel(storage, () => 0);
    let came;
    let go;
    const here = new Promise((done) => { came = done; });
    const open = new Promise((done) => { go = done; });
    let wait = true;
    const b = await panel({ ...storage, async set(key, value) { await storage.set(key, value); if (wait && key.startsWith('v2.save.')) { wait = false; came(); await open; } } }, () => 0);
    b.village.call('r2', '늦은');
    const saving = b.save();
    await here;
    await new Promise((done) => setTimeout(done, 20));
    a.village.agent(work('x', 1, 'failed'));
    await a.save();
    go();
    await saving;
    const { pages, revision } = storage.values['v2.head'];
    assert.equal(pages.town[0], revision);
    storage.values[`v2.town.0.${revision}`] = '{';
    const { residents: [x], mended } = await read(storage);
    assert.deepEqual([x.notes.length, mended.how], [1, 'some']);
  });
};
