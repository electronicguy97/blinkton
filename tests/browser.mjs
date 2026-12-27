// A headless Chrome or Edge over the DevTools protocol, always with a throwaway profile. Nothing appears on the screen.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export function check(ok, message) { if (!ok) throw new Error(message); }

export async function openBrowser(baseUrl, shotDir) {
  const exe = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(existsSync);
  if (!exe) throw new Error('Chrome이나 Edge가 없습니다.');
  const profile = mkdtempSync(path.join(tmpdir(), 'blinkton-test-'));
  const browser = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', 'about:blank'],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    browser.stderr.on('data', (chunk) => {
      log += chunk;
      const found = log.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    browser.on('exit', () => reject(new Error(`브라우저가 시작되지 않았습니다.\n${log}`)));
    setTimeout(() => reject(new Error('브라우저 시작을 15초 기다렸습니다.')), 15000).unref();
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve) => socket.addEventListener('open', resolve));
  let lastId = 0;
  const waiting = new Map();
  const pages = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    } else pages.get(message.sessionId)?.(message);
  });
  const send = (method, params = {}, sessionId) => {
    const id = ++lastId;
    socket.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
  };

  // The village as it is saved. The panel saves a moment after things change, so this waits until it has stopped saving.
  const TOWN = `window.townStore = async () => (await import('/panel/store.mjs')).openStore({ get: async (key) => JSON.parse(localStorage.getItem(key)), set: async (key, value) => localStorage.setItem(key, JSON.stringify(value)), delete: async (key) => localStorage.removeItem(key), keys: async () => Object.keys(localStorage) });
    window.town = async () => {
      for (let last = localStorage['v2.head'], since = Date.now(); Date.now() - since < 2000;) {
        await new Promise((done) => { (window.realTimeout ?? setTimeout)(done, 40); });
        if (localStorage['v2.head'] !== last) { last = localStorage['v2.head']; since = Date.now(); }
      }
      return (await townStore()).data;
    };`;

  async function openPage(file = 'demo/index.html', { width = 350, height = 800, still = false, before = '', language = 'ko', hour = 12 } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (method, params) => send(method, params, sessionId);
    const problems = [];
    const asked = new Map();
    let loaded = () => {};
    pages.set(sessionId, ({ method, params }) => {
      if (method === 'Page.loadEventFired') loaded();
      if (method === 'Runtime.exceptionThrown') problems.push(`오류: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(`console.error: ${params.args.map((a) => a.description ?? a.value).join(' ')}`);
      if (method === 'Log.entryAdded' && params.entry.level === 'error' && !params.entry.url?.endsWith('/favicon.ico')) problems.push(`기록: ${params.entry.text}`);
      if (method === 'Network.requestWillBeSent') {
        asked.set(params.requestId, params.request.url);
        if (!params.request.url.startsWith(baseUrl) && !/^(data|blob|about):/.test(params.request.url)) problems.push(`외부 요청: ${params.request.url}`);
      }
    });
    await Promise.all([cdp('Page.enable'), cdp('Runtime.enable'), cdp('Network.enable'), cdp('Log.enable'), cdp('DOM.enable'),
      cdp('Emulation.setFocusEmulationEnabled', { enabled: true }),
      cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }),
      ...(still ? [cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })] : [])]);
    if (language) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.language ??= '"${language}"'; } catch { /* about:blank keeps nothing */ }` });
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: TOWN });
    // It is always noon, unless a test asks for its own hour: at night nobody is outside.
    if (hour !== null) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `Date.prototype.getHours = () => ${hour};` });
    if (before) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: before });

    async function evaluate(expression) {
      const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    }
    const page = {
      problems, cdp, evaluate,
      town: () => evaluate('town()'),
      async go(where) {
        const load = new Promise((resolve) => { loaded = resolve; });
        await cdp('Page.navigate', { url: `${baseUrl}/${where}` });
        await load;
        await evaluate('document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))');
      },
      async until(expression, what, ms = 3000) {
        const end = Date.now() + ms;
        while (!(await evaluate(expression))) {
          if (Date.now() > end) throw new Error(`${what} (${ms / 1000}초 기다림)`);
          await sleep(30);
        }
      },
      async press(selector) { // a real mouse, so something lying on top is noticed
        await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'center', behavior: 'instant' })`);
        const [x, y] = await evaluate(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
          await cdp('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
        }
      },
      text: (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`),
      async key(key, code, text) {
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code, text });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code });
      },
      size: (w, h = height) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }),
      async noSideScroll(where) {
        const over = await evaluate(`Math.max(...[...document.querySelectorAll('html, .page, .page > *, .card')].map((n) => n.scrollWidth - n.clientWidth))`);
        check(over <= 0, `${where}: 옆으로 ${over}px 밀립니다`);
      },
      async shot(name) {
        if (!shotDir) return;
        const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(data, 'base64'));
      },
      close: () => send('Target.disposeBrowserContext', { browserContextId }),
    };
    await page.go(file);
    return page;
  }

  return {
    openPage,
    async close() {
      await send('Browser.close').catch(() => {});
      await new Promise((resolve) => (browser.exitCode === null ? browser.on('exit', resolve) : resolve()));
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp folder, the system clears it */ }
    },
  };
}
