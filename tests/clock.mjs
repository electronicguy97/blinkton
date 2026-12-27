// Runs a function in a thread of its own, where time stands still until everybody waits for it. So a test of minutes is over
// at once, and says the same however busy the computer is. run: a function that uses nothing from outside. It gets the
// modules by their paths from the top of the repository, and its answer comes back.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

export const inOwnTime = (modules, run) => new Promise((resolve, reject) => {
  const thread = new Worker(new URL(import.meta.url), { workerData: { modules, run: String(run) } });
  thread.once('message', ({ answer, error }) => (error ? reject(new Error(error)) : resolve(answer)));
  thread.once('error', reject);
  thread.once('exit', () => reject(new Error('no answer')));
});

if (!isMainThread && workerData?.run) {
  const modules = await Promise.all(workerData.modules.map((file) => import(new URL(`../${file}`, import.meta.url))));
  const start = Date.UTC(2026, 0, 5, 12);
  let now = 0;
  let last = 0;
  const timers = new Map();
  globalThis.setTimeout = (job, ms = 0, ...args) => { last += 1; timers.set(last, { at: now + Math.max(0, ms), job: () => job(...args) }); return last; };
  globalThis.clearTimeout = (id) => timers.delete(id);
  performance.now = () => now;
  Date.now = () => start + now;
  let over = false;
  const { run } = workerData;
  const running = (0, eval)(`(${run})`)(...modules).then((answer) => ({ answer }), (error) => ({ error: error.stack })).then((message) => { over = true; parentPort.postMessage(message); });
  while (!over) {
    for (let i = 0; i < 5; i += 1) await new Promise(setImmediate); // everything that waits for no time
    const [id, next] = [...timers].sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
    if (!next) continue;
    timers.delete(id);
    now = Math.max(now, next.at);
    next.job();
  }
  await running;
  process.exit();
}

// For tests that only reckon, and for long: the pages of other tests wait for this process, and what they show goes away meanwhile.
let since = 0;
export async function breathe() {
  if (performance.now() - since < 15) return;
  await new Promise(setImmediate);
  since = performance.now();
}
