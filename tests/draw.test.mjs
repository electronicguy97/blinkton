// Pixel parity against v0.1.0 and work-count guards for the drawing engine, windows, ropes, and caches.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check } from './browser.mjs';
import { draw } from '../panel/art/draw.mjs';
import { Canvas, RAMP } from '../panel/art/engine.mjs';
import { CHOICES, pick } from '../panel/art/pick.mjs';
import { drawRopes, drawStreet, layout } from '../panel/art/street.mjs';
import { drawLot, HOURS } from '../panel/art/town.mjs';
import { plan } from '../panel/rules.mjs';
import { drawHead, drawWindow, FRAMES, WIN_H, WIN_W } from '../panel/art/windows.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REF_FILES = ['panel/art/engine.mjs', 'panel/art/draw.mjs', 'panel/art/windows.mjs', 'panel/art/town.mjs', 'panel/art/street.mjs'];
const POSES = Object.keys(FRAMES);
const TINT_NONE = [[1, 1, 1], [0, 0, 0]];

let refPromise = null;
function loadV010() {
  refPromise ??= (async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'blinkton-v010-'));
    try {
      for (const rel of REF_FILES) {
        const dest = path.join(dir, rel);
        mkdirSync(path.dirname(dest), { recursive: true });
        writeFileSync(dest, execFileSync('git', ['show', `v0.1.0:${rel}`], { cwd: ROOT, encoding: 'utf8' }));
      }
      const load = (rel) => import(pathToFileURL(path.join(dir, rel)).href);
      const [drawMod, windowsMod, townMod, streetMod] = await Promise.all([
        load('panel/art/draw.mjs'), load('panel/art/windows.mjs'), load('panel/art/town.mjs'), load('panel/art/street.mjs'),
      ]);
      return { draw: drawMod.draw, drawWindow: windowsMod.drawWindow, drawHead: windowsMod.drawHead, drawLot: townMod.drawLot, drawStreet: streetMod.drawStreet, drawRopes: streetMod.drawRopes };
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  })();
  return refPromise;
}

// 60 varied looks covering every head, face, eyes, mouth, hat, top, role, build, wear, and flip.
function sampleLooks(count = 60) {
  const keys = Object.keys(CHOICES);
  return Array.from({ length: count }, (_, i) => {
    const base = pick(`Bot-${i}`, ['요리', '코드', '디자인', '보안', '조사', '팀을 총괄합니다'][i % 6], i);
    for (const k of keys) base[k] = CHOICES[k][(i + k.length) % CHOICES[k].length];
    return base;
  });
}

// Builds the set of tinted ramp tables to verify any differing pixel shifted by at most one ramp step.
function rampTables(tint) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.trunc(v)));
  return Object.values(RAMP).map((ramp) => ramp.map((c) => [clamp(c[0] * tint[0][0] + tint[1][0]), clamp(c[1] * tint[0][1] + tint[1][1]), clamp(c[2] * tint[0][2] + tint[1][2])]));
}

function comparePixels(actual, expected, tint = TINT_NONE) {
  check(actual.length === expected.length, `픽셀 길이가 다릅니다: ${actual.length} !== ${expected.length}`);
  let diff = 0; let beyondOne = 0;
  let tables = null;
  for (let i = 0; i < actual.length; i += 4) {
    if (actual[i] === expected[i] && actual[i + 1] === expected[i + 1] && actual[i + 2] === expected[i + 2] && actual[i + 3] === expected[i + 3]) continue;
    diff += 1;
    if (actual[i + 3] !== expected[i + 3]) { beyondOne += 1; continue; }
    tables ??= rampTables(tint);
    const adjacent = tables.some((ramp) => {
      for (let s = 0; s < ramp.length - 1; s += 1) {
        const a = ramp[s]; const b = ramp[s + 1];
        const ab = actual[i] === a[0] && actual[i + 1] === a[1] && actual[i + 2] === a[2] && expected[i] === b[0] && expected[i + 1] === b[1] && expected[i + 2] === b[2];
        const ba = actual[i] === b[0] && actual[i + 1] === b[1] && actual[i + 2] === b[2] && expected[i] === a[0] && expected[i + 1] === a[1] && expected[i + 2] === a[2];
        if (ab || ba) return true;
      }
      return false;
    });
    if (!adjacent) beyondOne += 1;
  }
  return { total: actual.length / 4, diff, beyondOne };
}

export default (test, openPage) => {
  test('모습 60개의 모든 창문 자세와 얼굴, 방 그림이 v0.1.0과 픽셀까지 같다', async () => {
    const ref = await loadV010();
    const looks = sampleLooks(60);
    for (let i = 0; i < looks.length; i += 1) {
      const look = looks[i];
      for (const pose of POSES) {
        for (let f = 0; f < FRAMES[pose]; f += 1) {
          const { diff } = comparePixels(drawWindow(look, pose, f), ref.drawWindow(look, pose, f));
          check(diff === 0, `모습 ${i}의 ${pose}[${f}]에서 ${diff}칸이 다릅니다`);
        }
      }
      const head = comparePixels(drawHead(look), ref.drawHead(look));
      check(head.diff === 0, `모습 ${i}의 얼굴에서 ${head.diff}칸이 다릅니다`);
      const room = comparePixels(draw(look), ref.draw(look));
      check(room.diff === 0, `모습 ${i}의 방 그림에서 ${room.diff}칸이 다릅니다`);
    }
  });

  test('낮, 저녁, 밤과 전구 0, 5, 30개의 길 그림이 v0.1.0과 같거나 끝에서만 0.1% 아래로 한 단계 차이난다', async () => {
    const ref = await loadV010();
    const ids = Array.from({ length: 40 }, (_, i) => `r${i + 1}`);
    const teams = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, roof: i, name: `T${i}`, members: ids.slice(i * 5, i * 5 + 5) }));
    const p = layout(teams, [], 175, 300);
    for (const hour of ['day', 'dusk', 'night']) {
      for (const bulbs of [0, 5, 30]) {
        const lit = new Map(teams.map(({ id }) => [id, bulbs]));
        let total = 0; let diff = 0; let beyondOne = 0;
        for (const s of p.streets) {
          const res = comparePixels(drawStreet(s, 175, hour, lit), ref.drawStreet(s, 175, hour, lit), HOURS[hour].tint);
          total += res.total; diff += res.diff; beyondOne += res.beyondOne;
        }
        check(beyondOne === 0, `${hour} 전구 ${bulbs}개에서 색 램프 한 단계를 넘는 차이가 ${beyondOne}칸 있습니다`);
        check(diff / total < 0.001, `${hour} 전구 ${bulbs}개에서 ${diff}/${total}(${(diff / total * 100).toFixed(3)}%)칸이 다릅니다`);
      }
    }
  });

  test('자란 자리 아홉 곳과 줄 그림이 v0.1.0과 픽셀까지 같다', async () => {
    const ref = await loadV010();
    for (const notes of [0, 2, 100]) {
      const lots = plan(notes);
      for (const hour of ['day', 'dusk', 'night']) {
        for (let i = 0; i < lots.length; i += 1) {
          const { diff } = comparePixels(drawLot(lots[i], hour, notes >= 100, i % 2), ref.drawLot(lots[i], hour, notes >= 100, i % 2), HOURS[hour].tint);
          check(diff === 0, `쪽지 ${notes}장 ${hour} ${lots[i].id}에서 ${diff}칸이 다릅니다`);
        }
      }
    }
    const ids = Array.from({ length: 12 }, (_, i) => `r${i + 1}`);
    const teams = [{ id: 't1', roof: 0, name: 'A', members: ids.slice(0, 6) }, { id: 't2', roof: 1, name: 'B', members: ids.slice(6) }];
    const p = layout(teams, [], 175, 300);
    const talks = [
      { from: 'r1', to: 'r2', phase: 'send', at: 1 },
      { from: 'r1', to: 'r12', phase: 'wait', at: 2 },
      { from: 'r9', to: 'r3', phase: 'reply', at: 3 },
    ];
    const colourOf = (id) => ['red', 'blue', 'ink', 'yellow'][Number(id.slice(1)) % 4];
    const actual = drawRopes(p, talks, colourOf);
    const expected = ref.drawRopes(p, talks, colourOf);
    const { diff } = comparePixels(actual.px, expected.px);
    check(diff === 0, `줄 그림에서 ${diff}칸이 다릅니다`);
    check(JSON.stringify(actual.talks) === JSON.stringify(expected.talks), '줄 경로 정보가 다릅니다');
  });

  test('엔진 render는 빛이 닿는 칸만 계산하고 빛 없거나 스스로 빛나는 칸은 건너뛴다', () => {
    const c = new Canvas(300, 100, 0.27);
    c.rect(0, 0, 300, 100, 'brick', 0, { z: 1 });
    c.light(20, 20, 12, 8, 0.25);
    c.render();
    check(c.litCells > 0 && c.litCells < 300 * 100 * 0.2, `작은 전구 하나가 전체의 ${(c.litCells / 300).toFixed(1)}% (${c.litCells}칸)를 계산했습니다`);

    const dim = new Canvas(100, 60, 0.3);
    dim.rect(0, 0, 100, 60, 'wall', 0, { z: 1 });
    dim.render();
    check(dim.litCells === 0, `빛이 없는데 ${dim.litCells}칸을 계산했습니다`);

    const glow = new Canvas(100, 60, 0.3, true);
    glow.rect(10, 10, 20, 20, 'yellow', 0, { z: 1, e: 5 });
    glow.light(20, 20, 12, 30, 0.8);
    glow.render();
    check(glow.litCells === 0, `투명하거나 스스로 빛나는 칸만 있는데 ${glow.litCells}칸을 계산했습니다`);
  });

  test('drawWindow는 잘라낼 칸을 그리지 않고 네 장면의 같은 부분을 한 번만 그린다', () => {
    const look = sampleLooks(1)[0];
    const origShade = Canvas.prototype.shade;
    const origRender = Canvas.prototype.render;
    let shades = 0;
    const sizes = [];
    Canvas.prototype.shade = function (...args) { shades += 1; return origShade.apply(this, args); };
    Canvas.prototype.render = function (...args) { sizes.push([this.w, this.h]); return origRender.apply(this, args); };
    try {
      for (let f = 0; f < 4; f += 1) drawWindow(look, 'work', f);
      check(shades === 1, `work 4장면에서 바탕을 ${shades}번 그렸습니다`);
      check(sizes.length === 4 && sizes.every(([w, h]) => w === WIN_W && h === WIN_H), `잘라낼 칸을 포함해 그렸습니다: ${JSON.stringify(sizes)}`);

      shades = 0; sizes.length = 0;
      for (let f = 0; f < 4; f += 1) drawWindow(look, 'wait', f);
      check(shades === 1 && sizes.length === 2, `wait 4장면에서 바탕 ${shades}번, render ${sizes.length}번 불렀습니다`);

      shades = 0; sizes.length = 0;
      for (let f = 0; f < 2; f += 1) drawWindow(look, 'rest', f);
      check(shades === 1 && sizes.length === 2, `rest 2장면에서 바탕 ${shades}번, render ${sizes.length}번 불렀습니다`);

      sizes.length = 0;
      drawHead(look);
      check(sizes.length === 1 && sizes[0][0] === 26 && sizes[0][1] === 24, `얼굴을 ${JSON.stringify(sizes)} 크기로 그렸습니다`);
    } finally {
      Canvas.prototype.shade = origShade;
      Canvas.prototype.render = origRender;
    }
  });

  test('drawRopes는 오가는 편지가 없으면 아무것도 만들지 않고 있으면 전체 캔버스를 렌더링하지 않는다', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `r${i + 1}`);
    const p = layout([], ids, 175, 300);
    const origRender = Canvas.prototype.render;
    let renders = 0;
    Canvas.prototype.render = function (...args) { renders += 1; return origRender.apply(this, args); };
    try {
      const none = drawRopes(p, [], () => 'red');
      check(none.px === null && none.talks.length === 0 && renders === 0, `오가는 편지가 없는데 px=${none.px}, renders=${renders}`);
      const some = drawRopes(p, [{ from: 'r1', to: 'r10', phase: 'wait', at: 1 }], () => 'red');
      check(some.px instanceof Uint8Array && some.px.length === p.width * p.height * 4 && some.talks.length === 1 && renders === 0, `줄을 그리며 전체 캔버스를 ${renders}번 렌더링했습니다`);
    } finally {
      Canvas.prototype.render = origRender;
    }
  });

  test('parts의 strip과 face는 픽셀을 LRU로 기억하고 매번 새 캔버스를 돌려준다', async () => {
    const page = await openPage('demo/index.html', { still: true });
    const result = await page.evaluate(`(async () => {
      const { CACHE_LIMIT, face, strip } = await import('/panel/parts.mjs');
      const { Canvas } = await import('/panel/art/engine.mjs');
      const { pick } = await import('/panel/art/pick.mjs');
      const { drawHead, drawWindow, FRAMES, WIN_H, WIN_W } = await import('/panel/art/windows.mjs');

      let renders = 0;
      const orig = Canvas.prototype.render;
      Canvas.prototype.render = function (...args) { renders += 1; return orig.apply(this, args); };
      try {
        const looks = Array.from({ length: CACHE_LIMIT + 2 }, (_, i) => pick('CacheBot-' + i, '', i));
        // strip returns fresh canvases with exact pixels and caches subsequent calls
        renders = 0;
        const a = strip(looks[0], 'work');
        const firstRenders = renders;
        const b = strip(looks[0], 'work');
        const hitRenders = renders - firstRenders;
        if (a === b) return '같은 캔버스를 돌려줍니다';
        if (a.width !== WIN_W * FRAMES.work || a.height !== WIN_H) return '띠 크기가 다릅니다: ' + a.width + 'x' + a.height;
        if (firstRenders !== 4 || hitRenders !== 0) return '띠 기억이 맞지 않습니다: ' + firstRenders + ', ' + hitRenders;
        document.body.append(a, b);
        const bothAttached = a.isConnected && b.isConnected;
        a.remove(); b.remove();
        if (!bothAttached) return '두 캔버스를 함께 붙일 수 없습니다';

        // pixel match on first frame of strip
        const got = a.getContext('2d').getImageData(0, 0, WIN_W, WIN_H).data;
        const want = drawWindow(looks[0], 'work', 0);
        for (let i = 0; i < want.length; i += 1) if (got[i] !== want[i]) return '띠 픽셀이 다릅니다: ' + i;

        // LRU eviction for strip (use idle: 1 frame each for speed)
        for (let i = 0; i < CACHE_LIMIT; i += 1) strip(looks[i], 'idle');
        renders = 0;
        strip(looks[0], 'idle'); // touch 0 so 1 becomes least recently used
        if (renders !== 0) return 'LRU 갱신 전 0번이 사라졌습니다';
        strip(looks[CACHE_LIMIT], 'idle'); // evicts 1
        renders = 0;
        strip(looks[0], 'idle');
        const touchedHit = renders;
        strip(looks[1], 'idle');
        const evictedMiss = renders - touchedHit;
        if (touchedHit !== 0 || evictedMiss === 0) return 'strip LRU 순서가 틀립니다: ' + touchedHit + ', ' + evictedMiss;

        // face returns fresh canvases and uses bounded LRU
        renders = 0;
        const f1 = face(looks[0]);
        const fFirst = renders;
        const f2 = face(looks[0]);
        const fHit = renders - fFirst;
        if (f1 === f2 || fFirst !== 1 || fHit !== 0) return 'face 기억이 맞지 않습니다: ' + fFirst + ', ' + fHit;
        const fGot = f1.getContext('2d').getImageData(0, 0, 26, 24).data;
        const fWant = drawHead(looks[0]);
        for (let i = 0; i < fWant.length; i += 1) if (fGot[i] !== fWant[i]) return '얼굴 픽셀이 다릅니다: ' + i;

        for (let i = 0; i < CACHE_LIMIT; i += 1) face(looks[i]);
        renders = 0;
        face(looks[0]); // touch 0
        if (renders !== 0) return 'face 0번이 먼저 사라졌습니다';
        face(looks[CACHE_LIMIT]); // evicts 1
        renders = 0;
        face(looks[0]);
        const fTouched = renders;
        face(looks[1]);
        const fEvicted = renders - fTouched;
        if (fTouched !== 0 || fEvicted === 0) return 'face LRU 순서가 틀립니다: ' + fTouched + ', ' + fEvicted;
        return '';
      } finally {
        Canvas.prototype.render = orig;
      }
    })()`);
    check(!result, result);
    return page;
  });
};
