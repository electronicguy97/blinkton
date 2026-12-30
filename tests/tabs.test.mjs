// The tabs and what is on them that is not about notes, looks, teams or letters.
import { check } from './browser.mjs';
import { dayOf } from '../panel/rules.mjs';

const MIN = 60000;
const work = (i, ago, state = 'work') => `fake.agent({ home: 'home-${i}', key: 'agent-${i}', pane: 'pane-${i}', state: '${state}', since: Date.now() - ${ago * MIN}, at: Date.now() });`;
const dims = (page) => page.evaluate(`[...document.querySelectorAll('.home.is-dim')].map((h) => h.dataset.bot).join()`);
const seeded = (more) => ({ before: `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', JSON.stringify(${JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: 0, ...more })})); }` });

export default (test, openPage) => {
  test('탭은 늘 위에 있고 아래만 움직이며, 고른 탭을 다시 누르면 그 탭의 처음으로 간다', async () => {
    const page = await openPage('demo/index.html?bots=18', { width: 219, height: 500, still: true });
    const now = () => page.evaluate(`[document.querySelector('[aria-current="page"]').dataset.tab, document.querySelector('.page').scrollTop, scrollY, document.querySelector('.tabs').getBoundingClientRect().top].join()`);
    check(await now() === 'village,0,0,0', `처음이 ${await now()}`);
    await page.evaluate(`document.querySelector('.page').scrollTop = 400`);
    check(await now() === 'village,400,0,0', '탭까지 함께 움직입니다');
    await page.press('[data-tab="village"]');
    check(await now() === 'village,0,0,0', '고른 탭을 눌러도 처음으로 가지 않습니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r12"]');
    await page.press('[data-look]');
    await page.press('.back');
    check(await page.text('.page h1') === '봇 12', '앞 화면으로 돌아가지 않습니다');
    await page.press('.back');
    check(await page.evaluate('document.activeElement.dataset.person') === 'r12' && Number((await now()).split(',')[1]) > 0, '돌아온 뒤 보던 자리와 초점이 아닙니다');
    await page.press('[data-person="r12"]');
    await page.press('[data-tab="setup"]');
    check(await page.evaluate(`!document.querySelector('.back')`), '탭을 다시 눌러도 연 화면이 남습니다');
    return page;
  });

  test('일이 없을 때 쪽지, 편지, 꾸미기, 게시판에도 안내가 있다', async () => {
    const page = await openPage('demo/index.html?bots=0', { width: 219, still: true });
    for (const [tab, words] of [['notes', '확인할 쪽지가 없습니다'], ['mail', '아직 편지가 없습니다'], ['setup', '아직 봇이 없습니다']]) {
      await page.press(`[data-tab="${tab}"]`);
      check((await page.text('.page')).includes(words), `${tab}에 "${words}"가 없습니다`);
      await page.noSideScroll(tab);
      await page.shot(`none-${tab}`);
    }
    await page.press('[data-tab="village"]');
    await page.press('[data-spot="board"]');
    check((await page.text('.next')) === '꽃밭쪽지 3장 남음' && (await page.text('.news')).includes('첫 신문은 내일'), `게시판이 ${await page.text('.page')}`);
    await page.press('.back');
    check(await page.evaluate('document.activeElement.dataset.spot') === 'board', '게시판에서 돌아오지 않습니다');
    await page.press('[data-spot="box"]');
    check(await page.evaluate(`document.querySelector('[aria-current="page"]').dataset.tab`) === 'mail', '우체통이 편지로 가지 않습니다');
    return page;
  });

  test('별명과 Orca 이름으로 봇을 찾고, 일하는 봇만 볼 수 있으며, 가장 오래 기다린 봇의 대화는 맨 위에서 한 번에 열리고, 집은 움직이지 않는다', async () => {
    const page = await openPage('demo/index.html?bots=18', { width: 219, height: 500, still: true });
    await page.evaluate(`fake.place({ home: 'home-16', name: 'Needle' })`);
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r18"]');
    await page.evaluate(`document.querySelector('.rename input').select()`);
    await page.cdp('Input.insertText', { text: '바늘' });
    await page.key('Enter', 13, '\r');
    await page.press('[data-tab="village"]');
    const places = () => page.evaluate(`[...document.querySelectorAll('.home')].map((h) => h.style.top + h.style.left).join()`);
    const before = await places();
    const type = async (text) => { await page.evaluate(`document.querySelector('.tools input').select()`); await page.cdp('Input.insertText', { text }); };
    await page.press('.find');
    check(await page.evaluate('document.activeElement.type') === 'search', '적을 칸에 초점이 없습니다');
    const lit = () => page.evaluate(`[...document.querySelectorAll('.home:not(.is-dim)')].map((h) => h.dataset.bot).join()`);
    await type('needle');
    check(await lit() === 'r17', `Orca 이름으로 찾은 봇이 ${await lit()}`);
    check(await page.evaluate(`(() => { const b = document.querySelector('[data-bot="r17"]').getBoundingClientRect(); return b.top > 60 && b.bottom < innerHeight; })()`), '찾은 창문이 보이지 않습니다');
    await page.shot('find-219');
    await page.evaluate(work(3, 1));
    check(await page.evaluate('document.activeElement.value') === 'needle', '상태가 바뀌자 적던 글이 사라졌습니다');
    await type('바늘');
    check(await lit() === 'r18', '별명으로 찾지 못합니다');
    await type('봇 18');
    check(await lit() === 'r18', '별명이 있으면 Orca 이름으로 찾지 못합니다');
    await type('없는 이름');
    check(await lit() === '' && await page.evaluate(`!document.querySelector('.none').hidden`), '없다고 알리지 않습니다');
    await page.key('Escape', 27);
    check(await dims(page) === '' && await page.evaluate('document.activeElement.className') === 'find', 'Esc로 끝나지 않습니다');
    await page.evaluate(work(7, 12, 'wait'));
    check(await page.text('.urgent') === '! 봇 812분째', `맨 위에 ${await page.text('.urgent')}`);
    await page.evaluate(`document.querySelector('.page').scrollTop = 900`);
    check(await page.evaluate(`(() => { const u = document.querySelector('.urgent'); const b = u.getBoundingClientRect(); return document.elementFromPoint(b.left + 9, b.top + 9).closest('.urgent') === u; })()`), '내려가면 급한 봇이 보이지 않습니다');
    await page.press('.urgent');
    check(await page.evaluate('opened.home') === 'home-7', '급한 봇의 대화가 열리지 않습니다');
    await page.press('[data-filter="work"]');
    check(await lit() === 'r1,r2,r4,r5', '일하는 봇만 남지 않습니다');
    await page.press('[data-filter="work"]');
    check(await dims(page) === '' && await places() === before, '끄지 못하거나 집이 움직였습니다');
    return page;
  });

  test('봇이 여섯까지면 찾기 줄이 없다', async () => {
    const page = await openPage('demo/index.html');
    check(await page.evaluate(`!document.querySelector('.find') && !!document.querySelector('.urgent')`), '봇이 적은데 찾기 줄이 있습니다');
    await page.evaluate(`fake.place({ home: 'x', name: 'x' })`);
    check(await page.evaluate(`!!document.querySelector('.find')`), '일곱째 봇이 와도 찾기 줄이 없습니다');
    return page;
  });

  test('찻잔은 불이 켜진 지 30분부터 나오고, 오래될수록 식으며, 얼마나 켜져 있는지만 말한다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    await page.evaluate([[0, 29], [1, 30], [3, 60], [4, 125]].map(([i, ago]) => work(i, ago)).join('') + work(2, 300, 'wait'));
    const cups = await page.evaluate(`[...document.querySelectorAll('.cup')].map((c) => c.hidden ? null : c.querySelector('canvas').toDataURL())`);
    check(cups.map((cup) => (cup ? 1 : 0)).join('') === '010110' && new Set(cups).size === 4, `찻잔이 ${cups.map(Boolean)}`);
    await page.press('.home[data-bot="r5"] + .cup');
    check(await page.text('.toast') === '불이 켜진 지 2시간 5분', `찻잔이 "${await page.text('.toast')}"라고 합니다`);
    await page.shot('cups');
    return page;
  });

  test('저절로 옮겨진 봇의 소식은 한 번에 하나씩 나오고, 확인하면 다시 나오지 않는다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true });
    const ask = (pairs, at) => pairs.flatMap(([a, b, n]) => Array.from({ length: n }, () => `['home-${a}','home-${b}',${at}]`)).join();
    const say = (list) => page.evaluate(`fake.letters([${list}].map(([from, to, ago], i) => ({ n: i + 1, id: 'm' + i, from, to, kind: 'ask', at: Date.now() - ago })))`);
    await say(ask([[0, 1, 5]], 9e5));
    check(await page.evaluate(`!document.querySelector('.notice')`), '팀이 처음 생겼는데 소식이 나옵니다');
    await say(`${ask([[0, 1, 5]], 9e5)},${ask([[0, 2, 4]], 8e5)}`);
    await say(`${ask([[0, 1, 5]], 9e5)},${ask([[0, 2, 4], [1, 3, 3]], 8e5)}`);
    check(await page.text('.notice p') === '도장이, 대장 팀에 합류했습니다.별이 · 3회 주고받음', `소식이 "${await page.text('.notice p')}"`);
    await page.noSideScroll('소식');
    await page.press('.notice button');
    check((await page.text('.notice p')).startsWith('망치, 대장 팀에 합류했습니다.'), '다음 소식이 나오지 않습니다');
    await page.press('.notice button');
    await page.town();
    await page.go('demo/index.html');
    check(await page.evaluate(`!document.querySelector('.notice')`), '확인한 소식이 다시 나옵니다');
    return page;
  });

  test('신문은 첫날에는 없고, 다음 날 어제의 수로 한 장이 나오며, 0인 문장은 없다', async () => {
    const today = await openPage('demo/index.html', { still: true });
    await today.press('[data-spot="board"]');
    check(await today.evaluate(`document.querySelector('.news').disabled`) && (await today.text('.news')).includes('첫 신문은 내일'), '첫날부터 신문을 열 수 있습니다');
    await today.close();
    const day = dayOf(Date.now(), 1);
    const page = await openPage('demo/index.html', { width: 219, still: true, ...seeded({ cleared: 22, paper: { to: dayOf(Date.now(), 3) }, days: { [day]: { cleared: 7, built: ['pond'], asks: { 'r1 r2': 14, 'r1 r3': 2 }, works: { r1: { done: 3 }, r2: { failed: 1 } } } } }) });
    await page.press('[data-spot="board"]');
    check((await page.text('.news')).includes('새 신문이 도착했습니다'), '새 신문을 알리지 않습니다');
    await page.press('.news');
    const lines = await page.evaluate(`[...document.querySelectorAll('.gazette > :not(.print)')].map((n) => n.textContent)`);
    const [, month, date] = day.split('-').map(Number);
    check(lines[0] === '깜빡동 신문' && lines[1].startsWith(`${month}월 ${date}일 `), `날짜가 ${lines[1]}`);
    check(lines.slice(2).join('|') === '연못이 생겼습니다|쪽지 7장을 치워 연못이 새로 생겼습니다.|가장 자주 소통한 사이는 대장 · 별이 (14회)입니다.|봇 2명이 일을 마쳤습니다.', `신문이 ${lines.slice(2).join('|')}`);
    await page.noSideScroll('신문');
    await page.shot('paper-219');
    await page.press('.back');
    check(!(await page.text('.news')).includes('새 신문') && await page.evaluate(`!document.querySelector('.news').disabled`), '읽은 신문이 다시 새것이거나 열 수 없습니다');
    return page;
  });

  test('하늘은 지금 시각을 따르거나 30분에 하루를 돌고, 고른 것이 남는다', async () => {
    const page = await openPage('demo/index.html', { still: true, before: `{ const Real = Date; window.shift = Number(sessionStorage.shift ?? 0); window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + shift])); } static now() { return Real.now() + shift; } }; }` });
    await page.press('[data-tab="setup"]');
    await page.press('[data-choice="fast"]');
    const seen = [];
    for (const minute of [0, 14, 15, 19, 20, 29]) seen.push(await page.evaluate(`(async () => { shift = 0; shift = ${minute} * 60000 + 1000 - Date.now() % 1800000; fake.lost(${minute % 2 === 0}); fake.lost(${minute % 2 !== 0}); await new Promise((done) => setTimeout(done)); return document.querySelector('.panel').dataset.hour; })()`));
    check(seen.join() === 'day,day,dusk,dusk,night,night', `하늘이 ${seen}`);
    await page.go('demo/index.html');
    await page.press('[data-tab="setup"]');
    check(await page.evaluate(`document.querySelector('[data-choice="fast"]').getAttribute('aria-pressed')`) === 'true', '고른 하늘이 남지 않습니다');
    await page.press('[data-choice="now"]');
    check(await page.evaluate(`(() => { const h = new Date().getHours(); return document.querySelector('.panel').dataset.hour === (h >= 7 && h < 17 ? 'day' : h >= 5 && h < 19 ? 'dusk' : 'night'); })()`), '지금 시각의 하늘이 아닙니다');
    return page;
  });

  test('편지 탭은 지금 오가는 것을 오래된 순서로, 자주 주고받는 사이를 많은 순서로 보여 준다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true });
    await page.press('[data-tab="mail"]');
    await page.evaluate(`fake.letters([[0, 1, 'ask', 3], [0, 1, 'ask', 2], [2, 3, 'ask', 38], [4, 5, 'ask', 0]].map(([a, b, kind, ago], i) => ({ n: i + 1, id: 'm' + i, from: 'home-' + a, to: 'home-' + b, kind, at: Date.now() - ago * 60000 })))`);
    const talks = await page.evaluate(`[...document.querySelectorAll('.talk')].map((n) => [...n.children].slice(0, 2).map((one) => one.textContent).join('').replace(/[▶◀]/, ' ')).join('|')`);
    check(talks === '망치 도장이답변을 기다리는 중38분째›|대장 별이답변을 기다리는 중3분째›|까치 훈장님부탁을 전하는 중›', `오가는 편지가 ${talks}`);
    check((await page.text('.often li')).startsWith('대장 · 별이같은 집2') && (await page.text('.page')).includes('제목과 내용은 저장하거나 보여 주지 않습니다'), '자주 주고받는 사이나 안내가 틀립니다');
    await page.press('.talk .end');
    check(await page.evaluate('opened.home') === 'home-2', '얼굴을 눌러도 대화가 열리지 않습니다');
    await page.noSideScroll('편지');
    return page;
  });
};
