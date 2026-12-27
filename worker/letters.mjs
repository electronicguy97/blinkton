// Reads who sent what kind of message to whom and when, with two commands of Orca that only read.
// The answers also hold titles, texts and chat names. They are dropped while the answer is parsed and never leave this file.
export const COMMANDS = {
  messages: ['orchestration', 'inbox', '--limit', '200', '--full', '--json'],
  agents: ['agent', 'list', '--json'],
};
// The one command that changes what Orca shows, only on a press. Without the name of the bot Orca refuses it.
// Tied with =, or a bot called --something would be taken for another option.
export const openChat = (chat, bot) => ['bot', 'chats', 'open', `--chat=${chat}`, `--bot=${bot}`, '--focus', '--json'];
const KEEP = new Set(['', 'result', 'messages', 'sequence', 'id', 'type', 'from_handle', 'to_handle', 'created_at', 'payload', 'requestId', 'agents', 'orcaSessionId', 'worktreeId', 'paneKey']);
const parse = (text) => JSON.parse(text, function keep(key, value) {
  if (Array.isArray(this) || KEEP.has(key)) return key === 'payload' ? requestOf(value) : value;
  return undefined;
}).result;

// The one thing needed from a payload: which question an answer belongs to.
function requestOf(payload) {
  try {
    const { requestId } = typeof payload === 'string' ? JSON.parse(payload) : payload;
    return typeof requestId === 'string' ? requestId : null;
  } catch { return null; }
}

const MOST = 200; // chats, questions and runs that are kept, as many as Orca lists messages
const AGAIN = 10 * 60000;
const KIND = { question: 'ask', handoff: 'hand' };
const chatOf = (handle) => (/^orca_session_id:(.+)$/i.exec(handle ?? '')?.[1] ?? '').toLowerCase();
const runOf = (handle) => /^run:(.+)$/i.exec(handle ?? '')?.[1] ?? null;

// The chat in a pane, or null. A chat of a bot is in the name of its pane, also when it was closed. A terminal has to be looked up.
export async function chatIn(run, pane) {
  const [, chat] = /^structured-agent-session-(.+):[^:]+$/.exec(pane) ?? [];
  if (chat) return chat;
  return parse(await run(COMMANDS.agents)).agents.find(({ paneKey }) => paneKey === pane)?.orcaSessionId ?? null;
}

// run(args) runs orca and gives what it printed. kept = { get(), set(value) } outlives the worker, which Orca stops when it rests:
// a closed chat is not listed any more, so without it all mail of that chat would be lost.
export function createLetters(run, now = Date.now, kept = { get: async () => null, set: async () => {} }) {
  const homes = new Map(); // chat to its workspace
  const strangers = new Map(); // chat Orca did not list to when it was asked. The list may have been cut, so it is asked again.
  const asked = new Map(); // question to the chats it went between, kept likewise: it may be too old to be listed when the answer comes
  const runs = new Map(); // run to the chat that leads it, null when two chats did
  // A chat that leads workers gets its mail as run:..., without a word about which chat that is. An answer tells: it goes to whoever asked.
  function told(rows) {
    for (const { id, kind, from, to } of rows) if (kind && kind !== 'answer' && chatOf(from) && chatOf(to)) asked.set(id, { from: chatOf(from), to: chatOf(to) });
    for (const { kind, to, of } of rows) if (kind === 'answer' && runOf(to) && asked.has(of)) {
      const { from: chat } = asked.get(of);
      runs.set(runOf(to), (runs.get(runOf(to)) ?? chat) === chat && runs.get(runOf(to)) !== null ? chat : null);
    }
  }
  // The youngest of a map as pairs, for keeping.
  const youngest = (map) => [...map].slice(-MOST);
  let written = '';
  let read = null;
  const recall = async () => {
    let known;
    try { known = await kept.get(); } catch { /* then nothing is known */ }
    const { chats = [], questions = [], leads = [] } = known ?? {};
    for (const [chat, home] of chats) homes.set(chat, home);
    for (const [id, from, to] of questions) asked.set(id, { from, to });
    for (const [run, chat] of leads) runs.set(run, chat);
    written = JSON.stringify([chats, questions, leads]);
  };
  // Only ids. If they cannot be kept, the mail is read all the same.
  async function keep() {
    const [chats, questions, leads] = [youngest(homes), youngest(asked).map(([id, { from, to }]) => [id, from, to]), youngest(runs)];
    const text = JSON.stringify([chats, questions, leads]);
    if (text === written) return;
    try { await kept.set({ chats, questions, leads }); written = text; } catch { /* the next time */ }
  }
  return async function letters() {
    await (read ??= recall());
    const all = parse(await run(COMMANDS.messages)).messages
      .map(({ sequence: n, id, type, from_handle: from, to_handle: to, created_at: at, payload: of }) => (
        { n, id, from, to, kind: KIND[type] ?? (type === 'status' && of ? 'answer' : null), at: Date.parse(at), of }))
      .sort((a, b) => a.n - b.n);
    told(all);
    const rows = all.map((row) => {
      const ask = row.kind === 'answer' ? asked.get(row.of) : null;
      const chat = (handle, known) => chatOf(handle) || known || runs.get(runOf(handle)) || '';
      return { ...row, from: chat(row.from, ask?.to), to: chat(row.to, ask?.from) };
    }).filter(({ kind, from, to }) => kind && from && to);
    const unknown = rows.flatMap(({ from, to }) => [from, to]).filter((chat) => !homes.has(chat) && now() - (strangers.get(chat) ?? -Infinity) >= AGAIN);
    if (unknown.length) {
      for (const { orcaSessionId, worktreeId } of parse(await run(COMMANDS.agents)).agents) if (orcaSessionId && worktreeId) homes.set(orcaSessionId.toLowerCase(), worktreeId);
      for (const chat of rows.flatMap(({ from, to }) => [from, to])) if (homes.has(chat)) strangers.delete(chat); else strangers.set(chat, now());
    }
    // The chats that wrote last are the youngest.
    for (const chat of rows.flatMap(({ from, to }) => [from, to])) if (homes.has(chat)) {
      const home = homes.get(chat);
      homes.delete(chat);
      homes.set(chat, home);
    }
    await keep();
    return rows.filter(({ from, to }) => homes.has(from) && homes.has(to))
      .map(({ n, id, from, to, kind, at, of }) => ({ n, id, from: homes.get(from), to: homes.get(to), kind, at, ...(kind === 'answer' && { of }) }));
  };
}
