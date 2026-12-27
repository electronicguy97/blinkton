import { check } from './browser.mjs';
import { PLACE_H, PLACE_W, village as plot, way } from '../panel/art/road.mjs';
import { pickAmong } from '../panel/art/pick.mjs';
import { dayOf, plan } from '../panel/rules.mjs';
import { createVillage } from '../panel/village.mjs';

const createVillageLook = () => pickAmong('대장', '', []);

const windowOf = (name) => `[...document.querySelectorAll('.home')].find((h) => h.querySelector('.plate').textContent === '${name}')`;
const kinds = (page) => page.evaluate(`[...document.querySelectorAll('.home')].map((h) => h.classList[1].slice(3)).join()`);

export default (test, openPage) => {
  test('한 집에 에이전트가 여럿이면 기다림, 일함, 쉼 순서로 합친다', () => {
    const village = createVillage();
    const status = () => village.bots()[0].status;
    village.agent({ home: 'a', key: '1', state: 'work', since: 1, at: 1 });
    check(status() === 'work', '일하는데 불이 꺼져 있습니다');
    village.agent({ home: 'a', key: '2', state: 'wait', since: 1, at: 1 });
    check(status() === 'wait' && village.bots().length === 1, '하나가 기다리는데 두드리지 않습니다');
    village.agent({ home: 'a', key: '2', state: 'done', since: 2, at: 2 });
    check(status() === 'work', '남은 하나가 일하는데 불이 꺼졌습니다');
    village.roster('a', []);
    check(status() === 'rest', '끝난 대화의 불이 남아 있습니다');
  });

  test('이름을 알면 같은 집의 이름표가 바뀌고 집이 늘지 않는다', () => {
    const village = createVillage();
    village.agent({ home: 'a', key: '1', state: 'work', since: 1, at: 1 });
    check(village.bots()[0].name === 'New bot', '모르는 이름이 표시되지 않습니다');
    village.place({ home: 'a', name: '대장' });
    check(village.bots().length === 1 && village.bots()[0].name === '대장', '이름표가 바뀌지 않습니다');
    const look = JSON.stringify(village.bots()[0].look);
    village.place({ home: 'a', name: '대장' });
    check(JSON.stringify(village.bots()[0].look) === look, '같은 이름인데 모습이 바뀝니다');
  });

  for (const width of [219, 280, 350, 500]) for (const bots of [1, 6, 24]) {
    test(`폭 ${width}에서 봇 ${bots}명이 모두 보이고 옆으로 밀리지 않는다`, async () => {
      const page = await openPage(`demo/index.html?bots=${bots}`, { width, still: true });
      await page.noSideScroll('마을');
      const wrong = await page.evaluate(`(() => {
        const homes = [...document.querySelectorAll('.home')];
        if (homes.length !== ${bots}) return '창문이 ' + homes.length + '개입니다';
        const wide = document.documentElement.clientWidth;
        const boxes = homes.map((h) => h.getBoundingClientRect());
        if (boxes.some((b) => b.left < 0 || b.right > wide)) return '창문이 옆으로 잘립니다';
        if (boxes.some((a, i) => boxes.some((b, j) => i < j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))) return '창문이 겹칩니다';
      })()`);
      check(!wrong, wrong);
      await page.evaluate(`['work', 'done'].forEach((state) => fake.agent({ home: 'home-0', key: 'a', state, outcome: 'done', since: Date.now(), at: Date.now() })); fake.agent({ home: 'home-0', key: 'b', state: 'wait', since: Date.now(), at: Date.now() })`);
      const bar = await page.evaluate(`[...document.querySelectorAll('.tabs button, .tools button')].map((b) => b.getBoundingClientRect()).filter((b) => b.width).every((b) => b.left >= 0 && b.right <= innerWidth)`);
      check(bar, '위의 버튼이 화면 밖으로 나갑니다');
      await page.shot(`village-${width}-${bots}`);
      return page;
    });
  }

  test('폭이 바뀌면 다시 그리고, Orca의 기록에 오류를 남기지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true, before: `window.wrong = []; addEventListener('error', (event) => wrong.push(event.message));` });
    for (const width of [219, 500, 280]) {
      const before = await page.evaluate(`document.querySelector('.is-street > :last-child').width`);
      await page.size(width);
      await page.until(`document.querySelector('.is-street > :last-child').width !== ${before}`, `폭 ${width}에 맞춰 다시 그리지 않습니다`);
    }
    check(await page.evaluate('wrong.join()') === '', `기록에 "${await page.evaluate('wrong.join()')}"이 남습니다`);
    return page;
  });

  test('바쁜 봇이 화면 아래에 있을 때만 알리고, 누르면 그 창문으로 간다', async () => {
    const page = await openPage('demo/index.html?bots=18', { width: 219, height: 767, still: true });
    const hidden = () => page.evaluate(`document.querySelector('.below').hidden`);
    check(await hidden(), '아래에 바쁜 봇이 없는데 알립니다');
    await page.evaluate(`fake.agent({ home: 'home-16', key: 'a', state: 'work', since: 1, at: 1 }); fake.agent({ home: 'home-17', key: 'b', state: 'wait', since: 1, at: 1 })`);
    check(await page.text('.below') === '아래에 기다리는 봇 1', `알림이 "${await page.text('.below')}"입니다`);
    await page.shot('below-219');
    await page.press('.below');
    await page.until(`document.querySelector('.below').hidden`, '내려간 뒤에도 알림이 남습니다');
    check(await page.evaluate('document.activeElement.dataset.bot') === 'r18', '기다리는 봇의 창문으로 가지 않습니다');
    await page.evaluate(`document.querySelector('.page').scrollTop = 0; fake.agent({ home: 'home-17', key: 'b', state: 'work', since: 1, at: 1 })`);
    await page.until(`document.querySelector('.below').textContent === '아래에 바쁜 봇 2'`, '일하는 봇을 세지 않습니다');
    return page;
  });

  test('봇이 없으면 빈집과 안내가 보이고, 첫 봇이 오면 사라진다', async () => {
    const page = await openPage('demo/index.html?bots=0', { width: 280 });
    check(await page.evaluate(`!document.querySelector('.home') && !!document.querySelector('.is-empty canvas') && !!document.querySelector('.hello')`), '빈집이나 안내가 없습니다');
    await page.noSideScroll('빈 마을');
    await page.shot('empty-280');
    await page.evaluate(`fake.place({ home: 'a', name: '첫 봇' })`);
    check(await page.evaluate(`!!${windowOf('첫 봇')} && !document.querySelector('.hello')`), '첫 봇의 창문이 생기지 않습니다');
    return page;
  });

  test('상태가 바뀐 창문만 다시 그리고 나머지는 그대로 둔다', async () => {
    const page = await openPage();
    check(await kinds(page) === 'work,work,wait,rest,work,rest', '처음 상태가 다릅니다');
    check(await page.text('.count:not([hidden])') === '1', '기다리는 봇의 수가 틀립니다');
    await page.evaluate(`window.old = [...document.querySelectorAll('canvas')]; ${windowOf('대장')}.focus()`);
    await page.evaluate(`fake.agent({ home: 'home-3', key: 'agent-3', state: 'work', since: Date.now(), at: Date.now() })`);
    check(await kinds(page) === 'work,work,wait,work,work,rest', '상태가 바뀌지 않습니다');
    const kept = await page.evaluate(`(() => { const now = [...document.querySelectorAll('canvas')]; return [now.length, now.filter((c) => !old.includes(c)).length, !!now.find((c) => !old.includes(c)).closest('.home')]; })()`);
    check(kept[0] > 8 && kept[1] === 1 && kept[2], `그림 ${kept[0]}개 중 ${kept[1]}개를 다시 그렸습니다`);
    check(await page.evaluate(`document.activeElement === ${windowOf('대장')}`), '초점이 풀렸습니다');
    await page.evaluate(`fake.agent({ home: 'home-3', key: 'agent-3', state: 'work', since: Date.now(), at: Date.now() })`);
    check(await page.evaluate(`[...document.querySelectorAll('canvas')].filter((c) => !old.includes(c)).length`) === 1, '바뀐 것이 없는데 다시 그립니다');
    return page;
  });

  test('봇이 늘고 줄어도 보던 창문의 초점이 남는다', async () => {
    const page = await openPage();
    await page.evaluate(`${windowOf('까치')}.focus()`);
    await page.evaluate(`fake.place({ home: 'new', name: '새봇' })`);
    check(await page.evaluate(`!!${windowOf('새봇')} && document.activeElement === ${windowOf('까치')}`), '봇이 늘 때 초점이 풀렸습니다');
    await page.evaluate(`fake.gone('home-0')`);
    check(await page.evaluate(`!${windowOf('대장')} && document.querySelectorAll('.home').length === 6 && document.activeElement === ${windowOf('까치')}`), '봇이 줄 때 초점이 풀렸습니다');
    await page.size(500);
    await page.until(`document.querySelector('.village').clientWidth > 450`, '폭이 바뀌지 않습니다');
    check(await page.evaluate(`document.activeElement === ${windowOf('까치')}`), '폭이 바뀔 때 초점이 풀렸습니다');
    return page;
  });

  const seeded = (more) => ({ before: `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', JSON.stringify(${JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: 0, ...more })})); }` });
  const outside = (page) => page.evaluate(`[...document.querySelectorAll('.villager')].map((v) => v.dataset.out).sort().join()`);

  test('쉬는 봇은 밖에 나와 있고, 창문에 간 곳이 적히며, 일을 받으면 돌아오고, 밤에는 집에서 잔다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, ...seeded({ cleared: 24 }) });
    check(await outside(page) === 'r4,r6', `밖에 ${await outside(page)}`);
    check(await page.text('[data-bot="r4"] .at') === '연못' && (await page.evaluate(`document.querySelector('[data-bot="r4"]').getAttribute('aria-label')`)) === '도장이, 쉬는 중, 있는 곳: 연못', '어디 갔는지 말하지 않습니다');
    check(await page.evaluate(`[...document.querySelectorAll('.villager')].every((v) => v.tabIndex === -1 && v.getAttribute('aria-hidden') === 'true')`), '같은 봇이 초점을 두 번 받습니다');
    await page.press('[data-out="r4"]');
    check(await page.evaluate('opened.home') === 'home-3', '나와 있는 봇을 눌러도 대화가 열리지 않습니다');
    await page.press('[data-place="pond"]');
    check(await page.text('.card') === '연못도장이›단골: 누구나›놓은 것: 아직 없습니다›닫기', `장소 카드가 ${await page.text('.card')}`);
    await page.evaluate(`fake.agent({ home: 'home-3', key: 'k', state: 'work', since: Date.now(), at: Date.now() })`);
    check(await outside(page) === 'r6' && await page.evaluate(`document.querySelector('[data-bot="r4"]').classList.contains('is-work') && document.querySelector('[data-bot="r4"] .at').hidden`), '일을 받았는데 밖에 있습니다');
    check(await page.text('.card') === '연못지금 쉬는 봇이 없습니다.단골: 누구나›놓은 것: 아직 없습니다›닫기', '떠난 뒤에도 카드에 남습니다');
    // The note stays on its sill for half an hour with the bot at home, and putting it away lets it go.
    await page.evaluate(`fake.agent({ home: 'home-3', key: 'k', state: 'done', outcome: 'done', since: Date.now(), at: Date.now() })`);
    check(await outside(page) === 'r6', '막 끝난 봇이 쪽지를 두고 나갑니다');
    await page.press('.card .wide');
    await page.press('[data-open="r4"]');
    await page.press('[data-note="r4"] .keep');
    await page.press('[data-tab="village"]');
    check(await outside(page) === 'r4,r6', '쪽지를 치워도 나가지 않습니다');
    await page.close();
    const night = await openPage('demo/index.html', { width: 219, still: true, hour: 23, ...seeded({ cleared: 24 }) });
    check(await outside(night) === '', '밤에 밖에 있습니다');
    return night;
  });

  test('눈앞에서 나갈 때만 길을 걸어 나가고, 다시 열었을 때와 움직임을 줄이는 설정에서는 이미 앉아 있다', async () => {
    const leaves = `fake.agent({ home: 'home-1', key: 'agent-1', pane: 'p', state: 'done', outcome: 'superseded', since: Date.now(), at: Date.now() }); new Promise((done) => setTimeout(done, 30))`;
    const walks = (page) => page.evaluate(`[...document.querySelectorAll('.villager')].map((v) => v.dataset.out + (v.classList.contains('is-walking') ? ' walks' : '')).sort().join()`);
    for (const still of [false, true]) {
      const page = await openPage('demo/index.html', { width: 219, still, ...seeded({ cleared: 24 }) });
      check(await walks(page) === 'r4,r6', `열자마자 ${await walks(page)}`);
      await page.evaluate(leaves);
      check(await walks(page) === (still ? 'r2,r4,r6' : 'r2 walks,r4,r6'), `나갈 때 ${await walks(page)}`);
      if (!still) {
        const from = await page.evaluate(`(() => { const [v, w] = ['[data-out="r2"]', '[data-bot="r2"]'].map((one) => document.querySelector(one).getBoundingClientRect()); return Math.abs(v.left - w.left) + Math.abs(v.bottom - w.bottom); })()`);
        check(from < 90, `창문에서 ${from}px 떨어진 곳에서 나옵니다`);
        await page.evaluate(`document.querySelector('[data-out="r2"]').getAnimations()[0].finish(); new Promise((done) => setTimeout(done, 30))`);
        check(await walks(page) === 'r2,r4,r6', '다 온 뒤에도 걷습니다');
        await page.press('[data-tab="notes"]');
        await page.evaluate(`fake.agent({ home: 'home-0', key: 'agent-0', state: 'done', outcome: 'superseded', since: Date.now(), at: Date.now() })`);
        await page.press('[data-tab="village"]');
        check(await walks(page) === 'r1,r2,r4,r6', '보지 않는 동안 나간 봇이 걸어 나옵니다');
      }
      await page.close();
    }
  });

  test('상태를 다 묻기 전에는 아무도 밖에 없다', async () => {
    const page = await openPage('tests/statuses.html', { still: true, before: `localStorage.setItem('village', JSON.stringify({ version: 1, next: 2, seen: {}, cleared: 9, residents: [{ id: 'r1', home: 'h', name: '대장', look: null, notes: [] }] }));
      window.orca = { on() {}, storage: { get: async (key) => JSON.parse(localStorage.getItem(key)), set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)), delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) },
      host: { call: () => new Promise((done) => { window.answer = () => done({ agents: [] }); }) } };`.replace('look: null', `look: ${JSON.stringify(createVillageLook())}`) });
    await page.until('!!window.answer', '묻지 않습니다');
    check(await outside(page) === '', '무엇을 하는지 모르는 봇이 나와 있습니다');
    await page.evaluate('answer()');
    await page.until(`document.querySelectorAll('.villager').length === 1`, '쉬는 봇이 나오지 않습니다');
    return page;
  });

  test('자리가 새로 생겨도 보던 창문은 그 자리에 있고, 키보드는 길을 따라 내려간다', async () => {
    const page = await openPage('demo/index.html?bots=20', { width: 219, height: 600, still: true, before: `${seeded({ cleared: 8, shown: 7, day: dayOf(Date.now()), opened: dayOf(Date.now()) }).before}
      { const Real = Date; window.shift = 0; window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + shift])); } static now() { return Real.now() + shift; } }; window.minutes = []; window.setInterval = (job) => minutes.push(job); }` });
    const top = () => page.evaluate(`document.querySelector('[data-bot="r14"]').getBoundingClientRect().top`);
    await page.evaluate(`document.querySelector('[data-bot="r14"]').scrollIntoView({ block: 'center' }); document.querySelector('[data-bot="r14"]').focus({ preventScroll: true })`);
    check(await page.text('[data-place="tree"]') === '곧', '다 된 자리가 천막으로 기다리지 않습니다');
    const before = await top();
    const height = await page.evaluate(`document.querySelector('.land').offsetHeight`);
    await page.evaluate(`shift = 86400000; minutes.forEach((job) => job())`); // a new day
    await page.evaluate('new Promise((done) => setTimeout(done, 50))');
    check(await page.evaluate(`document.querySelector('.land').offsetHeight`) > height && Math.abs(await top() - before) <= 1, `창문이 ${before}에서 ${await top()}로 움직입니다`);
    check(await page.evaluate('document.activeElement.dataset.bot') === 'r14', '초점이 풀렸습니다');
    const order = await page.evaluate(`[...document.querySelectorAll('.land > button:not(.villager):not([hidden])')].map((b) => b.getBoundingClientRect()).every((b, i, all) => !i || b.bottom > all[i - 1].top)`);
    check(order, '초점이 위로 거슬러 올라갑니다');
    return page;
  });

  test('어떤 폭, 팀, 자리 수에서도 집과 자리가 겹치거나 화면을 벗어나지 않고, 길은 모두 이어진다', () => {
    let seed = 7;
    const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let i = 0; i < 3000; i += 1) {
      const width = 109 + random(180);
      let next = 0;
      const some = (n) => Array.from({ length: n }, () => `r${next++}`);
      const teams = Array.from({ length: random(6) }, (_, n) => ({ id: `t${n}`, members: some(2 + random(9)) }));
      const alone = some(random(12));
      const lots = plan(random(130)).filter(({ full, next: isNext }) => full || isNext);
      const land = plot(teams, alone, width, lots);
      const boxes = land.rows.flatMap((row) => [...(row.houses ?? []), ...(row.lots ?? []).map((_, n) => ({ x: row.at[n], y: row.y, w: PLACE_W, h: PLACE_H }))]);
      check(land.homes.size === next && land.rows.flatMap((row) => row.lots ?? []).length === lots.length, '집이나 자리가 빠졌습니다');
      check(boxes.every((a) => a.x >= 0 && a.x + a.w <= width && a.y >= 0 && a.y + a.h <= land.height), `폭 ${width}을 벗어납니다`);
      check(!boxes.some((a, n) => boxes.slice(n + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)), '겹칩니다');
      if (next > 1) for (const points of [way(land, 'r0', `r${next - 1}`, 2)]) check(points.every(([x], n) => x >= 0 && x < width && (!n || x === points[n - 1][0] || points[n][1] === points[n - 1][1])), '길이 끊기거나 화면을 벗어납니다');
    }
  });

  test('가려진 사이에 일어난 일은 같은 크기로 다시 보일 때 바로 그려지고, 새 날은 볼 때 시작된다', async () => {
    const page = await openPage('demo/index.html', { still: true, before: `${seeded({ cleared: 20, shown: 3, day: '2020-01-01', opened: '2020-01-01' }).before} window.minutes = []; window.setInterval = (job) => minutes.push(job);` });
    const lots = () => page.evaluate(`document.querySelectorAll('.place').length`);
    check(await lots() === 3, `처음 본 날 자리가 ${await lots()}곳`);
    await page.evaluate(`document.querySelector('main').style.display = 'none'; new Promise((done) => setTimeout(done, 60))`);
    await page.evaluate(`{ const Real = Date; window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + 86400000])); } static now() { return Real.now() + 86400000; } }; } minutes.forEach((job) => job()); fake.agent({ home: 'home-5', key: 'k', state: 'work', since: 1, at: 1 })`);
    check((await page.town()).shown === 13, '보지 않는 동안 자리가 열립니다');
    await page.evaluate(`document.querySelector('main').style.display = ''; new Promise((done) => setTimeout(done, 100))`);
    check(await page.evaluate(`document.querySelector('[data-bot="r6"]').classList.contains('is-work')`), '다시 보일 때 그리지 않습니다');
    return page;
  });
};
