// Puts the parts together: a source reports to the village, the store keeps it, and the view draws it.
import { createOutings } from './outings.mjs';
import { lotsOf, shownOf } from './rules.mjs';
import { createVillage } from './village.mjs';
import { keeper, openStore } from './store.mjs';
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

export async function startApp(root, source, storage) {
  const chosen = await storage.get('language');
  speak(chosen);
  let first = !chosen; // until a language is chosen
  let sky = await storage.get('sky') === 'fast' ? 'fast' : 'now';
  const store = await openStore(storage);
  const village = createVillage(store.data);
  const settings = keeper(storage, () => draw());
  let unkept = false; // whether the town could not be saved. The next change tries again.
  let lost = false; // the source tries again on its own
  let told = !source.letters; // whether the source said what is on the way. Until then nobody knows.
  // A file dropped beside its place must not open in the panel.
  for (const kind of ['dragover', 'drop']) addEventListener(kind, (event) => event.preventDefault());

  const saved = (is) => { if (unkept === is) { unkept = !is; draw(); } };
  const changing = (change) => (...args) => { const result = change(...args); show(); return result; };
  const view = createView(root, {
    // The chat of a bot in Orca, or where this source cannot open it, its page. pane: where the work of a note was done,
    // null when nobody told: then Orca shows the bot, and not a chat about something else.
    visit(id, pane) {
      const door = village.doorOf(id);
      if (source.open && door.home) source.open(pane === undefined ? door : { ...door, pane }).catch(() => view.say(t.notOpened));
      else view.bot(id);
    },
    clear: changing((read) => { for (const [id, notes] of read) village.clear(id, notes); }),
    dress: changing(village.dress),
    async remake(id) {
      try {
        const { home } = village.doorOf(id);
        const { [home]: traits } = await source.traits([home]);
        if (!traits) throw new Error('not on this computer');
        if (traits.guide) village.remake(id, traits);
        show();
        view.say(!traits.guide ? t.noSoul : traits.role === 'none' ? t.remadeJobless : t.remade(t.role[traits.role]));
      } catch { view.say(t.notRemade); }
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
    const talks = village.talks();
    clearTimeout(soon);
    if (talks.some(({ phase }) => phase !== 'wait')) soon = setTimeout(draw, 5000); // a letter arrives
    const hour = hourOf(new Date(), sky === 'fast');
    const people = village.people();
    const lots = lotsOf(village.data);
    // The newest place first, so somebody sits where something is new.
    const out = outings(asked ? people : [], [...lots.filter(({ full }) => full).reverse().map(({ id }) => ({ id, seats: 1 })), { id: 'square', seats: 2 }], hour);
    return {
      hour, sky, first, lots, out, asked, cleared: village.data.cleared, grown: shownOf(village.data),
      troubles: [(unkept || settings.failed()) && 'notKept', lost && 'lost'].filter(Boolean),
      people, teams: village.teams(), talks, told, ties: village.ties(), pairs: village.pairs(), moves: village.moves(), paper: village.paper(),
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
  function save() {
    settings.again();
    store.save(village.data).then(() => saved(true), () => saved(false));
  }
  const report = Object.fromEntries(['agent', 'roster', 'place', 'only', 'gone', 'letters'].map((name) => [name, changing((...args) => village[name](...args))]));
  const { letters } = report;
  report.letters = (list) => { told = true; letters(list); };
  report.lost = (is) => { if (lost !== is) { lost = is; draw(); } };
  // The minutes on the pages, a new hour and a new day, which begins when somebody sees it.
  const minute = () => { if (root.clientWidth && !document.hidden) village.tick(); show(); };
  minute();
  setInterval(minute, 60000);
  await source.start(report, village.homes(), village.unnamed());
  asked = true;
  draw();
}
