// What 0.3.2 took off the pages, and what it put first.
import { check } from './browser.mjs';
import { dayOf } from '../panel/rules.mjs';
import { WORDS } from '../panel/words.mjs';

const seeded = (more) => ({ before: `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: 24, ...more }))}); }` });
const openBot = async (page, id) => { await page.press('[data-tab="setup"]'); await page.press(`[data-person="${id}"]`); };

export default (test, openPage) => {
  const T = Date.now();
  for (const [what, day, shows] of [['끝난 날만', { works: { r1: { done: 1 } } }, [0]], ['실패한 날만', { works: { r1: { stopped: 1 } } }, [1]], ['기다린 날만', { knocked: ['r1'] }, [2]], ['결과 모름만', { works: { r1: { unknown: 1 } } }, []]]) test(`14일의 색은 있는 것만 설명한다: ${what}`, async () => {
    const page = await openPage('demo/index.html?bots=2', { width: 219, still: true, ...seeded({ days: { [dayOf(T, 3)]: day } }) });
    await openBot(page, 'r1');
    check(await page.evaluate(`[...document.querySelectorAll('.key span')].map((one) => one.textContent).join()`) === shows.map((i) => WORDS.ko.daysKey[i]).join(), '있는 색과 설명이 다릅니다');
    return page;
  });

  for (const [language, width] of [['en', 219], ['ko', 219], ['en', 350], ['ko', 350]]) test(`봇 화면의 차례: 대화 열기가 먼저, 드문 일은 맨 아래, 내보내면 들이기만 (${language}, 폭 ${width})`, async () => {
    const t = WORDS[language];
    const page = await openPage('demo/index.html', { width, height: 767, still: true, language });
    await openBot(page, 'r2');
    const ends = await page.evaluate(`[...document.querySelectorAll('.portrait ~ *')].map((one) => one.textContent)`);
    check(ends[0] === t.openChat && ends[1] === t.seeWindow + t.changeLook && ends.slice(-3).join('|') === [t.remake, t.moveOut, t.outSub].join('|'), ends.join(' / '));
    const colours = await page.evaluate(`['.keep', '.pair2 button', '.rare'].map((one) => getComputedStyle(document.querySelector('.portrait ~ ' + one + ', .portrait ~ * ' + one)).backgroundColor)`);
    check(new Set(colours).size === 3, `주된 버튼이 다른 것과 같은 색입니다: ${colours}`);
    check(await page.evaluate(`[...document.querySelectorAll('.portrait ~ * button, .portrait ~ button')].every((one) => one.closest('.week') || one.getBoundingClientRect().height >= 32)`), '누르기에 낮은 버튼이 있습니다');
    await page.noSideScroll('봇 화면');
    await page.shot(`bot-${language}-${width}`);
    await page.press('[data-door]');
    await openBot(page, 'r2');
    const away = await page.evaluate(`[...document.querySelectorAll('.portrait ~ *')].map((one) => one.textContent)`);
    check(away[1] === t.changeLook && away.slice(-2).join('|') === [t.gone, t.moveIn].join('|') && !away.includes(t.outSub), away.join(' / '));
    await page.shot(`bot-away-${language}-${width}`);
    return page;
  });

  for (const [language, width] of [['en', 219], ['ko', 219], ['en', 350], ['ko', 350]]) test(`편지의 한 줄은 보이는 글을 이름에도 담고, 한 번 주고받은 사이는 자주라고 하지 않는다 (${language}, 폭 ${width})`, async () => {
    const t = WORDS[language];
    const page = await openPage('demo/index.html', { width, height: 767, still: true, language });
    await page.press('[data-tab="mail"]');
    await page.evaluate(`fake.letters([[0, 1, 'ask', 15], [2, 3, 'ask', 4], [2, 3, 'answer', 3], [4, 5, 'ask', 0]].map(([a, b, kind, ago], i) => ({ n: i + 1, id: 'm' + i, from: 'home-' + a, to: 'home-' + b, kind, at: Date.now() - ago * 60000 })))`);
    const lines = await page.evaluate(`[...document.querySelectorAll('.talk .line')].map((one) => [one.getAttribute('aria-label'), [...one.children].slice(0, -1).map((part) => part.textContent), one.getBoundingClientRect().height])`);
    check(lines.length >= 2 && lines.every(([name, parts, height]) => parts.every((part) => name.includes(part)) && name.endsWith(t.onRoad) && height >= 32), JSON.stringify(lines));
    check(lines.some(([name]) => name === [t.phase.wait, t.since(15), t.onRoad].join(', ')), lines.map(([name]) => name).join(' / '));
    check(await page.evaluate(`!document.querySelector('.often')`), '한 번 부탁한 사이가 자주 주고받는 사이에 있습니다');
    await page.evaluate(`fake.letters([{ n: 9, id: 'm9', from: 'home-0', to: 'home-1', kind: 'ask', at: Date.now() }])`);
    await page.until(`document.querySelectorAll('.often li').length === 1`, '두 번 부탁한 사이가 없습니다');
    await page.noSideScroll('편지');
    await page.shot(`mail-${language}-${width}`);
    return page;
  });
};
