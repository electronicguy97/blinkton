// Statuses from Orca, with nothing more than agent:read and workspace:read.
// Another place to live (a worker, VS Code) needs only its own file with the same shape:
//   source.start(report, homes, unnamed) begins to report and may ask about the homes that are already known, unnamed: those without a name.
//   report.agent({ home, key, pane, state, since, at, outcome }), report.roster(home, agents), report.place({ home, name }),
//   report.gone(home), and report.came() if it wants to know that there is a new home; village.mjs says what each means.
const STATE = { working: 'work', blocked: 'wait', waiting: 'wait', done: 'done' };
const OUTCOME = { success: 'done', failure: 'failed', cancellation: 'stopped', interruption: 'stopped', superseded: 'superseded' };
const LATER = ['rate_limited', 'unavailable', 'timeout']; // no answer yet. After any other error the workspace is gone or closed.
const EVERY = 60000;
const UNSEEN = 60 * 60000; // looks while nobody sees the panel, so Orca drops nothing that was not counted

// A page that is not on the screen gets no frame to draw. It waits here, and goes on as soon as it is seen.
export const seen = () => new Promise((resolve) => {
  const late = setTimeout(resolve, UNSEEN);
  requestAnimationFrame(() => { clearTimeout(late); resolve(); });
});

// Does something every minute, as long as somebody can see it.
export function whileSeen(job) {
  let waits = false;
  setInterval(async () => {
    if (waits) return;
    waits = true;
    try {
      await seen();
      await job();
    } finally { waits = false; } // whatever went wrong, the next minute tries again
  }, EVERY);
}

export function orcaSource(orca) {
  let ask = () => {};
  return {
    ask: (home) => ask(home), // what runs in a home that was found after the start
    async start(report, homes) {
      const keys = new Map(); // pane to the agent last heard from it
      const lit = new Set(); // homes where something still runs
      const unsure = new Set(); // homes that gave no answer
      const line = new Set(); // homes to ask about, one by one: a panel may not ask too much at once
      let now = null; // the one asked about. null when its answer is old before it comes
      let asking = null; // the promise that the line is empty
      let focus = '';

      ask = (home) => {
        if (now === home) now = null;
        line.add(home);
        return asking ??= askAll();
      };
      // Titles and tasks come along in the answer. They are not looked at.
      async function askAll() {
        let wrong = null;
        for (const home of line) { // one that comes again goes to the end
          try { await askOne(home); } catch (error) { unsure.add(home); wrong ??= error; } // asked again with the next minute
        }
        asking = null;
        if (wrong) throw wrong;
      }
      async function askOne(home) {
        line.delete(home);
        now = home;
        let agents = [];
        let later = false;
        try {
          ({ agents } = await orca.host.call('agents.list', { workspaceId: home }));
        } catch (error) { later = LATER.includes(error?.code); }
        if (now !== home) return;
        now = null;
        if (later) { unsure.add(home); return; }
        unsure.delete(home);
        const list = agents.map(({ sessionId, terminalId, agent, state, stateStartedAt }) => (
          { key: sessionId ?? terminalId ?? `${home} ${agent}`, state: STATE[state], since: stateStartedAt, at: stateStartedAt }));
        if (list.some(({ state }) => state !== 'done')) lit.add(home); else lit.delete(home);
        report.roster(home, list);
      }

      orca.on('agent.status.changed', ({ workspaceListId, workspaceId, paneKey, terminalId, sessionId, state, receivedAt, mainAgent }) => {
        const home = workspaceListId ?? workspaceId;
        if (!home) return;
        if (now === home) ask(home); // its answer may be from before this
        if (state !== 'done') lit.add(home);
        const key = sessionId ?? terminalId ?? paneKey;
        report.agent({ home, key, pane: paneKey, state: STATE[state], since: mainAgent?.stateStartedAt ?? null, at: receivedAt, outcome: OUTCOME[mainAgent?.outcome] ?? null });
        // A pane that goes on as another agent leaves the first one behind.
        if ((keys.get(paneKey) ?? key) !== key) ask(home);
        keys.set(paneKey, key);
      });
      // Comes once on its own, then when the owner looks at another workspace or its terminals change.
      orca.on('workspace.changed', ({ context }) => {
        if (!context?.workspaceId) return;
        const { workspaceId: home, displayName, terminals } = context;
        if (displayName) report.place({ home, name: displayName });
        const now = JSON.stringify([home, terminals.map(({ id }) => id)]);
        if (now !== focus) ask(home);
        focus = now;
      });
      orca.on('workspace.created', () => report.came?.());
      orca.on('workspace.removed', ({ workspaceListId, workspaceId }) => {
        const home = workspaceListId ?? workspaceId;
        if (now === home) now = null;
        line.delete(home);
        lit.delete(home);
        unsure.delete(home);
        report.gone(home);
      });

      const askEach = (all) => Promise.all([...all].map(ask));
      whileSeen(() => askEach(new Set([...lit, ...unsure]))); // a closed chat says nothing
      await askEach(homes);
    },
  };
}
