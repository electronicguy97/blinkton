// The village: one road from the square down, past the houses and the places that grew between them. A window shows what
// its bot does, and who rests sits outside.
import { BAYER, Canvas, RAMP } from '../art/engine.mjs';
import { CUPS, GLASS, PIN } from '../art/icons.mjs';
import { drawEmpty, EMPTY_H, EMPTY_W, NOTES } from '../art/notes.mjs';
import { drawCovered, drawHouses, drawPavement, drawPlace, drawSteps, drawStones, LOW, PLACE_H, PLACE_W, SIGN, SPOTS, squareSpots, STEP, stepsAt, village as plot, way } from '../art/road.mjs';
import { drawSquare, spots, SQUARE_H } from '../art/square.mjs';
import { drawRopes, PATH, PLATE_H, ropeColour } from '../art/street.mjs';
import { drawGround, HOURS, LOT_W } from '../art/town.mjs';
import { BOT_H, BOT_W, DOG_H, DOG_W, drawAway, drawBot, drawDog } from '../art/villager.mjs';
import { FRAMES, WIN_H, WIN_W } from '../art/windows.mjs';
import { at, button, calmly, el, face, icon, K, paint, strip } from '../parts.mjs';
import { CUP, LANTERNS, together } from '../rules.mjs';
import { walk } from '../walk.mjs';
import { language, t } from '../words.mjs';
import { minutes } from './notes.mjs';
import { board, placeCard } from './square.mjs';
import { teamCard } from './team.mjs';

const MANY = 6; // with more bots there is a row to find one
const DOGS = 3; // with more letters on their way only the stones are lit
const GRASS = 40; // the grass of a lot without its pavement

const KNOCK = ['..ooooooooo..', '.oyyyyyyyyyo.', 'oyyyyyyyyyyyo', 'oyyyykkkyyyyo', 'oyyyykkkyyyyo', 'oyyyykkkyyyyo', 'oyyyyykyyyyyo', 'oyyyyyyyyyyyo', 'oyyyykkkyyyyo', 'oyyyyyyyyyyyo', '.oyyyyyyyyyo.', '..oooyyoooo..', '....oyo......', '....oo.......'];
export const LETTER = ['ooooooooooo', 'owwwwwwwwwo', 'orwwwwwwwro', 'owrwwwwwrwo', 'owwrwwwrwwo', 'owwwrrrwwwo', 'owwwwwwwwwo', 'ooooooooooo'];
export const REPLY = ['ooooooooooo', 'owwwwwwwnwo', 'owwwwwwnnwo', 'ownwwwnnwwo', 'ownnwnnwwwo', 'owwnnnwwwwo', 'owwwnwwwwwo', 'ooooooooooo'];

// How many Korean letters wide a name is. Four fit a plate, and five when they stand close.
const broad = (name) => [...name].reduce((sum, letter) => sum + (letter > '\u2e80' ? 1 : 0.6), 0);

// The first part of a way, up to so much of its length.
function part(points, much) {
  const long = points.slice(1).map(([x, y], i) => Math.abs(x - points[i][0]) + Math.abs(y - points[i][1]));
  let left = long.reduce((sum, one) => sum + one, 0) * much;
  const out = [points[0]];
  for (let i = 0; i < long.length && left > 0; left -= long[i], i += 1) out.push(points[i + 1].map((v, axis) => Math.round(points[i][axis] + (v - points[i][axis]) * Math.min(1, left / (long[i] || 1)))));
  return out;
}

const url = (canvas) => `url(${canvas.toDataURL()})`;
const kept = {}; // hour to its sky, the grass around everything and the lawn of a row of places
const scene = (hour) => (kept[hour] ??= { sky: url(drawSky(hour)), grass: url(paint(drawGround(hour).slice(0, LOT_W * GRASS * 4), LOT_W, GRASS)), lawn: url(paint(drawGround(hour).slice(0, LOT_W * PLACE_H * 4), LOT_W, PLACE_H)) });

const SKY = 60;
function drawSky(hour) { // dithered bands
  const { sky } = HOURS[hour];
  const px = new Uint8Array(64 * SKY * 4);
  for (let y = 0; y < SKY; y += 1) for (let x = 0; x < 64; x += 1) {
    const band = y / SKY * 4.4 - 0.3 + BAYER[y % 4][x % 4] * 0.7;
    px.set([...sky[Math.max(0, Math.min(4, Math.round(band)))], 255], (y * 64 + x) * 4);
  }
  return paint(px, 64, SKY);
}

// One more star over the square for every note after the lanterns.
function drawStars(width, extra) {
  const canvas = new Canvas(width, 60, 1, true);
  for (let i = 0; i < 14; i += 1) canvas.put((i * 67 + 13) % width, (i * 41 + 7) % 60, 'white', 0, { e: 3 + (i % 3) });
  for (let i = 0; i < extra; i += 1) canvas.put((i * 67 + 31) % width, (i * 41 + 3) % 17, 'yellow', 0, { e: 6 });
  return paint(canvas.render(), width, 60);
}

export function village(ui) {
  let wanted = null; // what is looked for, null: not looking
  let filter = ''; // 'work': only those stay bright
  const behavior = calmly() ? 'auto' : 'smooth';

  const drawn = new Map(); // part name to what it was last drawn from
  const changed = (part, from) => {
    const key = JSON.stringify(from);
    if (drawn.get(part) === key) return false;
    drawn.set(part, key);
    return true;
  };
  const homes = new Map(); // bot id to the parts of its window
  const outside = new Map(); // bot id to its picture on the road
  const signs = new Map(); // team id to the sign on its roof
  const places = new Map(); // lot id to the button over it
  const letters = new Map(); // a letter on its way to its picture
  const land = el('div', 'land');
  const ground = el('div', 'ground');
  const roads = el('div', 'roads'); // the ways of the letters
  const squareBoard = button('spot', undefined, () => ui.open(board));
  squareBoard.dataset.spot = 'board';
  const squareBox = button('spot', undefined, () => ui.go('mail'));
  squareBox.dataset.spot = 'box';
  land.append(ground, squareBoard, squareBox, roads);
  let tops = new Map(); // bot id to where its window was
  let watched = false; // whether somebody saw the last picture, with everybody where they belong
  let pointed = null; // the way somebody asked to see: 'from to'
  let unpoint;

  // What nobody sees does not move.
  const sight = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) target.classList.toggle('is-far', !isIntersecting); }, { root: ui.main, rootMargin: '60px' });

  // Who works, waits or talks under the lower edge: how many, and a way to the first one.
  const below = button('below', '', () => {
    const { window } = homes.get(below.dataset.first);
    window.scrollIntoView({ block: 'center', behavior });
    window.focus({ preventScroll: true });
  });
  below.hidden = true;
  ui.root.append(below);
  function lookBelow() {
    const edge = ui.main.getBoundingClientRect().bottom - 40;
    const under = ui.main.contains(land) ? [...homes.values()].filter(({ window, badge }) => (!window.classList.contains('is-rest') || !badge.hidden)
      && !window.classList.contains('is-dim') && window.getBoundingClientRect().top > edge) : [];
    under.sort((a, b) => a.window.getBoundingClientRect().top - b.window.getBoundingClientRect().top);
    below.hidden = !under.length;
    below.textContent = t.below(under.length);
    if (under.length) below.dataset.first = under[0].window.dataset.bot;
  }

  const fits = (bot) => (!filter || bot.status === filter)
    && (!wanted || `${bot.name} ${bot.given ?? ''}`.toLowerCase().includes(wanted.trim().toLowerCase()));

  function makeHome(id) {
    const window = button('home', undefined, () => ui.on.visit(id));
    window.dataset.bot = id;
    const pane = at(el('span', 'pane'), 1, 1, WIN_W, WIN_H);
    const plate = at(el('span', 'plate'), 0, WIN_H + 3, WIN_W + 2, PLATE_H);
    const knock = at(el('span', 'knock'), WIN_W - 9, -5);
    knock.append(icon(KNOCK));
    const badge = el('span', 'badge');
    const where = el('span', 'at'); // the name of the place it went to
    window.append(pane, plate, knock, badge, where);
    sight.observe(window);
    const note = button('note', undefined, () => ui.go('notes', `[data-note="${id}"]`));
    note.dataset.open = id;
    const cup = button('note cup', undefined, () => ui.say(cup.dataset.says));
    return { window, pane, plate, knock, badge, where, note, cup };
  }

  // out: the place where the bot sits outside, if it does.
  function updateHome(bot, place, talks, by, out) {
    if (!homes.has(bot.id)) homes.set(bot.id, makeHome(bot.id));
    const home = homes.get(bot.id);
    at(home.window, place.x - 1, place.y - 1, WIN_W + 2, WIN_H + PLATE_H + 4);
    for (const [name, is] of [['is-work', bot.status === 'work'], ['is-wait', bot.status === 'wait'], ['is-rest', bot.status === 'rest'], ['is-out', out], ['is-dim', !fits(bot)]]) home.window.classList.toggle(name, Boolean(is));
    const mine = talks.filter(({ from, to }) => from === bot.id || to === bot.id);
    const says = mine.map(({ from, to, phase }) => (from === bot.id ? t.gives[phase](by.get(to).name) : t.takes[phase](by.get(from).name)));
    home.window.setAttribute('aria-label', [out ? t.awayAt(bot.name, placeName(out)) : `${bot.name}, ${t.status[bot.status]}`, t.note[bot.note], ...says].filter(Boolean).join(', '));
    // Who is at the other end of the rope: a face, or how many.
    home.badge.hidden = !mine.length;
    const others = [...new Set(mine.map(({ from, to }) => (from === bot.id ? to : from)))].map((id) => by.get(id));
    if (mine.length && changed(`badge ${bot.id}`, [others.length > 1 ? others.length : others[0].look, by.get(mine[0].from).look.colour])) {
      home.badge.style.setProperty('--rope', `rgb(${RAMP[ropeColour(by.get(mine[0].from).look.colour)][5]})`);
      home.badge.replaceChildren(others.length > 1 ? el('b', '', others.length) : face(others[0].look, 1));
    }
    home.plate.textContent = bot.name;
    home.plate.classList.toggle('is-tight', broad(bot.name) > 4.6 && broad(bot.name) <= 5);
    // The plate cuts a long name, and the badge does not say who.
    home.window.title = [bot.name, others.length && t.talksWith(others.map(({ name }) => name).join(', '))].filter(Boolean).join('\n');
    home.knock.hidden = bot.status !== 'wait';
    home.where.hidden = !out;
    home.where.replaceChildren(...(out ? [el('i'), t.short[out]] : []));
    const pose = out ? 'out' : bot.status === 'rest' && bot.note ? 'idle' : bot.status;
    if (changed(`home ${bot.id}`, [bot.look, pose])) {
      home.pane.style.setProperty('--n', FRAMES[pose] ?? 1);
      home.pane.replaceChildren(out ? paint(drawAway(bot.look), WIN_W, WIN_H) : strip(bot.look, pose));
    }
    home.note.hidden = !bot.note;
    at(home.note, place.x + WIN_W - 12, place.y + WIN_H - 8);
    if (bot.note && changed(`note ${bot.id}`, bot.note)) home.note.replaceChildren(icon(NOTES[bot.note]));
    home.note.setAttribute('aria-label', t.openNote(bot.name));
    // How long the light has been on, and no more: the cup knows nothing about the work.
    const lit = bot.status === 'work' && bot.since ? minutes(bot.since) : 0;
    const cup = CUP.filter((from) => lit >= from).length;
    home.cup.hidden = !cup;
    at(home.cup, place.x + 1, place.y + WIN_H - 10);
    if (cup) {
      if (changed(`cup ${bot.id}`, cup)) home.cup.replaceChildren(icon(CUPS[cup - 1]));
      home.cup.dataset.says = t.lit(t.span(lit));
      home.cup.setAttribute('aria-label', `${bot.name}: ${home.cup.dataset.says}`);
    }
    return [home.window, home.cup, home.note];
  }

  function updateSign(house, team) {
    if (!signs.has(team.id)) signs.set(team.id, button('sign', undefined, () => ui.openCard(teamCard, team.id)));
    const sign = at(signs.get(team.id), house.x + 4, house.y + 5, house.w - 8, 14);
    sign.dataset.team = team.id;
    if (changed(`sign ${team.id}`, [team.name, team.hand, language])) {
      sign.replaceChildren(...(team.hand ? [icon(PIN)] : []), el('span', '', team.name));
      sign.setAttribute('aria-label', t.openTeam(team.name));
      sign.title = team.name;
    }
    return sign;
  }

  // The ways of all letters: lit stones on the road between two houses, a rope inside one.
  function updateRoads(plan, talks, by, hour) {
    const ways = [];
    const inside = new Map(); // a house to the talks in it
    const track = new Map(); // who asked to its lane
    for (const talk of talks) {
      const [a, b] = [plan.homes.get(talk.from), plan.homes.get(talk.to)];
      const colour = ropeColour(by.get(talk.from).look.colour);
      if (a.house === b.house) { inside.set(a.house, [...(inside.get(a.house) ?? []), talk]); continue; }
      if (!track.has(talk.from)) track.set(talk.from, track.size % 3);
      const points = way(plan, talk.from, talk.to, track.get(talk.from));
      const ys = points.map(([, y]) => y);
      const [from, to] = [Math.min(...ys), Math.max(...ys) + 3];
      ways.push({ talk, points, road: true, picture: () => at(paint(drawStones(points, colour, plan.width, from, to), plan.width, to - from), 0, from) });
    }
    for (const [{ x, y, w, h }, own] of inside) {
      const local = { width: w, height: h, homes: new Map([...plan.homes].map(([id, home]) => [id, { x: home.x - x, y: home.y - y, rail: Math.floor(home.y - y + WIN_H + PLATE_H + 3.5) }])) };
      const roped = drawRopes(local, own, (id) => by.get(id).look.colour);
      roped.talks.forEach((talk, i) => ways.push({ talk, points: talk.points.map(([a, b]) => [a + x, b + y]), picture: i ? null : () => at(paint(roped.px, w, h), x, y) }));
    }
    roads.replaceChildren(...ways.flatMap(({ talk, picture }) => {
      const node = picture?.();
      node?.classList.toggle('is-shown', pointed === `${talk.from} ${talk.to}`);
      return node ?? [];
    }));

    // Inside a house a letter goes along the rope. Between houses the dog carries it once, and then the stones wait alone.
    const now = new Set();
    let dogs = 0;
    for (const { talk: { from, to, phase, at: sent }, points, road } of ways) if (phase !== 'wait') {
      if (road && (dogs += 1) > DOGS) continue;
      const key = `${from} ${to} ${phase} ${sent}`;
      now.add(key);
      const path = phase === 'reply' ? [...points].reverse() : points;
      const [w, h] = road ? [DOG_W, DOG_H] : [11, 8];
      const trip = (road ? path.map(([x, y]) => [x, y + 4]) : part(path, 0.7).map(([x, y]) => [x, y + 6])).map(([x, y]) => [Math.max(w / 2, Math.min(plan.width - w / 2, x)), y]);
      const [x, y] = trip.at(-1);
      const isNew = !letters.has(key);
      if (isNew) {
        const node = el('span', `letter is-${phase}${road ? ' is-dog' : ''}`);
        letters.set(key, node);
        land.append(node);
      }
      const node = at(letters.get(key), x - w / 2, y - h, w, h);
      const dog = (steps) => paint(steps.map((step) => drawDog(hour, { kind: phase === 'reply' ? 'answer' : 'ask', step })), DOG_W, DOG_H, K, steps.length);
      if (isNew || node.dataset.hour !== hour) node.replaceChildren(road ? dog([0]) : icon(phase === 'reply' ? REPLY : LETTER));
      node.dataset.hour = hour;
      if (!isNew || behavior !== 'smooth') continue;
      if (road) { node.replaceChildren(dog([0, 1])); node.classList.add('is-walking'); }
      walk(node, trip, { pace: road ? 18 : 14, most: 12000 }, () => { if (road) { node.classList.remove('is-walking'); node.replaceChildren(dog([0])); } });
    }
    for (const [key, node] of letters) if (!now.has(key)) { node.remove(); letters.delete(key); }
  }

  // One row of the land: its steps, and then what stands on it.
  function drawRow(row, i, { hour, width, lit, grown, mail }) {
    const own = (px, x, y, w, h) => at(paint(px, w, h), x, y);
    const parts = i ? [own(drawSteps(row, hour), stepsAt(row, width), 0, STEP, row.h - PATH)] : [];
    const pavement = () => own(drawPavement(width, hour), 0, row.h - PATH, width, PATH);
    if (row.kind === 'square') parts.push(own(drawSquare(width, hour, { mail }), 0, 0, width, SQUARE_H));
    if (row.kind === 'street') parts.push(own(drawHouses(row, width, hour, lit), 0, 0, width, row.h));
    if (row.kind === 'empty') parts.push(pavement(), own(drawEmpty(hour), 5, -1, EMPTY_W, EMPTY_H));
    if (row.kind === 'places') parts.push(pavement(), ...row.at.map((x, n) => {
      const lot = row.lots[n];
      return own(lot?.covered ? drawCovered(hour) : drawPlace(lot ?? { id: 'garden', at: [1], step: 0 }, hour, Boolean(lot) && grown >= LANTERNS, n % 2), x, 0, PLACE_W, PLACE_H);
    }));
    return parts;
  }

  const placeName = (id) => (id === 'square' ? t.square : t.places[id]);
  function updatePlace(lot, x, y) {
    if (!places.has(lot.id)) {
      const node = button('place', undefined, () => ui.openCard(placeCard, lot.id));
      node.dataset.place = lot.id;
      places.set(lot.id, node);
    }
    const node = at(places.get(lot.id), x, y, PLACE_W, PLACE_H);
    if (changed(`place ${lot.id}`, [Boolean(lot.covered), language])) node.replaceChildren(...(lot.covered ? [at(el('span', 'soon', t.tomorrow), ...SIGN)] : []));
    node.setAttribute('aria-label', [t.places[lot.id], lot.covered ? t.tomorrow : lot.next && t.toGo(lot.need - lot.done)].filter(Boolean).join(', '));
    return node;
  }

  // A bot that sits outside. Its window is the same button and says so, so this one is only for the pointer.
  function updateOutside(plan, state, by) {
    for (const [id, node] of outside) if (!state.out.has(id) || !by.has(id)) { node.remove(); outside.delete(id); drawn.delete(`out ${id}`); }
    for (const [id, { place, seat }] of state.out) {
      const bot = by.get(id);
      if (!bot) continue;
      let spot;
      if (place === 'square') spot = { x: squareSpots(plan.width).bots[seat], foot: plan.rows[0].pave + PATH - LOW + 1, row: 0 };
      else {
        const row = plan.rows.find((one) => one.lots?.some((lot) => lot.id === place));
        const { bot: from, sit = 0 } = SPOTS[place];
        spot = { x: row.at[row.lots.findIndex((lot) => lot.id === place)] + from, foot: row.pave + PATH - LOW - sit, sit, row: plan.rows.indexOf(row) };
      }
      const isNew = !outside.has(id);
      if (isNew) {
        const node = button('villager', undefined, () => ui.on.visit(id));
        node.tabIndex = -1;
        node.setAttribute('aria-hidden', 'true');
        node.dataset.out = id;
        outside.set(id, node);
        land.append(node);
      }
      const node = at(outside.get(id), spot.x, spot.foot - BOT_H, BOT_W, BOT_H);
      node.title = bot.name;
      node.classList.toggle('is-dim', !fits(bot));
      const rest = () => paint(drawBot(bot.look, state.hour, { pose: spot.sit ? 'sit' : 'stand' }), BOT_W, BOT_H);
      if (changed(`out ${id}`, [bot.look, state.hour, spot.sit])) node.replaceChildren(rest());
      // It walks only when somebody sees it leave its window.
      if (!isNew || !watched || behavior !== 'smooth') continue;
      const foot = [spot.x + BOT_W / 2, spot.foot];
      const road = way({ ...plan, homes: new Map([['home', plan.homes.get(id)], ['there', { x: foot[0] - 14, row: spot.row }]]) }, 'home', 'there');
      node.replaceChildren(paint([0, 1].map((step) => drawBot(bot.look, state.hour, { pose: 'walk', step })), BOT_W, BOT_H, K, 2));
      node.classList.add('is-walking');
      walk(node, [...road.map(([x, y]) => [x, y + PATH - LOW - 1]), foot], { pace: 22, most: 9000 }, () => { node.classList.remove('is-walking'); node.replaceChildren(rest()); });
    }
  }

  function update(state, here) {
    const { hour, grown, talks, out } = state;
    const width = ui.width();
    const by = new Map(here.map((bot) => [bot.id, bot]));
    const teams = state.teams.filter(({ members }) => members.length);
    const lots = state.lots.filter(({ full, next }) => full || next);
    const plan = plot(teams, here.filter(({ team }) => !team).map(({ id }) => id), width, lots);
    // A new place moves everything under it down. What somebody looks at stays where it is.
    const seen = land.isConnected && ui.main.scrollTop > 0 && [...tops].filter(([id, y]) => plan.homes.has(id) && (y + WIN_H) * K > ui.main.scrollTop - land.offsetTop)
      .sort((a, b) => a[1] - b[1])[0];
    land.style.height = `${plan.height * K}px`;

    const lit = new Map(teams.map(({ id }) => [id, together(state, id)]));
    const mail = talks.some(({ phase }) => phase !== 'wait');
    plan.rows.forEach((row, i) => {
      if (!ground.children[i]) ground.append(el('div'));
      const node = at(ground.children[i], 0, row.y, width, row.h);
      const { y, pave, houses = [], ...from } = row;
      if (!changed(`row ${i}`, [hour, width, from, houses.map(({ id, x }) => [x, lit.get(id) ?? 0]), row.kind === 'square' ? [mail, Math.max(0, Math.min(80, grown - LANTERNS))] : grown >= LANTERNS])) return;
      node.className = `band is-${row.kind}`;
      node.style.background = row.kind === 'places' ? `${scene(hour).lawn} 0 0 / ${LOT_W * K}px ${PLACE_H * K}px repeat-x` : '';
      node.replaceChildren(...drawRow(row, i, { hour, width, lit, grown, mail }));
      if (i) return;
      node.style.background = `${scene(hour).sky} 0 0 / ${64 * K}px ${SKY * K}px repeat-x rgb(${HOURS[hour].sky[4]})`;
      if (hour !== 'day') node.prepend(drawStars(width, Math.max(0, Math.min(80, grown - LANTERNS))));
    });
    while (ground.children.length > plan.rows.length) {
      ground.lastChild.remove();
      drawn.delete(`row ${ground.children.length}`);
    }

    for (const [id, home] of homes) if (!plan.homes.has(id)) {
      sight.unobserve(home.window);
      home.window.remove();
      home.note.remove();
      home.cup.remove();
      homes.delete(id);
      for (const part of ['home', 'note', 'badge', 'cup']) drawn.delete(`${part} ${id}`);
    }
    for (const [id, sign] of signs) if (!lit.has(id)) { sign.remove(); signs.delete(id); drawn.delete(`sign ${id}`); }
    for (const [id, node] of places) if (!lots.some((lot) => lot.id === id)) { node.remove(); places.delete(id); drawn.delete(`place ${id}`); }

    const focused = land.contains(document.activeElement) ? document.activeElement : null;
    const where = spots(width);
    at(squareBoard, ...where.board).setAttribute('aria-label', t.board);
    at(squareBox, ...where.box).setAttribute('aria-label', t.box);
    let before = squareBox;
    // In the order they are seen, so the keyboard goes down the road.
    for (const row of plan.rows) for (const node of [
      ...(row.houses ?? []).flatMap((house) => {
        const team = teams.find(({ id }) => id === house.id);
        return [...(team ? [updateSign(house, team)] : []), ...house.members.flatMap((id) => updateHome(by.get(id), plan.homes.get(id), talks, by, out.get(id)?.place))];
      }),
      ...(row.lots ?? []).map((lot, n) => updatePlace(lot, row.at[n], row.y)),
    ]) {
      if (before.nextSibling !== node) before.after(node);
      before = node;
    }
    updateOutside(plan, state, by);
    if (changed('roads', [width, hour, pointed, talks, talks.map(({ from }) => by.get(from).look.colour), [...plan.homes].map(([id, { x, y }]) => [id, x, y])])) updateRoads(plan, talks, by, hour);
    // Moving a node drops its focus.
    if (focused && document.activeElement !== focused && focused.isConnected && !focused.hidden) focused.focus({ preventScroll: true });
    if (seen) ui.main.scrollTop += (plan.homes.get(seen[0]).y - seen[1]) * K;
    watched = state.asked;
    tops = new Map([...plan.homes].map(([id, { y }]) => [id, y]));
  }

  // Dims the windows, and never moves a house.
  function sift() {
    ui.redraw();
    const hit = wanted && [...homes.values()].map(({ window }) => window).filter((window) => !window.classList.contains('is-dim'))
      .sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft)[0];
    hit?.scrollIntoView({ block: 'center' });
  }
  function search() {
    const node = el('div', 'tools');
    const input = el('input');
    Object.assign(input, { type: 'search', placeholder: t.find, value: wanted });
    input.setAttribute('aria-label', t.find);
    input.addEventListener('input', () => { wanted = input.value; sift(); });
    const end = () => { wanted = null; ui.redraw(); ui.main.querySelector('.find').focus({ preventScroll: true }); };
    input.addEventListener('keydown', (event) => { if (event.key === 'Escape') end(); });
    const stop = button('', '✕', end);
    stop.setAttribute('aria-label', t.stopFind);
    const none = el('p', 'none', t.noneFound);
    none.hidden = true;
    node.append(input, stop, none);
    return node;
  }
  // Who waited longest stands over everything, and one press opens its chat.
  function tools(counts, many, first) {
    const node = el('div', 'tools');
    if (many) {
      const find = button('find', undefined, () => { wanted = ''; filter = ''; ui.redraw(); ui.main.querySelector('.tools input').focus({ preventScroll: true }); });
      find.append(icon(GLASS));
      find.setAttribute('aria-label', t.find);
      node.append(find);
    }
    if (first) {
      const urgent = button('urgent', undefined, () => ui.on.visit(first.id));
      const time = first.since && t.since(minutes(first.since));
      urgent.append(el('span', '', `! ${first.name}`), ...(time ? [el('small', '', time)] : []));
      urgent.setAttribute('aria-label', time ? t.urgentLabel(first.name, time) : `${first.name}, ${t.status.wait}. ${t.openChat}`);
      node.append(urgent);
    }
    if (many) {
      const work = button('', t.awake(counts), () => { filter = filter ? '' : 'work'; ui.redraw(); });
      work.dataset.filter = 'work';
      work.setAttribute('aria-pressed', Boolean(filter));
      node.append(work);
    }
    return node;
  }

  // Somebody was moved into another team by its talk.
  function moved({ name, team, why }) {
    const node = el('div', 'notice');
    const words = el('p', '', t.moved(name, team));
    if (why) words.append(el('small', '', t.requests(why.asks, why.name)));
    node.append(words, button('', t.ok, () => ui.on.moveSeen(moving)));
    return node;
  }
  let moving = null;

  return {
    className: 'village',
    blocks(state) {
      const here = state.people.filter(({ away }) => !away);
      const blocks = [];
      [moving] = state.moves;
      if (moving) {
        const { name, team, why } = here.find(({ id }) => id === moving);
        const news = { name, team: state.teams.find(({ id }) => id === team).name, why };
        blocks.push(['moved', [moving, news], () => moved(news)]);
      }
      const working = here.filter(({ status }) => status === 'work').length;
      const [first] = here.filter(({ status }) => status === 'wait').sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || 0);
      const many = here.length > MANY;
      if (!many) wanted = null;
      if (!many || !working) filter = '';
      if (wanted !== null) blocks.push(['search', null, search]);
      else if (many || first) blocks.push(['tools', [filter, working, many, first && [first.id, first.name, first.since && minutes(first.since)]], () => tools(working, many, first)]);
      update(state, here);
      return [...blocks, ['land', null, () => land], ...(here.length ? [] : [['hello', null, () => el('p', 'hello', t.hello)]])];
    },
    after({ hour }) {
      if (land.isConnected) land.parentNode.style.background = `${scene(hour).grass} 0 0 / ${LOT_W * K}px ${GRASS * K}px`;
      const none = ui.main.querySelector('.none');
      if (none) none.hidden = [...homes.values()].some(({ window }) => !window.classList.contains('is-dim'));
      lookBelow();
    },
    leave() { below.hidden = true; watched = false; },
    // Lights one way for a moment.
    show(way) {
      pointed = way;
      clearTimeout(unpoint);
      unpoint = setTimeout(() => { pointed = null; ui.redraw(); }, 5000);
    },
  };
}
