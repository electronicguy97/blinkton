// The tree of the village: it grows with the days alone, and takes no room from what was there before.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { check } from './browser.mjs';
import { RIDERS } from '../panel/art/guests.mjs';
import { mend } from '../panel/migrate.mjs';
import { dayOf, TREE_AT, treeOf } from '../panel/rules.mjs';
import { emptyVillage } from '../panel/village.mjs';
import { WORDS } from '../panel/words.mjs';

const D = (n) => new Date(Date.UTC(2027, 0, n)).toISOString().slice(0, 10); // day n since the first one
const on = (n) => dayOf(Date.now(), n - 1); // the first day, when today is day n
const NAMES = ['대장', '별이', '망치', '도장이', '까치', '훈장님'];
const town = (n, more = {}) => ({ ...emptyVillage(), version: 1, next: n + 1, visit: { lots: [], asks: 0, guests: 12 }, residents: Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, home: `h${i + 1}`, name: NAMES[i] ?? `봇 ${i + 1}`, bot: true, notes: [] })), ...more });
const met = (...ids) => ({ here: ids.map((id) => ({ id, at: 'square', since: Date.now(), seen: Date.now() })), met: Object.fromEntries(ids.map((id, i) => [id, { n: i + 1, day: dayOf(Date.now()), last: Date.now(), at: 'square' }])), came: Date.now(), checked: Date.now() });
// Orca with these bots, which all rest. window.sets: what was saved. window.minutes: what runs every minute.
const linked = (data, more = '') => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify(data))}); }
  window.sets = []; window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
  window.orca = { on() {}, storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), set: async (key, value) => { sets.push(key); localStorage.setItem(key, JSON.stringify(value)); }, delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) },
    host: { call: async () => ({ agents: [] }) }, plugin: { request: async (name) => (name === 'places' ? { places: ${JSON.stringify(data.residents.map(({ home, name }) => ({ home, name, bot: true, near: true, here: true })))}, whole: true } : name === 'letters' ? [] : {}) } }; ${more}`;
const TREE = `document.querySelector('[data-spot="tree"]')`;
const label = (page) => page.evaluate(`${TREE}.getAttribute('aria-label')`);
const ready = (page) => page.until(`${TREE}?.getAttribute('aria-label')`, '나무가 없습니다', 8000);
// What a press at every fourth pixel of the square meets: { spot: how many points }. inside: only within the box of this selector.
const presses = (page, inside) => page.evaluate(`(() => { const land = document.querySelector('.land').getBoundingClientRect(); const box = ${inside ? `document.querySelector(${JSON.stringify(inside)}).getBoundingClientRect()` : '{ left: land.left, right: land.right, top: land.top, bottom: land.top + 132 }'}; const met = {};
  for (let y = Math.ceil(box.top) + 1; y < box.bottom - 1; y += 4) for (let x = Math.max(0, Math.ceil(box.left)) + 1; x < Math.min(box.right, land.right) - 1; x += 4) { const hit = document.elementFromPoint(x, y)?.closest('button'); const name = hit?.dataset.spot ?? hit?.className.split(' ')[0] ?? 'none'; met[name] = (met[name] ?? 0) + 1; } return met; })()`);

export default (test, openPage) => {
  test('나무는 정한 날에만 다음 모습이 되고, 365일 뒤에는 그대로 서 있다', () => {
    assert.deepEqual(TREE_AT, [1, 14, 45, 90, 180, 365]);
    TREE_AT.forEach((from, stage) => {
      const now = treeOf(D(1), D(from));
      assert.deepEqual([now.days, now.stage, now.since, now.left], [from, stage, 0, stage < 5 ? TREE_AT[stage + 1] - from : null]);
      if (stage) assert.deepEqual([treeOf(D(1), D(from - 1)).stage, treeOf(D(1), D(from - 1)).left], [stage - 1, 1]);
      assert.equal(treeOf(D(1), D(from + 1)).since, 1);
    });
    for (const n of [366, 800, 4000]) assert.deepEqual(treeOf(D(1), D(n)), { days: n, stage: 5, since: n - 365, left: null });
    for (let n = 1, before = 0; n < 500; n += 1) { const { stage } = treeOf(D(1), D(n)); check(stage === before || stage === before + 1, `${n}일째에 ${before}에서 ${stage}`); before = stage; }
  });

  test('시작한 날이 없거나 깨졌거나 아직 오지 않았으면 1일째이고, 시계가 맞으면 원래 나무로 돌아온다', () => {
    const first = { days: 1, stage: 0, since: 0, left: 13 };
    for (const quiet of [undefined, null, '', 'x', '2027-13-45', {}, [], NaN, D(2), D(400)]) assert.deepEqual(treeOf(quiet, D(1)), first, JSON.stringify(quiet));
    assert.deepEqual([200, 100, -30, 200].map((today) => treeOf(D(1), D(today)).stage), [4, 3, 0, 4]); // put back a little, a lot, and right again
    assert.equal(treeOf(D(1), D(5000)).stage, 5); // far ahead
    for (const quiet of ['2026-02-30', 5, 'x', '9999-12-31']) assert.equal(mend({ version: 2, next: 1, seen: {}, cleared: 0, residents: [], quiet }).quiet, undefined);
  });

  test('어느 시간대에서도 자정에 하루가 늘고, 서머타임이 바뀌는 날에도 건너뛰거나 두 번 세지 않는다', async () => {
    const code = `import { dayOf, treeOf } from ${JSON.stringify(new URL('../panel/rules.mjs', import.meta.url).href)};
      const first = dayOf(new Date(2027, 0, 1, 12)); let wrong = 0;
      for (let n = 0; n < 800; n += 1) for (const [h, m, s, ms] of [[0, 0, 0, 0], [3, 30, 0, 0], [23, 59, 59, 999]]) { const at = new Date(2027, 0, 1 + n, h, m, s, ms); const skipped = at.getHours() !== h; if (!skipped && treeOf(first, dayOf(at)).days !== n + 1) wrong += 1; }
      console.log(wrong, new Date(2027, 6, 1).getTimezoneOffset());`;
    const zones = ['Asia/Seoul', 'America/New_York', 'America/Santiago', 'Australia/Lord_Howe', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'];
    const said = await Promise.all(zones.map(async (TZ) => (await promisify(execFile)(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ }, windowsHide: true })).stdout.trim().split(' ')));
    assert.deepEqual(said.map(([wrong]) => wrong), zones.map(() => '0'));
    check(new Set(said.map(([, zone]) => zone)).size >= 5, `시간대가 바뀌지 않았습니다: ${said.join(' ')}`);
  });

  test('두 언어의 글이 날마다 맞고, 단계가 바뀐 날은 오늘, 다음 날부터는 며칠 전이다', () => {
    for (const [language, words] of Object.entries(WORDS)) {
      for (const list of ['treeLooks', 'treeDid', 'treeWill']) check(words[list].length === 6 && new Set(words[list]).size === 6, `${language} ${list}`);
      for (let n = 1; n < 370; n += 1) {
        const { days, stage, since, left } = treeOf(D(1), D(n));
        const text = [words.treeDay(days), words.treeCame(since, words.treeDid[stage]), left === null ? words.treeDone : words.treeNext(left, words.treeWill[stage + 1])].join(' ');
        check(!/undefined|NaN|null|\b0 (days|일)/.test(text), `${n}: ${text}`);
      }
    }
    const { ko, en } = WORDS;
    assert.deepEqual([ko.treeCame(0, ko.treeDid[3]), ko.treeCame(1, ko.treeDid[3]), ko.treeCame(2, ko.treeDid[3]), ko.treeNext(1, ko.treeWill[1]), ko.treeNext(90, ko.treeWill[4])], ['오늘 그네가 걸렸습니다.', '어제 그네가 걸렸습니다.', '2일 전 그네가 걸렸습니다.', '내일 어린나무가 됩니다.', '90일 뒤 새집이 생깁니다.']);
    assert.deepEqual([en.treeCame(0, en.treeDid[3]), en.treeCame(1, en.treeDid[3]), en.treeCame(2, en.treeDid[5]), en.treeNext(1, en.treeWill[1]), en.treeNext(90, en.treeWill[4])], ['It got a swing today.', 'It got a swing 1 day ago.', 'The lanterns went up 2 days ago.', 'Next: a young tree, tomorrow.', 'Next: a birdhouse, in 90 days.']);
  });

  test('0.1과 0.2에서 온 마을은 처음 연 날이 1일째이고, 0.3을 쓰던 마을은 그날부터 센다', async () => {
    const { values } = JSON.parse(await readFile(new URL('./saved-0.2.json', import.meta.url), 'utf8'));
    const old = await openPage('panel/index.html', { width: 219, still: true, before: linked(town(3)) });
    await ready(old);
    check(await label(old) === '마을 나무, 1일째, 묘목', `0.1에서 "${await label(old)}"`);
    check((await old.town()).quiet === on(1), '처음 연 날을 적지 않습니다');
    await old.close();
    const next = await openPage('panel/index.html', { width: 219, still: true, before: `${linked(town(0))} if (sessionStorage.seeded !== 'v2') { sessionStorage.seeded = 'v2'; localStorage.clear(); for (const [key, value] of Object.entries(${JSON.stringify(values)})) localStorage.setItem(key, JSON.stringify(value)); localStorage.language = '"ko"'; }` });
    await ready(next);
    check(await label(next) === '마을 나무, 1일째, 묘목', `0.2에서 "${await label(next)}"`);
    await next.close();
    for (const [n, says] of [[13, '13일째, 묘목'], [14, '14일째, 어린나무'], [364, '364일째, 새집이 달린 나무'], [365, '365일째, 등불이 걸린 큰 나무'], [900, '900일째, 등불이 걸린 큰 나무']]) {
      const page = await openPage('panel/index.html', { width: 219, still: true, before: linked(town(2, { quiet: on(n) })) });
      await ready(page);
      check(await label(page) === `마을 나무, ${says}`, `${n}일째에 "${await label(page)}"`);
      check((await page.town()).quiet === on(n), '시작한 날이 바뀝니다');
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
  });

  test('열어 둔 채 자정이 지나면 나무가 자라고, 시계를 되돌려도 저장된 첫날은 그대로다', async () => {
    const page = await openPage('panel/index.html', { width: 219, still: true, before: `{ const R = Date; window.ahead = 0; window.Date = class extends R { constructor(...a) { super(...(a.length ? a : [R.now() + ahead])); } static now() { return R.now() + ahead; } }; } ${linked(town(2, { quiet: on(13) }))}` });
    await ready(page);
    const pixels = () => page.evaluate(`[...document.querySelectorAll('.is-square canvas')].map((one) => one.toDataURL()).join()`);
    const before = await pixels();
    const go = async (days, says) => { await page.evaluate(`ahead = ${days} * 86400000; minutes.forEach((job) => job())`); await page.until(`${TREE}.getAttribute('aria-label') === '마을 나무, ${says}'`, `${says}가 되지 않습니다`); };
    await go(1, '14일째, 어린나무');
    check(await pixels() !== before, '그림이 그대로입니다');
    await go(-40, '1일째, 묘목');
    await go(3000, '3013일째, 등불이 걸린 큰 나무');
    await go(0, '13일째, 묘목');
    check(await page.evaluate(`town().then(({ quiet }) => quiet)`) === on(13), '저장된 첫날이 바뀝니다');
    return page;
  });

  test('나무를 눌러도 저장하지 않고, 카드에 처음과 지금과 다음이 나온다', async () => {
    for (const [language, n, says] of [['ko', 90, ['마을 나무90일째', '처음 모습지금 모습', '90일 뒤 새집이 생깁니다.', '깜빡동을 열지 않은 날에도 자랍니다.']], ['en', 365, ['Village treeDay 365', 'First dayNow', 'Fully grown, and here to stay.']], ['ko', 1, ['마을 나무1일째', '지금 모습', '13일 뒤 어린나무가 됩니다.']]]) {
      const page = await openPage('panel/index.html', { width: 219, height: 640, language, still: true, before: linked(town(3, { quiet: on(n) })) });
      await ready(page);
      await page.town(); // saving has come to rest
      const saved = await page.evaluate('sets.length');
      await page.press('[data-spot="tree"]');
      await page.until(`document.querySelector('.card .trees')`, '카드가 나오지 않습니다');
      const text = await page.text('.card');
      for (const one of says) check(text.includes(one), `"${one}"이 없습니다: ${text}`);
      check(await page.evaluate(`document.querySelectorAll('.card .trees canvas').length`) === (n === 1 ? 1 : 2), '그림의 수가 다릅니다');
      await page.noSideScroll('나무 카드');
      await page.shot(`tree-card-${language}-${n}`);
      await page.evaluate('new Promise((done) => setTimeout(done, 2500))');
      check(await page.evaluate('sets.length') === saved, `나무를 눌렀더니 ${await page.evaluate(`sets.slice(${saved}).join()`)}를 저장합니다`);
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
  });

  test('게시판은 단계가 바뀐 날부터 이레 동안만 알리고, 그것만으로는 새가 앉지 않는다', async () => {
    for (const [n, line] of [[13, null], [14, '오늘 어린나무가 되었습니다.'], [15, '어제 어린나무가 되었습니다.'], [20, '6일 전 어린나무가 되었습니다.'], [21, null], [1, null]]) {
      const page = await openPage('panel/index.html', { width: 219, height: 640, still: true, before: linked(town(0, { quiet: on(n), visit: { lots: [], asks: 0, guests: 12 } })) });
      await ready(page);
      check(await page.evaluate(`document.querySelector('.bird').hidden`), `${n}일째에 새가 앉습니다`);
      await page.press('[data-spot="board"]');
      await page.until(`document.querySelector('.trees')`, '게시판에 나무가 없습니다');
      const text = await page.text('.page');
      check(line ? text.includes(line) && !text.includes(WORDS.ko.boardNone) : !/(어제|전) 어린|오늘 (어린|묘목)/.test(text), `${n}일째: ${text.slice(0, 160)}`);
      await page.noSideScroll('게시판');
      if (line) {
        await page.evaluate(`[...document.querySelectorAll('.told')].find((row) => row.textContent.includes('마을 나무')).click()`);
        await page.until(`document.querySelector('.card .trees')`, '소식을 눌러도 나무가 나오지 않습니다');
      }
      await page.close();
    }
  });

  test('성장 소식은 같은 날 다 지은 긴 의자의 소식을 지우지 않는다', async () => {
    for (const language of ['ko', 'en']) {
      const page = await openPage('panel/index.html', { width: 219, height: 640, language, still: true, before: linked(town(0, { quiet: on(14), cleared: 8, shown: 8, visit: { lots: ['garden'], asks: 0, guests: 12 } })) });
      await ready(page);
      await page.press('[data-spot="board"]');
      await page.until(`document.querySelector('.trees')`, '게시판에 나무가 없습니다');
      const rows = await page.evaluate(`[...document.querySelectorAll('.told')].map((row) => row.textContent)`);
      const { places, tree, boardNew } = WORDS[language];
      check(rows.some((row) => row.includes(places.tree)) && rows.some((row) => row.includes(tree)), `소식이 ${rows.join(' | ')}`);
      check((await page.text('.page')).replaceAll(' ', '').includes(`${boardNew}${rows.length}`.replaceAll(' ', '')), `${rows.length}줄인데 건수가 다릅니다: ${(await page.text('.page')).slice(0, 80)}`);
      await page.close();
    }
  });

  test('게시판을 열어 둔 채 날이 바뀌거나 시계가 뛰어도 소식과 건수와 그림이 함께 바뀐다', async () => {
    const page = await openPage('panel/index.html', { width: 219, height: 640, still: true, before: `{ const R = Date; window.ahead = 0; window.Date = class extends R { constructor(...a) { super(...(a.length ? a : [R.now() + ahead])); } static now() { return R.now() + ahead; } }; } ${linked(town(0, { quiet: on(1) }))}` });
    await ready(page);
    await page.press('[data-spot="board"]');
    await page.until(`document.querySelector('.trees')`, '게시판에 나무가 없습니다');
    const at = async (n, line) => {
      await page.evaluate(`ahead = ${n - 1} * 86400000; minutes.forEach((job) => job())`);
      await page.until(`document.querySelector('.page').textContent.includes('마을 나무${n}일째') || document.querySelector('.page').textContent.includes('마을 나무 ${n}일째')`, `${n}일째가 되지 않습니다`);
      const text = await page.text('.page');
      check(line ? text.includes(line) && /새 소식 ?1/.test(text) : !/(오늘|어제|일 전) .*?(되었습니다|피었습니다)/.test(text) && !/새 소식 ?1/.test(text), `${n}일째: ${text.slice(0, 140)}`);
    };
    await at(1, null);
    await at(14, '오늘 어린나무가 되었습니다.');
    await at(45, '오늘 꽃이 피었습니다.');
    await at(46, '어제 꽃이 피었습니다.');
    await at(15, '어제 어린나무가 되었습니다.');
    await at(52, null);
    return page;
  });

  test('낮거나 좁은 창의 카드와 게시판에서도 그림이 잘리지 않고, 219px에서는 두 장이 나란하다', async () => {
    for (const [width, height] of [[219, 320], [219, 640], [160, 320], [110, 320], [350, 800]]) for (const language of ['ko', 'en']) for (const contrast of [false, true]) {
      const page = await openPage('panel/index.html', { width, height, language, still: true, before: linked(town(2, { quiet: on(90) })) });
      if (contrast) await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
      await ready(page);
      await page.press('[data-spot="board"]');
      await page.until(`document.querySelector('.trees')`, '게시판에 나무가 없습니다');
      const fits = async (where) => {
        const { over, tops, shape, split } = await page.evaluate(`(() => { const box = document.querySelector('${where}'); const all = [...box.querySelectorAll('.trees canvas')].map((one) => one.getBoundingClientRect()); const right = box.getBoundingClientRect().left + box.clientWidth;
          return { over: Math.max(${where === '.card' ? 'box.scrollWidth - box.clientWidth, ' : ''}...[...box.querySelectorAll('.trees, .trees *, h2')].map((one) => one.getBoundingClientRect().right - right)), tops: new Set(all.map(({ top }) => Math.round(top))).size, split: [...box.querySelectorAll('h2 small')].some((one) => one.getClientRects().length > 1 || one.offsetHeight > 30), shape: Math.max(...all.map((b) => Math.abs(b.height / b.width - 52 / 48))) }; })()`);
        check(over <= 0.5 || (where === '.page' && width < 160), `${width}×${height} ${language} ${where}: ${over}px 넘칩니다`);
        check(width < 219 || tops === 1, `${width}×${height} ${language} ${where}: 두 장이 위아래로 갈라집니다`);
        check(where === '.page' || !split, `${width}×${height} ${language}: 날수가 두 줄로 갈라집니다`);
        check(shape < 0.03, `${where}: 그림의 비율이 ${shape} 다릅니다`);
      };
      await fits('.page');
      await page.evaluate(`[...document.querySelectorAll('.told')].find((row) => row.textContent.includes(${JSON.stringify(WORDS[language].tree)})).click()`);
      await page.until(`document.querySelector('.card .trees')`, '카드가 나오지 않습니다');
      await fits('.card');
      await page.shot(`tree-low-${width}-${height}-${language}${contrast ? '-contrast' : ''}`);
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
  });

  test('몇 해가 지나 날수가 길어져도 좁은 창에서 잘리거나 갈라지지 않는다', async () => {
    for (const width of [110, 160, 219]) for (const language of ['ko', 'en']) for (const n of [1, 90, 999, 2222, 22222]) {
      const page = await openPage('panel/index.html', { width, height: 320, language, still: true, before: linked(town(0, { quiet: on(n) })) });
      await ready(page);
      const whole = async (where) => {
        const { over, lines, wide } = await page.evaluate(`(() => { const box = document.querySelector('${where}'); const small = box.querySelector('.aged small'); const range = document.createRange(); range.selectNodeContents(small); const right = box.getBoundingClientRect().left + box.clientWidth;
          return { over: range.getBoundingClientRect().right - right, lines: new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size, wide: ${where === '.card' ? 'box.scrollWidth - box.clientWidth' : '0'} }; })()`);
        check(over <= 0 && lines === 1 && wide <= 0, `${width}px ${language} ${n}일째 ${where}: ${over}px 넘치고 ${lines}줄이고 ${wide}px 밀립니다`);
      };
      await page.press('[data-spot="board"]');
      await page.until(`document.querySelector('.trees')`, '게시판에 나무가 없습니다');
      await whole('.page');
      await page.press('.back');
      await page.until(`document.querySelector('[data-spot="tree"]')`, '마을로 돌아가지 않습니다');
      if (!await page.evaluate(`${TREE}.hidden`)) {
        await page.evaluate(`${TREE}.click()`);
        await page.until(`document.querySelector('.card .trees')`, '카드가 나오지 않습니다');
        await whole('.card');
      }
      await page.close();
    }
    // At 110px the card opens from the line on the board, and stays while the years go by.
    for (const language of ['ko', 'en']) {
      const page = await openPage('panel/index.html', { width: 110, height: 320, language, still: true, before: `{ const R = Date; window.ahead = 0; window.Date = class extends R { constructor(...a) { super(...(a.length ? a : [R.now() + ahead])); } static now() { return R.now() + ahead; } }; } ${linked(town(0, { quiet: on(90) }))}` });
      await ready(page);
      await page.press('[data-spot="board"]');
      await page.until(`document.querySelector('.told')`, '소식이 없습니다');
      await page.evaluate(`document.querySelector('.told').click()`);
      await page.until(`document.querySelector('.card .trees')`, '카드가 나오지 않습니다');
      for (const n of [2222, 22222]) {
        await page.evaluate(`ahead = ${n - 90} * 86400000; minutes.forEach((job) => job())`);
        await page.until(`document.querySelector('.card .aged').textContent.includes('${n}')`, '날수가 바뀌지 않습니다');
        const [wide, tall] = await page.evaluate(`(() => { const card = document.querySelector('.card'); return [card.scrollWidth - card.clientWidth, document.querySelector('.card .aged small').offsetHeight]; })()`);
        check(wide <= 0 && tall < (n > 9999 ? 50 : 30), `110px ${language} ${n}일째 카드가 ${wide}px 밀리고 날수가 ${tall}px 높이입니다`);
        check(await page.evaluate(`(() => { const word = document.querySelector('.card .aged small').firstChild; const from = word.data.indexOf('${n}'); const range = document.createRange(); range.setStart(word, from); range.setEnd(word, from + ${String(n).length}); return range.getClientRects().length; })()`) === 1, `${n}이 갈라집니다`); // after 27 years Day may stand above its number
        await page.shot(`tree-years-${language}-${n}`);
      }
      await page.close();
    }
  });

  for (const width of [110, 160, 180, 219, 280, 350, 500]) test(`폭 ${width}px에서 나무가 게시판, 화단, 우체통, 손님을 누르는 곳을 가리지 않는다`, async () => {
    for (const n of [1, 90, 365]) {
      const page = await openPage('panel/index.html', { width, height: 600, still: true, before: linked(town(6, { quiet: on(n), guests: met('deer', 'snail') })) });
      await ready(page);
      const all = await presses(page);
      check(all.board > 0 && all.box > 0 && (all.guest > 0 || width < 160), `${n}일째에 눌리는 곳이 ${JSON.stringify(all)}`);
      check((all.tree ?? 0) > 0 || width < 180, `나무를 누를 수 없습니다: ${JSON.stringify(all)}`);
      for (const spot of ['board', 'box', 'bed']) check(!(await presses(page, `[data-spot="${spot}"]`)).tree, `나무가 ${spot}를 가립니다`);
      check(await page.evaluate(`(() => { const rider = [...document.querySelectorAll('.guest')].find((one) => one.getAttribute('aria-label').endsWith(', 그네 타는 중')); return !rider || rider.getBoundingClientRect().right <= document.querySelector('[data-spot="box"]').getBoundingClientRect().left; })()`), '그네를 탄 손님이 우체통을 가립니다');
      check(await page.evaluate(`[...document.querySelectorAll('.guest')].every((one) => { const b = one.getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('button') === one || b.left + b.width / 2 >= innerWidth; })`), '손님이 눌리지 않습니다');
      await page.shot(`tree-${width}-${n}`);
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
  });

  test('그네에는 하늘을 보고 온 손님 하나만 타고, 우체통이 가리는 좁은 창과 그네가 없는 때에는 아무도 타지 않는다', async () => {
    const riding = async (n, width, guests, more = {}) => {
      const page = await openPage('panel/index.html', { width, still: true, before: linked(town(2, { quiet: on(n), guests: met(...guests) })), ...more });
      await ready(page);
      const labels = await page.evaluate(`[...document.querySelectorAll('.guest')].map((one) => one.getAttribute('aria-label'))`);
      check(labels.length === guests.length, `손님이 ${labels}`);
      const spots = await page.evaluate(`[...document.querySelectorAll('.guest')].map((one) => one.style.left)`);
      check(new Set(spots).size === spots.length, `손님이 겹칩니다: ${spots}`);
      check(page.problems.length === 0, page.problems.join());
      return { page, riders: labels.filter((one) => one.endsWith(', 그네 타는 중')) };
    };
    for (const [n, width, guests, want] of [[89, 219, ['deer', 'sheep'], []], [90, 219, ['deer', 'sheep'], ['deer']], [90, 219, ['snail', 'sheep'], ['sheep']], [365, 500, ['bat', 'snail'], ['bat']], [90, 219, ['snail', 'crab'], []], [90, 218, ['deer'], ['deer']], [90, 217, ['deer'], []], [200, 110, ['lizard'], []]]) {
      const { page, riders } = await riding(n, width, guests);
      assert.deepEqual(riders, want.map((id) => `${WORDS.ko.guests[id]}, 그네 타는 중`), `${n}일째 ${width}px ${guests}`);
      if (want.length && width === 219) {
        await page.evaluate(`[...document.querySelectorAll('.guest')].find((one) => one.getAttribute('aria-label').endsWith('그네 타는 중')).dataset.rides = 1`);
        await page.press('[data-rides]');
        await page.until(`!document.querySelector('.land') || document.querySelector('.back')`, '그네를 탄 손님을 눌러도 앨범이 열리지 않습니다');
      }
      await page.close();
    }
    for (const [id, rows] of Object.entries(RIDERS)) check(rows.every((row) => row.length === 13), `${id}가 그네의 줄보다 넓습니다`);
  });

  test('봇이 0명, 21명, 60명이어도 나무와 광장이 같다', async () => {
    const seen = [];
    for (const n of [0, 21, 60]) {
      const page = await openPage('panel/index.html', { width: 219, still: true, before: linked(town(n, { quiet: on(200) })) });
      await ready(page);
      seen.push(await page.evaluate(`document.querySelector('.is-square').style.height + [...document.querySelectorAll('.is-square canvas')].map((one) => one.toDataURL()).join()`));
      const free = await presses(page, '[data-spot="tree"]');
      check(free.tree > 60, `봇 ${n}명일 때 나무가 눌리는 곳 ${JSON.stringify(free)}`);
      check(await page.evaluate(`document.querySelectorAll('.home').length`) === n, '창문의 수가 다릅니다');
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
    check(new Set(seen).size === 1, '봇의 수에 따라 광장이 다릅니다');
  });

  test('키보드로 게시판, 나무, 화단의 차례로 가고, 열고 닫으면 나무로 돌아온다. 그림은 글로 읽힌다', async () => {
    const page = await openPage('panel/index.html', { width: 219, height: 640, still: true, before: linked(town(2, { quiet: on(90) })) });
    await ready(page);
    await page.evaluate(`document.querySelector('[data-spot="board"]').focus()`);
    const at = () => page.evaluate('document.activeElement.dataset.spot');
    await page.key('Tab', 9);
    check(await at() === 'tree', `게시판 다음이 ${await at()}`);
    check(await page.evaluate(`document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`), '초점 테두리가 없습니다');
    check(await label(page) === '마을 나무, 90일째, 그네가 걸린 나무', await label(page));
    await page.key('Enter', 13, '\r');
    await page.until(`document.querySelector('.card .trees')`, 'Enter로 열리지 않습니다');
    check(await page.evaluate(`document.querySelector('.card').getAttribute('aria-label')`) === '마을 나무', '카드의 이름이 없습니다');
    check(await page.evaluate(`document.querySelector('.trees').getAttribute('role') + document.querySelector('.trees').getAttribute('aria-label')`) === 'img처음 모습: 묘목. 지금 모습: 그네가 걸린 나무.', '그림이 글로 읽히지 않습니다');
    await page.key('Escape', 27);
    await page.until(`!document.querySelector('.card .trees')`, 'Esc로 닫히지 않습니다');
    check(await at() === 'tree', `닫은 뒤 초점이 ${await at()}`);
    await page.key('Tab', 9);
    check(await at() === 'bed', `나무 다음이 ${await at()}`);
    return page;
  });

  test('고대비와 200% 배율에서도 게시판의 글이 다 보이고, 나무에는 움직이는 것이 없다', async () => {
    for (const [width, height] of [[219, 640], [110, 320]]) for (const language of ['ko', 'en']) {
      const page = await openPage('panel/index.html', { width, height, language, before: linked(town(2, { quiet: on(365) })) });
      await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
      await ready(page);
      check(await page.evaluate(`document.querySelector('.is-square').getAnimations({ subtree: true }).length + ${TREE}.getAnimations({ subtree: true }).length`) === 0, '나무가 움직입니다');
      await page.press('[data-spot="board"]');
      await page.until(`document.querySelector('.trees')`, '게시판에 나무가 없습니다');
      if (width >= 160) await page.noSideScroll(`폭 ${width} 게시판`); // the building site is wider than 110px, as it was in 0.3
      check(await page.evaluate(`[...document.querySelectorAll('.trees canvas, .trees figcaption')].every((one) => { const b = one.getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= innerWidth; })`), `폭 ${width}에서 그림이 잘립니다`);
      check((await page.text('.page')).includes(WORDS[language].treeDone), '글이 없습니다');
      await page.evaluate(`document.querySelector('.trees').scrollIntoView()`);
      await page.shot(`tree-contrast-${width}-${language}`);
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
  });

  test('새 소식이 없으면 새가 새집에 있고, 있으면 게시판에 앉아 새집이 빈다', async () => {
    const pictures = [];
    for (const hour of [12, 22]) for (const fresh of [false, true]) {
      const page = await openPage('panel/index.html', { width: 219, still: true, hour, before: linked(town(2, { quiet: on(180), ...(fresh && { visit: { lots: [], asks: 0, guests: 0 }, guests: { ...met('snail'), met: { snail: { ...met('snail').met.snail, new: true } } } }) })) });
      await ready(page);
      check(await page.evaluate(`document.querySelector('.bird').hidden`) === !fresh, `새 소식 ${fresh}에 게시판의 새가 틀립니다`);
      pictures.push(await page.evaluate(`[...document.querySelectorAll('.is-square canvas')].map((one) => one.toDataURL()).join()`));
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
    check(new Set(pictures).size === 4, '새집의 새가 그대로입니다');
  });
};
