// What a bot is for, from the guide in its own folder. The text is read here, turned into two words of our own lists
// (pick.mjs), and dropped. It is never kept, passed on or put into an error.
import { lstat, open, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { traits } from '../panel/art/pick.mjs';

const GUIDES = ['SOUL.md', 'CLAUDE.md', 'AGENTS.md']; // the first one there is
const LONGEST = 32 * 1024; // bytes, far more than a guide needs to say what a bot is for

async function beginning(folder, name, real) {
  const file = await real(path.join(folder, name));
  if (path.dirname(file) !== await real(folder)) throw new Error('a link to somewhere else');
  if (!(await stat(file)).isFile()) throw new Error('not a file');
  const handle = await open(file);
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(LONGEST), 0, LONGEST, 0);
    return buffer.toString('utf8', 0, bytesRead);
  } finally { await handle.close(); }
}

// A folder that is itself a link (a junction on Windows) holds the files of some other place, so nothing in it is read.
// Taken apart and joined again, because a slash at the end would ask about the place it leads to.
const isLink = (folder) => lstat(path.join(path.dirname(folder), path.basename(folder))).then((one) => one.isSymbolicLink(), () => true);

// { role, mood, guide: whether there was one }
export async function traitsIn(folder, name, real = realpath) {
  for (const guide of await isLink(folder) ? [] : GUIDES) {
    let text;
    try { text = await beginning(folder, guide, real); } catch { continue; }
    return { ...traits(name, text), guide: true };
  }
  return { ...traits(name), guide: false };
}
