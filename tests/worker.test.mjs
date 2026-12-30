// What the worker reads and gives on, and the panel against a stand-in for Orca. The real one is not touched.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, sleep } from './browser.mjs';
import { createLetters } from '../worker/letters.mjs';
import { findOrca } from '../worker/command.mjs';
import { traitsIn } from '../worker/soul.mjs';
import { createVillage } from '../panel/village.mjs';

const SECRET = '비밀 제목과 내용';
const T = Date.UTC(2026, 0, 5, 9);
const chat = (name) => `orca_session_id:${name.toUpperCase()}`;
// What Orca 1.4.321 prints, with a secret in every place that holds words.
const message = (sequence, type, from, to, more = {}) => ({ sequence, id: `msg_${sequence}`, type, from_handle: from, to_handle: to, subject: SECRET, body: SECRET, thread_id: SECRET,
  priority: 'normal', created_at: new Date(T + sequence * 1000).toISOString().replace('.000', ''), payload: JSON.stringify({ botRequest: { from: SECRET, for: SECRET }, ...more }) });
const agent = (name, worktreeId) => ({ orcaSessionId: name, worktreeId, title: SECRET, lastAssistantMessage: SECRET, workspace: SECRET, kind: 'chat' });
const print = (result) => JSON.stringify({ id: 'local', ok: true, result, _meta: { note: SECRET } });
function fakeOrca({ messages, agents }) {
  const ran = [];
  return { ran, run: async (args) => {
    ran.push(args.join(' '));
    return print(args[0] === 'agent' ? { agents, truncated: false } : { messages });
  } };
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));

export default (test, openPage) => {
  test('메시지에서 보낸 쪽, 받은 쪽, 종류, 시각만 남기고 제목과 내용은 버린다', async () => {
    const orca = fakeOrca({
      messages: [
        message(9, 'status', chat('b'), chat('a'), { requestId: 'msg_2', botAnswer: { from: SECRET } }),
        message(8, 'status', chat('b'), chat('a')), // tells something, answers nothing
        message(7, 'question', chat('gone'), chat('a')),
        message(6, 'handoff', 'run:run_1', chat('a')),
        { ...message(5, 'status', chat('a'), chat('b')), payload: SECRET },
        { ...message(4, 'status', 'orca', chat('b')), payload: null },
        message(3, 'handoff', chat('a'), chat('b')),
        message(2, 'question', chat('a'), chat('b')),
      ],
      agents: [agent('a', 'folder:1'), agent('b', 'folder:2'), agent(null, 'folder:3')],
    });
    const letters = await createLetters(orca.run)();
    const wanted = [
      { n: 2, id: 'msg_2', from: 'folder:1', to: 'folder:2', kind: 'ask', at: T + 2000 },
      { n: 3, id: 'msg_3', from: 'folder:1', to: 'folder:2', kind: 'hand', at: T + 3000 },
      { n: 9, id: 'msg_9', from: 'folder:2', to: 'folder:1', kind: 'answer', at: T + 9000, of: 'msg_2' },
    ];
    check(JSON.stringify(letters) === JSON.stringify(wanted), `남은 것이 ${JSON.stringify(letters)}`);
    check(!JSON.stringify(letters).includes(SECRET), '제목이나 내용이 남았습니다');
  });

  test('작업자를 부리는 봇에게 run으로 온 답은 물은 봇에게 잇고, 알 수 없는 것은 잇지 않는다', async () => {
    const messages = [
      message(1, 'question', chat('a'), chat('b')),
      message(2, 'status', chat('b'), 'run:run_1', { requestId: 'msg_1' }),
      message(3, 'question', chat('a'), chat('b')),
      message(4, 'status', chat('b'), 'run:run_1', { botRequestNotice: 'msg_3' }), // stopped without an answer
      message(5, 'handoff', chat('c'), 'run:run_1'), // the answer told whose run it is
      message(6, 'handoff', chat('c'), 'run:run_2'), // nobody told
      message(7, 'status', chat('b'), 'run:run_2', { requestId: 'msg_0' }), // the question is nowhere
      message(8, 'worker_done', 'structworker_1', 'run:run_1'),
      message(9, 'question', 'run:run_1', chat('c')),
    ];
    const all = { messages, agents: [agent('a', 'A'), agent('b', 'B'), agent('c', 'C')] };
    const letters = createLetters(fakeOrca(all).run);
    const say = (list) => list.map(({ n, from, to, kind, of }) => `${n}${from}${to}${kind}${of ?? ''}`).join();
    const first = await letters();
    check(say(first) === '1ABask,2BAanswermsg_1,3ABask,5CAhand,9ACask', `이은 것이 ${say(first)}`);
    const village = createVillage();
    for (const home of ['A', 'B', 'C']) village.place({ home, name: home });
    const waits = (list, time) => { village.letters(list, time); return village.talks(time).map(({ from, to, phase }) => `${from}${to}${phase}`).join(); };
    check(waits(first, T + 60000) === 'r1r2wait,r1r3wait', `기다리는 것이 ${waits(first, T + 60000)}`);
    // The late answer, when its question is no longer listed.
    messages.splice(0, 9, message(210, 'status', chat('b'), 'run:run_4', { requestId: 'msg_3' }));
    const later = await letters();
    check(say(later) === '210BAanswermsg_3', `늦은 답이 ${say(later)}`);
    check(waits(later, T + 300000) === '', '답이 온 뒤에도 기다립니다');
    // One run that two chats led belongs to nobody for sure.
    const two = await createLetters(fakeOrca({ agents: all.agents, messages: [message(1, 'question', chat('a'), chat('b')), message(2, 'question', chat('c'), chat('b')),
      message(3, 'status', chat('b'), 'run:run_1', { requestId: 'msg_1' }), message(4, 'status', chat('b'), 'run:run_1', { requestId: 'msg_2' }), message(5, 'handoff', chat('b'), 'run:run_1')] }).run)();
    check(say(two) === '1ABask,2CBask,3BAanswermsg_1,4BCanswermsg_2', `주인이 바뀐 run이 ${say(two)}`);
  });

  test('읽기 명령 두 가지만 쓰고, 닫힌 대화를 기억하며, 모르는 대화를 거듭 묻지 않는다', async () => {
    const all = { messages: [message(1, 'question', chat('a'), chat('b')), message(2, 'question', chat('gone'), chat('b'))], agents: [agent('a', 'folder:1'), agent('b', 'folder:2')] };
    const orca = fakeOrca(all);
    const letters = createLetters(orca.run);
    await letters();
    all.agents.length = 0;
    check((await letters()).length === 1, '닫힌 대화의 쪽지를 잊었습니다');
    all.messages.push(message(3, 'question', chat('new'), chat('b')));
    all.agents.push(agent('new', 'folder:3'));
    check((await letters()).length === 2, '새 대화를 알아보지 못합니다');
    const read = 'orchestration inbox --limit 200 --full --json';
    check(orca.ran.join() === [read, 'agent list --json', read, read, 'agent list --json'].join(), `쓴 명령이 ${orca.ran.join()}`);
  });

  test('쉬던 작업자가 다시 켜져도 닫힌 대화의 편지를 알고, 번호만 저장하며, 저장하지 못해도 읽는다', async () => {
    const all = { messages: [message(1, 'question', chat('a'), chat('b')), message(2, 'question', 'run:run_1', chat('b')), message(3, 'question', chat('a'), chat('b')), message(4, 'status', chat('b'), 'run:run_1', { requestId: 'msg_3' })], agents: [agent('a', 'folder:1'), agent('b', 'folder:2')] };
    let saved = null;
    let writes = 0;
    const kept = { get: async () => saved, set: async (value) => { writes += 1; saved = structuredClone(value); } };
    const before = await createLetters(fakeOrca(all).run, Date.now, kept)();
    all.agents.length = 0;
    const again = createLetters(fakeOrca(all).run, Date.now, kept);
    check(before.length === 4 && JSON.stringify(await again()) === JSON.stringify(before), '다시 켜진 뒤 편지가 달라집니다');
    await again();
    check(writes === 1, `바뀐 것이 없는데 ${writes}번 저장합니다`);
    check(!JSON.stringify(saved).includes(SECRET) && Object.keys(saved).join() === 'chats,questions,leads', `저장한 것이 ${JSON.stringify(saved)}`);
    all.agents.push(agent('a', 'folder:1'), agent('b', 'folder:2'));
    const no = async () => { throw new Error('full'); };
    check((await createLetters(fakeOrca(all).run, Date.now, { get: no, set: no })()).length === 4, '저장하지 못하면 읽지 않습니다');
    all.messages = Array.from({ length: 900 }, (_, i) => message(i + 10, 'question', chat(`c${i}`), chat('b')));
    all.agents.push(...Array.from({ length: 900 }, (_, i) => agent(`c${i}`, 'folder:3')));
    await createLetters(fakeOrca(all).run, Date.now, kept)();
    check(saved.chats.length === 150 && saved.questions.length === 150 && saved.chats.some(([one]) => one === 'b'), '저장하는 것에 끝이 없거나 방금 말한 대화를 잊습니다');
  });

  test('기억을 한 번 읽지 못하거나 모양이 깨져도 닫힌 대화를 지우지 않고 다음에 다시 읽으며, 작업을 이끄는 대화의 부탁과 답도 잇는다', async () => {
    const all = { messages: [message(1, 'question', chat('a'), chat('b'))], agents: [] };
    const memory = { chats: [['a', 'folder:1'], ['b', 'folder:2']], questions: [], leads: [] };
    let saved = structuredClone(memory);
    let fails = true;
    const letters = createLetters(fakeOrca(all).run, Date.now, { get: async () => { if (fails) throw new Error('timeout'); return saved; }, set: async (value) => { saved = structuredClone(value); } });
    check((await letters()).length === 0 && JSON.stringify(saved) === JSON.stringify(memory), '읽지 못한 기억을 덮어씁니다');
    fails = false;
    check((await letters()).length === 1 && saved.chats.length === 2, '다음에 다시 읽지 않습니다');
    for (const broken of [{ chats: null }, 'x', { chats: [null, ['a', 'folder:1']], leads: {} }]) await createLetters(fakeOrca(all).run, Date.now, { get: async () => broken, set: async () => {} })();
    const led = { agents: [agent('a', 'folder:1'), agent('b', 'folder:2'), agent('c', 'folder:3')], messages: [
      message(1, 'question', chat('a'), chat('b')), message(2, 'status', chat('b'), 'run:run_1', { requestId: 'msg_1' }),
      message(3, 'question', 'run:run_1', chat('c')), message(4, 'status', chat('c'), 'run:run_1', { requestId: 'msg_3' })] };
    const rows = await createLetters(fakeOrca(led).run)();
    check(rows.map(({ from, to, kind }) => `${from.at(-1)}${to.at(-1)}${kind}`).join() === '12ask,21answer,13ask,31answer', `이은 것이 ${JSON.stringify(rows)}`);
  });

  test('목록에서 한 번 빠진 대화도 시간이 지나면 다시 찾는다', async () => {
    const all = { messages: [message(1, 'question', chat('a'), chat('b'))], agents: [agent('a', 'folder:1')] };
    const orca = fakeOrca(all);
    let time = T;
    const letters = createLetters(orca.run, () => time);
    check((await letters()).length === 0, '모르는 대화의 편지가 있습니다');
    all.agents.push(agent('b', 'folder:2'));
    time += 60000;
    await letters();
    check(orca.ran.filter((one) => one.startsWith('agent')).length === 1, '모르는 대화를 거듭 묻습니다');
    time += 10 * 60000;
    check((await letters()).length === 1, '빠졌던 대화를 다시 찾지 않습니다');
    orca.ran.length = 0;
    for (let minute = 0; minute < 20; minute += 1) { // a new chat that nobody knows in each of the first five minutes
      if (minute < 5) all.messages.push(message(10 + minute, 'question', chat(`gone${minute}`), chat('b')));
      time += 60000;
      await letters();
    }
    const asks = orca.ran.filter((one) => one.startsWith('agent')).length;
    check(asks <= 6, `모르는 대화 다섯 때문에 20분에 ${asks}번 묻습니다`);
  });

  test('답의 payload가 글이 아니라 객체여도 어느 부탁의 답인지 안다', async () => {
    const answer = { ...message(2, 'status', chat('b'), chat('a')), payload: { requestId: 'msg_1', note: SECRET, more: [{ requestId: SECRET }] } };
    const rows = await createLetters(fakeOrca({ messages: [message(1, 'question', chat('a'), chat('b')), answer], agents: [agent('a', 'folder:1'), agent('b', 'folder:2')] }).run)();
    check(rows.length === 2 && rows[1].kind === 'answer' && rows[1].of === 'msg_1' && !JSON.stringify(rows).includes(SECRET), `읽은 것이 ${JSON.stringify(rows)}`);
  });

  test('답이 가리키는 부탁은 번호처럼 생긴 것만 넘기고, 종류는 아는 이름만 센다', async () => {
    const read = (messages) => createLetters(fakeOrca({ messages, agents: [agent('a', 'folder:1'), agent('b', 'folder:2')] }).run)();
    for (const requestId of [SECRET, 'two words', 'x'.repeat(65), '', '<b>', 'msg_1\n']) {
      const rows = await read([message(1, 'question', chat('a'), chat('b')), message(2, 'status', chat('b'), chat('a'), { requestId })]);
      check(rows.length === 1, `${JSON.stringify(requestId)}을 번호로 넘깁니다: ${JSON.stringify(rows)}`);
    }
    const odd = await read(['__proto__', 'constructor', 'toString', 'hasOwnProperty'].map((type, i) => message(i + 1, type, chat('a'), chat('b'))));
    check(odd.length === 0, `모르는 종류를 ${odd.length}건으로 셉니다`);
  });

  test('작업자는 네 가지 부탁만 받고, 실패해도 읽은 글을 오류에 담지 않는다', async () => {
    const { default: activate } = await import(pathToFileURL(path.join(ROOT, 'worker', 'worker.mjs')));
    const calls = [];
    const wire = async (run, name = '대장') => {
      const asks = {};
      activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async (method, params) => {
        calls.push([method, params]);
        return { workspaces: [
          { id: 'folder:1', name, path: 'C:\\Users\\me\\.orca\\bots\\bot-1', branch: SECRET },
          { id: 'folder:2', name: '별이', path: '/home/me/.orca/bots/bot-2', branch: null },
          { id: 'wt', name: '작업', path: '/home/me/.orca/bots/bot-2/work', branch: null }], truncated: false };
      } } }, run);
      return asks;
    };
    const asks = await wire(async () => { throw new Error('orca orchestration inbox failed (1)'); });
    check(Object.keys(asks).join() === 'places,traits,letters,open', `받는 부탁이 ${Object.keys(asks)}`);
    const { places, whole } = await asks.places();
    check(whole && places.map(({ home, name, bot }) => `${home} ${name} ${bot}`).join() === 'folder:1 대장 true,folder:2 별이 true,wt 작업 false' && !JSON.stringify(places).includes(SECRET), `봇 목록이 ${JSON.stringify(places)}`);
    await asks.open({ home: 'folder:1' });
    check(JSON.stringify(calls) === JSON.stringify([['workspace.list', { includeStatus: true }], ['workspace.list', undefined], ['workspace.open', { workspaceId: 'folder:1' }]]), '다른 일을 Orca에 시킵니다');
    const ran = [];
    const doors = await wire(async (args) => {
      ran.push(args.join(' '));
      if (args[0] === 'bot' && args[3] === '--chat=no-bot') throw new Error('orca bot chats failed (1)');
      return print({ agents: [{ ...agent('chat-1', 'folder:1'), paneKey: 'p1' }, { ...agent('no-bot', 'wt'), paneKey: 'p2' }] });
    });
    calls.length = 0;
    check((await doors.open({ home: 'folder:1', pane: 'p1' })).chat === true, '대화를 연 것을 알리지 않습니다');
    check(ran.at(-1) === 'bot chats open --chat=chat-1 --bot=대장 --focus --json' && !calls.some(([method]) => method === 'workspace.open'), '그 대화를 열지 않습니다');
    ran.length = 0;
    await doors.open({ home: 'folder:1', pane: 'structured-agent-session-chat-9:tab' });
    check(ran.join() === 'bot chats open --chat=chat-9 --bot=대장 --focus --json' && !calls.some(([method]) => method === 'workspace.open'), '닫힌 대화를 열지 않습니다');
    check((await doors.open({ home: 'folder:1', pane: 'closed' })).chat === false, '폴더만 열고 대화를 열었다고 합니다');
    check((await doors.open({ home: 'wt', pane: 'p2' })).chat === true, '프로젝트의 대화를 열지 못했다고 합니다');
    check(calls.filter(([method]) => method === 'workspace.open').map(([, input]) => input.workspaceId).join() === 'folder:1,wt', '대화가 없을 때 폴더를 열지 않습니다');
    // A bot without a name: its chat cannot be asked for, so its workspace opens.
    for (const name of [null, 7, ' ', { a: 1 }]) {
      ran.length = 0;
      const odd = await wire(async (args) => { ran.push(args.join(' ')); return print({ agents: [{ ...agent('chat-1', 'folder:1'), paneKey: 'p1' }] }); }, name);
      check((await odd.open({ home: 'folder:1', pane: 'p1' })).chat === false && !ran.some((one) => one.includes('chats open')) && calls.at(-1)[0] === 'workspace.open', `이름이 ${JSON.stringify(name)}인데 대화를 열려고 합니다: ${ran}`);
    }
    for (const printed of [SECRET, `{"result": {"messages": "${SECRET}"}}`, `{"result": null, "${SECRET}": 1}`]) {
      const error = await (await wire(async () => printed)).letters().catch((e) => e);
      check(error instanceof Error && !`${error.message}${error.stack}`.includes('비밀'), `오류에 글이 있습니다: ${error.message}`);
    }
  });

  test('작업자가 도는 폴더에 있는 다른 orca를 실행하지 않는다', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'blinkton-orca-'));
    try {
      const system = path.join(process.env.SystemRoot, 'System32');
      copyFileSync(path.join(system, 'hostname.exe'), path.join(folder, 'orca.exe')); // ends with 1 when it runs
      const code = `import('${pathToFileURL(path.join(ROOT, 'worker', 'worker.mjs'))}').then(({ default: activate }) => activate({ panels: { handle: (name, answer) => {
        if (name === 'letters') answer().catch((error) => console.log(error.message)); } } }))`;
      const { NoDefaultCurrentDirectoryInExePath: _, ORCA_CLI_COMMAND: __, ...env } = process.env;
      const said = execFileSync(process.execPath, ['-e', code], { cwd: folder, env: { ...env, PATH: system, Path: system }, encoding: 'utf8', windowsHide: true });
      check(said.includes('ENOENT'), `다른 orca를 실행했습니다: ${said}`);
    } finally { rmSync(folder, { recursive: true, force: true }); }
  });

  test('밖으로 연결하거나 파일을 쓰는 코드가 없고, 화면 쪽은 정해진 부탁만 작업자에게 한다', () => {
    const read = (root) => readdirSync(root, { recursive: true }).filter((name) => /\.(mjs|html)$/.test(name)).map((name) => [name, readFileSync(path.join(root, name), 'utf8')]);
    for (const [name, code] of [...read(path.join(ROOT, 'worker')), ...read(path.join(ROOT, 'panel'))]) {
      check(!/\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|https?:\/\//.test(code), `${name}에 밖으로 나가는 코드가 있습니다`);
      check(!/console\.log|orca\.log/.test(code), `${name}이 기록을 남깁니다`);
      const imports = [...code.matchAll(/from '([^']+)'|import\('([^']+)'\)|require\(/g)].map((m) => m[1] ?? m[2] ?? 'require');
      const outside = imports.filter((from) => !from.startsWith('.'));
      const may = { 'worker.mjs': 'node:child_process,node:os,node:path,node:url', 'soul.mjs': 'node:fs/promises,node:path', 'command.mjs': 'node:fs,node:path' };
      check(outside.join() === (may[name] ?? ''), `${name}이 ${outside.join()}을 씁니다`);
    }
    const worker = readFileSync(path.join(ROOT, 'worker', 'worker.mjs'), 'utf8');
    check(worker.match(/execFile\(/g).length === 1 && worker.includes('execFile(command ??= findOrca(), args') && /import \{ lstat, open, realpath, stat \} from 'node:fs/.test(readFileSync(path.join(ROOT, 'worker', 'soul.mjs'), 'utf8')) && !/write|append|'[rwa]\+?'/.test(readFileSync(path.join(ROOT, 'worker', 'soul.mjs'), 'utf8')), 'orca가 아닌 것을 실행합니다');
    const asking = read(path.join(ROOT, 'panel')).filter(([, code]) => code.includes('plugin.request'));
    const asked = asking.flatMap(([, code]) => [...code.matchAll(/plugin\.request\('(\w+)'/g)].map((m) => m[1]));
    check(asking.length === 1 && [...new Set(asked)].sort().join() === 'letters,open,places,traits', `작업자에게 하는 부탁이 ${asked}`);
  });

  const STAND_IN = (more = '') => `{
    const on = {};
    const store = (key) => JSON.parse(localStorage.getItem(key));
    window.asked = [];
    window.places = [{ home: 'folder:1', name: '대장', bot: true, here: true }, { home: 'folder:2', name: '별이', bot: true, here: true }, { home: 'folder:3', name: '망치', bot: true, here: true }, { home: 'wt:1', name: '작업', bot: false, here: false }];
    window.letters = store('letters') ?? [];
    window.orca = {
      on(event, handler) { on[event] = handler; },
      storage: { get: async (key) => store(key), set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)), delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) },
      host: { call: async () => ({ agents: [] }) },
      plugin: { async request(name, input) {
        asked.push(name + (input ? ' ' + input.home : ''));
        if (name === 'open') window.opened = input;
        if (name === 'traits') { window.read = input.homes; return Object.fromEntries(input.homes.map((home) => [home, window.guides?.[home] ?? { role: 'none', mood: 'none', guide: false }])); }
        if (window.broken) throw new Error('unavailable');
        return structuredClone(name === 'places' ? { places: window.places, whole: true } : window[name] ?? null);
      } },
    };
    window.tell = (home, state, outcome) => on['agent.status.changed']({ workspaceId: home, workspaceListId: home, paneKey: 'pane-' + home, sessionId: 's-' + home, title: '${SECRET}',
      state, receivedAt: Date.now(), mainAgent: { state, outcome, stateStartedAt: Date.now() - 100 } });
    ${more}
  }`;
  const names = (page) => page.evaluate(`[...document.querySelectorAll('.plate')].map((p) => p.textContent).join()`);

  test('봇의 이름을 열어 보지 않아도 알고, 창문을 누르면 그 봇의 대화로 간다', async () => {
    const page = await openPage('panel/index.html', { width: 219, before: STAND_IN() });
    await page.until(`document.querySelectorAll('.home').length === 3`, '봇의 창문이 저절로 생기지 않습니다');
    check(await names(page) === '대장,별이,망치', `이름이 ${await names(page)}`);
    await page.evaluate(`tell('wt:1', 'working')`);
    await page.until(`[...document.querySelectorAll('.plate')].some((p) => p.textContent === '작업')`, '봇이 아닌 곳에서 일이 시작될 때 이름을 묻지 않습니다');
    await page.evaluate(`tell('folder:2', 'waiting')`);
    await page.press('[data-bot="r2"]');
    check(await page.evaluate(`opened.home + ' ' + opened.pane`) === 'folder:2 pane-folder:2', '어느 대화인지 알리지 않습니다');
    check(await page.evaluate(`asked.includes('open folder:2')`) && await page.evaluate(`!document.querySelector('.back')`), '그 봇의 대화를 열지 않습니다');
    await page.evaluate('broken = true');
    await page.press('[data-bot="r1"]');
    await page.until(`document.body.textContent.includes('대화를 열지 못했습니다')`, '열지 못한 것을 알리지 않습니다');
    return page;
  });

  test('봇의 SOUL.md는 작업자만 읽고, 하는 일과 성격 두 낱말만 넘기며, 프로젝트와 다른 컴퓨터의 파일은 열지 않는다', async () => {
    const { default: activate } = await import(pathToFileURL(path.join(ROOT, 'worker', 'worker.mjs')));
    const root = mkdtempSync(path.join(tmpdir(), 'blinkton-souls-'));
    const folder = (name, files) => {
      const home = path.join(root, ...name.split('/'));
      mkdirSync(home, { recursive: true });
      for (const [file, text] of Object.entries(files)) if (text === null) mkdirSync(path.join(home, file)); else writeFileSync(path.join(home, file), text);
      return home;
    };
    try {
      const rows = [
        ['ko', '대장', '.orca/bots/bot-1', { 'SOUL.md': `# 봇\n요리 레시피와 식단을 정리합니다. ${SECRET}`, 'CLAUDE.md': '음악 재생 목록과 노래' }],
        ['en', 'Tally', '.orca/bots/bot-2', { 'SOUL.md': `# Tally\nTracks receipts, invoices and the monthly budget. ${SECRET}` }],
        ['ja', '見張り番', '.orca/bots/bot-3', { 'SOUL.md': `# 見張り番\n毎朝のニュースを集めます。${SECRET}` }],
        ['claude', 'Tune', '.orca/bots/bot-4', { 'CLAUDE.md': `Picks music and songs for the playlist. ${SECRET}` }],
        ['none', 'Rusty 🤖', '.orca/bots/bot-5', { 'MEMORY.md': SECRET }],
        ['folder', 'Odd', '.orca/bots/bot-6', { 'SOUL.md': null, 'AGENTS.md': `Plants and garden, water the flower. ${SECRET}` }],
        ['nested', 'vendor', 'code/shop/.orca/bots/vendor', { 'SOUL.md': `요리 레시피 ${SECRET}` }],
        ['project', 'shop', 'code/shop', { 'SOUL.md': `요리 레시피 ${SECRET}`, 'CLAUDE.md': SECRET }],
        ['inside', 'work', '.orca/bots/bot-1/work', { 'SOUL.md': `요리 레시피 ${SECRET}` }],
        ['ssh', 'Far', '.orca/bots/bot-7', { 'SOUL.md': `요리 레시피 ${SECRET}` }],
        ['gone', 'Gone', null, {}],
      ].map(([id, name, where, files]) => ({ id, name, path: where ? folder(where, files) : path.join(root, '.orca/bots/bot-9'), hostId: id === 'ssh' ? 'ssh:box' : id === 'en' ? null : 'local' }));
      const asks = {};
      activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async () => ({ workspaces: rows }) } }, async () => { throw new Error('no command'); }, root);
      const answer = await asks.traits({ homes: [...rows.map(({ id }) => id), 'unknown'] });
      const said = Object.entries(answer).map(([id, { role, guide }]) => `${id} ${role} ${guide}`).sort().join();
      check(said === 'claude music true,en money true,folder garden true,gone none false,ja none true,ko cook true,none none false', `읽은 것이 ${said}`);
      check(Object.values(answer).every((one) => Object.keys(one).join() === 'role,mood,guide') && !JSON.stringify(answer).includes('비밀'), '글을 넘깁니다');
      check(JSON.stringify(await asks.traits({ homes: ['ko'] })) === JSON.stringify({ ko: answer.ko }), '묻지 않은 봇의 폴더를 읽습니다');
      // Windows makes no link to a file without more rights, so the test says where a link leads.
      const bot = path.join(root, '.orca', 'bots', 'bot-1');
      const linkTo = (target) => async (file) => (path.basename(file) === 'SOUL.md' ? target : file);
      check((await traitsIn(bot, 'x', linkTo(path.join(root, 'code', 'shop', 'SOUL.md')))).role === 'music', '봇 폴더 밖으로 이어진 지침서를 읽습니다');
      check((await traitsIn(bot, 'x', linkTo(path.join(bot, 'CLAUDE.md')))).role === 'music' && (await traitsIn(bot, 'x')).role === 'cook', '봇 폴더 안의 지침서를 읽지 않습니다');
      // The folder of a bot is a link itself: to a project, to another bot, to nowhere. A junction needs no more rights on Windows.
      const bots = path.join(root, '.orca', 'bots');
      const links = [['away', path.join(root, 'code', 'shop')], ['twin', bot], ['lost', path.join(root, 'not-there')]];
      for (const [id, target] of links) {
        symlinkSync(target, path.join(bots, `link-${id}`), 'junction');
        for (const end of ['', path.sep]) rows.push({ id: `${id}${end}`, name: 'Linked', path: path.join(bots, `link-${id}`) + end, hostId: 'local' });
      }
      const linked = await asks.traits({ homes: rows.slice(-6).map(({ id }) => id) });
      check(Object.keys(linked).length === 6 && Object.values(linked).every(({ role, guide }) => role === 'none' && guide === false), `연결된 폴더의 지침서를 읽습니다: ${JSON.stringify(linked)}`);
      // A path that ends in dots is another place than it looks.
      writeFileSync(path.join(bots, 'SOUL.md'), `음악 ${SECRET}`);
      writeFileSync(path.join(root, '.orca', 'SOUL.md'), `음악 ${SECRET}`);
      rows.push(...['.', '..'].map((end) => ({ id: end, name: 'Dots', path: bots + path.sep + end, hostId: 'local' })));
      check(!Object.keys(await asks.traits({ homes: ['.', '..'] })).length, '봇 폴더가 아닌 곳의 지침서를 읽습니다');
      // The place where all bots live may be a link: it is still where Orca keeps them.
      const moved = path.join(root, 'moved');
      mkdirSync(path.join(moved, '.orca'), { recursive: true });
      symlinkSync(bots, path.join(moved, '.orca', 'bots'), 'junction');
      check((await traitsIn(path.join(moved, '.orca', 'bots', 'bot-1'), 'x')).role === 'cook', '봇이 모두 사는 폴더를 옮기면 지침서를 읽지 않습니다');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  test('봇의 폴더는 Windows, Mac, Linux의 경로에서 알아보고, 봇이 없으면 끝난 에이전트도 처음부터 보인다', async () => {
    const { default: activate } = await import(pathToFileURL(path.join(ROOT, 'worker', 'worker.mjs')));
    const places = async (rows) => {
      const asks = {};
      activate({ panels: { handle: (name, answer) => { asks[name] = answer; } }, storage: { get: async () => null, set: async () => {} }, host: { call: async () => ({ workspaces: rows.map(([where, state], i) => ({ id: `${i}`, name: 'n', path: where, ...(state && { status: { state } }) })) }) } });
      return (await asks.places()).places.map(({ bot, here }) => `${Number(bot)}${Number(here)}`).join();
    };
    check(await places([['C:\\Users\\a b\\.orca\\bots\\bot-1'], ['/Users/a/.orca/bots/bot-1'], ['/home/a/.orca/bots/my bot'], ['/home/a/.orca/bots'], ['/Users/a/orca/bots/x'], ['/Users/a/shop', 'working'], ['/Users/a/shop2', 'permission'], ['/Users/a/shop3', 'done'], ['/Users/a/shop4', 'inactive']]) === '11,11,11,00,00,01,01,00,00', '봇의 폴더나 일하는 곳을 잘못 알아봅니다');
    check(await places([['/Users/a/.orca/bots/bot-1/'], ['C:\\Users\\a\\.orca\\bots\\bot-1\\'], ['/Users/a/.orca/bots/'], ['/Users/a/.orca/bots/bot-1/work/'], ['/Users/a/.orca/bots/.'], ['/Users/a/.orca/bots/../'], ['/Users/a/.orca/bots/.b'], ['C:\\Users\\a\\.ORCA\\BOTS\\bot-1'], ['/Users/a/.orca/bots/bot-1//']]) === '11,11,00,00,00,00,11,11,11', '끝에 구분자가 있는 봇의 폴더를 알아보지 못합니다');
    check(await places([['/Users/a/shop', 'done'], ['/Users/a/shop2', 'active'], ['/Users/a/shop3']]) === '01,00,00', '봇이 없을 때 에이전트가 보이지 않습니다');
  });

  test('orca 명령을 이 Orca에 딸린 것부터 찾고, Linux에서는 화면 낭독기를 실행하지 않는다', () => {
    const find = (platform, there, more = {}) => findOrca({ platform, env: {}, resources: undefined, exists: (file) => there.includes(file), ...more });
    check(find('win32', ['D:\\Orca\\resources\\bin\\orca.exe'], { execPath: 'D:\\Orca\\Orca.exe' }) === 'D:\\Orca\\resources\\bin\\orca.exe', 'Windows에서 못 찾습니다');
    check(find('darwin', ['/Applications/Orca.app/Contents/Resources/bin/orca'], { execPath: '/Applications/Orca.app/Contents/MacOS/Orca' }) === '/Applications/Orca.app/Contents/Resources/bin/orca', 'Mac에서 못 찾습니다');
    check(find('darwin', ['/x/bin/orca'], { resources: '/x', execPath: '/y/Orca Helper' }) === '/x/bin/orca', 'Mac의 도우미 앱에서 못 찾습니다');
    check(find('linux', ['/opt/Orca/resources/bin/orca-ide'], { execPath: '/opt/Orca/orca' }) === '/opt/Orca/resources/bin/orca-ide', 'Linux에서 못 찾습니다');
    check(find('linux', [], { execPath: '/opt/Orca/orca' }) === 'orca-ide' && find('darwin', [], { execPath: '/a/b' }) === 'orca', '못 찾을 때 엉뚱한 이름을 씁니다');
    check(find('linux', ['/my/orca'], { execPath: '/opt/Orca/orca', env: { ORCA_CLI_COMMAND: '/my/orca' } }) === '/my/orca', 'Orca가 알려 준 명령을 쓰지 않습니다');
  });

  test('새 봇만 SOUL로 모습을 정하고, 있던 모습은 그대로 두며, 다시 만들기를 누를 때만 바꾼다', async () => {
    const page = await openPage('panel/index.html', { width: 219, still: true, before: STAND_IN(`window.guides = store('guides') ?? { 'folder:1': { role: 'cook', mood: 'happy', guide: true }, 'folder:2': { role: 'music', mood: 'none', guide: true } };`) });
    const looks = () => page.evaluate(`town().then((v) => Object.fromEntries(v.residents.map((r) => [r.name, r.look])))`);
    await page.until(`document.querySelectorAll('.home').length === 3`, '봇의 창문이 저절로 생기지 않습니다');
    const first = await looks();
    check(first['대장'].role === 'cook' && first['별이'].role === 'music' && first['망치'].role === 'none', '지침서의 하는 일이 모습에 없습니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    await page.press('[data-look]');
    await page.press('.part .turn:last-child');
    await page.press('.stuck .keep');
    const mine = (await looks())['대장'];
    await page.evaluate(`localStorage.setItem('guides', JSON.stringify({ 'folder:1': { role: 'travel', mood: 'none', guide: true }, 'folder:2': { role: 'travel', mood: 'none', guide: true } })), localStorage.setItem('late', '1')`);
    await page.go('panel/index.html');
    await page.until(`asked.includes('places') && document.querySelectorAll('.home').length === 3`, '창문이 없습니다');
    await sleep(300);
    const again = await looks();
    check(JSON.stringify(again['대장']) === JSON.stringify(mine) && JSON.stringify(again['별이']) === JSON.stringify(first['별이']), 'SOUL이 바뀌었다고 모습이 바뀝니다');
    check(await page.evaluate(`!asked.some((name) => name.startsWith('traits'))`), '모습이 있는 봇의 폴더를 또 읽습니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    await page.press('[data-remake]');
    await page.until(`document.querySelector('.toast').textContent === '지침서로 모습을 다시 만들었습니다. 역할은 여행입니다.'`, '다시 만든 결과를 알리지 않습니다');
    check((await looks())['대장'].role === 'travel' && await page.evaluate(`read.join()`) === 'folder:1', '다시 만들지 않거나 다른 봇까지 읽습니다');
    await page.noSideScroll('봇 화면');
    await page.shot('remake-219');
    return page;
  });

  test('새 봇을 바로 열어 보아도, 지침서가 나중에 생겨도 SOUL로 모습을 정하고, 보기만 한 프로젝트에는 창문이 없다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`window.guides = {}; window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
      window.see = (home, displayName) => on['workspace.changed']({ context: { workspaceId: home, displayName, terminals: [] } });`) });
    const look = (name) => page.evaluate(`town().then((v) => v.residents.find((r) => r.name === '${name}')?.look.role ?? null)`);
    await page.until(`document.querySelectorAll('.home').length === 3`, '창문이 없습니다');
    await page.evaluate(`guides['folder:4'] = { role: 'cook', mood: 'none', guide: true }, places.push({ home: 'folder:4', name: '새봇', bot: true, here: true }, { home: 'folder:5', name: '늦봇', bot: true, here: true }), see('folder:4', '새봇'); for (let i = 0; i < 8; i += 1) see('folder:5', '늦봇')`);
    await page.until(`document.querySelectorAll('.home').length === 5`, '새 봇의 창문이 없습니다');
    check(await look('새봇') === 'cook', '바로 열어 본 새 봇에 SOUL이 닿지 않습니다');
    check(await look('늦봇') === 'none', '지침서가 없는데 하는 일이 있습니다');
    await page.evaluate(`guides['folder:5'] = { role: 'music', mood: 'none', guide: true }, minutes.forEach((job) => job())`);
    await page.until(`townStore().then(({ data }) => data.residents.find((r) => r.name === '늦봇').look.role === 'music')`, '나중에 생긴 지침서를 읽지 않습니다');
    await page.evaluate(`orca.host.call = async () => ({ agents: [{ sessionId: 'old', agent: 'claude', state: 'done', stateStartedAt: 1 }] }), see('wt:1', '작업')`);
    await sleep(300);
    check(await page.evaluate(`document.querySelectorAll('.home').length`) === 5, '보기만 한 프로젝트에 창문이 생깁니다');
    await page.evaluate(`guides = {}`);
    const before = await page.evaluate(`town().then((v) => JSON.stringify(v.residents.map((r) => [r.look, r.chosen])))`);
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    await page.press('[data-remake]');
    await page.until(`document.querySelector('.toast').textContent === '지침서(SOUL.md, CLAUDE.md, AGENTS.md)가 없거나 바로가기 링크여서 읽지 못했습니다. 기존 모습을 유지합니다.'`, '지침서가 없는 것을 알리지 않습니다');
    check(await page.evaluate(`town().then((v) => JSON.stringify(v.residents.map((r) => [r.look, r.chosen])))`) === before, '지침서가 없는데 모습을 바꿉니다');
    return page;
  });

  test('기다리는 답은 골목과 편지 탭에 똑같이 나오고, 편지를 아직 모를 때는 없다고 하지 않는다', async () => {
    const page = await openPage('panel/index.html', { width: 350, still: true, before: STAND_IN(`window.arrive = null; const ask = orca.plugin.request;
      orca.plugin.request = async (name, input) => { if (name === 'letters') await new Promise((go) => { arrive = go; }); return ask(name, input); };
      letters = [['m1', 'folder:2'], ['m2', 'folder:3']].map(([id, to], i) => ({ n: i + 1, id, from: 'folder:1', to, kind: 'ask', at: Date.now() - 300000 }));`) });
    await page.until(`document.querySelectorAll('.home').length === 3 && arrive`, '편지를 묻지 않습니다');
    await page.press('[data-tab="mail"]');
    const text = () => page.evaluate(`document.querySelector('main').textContent`);
    check(!/없습니다/.test(await text()) && (await text()).includes('편지를 확인하고 있습니다'), `아직 모르는데 ${await text()}`);
    await page.evaluate('arrive()');
    await page.until(`document.querySelectorAll('.talk.is-wait').length === 2`, '기다리는 답이 편지 탭에 없습니다');
    await page.press('[data-tab="village"]');
    check(await page.evaluate(`document.querySelector('[data-bot="r1"]').getAttribute('aria-label').match(/기다리는 중/g).length`) === 2, '동네에서 읽어 주는 답의 수가 편지 탭과 다릅니다');
    return page;
  });

  test('첫 편지 확인이 실패하면 아는 척하지 않고, 조용한 Orca에서도 1분 뒤 다시 확인한다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
      let first = true; const ask = orca.plugin.request;
      orca.plugin.request = async (name, input) => { if (name === 'letters' && first) { first = false; asked.push(name); throw new Error('no'); } return ask(name, input); };
      letters = [{ n: 1, id: 'm1', from: 'folder:1', to: 'folder:2', kind: 'ask', at: Date.now() - 300000 }];`) });
    await page.until(`document.querySelector('.trouble')`, '실패를 알리지 않습니다');
    await page.press('[data-tab="mail"]');
    check(!/확인하고 있습니다|없습니다/.test(await page.evaluate(`document.querySelector('main').textContent`)), '실패했는데 확인하고 있거나 없다고 합니다');
    await page.evaluate(`minutes.forEach((job) => job())`);
    await page.until(`document.querySelectorAll('.talk.is-wait').length === 1 && !document.querySelector('.trouble')`, '저절로 다시 확인하지 않습니다', 14000);
    await page.evaluate(`minutes.forEach((job) => job())`);
    await sleep(300);
    check(await page.evaluate(`asked.filter((name) => name === 'letters').length`) === 2, '성공한 뒤에도 다시 읽습니다');
    return page;
  });

  test('처음에 봇의 목록을 받지 못했어도 나중에 찾은 봇의 지금 상태를 묻는다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
      let first = true; const ask = orca.plugin.request;
      orca.plugin.request = async (name, input) => { if (name === 'places' && first) { first = false; throw new Error('no'); } return ask(name, input); };
      window.lists = []; orca.host.call = async (method, { workspaceId }) => { lists.push(workspaceId); return { agents: workspaceId === 'folder:2' ? [{ sessionId: 's', agent: 'claude', state: 'waiting', stateStartedAt: 1 }] : [] }; };`) });
    await page.until(`asked.includes('letters')`, '편지를 묻지 않습니다');
    check(await page.evaluate(`document.querySelectorAll('.home').length`) === 0, '목록이 없는데 창문이 있습니다');
    await page.evaluate(`minutes.forEach((job) => job())`);
    await page.until(`document.querySelectorAll('.home').length === 3`, '목록을 다시 묻지 않습니다');
    await page.until(`document.querySelector('[data-bot="r2"]').classList.contains('is-wait')`, '나중에 찾은 봇이 쉬는 것으로 남습니다');
    await page.evaluate(`minutes.forEach((job) => job()); new Promise((done) => setTimeout(done, 200))`);
    check(await page.evaluate(`lists.filter((home) => home === 'folder:1').length`) === 1, '쉬는 봇을 1분마다 묻습니다');
    return page;
  });

  test('첫 알림으로 알게 된 집도 그 집의 다른 대화를 묻고, 지우기 전에 떠난 목록은 지운 봇을 되살리지 않는다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`window.lists = []; orca.host.call = async (method, { workspaceId }) => { lists.push(workspaceId); return { agents: workspaceId === 'folder:4' ? [{ sessionId: 'other', agent: 'claude', state: 'waiting', stateStartedAt: 1 }] : [] }; };
      const ask = orca.plugin.request; window.held = []; orca.plugin.request = async (name, input) => { const answer = await ask(name, input); if (window.slow && name === 'places') await new Promise((go) => { held.push(go); }); return answer; };
      window.remove = (home) => on['workspace.removed']({ workspaceId: home, workspaceListId: home, kind: 'folder', path: '' });`) });
    await page.until(`document.querySelectorAll('.home').length === 3 && lists.length === 3`, '창문이 없습니다');
    await page.evaluate(`places.push({ home: 'folder:4', name: '새봇', bot: true, here: true }), tell('folder:4', 'done', 'success')`);
    await page.until(`document.querySelector('[data-bot="r4"]')?.classList.contains('is-wait')`, '새 집의 다른 대화를 묻지 않습니다');
    await page.evaluate(`slow = true; tell('folder:1', 'working'); tell('folder:1', 'done', 'success'); places.push({ home: 'folder:5', name: '또봇', bot: true, here: true }); tell('folder:5', 'working')`);
    await page.until('held.length === 1', '이름을 묻지 않습니다');
    await page.evaluate(`remove('folder:1'); remove('folder:2'); slow = false; held[0](); new Promise((done) => setTimeout(done, 300))`);
    check(await names(page) === '대장,망치,새봇,또봇', `지운 뒤의 창문이 ${await names(page)}`);
    return page;
  });

  test('답을 기다리는 동안에는 알림이 없어도 5분마다 편지를 보고, 닫힌 사이 지웠다 다시 만든 봇은 새 봇으로 맞는다', async () => {
    const page = await openPage('tests/statuses.html', { still: true, before: STAND_IN(`window.minutes = []; window.setInterval = (job) => minutes.push(job);`) });
    const said = await page.evaluate(`(async () => {
      const { linkedSource } = await import('/panel/sources/linked.mjs');
      const wait = (ms = 60) => new Promise((done) => setTimeout(done, ms));
      const real = Date.now; let shift = 0; Date.now = () => real() + shift;
      const heard = {}; const ran = []; let there = []; let mail = [{ n: 1, id: 'm1', from: 'a', to: 'b', kind: 'ask', at: Date.now() }];
      const fake = { on: (name, job) => { heard[name] = job; }, host: { call: async (method, { workspaceId }) => { ran.push('agents ' + workspaceId); return { agents: [] }; } },
        plugin: { request: async (name) => { ran.push(name); return name === 'places' ? { places: there, whole: true } : name === 'letters' ? mail : {}; } } };
      minutes.length = 0;
      const minute = async (n) => { ran.length = 0; for (let i = 0; i < n; i += 1) { shift += 60000; minutes.forEach((job) => job()); await wait(70); } return ran.filter((name) => name === 'letters').length; };
      await linkedSource(fake).start({ agent() {}, roster() {}, place() {}, gone() {}, letters() {}, lost() {}, only: () => ['a'] }, ['a'], []);
      await wait(400);
      const first = ran.join();
      const real2 = window.setTimeout; window.setTimeout = (job, ms) => real2(job, Math.min(ms, 5));
      const waiting = await minute(14);
      mail = [...mail, { n: 2, id: 'm2', from: 'b', to: 'a', kind: 'answer', at: Date.now(), of: 'm1' }];
      await minute(9);
      const after = await minute(10);
      there = [{ home: 'a', name: 'A', bot: true, near: true, here: true }];
      ran.length = 0; heard['workspace.created']({}); await wait();
      return [first, waiting, after, ran.join()].join('|');
    })()`);
    check(said === 'places,letters|2|0|places,traits,agents a', `한 일이 ${said}`);
    return page;
  });

  test('편지를 읽는 사이나 바로 앞에 온 알림이 있으면 한 번 더 읽어, 그때 온 답을 놓치지 않는다', async () => {
    await Promise.all(['during', 'before', 'long before'].map(async (when) => {
      const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`const ask = orca.plugin.request; window.held = null;
        orca.plugin.request = async (name, input) => { const answer = await ask(name, input);
          if (name === 'letters' && asked.filter((one) => one === name).length === 1) { if ('${when}' !== 'during') return answer; await new Promise((go) => { held = go; }); } return answer; };
        const later = window.setTimeout; window.setTimeout = (f, ms) => later(() => { if (f.name === 'look' && '${when}' !== 'during' && !asked.includes('letters')) { tell('folder:2', 'done', 'success'); const real = Date.now; const told = real(); Date.now = () => (asked.includes('letters') ? real() : told + ('${when}' === 'before' ? 0 : 1200)); later(f, 0); } else f(); }, ms);
        letters = [{ n: 1, id: 'm1', from: 'folder:1', to: 'folder:2', kind: 'ask', at: Date.now() - 60000 }];`) });
      const answer = `letters.push({ n: 2, id: 'm2', from: 'folder:2', to: 'folder:1', kind: 'answer', at: Date.now() - 30000, of: 'm1' })`;
      if (when === 'during') {
        await page.until('!!held', '편지를 묻지 않습니다');
        await page.evaluate(`${answer}, tell('folder:2', 'done', 'success'), held()`);
      } else {
        await page.until(`asked.includes('letters')`, '편지를 묻지 않습니다');
        await page.evaluate(answer);
      }
      await page.press('[data-tab="mail"]');
      await page.until(`document.querySelectorAll('.talk.is-wait').length === 1`, '기다리는 답이 없습니다');
      await page.until(`document.querySelectorAll('.talk.is-wait').length === 0`, `${when}: 온 답을 다시 읽지 않습니다`, 14000);
      await sleep(2000);
      check(await page.evaluate(`asked.filter((name) => name === 'letters').length`) === 2, `${when}: 조용해진 뒤에도 읽습니다`);
      check(!page.problems.length, page.problems.join());
      await page.close();
    }));
  });

  test('봇이 없는 컴퓨터에서는 프로젝트의 에이전트가 그 이름과 종류로 산다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`window.places = [{ home: 'wt:1', name: 'main', bot: false, here: true }, { home: 'wt:2', name: 'main', bot: false, here: true }, { home: 'wt:3', name: 'idle', bot: false, here: false }];
      orca.host.call = async (method, { workspaceId }) => ({ agents: [{ sessionId: workspaceId, agent: workspaceId === 'wt:1' ? 'claude' : 'codex', state: 'working', stateStartedAt: 1 }] });`) });
    await page.until(`document.querySelectorAll('.home.is-work').length === 2`, '일하는 에이전트가 보이지 않습니다');
    const [a, b] = await page.evaluate(`town().then((v) => v.residents.map((r) => r.look))`);
    check(await names(page) === 'main,main' && JSON.stringify(a) !== JSON.stringify(b), '이름이 다르거나 모습이 같습니다');
    check(await page.evaluate(`!asked.some((name) => name.startsWith('traits'))`), '프로젝트의 지침서를 읽습니다');
    await page.press('[data-tab="setup"]');
    await page.press('[data-person="r1"]');
    check(await page.evaluate(`!document.querySelector('[data-remake]')`), '지침서를 읽지 않는 에이전트에 다시 만들기가 있습니다');
    return page;
  });

  const PROJECTS = `window.places = [...[1, 2, 3].map((i) => ({ home: 'wt:' + i, name: '작업 ' + i, bot: false, here: true })), { home: 'folder:1', name: '대장', bot: true, here: true }, { home: 'wt:4', name: '작업 4', bot: false, here: true }];`;
  test('대답하지 않는 프로젝트가 여럿이어도 봇의 창문은 바로 나오고, 그 프로젝트의 창문도 한 번만 기다린 뒤 나온다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`${PROJECTS}
      const late = window.setTimeout; window.setTimeout = (job, ms) => late(job, ms === 5000 ? 600 : ms);
      orca.host.call = (method, { workspaceId: home }) => { return /^wt:[123]$/.test(home) ? new Promise(() => {}) : Promise.resolve({ agents: [{ sessionId: home, agent: 'codex', state: 'working', stateStartedAt: 1 }] }); };
      window.first = {}; new MutationObserver(() => { for (const one of document.querySelectorAll('.plate')) first[one.textContent] ??= performance.now(); }).observe(document, { childList: true, subtree: true, characterData: true });`) });
    await page.until(`document.querySelectorAll('.home').length === 5`, '모두 나오지 않습니다', 6000);
    const first = await page.evaluate('first');
    const mute = ['작업 1', '작업 2', '작업 3'].map((name) => first[name]);
    check(Math.max(first['대장'], first['작업 4']) < Math.min(...mute) - 100, `대답하는 집이 대답 없는 집을 기다립니다: ${JSON.stringify(first)}`);
    check(Math.max(...mute) - Math.min(...mute) < 400, `대답 없는 집을 차례로 기다립니다: ${JSON.stringify(first)}`);
    await page.until(`document.querySelectorAll('.home.is-work').length === 2`, '나머지 집의 상태를 묻지 않습니다', 6000);
    return page;
  });

  test('묻거나 저장하는 순간 바로 오류가 나거나, 편지 경고를 그리다 오류가 나도 다음에 다시 한다', async () => {
    const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`${PROJECTS} window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; }; window.shut = true;
      orca.host.call = (method, { workspaceId: home }) => { if (shut && home.startsWith('wt:')) throw new Error('now'); return Promise.resolve({ agents: [{ sessionId: home, agent: 'codex', state: 'working', stateStartedAt: 1 }] }); };
      const { set } = orca.storage; orca.storage.set = (key, value) => { if (window.full && key !== 'language') throw new Error('now'); return set(key, value); };`) });
    await page.until(`document.querySelectorAll('.home').length === 5`, '묻다가 바로 오류가 나면 창문이 나오지 않습니다');
    await page.evaluate(`shut = false; window.full = true; minutes.forEach((job) => job())`);
    await page.until(`document.querySelectorAll('.home.is-work').length === 5`, '다음 분에 다시 묻지 않습니다');
    await page.until(`document.querySelector('.trouble')`, '저장하지 못한 것을 알리지 않습니다');
    await page.evaluate(`full = false; tell('folder:1', 'done', 'success')`);
    await page.until(`!document.querySelector('.trouble')`, '저장이 되살아나지 않습니다', 4000);
    check((await page.town()).residents.find(({ name }) => name === '대장').notes.length === 1, '되살아난 뒤의 일이 저장되지 않습니다');
    const said = await page.evaluate(`(async () => {
      const later = window.setTimeout; window.setTimeout = (job, ms) => later(job, Math.min(ms, 20)); minutes.length = 0;
      const { linkedSource } = await import('/panel/sources/linked.mjs'); const on = {}; let reads = 0; let thrown = 0;
      addEventListener('unhandledrejection', (event) => event.preventDefault());
      const orca = { on: (name, job) => { on[name] = job; }, host: { call: async () => ({ agents: [] }) }, plugin: { request: async (name) => { if (name === 'places') return { places: [], whole: true }; if (name === 'letters') { reads += 1; if (reads === 1) throw new Error('no'); return []; } return {}; } } };
      const report = { agent() {}, roster() {}, place() {}, gone() {}, letters() {}, only: () => [], lost(is) { if (is && !thrown) { thrown += 1; throw new Error('no picture'); } } };
      await linkedSource(orca).start(report, [], []); await new Promise((done) => later(done, 200));
      on['agent.status.changed']({ workspaceId: 'x', workspaceListId: 'x', paneKey: 'p', state: 'working', receivedAt: 1 }); await new Promise((done) => later(done, 200));
      return thrown + ' ' + (reads > 1);
    })()`);
    check(said === '1 true', `경고를 그리다 오류가 난 뒤 ${said}`);
    return page;
  });

  test('프로젝트의 대답이 깨졌어도 창문이 모두 나오고, 다음 분에 고쳐진 대답을 듣는다', async () => {
    for (const odd of ['{}', '{ agents: null }', 'null', '{ agents: [null] }']) {
      const page = await openPage('panel/index.html', { still: true, before: STAND_IN(`${PROJECTS} window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; }; window.odd = true;
        orca.host.call = async (method, { workspaceId: home }) => (odd && home.startsWith('wt:') ? ${odd} : { agents: [{ sessionId: home, agent: 'codex', state: 'working', stateStartedAt: 1 }] });`) });
      await page.until(`document.querySelectorAll('.home').length === 5`, `${odd}이면 창문이 나오지 않습니다`);
      await page.until(`document.querySelectorAll('.home.is-work').length === 1`, '봇의 상태를 묻지 않습니다');
      await page.evaluate(`odd = false; minutes.forEach((job) => job())`);
      await page.until(`document.querySelectorAll('.home.is-work').length === 5`, '다음 분에 다시 묻지 않습니다');
      check(page.problems.length === 0, page.problems.join());
      await page.close();
    }
  });

  test('맡긴 일이 건너가고 답이 돌아오며, 함께 끝낸 쪽지를 치우면 이어진 채 남는다', async () => {
    const page = await openPage('panel/index.html', { width: 350, still: true, before: STAND_IN() });
    await page.until(`townStore().then(({ data }) => data.heard === 0)`, '오간 쪽지를 묻지 않습니다', 5000);
    const send = (n, from, to, kind, of) => page.evaluate(`letters.push({ n: ${n}, id: 'm${n}', from: 'folder:${from}', to: 'folder:${to}', kind: '${kind}', at: Date.now(), of: 'm${of}' }), localStorage.setItem('letters', JSON.stringify(letters))`);
    await send(1, 1, 2, 'ask');
    await page.evaluate(`tell('folder:2', 'working')`);
    await page.until(`document.querySelector('.letter.is-send')`, '맡긴 쪽지가 건너가지 않습니다', 14000);
    await page.shot('worker-send');
    await send(2, 2, 1, 'answer', 1);
    await page.evaluate(`tell('folder:2', 'done', 'success')`);
    await page.until(`document.querySelector('.letter.is-reply')`, '답이 돌아오지 않습니다', 14000);
    await page.shot('worker-reply');
    await page.press('[data-tab="notes"]');
    await page.press('[data-note="r2"] .line');
    check(await page.evaluate(`opened.home + ' ' + opened.pane`) === 'folder:2 pane-folder:2', '쪽지의 대화가 열리지 않습니다');
    await page.press('[data-note="r2"] .keep');
    const ties = () => page.evaluate(`town().then((v) => JSON.stringify(v.ties))`);
    check(await ties() === '{"r1 r2":1}', `이어진 집이 ${await ties()}`);
    await page.go('panel/index.html');
    await page.until(`asked.includes('letters')`, '다시 읽지 않습니다', 5000);
    check(await ties() === '{"r1 r2":1}', '다시 열었더니 또 셉니다');
    check(!(await page.evaluate(`JSON.stringify(localStorage) + document.documentElement.outerHTML`)).includes(SECRET), '대화 제목이 남았습니다');
    return page;
  });

  test('조용하면 명령을 돌리지 않고, 화면에 보이지 않는 동안에도 쉬다가 보이면 읽는다', async () => {
    const page = await openPage('panel/index.html', { before: STAND_IN(`
      const every = window.setInterval; window.setInterval = (f, ms) => every(f, ms / 200); // a minute is 0.3 seconds
      const frame = window.requestAnimationFrame.bind(window); const held = [];
      window.requestAnimationFrame = (f) => (window.unseen ? held.push(f) : frame(f));
      window.show = () => { window.unseen = false; held.splice(0).forEach((f) => frame(f)); };`) });
    const reads = () => page.evaluate(`asked.filter((name) => name === 'letters').length`);
    await page.until(`asked.includes('letters')`, '처음에 읽지 않습니다', 4000);
    await sleep(2500);
    check(await reads() === 1, `조용한데 ${await reads()}번 읽었습니다`);
    await page.evaluate(`unseen = true; tell('folder:1', 'working')`);
    await page.evaluate(`new Promise((done) => setTimeout(done, 9000))`);
    check(await reads() === 1, '보이지 않는데 읽습니다');
    const places = () => page.evaluate(`asked.filter((name) => name === 'places').length`);
    const before = await places();
    await sleep(1000); // more than three minutes
    check(await places() === before, '보이지 않는데 봇의 이름을 묻습니다');
    await page.evaluate('show()');
    await page.until(`asked.filter((name) => name === 'letters').length === 2`, '다시 보일 때 읽지 않습니다');
    await page.until(`asked.filter((name) => name === 'places').length > ${before}`, '다시 보일 때 이름을 묻지 않습니다');
    return page;
  });

  test('알림이 몰려도 드물게 읽고, 읽지 못하면 알렸다가 되면 지운다', async () => {
    const page = await openPage('panel/index.html', { before: STAND_IN('window.broken = true;') });
    await page.until(`document.body.textContent.includes('편지를 확인하지 못했습니다')`, '읽지 못한 것을 알리지 않습니다');
    await page.evaluate(`broken = false; asked.length = 0; for (let i = 0; i < 200; i += 1) tell('folder:1', i % 2 ? 'done' : 'working')`);
    await page.until(`!document.body.textContent.includes('편지를 확인하지 못했습니다')`, '다시 읽은 뒤에도 알림이 남습니다', 14000);
    await sleep(1000);
    check(await page.evaluate(`asked.filter((name) => name === 'letters').length`) === 1, '알림마다 읽습니다');
    return page;
  });
};
