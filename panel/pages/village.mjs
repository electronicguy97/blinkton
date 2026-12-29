// The village: one road from the square down, past the houses and the places that grew between them. A window shows what
// its bot does, and who rests sits outside.
import { BAYER, Canvas, RAMP } from '../art/engine.mjs';
import { CUPS, GLASS } from '../art/icons.mjs';
import { drawEmpty, EMPTY_H, EMPTY_W, NOTES } from '../art/notes.mjs';
import { drawCovered, drawHouses, drawPavement, drawPlace, drawSteps, drawStones, LOW, PLACE_H, PLACE_W, SIGN, SPOTS, squareSpots, STEP, stepsAt, village as plot, way } from '../art/road.mjs';
import { BIRD_H, BIRD_W, drawBird, drawSquare, PERCH, spots, SQUARE_H } from '../art/square.mjs';
import { POT_H, POT_W } from '../art/flowers.mjs';
import { drawTool, POST_H, POST_W, standOf, TOOL_AT, TOOLS } from '../art/post.mjs';
import { GUESTS, KEEPSAKES, RIDERS, sizeOf } from '../art/guests.mjs';
import { drawRows } from '../art/sprite.mjs';
import { SWING } from '../art/tree.mjs';
import { drawRopes, PATH, PLATE_H, ropeColour } from '../art/street.mjs';
import { drawGround, HOURS, LOT_W } from '../art/town.mjs';
import { BOT_H, BOT_W, DOG_H, DOG_W, drawAway, drawBot, drawDog } from '../art/villager.mjs';
import { FRAMES, WIN_H, WIN_W } from '../art/windows.mjs';
import { at, brief, broad, button, calmly, el, face, icon, K, paint, strip } from '../parts.mjs';
import { CUP, LANTERNS, together } from '../rules.mjs';
import { EMPTY } from '../stays.mjs';
import { walk } from '../walk.mjs';
import { language, t } from '../words.mjs';
import { minutes } from './notes.mjs';
import { guest, guestPicture } from './album.mjs';
import { bed, chooser, placeName as nameOf, thingCard, thingName, thingPicture } from './garden.mjs';
import { board, greeting, keeperCard, keptBy, placeCard, asksShown, postsShown, signpost, taken, treeCard } from './square.mjs';
import { teamCard } from './team.mjs';

const MANY = 6; // with more bots there is a row to find one
const DOGS = 3; // with more letters on their way only the stones are lit
const GRASS = 40; // the grass of a lot without its pavement

const KNOCK = ['..ooooooooo..', '.oyyyyyyyyyo.', 'oyyyyyyyyyyyo', 'oyyyykkkyyyyo', 'oyyyykkkyyyyo', 'oyyyykkkyyyyo', 'oyyyyykyyyyyo', 'oyyyyyyyyyyyo', 'oyyyykkkyyyyo', 'oyyyyyyyyyyyo', '.oyyyyyyyyyo.', '..oooyyoooo..', '....oyo......', '....oo.......'];
export const LETTER = ['ooooooooooo', 'owwwwwwwwwo', 'orwwwwwwwro', 'owrwwwwwrwo', 'owwrwwwrwwo', 'owwwrrrwwwo', 'owwwwwwwwwo', 'ooooooooooo'];
export const REPLY = ['ooooooooooo', 'owwwwwwwnwo', 'owwwwwwnnwo', 'ownwwwnnwwo', 'ownnwnnwwwo', 'owwnnnwwwwo', 'owwwnwwwwwo', 'ooooooooooo'];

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
  const posts = new Map(); // place to the post of its regular
  const things = new Map(); // place to the flower or the thing that stands there
  const guests = new Map(); // an animal to its picture
  const watching = new Map(); // an animal on the screen to the timer that says it was seen
  const letters = new Map(); // a letter on its way to its picture
  const land = el('div', 'land');
  const ground = el('div', 'ground');
  const roads = el('div', 'roads'); // the ways of the letters
  const squareBoard = button('spot', undefined, () => { const { news } = ui.state(); ui.open(board, news); ui.on.boardSeen(postsShown(news), asksShown(news)); });
  squareBoard.dataset.spot = 'board';
  const squareBed = button('spot', undefined, () => ui.openCard(bed));
  squareBed.dataset.spot = 'bed';
  const squareBox = button('spot', undefined, () => ui.go('mail'));
  squareBox.dataset.spot = 'box';
  const squareTree = button('spot', undefined, () => ui.openCard(treeCard));
  squareTree.dataset.spot = 'tree';
  const squareDog = button('spot', undefined, () => { ui.go('notes'); ui.open(taken); });
  squareDog.dataset.spot = 'dog';
  const bird = el('span', 'bird');
  land.append(ground, squareBoard, squareTree, squareBed, squareBox, squareDog, bird, roads);
  let tops = new Map(); // bot id to where its window was
  let watched = false; // whether somebody saw the last picture, with everybody where they belong
  let greeted = false;
  let pointed = null; // the way somebody asked to see: 'from to'
  let unpoint;

  // What nobody sees does not move.
  const sight = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) target.classList.toggle('is-far', !isIntersecting); }, { root: ui.main, rootMargin: '60px' });

  // A guest that was on the screen for three seconds was seen, and may go on.
  const eyes = new IntersectionObserver((seen) => {
    for (const { target, isIntersecting } of seen) {
      const id = target.dataset.guest;
      clearTimeout(watching.get(id));
      watching.delete(id);
      const look = () => watching.set(id, setTimeout(() => { if (document.hidden) look(); else ui.on.guestSeen(id); }, 3000));
      if (isIntersecting) look();
    }
  }, { root: ui.main, threshold: 1 });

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
    const under = ui.main.contains(land) ? [...homes.values()].filter(({ window, talks }) => (!window.classList.contains('is-rest') || talks)
      && !window.classList.contains('is-dim') && window.getBoundingClientRect().top > edge) : [];
    const waits = under.filter(({ window }) => window.classList.contains('is-wait'));
    const first = waits.length ? waits : under; // who waits for the owner is no busy bot
    first.sort((a, b) => a.window.getBoundingClientRect().top - b.window.getBoundingClientRect().top);
    below.hidden = !under.length;
    below.textContent = waits.length ? t.belowWaits(waits.length) : t.below(under.length);
    if (under.length) below.dataset.first = first[0].window.dataset.bot;
  }

  const fits = (bot) => (!filter || bot.status === filter)
    && (!wanted || `${bot.name} ${bot.given ?? ''}`.toLowerCase().includes(wanted.trim().toLowerCase()));

  function makeHome(id) {
    const window = button('home', undefined, () => ui.on.visit(id));
    window.dataset.bot = id;
    window.addEventListener('keydown', (event) => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); }); // held down since the search
    const pane = at(el('span', 'pane'), 1, 1, WIN_W, WIN_H);
    const plate = at(el('span', 'plate'), 0, WIN_H + 3, WIN_W + 2, PLATE_H);
    const knock = at(el('span', 'knock'), WIN_W - 9, -5);
    knock.append(icon(KNOCK));
    const where = el('span', 'at'); // the name of the place it went to
    window.append(pane, plate, knock, where);
    sight.observe(window);
    const note = button('note', undefined, () => ui.go('notes', `[data-note="${id}"]`));
    note.dataset.open = id;
    const cup = button('note cup', undefined, () => ui.say(cup.dataset.says));
    return { window, pane, plate, knock, where, note, cup, talks: false };
  }

  // out: the place where the bot sits outside, if it does. potted: whether a flower stands on its sill.
  function updateHome(bot, place, talks, by, out, potted) {
    if (!homes.has(bot.id)) homes.set(bot.id, makeHome(bot.id));
    const home = homes.get(bot.id);
    at(home.window, place.x - 1, place.y - 1, WIN_W + 2, WIN_H + PLATE_H + 4);
    for (const [name, is] of [['is-work', bot.status === 'work'], ['is-wait', bot.status === 'wait'], ['is-rest', bot.status === 'rest'], ['is-out', out], ['is-dim', !fits(bot)]]) home.window.classList.toggle(name, Boolean(is));
    const mine = talks.filter(({ from, to }) => from === bot.id || to === bot.id);
    const says = mine.map(({ from, to, phase }) => (from === bot.id ? t.gives[phase](by.get(to).name) : t.takes[phase](by.get(from).name)));
    home.window.setAttribute('aria-label', [out ? t.awayAt(bot.name, placeName(out)) : `${bot.name}, ${t.status[bot.status]}`, t.note[bot.note], ...says].filter(Boolean).join(', '));
    const others = [...new Set(mine.map(({ from, to }) => (from === bot.id ? to : from)))].map((id) => by.get(id));
    home.talks = mine.length > 0;
    home.plate.textContent = brief(bot.name);
    home.plate.classList.toggle('is-tight', broad(bot.name) > 4.6 && broad(bot.name) <= 5);
    // The plate cuts a long name, and the road does not say who writes to whom.
    home.window.classList.toggle('is-end', Boolean(pointed?.split(' ').includes(bot.id)));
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
    home.cup.hidden = !cup || (potted && Boolean(bot.note)); // a sill has room for two
    at(home.cup, place.x + (potted ? POT_W : 1), place.y + WIN_H - 10);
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
    if (changed(`sign ${team.id}`, [team.name, language])) {
      sign.replaceChildren(el('span', '', team.name));
      sign.setAttribute('aria-label', t.openTeam(team.name));
      sign.title = team.name;
    }
    return sign;
  }

  // Ends a walk: the picture changes under it.
  function stop(node) {
    node.classList.remove('is-walking');
    for (const move of node.getAnimations()) move.cancel();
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

    // The dog carries a letter once, and then the stones wait alone. Inside a house the rope is enough: a letter would hide faces.
    const now = new Set();
    for (const { talk: { from, to, phase, at: sent }, points } of ways.filter(({ talk, road }) => road && talk.phase !== 'wait').slice(0, DOGS)) {
      const key = `${from} ${to} ${phase} ${sent}`;
      now.add(key);
      const path = (phase === 'reply' ? [...points].reverse() : points).map(([x, y]) => [Math.max(DOG_W / 2, Math.min(plan.width - DOG_W / 2, x)), y + 4]);
      const [x, y] = path.at(-1);
      const isNew = !letters.has(key);
      if (isNew) {
        const node = el('span', `letter is-${phase}`);
        letters.set(key, node);
        land.append(node);
      }
      const node = at(letters.get(key), x - DOG_W / 2, y - DOG_H, DOG_W, DOG_H);
      const dog = (steps) => paint(steps.map((step) => drawDog(hour, { kind: phase === 'reply' ? 'answer' : 'ask', step })), DOG_W, DOG_H, K, steps.length);
      if (isNew || node.dataset.hour !== hour) { stop(node); node.replaceChildren(dog([0])); }
      node.dataset.hour = hour;
      if (isNew) node.stand = () => { node.classList.remove('is-walking'); node.replaceChildren(node.dog([0])); };
      node.dog = dog;
      if (!isNew || behavior !== 'smooth') continue;
      node.replaceChildren(dog([0, 1]));
      node.classList.add('is-walking');
      walk(node, path, { pace: 18, most: 12000 }, node.stand);
    }
    for (const [key, node] of letters) if (!now.has(key)) { node.remove(); letters.delete(key); }
  }

  // One row of the land: its steps, and then what stands on it.
  function drawRow(row, i, { hour, width, lit, grown, mail, plots, tree, home }) {
    const own = (px, x, y, w, h) => at(paint(px, w, h), x, y);
    const parts = i ? [own(drawSteps(row, hour), stepsAt(row, width), 0, STEP, row.h - PATH)] : [];
    const pavement = () => own(drawPavement(width, hour), 0, row.h - PATH, width, PATH);
    if (row.kind === 'square') parts.push(own(drawSquare(width, hour, { mail, bed: plots, tree: tree.stage, home }), 0, 0, width, SQUARE_H));
    if (row.kind === 'street') parts.push(own(drawHouses(row, width, hour, lit), 0, 0, width, row.h));
    if (row.kind === 'empty') parts.push(pavement(), own(drawEmpty(hour), 5, -1, EMPTY_W, EMPTY_H));
    if (row.kind === 'places') parts.push(pavement(), ...row.at.map((x, n) => {
      const lot = row.lots[n];
      return own(lot?.covered ? drawCovered(hour) : drawPlace(lot ?? { id: 'garden', at: [1], step: 0 }, hour, Boolean(lot) && grown >= LANTERNS, n % 2), x, 0, PLACE_W, PLACE_H);
    }));
    return parts;
  }

  const placeName = (id) => (id === 'square' ? t.square : t.places[id]);
  function updatePlace(lot, x, y, regular) {
    if (!places.has(lot.id)) {
      const node = button('place', undefined, () => {
        const { lots: now, choices } = ui.state();
        if (choices.length && now.find(({ id }) => id === lot.id)?.next) ui.open(chooser); else ui.openCard(placeCard, lot.id);
      });
      node.dataset.place = lot.id;
      places.set(lot.id, node);
    }
    const node = at(places.get(lot.id), x, y, PLACE_W, PLACE_H);
    if (changed(`place ${lot.id}`, [Boolean(lot.covered), language])) node.replaceChildren(...(lot.covered ? [at(el('span', 'soon', t.tomorrow), ...SIGN)] : []));
    node.setAttribute('aria-label', [t.places[lot.id], lot.covered ? t.tomorrow : lot.next && t.toGo(lot.need - lot.done), regular && `${t.regular}: ${regular}`].filter(Boolean).join(', '));
    return node;
  }

  // Where a thing and a guest stand at a place: { thing: x of its middle, guest: x of its left edge, foot, row }.
  function standing(plan, place) {
    const [kind, id] = place.split(':');
    const foot = (row) => plan.rows[row].pave + PATH - LOW;
    if (kind === 'sill') { const { x, y, row } = plan.homes.get(id); return { thing: x + (POT_W >> 1), sill: y + WIN_H, guest: x + 6, foot: foot(row), row }; }
    if (kind === 'home' || kind === 'team') {
      const row = plan.rows.findIndex(({ houses = [] }) => houses.some((house) => (kind === 'team' ? house.id === id : !house.id && house.members[0] === id)));
      const house = plan.rows[row].houses.find((one) => (kind === 'team' ? one.id === id : !one.id && one.members[0] === id));
      return { thing: house.x + house.w - 8, guest: house.x + house.w - 33, foot: foot(row), row };
    }
    if (kind === 'empty') return { thing: 48, guest: 58, foot: foot(1), row: 1 };
    const row = plan.rows.findIndex(({ lots = [] }) => lots.some((lot) => lot.id === place));
    if (row < 0) return null;
    const x = plan.rows[row].at[plan.rows[row].lots.findIndex((lot) => lot.id === place)];
    return { thing: x + SPOTS[place].thing + 5, guest: x + SPOTS[place].guest, foot: foot(row), row };
  }
  // The posts of the regulars, behind everything else at their places: [[row, node]]. Only the one at the empty house is pressed.
  function updatePosts(plan, state) {
    const { hour } = state;
    const spot = (place) => {
      const row = plan.rows.findIndex(({ kind, lots = [] }) => (place === EMPTY ? kind === 'empty' : lots.some(({ id }) => id === place)));
      return row < 0 ? null : { row, x: place === EMPTY ? 0 : plan.rows[row].at[plan.rows[row].lots.findIndex(({ id }) => id === place)] };
    };
    const all = state.posts.filter(({ place, up }) => up && spot(place));
    for (const [place, node] of posts) if (!all.some((one) => one.place === place)) { node.remove(); posts.delete(place); drawn.delete(`post ${place}`); }
    return all.map((post) => {
      const { place, stage } = post;
      if (!posts.has(place)) {
        const node = place === EMPTY ? button('post', undefined, () => ui.openCard(keeperCard)) : el('span', 'post');
        if (place !== EMPTY) node.setAttribute('aria-hidden', 'true');
        node.dataset.post = place;
        posts.set(place, node);
      }
      const { row, x } = spot(place);
      const stand = standOf(place);
      const node = at(posts.get(place), x + stand.x, plan.rows[row].pave + PATH - LOW - POST_H, POST_W, POST_H);
      const { look, sign, name } = keptBy(post, state);
      if (changed(`post ${place}`, [look, sign, stage, hour])) node.replaceChildren(...signpost(look, sign, stage, hour, stand.side));
      if (place === EMPTY) node.setAttribute('aria-label', `${t.keeper}: ${name}`);
      return [row, node];
    });
  }

  // Whatever stands somewhere: [[row, node]]. The flower of a bot that sits outside is in its hand.
  function updateThings(plan, state) {
    const { hour, out } = state;
    const seen = (place) => { const [kind, id] = place.split(':'); return kind !== 'sill' || (plan.homes.has(id) && !out.has(id)); };
    const all = Object.entries(state.things).filter(([place]) => seen(place) && standing(plan, place));
    for (const [place, node] of things) if (!all.some(([other]) => other === place)) { node.remove(); things.delete(place); drawn.delete(`thing ${place}`); }
    const nodes = all.map(([place, what]) => {
      if (!things.has(place)) {
        const node = button('thing', undefined, () => ui.openCard(...(SPOTS[place] ? [placeCard, place] : [thingCard, place])));
        node.dataset.thing = place;
        things.set(place, node);
      }
      const { thing, foot, sill = foot, row } = standing(plan, place);
      const [w, h] = KEEPSAKES[what] ? sizeOf(KEEPSAKES[what]) : [POT_W, POT_H];
      const node = at(things.get(place), thing - (w >> 1), sill - h, w, h);
      if (changed(`thing ${place}`, [what, hour])) node.replaceChildren(thingPicture(what, hour));
      node.classList.toggle('is-lit', what === 'bat' && hour !== 'day');
      node.setAttribute('aria-label', `${thingName(what)}, ${nameOf(place, state)}`);
      return [row, node];
    });
    for (const [id, node] of guests) if (!state.guests.here.some((one) => one.id === id)) { eyes.unobserve(node); clearTimeout(watching.get(id)); watching.delete(id); node.remove(); guests.delete(id); drawn.delete(`guest ${id}`); }
    const onSquare = state.guests.here.filter(({ at: place }) => !standing(plan, place)).map(({ id }) => id);
    const rider = state.tree.stage >= SWING.from && SWING.x + 7 <= spots(plan.width).box[0] ? // in a narrow panel the box is in front of the swing
      onSquare.find((id) => RIDERS[id]) : undefined;
    for (const { id, at: place } of state.guests.here) {
      if (!guests.has(id)) {
        const node = button('guest', undefined, () => { ui.on.guestSeen(id); ui.open(guest, id); });
        node.dataset.guest = id;
        guests.set(id, node);
        eyes.observe(node);
      }
      const rides = id === rider;
      const [w, h] = sizeOf((rides ? RIDERS : GUESTS)[id]);
      const { guest: x, foot, row } = rides ? { guest: SWING.x - (w >> 1), foot: id === 'bat' ? SWING.y - 2 : SWING.y + 3, row: 0 }
        : standing(plan, place) ?? { guest: squareSpots(plan.width).guests[onSquare.filter((one) => one !== rider).indexOf(id)], foot: plan.rows[0].pave + PATH - LOW + 1, row: 0 };
      const node = at(guests.get(id), Math.max(0, x), foot - h, w, h);
      if (changed(`guest ${id}`, [hour, rides])) node.replaceChildren(rides ? paint(drawRows(RIDERS[id], hour), w, h) : guestPicture(id, K, hour));
      node.setAttribute('aria-label', `${t.guests[id]}, ${rides ? t.swing : nameOf(place, state)}`);
      nodes.push([row, node]);
    }
    return nodes;
  }

  function holding(role, hour) {
    const node = at(el('span', 'tool'), ...TOOL_AT);
    node.append(paint(drawTool(role, hour), 9, 9));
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
      const flower = state.things[`sill:${id}`] ?? null;
      // At its own place a regular has the tool of its job at hand, unless it holds a flower.
      const tool = !flower && (bot.look.role ?? 'none') !== 'none' && TOOLS[bot.look.role] && state.posts.some((post) => post.up && post.place === place && post.id === id && post.stage >= 2);
      const rest = () => [paint(drawBot(bot.look, state.hour, { pose: spot.sit ? 'sit' : 'stand', flower }), BOT_W, BOT_H), ...(tool ? [holding(bot.look.role, state.hour)] : [])];
      if (changed(`out ${id}`, [bot.look, state.hour, spot.sit, flower, tool])) { stop(node); node.replaceChildren(...rest()); }
      node.rest = rest;
      // It walks only when somebody sees it leave its window.
      if (!isNew || !watched || behavior !== 'smooth') continue;
      const foot = [spot.x + BOT_W / 2, spot.foot];
      const road = way({ ...plan, homes: new Map([['home', plan.homes.get(id)], ['there', { x: foot[0] - 14, row: spot.row }]]) }, 'home', 'there');
      node.replaceChildren(paint([0, 1].map((step) => drawBot(bot.look, state.hour, { pose: 'walk', step, flower })), BOT_W, BOT_H, K, 2));
      node.classList.add('is-walking');
      walk(node, [...road.map(([x, y]) => [x, y + PATH - LOW - 1]), foot], { pace: 22, most: 9000 }, () => { node.classList.remove('is-walking'); node.replaceChildren(...node.rest()); });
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
    const something = state.news.guests.length || state.news.flowers.length || state.news.lots.length || state.news.posts.length || state.news.asks || state.news.paper;
    const plots = state.plots.map((one) => one && (one.left ? ['bud', 'seed'][one.left - 1] : one.colour));
    plan.rows.forEach((row, i) => {
      if (!ground.children[i]) ground.append(el('div'));
      const node = at(ground.children[i], 0, row.y, width, row.h);
      const { y, pave, houses = [], ...from } = row;
      if (!changed(`row ${i}`, [hour, width, from, houses.map(({ id, x }) => [x, lit.get(id) ?? 0]), row.kind === 'square' ? [mail, plots, state.tree.stage, !something, Math.max(0, Math.min(80, grown - LANTERNS))] : grown >= LANTERNS])) return;
      node.className = `band is-${row.kind}`;
      node.style.background = row.kind === 'places' ? `${scene(hour).lawn} 0 0 / ${LOT_W * K}px ${PLACE_H * K}px repeat-x` : '';
      node.replaceChildren(...drawRow(row, i, { hour, width, lit, grown, mail, plots, tree: state.tree, home: !something }));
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
      for (const part of ['home', 'note', 'cup']) drawn.delete(`${part} ${id}`);
    }
    for (const [id, sign] of signs) if (!lit.has(id)) { sign.remove(); signs.delete(id); drawn.delete(`sign ${id}`); }
    for (const [id, node] of places) if (!lots.some((lot) => lot.id === id)) { node.remove(); places.delete(id); drawn.delete(`place ${id}`); }

    const focused = land.contains(document.activeElement) ? document.activeElement : null;
    const where = spots(width);
    // Whoever stands in front takes the presses there, and the rest of what is behind stays free.
    const { bots: stand } = squareSpots(width);
    const front = [...out].filter(([id, { place }]) => place === 'square' && by.has(id)).map(([, { seat }]) => stand[seat]);
    const free = ([x, y, w, h]) => {
      const from = front.find((one) => one < x + w && one + BOT_W > x);
      if (from === undefined) return [x, y, w, h];
      const top = plan.rows[0].pave + PATH - LOW + 1 - BOT_H;
      if (from <= x) { const cut = Math.min(w, from + BOT_W - x); return w - cut > 12 ? [x + cut, y, w - cut, h] : [x, y, w, top - y]; }
      return [x, y, w, top - y];
    };
    at(squareBoard, ...free(where.board)).setAttribute('aria-label', something ? `${t.board}, ${t.boardNew}` : t.board);
    bird.hidden = !something;
    if (changed('bird', hour)) at(bird, ...PERCH, BIRD_W, BIRD_H).replaceChildren(paint(drawBird(hour), BIRD_W, BIRD_H));
    squareDog.hidden = !state.taken?.today;
    at(squareDog, squareSpots(width).dog, plan.rows[0].pave + 4 - DOG_H, DOG_W, DOG_H).setAttribute('aria-label', t.dogHere);
    if (changed('dog', hour)) squareDog.replaceChildren(paint(drawDog(hour, { kind: 'notes' }), DOG_W, DOG_H));
    at(squareBox, ...where.box).setAttribute('aria-label', t.box);
    squareTree.hidden = where.tree[2] < 12; // no room beside the box: the board shows it
    at(squareTree, ...where.tree).setAttribute('aria-label', `${t.tree}, ${t.treeDay(state.tree.days)}, ${t.treeLooks[state.tree.stage]}`);
    at(squareBed, ...free(where.bed)).setAttribute('aria-label', t.bed);
    const standingThere = [...updatePosts(plan, state), ...updateThings(plan, state)];
    const regularOf = (place) => { const post = state.posts.find((one) => one.place === place && one.up); return post && by.get(post.id)?.name; };
    let before = bird;
    // In the order they are seen, so the keyboard goes down the road.
    for (const [i, row] of plan.rows.entries()) for (const node of [
      ...(row.houses ?? []).flatMap((house) => {
        const team = teams.find(({ id }) => id === house.id);
        return [...(team ? [updateSign(house, team)] : []), ...house.members.flatMap((id) => updateHome(by.get(id), plan.homes.get(id), talks, by, out.get(id)?.place, state.things[`sill:${id}`]))];
      }),
      ...(row.lots ?? []).map((lot, n) => updatePlace(lot, row.at[n], row.y, regularOf(lot.id))),
      ...standingThere.filter(([n]) => n === i).map(([, node]) => node),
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

  // The first window that is still bright, or nothing when nobody is looked for.
  const found = () => (wanted?.trim() ? [...homes.values()].map(({ window }) => window).filter((window) => !window.classList.contains('is-dim'))
    .sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft)[0] : undefined);
  // Dims the windows, and never moves a house.
  function sift() {
    ui.redraw();
    found()?.scrollIntoView({ block: 'center' });
  }
  function search() {
    const node = el('div', 'tools');
    const input = el('input');
    Object.assign(input, { type: 'search', placeholder: t.find, value: wanted });
    input.setAttribute('aria-label', t.find);
    input.addEventListener('input', () => { wanted = input.value; sift(); });
    const end = () => { wanted = null; ui.redraw(); ui.main.querySelector('.find').focus({ preventScroll: true }); };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') end();
      if (event.key !== 'Enter' || event.isComposing) return; // that one only ends a letter
      // To the window and no further: opening a chat puts its notes away. The window must not get this press too.
      event.preventDefault();
      const window = found();
      window?.scrollIntoView({ block: 'center' });
      window?.focus({ preventScroll: true });
    });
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
    if (many && ui.state().asked) { // until everybody was asked nobody knows how many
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
      if (wanted !== null) blocks.push(['search', null, search], ...(first ? [['urgent', [first.id, first.name, first.since && minutes(first.since)], () => { const row = tools(0, false, first); row.classList.add('is-second'); return row; }]] : []));
      else if (many || first) blocks.push(['tools', [filter, working, many, state.asked, first && [first.id, first.name, first.since && minutes(first.since)]], () => tools(working, many, first)]);
      update(state, here);
      return [...blocks, ['land', null, () => land], ...(here.length ? [] : [['hello', state.found, () => el('p', 'hello', state.found ? t.hello : t.looking)]]), ...(state.cleared || state.plots.some(Boolean) ? [] : [['how', null, () => el('p', 'how', t.howTo)]])];
    },
    after({ hour, greet }) {
      if (greet && !greeted) { greeted = true; queueMicrotask(() => ui.openCard(greeting, greet)); }
      if (land.isConnected) land.parentNode.style.background = `${scene(hour).grass} 0 0 / ${LOT_W * K}px ${GRASS * K}px`;
      const none = ui.main.querySelector('.none');
      if (none) none.hidden = [...homes.values()].some(({ window }) => !window.classList.contains('is-dim'));
      lookBelow();
    },
    leave() {
      below.hidden = true;
      watched = false;
      for (const timer of watching.values()) clearTimeout(timer);
    },
    // Lights one way for a moment.
    show(way) {
      pointed = way;
      clearTimeout(unpoint);
      unpoint = setTimeout(() => { pointed = null; ui.redraw(); }, 5000);
    },
  };
}
