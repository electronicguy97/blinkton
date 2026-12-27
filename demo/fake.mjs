// Made-up statuses for looking at the alley and for the tests. window.fake drives it, and window.opened is the last chat it opened. With window.shut no chat opens, with window.chat = false only its workspace.
// Its shape is described in panel/sources/orca.mjs.
export function fakeSource(bots, open = () => {}) {
  return {
    async open(door) {
      if (window.shut) throw new Error('not opened');
      window.opened = door;
      open(door);
      return { chat: window.chat ?? true };
    },
    traits: async (homes) => Object.fromEntries(homes.map((home) => [home, window.traits ?? { role: 'review', mood: 'none', guide: true }])),
    async start(report) {
      bots.forEach(({ name, state }, i) => {
        report.place({ home: `home-${i}`, name, bot: true });
        if (state) report.agent({ home: `home-${i}`, key: `agent-${i}`, pane: `pane-${i}`, state, since: Date.now(), at: Date.now() });
      });
      window.fake = report;
    },
  };
}
