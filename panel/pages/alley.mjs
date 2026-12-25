// Who is doing what, house by house: every team under a roof of its own, every bot without a team in a hut.
import { RAMP, Canvas } from '../art/engine.mjs';
import { CUPS, GLASS, PIN } from '../art/icons.mjs';
import { drawEmpty, EMPTY_H, EMPTY_W, NOTES } from '../art/notes.mjs';
import { drawRopes, drawStreet, layout, PLATE_H, ropeColour } from '../art/street.mjs';
import { drawGround, HOURS, LANTERNS, LOT_W } from '../art/town.mjs';
import { drawWindow, FRAMES, WIN_H, WIN_W } from '../art/windows.mjs';
import { at, button, calmly, el, face, icon, K, paint } from '../parts.mjs';
import { language, t } from '../words.mjs';
import { teamCard, together } from './team.mjs';

const MANY = 6; // with more bots there is a row to find one
const CUP = [30, 60, 120]; // minutes a light is on until each cup
const GRASS = 40; // the grass of a lot without its pavement

const KNOCK = ['..ooooooooo..', '.oyyyyyyyyyo.', 'oyyyyyyyyyyyo', 'oyyyykkkyyyyo', 'oyyyykkkyyyyo', 'oyyyykkkyyyyo', 'oyyyyykyyyyyo', 'oyyyyyyyyyyyo', 'oyyyykkkyyyyo', 'oyyyyyyyyyyyo', '.oyyyyyyyyyo.', '..oooyyoooo..', '....oyo......', '....oo.......'];
export const LETTER = ['ooooooooooo', 'owwwwwwwwwo', 'orwwwwwwwro', 'owrwwwwwrwo', 'owwrwwwrwwo', 'owwwrrrwwwo', 'owwwwwwwwwo', 'ooooooooooo'];
export const REPLY = ['ooooooooooo', 'owwwwwwwnwo', 'owwwwwwnnwo', 'ownwwwnnwwo', 'ownnwnnwwwo', 'owwnnnwwwwo', 'owwwnwwwwwo', 'ooooooooooo'];

// How many Korean letters wide a name is. Four fit a plate, and five when they stand close.
const broad = (name) => [...name].reduce((sum, letter) => sum + (letter > '\u2e80' ? 1 : 0.6), 0);

const url = (canvas) => `url(${canvas.toDataURL()})`;
const kept = {}; // hour to its sky and its grass
const scene = (hour) => (kept[hour] ??= { sky: url(drawSky(hour)), grass: url(paint(drawGround(hour).slice(0, LOT_W * GRASS * 4), LOT_W, GRASS)) });
export const grassAt = (hour) => scene(hour).grass;

function drawSky(hour) { // dithered bands
  const { sky } = HOURS[hour];
  const px = new Uint8Array(64 * 120 * 4);
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < 120; y += 1) for (let x = 0; x < 64; x += 1) {
    const band = y / 120 * 4.4 - 0.3 + ((bayer[(y % 4) * 4 + x % 4] + 0.5) / 16 - 0.5) * 0.7;
    px.set([...sky[Math.max(0, Math.min(4, Math.round(band)))], 255], (y * 64 + x) * 4);
  }
  return paint(px, 64, 120);
}

// One more star over the first roofs for every note after the lanterns.
function drawStars(width, extra) {
  const canvas = new Canvas(width, 60, 1, true);
  for (let i = 0; i < 14; i += 1) canvas.put((i * 67 + 13) % width, (i * 41 + 7) % 60, 'white', 0, { e: 3 + (i % 3) });
  for (let i = 0; i < extra; i += 1) canvas.put((i * 67 + 31) % width, (i * 41 + 3) % 17, 'yellow', 0, { e: 6 });
  return paint(canvas.render(), width, 60);
}

export function alley(ui) {
  let wanted = null; // what is looked for, null: not looking
  let filter = ''; // 'wait' or 'work': only those stay bright
  const behavior = calmly() ? 'auto' : 'smooth';

  const drawn = new Map(); // part name to what it was last drawn from
  const changed = (part, from) => {
    const key = JSON.stringify(from);
    if (drawn.get(part) === key) return false;
    drawn.set(part, key);
    return true;
  };
  const homes = new Map(); // bot id to the parts of its window
  const signs = new Map(); // team id to the sign on its roof
  const letters = new Map(); // a letter on a rope to its picture
  const streets = el('div', 'streets');
  const ground = el('div', 'ground');
  let stars = el('span');
  let ropes = el('span', 'ropes');
  ground.append(stars);
  streets.append(ground, ropes);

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
    const under = ui.main.contains(streets) ? [...homes.values()].filter(({ window, badge }) => (!window.classList.contains('is-rest') || !badge.hidden)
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
    window.append(pane, plate, knock, badge);
    const note = button('note', undefined, () => ui.go('notes', `[data-note="${id}"]`));
    note.dataset.open = id;
    const cup = button('note cup', undefined, () => ui.say(cup.dataset.says));
    return { window, pane, plate, knock, badge, note, cup };
  }

  function updateHome(bot, place, talks, by) {
    if (!homes.has(bot.id)) homes.set(bot.id, makeHome(bot.id));
    const home = homes.get(bot.id);
    at(home.window, place.x - 1, place.y - 1, WIN_W + 2, WIN_H + PLATE_H + 4);
    home.window.className = `home is-${bot.status}${fits(bot) ? '' : ' is-dim'}`;
    const mine = talks.filter(({ from, to }) => from === bot.id || to === bot.id);
    const says = mine.map(({ from, to, phase }) => (from === bot.id ? t.gives[phase](by.get(to).name) : t.takes[phase](by.get(from).name)));
    home.window.setAttribute('aria-label', [bot.name, t.status[bot.status], t.note[bot.note], ...says].filter(Boolean).join(', '));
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
    const pose = bot.status === 'rest' && bot.note ? 'idle' : bot.status;
    if (changed(`home ${bot.id}`, [bot.look, pose])) {
      const n = FRAMES[pose];
      home.pane.style.setProperty('--n', n);
      home.pane.replaceChildren(paint(Array.from({ length: n }, (_, f) => drawWindow(bot.look, pose, f)), WIN_W, WIN_H, K, n));
    }
    home.note.hidden = !bot.note;
    at(home.note, place.x + WIN_W - 12, place.y + WIN_H - 8);
    if (bot.note && changed(`note ${bot.id}`, bot.note)) home.note.replaceChildren(icon(NOTES[bot.note]));
    home.note.setAttribute('aria-label', t.openNote(bot.name));
    // How long the light has been on, and no more: the cup knows nothing about the work.
    const minutes = bot.status === 'work' && bot.since ? Math.floor((Date.now() - bot.since) / 60000) : 0;
    const cup = CUP.filter((from) => minutes >= from).length;
    home.cup.hidden = !cup;
    at(home.cup, place.x + 1, place.y + WIN_H - 10);
    if (cup) {
      if (changed(`cup ${bot.id}`, cup)) home.cup.replaceChildren(icon(CUPS[cup - 1]));
      home.cup.dataset.says = t.lit(t.span(minutes));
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

  // One letter goes once along its rope and stays close to the end it went to.
  function updateLetters(talks, plan) {
    const now = new Set();
    for (const { from, to, phase, at: sent, points } of talks) if (phase !== 'wait') {
      const key = `${from} ${to} ${phase} ${sent}`;
      now.add(key);
      const isNew = !letters.has(key);
      if (isNew) {
        const node = el('span', `letter is-${phase}`);
        node.append(icon(phase === 'reply' ? REPLY : LETTER));
        letters.set(key, node);
        streets.append(node);
      }
      const way = phase === 'reply' ? [...points].reverse() : points;
      const far = [0];
      for (let i = 1; i < way.length; i += 1) far.push(far[i - 1] + Math.abs(way[i][0] - way[i - 1][0]) + Math.abs(way[i][1] - way[i - 1][1]));
      const all = far.at(-1);
      const move = ([x, y]) => `translate(${Math.max(0, Math.min(plan.width - 11, x - 5)) * K}px, ${(y - 2) * K}px)`;
      const stop = all * 0.7;
      const i = Math.max(1, far.findIndex((f) => f >= stop));
      const part = (stop - far[i - 1]) / (far[i] - far[i - 1] || 1);
      const rest = way[i].map((v, axis) => Math.round(way[i - 1][axis] + (v - way[i - 1][axis]) * part));
      const node = letters.get(key);
      node.style.transform = move(rest);
      if (isNew && behavior === 'smooth') {
        const steps = [...way.slice(0, i), rest];
        const long = [...far.slice(0, i), stop];
        node.animate(steps.map((point, n) => ({ transform: move(point), offset: long[n] / stop })), { duration: 500 + all * 14, easing: 'linear' });
      }
    }
    for (const [key, node] of letters) if (!now.has(key)) { node.remove(); letters.delete(key); }
  }

  function update(state, here, room) {
    const { hour, cleared, talks } = state;
    const width = ui.width();
    const by = new Map(here.map((bot) => [bot.id, bot]));
    const teams = state.teams.filter(({ members }) => members.length);
    const plan = layout(teams, here.filter(({ team }) => !team).map(({ id }) => id), width, room);
    streets.style.height = `${plan.height * K}px`;
    if (changed('sky', hour)) {
      streets.style.backgroundImage = scene(hour).sky;
      streets.style.backgroundColor = `rgb(${HOURS[hour].sky[4]})`;
    }
    const extra = Math.max(0, Math.min(80, cleared - LANTERNS));
    if (changed('stars', [hour, width, extra])) {
      const next = hour === 'day' ? el('span') : drawStars(width, extra);
      stars.replaceWith(next);
      stars = next;
    }
    const lit = new Map(teams.map(({ id }) => [id, together(state, id)]));
    plan.streets.forEach((street, i) => {
      const bulbs = street.houses.map(({ id }) => lit.get(id) ?? 0);
      if (!ground.children[i + 1]) ground.append(el('div', 'street'));
      if (!changed(`street ${i}`, [hour, width, street, bulbs])) return;
      const node = at(ground.children[i + 1], 0, street.y, width, street.h);
      node.style.backgroundImage = i ? scene(hour).grass : '';
      node.replaceChildren(paint(drawStreet(street, width, hour, lit), width, street.h));
    });
    while (ground.children.length > plan.streets.length + 1) {
      ground.lastChild.remove();
      drawn.delete(`street ${ground.children.length - 1}`);
    }

    for (const [id, home] of homes) if (!plan.homes.has(id)) {
      home.window.remove();
      home.note.remove();
      home.cup.remove();
      homes.delete(id);
      for (const part of ['home', 'note', 'badge', 'cup']) drawn.delete(`${part} ${id}`);
    }
    for (const [id, sign] of signs) if (!lit.has(id)) { sign.remove(); signs.delete(id); drawn.delete(`sign ${id}`); }

    const focused = streets.contains(document.activeElement) ? document.activeElement : null;
    let before = ground;
    // In the order they are seen, so the keyboard goes house by house.
    for (const house of plan.streets.flatMap(({ houses }) => houses)) {
      const team = teams.find(({ id }) => id === house.id);
      for (const node of [...(team ? [updateSign(house, team)] : []), ...house.members.flatMap((id) => updateHome(by.get(id), plan.homes.get(id), talks, by))]) {
        if (before.nextSibling !== node) before.after(node);
        before = node;
      }
    }
    if (changed('ropes', [width, talks, talks.map(({ from }) => by.get(from).look.colour), [...plan.homes].map(([id, { x, y }]) => [id, x, y])])) {
      const roped = drawRopes(plan, talks, (id) => by.get(id).look.colour);
      const next = talks.length ? at(paint(roped.px, plan.width, plan.height), 0, 0) : el('span');
      next.classList.add('ropes');
      ropes.replaceWith(next);
      ropes = next;
      updateLetters(roped.talks, plan);
    }
    // Moving a node drops its focus.
    if (focused && document.activeElement !== focused && focused.isConnected && !focused.hidden) focused.focus({ preventScroll: true });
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
  function filters(counts) {
    const node = el('div', 'tools');
    const find = button('find', undefined, () => { wanted = ''; filter = ''; ui.redraw(); ui.main.querySelector('.tools input').focus({ preventScroll: true }); });
    find.append(icon(GLASS));
    find.setAttribute('aria-label', t.find);
    node.append(find);
    for (const [id, say] of [['wait', t.knocking], ['work', t.awake]]) {
      const one = button('', say(counts[id]), () => { filter = filter === id ? '' : id; ui.redraw(); });
      one.dataset.filter = id;
      one.setAttribute('aria-pressed', filter === id);
      node.append(one);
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

  function nobody(hour) {
    const node = el('div', 'nobody');
    node.style.backgroundImage = scene(hour).sky;
    node.append(paint(drawEmpty(hour), EMPTY_W, EMPTY_H));
    return node;
  }

  return {
    className: 'alley',
    blocks(state) {
      const here = state.people.filter(({ away }) => !away);
      if (!here.length) return [['nobody', state.hour, () => nobody(state.hour)], ['hello', null, () => el('p', 'hello', t.hello)]];
      const blocks = [];
      [moving] = state.moves;
      if (moving) {
        const { name, team, why } = here.find(({ id }) => id === moving);
        const news = { name, team: state.teams.find(({ id }) => id === team).name, why };
        blocks.push(['moved', [moving, news], () => moved(news)]);
      }
      const counts = Object.fromEntries(['wait', 'work'].map((one) => [one, here.filter(({ status }) => status === one).length]));
      const many = here.length > MANY;
      if (!many) wanted = null;
      if (!many || !counts[filter]) filter = '';
      if (many) blocks.push(wanted === null ? ['filters', [filter, counts], () => filters(counts)] : ['search', null, search]);
      update(state, here, Math.floor(ui.main.clientHeight / K) - (many ? 26 : 0));
      return [...blocks, ['streets', null, () => streets]];
    },
    after({ hour }) {
      if (streets.isConnected) streets.parentNode.style.backgroundImage = scene(hour).grass;
      const none = ui.main.querySelector('.none');
      if (none) none.hidden = [...homes.values()].some(({ window }) => !window.classList.contains('is-dim'));
      lookBelow();
    },
    leave() { below.hidden = true; },
  };
}
