import { check } from './browser.mjs';
import { bulbs, layout } from '../panel/art/street.mjs';

const VILLAGE = (more) => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', JSON.stringify(${JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: 0, ...more })})); }`;
const join = (page, teams) => page.evaluate(`(() => { const v = JSON.parse(localStorage.getItem('village')); for (const [id, team] of Object.entries(${JSON.stringify(teams)})) v.residents.find((r) => r.id === id).team = team; localStorage.setItem('village', JSON.stringify(v)); })()`);

export default (test, openPage) => {
  test('어떤 팀과 폭이든 모든 봇이 집에 한 번씩 살고, 겹치거나 폭을 벗어나지 않는다', () => {
    let seed = 1;
    const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let i = 0; i < 3000; i += 1) {
      const width = 109 + random(180);
      let next = 0;
      const some = (n) => Array.from({ length: n }, () => `r${next++}`);
      const teams = Array.from({ length: random(6) }, (_, n) => ({ id: `t${n}`, members: some(2 + random(9)) }));
      const alone = some(random(12));
      const { homes, streets } = layout(teams, alone, width, random(500));
      check(homes.size === next, '집이 없는 봇이 있습니다');
      const boxes = streets.flatMap(({ houses }) => houses);
      check(boxes.every((a) => a.x >= 0 && a.x + a.w <= width), `폭 ${width}을 벗어난 집이 있습니다`);
      check(!boxes.some((a, n) => boxes.slice(n + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)), '집이 겹칩니다');
    }
  });

  for (const width of [219, 280, 350, 500]) test(`팀은 간판 있는 한 집에, 혼자인 봇은 그 뒤의 오두막에 산다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html?bots=9', { width, height: 1000, still: true });
    check(await page.evaluate(`!document.querySelector('.sign')`), '팀이 없는데 간판이 있습니다');
    const team = { r1: 'a', r5: 'a', r9: 'a', r2: 'b', r4: 'b' };
    await join(page, team);
    await page.go('demo/index.html?bots=9');
    const order = () => page.evaluate(`[...document.querySelectorAll('.streets > button.home, .streets > button.sign')].map((n) => n.dataset.bot ?? '|').join()`);
    const now = await order();
    check(now.includes('|,r1,r5,r9') && now.includes('|,r2,r4') && now.endsWith('r6,r7,r8') && now.split(',').length === 11, `골목의 차례가 ${now}`);
    check(await page.evaluate(`[...document.querySelectorAll('.sign')].every((s) => { const b = s.firstElementChild.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })`), '간판이 화면 밖으로 나갑니다');
    await page.evaluate(`for (const [i, state] of [[0, 'done'], [8, 'work'], [3, 'wait']]) fake.agent({ home: 'home-' + i, key: 'agent-' + i, state, since: 1, at: 1 })`);
    check(await order() === now, '일하는지에 따라 집의 차례가 바뀝니다');
    await page.noSideScroll('골목');
    await page.shot(`teams-${width}`);
    return page;
  });

  test('팀으로 자리를 옮겨도 보던 창문의 초점이 남고, 상태가 바뀔 때 거리와 줄은 다시 그리지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    const letters = (n) => page.evaluate(`fake.letters(Array.from({ length: ${n} }, (_, i) => ({ n: i + 1, id: 'm' + i, from: 'home-0', to: 'home-5', kind: 'ask', at: Date.now() - 60000 })))`);
    await page.evaluate(`document.querySelector('[data-bot="r6"]').focus()`);
    await letters(3);
    check(await page.evaluate(`document.querySelectorAll('.sign').length === 1 && document.activeElement.dataset.bot`) === 'r6', '팀이 생길 때 초점이 풀렸습니다');
    await page.evaluate(`window.old = [...document.querySelectorAll('.street canvas, .ropes')]; fake.agent({ home: 'home-5', key: 'agent-5', state: 'wait', since: 1, at: 1 })`);
    check(await page.evaluate(`old.length > 1 && old.every((c) => c.isConnected) && document.activeElement.dataset.bot`) === 'r6', '거리나 줄을 다시 그렸거나 초점이 풀렸습니다');
    return page;
  });

  test('같은 팀이 함께 끝낸 일의 쪽지를 치우면 처마에 전구가 켜지고, 갈라지면 꺼졌다가 다시 모이면 돌아온다', async () => {
    const page = await openPage('demo/index.html?bots=5', { width: 350, still: true, before: VILLAGE({}) });
    const street = () => page.evaluate(`document.querySelector('.street canvas').toDataURL()`);
    const seed = async (ties, teams) => {
      await page.evaluate(`(() => { const v = JSON.parse(localStorage.getItem('village')); v.ties = ${JSON.stringify(ties)}; for (const r of v.residents) r.team = ${JSON.stringify(teams)}[r.id]; localStorage.setItem('village', JSON.stringify(v)); })()`);
      await page.go('demo/index.html?bots=5');
      return street();
    };
    const team = { r1: 'a', r2: 'a', r3: 'a' };
    const none = await seed({}, team);
    const some = await seed({ 'r1 r2': 3 }, team);
    check(none !== some, '전구가 켜지지 않습니다');
    await page.shot('bulbs-350');
    check(await seed({ 'r1 r4': 3 }, team) === none, '다른 팀과 한 일로 전구가 켜집니다');
    await seed({ 'r1 r2': 3 }, { ...team, r2: 'none' });
    check(await page.evaluate(`JSON.stringify(JSON.parse(localStorage.getItem('village')).ties)`) === '{"r1 r2":3}', '갈라졌을 때 모은 것을 버렸습니다');
    check(await seed({ 'r1 r2': 3 }, team) === some, '다시 한 팀이 되어도 전구가 돌아오지 않습니다');
    const full = bulbs(3 * 32 + 4).all;
    check(await seed({ 'r1 r2': full }, team) === await seed({ 'r1 r2': full + 40 }, team), '처마가 찬 뒤에도 그림이 바뀝니다');
    await page.press('.sign');
    check((await page.text('.card')).includes(`전구 ${full + 40}개`), '카드에 켠 전구의 수가 없습니다');
    await page.key('Escape', 27);
    // and while it is open
    await seed({}, team);
    await page.evaluate(`fake.letters([{ n: 1, id: 'm1', from: 'home-0', to: 'home-1', kind: 'ask', at: Date.now() }]); fake.agent({ home: 'home-1', key: 'k', state: 'work', since: Date.now(), at: Date.now() }); fake.letters([{ n: 1, id: 'm1', from: 'home-0', to: 'home-1', kind: 'ask', at: Date.now() }, { n: 2, id: 'm2', from: 'home-1', to: 'home-0', kind: 'answer', at: Date.now(), of: 'm1' }]); fake.agent({ home: 'home-1', key: 'k', state: 'done', outcome: 'done', since: Date.now(), at: Date.now() })`);
    const before = await street();
    await page.press('[data-tab="notes"]');
    await page.press('.done .keep');
    await page.press('[data-tab="alley"]');
    check(await street() !== before, '쪽지를 치워도 전구가 켜지지 않습니다');
    return page;
  });
};
