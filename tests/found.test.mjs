// What two reviewers of 0.2 could break.
import { breathe } from './clock.mjs';
import { check, sleep } from './browser.mjs';
import { CHOICES, pickAmong, traits } from '../panel/art/pick.mjs';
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
    const page = await openPage('demo/index.html', { still: true, before: `window.setTimeout = ((late) => (job, ms) => late(job, ms))(window.setTimeout);${seed({}, { 4: [done(9, { outcome: 'failed' }), done(7, { outcome: 'failed', pane: 'p1' }), done(5)] })}` });
    const { open } = await page.evaluate(`import('/demo/fake.mjs').then(() => ({ open: true }))`);
    check(open, '');
    await page.evaluate('window.chat = false');
    await page.press('[data-bot="r4"]');
    await page.until(`document.querySelector('.over + .toast:not([hidden])')`, '치웠다고 알리지 않습니다');
    check(say((await page.town()).residents[3].notes) === 'failed1,failed1p1', '폴더만 열렸는데 실패를 치웁니다');
    await page.evaluate('window.chat = true');
    await page.press('[data-tab="notes"]');
    await page.press('[data-note="r4"] .line.is-failed');
    await sleep(100);
    check(say((await page.town()).residents[3].notes) === 'failed1', '연 대화의 실패만 치우지 않습니다');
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
    check(both.count === 2 && !village.readBy('r1', null).includes(both), '대화 하나만 열고 여러 대화의 실패를 치웁니다');
    village.clear('r1', [both]);
    check(!village.notes('r1').includes(both), '손으로 치울 수 없습니다');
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

  test('패널을 열 때 목록이 먼저 와도, 목록과 알림의 시각이 조금 달라도 실패를 놓치지 않는다', () => {
    const outcomes = (village) => village.notes('r1').map(({ outcome, count = 1 }) => `${outcome}${count}`).join();
    // The list says first that something ended, and the event says how.
    const village = made(['A']);
    village.roster('A', [{ key: 's', state: 'done', since: T, at: T }]);
    check(outcomes(village) === '', '전부터 끝나 있던 것이 쪽지가 됩니다');
    village.agent({ home: 'A', key: 's', pane: 'p', state: 'done', outcome: 'failed', since: T, at: T + 50 });
    village.agent({ home: 'A', key: 's', pane: 'p', state: 'done', outcome: 'failed', since: T, at: T + 90 });
    village.roster('A', [{ key: 's', state: 'done', since: T, at: T }]);
    check(outcomes(village) === 'failed1', `목록이 먼저 왔을 때 ${outcomes(village)}`);
    // What ended long ago is told again when the panel opens, and is no news.
    village.roster('A', [{ key: 'old', state: 'done', since: T - 3600000, at: T - 3600000 }]);
    village.agent({ home: 'A', key: 'old', pane: 'p', state: 'done', outcome: 'failed', since: T - 3600000, at: T });
    check(outcomes(village) === 'failed1', '오래전 일이 쪽지가 됩니다');
    for (const apart of [-1500, -5, 5, 1500]) {
      const other = made(['A']);
      other.agent({ home: 'A', key: 's', pane: 'p', state: 'work', since: T - 60000, at: T - 60000 });
      other.roster('A', [{ key: 's', state: 'done', since: T, at: T }]);
      check(outcomes(other) === 'null1', '끝난 줄 모릅니다');
      other.agent({ home: 'A', key: 's', pane: 'p', state: 'done', outcome: 'failed', since: T + apart, at: T + 1600 });
      other.collect(T + 5 * 86400000);
      check(outcomes(other) === 'failed1', `시각이 ${apart} 다를 때 ${outcomes(other)}`);
      check(Object.values(other.data.days).map(({ works }) => works?.r1).filter(Boolean).every(({ failed = 0, unknown = 0 }) => failed === 1 && unknown === 0), '그날의 수가 틀립니다');
    }
  });

  test('실패와 중단은 그 대화를 열었을 때만 읽은 것이다', () => {
    const village = made(['A']);
    for (const [n, outcome, pane] of [[100, 'failed'], [300, 'stopped'], [500, 'done'], [700, 'failed', 'p1'], [900, 'done', 'p2']]) village.agent({ ...work('A', n, outcome), pane });
    village.agent({ home: 'A', key: 'now', pane: 'p2', state: 'work', since: T, at: T });
    check(say(village.readBy('r1')) === 'done1,done1p2', `일하는 창문을 누르면 ${say(village.readBy('r1'))}`);
    check(say(village.readBy('r1', 'p1')) === 'failed1p1', `그 대화를 열면 ${say(village.readBy('r1', 'p1'))}`);
    check(say(village.readBy('r1', null)) === 'done1', `모르는 대화의 쪽지를 누르면 ${say(village.readBy('r1', null))}`);
    village.clear('r1', village.notes('r1'));
    check(!village.notes('r1').length, '손으로 치울 수 없습니다');
  });

  test('결과를 모르는 일이 한 시간에 마흔 건이 넘어도 하나가 실패였다고 알려지면 수가 늘지 않는다', () => {
    const village = made(['A']);
    for (let n = 0; n < 41; n += 1) {
      village.agent({ home: 'A', key: `k${n}`, pane: 'p', state: 'work', since: T + n * 5000 - 1000, at: T + n * 5000 - 1000 });
      village.roster('A', [{ key: `k${n}`, state: 'done', since: T + n * 5000, at: T + n * 5000 }]);
    }
    village.agent({ home: 'A', key: 'k40', pane: 'p', state: 'done', outcome: 'failed', since: T + 200000, at: T + 200000 });
    check(say(village.notes('r1').map(({ pane, ...note }) => note)) === 'null40,failed1', `쪽지가 ${say(village.notes('r1'))}`);
  });

  test('저장된 것의 자료형이 하나씩 틀려도 마을은 열리고 나머지는 그대로다', async () => {
    const village = made(['A', 'B', 'C']);
    village.tick(T);
    for (let n = 1; n < 6; n += 1) village.agent(work('A', n * 2, n % 2 ? 'done' : 'failed', 'p1'));
    village.letters([{ n: 1, id: 'm1', from: 'A', to: 'B', kind: 'ask', at: T }], T);
    village.letters([1, 2, 3].map((n) => ({ n, id: `m${n}`, from: n % 2 ? 'A' : 'B', to: n % 2 ? 'B' : 'A', kind: 'ask', at: T + n })), T);
    village.clear('r1', village.notes('r1').slice(0, 2), T);
    village.collect(T + 3 * 86400000);
    village.join('r3', 'new');
    village.rename('t2', '팀');
    village.plant(0, 'red', T);
    village.drop(['day'], T);
    Object.assign(village.data, { flowers: { red: 2 }, things: { 'sill:r1': 'red' }, mended: { at: T, how: 'some' }, greet: { n: 1, places: 1, day: village.data.day }, shown: 1, lots: ['garden'], missed: [4], moves: ['r1'], paper: { to: '2026-01-01' } });
    const whole = JSON.parse(JSON.stringify(village.data));
    const { migrate } = await import('../panel/migrate.mjs');
    const { lotsOf } = await import('../panel/rules.mjs');
    const places = [];
    (function walk(value, path) {
      if (path.length) places.push(path);
      if (value && typeof value === 'object' && path.length < 6) for (const name of Object.keys(value)) walk(value[name], [...path, name]);
    })(whole, []);
    check(places.length > 200, `${places.length}곳만 봅니다`);
    const wrongs = [];
    for (const path of places) if (path[0] !== 'version') for (const wrong of [null, 5, -1.5, 'x', true, [], {}, [null], { a: null }]) {
      await breathe();
      const saved = structuredClone(whole);
      saved.version = 1;
      path.slice(0, -1).reduce((at, name) => at[name], saved)[path.at(-1)] = wrong;
      try {
        const one = createVillage(migrate(saved));
        for (const ask of ['people', 'teams', 'talks', 'ties', 'pairs', 'moves', 'paper', 'choices', 'order', 'plots', 'things', 'inHand', 'guests', 'news', 'soon', 'taken', 'greeting', 'homes', 'unnamed']) one[ask]();
        lotsOf(one.data);
        one.tick(T + 5 * 86400000);
        one.agent(work('A', 100, 'failed', 'p1'));
        one.letters([5, 6].map((n) => ({ n, id: `m${n}`, from: 'A', to: 'B', kind: 'ask', at: T + n })), T + 6);
        one.collect(T + 9 * 86400000);
        one.dogGivesBack();
        one.drop(['day', 'night'], T + 9 * 86400000);
        one.boardSeen(T + 9 * 86400000);
        for (const { id } of one.people()) { one.readBy(id); one.reason(id); }
        if (path[0] !== 'residents' && one.data.residents.length !== 3) wrongs.push(`${path.join('.')}: 봇이 ${one.data.residents.length}`);
      } catch (error) { wrongs.push(`${path.join('.')} = ${JSON.stringify(wrong)}: ${error.stack.split('\n').slice(0, 2).join(' ')}`); }
    }
    check(!wrongs.length, `${wrongs.length}가지로 열리지 않습니다\n    ${wrongs.slice(0, 12).join('\n    ')}`);
  });

  test('모르는 손님이나 꽃, 모습이 저장되어 있어도 모든 탭이 열린다', async () => {
    const strange = { residents: NAMES.map((name, i) => ({ id: `r${i + 1}`, home: `home-${i}`, name: i ? name : 5, bot: true, look: i === 1 ? { ...pickAmong(name, traits(name), []), hat: 'zzz', colour: 7 } : i === 2 ? 'x' : pickAmong(name, traits(name), []), spot: 'zzz', team: i === 3 ? 't9' : undefined, notes: [done(5, { outcome: 'zzz' }), 7, { outcome: 'done' }] })),
      things: { square: 'zzz', 'sill:r1': 'red', 'sill:r9': 'red' }, flowers: { zzz: 2 }, beds: [{ colour: 'zzz', day: 'x' }, { colour: 'red', day: 'x' }], lots: ['zzz'], cleared: 30, guests: { here: [{ id: 'zzz', at: 'zzz', since: 1 }, { id: 'bee', at: 'zzz', since: 1 }], met: { zzz: { n: 1, day: 'x', last: 1, at: 'zzz' }, bee: { n: 2, day: 'x', last: 1, at: 'zzz' } } }, days: { x: 5, '2026-01-01': { works: 3, asks: { x: 1 }, built: ['zzz'], guests: ['zzz'], knocked: ['r9'], placed: { what: 'zzz', place: 'zzz' } } }, paper: { to: '2025-12-01' }, taken: { at: Date.now(), notes: [['r1', [done(5)]], ['zzz', []]] } };
    const page = await openPage('demo/index.html', { still: true, before: seed(strange) });
    for (const tab of ['village', 'notes', 'mail']) { await page.press(`[data-tab="${tab}"]`); await sleep(50); }
    await page.press('[data-tab="village"]');
    await page.press('[data-spot="board"]');
    await page.press('[data-open="album"]');
    check((await page.town()).residents.length === 6, '봇이 줄었습니다');
    return page;
  });

  test('일부를 읽지 못한 마을은 하루 동안 한 줄로 알린다', async () => {
    for (const [language, width] of [['ko', 350], ['en', 219]]) {
      const page = await openPage('demo/index.html', { language, width, still: true, before: seed({ mended: { at: Date.now(), how: 'some' }, residents: 5 }) });
      check((await page.text('.troubles')).includes(language === 'ko' ? '일부를 읽지 못했습니다' : 'couldn’t be read'), '알리지 않습니다');
      await page.noSideScroll('알림');
      await page.shot(`mended-${width}`);
      check(!page.problems.length, page.problems.join());
      await page.close();
    }
    const page = await openPage('demo/index.html', { still: true, before: seed({ mended: { at: Date.now() - 25 * 60 * MIN, how: 'some' } }) });
    check(await page.evaluate(`!document.querySelector('.troubles').textContent`), '다음 날에도 알립니다');
    return page;
  });

  test('봇 폴더의 위 폴더는 어떻게 적어도 봇의 집이 아니다', async () => {
    const { default: activate } = await import('../worker/worker.mjs');
    const asks = {};
    const paths = ['C:/u/.orca/bots/..//', 'C:/u/.orca/bots/.//', 'C:\\u\\.orca\\bots\\..\\\\', '/u/.orca/bots/..', '/u/.orca/bots/bot-1//', '/u/.orca/bots/..bot'];
    activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async () => ({ workspaces: paths.map((path, i) => ({ id: `${i}`, name: 'n', path })) }) } }, async () => '{}');
    check((await asks.places()).places.map(({ bot }) => Number(bot)).join('') === '000011', '봇의 집을 잘못 압니다');
  });

  test('여러 대화의 실패가 합쳐진 뒤 하나를 치워도, 남은 것은 저마다의 대화를 열 때까지 남는다', () => {
    for (const outcome of ['failed', 'stopped']) {
      const village = made(['A']);
      const near = (n) => ({ ...work('A', 0, outcome, `p${n}`), at: T + n * 5000, since: T + n * 5000 });
      for (let n = 1; n <= 20; n += 1) village.agent(near(n));
      const opened = village.readBy('r1', 'p1');
      for (const n of [21, 22]) village.agent(near(n));
      village.clear('r1', opened);
      village.clear('r1', village.readBy('r1', 'p3'));
      const panes = () => village.notes('r1').flatMap(({ works }) => works.map(([, , pane]) => pane));
      check(panes().includes('p2') && !panes().includes('p1'), `남은 것이 ${panes()}`);
      village.clear('r1', village.readBy('r1', 'p22'));
      check(!panes().includes('p22') && panes().includes('p2'), `그 뒤 남은 것이 ${panes()}`);
    }
  });

  test('알림에 끝난 시각이 없어도, 0.1에서 모르던 일이라도 실패였으면 실패로 남는다', async () => {
    const outcomes = (village) => { village.collect(T + 9 * 86400000); return village.notes('r1').map(({ outcome, count = 1 }) => `${outcome}${count}`).join(); };
    const failed = (more = {}) => ({ home: 'A', key: 's', pane: 'p', state: 'done', outcome: 'failed', since: null, at: T + 3000, ...more });
    for (const works of [false, true]) {
      const village = made(['A']);
      if (works) village.agent({ home: 'A', key: 's', pane: 'p', state: 'work', since: T - 60000, at: T - 60000 });
      village.roster('A', [{ key: 's', state: 'done', since: T, at: T }]);
      village.agent(failed());
      village.agent(failed({ at: T + 4000 }));
      check(outcomes(village) === 'failed1', `시각이 없는 알림에 ${outcomes(village)}`);
      village.clear('r1', village.notes('r1'));
      village.agent(failed({ at: T + 5000 }));
      check(outcomes(village) === '', '치운 실패가 되살아납니다');
    }
    const { migrate } = await import('../panel/migrate.mjs');
    const before = { version: 1, next: 2, cleared: 0, seen: { s: { done: true, at: T } }, residents: [{ id: 'r1', home: 'A', name: 'A', bot: true, notes: [{ outcome: null, at: T }] }] };
    const old = createVillage(migrate(before));
    old.agent(failed({ since: T, at: T + 50 }));
    check(outcomes(old) === 'failed1', `0.1의 모르던 일이 ${outcomes(old)}`);
    before.residents[0].notes = [{ outcome: null, at: null }, { outcome: 'failed', at: null }];
    check(migrate(before).residents[0].notes.length === 2, '시각이 없던 쪽지를 버립니다');
    // The mark of the first of so many is gone.
    const many = made(['A']);
    for (let n = 0; n < 41; n += 1) {
      many.agent({ home: 'A', key: `k${n}`, pane: 'p', state: 'work', since: T + n * 5000 - 1000, at: T + n * 5000 - 1000 });
      many.roster('A', [{ key: `k${n}`, state: 'done', since: T + n * 5000, at: T + n * 5000 }]);
    }
    for (const at of [T + 300000, T + 301000]) many.agent({ home: 'A', key: 'k0', pane: 'p', state: 'done', outcome: 'failed', since: T, at });
    check(many.notes('r1').map(({ outcome, count = 1 }) => `${outcome}${count}`).sort().join() === 'failed1,null40', `쪽지가 ${say(many.notes('r1'))}`);
  });

  test('다음 일을 시작한 뒤에야 앞의 일이 실패였다고 알려져도 한 번만 세고, 하고 있는 일을 끝났다고 하지 않는다', () => {
    for (const known of [true, false]) {
      const village = made(['A']);
      const event = (state, since, more) => village.agent({ home: 'A', key: 's', pane: 'p', state, since, at: since, ...more });
      if (known) event('work', T - 60000);
      village.roster('A', [{ key: 's', state: 'done', since: T, at: T }]);
      event('work', T + 100);
      for (const at of [T + 50, T + 200]) event('done', T + 5, { outcome: 'failed', at });
      check(say(village.notes('r1')) === 'failed1p', `쪽지가 ${say(village.notes('r1'))}`);
      event('done', T + 1500, { outcome: 'done' });
      check(say(village.notes('r1')) === 'failed1p,done1p', `다음 일이 끝난 뒤 ${say(village.notes('r1'))}`);
    }
  });

  test('시각 없이 끝났다던 일이 무엇이었는지 안 뒤, 바로 이어 끝난 다음 일은 다른 일이다', () => {
    const village = made(['A']);
    const event = (state, since, at, more) => village.agent({ home: 'A', key: 's', pane: 'p', state, since, at, ...more });
    event('work', T - 10000, T - 10000);
    village.roster('A', [{ key: 's', state: 'done', since: null, at: T }]);
    event('done', T - 3000, T + 100, { outcome: 'done' });
    village.clear('r1', village.notes('r1'));
    event('done', T + 10000, T + 10000, { outcome: 'failed' });
    check(say(village.notes('r1')) === 'failed1p', `쪽지가 ${say(village.notes('r1'))}`);
    village.clear('r1', village.notes('r1'));
    check(village.data.cleared === 2, `치운 수가 ${village.data.cleared}`);
  });

  test('모습의 칸이 빠졌어도 그릴 수 있다', async () => {
    const { drawBot } = await import('../panel/art/villager.mjs');
    const { drawHead, drawWindow } = await import('../panel/art/windows.mjs');
    const { draw } = await import('../panel/art/draw.mjs');
    for (const role of CHOICES.role) for (const whole of [{ ...pickAmong('A', traits('A'), []), role }]) for (const look of [{}, ...Object.keys(whole).map((part) => { const { [part]: _, ...rest } = whole; return rest; })]) {
      await breathe();
      const [{ look: mended }] = createVillage({ version: 2, next: 2, seen: {}, cleared: 0, residents: [{ id: 'r1', home: 'A', name: 'A', look, notes: [] }] }).people();
      drawBot(mended, 'day'); drawHead(mended); draw(mended);
      for (const state of ['work', 'wait', 'rest']) drawWindow(mended, state, 0);
    }
  });

  test('목록에만 끝난 시각이 없고 알림이 뒤에 와도 실패로 남는다', () => {
    for (const works of [false, true]) for (const late of [2000, 3000, 20000]) for (const outcome of ['failed', 'stopped']) {
      const village = made(['A']);
      if (works) village.agent({ home: 'A', key: 's', pane: 'p', state: 'work', since: T - 60000, at: T - 60000 });
      for (const more of [0, 10]) village.roster('A', [{ key: 's', state: 'done', since: null, at: T + late + more }]);
      for (const more of [50, 90]) village.agent({ home: 'A', key: 's', pane: 'p', state: 'done', outcome, since: T, at: T + late + more });
      village.collect(T + 3 * 86400000);
      check(say(village.notes('r1')) === `${outcome}1p`, `${late}ms 뒤 쪽지가 ${say(village.notes('r1'))}`);
    }
  });

  test('두 일의 시작, 목록, 결과가 어떤 차례와 시각으로 와도 실패와 중단은 사흘 뒤에도 한 장씩 남는다', async () => {
    const { logged } = await import('../panel/log.mjs');
    const wrongs = [];
    let ways = 0;
    // The first work ends at T, the second one begins and ends after it. Of both the event comes, and a list may.
    for (const gap of [100, 3000, 15000]) for (const takes of [2400, 5000, 90000]) for (const [first, second] of [['failed', 'done'], ['done', 'failed'], ['failed', 'stopped'], ['stopped', 'failed']]) {
      await breathe();
      const [began, ended] = [T + gap, T + gap + takes];
      const event = (state, since, at, more) => ({ kind: 'agent', at, event: { home: 'A', key: 's', pane: state === 'done' ? more.pane : 'p1', state, since, at, ...more } });
      const list = (state, since, at) => ({ kind: 'roster', at, event: { key: 's', state, since, at: since ?? at } });
      for (const start of [true, false]) for (const next of [true, false]) for (const lists of [[], [1], [2], [3], [1, 3], [2, 3]]) for (const noTime of ['', 'first list', 'second list', 'first event', 'second event']) for (const late of [0, 500, gap + 60, 61000]) {
        await breathe();
        const isMet = start || lists.includes(1); // before its result comes
        const isNext = next || lists.includes(2);
        // Only what nobody can know is left out. A result without a time, of an agent that was never heard of: it may be old.
        if (noTime === 'first event' && !isMet) continue;
        // One that comes when the next work has begun may be about that one.
        if (noTime === 'first event' && T + 40 + late >= began) continue;
        // The second result, when nothing told that there was a second work: it may be the first one told again.
        if (noTime === 'second event' && !isNext && !lists.includes(3)) continue;
        // One that comes a minute late, when nobody saw this work run: it may be old. Or when the next one is not known either.
        if (late === 61000 && !(start && isNext)) continue;
        // Two things wrong at once: no time in the list, and the result a minute late.
        if (noTime === 'first list' && lists.includes(1) && late === 61000) continue;
        const all = [
          start && event('work', T - 60000, T - 60000),
          lists.includes(1) && list('done', noTime === 'first list' ? null : T, T + 20),
          { ...event('done', noTime === 'first event' ? null : T, T + 40 + late, { outcome: first, pane: 'p1' }) },
          next && event('work', began, began + 5),
          lists.includes(2) && list('work', began, began + 10),
          lists.includes(3) && list('done', noTime === 'second list' ? null : ended, ended + 20),
          event('done', noTime === 'second event' ? null : ended, ended + 40, { outcome: second, pane: 'p2' }),
        ].filter(Boolean).sort((a, b) => a.at - b.at);
        for (const twice of [false, true, 'lists here', 'events here']) {
          let village = made(['A']);
          const tell = (to, those) => { for (const { kind, event: one } of those) if (kind === 'agent') to.agent(one); else to.roster('A', [one]); };
          if (typeof twice === 'boolean') tell(village, all.flatMap((one) => (twice ? [one, one] : [one])));
          else { // two panels: one heard no results, and both take over what the other one saved
            const [some, whole] = [1, 2].map(() => logged(createVillage(structuredClone(village.data))));
            tell(some, all.filter(({ kind, event: { state } }) => kind === 'roster' || state !== 'done'));
            tell(whole, all);
            const [first, last] = twice === 'lists here' ? [some, whole] : [whole, some];
            first.wrote(first.mark(), 1);
            last.adopt(structuredClone(first.data), [1]);
            first.adopt(structuredClone(last.data), [2, 1]);
            village = first;
          }
          village.collect(T + 3 * 86400000);
          const want = [first, second].filter((outcome) => outcome !== 'done').sort().join();
          const got = village.notes('r1').flatMap(({ outcome, count = 1 }) => Array(count).fill(String(outcome))).sort().join();
          ways += 1;
          if (got !== want) wrongs.push(`${got || '없음'} (바란 것 ${want}): ${JSON.stringify({ gap, takes, start, next, lists, noTime, late, twice })}`);
          else if (typeof twice === 'boolean' && village.data.cleared !== 2 - want.split(',').length) wrongs.push(`치운 수 ${village.data.cleared}: ${JSON.stringify({ gap, first, second, start, next, lists, noTime, late, twice })}`);
        }
      }
    }
    check(ways > 10000 && !wrongs.length, `${ways}가지 가운데 ${wrongs.length}가지가 틀립니다\n    ${wrongs.slice(0, 14).join('\n    ')}`);
  });
};
