// The language, the bots and the sky, and the page of one bot.
import { PIN } from '../art/icons.mjs';
import { draw, H, W } from '../art/draw.mjs';
import { button, choice, el, field, icon, paint, title, top } from '../parts.mjs';
import { speechStrip } from '../speech.mjs';
import { t } from '../words.mjs';
import { lookPage } from './look.mjs';
import { botFace } from './team.mjs';

export function setup(ui) {
  return {
    className: 'list',
    blocks({ people, sky }) {
      const bots = [...people].sort((a, b) => a.away - b.away);
      return [
        ['language', null, () => title(t.language)],
        ['speech', null, () => speechStrip(ui.on.speak)],
        ['bots', bots.length, () => title(t.botsHead, bots.length || undefined)],
        ['says', !bots.length, () => el('p', 'soft pad', bots.length ? t.botsSub : t.noBots)],
        ['faces', bots.map(({ id, name, look, chosen, away }) => [id, name, look, chosen, away]), () => {
          const list = el('div', 'faces');
          list.append(...bots.map((bot) => botFace(bot, () => ui.open(botPage, bot.id))));
          return list;
        }],
        ['more', null, () => title(t.moreHead)],
        ['sky', null, () => el('h3', 'label', t.sky)],
        ['skies', sky, () => choice([['now', t.skyNow], ['fast', t.skyFast]], sky, ui.on.sky)],
      ];
    },
  };
}

export const portrait = (look, width) => paint(draw(look), W, H, Math.max(3, Math.min(5, Math.floor((width * 2 - 16) / W))));

export function botPage(ui, id) {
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

  return {
    className: 'list',
    about: (state) => Boolean(find(state)),
    blocks(state) {
      const bot = find(state);
      const { name, given, nick, look, away, linked, chosen } = bot;
      const teams = state.teams.filter(({ id: team, members }) => members.length || team === chosen);
      return [
        ['top', name, () => top(name, ui.back)],
        ['portrait', [look, ui.width()], () => { const node = el('div', 'portrait'); node.append(portrait(look, ui.width())); return node; }],
        ...(linked ? [] : [['unlinked', null, () => el('p', 'soft pad', t.unlinked)]]),
        ['look', null, () => button('wide', t.changeLook, () => ui.open(lookPage, id))],
        ...(bot.bot && linked ? [['remake', null, () => { const again = button('wide', t.remake, () => ui.on.remake(id)); again.dataset.remake = id; return again; }]] : []),
        ['nick', null, () => title(t.nickname)],
        ['field', [given, nick], () => field(t.nickname, nick ?? '', { most: 20, placeholder: given ?? '' }, (text) => ui.on.call(id, text))],
        ['named', [given, nick], () => el('p', 'soft pad', nick && given ? t.realName(given) : t.nickSub)],
        ['team', null, () => title(t.team)],
        ['teams', [chosen, bot.autoName, teams.map((team) => [team.id, team.name])], () => teamChoice(bot, teams)],
        ['why', [chosen, bot.why], () => reason(bot)],
        ...(chosen ? [['auto', null, () => button('wide', t.backAuto, () => ui.on.join(id, null))]] : []),
        ['out', away, () => title(away ? t.gone : t.out)],
        ['hides', null, () => el('p', 'soft pad', t.outSub)],
        ['door', away, () => { const door = button('wide', away ? t.moveIn : t.moveOut, () => ui.on.away(id, !away)); door.dataset.door = id; return door; }],
      ];
    },
  };
}
