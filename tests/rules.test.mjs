// What ties real work to the town. The rules stand in panel/rules.mjs, and these hold for every one of them.
import { check } from './browser.mjs';
import { createOutings } from '../panel/outings.mjs';
import { goalAt, lotsOf, plan, shownOf } from '../panel/rules.mjs';
import { createVillage, emptyVillage } from '../panel/village.mjs';

const MIN = 60000;
const noon = (day) => new Date(2026, 0, day, 12).getTime();
const made = (homes = ['a', 'b', 'c']) => {
  const village = createVillage(emptyVillage());
  for (const home of homes) village.place({ home, name: home.toUpperCase(), bot: true, near: true });
  return village;
};
let key = 0;
function work(village, home, at, { outcome = 'done', pane } = {}) {
  key += 1;
  for (const state of ['work', 'done']) village.agent({ home, key: `k${key}`, pane, state, since: at, at, outcome });
}
const letter = (n, from, to, kind, at, of) => ({ n, id: `m${n}`, from, to, kind, at, of: of && `m${of}` });
// Everything the town keeps for good: what was built and joined, and how everybody looks. Numbers for the paper are none of it.
const lasting = ({ cleared, shown, ties, residents, teams, holds, stays }) => JSON.stringify({ cleared, shown, ties, teams, holds, stays, residents: residents.map(({ id, look, name }) => ({ id, look, name })) });
const frozen = (value) => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };

export default (test) => {
  test('화면이 묻는 것은 아무것도 바꾸지 않는다', () => {
    const village = made();
    village.tick(noon(5));
    village.letters([letter(1, 'a', 'b', 'ask', noon(5)), letter(2, 'b', 'a', 'answer', noon(5), 1), letter(3, 'a', 'b', 'ask', noon(5))], noon(5));
    work(village, 'a', noon(5));
    const again = createVillage(frozen(structuredClone(village.data)));
    for (let i = 0; i < 2; i += 1) for (const ask of ['people', 'bots', 'teams', 'moves', 'talks', 'ties', 'pairs', 'homes', 'unnamed']) again[ask]();
    for (const { id } of again.people()) { again.reason(id); again.doorOf(id); again.notes(id); }
    check(again.paper(noon(6)).fresh, '신문이 없습니다');
  });

  test('일을 많이 시켜도 남는 것은 같고, 쉬는 날은 아무것도 줄이지 않는다', () => {
    const lived = (works) => {
      const village = made();
      village.data.cleared = 3; // a place for a regular
      for (let day = 5; day < 35; day += 1) {
        village.tick(noon(day));
        for (let i = 0; i < works; i += 1) work(village, 'a', noon(day) + i * MIN / 4);
        village.tendPosts(true, noon(day));
      }
      return village.data;
    };
    check(lasting(lived(0)) === lasting(lived(100)), '일의 수가 마을에 남습니다');
    check(lived(100).holds[0].id === 'r1' && lived(100).stays.length === 1, '일이 단골을 정하는 데 듭니다');
    // The owner puts away one note on each of three days, whether it stands for one work or for a hundred.
    const put = (works) => {
      const village = made();
      for (let day = 5; day < 8; day += 1) {
        village.tick(noon(day));
        for (let i = 0; i < works; i += 1) work(village, 'a', noon(day) + i * MIN / 4);
        village.clear('r1', village.notes('r1'), noon(day) + 60 * MIN);
      }
      return village.data;
    };
    check(put(1).cleared === 3 && lasting(put(1)) === lasting(put(100)), '한 장에 묶인 일의 수가 마을을 더 키웁니다');
    const village = made();
    village.tick(noon(5));
    work(village, 'a', noon(5));
    village.clear('r1', village.notes('r1'), noon(5));
    const before = lasting(village.data);
    for (let day = 6; day < 60; day += 1) village.tick(noon(day));
    check(lasting(village.data) === before, '쉬는 동안 마을이 달라집니다');
  });

  test('늦게 알려진 옛 일은 새 쪽지의 시각과 대화를 바꾸지 않는다', () => {
    const village = made();
    work(village, 'a', noon(6), { pane: 'new' });
    work(village, 'a', noon(5), { pane: 'old' });
    check(village.notes('r1').map(({ at, pane, count = 1 }) => `${at === noon(6)} ${pane} ${count}`).join() === 'false old 1,true new 1', `쪽지가 ${JSON.stringify(village.notes('r1'))}`);
    work(village, 'a', noon(6) + 9 * MIN, { pane: 'later' });
    work(village, 'a', noon(6) + 5 * MIN, { pane: 'between' });
    const last = village.notes('r1').at(-1);
    check(last.count === 3 && last.at === noon(6) + 9 * MIN && last.pane === 'later', `묶은 쪽지가 ${JSON.stringify(last)}`);
  });

  test('읽는 동안 더해진 일은 그 대화와 함께 남고, 그사이 붙은 도움은 한 번만 잇는다', () => {
    const village = made();
    const ask = letter(1, 'b', 'a', 'ask', noon(5) - MIN);
    village.letters([ask], noon(5));
    work(village, 'a', noon(5), { pane: 'one' });
    let read = [...village.notes('r1')];
    village.letters([ask, letter(2, 'a', 'b', 'answer', noon(5), 1)], noon(5));
    village.clear('r1', read, noon(5));
    check(JSON.stringify(village.data.ties) === '{"r1 r2":1}' && !village.notes('r1').length, `이어진 집이 ${JSON.stringify(village.data.ties)}`);
    work(village, 'a', noon(5) + MIN, { pane: 'two' });
    read = [...village.notes('r1')];
    work(village, 'a', noon(5) + 2 * MIN, { pane: 'three' });
    village.clear('r1', read, noon(5));
    check(village.notes('r1').length === 1 && village.notes('r1')[0].pane === 'three', '남은 쪽지가 어느 대화인지 모릅니다');
    village.clear('r1', read, noon(5));
    check(village.data.cleared === 2 && village.notes('r1').length === 1, '같은 쪽지를 두 번 치웁니다');
    village.clear('nobody', read);
    village.clear('r1', []);
  });

  test('쪽지가 아무리 쌓여도 창턱에는 끝이 있고, 끝난 일의 수와 도운 봇은 남는다', () => {
    const village = made();
    for (let i = 0; i < 200; i += 1) work(village, 'a', noon(5) + i * 70 * MIN, { outcome: ['done', 'failed', null][i % 3] });
    const notes = village.notes('r1');
    check(notes.length === 20 && notes.reduce((sum, { count = 1 }) => sum + count, 0) === 200, `${notes.length}장에 일 ${notes.reduce((sum, { count = 1 }) => sum + count, 0)}개`);
    check(['done', 'failed', null].every((one) => notes.some(({ outcome }) => outcome === one)), '묶으면서 결과가 섞입니다');
    check(new Set(notes.map(({ n }) => n)).size === 20 && notes.every(({ at }, i) => !i || at >= notes[i - 1].at), '번호가 겹치거나 차례가 틀립니다');
  });

  test('봇을 알기 전에 온 부탁도 알게 되면 한 번만 세고, 번호가 처음부터 다시 시작해도 센다', () => {
    const village = made(['a']);
    const list = [letter(1, 'a', 'b', 'ask', noon(5)), letter(2, 'a', 'b', 'ask', noon(5))];
    village.letters(list, noon(5));
    village.place({ home: 'b', name: 'B', bot: true });
    for (let i = 0; i < 3; i += 1) village.letters(list, noon(5));
    check(village.pairs()[0]?.asks === 2 && !village.data.missed, `부탁이 ${JSON.stringify(village.pairs())}`);
    village.letters([letter(500, 'a', 'b', 'ask', noon(6))], noon(6));
    const restarted = [letter(1, 'a', 'b', 'ask', noon(7)), letter(2, 'b', 'a', 'ask', noon(7))];
    for (let i = 0; i < 3; i += 1) village.letters(restarted, noon(7));
    check(village.pairs()[0].asks === 5, `다시 시작한 뒤 ${village.pairs()[0].asks}번`);
    village.letters([letter(1, 'a', 'b', 'ask', noon(7))], noon(7)); // the newest one is of a chat that is not known any more
    check(village.pairs()[0].asks === 5, '덜 온 목록을 처음부터 다시 셉니다');
  });

  test('닫힌 사이 지워진 이 컴퓨터의 봇만 떠나고, 닿지 않는 컴퓨터의 봇과 프로젝트는 남는다', () => {
    const village = made(['a', 'b']);
    village.place({ home: 'far', name: 'Far', bot: true });
    village.place({ home: 'wt', name: 'shop' });
    work(village, 'b', noon(5));
    village.only(['x']);
    check(village.people().map(({ name, linked }) => `${name} ${linked}`).join() === 'B false,Far true,shop true', `남은 집이 ${village.people().map(({ name }) => name)}`);
  });

  test('다음에 지을 것과 남은 수는 어디서나 같다', () => {
    for (let n = 0; n <= 120; n += 1) {
      const lot = plan(n).find(({ next }) => next);
      const goal = goalAt(n);
      check(lot ? goal.id === lot.id && goal.left === lot.need - lot.done : n < 100 ? goal.id === 'lanterns' && goal.left === 100 - n : goal === null, `${n}장일 때 다음이 다릅니다`);
    }
    const village = createVillage({ ...emptyVillage(), cleared: 50 });
    check(shownOf(village.data) === 50, '있던 동네가 처음부터 다시 자랍니다');
  });

  test('다 된 자리는 하루에 하나씩 열리고, 다음 것은 천막으로 기다리며, 모은 수는 줄지 않는다', () => {
    const village = made();
    const put = (n, day) => { for (let i = 0; i < n; i += 1) { work(village, 'a', noon(day), { outcome: i % 2 ? 'done' : 'failed' }); village.clear('r1', village.notes('r1'), noon(day)); } };
    const says = () => lotsOf(village.data).filter(({ full, next }) => full || next).map(({ id, full, covered, done, need }) => `${id} ${full ? 'open' : covered ? 'covered' : `${done}/${need}`}`).join();
    village.tick(noon(5));
    put(2, 5);
    check(says() === 'garden 2/3', says());
    put(2, 5);
    check(says() === 'garden open,tree 1/5', says());
    put(12, 5);
    check(says() === 'garden open,tree covered' && village.data.cleared === 16, says());
    village.tick(noon(9)); // days later, one again
    check(says() === 'garden open,tree open,market covered', says());
    village.tick(noon(9));
    put(1, 9);
    check(says() === 'garden open,tree open,market covered', says());
    village.tick(noon(10));
    check(says() === 'garden open,tree open,market open,pond 3/8' && !village.data.shown, says());
    check(Object.values(village.data.days).map(({ built }) => built).join() === 'garden,tree,market', '신문에 실을 날이 다릅니다');
    const all = createVillage({ ...emptyVillage(), cleared: 98 });
    all.tick(noon(5));
    for (const day of [5, 6]) { work(all, 'x', noon(day)); all.clear('r1', all.notes('r1'), noon(day)); }
    check(shownOf(all.data) === 100, `등불이 ${shownOf(all.data)}장에서 멈춥니다`);
  });

  test('쉬는 봇은 여덟까지 밖에 나오고, 밤과 막 쉬기 시작했을 때는 집에 있으며, 앉은 자리를 옮기지 않는다', () => {
    const seat = createOutings();
    const time = noon(5);
    const bot = (id, more = {}) => ({ id, status: 'rest', away: false, note: null, since: null, ...more });
    const places = [{ id: 'garden', seats: 1 }, { id: 'square', seats: 2 }];
    const says = (people, where = places, hour = 'day') => [...seat(people, where, hour, { time })].map(([id, { place, seat: n }]) => `${id} ${place}${n}`).join();
    check(says([]) === '', '봇이 없는데 누가 나와 있습니다');
    check(says([bot('new', { note: 'done', since: time - 29 * MIN }), bot('old', { note: 'failed', since: time - 31 * MIN }), bot('work', { status: 'work' }), bot('gone', { away: true })]) === 'old garden0', '나오면 안 되는 봇이 나오거나 쪽지가 나들이를 막습니다');
    check(says([bot('old'), bot('new', { since: time })]) === 'old garden0,new square0', '쪽지를 치워도 나오지 않습니다');
    check(says([bot('old', { status: 'work' }), bot('new', { since: time }), bot('b')]) === 'new square0,b garden0', '남은 봇의 자리가 바뀝니다');
    check(says([bot('new'), bot('b')], places, 'night') === '', '밤에도 나와 있습니다');
    const many = Array.from({ length: 40 }, (_, i) => bot(`r${i}`));
    const wide = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, seats: 1 }));
    const out = says(many, wide).split(',');
    check(out.length === 8 && new Set(out.map((one) => one.split(' ')[1])).size === 8, `밖에 ${out}`);
  });

  test('읽는 사이에 쪽지가 합쳐져도 읽은 것이 새 쪽지로 되살아나지 않고, 많이 쌓인 창턱도 끝까지 줄며, 오래된 것부터 합친다', () => {
    const village = made();
    for (let i = 0; i < 20; i += 1) work(village, 'a', noon(1) + i * 70 * MIN);
    const read = [...village.notes('r1')];
    work(village, 'a', noon(4));
    village.clear('r1', read, noon(4));
    const works = village.notes('r1').reduce((sum, { count = 1 }) => sum + count, 0);
    check(village.data.cleared + works === 21, `치운 ${village.data.cleared}장과 남은 일 ${works}개가 21이 아닙니다`);
    const old = createVillage({ ...emptyVillage(), next: 2, residents: [{ id: 'r1', home: 'a', name: 'A', look: made().people()[0].look, notes: Array.from({ length: 52 }, (_, i) => ({ outcome: i % 3 ? 'done' : 'failed', at: noon(1) + i * 70 * MIN })) }] });
    work(old, 'a', noon(20));
    check(old.notes('r1').length === 20 && old.notes('r1').reduce((sum, { count = 1 }) => sum + count, 0) === 53, `52장이 ${old.notes('r1').length}장으로`);
    const mixed = made();
    work(mixed, 'a', noon(1));
    for (let i = 1; i <= 18; i += 1) work(mixed, 'a', noon(1) + i * 70 * MIN, { outcome: 'failed' });
    for (const i of [19, 21]) work(mixed, 'a', noon(1) + i * 70 * MIN);
    check(mixed.notes('r1')[0].outcome === 'done' && !mixed.notes('r1')[0].count, '멀리 떨어진 쪽지를 먼저 합칩니다');
  });

  test('도운 일은 그 일의 쪽지에만 붙고, 마을이 생기기 전의 답은 나중에 알게 되어도 도운 일이 아니다', () => {
    const village = made();
    work(village, 'a', noon(5) + 120 * MIN, { outcome: 'failed' });
    village.letters([], noon(5));
    village.letters([letter(1, 'b', 'a', 'ask', noon(5)), letter(2, 'a', 'b', 'answer', noon(5) + 1, 1)], noon(5));
    work(village, 'a', noon(5) + 60 * MIN);
    check(village.notes('r1').map(({ outcome, with: others }) => `${outcome} ${others ?? '-'}`).join() === 'done r2,failed -', `쪽지가 ${JSON.stringify(village.notes('r1'))}`);
    const late = made(['a']);
    const old = [letter(1, 'a', 'b', 'ask', noon(4)), letter(2, 'b', 'a', 'answer', noon(4), 1)];
    late.letters(old, noon(5));
    late.place({ home: 'b', name: 'B', bot: true });
    late.letters(old, noon(5));
    work(late, 'b', noon(5));
    late.clear('r2', late.notes('r2'), noon(5));
    check(!late.data.ties, '설치하기 전의 답으로 전구가 켜집니다');
  });

  test('시계가 뒤로 갔다 와도 날이 거듭 시작되지 않고, 기다리는 봇은 한 번만 세며, 뒤섞인 시각의 편지를 다시 세지 않는다', () => {
    const village = made();
    village.tick(noon(10));
    for (let i = 0; i < 20; i += 1) { work(village, 'a', noon(10), { outcome: i % 2 ? 'done' : 'failed' }); village.clear('r1', village.notes('r1'), noon(10)); }
    for (const day of [9, 10, 9, 10]) village.tick(noon(day));
    check(shownOf(village.data) === 7, `자리가 ${shownOf(village.data)}장까지 열립니다`);
    village.tick(noon(11));
    check(shownOf(village.data) === 13, '다음 날 열리지 않습니다');
    const waits = { key: 'w', state: 'wait', since: noon(11), at: noon(11) };
    village.agent({ home: 'a', ...waits });
    village.data.days = {};
    village.roster('a', [waits]);
    check(!Object.keys(village.data.days).length, '물을 때마다 다시 기다린다고 합니다');
    village.letters([letter(10, 'a', 'b', 'ask', noon(11) + 5000), letter(11, 'a', 'b', 'ask', noon(11) + 1000)], noon(11));
    village.letters([letter(10, 'a', 'b', 'ask', noon(11) + 5000)], noon(11));
    check(village.pairs()[0].asks === 2, `편지를 ${village.pairs()[0].asks}번 셉니다`);
  });

  const HOUR = 60 * MIN;
  const one = (outcome, ago, more = {}) => ({ outcome, at: noon(10) - ago, pane: 'p', ...more });
  const old = (notes, more = {}) => createVillage({ version: 2, next: 3, seen: {}, cleared: 0, residents: ['a', 'b'].map((home, i) => ({ id: `r${i + 1}`, home, name: home, look: made().people()[i].look, notes: i ? [] : notes })), ...more });

  test('강아지는 이틀이 지난 끝난 일만 거두고, 실패와 중단은 남기며, 마을은 치운 것과 똑같이 자란다', () => {
    const village = old([one('done', 48 * HOUR, { with: ['r2'] }), one('done', 48 * HOUR - MIN), one(null, 90 * HOUR), one('failed', 900 * HOUR), one('stopped', 900 * HOUR), one('done', 72 * HOUR)]);
    village.tick(noon(10));
    village.collect(noon(10));
    check(village.notes('r1').map(({ outcome }) => outcome).join() === 'done,failed,stopped', `남은 쪽지가 ${village.notes('r1').map(({ outcome }) => outcome)}`);
    check(village.data.cleared === 3 && JSON.stringify(village.data.ties) === '{"r1 r2":1}' && village.taken(noon(10)).all === 3 && village.taken(noon(10)).today && !village.taken(noon(11)).today, '치운 것과 다르게 셉니다');
    village.collect(noon(10));
    check(village.taken(noon(10)).all === 3, '거둘 것이 없는데 목록이 바뀝니다');
    village.collect(noon(10) + MIN);
    check(village.taken(noon(10)).all === 4, '같은 날 거둔 것을 잊습니다');
    village.tick(noon(11));
    check(village.paper(noon(11))?.taken === 4, `신문에 ${village.paper(noon(11))?.taken}장`);
  });

  test('되돌린 쪽지는 두 번 세지 않고, 강아지가 다시 거두지 않으며, 새 일과 섞이지 않고, 자란 것은 줄지 않는다', () => {
    const village = old([one('done', 50 * HOUR, { with: ['r2'] }), one('done', 60 * HOUR), one('done', 70 * HOUR)]);
    village.collect(noon(10));
    const before = lasting({ ...village.data, residents: [] });
    village.dogGivesBack();
    check(village.notes('r1').length === 3 && village.taken() === null, '되돌아오지 않습니다');
    village.collect(noon(12));
    check(village.notes('r1').length === 3, '되돌린 것을 다시 거둡니다');
    const read = [...village.notes('r1')];
    village.clear('r1', read, noon(12));
    village.giveBack([['r1', read], ['gone', read]]);
    village.giveBack([['r1', read]]);
    check(village.notes('r1').length === 3, '두 번 되돌리면 늘어납니다');
    village.clear('r1', village.notes('r1'), noon(12));
    check(lasting({ ...village.data, residents: [] }) === before, `마을이 ${lasting({ ...village.data, residents: [] })}`);
    const mixed = old([one('done', 1, { counted: true })]);
    work(mixed, 'a', noon(10));
    check(mixed.notes('r1').length === 2, '이미 센 쪽지에 새 일을 묶습니다');
    for (let i = 0; i < 40; i += 1) work(mixed, 'a', noon(10) + i * 70 * MIN);
    check(mixed.notes('r1').filter(({ counted }) => counted).length === 1, '합치면서 센 것과 아닌 것이 섞입니다');
  });

  test('0.1에서 온 마을은 첫날 한 번 인사하고 하루에 한 곳씩 열며, 새 마을에는 인사도 새 소식도 없다', () => {
    const notes = (i) => Array.from({ length: i < 10 ? 3 : 2 }, (_, n) => one(n === 1 && i % 5 === 0 ? 'failed' : 'done', (100 + i * 5 + n) * HOUR));
    const village = createVillage({ version: 2, next: 22, seen: {}, cleared: 0, residents: Array.from({ length: 21 }, (_, i) => ({ id: `r${i + 1}`, home: `h${i}`, name: `${i}`, look: made().people()[0].look, notes: notes(i) })) });
    check(village.greeting() === null, '거두기 전에 인사합니다');
    village.tick(noon(10));
    village.collect(noon(10));
    check(JSON.stringify(village.greeting()) === '{"n":47,"places":6}' && village.people().filter(({ note }) => note === 'failed').length === 5, `인사가 ${JSON.stringify(village.greeting())}`);
    check(village.news().lots.join() === 'garden', `새 소식이 ${JSON.stringify(village.news())}`);
    const open = () => lotsOf(village.data).filter(({ full }) => full).length;
    const days = [open()];
    for (let day = 11; day < 17; day += 1) { village.tick(noon(day)); days.push(open()); }
    check(days.join() === '1,2,3,4,5,6,6', `자리가 ${days}`);
    village.greeted();
    village.boardSeen();
    check(village.greeting() === null && !village.news().lots.length, '본 것이 남습니다');
    check(JSON.stringify(createVillage(structuredClone(village.data)).data) === JSON.stringify(village.data), '다시 열면 바뀝니다');
    const fresh = createVillage(emptyVillage());
    for (const home of ['a', 'b']) fresh.place({ home, name: home, bot: true });
    fresh.letters([letter(1, 'a', 'b', 'ask', noon(9))], noon(10));
    check(fresh.news().asks === 0 && !fresh.data.greet, '처음부터 새 소식이 있습니다');
    fresh.letters([letter(1, 'a', 'b', 'ask', noon(9)), letter(2, 'a', 'b', 'ask', noon(10))], noon(10));
    check(fresh.news().asks === 1, '새 부탁을 모릅니다');
  });

  test('대화를 열면 그 대화의 쪽지만 읽은 것이고, 어느 대화인지 모르는 것은 창문을 눌렀을 때만 함께 읽는다', () => {
    const village = old([one('done', 3), one('failed', 2, { pane: 'q' }), { outcome: 'done', at: noon(10) - 1 }]);
    const says = (pane) => village.readBy('r1', pane).map(({ pane: where }) => where ?? '-').join();
    check(says('p') === 'p' && says('q') === 'q' && says(null) === '-', '줄을 눌렀을 때 읽은 것이 다릅니다');
    check(says(undefined) === '-', `창문을 눌렀을 때 ${says(undefined)}`);
    village.agent({ home: 'a', key: 'k', pane: 'q', state: 'wait', since: 1, at: 1 });
    check(says(undefined) === 'q,-', `기다리는 창문을 눌렀을 때 ${says(undefined)}`);
  });
};
