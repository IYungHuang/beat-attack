// W3：echo 照 mp3 重新對拍後的鎖定（仿 songs.test.mjs 的 tempest 段落）。
// 2026-11-02 製作人用耳朵確認：音檔實為 180 BPM（拍點強度比 5.16 vs 120 時 2.45），132 小節、offset 0.027（試聽 A/B 選定）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const CFG = require('../src/config.js').CONFIG;
const b = { ...BA, charts: {} };
new Function('BA', read('charts/echo.js'))(b);
const echo = b.charts.echo;
const normal = () => { const n = CFG.nova.normal; return BA.planDeals(echo, { gapMs: n.laneGapMs, maxEmptyMs: n.maxEmptyMs, holdSteps: CFG.linkHoldSteps }); };

test('echo：bpm／offset／目標鎖定，總小節數對到音檔長度，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(echo), []);
  assert.equal(echo.bpm, 180);
  assert.equal(echo.offset, 0.027);
  assert.equal(echo.meta.offset, 0.027);
  assert.equal(echo.audio, echo.meta.audio);
  assert.deepEqual(echo.meta.goal, { score: 6600, harmonies: 1 });
  assert.equal(echo.meta.difficulty, 3);
  assert.equal(echo.sections.reduce((n, s) => n + s.bars, 0), 132);
});

test('echo：至少 2 段攻防（hex）、2 段連線（link）；預覽落在副歌開頭', () => {
  assert.ok(echo.sections.filter((s) => s.hex).length >= 2);
  assert.ok(echo.sections.filter((s) => s.link).length >= 2);
  let bar = 0;
  const starts = {};
  echo.sections.forEach((s) => { starts[s.key] = bar; bar += s.bars; });
  assert.equal(echo.meta.preview.startBar, starts.CHORUS1);
});

test('echo：連線段共鳴小節（段內第 2、4…小節）只有 1 張第 4–6 步的銜接牌', () => {
  for (const s of echo.sections.filter((x) => x.link)) {
    for (let bi = 1; bi < s.bars; bi += 2) {
      const cards = s.tracks.split('').flatMap((t) => (s.deal[t][bi] || []).map((st) => [t, st]));
      assert.ok(cards.length <= 1, `${s.key} 第 ${bi + 1} 小節 ${cards.length} 張`);
      for (const [, st] of cards) assert.ok(st >= 4 && st <= 6, `${s.key} 第 ${bi + 1} 小節步 ${st}`);
    }
  }
});

test('echo：normal 的同軌間隔下，planDeals 刪牌 ≤ 10%', () => {
  const plan = normal();
  const all = BA.planDeals(echo, { holdSteps: CFG.linkHoldSteps });
  assert.ok(plan.list.length >= 0.9 * all.list.length, `${plan.list.length}/${all.list.length}`);
  assert.ok(plan.maxEmptySteps <= Math.floor(CFG.nova.normal.maxEmptyMs / 1000 / (60 / echo.bpm / 4)), 'maxEmpty ' + plan.maxEmptySteps);
});

test('echo：★3 密度帶 1.45–1.70 牌／秒（normal 保留後）', () => {
  const plan = normal();
  const dens = plan.list.length / BA.chartDuration(echo);
  assert.ok(dens >= 1.45 && dens <= 1.70, `density ${dens.toFixed(3)}`);
});
