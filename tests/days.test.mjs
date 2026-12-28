// The last 14 days of one bot: what is counted, and how its page shows it.
import { check } from './browser.mjs';
import { dayOf, fortnight } from '../panel/rules.mjs';
import { createVillage } from '../panel/village.mjs';
import { WORDS } from '../panel/words.mjs';

const NOON = new Date(2026, 11, 28, 12).getTime();
const day = (ago, from = Date.now()) => dayOf(from, ago);
const seeded = (more) => ({ before: `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', JSON.stringify(${JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: 24, ...more })})); }` });
const cell = (ago) => `.week [data-day="${day(ago)}"]`;
const label = (page, ago) => page.evaluate(`document.querySelector('${cell(ago)}').getAttribute('aria-label')`);
const chosen = (page) => page.evaluate(`[...document.querySelectorAll('.week [aria-pressed="true"]')].map((one) => one.dataset.day).join()`);
const told = async (page) => (await page.text('.week ~ p:not(.key)')).replaceAll('\u00a0', ' '); // a number does not part from its word
const openBot = async (page, id) => { await page.press('[data-tab="setup"]'); await page.press(`[data-person="${id}"]`); };

export default (test, openPage) => {
  test('14일은 오늘까지 날마다 하나씩이고, 그 봇의 수만 세며, 없는 날과 옛날은 비어 있다', () => {
    const days = {
      [day(14, NOON)]: { works: { r1: { done: 9 } } },
      [day(13, NOON)]: { works: { r1: { done: 1 } } },
      [day(4, NOON)]: { works: { r1: { done: 3, failed: 1, unknown: 1 } }, knocked: ['r2', 'r1'] },
      [day(3, NOON)]: { works: { r1: { stopped: 2 } } },
      [day(2, NOON)]: { works: { r1: { unknown: 2 }, r2: { done: 5 } } },
      [day(1, NOON)]: { knocked: ['r1'], cleared: 4 },
      [day(0, NOON)]: { works: { r1: { unknown: 0 }, r2: { failed: 1 } } },
      [day(-1, NOON)]: { works: { r1: { done: 9 } } },
    };
    const all = fortnight({ days }, 'r1', NOON);
    check(all.length === 14 && all[0].day === '2026-12-15' && all[13].day === '2026-12-28', `날이 ${all.map((one) => one.day)}`);
    check(all.map(({ kind }) => kind ?? '-').join(' ') === 'done - - - - - - - - bad bad unknown - -', `칸이 ${all.map(({ kind }) => kind ?? '-').join(' ')}`);
    check(JSON.stringify(all[9]) === JSON.stringify({ day: '2026-12-24', kind: 'bad', done: 3, failed: 1, stopped: 0, unknown: 1, knocked: true }), `24일이 ${JSON.stringify(all[9])}`);
    check(all[12].knocked && !all[13].knocked, '답을 기다린 날이 다릅니다');
    check(fortnight({}, 'r1', NOON).every(({ kind, knocked }) => !kind && !knocked), '기록이 없는 마을에서 칸이 찹니다');
  });

  test('달과 해가 바뀌어도 날이 빠지거나 겹치지 않는다', () => {
    for (let i = 0; i < 366; i += 1) for (const hour of [0, 23]) {
      const time = new Date(2026, 0, 1 + i, hour, 30).getTime();
      const all = fortnight({}, 'r1', time).map((one) => one.day);
      check(new Set(all).size === 14 && all.join() === [...all].sort().join() && all[13] === dayOf(time), `${dayOf(time)}: ${all}`);
    }
  });

  test('일이 끝나고 기다리면 그날의 칸이 차고, 나중에 안 결과로 바뀌며, 한 봇의 일이 다른 봇에 섞이지 않는다', () => {
    const village = createVillage();
    const today = (i) => village.people(NOON)[i].days[13];
    for (const home of ['a', 'b']) village.place({ home, name: home });
    village.agent({ home: 'a', key: '1', state: 'work', since: NOON - 9000, at: NOON - 9000 });
    village.agent({ home: 'a', key: '1', state: 'done', since: NOON - 5000, at: NOON - 5000 });
    check(today(0).kind === 'unknown' && today(0).unknown === 1, `결과를 모르는데 ${JSON.stringify(today(0))}`);
    village.agent({ home: 'a', key: '1', state: 'done', outcome: 'failed', since: NOON - 5000, at: NOON - 4000 });
    check(today(0).kind === 'bad' && today(0).unknown === 0 && today(0).failed === 1, `실패로 밝혀졌는데 ${JSON.stringify(today(0))}`);
    village.agent({ home: 'a', key: '2', state: 'wait', since: NOON, at: NOON });
    check(today(0).knocked && !today(1).kind && !today(1).knocked, '기다림이 빠지거나 다른 봇에 섞입니다');
  });

  // Every kind of day, the 9 days before them with nothing.
  const r2 = { [day(4)]: { works: { r2: { done: 12, failed: 10, stopped: 11, unknown: 13 } }, knocked: ['r2'] }, [day(3)]: { works: { r2: { done: 2 } } }, [day(2)]: { works: { r2: { unknown: 3 } } }, [day(1)]: { knocked: ['r2'] } };

  for (const [width, language] of [[219, 'en'], [219, 'ko'], [350, 'en'], [350, 'ko']]) test(`봇의 최근 14일을 보고 날마다의 수를 읽는다 (${language}, 폭 ${width})`, async () => {
    const t = WORDS[language];
    const page = await openPage('demo/index.html', { width, height: 767, still: true, language, ...seeded({ days: r2 }) });
    const date = (ago) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - ago);
    await openBot(page, 'r2');
    check(await page.evaluate(`document.querySelector('.portrait').nextElementSibling.textContent`) === t.openChat && await page.evaluate(`document.querySelector('.pair2').nextElementSibling.textContent`) === t.days, '초상화, 대화 열기, 14일의 순서가 아닙니다');
    const places = await page.evaluate(`[...document.querySelectorAll('.week button')].map((one) => { const b = one.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.left), b.width, b.height]; })`);
    check(places.length === 14 && new Set(places.slice(0, 7).map(([y]) => y)).size === 1 && places[13][0] > places[0][0] && places[13][1] === Math.max(...places.map(([, x]) => x)), `칸이 ${JSON.stringify(places)}`);
    check(places.every(([, , w, h]) => w >= 24 && h >= 24), '칸이 누르기에 작습니다');
    check(await chosen(page) === day(1), `기록이 있는 마지막 날이 아니라 ${await chosen(page)}이 골라져 있습니다`);
    const full = [t.dayDone(12), t.dayFailed(10), t.dayStopped(11), t.dayUnknown(13), t.dayKnocked];
    check(await label(page, 4) === [t.newsDay(date(4)), ...full].join(', '), `읽히는 이름이 "${await label(page, 4)}"`);
    check(await label(page, 0) === `${t.newsDay(date(0))}, ${t.dayNone}`, `빈 날의 이름이 "${await label(page, 0)}"`);
    check(await page.evaluate(`[4, 3, 2, 1, 0].map((ago) => document.querySelectorAll('.week button')[13 - ago].className).join('|')`) === 'is-bad is-knocked|is-done|is-unknown|is-knocked|', '칸의 모양이 다릅니다');
    const colour = (ago) => page.evaluate(`getComputedStyle(document.querySelector('${cell(ago)}')).backgroundColor`);
    check(await colour(2) === 'rgb(107, 127, 140)' && await colour(3) !== await colour(2), `결과 모름만 있는 날이 ${await colour(2)}`);
    check(await page.evaluate(`document.querySelector('.week').getAttribute('aria-label')`) === t.days, '묶음의 이름이 없습니다');
    check(await page.evaluate(`[...document.querySelectorAll('.week + .key span')].map((one) => one.textContent).join('|')`) === t.daysKey.join('|'), '색 설명이 없습니다');
    check(await page.text('.key + p + p') === t.daysNote, `설명이 "${await page.text('.key + p + p')}"`);
    await page.press(cell(4));
    check(await told(page) === `${t.newsDay(date(4))}: ${full.join(' · ')}` && await chosen(page) === day(4), `고른 날이 "${await told(page)}"`);
    check(await page.evaluate('document.activeElement.dataset.day') === day(4), '고른 칸의 초점이 풀립니다');
    const cut = await page.evaluate(`[...document.querySelectorAll('.page .list > *, .page .list button, .page .what')].filter((n) => { const b = n.getBoundingClientRect(); return b.width && !n.matches('.portrait') && (n.scrollWidth > n.clientWidth + 1 || b.right > innerWidth || b.left < 0); }).map((n) => n.className + ' ' + n.textContent).join(' | ')`);
    check(!cut, `잘림: ${cut}`);
    await page.noSideScroll('봇 화면');
    await page.shot(`days-${language}-${width}`);
    await page.evaluate(`document.querySelector('.page').scrollTop = 220`);
    await page.shot(`days-${language}-${width}-below`);
    return page;
  });

  test('폭 219의 영어에서 낱말이 줄 가운데서 갈라지지 않는다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 767, still: true, language: 'en', ...seeded({ days: { [day(0)]: { works: { r2: { unknown: 4 } } } } }) });
    await openBot(page, 'r2');
    const split = await page.evaluate(`(() => { const text = document.querySelector('.week + p').firstChild; const out = []; for (const { index, 0: word } of text.data.matchAll(/[A-Za-z]+/g)) { const range = document.createRange(); range.setStart(text, index); range.setEnd(text, index + word.length); if (range.getClientRects().length > 1) out.push(word); } return out.join(); })()`);
    check(!split, `갈라진 낱말: ${split}`);
    return page;
  });

  test('자판만으로 날을 고르고, 고른 날은 다른 일이 생겨도 그대로이며, 고르기 전에는 기록이 있는 마지막 날을 따라간다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 767, still: true, ...seeded({ days: r2 }) });
    const work = `for (const state of ['work', 'done']) fake.agent({ home: 'home-1', key: 'k' + Math.random(), state, outcome: 'done', since: Date.now(), at: Date.now() })`;
    await openBot(page, 'r2');
    check(await chosen(page) === day(1), `처음에 ${await chosen(page)}`);
    await page.evaluate(work);
    check(await chosen(page) === day(0) && (await told(page)).endsWith('끝남 1'), `오늘 끝난 일이 "${await told(page)}"`);
    await page.evaluate(`document.querySelector('${cell(2)}').focus()`);
    await page.key('Tab', 9);
    check(await page.evaluate('document.activeElement.dataset.day') === day(1), 'Tab이 다음 날로 가지 않습니다');
    await page.key('Enter', 13, '\r');
    check(await chosen(page) === day(1) && (await told(page)).endsWith(': 답을 기다리기 시작함'), `Enter로 고른 날이 "${await told(page)}"`);
    await page.evaluate(work);
    check(await chosen(page) === day(1) && await page.evaluate('document.activeElement.dataset.day') === day(1) && (await label(page, 0)).endsWith('끝남 2'), '새 일이 생기자 고른 날이나 초점이 바뀝니다');
    return page;
  });

  test('기록 없는 봇은 칸이 모두 비고 오늘이 골라져 있으며, 비었을 수 있는 까닭을 말한다', async () => {
    const page = await openPage('demo/index.html?bots=1', { width: 219, height: 767, still: true });
    await openBot(page, 'r1');
    await page.evaluate(`fake.place({ home: 'quiet', name: '조용이' })`);
    await openBot(page, 'r2');
    check(await page.evaluate(`[...document.querySelectorAll('.week button')].every((one) => !one.className)`) && await chosen(page) === day(0), '기록이 없는데 칸이 차 있습니다');
    check((await told(page)).endsWith(': 기록 없음') && (await page.text('.week + p + p')).endsWith('깜빡동을 닫아 둔 동안의 일은 빠질 수 있습니다.'), `"${await told(page)}"`);
    check(!(await page.text('.page')).includes('단골인 곳'), '단골이 아닌데 단골인 곳이 나옵니다');
    await page.shot('days-none-219');
    return page;
  });

  test('봇이 없으면 14일도 없고, 마흔이면 고른 한 봇의 것만 나온다', async () => {
    const none = await openPage('demo/index.html?bots=0', { width: 219, still: true });
    await none.press('[data-tab="setup"]');
    check(await none.evaluate(`!document.querySelector('.week, [data-person]')`), '봇이 없는데 14일이 있습니다');
    await none.close();
    const page = await openPage('demo/index.html?bots=40', { width: 219, height: 767, still: true, ...seeded({ days: { [day(0)]: { works: { r40: { done: 7 }, r39: { failed: 1 } } } } }) });
    await openBot(page, 'r40');
    check(await page.evaluate(`document.querySelectorAll('.week').length`) === 1 && (await told(page)).endsWith(': 끝남 7'), `마흔째 봇이 "${await told(page)}"`);
    await page.noSideScroll('마흔째 봇');
    return page;
  });

  test('봇 화면에서 단골인 곳과 창문과 대화로 가고, 자리 카드의 단골 줄에서 봇 화면으로 온다', async () => {
    const town = await openPage('demo/index.html', { width: 219, height: 767, still: true, ...seeded({}) });
    await town.press('[data-place="pond"]');
    check(!(await town.text('.card')).includes('단골 바꾸기'), '단골이 없는데 바꾸라고 합니다');
    await town.press('.card [data-change]');
    await town.press('[data-pick="r3"]');
    await town.press('[data-place="pond"]');
    await town.shot('place-card-219');
    await town.noSideScroll('자리 카드');
    await town.press('.card [data-go]');
    check(await town.text('.page h1') === '망치', `단골 줄이 ${await town.text('.page h1')}로 갑니다`);
    await town.shot('days-regular-219');
    check(await town.text('.page [data-go]') === '단골인 곳: 연못단골 1일째›', `단골인 곳이 "${await town.text('.page [data-go]')}"`);
    await town.press('.back');
    check(await town.evaluate('document.activeElement.dataset.place') === 'pond', '돌아가면 보던 자리가 아닙니다');
    await town.press('[data-place="pond"]');
    await town.press('.card [data-change]');
    check(await town.text('.page h1') === '단골 고르기', '단골을 바꿀 수 없습니다');
    await openBot(town, 'r3');
    await town.press('.page [data-go]');
    check(await town.evaluate('document.activeElement.dataset.place') === 'pond', '단골인 곳으로 가지 않습니다');
    await openBot(town, 'r3');
    await town.press('[data-see]');
    check(await town.evaluate('document.activeElement.dataset.bot') === 'r3' && await town.evaluate('window.opened === undefined'), '창문으로 가지 않거나 대화가 열립니다');
    await openBot(town, 'r3');
    await town.press('[data-chat]');
    check(await town.evaluate('opened.home') === 'home-2', '대화가 열리지 않습니다');
    // Moved out it has no window, and its place is anybody's.
    await town.press('[data-door]');
    check(await town.evaluate(`!document.querySelector('[data-see], .page [data-go]') && !!document.querySelector('.week')`), '내보낸 봇의 창문이나 자리로 가라고 합니다');
    return town;
  });
};
