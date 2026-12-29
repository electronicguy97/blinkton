// What the square and the places lead to: the board with what is built next, the paper about the days before, and a card
// for every place.
import { PAPER } from '../art/icons.mjs';
import { drawOutline, GUESTS, KEEPSAKES, sizeOf } from '../art/guests.mjs';
import { BANNER, drawPost, drawTool, PASTIMES, POST_H, POST_W } from '../art/post.mjs';
import { drawCovered, drawPlace, PLACE_H, PLACE_W } from '../art/road.mjs';
import { drawRows } from '../art/sprite.mjs';
import { drawView, LITTLE, VIEW_H, VIEW_W } from '../art/tree.mjs';
import { drawLot, LOT_H, LOT_W } from '../art/town.mjs';
import { DOG_H, DOG_W, drawDog } from '../art/villager.mjs';
import { at, brief, button, dateOf, el, face, icon, paint, title, told, top } from '../parts.mjs';
import { GUEST_IDS } from '../guests.mjs';
import { LANTERNS, plan } from '../rules.mjs';
import { AT, EMPTY } from '../stays.mjs';
import { language, t } from '../words.mjs';
import { album, guest, guestPicture } from './album.mjs';
import { bed, chooser, placeName, regularPick, thingName, thingPick, thingPicture, whereTo, wholePlace } from './garden.mjs';
import { goal } from './notes.mjs';
import { botPage } from './setup.mjs';

const dated = ({ from, to }) => (from === to ? t.newsDay(dateOf(to)) : t.newsSpan(t.day(dateOf(from)), t.day(dateOf(to))));

const MOST = 3; // lines about what is new
const hasNotes = ({ people }) => people.some(({ away, note }) => !away && note);

// How far the fence of the next lot is.
function progress(lot) {
  const says = el('div');
  const meter = el('div', 'meter');
  const bar = el('i');
  bar.style.width = `${lot.done / lot.need * 100}%`;
  meter.append(bar);
  says.append(el('p', '', lot.covered ? t.opensNext : t.toGo(lot.need - lot.done)), ...(lot.covered ? [] : [meter]));
  return says;
}

// Whose post it is: { name, look, sign: the name on its banner }. At the empty house a guest keeps it, with what it left behind.
export function keptBy({ place, id }, { people }) {
  if (place === EMPTY) return { name: t.guests[id], look: { colour: 'orange', board: KEEPSAKES[id], pastime: 'cactus' }, sign: t.guests[id].split(' ').at(language === 'ko' ? -1 : 0) };
  const { name, look } = people.find((bot) => bot.id === id);
  return { name, look, sign: name };
}
// The post as it stands: its picture, and from the fourth part on the name on its banner.
export function signpost(look, sign, stage, hour, side) {
  const name = at(el('span', 'name', brief(sign, 4.4)), ...BANNER);
  return [paint(drawPost(look, hour, { stage, side }), POST_W, POST_H), ...(stage >= 4 ? [name] : [])];
}
// What the parts of a post are called there.
const partsOf = (place) => (place === EMPTY ? t.keeperPost : t.post);
// What stands of it, what does not yet, and when the next part comes.
function held(post, state) {
  const { stage, days } = post;
  const { look, sign } = keptBy(post, state);
  const next = AT[stage];
  return [
    ['held', [look, sign, stage, days, state.hour], () => {
      const node = el('div', 'held');
      const stands = el('span', 'post');
      stands.setAttribute('aria-hidden', 'true');
      stands.append(...signpost(look, sign, stage, state.hour, 'right'));
      const list = el('ul');
      list.append(...partsOf(post.place).map((part, i) => el('li', i < stage ? 'has' : '', part)));
      const says = el('div');
      says.append(el('b', '', (post.place === EMPTY ? t.keeperDay : t.postDay)(days)), list);
      node.append(stands, says);
      return node;
    }],
    ['comes', [stage, days], () => el('p', 'soft', next ? t.postNext(next - days, partsOf(post.place)[stage]) : t.postDone)],
  ];
}
const toPost = (ui, place) => ui.go('village', place === EMPTY ? '[data-post="empty"]' : `[data-place="${place}"]`);

// Only so many lines fit. News of posts that did not are told the next time.
export const postsShown = ({ guests, flowers, lots, posts }) => posts.slice(0, Math.max(0, MOST - guests.length - flowers.length - lots.length));

export const asksShown = (fresh) => fresh.guests.length + fresh.flowers.length + fresh.lots.length + fresh.posts.length < MOST;

function treeName({ tree }, like) {
  const head = el('h2', `aged${like}`, t.tree);
  head.append(el('small', '', t.treeDay(tree.days)));
  return head;
}
// The tree as it was on the first day and as it is now, and what comes next.
function treeRows({ tree: { days, stage, left }, hour }) {
  return [
    ['trees', [stage, hour], () => {
      const node = el('div', 'trees');
      node.append(...[[0, t.treeFirst], [stage, t.treeNow]].slice(stage ? 0 : 1).map(([one, says]) => { const figure = el('figure'); figure.append(paint(drawView(one, hour), VIEW_W, VIEW_H), el('figcaption', '', says)); return figure; }));
      node.setAttribute('role', 'img');
      node.setAttribute('aria-label', `${stage ? `${t.treeFirst}: ${t.treeLooks[0]}. ` : ''}${t.treeNow}: ${t.treeLooks[stage]}.`);
      return node;
    }],
    ['treeSays', [days], () => {
      const node = el('p', 'pad', left === null ? t.treeDone : t.treeNext(left, t.treeWill[stage + 1]));
      if (left !== null) node.append(el('small', '', t.treeHow));
      return node;
    }],
  ];
}
// Nothing remembers whether it was seen, so it is told for a week.
const grew = ({ tree: { stage, since } }) => stage > 0 && since < 7;
export function treeCard(ui) {
  return {
    className: 'card',
    blocks: (state) => [
      ['name', state.tree.days, () => treeName(state, '')],
      ...treeRows(state),
      ['close', null, () => button('wide', t.close, ui.closeCard)],
    ],
    after() { ui.root.querySelector('.card').setAttribute('aria-label', t.tree); },
  };
}

// fresh: what was new when it was opened, see news in village.mjs.
export function board(ui, fresh) {
  // To the guest in the village, which was seen then. One that has left is only in the album.
  function meet(id) {
    if (!ui.state().guests.here.some((one) => one.id === id)) { ui.open(guest, id); return; }
    ui.on.guestSeen(id);
    ui.go('village', `[data-guest="${id}"]`);
  }
  function postLine(post) {
    const { place, id, stage } = post;
    const { name, look } = keptBy(post, ui.state());
    const picture = () => {
      if (place === EMPTY) return guestPicture(id);
      if (stage === 2) return paint(drawTool(look.role, 'day'), 9, 9, 3);
      const thing = PASTIMES[look.pastime] ?? PASTIMES.mug;
      return stage === 3 ? paint(drawRows(thing, 'day'), ...sizeOf(thing)) : face(look, 1);
    };
    return [`post ${place}`, () => {
      const row = told(picture(), t.places[place] ?? t.keeper, stage > 1 ? t.postNew(name, partsOf(place)[stage - 1]) : place === EMPTY ? name : t.regularNew(name), () => toPost(ui, place));
      row.dataset.news = place;
      return row;
    }];
  }
  const lines = [
    ...fresh.guests.map(({ id, at }) => [`guest ${id}`, () => told(guestPicture(id), t.guests[id], (ui.state().guests.here.some((one) => one.id === id) ? t.guestHere : t.lastAt)(placeName(at, ui.state())), () => meet(id))]),
    ...fresh.flowers.map((colour, i) => [`flower ${i}`, () => told(thingPicture(colour), t.flowers[colour], t.bloomed, () => { ui.go('village'); ui.openCard(bed); })]),
    ...fresh.lots.map((id) => [id, () => told(wholePlace(id, 1), t.places[id], t.opened, () => ui.go('village', `[data-place="${id}"]`))]),
    ...postsShown(fresh).map(postLine),
    ...(fresh.asks ? [['asks', () => told(paint(drawDog('day', { kind: 'ask' }), DOG_W, DOG_H), t.lettersNew(fresh.asks), t.tabs.mail, () => ui.go('mail'))]] : []),
  ].slice(0, MOST);

  function works(lot, state) {
    const node = el('div', 'next');
    if (lot) {
      const says = progress(lot);
      says.prepend(el('h2', '', t.places[lot.id]));
      node.append(paint(lot.covered ? drawCovered(state.hour) : drawPlace(lot, state.hour, false, 0), PLACE_W, PLACE_H), says);
    } else node.append(el('p', '', state.grown < LANTERNS ? goal(state) : t.allBuilt));
    if (state.choices.length) node.append(button('', `${t.chooseNext} ›`, () => ui.open(chooser)));
    if (hasNotes(state)) node.append(button('keep', t.goNotes, () => ui.go('notes')));
    return node;
  }

  function newsRow(paper) {
    const row = button('row news', undefined, () => { ui.on.paperRead(paper); ui.open(news); });
    row.disabled = !paper;
    const what = el('span', 'what', t.news);
    what.append(el('small', '', !paper ? t.newsFirst : paper.fresh ? t.newsNew : dated(paper)));
    row.append(icon(PAPER), what);
    if (paper) row.append(el('span', 'go', '›'));
    return row;
  }

  return {
    className: 'list',
    blocks(state) {
      const { hour, cleared, grown, lots, paper, soon } = state;
      const lot = lots.find(({ next }) => next);
      return [
        ['top', null, () => top(t.board, ui.back)],
        ['new', state.tree.days, () => title(t.boardNew, lines.length + grew(state) || undefined)],
        ...lines.map(([key, make]) => [`new ${key}`, null, make]),
        ...(grew(state) ? [['grew', state.tree.days, () => told(paint(drawRows(LITTLE, 'day'), ...sizeOf(LITTLE)), t.tree, t.treeCame(state.tree.since, t.treeDid[state.tree.stage]), () => { ui.go('village'); ui.openCard(treeCard); })]] : []),
        ...(lines.length || grew(state) ? [] : [['none', null, () => el('p', 'soft pad', t.boardNone)]]),
        ['gone', null, () => el('p', 'soft pad', t.boardGone)],
        ...(soon.gift || soon.post || soon.flower ? [['soon', null, () => title(t.soonHead)]] : []),
        ...(soon.gift ? [['gift', soon.gift, () => {
          const row = told(thingPicture(soon.gift), t.things[soon.gift], t.leftBy(t.guests[soon.gift]), () => ui.open(guest, soon.gift));
          row.dataset.go = soon.gift;
          return row;
        }]] : []),
        ...(soon.post ? [['grows', [soon.post, keptBy(soon.post, state)], () => {
          const { place, id, stage } = soon.post;
          const { name, look } = keptBy(soon.post, state);
          const row = told(place === EMPTY ? guestPicture(id) : face(look, 1), t.places[place] ?? t.keeper, `${name} · ${t.postNext(1, partsOf(place)[stage - 1])}`, () => toPost(ui, place));
          row.dataset.soon = place;
          return row;
        }]] : []),
        ...(soon.flower ? [['bloom', soon.flower, () => {
          const { colour, left, wanted, inHand } = soon.flower;
          return told(thingPicture(colour), t.flowers[colour], [left && t.growing(left - 1), wanted && t.wanted].filter(Boolean).join(' · '), () => { if (inHand) ui.open(whereTo, colour); else { ui.go('village'); ui.openCard(bed); } });
        }]] : []),
        ['tree', state.tree.days, () => treeName(state, ' title')],
        ...treeRows(state),
        ['works', null, () => title(t.works)],
        ['next', [lot, cleared, grown, hour, hasNotes(state), state.choices], () => works(lot, state)],
        ['news', paper, () => newsRow(paper)],
        ['album', Object.keys(state.guests.met).length, () => {
          const n = Object.keys(state.guests.met).length;
          const last = Object.keys(state.guests.met).find((id) => state.guests.met[id].n === n);
          const row = button('row', undefined, () => ui.open(album));
          row.dataset.open = 'album';
          const what = el('span', 'what', t.album);
          what.append(el('small', '', t.albumCount(n, GUEST_IDS.length)));
          row.append(last ? guestPicture(last) : paint(drawOutline(GUEST_IDS[0]), ...sizeOf(GUESTS[GUEST_IDS[0]])), what, el('span', 'go', '›'));
          return row;
        }],
        ...(cleared ? [['cleared', cleared, () => el('p', 'soft pad', t.cleared(cleared))]] : []),
      ];
    },
  };
}

// A place of the village: its regular and what it brought, who rests there, or what it still takes.
export function placeCard(ui, id) {
  const find = ({ lots }) => lots.find((lot) => lot.id === id && (lot.full || lot.next));
  return {
    className: 'card',
    about: (state) => Boolean(find(state)),
    blocks(state) {
      const lot = find(state);
      const guests = state.people.filter((bot) => state.out.get(bot.id)?.place === id);
      const post = state.posts.find(({ place, id: who }) => place === id && who);
      const regular = post && state.people.find((bot) => bot.id === post.id);
      const thing = state.things[id];
      return [
        ['name', null, () => el('h2', '', t.places[id])],
        ...(lot.next ? [
          ['progress', [lot], () => progress(lot)],
          ...(!lot.covered && hasNotes(state) ? [['notes', null, () => button('keep wide', t.goNotes, () => ui.go('notes'))]] : []),
        ] : []),
        ...(lot.full ? [
          ...(regular ? [
            ['regular', [regular.id, regular.name, regular.look, post.by, post.up], () => { const row = told(face(regular.look, 1), `${t.regular}: ${regular.name}`, !post.up ? t.gone : post.by === 'hand' ? t.regularHand : t.regularSelf, () => ui.open(botPage, regular.id)); row.dataset.go = regular.id; return row; }],
            ...(post.up ? held(post, state) : []),
            ['change', null, () => { const change = button('wide', t.regularChange, () => ui.open(regularPick, id)); change.dataset.change = id; return change; }],
          ] : state.people.some(({ away }) => !away) ? [['regular', null, () => { const row = told(el('span'), t.regularNone, null, () => ui.open(regularPick, id)); row.dataset.change = id; return row; }]] : []),
          ...(guests.length ? [['now', null, () => title(t.nowHere)]] : []),
          ...guests.map((bot) => [`bot ${bot.id}`, [bot.name, bot.look], () => {
            const row = button('row', undefined, () => ui.on.visit(bot.id));
            const what = el('span', 'what', bot.name);
            what.append(el('small', '', t.openChat));
            row.append(face(bot.look, 1), what, el('span', 'go', '›'));
            return row;
          }]),
          ['thing', thing, () => told(thing ? thingPicture(thing) : el('span'), `${t.thing}: ${thing ? thingName(thing) : t.thingNone}`, null, () => { ui.closeCard(); ui.open(thingPick, id); })],
        ] : []),
        ['close', null, () => button('wide', t.close, ui.closeCard)],
      ];
    },
    after() { ui.root.querySelector('.card').setAttribute('aria-label', t.places[id]); },
  };
}

// The guest that looks after the empty house.
export function keeperCard(ui) {
  const find = ({ posts }) => posts.find(({ place, up }) => place === EMPTY && up);
  return {
    className: 'card',
    about: (state) => Boolean(find(state)),
    blocks(state) {
      const post = find(state);
      return [
        ['name', null, () => el('h2', '', t.guests[post.id])],
        ['keeper', null, () => { const node = el('p', '', t.keeper); node.append(el('small', '', t.keeperSub)); return node; }],
        ...held(post, state),
        ['close', null, () => button('wide', t.close, ui.closeCard)],
      ];
    },
    after(state) { ui.root.querySelector('.card').setAttribute('aria-label', t.guests[find(state).id]); },
  };
}

// Notes the dog took along, and a way to have them back.
export function taken(ui) {
  return {
    className: 'list',
    about: (state) => Boolean(state.taken),
    blocks({ taken: { all, bots } }) {
      return [
        ['top', null, () => top(t.dogList, ui.back)],
        ['says', all, () => { const says = el('p', 'pad', t.dogTook(all)); says.append(el('small', '', t.dogWhy)); return says; }],
        ...bots.map(({ id, name, look, n }) => [`bot ${id}`, [name, look, n], () => { const row = el('div', 'row'); row.append(face(look), el('span', 'what', name), el('b', '', n)); return row; }]),
        ['back', null, () => button('wide', t.giveBack, () => { ui.on.dogGivesBack(); ui.say(t.undone); })],
      ];
    },
  };
}

// Once, when a village of an earlier version is seen as one for the first time.
export function greeting(ui, { n, places }) {
  return {
    className: 'card',
    blocks: () => [
      ['name', null, () => el('h2', '', t.firstDay)],
      ['says', null, () => el('p', 'soft', places ? t.firstDaySub(n, places) : t.dogTook(n))],
      ['ok', null, () => button('keep wide', t.ok, () => { ui.on.greeted(); ui.closeCard(); })],
    ],
    after() { ui.root.querySelector('.card').setAttribute('aria-label', t.firstDay); },
  };
}

// The paper: numbers only, and no sentence about nothing.
export function news(ui) {
  function page({ from, to, cleared, taken: dog, built, pair, worked, knocked, guests, placed }, by, state) {
    const node = el('article', 'gazette');
    const lot = built.at(-1);
    const said = (id) => t.lots[id] ?? t.lanterns;
    node.append(el('h2', '', t.news), el('p', 'date', dated({ from, to })));
    if (t.lots[lot]) {
      const print = el('div', 'print');
      const whole = plan(LANTERNS).find(({ id }) => id === lot);
      print.append(paint(drawLot(whole, 'day'), LOT_W, LOT_H));
      node.append(print);
    }
    if (lot) node.append(el('h3', '', t.newsHead[lot]));
    const lines = [
      cleared && (lot ? t.newsBuilt(cleared, built.map(said).join(', ')) : t.newsCleared(cleared)),
      dog && t.newsDog(dog),
      pair && t.newsPair(pair.asks, `${by.get(pair.a).name} · ${by.get(pair.b).name}`),
      worked && knocked ? t.newsBoth(worked, knocked) : (worked && t.newsWorked(worked)) || (knocked && t.newsKnocked(knocked)),
      guests.length && t.newsGuest(guests.map((id) => t.guests[id]).join(', ')),
      placed && t.newsPlaced(thingName(placed.what), placeName(placed.place, state)),
    ];
    node.append(...lines.filter(Boolean).map((line) => el('p', '', line)));
    return node;
  }
  return {
    className: 'list',
    about: ({ paper }) => Boolean(paper),
    blocks(state) {
      const { paper, people } = state;
      const by = new Map(people.map((bot) => [bot.id, bot]));
      return [
        ['top', null, () => top(t.board, ui.back)],
        ['paper', [paper, paper.pair && [by.get(paper.pair.a).name, by.get(paper.pair.b).name]], () => page(paper, by, state)],
        ['foot', null, () => el('p', 'soft pad', t.newsFoot)],
      ];
    },
  };
}
