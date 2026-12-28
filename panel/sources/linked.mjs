// Statuses as in orca.mjs, and from the worker the names of all bots and what they send each other.
import { agentsOf, inTime, orcaSource, seen, whileSeen } from './orca.mjs';

const SOON = 1500; // a message makes a bot start or stop, and is written a moment around that
const PATIENCE = 45000; // the worker may have to start first, and gives a command 20 seconds
const APART = 10000; // at most one look in this time
const WAITING = 5 * 60000; // while somebody waits for an answer it is looked for this often, for it may come without an event
const GIVEN_UP = 3 * 60 * 60000; // see village.mjs
const LATE = 5 * 60000; // a new bot may be there before its guide is written, so it is looked for this long

export function linkedSource(orca) {
  const statuses = orcaSource(orca);
  return {
    letters: true, // knows who talks to whom
    open: ({ home, pane }) => orca.plugin.request('open', { home, pane }),
    traits: (homes) => orca.plugin.request('traits', { homes }), // what their guides say, for a look
    async start(report, homes, unnamed) {
      const known = new Set(homes);
      const settled = new Set(homes.filter((home) => !unnamed.includes(home))); // have their look, which only the owner changes
      const met = new Map(); // home to when it was first seen here
      const looking = new Set(); // for every list of places on its way, the homes removed since it was asked for
      const deciding = new Set(); // projects that were asked which agent works in them
      let failed = false; // the last look at the letters
      let waits = false; // whether a question had no answer then
      let timer = null;
      let looked = 0;
      let told = 0; // when something last happened that may come with a message

      // Which agent works in a project: claude, codex and so on. Nothing when it doesn't say.
      const kindIn = (home) => agentsOf(orca, home).then(([first]) => first?.agent, () => undefined);
      async function places() {
        const gone = new Set();
        looking.add(gone);
        let projects = [];
        try {
          const all = await placesBut(gone);
          projects = all.projects;
          report.unlisted?.(false, all.whole);
        } catch (error) {
          report.unlisted?.(true); // the next minute tries again
          throw error;
        } finally { Promise.allSettled(projects).then(() => looking.delete(gone));
        }
      }
      // Done when everybody is there but the new projects. Those come as soon as each has said what works in it, and hold
      // up nobody. Gives a promise for each of them, and whether the list was whole.
      async function placesBut(gone) {
        const before = new Set(known);
        const { places: list, whole } = await inTime(() => orca.plugin.request('places'), PATIENCE);
        // Whoever moved in since the question is not on the list yet.
        const left = whole ? report.only([...list.map(({ home }) => home), ...[...known].filter((home) => !before.has(home))]) : [];
        for (const home of left) for (const kept of [known, settled, met]) kept.delete(home); // made again it is a new one
        const all = list.filter(({ home, here }) => here || known.has(home));
        const fresh = all.filter(({ home }) => !settled.has(home));
        const bots = fresh.filter(({ bot }) => bot).map(({ home }) => home);
        const traits = bots.length ? await inTime(() => orca.plugin.request('traits', { homes: bots }), PATIENCE).catch(() => ({})) : {};
        const put = ({ home, name, bot, near }, kind) => {
          if (gone.has(home)) return;
          const found = !known.has(home);
          known.add(home);
          if (!met.has(home)) met.set(home, Date.now());
          if (!bot || traits[home]?.guide || Date.now() - met.get(home) >= LATE) settled.add(home);
          report.place({ home, name, bot, near, traits: traits[home], kind });
          if (found) statuses.ask(home);
        };
        const projects = fresh.filter(({ bot }) => !bot);
        for (const place of all) if (!projects.includes(place)) put(place);
        return { whole, projects: projects.filter(({ home }) => !deciding.has(home)).map(async (place) => {
          deciding.add(place.home);
          const kind = await kindIn(place.home);
          deciding.delete(place.home);
          put(place, kind);
        }) };
      }
      async function look() {
        await seen();
        looked = Date.now();
        try {
          const list = await inTime(() => orca.plugin.request('letters'), PATIENCE);
          const answered = new Set(list.map(({ of }) => of));
          waits = list.some(({ id, kind, at }) => kind === 'ask' && !answered.has(id) && Date.now() - at < GIVEN_UP);
          failed = false;
          report.letters(list);
        } catch { failed = true; } finally { timer = null; }
        report.lost(failed);
        if (looked - told < SOON) wait(); // its message may not have been written yet
      }
      function wait() { timer ??= setTimeout(look, Math.max(SOON + 100, looked + APART - Date.now())); }
      function soon() {
        told = Date.now();
        wait();
      }

      await places().catch(() => {});
      timer = setTimeout(look, 0);
      whileSeen(() => { // a new bot, a new name. Runs a command only when the last one failed.
        if (failed) soon(); else if (waits && Date.now() - looked >= WAITING) wait();
        return places().catch(() => {});
      });
      await statuses.start({
        ...report,
        agent(event) {
          const found = !known.has(event.home);
          if (found) { known.add(event.home); places().catch(() => {}); }
          report.agent(event);
          if (found) statuses.ask(event.home); // more may run in it than the one that was heard of
          soon();
        },
        came() { places().catch(() => {}); },
        // The owner looks at a workspace. Only places() knows whether it is a bot, and what its guide says.
        place(event) {
          if (settled.has(event.home)) report.place(event);
          else places().catch(() => {});
        },
        gone(home) {
          for (const gone of looking) gone.add(home);
          known.delete(home);
          settled.delete(home);
          met.delete(home);
          report.gone(home);
        },
        // Looking at a project where nothing runs is no reason for a window.
        roster(home, agents) {
          if (known.has(home) || agents.some(({ state }) => state !== 'done')) report.roster(home, agents);
        },
      }, [...known]);
    },
  };
}
