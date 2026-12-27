// What two reviewers of 0.2 could break.
import { check, sleep } from './browser.mjs';
import { pickAmong, traits } from '../panel/art/pick.mjs';
import { FLOWER } from '../panel/guests.mjs';
import { createOutings } from '../panel/outings.mjs';
import { dayOf } from '../panel/rules.mjs';
import { createVillage, emptyVillage } from '../panel/village.mjs';
import { createLetters } from '../worker/letters.mjs';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T = new Date(2026, 0, 5, 12).getTime();
const made = (names, more = {}) => {
  const village = createVillage({ ...emptyVillage(), ...more });
  village.tick(T);
  for (const name of names) village.place({ home: name, name, bot: true });
  return village;
};
const work = (home, n, outcome = 'done', pane = `p${n}`) => ({ home, key: `${home} ${pane}`, pane, state: 'done', outcome, at: T + n * MIN, since: T + n * MIN });
const say = (notes) => notes.map(({ outcome, count, pane }) => `${outcome}${count ?? 1}${pane ?? ''}`).join();
const NAMES = ['대장', '별이', '망치', '도장이', '까치', '훈장님'];
const seed = (data = {}, notes = {}) => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify({
  version: 1, next: NAMES.length + 1, seen: {}, cleared: 0, day: dayOf(Date.now()), visit: { lots: [], asks: 0, guests: 12 },
  residents: NAMES.map((name, i) => ({ id: `r${i + 1}`, home: `home-${i}`, name, bot: true, look: pickAmong(name, traits(name), []), notes: notes[i + 1] ?? [] })),
  guests: { here: [], met: { lizard: { n: 1, day: dayOf(Date.now()), last: Date.now(), at: 'square' } }, came: Date.now(), checked: Date.now() }, ...data }))}); }`;
const done = (ago, more = {}) => ({ outcome: 'done', at: Date.now() - ago * MIN, ...more });

export default (test, openPage) => {
  test('다른 대화에서 실패한 일은 쪽지를 따로 두고, 창턱이 넘쳐 합쳐지면 어느 대화인지 아는 척하지 않는다', () => {
    const village = made(['A']);
    village.agent(work('A', 1, 'failed', 'one'));
    village.agent(work('A', 2, 'failed', 'two'));
    check(say(village.notes('r1')) === 'failed1one,failed1two', `쪽지가 ${say(village.notes('r1'))}`);
    village.agent(work('A', 3, 'failed', 'two'));
    check(say(village.notes('r1')) === 'failed1one,failed2two', `같은 대화의 쪽지가 ${say(village.notes('r1'))}`);
    for (let n = 4; n < 30; n += 1) village.agent(work('A', n, 'failed', `p${n}`));
    const all = village.notes('r1');
    check(all.reduce((sum, { count }) => sum + (count ?? 1), 0) === 29 && all.filter(({ count, pane }) => count > 2 && pane).length === 0, `넘친 뒤 ${say(all)}`);
  });

  test('폴더만 열렸으면 실패한 쪽지는 남기고, 대화가 열렸으면 치운다', async () => {
    const page = await openPage('demo/index.html', { still: true, before: `window.setTimeout = ((late) => (job, ms) => late(job, ms))(window.setTimeout);${seed({}, { 4: [done(9, { outcome: 'failed' }), done(5)] })}` });
    const { open } = await page.evaluate(`import('/demo/fake.mjs').then(() => ({ open: true }))`);
    check(open, '');
    await page.evaluate('window.chat = false');
    await page.press('[data-bot="r4"]');
    await page.until(`document.querySelector('.over + .toast:not([hidden])')`, '치웠다고 알리지 않습니다');
    check(say((await page.town()).residents[3].notes) === 'failed1', '폴더만 열렸는데 실패를 치웁니다');
    await page.evaluate('window.chat = true');
    await page.press('[data-bot="r4"]');
    await sleep(100);
    check((await page.town()).residents[3].notes.length === 0, '대화가 열렸는데 남깁니다');
    return page;
  });

  test('지운 봇의 쪽지도 되돌리면 돌아오고, 강아지가 가져간 것도 그렇다', () => {
    const village = made(['A', 'B']);
    village.agent(work('A', 1));
    village.gone('A');
    const list = village.keepsake([['r1', village.notes('r1')]]);
    village.clear('r1', list[0][1], T);
    check(village.people().length === 1, '지운 봇의 창문이 남습니다');
    village.giveBack(list);
    const [, back] = village.people();
    check(back?.name === 'A' && !back.linked && back.notes.length === 1 && back.notes[0].counted, '지운 봇의 쪽지를 잃습니다');
    village.clear('r1', back.notes, T);
    village.agent(work('B', 2));
    village.gone('B');
    village.collect(T + 3 * DAY);
    check(village.taken(T + 3 * DAY)?.bots.map(({ name, n }) => name + n).join() === 'B1', '누구의 쪽지를 가져갔는지 모릅니다');
    village.dogGivesBack();
    check(village.people().map(({ name, notes }) => name + notes.length).join() === 'B1', '강아지가 준 쪽지를 잃습니다');
    village.giveBack(village.keepsake([['r9', []]]));
    check(village.people().length === 1, '없는 봇을 만듭니다');
  });

  test('집을 비운 봇의 창턱과 대문에는 아무것도 두지 않고, 빈집에 있던 것은 첫 봇이 오면 거둔다', () => {
    const village = made(['A', 'B'], { flowers: { red: 1, sky: 1 } });
    village.put('red', 'sill:r1', undefined, T);
    check(village.things()['sill:r1'] === 'red', '꽃을 놓지 못합니다');
    village.away('r1', true);
    check(!village.things()['sill:r1'] && village.inHand().flowers.some(([colour, n]) => colour === 'red' && n === 1), '집을 비웠는데 꽃이 남습니다');
    const empty = createVillage({ ...emptyVillage(), things: { empty: 'red' }, flowers: {} });
    empty.place({ home: 'A', name: 'A', bot: true });
    check(!empty.things().empty && empty.inHand().flowers.length === 1, '없어진 빈집에 꽃이 남습니다');
  });

  test('시계를 되돌려도 하루에 한 곳만 열리고, 앞서 갔던 시계가 돌아오면 다음 날 이어진다', () => {
    const grow = (from, to) => {
      const village = made(['A'], { cleared: 0 });
      let n = 0;
      const more = (time) => { for (let i = 0; i < 30; i += 1) { n += 1; village.agent(work('A', n)); village.clear('r1', village.notes('r1'), time); } return JSON.stringify([village.data.opened, village.data.cleared, village.data.open ?? village.data.lots]); };
      more(from);
      const stood = village.news(from).lots.length;
      more(to);
      return [stood, village.news(to).lots.length, village, more];
    };
    const [stood, then] = grow(T, T - DAY);
    check(then === stood, `하루 되돌리자 ${stood}곳에서 ${then}곳이 됩니다`);
    const [was, , village, more] = grow(T + 400 * DAY, T);
    more(T + DAY);
    check(village.news(T + DAY).lots.length > was, '앞서 갔던 시계 때문에 더는 열리지 않습니다');
  });

  test('늘 일하는 봇이 있어도 꽃과 하늘의 손님을 모두 만나면 양이 온다', () => {
    const comes = (ids) => {
      const met = Object.fromEntries(ids.map((id, i) => [id, { n: i + 1, day: '2026-01-01', last: T - DAY, at: 'square', gift: true }]));
      const village = made(['A'], { guests: { here: [], met } });
      village.agent({ home: 'A', key: 'k', state: 'work', at: T, since: T });
      village.drop(['day'], T);
      return village.guests().here.some(({ id }) => id === 'sheep');
    };
    const all = [...Object.values(FLOWER), 'lizard', 'deer', 'bat'];
    check(comes(all) && !comes(all.slice(1)) && !comes(all.slice(0, -1)), '양이 오는 때가 틀립니다');
  });

  test('이름이 같은 봇이 아무리 많아도 모습을 정한다', () => {
    const looks = [];
    for (let i = 0; i < 60; i += 1) looks.push(pickAmong('봇', traits('봇'), looks));
    check(looks.every(Boolean), `${looks.findIndex((look) => !look)}번째 봇은 모습이 없습니다`);
  });

  test('지운 봇은 쪽지를 기다릴 뿐 나오지 않고, 단골은 붐벼도 제자리에 나온다', () => {
    const bot = (id, more = {}) => ({ id, status: 'rest', away: false, linked: true, note: null, since: null, spot: null, ...more });
    const places = [...'abcdefgh'].map((id, i) => ({ id, seats: 1, row: [i, i] }));
    const seats = createOutings();
    const first = seats([bot('gone', { linked: false }), ...[...'1234567'].map((id) => bot(id)), bot('8')], places, 'day', { time: T });
    check(!first.has('gone') && first.size === 8, '지운 봇이 나옵니다');
    const late = createOutings()([...'12345678'].map((id) => bot(id)).concat(bot('9', { spot: 'h' })), [...places, { id: 'square', seats: 2 }], 'day', { time: T });
    check(late.get('9')?.place === 'h', '단골이 제자리에 나오지 못합니다');
  });

  test('편지를 기억하는 끝에 닿아도 지금 읽은 편지를 빠뜨리지 않는다', async () => {
    const chat = (name) => `orca_session_id:${name}`;
    const messages = Array.from({ length: 170 }, (_, i) => ({ sequence: i + 1, id: `msg_${i + 1}`, type: 'question', from_handle: chat(`c${i}`), to_handle: chat('b'), created_at: new Date(T + i * 1000).toISOString(), payload: null }));
    const agents = [...messages.map((_, i) => ({ orcaSessionId: `c${i}`, worktreeId: 'folder:3' })), { orcaSessionId: 'b', worktreeId: 'folder:2' }];
    const run = async (args) => JSON.stringify({ result: args[0] === 'agent' ? { agents, truncated: false } : { messages } });
    const rows = await createLetters(run, Date.now, { get: async () => null, set: async () => {} })();
    check(rows.length === 170, `170통 가운데 ${rows.length}통만 있습니다`);
  });

  test('모양이 깨진 줄이 있는 작업 폴더 목록으로 봇을 지우지 않는다', async () => {
    const { default: activate } = await import('../worker/worker.mjs');
    const asks = {};
    const good = { id: 'folder:1', name: '대장', path: '/home/me/.orca/bots/bot-1' };
    activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async () => ({ workspaces: [null, { id: 5, path: 1 }, good, { id: 'folder:2' }], truncated: false }) } }, async () => '{}');
    const { places, whole } = await asks.places();
    check(!whole && places.map(({ home }) => home).join() === 'folder:1', JSON.stringify({ places, whole }));
  });

  test('작업자가 끝내 대답하지 않아도 있던 봇의 상태를 묻는다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    const said = await page.evaluate(`(async () => {
      const later = window.setTimeout; window.setTimeout = (job, ms) => later(job, Math.min(ms, 30));
      const { linkedSource } = await import('/panel/sources/linked.mjs'); const seen = [];
      const orca = { on() {}, host: { call: async (_, { workspaceId }) => { seen.push(workspaceId); return { agents: [] }; } }, plugin: { request: () => new Promise(() => {}) } };
      const lost = [];
      const report = { agent() {}, roster() {}, place() {}, gone() {}, letters() {}, only: () => [], lost: (is) => lost.push(is) };
      await Promise.race([linkedSource(orca).start(report, ['folder:1'], []), new Promise((end) => later(end, 1500))]); await new Promise((end) => later(end, 200));
      window.setTimeout = later; return seen.join() + ' ' + lost.includes(true);
    })()`);
    check(said === 'folder:1 true', `물은 것과 알린 것이 ${said}`);
    return page;
  });

  test('되돌리기와 모두 치우기를 거푸 눌러도 탈이 없고, 0장을 치웠다고 하지 않는다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, before: seed({ cleared: 4 }, { 4: [done(5)], 6: [done(4)] }) });
    await page.press('[data-tab="notes"]');
    await page.evaluate(`{ const all = document.querySelector('.all .wide'); all.click(); all.click(); }`);
    check((await page.text('.undo')).includes('2장'), `두 번 누른 뒤 ${await page.text('.undo')}`);
    await page.evaluate(`{ const undo = document.querySelector('.undo button'); undo.click(); undo.click(); }`);
    check((await page.town()).residents.filter(({ notes }) => notes.length === 1).length === 2, '되돌린 쪽지가 틀립니다');
    return page;
  });

  test('걷는 사이에 탭이나 하늘을 바꿔도 걷는 모습으로 굳지 않는다', async () => {
    const page = await openPage('demo/index.html', { width: 350, before: seed({}, { 1: [], 4: [done(3 * 24 * 60)] }) });
    await page.until(`document.querySelector('.villager')`, '아무도 나오지 않습니다');
    await page.evaluate(`fake.roster('home-1', []); fake.roster('home-4', []); fake.agent({ home: 'home-1', key: 'agent-1', state: 'done', outcome: 'done', since: Date.now(), at: Date.now() })`);
    await page.evaluate(`Date.prototype.getHours = () => 18`);
    await page.press('[data-tab="notes"]');
    await page.press('[data-tab="village"]');
    await page.until(`!document.querySelector('.is-walking')`, '걷는 모습이 남습니다', 9000);
    return page;
  });

  for (const language of ['ko', 'en']) test(`가림막의 글이 한 줄이고 게시판이 옆으로 밀리지 않는다 (${language})`, async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, language, before: seed({ cleared: language === 'en' ? 62 : 24 }) });
    const lines = await page.evaluate(`[...document.querySelectorAll('.place .soon')].map((one) => getComputedStyle(one).whiteSpace)`);
    check(lines.every((one) => one === 'nowrap'), `가림막이 ${lines}`);
    await page.press('[data-spot="board"]');
    await page.noSideScroll('게시판');
    const cut = await page.evaluate(`[...document.querySelectorAll('.two button')].map((one) => one.scrollWidth - one.clientWidth)`);
    check(cut.every((px) => px <= 0), `고르는 단추가 ${cut}px 잘립니다`);
    await page.shot(`found-board-${language}`);
    return page;
  });

  for (const width of [219, 350]) test(`편지를 문 강아지는 손님과 봇에게 가리지 않는다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html', { width, still: true, before: seed({ guests: { here: ['lizard', 'squirrel'].map((id) => ({ id, at: 'square', since: Date.now() })), met: {}, came: Date.now(), checked: Date.now() } }, { 4: [done(60 * 60)] }) });
    const dogs = await page.evaluate(`[...document.querySelectorAll('[data-spot="dog"]:not([hidden])')].map((one) => { const b = one.getBoundingClientRect(); let on = 0; let all = 0; for (let x = b.left + 1; x < b.right; x += 3) for (let y = b.top + 1; y < b.bottom; y += 3) { all += 1; if (one.contains(document.elementFromPoint(x, y)) || document.elementFromPoint(x, y)?.contains(one)) on += 1; } return [one.dataset.spot, on / all]; })`);
    await page.shot(`found-dog-${width}`);
    check(dogs.length && dogs.every(([, part]) => part > 0.85), `강아지가 ${JSON.stringify(dogs)}`);
    return page;
  });

  test('찾는 줄의 키보드 자리는 앞에 단추가 생겨도 그대로다', async () => {
    const page = await openPage('demo/index.html?bots=20', { width: 219, still: true });
    await page.press('.find');
    await page.evaluate(`document.querySelector('.tools input').focus()`);
    for (const state of ['wait', 'work']) {
      await page.evaluate(`for (const i of [2, 9]) fake.agent({ home: 'home-' + i, key: 'agent-' + i, state: '${state}', since: Date.now(), at: Date.now() })`);
      await sleep(80);
      check(await page.evaluate(`document.activeElement.tagName`) === 'INPUT', `${state} 뒤 초점이 ${await page.evaluate('document.activeElement.className || document.activeElement.tagName')}`);
    }
    return page;
  });

  test('다른 곳에 열어 둔 패널에서 한 일은 그 패널로 돌아오면 보이고, 서로 덮어쓰지 않는다', async () => {
    const page = await openPage('demo/index.html', { still: true, before: seed({ cleared: 4 }, { 4: [done(5)], 6: [done(4)] }) });
    await page.town();
    await page.evaluate(`{ window.old = document.querySelector('main'); window.other = document.createElement('main'); document.body.prepend(other); }; import('/demo/demo.mjs?second').then(() => 1)`);
    await page.until(`other.querySelectorAll('.home').length === 6`, '두 번째 패널이 열리지 않습니다');
    await page.town();
    await page.evaluate(`other.style.display = 'none'`);
    await page.evaluate(`old.querySelector('[data-bot="r4"]').click()`);
    check((await page.town()).residents[3].notes.length === 0, '첫 패널에서 치우지 못합니다');
    const label = (id) => `other.querySelector('[data-bot="${id}"]').getAttribute('aria-label')`;
    const before = await page.evaluate(label('r4'));
    await page.evaluate(`other.style.display = ''`);
    await page.until(`${label('r4')} !== ${JSON.stringify(before)}`, `돌아온 패널에 옛 쪽지가 있습니다: ${before}`);
    await page.evaluate(`other.querySelector('[data-bot="r6"]').click()`);
    const { residents, cleared } = await page.town();
    check(cleared === 6 && residents.every(({ notes }) => !notes.length), `치운 수가 ${cleared}, 남은 쪽지 ${residents.map(({ notes }) => notes.length)}`);
    return page;
  });

  test('창턱이 넘쳐 합쳐진 여러 대화의 실패는 대화 하나를 열어도 남는다', () => {
    const village = made(['A']);
    for (let n = 1; n <= 21; n += 1) village.agent(work('A', n / 12, 'failed', `p${n}`));
    const read = village.readBy('r1');
    check(say(read) === 'failed1p21', `읽은 것이 ${say(read)}`);
    const [both] = village.notes('r1');
    check(both.count === 2 && village.readBy('r1', null).includes(both), '합쳐진 쪽지를 눌러도 치울 수 없습니다');
  });

  test('작업 폴더의 목록을 받지 못했거나 거기 없으면 대화를 열었다고 하지 않는다', async () => {
    const { default: activate } = await import('../worker/worker.mjs');
    for (const list of [null, { workspaces: [], truncated: true }, { workspaces: [{ id: '', path: '' }] }, { workspaces: [{ id: 'folder:1', path: ' ' }] }]) {
      const asks = {};
      activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async (method) => { if (method === 'workspace.list' && !list) throw new Error('no'); return method === 'workspace.list' ? list : null; } } }, async () => '{}');
      check((await asks.open({ home: 'folder:1' })).chat === false, `${JSON.stringify(list)}인데 대화를 열었다고 합니다`);
      if (list?.workspaces[0]?.id === '') check((await asks.places()).whole === false, '빈 이름이 든 목록을 온전하다고 합니다');
    }
  });

  for (const language of ['ko', 'en']) test(`찾는 이름이 없어도 기다림 줄이 가려지지 않고, 화단의 글이 낱말 가운데서 끊기지 않는다 (${language})`, async () => {
    const page = await openPage('demo/index.html?bots=8', { width: 219, height: 600, still: true, language, before: seed({ beds: [{ colour: 'yellow', day: dayOf(Date.now(), 1), age: 1 }] }) });
    await page.press('.find');
    await page.evaluate(`{ const input = document.querySelector('.tools input'); input.value = 'zzz'; input.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.page').scrollTop = 300; }`);
    await sleep(80);
    const gap = await page.evaluate(`document.querySelector('.is-second').getBoundingClientRect().top - document.querySelector('.tools').getBoundingClientRect().bottom`);
    check(await page.evaluate(`!document.querySelector('.none').hidden`) && gap > -2 && gap < 6, `두 줄 사이가 ${gap}`);
    await page.press('[data-spot="bed"]');
    const sizes = await page.evaluate(`[...document.querySelectorAll('.plots small')].map((one) => getComputedStyle(one).fontSize)`);
    check(sizes.length && sizes.every((size) => size === '12px'), `글 크기가 ${sizes}`);
    await page.shot(`found-bed-${language}`);
    return page;
  });

  test('처음 온 사람에게 무엇을 할 수 있는지 한 줄로 알리고, 해 보면 사라진다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true });
    check((await page.text('.how')).includes('쪽지를 치우면 마을이 자랍니다'), '무엇을 할 수 있는지 알리지 않습니다');
    await page.noSideScroll('마을');
    await page.evaluate(`document.querySelector('.how').scrollIntoView()`);
    await page.shot('found-how');
    await page.press('[data-spot="bed"]');
    await page.press('.card .plant, .card .keep');
    await page.until(`!document.querySelector('.how')`, '심은 뒤에도 남습니다');
    return page;
  });

  test('다음에 지을 곳을 고르고 Esc로 나오면 들어온 단추로 돌아간다', async () => {
    const page = await openPage('demo/index.html', { width: 219, still: true, before: seed({ cleared: 24 }) });
    await page.press('[data-spot="board"]');
    await page.press('.next button');
    await page.press('.two button:last-child, .two + button');
    await page.evaluate(`[...document.querySelectorAll('.page button')].find((one) => one.textContent.includes('짓기'))?.click()`);
    await page.key('Escape', 27);
    check((await page.evaluate('document.activeElement.textContent')).startsWith('다음에 무엇을'), `초점이 ${await page.evaluate('document.activeElement.className + document.activeElement.tagName')}`);
    return page;
  });

  test('첫날 카드를 며칠 뒤에 보면 이미 열린 곳을 새로 생긴다고 하지 않는다', () => {
    const notes = Array.from({ length: 12 }, (_, i) => ({ outcome: 'done', at: T - 9 * DAY + i * 2 * HOUR }));
    const village = createVillage({ ...emptyVillage(), next: 2, residents: [{ id: 'r1', home: 'A', name: 'A', bot: true, look: {}, notes }] });
    village.tick(T);
    village.collect(T);
    check(village.greeting().n === 12 && village.greeting().places > 0, '첫날에 알리지 않습니다');
    village.tick(T + 3 * DAY);
    check(village.greeting().n === 12 && village.greeting().places === 0, '며칠 뒤에도 새로 생길 곳을 셉니다');
  });
};
