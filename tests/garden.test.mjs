// Flowers, things, who rests where, what is built next, and the animals that drop by.
import { check } from './browser.mjs';
import { pickAmong, traits } from '../panel/art/pick.mjs';
import { skiesSince } from '../panel/app.mjs';
import { GUEST_IDS } from '../panel/guests.mjs';
import { createOutings, sideBySide } from '../panel/outings.mjs';
import { LOTS, dayOf, lotsOf, orderOf, plan } from '../panel/rules.mjs';
import { createVillage, emptyVillage } from '../panel/village.mjs';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const noon = (day) => new Date(2026, 0, day, 12).getTime();
const resident = (id, name, more = {}) => ({ id, home: `home-${id.slice(1) - 1}`, name, bot: true, look: pickAmong(name, traits(name), []), notes: [], ...more });
const made = (names = [], more = {}) => createVillage({ ...emptyVillage(), next: names.length + 1, residents: names.map((name, i) => resident(`r${i + 1}`, name)), ...more });
const ids = (list) => list.map(({ id }) => id).join();
const here = (village) => village.guests().here;
const seed = (data) => `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('village', ${JSON.stringify(JSON.stringify({ version: 1, next: 1, residents: [], seen: {}, cleared: 0, ...data }))}); }`;

export default (test, openPage) => {
  test('심은 꽃은 날짜가 두 번 바뀌면 피고, 시계를 되돌려도 다시 닫히지 않으며, 꺾어 옮겨도 수가 맞는다', () => {
    const village = made(['A'], { cleared: 3 });
    const left = (time) => village.plots(time).map((one) => one && one.left).join();
    village.tick(noon(5));
    village.plant(0, 'red', noon(5));
    village.plant(0, 'white', noon(5));
    village.plant(2, 'sky', noon(5) + 11 * HOUR);
    check(left(noon(5)) === '2,,2' && village.plots(noon(5))[0].colour === 'red', `심은 날 ${left(noon(5))}`);
    village.put('red', 'garden', 0, noon(5));
    check(!village.things().garden, '피지 않은 꽃을 꺾습니다');
    village.tick(noon(6));
    check(left(noon(6)) === '1,,1', `다음 날 ${left(noon(6))}`);
    village.tick(noon(7) - 11 * HOUR);
    check(left(noon(7)) === '0,,0' && left(noon(3)) === '0,,0', '두 번째 날에 피지 않거나 다시 닫힙니다');
    village.put('red', 'garden', 0, noon(7));
    village.put('sky', 'garden', 2, noon(7));
    check(village.things().garden === 'sky' && JSON.stringify(village.inHand().flowers) === '[["red",1]]' && left(noon(7)) === ',,', '바꾼 꽃을 잃습니다');
    village.put('red', 'sill:r1', undefined, noon(7));
    village.put('red', 'garden', undefined, noon(7));
    check(village.things()['sill:r1'] === 'red' && village.things().garden === 'sky', '손에 없는 꽃을 놓습니다');
    village.take('garden');
    village.gone('home-0');
    check(!Object.keys(village.things()).length && village.inHand().flowers.length === 2, '집이 없어지면 창턱의 꽃을 잃습니다');
  });

  test('다음에 지을 곳은 둘 가운데 고르고, 필요한 쪽지 수와 이미 선 곳은 그대로다', () => {
    const say = (village) => lotsOf(village.data).filter(({ full, next }) => full || next).map(({ id, full }) => id + (full ? '' : '*')).join();
    const village = made(['A'], { cleared: 2 });
    check(!village.choices().length, '첫 자리를 고르게 합니다');
    village.data.cleared = 15;
    check(say(village) === 'garden,tree,market,pond*' && village.choices().join() === 'pond,umbrella', `고를 곳이 ${village.choices()}`);
    village.choose('gossip');
    check(!village.data.lots, '보여 주지 않은 곳을 고릅니다');
    village.choose('umbrella');
    check(say(village) === 'garden,tree,market,umbrella*' && lotsOf(village.data).find(({ next }) => next).need === 8, `고른 뒤 ${say(village)}`);
    village.data.cleared = 22;
    check(say(village) === 'garden,tree,market,umbrella,pond*' && village.choices().join() === 'pond,clock', `다음은 ${say(village)}`);
    village.choose('clock');
    village.choose('pond');
    check(orderOf(village.data).join() === 'garden,tree,market,umbrella,pond,clock,returns,glasshouse,gossip', `순서가 ${orderOf(village.data)}`);
    // Whatever the owner chooses: every lot is built once, at the same counts as ever.
    for (let round = 0; round < 60; round += 1) {
      const one = made(['A']);
      const at = [];
      for (let n = 1; n <= 92; n += 1) {
        one.data.cleared = n;
        const full = lotsOf(one.data).filter((lot) => lot.full);
        if (full.length > at.length) at.push(n);
        const choices = one.choices();
        if (choices.length && (n * 7 + round * 3) % 5 === 0) one.choose(choices[(n + round) % 2]);
        check(lotsOf(one.data).filter((lot) => lot.full).map(({ id }) => id).join() === full.map(({ id }) => id).join(), '고르자 선 곳이 바뀝니다');
      }
      check(at.join() === LOTS.map((lot) => lot.at.at(-1)).join() && new Set(orderOf(one.data)).size === 9, `끝나는 수가 ${at}`);
    }
    check(JSON.stringify(plan(50)) === JSON.stringify(plan(50, orderOf({}))), '고르지 않은 마을이 0.1과 다릅니다');
  });

  test('단골은 그 자리에 가고, 함께 일한 두 봇은 이웃해 앉으며, 앉아 있는 봇을 옮기지 않는다', () => {
    const bot = (id, more = {}) => ({ id, status: 'rest', away: false, note: null, since: null, spot: null, ...more });
    const places = [{ id: 'market', seats: 1, row: [1, 2] }, { id: 'tree', seats: 1, row: [0, 1] }, { id: 'garden', seats: 1, row: [0, 0] }, { id: 'square', seats: 2 }];
    const say = (seats) => [...seats].map(([id, { place, seat }]) => `${id} ${place}${seat}`).sort().join();
    const ties = [{ a: 'a', b: 'b', count: 1 }, { a: 'b', b: 'c', count: 9 }];
    let go = createOutings();
    let seats = go([bot('a'), bot('b'), bot('c')], places, 'day', { ties, time: DAY });
    check(say(seats) === 'a market0,b tree0,c garden0', `함께 일한 봇이 ${say(seats)}`);
    check(sideBySide(seats, places, ties).join() === 'b,c', '이웃한 짝이 틀립니다');
    check(sideBySide(createOutings()([bot('a'), bot('b'), bot('c')], places, 'day', { ties, time: 0 }), places, ties).join() === 'a,b', '다음 날에도 같은 짝만 나란히 앉습니다');
    go = createOutings();
    seats = go([bot('a', { spot: 'garden' }), bot('b'), bot('c', { status: 'work', spot: 'market' })], places, 'day', { ties, time: DAY });
    check(say(seats) === 'a garden0,b tree0', `단골 곁이 ${say(seats)}`);
    seats = go([bot('a', { spot: 'garden' }), bot('b'), bot('d')], places.slice(1), 'day', { ties, time: DAY });
    check(say(seats) === 'a garden0,b tree0,d square0', '앉아 있던 봇이 옮겨 앉습니다');
    seats = go([bot('a', { spot: 'garden' }), bot('b'), bot('d', { spot: 'tree' })], places.slice(1), 'day', { ties, time: DAY });
    check(say(seats) === 'a garden0,b square0,d tree0', `새 단골이 앉지 못합니다: ${say(seats)}`);
    go = createOutings();
    check(say(go([bot('a'), bot('b')], places.slice(2), 'day', { ties, time: DAY })) === 'a square0,b square1', '자리가 하나뿐일 때 광장에 나란히 서지 않습니다');
    check(say(createOutings()([bot('a', { since: 5 }), bot('d')], places.slice(3, 4).concat(), 'day', { first: ['d'] })) === 'a square1,d square0', '방금 쪽지를 치운 봇이 먼저 나가지 않습니다');
    // Anything at all: nobody twice, no seat twice, nobody moves while nothing changes.
    let n = 7;
    const roll = (most) => { n = (n * 16807) % 2147483647; return n % most; };
    for (let round = 0; round < 300; round += 1) {
      const seat = createOutings();
      const lots = LOTS.slice(0, roll(10)).map(({ id }, i) => ({ id, seats: 1, row: [Math.floor(i / 2), i] })).reverse();
      const all = [...lots, { id: 'square', seats: 2 }];
      let people = Array.from({ length: roll(14) }, (_, i) => bot(`r${i}`));
      const some = Array.from({ length: roll(8) }, () => ({ a: `r${roll(14)}`, b: `r${roll(14)}`, count: 1 + roll(9) })).filter(({ a, b }) => a !== b);
      for (let step = 0; step < 6; step += 1) {
        people = people.map((one) => ({ ...one, status: roll(3) ? 'rest' : 'work' }));
        const spots = new Set();
        if (step === 3) people = people.map((one) => { const { id } = LOTS[roll(9)]; if (roll(3) || spots.has(id)) return { ...one, spot: null }; spots.add(id); return { ...one, spot: id }; });
        const one = say(seat(people, all, 'day', { ties: some, time: 0 }));
        const taken = one ? one.split(',').map((q) => q.split(' ')[1]) : [];
        check(new Set(taken).size === taken.length && taken.length <= 8, `한 자리에 둘이 앉습니다: ${one}`);
        check(say(seat(people, all, 'day', { ties: some, time: 0 })) === one, '아무 일도 없는데 자리를 옮깁니다');
        for (const [id, { place }] of seat(people, all, 'day', { ties: some, time: 0 })) {
          const owner = people.find(({ spot }) => spot === place);
          check(people.find((q) => q.id === id).status === 'rest' && (!owner || owner.id === id), `${place}에 단골이 아닌 봇이 있습니다`);
        }
      }
    }
  });

  test('손님은 꽃, 자리, 하늘, 모두 쉼을 보고 둘까지 오고, 본 뒤 두 시간이 지나야 떠나며, 보지 않은 손님은 기다린다', () => {
    const village = made(['A', 'B']);
    village.agent({ home: 'home-0', key: 'k', state: 'work', since: noon(5), at: noon(5) });
    village.drop(['day'], noon(5));
    check(ids(here(village)) === 'lizard' && here(village)[0].at === 'square', `첫 손님이 ${ids(here(village))}`);
    village.drop(['day'], noon(5) + 59 * MIN);
    check(here(village).length === 1, '한 시간이 지나기 전에 또 옵니다');
    village.data.cleared = 3;
    village.tick(noon(5));
    village.plant(0, 'red', noon(5));
    for (const day of [6, 7]) village.tick(noon(day));
    check(ids(village.news().guests) === 'lizard' && village.news().flowers.join() === 'red', '새 손님이나 핀 꽃이 소식에 없습니다');
    village.drop(['day'], noon(5) + 60 * MIN);
    check(ids(here(village)) === 'lizard,squirrel' && here(village)[1].at === 'garden', `두 번째가 ${ids(here(village))}`);
    village.put('red', 'sill:r1', 0, noon(7));
    village.drop(['day', 'night'], noon(9));
    check(ids(here(village)) === 'lizard,squirrel', '보지 않은 손님이 떠났거나 셋이 됩니다');
    village.guestSeen('lizard', noon(9));
    village.take('sill:r1');
    village.drop(['day'], noon(9) + 119 * MIN);
    check(here(village).length === 2 && !village.inHand().gifts.length, '두 시간이 되기 전에 떠납니다');
    village.drop(['day'], noon(9) + 119.5 * MIN);
    village.put('red', 'sill:r1', undefined, noon(9));
    village.drop(['day'], noon(9) + 119.6 * MIN); // it was seen, and makes room for the one the flower calls
    check(ids(here(village)) === 'squirrel,hedgehog' && here(village)[1].at === 'sill:r1' && village.inHand().gifts.join() === 'lizard', `꽃을 좋아하는 손님이 ${JSON.stringify(here(village))}`);
    village.gone('home-0');
    check(here(village)[1].at === 'square', '집이 없어지면 손님도 갈 곳이 없습니다');
    // The gift stands somewhere, and its guest comes back to it.
    village.put('lizard', 'garden', undefined, noon(9));
    village.put('crab', 'garden', undefined, noon(9));
    check(village.things().garden === 'lizard', '아직 받지 않은 물건을 놓습니다');
    const paper = village.paper(noon(10));
    check(paper.guests.includes('hedgehog') && paper.placed.what === 'lizard' && paper.placed.place === 'garden', `신문에 ${JSON.stringify(paper)}`);
  });

  for (const [kind, names] of [['봇이 없어도', []], ['봇이 스물이어도', Array.from({ length: 20 }, (_, i) => `B${i}`)]]) test(`${kind} 손님 열둘을 모두 만나고, 그 뒤에도 돌아가며 들른다`, () => {
    const village = made(names);
    const colours = ['red', 'yellow', 'sky', 'pink', 'white'];
    let time = noon(5);
    for (let day = 0; day < 40; day += 1, time += DAY) {
      village.tick(time);
      village.drop(day % 2 ? ['day', 'dusk', 'night'] : ['day'], time);
      for (const { id } of here(village)) village.guestSeen(id, time);
      village.plots(time).forEach((one, i) => {
        if (!one) village.plant(i, colours[(day + i) % 5], time);
        else if (!one.left) village.put(one.colour, names.length ? 'sill:r1' : 'empty', i, time);
      });
      village.boardSeen();
    }
    const { met } = village.guests();
    check(Object.keys(met).length === 12 && GUEST_IDS.every((id) => met[id]), `만나지 못한 손님: ${GUEST_IDS.filter((id) => !met[id])}`);
    check(Object.values(met).map(({ n }) => n).sort((a, b) => a - b).join() === '1,2,3,4,5,6,7,8,9,10,11,12', '손님의 차례가 겹칩니다');
    const before = Math.max(...Object.values(met).map(({ last }) => last));
    for (let i = 0; i < 6; i += 1, time += DAY) { village.drop(['day', 'dusk', 'night'], time); for (const { id } of here(village)) village.guestSeen(id, time); }
    check(new Set(Object.values(village.guests().met).filter(({ last }) => last > before).map(({ n }) => n)).size >= 5, '다 모은 뒤에는 손님이 바뀌지 않습니다');
  });

  test('닫혀 있던 동안 지나간 하늘은 하루 안에서만 센다', () => {
    const at = (day, hour) => new Date(2026, 0, day, hour).getTime();
    check(skiesSince(at(5, 11), at(5, 12)).join() === 'day', '낮에 다른 하늘이 있습니다');
    check(skiesSince(at(5, 22), at(6, 9)).join() === 'day,night,dusk', `밤새 ${skiesSince(at(5, 22), at(6, 9))}`);
    check(skiesSince(at(1, 12), at(20, 12)).length === 3 && skiesSince(undefined, at(5, 12)).join() === 'day', '며칠 만에 열거나 처음 열 때 틀립니다');
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`봇이 없어도 꽃을 심고, 피면 꺾어 놓고, 손님과 앨범을 본다 (폭 ${width})`, async () => {
    const page = await openPage('demo/index.html?bots=0', { width, language, still: true, before: seed({ day: dayOf(Date.now(), 2), beds: [{ colour: 'red', day: dayOf(Date.now(), 2) }, { colour: 'sky', day: dayOf(Date.now(), 1) }, null], flowers: { yellow: 2 },
      guests: { here: [{ id: 'lizard', at: 'square', since: Date.now() - DAY }], met: Object.fromEntries(['bee', 'lizard'].map((id, i) => [id, { n: i + 1, day: dayOf(Date.now(), 1), last: Date.now() - DAY, at: 'square', new: true, gift: id === 'bee' }])), came: Date.now(), checked: Date.now() } }) });
    const town = () => page.town();
    await page.press('[data-spot="bed"]');
    await page.noSideScroll('꽃밭 카드');
    await page.shot(`bed-${width}`);
    await page.press('[data-plot="2"]');
    await page.press('[data-colour="pink"]');
    await page.noSideScroll('심기');
    await page.shot(`plant-${width}`);
    await page.press('.card .keep');
    check((await town()).beds[2].colour === 'pink' && !(await page.evaluate(`document.querySelector('.colours')`)), '심어지지 않습니다');
    await page.press('[data-plot="0"]');
    await page.press('.card .keep');
    await page.noSideScroll('놓을 곳');
    await page.press('.told');
    check(await page.evaluate(`document.activeElement.dataset.thing`) === 'empty' && (await town()).things.empty === 'red', '꺾은 꽃이 빈집 앞에 놓이지 않습니다');
    await page.until(`!!document.querySelector('[data-guest="hedgehog"]')`, '꽃을 놓아도 손님이 오지 않습니다');
    await page.shot(`empty-guest-${width}`);
    await page.press('[data-guest="hedgehog"]');
    await page.noSideScroll('손님');
    check((await town()).guests.here.find(({ id }) => id === 'hedgehog').seen > 0 && !(await town()).guests.met.hedgehog.new, '눌러 본 손님을 본 것으로 치지 않습니다');
    await page.press('.back');
    await page.press('[data-spot="board"]');
    await page.noSideScroll('게시판');
    await page.shot(`board-guests-${width}`);
    await page.press('[data-open="album"]');
    await page.noSideScroll('앨범');
    await page.shot(`album-${width}`);
    check(await page.evaluate(`document.querySelectorAll('.album button').length + ' ' + document.querySelectorAll('.album .is-blank').length`) === `12 ${12 - Object.keys((await town()).guests.met).length}`, '앨범의 칸이 틀립니다');
    await page.press('.album [data-guest="bee"]');
    await page.shot(`guest-${width}`);
    await page.press('.keep');
    await page.press('.told');
    check((await town()).things.empty === 'bee' && (await town()).flowers.red === 1, '손님이 두고 간 것을 놓지 못합니다');
    await page.press('[data-thing="empty"]');
    await page.shot(`thing-${width}`);
    await page.press('.card .wide');
    check(!(await town()).things.empty && !(await page.evaluate(`document.querySelector('.card')`)), '놓은 것을 거두지 못합니다');
    return page;
  });

  for (const [width, language] of [[219, 'en'], [350, 'ko']]) test(`자리의 단골과 놓을 것, 다음에 지을 곳을 고른다 (폭 ${width})`, async () => {
    const names = language === 'ko' ? ['대장', '별이', '망치', '도장이', '까치', '훈장님'] : ['Boss', 'Star', 'Hammer', 'Stamp', 'Magpie', 'Teacher'];
    const page = await openPage('demo/index.html', { width, language, still: true, before: `const later = setTimeout; window.realTimeout = later; window.setTimeout = (job, ms) => later(job, ms === 3000 ? 30 : ms); ${seed({ next: 7, cleared: 46, residents: names.map((name, i) => resident(`r${i + 1}`, name)), ties: { 'r4 r6': 2 }, pairs: { 'r4 r6': { asks: 3, answers: 3, last: Date.now() } }, flowers: { sky: 1, red: 1 }, things: { tree: 'crab', 'sill:r1': 'yellow', 'home:r3': 'bat' },
      guests: { here: [{ id: 'crab', at: 'tree', since: Date.now() }, { id: 'sheep', at: 'home:r3', since: Date.now() }], met: Object.fromEntries(['crab', 'bat', 'sheep'].map((id, i) => [id, { n: i + 1, day: dayOf(Date.now(), 1), last: Date.now(), at: 'tree', gift: id !== 'sheep' }])), came: Date.now(), checked: Date.now() } })}` });
    await page.until(`town().then(({ guests }) => guests.here.find(({ id }) => id === 'sheep').seen > 0)`, '화면에 보인 손님을 본 것으로 치지 않습니다');
    await page.until(`document.querySelectorAll('.villager').length === 2`, '쉬는 봇이 나오지 않습니다');
    await page.size(width, 1300);
    await page.shot(`things-${width}`);
    await page.size(width);
    const beside = await page.evaluate(`(() => { const [a, b] = [...document.querySelectorAll('.villager')].map((n) => n.getBoundingClientRect()); return Math.abs(a.top - b.top) < 14; })()`);
    check(beside, '함께 일한 두 봇이 한 줄에 있지 않습니다');
    await page.press('[data-tab="mail"]');
    check((await page.text('.often')).includes(language === 'ko' ? '지금 이웃해서 쉽니다' : 'Resting side by side now'), '편지 탭에 이웃해서 쉰다고 나오지 않습니다');
    await page.press('[data-tab="village"]');
    await page.press('[data-place="garden"]');
    await page.noSideScroll('장소 카드');
    await page.shot(`place-${width}`);
    await page.press('.card [data-change]');
    await page.noSideScroll('단골 고르기');
    await page.shot(`regular-${width}`);
    await page.evaluate(`[...document.querySelectorAll('.told')].at(-1).click()`);
    check((await page.town()).residents[5].spot === 'garden' && await page.evaluate(`document.activeElement.dataset.place`) === 'garden', '단골이 정해지지 않습니다');
    await page.press('[data-place="garden"]');
    await page.evaluate(`[...document.querySelectorAll('.card .told')].at(-1).click()`);
    await page.noSideScroll('놓을 것 고르기');
    await page.shot(`pick-${width}`);
    await page.press('.told');
    check((await page.town()).things.garden === 'red' || (await page.town()).things.garden === 'sky', '꽃이 놓이지 않습니다');
    await page.press('[data-place="returns"]');
    await page.noSideScroll('지을 곳 고르기');
    await page.shot(`choose-${width}`);
    await page.press('[data-choose="glasshouse"]');
    check((await page.town()).lots.at(-1) === 'glasshouse' && await page.evaluate(`document.querySelector('[data-choose="glasshouse"]').getAttribute('aria-pressed')`) === 'true', '고른 곳이 저장되지 않습니다');
    await page.press('[data-tab="village"]');
    check(await page.evaluate(`!!document.querySelector('[data-place="glasshouse"]') && !document.querySelector('[data-place="returns"]')`), '고른 곳의 울타리가 서지 않습니다');
    return page;
  });
};
