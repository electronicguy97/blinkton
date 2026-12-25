// Runs every tests/*.test.mjs. No install needed beyond Node 22+ and Chrome or Edge.
//   node tests/run.mjs                    everything
//   node tests/run.mjs --shots <folder>   also save pictures
//   node tests/run.mjs --only words,talk  only these files, while working on them
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const shotAt = process.argv.indexOf('--shots');
const shotDir = shotAt >= 0 ? path.resolve(process.argv[shotAt + 1]) : null;
if (shotDir) mkdirSync(shotDir, { recursive: true });

const onlyAt = process.argv.indexOf('--only');
const only = onlyAt >= 0 ? process.argv[onlyAt + 1].split(',') : null;

const server = await serve();
const browser = await openBrowser(server.url, shotDir);
const tests = [];
for (const file of readdirSync(HERE).filter((name) => name.endsWith('.test.mjs') && (!only || only.includes(name.split('.')[0])))) {
  const { default: add } = await import(pathToFileURL(path.join(HERE, file)).href);
  add((name, run) => tests.push({ name, run, waits: file === 'worker.test.mjs' }), browser.openPage);
}

const started = Date.now();
let failed = 0;
const queue = [...tests].sort((a, b) => b.waits - a.waits); // those that wait for time to pass go first
await Promise.all(Array.from({ length: 12 }, async () => {
  for (let t = queue.shift(); t; t = queue.shift()) {
    try {
      const page = await t.run(); // a test that used a page returns it
      if (page) {
        check(page.problems.length === 0, page.problems.join('\n    '));
        await page.close();
      }
      console.log(`통과  ${t.name}`);
    } catch (error) {
      failed += 1;
      console.log(`실패  ${t.name}\n    ${error.message}`);
    }
  }
}));
console.log(`${tests.length}개 중 ${tests.length - failed}개 통과, ${((Date.now() - started) / 1000).toFixed(1)}초`);
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
