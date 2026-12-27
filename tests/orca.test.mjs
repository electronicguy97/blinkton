// The statuses against a stand-in for Orca that sends what Orca 1.4.321 sends, without the worker. The real one is not touched.
import { check } from './browser.mjs';
import { openStore } from '../panel/store.mjs';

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

  test('저장이 느리거나 실패해도 마지막에 고른 언어와 하늘이 남고, 같은 것을 겹쳐 저장하지 않는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const set = orca.storage.set; window.held = []; window.sets = [];
      orca.storage.set = (key, value) => { if (key === 'village') return set(key, value); sets.push(value); if (!window.slow) return window.full ? Promise.reject(new Error('full')) : set(key, value);
        return new Promise((ok, no) => { held.push((fails) => (fails ? no(new Error('full')) : ok(set(key, value)))); }); };`) });
    const pick = (one) => page.evaluate(`document.querySelector('[data-choice="${one}"]').click()`);
    const saved = (key) => page.evaluate(`JSON.parse(localStorage.getItem('${key}'))`);
    await page.press('[data-tab="setup"]');
    await page.evaluate('window.full = true');
    await pick('en');
    await page.until(`!!document.querySelector('.trouble')`, '알리지 않습니다');
    await page.evaluate('window.full = false');
    await pick('ko');
    await pick('fast');
    await page.evaluate(`tell('folder:1', 's1', 'working'); new Promise((done) => setTimeout(done, 100))`);
    check(await saved('language') === 'ko' && await saved('sky') === 'fast' && await page.evaluate(`!document.querySelector('.trouble')`), `실패했던 ${await saved('language')}가 새로 고른 것을 덮습니다`);
    // The answer to the first choice comes after the second one was made, and it is a no.
    await page.evaluate('window.slow = true; sets.length = 0');
    await pick('en');
    await pick('ko');
    await page.evaluate(`for (let i = 0; i < 30; i += 1) tell('folder:1', 's1', i % 2 ? 'working' : 'waiting')`);
    check(await page.evaluate('held.length') === 1, `한 번에 ${await page.evaluate('held.length')}번 저장합니다`);
    await page.evaluate(`slow = false; held.shift()(true); new Promise((done) => setTimeout(done, 100))`);
    await page.evaluate(`tell('folder:1', 's1', 'working'); new Promise((done) => setTimeout(done, 100))`);
    check(await saved('language') === 'ko' && await page.evaluate(`!document.querySelector('.trouble')`), '늦은 실패 뒤에 옛 언어가 남습니다');
    return page;
  });

  test('동네를 저장하는 사이에 일어난 일이 저장되지 않은 알림을 지우지 않는다', async () => {
    let answer;
    let sets = 0;
    const store = await openStore({ get: async () => null, set: () => { sets += 1; return new Promise((ok, no) => { answer = (fails) => (fails ? no(new Error('full')) : ok()); }); } });
    const said = [];
    for (const cleared of [1, 2]) store.save({ version: 1, cleared }).then(() => said.push('저장'), () => said.push('실패'));
    await new Promise((done) => { setTimeout(done, 20); });
    check(!said.length && sets === 1, `끝나기 전에 ${said}`);
    answer(true);
    await new Promise((done) => { setTimeout(done, 20); });
    check(!said.length && sets === 2, `새 상태를 바로 저장하지 않거나 끝나기 전에 ${said}`);
    answer(true);
    await new Promise((done) => { setTimeout(done, 20); });
    check(said.join() === '실패,실패', `저장이 실패했는데 ${said}`);
    const last = store.save({ version: 1, cleared: 2 });
    await new Promise((done) => { setTimeout(done, 20); });
    answer(false);
    await last;
    check(sets === 3, '실패한 것을 다시 저장하지 않습니다');
  });

  test('같은 집을 겹쳐 물어도 옛 대답이 새 대답을 덮지 않고, 한 집에 알림이 몰려도 다른 집을 묻는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const real = orca.host.call; window.held = []; orca.host.call = async (...a) => { const answer = structuredClone(await real(...a)); if (window.slow) await new Promise((r) => { held.push(r); }); return answer; };`) });
    await page.evaluate(`running['folder:1'] = []; window.slow = true; look('folder:1', '대장')`);
    await page.until('held.length === 1', '묻지 않습니다');
    await page.evaluate(`running['folder:1'] = [${JSON.stringify(row('s1', 'waiting', 1))}]; look('folder:9', '딴 곳'); look('folder:1', '대장'); slow = false; new Promise((done) => setTimeout(done, 100))`);
    await page.evaluate(`held.forEach((go) => go()); new Promise((done) => setTimeout(done, 200))`);
    check((await seen(page)).startsWith('대장:wait'), `늦게 온 빈 대답 뒤에 ${await seen(page)}`);
    // Every answer about folder:1 is overtaken by an event.
    await page.evaluate(`running['folder:2'] = [${JSON.stringify(row('s1', 'waiting', 1))}]; asked.length = 0; const slowly = orca.host.call;
      orca.host.call = async (method, input) => { const answer = await slowly(method, input); if (input.workspaceId === 'folder:1' && asked.length < 40) tell('folder:1', 's1', 'waiting'); return answer; };
      look('folder:1', '대장'); look('folder:2', '별이')`);
    await page.until(`asked.includes('agents.list folder:2')`, '다른 집을 묻지 않습니다');
    check(await page.evaluate(`asked.indexOf('agents.list folder:2')`) <= 2, `다른 집을 ${await page.evaluate(`asked.indexOf('agents.list folder:2')`)}번 뒤에 묻습니다`);
    return page;
  });

  test('차례를 기다리던 집을 지우면 묻지 않고, 되살아나지 않는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const real = orca.host.call; window.held = []; orca.host.call = async (...a) => { const answer = structuredClone(await real(...a)); if (window.slow) await new Promise((r) => { held.push(r); }); return answer; };`) });
    await page.evaluate(`look('identity:1', '작업'); tell('identity:1', 's1', 'working'); tell('identity:1', 's1', 'done', { outcome: 'success' }); look('folder:1', '대장'); localStorage.setItem('running', JSON.stringify({ 'folder:1': [], 'identity:1': [${JSON.stringify(row('s1', 'waiting', 1))}] }))`);
    await page.evaluate(`new Promise((done) => setTimeout(done, 100))`);
    await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.slow = true;' });
    await page.go('tests/statuses.html');
    const first = await page.evaluate(`asked[0].split(' ')[1]`);
    const other = first === 'folder:1' ? 'identity:1' : 'folder:1';
    await page.evaluate(`running['${other}'] = [${JSON.stringify(row('s1', 'waiting', 1))}]; emit('workspace.removed', { workspaceId: 'x', workspaceListId: '${other}', kind: 'worktree', path: '' }); slow = false; held.forEach((go) => go()); new Promise((done) => setTimeout(done, 200))`);
    check(!(await page.evaluate('asked.join()')).includes(other) && !(await seen(page)).includes('새 봇'), `지운 집을 묻습니다: ${await page.evaluate('asked.join()')}, ${await seen(page)}`);
    return page;
  });

  test('언어와 하늘을 함께 저장하지 못하면, 둘 다 저장될 때까지 알리고 다시 저장한다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const set = orca.storage.set; window.held = {}; window.mode = 'fail';
      orca.storage.set = (key, value) => { if (key === 'village' || mode === 'ok') return set(key, value); if (mode === 'fail') return Promise.reject(new Error('full'));
        return new Promise((ok, no) => { held[key] = (fails) => (fails ? no(new Error('full')) : ok(set(key, value))); }); };`) });
    const warned = async (more = '') => page.evaluate(`${more}; new Promise((done) => setTimeout(() => done(!!document.querySelector('.trouble')), 60))`);
    const next = `tell('folder:1', 's1', 'working')`;
    await page.press('[data-tab="setup"]');
    check(await warned(`for (const one of ['en', 'fast']) document.querySelector('[data-choice="' + one + '"]').click()`), '알리지 않습니다');
    check(await warned(`mode = 'hold'; ${next}`) && await warned(next), '아직 저장하는 중인데 알림이 사라집니다');
    check(await warned('held.sky(true)') && await warned('held.language(false)'), '하늘은 저장하지 못했는데 알림이 사라집니다');
    check(!await warned(`mode = 'ok'; ${next}`) && await page.evaluate(`localStorage.sky + localStorage.language`) === '"fast""en"', '하늘을 다시 저장하지 않습니다');
    return page;
  });

  test('한 번 그리지 못해도 다음 분에 다시 묻는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`window.minutes = []; window.setInterval = (job) => minutes.push(job);`) });
    const count = await page.evaluate(`(async () => {
      const { orcaSource } = await import('/panel/sources/orca.mjs');
      const wait = () => new Promise((done) => setTimeout(done, 100));
      let broken = false;
      addEventListener('unhandledrejection', (event) => event.preventDefault());
      minutes.length = 0; running.here = [${JSON.stringify(row('s1', 'waiting', 1))}];
      await orcaSource(orca).start({ roster() { if (broken) throw new Error('no picture'); }, gone() {}, place() {}, agent() {} }, ['here']);
      broken = true; minutes.forEach((job) => job()); await wait();
      broken = false; asked.length = 0; minutes.forEach((job) => job()); await wait();
      return asked.length;
    })()`);
    check(count === 1, `다음 분에 ${count}번 묻습니다`);
    return page;
  });

  test('늦게 온 옛 대답은 잠깐도 쓰이지 않고, 한 집에서 탈이 나도 나머지 집과 다음 분은 그대로다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`window.minutes = []; window.setInterval = (job) => minutes.push(job); addEventListener('unhandledrejection', (event) => event.preventDefault());`) });
    const said = await page.evaluate(`(async () => {
      const { orcaSource } = await import('/panel/sources/orca.mjs');
      const wait = () => new Promise((done) => setTimeout(done, 60));
      const said = []; let broken = ''; const held = [];
      const host = { call: (method, { workspaceId: home }) => new Promise((done) => held.push([home, done])) };
      const answer = (state) => { const [home, done] = held.shift(); said.push('?' + home); done({ agents: state && [{ sessionId: 's' + home, state, stateStartedAt: 1 }] }); return wait(); };
      minutes.length = 0;
      const source = orcaSource({ on() {}, host });
      source.start({ roster(home, list) { if (broken === home) throw new Error('no picture'); said.push(home + list[0].state); } }, []);
      source.ask('A'); source.ask('A');
      await answer('done'); await answer('waiting'); // the first answer is from before the second question
      source.ask('A'); source.ask('B'); source.ask('C');
      broken = 'A'; await answer('done'); broken = '';
      await answer(null); await answer('done'); // no list at all for B
      minutes.forEach((job) => job()); await wait();
      await answer('done'); await answer('done');
      return said.join();
    })()`);
    check(said === '?A,?A,Await,?A,?B,?C,Cdone,?A,Adone,?B,Bdone', `차례가 ${said}`);
    return page;
  });

  test('끝내 대답하지 않는 집이 있어도 나머지 집과 다음 분을 묻고, 늦게 온 그 대답은 버린다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; };
      const late = window.setTimeout; window.setTimeout = (job, ms) => late(job, ms === 5000 ? 50 : ms);
      const real = orca.host.call; window.held = null; orca.host.call = async (method, input) => { const answer = structuredClone(await real(method, input)); if (window.mute === input.workspaceId) await new Promise((go) => { held = go; }); return answer; };`) });
    await page.evaluate(`window.mute = 'folder:1'; running['folder:1'] = [${JSON.stringify(row('s1', 'working', 1))}]; running['folder:2'] = [${JSON.stringify(row('s2', 'waiting', 1))}]; look('folder:1', '대장'); look('folder:2', '별이')`);
    await page.until(`document.querySelector('[data-bot="r2"]').classList.contains('is-wait')`, '대답 없는 집 뒤의 집을 묻지 않습니다');
    await page.evaluate(`window.old = held; mute = ''; running['folder:1'] = [${JSON.stringify(row('s1', 'waiting', 1))}]; minutes.forEach((job) => job())`);
    await page.until(`document.querySelector('[data-bot="r1"]').classList.contains('is-wait')`, '대답 없던 집을 다음 분에 다시 묻지 않습니다');
    await page.evaluate(`old(); new Promise((done) => setTimeout(done, 100))`);
    check(await seen(page) === '대장:wait,별이:wait', `늦게 온 대답 뒤에 ${await seen(page)}`);
    return page;
  });

  test('집이 많아 차례가 길어도 방금 본 집을 먼저 묻고, 한 번에 한 집씩만 묻는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`const real = orca.host.call; window.busy = 0; window.most = 0;
      orca.host.call = async (...a) => { most = Math.max(most, busy += 1); await new Promise((done) => setTimeout(done, 20)); busy -= 1; return real(...a); };`) });
    await page.evaluate(`for (let i = 0; i < 40; i += 1) { running['folder:' + i] = []; look('folder:' + i, '봇 ' + i); }`);
    await page.until('asked.length >= 40 && !busy', '모두 묻지 않습니다', 5000);
    await page.evaluate(`localStorage.setItem('running', JSON.stringify(running))`);
    await page.go('tests/statuses.html');
    await page.until('asked.length > 2', '처음에 묻지 않습니다');
    const before = await page.evaluate(`running['folder:39'] = [${JSON.stringify(row('s', 'waiting', 1))}]; look('folder:39', '봇 39'); asked.length`);
    await page.until(`asked.includes('agents.list folder:39')`, '본 집을 묻지 않습니다', 5000);
    const turn = await page.evaluate(`asked.indexOf('agents.list folder:39')`) - before;
    check(turn <= 1, `방금 본 집을 ${turn}집 뒤에 묻습니다`);
    await page.until('new Set(asked).size === 40 && !busy', '나머지 집을 묻지 않습니다', 5000);
    check(await page.evaluate('most') === 1, '여러 집을 한꺼번에 묻습니다');
    return page;
  });

  test('대답의 모양이 틀리면 대답하지 않은 집으로 두고, 처리하지 않은 오류를 남기지 않는다', async () => {
    const page = await openPage('tests/statuses.html', { before: STAND_IN(`window.minutes = []; window.setInterval = (job) => { minutes.push(job); return 0; }; window.wrong = 0; addEventListener('unhandledrejection', () => { wrong += 1; });
      const real = orca.host.call; orca.host.call = async (...a) => { const answer = await real(...a); return 'odd' in window ? odd : answer; };`) });
    await page.evaluate(`tell('folder:1', 's1', 'working'); running['folder:1'] = []`);
    for (const odd of ['null', '{}', '{ agents: null }', '{ agents: "x" }', '{ agents: { length: 1 } }', '{ agents: [null] }']) {
      await page.evaluate(`odd = ${odd}; asked.length = 0; minutes.forEach((job) => job())`);
      await page.until('asked.length === 1', `${odd} 뒤에 다시 묻지 않습니다`);
      await page.evaluate(`new Promise((done) => setTimeout(done, 60))`);
      check(await page.evaluate('asked.length') === 1 && await seen(page) === '새 봇:work', `${odd} 뒤에 ${await seen(page)}, 물은 수 ${await page.evaluate('asked.length')}`);
    }
    check(await page.evaluate('wrong') === 0, `처리하지 않은 오류가 ${await page.evaluate('wrong')}번 생깁니다`);
    await page.evaluate(`delete window.odd; minutes.forEach((job) => job())`);
    await page.until(`document.querySelector('.home.is-rest')`, '다시 묻지 않습니다');
    return page;
  });

  test('먼저 고른 것을 저장하지 못해도 마지막에 고른 것은 바로 저장한다', async () => {
    const { keeper } = await import('../panel/store.mjs');
    for (const save of ['keeper', 'town']) {
      const sets = [];
      const hold = Promise.withResolvers();
      const storage = { get: async () => null, set: (key, value) => { sets.push(value.cleared ?? value); return sets.length === 1 ? hold.promise : Promise.resolve(); } };
      const settings = keeper(storage, () => {});
      const store = await openStore(storage);
      const keep = (n) => (save === 'town' ? store.save({ ...store.data, cleared: n }) : settings.keep('sky', n));
      const done = [keep(1), keep(2)];
      hold.reject(new Error('full'));
      await Promise.all(done);
      await new Promise((go) => setTimeout(go));
      check(sets.join() === '1,2' && !settings.failed(), `${save}: 저장한 것이 ${sets}`);
    }
  });

  test('저장된 언어가 모르는 값이어도 패널이 열린다', async () => {
    for (const word of ['"constructor"', '"__proto__"', '"fr"', '{"toString":null}', '7']) {
      const page = await openPage('panel/index.html', { language: null, before: `localStorage.setItem('language', '${word}'); ${STAND_IN(`orca.plugin = { request: async () => [] };`)}` });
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
