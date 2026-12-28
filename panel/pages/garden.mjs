// What the owner can do in the village by hand: plant and pick flowers, put things somewhere, choose who rests where and
// what is built next. Nothing here depends on how much was done, and all of it works without a bot.
import { COLOURS, drawPot, drawStage, POT_H, POT_W } from '../art/flowers.mjs';
import { drawKeepsake, KEEPSAKES, sizeOf } from '../art/guests.mjs';
import { drawPlace, PLACE_H, PLACE_W } from '../art/road.mjs';
import { button, el, face, paint, title, told, top } from '../parts.mjs';
import { isFlower } from '../garden.mjs';
import { LANTERNS, plan } from '../rules.mjs';
import { t } from '../words.mjs';
import { botPage } from './setup.mjs';

export const thingName = (what) => (isFlower(what) ? t.flowers[what] : t.things[what]);
export function thingPicture(what, hour = 'day', k) {
  if (isFlower(what)) return paint(drawPot(what, hour), POT_W, POT_H, k);
  return paint(drawKeepsake(what, hour), ...sizeOf(KEEPSAKES[what]), k);
}
// Where something stands, in words. A house that is gone is no place any more, and whoever was there is on the square.
export function placeName(place, { people, teams }) {
  const [kind, id] = place.split(':');
  const bot = people.find((one) => one.id === id);
  if (kind === 'sill' && bot) return t.onSill(bot.name);
  if (kind === 'home' && bot) return t.inFront(bot.name);
  const team = teams.find((one) => one.id === id);
  if (kind === 'team' && team) return t.inFront(team.name);
  if (kind === 'empty') return t.inFront(t.emptyHouse);
  return Object.hasOwn(t.places, place) ? t.places[place] : t.square;
}
// The picture of a lot when it stands.
export const wholePlace = (id, k) => paint(drawPlace(plan(LANTERNS).find((lot) => lot.id === id), 'day', false, 0), PLACE_W, PLACE_H, k);
// Once it stands there.
export const goThere = (ui, place) => queueMicrotask(() => ui.go('village', `[data-thing="${CSS.escape(place)}"]`));

// The three plots. One is chosen, and what can be done with it stands under them.
export function bed(ui) {
  let plot = null;
  let colour = COLOURS[0];
  return {
    className: 'card',
    blocks({ plots, inHand }) {
      if (plot === null) plot = Math.max(0, [(one) => one?.left === 0, (one) => !one].map((is) => plots.findIndex(is)).find((i) => i >= 0) ?? 0);
      const now = plots[plot];
      return [
        ['name', null, () => el('h2', '', t.bed)],
        ['plots', [plots, plot], () => {
          const row = el('div', 'plots');
          row.append(...plots.map((one, i) => {
            const node = button('plot', undefined, () => { plot = i; ui.redraw(); });
            node.dataset.plot = i;
            node.setAttribute('aria-pressed', i === plot);
            node.append(paint(...drawStage(one ? (one.left ? ['bud', 'seed'][one.left - 1] : one.colour) : null)), el('span', '', one ? t.flowers[one.colour] : t.emptyPlot));
            if (one?.left) node.append(el('small', '', t.growing(one.left - 1)));
            return node;
          }));
          return row;
        }],
        ...(now ? [] : [
          ['colours', colour, () => {
            const row = el('div', 'colours');
            row.setAttribute('role', 'group');
            row.setAttribute('aria-label', t.plantHead);
            row.append(...COLOURS.map((one) => {
              const node = button('', undefined, () => { colour = one; ui.redraw(); });
              node.dataset.colour = one;
              node.setAttribute('aria-label', t.flowers[one]);
              node.setAttribute('aria-pressed', one === colour);
              node.append(paint(...drawStage(one)));
              return node;
            }));
            return row;
          }],
          ['chosen', colour, () => { const p = el('p', '', t.flowers[colour]); p.append(el('small', '', t.plantSub)); return p; }],
          ['plant', null, () => button('keep wide', t.plant, () => ui.on.plant(plot, colour))],
        ]),
        ...(now && !now.left ? [['pick', [plot, now], () => button('keep wide', t.pick, () => { const from = plot; ui.closeCard(); ui.open(whereTo, now.colour, from); })]] : []),
        ...(inHand.flowers.length ? [['hand', inHand.flowers, () => {
          const node = el('div', 'hand');
          node.append(el('p', 'soft', t.flowersHead), ...inHand.flowers.map(([one, n]) => {
            const row = button('', undefined, () => { ui.closeCard(); ui.open(whereTo, one); });
            row.setAttribute('aria-label', `${t.flowers[one]} ${n}. ${t.putWhere}`);
            row.append(paint(...drawStage(one)), el('span', '', n));
            return row;
          }));
          return node;
        }]] : []),
        ['close', now?.left === 0, () => button('wide', now && !now.left ? t.leaveThere : t.close, ui.closeCard)],
      ];
    },
    after() { ui.root.querySelector('.card').setAttribute('aria-label', t.bed); },
  };
}

// Where a flower or a thing goes. from: the plot it is picked from.
export function whereTo(ui, what, from) {
  const has = ({ plots, inHand }) => (from !== undefined ? plots[from]?.colour === what && !plots[from].left
    : isFlower(what) ? inHand.flowers.some(([one]) => one === what) : inHand.gifts.includes(what));
  return {
    className: 'list',
    about: has,
    blocks(state) {
      const here = state.people.filter(({ away }) => !away);
      const at = (place, picture) => {
        const now = state.things[place];
        const name = placeName(place, state);
        return [place, [name, now], () => told(picture(), name, now && `${t.thing}: ${thingName(now)}`, () => { ui.on.put(what, place, from); goThere(ui, place); })];
      };
      return [
        ['top', null, () => top(t.putWhere, ui.back)],
        ['what', null, () => { const row = el('div', 'row'); row.append(thingPicture(what), el('span', 'what', thingName(what))); return row; }],
        ...state.lots.filter(({ full }) => full).map(({ id }) => at(id, () => wholePlace(id, 1))),
        ...(here.length ? [] : [at('empty', () => el('span'))]),
        ...(isFlower(what) ? here.map(({ id, look }) => at(`sill:${id}`, () => face(look)))
          : [...state.teams.filter(({ members }) => members.length).map(({ id, members }) => at(`team:${id}`, () => face(here.find((bot) => bot.id === members[0]).look))),
            ...here.filter(({ team }) => !team).map(({ id, look }) => at(`home:${id}`, () => face(look)))]),
      ];
    },
  };
}

// A flower goes back to the plots, and so does whoever wants to see where it is.
function takeAway(ui, place, what) {
  ui.on.take(place);
  if (!isFlower(what)) return;
  ui.go('village', '[data-spot="bed"]');
  ui.say(t.flowerBack(t.flowers[what]));
}

// What stands at a place, and a way to have it back.
export function thingCard(ui, place) {
  return {
    className: 'card',
    about: ({ things }) => Boolean(things[place]),
    blocks(state) {
      const what = state.things[place];
      const name = placeName(place, state);
      return [
        ['name', what, () => el('h2', '', thingName(what))],
        ['where', [what, name], () => { const row = el('div', 'row'); row.append(thingPicture(what), el('span', 'what', name)); return row; }],
        ['back', what, () => button('wide', isFlower(what) ? t.takeBack : t.putAway, () => takeAway(ui, place, what))],
        ['close', null, () => button('wide', t.close, ui.closeCard)],
      ];
    },
    after({ things }) { ui.root.querySelector('.card').setAttribute('aria-label', thingName(things[place])); },
  };
}

// What to put on a lot: a flower in hand or what a guest left.
export function thingPick(ui, place) {
  return {
    className: 'list',
    blocks(state) {
      const { things, inHand } = state;
      const now = things[place];
      const row = (what, more) => [what, more, () => told(thingPicture(what), thingName(what), more, () => { ui.on.put(what, place); goThere(ui, place); })];
      const gifts = inHand.gifts.filter((what) => what !== now);
      return [
        ['top', null, () => top(t.thingPick, ui.back)],
        ['where', null, () => title(t.places[place])],
        ...(now ? [['now', now, () => {
          const node = el('div', 'row');
          node.append(thingPicture(now), el('span', 'what', thingName(now)), button('', isFlower(now) ? t.takeBack : t.putAway, () => ui.on.take(place)));
          return node;
        }]] : []),
        ...inHand.flowers.map(([colour]) => row(colour)),
        ...gifts.map((what) => { const other = Object.keys(things).find((one) => things[one] === what); return row(what, other && placeName(other, state)); }),
        ...(inHand.flowers.length || gifts.length ? [] : [['none', null, () => el('p', 'soft pad', t.thingHow)]]),
      ];
    },
  };
}

// Who is the regular of a place: whoever the village picks, nobody, or a bot. Those that were there before come first.
export function regularPick(ui, place) {
  return {
    className: 'list',
    blocks({ people, posts, formerly, hour }) {
      const post = posts.find((one) => one.place === place);
      const here = people.filter(({ away, left }) => !away && !left);
      const elsewhere = (id) => { const other = posts.find((one) => one.id === id && one.place !== place); return other && `${t.regular}: ${t.places[other.place]}`; };
      const row = (key, picture, name, more, is, press = () => {
        const isBot = key !== 'auto' && key !== 'none';
        const done = ui.on.regular(place, isBot ? { id: key } : key);
        ui.go('village', `[data-place="${place}"]`);
        if (!done || !isBot) ui.hush(); else ui.say(`${name}, ${hour === 'night' ? t.goesMorning : t.regularSub}`);
      }) => {
        const node = told(picture, name, more, press);
        node.dataset.pick = key;
        node.setAttribute('aria-pressed', is);
        if (is) node.querySelector('.go').textContent = '✓';
        return node;
      };
      const now = here.filter(({ id }) => id === post?.id).map((bot) => [bot, t.regularNow(post.days)]);
      const before = formerly.filter((one) => one.place === place).sort((a, b) => b.days - a.days)
        .map(({ id, days }) => [here.find((bot) => bot.id === id), [t.regularBefore(days), elsewhere(id)].filter(Boolean).join(' · ')]).filter(([bot]) => bot);
      const known = [...now, ...before];
      const others = here.filter((bot) => !known.some(([one]) => one === bot)).map((bot) => [bot, elsewhere(bot.id)]);
      const out = people.find(({ id, away }) => id === post?.id && away); // its page has the way back in
      return [
        ['top', null, () => top(t.regularPick, ui.back)],
        ['where', null, () => title(t.places[place])],
        ['auto', !post || post.by === 'auto', () => row('auto', el('span'), t.regularAuto, t.regularAutoSub, !post || post.by === 'auto')],
        ['none', post?.by === 'none', () => row('none', el('span'), t.regularEmpty, null, post?.by === 'none')],
        ...(out ? [['out', [out.name, out.look, post.by], () => row(out.id, face(out.look, 1), out.name, t.gone, post.by === 'hand', () => ui.open(botPage, out.id))]] : []),
        ...[...known, ...others].map(([{ id, name, look }, more]) => [id, [name, look, more, post], () => row(id, face(look, 1), name, more, post?.by === 'hand' && post.id === id)]),
        ['keeps', null, () => el('p', 'soft pad', t.regularKeeps)],
      ];
    },
  };
}

// One of two lots to build next.
export function chooser(ui) {
  return {
    className: 'list',
    about: ({ choices }) => choices.length > 0,
    blocks({ choices, lots }) {
      const now = lots.find(({ next }) => next);
      return [
        ['top', null, () => top(t.board, ui.back)],
        ['head', null, () => title(t.chooseNext)],
        ['two', [choices, now.id], () => {
          const row = el('div', 'two');
          row.append(...choices.map((id) => {
            const node = button('', undefined, () => ui.on.choose(id));
            node.dataset.choose = id;
            node.setAttribute('aria-pressed', id === now.id);
            node.append(wholePlace(id), el('span', '', t.places[id]), el('small', '', id === now.id ? t.chosen : t.thisOne));
            return node;
          }));
          return row;
        }],
        ['left', now, () => el('p', 'pad', now.covered ? t.opensNext : t.toGo(now.need - now.done))],
        ['sub', null, () => el('p', 'soft pad', t.chooseSub)],
      ];
    },
  };
}
