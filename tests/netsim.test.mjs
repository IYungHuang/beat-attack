// netsim 的延遲模擬必須保持先進先出（像 TCP）：同一方向的訊息絕不亂序，否則 setup／start 對調會開錯歌。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLink } from '../server/netsim.mjs';

const nextMs = () => { const t = Date.now(); while (Date.now() === t); }; // 同步等到毫秒數跳動（事件迴圈的時間不會跟著更新）
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LAN = { delayMs: 50, jitterMs: 30, spikeMs: 150, spikeP: 0.03 };

test('兩則同步送出的訊息跨過毫秒邊界時不亂序', async () => {
  const links = Array.from({ length: 200 }, (_, seed) => createLink({ ...LAN, seed }));
  const got = links.map((l) => { const a = []; l.deliver(() => a.push(1)); nextMs(); l.deliver(() => a.push(2)); return a; });
  await sleep(400);
  got.forEach((a, seed) => assert.deepEqual(a, [1, 2], `種子 ${seed}`));
});

test('連續送出並穿插等待時，到達順序等於送出順序', async () => {
  const l = createLink({ ...LAN, spikeP: 0.2, seed: 7 });
  const got = [];
  for (let i = 0; i < 60; i++) { l.deliver(() => got.push(i)); if (i % 7 === 0) await sleep(3); else if (i % 3 === 0) nextMs(); }
  await sleep(1500);
  assert.deepEqual(got, Array.from({ length: 60 }, (_, i) => i));
  assert.equal(l.stats.n, 60);
});

test('零延遲時同步交付，回傳值是單程延遲', () => {
  const l = createLink({});
  let ran = false;
  assert.equal(l.deliver(() => { ran = true; }), 0);
  assert.ok(ran);
});

test('有延遲時確實延後交付，回傳值與統計反映延遲', async () => {
  const l = createLink({ delayMs: 30 });
  let at = 0;
  const t0 = Date.now(), w = l.deliver(() => { at = Date.now(); });
  assert.ok(w > 25 && w <= 30, `回傳 ${w}`);
  assert.equal(at, 0);
  await sleep(80);
  assert.ok(at - t0 >= 25, `實際延遲 ${at - t0}`);
  assert.equal(l.stats.n, 1);
  assert.ok(l.stats.maxMs >= 25);
});
