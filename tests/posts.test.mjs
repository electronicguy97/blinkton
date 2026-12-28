// The posts of the regulars: what is saved, two panels, the board, and how all of it looks.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { check } from './browser.mjs';
import { logged } from '../panel/log.mjs';
import { mend } from '../panel/migrate.mjs';
import { createOutings } from '../panel/outings.mjs';
import { dayOf, lotsOf } from '../panel/rules.mjs';
import { openStore } from '../panel/store.mjs';
import { createVillage, emptyVillage } from '../panel/village.mjs';
import { WORDS } from '../panel/words.mjs';

const DAY = 86400000;
const T = new Date(2026, 0, 6, 12).getTime();
const memory = (values = {}) => ({ values, get: async (key) => structuredClone(values[key]), set: async (key, value) => { values[key] = structuredClone(value); }, delete: async (key) => { delete values[key]; }, keys: async () => Object.keys(values) });
async function panel(storage) {
  const store = await openStore(storage, undefined, () => 0);
  const village = logged(createVillage(store.data));
  return { village, save: (look = false) => store.save(village.data, { look, log: village }) };
}
// The code of 0.2.0.
const modules = new Map();
function release(file) {
  if (!modules.has(file)) {
    const code = execFileSync('git', ['show', `v0.2.0:${file}`], { encoding: 'utf8', windowsHide: true, cwd: new URL('..', import.meta.url) });
    modules.set(file, 'data:text/javascript;base64,' + Buffer.from(code.replace(/from '(\.\.?\/.+?\.mjs)'/g, (_, other) => `from '${release(posix.join(posix.dirname(file), other))}'`)).toString('base64'));
  }
  return modules.get(file);
}
const old = async () => ({ ...await import(release('panel/store.mjs')), ...await import(release('panel/village.mjs')) });

const made = (names, more = {}) => {
  const village = createVillage({ ...emptyVillage(), cleared: 24, ...more });
  for (const name of names) village.place({ home: `home ${name}`, name, bot: true, near: true });
  return village;
};
const home = (name) => `home ${name}`;
const says = (village, time) => village.posts(time).map(({ place, id, days, by }) => `${place} ${id} ${days} ${by}`).join();
const LONG = ['customer-support-escalations', '고객지원 이관 담당 봇', 'WWWWWWWW', '훈장님네집'];

// A village for the screen. first: how many days ago the first place got its regular, then one place a day.
const ORDER = ['garden', 'tree', 'market', 'pond', 'umbrella', 'clock', 'returns', 'glasshouse', 'gossip'];
const day = (ago) => dayOf(Date.now(), ago);
const NAMES = { ko: ['대장', '별이', '망치', '도장이', '까치', '훈장님', '등불이', '나침반', '단추'], en: ['Boss', 'Star', 'Hammer', 'Stamp', 'Magpie', 'Teacher', 'Lantern', 'Compass', 'Button'] };
function town(names, first, { told = 5, ...more } = {}) {
  const residents = names.map((name, i) => ({ id: `r${i + 1}`, home: `home-${i}`, name, look: null, notes: [] }));
  const regulars = first === null ? [] : ORDER.slice(0, names.length).map((place, i) => ({ place, id: `r${i + 1}`, ago: first - i })).filter(({ ago }) => ago >= 0);
  return {
    ...emptyVillage(), next: names.length + 1, residents, cleared: 92, day: day(0), opened: day(0), visit: { lots: ORDER, asks: 0, guests: 99 },
    ...(first !== null && { holds: regulars.map(({ place, id, ago }) => ({ place, id, by: 'auto', from: day(ago) })), stays: regulars.map(({ place, id }) => ({ place, id, days: 0, till: null, told })), dealt: day(0), asOf: day(0) }), ...more,
  };
}
// As it is saved. The looks are made by the page.
const seed = (data) => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify({ ...data, version: 1, residents: data.residents.map(({ look, ...one }) => (look ? { ...one, look } : one)) }))}); }`;

// The panel as it is in Orca. places: what the worker answers.
const linked = (data, more) => `${seed(data)} localStorage.language ??= '"ko"'; window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
  window.orca = { on() {}, storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)), delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) },
    host: { call: async (_, { workspaceId }) => window.agents?.(workspaceId) ?? { agents: [] } }, plugin: { request: async (name) => (name === 'places' ? window.places() : name === 'letters' ? window.letters?.() ?? [] : {}) } }; ${more}`;

export default (test, openPage) => {
  test('0.2가 저장한 견본과 그 뒤에 정한 단골과 물건과 자리가 그대로이고, 0.2로 되돌려 단골을 바꾸고 다시 올려도 이어진다', async () => {
    const { values } = JSON.parse(await readFile(new URL('./saved-0.2.json', import.meta.url), 'utf8'));
    const storage = memory(values);
    const before = await old();
    const open02 = async (change) => { const store = await before.openStore(storage, undefined, () => 0); const village = before.createVillage(store.data); change(village); await store.save(village.data); return village.data; };
    const saved = await open02((village) => { village.data.cleared = 24; delete village.data.shown; village.regular('garden', 'r1'); village.regular('pond', 'r3'); village.data.things = { garden: 'red' }; });
    const now = await panel(storage);
    assert.deepEqual(now.village.data, JSON.parse(JSON.stringify(saved)));
    now.village.tendPosts(true, T);
    const { residents, things } = now.village.data;
    assert.deepEqual([residents.map(({ spot }) => spot), things, lotsOf(now.village.data).filter(({ full }) => full).length], [['garden', undefined, 'pond', undefined], { garden: 'red' }, 4]);
    assert.equal(says(now.village, T), 'garden r1 1 hand,tree r2 1 auto,pond r3 1 hand', '올린 날이 1일째가 아닙니다');
    now.village.tendPosts(true, T + 4 * DAY);
    await now.save();
    // Back to 0.2, which knows nothing of posts, and here again ten days later.
    await open02((village) => { village.regular('pond', 'r4'); });
    const again = await panel(storage);
    again.village.tendPosts(true, T + 14 * DAY);
    check(says(again.village, T + 14 * DAY).startsWith('garden r1 15 hand,tree r2 15 auto'), says(again.village, T + 14 * DAY));
    check(says(again.village, T + 14 * DAY).includes('pond r4 1 hand'), '0.2에서 고른 단골을 따르지 않습니다');
    assert.deepEqual(again.village.formerly().filter(({ place }) => place === 'pond'), [{ place: 'pond', id: 'r3', days: 5 }]);
  });

  test('저장한 단골이 깨져 있으면 그것만 빼고 연다', () => {
    const good = { place: 'garden', id: 'r1', by: 'auto', from: '2026-01-05' };
    const stay = { place: 'garden', id: 'r1', days: 2, till: '2026-01-02', told: 1 };
    const { holds, stays, dealt, asOf, quiet, residents } = mend({ ...emptyVillage(), next: 2, residents: [{ id: 'r1', notes: [], came: 'x' }], dealt: 5, asOf: '2026-99-99', quiet: '2026-01-05',
      holds: [good, null, { ...good, by: 'x' }, { ...good, from: 7 }, { place: 'tree', id: null, by: 'auto', from: null }, { place: 'pond', id: null, by: 'none', from: null }], stays: [stay, 3, { ...stay, days: -1 }, { ...stay, till: 'x' }] });
    assert.deepEqual({ holds, stays, dealt, asOf, quiet, came: residents[0].came }, { holds: [good, { place: 'pond', id: null, by: 'none', from: null }], stays: [stay], dealt: undefined, asOf: undefined, quiet: '2026-01-05', came: undefined });
    const village = createVillage({ ...emptyVillage(), holds: [{ place: 'empty', id: 'dragon', by: 'auto', from: '2026-01-05' }], stays: [{ place: 'empty', id: 'dragon', days: 0, till: null, told: 0 }] });
    village.tendPosts(true, T);
    assert.deepEqual(village.posts(T), [], '그릴 수 없는 손님이 빈집지기입니다');
  });

  test('0.2를 이미 연 날에 올려도 그날이 1일째이고, 목록을 받기 전에는 아무도 맡기지 않는다', () => {
    const village = made(['A', 'B'], { day: dayOf(T), opened: dayOf(T) });
    village.tick(T);
    village.tendPosts(false, T);
    assert.deepEqual(village.posts(T), []);
    check(village.tendPosts(true, T) && !village.tendPosts(true, T), '같은 날 다시 보면 바뀝니다');
    assert.equal(says(village, T), 'garden r1 1 auto');
    assert.equal(village.soon(T).post, null);
    village.tendPosts(true, T + 2 * DAY);
    assert.deepEqual(village.soon(T + 2 * DAY).post, { place: 'garden', id: 'r1', stage: 2 });
  });

  test('두 패널이 같은 날 단골을 정해도 한 자리에 하나이고, 고른 봇이 다른 쪽에서 사라졌거나 번호가 바뀌었으면 원래 단골이 남는다', async () => {
    const storage = memory();
    const a = await panel(storage);
    a.village.data.cleared = 24;
    for (const name of ['A', 'B', 'C']) a.village.place({ home: home(name), name, bot: true, near: true });
    a.village.regular('garden', { id: 'r1', home: home('A') }, T);
    await a.save();
    const b = await panel(storage);
    for (const { village } of [a, b]) village.tendPosts(true, T);
    a.village.regular('tree', { id: 'r3', home: home('C') }, T);
    b.village.regular('pond', { id: 'r3', home: home('C') }, T);
    b.village.tendPosts(true, T);
    await a.save();
    await b.save();
    await a.save(true);
    for (const { village } of [a, b]) {
      village.tendPosts(true, T);
      const { holds } = village.data;
      check(new Set(holds.map(({ place }) => place)).size === holds.length && new Set(holds.map(({ id }) => id)).size === holds.length, JSON.stringify(holds));
      check(says(village, T).includes('garden r1 1 hand') && says(village, T).includes('pond r3 1 hand'), says(village, T));
    }
    assert.deepEqual(a.village.data, b.village.data);
    // Each finds a new bot and gives it the same number. The one that was chosen here is gone before the other one saves.
    a.village.place({ home: home('X'), name: 'X', bot: true, near: true });
    b.village.place({ home: home('Y'), name: 'Y', bot: true, near: true });
    a.village.regular('garden', { id: 'r4', home: home('X') }, T + DAY);
    a.village.gone(home('X'));
    await b.save();
    await a.save();
    a.village.tendPosts(true, T + DAY);
    assert.deepEqual([a.village.data.residents.at(-1).name, a.village.posts(T + DAY)[0].id], ['Y', 'r1'], '번호가 같은 다른 봇이 단골이 됩니다');
    // And when it is there, but under another number, it is that one.
    a.village.place({ home: home('Z'), name: 'Z', bot: true, near: true });
    b.village.place({ home: home('W'), name: 'W', bot: true, near: true });
    a.village.regular('garden', { id: a.village.data.residents.at(-1).id, home: home('Z') }, T + DAY);
    await b.save(true);
    await a.save();
    a.village.tendPosts(true, T + DAY);
    const { id } = a.village.posts(T + DAY)[0];
    assert.equal(a.village.data.residents.find((one) => one.id === id).name, 'Z');
  });

  test('게시판에 푯말 소식이 넷 이상이면 보이지 못한 것이 다음에 나온다', () => {
    const village = made(['A', 'B', 'C', 'D', 'E']);
    for (let n = 0; n < 4; n += 1) village.tendPosts(true, T + n * DAY);
    const time = T + 3 * DAY;
    const { posts } = village.news(time);
    assert.deepEqual(posts.map(({ place, stage }) => `${place} ${stage}`), ['garden 2', 'tree 1', 'market 1', 'pond 1']);
    village.boardSeen(time, posts.slice(0, 3));
    assert.deepEqual(village.news(time).posts, posts.slice(3));
    village.boardSeen(time, village.news(time).posts);
    assert.deepEqual(village.news(time).posts, []);
    village.boardSeen(time); // by a page of another kind, nothing was shown
    village.tendPosts(true, time + DAY);
    assert.deepEqual(village.news(time + DAY).posts.map(({ place }) => place), ['tree']);
  });

  test('푯말 소식에 밀려 보이지 못한 편지 소식은 읽은 것으로 치지 않는다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 767, still: true, before: `localStorage.village ??= ${JSON.stringify(JSON.stringify({ ...emptyVillage(), version: 1, next: 5, cleared: 24, day: dayOf(Date.now()), dealt: dayOf(Date.now()), visit: { lots: ['garden', 'tree', 'market', 'pond'], asks: 0, guests: 0 }, pairs: { 'r1 r2': { asks: 5, talk: 5, at: Date.now() } }, heard: 0,
      residents: [1, 2, 3, 4].map((i) => ({ id: `r${i}`, home: `home-${i - 1}`, name: `봇${i}`, notes: [] })), holds: ['garden', 'tree', 'market'].map((place, i) => ({ place, id: `r${i + 1}`, by: 'auto', from: dayOf(Date.now()) })), stays: ['garden', 'tree', 'market'].map((place, i) => ({ place, id: `r${i + 1}`, days: 0, till: null, told: 0 })) }))};` });
    const asks = async () => (await page.town()).visit.asks;
    const before = await asks();
    await page.press('[data-spot="board"]');
    check(await page.evaluate(`document.querySelectorAll('[data-news]').length`) >= 2 && await asks() === before, `못 본 편지 소식을 읽은 것으로 칩니다: ${await asks()} ${await page.text('.page')}`);
    await page.press('.back');
    await page.press('[data-spot="board"]');
    check((await page.text('.page')).includes(WORDS.ko.tabs.mail) && await asks() > before, `다음에 편지 소식이 없습니다: ${await page.text('.page')}`);
    return page;
  });

  test('저절로 정한 단골은 제 자리가 비면 거기부터 앉고, 차 있으면 다른 곳에 앉으며, 앉은 봇을 일으키지 않는다', () => {
    const bot = (id, more = {}) => ({ id, status: 'rest', away: false, note: null, since: null, spot: null, ...more });
    const places = [{ id: 'pond', seats: 1, row: [0, 1] }, { id: 'garden', seats: 1, row: [0, 0] }, { id: 'square', seats: 2 }];
    const say = (seats) => [...seats].map(([id, { place }]) => `${id} ${place}`).sort().join();
    const own = new Map([['b', 'pond']]);
    const go = createOutings();
    assert.equal(say(go([bot('a', { since: 9 }), bot('b')], places, 'day', { own })), 'a garden,b pond');
    assert.equal(say(go([bot('a', { since: 9 }), bot('b', { status: 'work' }), bot('c')], places, 'day', { own })), 'a garden,c pond', '일하는 동안에도 자리를 비워 둡니다');
    assert.equal(say(go([bot('a', { since: 9 }), bot('b'), bot('c')], places, 'day', { own })), 'a garden,b square,c pond', '앉은 봇을 일으킵니다');
  });

  test('이사 온 날을 적고, 화면이 묻는 것은 단골을 바꾸지 않는다', () => {
    const village = made(['A']);
    assert.equal(village.data.residents[0].came, dayOf(Date.now()));
    village.tendPosts(true, T);
    assert.equal(village.data.quiet, dayOf(T));
    const was = structuredClone(village.data);
    village.posts(T + 9 * DAY); village.news(T + 9 * DAY); village.soon(T + 9 * DAY); village.formerly();
    assert.deepEqual(village.data, was);
  });

  test('Orca에서 봇의 목록을 온전히 받은 뒤에만 저절로 맡긴다', async () => {
    const page = await openPage('panel/index.html', { width: 219, still: true, before: linked(town(['대장', '별이'], null), `window.whole = false; window.places = async () => ({ places: ['대장', '별이'].map((name, i) => ({ home: 'home-' + i, name, bot: true, near: true, here: true })), whole });`) });
    await page.until(`document.querySelectorAll('.home').length === 2`, '봇이 보이지 않습니다');
    await new Promise((done) => setTimeout(done, 300));
    check(await page.evaluate(`!document.querySelector('.post')`), '덜 온 목록으로 단골을 정합니다');
    await page.evaluate('whole = true; minutes.forEach((job) => job())');
    await page.until(`document.querySelectorAll('.post').length === 1`, '목록을 다 받아도 단골을 정하지 않습니다');
    return page;
  });

  // What stands out of its place or is cut, of everything with words.
  const CUT = `[...document.querySelectorAll('.post .name, .page button, .card button, .card h2, .card p, .card li, .card b, .page h1, .page h2, .page p, small, .what')].filter((n) => { const b = n.getBoundingClientRect(); return b.width && !n.closest('.home, .sign') && (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline' || b.right > innerWidth || b.left < 0); }).map((n) => n.className + ' ' + n.textContent).join(' | ')`;

  for (const [width, language] of [[219, 'en'], [219, 'ko'], [350, 'en'], [350, 'ko']]) test(`푯말이 날마다 자라 서 있고, 자리 카드와 단골 고르기와 게시판이 그것을 말한다 (${language}, 폭 ${width})`, async () => {
    const t = WORDS[language];
    const names = NAMES[language];
    const fits = async (page, where) => { check(await page.evaluate(CUT) === '', `${where}에서 잘림: ${await page.evaluate(CUT)}`); await page.noSideScroll(where); await page.shot(`${where}-${language}-${width}`); };
    // The first one stands for 28 days, the ninth for 20.
    const page = await openPage('demo/index.html?bots=0', { width, height: 1300, still: true, language, before: seed(town(names, 27)) });
    check(await page.evaluate(`document.querySelectorAll('.post').length`) === 9, `푯말이 ${await page.evaluate(`document.querySelectorAll('.post').length`)}개`);
    check(await page.evaluate(`[...document.querySelectorAll('.post')].every((p) => p.getAttribute('aria-hidden') === 'true' && getComputedStyle(p).pointerEvents === 'none')`), '푯말이 누르는 것을 가로챕니다');
    const names9 = await page.evaluate(`[...document.querySelectorAll('.post .name')].map((n) => n.textContent)`);
    check(names9.length === 9 && names9[0][0] === names[0][0], `간판이 ${names9}`);
    await fits(page, 'posts');
    check((await page.evaluate(`document.querySelector('[data-place="garden"]').getAttribute('aria-label')`)) === `${t.places.garden}, ${t.regular}: ${names[0]}`, '자리의 읽히는 이름에 단골이 없습니다');
    await page.size(width, 767);
    await page.press('[data-place="umbrella"]');
    const card = await page.text('.card');
    check(card.includes(`${t.regular}: ${names[4]}`) && card.includes(t.regularSelf) && card.includes(t.postDay(24)) && card.includes(t.postNext(4, t.post[4])) && card.includes(t.regularChange), `카드가 ${card}`);
    check(await page.evaluate(`[...document.querySelectorAll('.held li')].map((n) => (n.classList.contains('has') ? 1 : 0)).join('')`) === '11110', '생긴 것의 목록이 다릅니다');
    await fits(page, 'post-card');
    await page.press('.card [data-change]');
    const rows = () => page.evaluate(`[...document.querySelectorAll('.page .told')].map((n) => n.textContent)`);
    let list = await rows();
    check(await page.text('.page h1') === t.regularPick && list[0].startsWith(t.regularAuto) && list[1].startsWith(t.regularEmpty) && list[2] === `${names[4]}${t.regularNow(24)}›`, `고르기가 ${list.join(' | ')}`);
    check(list.filter((text) => text.endsWith('✓')).length === 1 && list[0].endsWith('✓'), '저절로 정한 자리의 표시가 다릅니다');
    await fits(page, 'pick');
    await page.press('[data-pick="r1"]'); // the regular of the flower bed
    check(await page.evaluate('document.activeElement.dataset.place') === 'umbrella', '고른 자리로 가지 않습니다');
    await page.press('[data-place="umbrella"]');
    check((await page.text('.card')).includes(t.postDay(1)) && (await page.text('.card')).includes(t.regularHand) && (await page.text('.card')).includes(t.postNext(3, t.post[1])), `바꾼 카드가 ${await page.text('.card')}`);
    await page.press('.card [data-change]');
    list = await rows();
    check(list[2] === `${names[0]}${t.regularNow(1)}✓` && list[3].startsWith(names[4]) && list[3].includes(t.regularBefore(24)), `바꾼 뒤 고르기가 ${list.join(' | ')}`);
    await page.press('[data-pick="none"]');
    check(await page.evaluate(`!document.querySelector('.post[data-post="umbrella"]')`), '두지 않기로 한 자리에 푯말이 섭니다');
    await page.press('[data-place="umbrella"]');
    check((await page.text('.card')).includes(t.regularNone) && !(await page.text('.card')).includes(t.regularChange), `단골 없는 카드가 ${await page.text('.card')}`);
    await fits(page, 'none-card');
    await page.press('.card [data-change]');
    check((await rows())[1].endsWith('✓'), '두지 않기에 표시가 없습니다');
    await page.press('[data-pick="r5"]'); // back again, with everything it had
    await page.press('[data-place="umbrella"]');
    check((await page.text('.card')).includes(t.postDay(24)), '다시 골라도 날수가 돌아오지 않습니다');
    return page;
  });

  test('첫날에는 깃발만, 넷째 날부터 도구가 서고, 저녁에는 등불이 켜지며, 제 자리에서 쉬는 봇은 도구를 들고 꽃이 있으면 꽃을 든다', async () => {
    const look = async (first, hour, more) => { const page = await openPage('demo/index.html?bots=0', { width: 219, height: 1500, still: true, hour, before: seed(town(NAMES.ko, first, more)) }); await page.shot(`day-${first + 1}-${hour}`); return page; };
    const picture = (page) => page.evaluate(`document.querySelector('[data-post="garden"] canvas').toDataURL()`);
    const seen = [];
    for (const first of [0, 3, 9, 17, 27]) { const page = await look(first, 12); seen.push(await picture(page)); await page.close(); }
    check(new Set(seen).size === 5, '단계마다 그림이 다르지 않습니다');
    const dusk = await look(27, 18);
    check(await picture(dusk) !== seen[4], '저녁에도 등불이 꺼져 있습니다');
    await dusk.close();
    // r4 rests at the pond, r6 at the clock tower.
    const page = await look(27, 12, { things: { 'sill:r6': 'red' } });
    const holds = (id) => page.evaluate(`document.querySelector('[data-out="${id}"]')?.querySelectorAll('.tool').length ?? 'in'`);
    const roles = Object.fromEntries((await page.town()).residents.map(({ id, look: { role } }) => [id, role]));
    check(await holds('r4') === (roles.r4 === 'none' ? 0 : 1), `도장이(${roles.r4})가 ${await holds('r4')}개를 듭니다`);
    check(await holds('r6') === 0, '꽃과 도구를 함께 듭니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    const before = seen[4];
    await page.press('[data-look]');
    await page.evaluate(`document.querySelector('.part .turn:last-child').click(); document.querySelector('.stuck .keep').click()`);
    await page.press('[data-tab="village"]');
    check(await picture(page) !== before, '색을 바꿔도 푯말이 그대로입니다');
    return page;
  });

  test('0.2를 이미 연 날에 올려도 첫 푯말이 서고 새가 앉으며, 게시판은 새 단골 한 줄만 적는다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 767, still: true, before: seed(town(NAMES.ko.slice(0, 6), null)) });
    check(await page.evaluate(`document.querySelectorAll('.post').length`) === 1 && await page.evaluate(`!!document.querySelector('.post[data-post="garden"]')`), '첫날에 푯말이 하나 서지 않습니다');
    check(await page.evaluate(`!document.querySelector('.bird').hidden`), '새 단골에 새가 앉지 않습니다');
    await page.press('[data-spot="board"]');
    check((await page.evaluate(`[...document.querySelectorAll('.page .told')].map((n) => n.textContent)`))[0] === '꽃밭새 단골: 대장›', `게시판이 ${await page.text('.page')}`);
    check(!(await page.text('.page')).includes('깃발'), '깃발을 따로 적습니다');
    await page.press('.back');
    check(await page.evaluate(`document.querySelector('.bird').hidden`), '본 뒤에도 새가 앉아 있습니다');
    const saved = await page.town();
    assert.deepEqual([saved.holds.length, saved.stays[0].told], [1, 1]);
    return page;
  });

  for (const language of ['ko', 'en']) test(`게시판은 셋까지 보이고 넘친 푯말 소식은 다음에 나오며, 내일 생길 것 하나를 적는다 (${language})`, async () => {
    const t = WORDS[language];
    const page = await openPage('demo/index.html?bots=0', { width: 219, height: 900, still: true, language, before: seed(town(NAMES[language], 8, { told: 0 })) });
    const lines = () => page.evaluate(`[...document.querySelectorAll('[data-news]')].map((n) => n.dataset.news).join()`);
    await page.press('[data-spot="board"]');
    check(await lines() === 'garden,tree,market', `처음에 ${await lines()}`);
    check((await page.text('[data-news="garden"]')).includes(t.postNew(NAMES[language][0], t.post[1])), `소식이 ${await page.text('[data-news="garden"]')}`);
    check((await page.text('[data-soon]')).includes(t.postNext(1, t.post[2])) && await page.evaluate(`document.querySelectorAll('[data-soon]').length`) === 1, `곧 있을 일이 ${await page.text('[data-soon]')}`);
    await page.noSideScroll('게시판');
    check(await page.evaluate(CUT) === '', await page.evaluate(CUT));
    await page.shot(`board-${language}-219`);
    for (const next of ['pond,umbrella,clock', 'returns,glasshouse,gossip', '']) {
      await page.press('.back');
      check(await page.evaluate(`document.querySelector('.bird').hidden`) === !next, '남은 소식이 있는데 새가 날아갑니다');
      await page.press('[data-spot="board"]');
      check(await lines() === next, `다음에 ${await lines()}`);
    }
    await page.press('[data-soon]');
    check(await page.evaluate('document.activeElement.dataset.place') === 'garden', '곧 있을 일이 그 자리로 가지 않습니다');
    return page;
  });

  test('이름이 긴 봇의 간판이 넘치지 않고, 읽히는 이름은 줄지 않는다', async () => {
    const page = await openPage('demo/index.html?bots=0', { width: 219, height: 1300, still: true, before: seed(town(LONG, 27, { residents: town(LONG, 27).residents.map((one) => ({ ...one, bot: true })) })) });
    const signs = await page.evaluate(`[...document.querySelectorAll('.post .name')].map((n) => { const range = document.createRange(); range.selectNodeContents(n); return [n.textContent, Math.round(range.getBoundingClientRect().width), n.clientWidth]; })`);
    check(signs.length === 4 && signs.every(([, is, most]) => is <= most), `간판이 ${JSON.stringify(signs)}`);
    check(new Set(signs.map(([text]) => text)).size === 4, '간판이 서로 같습니다');
    check((await page.evaluate(`document.querySelector('[data-place="garden"]').getAttribute('aria-label')`)).includes(LONG[0]), '읽히는 이름도 줄었습니다');
    await page.shot('long-names-219');
    return page;
  });

  test('봇이 하나면 한 자리만 맡고, 마흔이면 아홉까지이며, 나머지는 고르는 화면에서 맡길 수 있다', async () => {
    const one = await openPage('demo/index.html?bots=1', { width: 219, still: true, before: seed(town(['대장'], 9)) });
    check(await one.evaluate(`document.querySelectorAll('.post').length`) === 1, '봇이 하나인데 푯말이 여럿입니다');
    await one.close();
    const names = Array.from({ length: 40 }, (_, i) => NAMES.ko[i] ?? `봇 ${i + 1}`);
    const page = await openPage('demo/index.html?bots=40', { width: 219, height: 900, still: true, before: seed(town(names, 27)) });
    check(await page.evaluate(`document.querySelectorAll('.post').length`) === 9, '푯말이 아홉이 아닙니다');
    const canvas = `document.querySelector('[data-post="garden"] canvas')`;
    await page.evaluate(`window.first = ${canvas}; fake.agent({ home: 'home-30', key: 'k', state: 'work', since: 1, at: 1 })`);
    check(await page.evaluate(`first === ${canvas}`), '봇 하나가 바뀌자 푯말을 다시 그립니다');
    await page.press('[data-place="gossip"]');
    await page.press('.card [data-change]');
    await page.press('[data-pick="r40"]');
    check((await page.town()).residents[39].spot === 'gossip', '마흔째 봇을 맡기지 못합니다');
    await page.noSideScroll('마흔');
    return page;
  });

  test('내보낸 단골의 푯말은 숨고, 카드는 그 봇이 나가 있다고 말하며, 들이면 돌아온다', async () => {
    const page = await openPage('demo/index.html', { width: 219, height: 900, still: true, before: seed(town(NAMES.ko.slice(0, 6), 9)) });
    const door = async () => { await page.press('[data-tab="setup"]'); await page.press('[data-person="r3"]'); await page.press('[data-door]'); await page.press('[data-tab="village"]'); };
    const stands = () => page.evaluate(`!!document.querySelector('.post[data-post="market"]')`);
    check(await stands(), '푯말이 없습니다');
    await door();
    check(!await stands(), '내보낸 봇의 푯말이 서 있습니다');
    await page.press('[data-place="market"]');
    check((await page.text('.card')).includes('단골: 망치내보냄') && await page.evaluate(`!document.querySelector('.held')`), `카드가 ${await page.text('.card')}`);
    await door();
    check(await stands(), '들여도 푯말이 돌아오지 않습니다');
    return page;
  });

  for (const language of ['ko', 'en']) test(`봇이 없으면 물건을 두고 간 첫 손님이 빈집지기이고, 푯말을 누르면 카드가 열리며, 봇이 이사 오면 사라진다 (${language})`, async () => {
    const t = WORDS[language];
    const met = { bee: { n: 2, last: Date.now(), at: 'square', day: day(9), gift: true }, squirrel: { n: 3, last: Date.now(), at: 'square', day: day(9), gift: true }, bat: { n: 1, last: Date.now(), at: 'square', day: day(9) } };
    const sitting = { holds: [{ place: 'empty', id: 'bee', by: 'auto', from: day(17) }], stays: [{ place: 'empty', id: 'bee', days: 0, till: null, told: 3 }], asOf: day(1), cleared: 0, guests: { here: [], met, checked: Date.now(), came: Date.now() } };
    const page = await openPage('demo/index.html?bots=0', { width: 219, height: 767, still: true, language, before: seed(town([], null, sitting)) });
    const name = await page.text('[data-post="empty"] .name');
    check(name === (language === 'ko' ? t.guests.bee.split(' ').at(-1) : t.guests.bee.split(' ')[0]), `간판이 ${name}`);
    await page.shot(`keeper-${language}-219`);
    await page.evaluate(`document.querySelector('[data-post="empty"]').focus()`);
    await page.key('Enter', 13, '\r');
    const card = await page.text('.card');
    check(card.includes(t.guests.bee) && card.includes(t.keeper) && card.includes(t.keeperDay(18)) && card.includes(t.keeperPost[1]) && !card.includes(t.post[1]) && !card.includes(t.post[2]) && await page.evaluate(`document.querySelectorAll('.held li.has').length`) === 4, `카드가 ${card}`);
    check(await page.evaluate(CUT) === '', await page.evaluate(CUT));
    await page.shot(`keeper-card-${language}-219`);
    await page.key('Escape', 27);
    await page.press('[data-spot="board"]');
    check((await page.text('[data-news="empty"]')).includes(t.post[3]), `게시판이 ${await page.text('.page')}`);
    await page.press('[data-news="empty"]');
    check(await page.evaluate('document.activeElement.dataset.post') === 'empty', '소식이 빈집으로 가지 않습니다');
    await page.press('[data-post="empty"]');
    await page.evaluate(`fake.place({ home: 'a', name: '첫 봇' })`);
    check(await page.evaluate(`!document.querySelector('[data-post="empty"], .card')`), '봇이 이사 왔는데 빈집지기가 남습니다');
    await page.close();
    // Nobody left anything yet.
    const fresh = await openPage('demo/index.html?bots=0', { width: 219, still: true, language });
    check(await fresh.evaluate(`!document.querySelector('.post')`), '두고 간 손님이 없는데 푯말이 섭니다');
    return fresh;
  });
};
