// Which bot is the regular of which place, and for how many days: panel/stays.mjs, without a screen.
import assert from 'node:assert/strict';
import { check } from './browser.mjs';
import { mend } from '../panel/migrate.mjs';
import { emptyVillage } from '../panel/village.mjs';
import { agree, choose, daysOf, deal, EMPTY, holdOf, news, seen, stageOf, stayOf } from '../panel/stays.mjs';

const D = (n) => new Date(Date.UTC(2027, 0, n)).toISOString().slice(0, 10);
const PLACES = ['garden', 'tree', 'market', 'pond', 'umbrella', 'clock', 'returns', 'glasshouse', 'gossip'];
const GARDEN = ['garden'];
// spots: number of a bot to the place it was given in 0.2
const town = (n, spots = {}) => ({ residents: Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, home: `h${i + 1}`, ...(spots[i + 1] && { spot: spots[i + 1] }) })) });
const look = (data, n, open = PLACES, gifts) => { agree(data, D(n), open); deal(data, D(n), open, gifts); };
const pick = (data, place, what, n, open = PLACES) => choose(data, place, typeof what === 'number' ? { id: `r${what}`, home: `h${what}` } : what, D(n), open);
const days = (data, place, i, n) => daysOf(data, place, `r${i}`, D(n));
const alone = (data) => {
  const ids = data.holds.map(({ id }) => id).filter(Boolean);
  check(new Set(data.holds.map(({ place }) => place)).size === data.holds.length && new Set(ids).size === ids.length, `한 자리에 둘이거나 한 봇이 두 자리입니다: ${JSON.stringify(data.holds)}`);
};

export default (test) => {
  test('저절로 정하면 하루에 한 곳씩 이사 온 순서로 맡고, 푯말이 자라는 날은 설계에 적은 대로다', () => {
    const lived = (n) => {
      const data = town(n);
      const quiet = [];
      const at = [];
      for (let i = 1; i <= 34; i += 1) {
        look(data, i, PLACES.slice(0, i < 10 ? 7 : i < 20 ? 8 : 9));
        alone(data);
        const list = news(data, D(i));
        if (!list.length) quiet.push(i);
        seen(data, list);
        if (i === 10 || i === 30) at.push(data.holds.map(({ place, id }) => stageOf(daysOf(data, place, id, D(i)))).join(''));
      }
      return { data, quiet, at };
    };
    const nine = lived(9);
    assert.deepEqual([nine.at, nine.quiet], [['32222221', '555444443'], [17, 25, 26]]);
    assert.deepEqual(nine.data.holds.map(({ place, id }) => `${place} ${id}`), PLACES.map((place, i) => `${place} r${i + 1}`));
    assert.deepEqual([lived(3).quiet.filter((i) => i <= 30).length, lived(1).quiet.filter((i) => i <= 30).length], [15, 25]);
    assert.equal(lived(40).data.holds.length, 9);
    const none = town(0);
    look(none, 1);
    assert.deepEqual([none.holds, none.stays], [[], []]);
    const ten = town(10);
    ten.residents.reverse(); // r10 comes after r9, however they stand
    for (let i = 1; i <= 9; i += 1) look(ten, i);
    assert.equal(holdOf(ten, 'gossip').id, 'r9');
  });

  test('한 달을 닫아 두어도 날수가 따라오고, 소식은 자리마다 마지막 하나이며, 단골은 한 곳만 새로 정한다', () => {
    const data = town(3);
    look(data, 1);
    look(data, 1);
    assert.equal(data.holds.length, 1);
    look(data, 31);
    assert.deepEqual([data.holds.length, days(data, 'garden', 1, 31)], [2, 31]);
    assert.deepEqual(news(data, D(31)), [{ place: 'garden', id: 'r1', stage: 5 }, { place: 'tree', id: 'r2', stage: 1 }]);
  });

  test('시계를 조금이나 많이 되돌려도 두 번 세지 않고, 앞선 시계 때 정한 단골도 0일째로 멈추지 않는다', () => {
    for (const far of [10, 40, 400]) {
      const data = town(1);
      for (const n of [1, far, 1, 5]) look(data, n);
      assert.equal(days(data, 'garden', 1, 5), 5);
      look(data, far);
      assert.equal(days(data, 'garden', 1, far), far);
    }
    for (const far of [20, 400, 3000]) { // it began while the clock was ahead
      const data = town(3);
      for (const n of [far, 1, 2]) look(data, n);
      assert.equal(days(data, 'garden', 1, 2), 2, `${far}일에 정한 단골이 ${days(data, 'garden', 1, 2)}일째`);
      assert.equal(data.holds.length, 3); // and the village goes on giving
      look(data, 9);
      assert.equal(days(data, 'garden', 1, 9), 9);
    }
    const data = town(2); // it was changed then, and changed back
    look(data, 400);
    pick(data, 'garden', 2, 400);
    look(data, 1);
    pick(data, 'garden', 1, 1);
    look(data, 60);
    assert.equal(days(data, 'garden', 1, 60), 60);
  });

  test('시계가 잠깐 뒤로 갔다 오면 날수가 그대로 돌아오고, 뒤로 간 채 내보내거나 들여도 늘지 않는다', () => {
    for (const back of [-1, -60, -365, -2500]) {
      const data = town(3);
      for (const n of [1, 2, 3]) look(data, n);
      for (const n of [3 + back, 3 + back, 3, 4]) look(data, n);
      alone(data);
      assert.deepEqual([1, 2, 3].map((i) => days(data, PLACES[i - 1], i, 4)), [4, 3, 2], `${back}일`);
      look(data, 40);
      assert.equal(days(data, 'garden', 1, 40), 40);
    }
    for (const act of ['그대로', '내보냄', '들임']) { // 60 days were over, then it was in again for one
      const data = town(1, { 1: 'pond' });
      look(data, 1);
      look(data, 60);
      for (const [away, n] of [[true, 60], [true, 100], [false, 101], ...(act === '내보냄' ? [[true, 50]] : act === '들임' ? [[true, 50], [false, 50]] : [[false, 50]]), [false, 101]]) { data.residents[0].away = away; look(data, n); }
      assert.equal(days(data, 'pond', 1, 101), 61, act);
      look(data, 103);
      assert.equal(days(data, 'pond', 1, 103), 63, act);
    }
  });

  test('시계가 앞선 사이 하루 들였다 내보낸 단골은 그전에 지낸 날수를 잃지 않는다', () => {
    const data = town(1, { 1: 'pond' });
    for (const [away, n] of [[false, 1], [false, 10], [true, 10], [false, 71], [true, 71], [true, 31], [false, 31]]) { data.residents[0].away = away; look(data, n); }
    assert.equal(days(data, 'pond', 1, 31), 11);
  });

  test('시계가 뒤로 간 사이에 맡은 단골도 돌아온 날부터 센다', () => {
    const data = town(2);
    look(data, 100);
    look(data, 40);
    assert.equal(holdOf(data, 'tree').id, 'r2');
    look(data, 100);
    look(data, 101);
    assert.deepEqual([days(data, 'garden', 1, 101), days(data, 'tree', 2, 101)], [2, 2]);
  });

  test('시계가 뒤로 간 사이 내보내거나 두지 않기로 해도 쌓은 날수는 돌아오고, 자리를 비운 사이 늘지 않는다', () => {
    for (const [last, back] of [[30, -1], [30, 25], [10, 5]]) for (const how of ['away', 'none']) {
      const data = town(1, { 1: 'pond' });
      for (const n of [1, last, back]) look(data, n);
      if (how === 'away') data.residents[0].away = true; else pick(data, 'pond', 'none', back);
      look(data, back);
      look(data, last);
      assert.equal(days(data, 'pond', 1, last), last, `${last}일, ${back}일로, ${how}`);
      look(data, last + 5);
      if (how === 'away') data.residents[0].away = false; else pick(data, 'pond', 1, last + 5);
      look(data, last + 5);
      assert.equal(days(data, 'pond', 1, last + 5), last + 1);
    }
    const data = town(1, { 1: 'pond' }); // it was away, and in only while the clock was behind
    for (const [away, n] of [[false, 1], [false, 10], [true, 10], [true, 20], [false, 15], [true, 14], [true, 20]]) { data.residents[0].away = away; look(data, n); }
    assert.equal(days(data, 'pond', 1, 20), 10);
  });

  test('시계가 앞섰다 돌아온 날 내보내거나 두지 않기로 해도 날수가 뛰지 않고, 다음 봇은 다음 날 맡는다', () => {
    for (const how of ['away', 'none']) {
      const data = town(2);
      for (const n of [1, 2, 3, 30, 3]) look(data, n, GARDEN);
      if (how === 'away') data.residents[0].away = true; else pick(data, 'garden', 'none', 3, GARDEN);
      for (const n of [3, 3, 4]) look(data, n, GARDEN);
      assert.equal(days(data, 'garden', 1, 4), 3, how);
      assert.equal(holdOf(data, 'garden').id, how === 'away' ? 'r2' : null);
      for (let n = 5; n <= 31; n += 1) look(data, n, GARDEN);
      assert.equal(days(data, 'garden', 1, 31), 3, how);
    }
  });

  test('앞선 시계 때 정한 것은 날마다 열며 그날이 와도 날수가 뛰거나 멈추지 않는다', () => {
    const data = town(2);
    look(data, 20, GARDEN);
    for (let n = 1; n <= 25; n += 1) { look(data, n, GARDEN); assert.equal(days(data, 'garden', 1, n), n); }
    const none = town(1, { 1: 'pond' });
    look(none, 1);
    look(none, 30);
    pick(none, 'pond', 'none', 30);
    look(none, 1);
    pick(none, 'pond', 1, 1);
    look(none, 3);
    pick(none, 'pond', 'none', 3);
    for (let n = 3; n <= 33; n += 1) { look(none, n); assert.equal(days(none, 'pond', 1, n), 3, `${n}일`); }
  });

  test('나중에 저절로 정하기로 돌린 것도 늦게 알려진 옛 선택이 덮지 않고, 어긋난 저장에도 날수가 0보다 작지 않다', () => {
    const data = town(3, { 1: 'pond' });
    look(data, 1);
    look(data, 3);
    pick(data, 'pond', 'auto', 3);
    assert.equal(pick(data, 'pond', 2, 2), false);
    const odd = town(1, { 1: 'pond' });
    odd.stays = [{ place: 'pond', id: 'r1', days: 1, till: D(10), run: 99, told: 0 }];
    look(odd, 1);
    assert.equal(days(odd, 'pond', 1, 1), 1);
  });

  test('시계가 앞섰을 때 멈춘 날수는 돌아온 날에 맞고, 새 단골도 바로 다시 생긴다', () => {
    const data = town(1, { 1: 'pond' });
    look(data, 1);
    look(data, 10);
    for (const [away, n] of [[true, 30], [true, 10], [false, 10]]) { data.residents[0].away = away; look(data, n); }
    for (const n of [10, 12, 29, 30, 31, 45]) { look(data, n); assert.equal(days(data, 'pond', 1, n), n); }
    for (const far of [5, 30]) {
      const more = town(3);
      for (const n of [1, far, 2]) look(more, n);
      assert.equal(more.holds.length, 3, `${far}일로 갔다 오니 새 단골이 없습니다`);
    }
  });

  test('늦게 알려진 옛 선택은 나중에 고른 것을 덮지 않고, 그 사이 저절로 맡은 단골의 날수도 남긴다', () => {
    for (const what of [2, 'none']) {
      const data = town(3);
      look(data, 1);
      pick(data, 'pond', what, 2);
      look(data, 7);
      const was = structuredClone(data);
      assert.equal(pick(data, 'pond', 1, 1), false);
      assert.deepEqual(data, was);
    }
    const auto = town(2);
    look(auto, 2, GARDEN);
    look(auto, 7, GARDEN);
    pick(auto, 'garden', 2, 1, GARDEN);
    look(auto, 7, GARDEN);
    assert.deepEqual([holdOf(auto, 'garden').id, days(auto, 'garden', 1, 7)], ['r2', 6]);
    const ahead = town(2); // chosen while the clock was ahead: the owner can choose anew
    look(ahead, 30);
    pick(ahead, 'pond', 2, 30);
    look(ahead, 1);
    assert.equal(pick(ahead, 'pond', 1, 1), true);
  });

  test('0.2에서 내보내 둔 단골은 들인 날이 1일째다', () => {
    const data = town(1, { 1: 'pond' });
    data.residents[0].away = true;
    look(data, 1);
    data.residents[0].away = false;
    look(data, 10);
    assert.equal(days(data, 'pond', 1, 10), 1);
  });

  test('하루에 여러 번 바꿔도 하루는 한 번만 세고, 다시 고르면 멈춘 날수에서 이어진다', () => {
    const data = town(2, { 2: 'pond' });
    look(data, 1);
    for (const i of [1, 2]) pick(data, 'pond', i, 1);
    alone(data);
    assert.equal(days(data, 'pond', 2, 1), 1);
    look(data, 5);
    assert.equal(days(data, 'pond', 2, 5), 5);
    pick(data, 'pond', 1, 5);
    look(data, 9);
    pick(data, 'pond', 2, 9);
    assert.deepEqual([days(data, 'pond', 2, 9), days(data, 'pond', 1, 9)], [6, 6]);
    seen(data, news(data, D(9)));
    look(data, 10);
    check(!news(data, D(10)).some(({ place }) => place === 'pond'), '이미 본 것이 다시 소식입니다');
  });

  test('직접 정한 자리는 0.2처럼 적고, 0.2에서 바꾼 단골을 따르며, 전 단골의 날수는 마지막으로 본 날에 멈춘다', () => {
    const data = town(3, { 1: 'pond' });
    look(data, 1);
    assert.deepEqual([holdOf(data, 'pond').by, days(data, 'pond', 1, 1), holdOf(data, 'garden').id], ['hand', 1, 'r2']);
    delete data.residents[0].spot;
    data.residents[1].spot = 'pond';
    look(data, 6);
    alone(data);
    assert.deepEqual([holdOf(data, 'pond').id, days(data, 'pond', 1, 6), days(data, 'pond', 2, 6)], ['r2', 1, 1]);
    delete data.residents[1].spot;
    look(data, 7);
    assert.notEqual(holdOf(data, 'pond')?.by, 'hand');
  });

  test('고른 봇이 사라졌거나 그 번호가 다른 봇이거나 자리가 서 있지 않으면 아무것도 바꾸지 않는다', () => {
    const data = town(3, { 1: 'pond' });
    data.residents[2].away = true;
    look(data, 1);
    const was = structuredClone(data);
    assert.equal(choose(data, 'pond', { id: 'r2', home: 'other' }, D(2), PLACES), false);
    assert.equal(pick(data, 'pond', 7, 2), false);
    assert.equal(pick(data, 'pond', 3, 2), false);
    assert.equal(pick(data, 'tree', 2, 2, ['garden', 'pond']), false);
    assert.deepEqual(data, was);
    delete data.residents[1].home; // of 0.1, not linked yet
    assert.equal(choose(data, 'pond', { id: 'r2', home: null }, D(2), PLACES), true);
  });

  test('떠난 봇은 단골로 돌아오지 않고, 그 봇의 날수도 남지 않는다', () => {
    const data = town(3, { 1: 'pond' });
    look(data, 1);
    data.residents[0].left = true;
    data.residents[1].spot = 'pond';
    look(data, 3);
    alone(data);
    assert.deepEqual([holdOf(data, 'pond').id, stayOf(data, 'pond', 'r1'), data.residents[0].spot], ['r2', undefined, undefined]);
    data.residents.splice(1, 1);
    look(data, 4);
    assert.equal(stayOf(data, 'pond', 'r2'), undefined);
    const merged = town(2, { 2: 'tree' }); // a place that does not stand in the village of another panel
    look(merged, 1, ['garden', 'market']);
    assert.deepEqual([holdOf(merged, 'tree'), holdOf(merged, 'garden').id], [undefined, 'r1']);
  });

  test('내보내면 푯말과 날수가 멈추고, 저절로 정한 자리는 다음 날 다른 봇이, 직접 정한 자리는 그 봇을 기다린다', () => {
    const data = town(2);
    look(data, 1, GARDEN);
    look(data, 2, GARDEN);
    data.residents[0].away = true;
    look(data, 2, GARDEN);
    assert.deepEqual([holdOf(data, 'garden').id, holdOf(data, 'garden').from, news(data, D(2)).length], ['r1', null, 0]);
    look(data, 3, GARDEN);
    assert.deepEqual([holdOf(data, 'garden').id, days(data, 'garden', 1, 3)], ['r2', 2]);
    const back = town(2); // in again on the same day
    look(back, 1, GARDEN);
    for (const away of [true, false]) { back.residents[0].away = away; look(back, 1, GARDEN); }
    look(back, 2, GARDEN);
    assert.deepEqual([holdOf(back, 'garden').id, days(back, 'garden', 1, 2)], ['r1', 2]);
    const hand = town(1, { 1: 'pond' });
    look(hand, 1);
    hand.residents[0].away = true;
    look(hand, 1);
    look(hand, 9);
    assert.equal(holdOf(hand, 'pond').id, 'r1');
    for (const away of [false, true, false]) { hand.residents[0].away = away; look(hand, 10); }
    assert.deepEqual([days(hand, 'pond', 1, 10), days(hand, 'pond', 1, 11)], [2, 3]);
  });

  test('다른 패널에 늦게 알려진 바꾸기는 바꾼 날부터 센다', () => {
    const data = town(2, { 1: 'pond' });
    look(data, 1);
    look(data, 4);
    pick(data, 'pond', 2, 2);
    look(data, 4);
    assert.deepEqual([days(data, 'pond', 1, 4), days(data, 'pond', 2, 4)], [2, 3]);
  });

  test('단골을 두지 않기로 한 자리는 비워 두고, 저절로 정하기로 돌리면 다시 맡긴다', () => {
    const data = town(3);
    look(data, 1);
    pick(data, 'tree', 'none', 1);
    look(data, 2);
    assert.deepEqual([holdOf(data, 'tree').by, holdOf(data, 'market').id], ['none', 'r2']);
    pick(data, 'tree', 'auto', 2);
    look(data, 3);
    assert.equal(holdOf(data, 'tree').id, 'r3');
    pick(data, 'garden', 2, 3);
    alone(data);
    pick(data, 'garden', 'auto', 3);
    assert.deepEqual([holdOf(data, 'garden').by, data.residents.some(({ spot }) => spot)], ['auto', false]);
  });

  test('빈집지기는 물건을 두고 간 첫 손님이고 바뀌지 않으며, 창문이 하나라도 있으면 없다', () => {
    const data = town(0);
    look(data, 1, [], []);
    assert.equal(data.holds.length, 0);
    look(data, 2, [], ['squirrel', 'bee']);
    look(data, 30, [], ['bee', 'squirrel']);
    assert.deepEqual([daysOf(data, EMPTY, 'squirrel', D(30)), news(data, D(30))], [29, [{ place: EMPTY, id: 'squirrel', stage: 5 }]]);
    data.residents.push({ id: 'r1', home: 'h1' });
    look(data, 31, GARDEN, ['squirrel']);
    check(!news(data, D(31)).some(({ place }) => place === EMPTY), '봇이 이사 왔는데 빈집지기가 있습니다');
    data.residents[0].away = true;
    look(data, 40, GARDEN, ['squirrel']);
    assert.equal(daysOf(data, EMPTY, 'squirrel', D(40)), 30);
    const left = town(1); // its window stays until its notes are read, so there is no empty house
    left.residents[0].left = true;
    look(left, 1, [], ['bee']);
    assert.equal(holdOf(left, EMPTY), undefined);
  });

  test('저장한 것이 어긋나 있어도 열리고, 고친 뒤에는 그대로다', () => {
    const data = town(3, { 2: 'pond', 3: 'pond' }); // two with one spot
    data.holds = [{ place: 'garden', id: 'r1', by: 'auto', from: D(1) }, { place: 'garden', id: 'r2', by: 'auto', from: D(1) }, { place: 'tree', id: 'r1', by: 'auto', from: D(1) }];
    look(data, 3);
    alone(data);
    assert.deepEqual([holdOf(data, 'garden').id, days(data, 'garden', 1, 3), holdOf(data, 'pond').id], ['r1', 3, 'r3']);
    const was = structuredClone(data);
    look(data, 3);
    assert.deepEqual(data, was);
  });

  test('서로 맞지 않는 저장도 멈추지 않고 열리며, 날수가 0보다 적어지지 않는다', () => {
    const open = (more) => { const data = mend({ ...emptyVillage(), ...town(2), ...more }); look(data, 2, GARDEN); news(data, D(2)); return data; };
    open({ holds: [{ place: 'garden', id: null, by: 'none', from: D(1) }] });
    open({ holds: [{ place: 'garden', id: '', by: 'auto', from: null }] });
    const data = mend({ ...emptyVillage(), ...town(1, { 1: 'garden' }), holds: [{ place: 'garden', id: 'r1', by: 'hand', from: null }], stays: [{ place: 'garden', id: 'r1', days: 0, till: D(10), told: 0 }] });
    look(data, 1, GARDEN);
    check(data.stays.every(({ days, back }) => days >= 0 && !(back?.days < 0)), JSON.stringify(data.stays));
  });

  test('아무렇게나 바꾼 마을 사천 개에서 한 자리에 단골은 하나이고, 날수는 지난 날보다 많지 않으며, 다시 보아도 그대로다', () => {
    let x = 7;
    const r = (n) => { x = (x * 48271) % 2147483647; return x % n; };
    for (let k = 0; k < 4000; k += 1) {
      const data = town(1 + r(5));
      let now = 1;
      if (k % 2) data.odd = true; // its clock goes back for a moment now and then
      for (let step = 0; step < 25; step += 1) {
        const what = r(7);
        const bot = data.residents[r(data.residents.length)];
        const open = PLACES.slice(0, 3 + (now > 20));
        const place = open[r(open.length)];
        if (what < 3) now += r(4);
        else if (what === 3) bot.away = !bot.away;
        else if (what === 4) choose(data, place, { id: bot.id, home: bot.home }, D(now), open);
        else if (what === 5) choose(data, place, ['auto', 'none'][r(2)], D(now), open);
        else { for (const one of data.residents) if (one.spot === place) delete one.spot; bot.spot = place; } // as 0.2 does
        if (data.odd && data.asOf && !r(4)) { look(data, now - 1 - r(90), open); alone(data); }
        look(data, now, open);
        alone(data);
        if (data.dealt === D(now)) { const was = structuredClone(data); look(data, now, open); assert.deepEqual(data, was); }
        for (const { place: at, id } of data.stays) check(daysOf(data, at, id, D(now)) <= now, `${now}일에 ${daysOf(data, at, id, D(now))}일째`);
        for (const { place: at, id, from } of data.holds) if (from) check(daysOf(data, at, id, D(now)) > 0, '0일째인 단골이 있습니다');
      }
    }
  });
};
