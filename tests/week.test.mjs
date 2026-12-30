// What a week beside the village showed: a person keeps it open, looks at it in a narrow panel, and wants to know what happened.
import { check } from './browser.mjs';
import { pickAmong, traits } from '../panel/art/pick.mjs';
import { dayOf } from '../panel/rules.mjs';
import { createVillage, emptyVillage } from '../panel/village.mjs';

const MIN = 60000;
const HOUR = 60 * MIN;
const NAMES = ['대장', '별이', '망치', '도장이', '까치', '훈장님'];
const seed = (data = {}, { names = NAMES, notes = {} } = {}) => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify({
  version: 1, next: names.length + 1, seen: {}, cleared: 0, day: dayOf(Date.now()), visit: { lots: [], asks: 0, guests: 12 },
  residents: names.map((name, i) => ({ id: `r${i + 1}`, home: `home-${i}`, name, bot: true, look: pickAmong(name, traits(name), []), notes: notes[i + 1] ?? [] })),
  guests: { here: [], met: { lizard: { n: 1, day: dayOf(Date.now()), last: Date.now(), at: 'square' } }, came: Date.now(), checked: Date.now() }, ...data }))}); }`;
const done = (ago, more = {}) => ({ outcome: 'done', at: Date.now() - ago * MIN, ...more });
const box = (page, selector) => page.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right }; })()`);

export default (test, openPage) => {
  test('떠나자마자 다시 온 손님도 굳지 않고, 온종일 켜 두어도 손님이 바뀐다', () => {
    const village = createVillage({ ...emptyVillage() });
    const from = new Date(2026, 0, 5, 9).getTime();
    const here = () => village.guests().here;
    const stays = new Map();
    for (let at = from; at < from + 14 * HOUR; at += MIN) {
      village.drop([at < from + 8 * HOUR ? 'day' : 'dusk'], at);
      // Whoever stays on the screen is only noticed when its picture first comes.
      for (const guest of here()) { const key = `${guest.id} ${guest.since}`; if (!stays.has(key)) { stays.set(key, at); if (![...stays.keys()].some((other) => other !== key && other.startsWith(`${guest.id} `))) village.guestSeen(guest.id, at); } }
      for (const guest of here()) check(at - guest.since <= 2 * HOUR + MIN, `${guest.id}가 ${(at - guest.since) / HOUR}시간째 그대로입니다`);
    }
    check(village.guests().met.deer, '저녁 손님이 오지 못합니다');
  });

  for (const [width, language] of [[219, 'ko'], [219, 'en'], [280, 'ko'], [350, 'ko']]) test(`게시판의 공사 글이 좁은 폭에서도 읽힌다 (폭 ${width}, ${language})`, async () => {
    const page = await openPage('demo/index.html', { width, language, still: true, before: seed({ cleared: 4 }) });
    await page.press('[data-spot="board"]');
    const [name, next] = [await box(page, '.next h2'), await box(page, '.next')];
    check(name.w >= 60 && name.h <= 60 && name.r <= next.r && next.r <= width, `이름이 ${JSON.stringify(name)}, 상자가 ${JSON.stringify(next)}`);
    await page.shot(`week-board-${width}-${language}`);
    return page;
  });

  for (const width of [219, 350]) test(`광장에 나온 봇을 누르면 그 봇의 대화가 열리고, 게시판과 화단도 눌린다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html', { width, still: true, before: seed() });
    await page.until(`document.querySelectorAll('.villager').length === 2`, '봇이 나오지 않습니다');
    for (const id of await page.evaluate(`[...document.querySelectorAll('.villager')].map((v) => v.dataset.out)`)) {
      const part = await page.evaluate(`(() => { const v = document.querySelector('[data-out="${id}"]'); const b = v.getBoundingClientRect(); let on = 0; let all = 0; for (let x = b.left + 1; x < b.right; x += 3) for (let y = b.top + 1; y < b.bottom; y += 3) { all += 1; if (document.elementFromPoint(x, y)?.closest('button') === v) on += 1; } return on / all; })()`);
      check(part > 0.85, `${id}의 ${Math.round(part * 100)}%만 눌립니다`);
      await page.press(`[data-out="${id}"]`);
      check(await page.evaluate('opened.home') === `home-${id.slice(1) - 1}`, `${id}를 눌렀는데 ${await page.evaluate('opened?.home')}`);
    }
    await page.press('[data-spot="bed"]');
    check((await page.text('.card h2')) === '광장 화단', '화단이 눌리지 않습니다');
    await page.press('.card > .wide:last-child');
    await page.press('[data-spot="board"]');
    check((await page.text('h1')) === '게시판', '게시판이 눌리지 않습니다');
    return page;
  });

  test('아래에서 기다리는 봇은 바쁜 봇이라 하지 않고, 찾는 동안에도 기다림 줄이 남는다', async () => {
    const page = await openPage('demo/index.html?bots=20', { width: 219, height: 420, still: true });
    await page.evaluate(`for (const i of [2]) fake.roster('home-' + i, []); fake.agent({ home: 'home-17', key: 'k', state: 'wait', since: Date.now() - 70 * 60000, at: Date.now() })`);
    check(await page.text('.below') === '아래에 기다리는 봇 1명', `알림이 ${await page.text('.below')}`);
    await page.press('.below');
    check(await page.evaluate('document.activeElement.dataset.bot') === 'r18', '기다리는 봇으로 가지 않습니다');
    await page.press('.find');
    check((await page.text('.urgent')).includes('봇 18'), '찾기를 열면 기다림 줄이 사라집니다');
    await page.evaluate(`document.querySelector('.page').scrollTop = 300`);
    const [input, urgent] = [await box(page, '.tools input'), await box(page, '.urgent')];
    check(urgent.y >= input.y + input.h - 1 && urgent.y < 160, `두 줄이 겹치거나 사라집니다: ${JSON.stringify([input, urgent])}`);
    await page.noSideScroll('찾기');
    await page.shot('week-find-219');
    return page;
  });

  test('되돌린 쪽지는 이미 세었다고 하고, 모두 치우기와 되돌리기 사이에서 키보드 자리를 지키며, 옛 알림을 남기지 않는다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, before: seed({ cleared: 4 }, { notes: { 1: [done(5)], 2: [done(4)] } }) });
    await page.press('[data-tab="notes"]');
    check((await page.text('.goal')).includes('4장'), '남은 장수가 없습니다');
    await page.evaluate(`document.querySelector('.all .wide').focus()`);
    await page.key('Enter', 13, '\r');
    check(await page.evaluate(`!!document.activeElement.closest('.undo')`), `모두 치운 뒤 초점이 ${await page.evaluate('document.activeElement.className')}`);
    await page.key('Enter', 13, '\r');
    check(await page.evaluate(`document.activeElement.className === 'done'`), `되돌린 뒤 초점이 ${await page.evaluate('document.activeElement.className')}`);
    check((await page.text('.page')).includes('돌려놓은 쪽지 2장은 이미 반영되어 다시 치워도 마을 공사에 더해지지 않습니다') && !(await page.text('.page')).includes('더 치우면'), `되돌린 뒤 ${await page.text('.page')}`);
    await page.shot('week-counted-219');
    await page.evaluate(`document.querySelector('.all .wide').focus()`);
    await page.key('Enter', 13, '\r');
    check(await page.evaluate(`document.querySelector('.toast').hidden`), '되돌려 놓았다는 옛 알림이 남습니다');
    return page;
  });

  test('이 길 보기는 움직임을 줄여도 길과 두 집을 드러낸다', async () => {
    const page = await openPage('demo/index.html', { width: 350, still: true, before: seed() });
    await page.evaluate(`fake.letters([{ n: 1, id: 'm1', from: 'home-0', to: 'home-5', kind: 'ask', at: Date.now() - 60000 }])`);
    const look = () => page.evaluate(`[getComputedStyle(document.querySelector('.roads canvas')).filter, ...['r1', 'r6', 'r2'].map((id) => getComputedStyle(document.querySelector('[data-bot="' + id + '"]')).outlineStyle)].join('|')`);
    check(await look() === 'none|none|none|none', `누르기 전 ${await look()}`);
    await page.press('[data-tab="mail"]');
    await page.press('.talk .line');
    await page.evaluate('document.activeElement.blur()');
    const now = (await look()).split('|');
    check(now[0] !== 'none' && now[1] === 'solid' && now[2] === 'solid' && now[3] === 'none', `누른 뒤 ${now}`);
    await page.shot('week-way-350');
    return page;
  });

  test('긴 이름은 앞과 뒤가 보여 서로 구별되고, 기다린 시간은 잘리지 않는다', async () => {
    const names = ['customer-support-escalations', 'customer-support-billing', '고객지원 이관', '고객지원 환불', '까치', '우체통지기', 'Seven'];
    const page = await openPage('demo/index.html?bots=0', { width: 219, still: true, before: seed({}, { names }) });
    await page.evaluate(`fake.agent({ home: 'home-0', key: 'k', state: 'wait', since: Date.now() - 74 * 60000, at: Date.now() })`);
    const plates = await page.evaluate(`[...document.querySelectorAll('.plate')].map((p) => [p.textContent, p.scrollWidth <= p.clientWidth])`);
    check(new Set(plates.map(([text]) => text)).size === 7 && plates.every(([, fits]) => fits), `이름표가 ${JSON.stringify(plates)}`);
    check((await page.evaluate(`document.querySelector('[data-bot="r1"]').getAttribute('aria-label')`)).startsWith(names[0]), '읽어 주는 이름도 잘립니다');
    const [time, row] = [await box(page, '.urgent small'), await box(page, '.urgent')];
    check(time.y >= row.y && time.y + time.h <= row.y + row.h + 1 && time.r <= row.r, `기다린 시간이 ${JSON.stringify(time)}, 줄이 ${JSON.stringify(row)}`);
    await page.shot('week-names-219');
    return page;
  });

  test('연 화면은 Esc로 하나씩 닫히고, 카드가 있으면 카드만 닫힌다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, before: seed({ cleared: 4 }) });
    await page.press('[data-spot="board"]');
    await page.press('[data-open="album"]');
    await page.key('Escape', 27);
    check(await page.text('h1') === '게시판', `앨범에서 Esc를 누르면 ${await page.text('h1')}`);
    await page.key('Escape', 27);
    check(!(await page.evaluate(`document.querySelector('.back')`)) && await page.evaluate(`document.activeElement.dataset.spot`) === 'board', '게시판이 Esc로 닫히지 않습니다');
    await page.press('[data-spot="bed"]');
    await page.key('Escape', 27);
    check(!(await page.evaluate(`document.querySelector('.card')`)), '카드가 닫히지 않습니다');
    return page;
  });

  test('게시판을 열면 신문을 읽지 않아도 새가 날아가고, 다음 날 새 신문이 나오면 다시 앉는다', () => {
    const noon = (day) => new Date(2026, 0, day, 12).getTime();
    const village = createVillage({ ...emptyVillage(), next: 2, residents: [{ id: 'r1', home: 'a', name: 'A', look: {}, notes: [] }] });
    const work = (day) => { for (const state of ['work', 'done']) village.agent({ home: 'a', key: 'a', state, since: noon(day), at: noon(day), outcome: 'failed' }); };
    village.tick(noon(5)); work(5);
    village.tick(noon(6)); work(6);
    check(village.news(noon(6)).paper, '새 신문이 소식이 아닙니다');
    village.boardSeen(noon(6));
    check(!village.news(noon(6)).paper && village.paper(noon(6)).fresh, '게시판을 열어도 신문 때문에 새가 앉아 있습니다');
    village.tick(noon(7));
    check(village.news(noon(7)).paper, '다음 신문에 새가 오지 않습니다');
  });

  test('마을에서 창문을 눌러 치워지면 한 줄로 알리고, 마지막 쪽지를 치워도 다음에 무엇이 있는지 남긴다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, before: seed({ cleared: 5 }, { notes: { 4: [done(5), done(90)].reverse(), 6: [done(3)] } }) });
    await page.press('[data-bot="r4"]');
    await page.until(`document.querySelector('.page + .over + .toast:not([hidden])')`, '치웠다고 알리지 않습니다');
    check((await page.text('.over + .toast')) === '도장이의 쪽지 2장을 치웠습니다.', `알림이 ${await page.text('.over + .toast')}`);
    await page.press('[data-bot="r1"]');
    await page.press('[data-tab="notes"]');
    await page.press('[data-note="r6"] .keep');
    check(!(await page.evaluate(`document.querySelector('.done')`)) && /6장 더 치우면 철 지난 가게 완성/.test(await page.text('.goal')), `마지막 쪽지 뒤에 ${await page.text('.page')}`);
    await page.shot('week-last-219');
    const night = await openPage('demo/index.html', { width: 219, still: true, hour: 23, before: seed({ cleared: 5 }, { notes: { 4: [done(5)], 6: [done(3)] } }) });
    await night.press('[data-tab="notes"]');
    await night.press('.all .wide');
    check((await night.text('.told')).includes('아침에 쉬러 나갑니다') && (await night.text('.told')).includes('도장이'), `밤에 치우면 ${await night.text('.page')}`);
    await night.shot('week-night-219');
    await night.press('.undo button');
    await night.press('[data-tab="village"]');
    await night.press('[data-place="garden"]');
    await night.press('.card [data-change]');
    await night.press('[data-pick="r6"]');
    check((await night.text('.over + .toast')).includes('아침에 쉬러 나갑니다'), '밤에 단골을 정하면 아무 말이 없습니다');
    check(night.problems.length === 0, night.problems.join());
    await night.close();
    return page;
  });

  test('화단의 빈 칸과 심은 꽃이 구별되고, 거둔 꽃은 화단으로 돌아간 것이 보인다', async () => {
    const page = await openPage('demo/index.html?bots=0', { width: 219, still: true, before: seed({ things: { empty: 'red' }, beds: [{ colour: 'white', day: dayOf(Date.now(), 1) }, null, null] }, { names: [] }) });
    await page.press('[data-spot="bed"]');
    const plots = () => page.evaluate(`[...document.querySelectorAll('.plot')].map((p) => p.textContent).join()`);
    check(await plots() === '하얀 데이지내일 핍니다,빈자리,빈자리', `화단이 ${await plots()}`);
    check(await page.evaluate(`[...document.querySelectorAll('.card button')].filter((b) => b.textContent === '심기').length`) === 1, '심기가 여럿입니다');
    await page.shot('week-bed-219');
    await page.press('.card > .wide:last-child');
    await page.press('[data-thing="empty"]');
    await page.press('.card .wide');
    check(await page.evaluate(`document.activeElement.dataset.spot`) === 'bed' && (await page.text('.over + .toast')) === '빨간 튤립은 광장 화단에서 다시 꺼낼 수 있습니다.', '거둔 꽃이 어디로 갔는지 모릅니다');
    await page.press('[data-spot="bed"]');
    check((await page.text('.hand')).includes('1'), '거둔 꽃이 화단에 없습니다');
    return page;
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`곧 있을 일은 아는 것만 말하고, 게시판에서 손님을 누르면 마을의 그 손님에게 간다 (폭 ${width})`, async () => {
    const day = (ago) => dayOf(Date.now(), ago);
    const met = { deer: { n: 1, day: day(1), last: 1, at: 'square', gift: true, left: true }, crab: { n: 2, day: day(0), last: 2, at: 'square', new: true } };
    const page = await openPage('demo/index.html', { width, language, still: true, before: seed({ visit: { lots: [], asks: 0, guests: 1 }, beds: [{ colour: 'red', day: day(1) }, null, null], guests: { here: [{ id: 'crab', at: 'square', since: Date.now() }], met, came: Date.now(), checked: Date.now() } }) });
    await page.press('[data-spot="board"]');
    const text = await page.text('.page');
    const [bell, tulip, blooms, calls] = language === 'ko' ? ['작은 종', '빨간 튤립', '내일 핍니다', '내놓으면 새 손님이 찾아옵니다'] : ['little bell', 'Red tulip', 'Blooms tomorrow', 'Put it out and a new guest will come'];
    check([bell, tulip, blooms, calls].every((one) => text.includes(one)), `게시판이 ${text}`);
    await page.noSideScroll('게시판');
    await page.shot(`week-soon-${width}`);
    await page.press('[data-go="deer"]');
    await page.press('.back');
    check(!(await page.text('.page')).includes(bell), '본 물건을 또 알립니다');
    await page.press('.told');
    check(await page.evaluate(`document.activeElement.dataset.guest`) === 'crab' && (await page.town()).guests.here[0].seen > 0, '게시판의 손님이 마을의 자리로 데려가지 않습니다');
    return page;
  });

  test('곧 있을 일이 없으면 내지 않는다', async () => {
    const page = await openPage('demo/index.html?bots=0', { width: 219, still: true, before: seed({}, { names: [] }) });
    await page.press('[data-spot="board"]');
    check(!(await page.text('.page')).includes('곧 있을 일'), '말할 것이 없는데 냅니다');
    return page;
  });
};
