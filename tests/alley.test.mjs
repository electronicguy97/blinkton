import { check } from './browser.mjs';
import { createVillage } from '../panel/village.mjs';

const windowOf = (name) => `[...document.querySelectorAll('.home')].find((h) => h.querySelector('.plate').textContent === '${name}')`;
const kinds = (page) => page.evaluate(`[...document.querySelectorAll('.home')].map((h) => h.className.split('is-')[1]).join()`);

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
      await page.noSideScroll('골목');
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
      await page.shot(`alley-${width}-${bots}`);
      return page;
    });
  }

  test('폭이 바뀌면 다시 그리고, Orca의 기록에 오류를 남기지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true, before: `window.wrong = []; addEventListener('error', (event) => wrong.push(event.message));` });
    for (const width of [219, 500, 280]) {
      const before = await page.evaluate(`document.querySelector('.street canvas').width`);
      await page.size(width);
      await page.until(`document.querySelector('.street canvas').width !== ${before}`, `폭 ${width}에 맞춰 다시 그리지 않습니다`);
    }
    check(await page.evaluate('wrong.join()') === '', `기록에 "${await page.evaluate('wrong.join()')}"이 남습니다`);
    return page;
  });

  test('바쁜 봇이 화면 아래에 있을 때만 알리고, 누르면 그 창문으로 간다', async () => {
    const page = await openPage('demo/index.html?bots=18', { width: 219, height: 767, still: true });
    const hidden = () => page.evaluate(`document.querySelector('.below').hidden`);
    check(await hidden(), '아래에 바쁜 봇이 없는데 알립니다');
    await page.evaluate(`fake.agent({ home: 'home-16', key: 'a', state: 'work', since: 1, at: 1 }); fake.agent({ home: 'home-17', key: 'b', state: 'wait', since: 1, at: 1 })`);
    check(await page.text('.below') === '아래에 바쁜 봇 2', `알림이 "${await page.text('.below')}"입니다`);
    await page.shot('below-219');
    await page.press('.below');
    await page.until(`document.querySelector('.below').hidden`, '내려간 뒤에도 알림이 남습니다');
    check(await page.evaluate('document.activeElement.dataset.bot') === 'r17', '바쁜 봇의 창문으로 가지 않습니다');
    return page;
  });

  test('봇이 없으면 빈집과 안내가 보이고, 첫 봇이 오면 사라진다', async () => {
    const page = await openPage('demo/index.html?bots=0', { width: 280 });
    check(await page.evaluate(`!document.querySelector('.home') && document.querySelector('.nobody canvas').width > 0 && !!document.querySelector('.hello')`), '빈집이나 안내가 없습니다');
    await page.noSideScroll('빈 골목');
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
    await page.until(`document.querySelector('.alley').clientWidth > 450`, '폭이 바뀌지 않습니다');
    check(await page.evaluate(`document.activeElement === ${windowOf('까치')}`), '폭이 바뀔 때 초점이 풀렸습니다');
    return page;
  });
};
