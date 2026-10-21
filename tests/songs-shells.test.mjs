import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const BA = require('../src/chart.js');
const b = { ...BA, charts: {} };
new Function('BA', read('charts/shells.js'))(b);
const shells = b.charts.shells;

// ---- W3：shells 照 mp3 重新對拍（結構部分；落牌與 goal 待 tools/onsets-multi 合併後鎖定）----
test('shells：校正後的 offset／bpm 鎖定，且通過驗證', () => {
  assert.deepEqual(BA.validateChart(shells), []);
  assert.equal(shells.bpm, 90);
  assert.equal(shells.offset, 0.027);
  assert.equal(shells.meta.offset, 0.027);
  assert.equal(shells.audio, 'assets/music/shells.mp3');
  assert.equal(shells.meta.audio, shells.audio);
  assert.equal(shells.meta.difficulty, 2);
  assert.equal(shells.sections.reduce((n, s) => n + s.bars, 0), 34);
});

test('shells：至少 2 段攻防（hex）、2 段連線（link）；預覽落在副歌', () => {
  assert.ok(shells.sections.filter((s) => s.hex).length >= 2);
  assert.ok(shells.sections.filter((s) => s.link).length >= 2);
  let bar = 0;
  const starts = {};
  shells.sections.forEach((s) => { starts[s.key] = bar; bar += s.bars; });
  assert.equal(shells.meta.preview.startBar, starts.CHORUS1);
});
