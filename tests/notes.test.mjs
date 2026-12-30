import { check } from './browser.mjs';
import { pickAmong, traits } from '../panel/art/pick.mjs';
import { createVillage } from '../panel/village.mjs';
import { plan } from '../panel/rules.mjs';

const MIN = 60000;
const event = (state, since, more = {}) => ({ home: 'a', key: 'k', state, since, at: since + 500, ...more });
const works = (notes) => notes.reduce((sum, note) => sum + (note.count ?? 1), 0);
const count = (village) => works(village.data.residents[0].notes);

export default (test, openPage) => {
  test('끝난 일은 한 번만 센다: 같은 알림이 되풀이돼도 늘지 않는다', () => {
    const village = createVillage();
    village.agent(event('work', MIN));
    village.agent(event('done', 2 * MIN, { outcome: 'done' }));
    village.agent(event('done', 2 * MIN, { outcome: 'done' }));
    village.agent(event('done', 2 * MIN, { at: 9 * MIN }));
    village.roster('a', [event('done', 2 * MIN)]);
    check(count(village) === 1, `쪽지가 ${count(village)}장입니다`);
    village.agent(event('work', 10 * MIN));
    village.agent(event('done', 11 * MIN, { outcome: 'done' }));
    check(count(village) === 2, '다음 일의 쪽지가 생기지 않습니다');
  });

  test('같은 봇이 한 시간 안에 끝낸 일은 한 장에 묶고, 실패나 결과를 모르는 일은 따로 남긴다', () => {
    const village = createVillage();
    const work = (minute, outcome) => {
      village.agent(event('work', minute * MIN));
      village.agent(event('done', (minute + 1) * MIN, { outcome }));
    };
    const say = () => village.notes('r1').map(({ outcome, count = 1 }) => `${outcome} ${count}`).join();
    for (let i = 0; i < 30; i += 1) work(i * 10, 'done');
    check(say() === Array(5).fill('done 6').join(), `다섯 시간 동안 끝낸 일 서른 개가 ${say()}`);
    const [{ from, at }] = village.notes('r1');
    check(from === MIN + 500 && at === 51 * MIN + 500, '처음과 마지막 시각이 틀립니다');
    work(300, 'failed');
    work(310, 'done');
    work(320);
    check(say().endsWith('done 6,failed 1,done 1,null 1'), `실패나 결과를 모르는 일이 ${say()}`);
    village.clear('r1', village.notes('r1'));
    check(village.data.cleared === 8 && !village.notes('r1').length, '묶은 쪽지를 한 장으로 세지 않습니다');
  });

  test('읽는 동안 같은 장에 더해진 일은 치워지지 않는다', () => {
    const village = createVillage();
    const work = (minute) => {
      village.agent(event('work', minute * MIN));
      village.agent(event('done', (minute + 1) * MIN, { outcome: 'done' }));
    };
    work(1);
    work(3);
    const read = [...village.notes('r1')];
    work(5);
    work(7);
    check(read[0].count === 2, '읽고 있는 쪽지가 바뀌었습니다');
    village.clear('r1', read);
    const [left] = village.notes('r1');
    check(village.notes('r1').length === 1 && left.count === 2 && left.at === 8 * MIN + 500, '읽는 동안 온 일이 사라졌거나 겹칩니다');
    work(9);
    check(village.notes('r1')[0].count === 3 && village.data.cleared === 1, '남은 장에 이어지지 않습니다');
  });

  test('닫혀 있는 동안 끝난 일은 한 번만 쪽지가 되고, 처음 보는 옛일은 쪽지가 되지 않는다', () => {
    const first = createVillage();
    first.roster('a', [event('done', MIN)]);
    check(count(first) === 0, '깜빡동을 처음 열었는데 옛일의 쪽지가 있습니다');
    first.agent(event('work', 5 * MIN));
    const reopen = (village) => createVillage(JSON.parse(JSON.stringify(village.data)));
    const second = reopen(first); // closed while it worked
    second.roster('a', [event('done', 7 * MIN)]);
    check(count(second) === 1 && second.notes('r1')[0].outcome === null, '일하던 중에 닫은 일의 쪽지가 없습니다');
    const third = reopen(second); // nothing new
    third.roster('a', [event('done', 7 * MIN)]);
    third.agent(event('done', 7 * MIN + 300, { outcome: 'done' }));
    check(count(third) === 1, '다시 열었더니 같은 일의 쪽지가 또 생겼습니다');
    const fourth = reopen(third); // a whole work came and went while closed
    fourth.roster('a', [event('done', 20 * MIN)]);
    check(count(fourth) === 2, '닫힌 동안 시작해 끝난 일의 쪽지가 없습니다');
  });

  test('이어서 시킨 일은 쪽지가 아니고, 처음 보는 봇은 방금 끝났을 때만 쪽지가 된다', () => {
    const village = createVillage();
    village.agent(event('work', MIN));
    village.agent(event('done', 2 * MIN, { outcome: 'superseded' }));
    check(count(village) === 0, '이어서 시킨 일에 쪽지가 생겼습니다');
    village.agent({ ...event('done', 2 * MIN), key: 'old', at: 90 * MIN });
    check(count(village) === 0, '한참 전에 끝난 일에 쪽지가 생겼습니다');
    village.agent({ ...event('done', 90 * MIN, { outcome: 'done' }), key: 'now' });
    check(count(village) === 1, '방금 끝난 일의 쪽지가 없습니다');
  });

  test('작업 폴더가 없어져도 읽지 않은 쪽지는 남고, 치우면 창문이 사라진다', () => {
    const village = createVillage();
    village.agent(event('work', MIN));
    village.agent(event('done', 2 * MIN, { outcome: 'failed' }));
    village.gone('a');
    check(village.bots().length === 1 && village.bots()[0].note === 'failed', '읽지 않은 쪽지가 사라졌습니다');
    village.clear('r1', village.notes('r1'));
    check(village.bots().length === 0 && village.data.cleared === 1, '치운 뒤에도 빈 창문이 남습니다');
  });

  test('끝난 일은 쪽지 탭에 봇마다 한 장으로 모이고, 치우면 동네가 자라며, 닫았다 열어도 그대로다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    const finish = (i, outcome) => page.evaluate(`fake.agent({ home: 'home-${i}', key: 'agent-${i}', pane: 'done-${i}', state: 'work', since: Date.now(), at: Date.now() });
      fake.agent({ home: 'home-${i}', key: 'agent-${i}', pane: 'done-${i}', state: 'done', outcome: ${outcome}, since: Date.now(), at: Date.now() })`);
    await finish(0, '"done"');
    await finish(1, '"failed"');
    await finish(3, '"stopped"');
    check(await page.text('.count:not([hidden])') === '4', '기다리는 봇 하나와 쪽지가 있는 봇 셋을 더한 수가 아닙니다');
    check(await page.evaluate(`document.querySelector('[data-tab="notes"]').getAttribute('aria-label')`) === '쪽지, 답변을 기다리는 봇 1명, 새 쪽지가 있는 봇 3명', '두 수를 나누어 읽어 주지 않습니다');
    const shapes = await page.evaluate(`[...document.querySelectorAll('.note:not([hidden]) canvas')].map((c) => c.toDataURL())`);
    check(new Set(shapes).size === 3, '끝남, 실패, 중단의 쪽지가 같은 모양입니다');
    await page.shot('notes-sill');
    await page.press('[data-open="r2"]');
    check(await page.evaluate(`document.activeElement.dataset.note`) === 'r2' && (await page.text('[data-note="r2"] .line')).startsWith('실패'), '창턱의 쪽지를 눌러도 그 봇의 쪽지로 가지 않습니다');
    const order = () => page.evaluate(`[...document.querySelectorAll('.done')].map((n) => n.dataset.note).join()`);
    check((await order()).split(',').at(-1) === 'r1', `실패나 중단이 먼저가 아닙니다: ${await order()}`);
    const cleared = async (n, why) => { const all = (await page.town()).cleared; check(all === n, `${why}: ${all}`); };
    await page.press('[data-note="r2"] .line');
    check(await page.evaluate(`opened.home + ' ' + opened.pane`) === 'home-1 done-1', '그 쪽지의 대화가 열리지 않습니다');
    check(!(await order()).includes('r2'), '대화를 열어 읽은 쪽지가 남아 있습니다');
    await cleared(1, '읽은 쪽지가 저장되지 않습니다');
    await page.evaluate(`for (const state of ['work', 'done']) fake.agent({ home: 'home-5', key: 'late', state, since: Date.now(), at: Date.now() }); fake.agent({ home: 'home-5', key: 'other', pane: 'other', state: 'work', since: 1, at: 1 })`);
    await page.press('[data-note="r6"] .line');
    check(await page.evaluate(`opened.home + ' ' + opened.pane`) === 'home-5 null', '어느 대화인지 모르는 쪽지가 다른 대화를 엽니다');
    await page.until(`!document.querySelector('[data-note="r6"]')`, '읽은 쪽지가 남아 있습니다');
    await page.shot('notes-350');
    await page.evaluate(`document.querySelector('[data-note="r4"] .keep').focus()`);
    await page.press('[data-note="r4"] .keep');
    await cleared(3, '치운 쪽지가 저장되지 않습니다');
    check(await order() === 'r1', `치운 뒤 남은 쪽지가 ${await order()}`);
    check(await page.evaluate(`!!document.activeElement.closest('.page') && document.activeElement !== document.querySelector('.page')`), '치운 뒤 초점이 목록에서 사라집니다');
    await finish(0, '"done"');
    check(/^끝남 2회\d+:\d\d~\d+:\d\d›$/.test(await page.text('[data-note="r1"] .line')), `묶은 쪽지에 ${await page.text('[data-note="r1"] .line')}`);
    await page.press('.goal');
    check(await page.evaluate(`document.activeElement.dataset.place`) === 'tree' && await page.evaluate(`document.querySelectorAll('.place').length`) === 2, '다음 자리로 가지 않거나 자란 곳이 없습니다');
    await page.press('[data-place="garden"]');
    check((await page.text('.card')).startsWith('꽃밭'), '누른 곳의 이름이 나오지 않습니다');
    await page.town();
    await page.go('demo/index.html');
    await page.press('[data-tab="notes"]');
    await cleared(3, '다시 열면 동네가 달라집니다');
    check(await order() === 'r1', '다시 열면 쪽지가 달라집니다');
    return page;
  });

  test('기다리거나 일하는 대화가 어디인지 모르면 지난 쪽지의 대화를 열지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    const now = (state) => page.evaluate(`fake.roster('home-5', [{ key: 'B', state: '${state}', since: Date.now(), at: Date.now() }])`);
    await page.evaluate(`for (const state of ['work', 'done']) fake.agent({ home: 'home-5', key: 'A', pane: 'pane-A', state, since: Date.now(), at: Date.now(), outcome: 'done' })`);
    await now('wait');
    await page.press('[data-tab="notes"]');
    await page.press('[data-wait="r6"]');
    check(await page.evaluate(`opened.home + ' ' + opened.pane`) === 'home-5 null', '기다리는 대화 대신 지난 대화를 엽니다');
    await page.press('[data-note="r6"] .line');
    check(await page.evaluate('opened.pane') === 'pane-A', '쪽지를 눌러도 그 대화가 열리지 않습니다');
    await page.press('[data-tab="village"]');
    await now('work');
    await page.press('[data-bot="r6"]');
    check(await page.evaluate('opened.pane') === null, '일하는 대화 대신 지난 대화를 엽니다');
    await page.evaluate(`fake.roster('home-5', [])`);
    await page.evaluate(`for (const state of ['work', 'done']) fake.agent({ home: 'home-5', key: 'A', pane: 'pane-B', state, since: Date.now(), at: Date.now(), outcome: 'done' })`);
    await page.press('[data-bot="r6"]');
    check(await page.evaluate('opened.pane') === 'pane-B', '쉬는 봇의 마지막 대화가 열리지 않습니다');
    return page;
  });

  const DAY = 24 * 60 * MIN;
  // A village of 0.2 with notes on the sills. notes: { bot number from 1: [note] }
  const sills = (notes, more = {}) => `if (!localStorage['v2.head'] && !localStorage.village) localStorage.setItem('village', JSON.stringify({ version: 1, next: 7, seen: {}, cleared: 0,
    residents: ${JSON.stringify(['대장', '별이', '까치', '도장이', '뚝딱이', '훈장님'].map((name, i) => ({ id: `r${i + 1}`, home: `home-${i}`, name, look: pickAmong(name, traits(name), []), notes: notes[i + 1] ?? [] })))}, ...${JSON.stringify(more)} }))`;

  test('대화를 열면 그 대화의 쪽지만 치우고, 열지 못하면 그대로 둔다', async () => {
    const now = Date.now();
    const page = await openPage('demo/index.html', { still: true, before: `${sills({ 2: [{ outcome: 'done', at: now - 90 * MIN }, { outcome: 'failed', at: now - 3 * MIN, pane: 'p1' }, { outcome: 'done', at: now - 2 * MIN, pane: 'p2' }] })}` });
    await page.evaluate(`fake.roster('home-1', [])`);
    const left = () => page.evaluate(`town().then((v) => v.residents[1].notes.map((n) => n.pane ?? '-').join())`);
    await page.press('[data-tab="notes"]');
    await page.evaluate(`window.shut = true`);
    await page.press('[data-note="r2"] .line.is-failed');
    await page.until(`!document.querySelector('.toast').hidden`, '열지 못한 것을 알리지 않습니다');
    check(await left() === '-,p1,p2', `열지 못했는데 쪽지가 ${await left()}`);
    await page.evaluate(`window.shut = false`);
    await page.press('[data-note="r2"] .line.is-failed');
    check(await left() === '-,p2', `다른 대화의 쪽지까지 치웁니다: ${await left()}`);
    await page.press('[data-tab="village"]');
    await page.press('[data-bot="r2"]');
    check(await left() === '', `창문을 누른 뒤 쪽지가 ${await left()}`);
    return page;
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`열 대화를 모르는 실패·중단 쪽지가 있을 때만 치우는 법을 한 줄로 알린다 (폭 ${width})`, async () => {
    const at = Date.now() - 5 * MIN;
    const line = language === 'ko' ? '대화를 열 수 없는 실패·중단 쪽지는 치우기를 눌러 직접 정리하세요.' : 'If a failed or stopped note has no chat to open, press Clear.';
    let page;
    for (const [notes, is] of [[{ 1: [{ outcome: 'failed', at, pane: 'p1' }], 2: [{ outcome: 'done', at }] }, false], [{ 1: [{ outcome: 'done', at }], 2: [{ outcome: 'stopped', at }] }, true]]) {
      await page?.close();
      page = await openPage('demo/index.html', { width, language, still: true, before: sills(notes) });
      await page.press('[data-tab="notes"]');
      check(await page.evaluate(`[...document.querySelectorAll('p')].filter((n) => n.textContent === ${JSON.stringify(line)}).length`) === Number(is), `${is ? '알리지 않습니다' : '필요 없을 때 알립니다'}`);
      check((await page.text('.done .keep')) === (language === 'ko' ? '치우기' : 'Clear'), '단추 이름이 다릅니다');
      await page.noSideScroll('쪽지 탭');
    }
    await page.shot(`notes-no-chat-${width}`);
    await page.press('[data-note="r2"] .keep');
    check(!(await page.text('main')).includes(line), '치운 뒤에도 알립니다');
    return page;
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`모두 치우기는 실패한 것도 함께 치우고 10초 동안 되돌릴 수 있다 (폭 ${width})`, async () => {
    const now = Date.now();
    const page = await openPage('demo/index.html', { width, language, still: true, before: `const wait = setTimeout; window.realTimeout = wait; window.setTimeout = (job, ms) => (ms === 10000 ? (window.tenSeconds = job, 0) : wait(job, ms));
      ${sills({ 1: [{ outcome: 'done', at: now - 5 * MIN, with: ['r2'] }], 2: [{ outcome: 'failed', at: now - 3 * MIN }, { outcome: 'done', at: now - 2 * MIN }], 4: [{ outcome: 'stopped', at: now - MIN, count: 2 }] }, { teams: { t1: { roof: 0 } } })}` });
    await page.press('[data-tab="notes"]');
    const text = (selector) => page.text(selector);
    check(/3/.test(await text('.all .soft')), `실패와 중단의 수가 ${await text('.all .soft')}`);
    await page.noSideScroll('쪽지 탭');
    await page.press('.all .wide');
    check(!(await page.evaluate(`document.querySelector('.done')`)) && await page.evaluate(`!!document.querySelector('.undo')`), '모두 치워지지 않거나 되돌릴 수 없습니다');
    check((await page.evaluate(`[...document.querySelectorAll('.told .what')].map((n) => n.textContent).join('|')`)).includes(language === 'ko' ? '꽃밭' : 'Flower bed'), '방금 자란 곳이 나오지 않습니다');
    await page.noSideScroll('모두 치운 쪽지 탭');
    await page.shot(`notes-undo-${width}`);
    await page.evaluate(`document.querySelector('.undo button').focus()`);
    await page.press('.undo button');
    check(await page.evaluate(`document.querySelectorAll('.done').length`) === 3 && !(await page.evaluate(`document.querySelector('.undo, .told')`)), '되돌려지지 않습니다');
    let town = await page.town();
    check(town.cleared === 4 && town.residents.every(({ notes }) => notes.every(({ counted }) => counted)), '되돌린 쪽지를 또 셀 수 있습니다');
    await page.press('.all .wide');
    town = await page.town();
    check(town.cleared === 4 && !town.residents.some(({ notes }) => notes.length), `되돌린 쪽지를 다시 셉니다: ${town.cleared}`);
    await page.evaluate('tenSeconds()');
    await page.until(`!document.querySelector('.undo')`, '10초가 지나도 되돌리기가 남습니다');
    await page.press('[data-tab="village"]');
    await page.press('[data-tab="notes"]');
    check(!(await page.evaluate(`document.querySelector('.told')`)), '떠났다 와도 방금 치운 결과가 남습니다');
    return page;
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`오래된 쪽지는 강아지가 거두고, 실패는 남기며, 돌려받을 수 있다 (폭 ${width})`, async () => {
    const now = Date.now();
    const old = (n, more = {}) => ({ outcome: 'done', at: now - 3 * DAY - n * 2 * 60 * MIN, ...more });
    const page = await openPage('demo/index.html', { width, language, still: true, before: sills({ 1: [old(3), old(2), old(1)], 2: [old(4, { outcome: 'failed' }), old(5, { outcome: null })], 3: [{ outcome: 'done', at: now - MIN }] }) });
    check((await page.text('.card')).includes('4'), `첫날의 카드가 ${await page.text('.card')}`);
    await page.noSideScroll('첫날 카드');
    await page.shot(`first-day-${width}`);
    await page.press('.card button');
    let town = await page.town();
    check(town.cleared === 4 && town.residents.map(({ notes }) => notes.length).join('') === '011000', `강아지가 거둔 뒤 ${town.cleared}, ${town.residents.map(({ notes }) => notes.length)}`);
    check(await page.evaluate(`!document.querySelector('[data-spot="dog"]').hidden && !document.querySelector('.bird').hidden`), '광장에 강아지나 새가 없습니다');
    await page.shot(`square-${width}`);
    await page.press('[data-spot="board"]');
    await page.noSideScroll('게시판');
    await page.shot(`board-${width}`);
    check((await page.evaluate(`[...document.querySelectorAll('.told .what')].map((n) => n.firstChild.data).join()`)).includes(language === 'ko' ? '꽃밭' : 'Flower bed'), '새로 생긴 것이 게시판에 없습니다');
    await page.press('.back');
    check(await page.evaluate(`document.querySelector('.bird').hidden`), '게시판을 보았는데 새가 남아 있습니다');
    await page.press('[data-spot="dog"]');
    await page.noSideScroll('강아지가 거둔 쪽지');
    await page.shot(`dog-${width}`);
    await page.press('.list > .wide');
    await page.until(`document.querySelectorAll('.done').length === 3 && !document.querySelector('.toast').hidden`, '돌려받은 뒤 쪽지 탭으로 가지 않습니다');
    town = await page.town();
    check(town.cleared === 4 && town.residents.map(({ notes }) => notes.length).join('') === '321000' && !town.taken, '돌려받지 못합니다');
    await page.go('demo/index.html');
    check(!(await page.evaluate(`document.querySelector('.card')`)) && (await page.town()).cleared === 4, '첫날의 카드가 다시 나오거나 돌려받은 쪽지를 또 거둡니다');
    return page;
  });

  test('새로 시작한 동네에는 첫날의 카드도 강아지도 없고, 첫 손님만 소식에 있으며, 게시판을 보면 새가 떠난다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    check(await page.evaluate(`!document.querySelector('.card') && !document.querySelector('.bird').hidden && document.querySelector('[data-spot="dog"]').hidden`), '새 동네의 처음이 틀립니다');
    await page.press('[data-spot="board"]');
    check(await page.evaluate(`document.querySelectorAll('.told').length`) === 1, '첫 손님이 게시판에 없습니다');
    await page.press('.back');
    check(await page.evaluate(`document.querySelector('.bird').hidden`), '게시판을 보았는데 새가 있습니다');
    await page.press('[data-spot="board"]');
    check(!(await page.evaluate(`document.querySelector('.told')`)), '본 것이 또 새것입니다');
    return page;
  });

  test('오래 기다린 봇이 맨 위에 있고, 다음 문은 차례로 돌아 처음으로 온다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    await page.evaluate(`fake.roster('home-2', []); for (const [i, ago] of [[1, 5], [3, 74], [5, 38]]) fake.agent({ home: 'home-' + i, key: 'agent-' + i, pane: 'wait-' + i, state: 'wait', since: Date.now() - ago * 60000, at: Date.now() })`);
    await page.press('[data-tab="notes"]');
    const rows = await page.evaluate(`[...document.querySelectorAll('.row.is-wait .what')].map((n) => n.textContent).join()`);
    check(rows === '도장이1시간 14분째,훈장님38분째,별이5분째', `순서가 ${rows}`);
    const seen = [];
    for (let i = 0; i < 4; i += 1) {
      await page.press('.next-door');
      seen.push(await page.evaluate(`opened.pane + ' ' + document.querySelector('.is-now').dataset.wait`));
    }
    check(seen.join() === 'wait-3 r4,wait-5 r6,wait-1 r2,wait-3 r4', `다음 문이 ${seen}`);
    await page.press('[data-wait="r6"]');
    check(await page.evaluate('opened.pane') === 'wait-5', '누른 봇의 대화가 열리지 않습니다');
    return page;
  });

  test('다음 자리까지 남은 쪽지는 치울 때마다 한 장씩 줄고, 다 지으면 다음 자리로 간다', () => {
    let last = null;
    for (let n = 0; n < 92; n += 1) {
      const lot = plan(n).find(({ next }) => next);
      const left = lot.need - lot.done;
      check(left > 0 && lot.done >= 0 && (lot.id !== last?.id || left === last.left - 1) && (!last || lot.id === last.id || last.left === 1), `${n}장에서 ${lot.id}까지 ${left}장`);
      last = { id: lot.id, left };
    }
    check(!plan(92).some(({ next }) => next), '다 지었는데 다음 자리가 있습니다');
  });

  for (const width of [219, 350]) for (const cleared of [0, 14, 100, 130]) {
    test(`쪽지 ${cleared}장을 치운 마을이 폭 ${width}에서 밀리지 않고, 자란 곳만 그린다`, async () => {
      const page = await openPage('demo/index.html', { width, height: 1200, still: true, before: `localStorage.setItem('village', JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: ${cleared} }))` });
      await page.noSideScroll('자란 마을');
      check(await page.evaluate(`document.querySelectorAll('.place').length`) === { 0: 1, 14: 4, 100: 9, 130: 9 }[cleared], '그린 자리의 수가 틀립니다');
      await page.shot(`grown-${width}-${cleared}`);
      return page;
    });
  }
};
