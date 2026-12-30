// Bots without a record for 14 days, kept apart in Setup, and those that moved out. Nothing here takes a bot away.
import assert from 'node:assert/strict';
import { check } from './browser.mjs';
import { dayOf } from '../panel/rules.mjs';
import { createVillage, emptyVillage } from '../panel/village.mjs';
import { WORDS } from '../panel/words.mjs';

const DAY = 86400000;
const T = new Date(2026, 5, 20, 12).getTime();
const day = (ago, from = Date.now()) => dayOf(from, ago);
const NAMES = { ko: ['대장', '별이', '망치', '도장이', '까치', '훈장님', '등불이', '나침반', '단추'], en: ['Boss', 'Star', 'Hammer', 'Stamp', 'Magpie', 'Teacher', 'Lantern', 'Compass', 'Button'] };
const town = (n, more = {}, bots = {}) => ({ ...emptyVillage(), next: n + 1, residents: Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, home: `h${i + 1}`, name: NAMES.ko[i] ?? `봇 ${i + 1}`, look: null, notes: [], ...bots[i + 1] })), ...more });
const seed = (data) => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify({ ...data, version: 1, residents: data.residents.map(({ look, ...one }) => one) }))}); }`;
const linked = (data, more = '') => `${seed(data)} window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
  window.orca = { on() {}, storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)), delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) },
    host: { call: async (_, { workspaceId }) => { const agents = window.agents?.(workspaceId) ?? []; if (agents === 'late') throw Object.assign(new Error('late'), { code: 'timeout' }); return { agents }; } },
    plugin: { request: async (name) => (name === 'places' ? { places: ${JSON.stringify(data.residents.map(({ home, name }) => ({ home, name, bot: true, near: true, here: true })))}, whole: true } : name === 'letters' ? window.letters?.() ?? [] : {}) } }; ${more}`;

export default (test, openPage) => {
  test('이사 온 지 14일이 지났고, 그동안 일도 기다림도 편지도 쪽지도 없고, 지금 쉬는 봇만 조용하다', () => {
    const note = { n: 1, outcome: 'done', at: T - 20 * DAY, works: [['x', T - 20 * DAY]] };
    const village = createVillage(town(12, {
      quiet: day(14, T),
      days: { [day(14, T)]: { works: { r1: { done: 1 } } }, [day(13, T)]: { works: { r2: { done: 1 } }, knocked: ['r3'] } },
      pairs: { 'r4 r5': { asks: 1, talk: 2, at: T - 13 * DAY }, 'r1 r6': { asks: 9, talk: 9, at: T - 15 * DAY } },
    }, { 7: { came: day(13, T) }, 8: { came: day(14, T) }, 9: { notes: [note] }, 10: { away: true }, 12: { home: null } }));
    for (let i = 1; i <= 10; i += 1) village.roster(`h${i}`, [], T);
    const quiet = () => village.people(T).filter((bot) => bot.quiet && !bot.away).map(({ id }) => id).join();
    // r11 never said what it does, and r12 is of 0.1 and not linked: nothing runs in it.
    assert.equal(quiet(), 'r1,r6,r8,r12');
    village.roster('h11', [], T);
    assert.equal(quiet(), 'r1,r6,r8,r11,r12');
    village.agent({ home: 'h6', key: 'k', state: 'work', since: T - 20 * DAY, at: T });
    assert.equal(quiet(), 'r1,r8,r11,r12', '일하는 봇을 조용하다고 합니다');
    village.roster('h8', [{ key: 'new', state: 'done', since: T - 60 * 60000, at: T - 60 * 60000 }], T); // it ended while nobody looked, and is no news
    assert.equal(quiet(), 'r1,r11,r12', '한 시간 전에 일을 끝낸 봇을 조용하다고 합니다');
    const early = createVillage(town(1, { quiet: day(13, T) }));
    early.roster('h1', [], T);
    check(!early.people(T)[0].quiet, '0.3으로 올린 지 14일이 안 됐는데 조용하다고 합니다');
    const never = createVillage(town(1));
    never.roster('h1', [], T);
    check(!never.people(T)[0].quiet, '언제부터인지 모르는데 조용하다고 합니다');
  });

  test('봇을 내보내고 돌아가면 초점이 그 봇의 얼굴에 있다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 767, still: true });
    await page.press('[data-tab="setup"]');
    await page.evaluate(`{ const face = document.querySelectorAll('.faces button')[1]; window.who = face.textContent; face.focus(); face.click(); }`);
    await page.press('[data-door]');
    await page.press('.back');
    check(await page.evaluate(`document.activeElement.matches('.faces button') && document.activeElement.textContent === who`), `초점이 ${await page.evaluate('document.activeElement.className')}`);
    return page;
  });

  test('봇의 상태나 편지를 받기 전에는 아무도 조용하다고 하지 않는다', async () => {
    const data = town(3, { quiet: day(30) });
    const page = await openPage('panel/index.html', { width: 219, height: 900, still: true, before: linked(data, `window.later = {}; window.agents = (home) => (home === 'h3' ? 'late' : []); window.letters = () => new Promise((done) => { later.letters = done; });`) });
    await page.press('[data-tab="setup"]');
    await page.until('!!later.letters', '편지를 묻지 않습니다');
    check(!(await page.text('.page')).includes(WORDS.ko.quietHead), '편지를 모르는데 조용하다고 합니다');
    await page.evaluate('later.letters([])');
    await page.until(`document.querySelector('[data-faces="quiet"]')`, '편지를 받아도 조용한 봇을 모으지 않습니다');
    const ids = () => page.evaluate(`[...document.querySelectorAll('[data-faces="quiet"] [data-person]')].map((n) => n.dataset.person).join()`);
    check(await ids() === 'r1,r2', `대답하지 않은 봇도 조용하다고 합니다: ${await ids()}`);
    return page;
  });

  for (const [width, language] of [[219, 'en'], [219, 'ko'], [350, 'en'], [350, 'ko']]) test(`꾸미기에 조용한 봇과 내보낸 봇이 따로 모이고, 내보내고 들일 수 있을 뿐 지우는 길은 없다 (${language}, 폭 ${width})`, async () => {
    const t = WORDS[language];
    const data = town(9, { quiet: day(30), days: { [day(2)]: { works: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`r${i}`, { done: 1 }])) } } }, { 7: { away: true } });
    data.residents.forEach((one, i) => { one.name = NAMES[language][i]; });
    const page = await openPage('panel/index.html', { width, height: 1100, still: true, language, before: linked(data) });
    await page.press('[data-tab="setup"]');
    await page.until(`document.querySelector('[data-faces="quiet"]')`, '조용한 봇이 모이지 않습니다');
    const groups = () => page.evaluate(`[...document.querySelectorAll('[data-faces]')].map((n) => n.dataset.faces + ' ' + [...n.querySelectorAll('[data-person]')].map((one) => one.dataset.person)).join('|')`);
    check(await groups() === 'here r1,r2,r3,r4,r5,r6|quiet r8,r9|away r7', `모인 것이 ${await groups()}`);
    const text = await page.text('.page');
    check([t.quietHead, t.quietSub, t.awayHead].every((one) => text.includes(one)) && text.indexOf(t.quietHead) < text.indexOf(t.awayHead), `글이 ${text}`);
    const cut = await page.evaluate(`[...document.querySelectorAll('.page .list *')].filter((n) => { const b = n.getBoundingClientRect(); return b.width && (b.right > innerWidth || b.left < 0); }).length`);
    check(!cut, '밖으로 나가는 것이 있습니다');
    await page.noSideScroll('꾸미기');
    await page.shot(`quiet-${language}-${width}`);
    // With the keyboard: to its page, out, and in again.
    await page.evaluate(`document.querySelector('[data-person="r9"]').focus()`);
    await page.key('Enter', 13, '\r');
    check(await page.text('.page h1') === data.residents[8].name && await page.evaluate(`document.querySelectorAll('[data-door]').length`) === 1, '봇 화면이 아닙니다');
    check(!/지우기|삭제|Remove|Delete/.test(await page.text('.page')), '봇을 지우는 단추가 있습니다');
    await page.evaluate(`document.querySelector('[data-door]').focus()`);
    await page.key('Enter', 13, '\r');
    await page.press('.back');
    check(await groups() === 'here r1,r2,r3,r4,r5,r6|quiet r8|away r7,r9', `내보낸 뒤 ${await groups()}`);
    check((await page.town()).residents.length === 9, '내보낸 봇이 저장에서 사라집니다');
    await page.press('[data-person="r9"]');
    await page.press('[data-door]');
    await page.press('.back');
    check(await groups() === 'here r1,r2,r3,r4,r5,r6|quiet r8,r9|away r7', `들인 뒤 ${await groups()}`);
    return page;
  });

  test('조용한 봇도 내보낸 봇도 없으면 제목이 없고, 봇이 없거나 하나거나 마흔이어도 맞게 나온다', async () => {
    const heads = (page) => page.evaluate(`[...document.querySelectorAll('.page .title')].map((n) => n.textContent)`);
    for (const [n, more, bots] of [[0, {}, {}], [1, { quiet: day(3) }, {}], [40, { quiet: day(30) }, { 40: { away: true } }]]) {
      const page = await openPage('panel/index.html', { width: 219, height: 1100, still: true, before: linked(town(n, more, bots)) });
      await page.press('[data-tab="setup"]');
      if (n === 40) await page.until(`document.querySelector('[data-faces="quiet"]')`, '모이지 않습니다'); else await new Promise((done) => setTimeout(done, 300));
      const says = (await heads(page)).join();
      check(says === { 0: '언어,봇 목록,기타 설정', 1: '언어,봇 목록1,기타 설정', 40: '언어,봇 목록,최근 14일간 기록이 없는 봇39,내보낸 봇1,기타 설정' }[n], `봇 ${n}명일 때 ${says}`);
      check((await page.text('.page')).includes('아직 봇이 없습니다') === (n === 0), `봇 ${n}명일 때 글이 다릅니다`);
      await page.noSideScroll(`봇 ${n}명`);
      await page.close();
    }
  });
};
