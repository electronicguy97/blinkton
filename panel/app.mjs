// Puts the parts together: a source reports to the village, the store keeps it, and the view draws it.
import { PLACE_W, STEP } from './art/road.mjs';
import { createOutings, sideBySide } from './outings.mjs';
import { dayOf, lotsOf, shownOf, treeOf } from './rules.mjs';
import { pairOf } from './teams.mjs';
import { logged } from './log.mjs';
import { createVillage } from './village.mjs';
import { el, K } from './parts.mjs';
import { keeper, openStore, paced, patient } from './store.mjs';
import { createView } from './view.mjs';
import { language, speak, t } from './words.mjs';

// The sky follows the clock, or runs through a day in half an hour: 15 minutes of day, 5 of dusk, 10 of night.
export function hourOf(date = new Date(), fast = false) {
  if (fast) {
    const minute = Math.floor(date / 60000) % 30;
    if (minute < 15) return 'day';
    return minute < 20 ? 'dusk' : 'night';
  }
  const hour = date.getHours();
  if (hour >= 7 && hour < 17) return 'day';
  return (hour >= 5 && hour < 7) || (hour >= 17 && hour < 19) ? 'dusk' : 'night';
}

// The sky now, and every other one there was since a moment.
export function skiesSince(from, to = Date.now(), fast = false) {
  const step = (fast ? 1 : 30) * 60000;
  const skies = [hourOf(new Date(to), fast)];
  for (let time = Math.max(from ?? to, to - 48 * step); time < to; time += step) skies.push(hourOf(new Date(time), fast));
  return [...new Set(skies)];
}

const WRONG = 8000; // ms. What went wrong is said for longer: nobody should miss it and wonder why nothing happens.

export async function startApp(root, source, bridge) {
  const isSeen = () => root.clientWidth > 0 && !document.hidden;
  const reads = patient(bridge);
  const storage = paced(reads);
  // While the village cannot be read yet the panel is not left blank.
  const say = (word) => { const line = el('p', 'hello', t[word]); line.setAttribute('role', 'status'); root.className = ''; root.replaceChildren(line); };
  const waits = [setTimeout(say, 1500, 'opening'), setTimeout(say, 20000, 'broken')];
  let chosen;
  let sky;
  let store;
  try {
    chosen = await storage.get('language');
    speak(chosen);
    sky = await storage.get('sky') === 'fast' ? 'fast' : 'now';
    store = await openStore(storage, undefined, () => (isSeen() ? 1800 : 5000)); // the panel that is seen hears the same
  } catch (error) {
    say('broken');
    throw error;
  } finally { for (const wait of waits) clearTimeout(wait); }
  reads.opened();
  root.replaceChildren();
  let first = !chosen; // until a language is chosen
  const village = logged(createVillage(store.data));
  const settings = keeper(storage, () => draw());
  let unkept = false; // whether the town could not be saved. The next change tries again.
  let lost = false; // the source tries again on its own
  let unlisted = false; // so it does with the list of bots
  let found = false; // whether it said once who is there
  let listed = false; // whether it said once who all of them are
  let told = !source.letters; // whether the source said what is on the way. Until then nobody knows.
  // A file dropped beside its place must not open in the panel.
  for (const kind of ['dragover', 'drop']) addEventListener(kind, (event) => event.preventDefault());

  const saved = (is) => { if (unkept === is) { unkept = !is; draw(); } };
  // What came of the notes that were put away since the page about them was last left: { lots, teams, bots }. And for ten
  // seconds after all of them were, how to have them back: { n, list }.
  let just = null;
  let back = null;
  let forget;
  function putAway(read) {
    const states = () => new Map(lotsOf(village.data).map(({ id, full, covered }) => [id, full || covered]));
    const lit = () => new Map(village.ties().map(({ a, b, count }) => [pairOf(a, b), count]));
    const [lots, ties] = [states(), lit()];
    const n = read.reduce((sum, [id, notes]) => sum + (village.clear(id, notes) ?? 0), 0);
    if (!n) return 0;
    const teamOf = new Map(village.people().map(({ id, team }) => [id, team]));
    const teams = [...lit()].filter(([pair, count]) => count > (ties.get(pair) ?? 0)).map(([pair]) => pair.split(' ').map((id) => teamOf.get(id))).filter(([a, b]) => a && a === b).map(([team]) => team);
    const join = (name, more) => [...new Set([...(just?.[name] ?? []), ...more])];
    just = { lots: join('lots', [...states()].filter(([id, is]) => is && !lots.get(id)).map(([id]) => id)), teams: join('teams', teams), bots: join('bots', read.map(([id]) => id)) };
    if (just.lots.length) drop();
    show();
    return n;
  }
  // An animal may drop by. Not before it is known who works: one of them comes when nobody does.
  function drop() { if (asked) village.drop(skiesSince(village.lastDrop(), Date.now(), sky === 'fast')); }
  const changing = (change) => (...args) => { const result = change(...args); show(); return result; };
  const view = createView(root, {
    seen() { save(true); }, // it was hidden, and another panel was used meanwhile
    // The chat of a bot in Orca, or where this source cannot open it, its page. pane: where the work of a note was done,
    // null when nobody told: then Orca shows the bot, and not a chat about something else.
    visit(id, pane) {
      const door = village.doorOf(id);
      if (!source.open || !door.home) { view.bot(id); return; }
      const read = village.readBy(id, pane);
      const { name } = village.people().find((bot) => bot.id === id);
      // chat: false when only the workspace could be opened. Then nobody has seen yet what went wrong.
      source.open(pane === undefined ? door : { ...door, pane }).then((opened) => {
        const n = putAway([[id, opened?.chat === false ? read.filter(({ outcome }) => outcome !== 'failed' && outcome !== 'stopped') : read]]);
        if (n) view.say(t.clearedOf(name, n));
      }, () => view.say(t.notOpened, WRONG));
    },
    clear: putAway,
    clearAll(list) {
      const kept = village.keepsake(list);
      const n = putAway(list);
      if (!n) return; // pressed twice
      back = { n, list: kept };
      clearTimeout(forget);
      forget = setTimeout(() => { back = null; draw(); }, 10000);
      draw();
    },
    undoClear: changing(() => {
      if (!back) return; // its time was over
      village.giveBack(back.list);
      back = null;
      just = null;
    }),
    notesLeft() { back = null; just = null; draw(); },
    dogGivesBack: changing(() => village.dogGivesBack()),
    boardSeen: changing((...shown) => village.boardSeen(Date.now(), ...shown)),
    plant: changing(village.plant),
    put: changing((...args) => { village.put(...args); drop(); }),
    take: changing(village.take),
    regular: changing((place, what) => village.regular(place, what.id ? { id: what.id, home: village.doorOf(what.id).home } : what, Date.now())),
    choose: changing(village.choose),
    guestSeen: changing((id) => village.guestSeen(id)),
    guestMet: changing(village.guestMet),
    greeted: changing(village.greeted),
    dress: changing(village.dress),
    async remake(id) {
      try {
        const { home } = village.doorOf(id);
        const { [home]: traits } = await source.traits([home]);
        if (!traits) throw new Error('not on this computer');
        if (traits.guide) village.remake(id, traits);
        show();
        if (!traits.guide) view.say(t.noSoul, WRONG);
        else view.say(traits.role === 'none' ? t.remadeJobless : t.remade(t.role[traits.role]));
      } catch { view.say(t.notRemade, WRONG); }
    },
    call: changing(village.call),
    join: changing(village.join),
    away: changing(village.away),
    rename: changing(village.rename),
    undo: changing(village.undo),
    moveSeen: changing(village.moveSeen),
    paperRead: changing(village.paperRead),
    sky(way) { sky = way; settings.keep('sky', sky); draw(); },
    speak(wanted) { // with nothing else changed
      speak(wanted);
      first = false;
      settings.keep('language', language);
      show();
    },
  });
  const outings = createOutings();
  let asked = false; // whether everybody was asked what they do. Until then nobody is seen outside.
  let soon;
  // Everything there is to see, put together only when somebody sees it.
  function look() {
    if (village.tendPosts(listed)) save();
    const posts = village.posts();
    const talks = village.talks();
    clearTimeout(soon);
    if (talks.some(({ phase }) => phase !== 'wait')) soon = setTimeout(draw, 5000); // a letter arrives
    const hour = hourOf(new Date(), sky === 'fast');
    const people = village.people();
    const lots = lotsOf(village.data);
    // The newest place first, so somebody sits where something is new.
    const per = Math.max(1, Math.floor((root.clientWidth / K - STEP) / PLACE_W)); // lots in a row
    const places = [...lots.filter(({ full }) => full).map(({ id }, i) => ({ id, seats: 1, row: [Math.floor(i / per), i] })).reverse(), { id: 'square', seats: 2 }];
    const ties = village.ties();
    const out = outings(asked ? people : [], places, hour, { ties, first: just?.bots, own: new Map(posts.filter(({ by, up }) => up && by === 'auto').map(({ id, place }) => [id, place])) });
    return {
      hour, sky, first, lots, out, posts, tree: treeOf(village.data.quiet, dayOf(Date.now())), formerly: village.formerly(), asked, found, just, back, news: village.news(), soon: village.soon(), taken: village.taken(), greet: village.greeting(), cleared: village.data.cleared, grown: shownOf(village.data),
      troubles: [(unkept || settings.failed()) && 'notKept', unlisted && 'unlisted', lost && 'lost', Date.now() - village.data.mended?.at < 24 * 60 * 60000 && (village.data.mended.how === 'all' ? 'startedAnew' : 'mended')].filter(Boolean),
      people, teams: village.teams(), talks, told, ties, beside: sideBySide(out, places, ties).map(([a, b]) => pairOf(a, b)), pairs: village.pairs(), moves: village.moves(), paper: village.paper(),
      choices: village.choices(), order: village.order(), plots: village.plots(), things: village.things(), inHand: village.inHand(), guests: village.guests(),
    };
  }
  // Orca tells many things at once: they are drawn and saved together, as soon as all of them are told.
  let drawn = true;
  function draw() {
    if (!drawn) return;
    drawn = false;
    queueMicrotask(() => { drawn = true; view.update(look); });
  }
  let kept = true;
  function show() {
    draw();
    if (!kept) return;
    kept = false;
    queueMicrotask(() => { kept = true; save(); });
  }
  const log = { ...village, adopt(...args) { village.adopt(...args); draw(); } };
  // look: also when nothing changed here, for another panel may have saved.
  function save(look = false) {
    settings.again();
    store.save(village.data, { look, log }).then(() => saved(true), () => saved(false));
  }
  const report = Object.fromEntries(['place', 'only', 'gone', 'letters'].map((name) => [name, changing((...args) => village[name](...args))]));
  report.agent = changing((event) => village.agent(event, false, Date.now()));
  report.roster = changing((home, agents) => village.roster(home, agents, Date.now()));
  const { letters } = report;
  report.letters = (list) => { told = true; letters(list); };
  report.lost = (is) => { if (lost !== is) { lost = is; draw(); } };
  report.unlisted = (is, whole = true) => { found ||= !is; listed ||= !is && whole; unlisted = is; draw(); };
  // The minutes on the pages, a new hour and a new day, which begins when somebody sees it.
  const minute = () => {
    if (isSeen()) { village.tick(); village.collect(); drop(); }
    show();
    save(true);
  };
  minute();
  setInterval(minute, 60000);
  await source.start(report, village.homes(), village.unnamed());
  asked = true;
  found ||= !source.letters; // that one lists nobody
  listed ||= !source.letters;
  minute();
}
