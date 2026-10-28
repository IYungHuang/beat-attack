// 伺服器加固（W9b 審查發現的三個高風險問題）：
//  1. 靜態檔案只開放白名單，不洩漏原始碼、設定、紀錄、.git；
//  2. 正式環境預設不寫試玩紀錄；
//  3. report／input 不能讓伺服器同步寫檔寫到卡死，或讓記憶體無限成長。
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer, defaultLogDir, STATIC_ALLOW } from '../server/server.mjs';
import { createRunner } from '../server/runner.mjs';
import { createStaticHandler } from '../server/static.mjs';

// 原始請求（不經 fetch 的路徑正規化），才測得到 /a/../b、%2e%2e 這類
const raw = (port, p) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: p, method: 'GET' }, (res) => {
    let n = 0; res.on('data', (d) => { n += d.length; }); res.on('end', () => resolve({ status: res.statusCode, bytes: n }));
  });
  req.on('error', reject); req.end();
});

function tmpSite() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-site-'));
  const w = (rel, body) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  w('index.html', '<html>ok</html>'); w('src/a.js', 'a'); w('charts/full.js', 'c'); w('assets/x.mp3', 'm'); w('vendor/v.js', 'v');
  w('server/rooms.mjs', 'SECRET SERVER SOURCE'); w('server/logs/2026-10-24-1234.json', '{"inputs":[]}');
  w('package.json', '{}'); w('Dockerfile', 'FROM x'); w('fly.toml', 'app'); w('docs/deploy.md', 'd'); w('tests/t.mjs', 't');
  w('.git/config', '[remote] url = https://token@example.com'); w('.env', 'KEY=1'); w('src/.hidden', 'h'); w('.well-known/x', 'wk');
  return root;
}

test('靜態檔案：白名單內可讀、其餘一律 404（含 server/、紀錄、設定、.git、.env）', async () => {
  const root = tmpSite();
  const srv = createServer({ root });
  const port = await srv.listen(0, '127.0.0.1');
  try {
    for (const ok of ['/', '/index.html', '/src/a.js', '/charts/full.js', '/assets/x.mp3', '/vendor/v.js']) assert.equal((await raw(port, ok)).status, 200, ok);
    for (const bad of ['/server/rooms.mjs', '/server/logs/2026-10-24-1234.json', '/package.json', '/Dockerfile', '/fly.toml', '/docs/deploy.md', '/tests/t.mjs',
      '/.git/config', '/.env', '/src/.hidden', '/.well-known/x']) {
      assert.equal((await raw(port, bad)).status, 404, `${bad} must not be served`);
    }
  } finally { await srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('靜態檔案：路徑穿越（../、%2e%2e、重複斜線）不能繞過白名單或跳出根目錄', async () => {
  const root = tmpSite();
  const srv = createServer({ root });
  const port = await srv.listen(0, '127.0.0.1');
  try {
    const tricks = ['/src/../server/rooms.mjs', '/src/%2e%2e/server/rooms.mjs', '/src/%2e%2e/%2e%2e/etc/passwd', '/..%2f..%2fetc/passwd', '//server/rooms.mjs',
      '/./server/rooms.mjs', '/src/./../server/rooms.mjs', '/src/..%2fserver%2frooms.mjs', '/%2e%2e/%2e%2e/%2e%2e/etc/passwd', '/src/%00/../server/rooms.mjs'];
    for (const t of tricks) {
      const r = await raw(port, t);
      assert.ok(r.status === 403 || r.status === 404 || r.status === 400, `${t} → ${r.status}`);
    }
  } finally { await srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('靜態檔案：真實專案根目錄也一樣（server 原始碼、package.json、Dockerfile、.git 都不能下載）', async () => {
  const srv = createServer(); // 預設根目錄＝專案根目錄
  const port = await srv.listen(0, '127.0.0.1');
  try {
    assert.equal((await raw(port, '/index.html')).status, 200);
    assert.equal((await raw(port, '/src/config.js')).status, 200);
    assert.equal((await raw(port, '/healthz')).status, 200);
    for (const bad of ['/server/rooms.mjs', '/server/runner.mjs', '/server/server.mjs', '/package.json', '/package-lock.json', '/Dockerfile', '/fly.toml', '/.git/config', '/.gitignore', '/docs/deploy.md']) {
      assert.equal((await raw(port, bad)).status, 404, `${bad}`);
    }
  } finally { await srv.close(); }
});

test('靜態處理器：沒給 allow（開發用）時仍擋 . 開頭的路徑', async () => {
  const root = tmpSite();
  const srv = http.createServer(createStaticHandler(root));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  try {
    assert.equal((await raw(port, '/server/rooms.mjs')).status, 200, 'dev server 不限制最上層');
    assert.equal((await raw(port, '/.git/config')).status, 404);
    assert.equal((await raw(port, '/.env')).status, 404);
  } finally { await new Promise((r) => srv.close(r)); fs.rmSync(root, { recursive: true, force: true }); }
});

test('白名單內容固定：只有遊戲需要的東西', () => {
  assert.deepEqual([...STATIC_ALLOW].sort(), ['assets', 'charts', 'index.html', 'src', 'vendor']);
});

test('試玩紀錄：正式環境預設不寫；BA_LOG_DIR 明確指定才寫；區網試玩照舊寫 server/logs', () => {
  assert.equal(defaultLogDir({ NODE_ENV: 'production' }), null, 'production 預設不寫');
  assert.equal(defaultLogDir({ NODE_ENV: 'production', BA_LOG_DIR: '/data/logs' }), '/data/logs');
  assert.equal(defaultLogDir({ NODE_ENV: 'production', BA_LOG_DIR: '' }), null);
  assert.equal(defaultLogDir({ BA_LOG_DIR: '' }), null, '空字串＝關閉');
  assert.match(defaultLogDir({}), /server[\\/]logs$/, '沒設環境變數＝區網試玩，維持原本寫 server/logs');
  assert.match(defaultLogDir({ NODE_ENV: 'development' }), /server[\\/]logs$/);
});

// ---- runner：report／input 的資源上限 ----
function mkRoom() {
  const sent = [];
  const client = { id: 1, name: 'A', send: (m) => sent.push(m) };
  return { sent, room: { code: '1234', state: 'playing', n: 2, chartId: 'practice', seed: 7, loadout: ['FOG', 'LOCK', 'ABSORB'], startAt: Date.now(), members: [{ client, connected: true, ready: true }] } };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('report 灌爆：寫檔次數被節流（不是每封一次），停止時寫出最新內容', async () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-logs-'));
  const { room } = mkRoom();
  const run = createRunner(room, { logDir, now: Date.now });
  try {
    const t0 = Date.now();
    for (let i = 0; i < 2000; i++) run.report(0, { offset: i, rtt: 1, stats: { a: i }, ua: 'x'.repeat(500) });
    const spent = Date.now() - t0;
    assert.ok(run.limits.logWrites <= 2, `2000 次 report 只該寫 1～2 次檔，實際 ${run.limits.logWrites}`);
    assert.ok(spent < 1500, `不該被同步寫檔卡住：${spent} ms`);
    await wait(700); // 尾端那一次寫入
    assert.ok(run.limits.logWrites <= 3, `尾端合併後最多再 1 次：${run.limits.logWrites}`);
    run.report(0, { offset: 99999, stats: { final: 1 } });
    run.stop(); // 一定寫出最新內容
    const file = fs.readdirSync(logDir)[0];
    const rec = JSON.parse(fs.readFileSync(path.join(logDir, file), 'utf8'));
    assert.equal(rec.reports[0].offset, 99999, '停止時寫出最新的回報');
    assert.equal(rec.reports[0].stats.final, 1);
    assert.ok(rec.reports[0].ua.length <= 160, 'ua 仍被截斷');
  } finally { run.stop(); fs.rmSync(logDir, { recursive: true, force: true }); }
});

test('input 灌爆：超過每席速率的輸入被丟棄、不回應，紀錄不會無限成長', () => {
  const { room, sent } = mkRoom();
  const run = createRunner(room, { logDir: null });
  let ok = 0, drop = 0, bad = 0;
  for (let i = 0; i < 100000; i++) {
    const r = run.input(0, { t: 1000 + i, a: { type: 'harmony' } });
    if (r === 'drop') drop++; else if (r === 'bad') bad++; else ok++;
  }
  assert.ok(ok <= 140, `瞬間只應收下桶容量（約 120）：${ok}`);
  assert.ok(drop >= 99000, `其餘都該被丟棄：${drop}`);
  assert.equal(bad, 0);
  assert.equal(run.limits.droppedInputs, drop);
  assert.ok(run.inputs.length <= 140, `紀錄筆數受限：${run.inputs.length}`);
  assert.ok(run.sim.stats.late.length <= 140, `遲到清單也受限：${run.sim.stats.late.length}`);
  assert.equal(sent.filter((m) => m.type === 'error').length, 0, '被丟棄的輸入不回應');
  run.stop();
});

test('input：正常速率不受影響；紀錄只存清理過的動作（不能塞任意內容）', async () => {
  const { room } = mkRoom();
  const run = createRunner(room, { logDir: null });
  const junk = { type: 'slap', track: 'A', evil: 'x'.repeat(3000), __proto__: { polluted: 1 } };
  assert.notEqual(run.input(0, { t: 5, a: junk }), 'drop');
  assert.deepEqual(run.inputs[0].a, { type: 'slap', track: 'A' }, '紀錄裡只有 type／track');
  assert.equal(run.input(0, { t: 6, a: { type: 'nope', big: 'y'.repeat(3000) } }), 'bad');
  assert.equal(run.inputs[1].a, null, '不合法的動作記成 null，不存原文');
  for (let i = 0; i < 20; i++) { await wait(40); assert.notEqual(run.input(0, { t: 10 + i, a: { type: 'harmony' } }), 'drop', `約 25 筆／秒應全收：第 ${i} 筆`); }
  assert.equal(JSON.stringify(run.inputs).includes('evil'), false);
  run.stop();
});

test('紀錄筆數上限：超過上限後不再累積、標記截斷，但輸入照常套用', () => {
  const { room } = mkRoom();
  const run = createRunner(room, { logDir: null, maxLoggedInputs: 5, inputBucket: { cap: 1e9, perSec: 1e9 } }); // 關掉速率桶，單獨測紀錄上限
  const results = [];
  for (let i = 0; i < 50; i++) results.push(run.input(0, { t: 30 + i, a: { type: 'harmony' } }));
  assert.equal(run.inputs.length, 5, '只留前 5 筆');
  assert.equal(run.limits.inputsTruncated, true);
  assert.ok(results.every((r) => r !== 'drop' && r !== 'bad'), '紀錄被截斷不影響比賽：輸入仍然送進模擬');
  run.stop();
});
