// Two languages: the same words in both, nothing on the screen that is not from the words, and nothing lost by a change.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from './browser.mjs';
import { LANGUAGES, WORDS } from '../panel/words.mjs';

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
const isWords = (value) => typeof value === 'object';
const flat = (words, before = '') => Object.entries(words).flatMap(([key, value]) => (isWords(value) ? flat(value, `${before}${key}.`) : [[before + key, value]]));
// A sentence with something in every gap.
const say = (value) => (typeof value === 'function' ? [1, 2, 12].map((n) => value(value.length && /^\(?date\)? =>.*date\./.test(String(value)) ? new Date(2026, n - 1, 5) : n, 'X')) : [value]);

// Everything a person can see or hear on the page, with the names of bots left out.
const SEEN = `(() => {
  const names = new Set([...document.querySelectorAll('.home')].map((h) => h.title));
  const all = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('script, style')) all.push(walk.currentNode.data);
  for (const node of document.querySelectorAll('*')) for (const name of ['aria-label', 'title', 'placeholder', 'alt']) if (node.hasAttribute(name)) all.push(node.getAttribute(name));
  return [...new Set(all.map((text) => text.trim()).filter((text) => text && !names.has(text)))];
})()`;

export default (test, openPage) => {
  test('두 언어에 같은 글이 있고, 빈 글이나 다른 언어가 섞인 글이 없다', () => {
    const [en, ko] = [flat(WORDS.en), flat(WORDS.ko)];
    const only = (a, b) => a.map(([key]) => key).filter((key) => !b.some(([other]) => other === key));
    check(!only(en, ko).length && !only(ko, en).length, `한쪽에만 있는 글: ${[...only(en, ko), ...only(ko, en)]}`);
    for (const [language, words] of [['en', en], ['ko', ko]]) for (const [key, value] of words) {
      check(typeof value === typeof Object.fromEntries(language === 'en' ? ko : en)[key], `${key}가 한쪽에서만 문장입니다`);
      for (const text of say(value)) {
        check(typeof text === 'string' && text.trim() && !/undefined|NaN|\[object/.test(text), `${language}.${key}가 "${text}"입니다`);
        check(language === 'ko' ? HANGUL.test(text) || !text.replace(/X|\d|\s|\//g, '') : !HANGUL.test(text), `${language}.${key}에 다른 언어가 있습니다: ${text}`);
      }
    }
  });

  test('화면의 글은 words.mjs에만 있다', () => {
    const roots = ['../panel', '../worker'].map((folder) => fileURLToPath(new URL(folder, import.meta.url)));
    for (const root of roots) for (const file of readdirSync(root, { recursive: true }).filter((name) => /\.(mjs|html|css|json)$/.test(name))) {
      if (/words\.mjs$|pick\.mjs$/.test(file)) continue; // pick.mjs looks for words in guides
      const code = readFileSync(path.join(root, file), 'utf8').split('\n');
      check(!code.some((line) => HANGUL.test(line)), `${file}에 한국어가 박혀 있습니다: ${code.find((line) => HANGUL.test(line))?.trim()}`);
    }
  });

  // One language is replaced by marked words, so a text without the mark did not come from there.
  test('어느 화면에도 words.mjs를 거치지 않은 글이 없다', async () => {
    const page = await openPage('demo/index.html?bots=7', { still: true, language: 'en' });
    await page.evaluate(`import('../panel/words.mjs').then(({ WORDS }) => { const mark = (words) => { for (const [key, value] of Object.entries(words)) { if (typeof value === 'object') mark(value); else words[key] = typeof value === 'function' ? (...a) => '«' + value(...a) + '»' : '«' + value + '»'; } }; mark(WORDS.ko); })`);
    await page.evaluate(`fake.agent({ home: 'nameless', key: 'n', state: 'work', since: 1, at: 1 });
      for (const [i, outcome] of [[0, 'done'], [0, 'done'], [0, 'failed'], [0, null], [0, 'stopped'], [0, 'done'], [0, 'failed'], [0, 'stopped'], [1, 'failed'], [2, 'stopped']]) for (const state of ['work', 'done']) fake.agent({ home: 'home-' + i, key: 'k' + i, state, outcome, since: Date.now(), at: Date.now() });
      fake.agent({ home: 'home-3', key: 'w', state: 'wait', since: 1, at: 1 }); fake.agent({ home: 'home-6', key: 'z', state: 'work', since: 1, at: 1 });
      fake.letters([[1, 0, 1, 'ask', 60000], [2, 2, 3, 'ask', 0], [3, 4, 5, 'ask', 9], [4, 5, 4, 'answer', 0, 3]].map(([n, a, b, kind, ago, of]) => ({ n, id: 'm' + n, from: 'home-' + a, to: 'home-' + b, kind, at: Date.now() - ago, of: 'm' + of })))`);
    await page.evaluate(`fake.letters(Array.from({ length: 30 }, (_, i) => ({ n: i + 1, id: 'm' + i, from: 'home-' + (i % 3), to: 'home-' + ((i + 1) % 3), kind: 'ask', at: Date.now() - (i % 2) * 6e5 })))`);
    await page.size(219, 300);
    await page.press('[data-tab="setup"]');
    await page.press('.speech [lang="ko"]');
    const bare = async (where) => {
      const texts = (await page.evaluate(SEEN)).filter((text) => !text.includes('«') && !Object.values(LANGUAGES).includes(text) && text !== Object.values(LANGUAGES).join(' / ') && !/^[\d:~ ◀▶›✕]+$/.test(text) && !/^blinkton1:|^\(demo\)/.test(text) && !text.replace(/^! /, '').split(' · ').every((name) => ['대장', '별이', '망치', '도장이', '까치', '훈장님', '봇 7'].includes(name)));
      check(!texts.length, `${where}에 박힌 글: ${texts.join(' | ')}`);
    };
    const tab = async (id) => { await page.press(`[data-tab="${id}"]`); await bare(id); };
    for (const id of ['village', 'notes', 'mail', 'setup']) await tab(id);
    await tab('village');
    await page.press('.sign');
    await bare('간판 카드');
    await page.press('.card .foot button');
    await bare('팀 이름 바꾸기');
    await tab('village');
    await page.press('.find');
    await page.cdp('Input.insertText', { text: 'zzz' });
    await bare('찾기');
    await page.evaluate(`fake.lost(true)`);
    await bare('알림');
    await tab('setup');
    await page.press('[data-person="r2"]');
    await bare('봇 화면');
    await page.press('[data-door]');
    await bare('내보낸 봇');
    await page.press('[data-look]');
    await page.evaluate(`document.querySelector('textarea').value = 'x'`);
    await page.press('textarea + .foot button:last-child');
    await bare('모습 바꾸기');
    return page;
  });

  test('처음에는 영어로 나오고, 언어를 바꿔도 쪽지와 동네와 모습이 그대로이며, 다시 열어도 그 언어다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, language: null });
    const says = () => page.text('[data-tab="setup"]');
    check(await says() === 'Setup' && await page.evaluate('document.documentElement.lang') === 'en', '처음에 영어가 아닙니다');
    await page.evaluate(`for (const state of ['work', 'done']) fake.agent({ home: 'home-0', key: 'k', state, outcome: 'done', since: Date.now(), at: Date.now() })`);
    const saved = async () => JSON.stringify(await page.town());
    const before = await saved();
    check(!HANGUL.test(before.replace(/"name":"[^"]*"/g, '')), '저장 자료에 화면의 글이 있습니다');
    await page.noSideScroll('처음 연 골목');
    await page.shot('first-219');
    for (const id of ['notes', 'mail', 'setup']) {
      await page.press(`[data-tab="${id}"]`);
      check(await page.evaluate(`document.querySelectorAll('.speech[aria-label^="English"]').length`) === 1, `${id}에서 언어를 고를 수 없거나 띠가 둘입니다`);
    }
    await page.press('[data-tab="notes"]');
    await page.press('.speech [lang="ko"]');
    check(await says() === '설정' && await saved() === before, '바꾸었는데 한국어가 아니거나 저장 자료가 바뀌었습니다');
    check(await page.evaluate(`!document.querySelector('.speech') && document.querySelector('.page').contains(document.activeElement)`), '고른 뒤에도 띠가 남거나 초점이 사라집니다');
    await page.go('demo/index.html');
    check(await says() === '설정', '다시 열면 고른 언어가 아닙니다');
    check(!await page.evaluate(`!!document.querySelector('.speech')`), '고른 뒤에도 띠가 다시 나옵니다');
    await page.press('[data-tab="setup"]');
    await page.press('.speech [lang="en"]');
    check(await page.text('.page .title') === 'Language' && await page.evaluate(`document.activeElement.lang + document.activeElement.getAttribute('aria-pressed')`) === 'entrue', '바꾼 뒤 그 화면이나 초점이 그대로 있지 않습니다');
    return page;
  });

  test('영어 화면과 영어 설명에 한국어 소리를 옮긴 이름이 없다', () => {
    const names = /kkamppak|kkd|ggam|dong\b/i;
    for (const [key, value] of flat(WORDS.en)) for (const text of say(value)) check(!names.test(text), `en.${key}: ${text}`);
    const root = fileURLToPath(new URL('..', import.meta.url));
    const { id, name, description, contributes } = JSON.parse(readFileSync(path.join(root, 'orca-plugin.json'), 'utf8'));
    check(!names.test([name, description, contributes.panels[0].title].join()) && name === 'Blinkton', `이름이 ${name}입니다`);
    check(id === 'blinkton', 'id가 바뀌면 저장한 동네를 잃습니다');
  });

  test('쓰지 않는 글이 없다', () => {
    const root = fileURLToPath(new URL('../panel', import.meta.url));
    const code = readdirSync(root, { recursive: true }).filter((name) => name.endsWith('.mjs') && name !== 'words.mjs').map((name) => readFileSync(path.join(root, name), 'utf8')).join('\n');
    const unused = Object.keys(WORDS.en).filter((key) => !new RegExp(`\\bt\\.${key}\\b|'${key}'`).test(code));
    check(!unused.length, `쓰지 않는 글: ${unused}`);
  });

  for (const language of ['en', 'ko']) for (const width of [219, 350]) test(`누가 지은 이름이든 그대로 쓰고 화면이 밀리지 않는다 (${language}, 폭 ${width})`, async () => {
    const names = ['Boss', '見張り番', 'The Very Patient Quarterly Report Keeper', 'Rusty 🤖🔧', 'Ænima Łódź', 'مساعد', '𝔉𝔯𝔞𝔨', 'Supercalifragilisticexpialidocious', '🦊', '<b>x</b>'];
    const page = await openPage('demo/index.html?bots=0', { width, height: 767, still: true, language });
    await page.evaluate(`${JSON.stringify(names)}.forEach((name, i) => { fake.place({ home: 'home-' + i, name, bot: true }); for (const state of ['work', 'done']) fake.agent({ home: 'home-' + i, key: 'k' + i, state, outcome: 'done', since: Date.now(), at: Date.now() }); });
      fake.agent({ home: 'home-2', key: 'w', state: 'wait', since: 1, at: 1 }); fake.agent({ home: 'home-7', key: 'w', state: 'wait', since: 1, at: 1 });
      fake.letters([2, 3, 7, 8].flatMap((a, q) => [0, 1, 2].map((i) => ({ n: q * 3 + i + 1, id: 'm' + q + i, from: 'home-' + a, to: 'home-' + ((q % 2) ? a - 1 : a + 1) % 10, kind: 'ask', at: Date.now() - 6e4 }))))`);
    check(await page.evaluate(`[...document.querySelectorAll('.home')].map((h) => h.title.split('\\n')[0]).sort().join('|')`) === [...names].sort().join('|'), '이름이 바뀌었습니다');
    const fits = async (where) => {
      await page.noSideScroll(where);
      const out = await page.evaluate(`[...document.querySelectorAll('.page :not(canvas), .card :not(canvas)')].filter((n) => { const b = n.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).map((n) => n.className + ' ' + n.textContent).filter((text) => !/ropes|lots/.test(text))[0] ?? ''`);
      check(!out, `${where}에서 밖으로 나감: ${out}`);
      await page.shot(`names-${language}-${width}-${where}`);
    };
    for (const tab of ['village', 'notes', 'mail', 'setup']) { await page.press(`[data-tab="${tab}"]`); await fits(tab); }
    await page.press('[data-person="r3"]');
    check(await page.text('.page h1') === names[2], '긴 이름이 그대로가 아닙니다');
    await fits('bot');
    await page.press('[data-tab="village"]');
    await page.press('.sign');
    const team = await page.text('.card h2');
    check(names.some((name) => WORDS[language].crew(name) === team), `팀 이름이 "${team}"`);
    await fits('team');
    return page;
  });

  test('글꼴에 두 언어의 모든 글자가 있다', async () => {
    const page = await openPage('demo/index.html');
    const letters = [...new Set([WORDS.en, WORDS.ko].flatMap((words) => flat(words).flatMap(([, value]) => say(value))).join('') + Object.values(LANGUAGES).join('') + '0123456789:~')].filter((letter) => letter.trim()).join('');
    const missing = await page.evaluate(`(async () => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const draw = (font, letter) => { c.canvas.width = 40; c.canvas.height = 40; c.font = font; c.fillText(letter, 6, 28); return c.canvas.toDataURL(); };
      const out = [];
      for (const font of ['Pixel', 'PixelTitle']) { await document.fonts.load('20px ' + font);
        for (const letter of ${JSON.stringify(letters)}) if (draw('20px ' + font + ', serif', letter) !== draw('20px ' + font + ', monospace', letter)) out.push(font + ' ' + letter); }
      return out.join(', ');
    })()`);
    check(!missing, `글꼴에 없는 글자: ${missing}`);
    return page;
  });

  for (const language of ['en', 'ko']) for (const width of [219, 350]) test(`글이 잘리거나 밀리지 않는다 (${language}, 폭 ${width})`, async () => {
    const page = await openPage('demo/index.html?bots=18', { width, height: 767, still: true, language });
    const cut = `[...document.querySelectorAll('button, .value, select, h1, h2, p, small, .what, .face span, .line *, .way span')].filter((n) => { const b = n.getBoundingClientRect(); return b.width && !n.closest('.home') && (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline' || b.right > innerWidth || b.left < 0); }).map((n) => n.className + ' ' + n.textContent).join(' | ')`;
    const fits = async (where) => {
      check(await page.evaluate(cut) === '', `${where}에서 잘림: ${await page.evaluate(cut)}`);
      await page.noSideScroll(where);
      await page.shot(`${language}-${width}-${where}`);
    };
    await page.evaluate(`for (let i = 0; i < 9; i += 1) for (const state of ['work', 'done']) fake.agent({ home: 'home-0', key: 'k', state, outcome: ['done', 'failed', null][i % 3], since: Date.now(), at: Date.now() });
      for (const i of [15, 16]) fake.agent({ home: 'home-' + i, key: 'w', state: 'wait', since: Date.now() - 74 * 60000, at: Date.now() }); fake.agent({ home: 'home-17', key: 'w', state: 'work', since: Date.now() - 125 * 60000, at: Date.now() });
      for (const i of [3, 5]) for (const state of ['work', 'done']) fake.agent({ home: 'home-' + i, key: 'v', state, outcome: 'done', since: Date.now(), at: Date.now() });
      fake.letters(Array.from({ length: 40 }, (_, i) => ({ n: i + 1, id: 'm' + i, from: 'home-' + (i % 3), to: 'home-' + ((i + 1) % 3), kind: 'ask', at: Date.now() - (i % 2) * 6e5 })))`);
    for (const tab of ['village', 'notes', 'mail', 'setup']) { await page.press(`[data-tab="${tab}"]`); await fits(tab); }
    await page.press('[data-person="r1"]');
    await fits('bot');
    await page.press('[data-look]');
    await fits('look');
    for (let part = 3; part <= 8; part += 1) for (let i = 0; i < 21; i += 1) {
      await page.evaluate(`document.querySelector('.part:nth-of-type(${part}) .turn:last-child').click()`);
      check(await page.evaluate(`(() => { const v = document.querySelector('.part:nth-of-type(${part}) .value'); return v.scrollWidth <= v.clientWidth && v.scrollHeight <= v.clientHeight; })()`), `부품 이름이 잘림: ${await page.text(`.part:nth-of-type(${part}) .value`)}`);
    }
    await page.press('[data-tab="village"]');
    await page.press('.sign');
    await fits('team');
    return page;
  });

  test('한국어 조사, 나열, 팀 이름 중복 방지, 주민 수량 표현이 자연스럽다', () => {
    const { ko } = WORDS;
    const cases = [
      [ko.crew('대장'), '대장 팀'],
      [ko.crew('기획팀'), '기획팀'],
      [ko.crew('개발 팀'), '개발 팀'],
      [ko.crew('QA Team'), 'QA Team'],
      [ko.crew('Boss'), 'Boss 팀'],
      [ko.moved('별이', '대장 팀'), '별이, 대장 팀에 합류했습니다.'],
      [ko.moved('Boss', 'Admin'), 'Boss, Admin에 합류했습니다.'],
      [ko.moved('Rusty 🤖🔧', '🦊'), 'Rusty 🤖🔧, 🦊에 합류했습니다.'],
      [ko.badge.wait(3), '답변을 기다리는 봇 3명'],
      [ko.badge.note(2), '새 쪽지가 있는 봇 2명'],
      [ko.below(4), '아래에 바쁜 봇 4명'],
      [ko.belowWaits(1), '아래에 기다리는 봇 1명'],
      [ko.newsWorked(3), '봇 3명이 일을 마쳤습니다.'],
      [ko.newsKnocked(1), '봇 1명이 창문을 두드렸습니다.'],
      [ko.newsBoth(3, 2), '봇 3명이 일을 마쳤고, 2명이 창문을 두드렸습니다.'],
      [ko.flowerBack(ko.flowers.red), '빨간 튤립은 광장 화단에서 다시 꺼낼 수 있습니다.'],
      [ko.flowerBack(ko.flowers.yellow), '해바라기는 광장 화단에서 다시 꺼낼 수 있습니다.'],
      [ko.leftBy(ko.guests.hedgehog), '콕콕 고슴도치가 두고 갔습니다.'],
      [ko.leftBy(ko.guests.deer), '노을 사슴이 두고 갔습니다.'],
      [ko.putSub(ko.guests.bee), '내놓으면 붕실 호박벌이 다시 찾아옵니다.'],
      [ko.putSub(ko.guests.rabbit), '내놓으면 풀썩 토끼가 다시 찾아옵니다.'],
      [ko.newsBuilt(4, ko.lots.pond), '쪽지 4장을 치워 연못이 새로 생겼습니다.'],
      [ko.newsBuilt(8, `${ko.lots.garden}, ${ko.lots.tree}`), '쪽지 8장을 치워 꽃밭과 그늘 벤치가 새로 생겼습니다.'],
      [ko.newsBuilt(22, `${ko.lots.garden}, ${ko.lots.tree}, ${ko.lots.pond}`), '쪽지 22장을 치워 꽃밭, 그늘 벤치와 연못이 새로 생겼습니다.'],
      [ko.newsGuest(ko.guests.hedgehog), '콕콕 고슴도치가 마을에 들렀습니다.'],
      [ko.newsGuest(`${ko.guests.hedgehog}, ${ko.guests.deer}`), '콕콕 고슴도치와 노을 사슴이 마을에 들렀습니다.'],
      [ko.newsGuest(`${ko.guests.deer}, ${ko.guests.hedgehog}`), '노을 사슴과 콕콕 고슴도치가 마을에 들렀습니다.'],
      [ko.newsPlaced(ko.things.bat, ko.places.garden), '꽃밭에 초승달 조명을 놓았습니다.'],
      [ko.newsPlaced(ko.things.hedgehog, ko.inFront('대장')), '대장 앞에 딸기 바늘꽂이를 놓았습니다.'],
      [ko.opensNextNamed(ko.places.tree), '그늘 벤치는 다음 날부터 볼 수 있습니다.'],
      [ko.opensNextNamed(ko.lanterns), '거리 등불은 다음 날부터 볼 수 있습니다.'],
      [ko.postNext(1, ko.post[1]), '내일 역할 표지판이 생깁니다.'],
      [ko.postNew('별이', ko.post[2]), '별이 · 방 소품이 생겼습니다'],
      [ko.treeCame(0, ko.treeDid[1]), '오늘 어린나무가 되었습니다.'],
      [ko.treeCame(1, ko.treeDid[1]), '어제 어린나무가 되었습니다.'],
      [ko.treeCame(3, ko.treeDid[1]), '3일 전 어린나무가 되었습니다.'],
    ];
    for (const [got, want] of cases) check(got === want, `"${got}" !== "${want}"`);
  });
};
