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

  for (const width of [219, 350, 500]) test(`줄과 쪽지가 그려지고 상대의 얼굴이 보인다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html', { width, still: true });
    const send = (list) => page.evaluate(`fake.letters(${list}.map(([n, from, to, kind, ago, of]) => ({ n, id: 'm' + n, from: 'home-' + from, to: 'home-' + to, kind, at: Date.now() - ago, of: 'm' + of })))`);
    check(await page.evaluate(`!document.querySelector('.letter') && [...document.querySelectorAll('.badge')].every((b) => b.hidden)`), '오간 적 없는데 쪽지가 있습니다');
    await send(`[[1, 0, 1, 'ask', 60000], [2, 0, 4, 'ask', 0], [3, 3, 5, 'ask', 60000], [4, 5, 3, 'answer', 0, 3]]`);
    check(await page.evaluate(`[...document.querySelectorAll('.letter')].map((l) => l.className).join()`) === 'letter is-send,letter is-reply', '줄 위의 쪽지가 틀립니다');
    const label = (id) => page.evaluate(`document.querySelector('[data-bot="${id}"]').getAttribute('aria-label')`);
    check(await label('r1') === '대장, 일하는 중, 별이의 답을 기다리는 중, 까치에게 맡기는 중', `맡긴 봇의 설명이 ${await label('r1')}`);
    check(await label('r4') === '도장이, 쉬는 중, 훈장님의 답이 오는 중' && await label('r2') === '별이, 일하는 중, 대장의 일을 맡고 있음', '받은 봇의 설명이 틀립니다');
    check(await page.text('[data-bot="r1"] .badge') === '2' && await page.evaluate(`document.querySelectorAll('.badge:not([hidden]) canvas').length`) === 4, '상대의 얼굴이나 수가 없습니다');
    check(await page.evaluate(`[...document.querySelectorAll('.badge:not([hidden])')].every((b) => { const [x, w] = [b.getBoundingClientRect(), b.parentNode.getBoundingClientRect()]; return x.left >= w.left - 1 && x.right <= w.right; })`), '얼굴 표시가 옆 창문에 걸칩니다');
    const out = await page.evaluate(`[...document.querySelectorAll('.letter')].some((l) => { const b = l.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || !b.width; })`);
    check(!out, '쪽지가 화면 밖에 있습니다');
    await page.noSideScroll('골목');
    await page.shot(`letters-${width}`);
    await page.evaluate(`window.kept = document.querySelector('.letter'), fake.agent({ home: 'home-2', key: 'agent-2', state: 'work', since: 1, at: 1 })`);
    check(await page.evaluate('kept.isConnected'), '상태가 바뀔 뿐인데 쪽지를 다시 그립니다');
    await send('[]');
    check(await page.evaluate(`!document.querySelector('.letter') && document.querySelector('.ropes').tagName === 'SPAN' && [...document.querySelectorAll('.badge')].every((b) => b.hidden)`), '끝난 뒤에도 줄이 남습니다');
    return page;
  });

  test('기다리는 줄에도 일을 맡은 쪽이 보이고, 다섯 글자 이름이 잘리지 않는다', async () => {
    const page = await openPage('demo/index.html?bots=2', { still: true });
    const rope = (from, to) => page.evaluate(`fake.letters([{ n: 1, id: 'm1', from: 'home-${from}', to: 'home-${to}', kind: 'ask', at: Date.now() - 60000 }]), Promise.resolve().then(() => { const c = document.querySelector('.ropes'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { sum += (i >> 2) % c.width; n += 1; } return sum / n; })`);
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
};
