// Where the orca command is. An app started from a dock or a menu often has no PATH with it, so the one that came with
// this Orca is taken first. On Linux the bare name belongs to a screen reader and is never run.
import { existsSync } from 'node:fs';
import path from 'node:path';

export function findOrca({ platform = process.platform, env = process.env, resources = process.resourcesPath, execPath = process.execPath, exists = existsSync } = {}) {
  const { join, dirname, isAbsolute } = platform === 'win32' ? path.win32 : path.posix;
  const names = { win32: ['orca.exe'], linux: ['orca-ide', 'orca'] }[platform] ?? ['orca'];
  const app = dirname(execPath);
  const folders = [resources, platform === 'darwin' ? join(app, '..', 'Resources') : join(app, 'resources')].filter(Boolean);
  const told = env.ORCA_CLI_COMMAND;
  return [...(told && isAbsolute(told) ? [told] : []), ...folders.flatMap((folder) => names.map((name) => join(folder, 'bin', name)))].find((file) => exists(file))
    ?? (platform === 'linux' ? 'orca-ide' : 'orca');
}
