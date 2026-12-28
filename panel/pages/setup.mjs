// The language, the bots and the sky, and the page of one bot.
import { PIN } from '../art/icons.mjs';
import { draw, H, W } from '../art/draw.mjs';
import { button, choice, dateOf, el, field, icon, paint, title, told, top } from '../parts.mjs';
import { speechStrip } from '../speech.mjs';
import { t } from '../words.mjs';
import { wholePlace } from './garden.mjs';
import { lookPage } from './look.mjs';
import { botFace } from './team.mjs';

export function setup(ui) {
  return {
    className: 'list',
    blocks({ people, asked, told, sky }) {
      // Until everybody said what they do, and the mail was read, nobody is called quiet.
      const isQuiet = (bot) => asked && told && bot.quiet;
      const here = people.filter(({ away }) => !away);
      const faces = (name, bots) => (bots.length ? [[`faces ${name}`, bots.map(({ id, name, look, chosen, away }) => [id, name, look, chosen, away]), () => {
        const list = el('div', 'faces');
        list.dataset.faces = name;
        list.append(...bots.map((bot) => botFace(bot, () => ui.open(botPage, bot.id))));
        return list;
      }]] : []);
      const [busy, quiet, away] = [here.filter((bot) => !isQuiet(bot)), here.filter(isQuiet), people.filter((bot) => bot.away)];
      return [
        ['language', null, () => title(t.language)],
        ['speech', null, () => speechStrip(ui.on.speak)],
        ['bots', busy.length, () => title(t.botsHead, busy.length || undefined)],
        ['says', !people.length, () => el('p', 'soft pad', people.length ? t.botsSub : t.noBots)],
        ...faces('here', busy),
        ...(quiet.length ? [['quiet', quiet.length, () => title(t.quietHead, quiet.length)], ['quietSub', null, () => el('p', 'soft pad', t.quietSub)]] : []),
        ...faces('quiet', quiet),
        ...(away.length ? [['away', away.length, () => title(t.awayHead, away.length)]] : []),
        ...faces('away', away),
        ['more', null, () => title(t.moreHead)],
        ['sky', null, () => el('h3', 'label', t.sky)],
        ['skies', sky, () => choice([['now', t.skyNow], ['fast', t.skyFast]], sky, ui.on.sky)],
      ];
    },
  };
}

export const portrait = (look, width) => paint(draw(look), W, H, Math.max(3, Math.min(5, Math.floor((width * 2 - 16) / W))));

// What is known of a day, in words.
function saysOf({ done, failed, stopped, unknown, knocked }) {
  const all = [done && t.dayDone(done), failed && t.dayFailed(failed), stopped && t.dayStopped(stopped), unknown && t.dayUnknown(unknown), knocked && t.dayKnocked].filter(Boolean);
  return all.length ? all : [t.dayNone];
}

export function botPage(ui, id) {
  let picked = null; // a day the owner pressed
  const find = ({ people }) => people.find((bot) => bot.id === id);

  function teamChoice({ chosen, autoName }, teams) {
    const node = el('select');
    node.setAttribute('aria-label', t.team);
    node.append(new Option(t.auto(autoName ?? t.aloneTeam), ''), ...teams.map((team) => new Option(team.name, team.id)),
      new Option(t.aloneTeam, 'none'), new Option(`+ ${t.newTeam}`, 'new'));
    node.value = chosen ?? '';
    node.addEventListener('change', () => ui.on.join(id, node.value || null));
    return node;
  }
  function reason({ why, chosen }) {
    const node = el('p', 'soft pad', chosen ? t.whyHand : why ? t.requests(why.asks, why.name) : t.whyNone);
    if (chosen) node.prepend(icon(PIN));
    return node;
  }

  // Two rows of seven days, today at the end.
  function week(days, shown) {
    const node = el('div', 'week');
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', t.days);
    node.append(...days.map((one) => {
      const cell = button([one.kind && `is-${one.kind}`, one.knocked && 'is-knocked'].filter(Boolean).join(' '), undefined, () => { picked = one.day; ui.redraw(); });
      cell.dataset.day = one.day;
      cell.setAttribute('aria-label', [t.newsDay(dateOf(one.day)), ...saysOf(one)].join(', '));
      cell.setAttribute('aria-pressed', one === shown);
      return cell;
    }));
    return node;
  }
  function key(kinds) { // what the colours say
    const node = el('p', 'soft pad key');
    node.append(...['is-done', 'is-bad', 'is-knocked'].flatMap((kind, i) => { if (!kinds[i]) return []; const one = el('span', '', t.daysKey[i]); one.prepend(el('i', kind)); return one; }));
    return node;
  }
  function place({ place: spot, days }) {
    const row = told(wholePlace(spot, 1), `${t.itsPlace}: ${t.places[spot]}`, t.postDay(days), () => ui.go('village', `[data-place="${spot}"]`));
    row.dataset.go = spot;
    return row;
  }
  function wide(name, text, press) {
    const node = button('wide', text, press);
    node.dataset[name] = id;
    return node;
  }

  return {
    className: 'list',
    about: (state) => Boolean(find(state)),
    blocks(state) {
      const bot = find(state);
      const { name, given, nick, look, away, linked, chosen, days } = bot;
      const shown = days.find(({ day }) => day === picked) ?? days.findLast(({ kind, knocked }) => kind || knocked) ?? days.at(-1);
      const post = state.posts.find((one) => one.id === id && one.up);
      const teams = state.teams.filter(({ id: team, members }) => members.length || team === chosen);
      return [
        ['top', name, () => top(name, ui.back)],
        ['portrait', [look, ui.width()], () => { const node = el('div', 'portrait'); node.append(portrait(look, ui.width())); return node; }],
        ...(linked ? [['chat', null, () => { const node = wide('chat', t.openChat, () => ui.on.visit(id)); node.classList.add('keep'); return node; }]] : [['unlinked', null, () => el('p', 'soft pad', t.unlinked)]]),
        ['pair', away, () => { const node = el('div', 'pair2'); if (!away) node.append(wide('see', t.seeWindow, () => ui.go('village', `[data-bot="${id}"]`))); node.append(wide('look', t.changeLook, () => ui.open(lookPage, id))); return node; }],
        ['days', null, () => title(t.days)],
        ['week', [days, shown], () => week(days, shown)],
        ...((kinds) => (kinds.some(Boolean) ? [['key', kinds, () => key(kinds)]] : []))([days.some(({ kind }) => kind === 'done'), days.some(({ kind }) => kind === 'bad'), days.some(({ knocked }) => knocked)]),
        ['day', shown, () => el('p', 'pad', `${t.newsDay(dateOf(shown.day))}: ${saysOf(shown).map((one) => one.replace(/(?<=\d) | (?=\d)/g, '\u00a0')).join('\u00a0· ')}`)], // a number stays with its word
        ['how', null, () => el('p', 'soft pad', t.daysNote)],
        ...(away ? [] : [ // it has no window, and no place is kept for it
          ...(post ? [['place', post, () => place(post)]] : []),
        ]),
        ['nick', null, () => title(t.nickname)],
        ['field', [given, nick], () => field(t.nickname, nick ?? '', { most: 20, placeholder: given ?? '' }, (text) => ui.on.call(id, text))],
        ['named', [given, nick], () => el('p', 'soft pad', nick && given ? t.realName(given) : t.nickSub)],
        ['team', null, () => title(t.team)],
        ['teams', [chosen, bot.autoName, teams.map((team) => [team.id, team.name])], () => teamChoice(bot, teams)],
        ['why', [chosen, bot.why], () => reason(bot)],
        ...(chosen ? [['auto', null, () => button('wide', t.backAuto, () => ui.on.join(id, null))]] : []),
        ...(bot.bot && linked ? [['remake', null, () => { const node = wide('remake', t.remake, () => ui.on.remake(id)); node.classList.add('rare'); return node; }]] : []),
        ...(away ? [['out', null, () => title(t.gone)]] : []),
        ['door', away, () => { const door = button('wide rare', away ? t.moveIn : t.moveOut, () => ui.on.away(id, !away)); door.dataset.door = id; return door; }],
        ...(away ? [] : [['hides', null, () => el('p', 'soft pad', t.outSub)]]),
      ];
    },
  };
}
