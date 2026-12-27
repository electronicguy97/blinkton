// Teams that come from who talks to whom, with made-up bots.
import { check } from './browser.mjs';
import { shownOf } from '../panel/rules.mjs';
import { createVillage } from '../panel/village.mjs';
import { groupsOf } from '../panel/teams.mjs';

const MIN = 60000;
const DAY = 24 * 60 * MIN;
const T = Date.UTC(2026, 0, 5, 9);
// talk = [[from, to, how many requests]], each with its answer.
function letters(talk, at = T, n = 0) {
  return talk.flatMap(([from, to, times]) => Array.from({ length: times }, () => {
    const id = `m${n += 1}`;
    return [{ n, id, from, to, kind: 'ask', at }, { n: n += 1, id: `m${n}`, from: to, to: from, kind: 'answer', at, of: id }];
  }).flat());
}
function village(names) {
  const made = createVillage();
  for (const name of names) made.place({ home: name, name });
  return made;
}
const groups = (made) => made.teams().map(({ members }) => members.map((id) => made.people().find((one) => one.id === id).name).sort().join('')).sort().join(' ');

export default (test, openPage) => {
  test('자주 주고받은 봇끼리 팀이 되고, 한 번 주고받은 봇이나 말이 없는 봇은 혼자다', () => {
    const made = village([...'abcdefgh']);
    made.letters(letters([['a', 'b', 9], ['a', 'c', 7], ['b', 'c', 5], ['d', 'e', 6], ['e', 'f', 4], ['g', 'a', 1]]), T);
    check(groups(made) === 'abc def', `팀이 ${groups(made)}`);
    check(JSON.stringify(made.reason('r3')) === JSON.stringify({ by: 'talk', name: 'a', asks: 7 }) && made.reason('r8') === null, '묶인 까닭이 틀립니다');
  });

  test('두루 말하는 봇이 있어도 한 팀이 되지 않고, 그 봇은 가장 많이 오간 팀에 들어간다', () => {
    const made = village([...'abcdefx']);
    made.letters(letters([['a', 'b', 20], ['b', 'c', 20], ['a', 'c', 20], ['d', 'e', 20], ['e', 'f', 20], ['d', 'f', 20], ['x', 'a', 3], ['x', 'b', 3], ['x', 'd', 4], ['x', 'e', 4], ['x', 'f', 4]]), T);
    check(groups(made) === 'abc defx', `팀이 ${groups(made)}`);
  });

  test('한 봇이 여럿에게 맡기는 모양은 한 팀이고, 메시지가 밀려나도 기억한다', () => {
    const made = village([...'abcdefgh']);
    made.letters(letters([['a', 'b', 3], ['a', 'c', 3], ['a', 'd', 2]]), T);
    made.letters(letters([['a', 'e', 2]], T + DAY, 100), T + DAY); // the older ones are no longer listed
    made.letters(letters([['a', 'e', 2]], T + DAY, 100), T + DAY);
    check(groups(made) === 'abcde' && made.reason('r5').asks === 2, `팀이 ${groups(made)}, 횟수 ${made.reason('r5')?.asks}`);
    const saved = JSON.stringify(made.data.pairs);
    check(!/m\d/.test(saved) && Object.keys(Object.values(made.data.pairs)[0]).join() === 'asks,talk,at', `저장한 것이 ${saved}`);
  });

  test('팀은 하루가 지나도 그럴 때만 바뀌고, 번호와 이름은 그대로다', () => {
    const made = village([...'abcdef']);
    const list = letters([['a', 'b', 5], ['a', 'c', 5], ['b', 'c', 2], ['d', 'e', 5], ['d', 'f', 5], ['e', 'f', 5]]);
    made.letters(list, T);
    const before = JSON.stringify(made.teams().map(({ id, name }) => [id, name]));
    const later = [...list, ...letters([['c', 'd', 30], ['c', 'e', 20]], T + DAY, 200)];
    made.letters(later, T + DAY);
    check(groups(made) === 'abc def', '팀이 바로 바뀝니다');
    made.letters(later, T + 1.5 * DAY);
    check(groups(made) === 'abc def', '하루가 되기 전에 바뀝니다');
    made.letters(later, T + 2 * DAY);
    check(groups(made) === 'ab cdef', `하루가 지나도 바뀌지 않습니다: ${groups(made)}`);
    check(JSON.stringify(made.teams().map(({ id, name }) => [id, name])) === before, '팀 이름이 바뀌었습니다');
  });

  test('직접 정한 것이 이기고, 자동으로 되돌릴 수 있고, 팀 이름을 바꿀 수 있다', () => {
    const made = village([...'abcde']);
    const list = letters([['a', 'b', 5], ['a', 'c', 5]]);
    made.letters(list, T);
    made.join('r2', 'none');
    made.join('r4', made.teams()[0].id);
    made.letters(list, T + 9 * DAY);
    check(groups(made) === 'acd' && made.reason('r4').by === 'hand', `직접 정한 것이 ${groups(made)}`);
    made.join('r2', null);
    made.join('r4', null);
    check(groups(made) === 'abc', '자동으로 되돌아가지 않습니다');
    const [{ id, name }] = made.teams();
    made.rename(id, '사업');
    made.letters(list, T + 10 * DAY);
    check(made.teams()[0].name === '사업', '바꾼 이름이 남지 않습니다');
    made.rename(id, '');
    check(made.teams()[0].name === name, '이름을 지우면 저절로 붙은 이름으로 돌아가지 않습니다');
  });

  test('날짜별로 봇과 횟수만 세고, 별명은 문패에만 쓴다', () => {
    const made = village([...'ab']);
    const noon = new Date(2026, 0, 5, 12).getTime();
    made.letters(letters([['a', 'b', 3]], noon), noon);
    made.letters(letters([['a', 'b', 3]], noon), noon);
    for (const [i, outcome] of ['done', 'failed', 'done', null].entries()) {
      const at = noon + i * DAY / 2;
      made.agent({ home: 'a', key: 'k', state: 'work', since: at, at });
      made.agent({ home: 'a', key: 'k', state: 'done', since: at + 1, at: at + 1, outcome });
    }
    check(JSON.stringify(made.data.days) === JSON.stringify({ '2026-01-05': { asks: { 'r1 r2': 3 }, works: { r1: { done: 1 } } }, '2026-01-06': { works: { r1: { failed: 1, done: 1 } } }, '2026-01-07': { works: { r1: { unknown: 1 } } } }), `센 것이 ${JSON.stringify(made.data.days)}`);
    made.clear('r1', made.notes('r1'));
    check(Object.values(made.data.days).at(-1).cleared === 4, '치운 쪽지를 세지 않습니다');
    for (let i = 0; i < 80; i += 1) { const at = noon + (i + 5) * DAY; made.agent({ home: 'b', key: 'l', state: 'work', since: at, at }); made.agent({ home: 'b', key: 'l', state: 'done', since: at + 1, at: at + 1 }); }
    check(Object.keys(made.data.days).length === 14, '오래된 날이 끝없이 쌓입니다');
    made.call('r1', '총무');
    check(made.bots()[0].name === '총무' && made.data.residents[0].name === 'a' && made.people()[0].given === 'a', '별명이 문패에 없거나 원래 이름을 바꿉니다');
    made.place({ home: 'a', name: 'a2' });
    made.call('r1', '');
    check(made.bots()[0].name === 'a2', '별명을 지워도 원래 이름이 나오지 않습니다');
  });

  test('기다린 시각은 가장 먼저 기다린 대화의 것이고, 그 대화로 이어진다', () => {
    const made = village(['a']);
    const say = (key, state, since) => made.agent({ home: 'a', key, pane: `p-${key}`, state, since, at: since });
    say('one', 'work', T);
    say('two', 'wait', T + 5);
    say('three', 'wait', T + 2);
    check(made.bots()[0].status === 'wait' && made.bots()[0].since === T + 2 && made.doorOf('r1').pane === 'p-three', '먼저 기다린 대화가 아닙니다');
    made.roster('a', [{ key: 'two', state: 'wait', since: T + 5, at: T + 5 }]);
    check(made.doorOf('r1').pane === 'p-two', '상태를 다시 물으면 어느 대화인지 잊습니다');
  });

  test('봇이 백이어도 금방 나눈다', () => {
    const ids = Array.from({ length: 100 }, (_, i) => `r${i}`);
    const pairs = Object.fromEntries(ids.flatMap((id, i) => [1, 2, 3].map((step) => [[id, `r${i - i % 10 + (i % 10 + step) % 10}`].sort().join(' '), { asks: 3, talk: 6, at: T }])));
    const start = Date.now();
    check(groupsOf(pairs, ids, T).length === 10, '열 팀으로 나뉘지 않습니다');
    check(Date.now() - start < 3000, `${Date.now() - start}ms 걸립니다`);
  });

  test('팀의 차례와 지붕 색은 새 팀이 생기거나 앞 팀이 사라져도 그대로다', () => {
    const made = village([...'abcdef']);
    for (const [id, team] of [['r1', 'new'], ['r2', 't1'], ['r3', 'new'], ['r4', 't2']]) made.join(id, team);
    const roofs = () => made.teams().map(({ id, roof }) => `${id}${roof}`).join();
    check(roofs() === 't10,t21', `지붕이 ${roofs()}`);
    for (const id of ['r1', 'r2']) made.join(id, 'none');
    check(roofs() === 't21', '앞 팀이 사라지자 지붕 색이 바뀌었습니다');
    for (const id of ['r5', 'r6']) made.join(id, id === 'r5' ? 'new' : made.people()[4].team);
    check(roofs() !== 't21' && createVillage(JSON.parse(JSON.stringify(made.data))).teams().find(({ id }) => id === 't2').roof === 1, '다시 열면 지붕 색이 바뀝니다');
  });

  test('있던 팀으로 옮겨진 봇만 소식이 되고, 확인하거나 직접 옮기면 사라진다', () => {
    const made = village([...'abcd']);
    made.letters(letters([['a', 'b', 5], ['a', 'c', 4]]), T);
    check(!made.moves().length, '팀이 처음 생겼을 뿐인데 소식이 나옵니다');
    made.letters(letters([['a', 'b', 5], ['a', 'c', 4], ['a', 'd', 6]], T + MIN), T + MIN);
    check(made.moves().join() === 'r4' && made.people()[3].why.name === 'a', `소식이 ${made.moves()}`);
    made.join('r4', 'none');
    check(!made.moves().length, '직접 옮긴 봇의 소식이 남습니다');
    made.join('r4', null);
    made.moveSeen('r4');
    check(!made.moves().length, '확인한 소식이 남습니다');
  });

  test('신문은 어제까지의 수를 한 번 모으고, 며칠 만에 열면 기간으로 묶는다', () => {
    const made = village([...'ab']);
    const noon = (day) => new Date(2026, 0, day, 12).getTime();
    const work = (home, day, state = 'done') => { for (const one of ['work', state]) made.agent({ home, key: home, state: one, since: noon(day), at: noon(day), outcome: 'done' }); };
    work('a', 4);
    check(made.paper(noon(5)) === null, '날을 세기 전에 신문이 나옵니다');
    made.tick(noon(5));
    check(made.paper(noon(5)) === null, '첫날부터 신문이 나옵니다');
    work('a', 5); work('b', 5, 'wait');
    made.letters(letters([['a', 'b', 3]], noon(5)), noon(5));
    check(made.paper(noon(5) + MIN) === null, '오늘 일이 오늘 신문에 있습니다');
    const first = made.paper(noon(6));
    check(JSON.stringify(first) === JSON.stringify({ from: '2026-01-05', to: '2026-01-05', fresh: true, cleared: 0, taken: 0, built: [], guests: [], placed: null, pair: { a: 'r1', b: 'r2', asks: 3 }, worked: 1, knocked: 1 }), `첫 신문이 ${JSON.stringify(first)}`);
    made.paperRead(first);
    check(made.paper(noon(6)).fresh === false && made.paper(noon(6)).from === '2026-01-05', '읽은 신문을 다시 볼 수 없습니다');
    work('a', 6); work('b', 8);
    const span = made.paper(noon(11));
    check(span.fresh && span.from === '2026-01-06' && span.to === '2026-01-10' && span.worked === 2 && !span.pair && !span.knocked, `며칠 만의 신문이 ${JSON.stringify(span)}`);
  });

  test('쪽지를 치워 다 지은 자리는 그날의 새 소식이 된다', () => {
    const made = village(['a']);
    for (let i = 0; i < 8; i += 1) {
      const at = T + i * 2 * 60 * MIN;
      for (const state of ['work', 'done']) made.agent({ home: 'a', key: 'k', state, since: at, at, outcome: 'done' });
    }
    made.clear('r1', made.notes('r1').slice(0, 2));
    check(!Object.values(made.data.days).at(-1).built, '덜 지은 자리가 소식이 됩니다');
    made.tick();
    made.clear('r1', [...made.notes('r1')]);
    const built = () => Object.values(made.data.days).at(-1).built.join();
    check(built() === 'garden' && shownOf(made.data) === 7 && made.data.cleared === 8, `한 번에 여럿 생깁니다: ${built()}`);
    made.tick();
    check(built() === 'garden', '같은 날 볼 때마다 새로 생깁니다');
    made.tick(Date.now() + DAY);
    check(built() === 'tree' && shownOf(made.data) === 8 && !('shown' in made.data), `다음 날 새로 생긴 것이 ${built()}`);
  });

  for (const width of [219, 350]) test(`봇 화면에서 팀을 고르고 까닭을 보고 자동으로 되돌린다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html', { width, still: true, language: 'en' });
    await page.evaluate(`fake.letters(${JSON.stringify(letters([['home-0', 'home-1', 4], ['home-0', 'home-2', 3]]))})`);
    const why = () => page.text('select + p');
    const choose = (value) => page.evaluate(`(() => { const s = document.querySelector('select'); s.focus(); s.value = '${value}'; s.dispatchEvent(new Event('change')); return document.activeElement === document.querySelector('select'); })()`);
    const open = async (id) => { await page.press('[data-tab="setup"]'); await page.press(`[data-person="${id}"]`); };
    await open('r2');
    check(await why() === '4 requests with 대장' && await page.evaluate(`document.querySelector('select').selectedOptions[0].text`) === 'Auto (대장’s crew)', `까닭이 "${await why()}"`);
    check(await choose('none') && await why() === 'You placed it here.', '혼자로 둘 수 없거나 초점이 사라집니다');
    await page.shot(`bot-hand-${width}`);
    await page.press('select + p + .wide');
    check(await why() === '4 requests with 대장', '자동으로 되돌아가지 않습니다');
    await open('r4');
    check(await why() === 'Hasn’t talked with anyone enough yet.', '아무와도 말하지 않은 봇의 까닭이 있습니다');
    await choose('t1');
    await page.noSideScroll('봇 화면');
    await page.press('[data-tab="village"]');
    check(await page.evaluate(`document.querySelectorAll('.sign').length === 1 && (() => { const s = document.querySelector('.sign span'); return s.scrollWidth <= s.clientWidth; })()`), '간판의 팀 이름이 잘립니다');
    await page.press('.sign');
    check((await page.text('.card')).includes('You changed this team') && await page.evaluate(`document.querySelectorAll('.card .whys li').length`) === 2, '간판 카드에 까닭이 없습니다');
    await page.noSideScroll('간판 카드');
    await page.shot(`team-card-${width}`);
    await page.press('.card .foot button:first-child');
    await page.evaluate(`document.querySelector('.card input').select()`);
    await page.cdp('Input.insertText', { text: 'Front desk' });
    await page.evaluate(`fake.letters(${JSON.stringify(letters([['home-0', 'home-1', 5], ['home-0', 'home-2', 3]]))}); fake.agent({ home: 'home-1', key: 'agent-1', state: 'wait', since: 1, at: 1 })`);
    check(await page.evaluate(`document.activeElement.value`) === 'Front desk', '상태가 바뀌자 적던 이름이 사라졌습니다');
    await page.key('Enter', 13, '\r');
    check(await page.text('.sign span') === 'Front desk' && await page.text('.card h2') === 'Front desk', '팀 이름이 바뀌지 않습니다');
    await page.press('.card > .wide');
    check(await page.text('.sign') === '대장’s crew' && !(await page.text('.card')).includes('You changed this team'), '팀 전체를 자동으로 되돌리지 않습니다');
    await page.key('Escape', 27);
    check(await page.evaluate(`!document.querySelector('.card')`), 'Esc로 카드가 닫히지 않습니다');
    return page;
  });
};
