// What 0.3.1 made easier to see, and broken values that kept something from opening or being saved.
import { check, sleep } from './browser.mjs';
import { logged } from '../panel/log.mjs';
import { isWhole, mend } from '../panel/migrate.mjs';
import { openStore } from '../panel/store.mjs';
import { createVillage } from '../panel/village.mjs';

const memory = (values = {}) => ({ values, get: async (key) => structuredClone(values[key]) ?? null, set: async (key, value) => { values[key] = structuredClone(value); }, delete: async (key) => { delete values[key]; }, keys: async () => Object.keys(values) });
const seeded = (village) => ({ before: `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify(village))}); }` });
const contrast = (page) => page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
const ground = (page, selector) => page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((n) => getComputedStyle(n).backgroundColor)`);

export default (test, openPage) => {
  for (const width of [219, 350]) test(`Tab으로 도는 동안 노란 버튼에서도 초점선이 바탕과 다른 색이다, 폭 ${width}`, async () => {
    const page = await openPage('demo/index.html?bots=18', { width, still: true, language: null });
    await page.evaluate(`for (const i of [3, 5]) fake.agent({ home: 'home-' + i, key: 'agent-' + i, pane: 'pane-' + i, state: 'done', outcome: 'done', since: Date.now(), at: Date.now() })`);
    const seen = new Set();
    const round = async (steps) => {
      for (let i = 0; i < steps; i += 1) {
        await page.key('Tab', 9);
        const [name, line, wide, offset, back] = await page.evaluate(`(() => { const n = document.activeElement; const s = getComputedStyle(n); return [n.className + '|' + n.getAttribute('aria-pressed') + '|' + (n.closest('.undo, .speech, .tools')?.className ?? ''), s.outlineColor, parseFloat(s.outlineWidth), parseFloat(s.outlineOffset), s.backgroundColor]; })()`);
        check(wide >= 2 && line !== back, `${name}: 초점선 ${line}이 바탕 ${back}과 같습니다`);
        if (back === 'rgb(255, 224, 122)') { seen.add(name.split('|').at(-1).split(' ')[0] + (name.startsWith('urgent') ? '!' : '')); check(line === 'rgb(27, 31, 59)' && offset === -4, `${name}: ${line} ${offset}`); }
      }
    };
    await page.until(`!!document.querySelector('.tools [aria-pressed="false"]')`, '일하는 봇만 보는 버튼이 없습니다');
    await page.press('.tools [aria-pressed="false"]');
    await page.evaluate(`document.querySelector('[data-tab="village"]').focus()`);
    await round(9);
    await page.press('[data-tab="notes"]');
    await page.press('.all .wide');
    await page.until(`!!document.querySelector('.undo')`, '되돌리기가 없습니다');
    await page.evaluate(`document.querySelector('.undo button').focus()`);
    await page.key('Tab', 9);
    await page.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    check(await page.evaluate(`document.activeElement === document.querySelector('.undo button') && getComputedStyle(document.activeElement).outlineColor`) === 'rgb(27, 31, 59)', '되돌리기의 초점선이 보이지 않습니다');
    check(['speech', 'tools', 'tools!'].every((one) => seen.has(one)), `지나간 노란 버튼이 ${[...seen]}`);
    return page;
  });

  test('Windows 고대비에서 고른 탭, 고른 언어, 끝난 날이 다르게 보인다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true });
    await page.evaluate(`fake.agent({ home: 'home-0', key: 'agent-0', pane: 'pane-0', state: 'done', outcome: 'done', since: Date.now(), at: Date.now() })`);
    await contrast(page);
    const alone = (all, what) => { const [on] = all.filter((color) => all.filter((one) => one === color).length === 1); check(on && new Set(all).size === 2, `${what}: ${all}`); return on; };
    const chosen = alone(await ground(page, '.tab'), '탭');
    await page.press('[data-tab="setup"]');
    check(alone(await ground(page, '.tab'), '탭') === chosen, '고른 탭의 색이 다릅니다');
    const [on] = await ground(page, '.page .list button[aria-pressed="true"]');
    const [off] = await ground(page, '.page .list button[aria-pressed="false"]');
    check(on === chosen && off !== on, `고른 언어 ${on}, 다른 언어 ${off}`);
    await page.shot('contrast-setup');
    await page.press('[data-person="r1"]');
    const days = await ground(page, '.week button');
    check(alone(days, '14일') === chosen && days.at(-1) === chosen, `끝난 날이 ${days}`);
    check((await ground(page, '.key .is-done'))[0] === chosen, '끝남의 설명이 칸과 다릅니다');
    await page.evaluate(`document.querySelector('.week button').focus()`);
    await page.key('Tab', 9);
    check(await page.evaluate(`document.activeElement.closest('.week') && getComputedStyle(document.activeElement).outlineWidth`) === '3px', '날짜의 초점이 보이지 않습니다');
    await page.shot('contrast-bot');
    return page;
  });

  test('열지 못했다는 말은 5초 뒤에도 있고 9초 뒤에는 없으며, 잘됐다는 말은 전처럼 3초다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true });
    await page.evaluate(`window.waits = []; { const real = setTimeout; window.setTimeout = (job, ms, ...rest) => { waits.push(ms); return real(job, ms, ...rest); }; } shut = true;`);
    await page.press('[data-bot="r1"]');
    const shows = `!document.querySelector('.toast').hidden`;
    await page.until(shows, '열지 못한 것을 알리지 않습니다');
    await sleep(5000);
    check(await page.evaluate(shows), '5초 뒤에 사라졌습니다');
    await sleep(4000);
    check(!(await page.evaluate(shows)), '9초 뒤에도 남아 있습니다');
    check((await page.evaluate('waits')).includes(8000) && !(await page.evaluate('waits')).includes(3000), '8초가 아닙니다');
    await page.evaluate(`fake.agent({ home: 'home-1', key: 'agent-1', pane: 'pane-1', state: 'done', outcome: 'done', since: Date.now(), at: Date.now() }); shut = false;`);
    await page.until(`!!document.querySelector('[data-bot="r2"].is-rest, .note')`, '쪽지가 없습니다');
    await page.press('[data-bot="r2"]');
    await page.until(shows, '치웠다고 알리지 않습니다');
    check((await page.evaluate('waits')).includes(3000), '잘됐다는 말이 3초가 아닙니다');
    return page;
  });

  const opened = async (storage, empty) => { const store = await openStore(storage, undefined, () => 0, undefined, empty); const village = logged(createVillage(store.data)); return { village, save: () => store.save(village.data, { log: village }) }; };
  for (const name of ['village', 'v2.save.7']) test(`값이 null인 ${name} 칸만 남아 있으면 한동안 다시 읽어 본 뒤에는 새 마을이 저장된다`, async () => {
    const real = memory({ [name]: null });
    const { village, save } = await opened(real, 500);
    village.place({ home: 'b', name: 'b', bot: true });
    check(await save().then(() => false, () => true) && !real.values['v2.head'], '한 번 보고 빈 칸이라고 믿습니다');
    await save();
    check(real.values['v2.head'] && real.values[name] === null, '저장되지 않거나 남아 있던 칸을 건드립니다');
    check((await openStore(real)).data.residents.map(({ home }) => home).join() === 'b', '저장한 마을이 열리지 않습니다');
  });

  test('저장소가 다 null이라고 하는 동안에는 얼마나 오래되어도 빈 칸이라고 믿지 않는다', async () => {
    const old = { version: 1, next: 2, seen: {}, cleared: 3, residents: [{ id: 'r1', home: 'a', name: 'a', notes: [] }] };
    const real = memory({ village: old });
    let shut = true;
    let listed = false; // as soon as the names were told nothing can be read any more
    const storage = { ...real, get: async (key) => (shut || listed ? null : real.get(key)), keys: async () => { if (shut) return []; listed = Boolean(real.values.block); return real.keys(); } };
    const { village, save } = await opened(storage, 0);
    shut = false;
    real.values.block = true;
    village.place({ home: 'b', name: 'b', bot: true });
    for (let i = 0; i < 2; i += 1) { check(await save().then(() => false, () => true) && !real.values['v2.head'], '읽지 못한 마을 위에 새 마을을 저장합니다'); listed = false; }
    delete real.values.block;
    await save();
    check((await openStore(real)).data.residents.map(({ home }) => home).join() === 'a,b', '옛 마을을 잃습니다');
  });

  for (const what of ['v2.town.', 'v2.notes.', 'v2.save.', 'village']) test(`${what} 칸이 몇 번 읽히지 않다가 어느 때 되살아나도 옛 마을과 새 봇이 모두 남는다`, async () => {
    await Promise.all(Array.from({ length: 16 }, async (_, times) => {
      const real = memory(what === 'village' ? { village: { version: 1, next: 2, seen: {}, cleared: 3, residents: [{ id: 'r1', home: 'a', name: 'a', notes: [] }] } } : {});
      if (what !== 'village') {
        const first = await opened(real);
        first.village.place({ home: 'a', name: 'a', bot: true });
        await first.save();
        delete real.values['v2.head'];
      }
      const old = Object.keys(real.values);
      let left = times;
      const { village, save } = await opened({ ...real, get: async (key) => (old.includes(key) && key.startsWith(what) && left-- > 0 ? null : real.get(key)) });
      village.place({ home: 'b', name: 'b', bot: true });
      for (let i = 0; i < 8; i += 1) if (await save().then(() => true, () => false)) break;
      const homes = (await openStore(real)).data.residents.map(({ home }) => home).sort().join();
      check(homes === 'a,b', `${times}번 읽히지 않은 뒤 ${homes}`);
    }));
  });

  test('저장소를 통째로 읽지 못하는 때가 어떻게 섞여도 새 마을이 옛 마을을 가리지 않는다', async () => {
    // Every read finds the whole file or nothing. Which ones fail comes from a row of numbers that is the same every time.
    await Promise.all(Array.from({ length: 300 }, async (_, seed) => {
      let n = seed * 7919 + 1;
      const chance = () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
      const real = memory();
      const first = await opened(real);
      first.village.place({ home: 'a', name: 'a', bot: true });
      await first.save();
      if (seed % 3 === 0) delete real.values['v2.head'];
      if (seed % 3 === 1) for (const key of Object.keys(real.values)) if (key.startsWith('v2.notes.')) real.values[key] = 'broken';
      let shut = true; // while it opens
      const fails = () => shut || chance() < .2 + (seed % 5) * .15;
      const { village, save } = await opened({ ...real, get: async (key) => (fails() ? null : real.get(key)), keys: async () => (fails() ? [] : real.keys()) }, 1);
      shut = false;
      village.place({ home: 'b', name: 'b', bot: true });
      const end = Date.now() + 12000;
      while (Date.now() < end && !(await save().then(() => true, () => false)));
      const homes = (await openStore(real)).data.residents.map(({ home }) => home).join();
      check(homes.split(',').includes('a'), `${seed}: ${homes}`);
    }));
  });

  test('쪽지가 깨진 저장본의 마을 칸이 뒤늦게 되살아나면 빈 마을로 가리지 않고 살려 연다', async () => {
    await Promise.all(Array.from({ length: 16 }, async (_, times) => {
      const real = memory();
      const first = await opened(real);
      first.village.place({ home: 'a', name: 'a', bot: true });
      first.village.call('r1', '별명');
      await first.save();
      delete real.values['v2.head'];
      const old = Object.keys(real.values);
      for (const key of old) if (key.startsWith('v2.notes.')) real.values[key] = 'broken';
      let left = times;
      const { village, save } = await opened({ ...real, get: async (key) => (old.includes(key) && key.startsWith('v2.town.') && left-- > 0 ? null : real.get(key)) });
      village.place({ home: 'b', name: 'b', bot: true });
      for (let i = 0; i < 8; i += 1) if (await save().then(() => true, () => false)) break;
      const { data } = await openStore(real);
      const homes = data.residents.map(({ home, nick }) => `${home}${nick ?? ''}`).sort().join();
      check(homes === 'a별명,b' && data.mended?.how === 'some' && old.every((key) => key in real.values), `${times}번 읽히지 않은 뒤 ${homes}, ${JSON.stringify(data.mended)}`);
    }));
  });

  test('칸 하나가 null인 동안 저장소가 통째로 읽히지 않은 적이 있으면 기다린 시간을 처음부터 다시 센다', async () => {
    const real = memory({ village: null });
    let shut = false;
    const { village, save } = await opened({ ...real, get: async (key) => (shut ? null : real.get(key)), keys: async () => (shut ? [] : real.keys()) }, 500);
    village.place({ home: 'b', name: 'b', bot: true });
    for (const closed of [false, true, false]) { shut = closed; check(await save().then(() => false, () => true) && !real.values['v2.head'], '장애가 낀 시간까지 셉니다'); }
    await save();
    check(real.values['v2.head'], '다시 센 뒤에도 저장되지 않습니다');
  });

  test('팀의 이름이 __proto__나 constructor여도 공용 객체가 바뀌지 않는다', () => {
    const before = JSON.stringify(Object.getOwnPropertyNames(Object.prototype)) + Object.getOwnPropertyNames(Object);
    for (const team of ['__proto__', 'constructor', 'toString']) for (const field of ['team', 'auto']) for (const teams of [`"${team}": { "roof": 1 }, `, '']) {
      const saved = JSON.parse(`{ "version": 2, "next": 3, "seen": {}, "cleared": 0, "teams": { ${teams}"t1": { "roof": 0, "name": "A" } }, "residents": [{ "id": "r1", "home": "a", "name": "a", "${field}": "${team}", "notes": [] }, { "id": "r2", "home": "b", "name": "b", "team": "t1", "notes": [] }] }`);
      const village = createVillage({ ...mend(saved), version: 2 });
      village.teams();
      village.people();
      village.tick();
      check(({}).roof === undefined && Object.roof === undefined && Object.prototype.toString.roof === undefined && JSON.stringify(Object.getOwnPropertyNames(Object.prototype)) + Object.getOwnPropertyNames(Object) === before, `${team}: 공용 객체가 바뀝니다`);
      check(village.people().map(({ team: of }) => of).join() === ',t1' && village.teams().map(({ id }) => id).join() === 't1', `${team}: ${JSON.stringify(village.teams())}`);
    }
  });

  test('달력에 없는 날짜와 9999년은 날짜로 읽지 않고, 있는 날짜는 그대로 둔다', () => {
    const came = (day) => mend({ version: 2, next: 2, seen: {}, cleared: 0, residents: [{ id: 'r1', home: 'a', name: 'a', came: day, notes: [] }], quiet: day });
    for (const day of ['2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '9999-12-31', '0000-01-01', '2026-1-1', 20260101]) check(came(day).residents[0].came === undefined && came(day).quiet === undefined, `${day}를 받습니다`);
    for (const day of ['2024-02-29', '2026-12-31', '2027-01-01', '1970-01-01', '2099-12-31']) check(came(day).residents[0].came === day && isWhole({ quiet: day }, came(day)), `${day}를 버립니다`);
  });

  test('자리와 모습과 결과가 망가진 저장에서도 손님 앨범, 거둔 쪽지, 쪽지 탭이 열린다', async () => {
    const at = Date.now() - 60000;
    const place = 'x"] y\\';
    const page = await openPage('demo/index.html?bots=2', { width: 219, still: true, ...seeded({ version: 1, next: 3, seen: {}, cleared: 9,
      residents: [{ id: 'r1', home: 'home-0', name: '대장', notes: [{ n: 1, outcome: 'done is-failed', at }, { n: 2, outcome: 'constructor', at: at - 9e6 }, { n: 3, outcome: '', at: at - 18e6 }] }, { id: 'r2', home: 'home-1', name: '별이', notes: [] }],
      things: { [place]: 'bee' }, guests: { here: [], met: { bee: { n: 1, last: at, at: 'constructor', day: '2026-01-01', gift: true } } },
      taken: { at, notes: [['r9', [{ n: 9, outcome: 'done', at }], { id: 'r9', name: '떠난 봇' }], ['r8', [{ n: 8, outcome: 'done', at }], { id: 'r8', name: '이상한 봇', look: { seed: 'x', top: 7 } }]] } }) });
    await page.press('[data-tab="notes"]');
    const lines = await page.evaluate(`[...document.querySelectorAll('.line')].map((n) => n.className + ':' + n.firstChild.textContent).join()`);
    check(lines === 'line is-unknown:끝남,line is-done:끝남,line is-done:끝남', `쪽지가 ${lines}`);
    await page.evaluate(`document.querySelector('.page').scrollTop = 1e6; [...document.querySelectorAll('.page button')].find((b) => /강아지/.test(b.textContent)).click()`);
    check((await page.text('.page')).includes('떠난 봇') && (await page.text('.page')).includes('이상한 봇'), `거둔 쪽지가 열리지 않습니다: ${await page.text('.page')}`);
    await page.press('[data-tab="village"]');
    await page.press('[data-spot="board"]');
    await page.evaluate(`[...document.querySelectorAll('.page button')].find((b) => /앨범/.test(b.textContent)).click()`);
    await page.press('[data-guest="bee"]');
    check(!/native code|undefined/.test(await page.text('.page')), await page.text('.page'));
    await page.evaluate(`[...document.querySelectorAll('.page button')].find((b) => /›/.test(b.textContent)).click()`);
    await page.until(`document.querySelector('[aria-current="page"]').dataset.tab === 'village' && !document.querySelector('.back')`, '놓인 자리로 가지 않습니다');
    return page;
  });
};
