// What bots send each other, as rules and as pictures, with made-up letters.
import { check } from './browser.mjs';
import { createVillage } from '../panel/village.mjs';

const T = Date.UTC(2026, 0, 5, 9);
const SEC = 1000;
const MIN = 60 * SEC;
const three = (data) => {
  const village = createVillage(data);
  if (!data) for (const name of ['a', 'b', 'c']) village.place({ home: name, name });
  return village;
};
const ask = (n, from, to, at, kind = 'ask') => ({ n, id: `m${n}`, from, to, kind, at });
const answer = (n, from, to, at, of) => ({ n, id: `m${n}`, from, to, kind: 'answer', at, of: `m${of}` });
const say = (village, at) => village.talks(at).map(({ from, to, phase }) => `${from}>${to} ${phase}`).join();
const works = (village, home, since, outcome = 'done') => {
  village.agent({ home, key: home, state: 'work', since, at: since });
  village.agent({ home, key: home, state: 'done', since: since + MIN, at: since + MIN, outcome });
};

export default (test, openPage) => {
  test('맡긴 일은 건너가고, 기다리고, 답이 돌아오면 사라진다', () => {
    const village = three();
    const list = [ask(1, 'a', 'b', T)];
    village.letters(list);
    check(say(village, T + 5 * SEC) === 'r1>r2 send', `맡긴 직후가 ${say(village, T + 5 * SEC)}`);
    check(say(village, T + MIN) === 'r1>r2 wait', '답을 기다리는 줄이 없습니다');
    check(say(village, T + 4 * 60 * MIN) === '', '답이 오지 않은 줄이 끝없이 남습니다');
    list.push(answer(2, 'b', 'a', T + 2 * MIN, 1));
    village.letters(list);
    check(say(village, T + 2 * MIN + SEC) === 'r1>r2 reply', '답이 돌아오지 않습니다');
    check(say(village, T + 3 * MIN) === '', '답을 받은 뒤에도 줄이 남습니다');
  });

  test('넘긴 일은 기다리지 않고, 모르는 집이나 내보낸 봇의 줄은 없다', () => {
    const village = three();
    village.letters([ask(1, 'a', 'b', T, 'hand'), ask(2, 'a', 'x', T), ask(3, 'c', 'c', T), ask(4, 'a', 'c', T)]);
    check(say(village, T) === 'r1>r2 send,r1>r3 send' && say(village, T + MIN) === 'r1>r3 wait', `줄이 ${say(village, T)} / ${say(village, T + MIN)}`);
    village.away('r3', true);
    check(say(village, T + MIN) === '', '내보낸 봇에게 줄이 이어져 있습니다');
  });

  test('함께 끝낸 일은 그 쪽지를 치울 때 한 번만 두 집을 잇는다', () => {
    const village = three();
    const list = [ask(1, 'a', 'b', T - 9 * MIN), answer(2, 'b', 'a', T - 8 * MIN, 1)];
    village.letters(list); // before the alley was first opened
    works(village, 'b', T);
    village.clear('r2', village.notes('r2'));
    check(village.ties().length === 0, '깜빡동을 열기 전의 일로 이어졌습니다');
    list.push(ask(3, 'a', 'b', T + 2 * MIN), answer(4, 'b', 'a', T + 3 * MIN, 3));
    village.letters(list); // the answer is seen before the bot is done
    works(village, 'b', T + 2.5 * MIN);
    check(village.ties().length === 0, '치우기 전에 이어졌습니다');
    village.clear('r2', village.notes('r2'));
    works(village, 'c', T + 4 * MIN);
    list.push(ask(5, 'b', 'c', T + 4 * MIN), answer(6, 'c', 'b', T + 5 * MIN - 1, 5));
    village.letters(list); // the answer is seen after the bot was done
    village.letters(list);
    village.clear('r3', village.notes('r3'));
    check(JSON.stringify(village.ties()) === JSON.stringify([{ a: 'r1', b: 'r2', count: 1 }, { a: 'r2', b: 'r3', count: 1 }]), `이어진 집이 ${JSON.stringify(village.ties())}`);
    const again = three(JSON.parse(JSON.stringify(village.data)));
    again.letters(list);
    works(again, 'c', T + 9 * MIN);
    again.clear('r3', again.notes('r3'));
    check(again.ties()[1].count === 1, '다시 열었더니 옛 답을 또 셉니다');
  });

  test('실패한 일은 두 집을 잇지 않고, 읽는 동안 온 일은 다음에 잇는다', () => {
    const village = three();
    village.letters([]);
    const list = [answer(1, 'b', 'a', T, 0)];
    village.letters(list);
    works(village, 'b', T, 'failed');
    village.clear('r2', village.notes('r2'));
    check(village.ties().length === 0, '실패한 일로 이어졌습니다');
    works(village, 'b', T + 5 * MIN);
    const read = [...village.notes('r2')];
    list.push(answer(2, 'b', 'c', T + 7 * MIN, 0));
    village.letters(list);
    works(village, 'b', T + 8 * MIN);
    village.clear('r2', read);
    check(village.ties().map(({ a, b }) => a + b).join() === 'r1r2', '읽는 동안 온 일까지 치웠습니다');
    village.clear('r2', village.notes('r2'));
    check(village.ties().map(({ a, b }) => a + b).join() === 'r1r2,r2r3', '남은 쪽지가 누구와의 일인지 잊었습니다');
  });

  for (const width of [219, 350, 500]) test(`편지가 오가는 동안에도 봇의 얼굴과 두드림 표시는 가려지지 않는다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html', { width, still: true });
    const send = (list) => page.evaluate(`fake.letters(${list}.map(([n, from, to, kind, ago, of]) => ({ n, id: 'm' + n, from: 'home-' + from, to: 'home-' + to, kind, at: Date.now() - ago, of: 'm' + of })))`);
    check(await page.evaluate(`!document.querySelector('.letter')`), '오간 적 없는데 쪽지가 있습니다');
    await send(`[[1, 0, 1, 'ask', 60000], [2, 0, 4, 'ask', 0], [3, 3, 5, 'ask', 60000], [4, 5, 3, 'answer', 0, 3]]`);
    check(await page.evaluate(`[...document.querySelectorAll('.letter')].map((l) => l.className).join()`) === 'letter is-send,letter is-reply', '줄 위의 쪽지가 틀립니다');
    const label = (id) => page.evaluate(`document.querySelector('[data-bot="${id}"]').getAttribute('aria-label')`);
    check(await label('r1') === '대장, 일하는 중, 별이의 답변을 기다리는 중, 까치에게 부탁을 전하는 중', `맡긴 봇의 설명이 ${await label('r1')}`);
    check(await label('r4') === '도장이, 광장에서 쉬는 중, 훈장님에게서 답변을 받는 중' && await label('r2') === '별이, 일하는 중, 대장의 부탁을 처리하는 중', '받은 봇의 설명이 틀립니다');
    check(await page.evaluate(`document.querySelector('[data-bot="r1"]').title`) === '대장\n편지 주고받는 중: 별이, 까치', `맡긴 봇의 이름표가 ${await page.evaluate(`document.querySelector('[data-bot="r1"]').title`)}`);
    // Whatever is drawn over a window leaves the middle of it, where the face is, and the sign of who waits.
    const covered = await page.evaluate(`(() => { const box = (n) => n.getBoundingClientRect(); const over = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const things = [...document.querySelectorAll('.letter, .note:not([hidden]), .bird:not([hidden])')];
      return [...document.querySelectorAll('.pane')].filter((p) => { const b = box(p); const face = { left: b.left + b.width * 0.25, right: b.right - b.width * 0.25, top: b.top + b.height * 0.15, bottom: b.bottom - b.height * 0.3 }; return things.some((n) => over(box(n), face)); }).length
        + [...document.querySelectorAll('.knock')].filter((k) => k.getClientRects().length && [...document.querySelectorAll('.letter, .note')].some((n) => n.getClientRects().length && over(box(n), box(k)))).length; })()`);
    check(covered === 0, `얼굴이나 두드림 표시가 ${covered}곳에서 가려집니다`);
    const out = await page.evaluate(`[...document.querySelectorAll('.letter')].some((l) => { const b = l.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || !b.width; })`);
    check(!out, '쪽지가 화면 밖에 있습니다');
    await page.noSideScroll('골목');
    await page.shot(`letters-${width}`);
    await page.evaluate(`window.kept = document.querySelector('.letter'), fake.agent({ home: 'home-2', key: 'agent-2', state: 'work', since: 1, at: 1 })`);
    check(await page.evaluate('kept.isConnected'), '상태가 바뀔 뿐인데 쪽지를 다시 그립니다');
    await send('[]');
    check(await page.evaluate(`!document.querySelector('.letter') && !document.querySelector('.roads canvas')`), '끝난 뒤에도 줄이 남습니다');
    return page;
  });

  test('기다리는 줄에도 일을 맡은 쪽이 보이고, 다섯 글자 이름이 잘리지 않는다', async () => {
    const page = await openPage('demo/index.html?bots=2', { still: true });
    const rope = (from, to) => page.evaluate(`(async () => { fake.letters([{ n: 1, id: 'm1', from: 'home-${from}', to: 'home-${to}', kind: 'ask', at: Date.now() - 60000 }]); await 0; await 0; return document.querySelector('.roads canvas').toDataURL(); })()`);
    check(await rope(0, 1) !== await rope(1, 0), '누가 맡겼는지 줄에서 알 수 없습니다');
    await page.evaluate(`fake.place({ home: 'home-0', name: '우체통지기' })`);
    check(await page.evaluate(`(() => { const p = document.querySelector('[data-bot="r1"] .plate'); return p.scrollWidth <= p.clientWidth && p.parentNode.title.startsWith('우체통지기'); })()`), '다섯 글자 이름이 잘립니다');
    return page;
  });

  test('쪽지는 줄을 따라 한 번만 움직인다', async () => {
    const page = await openPage('demo/index.html?bots=3', { width: 350 });
    await page.evaluate(`fake.letters([{ n: 1, id: 'm1', from: 'home-0', to: 'home-2', kind: 'ask', at: Date.now() }])`);
    check(await page.evaluate(`(() => { const [move] = document.querySelector('.letter').getAnimations(); return move && move.effect.getTiming().iterations === 1; })()`), '쪽지가 움직이지 않거나 되풀이합니다');
    return page;
  });

  test('편지는 두 집 사이의 길로 강아지가 한 번 나르고, 셋을 넘으면 길돌만 켜지며, 편지 탭에서 그 길을 찾아갈 수 있다', async () => {
    const page = await openPage('demo/index.html?bots=12', { width: 219, height: 700 });
    const send = (list) => page.evaluate(`fake.letters(${JSON.stringify(list)}.map(([n, from, to, kind, ago, of]) => ({ n, id: 'm' + n, from: 'home-' + from, to: 'home-' + to, kind, at: Date.now() - ago, of: 'm' + of })))`);
    await send([[1, 0, 11, 'ask', 0]]);
    const dog = () => page.evaluate(`(() => { const d = document.querySelector('.letter'); return [d.classList.contains('is-walking'), d.getAnimations().length, d.querySelector('canvas').width]; })()`);
    check((await dog()).join() === 'true,1,40', `강아지가 ${await dog()}`);
    await page.evaluate(`document.querySelector('.letter').getAnimations()[0].finish(); new Promise((done) => setTimeout(done, 50))`);
    check((await dog()).join() === 'false,0,20', '다 온 뒤에도 걷습니다');
    const near = await page.evaluate(`(() => { const [d, w] = ['.letter', '[data-bot="r12"]'].map((one) => document.querySelector(one).getBoundingClientRect()); return Math.abs(d.left + d.width / 2 - w.left - w.width / 2) < 40 && d.top > w.top; })()`);
    check(near, '받는 집 앞에 있지 않습니다');
    await send([[1, 0, 11, 'ask', 0], [2, 1, 10, 'ask', 0], [3, 2, 9, 'ask', 0], [4, 3, 8, 'ask', 0], [5, 4, 7, 'ask', 60000]]);
    check(await page.evaluate(`[document.querySelectorAll('.letter').length, document.querySelectorAll('.roads canvas').length].join()`) === '3,5', '강아지나 길돌의 수가 틀립니다');
    await page.press('[data-tab="mail"]');
    await page.press('.talk .line');
    const shown = await page.evaluate(`(() => { const road = document.querySelector('.is-shown'); const b = document.activeElement.getBoundingClientRect(); return [document.querySelectorAll('.is-shown').length, !!road, document.activeElement.dataset.bot, b.top > 0 && b.bottom < innerHeight].join(); })()`);
    check(shown === '1,true,r5,true', `찾아간 길이 ${shown}`);
    await page.shot('road-219');
    return page;
  });
};
