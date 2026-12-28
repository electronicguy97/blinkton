// Finding a bot with the keyboard alone: the name, Enter to its window, and Enter once more to its chat.
import { check } from './browser.mjs';

export default (test, openPage) => {
  const focused = (page) => page.evaluate(`document.activeElement.dataset.bot ?? document.activeElement.type ?? document.activeElement.tagName`);
  const type = async (page, text) => { await page.evaluate(`document.querySelector('.tools input').select()`); await page.cdp('Input.insertText', { text }); };
  const enter = (page) => page.key('Enter', 13, '\r');
  const find = async (page) => { await page.evaluate(`document.querySelector('.find').focus()`); await enter(page); };

  for (const [width, language] of [[219, 'en'], [219, 'ko'], [350, 'en'], [350, 'ko']]) test(`찾기에서 Enter를 누르면 첫 창문으로 가고, 한 번 더 눌러야 대화가 열린다 (${language}, 폭 ${width})`, async () => {
    const page = await openPage('demo/index.html?bots=40', { width, height: 700, still: true, language });
    await find(page);
    check(await focused(page) === 'search', '자판으로 찾기를 열지 못합니다');
    await type(page, '봇 3');
    const lit = await page.evaluate(`[...document.querySelectorAll('.home:not(.is-dim)')].sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft).map((h) => h.dataset.bot).join()`);
    check(lit.split(',').length === 10, `밝은 창문이 ${lit}`);
    const { x, y } = await page.evaluate(`(() => { const b = document.querySelector('.tools input').getBoundingClientRect(); return { x: b.right - 14, y: b.top + b.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await page.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    check(await page.evaluate(`document.querySelector('.tools input').value`) === '봇 3', '칸 안에 브라우저의 X가 또 있습니다');
    await page.evaluate(`document.querySelector('.page').scrollTop = 0`);
    await enter(page);
    check(await focused(page) === lit.split(',')[0], `초점이 ${await focused(page)}, 밝은 첫 창문은 ${lit}`);
    check(await page.evaluate('window.opened === undefined'), '첫 Enter에 대화까지 열립니다');
    check(await page.evaluate(`(() => { const b = document.activeElement.getBoundingClientRect(); return b.top > document.querySelector('.tools').getBoundingClientRect().bottom && b.bottom < innerHeight; })()`), '찾은 창문이 화면에 보이지 않습니다');
    check((await page.evaluate(`document.activeElement.getAttribute('aria-label')`)).startsWith('봇 '), '창문을 읽는 이름이 없습니다');
    await page.noSideScroll('찾은 뒤');
    await page.shot(`find-enter-${language}-${width}`);
    // Enter that is held down is still the first press.
    await page.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat: true });
    check(await page.evaluate('window.opened === undefined'), '누르고 있으면 대화까지 열립니다');
    await enter(page);
    check(await page.evaluate('opened?.home') === `home-${lit.split(',')[0].slice(1) - 1}`, '한 번 더 눌러도 그 봇의 대화가 열리지 않습니다');
    return page;
  });

  test('한글을 짓는 중의 Enter, 맞는 봇이 없을 때와 이름을 적지 않았을 때의 Enter는 아무 일도 하지 않는다', async () => {
    const page = await openPage('demo/index.html?bots=8', { width: 219, still: true });
    await find(page);
    const stays = async (what) => check(await focused(page) === 'search' && await page.evaluate('window.opened === undefined'), `${what} 초점이 ${await focused(page)}`);
    await enter(page);
    await stays('적은 것이 없는데');
    await type(page, ' ');
    await enter(page);
    await stays('빈칸만 있는데');
    await type(page, '없는 이름');
    await enter(page);
    await stays('맞는 봇이 없는데');
    check(await page.evaluate(`!document.querySelector('.none').hidden && document.querySelector('.tools input').value`) === '없는 이름', '없다는 말이나 적은 글이 사라집니다');
    await type(page, '');
    await page.evaluate(`document.querySelector('.tools input').value = ''; window.composing = []; document.querySelector('.tools input').addEventListener('keydown', (event) => composing.push(event.isComposing))`);
    await page.cdp('Input.imeSetComposition', { text: '망치', selectionStart: 2, selectionEnd: 2 });
    await enter(page);
    check(await page.evaluate('composing.join()') === 'true', '한글을 짓는 중이 아닙니다');
    await stays('한글을 짓는 중인데');
    await page.cdp('Input.insertText', { text: '망치' }); // the last letter is done
    await enter(page);
    check(await focused(page) === 'r3', '다 지은 뒤에도 가지 않습니다');
    return page;
  });

  test('자판만으로 찾고, 다시 찾는 칸으로 돌아와 끝낼 수 있다', async () => {
    const page = await openPage('demo/index.html?bots=8', { width: 219, still: true });
    await find(page);
    await type(page, '까치');
    await enter(page);
    check(await focused(page) === 'r5', `초점이 ${await focused(page)}`);
    await page.evaluate(`document.querySelector('.tools input').focus()`);
    await type(page, '별이');
    await enter(page);
    check(await focused(page) === 'r2', '다시 찾지 못합니다');
    await page.evaluate(`fake.agent({ home: 'home-6', key: 'k', state: 'wait', since: 1, at: 1 })`);
    check(await focused(page) === 'r2', '다른 봇이 바뀌자 초점이 풀립니다');
    await page.evaluate(`document.querySelector('.tools input').focus()`);
    await page.key('Escape', 27);
    check(await page.evaluate(`!document.querySelector('.home.is-dim') && document.activeElement.className`) === 'find', 'Esc로 끝나지 않습니다');
    return page;
  });
};
