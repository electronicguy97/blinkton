import { check } from './browser.mjs';
import { createVillage } from '../panel/village.mjs';
import { pickAmong } from '../panel/art/pick.mjs';
import { cardOf, lookOn } from '../panel/card.mjs';

const saved = (page) => page.evaluate(`localStorage.getItem('village')`);
const lookOf = async (page, name) => JSON.parse(await saved(page)).residents.find((r) => r.name === name)?.look;

export default (test, openPage) => {
  test('내보낸 봇은 새 일이 있어도 저절로 돌아오지 않는다', () => {
    const village = createVillage();
    village.place({ home: 'a', name: '요리봇' });
    village.away('r1', true);
    check(village.bots().length === 0 && village.people()[0].away, '내보낸 봇이 골목에 있습니다');
    village.agent({ home: 'a', key: '1', state: 'wait', since: 2, at: 2 });
    check(village.bots().length === 0, '내보낸 봇이 저절로 돌아옵니다');
  });

  const lookOfBot = async (page, id) => {
    await page.press('[data-tab="setup"]');
    await page.press(`[data-person="${id}"]`);
    await page.press('.portrait + .wide');
  };
  for (const width of [219, 280, 350]) test(`직접 고른 모습이 창문에 나오고 다시 열어도 남는다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html', { width, still: true });
    await lookOfBot(page, 'r1');
    check(await page.text('.page h1') === '대장', '모습 바꾸기가 열리지 않습니다');
    await page.noSideScroll('모습 바꾸기');
    check(await page.evaluate(`[...document.querySelectorAll('.value')].every((v) => v.textContent)`), '빈 부품 이름이 있습니다');
    await page.shot(`look-${width}`);
    const before = await lookOf(page, '대장');
    const portrait = await page.evaluate(`document.querySelector('.portrait canvas').toDataURL()`);
    const turn = (n) => page.press(`.part:nth-of-type(${n}) .turn:last-child`);
    await turn(3);
    await turn(4);
    check(await page.evaluate(`document.querySelector('.portrait canvas').toDataURL()`) !== portrait, '골라도 그림이 바뀌지 않습니다');
    await page.press('.back');
    check(JSON.stringify(await lookOf(page, '대장')) === JSON.stringify(before), '돌아가기만 눌렀는데 모습이 바뀌었습니다');
    check(await page.evaluate('document.activeElement.textContent') === '모습 바꾸기', '돌아온 뒤 초점이 누른 곳에 있지 않습니다');
    await page.press('.portrait + .wide');
    await turn(3);
    await page.press('.stuck .keep');
    const after = await lookOf(page, '대장');
    check(after.colour !== before.colour && after.head === before.head, '고른 색이 저장되지 않습니다');
    await page.go('demo/index.html');
    check(JSON.stringify(await lookOf(page, '대장')) === JSON.stringify(after), '다시 열면 모습이 달라집니다');
    return page;
  });

  test('다시 뽑기는 하는 일을 두고 모습만 바꾼다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    await lookOfBot(page, 'r1');
    await page.press('.part:nth-of-type(8) .turn:last-child');
    const role = await page.text('.part:nth-of-type(8) .value');
    const seen = new Set();
    for (let i = 0; i < 4; i += 1) {
      await page.press('.stuck button:first-child');
      seen.add(await page.evaluate(`document.querySelector('.portrait canvas').toDataURL()`));
      check(await page.text('.part:nth-of-type(8) .value') === role, '다시 뽑기가 하는 일을 바꿉니다');
    }
    check(seen.size === 4, '다시 뽑아도 같은 모습입니다');
    return page;
  });

  test('모습 카드는 같은 모습을 되살리고, 모르는 값이 하나라도 있으면 받지 않는다', () => {
    for (let i = 0; i < 300; i += 1) {
      const { mood, salt, ...look } = pickAmong(`봇 ${i}`, ['요리', '코드', '팀을 총괄합니다'][i % 3], []);
      const back = lookOn(cardOf(look));
      check(Object.keys(look).every((part) => back[part] === look[part]), `카드에서 달라진 모습: ${cardOf(look)}`);
    }
    const card = cardOf(pickAmong('봇', '', []));
    const parts = card.split(/[:.]/).slice(1);
    parts.forEach((_, i) => {
      const wrong = (value) => `${card.split(':')[0]}:${parts.map((part, n) => (n === i ? value : part)).join('.')}`;
      for (const value of ['', 'nothing', 'constructor', '__proto__', '<b>', '1e9999']) check(lookOn(wrong(value)) === null, `${i}번째 칸에 ${value}를 받습니다`);
    });
    for (const text of ['', card.slice(3), `${card}.1`, card.slice(0, -12), 'blinkton1:']) check(lookOn(text) === null, `카드가 아닌 "${text}"를 받습니다`);
    check(lookOn(` ${card.slice(0, 30)}\n${card.slice(30)} `) !== null, '줄이 나뉜 카드를 받지 않습니다');
  });

  test('모습 카드의 글을 붙여 넣으면 그 모습이 되고, 틀린 글은 아무것도 바꾸지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    await lookOfBot(page, 'r2');
    const card = await page.evaluate(`document.querySelector('textarea').value`);
    await page.press('.back');
    await lookOfBot(page, 'r1');
    const wear = async (text) => {
      await page.evaluate(`document.querySelector('textarea').select()`);
      await page.cdp('Input.insertText', { text });
      await page.press('textarea + .foot button:last-child');
    };
    const before = JSON.stringify(await lookOf(page, '대장'));
    await wear(card.replace('.', '.no'));
    check(await page.text('.toast') === '모습 카드가 아닙니다.' && JSON.stringify(await lookOf(page, '대장')) === before, '틀린 카드를 받았습니다');
    await wear(card);
    const [a, b] = [await lookOf(page, '대장'), await lookOf(page, '별이')];
    check(Object.keys(a).every((part) => a[part] === b[part]), '카드의 모습이 되지 않습니다');
    await page.press('textarea + .foot button:first-child');
    check(await page.evaluate(`(() => { const c = document.querySelector('textarea'); return c.selectionStart === 0 && c.selectionEnd === c.value.length; })()`), '복사할 글이 선택되지 않습니다');
    return page;
  });

  test('카드로 모습을 바꾼 뒤 더 고친 것은 저장을 누르지 않으면 남지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    await lookOfBot(page, 'r1');
    await page.press('textarea + .foot button:last-child');
    const worn = JSON.stringify(await lookOf(page, '대장'));
    await page.press('.part .turn:last-child');
    await page.press('.back');
    await page.evaluate(`fake.agent({ home: 'home-1', key: 'agent-1', state: 'wait', since: Date.now(), at: Date.now() })`);
    await page.until(`JSON.parse(localStorage.getItem('village')).days`, '저장하지 않습니다');
    check(JSON.stringify(await lookOf(page, '대장')) === worn, '취소한 모습이 저장됩니다');
    return page;
  });

  test('내보낸 봇은 골목에서 사라지고 들이면 같은 모습으로 돌아온다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    const look = JSON.stringify(await lookOf(page, '대장'));
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    await page.press('[data-door]');
    check(await page.evaluate('document.activeElement.textContent') === '들이기', '내보낸 뒤 초점이 풀립니다');
    await page.press('.back');
    check(await page.evaluate(`[...document.querySelectorAll('.face')].at(-1).className`) === 'face is-away', '내보낸 봇이 목록 끝에 없습니다');
    await page.press('[data-tab="alley"]');
    check(await page.evaluate(`!document.querySelector('[data-bot="r1"]')`), '내보낸 봇이 골목에 있습니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    await page.press('[data-door]');
    await page.press('[data-tab="alley"]');
    check(await page.evaluate(`!!document.querySelector('[data-bot="r1"]')`) && JSON.stringify(await lookOf(page, '대장')) === look, '들인 봇의 모습이 달라졌습니다');
    return page;
  });

  test('별명은 문패에만 쓰고 비우면 Orca 이름으로 돌아가며, 적는 동안 상태가 바뀌어도 글과 초점이 남는다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    const type = async (text) => {
      await page.evaluate(`document.querySelector('.rename input').select()`);
      if (text) await page.cdp('Input.insertText', { text }); else await page.key('Delete', 46);
    };
    await type('반장');
    await page.evaluate(`fake.agent({ home: 'home-0', key: 'agent-0', state: 'wait', since: 1, at: 1 }); fake.place({ home: 'new', name: '새봇' }); fake.letters([[1, 0], [2, 1], [3, 0]].map(([n, from]) => ({ n, id: 'm' + n, from: 'home-' + from, to: 'home-' + (1 - from), kind: 'ask', at: Date.now() })))`);
    check(await page.evaluate(`document.activeElement.value`) === '반장', '상태가 바뀌자 적던 글이나 초점이 사라졌습니다');
    await page.key('Enter', 13, '\r');
    check(await page.text('.page h1') === '반장' && await page.evaluate(`document.body.textContent.includes('Orca 이름: 대장')`), '별명이 붙지 않거나 Orca 이름이 보이지 않습니다');
    await page.press('[data-tab="alley"]');
    check(await page.text('[data-bot="r1"] .plate') === '반장', '문패가 별명이 아닙니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    await type('');
    await page.press('.rename button');
    check(await page.text('.page h1') === '대장', '비워도 Orca 이름으로 돌아가지 않습니다');
    return page;
  });
};
