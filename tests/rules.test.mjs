// What ties real work to the town. The rules stand in panel/rules.mjs, and these hold for every one of them.
import { check } from './browser.mjs';
import { goalAt, plan, shownOf } from '../panel/rules.mjs';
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
const lasting = ({ cleared, shown, ties, residents, teams }) => JSON.stringify({ cleared, shown, ties, teams, residents: residents.map(({ id, look, name }) => ({ id, look, name })) });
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
      for (let day = 5; day < 35; day += 1) {
        village.tick(noon(day));
        for (let i = 0; i < works; i += 1) work(village, 'a', noon(day) + i * MIN / 4);
      }
      return village.data;
    };
    check(lasting(lived(0)) === lasting(lived(100)), '일의 수가 마을에 남습니다');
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
};
