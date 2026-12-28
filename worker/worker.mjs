// The part with full access. It answers four requests of the panel and does nothing on its own:
//   places   the workspaces of Orca by name, which of them are homes of bots, and whether these are all
//   traits   what bots are for, two words for each, from the guides in their own folders (soul.mjs)
//   letters  what bots sent each other, without titles and texts (letters.mjs)
//   open     shows a chat of a bot, or else its workspace, in Orca, and says which, when the owner presses its window or note
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findOrca } from './command.mjs';
import { chatIn, createLetters, openChat } from './letters.mjs';
import { traitsIn } from './soul.mjs';

const BOT_HOME = /[\\/]\.orca[\\/]bots[\\/](?!\.\.?[\\/]*$)[^\\/]+[\\/]*$/i; // on any computer Orca is connected to

// Orca starts a worker in its own folder, and there Windows takes Orca.exe, the app, for the orca command.
const HERE = fileURLToPath(new URL('.', import.meta.url));

// The error of execFile holds what the command printed, so it is not passed on.
let command;
const orcaCommand = (args) => new Promise((resolve, reject) => {
  execFile(command ??= findOrca(), args, { cwd: HERE, windowsHide: true, timeout: 20000, maxBuffer: 64 * 1024 * 1024 }, (error, printed) => {
    if (error) reject(new Error(`orca ${args[0]} ${args[1]} failed (${error.code ?? error.signal})`));
    else resolve(printed);
  });
});

export default function activate(orca, run = orcaCommand, user = homedir()) {
  const isMine = (folder) => path.relative(path.join(user, '.orca', 'bots'), path.dirname(path.resolve(folder))) === '';
  const letters = createLetters(run, Date.now, { get: () => orca.storage.get('chats'), set: (value) => orca.storage.set('chats', value) });
  orca.panels.handle('places', async () => {
    const { workspaces: list, truncated } = await orca.host.call('workspace.list', { includeStatus: true });
    const workspaces = list.filter((one) => [one?.id, one?.path].every((word) => typeof word === 'string' && word.trim()));
    const all = workspaces.map(({ id, name, path, status, hostId }) => ({ home: id, name: typeof name === 'string' ? name : null, bot: BOT_HOME.test(path), near: (hostId ?? 'local') === 'local', state: status?.state }));
    const bots = all.some(({ bot }) => bot);
    // here: worth a window from the start. Without any bot that is every agent, also one that is done.
    return { whole: !truncated && workspaces.length === list.length, places: all.map(({ state, ...place }) => ({ ...place, here: place.bot || ['working', 'permission', ...(bots ? [] : ['done'])].includes(state) })) };
  });
  orca.panels.handle('traits', async ({ homes }) => {
    const { workspaces } = await orca.host.call('workspace.list');
    // Only the own folder of a bot of this user on this computer. A project is nobody's business, whatever its folders are called.
    const mine = workspaces.filter(({ id, path: folder, hostId }) => homes.includes(id) && isMine(folder) && (hostId ?? 'local') === 'local');
    return Object.fromEntries(await Promise.all(mine.map(async ({ id, name, path: folder }) => [id, await traitsIn(folder, typeof name === 'string' ? name : '')])));
  });
  orca.panels.handle('letters', async () => {
    try { return await letters(); } catch (error) {
      // A parse error quotes what it could not read.
      throw error instanceof SyntaxError ? new Error('orca printed something else than JSON') : error;
    }
  });
  orca.panels.handle('open', async ({ home, pane }) => {
    let place;
    try {
      const { workspaces } = await orca.host.call('workspace.list');
      place = workspaces.find(({ id }) => id === home);
      const bot = BOT_HOME.test(place?.path);
      const chat = bot && pane && typeof place.name === 'string' && place.name.trim() && await chatIn(run, pane);
      if (chat) { await run(openChat(chat, place.name)); return { chat: true }; }
    } catch { /* closed for good: its workspace is still there */ }
    await orca.host.call('workspace.open', { workspaceId: home });
    return { chat: Boolean(place?.path?.trim()) && !BOT_HOME.test(place.path) }; // the workspace of a project holds the chat itself
  });
}
