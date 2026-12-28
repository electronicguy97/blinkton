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

// The one thing needed from a payload: which question an answer belongs to. Only what looks like an id gets through.
function requestOf(payload) {
  try {
    const { requestId } = typeof payload === 'string' ? JSON.parse(payload) : payload;
    return typeof requestId === 'string' && /^[\w-]{1,64}$/.test(requestId) ? requestId : null;
  } catch { return null; }
}

const MOST = 150; // chats, questions and runs that are kept: together they stay far under what one value may take
const AGAIN = 10 * 60000;
const KIND = new Map([['question', 'ask'], ['handoff', 'hand']]);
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
    const chat = (handle) => chatOf(handle) || runs.get(runOf(handle));
    const questions = () => { for (const { id, kind, from, to } of rows) if (kind && kind !== 'answer' && chat(from) && chat(to)) asked.set(id, { from: chat(from), to: chat(to) }); };
    questions();
    for (const { kind, to, of } of rows) if (kind === 'answer' && runOf(to) && asked.has(of)) {
      const { from: leader } = asked.get(of);
      const known = runs.get(runOf(to));
      runs.delete(runOf(to)); // the last one heard of is the youngest
      runs.set(runOf(to), (known ?? leader) === leader && known !== null ? leader : null);
    }
    questions(); // those of the runs that are known now
  }
  // The youngest of a map as pairs, for keeping. The others are forgotten here too.
  function youngest(map) {
    for (const key of [...map.keys()].slice(0, -MOST)) map.delete(key);
    return [...map];
  }
  let written = '';
  let read = null;
  const recall = async () => {
    let known;
    try { known = await kept.get(); } catch { return false; } // asked again the next time, and nothing is written over it until then
    const [chats, questions, leads] = ['chats', 'questions', 'leads'].map((name) => (Array.isArray(known?.[name]) ? known[name].filter(Array.isArray) : []));
    for (const [chat, home] of chats) homes.set(chat, home);
    for (const [id, from, to] of questions) asked.set(id, { from, to });
    for (const [run, chat] of leads) runs.set(run, chat);
    written = JSON.stringify([chats, questions, leads]);
    return true;
  };
  // Only ids. If they cannot be kept, the mail is read all the same.
  let keeping = false;
  let again = false;
  // One after another, or an older save that takes long would land on a newer one.
  async function keep() {
    again = true;
    if (keeping) return;
    keeping = true;
    while (again) { again = false; await keepNow(); }
    keeping = false;
  }
  async function keepNow() {
    const [chats, questions, leads] = [youngest(homes), youngest(asked).map(([id, { from, to }]) => [id, from, to]), youngest(runs)];
    const text = JSON.stringify([chats, questions, leads]);
    if (text === written) return;
    try { await kept.set({ chats, questions, leads }); written = text; } catch { /* the next time */ }
  }
  return async function letters() {
    const recalled = await (read ??= recall());
    if (!recalled) read = null;
    const all = parse(await run(COMMANDS.messages)).messages
      .map(({ sequence: n, id, type, from_handle: from, to_handle: to, created_at: at, payload: of }) => (
        { n, id, from, to, kind: KIND.get(type) ?? (type === 'status' && of ? 'answer' : null), at: Date.parse(at), of }))
      .sort((a, b) => a.n - b.n);
    told(all);
    const rows = all.map((row) => {
      const ask = row.kind === 'answer' ? asked.get(row.of) : null;
      const chat = (handle, known) => chatOf(handle) || known || runs.get(runOf(handle)) || '';
      return { ...row, from: chat(row.from, ask?.to), to: chat(row.to, ask?.from) };
    }).filter(({ kind, from, to }) => kind && from && to);
    const unknown = rows.flatMap(({ from, to }) => [from, to]).filter((chat) => !homes.has(chat) && now() - (strangers.get(chat) ?? -Infinity) >= AGAIN);
    if (unknown.length) {
      const wrote = new Set(rows.flatMap(({ from, to }) => [from, to])); // the others would push out closed chats that did
      for (const { orcaSessionId, worktreeId } of parse(await run(COMMANDS.agents)).agents) if (orcaSessionId && worktreeId && wrote.has(orcaSessionId.toLowerCase())) homes.set(orcaSessionId.toLowerCase(), worktreeId);
      for (const chat of rows.flatMap(({ from, to }) => [from, to])) if (homes.has(chat)) strangers.delete(chat); else strangers.set(chat, now());
    }
    // The chats that wrote last are the youngest.
    for (const chat of rows.flatMap(({ from, to }) => [from, to])) if (homes.has(chat)) {
      const home = homes.get(chat);
      homes.delete(chat);
      homes.set(chat, home);
    }
    const known = rows.filter(({ from, to }) => homes.has(from) && homes.has(to))
      .map(({ n, id, from, to, kind, at, of }) => ({ n, id, from: homes.get(from), to: homes.get(to), kind, at, ...(kind === 'answer' && { of }) }));
    if (recalled) keep(); // this forgets the oldest chats. The mail does not wait for the save
    for (const [chat, at] of strangers) if (now() - at >= AGAIN) strangers.delete(chat);
    return known;
  };
}
