// What the square and the places lead to: the board with what is built next, the paper about the days before, and a card
// for every place.
import { PAPER } from '../art/icons.mjs';
import { drawOutline, GUESTS, sizeOf } from '../art/guests.mjs';
import { drawCovered, drawPlace, PLACE_H, PLACE_W } from '../art/road.mjs';
import { drawLot, LOT_H, LOT_W } from '../art/town.mjs';
import { DOG_H, DOG_W, drawDog } from '../art/villager.mjs';
import { button, dateOf, el, face, icon, paint, title, told, top } from '../parts.mjs';
import { GUEST_IDS } from '../guests.mjs';
import { LANTERNS, plan } from '../rules.mjs';
import { t } from '../words.mjs';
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

// fresh: what was new when it was opened, see news in village.mjs.
export function board(ui, fresh) {
  // To the guest in the village, which was seen then. One that has left is only in the album.
  function meet(id) {
    if (!ui.state().guests.here.some((one) => one.id === id)) { ui.open(guest, id); return; }
    ui.on.guestSeen(id);
    ui.go('village', `[data-guest="${id}"]`);
  }
  const lines = [
    ...fresh.guests.map(({ id, at }) => [`guest ${id}`, () => told(guestPicture(id), t.guests[id], (ui.state().guests.here.some((one) => one.id === id) ? t.guestHere : t.lastAt)(placeName(at, ui.state())), () => meet(id))]),
    ...fresh.flowers.map((colour, i) => [`flower ${i}`, () => told(thingPicture(colour), t.flowers[colour], t.bloomed, () => { ui.go('village'); ui.openCard(bed); })]),
    ...fresh.lots.map((id) => [id, () => told(wholePlace(id, 1), t.places[id], t.opened, () => ui.go('village', `[data-place="${id}"]`))]),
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
        ['new', null, () => title(t.boardNew, lines.length || undefined)],
        ...lines.map(([key, make]) => [`new ${key}`, null, make]),
        ...(lines.length ? [] : [['none', null, () => el('p', 'soft pad', t.boardNone)]]),
        ['gone', null, () => el('p', 'soft pad', t.boardGone)],
        ...(soon.gift || soon.flower ? [['soon', null, () => title(t.soonHead)]] : []),
        ...(soon.gift ? [['gift', soon.gift, () => {
          const row = told(thingPicture(soon.gift), t.things[soon.gift], t.leftBy(t.guests[soon.gift]), () => ui.open(guest, soon.gift));
          row.dataset.go = soon.gift;
          return row;
        }]] : []),
        ...(soon.flower ? [['bloom', soon.flower, () => {
          const { colour, left, wanted, inHand } = soon.flower;
          return told(thingPicture(colour), t.flowers[colour], [left && t.growing(left - 1), wanted && t.wanted].filter(Boolean).join(' · '), () => { if (inHand) ui.open(whereTo, colour); else { ui.go('village'); ui.openCard(bed); } });
        }]] : []),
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

// A place of the village: who rests there, or what it still takes.
export function placeCard(ui, id) {
  const find = ({ lots }) => lots.find((lot) => lot.id === id && (lot.full || lot.next));
  return {
    className: 'card',
    about: (state) => Boolean(find(state)),
    blocks(state) {
      const lot = find(state);
      const guests = state.people.filter((bot) => state.out.get(bot.id)?.place === id);
      const regular = state.people.find(({ spot, away }) => spot === id && !away);
      const thing = state.things[id];
      return [
        ['name', null, () => el('h2', '', t.places[id])],
        ...(lot.next ? [
          ['progress', [lot], () => progress(lot)],
          ...(!lot.covered && hasNotes(state) ? [['notes', null, () => button('keep wide', t.goNotes, () => ui.go('notes'))]] : []),
        ] : guests.length ? guests.map((bot) => [`bot ${bot.id}`, [bot.name, bot.look], () => {
          const row = button('row', undefined, () => ui.on.visit(bot.id));
          row.append(face(bot.look), el('span', 'what', bot.name), el('span', 'go', '›'));
          return row;
        }]) : [['nobody', null, () => el('p', 'soft', t.nobodyHere)]]),
        ...(lot.full ? [
          ...(regular ? [
            ['regular', [regular.id, regular.name, regular.look], () => { const row = told(face(regular.look, 1), `${t.regular}: ${regular.name}`, t.regularSub, () => ui.open(botPage, regular.id)); row.dataset.go = regular.id; return row; }],
            ['change', null, () => { const change = button('wide', t.regularChange, () => ui.open(regularPick, id)); change.dataset.change = id; return change; }],
          ] : state.people.some(({ away }) => !away) ? [['regular', null, () => told(el('span'), `${t.regular}: ${t.regularAuto}`, null, () => { ui.closeCard(); ui.open(regularPick, id); })]] : []),
          ['thing', thing, () => told(thing ? thingPicture(thing) : el('span'), `${t.thing}: ${thing ? thingName(thing) : t.thingNone}`, null, () => { ui.closeCard(); ui.open(thingPick, id); })],
        ] : []),
        ['close', null, () => button('wide', t.close, ui.closeCard)],
      ];
    },
    after() { ui.root.querySelector('.card').setAttribute('aria-label', t.places[id]); },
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
