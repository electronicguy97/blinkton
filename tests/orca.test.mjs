// The statuses against a stand-in for Orca that sends what Orca 1.4.321 sends, without the worker. The real one is not touched.
import { check } from './browser.mjs';

const TITLE = '비밀 대화 제목';
const STAND_IN = (more = '') => `{
  const on = {};
  const store = (key) => JSON.parse(localStorage.getItem(key));
  window.asked = [];
  window.running = JSON.parse(localStorage.getItem('running') ?? '{}');
  window.orca = {
    on(event, handler) { on[event] = handler; if (event === 'workspace.changed') handler({ context: window.context ?? null }); },
    storage: { get: async (key) => store(key), set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)) },
    host: { async call(method, { workspaceId }) {
      asked.push(method + ' ' + workspaceId);
      if (!running[workspaceId]) throw Object.assign(new Error('no workspace has this id'), { code: 'action_failed' });
      return { agents: running[workspaceId] };
    } },
  };
  window.emit = (event, payload) => on[event](payload);
  window.tell = (home, session, state, main = {}) => emit('agent.status.changed', { workspaceId: home, workspaceListId: home, paneKey: 'pane-' + home, sessionId: session, title: '${TITLE}',
    state, receivedAt: Date.now(), mainAgent: { state, stateStartedAt: Date.now() - 100, ...main } });
  window.look = (home, name) => emit('workspace.changed', { context: { workspaceId: home, branch: '', displayName: name, terminals: [] } });
  ${more}
}`;
const row = (sessionId, state, stateStartedAt) => ({ terminalId: null, title: TITLE, agent: 'claude', state, stateStartedAt, sessionId, task: { title: TITLE } });
const seen = (page) => page.evaluate(`[...document.querySelectorAll('.home')].map((h) => h.querySelector('.plate').textContent + ':' + h.className.split('is-')[1]).join()`);
const notes = (page) => page.evaluate(`JSON.parse(localStorage.getItem('village')).residents.flatMap((r) => r.notes.map((n) => n.outcome)).join()`);

export default (test, openPage) => {
  test('Orca의 알림으로 불, 두드리기, 쪽지가 바뀌고 봇을 열면 이름이 붙는다', async () => {
    const page = await openPage('tests/statuses.html', { still: true, before: STAND_IN() });
    check(await page.evaluate(`!!document.querySelector('.hello')`), '빈집에서 시작하지 않습니다');
    await page.evaluate(`tell('folder:1', 's1', 'working')`);
    check(await seen(page) === '새 봇:work', '일하는 봇의 창문이 켜지지 않습니다');
    await page.evaluate(`running['folder:1'] = [${JSON.stringify(row('s1', 'working', 1))}]; look('folder:1', '대장')`);
    await page.until(`asked.length === 1`, '연 봇의 상태를 묻지 않습니다');
    check(await seen(page) === '대장:work', '이름이 붙지 않습니다');
    for (const state of ['blocked', 'waiting']) {
      await page.evaluate(`tell('folder:1', 's1', '${state}')`);
      check(await seen(page) === '대장:wait', `${state}일 때 두드리지 않습니다`);
    }
    for (const outcome of ['success', 'failure', 'cancellation', 'interruption', 'superseded', 'unconfirmed']) {
      await page.evaluate(`tell('folder:1', 's1', 'working'); tell('folder:1', 's1', 'done', { outcome: '${outcome}' }); tell('folder:1', 's1', 'done', { outcome: '${outcome}' })`);
    }
    check(await notes(page) === 'done,failed,stopped,', `쪽지가 "${await notes(page)}"입니다`);
    await page.evaluate(`emit('agent.status.changed', { workspaceId: null, paneKey: 'x', state: 'working', receivedAt: 1 })`);
    check((await seen(page)).split(',').length === 1, '집을 모르는 알림에 창문이 생겼습니다');
    await page.evaluate(`look('folder:1', '대장'); look('folder:1', '대장')`);
    check(await page.evaluate('asked.length') === 1, '같은 봇을 볼 뿐인데 거듭 묻습니다');
    const saved = await page.evaluate(`localStorage.getItem('village')`);
    check(!saved.includes(TITLE) && !(await page.evaluate('document.documentElement.outerHTML')).includes(TITLE), '대화 제목이 남았습니다');
    return page;
  });

  test('패널을 닫았다 열면 지금 상태를 다시 묻고, 닫힌 동안 끝난 일은 쪽지 하나로 남는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN() });
    await page.evaluate(`look('folder:1', '대장'); look('folder:2', '별이'); tell('folder:1', 's1', 'working'); tell('folder:2', 's2', 'working')`);
    const now = await page.evaluate('Date.now()');
    await page.evaluate(`localStorage.setItem('running', ${JSON.stringify(JSON.stringify({ 'folder:1': [row('s1', 'done', now + 5000)] }))})`); // folder:2 was closed
    for (let i = 0; i < 2; i += 1) {
      await page.go('tests/statuses.html');
      await page.until(`asked.length === 2`, '아는 봇의 상태를 묻지 않습니다');
      check(await seen(page) === '대장:rest,별이:rest', `다시 연 골목이 ${await seen(page)}입니다`);
      check(await page.evaluate(`JSON.parse(localStorage.getItem('village')).residents[0].notes.length`) === 1, '닫힌 동안 끝난 일의 쪽지가 하나가 아닙니다');
    }
    await page.press('[data-tab="notes"]');
    check((await page.text('.done .line')).includes('성공했는지는 모릅니다'), '결과를 모르는 일을 성공처럼 보여 줍니다');
    return page;
  });

  test('묻는 사이에 온 알림이 이기고, 한 칸에서 새 대화를 시작하면 앞 대화의 불이 꺼진다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const real = orca.host.call; orca.host.call = async (...a) => { const answer = await real(...a); if (window.slow) await new Promise((r) => { window.release = r; }); return answer; };`) });
    await page.evaluate(`running['folder:1'] = [${JSON.stringify(row('s1', 'working', 1))}]; window.slow = true; look('folder:1', '대장')`);
    await page.until('!!window.release', '묻지 않습니다');
    await page.evaluate(`tell('folder:1', 's1', 'working'); tell('folder:1', 's1', 'done', { outcome: 'success' }); running['folder:1'][0].state = 'done'; slow = false; release()`);
    await page.until('asked.length === 2', '다시 묻지 않습니다');
    check(await seen(page) === '대장:rest' && await notes(page) === 'done', '늦게 온 옛 대답이 불을 다시 켰습니다');
    await page.evaluate(`tell('folder:1', 's1', 'working'); running['folder:1'] = [${JSON.stringify(row('s2', 'done', 1))}]; tell('folder:1', 's2', 'done', { outcome: 'success' })`);
    await page.until(`document.querySelector('.home').className.includes('rest')`, '앞 대화의 불이 남아 있습니다');
    return page;
  });

  test('상태를 묻지 못한 집은 쉬는 것으로 두지 않고 1분 뒤에 다시 묻는다', async () => {
    const page = await openPage('tests/statuses.html', { still: true, before: STAND_IN(`window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
      const real = orca.host.call; orca.host.call = async (...a) => { const answer = await real(...a); const code = failing.shift(); if (code) throw Object.assign(new Error(code), { code }); return answer; };
      window.failing = [];`) });
    const codes = ['rate_limited', 'unavailable', 'timeout'];
    for (const [i, code] of codes.entries()) {
      await page.evaluate(`running['folder:${i}'] = [${JSON.stringify(row(`s${i}`, 'waiting', 1))}]; failing = ['${code}']; look('folder:${i}', '봇 ${i}')`);
      await page.until(`asked.at(-1) === 'agents.list folder:${i}' && !failing.length`, '묻지 않습니다');
      await page.evaluate(`minutes.forEach((job) => job())`);
      await page.until(`document.querySelector('[data-bot="r${i + 1}"]').classList.contains('is-wait')`, `${code} 뒤에 다시 묻지 않습니다`);
    }
    await page.evaluate(`for (const home in running) running[home] = []; minutes.forEach((job) => job())`);
    await page.until(`document.querySelectorAll('.home.is-rest').length === 3`, '끝난 것을 모릅니다');
    await page.evaluate(`asked.length = 0; minutes.forEach((job) => job()); new Promise((done) => setTimeout(done, 200))`);
    check(await page.evaluate('asked.length') === 0, '답을 들은 뒤에도 조용한 집을 거듭 묻습니다');
    return page;
  });

  test('묻는 사이에 지운 작업 폴더는 늦게 온 옛 대답으로 되살아나지 않는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const real = orca.host.call; orca.host.call = async (...a) => { const answer = structuredClone(await real(...a)); if (window.slow) await new Promise((r) => { window.release = r; }); return answer; };`) });
    await page.evaluate(`tell('identity:1', 's1', 'working'); tell('identity:1', 's1', 'done', { outcome: 'success' }); running['identity:1'] = [${JSON.stringify(row('s1', 'working', 1))}]; window.slow = true; look('identity:1', '작업')`);
    await page.until('!!window.release', '묻지 않습니다');
    await page.evaluate(`emit('workspace.removed', { workspaceId: 'x', workspaceListId: 'identity:1', kind: 'worktree', path: '' }); slow = false; release(); new Promise((done) => setTimeout(done, 200))`);
    check(await seen(page) === '작업:rest' && await notes(page) === 'done', `지운 뒤의 골목이 ${await seen(page)}입니다`);
    return page;
  });

  test('언어를 저장하지 못한 알림은 그것이 저장될 때까지 남고, 다음 변화 때 다시 저장한다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const set = orca.storage.set; orca.storage.set = (key, value) => (window.full && key === 'language' ? Promise.reject(new Error('full')) : set(key, value));`) });
    await page.evaluate(`look('folder:1', '대장'); window.full = true`);
    await page.press('[data-tab="setup"]');
    await page.press('[data-choice="en"]');
    await page.until(`!!document.querySelector('.trouble')`, '저장하지 못한 것을 알리지 않습니다');
    await page.evaluate(`tell('folder:1', 's1', 'working'); new Promise((done) => setTimeout(done, 200))`);
    check(await page.evaluate(`!!document.querySelector('.trouble') && localStorage.language === '"ko"'`), '저장되지 않았는데 알림이 사라집니다');
    await page.evaluate(`window.full = false; tell('folder:1', 's1', 'waiting')`);
    await page.until(`!document.querySelector('.trouble') && localStorage.language === '"en"'`, '다시 저장하지 않습니다');
    return page;
  });

  test('저장된 언어가 모르는 값이어도 패널이 열린다', async () => {
    for (const word of ['constructor', '__proto__', 'fr']) {
      const page = await openPage('panel/index.html', { language: null, before: `localStorage.setItem('language', '"${word}"'); ${STAND_IN(`orca.plugin = { request: async () => [] };`)}` });
      check(await page.text('[data-tab="alley"] span') === 'Alley', `${word}이면 탭에 글이 없습니다`);
      check(!page.problems.length, page.problems.join());
      await page.close();
    }
  });

  test('작업 폴더를 지우면 창문이 사라지고, 저장이 안 되면 알리고 다음에 다시 저장한다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const set = orca.storage.set; orca.storage.set = (...a) => (window.full ? Promise.reject(new Error('full')) : set(...a));`) });
    await page.evaluate(`look('identity:1', '작업')`);
    await page.evaluate(`window.full = true; look('folder:2', '별이')`);
    await page.until(`!!document.querySelector('.trouble')`, '저장하지 못한 것을 알리지 않습니다');
    await page.evaluate(`window.full = false; emit('workspace.removed', { workspaceId: 'x', workspaceListId: 'identity:1', kind: 'worktree', path: '' })`);
    await page.until(`!document.querySelector('.trouble')`, '저장된 뒤에도 알림이 남아 있습니다');
    check(await page.evaluate(`JSON.parse(localStorage.getItem('village')).residents.map((r) => r.name).join()`) === '별이' && await seen(page) === '별이:rest', '지운 작업 폴더의 창문이 남았습니다');
    return page;
  });

  test('읽을 수 없는 저장 자료가 있으면 덮어쓰지 않고 알린다', async () => {
    const page = await openPage('panel/index.html', { before: `localStorage.setItem('village', '{"version":2,"cleared":50}'); ${STAND_IN()}` });
    await page.until(`document.querySelector('main').textContent.includes('저장된 동네는 그대로')`, '안내가 나오지 않습니다');
    check(await page.evaluate(`localStorage.getItem('village')`) === '{"version":2,"cleared":50}', '저장 자료를 덮어썼습니다');
    page.problems.length = 0; // the error it reports is expected
    return page;
  });
};
